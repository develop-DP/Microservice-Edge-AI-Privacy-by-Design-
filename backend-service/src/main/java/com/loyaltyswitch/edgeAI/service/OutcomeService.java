package com.loyaltyswitch.edgeAI.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.OutcomeRequest;
import com.loyaltyswitch.edgeAI.api.dto.OutcomeResponse;
import com.loyaltyswitch.edgeAI.domain.model.IncentiveOutcome;
import com.loyaltyswitch.edgeAI.domain.model.OutcomePersistenceDeadLetter;
import com.loyaltyswitch.edgeAI.domain.model.TontineProfile;
import com.loyaltyswitch.edgeAI.domain.repository.IncentiveOutcomeRepository;
import com.loyaltyswitch.edgeAI.domain.repository.OutcomePersistenceDeadLetterRepository;
import com.loyaltyswitch.edgeAI.domain.repository.TontineProfileRepository;
import com.loyaltyswitch.edgeAI.service.propensity.PropensityFeatures;
import io.micrometer.core.instrument.Counter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class OutcomeService {

    private final IncentiveOutcomeRepository outcomeRepository;
    private final OutcomePersistenceDeadLetterRepository deadLetterRepository;
    private final TontineProfileRepository tontineProfileRepository;
    private final ObjectMapper objectMapper;
    private final Counter outcomePersistenceFailureCounter;

    @Transactional
    public void upsertTontineFromRequest(IncentiveRequest request) {
        if (request.getTontineMember() == null && request.getTontinePhase() == null) {
            return;
        }
        UUID uuid = UUID.fromString(request.getUserUuid());
        TontineProfile profile = tontineProfileRepository.findById(uuid).orElseGet(TontineProfile::new);
        profile.setUserUuid(uuid);
        profile.setTontineMember(Boolean.TRUE.equals(request.getTontineMember()));
        profile.setTontineDow(request.getTontineDow());
        profile.setDaysToNextTontine(request.getDaysToNextTontine());
        profile.setTontinePhase(request.getTontinePhase());
        profile.setTontineFreq(request.getTontineFreq());
        tontineProfileRepository.save(profile);
    }

    @Transactional
    public IncentiveOutcome recordImpression(IncentiveRequest request,
                                             PropensityFeatures features,
                                             double ruleScore,
                                             double mlScore,
                                             double finalScore) {
        return recordImpression(request, features, ruleScore, mlScore, finalScore, null, null);
    }

    @Transactional
    public IncentiveOutcome recordImpression(IncentiveRequest request,
                                             PropensityFeatures features,
                                             double ruleScore,
                                             double mlScore,
                                             double finalScore,
                                             String detectedTone,
                                             String activeEventType) {
        Instant now = Instant.now();
        String featuresJson = toJsonWithMeta(features, detectedTone, activeEventType);
        IncentiveOutcome outcome = new IncentiveOutcome();
        outcome.setUserUuid(UUID.fromString(request.getUserUuid()));
        outcome.setFeaturesJson(featuresJson);
        outcome.setRuleScore(ruleScore);
        outcome.setMlScore(mlScore);
        outcome.setFinalScore(finalScore);
        outcome.setDetectedTone(detectedTone);
        outcome.setActiveEventType(activeEventType);
        outcome.setLabel(null);
        outcome.setCreatedAt(now);
        outcome.setAuditHash(computeAuditHash(request.getUserUuid(), finalScore, featuresJson, now));
        return outcomeRepository.save(outcome);
    }

    @Transactional
    public void recordImpressionResilient(IncentiveRequest request,
                                          PropensityFeatures features,
                                          double ruleScore,
                                          double mlScore,
                                          double finalScore) {
        recordImpressionResilientReturningId(request, features, ruleScore, mlScore, finalScore, null, null);
    }

    @Transactional
    public void recordImpressionResilient(IncentiveRequest request,
                                          PropensityFeatures features,
                                          double ruleScore,
                                          double mlScore,
                                          double finalScore,
                                          String detectedTone,
                                          String activeEventType) {
        recordImpressionResilientReturningId(
                request, features, ruleScore, mlScore, finalScore, detectedTone, activeEventType);
    }

    /**
     * Comme {@link #recordImpressionResilient} mais retourne l'id persisté (ou null si échec).
     * Permet au frontend de labelliser l'impression (outcomes feedback).
     */
    @Transactional
    public Long recordImpressionResilientReturningId(IncentiveRequest request,
                                                     PropensityFeatures features,
                                                     double ruleScore,
                                                     double mlScore,
                                                     double finalScore,
                                                     String detectedTone,
                                                     String activeEventType) {
        int maxAttempts = 3;
        Exception last = null;
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                IncentiveOutcome saved = recordImpression(request, features, ruleScore, mlScore, finalScore,
                        detectedTone, activeEventType);
                return saved.getId();
            } catch (Exception ex) {
                last = ex;
                outcomePersistenceFailureCounter.increment();
                log.warn("Outcome persistence attempt {}/{} failed: {}", attempt, maxAttempts, ex.getMessage());
                if (attempt < maxAttempts) {
                    sleepQuietly(200L * attempt);
                }
            }
        }
        saveDeadLetter(request, features, ruleScore, mlScore, finalScore, maxAttempts, last);
        return null;
    }

    static String computeAuditHash(String userUuid, double finalScore, String featuresCanonicalJson, Instant timestamp) {
        String payload = userUuid
                + "|"
                + Double.toString(finalScore)
                + "|"
                + (featuresCanonicalJson == null ? "{}" : featuresCanonicalJson)
                + "|"
                + timestamp.toString();
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    @Transactional
    public OutcomeResponse label(OutcomeRequest request) {
        IncentiveOutcome outcome;
        if (request.outcomeId() != null) {
            outcome = outcomeRepository.findById(request.outcomeId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "outcome not found"));
            if (!outcome.getUserUuid().equals(request.userUuid())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "userUuid mismatch");
            }
        } else {
            outcome = new IncentiveOutcome();
            outcome.setUserUuid(request.userUuid());
            outcome.setFeaturesJson("{}");
            outcome.setFinalScore(0.0);
            Instant now = Instant.now();
            outcome.setCreatedAt(now);
            outcome.setAuditHash(computeAuditHash(
                    request.userUuid().toString(), 0.0, "{}", now));
        }
        outcome.setLabel(request.label());
        return toResponse(outcomeRepository.save(outcome));
    }

    @Transactional(readOnly = true)
    public String exportJsonl() {
        List<IncentiveOutcome> rows = outcomeRepository.findTop5000ByOrderByCreatedAtDesc();
        StringBuilder sb = new StringBuilder();
        for (int i = rows.size() - 1; i >= 0; i--) {
            IncentiveOutcome o = rows.get(i);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", o.getId());
            row.put("user_uuid", o.getUserUuid().toString());
            row.put("features_json", o.getFeaturesJson());
            row.put("rule_score", o.getRuleScore());
            row.put("ml_score", o.getMlScore());
            row.put("final_score", o.getFinalScore());
            row.put("label", o.getLabel() == null ? null : o.getLabel().name());
            row.put("detected_tone", o.getDetectedTone());
            row.put("active_event_type", o.getActiveEventType());
            row.put("created_at", o.getCreatedAt() == null ? Instant.now().toString() : o.getCreatedAt().toString());
            row.put("audit_hash", o.getAuditHash());
            try {
                sb.append(objectMapper.writeValueAsString(row)).append('\n');
            } catch (JsonProcessingException e) {
                log.warn("Skip outcome {}: {}", o.getId(), e.getMessage());
            }
        }
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> toneCalibrationStats() {
        List<IncentiveOutcome> rows = outcomeRepository.findTop5000ByOrderByCreatedAtDesc();
        Map<String, long[]> agg = new LinkedHashMap<>();
        for (IncentiveOutcome o : rows) {
            String tone = o.getDetectedTone() == null || o.getDetectedTone().isBlank()
                    ? "UNKNOWN" : o.getDetectedTone();
            String event = o.getActiveEventType() == null || o.getActiveEventType().isBlank()
                    ? "NONE" : o.getActiveEventType();
            String key = tone + "|" + event;
            long[] c = agg.computeIfAbsent(key, k -> new long[3]);
            c[0]++;
            if (o.getLabel() != null) {
                c[2]++;
                String lab = o.getLabel().name();
                if ("OPENED".equals(lab) || "REDEEMED".equals(lab)) {
                    c[1]++;
                }
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<String, long[]> e : agg.entrySet()) {
            String[] parts = e.getKey().split("\\|", 2);
            long[] c = e.getValue();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("detected_tone", parts[0]);
            row.put("active_event_type", parts.length > 1 ? parts[1] : "NONE");
            row.put("impressions", c[0]);
            row.put("labeled", c[2]);
            row.put("positive", c[1]);
            row.put("positive_rate", c[2] == 0 ? null : (double) c[1] / (double) c[2]);
            out.add(row);
        }
        return out;
    }

    private String toJson(PropensityFeatures features) {
        try {
            return objectMapper.writeValueAsString(features.toMap());
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }

    private String toJsonWithMeta(PropensityFeatures features, String tone, String eventType) {
        try {
            Map<String, Object> m = new LinkedHashMap<>(features == null
                    ? Map.of()
                    : features.toMap());
            if (tone != null && !tone.isBlank()) {
                m.put("detected_tone", tone);
            }
            if (eventType != null && !eventType.isBlank()) {
                m.put("active_event_type", eventType);
            }
            return objectMapper.writeValueAsString(m);
        } catch (JsonProcessingException e) {
            return toJson(features);
        }
    }

    private void saveDeadLetter(IncentiveRequest request,
                                PropensityFeatures features,
                                double ruleScore,
                                double mlScore,
                                double finalScore,
                                int attempts,
                                Exception failure) {
        OutcomePersistenceDeadLetter deadLetter = new OutcomePersistenceDeadLetter();
        deadLetter.setPayloadJson(buildDeadLetterPayload(request, features, ruleScore, mlScore, finalScore));
        String error = failure == null ? "unknown persistence error" : failure.getMessage();
        deadLetter.setErrorMessage(error == null || error.isBlank() ? "unknown persistence error" : error);
        deadLetter.setAttemptCount(attempts);
        deadLetter.setCreatedAt(Instant.now());
        deadLetterRepository.save(deadLetter);
        log.error("Outcome persistence moved to dead-letter after {} attempts", attempts, failure);
    }

    private String buildDeadLetterPayload(IncentiveRequest request,
                                          PropensityFeatures features,
                                          double ruleScore,
                                          double mlScore,
                                          double finalScore) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("user_uuid", request.getUserUuid());
        payload.put("rule_score", ruleScore);
        payload.put("ml_score", mlScore);
        payload.put("final_score", finalScore);
        payload.put("features_json", features == null ? "{}" : toJson(features));
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            return "{\"serialization\":\"failed\"}";
        }
    }

    private void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static OutcomeResponse toResponse(IncentiveOutcome o) {
        return new OutcomeResponse(
                o.getId(),
                o.getUserUuid(),
                o.getFeaturesJson(),
                o.getRuleScore(),
                o.getMlScore(),
                o.getFinalScore(),
                o.getLabel(),
                o.getCreatedAt(),
                o.getAuditHash()
        );
    }
}
