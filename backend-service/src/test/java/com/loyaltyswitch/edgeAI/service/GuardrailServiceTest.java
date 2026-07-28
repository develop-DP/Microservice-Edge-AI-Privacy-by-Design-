package com.loyaltyswitch.edgeAI.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;

class GuardrailServiceTest {

    private GuardrailService guardrailService;

    private static final String FALLBACK = "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!";

    @BeforeEach
    void setUp() {
        Counter counter = Counter.builder("test.guardrail").register(new SimpleMeterRegistry());
        guardrailService = new GuardrailService(counter);
        ReflectionTestUtils.setField(guardrailService, "piiPatternStr",
                "(\\b\\d{9}\\b|\\b[A-Z][a-z]+\\s[A-Z][a-z]+\\b|\\+237\\d{9}\\b|\\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\b)");
        ReflectionTestUtils.setField(guardrailService, "forbiddenTermsStr",
                "diagnostic,prescription,posologie,traitement,pathologie,cancer,diabète,diabete,vih,prescri,médicament,medicament");
    }

    @Test
    void validTemplate_passesThrough() {
        String input = "Bonjour [CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]!";
        assertThat(guardrailService.validate(input)).isEqualTo(input);
    }

    @Test
    void piiPhoneNumber_isBlocked() {
        String input = "Appelez le +237699123456 pour vos [SOLDE_POINTS] points [CIVILITE] chez [NOM_SECTEUR].";
        assertThat(guardrailService.validate(input)).isEqualTo(FALLBACK);
    }

    @Test
    void piiFullName_isBlocked() {
        // Pilier B CDC : Zero-PII — aucun nom réel ne doit passer
        String input = "Bonjour Jean Dupont, vos [SOLDE_POINTS] points [CIVILITE] chez [NOM_SECTEUR].";
        assertThat(guardrailService.validate(input)).isEqualTo(FALLBACK);
    }

    @Test
    void piiEmail_isBlocked() {
        String input = "Contactez user@example.com pour vos [SOLDE_POINTS] points [CIVILITE] chez [NOM_SECTEUR].";
        assertThat(guardrailService.validate(input)).isEqualTo(FALLBACK);
    }

    @Test
    void forbiddenMedicalTerm_isBlocked() {
        // Pilier D CDC : guardrail bloque terminologie médicale non autorisée
        String input = "Votre diagnostic est prêt. [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]";
        assertThat(guardrailService.validate(input)).isEqualTo(FALLBACK);
    }

    @Test
    void allForbiddenMedicalTerms_areBlocked() {
        // Pilier D CDC : tous les termes médicaux interdits
        for (String term : new String[]{"diagnostic", "prescription", "posologie", "traitement", "pathologie",
                "cancer", "diabète", "vih", "médicament"}) {
            String input = "Votre " + term + " [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]";
            assertThat(guardrailService.validate(input))
                    .as("Term '%s' should be blocked", term)
                    .isEqualTo(FALLBACK);
        }
    }

    @Test
    void emptyTemplate_returnsFallback() {
        assertThat(guardrailService.validate("")).isEqualTo(FALLBACK);
        assertThat(guardrailService.validate(null)).isEqualTo(FALLBACK);
    }

    @Test
    void templateWithoutAllVariables_returnsFallback() {
        String input = "Profitez de nos offres spéciales aujourd'hui!";
        assertThat(guardrailService.validate(input)).isEqualTo(FALLBACK);
    }

    @Test
    void templateMissingOneVariable_returnsFallback() {
        String input = "[CIVILITE], vos points chez [NOM_SECTEUR]!";
        assertThat(guardrailService.validate(input)).isEqualTo(FALLBACK);
    }

    @Test
    void outputTemplate_neverContainsRealPii() {
        // Pilier B CDC : démonstration étanchéité Zero-PII
        String[] piiAttempts = {
            "Jean Dupont a [SOLDE_POINTS] points chez [NOM_SECTEUR] [CIVILITE]",
            "+237699000000 [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]",
            "123456789 [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]",
            "user@example.com [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]"
        };
        for (String attempt : piiAttempts) {
            String result = guardrailService.validate(attempt);
            assertThat(result).doesNotContain("Jean", "Dupont", "+237699000000", "123456789", "user@example.com");
        }
    }
}
