package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.ScoringConfigResponse;
import com.loyaltyswitch.edgeAI.service.ScoreEngine;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/config")
@Tag(name = "Config", description = "Paramètres de scoring exposés en lecture")
public class ScoringConfigController {

    @GetMapping("/scoring")
    @Operation(summary = "Formule SI(t) et poids (lecture seule)")
    public ScoringConfigResponse scoring() {
        return new ScoringConfigResponse(
                0.4,
                0.3,
                0.3,
                1.1,
                100,
                500,
                200,
                List.of("camfranglais", "pidgin"),
                Map.of(
                        "PAYDAY", 1.0,
                        "TONTINE", 0.9,
                        "MARKET_DAY", 0.7,
                        "FUNERAL", 0.1,
                        "DEFAULT", 0.5
                ),
                Map.of(
                        "PAYDAY", 1.0,
                        "TONTINE", 0.85,
                        "MARKET_DAY", 0.65,
                        "FUNERAL", 0.2,
                        "DEFAULT", 0.5
                ),
                ScoreEngine.AGE_MODIFIERS,
                ScoreEngine.SEX_MODIFIERS,
                "SI(t) = min(1, (0.4·points + 0.3·calendrier + 0.3·liquidité) × boost_vernaculaire × mod_âge × mod_sexe)"
        );
    }
}
