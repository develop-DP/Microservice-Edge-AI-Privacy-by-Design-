package com.loyaltyswitch.edgeAI.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "ai.service.inference")
public class AiInferenceProperties {

    private int maxRetries = 2;
    private long initialBackoffMs = 1_000L;
    private long maxBackoffMs = 8_000L;

    public int getMaxRetries() {
        return maxRetries;
    }

    public void setMaxRetries(int maxRetries) {
        this.maxRetries = Math.max(0, maxRetries);
    }

    public long getInitialBackoffMs() {
        return initialBackoffMs;
    }

    public void setInitialBackoffMs(long initialBackoffMs) {
        this.initialBackoffMs = Math.max(100L, initialBackoffMs);
    }

    public long getMaxBackoffMs() {
        return maxBackoffMs;
    }

    public void setMaxBackoffMs(long maxBackoffMs) {
        this.maxBackoffMs = Math.max(100L, maxBackoffMs);
    }
}
