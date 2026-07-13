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
                            "loyalty incentive message",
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
     */
    public String buildEnrichedPrompt(Sector targetSector, String languageCode,
                                      List<CulturalContext> activeEvents, double incentiveScore,
                                      List<String> contextChunks) {
        String tone = resolveTone(activeEvents);
        List<String> chunks = contextChunks == null ? List.of() : contextChunks;
        String ragContext = chunks.isEmpty() ? "" :
                "\nContexte culturel:\n" + String.join("\n", chunks);
        String eventHint = activeEvents.isEmpty() ? "" :
                " [Contexte: " + activeEvents.get(0).getEventType() + "]";

        return String.format("""
                Tu es un assistant de fidélité. Génère UNIQUEMENT un template de message SMS court (max 160 chars).
                Utilise ces variables littérales sans les remplacer: [CIVILITE], [SOLDE_POINTS], [NOM_SECTEUR].
                Ton: %s
                Secteur cible: %s%s
                Score d'incitation: %.2f/1.0
                Langue: %s%s
                IMPORTANT: N'inclus aucune donnée personnelle réelle. Retourne uniquement le template.
                """,
                tone, targetSector.name(), eventHint, incentiveScore, languageCode, ragContext);
    }

    public String resolveTone(List<CulturalContext> activeEvents) {
        if (activeEvents.isEmpty()) return "NEUTRAL";
        return activeEvents.get(0).getToneVector();
    }
}
