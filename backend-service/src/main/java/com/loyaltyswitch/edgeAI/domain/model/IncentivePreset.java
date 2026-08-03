package com.loyaltyswitch.edgeAI.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "incentive_preset")
@Getter
@Setter
public class IncentivePreset {

    /** Singleton row — always id = 1. */
    @Id
    private Long id;

    @Column(name = "source_sector", nullable = false, length = 32)
    private String sourceSector;

    @Column(name = "target_sector", nullable = false, length = 32)
    private String targetSector;

    @Column(name = "available_points", nullable = false)
    private Integer availablePoints;

    @Column(name = "language_code", nullable = false, length = 32)
    private String languageCode;

    @Column(nullable = false, length = 16)
    private String region;

    /** Canaux séparés par virgule (ex. PUSH,SMS). */
    @Column(name = "channels_csv", nullable = false, length = 128)
    private String channelsCsv;

    @Column(nullable = false, length = 8)
    private String sex;

    @Column(name = "age_bucket", nullable = false, length = 16)
    private String ageBucket;

    @Column(name = "fast_mode", nullable = false)
    private boolean fastMode;

    @Column(name = "skip_rag", nullable = false)
    private boolean skipRag;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }
}
