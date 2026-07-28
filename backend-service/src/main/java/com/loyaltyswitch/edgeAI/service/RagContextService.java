package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.service.dto.AiRagQueryRequest;
import com.loyaltyswitch.edgeAI.service.dto.AiRagQueryResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class RagContextService {

    private final RestClient aiRestClient;
    private final FewShotLibrary fewShotLibrary;

    /**
     * Retrieves cultural context chunks via the AI service {@code POST /rag/query}.
     * Default AI backend is lexicon-local; Qdrant is optional when enabled on ai-service.
     * Results are cached by sector+language for 5 minutes (Redis).
     */
    @Cacheable(value = "rag-context", key = "#sector.name() + '-' + #languageCode")
    public List<String> retrieveContext(Sector sector, String languageCode) {
        try {
            AiRagQueryResponse response = aiRestClient.post()
                    .uri("/rag/query")
                    .body(new AiRagQueryRequest(
                            "loyalty incentive message tontine payday marché liquidité",
                            sector.name(),
                            languageCode,
                            3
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

    /**
     * Construit le prompt enrichi. Les chunks RAG sont passés explicitement pour que
     * {@link #retrieveContext} reste cachable via le proxy Spring ({@code @Cacheable}
     * est court-circuité sur un appel {@code this.*}).
     * Few-shots (8–10) sélectionnés par secteur / langue / événement.
     * Le score SI(t) est informatif uniquement — le modèle ne doit pas le recalculer.
     */
    public String buildEnrichedPrompt(Sector targetSector, String languageCode,
                                      List<CulturalContext> activeEvents, double incentiveScore,
                                      List<String> contextChunks, String userProfile) {
        String tone = resolveTone(activeEvents);
        List<String> chunks = contextChunks == null ? List.of() : contextChunks;
        String eventType = activeEvents.isEmpty() ? "NORMAL" : activeEvents.get(0).getEventType();

        List<String> shots = fewShotLibrary.select(targetSector, languageCode, eventType);
        String fewShotBlock = "";
        if (!shots.isEmpty()) {
            fewShotBlock = "\nExemples (few-shot Zero-PII):\n"
                    + String.join("\n", shots.stream().map(s -> "- " + s).toList());
        }

        boolean vernacular = "camfranglais".equalsIgnoreCase(languageCode)
                || "pidgin".equalsIgnoreCase(languageCode);
        String ragContext;
        if (chunks.isEmpty()) {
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
        String eventHint = activeEvents.isEmpty() ? "" :
                " [Contexte: " + activeEvents.get(0).getEventType() + "]";

        String profileHint = (userProfile == null || userProfile.isBlank()) ? "" :
                "\nProfil (Zero-PII): " + userProfile
                + "\nAdapte le ton et l'accroche à ce profil, sans jamais citer ces étiquettes.";

        return String.format("""
                Tu es un assistant de fidélité. Génère UNIQUEMENT un template de message SMS court (max 160 chars).
                Utilise ces variables littérales sans les remplacer: [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR].
                Ton: %s
                Secteur cible: %s%s
                Score d'incitation (déjà calculé, ne pas recalculer): %.2f/1.0%s
                Langue: %s%s%s
                IMPORTANT: N'inclus aucune donnée personnelle réelle. Retourne uniquement le template.
                """,
                tone, targetSector.name(), eventHint, incentiveScore, profileHint,
                languageCode, fewShotBlock, ragContext);
    }

    public String resolveTone(List<CulturalContext> activeEvents) {
        if (activeEvents.isEmpty()) return "NEUTRAL";
        return activeEvents.get(0).getToneVector();
    }
}
