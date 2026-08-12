-- Calendrier ethno-économique camerounais 2026
-- Source : MINAC, CNCL, UNESCO ICH, INS-ECAM5, comput pascal
-- Voir docs/Calendrier-Ethno-Economique-Cameroun-2026.docx
-- Zero-PII : région / aire culturelle / type / ton uniquement

-- Fenêtre PAYDAY mensuelle récurrente (25→05)
INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region) VALUES
('PAYDAY',    'Fenêtre salaire janvier',    '2026-01-25', '2026-02-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire février',    '2026-02-25', '2026-03-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire mars',       '2026-03-25', '2026-04-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire avril',      '2026-04-25', '2026-05-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire mai',        '2026-05-25', '2026-06-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire juin',       '2026-06-25', '2026-07-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire juillet',    '2026-07-25', '2026-08-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire août',       '2026-08-25', '2026-09-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire septembre',  '2026-09-25', '2026-10-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire octobre',    '2026-10-25', '2026-11-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire novembre',   '2026-11-25', '2026-12-05', 'URGENT',     'CM'),
('PAYDAY',    'Fenêtre salaire décembre',   '2026-12-25', '2027-01-05', 'URGENT',     'CM');

-- Jours fériés civils fixes
INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region) VALUES
('FESTIVAL',  'Jour de l''An',              '2026-01-01', '2026-01-01', 'FESTIVE',    'CM'),
('FESTIVAL',  'Fête de la Jeunesse',        '2026-02-11', '2026-02-11', 'FESTIVE',    'CM'),
('FESTIVAL',  'Journée des Droits des Femmes', '2026-03-08', '2026-03-08', 'NEUTRAL', 'CM'),
('FESTIVAL',  'Fête du Travail',            '2026-05-01', '2026-05-01', 'NEUTRAL',    'CM'),
('FESTIVAL',  'Fête Nationale du Cameroun', '2026-05-20', '2026-05-20', 'FESTIVE',    'CM'),
('FESTIVAL',  'Assomption',                 '2026-08-15', '2026-08-15', 'NEUTRAL',    'CM'),
('FESTIVAL',  'Toussaint',                  '2026-11-01', '2026-11-01', 'EMPATHETIC', 'CM'),
('FESTIVAL',  'Noël',                       '2026-12-25', '2026-12-25', 'FESTIVE',    'CM'),
('FESTIVAL',  'Réveillon Saint-Sylvestre',  '2026-12-31', '2026-12-31', 'FESTIVE',    'CM');

-- Fêtes religieuses mobiles 2026
INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region) VALUES
-- Ramadan 2026 : 18 fév → 19 mars (source CNCL)
('TONTINE',   'Ramadan 2026',               '2026-02-18', '2026-03-19', 'EMPATHETIC', 'CM'),
-- Aïd El-Fitr : 20 mars 2026 (source CNCL)
('FESTIVAL',  'Aïd El-Fitr 2026',          '2026-03-20', '2026-03-21', 'FESTIVE',    'CM'),
-- Pâques : 5 avril 2026 (comput pascal)
('FESTIVAL',  'Pâques 2026',               '2026-04-03', '2026-04-06', 'FESTIVE',    'CM'),
-- Ascension : 14 mai 2026
('FESTIVAL',  'Ascension 2026',            '2026-05-14', '2026-05-14', 'NEUTRAL',    'CM'),
-- Pentecôte : 24 mai 2026
('FESTIVAL',  'Pentecôte 2026',            '2026-05-24', '2026-05-24', 'NEUTRAL',    'CM'),
-- Tabaski : 27 mai 2026 (source CNCL)
('FESTIVAL',  'Tabaski / Aïd El-Adha 2026', '2026-05-27', '2026-05-28', 'FESTIVE',  'CM');

-- Saisons économiques
INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region) VALUES
-- Retour diaspora fêtes fin d'année
('FESTIVAL',  'Retour diaspora — fêtes',   '2026-01-05', '2026-01-15', 'FESTIVE',    'CM'),
-- Saison funérailles Grassfields (jan-fév)
('FUNERAL',   'Saison funérailles Grassfields', '2026-01-01', '2026-02-28', 'EMPATHETIC', 'CM-OUE'),
-- Saison sèche Nord / pastorale
('MARKET_DAY','Saison sèche Nord 2026',    '2026-02-01', '2026-03-31', 'NEUTRAL',    'CM-NORD'),
-- Saison cacao Centre/Sud — liquidité élevée (mai)
('PAYDAY',    'Cashflow cacao Centre/Sud', '2026-05-01', '2026-05-31', 'URGENT',     'CM-SUD'),
-- Saison mariages traditionnels
('FESTIVAL',  'Saison mariages traditionnels', '2026-06-01', '2026-07-31', 'FESTIVE','CM'),
-- Retour diaspora vacances d'été
('FESTIVAL',  'Retour diaspora — été',     '2026-07-15', '2026-08-31', 'FESTIVE',    'CM'),
-- Pêche côtière Sawa
('MARKET_DAY','Saison pêche Sawa',         '2026-07-01', '2026-09-30', 'NEUTRAL',    'CM-LIT'),
-- Rentrée scolaire (source MINEDUB)
('MARKET_DAY','Rentrée scolaire 2026',     '2026-09-01', '2026-10-31', 'NEUTRAL',    'CM'),
-- Saison des récoltes
('PAYDAY',    'Saison récoltes 2026',      '2026-09-01', '2026-11-30', 'URGENT',     'CM-AGR'),
-- Saison touristique culturelle (oct)
('FESTIVAL',  'Saison touristique culturelle', '2026-10-01', '2026-10-31', 'FESTIVE','CM-OUE'),
-- Économie funérailles Grassfields (nov-mars)
('FUNERAL',   'Économie funérailles Grassfields (hiver)', '2026-11-01', '2026-11-30', 'EMPATHETIC', 'CM-OUE');

-- Festivals culturels majeurs 2026
INSERT INTO cultural_context (event_type, event_name, start_date, end_date, tone_vector, region) VALUES
-- Festival Toupouri — lutte traditionnelle (Figuil)
('FESTIVAL',  'Festival Toupouri 2026',    '2026-01-10', '2026-01-12', 'FESTIVE',    'CM-NORD'),
-- Fête du Coton (Garoua)
('MARKET_DAY','Fête du Coton Garoua 2026', '2026-01-15', '2026-01-18', 'NEUTRAL',    'CM-NORD'),
-- Race of Hope / Mont Cameroun + festival
('FESTIVAL',  'Race of Hope Mont Cameroun 2026', '2026-02-01', '2026-02-02', 'FESTIVE', 'CM-SOU'),
-- Festival Baka (Yokadouma)
('FESTIVAL',  'Festival Baka 2026',        '2026-03-05', '2026-03-08', 'FESTIVE',    'CM-EST'),
-- Lebialem Cultural Festival (Menji)
('FESTIVAL',  'Lebialem Cultural Festival 2026', '2026-03-10', '2026-03-14', 'FESTIVE', 'CM-SOU'),
-- Salon de l''artisanat
('MARKET_DAY','Salon Artisanat Cameroun 2026', '2026-03-25', '2026-03-27', 'NEUTRAL', 'CM'),
-- FENAC Douala (source MINAC — dates indicatives avril)
('FESTIVAL',  'FENAC 2026 — Bertoua',      '2026-04-15', '2026-04-25', 'FESTIVE',    'CM-EST'),
-- Semaine de la Culture
('FESTIVAL',  'Semaine de la Culture 2026','2026-05-12', '2026-05-18', 'FESTIVE',    'CM'),
-- Festival Écrans Noirs (Yaoundé)
('FESTIVAL',  'Festival Écrans Noirs 2026','2026-07-05', '2026-07-12', 'FESTIVE',    'CM'),
-- Festi-Bikutsi (Yaoundé) — source MINAC
('FESTIVAL',  'Festival Bikutsi 2026',     '2026-07-15', '2026-07-20', 'FESTIVE',    'CM'),
-- Biennale d''art contemporain Douala
('FESTIVAL',  'Biennale Art Douala 2026',  '2026-07-25', '2026-07-27', 'FESTIVE',    'CM-LIT'),
-- Festival Medumba (Bangangté)
('FESTIVAL',  'Festival Medumba 2026',     '2026-08-05', '2026-08-10', 'FESTIVE',    'CM-OUE'),
-- Fête du Cacao (Sangmélima)
('MARKET_DAY','Fête du Cacao Sangmélima 2026', '2026-08-15', '2026-08-18', 'NEUTRAL','CM-SUD'),
-- Festivals chefferies Grassfields (août)
('FESTIVAL',  'Festivals Chefferies Grassfields 2026', '2026-08-01', '2026-08-31', 'FESTIVE', 'CM-OUE'),
-- SIILY — Salon du livre Yaoundé
('FESTIVAL',  'SIILY — Salon du Livre 2026', '2026-08-22', '2026-08-24', 'NEUTRAL', 'CM'),
-- RECAN — Rentrée Culturelle Annuelle
('FESTIVAL',  'RECAN 2026',                '2026-09-15', '2026-09-20', 'FESTIVE',    'CM'),
-- Ngondo (période + culmination 6 déc)
('FESTIVAL',  'Ngondo 2026 — période',     '2026-09-26', '2026-12-06', 'FESTIVE',    'CM-LIT'),
('FESTIVAL',  'Ngondo 2026 — culmination', '2026-12-06', '2026-12-06', 'FESTIVE',    'CM-LIT'),
-- Festival Mvet (Ebolowa)
('FESTIVAL',  'Festival Mvet 2026',        '2026-10-10', '2026-10-15', 'FESTIVE',    'CM-SUD'),
-- Festival Kapsiki (Rhumsiki)
('FESTIVAL',  'Festival Kapsiki 2026',     '2026-11-18', '2026-11-22', 'FESTIVE',    'CM-NORD'),
-- FESMUDAP (Yaoundé)
('FESTIVAL',  'FESMUDAP 2026',             '2026-11-10', '2026-11-16', 'FESTIVE',    'CM'),
-- Nguon Bamoun 549e édition (Foumban)
('FESTIVAL',  'Nguon 2026 — 549e édition', '2026-12-04', '2026-12-13', 'FESTIVE',    'CM-OUE'),
-- Lela Festival (Bali Nyonga)
('FESTIVAL',  'Lela Festival Bali 2026',   '2026-12-20', '2026-12-22', 'FESTIVE',    'CM-NOU'),
-- Ngouon Bandjoun
('FESTIVAL',  'Ngouon Bandjoun 2026',      '2026-12-12', '2026-12-14', 'FESTIVE',    'CM-OUE'),
-- Fête des Fons (Bamenda)
('FESTIVAL',  'Fête des Fons 2026',        '2026-12-15', '2026-12-17', 'FESTIVE',    'CM-NOU'),
-- Fête du Mazagway (Mora)
('FESTIVAL',  'Fête du Mazagway 2026',     '2026-12-18', '2026-12-20', 'FESTIVE',    'CM-NORD');

-- Index sur les nouvelles entrées 2026 (portable PG + H2 nodocker — pas d'index partiel)
CREATE INDEX IF NOT EXISTS idx_cultural_context_2026
  ON cultural_context (start_date, end_date);
