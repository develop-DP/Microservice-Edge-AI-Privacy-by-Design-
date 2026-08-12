package com.loyaltyswitch.edgeAI.api.dto;

import jakarta.validation.constraints.*;

import java.util.List;

public record IncentivePresetRequest(
        @NotBlank @Size(max = 32)
        String sourceSector,

        @NotBlank @Size(max = 32)
        String targetSector,

        @NotNull @Min(0) @Max(100_000)
        Integer availablePoints,

        @NotBlank @Size(max = 32)
        String languageCode,

        @NotBlank @Size(max = 16)
        String region,

        @NotEmpty
        List<@NotBlank @Size(max = 32) String> channels,

        @NotBlank @Size(max = 8)
        String sex,

        @NotBlank @Size(max = 16)
        String ageBucket,

        @NotNull
        Boolean fastMode,

        @NotNull
        Boolean skipRag
) {}
