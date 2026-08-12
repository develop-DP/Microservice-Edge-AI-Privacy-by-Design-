package com.loyaltyswitch.edgeAI.domain.model;

/**
 * Sexe du client sous forme de bucket grossier, compatible Zero-PII.
 * <p>
 * On ne stocke jamais de valeur exacte identifiante : seulement H / F / NA
 * (non renseigné). Le sexe pilote la civilité ([CIVILITE]) et le registre du
 * message ; il n'introduit aucun biais H↔F sur le score SI(t)
 * (voir {@link com.loyaltyswitch.edgeAI.service.ScoreEngine}).
 */
public enum Sex {
    H,
    F,
    NA
}
