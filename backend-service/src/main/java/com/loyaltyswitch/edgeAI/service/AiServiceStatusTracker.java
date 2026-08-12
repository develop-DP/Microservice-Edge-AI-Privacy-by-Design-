package com.loyaltyswitch.edgeAI.service;

import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;

@Component
public class AiServiceStatusTracker {

    public enum State {
        READY,
        WARMING_UP
    }

    private final AtomicReference<State> state = new AtomicReference<>(State.READY);
    private final AtomicReference<String> lastError = new AtomicReference<>(null);
    private final AtomicReference<Instant> lastStateChangeAt = new AtomicReference<>(Instant.now());

    public void markReady() {
        state.set(State.READY);
        lastError.set(null);
        lastStateChangeAt.set(Instant.now());
    }

    public void markWarmingUp(String errorMessage) {
        state.set(State.WARMING_UP);
        lastError.set(errorMessage);
        lastStateChangeAt.set(Instant.now());
    }

    public State getState() {
        return state.get();
    }

    public String getLastError() {
        return lastError.get();
    }

    public Instant getLastStateChangeAt() {
        return lastStateChangeAt.get();
    }
}
