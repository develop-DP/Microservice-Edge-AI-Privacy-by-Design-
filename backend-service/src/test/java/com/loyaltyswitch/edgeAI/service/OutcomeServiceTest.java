package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.OutcomeRequest;
import com.loyaltyswitch.edgeAI.api.dto.OutcomeResponse;
import com.loyaltyswitch.edgeAI.domain.model.IncentiveOutcome;
import com.loyaltyswitch.edgeAI.domain.model.OutcomeLabel;
import com.loyaltyswitch.edgeAI.domain.model.OutcomePersistenceDeadLetter;
import com.loyaltyswitch.edgeAI.domain.model.TontineProfile;
import com.loyaltyswitch.edgeAI.domain.repository.IncentiveOutcomeRepository;
import com.loyaltyswitch.edgeAI.domain.repository.OutcomePersistenceDeadLetterRepository;
import com.loyaltyswitch.edgeAI.domain.repository.TontineProfileRepository;
import com.loyaltyswitch.edgeAI.service.propensity.PropensityFeatures;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class OutcomeServiceTest {

    private static final String USER = "550e8400-e29b-41d4-a716-446655440000";

    private IncentiveOutcomeRepository outcomeRepository;
    private OutcomePersistenceDeadLetterRepository deadLetterRepository;
    private TontineProfileRepository tontineProfileRepository;
    private Counter failureCounter;
    private OutcomeService service;

    @BeforeEach
    void setUp() {
        outcomeRepository = mock(IncentiveOutcomeRepository.class);
        deadLetterRepository = mock(OutcomePersistenceDeadLetterRepository.class);
        tontineProfileRepository = mock(TontineProfileRepository.class);
        failureCounter = Counter.builder("test.outcome.failure").register(new SimpleMeterRegistry());
        service = new OutcomeService(outcomeRepository, deadLetterRepository,
                tontineProfileRepository, new ObjectMapper(), failureCounter);
    }

    private IncentiveRequest request() {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid(USER);
        r.setAvailablePoints(200);
        return r;
    }

    // ── recordImpression ─────────────────────────────────────────────────────

    @Test
    void recordImpression_persistsScoresAndAuditHash() {
        when(outcomeRepository.save(any(IncentiveOutcome.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        PropensityFeatures features = PropensityFeatures.from(request(), List.of());

        service.recordImpression(request(), features, 0.6, 0.7, 0.65, "FESTIVE", "PAYDAY");

        ArgumentCaptor<IncentiveOutcome> cap = ArgumentCaptor.forClass(IncentiveOutcome.class);
        verify(outcomeRepository).save(cap.capture());
        IncentiveOutcome saved = cap.getValue();
        assertThat(saved.getUserUuid()).isEqualTo(UUID.fromString(USER));
        assertThat(saved.getRuleScore()).isEqualTo(0.6);
        assertThat(saved.getMlScore()).isEqualTo(0.7);
        assertThat(saved.getFinalScore()).isEqualTo(0.65);
        assertThat(saved.getLabel()).isNull();
        assertThat(saved.getAuditHash()).matches("[0-9a-f]{64}");
        assertThat(saved.getFeaturesJson()).contains("\"detected_tone\":\"FESTIVE\"");
        assertThat(saved.getFeaturesJson()).contains("\"active_event_type\":\"PAYDAY\"");
    }

    @Test
    void recordImpressionResilient_retriesThenSucceeds_withoutDeadLetter() {
        when(outcomeRepository.save(any(IncentiveOutcome.class)))
                .thenThrow(new RuntimeException("db down"))
                .thenAnswer(inv -> inv.getArgument(0));

        service.recordImpressionResilient(request(),
                PropensityFeatures.from(request(), List.of()), 0.5, 0.5, 0.5);

        verify(outcomeRepository, times(2)).save(any(IncentiveOutcome.class));
        verify(deadLetterRepository, never()).save(any());
        assertThat(failureCounter.count()).isEqualTo(1.0);
    }

    @Test
    void recordImpressionResilient_movesToDeadLetter_afterAllAttemptsFail() {
        when(outcomeRepository.save(any(IncentiveOutcome.class)))
                .thenThrow(new RuntimeException("db definitively down"));

        service.recordImpressionResilient(request(),
                PropensityFeatures.from(request(), List.of()), 0.5, 0.5, 0.5);

        verify(outcomeRepository, times(3)).save(any(IncentiveOutcome.class));
        ArgumentCaptor<OutcomePersistenceDeadLetter> cap =
                ArgumentCaptor.forClass(OutcomePersistenceDeadLetter.class);
        verify(deadLetterRepository).save(cap.capture());
        assertThat(cap.getValue().getAttemptCount()).isEqualTo(3);
        assertThat(cap.getValue().getErrorMessage()).contains("db definitively down");
        assertThat(cap.getValue().getPayloadJson()).contains(USER);
        assertThat(failureCounter.count()).isEqualTo(3.0);
    }

    // ── label ────────────────────────────────────────────────────────────────

    @Test
    void label_updatesExistingOutcome() {
        IncentiveOutcome existing = new IncentiveOutcome();
        existing.setUserUuid(UUID.fromString(USER));
        existing.setFeaturesJson("{}");
        existing.setFinalScore(0.4);
        existing.setCreatedAt(Instant.now());
        when(outcomeRepository.findById(42L)).thenReturn(Optional.of(existing));
        when(outcomeRepository.save(any(IncentiveOutcome.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        OutcomeResponse resp = service.label(
                new OutcomeRequest(UUID.fromString(USER), 42L, OutcomeLabel.REDEEMED));

        assertThat(resp.label()).isEqualTo(OutcomeLabel.REDEEMED);
        assertThat(resp.userUuid()).isEqualTo(UUID.fromString(USER));
    }

    @Test
    void label_rejectsUserMismatch() {
        IncentiveOutcome existing = new IncentiveOutcome();
        existing.setUserUuid(UUID.randomUUID());
        when(outcomeRepository.findById(42L)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.label(
                new OutcomeRequest(UUID.fromString(USER), 42L, OutcomeLabel.OPENED)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("mismatch");
    }

    @Test
    void label_rejectsUnknownOutcome() {
        when(outcomeRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.label(
                new OutcomeRequest(UUID.fromString(USER), 99L, OutcomeLabel.OPENED)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("not found");
    }

    @Test
    void label_withoutOutcomeId_createsStandaloneLabeledOutcome() {
        when(outcomeRepository.save(any(IncentiveOutcome.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        OutcomeResponse resp = service.label(
                new OutcomeRequest(UUID.fromString(USER), null, OutcomeLabel.IGNORED));

        assertThat(resp.label()).isEqualTo(OutcomeLabel.IGNORED);
        assertThat(resp.auditHash()).matches("[0-9a-f]{64}");
    }

    // ── export / stats ───────────────────────────────────────────────────────

    private IncentiveOutcome outcome(String tone, String event, OutcomeLabel label) {
        IncentiveOutcome o = new IncentiveOutcome();
        o.setUserUuid(UUID.fromString(USER));
        o.setFeaturesJson("{}");
        o.setRuleScore(0.5);
        o.setMlScore(0.5);
        o.setFinalScore(0.5);
        o.setDetectedTone(tone);
        o.setActiveEventType(event);
        o.setLabel(label);
        o.setCreatedAt(Instant.parse("2026-08-01T10:00:00Z"));
        o.setAuditHash("a".repeat(64));
        return o;
    }

    @Test
    void exportJsonl_producesOneLinePerOutcome() {
        when(outcomeRepository.findTop5000ByOrderByCreatedAtDesc())
                .thenReturn(List.of(
                        outcome("FESTIVE", "PAYDAY", OutcomeLabel.REDEEMED),
                        outcome(null, null, null)));

        String jsonl = service.exportJsonl();

        String[] lines = jsonl.strip().split("\n");
        assertThat(lines).hasSize(2);
        assertThat(jsonl).contains("\"audit_hash\"");
        assertThat(jsonl).contains("\"label\":\"REDEEMED\"");
    }

    @Test
    void toneCalibrationStats_aggregatesByToneAndEvent() {
        when(outcomeRepository.findTop5000ByOrderByCreatedAtDesc())
                .thenReturn(List.of(
                        outcome("FESTIVE", "PAYDAY", OutcomeLabel.REDEEMED),
                        outcome("FESTIVE", "PAYDAY", OutcomeLabel.IGNORED),
                        outcome(null, null, null)));

        var stats = service.toneCalibrationStats();

        assertThat(stats).hasSize(2);
        var festive = stats.stream()
                .filter(m -> "FESTIVE".equals(m.get("detected_tone")))
                .findFirst().orElseThrow();
        assertThat(festive.get("impressions")).isEqualTo(2L);
        assertThat(festive.get("labeled")).isEqualTo(2L);
        assertThat(festive.get("positive")).isEqualTo(1L);
        assertThat(festive.get("positive_rate")).isEqualTo(0.5);
        var unknown = stats.stream()
                .filter(m -> "UNKNOWN".equals(m.get("detected_tone")))
                .findFirst().orElseThrow();
        assertThat(unknown.get("positive_rate")).isNull();
    }

    // ── tontine upsert ───────────────────────────────────────────────────────

    @Test
    void upsertTontine_skipsWhenNoTontineData() {
        service.upsertTontineFromRequest(request());
        verifyNoInteractions(tontineProfileRepository);
    }

    @Test
    void upsertTontine_savesProfileWhenMember() {
        IncentiveRequest r = request();
        r.setTontineMember(true);
        when(tontineProfileRepository.findById(UUID.fromString(USER)))
                .thenReturn(Optional.empty());

        service.upsertTontineFromRequest(r);

        ArgumentCaptor<TontineProfile> cap = ArgumentCaptor.forClass(TontineProfile.class);
        verify(tontineProfileRepository).save(cap.capture());
        assertThat(cap.getValue().getUserUuid()).isEqualTo(UUID.fromString(USER));
        assertThat(cap.getValue().isTontineMember()).isTrue();
    }
}
