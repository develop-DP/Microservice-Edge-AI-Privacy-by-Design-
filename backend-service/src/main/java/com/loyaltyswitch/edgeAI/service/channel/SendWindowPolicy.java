package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * Politique Zero-PII de fenêtre d'envoi (fuseau Africa/Douala).
 * BUSINESS_HOURS = 08:00–17:59 ; EVENING_ONLY = 18:00–21:59 ; ANY = immédiat.
 */
@Component
public class SendWindowPolicy {

    public static final ZoneId ZONE = ZoneId.of("Africa/Douala");

    private final Clock clock;

    public SendWindowPolicy() {
        this(Clock.system(ZONE));
    }

    public SendWindowPolicy(Clock clock) {
        this.clock = clock;
    }

    public boolean isWithinWindow(AvailabilityWindow window) {
        return isWithinWindow(window, Instant.now(clock));
    }

    public boolean isWithinWindow(AvailabilityWindow window, Instant instant) {
        if (window == null || window == AvailabilityWindow.ANY) {
            return true;
        }
        LocalTime t = ZonedDateTime.ofInstant(instant, ZONE).toLocalTime();
        return switch (window) {
            case BUSINESS_HOURS -> !t.isBefore(LocalTime.of(8, 0)) && t.isBefore(LocalTime.of(18, 0));
            case EVENING_ONLY -> !t.isBefore(LocalTime.of(18, 0)) && t.isBefore(LocalTime.of(22, 0));
            case ANY -> true;
        };
    }

    /** Prochaine ouverture de fenêtre (immédiat si déjà dedans). */
    public Instant nextEligibleInstant(AvailabilityWindow window) {
        return nextEligibleInstant(window, Instant.now(clock));
    }

    public Instant nextEligibleInstant(AvailabilityWindow window, Instant from) {
        if (isWithinWindow(window, from)) {
            return from;
        }
        ZonedDateTime zdt = ZonedDateTime.ofInstant(from, ZONE);
        return switch (window == null ? AvailabilityWindow.ANY : window) {
            case ANY -> from;
            case BUSINESS_HOURS -> nextAt(zdt, LocalTime.of(8, 0));
            case EVENING_ONLY -> nextAt(zdt, LocalTime.of(18, 0));
        };
    }

    private static Instant nextAt(ZonedDateTime from, LocalTime open) {
        LocalDate day = from.toLocalDate();
        ZonedDateTime candidate = ZonedDateTime.of(day, open, ZONE);
        if (!candidate.isAfter(from)) {
            candidate = candidate.plusDays(1);
        }
        return candidate.toInstant();
    }
}
