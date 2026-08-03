package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.AiStatusResponse;
import com.loyaltyswitch.edgeAI.service.AiServiceStatusTracker;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ai")
@RequiredArgsConstructor
@Tag(name = "AI Status", description = "Readiness status of AI generation service")
public class AiStatusController {

    private final AiServiceStatusTracker aiServiceStatusTracker;

    @GetMapping("/status")
    @Operation(summary = "Get AI service runtime readiness")
    public AiStatusResponse status() {
        AiServiceStatusTracker.State state = aiServiceStatusTracker.getState();
        boolean ready = state == AiServiceStatusTracker.State.READY;
        String message = ready ? "AI service is ready" : "AI service warming up, fallback may be used";
        return new AiStatusResponse(
                state.name(),
                ready,
                message,
                aiServiceStatusTracker.getLastStateChangeAt()
        );
    }
}
