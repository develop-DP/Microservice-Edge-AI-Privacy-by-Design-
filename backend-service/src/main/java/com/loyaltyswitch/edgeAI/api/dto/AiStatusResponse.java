package com.loyaltyswitch.edgeAI.api.dto;

import java.time.Instant;

public record AiStatusResponse(
        String state,
        boolean ready,
        String message,
        Instant lastStateChangeAt
) {
}
