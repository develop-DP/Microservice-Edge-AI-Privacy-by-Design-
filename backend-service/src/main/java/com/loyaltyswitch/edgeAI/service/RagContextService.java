package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.service.dto.AiRagQueryRequest;
import com.loyaltyswitch.edgeAI.service.dto.AiRagQueryResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
public class RagContextService {

    private final RestClient aiRestClientQuick;
    private final FewShotLibrary fewShotLibrary;

    public RagContextService(
            @Qualifier("aiRestClientQuick") RestClient aiRestClientQuick,
            FewShotLibrary fewShotLibrary) {
        this.aiRestClientQuick = aiRestClientQuick;
        this.fewShotLibrary = fewShotLibrary;
    }

    @Cacheable(value = "rag-context", key = "#sector.name() + '-' + #languageCode")
    public List<String> retrieveContext(Sector sector, String languageCode) {
        return retrieveContext(sector, languageCode, 3);
    }

    public List<String> retrieveContext(Sector sector, String languageCode, int topK) {
        try {
            AiRagQueryResponse response = aiRestClientQuick.post()
                    .uri("/rag/query")
                    .body(new AiRagQueryRequest(
                            "loyalty incentive message tontine payday marché liquidité",
                            sector.name(),
                            languageCode,
                            topK
                    ))
                    .retrieve()
                    .body(AiRagQueryResponse.class);

            if (response == null || response.contextChunks() == null) {
                return List.of();
            }
            return response.contextChunks();
        } catch (RestClientException e) {
            log.warn("RAG service unavailable, using empty context: {}", e.getMessage());
            return List.of();
        }
    }

    public String buildEnrichedPrompt(Sector targetSector, String languageCode,
                                      List<CulturalContext> activeEvents, double incentiveScore,
                                      List<String> contextChunks, String userProfile) {
        return buildEnrichedPrompt(targetSector, languageCode, activeEvents, incentiveScore,
                contextChunks, userProfile, false, null, null, null);
    }

    public String buildEnrichedPrompt(Sector targetSector, String languageCode,
                                      List<CulturalContext> activeEvents, double incentiveScore,
                                      List<String> contextChunks, String userProfile,
                                      boolean compact) {
        return buildEnrichedPrompt(targetSector, languageCode, activeEvents, incentiveScore,
                contextChunks, userProfile, compact, null, null, null);
    }

    /**
     * Prompt enrichi avec few-shots contextuels (lifecycle / reward / cross-sector)
     * et ton multi-événements.
     */
    public String buildEnrichedPrompt(Sector targetSector, String languageCode,
                                      List<CulturalContext> activeEvents, double incentiveScore,
                                      List<String> contextChunks, String userProfile,
                                      boolean compact,
                                      Sector sourceSector,
                                      LifecycleSegment lifecycle,
                                      RewardTypePreference reward) {
        String tone = resolveTone(activeEvents);
        List<String> chunks = contextChunks == null ? List.of() : contextChunks;
        String primaryEvent = resolvePrimaryEventForShots(activeEvents);
        String eventsLabel = formatActiveEvents(activeEvents);

        // Prompt compact (compact=true) : 0 few-shot — réduit le temps de prefill GGUF sur CPU.
        int shotLimit = compact ? 0 : 4;
        List<String> shots = fewShotLibrary.select(
                targetSector, languageCode, primaryEvent,
                sourceSector, lifecycle, reward, shotLimit);
        String fewShotBlock = "";
        if (!shots.isEmpty()) {
            fewShotBlock = "\nExemples (few-shot Zero-PII):\n"
                    + String.join("\n", shots.stream().map(s -> "- " + s).toList());
        }

        boolean vernacular = "camfranglais".equalsIgnoreCase(languageCode)
                || "pidgin".equalsIgnoreCase(languageCode);
        String ragContext;
        if (chunks.isEmpty() || compact) {
            // compact + skipRag → pas de chunks ; si chunks orphelins, ignore en fast
            ragContext = "";
        } else if (vernacular) {
            List<String> examples = chunks.size() > 2 ? chunks.subList(0, 2) : chunks;
            ragContext = "\nContexte lexique:\n" + String.join("\n", examples);
            if (chunks.size() > 2) {
                ragContext += "\nContexte ethno:\n"
                        + String.join("\n", chunks.subList(2, chunks.size()));
            }
        } else {
            ragContext = "\nContexte culturel / ethno:\n" + String.join("\n", chunks);
        }

        String eventHint = eventsLabel.isBlank() ? "" : " [Contexte: " + eventsLabel + "]";
        String crossHint = "";
        if (sourceSector != null && targetSector != null && sourceSector != targetSector) {
            if (compact) {
                crossHint = " | Cross: " + sourceSector.name() + "→" + targetSector.name();
            } else {
                crossHint = "\nFidélité croisée: " + sourceSector.name() + " → " + targetSector.name()
                        + ". Valorise la conversion inter-secteurs sans inventer de marque.";
            }
        }

        if (compact) {
            String profileHint = (userProfile == null || userProfile.isBlank())
                    ? ""
                    : "\nProfil: " + truncateProfile(userProfile, 160);
            return String.format("""
                    SMS fidélité Zero-PII, une seule ligne, max 160 chars.
                    Placeholders littéraux: [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR].
                    Ton:%s | Secteur:%s%s%s | Score:%.2f | Langue:%s%s
                    Aucune PII. Réponds uniquement par le template.
                    """,
                    tone, targetSector.name(), eventHint, crossHint, incentiveScore,
                    languageCode, profileHint);
        }

        String profileHint = (userProfile == null || userProfile.isBlank()) ? "" :
                "\nProfil (Zero-PII): " + userProfile
                + "\nAdapte le ton et l'accroche à ce profil, sans jamais citer ces étiquettes."
                + "\nSi dispo=EVENING_ONLY: formulation adaptée soirée; BUSINESS_HOURS: ton professionnel."
                + "\nSi tontine_dow présent et j=0: reconnais le jour de cotisation sans inventer de date.";

        return String.format("""
                Tu es un assistant de fidélité. Génère UNIQUEMENT un template de message SMS court (max 160 chars).
                Utilise ces variables littérales sans les remplacer: [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR].
                Ton: %s
                Secteur cible: %s%s%s
                Score d'incitation (déjà calculé, ne pas recalculer): %.2f/1.0%s
                Langue: %s%s%s
                IMPORTANT: N'inclus aucune donnée personnelle réelle. Retourne uniquement le template.
                """,
                tone, targetSector.name(), eventHint, crossHint, incentiveScore, profileHint,
                languageCode, fewShotBlock, ragContext);
    }

    /** Profil court pour mode rapide — évite d'allonger le prefill CPU. */
    static String truncateProfile(String profile, int maxChars) {
        if (profile == null) {
            return "";
        }
        String trimmed = profile.trim();
        if (trimmed.length() <= maxChars) {
            return trimmed;
        }
        return trimmed.substring(0, Math.max(0, maxChars - 1)) + "…";
    }

    /**
     * Fusionne un événement situationnel imprévu (ex. deuil) avec le calendrier ethno.
     * Le situationnel est placé en tête ; {@link #resolveTone} / few-shots donnent
     * déjà la priorité à FUNERAL sur FESTIVAL.
     */
    public static List<CulturalContext> mergeSituationalEvent(
            List<CulturalContext> calendarEvents,
            String situationalEvent,
            String region) {
        if (situationalEvent == null || situationalEvent.isBlank()) {
            return calendarEvents == null ? List.of() : calendarEvents;
        }
        String type = situationalEvent.trim().toUpperCase();
        if ("NORMAL".equals(type)) {
            return calendarEvents == null ? List.of() : calendarEvents;
        }
        CulturalContext synthetic = syntheticEvent(type, region);
        if (calendarEvents == null || calendarEvents.isEmpty()) {
            return List.of(synthetic);
        }
        // Évite le doublon si le calendrier a déjà le même type
        boolean already = calendarEvents.stream()
                .anyMatch(e -> e.getEventType() != null
                        && type.equalsIgnoreCase(e.getEventType()));
        if (already) {
            // Remonter le type en tête pour cohérence d'affichage
            List<CulturalContext> reordered = new ArrayList<>();
            calendarEvents.stream()
                    .filter(e -> e.getEventType() != null && type.equalsIgnoreCase(e.getEventType()))
                    .forEach(reordered::add);
            calendarEvents.stream()
                    .filter(e -> e.getEventType() == null || !type.equalsIgnoreCase(e.getEventType()))
                    .forEach(reordered::add);
            return reordered;
        }
        List<CulturalContext> merged = new ArrayList<>(calendarEvents.size() + 1);
        merged.add(synthetic);
        merged.addAll(calendarEvents);
        return merged;
    }

    static CulturalContext syntheticEvent(String eventType, String region) {
        CulturalContext ctx = new CulturalContext();
        ctx.setEventType(eventType);
        ctx.setEventName(switch (eventType) {
            case "FUNERAL" -> "Deuil imprévu (contexte situationnel)";
            case "PAYDAY" -> "Jour de paie (situationnel)";
            case "TONTINE" -> "Cotisation tontine (situationnel)";
            default -> "Contexte situationnel " + eventType;
        });
        LocalDate today = LocalDate.now();
        ctx.setStartDate(today);
        ctx.setEndDate(today);
        ctx.setToneVector(switch (eventType) {
            case "FUNERAL" -> "EMPATHETIC";
            case "PAYDAY", "FESTIVAL" -> "FESTIVE";
            case "TONTINE" -> "NEUTRAL";
            default -> "NEUTRAL";
        });
        ctx.setRegion(region == null || region.isBlank() ? "CM" : region);
        return ctx;
    }

    /** Événement pour few-shots : composite prioritaire (PAYDAY_TONTINE, FUNERAL, …). */
    static String resolvePrimaryEventForShots(List<CulturalContext> activeEvents) {
        if (activeEvents == null || activeEvents.isEmpty()) {
            return "NORMAL";
        }
        Set<String> types = activeEvents.stream()
                .map(CulturalContext::getEventType)
                .filter(t -> t != null && !t.isBlank())
                .map(String::toUpperCase)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (types.contains("FUNERAL")) {
            return "FUNERAL";
        }
        if (types.contains("PAYDAY") && types.contains("TONTINE")) {
            return "PAYDAY_TONTINE";
        }
        if (types.contains("PAYDAY") && types.contains("FESTIVAL")) {
            return "PAYDAY";
        }
        return activeEvents.get(0).getEventType() == null
                ? "NORMAL"
                : activeEvents.get(0).getEventType().toUpperCase();
    }

    public String resolveTone(List<CulturalContext> activeEvents) {
        if (activeEvents == null || activeEvents.isEmpty()) {
            return "NEUTRAL";
        }
        Set<String> types = activeEvents.stream()
                .map(CulturalContext::getEventType)
                .filter(t -> t != null && !t.isBlank())
                .map(String::toUpperCase)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (types.contains("FUNERAL")) {
            return "EMPATHETIC";
        }
        if (types.contains("PAYDAY") && types.contains("TONTINE")) {
            return "BALANCED_PAYDAY_TONTINE";
        }
        if (types.contains("PAYDAY") && types.contains("FESTIVAL")) {
            return "FESTIVE_URGENT";
        }
        if (types.contains("FESTIVAL") && types.contains("MARKET_DAY")) {
            return "FESTIVE_MARKET";
        }
        String tone = activeEvents.get(0).getToneVector();
        return tone == null || tone.isBlank() ? "NEUTRAL" : tone;
    }

    static String formatActiveEvents(List<CulturalContext> activeEvents) {
        if (activeEvents == null || activeEvents.isEmpty()) {
            return "";
        }
        return activeEvents.stream()
                .map(CulturalContext::getEventType)
                .filter(t -> t != null && !t.isBlank())
                .map(String::toUpperCase)
                .distinct()
                .collect(Collectors.joining("+"));
    }
}
