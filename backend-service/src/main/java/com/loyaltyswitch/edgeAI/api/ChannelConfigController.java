package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.ChannelConfigResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/config/channels")
@Tag(name = "Channels", description = "Dispatch multicanal Zero-PII")
public class ChannelConfigController {

    private final boolean dispatchEnabled;
    private final String webhookUrl;

    public ChannelConfigController(
            @Value("${edgeia.channels.enabled:true}") boolean dispatchEnabled,
            @Value("${edgeia.channels.webhook-url:}") String webhookUrl
    ) {
        this.dispatchEnabled = dispatchEnabled;
        this.webhookUrl = webhookUrl == null ? "" : webhookUrl.trim();
    }

    @GetMapping
    @Operation(summary = "Mode simulateur vs webhook (sans exposer l'URL secrète)")
    public ChannelConfigResponse get() {
        boolean configured = !webhookUrl.isBlank();
        if (!dispatchEnabled) {
            return new ChannelConfigResponse(
                    false,
                    configured,
                    "disabled",
                    "Dispatch désactivé (CHANNEL_DISPATCH_ENABLED=false) — aucun envoi."
            );
        }
        if (!configured) {
            return new ChannelConfigResponse(
                    true,
                    false,
                    "local-simulator",
                    "CHANNEL_WEBHOOK_URL vide → simulateur local (provider=local-simulator, Zero-PII)."
            );
        }
        return new ChannelConfigResponse(
                true,
                true,
                "http-webhook",
                "Webhook configuré → POST JSON Zero-PII (destinationToken uniquement, pas de téléphone)."
        );
    }
}
