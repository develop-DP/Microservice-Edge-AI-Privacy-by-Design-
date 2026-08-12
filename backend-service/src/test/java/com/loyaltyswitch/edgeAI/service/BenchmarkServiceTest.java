package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.BenchmarkReport;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BenchmarkServiceTest {

    @Mock
    private IncentiveOrchestrator orchestrator;

    private BenchmarkService benchmarkService;

    @BeforeEach
    void setUp() {
        com.loyaltyswitch.edgeAI.config.BenchmarkProperties props = new com.loyaltyswitch.edgeAI.config.BenchmarkProperties();
        benchmarkService = new BenchmarkService(orchestrator, props);
    }

    @Test
    void report_hasCorrectTotalRequests() throws InterruptedException {
        when(orchestrator.process(any(IncentiveRequest.class)))
                .thenReturn(safeResponse());

        BenchmarkReport report = benchmarkService.run(10, 2);

        assertThat(report.getTotalRequests()).isEqualTo(10);
    }

    @Test
    void report_piiLeakCount_isZero_forSafeTemplates() throws InterruptedException {
        when(orchestrator.process(any(IncentiveRequest.class)))
                .thenReturn(safeResponse());

        BenchmarkReport report = benchmarkService.run(20, 4);

        assertThat(report.getPiiLeakCount()).isZero();
    }

    @Test
    void report_piiLeakCount_isNonZero_whenPiiPresent() throws InterruptedException {
        when(orchestrator.process(any(IncentiveRequest.class)))
                .thenReturn(leakyResponse());

        BenchmarkReport report = benchmarkService.run(5, 1);

        assertThat(report.getPiiLeakCount()).isGreaterThan(0);
    }

    @Test
    void report_latencyMetrics_arePositive() throws InterruptedException {
        when(orchestrator.process(any(IncentiveRequest.class)))
                .thenReturn(safeResponse());

        BenchmarkReport report = benchmarkService.run(10, 2);

        assertThat(report.getAvgLatencyMs()).isGreaterThanOrEqualTo(0);
        assertThat(report.getP95LatencyMs()).isGreaterThanOrEqualTo(0);
        assertThat(report.getThroughputRps()).isGreaterThan(0);
    }

    private IncentiveResponse safeResponse() {
        return IncentiveResponse.builder()
                .messageTemplate("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!")
                .incentiveScore(0.75)
                .detectedTone("NEUTRAL")
                .processingTimeMs(50)
                .build();
    }

    private IncentiveResponse leakyResponse() {
        return IncentiveResponse.builder()
                .messageTemplate("Bonjour Jean Dupont, vos 250 points chez [NOM_SECTEUR]!")
                .incentiveScore(0.5)
                .detectedTone("NEUTRAL")
                .processingTimeMs(50)
                .build();
    }
}
