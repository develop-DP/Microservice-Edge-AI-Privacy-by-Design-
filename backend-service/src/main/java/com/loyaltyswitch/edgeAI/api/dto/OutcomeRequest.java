package com.loyaltyswitch.edgeAI.api.dto;

import com.loyaltyswitch.edgeAI.domain.model.OutcomeLabel;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record OutcomeRequest(
        @NotNull UUID userUuid,
        Long outcomeId,
        @NotNull OutcomeLabel label
) {}
