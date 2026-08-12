package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChannelDispatchService {

    private final HttpChannelSender httpChannelSender;
    private final SendWindowPolicy sendWindowPolicy;
    private final DeferredDispatchService deferredDispatchService;

    private static final Set<Channel> FEATURE_PHONE_INCOMPATIBLE =
            Set.of(Channel.WHATSAPP, Channel.PUSH);

    public List<ChannelDeliveryResult> dispatchAll(
            List<Channel> channels, String userUuid, String messageTemplate) {
        return dispatchAll(channels, userUuid, messageTemplate, null, null);
    }

    public List<ChannelDeliveryResult> dispatchAll(
            List<Channel> channels, String userUuid, String messageTemplate, DeviceType deviceType) {
        return dispatchAll(channels, userUuid, messageTemplate, deviceType, null);
    }

    /**
     * Dispatche immédiatement si dans la fenêtre de disponibilité,
     * sinon enqueue (status DEFERRED) pour flush planifié.
     */
    public List<ChannelDeliveryResult> dispatchAll(
            List<Channel> channels,
            String userUuid,
            String messageTemplate,
            DeviceType deviceType,
            AvailabilityWindow availabilityWindow) {

        Set<Channel> unique = channels == null || channels.isEmpty()
                ? EnumSet.of(Channel.PUSH)
                : EnumSet.copyOf(channels);

        boolean defer = !sendWindowPolicy.isWithinWindow(availabilityWindow);
        List<ChannelDeliveryResult> results = new ArrayList<>();

        for (Channel channel : unique) {
            if (DeviceType.FEATURE_PHONE == deviceType
                    && FEATURE_PHONE_INCOMPATIBLE.contains(channel)) {
                log.debug("Channel {} skipped — incompatible with FEATURE_PHONE for uuid={}",
                        channel, userUuid);
                results.add(ChannelDeliveryResult.builder()
                        .channel(channel)
                        .status("SKIPPED")
                        .provider("device-filter")
                        .trackingId("skipped-" + channel.name().toLowerCase())
                        .detail("Canal incompatible avec FEATURE_PHONE — SMS uniquement")
                        .build());
                continue;
            }
            if (defer) {
                results.add(deferredDispatchService.enqueue(
                        channel, userUuid, messageTemplate, availabilityWindow));
            } else {
                results.add(httpChannelSender.dispatch(channel, userUuid, messageTemplate));
            }
        }

        boolean anyAttempted = results.stream()
                .anyMatch(r -> !"SKIPPED".equals(r.getStatus()));
        if (!anyAttempted) {
            if (defer) {
                results.add(deferredDispatchService.enqueue(
                        Channel.SMS, userUuid, messageTemplate, availabilityWindow));
            } else {
                results.add(httpChannelSender.dispatch(Channel.SMS, userUuid, messageTemplate));
            }
        }

        return results;
    }
}
