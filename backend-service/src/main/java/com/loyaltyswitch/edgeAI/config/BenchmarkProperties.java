package com.loyaltyswitch.edgeAI.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "benchmark")
public class BenchmarkProperties {

    private int maxIterations = 10_000;
    private int maxConcurrency = 50;
    private int maxActiveRuns = 1;

    public int getMaxIterations() {
        return maxIterations;
    }

    public void setMaxIterations(int maxIterations) {
        this.maxIterations = Math.max(1, maxIterations);
    }

    public int getMaxConcurrency() {
        return maxConcurrency;
    }

    public void setMaxConcurrency(int maxConcurrency) {
        this.maxConcurrency = Math.max(1, maxConcurrency);
    }

    public int getMaxActiveRuns() {
        return maxActiveRuns;
    }

    public void setMaxActiveRuns(int maxActiveRuns) {
        this.maxActiveRuns = Math.max(1, maxActiveRuns);
    }
}
