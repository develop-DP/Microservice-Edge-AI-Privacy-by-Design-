package com.loyaltyswitch.edgeAI.config;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class MetricsConfig {

    @Bean
    public Counter guardrailTriggerCounter(MeterRegistry registry) {
        return Counter.builder("loyaltyswitch.guardrail.triggers")
                .description("Number of times the guardrail blocked or modified a SLM response")
                .register(registry);
    }

    @Bean
    public Counter slmFallbackCounter(MeterRegistry registry) {
        return Counter.builder("loyaltyswitch.slm.fallbacks")
                .description("Number of times the SLM inference failed and the fallback template was used")
                .register(registry);
    }

    @Bean
    public Counter incentiveRequestCounter(MeterRegistry registry) {
        return Counter.builder("loyaltyswitch.incentive.requests.total")
                .description("Total number of incentive generation requests")
                .register(registry);
    }

    @Bean
    public Counter outcomePersistenceFailureCounter(MeterRegistry registry) {
        return Counter.builder("loyaltyswitch.outcome.persistence.failures")
                .description("Number of failed outcome persistence attempts")
                .register(registry);
    }
}
