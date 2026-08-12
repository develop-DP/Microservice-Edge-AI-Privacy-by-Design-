CREATE TABLE IF NOT EXISTS outcome_persistence_dead_letter (
    id BIGSERIAL PRIMARY KEY,
    payload_json TEXT NOT NULL,
    error_message TEXT NOT NULL,
    attempt_count INT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outcome_dead_letter_created_at
    ON outcome_persistence_dead_letter(created_at DESC);
