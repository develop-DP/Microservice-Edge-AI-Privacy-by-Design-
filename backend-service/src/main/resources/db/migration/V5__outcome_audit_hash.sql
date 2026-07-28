-- Audit hash Zero-PII sur les impressions d'incitation

ALTER TABLE incentive_outcome
    ADD COLUMN IF NOT EXISTS audit_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_incentive_outcome_audit_hash
    ON incentive_outcome (audit_hash);
