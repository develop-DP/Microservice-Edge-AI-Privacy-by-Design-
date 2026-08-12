-- Événements culturels camerounais 2025 (seed de référence)
INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region) VALUES
-- Jours de paie (fin de mois)
('PAYDAY',     'Fin de mois Janvier',   '2025-01-28', '2025-01-31', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Février',   '2025-02-25', '2025-02-28', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Mars',      '2025-03-27', '2025-03-31', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Avril',     '2025-04-28', '2025-04-30', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Mai',       '2025-05-28', '2025-05-31', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Juin',      '2025-06-27', '2025-06-30', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Juillet',   '2025-07-28', '2025-07-31', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Août',      '2025-08-27', '2025-08-31', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Septembre', '2025-09-26', '2025-09-30', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Octobre',   '2025-10-28', '2025-10-31', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Novembre',  '2025-11-27', '2025-11-30', 'URGENT',     'CM'),
('PAYDAY',     'Fin de mois Décembre',  '2025-12-26', '2025-12-31', 'URGENT',     'CM'),

-- Tontines (cycles bimensuels typiques)
('TONTINE',    'Tontine Biyem-Assi Q1',  '2025-01-15', '2025-01-16', 'FESTIVE',  'CM-YDE'),
('TONTINE',    'Tontine Biyem-Assi Q2',  '2025-03-19', '2025-03-20', 'FESTIVE',  'CM-YDE'),
('TONTINE',    'Tontine Biyem-Assi Q3',  '2025-05-21', '2025-05-22', 'FESTIVE',  'CM-YDE'),
('TONTINE',    'Tontine Biyem-Assi Q4',  '2025-07-16', '2025-07-17', 'FESTIVE',  'CM-YDE'),
('TONTINE',    'Tontine Akwa Douala Q1', '2025-02-12', '2025-02-13', 'FESTIVE',  'CM-DLA'),
('TONTINE',    'Tontine Akwa Douala Q2', '2025-04-09', '2025-04-10', 'FESTIVE',  'CM-DLA'),
('TONTINE',    'Tontine Akwa Douala Q3', '2025-06-11', '2025-06-12', 'FESTIVE',  'CM-DLA'),
('TONTINE',    'Tontine Akwa Douala Q4', '2025-08-13', '2025-08-14', 'FESTIVE',  'CM-DLA'),

-- Jours de marché (marchés hebdomadaires majeurs)
('MARKET_DAY', 'Marché Mokolo Yaoundé',  '2025-01-04', '2025-01-04', 'NEUTRAL',  'CM-YDE'),
('MARKET_DAY', 'Marché Mokolo Yaoundé',  '2025-01-11', '2025-01-11', 'NEUTRAL',  'CM-YDE'),
('MARKET_DAY', 'Marché Mokolo Yaoundé',  '2025-01-18', '2025-01-18', 'NEUTRAL',  'CM-YDE'),
('MARKET_DAY', 'Marché Mokolo Yaoundé',  '2025-01-25', '2025-01-25', 'NEUTRAL',  'CM-YDE'),
('MARKET_DAY', 'Marché Sandaga Douala',  '2025-01-03', '2025-01-03', 'NEUTRAL',  'CM-DLA'),
('MARKET_DAY', 'Marché Sandaga Douala',  '2025-01-10', '2025-01-10', 'NEUTRAL',  'CM-DLA'),
('MARKET_DAY', 'Marché Sandaga Douala',  '2025-01-17', '2025-01-17', 'NEUTRAL',  'CM-DLA'),
('MARKET_DAY', 'Marché Sandaga Douala',  '2025-01-24', '2025-01-24', 'NEUTRAL',  'CM-DLA'),

-- Périodes de deuil / fêtes nationales sensibles
('FUNERAL',    'Période de deuil national', '2025-02-18', '2025-02-20', 'EMPATHETIC', 'CM'),
('FUNERAL',    'Commémoration martyrs',     '2025-05-20', '2025-05-20', 'EMPATHETIC', 'CM');
