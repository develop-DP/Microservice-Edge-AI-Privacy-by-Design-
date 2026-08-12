package com.loyaltyswitch.edgeAI.api.dto;

import java.time.Instant;
import java.util.List;

public record IncentivePresetResponse(
        String sourceSector,
        String targetSector,
        int availablePoints,
        String languageCode,
        String region,
        List<String> channels,
        String sex,
        String ageBucket,
        boolean fastMode,
        boolean skipRag,
        Instant updatedAt
) {}
