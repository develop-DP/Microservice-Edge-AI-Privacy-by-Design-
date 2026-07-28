package com.loyaltyswitch.edgeAI.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "incentive_outcome")
@Getter
@Setter
public class IncentiveOutcome {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_uuid", nullable = false)
    private UUID userUuid;

    @Column(name = "features_json", nullable = false, columnDefinition = "TEXT")
    private String featuresJson = "{}";

    @Column(name = "rule_score")
    private Double ruleScore;

    @Column(name = "ml_score")
    private Double mlScore;

    @Column(name = "final_score", nullable = false)
    private double finalScore;

    /** SHA-256 hex Zero-PII : userUuid|finalScore|featuresCanonicalJson|timestamp */
    @Column(name = "audit_hash", length = 64)
    private String auditHash;

    @Enumerated(EnumType.STRING)
    @Column(name = "label", length = 20)
    private OutcomeLabel label;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }
}
