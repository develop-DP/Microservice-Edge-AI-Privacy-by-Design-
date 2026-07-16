package com.loyaltyswitch.edgeAI.domain.model;

/**
 * Canaux de diffusion des micro-incitations (multicanal réel).
 * Le payload reste Zero-PII : template + UUID uniquement.
 */
public enum Channel {
    SMS,
    WHATSAPP,
    EMAIL,
    PUSH
}
