CREATE TABLE cultural_context (
    id          BIGSERIAL PRIMARY KEY,
    event_type  VARCHAR(50)  NOT NULL,  -- TONTINE, FUNERAL, MARKET_DAY, PAYDAY
    event_name  VARCHAR(100) NOT NULL,
    start_date  DATE         NOT NULL,
    end_date    DATE         NOT NULL,
    tone_vector VARCHAR(20)  NOT NULL,  -- EMPATHETIC, FESTIVE, NEUTRAL, URGENT
    region      VARCHAR(50)  NOT NULL DEFAULT 'CM'
);

CREATE INDEX idx_cultural_context_dates ON cultural_context (start_date, end_date);
