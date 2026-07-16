package com.loyaltyswitch.edgeAI.domain.model;

/**
 * Segment de cycle de vie dérivé côté backend (RFM / churn), Zero-PII.
 * Étiquette comportementale — jamais de donnée nominale.
 */
public enum LifecycleSegment {
    NEW,
    REGULAR,
    VIP,
    AT_RISK,
    DORMANT
}
