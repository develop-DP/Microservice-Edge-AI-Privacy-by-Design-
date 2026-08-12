package com.loyaltyswitch.edgeAI.api.dto;

import java.util.List;

public record NacamCatalogResponse(
        String title,
        String policy,
        List<NacamSectionDto> sections
) {
}
