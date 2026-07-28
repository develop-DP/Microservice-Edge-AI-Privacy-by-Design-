package com.loyaltyswitch.edgeAI;

import com.loyaltyswitch.edgeAI.config.PropensityProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(PropensityProperties.class)
public class EdgeAiApplication {

    public static void main(String[] args) {
        SpringApplication.run(EdgeAiApplication.class, args);
    }
}
