package com.loyaltyswitch.edgeAI.service.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record AiRagQueryRequest(
        String query,
        String sector,
        @JsonProperty("language_code") String languageCode,
        @JsonProperty("top_k") int topK
) {}
