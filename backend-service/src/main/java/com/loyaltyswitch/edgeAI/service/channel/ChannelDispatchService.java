package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ChannelDispatchService {

    private final HttpChannelSender httpChannelSender;

    public List<ChannelDeliveryResult> dispatchAll(
            List<Channel> channels, String userUuid, String messageTemplate) {
        Set<Channel> unique = channels == null || channels.isEmpty()
                ? EnumSet.of(Channel.PUSH)
                : EnumSet.copyOf(channels);

        List<ChannelDeliveryResult> results = new ArrayList<>();
        for (Channel channel : unique) {
            results.add(httpChannelSender.dispatch(channel, userUuid, messageTemplate));
        }
        return results;
    }
}
