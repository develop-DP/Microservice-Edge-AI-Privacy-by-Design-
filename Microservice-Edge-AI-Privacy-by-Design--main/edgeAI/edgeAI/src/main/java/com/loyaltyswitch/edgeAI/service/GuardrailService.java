package com.loyaltyswitch.edgeAI.service;

import io.micrometer.core.instrument.Counter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

@Slf4j
@Service
public class GuardrailService {

    private final Counter guardrailTriggerCounter;

    @Value("${guardrail.pii-pattern}")
    private String piiPatternStr;

    @Value("${guardrail.forbidden-medical-terms}")
    private String forbiddenTermsStr;

    public GuardrailService(Counter guardrailTriggerCounter) {
        this.guardrailTriggerCounter = guardrailTriggerCounter;
    }

    private static final List<String> REQUIRED_VARIABLES = List.of("[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");

    public String validate(String template) {
        if (template == null || template.isBlank()) {
            log.warn("Guardrail: empty template, using fallback");
            return buildFallback();
        }

        // 1. Détection PII
        if (Pattern.compile(piiPatternStr).matcher(template).find()) {
            log.warn("Guardrail: PII detected in template — blocked");
            guardrailTriggerCounter.increment();
            return buildFallback();
        }

        // 2. Termes médicaux interdits
        List<String> forbidden = Arrays.asList(forbiddenTermsStr.split(","));
        String lower = template.toLowerCase();
        for (String term : forbidden) {
            if (lower.contains(term.trim())) {
                log.warn("Guardrail: forbidden medical term '{}' detected — blocked", term);
                guardrailTriggerCounter.increment();
                return buildFallback();
            }
        }

        // 3. Vérification que les variables template sont présentes
        boolean hasVariables = REQUIRED_VARIABLES.stream().anyMatch(template::contains);
        if (!hasVariables) {
            log.warn("Guardrail: no template variables found — injecting defaults");
            guardrailTriggerCounter.increment();
            return template + " [CIVILITE], utilisez vos [SOLDE_POINTS] points chez [NOM_SECTEUR].";
        }

        return template;
    }

    private String buildFallback() {
        return "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!";
    }
}
