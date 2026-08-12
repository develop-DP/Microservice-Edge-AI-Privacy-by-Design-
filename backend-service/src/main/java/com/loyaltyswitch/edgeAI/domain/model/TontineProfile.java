package com.loyaltyswitch.edgeAI.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "tontine_profile")
@Getter
@Setter
public class TontineProfile {

    @Id
    @Column(name = "user_uuid", nullable = false)
    private UUID userUuid;

    @Column(name = "tontine_member", nullable = false)
    private boolean tontineMember;

    @JdbcTypeCode(SqlTypes.SMALLINT)
    @Column(name = "tontine_dow")
    private Integer tontineDow;

    @JdbcTypeCode(SqlTypes.SMALLINT)
    @Column(name = "days_to_next_tontine")
    private Integer daysToNextTontine;

    @Enumerated(EnumType.STRING)
    @Column(name = "tontine_phase", length = 20)
    private TontinePhase tontinePhase;

    @Enumerated(EnumType.STRING)
    @Column(name = "tontine_freq", length = 20)
    private TontineFreq tontineFreq;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }
}
