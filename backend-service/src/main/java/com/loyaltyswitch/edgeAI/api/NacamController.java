package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.NacamCatalogResponse;
import com.loyaltyswitch.edgeAI.api.dto.NacamSectionDto;
import com.loyaltyswitch.edgeAI.service.NacamCatalog;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/nacam")
@RequiredArgsConstructor
@Tag(name = "NACAM", description = "Nomenclature des activités du Cameroun (INS Rév.1) — overlay Zero-PII")
public class NacamController {

    private final NacamCatalog catalog;

    @GetMapping
    @Operation(summary = "Lister les 18 sections NACAM (edgeia_sector / classeur1 = null si non spécifié)")
    public NacamCatalogResponse list() {
        return new NacamCatalogResponse(
                "NACAM Rév.1 — INS Cameroun",
                "Champ non spécifié = null. Professions = types d'activité, pas de PII.",
                catalog.list());
    }

    @GetMapping("/{section}")
    @Operation(summary = "Détail d'une section (A–U, M&N, R&S&T)")
    public NacamSectionDto get(@PathVariable String section) {
        return catalog.bySection(section)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Section NACAM inconnue"));
    }
}
