package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import com.loyaltyswitch.edgeAI.domain.repository.DeferredDispatchRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class ChannelDispatchServiceTest {

    private ChannelDispatchService service;
    private DeferredDispatchService deferredDispatchService;

    @BeforeEach
    void setUp() {
        HttpChannelSender sender = new HttpChannelSender(RestClient.builder(), "", true);
        // Midday UTC ≈ within BUSINESS_HOURS Douala (UTC+1) around 13h
        SendWindowPolicy policy = new SendWindowPolicy(
                Clock.fixed(Instant.parse("2026-07-29T12:00:00Z"), ZoneOffset.UTC));
        deferredDispatchService = new DeferredDispatchService(
                mock(DeferredDispatchRepository.class), sender, policy);
        service = new ChannelDispatchService(sender, policy, deferredDispatchService);
    }

    @Test
    void defaultsToPush_whenChannelsEmpty() {
        List<ChannelDeliveryResult> results =
                service.dispatchAll(List.of(), "550e8400-e29b-41d4-a716-446655440000",
                        "[CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        assertThat(results).hasSize(1);
        assertThat(results.get(0).getChannel()).isEqualTo(Channel.PUSH);
        assertThat(results.get(0).getStatus()).isEqualTo("SENT");
    }

    @Test
    void featurePhone_skipsWhatsAppAndPush_fallsBackToSms() {
        List<ChannelDeliveryResult> results = service.dispatchAll(
                List.of(Channel.WHATSAPP, Channel.PUSH),
                "550e8400-e29b-41d4-a716-446655440000",
                "[CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]",
                DeviceType.FEATURE_PHONE,
                AvailabilityWindow.ANY);
        assertThat(results).anyMatch(r -> "SKIPPED".equals(r.getStatus()));
        assertThat(results).anyMatch(r -> r.getChannel() == Channel.SMS && "SENT".equals(r.getStatus()));
    }
}
