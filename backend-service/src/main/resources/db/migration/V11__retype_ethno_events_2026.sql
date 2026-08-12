-- Retype ethno periods that were seeded under legacy event_type labels in V10.
-- New dedicated types: RAMADAN, DIASPORA_RETURN, BACK_TO_SCHOOL, HARVEST
-- (aligned with ScoreEngine / ProductRecommendationService / few-shot matrix).

UPDATE cultural_context
SET event_type = 'RAMADAN'
WHERE event_name = 'Ramadan 2026'
  AND event_type = 'TONTINE';

UPDATE cultural_context
SET event_type = 'DIASPORA_RETURN'
WHERE event_name IN ('Retour diaspora — fêtes', 'Retour diaspora — été')
  AND event_type = 'FESTIVAL';

UPDATE cultural_context
SET event_type = 'BACK_TO_SCHOOL'
WHERE event_name = 'Rentrée scolaire 2026'
  AND event_type = 'MARKET_DAY';

UPDATE cultural_context
SET event_type = 'HARVEST'
WHERE event_name = 'Saison récoltes 2026'
  AND event_type = 'PAYDAY';

-- Cashflow cacao = fenêtre liquidité agricole (récolte), pas salaire
UPDATE cultural_context
SET event_type = 'HARVEST'
WHERE event_name = 'Cashflow cacao Centre/Sud'
  AND event_type = 'PAYDAY';
