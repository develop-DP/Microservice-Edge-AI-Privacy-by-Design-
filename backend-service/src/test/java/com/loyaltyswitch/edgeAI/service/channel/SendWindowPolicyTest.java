package com.loyaltyswitch.edgeAI.service.channel;

import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class SendWindowPolicyTest {

    @Test
    void businessHours_insideAndOutside() {
        // 10:00 Douala = UTC+1 → 09:00Z
        Instant morning = ZonedDateTime.of(2026, 7, 29, 10, 0, 0, 0, SendWindowPolicy.ZONE).toInstant();
        Instant night = ZonedDateTime.of(2026, 7, 29, 22, 30, 0, 0, SendWindowPolicy.ZONE).toInstant();
        SendWindowPolicy policy = new SendWindowPolicy(Clock.fixed(morning, SendWindowPolicy.ZONE));

        assertThat(policy.isWithinWindow(AvailabilityWindow.BUSINESS_HOURS, morning)).isTrue();
        assertThat(policy.isWithinWindow(AvailabilityWindow.BUSINESS_HOURS, night)).isFalse();
        assertThat(policy.isWithinWindow(AvailabilityWindow.EVENING_ONLY, night)).isFalse(); // 22:30 > 22
        Instant evening = ZonedDateTime.of(2026, 7, 29, 19, 0, 0, 0, SendWindowPolicy.ZONE).toInstant();
        assertThat(policy.isWithinWindow(AvailabilityWindow.EVENING_ONLY, evening)).isTrue();
    }

    @Test
    void nextEligible_rollsToNextOpen() {
        Instant night = ZonedDateTime.of(2026, 7, 29, 23, 0, 0, 0, SendWindowPolicy.ZONE).toInstant();
        SendWindowPolicy policy = new SendWindowPolicy(Clock.fixed(night, SendWindowPolicy.ZONE));
        Instant next = policy.nextEligibleInstant(AvailabilityWindow.BUSINESS_HOURS, night);
        ZonedDateTime z = next.atZone(SendWindowPolicy.ZONE);
        assertThat(z.getHour()).isEqualTo(8);
        assertThat(z.toLocalDate()).isEqualTo(LocalDateTime.of(2026, 7, 30, 0, 0).toLocalDate());
    }

    @Test
    void any_isAlwaysEligible() {
        Instant now = Instant.parse("2026-07-29T03:00:00Z");
        SendWindowPolicy policy = new SendWindowPolicy(Clock.fixed(now, ZoneOffset.UTC));
        assertThat(policy.isWithinWindow(AvailabilityWindow.ANY, now)).isTrue();
        assertThat(policy.nextEligibleInstant(AvailabilityWindow.ANY, now)).isEqualTo(now);
    }
}
