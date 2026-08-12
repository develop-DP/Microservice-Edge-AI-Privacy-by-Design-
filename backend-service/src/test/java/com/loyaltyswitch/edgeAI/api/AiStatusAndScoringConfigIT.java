package com.loyaltyswitch.edgeAI.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loyaltyswitch.edgeAI.TestcontainersConfiguration;
import com.loyaltyswitch.edgeAI.service.AiServiceStatusTracker;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class AiStatusAndScoringConfigIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AiServiceStatusTracker aiServiceStatusTracker;

    @Test
    void aiStatus_returnsWarmingUpState_whenTrackerMarked() throws Exception {
        aiServiceStatusTracker.markWarmingUp("booting model");

        mockMvc.perform(get("/api/v1/ai/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("WARMING_UP"))
                .andExpect(jsonPath("$.ready").value(false));
    }

    @Test
    void scoringPatch_updatesBlendAlphaAtRuntime() throws Exception {
        mockMvc.perform(patch("/api/v1/config/scoring")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("blendAlpha", 0.75))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blendAlpha").value(0.75));
    }
}
