package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.TestcontainersConfiguration;
import com.loyaltyswitch.edgeAI.service.IncentiveOrchestrator;
import com.loyaltyswitch.edgeAI.api.dto.IncentiveResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class BenchmarkControllerIT {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private IncentiveOrchestrator orchestrator;

    @Test
    void benchmark_returnsReport_withDefaultParams() throws Exception {
        when(orchestrator.process(any())).thenReturn(IncentiveResponse.builder()
                .messageTemplate("[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!")
                .incentiveScore(0.7)
                .detectedTone("NEUTRAL")
                .processingTimeMs(10)
                .build());

        mockMvc.perform(post("/api/v1/benchmark?n=5&concurrency=2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRequests").value(5))
                .andExpect(jsonPath("$.piiLeakCount").value(0))
                .andExpect(jsonPath("$.avgLatencyMs").isNumber())
                .andExpect(jsonPath("$.throughputRps").isNumber())
                .andExpect(jsonPath("$.heapUsedMb").isNumber());
    }

    @Test
    void benchmark_returns400_whenNTooLarge() throws Exception {
        mockMvc.perform(post("/api/v1/benchmark?n=99999&concurrency=5"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void benchmark_returns400_whenConcurrencyTooLarge() throws Exception {
        mockMvc.perform(post("/api/v1/benchmark?n=10&concurrency=999"))
                .andExpect(status().isBadRequest());
    }
}
