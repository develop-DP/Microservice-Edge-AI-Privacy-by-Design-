package com.loyaltyswitch.edgeAI.api.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class BenchmarkReport {

    private int    totalRequests;
    private double avgLatencyMs;
    private double p95LatencyMs;
    private double p99LatencyMs;
    private long   maxLatencyMs;
    private long   minLatencyMs;
    private double throughputRps;
    private long   heapUsedMb;
    private long   heapMaxMb;
    private int    piiLeakCount;
    private int    guardrailTriggers;
    private int    slmFallbackCount;

    @JsonIgnore  // trop volumineux pour la réponse HTTP, disponible en interne
    private List<Long> latencySamples;
}
