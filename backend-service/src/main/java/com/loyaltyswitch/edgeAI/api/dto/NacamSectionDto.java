package com.loyaltyswitch.edgeAI.api.dto;

import java.util.List;

/**
 * Section NACAM Rév.1. {@code edgeiaSector} et {@code classeur1} sont {@code null}
 * lorsqu'ils ne sont pas spécifiés (pas d'invention).
 *
 * @param activityTypes exemples de métiers-types (contexte d'activité, jamais persistés comme PII)
 */
public record NacamSectionDto(
        String section,
        String label,
        String nacamCodes,
        List<String> subsectors,
        List<String> activityTypes,
        String edgeiaSector,
        Object classeur1
) {
}
