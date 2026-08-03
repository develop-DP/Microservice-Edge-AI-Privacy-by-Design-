-- Profils tontine Zero-PII + outcomes pour apprentissage propension

CREATE TABLE tontine_profile (
    user_uuid            UUID PRIMARY KEY,
    tontine_member       BOOLEAN NOT NULL DEFAULT FALSE,
    tontine_dow          SMALLINT CHECK (tontine_dow IS NULL OR (tontine_dow BETWEEN 0 AND 6)),
    days_to_next_tontine SMALLINT CHECK (days_to_next_tontine IS NULL OR (days_to_next_tontine BETWEEN 0 AND 14)),
    tontine_phase        VARCHAR(20),
    tontine_freq         VARCHAR(20),
    updated_at           TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE incentive_outcome (
    id            BIGSERIAL PRIMARY KEY,
    user_uuid     UUID NOT NULL,
    features_json TEXT NOT NULL DEFAULT '{}',
    rule_score    DOUBLE PRECISION,
    ml_score      DOUBLE PRECISION,
    final_score   DOUBLE PRECISION NOT NULL,
    label         VARCHAR(20),
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_incentive_outcome_created ON incentive_outcome (created_at DESC);
CREATE INDEX idx_incentive_outcome_uuid ON incentive_outcome (user_uuid);
CREATE INDEX idx_incentive_outcome_label ON incentive_outcome (label);
