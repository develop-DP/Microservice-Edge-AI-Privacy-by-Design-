-- File d'attente d'envois différés selon AvailabilityWindow (Zero-PII)
CREATE TABLE deferred_dispatch (
    id                   BIGSERIAL PRIMARY KEY,
    user_uuid            UUID NOT NULL,
    channel              VARCHAR(20) NOT NULL,
    message_template     TEXT NOT NULL,
    availability_window  VARCHAR(20) NOT NULL,
    not_before           TIMESTAMP WITH TIME ZONE NOT NULL,
    status               VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at           TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    sent_at              TIMESTAMP WITH TIME ZONE,
    detail               VARCHAR(255)
);

CREATE INDEX idx_deferred_dispatch_due
    ON deferred_dispatch (status, not_before);
