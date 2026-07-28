package com.loyaltyswitch.edgeAI.api.dto;

import com.loyaltyswitch.edgeAI.domain.model.OutcomeLabel;

import java.time.Instant;
import java.util.UUID;

public record OutcomeResponse(
        Long id,
        UUID userUuid,
        String featuresJson,
        Double ruleScore,
        Double mlScore,
        double finalScore,
        OutcomeLabel label,
        Instant createdAt,
        String auditHash
) {}
