package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.CulturalContextRequest;
import com.loyaltyswitch.edgeAI.api.dto.CulturalContextResponse;
import com.loyaltyswitch.edgeAI.service.CulturalContextService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/cultural-events")
@RequiredArgsConstructor
@Tag(name = "Cultural events", description = "Calendrier culturel Zero-PII (ton / scoring)")
public class CulturalContextController {

    private final CulturalContextService service;

    @GetMapping
    @Operation(summary = "Lister les événements culturels")
    public List<CulturalContextResponse> list(
            @RequestParam(required = false) Boolean activeOnly,
            @RequestParam(required = false) String region
    ) {
        if (Boolean.TRUE.equals(activeOnly)) {
            return service.listActive(region);
        }
        return service.listAll();
    }

    @GetMapping("/{id}")
    @Operation(summary = "Détail d'un événement")
    public CulturalContextResponse get(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    @Operation(summary = "Créer un événement culturel")
    public ResponseEntity<CulturalContextResponse> create(@Valid @RequestBody CulturalContextRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Mettre à jour un événement")
    public CulturalContextResponse update(
            @PathVariable Long id,
            @Valid @RequestBody CulturalContextRequest request
    ) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Supprimer un événement")
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
