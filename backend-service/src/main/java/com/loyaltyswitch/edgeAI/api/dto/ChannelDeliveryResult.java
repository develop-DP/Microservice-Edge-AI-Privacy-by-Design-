package com.loyaltyswitch.edgeAI.api.dto;

import com.loyaltyswitch.edgeAI.domain.model.Channel;
import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class ChannelDeliveryResult {

    private Channel channel;
    /** QUEUED | SENT | SKIPPED | DEFERRED | FAILED */
    private String status;
    private String provider;
    /** Identifiant de suivi opaque (jamais un téléphone/email réel). */
    private String trackingId;
    private String detail;
}
