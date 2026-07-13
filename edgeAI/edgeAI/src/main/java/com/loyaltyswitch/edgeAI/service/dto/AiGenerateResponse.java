package com.loyaltyswitch.edgeAI.service.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AiGenerateResponse(
        String text,
        @JsonProperty("tokens_used") int tokensUsed,
        @JsonProperty("inference_ms") int inferenceMs
) {}
