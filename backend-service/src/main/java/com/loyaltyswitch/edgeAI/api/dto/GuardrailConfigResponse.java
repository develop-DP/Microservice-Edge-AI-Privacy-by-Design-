package com.loyaltyswitch.edgeAI.api.dto;

import java.util.List;

public record GuardrailConfigResponse(
        String piiPattern,
        List<String> forbiddenMedicalTerms,
        List<String> requiredVariables,
        String fallbackTemplate
) {}
