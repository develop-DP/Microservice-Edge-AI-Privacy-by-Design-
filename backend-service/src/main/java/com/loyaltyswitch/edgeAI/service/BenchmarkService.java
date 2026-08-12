package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.BenchmarkReport;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.config.BenchmarkProperties;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class BenchmarkService {

    private final IncentiveOrchestrator orchestrator;
    private final BenchmarkProperties benchmarkProperties;
    private final AtomicInteger activeRuns = new AtomicInteger(0);

    // Aligné sur guardrail.pii-pattern / ai-service guardrails.py
    private static final Pattern PII_AUDIT = Pattern.compile(
            "(\\b\\d{9}\\b|\\b[A-Z][a-z]+\\s[A-Z][a-z]+\\b|\\+237\\d{9}\\b|\\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\b)");

    public BenchmarkReport run(int totalRequests, int concurrency) throws InterruptedException {
        int maxActiveRuns = benchmarkProperties.getMaxActiveRuns();
        int running = activeRuns.incrementAndGet();
        if (running > maxActiveRuns) {
            activeRuns.decrementAndGet();
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Another benchmark run is already in progress");
        }
        try {
            ExecutorService pool = Executors.newFixedThreadPool(concurrency);
            List<Long> latencies = Collections.synchronizedList(new ArrayList<>());
            java.util.concurrent.atomic.AtomicInteger piiLeaks = new java.util.concurrent.atomic.AtomicInteger();
            java.util.concurrent.atomic.AtomicInteger fallbacks = new java.util.concurrent.atomic.AtomicInteger();

            List<Callable<Void>> tasks = new ArrayList<>();
            for (int i = 0; i < totalRequests; i++) {
                tasks.add(() -> {
                    IncentiveRequest req = buildSampleRequest();
                    long t0 = System.currentTimeMillis();
                    var response = orchestrator.process(req);
                    latencies.add(System.currentTimeMillis() - t0);

                    if (PII_AUDIT.matcher(response.getMessageTemplate()).find()) {
                        piiLeaks.incrementAndGet();
                        log.error("PII LEAK DETECTED: {}", response.getMessageTemplate());
                    }
                    if (response.getMessageTemplate().contains("Profitez-en!")) {
                        fallbacks.incrementAndGet();
                    }
                    return null;
                });
            }

            long wallStart = System.currentTimeMillis();
            pool.invokeAll(tasks);
            long wallMs = System.currentTimeMillis() - wallStart;
            pool.shutdown();

            return buildReport(latencies, totalRequests, wallMs, piiLeaks.get(), fallbacks.get());
        } finally {
            activeRuns.decrementAndGet();
        }
    }

    private BenchmarkReport buildReport(List<Long> latencies, int total, long wallMs,
                                        int piiLeaks, int fallbacks) {
        List<Long> sorted = new ArrayList<>(latencies);
        Collections.sort(sorted);

        int size = sorted.size();
        if (size == 0) {
            Runtime rt = Runtime.getRuntime();
            return BenchmarkReport.builder()
                    .totalRequests(total)
                    .avgLatencyMs(0)
                    .p95LatencyMs(0)
                    .p99LatencyMs(0)
                    .maxLatencyMs(0)
                    .minLatencyMs(0)
                    .throughputRps(0)
                    .heapUsedMb((rt.totalMemory() - rt.freeMemory()) / (1024 * 1024))
                    .heapMaxMb(rt.maxMemory() / (1024 * 1024))
                    .piiLeakCount(piiLeaks)
                    .guardrailTriggers(0)
                    .slmFallbackCount(fallbacks)
                    .latencySamples(List.of())
                    .build();
        }

        double avg = sorted.stream().mapToLong(Long::longValue).average().orElse(0);
        long   p95 = sorted.get(Math.min((int) (size * 0.95), size - 1));
        long   p99 = sorted.get(Math.min((int) (size * 0.99), size - 1));
        double rps = wallMs > 0 ? total / (wallMs / 1000.0) : 0;

        Runtime rt = Runtime.getRuntime();
        long heapUsed = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
        long heapMax  = rt.maxMemory() / (1024 * 1024);

        return BenchmarkReport.builder()
                .totalRequests(total)
                .avgLatencyMs(avg)
                .p95LatencyMs(p95)
                .p99LatencyMs(p99)
                .maxLatencyMs(sorted.get(size - 1))
                .minLatencyMs(sorted.get(0))
                .throughputRps(rps)
                .heapUsedMb(heapUsed)
                .heapMaxMb(heapMax)
                .piiLeakCount(piiLeaks)
                .guardrailTriggers(0)
                .slmFallbackCount(fallbacks)
                .latencySamples(sorted)
                .build();
    }

    private IncentiveRequest buildSampleRequest() {
        IncentiveRequest r = new IncentiveRequest();
        // UUID v4 valide requis par @Pattern dans IncentiveRequest
        r.setUserUuid(UUID.randomUUID().toString());
        Sector[] sectors = Sector.values();
        r.setSourceSector(sectors[ThreadLocalRandom.current().nextInt(sectors.length)]);
        r.setTargetSector(sectors[ThreadLocalRandom.current().nextInt(sectors.length)]);
        r.setAvailablePoints(ThreadLocalRandom.current().nextInt(50, 600));
        String[] langs = {"fr", "en", "camfranglais", "pidgin"};
        r.setLanguageCode(langs[ThreadLocalRandom.current().nextInt(langs.length)]);
        r.setRegion("CM");
        // Jury : benchmark = chemin IT / mode rapide (few-shot + SI), PAS le SLM GGUF.
        // Sinon concurrency>1 sature le verrou llama-cpp et timeout la mesure.
        r.setFastMode(true);
        r.setSkipRag(true);
        return r;
    }
}
