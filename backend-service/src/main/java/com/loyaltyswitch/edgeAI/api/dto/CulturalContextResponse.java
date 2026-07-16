package com.loyaltyswitch.edgeAI.api.dto;

import java.time.LocalDate;

public record CulturalContextResponse(
        Long id,
        String eventType,
        String eventName,
        LocalDate startDate,
        LocalDate endDate,
        String toneVector,
        String region,
        boolean activeToday
) {}
