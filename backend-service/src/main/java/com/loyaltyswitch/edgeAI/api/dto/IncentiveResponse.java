package com.loyaltyswitch.edgeAI.api.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class IncentiveResponse {

    private String messageTemplate;   // ex: "Bonjour [CIVILITE], vos [SOLDE_POINTS] points..."
    private double incentiveScore;    // SI(t) hybride ∈ [0, 1]
    /** Score formule ethno seule. */
    private Double ruleScore;
    /** Score modèle de propension (logreg / XGB). */
    private Double mlScore;
    /** Poids du modèle dans le blend. */
    private Double blendAlpha;
    /** Identifiant modèle (ex. logreg-v1, xgb-v1). */
    private String propensityModel;
    private String detectedTone;      // EMPATHETIC | FESTIVE | NEUTRAL | URGENT
    private String activeEventType;   // événement calendaire détecté (peut être null)
    private long processingTimeMs;
    /** Résultats d'envoi multicanal Zero-PII (SMS / WA / email / push). */
    private List<ChannelDeliveryResult> channelDeliveries;
    /** Section NACAM résolue (null si hors mapping / non spécifiée). */
    private String nacamSection;
    /** Id impression outcome (feedback OPENED/REDEEMED/…) — null si persistance échouée. */
    private Long outcomeId;
}
