package com.loyaltyswitch.edgeAI.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CulturalContextRequest(
        @NotBlank @Size(max = 64)
        String eventType,

        @NotBlank @Size(max = 255)
        String eventName,

        @NotNull
        LocalDate startDate,

        @NotNull
        LocalDate endDate,

        @NotBlank
        @Pattern(regexp = "EMPATHETIC|FESTIVE|NEUTRAL|URGENT")
        String toneVector,

        @NotBlank @Size(max = 32)
        String region
) {}
