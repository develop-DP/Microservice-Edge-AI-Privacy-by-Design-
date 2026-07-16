package com.loyaltyswitch.edgeAI.domain.model;

/**
 * Tranche d'âge grossière (bucket) — compatible Zero-PII : on ne conserve jamais
 * l'âge exact, uniquement une classe.
 * <p>
 * La tranche module la propension au changement de secteur (score SI(t)) et le
 * registre linguistique du message.
 */
public enum AgeBucket {
    AGE_18_25("18-25"),
    AGE_26_35("26-35"),
    AGE_36_50("36-50"),
    AGE_50_PLUS("50+"),
    NA("NA");

    private final String label;

    AgeBucket(String label) {
        this.label = label;
    }

    /** Libellé lisible utilisé dans le prompt (ex. "26-35"). */
    public String label() {
        return label;
    }
}
