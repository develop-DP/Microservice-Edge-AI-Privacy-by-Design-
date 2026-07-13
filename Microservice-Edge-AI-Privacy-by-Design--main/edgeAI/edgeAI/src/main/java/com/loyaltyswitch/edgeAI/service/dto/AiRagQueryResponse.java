package com.loyaltyswitch.edgeAI.service.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record AiRagQueryResponse(
        @JsonProperty("context_chunks") List<String> contextChunks,
        @JsonProperty("retrieved_count") int retrievedCount
) {}
