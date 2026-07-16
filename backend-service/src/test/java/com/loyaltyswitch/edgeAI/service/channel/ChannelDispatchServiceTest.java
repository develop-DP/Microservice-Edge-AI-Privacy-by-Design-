package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ChannelDispatchServiceTest {

    private ChannelDispatchService service;

    @BeforeEach
    void setUp() {
        HttpChannelSender sender = new HttpChannelSender(RestClient.builder(), "", true);
        service = new ChannelDispatchService(sender);
    }

    @Test
    void defaultsToPush_whenChannelsEmpty() {
        List<ChannelDeliveryResult> results =
                service.dispatchAll(List.of(), "550e8400-e29b-41d4-a716-446655440000",
                        "[CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]");
        assertThat(results).hasSize(1);
        assertThat(results.get(0).getChannel()).isEqualTo(Channel.PUSH);
        assertThat(results.get(0).getStatus()).isEqualTo("SENT");
        assertThat(results.get(0).getProvider()).isEqualTo("local-simulator");
    }

    @Test
    void dispatchesAllRequestedChannels_zeroPiiPayloadOnly() {
        List<ChannelDeliveryResult> results = service.dispatchAll(
                List.of(Channel.SMS, Channel.EMAIL, Channel.WHATSAPP),
                "550e8400-e29b-41d4-a716-446655440000",
                "[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!");
        assertThat(results).hasSize(3);
        assertThat(results).allMatch(r -> r.getStatus().equals("SENT"));
        assertThat(results).extracting(ChannelDeliveryResult::getChannel)
                .containsExactlyInAnyOrder(Channel.SMS, Channel.EMAIL, Channel.WHATSAPP);
    }
}
