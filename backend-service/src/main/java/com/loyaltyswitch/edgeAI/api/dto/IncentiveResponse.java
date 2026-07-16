package com.loyaltyswitch.edgeAI.api.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class IncentiveResponse {

    private String messageTemplate;   // ex: "Bonjour [CIVILITE], vos [SOLDE_POINTS] points..."
    private double incentiveScore;    // SI(t) ∈ [0, 1]
    private String detectedTone;      // EMPATHETIC | FESTIVE | NEUTRAL | URGENT
    private String activeEventType;   // événement calendaire détecté (peut être null)
    private long processingTimeMs;
    /** Résultats d'envoi multicanal Zero-PII (SMS / WA / email / push). */
    private List<ChannelDeliveryResult> channelDeliveries;
}
