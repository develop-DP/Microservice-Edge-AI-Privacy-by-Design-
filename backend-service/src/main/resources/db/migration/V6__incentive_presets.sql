-- Presets opérateur partagés (singleton id=1) — Zero-PII, pas de téléphone/e-mail

CREATE TABLE incentive_preset (
    id               BIGINT PRIMARY KEY,
    source_sector    VARCHAR(32)  NOT NULL,
    target_sector    VARCHAR(32)  NOT NULL,
    available_points INTEGER      NOT NULL DEFAULT 500,
    language_code    VARCHAR(32)  NOT NULL DEFAULT 'fr',
    region           VARCHAR(16)  NOT NULL DEFAULT 'CM',
    channels_csv     VARCHAR(128) NOT NULL DEFAULT 'PUSH',
    sex              VARCHAR(8)   NOT NULL DEFAULT 'NA',
    age_bucket       VARCHAR(16)  NOT NULL DEFAULT 'NA',
    fast_mode        BOOLEAN      NOT NULL DEFAULT TRUE,
    skip_rag         BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

INSERT INTO incentive_preset (
    id, source_sector, target_sector, available_points, language_code, region,
    channels_csv, sex, age_bucket, fast_mode, skip_rag
) VALUES (
    1, 'RETAIL', 'HEALTH', 500, 'fr', 'CM',
    'PUSH', 'NA', 'NA', TRUE, TRUE
);
