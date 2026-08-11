package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.ScoringConfigResponse;
import com.loyaltyswitch.edgeAI.api.dto.ScoringConfigUpdateRequest;
import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import com.loyaltyswitch.edgeAI.service.ScoreEngine;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/config")
@RequiredArgsConstructor
@Tag(name = "Config", description = "Paramètres de scoring exposés en lecture")
public class ScoringConfigController {

    private final PropensityProperties propensityProperties;

    @GetMapping("/scoring")
    @Operation(summary = "Formule SI(t) et poids (lecture seule)")
    public ScoringConfigResponse scoring() {
        // Doit rester aligné sur ScoreEngine (poids w_P/w_C/w_Lq + scores événements)
        return new ScoringConfigResponse(
                0.2,
                0.4,
                0.4,
                1.1,
                100,
                500,
                200,
                List.of("camfranglais", "pidgin"),
                Map.of(
                        "PAYDAY", 1.0,
                        "FESTIVAL", 0.95,
                        "BACK_TO_SCHOOL", 0.85,
                        "DIASPORA_RETURN", 0.85,
                        "RAMADAN", 0.8,
                        "MARKET_DAY", 0.75,
                        "HARVEST", 0.7,
                        "TONTINE", 0.45,
                        "FUNERAL", 0.1,
                        "DEFAULT", 0.5
                ),
                Map.of(
                        "PAYDAY", 1.0,
                        "DIASPORA_RETURN", 0.9,
                        "FESTIVAL", 0.9,
                        "HARVEST", 0.8,
                        "MARKET_DAY", 0.7,
                        "RAMADAN", 0.55,
                        "TONTINE", 0.4,
                        "BACK_TO_SCHOOL", 0.35,
                        "FUNERAL", 0.2,
                        "DEFAULT", 0.5
                ),
                ScoreEngine.AGE_MODIFIERS,
                ScoreEngine.SEX_MODIFIERS,
                propensityProperties.getBlendAlpha(),
                "SI = (1−α)·règles_ethno + α·propension_ML ; règles = min(1, (0.2·points + 0.4·calendrier + 0.4·liquidité) × boost × mod_âge × mod_sexe) "
                        + "+ bonus scarcity (+0.15 si liquidité<0.5 et points<100) ou post-salaire (+0.1 si liquidité≥0.9 et calendrier≥0.9)"
        );
    }

    @PutMapping("/scoring")
    @Operation(summary = "Met à jour blendAlpha (0..1)")
    public ScoringConfigResponse updateScoring(@Valid @RequestBody ScoringConfigUpdateRequest request) {
        propensityProperties.setBlendAlpha(request.blendAlpha());
        return scoring();
    }

    @PatchMapping("/scoring")
    @Operation(summary = "Patch blendAlpha (0..1)")
    public ScoringConfigResponse patchScoring(@Valid @RequestBody ScoringConfigUpdateRequest request) {
        propensityProperties.setBlendAlpha(request.blendAlpha());
        return scoring();
    }
}
