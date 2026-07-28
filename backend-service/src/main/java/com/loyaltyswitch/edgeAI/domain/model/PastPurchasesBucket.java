package com.loyaltyswitch.edgeAI.domain.model;

/** Bucket d'achats passés Zero-PII (pas de compteur exact obligatoire). */
public enum PastPurchasesBucket {
    NONE,
    LOW_1_3,
    MID_4_10,
    HIGH_11_PLUS
}
