package com.loyaltyswitch.edgeAI.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "api.rate-limit")
public class ApiRateLimitProperties {

    private EndpointLimit incentive = new EndpointLimit(60, 60_000L);
    private EndpointLimit benchmark = new EndpointLimit(4, 60_000L);

    public EndpointLimit getIncentive() {
        return incentive;
    }

    public void setIncentive(EndpointLimit incentive) {
        this.incentive = incentive == null ? new EndpointLimit(60, 60_000L) : incentive;
    }

    public EndpointLimit getBenchmark() {
        return benchmark;
    }

    public void setBenchmark(EndpointLimit benchmark) {
        this.benchmark = benchmark == null ? new EndpointLimit(4, 60_000L) : benchmark;
    }

    public static class EndpointLimit {
        private int requests = 60;
        private long windowMs = 60_000L;

        public EndpointLimit() {
        }

        public EndpointLimit(int requests, long windowMs) {
            setRequests(requests);
            setWindowMs(windowMs);
        }

        public int getRequests() {
            return requests;
        }

        public void setRequests(int requests) {
            this.requests = Math.max(1, requests);
        }

        public long getWindowMs() {
            return windowMs;
        }

        public void setWindowMs(long windowMs) {
            this.windowMs = Math.max(1_000L, windowMs);
        }
    }
}
