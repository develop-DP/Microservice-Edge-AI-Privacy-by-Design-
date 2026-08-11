# Design of a Privacy‑by‑Design Edge‑AI Microservice for Automating Multi‑Channel, Multi‑Sector Loyalty Micro‑Incentives
Author: (Your name)  
Project: Loyalty Switch — Cameroon case study  
Date: (fill)  

---

Contents
1. Executive summary  
2. Problem statement and objectives  
3. Research methodology (how the literature review is done)  
4. Literature review: summary and how evidence maps to variables  
5. Candidate variables — full table with scientific justification  
6. Descriptive statistics & exploratory data analysis plan  
7. Quantitative analyses and hypothesis tests (correlation, causality, A/B design)  
8. Qualitative analysis (cross-tabs, segmentation, lexicon analysis)  
9. Feature selection & feature engineering strategy  
10. Mathematical modeling of the Scoring Index (SI) with weight justification methods  
11. End‑to‑end dataset design, encoding, and feature store layout  
12. Privacy‑by‑Design & security architecture (Zero‑PII)  
13. Edge‑AI implementation notes (model, quantization, latency targets)  
14. Validation, benchmarks and evaluation metrics  
15. Standards, norms, and legal guidance (global + Cameroon guidance)  
16. Implementation checklist, reproducibility, and auditability  
17. Appendix A — Recommended literature, search queries and sources  
18. Appendix B — Example synthetic data schema and small sample  
19. Appendix C — Suggested templates for model cards, data sheets, and threat model

---

1. Executive summary
This document defines a scientifically justifiable variable set and dataset design for an Edge‑AI microservice ("Loyalty Switch") that recommends micro‑incentives across retail, healthcare and transport in Cameroon while preserving zero‑PII. It prescribes a research‑first workflow: literature mapping → variable candidate list → quantitative & qualitative validation → feature selection → formal SI model derivation and justification → dataset design → privacy & architecture. The document is intended to be used as your research chapter and as industry‑grade engineering specification.

2. Problem statement and objectives
Problem: Existing loyalty systems (points → discounts) poorly translate into sustained engagement in many sub‑Saharan contexts. Cross‑sector incentive conversion (shopping → preventive healthcare, travel) is promising but raises cultural, privacy and infrastructure challenges.

Objectives:
- Produce an evidence‑based set of features that predict engagement and conversion of micro‑incentives in Cameroon.
- Define SI(t) — a scoring function to decide when and how to propose incentives, with weights justified by literature, data analysis, or multi‑expert methods.
- Architect an offline, Zero‑PII microservice with RAG for local ethno‑economic grounding and guardrails to prevent harmful outputs.
- Provide dataset, evaluation, and compliance artifacts suitable for thesis and production.

3. Research methodology (how the literature review is done)
- Databases: Google Scholar, Semantic Scholar, JSTOR, PubMed (for healthcare incentives), AJOL (African Journals Online), World Bank / IFC reports, GSMA, local sources (INS Cameroon), government publications.
- Keywords to run for each variable (examples): "loyalty redemption behaviour Cameroon", "payday effect consumer spending Africa", "language personalization mobile marketing Cameroon", "tontine behavior Cameroon", "micro‑incentives health Africa randomized trial".
- Inclusion criteria: empirical studies (field or lab), RCTs, econometric analyses, systematic reviews/meta‑analyses, domain reports (World Bank, GSMA), and reputable conference proceedings (CHI, WWW, NeurIPS for personalization/NLP).
- Evidence scoring: capture number of studies and effect size direction for each variable (e.g., >10 empirical papers showing points influence → mark variable as "Strongly supported").
- For variables where Cameroon‑specific evidence is sparse, include regional SSA evidence and triangulate with expert interviews/local datasets.

4. Literature review: summary and how evidence maps to variables
(Condensed mapping; full literature list in Appendix A.)

Key evidence themes:
- Available Points / Balance: strong, robust evidence across loyalty literature and behavioral economics (balance as a key determinant of redemption probability); see loyalty program meta‑analyses and field experiments (retail & airline loyalty studies).
- Liquidity / Payday Effects: numerous empirical studies in SSA and broader development economics show large spikes in consumption right after salary receipts/paydays; affects timing of promotions and redemption.
- Language / Message Personalization: multilingual messaging increases engagement; code‑switching and local dialects (Camfranglais, Pidgin) significantly affect comprehension and trust.
- Calendar / Social Events: market days, tontine cycles, funerals, religious festivals influence spending patterns and tone appropriateness; anthropological studies and microeconomic surveys document strong effects on liquidity and social behavior.
- Sector & Target Sector: cross‑sector transferability works if incentive congruence and perceived value match; health incentive design literature warns about medical instruction boundaries.
- Persona & Demographics: segmentation (age, gender, urban/rural) often correlates with modality and redemption; but effect sizes vary — must be validated locally.

Evidence mapping method:
- For each candidate variable, list the supporting papers, the observed effect (and size if available), and context notes (study population, country, data source, limitations). Use this to label variables: Strong, Moderate, Weak evidence.

5. Candidate variables — full table with scientific justification
Below is the recommended variable table; for each variable I give Type, Source (literature or domain), How measured, and Scientific justification (concise).

| Variable | Type | Source | Measurement | Why (scientific justification) |
|---|---:|---|---|---|
| Available_Points | Numeric (int) | Loyalty program literature, RCTs | Points balance at time t | Numerous studies show redemption likelihood increases with available balance and thresholds; direct predictor of conversion. |
| Calendar_Factor | Categorical / binary flags | Behavioral econ + ethnographic studies | Flags: payday, tontine_day, market_day, holiday, funeral_period | Temporal events shape cashflow and social availability; payday increases immediate spending, tontine cycles structure liquidity sharing. |
| Liquidity_Factor | Numeric / ordinal | Consumer finance research | Proxy: days_since_payday, cash_balance_score (0–1), mobile_money_balance | Liquidity constraints are primary driver of purchasing/redeeming behavior; strong empirical support. |
| Preferred_Language | Categorical | NLP + marketing studies | Language tag: fr, en, pidgin, camfranglais | Messages in preferred language increase CTR and response; code‑switching influences tone and legitimacy. |
| Persona | Categorical / embedding | Marketing segmentation | Persona tag or vector | Persona models capture motivations and preferred incentives; literature on targeted messaging shows higher engagement. |
| Sector | Categorical | System logs / business metadata | interaction_sector (retail/health/transport) | Sector contextualizes the incentive type and acceptable tone/terminology; conversion dynamics vary by sector. |
| Target_Sector | Categorical | Business rules | target_sector | Determines conversion path and whether cross‑sector transfer is appropriate. |
| Age_Group | Categorical | Survey / KYC (if allowed; otherwise excluded) | 18–25, 26–40, 41–60, 61+ | Demographic differences in adoption and communication channel preferences; inclusion depends on privacy constraints. |
| Gender | Categorical | Survey (if allowed) | M/F/Other | May correlate with sector choice and channel preference; consider local ethics and PII constraints. |
| Region | Categorical | Geo / admin region (coarse) | Region code (non‑identifying) | Cultural and linguistic differences; market access varies. |
| Number_of_Past_Purchases | Numeric | Transaction logs (hashed IDs) | Count in last 30/90 days | Activity recency & frequency drive propensity to redeem. |
| Avg_Basket_Value | Numeric | Transaction logs | Mean purchase value | High spenders may prefer different incentives; predictive of reward elasticity. |
| Time_of_Day | Categorical | Transaction timestamp | Hour bucket | Timing affects attentiveness and channel effectiveness. |
| Channel_Preference | Categorical | Opt‑in settings | sms/whatsapp/ussd | Channel open rates differ by segment; personalization improves ROI. |
| Last_Redeemed | Numeric (days) | Transaction logs | Days since last redemption | Recency of redemption predicts willingness to convert again. |
| Linguistic_Vector | Embedding | RAG/NLP lexicon | Embedding for tone/lexicon | Captures local lexicon usage (Camfranglais, idioms) to control tone and locale. |
| Health_Risk_Flag | Binary (strict guard) | RAG + local ontologies | Flag only when authorized | Must be handled with strict guardrails — used only to avoid medical advice, not to infer condition. |
| Reward_Type_Preference | Categorical | Interaction history | discount/cashback/health_voucher/ride_credit | Matches incentive to user preferences; improves redemption. |
| Availability_Window | Numeric / categorical | Business rules + local schedule | Hours user is reachable | Ensures delivery in appropriate windows. |
| Device_Type | Categorical | Client info (coarse) | feature phone / smartphone | Affects message formatting and available channels. |
| Engagement_Score | Numeric | Derived | Rolling engagement composite | Synthesizes activity, response rates — used as stateful input. |
| Audit_Hash | Opaque string | System computed | Hash for traceability (no PII) | Enables reproducible logging without storing PII. |

Notes:
- Any variables that could be PII (exact phone number, names, addresses) must be excluded or hashed and never used directly by the model. The system must operate on UUIDs and coarse categorizations only.
- Variables marked as sensitive (Age_Group, Gender, Region, Health_Risk_Flag) must be justified by literature and approved by ethics committee; consider excluding or coarsening them if ethical/legal risk is high.

6. Descriptive statistics & exploratory data analysis plan
Goals:
- Understand marginal distributions, missingness patterns, and class imbalance.
Steps:
- For every numeric variable compute: count, mean, median, std, min, max, IQR, skewness.
- For categorical variables compute: counts, percentages, top categories, entropy.
- Missingness: generate missingness matrix and compute missingness by subgroup (e.g., region × channel).
- Visualizations: histograms (numeric), bar charts (categorical), boxplots, calendar heatmaps for temporal variables.
Example (hypothetical):
- Available_Points: mean=2300, std=540, max=12000 (report percentiles: 10/25/50/75/90).
- Liquidity_Factor: distribution skewed right; spikes 0–3 days after payday.

7. Quantitative analyses and hypothesis tests
Objectives:
- Test whether candidate variables predict redemption (dependent variable: redeemed_yes/no, or time‑to‑redemption).
Key analyses:
- Correlations: Pearson for continuous, Spearman for ordinal, point‑biserial for numeric vs binary.
- Logistic regression: redeem ~ points + liquidity + language + sector + persona + interaction terms.
- Survival analysis / Cox PH: time until redemption.
- Causal inference (if feasible): use difference‑in‑differences or instrumental variables for payday effects; RCTs where possible for message language or incentive type.
- Effect size reporting: odds ratios, marginal effects, confidence intervals, p‑values and correction for multiple hypotheses (Benjamini‑Hochberg).
Decision rules:
- Variables with negligible effect size (e.g., |odds_ratio−1| < 0.05 with p>0.05 across multiple models) should be deprioritized unless domain knowledge justifies inclusion.

8. Qualitative analysis
Approach:
- Cross‑tabulation: Region × Preferred_Language × Redemption_Rate.
- Lexical analysis for messages: extract n‑grams, code‑switching frequency, sentiment by language.
- RAG qualitative features: map calendar events (tontine_day, funeral_period) to recommended tone (respectful, deferential, celebratory).
- Human expert validation: domain experts (local sociologists, market managers, nurses) review sample templated messages for cultural appropriateness.
Deliverables:
- Frequency tables and cross-tabs.
- Small corpus of anonymized message samples annotated for tone and acceptance.

9. Feature selection & feature engineering strategy
Feature selection pipeline:
1. Univariate filter (remove zero-variance, near-zero variance).
2. Correlation filter (remove highly collinear features; use VIF threshold e.g., VIF>10).
3. Recursive feature elimination (RFE) with cross‑validation on predictive model (logistic or tree).
4. Domain‑aware manual review: keep variables with high domain importance even if automated tests degrade them slightly.
Feature engineering:
- Normalize numeric features (z‑score) for models needing scaled input.
- Encode categorical variables: one‑hot for small cardinality, embedding learned for large cardinality (e.g., persona or region).
- Temporal features: days_since_payday, is_tontine_week, market_day_lag_7.
- Interaction terms: points × liquidity, language × region.
- Binning: points bucketed into bands (e.g., 0–499, 500–1999, 2000+), but preserve numeric variant for regression checks.

10. Mathematical modeling of the Scoring Index (SI)
Problem: define SI(t) that outputs suitability score for sending an incentive now.

Formalization:
Let P = normalized Available_Points  
Lq = Liquidity_Factor (normalized 0–1)  
C = Calendar_Factor vector (one‑hot or embedding)  
Lv = Linguistic_Vector (embedding representing tone)  
S = Sector vector (one‑hot)  
E = Engagement_Score (normalized)

The SI function can be expressed as:

SI(t) = w_P * P + w_Lq * Lq + w_C · C + w_Lv · g(Lv) + w_S · S + w_E * E + ε

Where:
- w_P, w_Lq, w_E are scalar weights,
- w_C and w_S are weight vectors on categorical encodings,
- g(Lv) is a small deterministic mapping from the linguistic embedding to a scalar tone‑match score (e.g., cosine similarity between persona desired tone and local lexicon),
- ε is residual.

Weight derivation methods (choose one or combine):
A. Literature‑based priors + Bayesian update:
   - Use effect sizes (e.g., odds ratios or standardized betas) from the literature to set priors on weights.
   - Update priors with local data using Bayesian logistic regression to get posterior weights.
B. Analytic Hierarchy Process (AHP) with domain experts:
   - Get pairwise comparisons of variables from 5–10 experts (marketing, behavioral econ, public health).
   - Compute eigenvector weights and consistency ratio; use these as initial weights.
C. Data‑driven regression / ML explainability:
   - Train a predictive model (e.g., gradient boosted trees) to predict redemption probability; extract SHAP values and average them across the population to estimate relative importance.
   - Normalize these importances to sum to 1; combine with AHP / literature priors.
D. Constrained optimization (business constraints):
   - If business constrains e.g., not to over‑expose users or to cap cost, include a penalty term: SI_adj = SI − λ * Expected_Cost.

Example numeric weights (hypothetical, must be justified empirically):
- w_P = 0.42 (points carry strong predictive power in literature)
- w_Lq = 0.22 (payday/liquidity important)
- w_C (calendar aggregated weight) = 0.12
- w_Lv (language/tone) = 0.14
- w_E (engagement) = 0.10

Explainability and reproducibility:
- For each weight, include citation or local evidence. If local evidence is thin, mark weight as "prior" and plan for fast online updates (Bayesian posterior after 1k samples).
- Publish a model card and a "weight provenance table" that links each weight to its source (paper, expert, data).

11. Dataset design, encoding, and feature store layout
Dataset schema (core table row = an anonymized interaction event)

| Column | Type | Encoding / Notes |
|---|---|---|
| event_id | uuid | opaque event id |
| anon_id | uuid | user id hashed (no mapping stored) |
| timestamp | ISO8601 | event creation |
| interaction_sector | string | categorical code |
| target_sector | string | categorical code |
| available_points | int | raw + normalized column |
| liquidity_factor | float | normalized 0–1 |
| calendar_flags | json | keys: payday, tontine_day, market_day, funeral_period |
| preferred_language | string | code |
| linguistic_vector | float[] | embedding (private local store) |
| persona | string | persona id |
| num_past_purchases_30d | int | |
| avg_basket_value_30d | float | local currency |
| last_redeemed_days | int | |
| device_type | string | coarse |
| channel_preference | string | sms/whatsapp/ussd |
| engagement_score | float | derived |
| reward_recommended | string | reward category |
| reward_sent | boolean | _only for logging, not PII_
| redemption_outcome | boolean | ground truth (if available) |
| audit_hash | string | opaque hash linking event inputs (no PII) |
| rag_context_id | string | link to local RAG entry (non‑PII) |

Encoding decisions:
- Categorical → one‑hot or label encoding in model training; for production models use embeddings for high‑cardinality categories.
- Linguistic vectors and RAG content stored separately in the Feature Store/Vector DB; only vector IDs are included in events.
- No raw phone numbers, names or addresses in dataset. If required for integration, they should be held only by the host system and provided at delivery time — never stored in the model datastore.

Feature Store layout:
- Static features (persona profiles, region lexicons, sector catalogs).
- Temporal features (calendar events, public holidays, tontine schedules).
- Vector DB: local lexicon embeddings (Camfranglais/pidgin), precomputed tone embeddings per calendar event.

12. Privacy‑by‑Design & security architecture (Zero‑PII)
Key principles:
- Data minimization: only UUIDs and abstracted features.
- Locality: all model inference, RAG, and vector DB hosted on local, air‑gapped or private network servers.
- No outbound network calls from inference container.
- Template-only outputs: model returns templated text with placeholders only; host fills placeholders at delivery time.
- Auditability: cryptographic audit_hash per event; immutable logs that do not include PII.
- Guardrails: regex and semantic filters to block medical instructions, PHI patterns, or regulatory breach phrases before templates leave the microservice.
- Access control: RBAC for any admin tools; operator authentication separate from user identity.

API contract (summary):
- POST /v1/generate-template
  - Request: { anon_id: uuid, interaction_sector, target_sector, abstract_metadata: {...} }
  - Model/Service returns: { template_id, template_text_with_placeholders, variables_schema, routing, audit_hash }
  - Host system performs final variable substitution for delivery channels.

Guardrail examples:
- Regex blocklist: phone numbers, national IDs, bank account patterns.
- Medical lexicon whitelist/blacklist: only allow authorized health phrases; block dosage, prescription, or diagnosis plain text.
- Output schema validator: ensure returned JSON has template and variables_schema keys and placeholders match the schema.

13. Edge‑AI implementation notes (model, quantization, latency)
Model selection:
- Use an open SLM with permissive license and local quantization support (e.g., Llama‑style family or Mistral‑style) — availability and license must be verified.
- Quantization target: 4‑bit GGUF/AWQ with an inference runtime optimized for CPU (e.g., llama.cpp, ggml or CPU kernels) to avoid GPU dependency.

Latency and resource targets:
- P95 inference + RAG + validation < 200 ms. This is aggressive on CPU; to meet it:
  - Keep prompt short and model compact (≤8B param quantized).
  - Use local vector DB tuned for sub‑10ms retrieval (FAISS in RAM or Qdrant with in‑RAM index).
  - Precompute and cache frequently used RAG context fragments.
  - Use deterministic generation (temp=0, sampling off) to keep runtime bounded.

Model runtime & architecture:
- Model wrapper: small C++/Rust/Python service exposing a locked interface to the FastAPI/gRPC microservice.
- Deterministic operation: set seed and sampling parameters to avoid stochastic outputs that break guardrails.
- Template extraction: instruct model to output strict JSON; implement robust parsers/correctors to recover from partial outputs.

14. Validation, benchmarks and evaluation metrics
Offline metrics:
- Predictive: AUC‑ROC for redemption probability; calibration (Brier score); Precision@k.
- Business: Redemption rate lift, cost per redeemed incentive, incremental conversion.
- Fairness and subgroup analysis: disaggregate by region, language and persona to detect disparate impacts.

Online metrics (post‑deployment A/B or RCT):
- Primary: Incremental redemption (treatment vs control), conversion within window (e.g., 7 days).
- Secondary: click‑through, complaint rate, opt‑out rate, negative events (unsubscribes), adverse medical incidents.
Operational:
- Latency p95/p99, memory usage, CPU utilization.
- Security: Rate of guardrail rejections, false negatives in PHI detection.

15. Standards, norms, and legal guidance
Global standards & best practices:
- Data protection & privacy frameworks: GDPR (for data practices), plus national/regional laws (see below).
- Security & privacy standards: ISO 27001 (ISMS), ISO 27701 (privacy information), OWASP Top 10 and ASVS for web API security, NIST SP 800‑53 or NIST Privacy Framework for controls.
- Healthcare: HIPAA (as a design reference for medical data handling), but do not assume legal equivalence — consult local regulation.
- ML model governance: Model cards (Mitchell et al.), Data Sheets for Datasets (Gebru et al.), and the OECD AI Principles.
- Responsible AI: Logging, human oversight, explainability (SHAP or similar for interpretable models).

Cameroon‑specific guidance (practical checklist):
- Consult Cameroon legislation and regulators: before deployment, confirm obligations with local counsel and relevant ministries (Ministry of Posts and Telecommunications, Ministry of Public Health) and the national data protection authority if present.
- Use local statistical sources (INS Cameroon) and sector regulators for correct encoding of financial values and public holidays.
- Engage local Institutional Review Board (IRB) or ethics committee for any experiments involving people, especially for medical incentives.

Note: I provide suggested legal/regulatory checks here; do not treat them as legal advice. Engage a Cameroon attorney or institutional compliance officer.

16. Implementation checklist, reproducibility and auditability
Deliverables to implement and audit:
- Literature matrix (paper → variable → effect size / notes).
- Variable provenance table (why each variable is included, citation or expert).
- Synthetic dataset generator with same distributions and privacy guarantees for QA.
- Model card, data sheet, and guardrail unit tests (including PII exfiltration tests).
- Benchmarks: latency, memory (cold & warm), and operational runbook.
- Deployment: Docker/CNI with no egress; logging & alerting; protected admin endpoints.

17. Appendix A — Recommended literature, search queries and sources
Recommended foundational works (general):
- Kahneman, D., & Tversky, A. — Prospect Theory & decision heuristics (classic behavioral econ).
- Thaler, R. H. — Nudge: improving decisions about health, wealth and happiness.
- Goldstein, N. J., Martin, S. J., & Cialdini, R. B. — Studies on social influence & default effects.
- Aker, J.C., & Mbiti, I.M. (2010) — Mobile phones and economic development in Africa (review).
- Jack, W., & Suri, T. (2014) — Mobile money in Kenya: impact on poverty and financial behavior.
- Dupas, P., & Robinson, J. — Work on savings and health interventions in developing contexts.
- World Bank & GSMA reports on mobile penetration and behavior in SSA.
- Mitchell et al. — Model Cards for Model Reporting.
- Gebru et al. — Datasheets for Datasets.

Suggested search queries (run on Google Scholar / Semantic Scholar / AJOL / World Bank):
- "loyalty program redemption behaviour 'Africa' OR 'Cameroon' site:edu"
- "payday effect consumer spending 'sub-Saharan' 'Cameroon' 'mobile money'"
- "tontine social network Cameroon ethnography 'market days'"
- "Camfranglais code-switching Cameroon study"
- "health incentives randomized trial Africa 'vouchers' 'conditional cash transfer' 'Cameroon'"
- "message language personalization 'SMS' 'West Africa' 'Pidgin' 'Camfranglais'"

Datasets and sources to check:
- INS Cameroon (Institut National de la Statistique) — socio‑economic surveys.
- World Bank microdata / LSMS (where available for Cameroon/region).
- GSMA Mobile Economy reports.
- Local NGOs and academic institutions in Cameroon (Universities in Yaoundé/Douala).
- Public health survey datasets (DHS, MICS) for some demographic proxies.

18. Appendix B — Example synthetic data schema and small sample
(See dataset design section for schema; create synthetic samples using distributions found in Section 6. Keep only non‑PII.)

19. Appendix C — Suggested templates for model cards, data sheets, and threat model
- Provide templates and checklists for each artifact:
  - Model Card: purpose, intended use, performance, limitations, fairness, security.
  - Datasheet: provenance, collection method, cleaning steps, preprocessing, recommended metrics.
  - Threat model: enumerate attackers (insider, eavesdropper), assets, data flows, mitigations.

---

Closing and next work
This document is designed to be directly usable as a thesis chapter or as an engineering specification. The immediate next steps I recommend:
1. Run the systematic literature search using the suggested queries and fill the literature matrix with citations + effect sizes.
2. Acquire or synthesize a local dataset (respect privacy) and run the descriptive statistics and correlation steps in Sections 6–7.
3. Produce an AHP expert session (3–7 domain experts) to derive prior weights and reconcile with data‑driven importances.
4. Implement the Zero‑PII API and guardrail tests; benchmark latency with the chosen model quantization strategy.

If you want, I can:
- (A) Run an initial web literature search and assemble a literature matrix (I can fetch and list the most relevant papers for each variable), or
- (B) Generate the synthetic dataset and the analysis notebooks (Python notebooks with EDA, regression, SHAP; ready to run locally), or
- (C) Produce the model card, data sheet, and a templated OpenAPI spec for the Zero‑PII API.

Tell me which follow‑up you prefer and I will proceed.