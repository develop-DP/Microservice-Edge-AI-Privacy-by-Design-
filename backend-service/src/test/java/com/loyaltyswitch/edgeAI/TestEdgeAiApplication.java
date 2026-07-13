package com.loyaltyswitch.edgeAI;

import org.springframework.boot.SpringApplication;

public class TestEdgeAiApplication {

	public static void main(String[] args) {
		SpringApplication.from(EdgeAiApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
