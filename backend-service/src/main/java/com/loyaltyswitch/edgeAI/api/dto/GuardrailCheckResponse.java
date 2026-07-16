package com.loyaltyswitch.edgeAI.api.dto;

public record GuardrailCheckResponse(
        boolean blocked,
        String reason,
        String safeText
) {}
