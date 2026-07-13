package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import com.loyaltyswitch.edgeAI.service.IncentiveOrchestrator;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/incentive")
@RequiredArgsConstructor
@Tag(name = "Incentive", description = "Edge-AI micro-incentive generation — Zero-PII")
public class IncentiveController {

    private final IncentiveOrchestrator orchestrator;

    @PostMapping
    @Operation(
        summary = "Generate a loyalty incentive template",
        description = "Accepts an anonymised payload (UUID + sector metadata) and returns a message template with placeholder variables. No PII is ever processed."
    )
    public ResponseEntity<IncentiveResponse> generate(@Valid @RequestBody IncentiveRequest request) {
        return ResponseEntity.ok(orchestrator.process(request));
    }
}
