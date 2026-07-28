package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Few-shots Zero-PII (sector × langue × événement) pour enrichir le prompt SLM.
 * SI(t) reste calculé uniquement par {@link ScoreEngine} — jamais par le modèle.
 */
@Slf4j
@Component
public class FewShotLibrary {

    private static final int MAX_SHOTS = 10;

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
                    String sector = n.path("sector").asText("");
                    String language = n.path("language").asText("");
                    String eventType = n.path("event_type").asText("NORMAL");
                    String template = n.path("template").asText("");
                    if (!template.isBlank()) {
                        shots.add(new Shot(sector, language, eventType, template));
                    }
                }
            }
            log.info("Few-shot library loaded: {} examples", shots.size());
        } catch (Exception e) {
            log.warn("Few-shot library unavailable: {}", e.getMessage());
        }
    }

    /**
     * Sélectionne jusqu'à {@code MAX_SHOTS} exemples, en priorisant
     * secteur+langue+événement, puis secteur+langue, puis langue seule.
     */
    public List<String> select(Sector sector, String languageCode, String eventType) {
        if (shots.isEmpty()) {
            return List.of();
        }
        String sectorName = sector == null ? "" : sector.name();
        String lang = languageCode == null ? "fr" : languageCode.toLowerCase();
        String event = (eventType == null || eventType.isBlank()) ? "NORMAL" : eventType.toUpperCase();

        return shots.stream()
                .filter(s -> s.language().equalsIgnoreCase(lang))
                .sorted(Comparator.comparingInt((Shot s) -> -rank(s, sectorName, lang, event)))
                .limit(MAX_SHOTS)
                .filter(s -> rank(s, sectorName, lang, event) > 0)
                .map(Shot::template)
                .toList();
    }

    private static int rank(Shot s, String sector, String lang, String event) {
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
        return score;
    }

    public record Shot(String sector, String language, String eventType, String template) {}
}
