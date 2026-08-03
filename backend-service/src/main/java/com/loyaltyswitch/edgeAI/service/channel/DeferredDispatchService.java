package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.api.dto.ChannelDeliveryResult;
import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.DeferredDispatch;
import com.loyaltyswitch.edgeAI.domain.repository.DeferredDispatchRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class DeferredDispatchService {

    private final DeferredDispatchRepository repository;
    private final HttpChannelSender httpChannelSender;
    private final SendWindowPolicy sendWindowPolicy;

    @Transactional
    public ChannelDeliveryResult enqueue(Channel channel,
                                         String userUuid,
                                         String messageTemplate,
                                         AvailabilityWindow window) {
        Instant notBefore = sendWindowPolicy.nextEligibleInstant(window);
        DeferredDispatch row = new DeferredDispatch();
        row.setUserUuid(UUID.fromString(userUuid));
        row.setChannel(channel);
        row.setMessageTemplate(messageTemplate);
        row.setAvailabilityWindow(window == null ? AvailabilityWindow.ANY : window);
        row.setNotBefore(notBefore);
        row.setStatus("PENDING");
        row.setCreatedAt(Instant.now());
        row.setDetail("Hors fenêtre " + row.getAvailabilityWindow().name()
                + " — envoi prévu " + notBefore);
        DeferredDispatch saved = repository.save(row);

        return ChannelDeliveryResult.builder()
                .channel(channel)
                .status("DEFERRED")
                .provider("deferred-queue")
                .trackingId("def-" + saved.getId())
                .detail(row.getDetail())
                .build();
    }

    /** Flush des envois dus (toutes les 60s). */
    @Scheduled(fixedDelayString = "${edgeai.dispatch.flush-ms:60000}")
    @Transactional
    public void flushDue() {
        List<DeferredDispatch> due = repository.findDue(Instant.now());
        if (due.isEmpty()) {
            return;
        }
        log.info("Flushing {} deferred dispatch(es)", due.size());
        for (DeferredDispatch d : due) {
            // Re-check fenêtre au moment du flush
            if (!sendWindowPolicy.isWithinWindow(d.getAvailabilityWindow())) {
                d.setNotBefore(sendWindowPolicy.nextEligibleInstant(d.getAvailabilityWindow()));
                repository.save(d);
                continue;
            }
            try {
                ChannelDeliveryResult r = httpChannelSender.dispatch(
                        d.getChannel(), d.getUserUuid().toString(), d.getMessageTemplate());
                d.setStatus("SENT".equals(r.getStatus()) || "QUEUED".equals(r.getStatus())
                        ? "SENT" : "FAILED");
                d.setSentAt(Instant.now());
                d.setDetail(r.getDetail());
            } catch (Exception ex) {
                d.setStatus("FAILED");
                d.setDetail(ex.getMessage());
                log.warn("Deferred dispatch {} failed: {}", d.getId(), ex.getMessage());
            }
            repository.save(d);
        }
    }

    @Transactional(readOnly = true)
    public List<DeferredDispatch> peekPending(int limit) {
        List<DeferredDispatch> due = repository.findDue(Instant.now());
        if (due.size() <= limit) {
            return due;
        }
        return new ArrayList<>(due.subList(0, limit));
    }
}
