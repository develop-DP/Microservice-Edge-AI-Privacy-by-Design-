package com.loyaltyswitch.edgeAI.config;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Configuration
public class AiServiceConfig {

    @Value("${ai.service.base-url}")
    private String aiServiceBaseUrl;

    /** Timeout generate / chat (qualité GGUF) — défaut 90s (plus 600s). */
    @Value("${ai.service.timeout-ms:90000}")
    private long timeoutMs;

    /** Timeout court propensity / RAG — ne doit pas bloquer le mode rapide. */
    @Value("${ai.service.quick-timeout-ms:5000}")
    private long quickTimeoutMs;

    @Bean
    @Primary
    public RestClient aiRestClient() {
        return buildClient(timeoutMs);
    }

    @Bean
    @Qualifier("aiRestClientQuick")
    public RestClient aiRestClientQuick() {
        return buildClient(quickTimeoutMs);
    }

    private RestClient buildClient(long readMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        Duration timeout = Duration.ofMillis(Math.max(500L, readMs));
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.min(5_000L, readMs)));
        requestFactory.setReadTimeout(timeout);
        return RestClient.builder()
                .baseUrl(aiServiceBaseUrl)
                .requestFactory(requestFactory)
                .defaultHeader("Content-Type", "application/json")
                .build();
    }
}
