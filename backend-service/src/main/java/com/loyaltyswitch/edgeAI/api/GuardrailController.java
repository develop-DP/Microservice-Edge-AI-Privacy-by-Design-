package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.GuardrailCheckRequest;
import com.loyaltyswitch.edgeAI.api.dto.GuardrailCheckResponse;
import com.loyaltyswitch.edgeAI.api.dto.GuardrailConfigResponse;
import com.loyaltyswitch.edgeAI.service.GuardrailService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/guardrails")
@RequiredArgsConstructor
@Tag(name = "Guardrails", description = "Règles Zero-PII — lecture + bac à sable")
public class GuardrailController {

    private final GuardrailService guardrailService;

    @GetMapping("/config")
    @Operation(summary = "Configuration guardrails active")
    public GuardrailConfigResponse config() {
        return new GuardrailConfigResponse(
                guardrailService.getPiiPattern(),
                guardrailService.getForbiddenMedicalTerms(),
                guardrailService.getRequiredVariables(),
                "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!"
        );
    }

    @PostMapping("/check")
    @Operation(summary = "Tester un template contre les guardrails")
    public GuardrailCheckResponse check(@Valid @RequestBody GuardrailCheckRequest request) {
        GuardrailService.CheckResult result = guardrailService.check(request.text());
        return new GuardrailCheckResponse(result.blocked(), result.reason(), result.safeText());
    }
}
