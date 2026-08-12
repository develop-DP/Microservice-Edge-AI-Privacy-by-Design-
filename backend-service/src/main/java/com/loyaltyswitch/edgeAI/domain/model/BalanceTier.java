package com.loyaltyswitch.edgeAI.domain.model;

/**
 * Palier de solde de points en catégorie (jamais la valeur brute), Zero-PII.
 * Peut être fourni explicitement ou dérivé de {@code availablePoints}.
 */
public enum BalanceTier {
    LOW,
    MEDIUM,
    HIGH
}
