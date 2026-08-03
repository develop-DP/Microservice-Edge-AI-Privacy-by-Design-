package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.BenchmarkReport;
import com.loyaltyswitch.edgeAI.config.BenchmarkProperties;
import com.loyaltyswitch.edgeAI.service.BenchmarkService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/benchmark")
@RequiredArgsConstructor
@Tag(name = "Benchmark", description = "Latency, RAM and PII-leak audit report")
public class BenchmarkController {

    private final BenchmarkService benchmarkService;
    private final BenchmarkProperties benchmarkProperties;

    @PostMapping
    @Operation(
        summary = "Run a benchmark",
        description = "Executes N incentive requests with given concurrency and returns latency (avg/P95/P99), RAM usage, throughput and PII-leak count (must be 0)."
    )
    public ResponseEntity<BenchmarkReport> run(
            @RequestParam(defaultValue = "100") int n,
            @RequestParam(defaultValue = "10")  int concurrency) throws InterruptedException {

        if (n < 1 || n > benchmarkProperties.getMaxIterations()) {
            return ResponseEntity.badRequest().build();
        }
        if (concurrency < 1 || concurrency > benchmarkProperties.getMaxConcurrency()) {
            return ResponseEntity.badRequest().build();
        }

        return ResponseEntity.ok(benchmarkService.run(n, concurrency));
    }
}
