package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Few-shots Zero-PII (sector × langue × événement × lifecycle × reward × cross-sector).
 * SI(t) reste calculé uniquement par {@link ScoreEngine} — jamais par le modèle.
 */
@Slf4j
@Component
public class FewShotLibrary {

    private static final int MAX_SHOTS = 4;

    private final ObjectMapper objectMapper;
    private final List<Shot> shots = new ArrayList<>();

    public FewShotLibrary(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void load() {
        try (InputStream in = new ClassPathResource("fewshot_incentives.json").getInputStream()) {
            JsonNode root = objectMapper.readTree(in);
            JsonNode examples = root.path("examples");
            if (examples.isArray()) {
                for (JsonNode n : examples) {
                    String template = n.path("template").asText("");
                    if (template.isBlank()) {
                        continue;
                    }
                    shots.add(new Shot(
                            n.path("sector").asText(""),
                            n.path("language").asText(""),
                            n.path("event_type").asText("NORMAL"),
                            blankToNull(n.path("lifecycle").asText(null)),
                            blankToNull(n.path("reward").asText(null)),
                            blankToNull(n.path("cross_sector").asText(null)),
                            template
                    ));
                }
            }
            log.info("Few-shot library loaded: {} examples", shots.size());
        } catch (Exception e) {
            log.warn("Few-shot library unavailable: {}", e.getMessage());
        }
    }

    public List<String> select(Sector sector, String languageCode, String eventType) {
        return select(sector, languageCode, eventType, null, null, null, MAX_SHOTS);
    }

    public List<String> select(Sector sector, String languageCode, String eventType, int limit) {
        return select(sector, languageCode, eventType, null, null, null, limit);
    }

    /**
     * Sélection enrichie : secteur/langue/événement + lifecycle + reward + cross-sector.
     *
     * @param sourceSector secteur d'origine (cross-sell) — peut être null
     * @param targetSector secteur cible du message
     */
    public List<String> select(Sector targetSector,
                               String languageCode,
                               String eventType,
                               Sector sourceSector,
                               LifecycleSegment lifecycle,
                               RewardTypePreference reward,
                               int limit) {
        if (shots.isEmpty()) {
            return List.of();
        }
        int cap = Math.max(0, Math.min(limit, MAX_SHOTS));
        if (cap == 0) {
            return List.of();
        }
        String sectorName = targetSector == null ? "" : targetSector.name();
        String sourceName = sourceSector == null ? "" : sourceSector.name();
        String lang = languageCode == null ? "fr" : languageCode.toLowerCase();
        String event = (eventType == null || eventType.isBlank()) ? "NORMAL" : eventType.toUpperCase();
        String life = lifecycle == null ? "" : lifecycle.name();
        String rew = (reward == null || reward == RewardTypePreference.NA) ? "" : reward.name();
        boolean cross = sourceSector != null && targetSector != null
                && sourceSector != targetSector;

        return shots.stream()
                .filter(s -> s.language().equalsIgnoreCase(lang))
                .sorted(Comparator.comparingInt(
                        (Shot s) -> -rank(s, sectorName, sourceName, lang, event, life, rew, cross)))
                .limit(cap)
                .filter(s -> rank(s, sectorName, sourceName, lang, event, life, rew, cross) > 0)
                .map(Shot::template)
                .toList();
    }

    /**
     * Meilleur template few-shot pour mode rapide CPU (sans appel GGUF).
     * Déterministe (température basse implicite).
     */
    public String pickBest(Sector targetSector,
                           String languageCode,
                           String eventType,
                           Sector sourceSector,
                           LifecycleSegment lifecycle,
                           RewardTypePreference reward) {
        return pickBest(targetSector, languageCode, eventType, sourceSector, lifecycle, reward, 0.0);
    }

    /**
     * Sélection few-shot avec diversité contrôlée par {@code temperature}.
     * T≤0.25 → toujours le meilleur rang ; sinon tirage pondéré parmi top-k.
     */
    public String pickBest(Sector targetSector,
                           String languageCode,
                           String eventType,
                           Sector sourceSector,
                           LifecycleSegment lifecycle,
                           RewardTypePreference reward,
                           double temperature) {
        double t = Math.max(0.0, Math.min(2.0, temperature));
        int pool = t <= 0.25 ? 1 : t <= 0.55 ? 2 : t <= 0.9 ? 3 : 4;
        List<String> picked = select(targetSector, languageCode, eventType,
                sourceSector, lifecycle, reward, pool);
        if (picked.isEmpty()) {
            return "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!";
        }
        if (picked.size() == 1 || t <= 0.25) {
            return picked.get(0);
        }
        return weightedSample(picked, t);
    }

    /**
     * Tirage pondéré : rang 0 favorisé quand T est basse, plus uniforme quand T monte.
     */
    static String weightedSample(List<String> candidates, double temperature) {
        double inv = 1.0 / Math.max(0.2, temperature);
        double[] weights = new double[candidates.size()];
        double sum = 0.0;
        for (int i = 0; i < candidates.size(); i++) {
            weights[i] = Math.pow(1.0 / (i + 1), inv);
            sum += weights[i];
        }
        double r = ThreadLocalRandom.current().nextDouble() * sum;
        double acc = 0.0;
        for (int i = 0; i < candidates.size(); i++) {
            acc += weights[i];
            if (r <= acc) {
                return candidates.get(i);
            }
        }
        return candidates.get(candidates.size() - 1);
    }

    private static int rank(Shot s, String sector, String source, String lang,
                            String event, String lifecycle, String reward, boolean cross) {
        int score = 0;
        if (s.language().equalsIgnoreCase(lang)) {
            score += 4;
        }
        if (s.sector().equalsIgnoreCase(sector)) {
            score += 3;
        }
        if (s.eventType().equalsIgnoreCase(event)) {
            score += 2;
        } else if ("NORMAL".equalsIgnoreCase(s.eventType()) || event.isBlank()) {
            score += 1;
        }
        if (lifecycle != null && !lifecycle.isBlank()
                && lifecycle.equalsIgnoreCase(nullToEmpty(s.lifecycle()))) {
            score += 5;
        } else if (s.lifecycle() != null && !s.lifecycle().isBlank()) {
            // Shot lifecycle-spécifique sans match → pénalité pour laisser place aux génériques
            score -= 2;
        }
        if (reward != null && !reward.isBlank()
                && reward.equalsIgnoreCase(nullToEmpty(s.reward()))) {
            score += 4;
        } else if (s.reward() != null && !s.reward().isBlank()) {
            score -= 1;
        }
        if (cross && s.crossSector() != null
                && s.crossSector().equalsIgnoreCase(sector)
                && s.sector().equalsIgnoreCase(source)) {
            score += 6;
        } else if (s.crossSector() != null && !s.crossSector().isBlank() && !cross) {
            score -= 3;
        }
        return score;
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v;
    }

    private static String nullToEmpty(String v) {
        return v == null ? "" : v;
    }

    public record Shot(
            String sector,
            String language,
            String eventType,
            String lifecycle,
            String reward,
            String crossSector,
            String template
    ) {}
}
