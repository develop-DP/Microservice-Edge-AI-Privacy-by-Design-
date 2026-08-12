package com.loyaltyswitch.edgeAI;

import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import com.loyaltyswitch.edgeAI.config.AiInferenceProperties;
import com.loyaltyswitch.edgeAI.config.ApiRateLimitProperties;
import com.loyaltyswitch.edgeAI.config.BenchmarkProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties({
        PropensityProperties.class,
        AiInferenceProperties.class,
        ApiRateLimitProperties.class,
        BenchmarkProperties.class
})
public class EdgeAiApplication {

    public static void main(String[] args) {
        SpringApplication.run(EdgeAiApplication.class, args);
    }
}
