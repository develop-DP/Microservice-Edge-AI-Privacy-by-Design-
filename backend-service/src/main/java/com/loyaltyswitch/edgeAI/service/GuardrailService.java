package com.loyaltyswitch.edgeAI.service;

import io.micrometer.core.instrument.Counter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

@Slf4j
@Service
public class GuardrailService {

    public static final List<String> REQUIRED_VARIABLES = List.of(
            "[CIVILITE]", "[SOLDE_POINTS]", "[NOM_SECTEUR]");

    private final Counter guardrailTriggerCounter;

    @Value("${guardrail.pii-pattern}")
    private String piiPatternStr;

    @Value("${guardrail.forbidden-medical-terms}")
    private String forbiddenTermsStr;

    public GuardrailService(Counter guardrailTriggerCounter) {
        this.guardrailTriggerCounter = guardrailTriggerCounter;
    }

    private volatile Pattern piiPattern;
    private volatile List<String> forbiddenTerms;

    private Pattern piiPattern() {
        Pattern compiled = piiPattern;
        if (compiled == null) {
            compiled = Pattern.compile(piiPatternStr);
            piiPattern = compiled;
        }
        return compiled;
    }

    private List<String> forbiddenTerms() {
        List<String> cached = forbiddenTerms;
        if (cached == null) {
            cached = Arrays.stream(forbiddenTermsStr.split(","))
                    .map(String::trim)
                    .filter(t -> !t.isEmpty())
                    .toList();
            forbiddenTerms = cached;
        }
        return cached;
    }

    public String getPiiPattern() {
        return piiPatternStr;
    }

    public List<String> getForbiddenMedicalTerms() {
        return forbiddenTerms();
    }

    public List<String> getRequiredVariables() {
        return REQUIRED_VARIABLES;
    }

    /**
     * Valide un template et expose la raison d'intervention (bac à sable console).
     */
    public CheckResult check(String template) {
        if (template == null || template.isBlank()) {
            return new CheckResult(true, "EMPTY_TEMPLATE", buildFallback());
        }
        CheckResult content = checkContent(template);
        if (content.blocked()) {
            return content;
        }
        boolean hasAllVariables = REQUIRED_VARIABLES.stream().allMatch(template::contains);
        if (!hasAllVariables) {
            guardrailTriggerCounter.increment();
            return new CheckResult(true, "MISSING_TEMPLATE_VARS", buildFallback());
        }
        return new CheckResult(false, null, template);
    }

    /**
     * Contrôle PII / termes interdits pour métadonnées abstraites (pas de placeholders SMS).
     */
    public CheckResult checkContent(String text) {
        if (text == null || text.isBlank()) {
            return new CheckResult(false, null, text);
        }
        if (piiPattern().matcher(text).find()) {
            guardrailTriggerCounter.increment();
            return new CheckResult(true, "PII_DETECTED", buildFallback());
        }
        String lower = text.toLowerCase();
        for (String term : forbiddenTerms()) {
            if (lower.contains(term)) {
                guardrailTriggerCounter.increment();
                return new CheckResult(true, "FORBIDDEN_MEDICAL:" + term, buildFallback());
            }
        }
        return new CheckResult(false, null, text);
    }

    public String validate(String template) {
        return check(template).safeText();
    }

    private String buildFallback() {
        return "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!";
    }

    public record CheckResult(boolean blocked, String reason, String safeText) {}
}
