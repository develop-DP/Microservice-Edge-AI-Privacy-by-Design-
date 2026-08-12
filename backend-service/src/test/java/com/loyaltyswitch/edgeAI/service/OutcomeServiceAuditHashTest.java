package com.loyaltyswitch.edgeAI.service;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class OutcomeServiceAuditHashTest {

    @Test
    void computeAuditHash_is64HexChars() {
        String hash = OutcomeService.computeAuditHash(
                "550e8400-e29b-41d4-a716-446655440000",
                0.72,
                "{\"points_norm\":0.5}",
                Instant.parse("2026-07-27T12:00:00Z")
        );
        assertThat(hash).isNotBlank();
        assertThat(hash).hasSize(64);
        assertThat(hash).matches("[0-9a-f]{64}");
    }

    @Test
    void computeAuditHash_isDeterministic() {
        Instant ts = Instant.parse("2026-07-27T12:00:00Z");
        String a = OutcomeService.computeAuditHash("u1", 0.5, "{}", ts);
        String b = OutcomeService.computeAuditHash("u1", 0.5, "{}", ts);
        String c = OutcomeService.computeAuditHash("u1", 0.51, "{}", ts);
        assertThat(a).isEqualTo(b);
        assertThat(a).isNotEqualTo(c);
    }
}
