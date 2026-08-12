-- Métadonnées ton / événement pour calibration A/B (Zero-PII)
ALTER TABLE incentive_outcome ADD COLUMN IF NOT EXISTS detected_tone VARCHAR(40);
ALTER TABLE incentive_outcome ADD COLUMN IF NOT EXISTS active_event_type VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_incentive_outcome_tone
    ON incentive_outcome (detected_tone);
