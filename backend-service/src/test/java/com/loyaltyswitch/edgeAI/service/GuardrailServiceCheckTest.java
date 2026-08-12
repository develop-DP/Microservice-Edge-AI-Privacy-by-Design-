package com.loyaltyswitch.edgeAI.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;

class GuardrailServiceCheckTest {

    private GuardrailService guardrailService;

    @BeforeEach
    void setUp() {
        Counter counter = Counter.builder("test.guardrail").register(new SimpleMeterRegistry());
        guardrailService = new GuardrailService(counter);
        ReflectionTestUtils.setField(guardrailService, "piiPatternStr",
                "(\\b\\d{9}\\b|\\b[A-Z][a-z]+\\s[A-Z][a-z]+\\b|\\+237\\d{9}\\b|\\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\b)");
        ReflectionTestUtils.setField(guardrailService, "forbiddenTermsStr",
                "diagnostic,prescription,posologie,traitement,pathologie");
    }

    @Test
    void check_ok_whenTemplateClean() {
        var r = guardrailService.check("[CIVILITE] points [SOLDE_POINTS] chez [NOM_SECTEUR]");
        assertThat(r.blocked()).isFalse();
        assertThat(r.reason()).isNull();
    }

    @Test
    void check_blocksPii() {
        var r = guardrailService.check("Appelez +237612345678 pour [SOLDE_POINTS]");
        assertThat(r.blocked()).isTrue();
        assertThat(r.reason()).isEqualTo("PII_DETECTED");
    }

    @Test
    void check_blocksMissingVars() {
        var r = guardrailService.check("Offre spéciale sans placeholders");
        assertThat(r.blocked()).isTrue();
        assertThat(r.reason()).isEqualTo("MISSING_TEMPLATE_VARS");
    }

    @Test
    void checkContent_allowsAbstractMetadataCodes() {
        assertThat(guardrailService.checkContent("CM").blocked()).isFalse();
        assertThat(guardrailService.checkContent("BASSIN_CONGO").blocked()).isFalse();
        assertThat(guardrailService.checkContent("camfranglais").blocked()).isFalse();
    }

    @Test
    void checkContent_blocksPiiInMetadata() {
        var r = guardrailService.checkContent("Jean Dupont");
        assertThat(r.blocked()).isTrue();
        assertThat(r.reason()).isEqualTo("PII_DETECTED");
    }
}
