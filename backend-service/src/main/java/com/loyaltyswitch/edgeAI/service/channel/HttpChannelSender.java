package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Envoi réel via webhook fournisseur HTTP (Twilio-like / gateway interne).
 * Si {@code edgeia.channels.webhook-url} est vide → mode simulation SENT (local).
 * Corps JSON : { channel, userUuid, messageTemplate, destinationToken: "[DESTINATION_TOKEN]" }
 * — jamais de PII réelle.
 */
@Slf4j
@Component
public class HttpChannelSender {

    private final RestClient restClient;
    private final String webhookUrl;
    private final boolean enabled;

    public HttpChannelSender(
            RestClient.Builder builder,
            @Value("${edgeia.channels.webhook-url:}") String webhookUrl,
            @Value("${edgeia.channels.enabled:true}") boolean enabled) {
        this.restClient = builder.build();
        this.webhookUrl = webhookUrl == null ? "" : webhookUrl.trim();
        this.enabled = enabled;
    }

    public ChannelDeliveryResult dispatch(Channel channel, String userUuid, String messageTemplate) {
        String trackingId = "ch_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        if (!enabled) {
            return ChannelDeliveryResult.builder()
                    .channel(channel)
                    .status("SKIPPED")
                    .provider("disabled")
                    .trackingId(trackingId)
                    .detail("edgeia.channels.enabled=false")
                    .build();
        }

        if (webhookUrl.isBlank()) {
            log.info("channel.simulate channel={} trackingId={} uuid={} len={}",
                    channel, trackingId, userUuid, messageTemplate.length());
            return ChannelDeliveryResult.builder()
                    .channel(channel)
                    .status("SENT")
                    .provider("local-simulator")
                    .trackingId(trackingId)
                    .detail("Simulé localement (pas de CHANNEL_WEBHOOK_URL)")
                    .build();
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("channel", channel.name());
        body.put("userUuid", userUuid);
        body.put("messageTemplate", messageTemplate);
        body.put("destinationToken", "[DESTINATION_TOKEN]");
        body.put("trackingId", trackingId);

        try {
            restClient.post()
                    .uri(webhookUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
            return ChannelDeliveryResult.builder()
                    .channel(channel)
                    .status("SENT")
                    .provider("http-webhook")
                    .trackingId(trackingId)
                    .detail("POST " + webhookUrl)
                    .build();
        } catch (Exception ex) {
            log.warn("channel.dispatch.failed channel={} err={}", channel, ex.toString());
            return ChannelDeliveryResult.builder()
                    .channel(channel)
                    .status("FAILED")
                    .provider("http-webhook")
                    .trackingId(trackingId)
                    .detail(ex.getClass().getSimpleName())
                    .build();
        }
    }
}
