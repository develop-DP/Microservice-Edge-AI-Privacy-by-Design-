package com.loyaltyswitch.edgeAI.api.dto;

/**
 * État dispatch multicanal (Zero-PII) — pour l'UI opérateur.
 * webhookConfigured=false → simulateur local ; true → POST vers CHANNEL_WEBHOOK_URL.
 */
public record ChannelConfigResponse(
        boolean dispatchEnabled,
        boolean webhookConfigured,
        String mode,
        String hint
) {}
