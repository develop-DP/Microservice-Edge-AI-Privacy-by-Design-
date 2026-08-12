package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.Channel;

/**
 * Adaptateur d'envoi Zero-PII : seul le messageTemplate (placeholders) circule,
 * jamais de téléphone / email / nom réel.
 */
public interface ChannelSender {

    Channel channel();

    ChannelDeliveryResult send(String userUuid, String messageTemplate);
}
