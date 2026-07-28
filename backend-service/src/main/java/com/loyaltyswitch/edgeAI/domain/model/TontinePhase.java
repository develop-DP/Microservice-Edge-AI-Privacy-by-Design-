package com.loyaltyswitch.edgeAI.domain.model;

/**
 * Phase tontine Zero-PII — cotisation = liquidité contrainte ;
 * POST_PAYOUT proche d'un signal type payday pour le membre qui reçoit.
 */
public enum TontinePhase {
    COTISATION,
    NEUTRE,
    POST_PAYOUT
}
