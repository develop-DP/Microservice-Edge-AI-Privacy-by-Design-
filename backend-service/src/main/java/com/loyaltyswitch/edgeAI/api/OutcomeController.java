package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.OutcomeRequest;
import com.loyaltyswitch.edgeAI.api.dto.OutcomeResponse;
import com.loyaltyswitch.edgeAI.service.OutcomeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/outcomes")
@RequiredArgsConstructor
@Tag(name = "Outcomes", description = "Feedback Zero-PII pour entraînement propension")
public class OutcomeController {

    private final OutcomeService outcomeService;

    @PostMapping
    @Operation(summary = "Enregistre / met à jour un label d'outcome (OPENED, REDEEMED, …)")
    public OutcomeResponse label(@Valid @RequestBody OutcomeRequest request) {
        return outcomeService.label(request);
    }

    @GetMapping(value = "/export", produces = "application/x-ndjson")
    @Operation(summary = "Export JSONL Zero-PII pour train_propensity.py")
    public ResponseEntity<String> export() {
        String body = outcomeService.exportJsonl();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"outcomes.jsonl\"")
                .contentType(MediaType.parseMediaType("application/x-ndjson"))
                .body(body);
    }

    @GetMapping("/tone-stats")
    @Operation(summary = "Agrégats ton × événement × label pour calibration A/B Zero-PII")
    public List<Map<String, Object>> toneStats() {
        return outcomeService.toneCalibrationStats();
    }
}
