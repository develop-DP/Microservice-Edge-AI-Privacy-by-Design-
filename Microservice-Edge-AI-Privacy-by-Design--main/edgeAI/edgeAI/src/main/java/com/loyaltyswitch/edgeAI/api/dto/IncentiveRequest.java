package com.loyaltyswitch.edgeAI.api.dto;

import com.loyaltyswitch.edgeAI.domain.model.Sector;
import jakarta.validation.constraints.*;
import lombok.Data;

@Data
public class IncentiveRequest {

    @NotBlank
    @Pattern(
        regexp = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
        message = "must be a valid UUID"
    )
    private String userUuid;

    @NotNull
    private Sector sourceSector;      // secteur de l'interaction courante

    @NotNull
    private Sector targetSector;      // secteur cible de l'incitation

    @Min(0)
    private int availablePoints;

    @NotBlank
    @Pattern(
        regexp = "^(fr|en|camfranglais|pidgin)$",
        message = "must be one of: fr, en, camfranglais, pidgin"
    )
    private String languageCode;

    private String region = "CM";     // région pour le contexte culturel
}
