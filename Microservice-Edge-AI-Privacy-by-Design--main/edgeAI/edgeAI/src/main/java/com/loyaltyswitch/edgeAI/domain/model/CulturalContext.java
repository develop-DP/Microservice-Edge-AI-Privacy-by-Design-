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
    private String eventType;   // TONTINE, FUNERAL, MARKET_DAY, PAYDAY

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
