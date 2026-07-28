package com.loyaltyswitch.edgeAI.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "propensity")
public class PropensityProperties {

    /** Poids du modèle ML dans SI = (1-α)·règles + α·ML. */
    private double blendAlpha = 0.3;

    /** Appeler ai-service /propensity/score (XGB si dispo). */
    private boolean aiEnabled = true;

    public double getBlendAlpha() {
        return blendAlpha;
    }

    public void setBlendAlpha(double blendAlpha) {
        this.blendAlpha = Math.min(1.0, Math.max(0.0, blendAlpha));
    }

    public boolean isAiEnabled() {
        return aiEnabled;
    }

    public void setAiEnabled(boolean aiEnabled) {
        this.aiEnabled = aiEnabled;
    }
}
