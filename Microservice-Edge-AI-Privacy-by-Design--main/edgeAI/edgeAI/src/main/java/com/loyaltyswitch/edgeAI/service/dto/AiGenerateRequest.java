package com.loyaltyswitch.edgeAI.service.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AiGenerateRequest(
        String prompt,
        @JsonProperty("max_tokens") int maxTokens,
        double temperature
) {}
