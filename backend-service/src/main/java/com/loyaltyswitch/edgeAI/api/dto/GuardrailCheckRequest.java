package com.loyaltyswitch.edgeAI.api.dto;

import jakarta.validation.constraints.NotBlank;

public record GuardrailCheckRequest(
        @NotBlank String text
) {}
