package com.loyaltyswitch.edgeAI.domain.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDate;

@Entity
@Table(name = "cultural_context")
@Getter @Setter
public class CulturalContext {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String eventType;   // PAYDAY | FESTIVAL | MARKET_DAY | TONTINE | FUNERAL
    // | BACK_TO_SCHOOL | HARVEST | RAMADAN | DIASPORA_RETURN | NORMAL | …
    // TONTINE = jour de cotisation (liquidité contrainte). Un payout futur → PAYDAY ou type dédié.

    @Column(nullable = false)
    private String eventName;

    @Column(nullable = false)
    private LocalDate startDate;

    @Column(nullable = false)
    private LocalDate endDate;

    @Column(nullable = false)
    private String toneVector;  // EMPATHETIC, FESTIVE, NEUTRAL, URGENT

    @Column(nullable = false)
    private String region;
}
