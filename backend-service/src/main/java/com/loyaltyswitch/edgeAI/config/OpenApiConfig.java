package com.loyaltyswitch.edgeAI.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI openAPI() {
        return new OpenAPI().info(new Info()
                .title("LoyaltySwitch Edge-AI Microservice")
                .description("Privacy-by-Design micro-incentive engine — Zero-PII, local SLM inference")
                .version("1.0.0"));
    }
}
