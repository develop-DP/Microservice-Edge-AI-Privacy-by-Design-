package com.loyaltyswitch.edgeAI.api.dto;

import com.loyaltyswitch.edgeAI.domain.model.AgeBucket;
import com.loyaltyswitch.edgeAI.domain.model.AvailabilityWindow;
import com.loyaltyswitch.edgeAI.domain.model.AvgBasketTier;
import com.loyaltyswitch.edgeAI.domain.model.BalanceTier;
import com.loyaltyswitch.edgeAI.domain.model.Channel;
import com.loyaltyswitch.edgeAI.domain.model.DeviceType;
import com.loyaltyswitch.edgeAI.domain.model.Engagement;
import com.loyaltyswitch.edgeAI.domain.model.LifecycleSegment;
import com.loyaltyswitch.edgeAI.domain.model.PastPurchasesBucket;
import com.loyaltyswitch.edgeAI.domain.model.Persona;
import com.loyaltyswitch.edgeAI.domain.model.Recency;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import com.loyaltyswitch.edgeAI.domain.model.Sex;
import com.loyaltyswitch.edgeAI.domain.model.TimeOfDayBucket;
import com.loyaltyswitch.edgeAI.domain.model.TontineFreq;
import com.loyaltyswitch.edgeAI.domain.model.TontinePhase;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@Data
public class IncentiveRequest {

    @NotBlank
    @Pattern(
        regexp = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
        message = "must be a valid UUID"
    )
    private String userUuid;

    @NotNull
    private Sector sourceSector;      // secteur de l'interaction courante

    @NotNull
    private Sector targetSector;      // secteur cible de l'incitation

    @Min(0)
    private int availablePoints;

    @NotBlank
    @Pattern(
        regexp = "^(fr|en|camfranglais|pidgin)$",
        message = "must be one of: fr, en, camfranglais, pidgin"
    )
    private String languageCode;

    private String region = "CM";     // région pour le contexte culturel

    /**
     * Canaux de diffusion (SMS, WHATSAPP, EMAIL, PUSH).
     * Vide / null → PUSH uniquement. Jamais de numéro/email réel dans le payload.
     * N'entraîne PAS plusieurs appels SLM — une seule génération, puis dispatch.
     */
    private List<Channel> channels = new ArrayList<>();

    /**
     * Skip l'appel {@code POST /rag/query} (prompt plus court → prefill GGUF plus rapide).
     * Défaut démo côté UI : true. Absent / false → enrichissement RAG classique.
     */
    private Boolean skipRag;

    /**
     * Mode rapide démo : template few-shot local (sans appel GGUF), skip RAG + options produit (~1–3 s).
     * Qualité : {@code false} → prompt enrichi + inférence SLM GGUF (1–6 min sur CPU).
     */
    private Boolean fastMode;

    /**
     * Température de sampling (0–2). Mode qualité → GGUF ; mode rapide → diversité among few-shots.
     * Absent → 0.4.
     */
    @DecimalMin("0.0")
    @DecimalMax("2.0")
    private Double temperature;

    /**
     * max_tokens GGUF (qualité uniquement). Absent → 48.
     */
    @Min(8)
    @Max(256)
    private Integer maxTokens;

    /**
     * Événement situationnel imprévu (hors calendrier ethno), ex. deuil familial.
     * Prioritaire sur le calendrier pour le ton / few-shots / SI(t) :
     * {@code FUNERAL} → ton EMPATHETIC même en pleine saison festive.
     * Valeurs : FUNERAL | PAYDAY | TONTINE | FESTIVAL | MARKET_DAY | BACK_TO_SCHOOL |
     * HARVEST | RAMADAN | DIASPORA_RETURN | NORMAL.
     */
    @Pattern(
        regexp = "^(FUNERAL|PAYDAY|TONTINE|FESTIVAL|MARKET_DAY|BACK_TO_SCHOOL|HARVEST|RAMADAN|DIASPORA_RETURN|NORMAL)$",
        message = "must be a known situational event type"
    )
    private String situationalEvent;

    // ── Signaux utilisateur dérivés (Zero-PII) — optionnels ─────────────────
    // Étiquettes/catégories pré-calculées côté backend (RFM, churn, engagement).
    // Permettent au SLM de personnaliser le CONTENU, jamais de PII brute.

    /** Segment de cycle de vie (NEW, REGULAR, VIP, AT_RISK, DORMANT). */
    private LifecycleSegment lifecycleSegment;

    /** Palier de solde (LOW, MEDIUM, HIGH). Dérivé de {@code availablePoints} si absent. */
    private BalanceTier balanceTier;

    /** Récence d'interaction (RECENT, LAPSED). */
    private Recency recency;

    /** Réceptivité historique aux messages (HIGH_OPENER, LOW_OPENER). */
    private Engagement engagement;

    /** Canal préféré dérivé — étiquette, pas de coordonnée réelle. */
    private Channel preferredChannel;

    // ── Attributs démographiques en bucket (Zero-PII) — optionnels ──────────
    // Jamais de valeur exacte : uniquement des classes grossières. Pilotent la
    // civilité / le registre du message et modulent le score SI(t).
    // Absent ou NA → aucun effet (neutre).

    /** Sexe en bucket : H, F ou NA (non renseigné). */
    private Sex sex = Sex.NA;

    /** Tranche d'âge en bucket : AGE_18_25, AGE_26_35, AGE_36_50, AGE_50_PLUS ou NA. */
    private AgeBucket ageBucket = AgeBucket.NA;

    // ── Tontine Zero-PII (optionnel) — jamais de nom / quartier ───────────────

    /** Membre d'une tontine (njangi). */
    private Boolean tontineMember;

    /** Jour de cotisation 0=lundi … 6=dimanche. */
    @Min(0) @Max(6)
    private Integer tontineDow;

    /** Jours jusqu'à la prochaine cotisation (0–14). */
    @Min(0) @Max(14)
    private Integer daysToNextTontine;

    /** Phase : COTISATION | NEUTRE | POST_PAYOUT. */
    private TontinePhase tontinePhase;

    /** Fréquence : HEBDO | MENSUEL. */
    private TontineFreq tontineFreq;

    // ── Signaux étendus Zero-PII (Privacy-by-Design MD) ───────────────────────

    private Persona persona = Persona.NA;

    private PastPurchasesBucket pastPurchasesBucket;

    private AvgBasketTier avgBasketTier;

    private TimeOfDayBucket timeOfDayBucket;

    private RewardTypePreference rewardTypePreference = RewardTypePreference.NA;

    private AvailabilityWindow availabilityWindow;

    private DeviceType deviceType = DeviceType.NA;

    /**
     * Section NACAM Rév.1 (A–U, M&amp;N, R&amp;S&amp;T). Vide / absent → {@code null}
     * (le backend dérive G/H/I/J/K/P/Q depuis {@code targetSector} si mapping 1:1).
     */
    @Pattern(regexp = "^(A|B|C|D|E|F|G|H|I|J|K|L|M|N|O|P|Q|R|S|T|U|M&N|R&S&T)$")
    private String nacamSection;

    /** Jours depuis dernière redemption (0–365), null = inconnu. */
    @Min(0) @Max(365)
    private Integer daysSinceLastRedeem;

    public void setNacamSection(String nacamSection) {
        this.nacamSection = (nacamSection == null || nacamSection.isBlank())
                ? null
                : nacamSection.trim().toUpperCase();
    }

    public void setSituationalEvent(String situationalEvent) {
        this.situationalEvent = (situationalEvent == null || situationalEvent.isBlank())
                ? null
                : situationalEvent.trim().toUpperCase();
    }

    /** Champs de profilage progressif (Zero-PII). */
    private AbstractMetadata abstractMetadata;

    @Data
    public static class AbstractMetadata {
        private String preferredLanguage;
        private String culturalArea;
        private Channel channelPreference;
        private Persona personaTag;
        private RewardTypePreference rewardTypePreference;
        @Min(1) @Max(5)
        private Integer liquiditySelfReport; // 1 = très tendu, 5 = très à l'aise
    }
}
