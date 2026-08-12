package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.IncentivePresetRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentivePresetResponse;
import com.loyaltyswitch.edgeAI.service.IncentivePresetService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/settings/incentive-presets")
@RequiredArgsConstructor
@Tag(name = "Settings", description = "Presets opérateur partagés (serveur)")
public class IncentivePresetController {

    private final IncentivePresetService service;

    @GetMapping
    @Operation(summary = "Lire les presets serveur (singleton)")
    public IncentivePresetResponse get() {
        return service.get();
    }

    @PutMapping
    @Operation(summary = "Mettre à jour les presets serveur")
    public IncentivePresetResponse put(@Valid @RequestBody IncentivePresetRequest request) {
        return service.update(request);
    }
}
