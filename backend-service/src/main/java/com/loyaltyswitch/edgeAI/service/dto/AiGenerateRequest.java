package com.loyaltyswitch.edgeAI.service.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AiGenerateRequest(
        String prompt,
        @JsonProperty("max_tokens") int maxTokens,
        double temperature,
        @JsonProperty("top_p") Double topP
) {
    public AiGenerateRequest(String prompt, int maxTokens, double temperature) {
        this(prompt, maxTokens, temperature, null);
    }
}
