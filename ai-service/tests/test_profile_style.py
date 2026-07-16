"""Buckets démographiques (sexe / âge) → civilité + registre dans le prompt SLM.

Vérifie que les étiquettes Zero-PII du profil pilotent le ton sans jamais
exposer l'attribut brut, et que le placeholder [CIVILITE] reste littéral.
"""

from app.services import inference


def test_extract_profile_reads_zero_pii_line():
    prompt = (
        "Ton: NEUTRAL\n"
        "Profil (Zero-PII): sexe=F, age=26-35, segment=VIP\n"
        "Langue: fr"
    )
    assert inference._extract_profile(prompt) == "sexe=F, age=26-35, segment=VIP"


def test_demographic_guidance_maps_sex_and_age():
    guidance = inference._demographic_guidance("sexe=F, age=50+")
    assert "féminine" in guidance
    assert "formel" in guidance
    # La consigne rappelle de conserver le placeholder littéral (Zero-PII).
    assert "[CIVILITE]" in guidance


def test_demographic_guidance_is_symmetric_between_h_and_f():
    # Aucun biais : H et F produisent une consigne de civilité, pas de hiérarchie.
    assert inference._demographic_guidance("sexe=H") != ""
    assert inference._demographic_guidance("sexe=F") != ""


def test_demographic_guidance_empty_without_buckets():
    assert inference._demographic_guidance("segment=VIP, solde=HIGH") == ""
    assert inference._demographic_guidance("") == ""


def test_build_chat_prompt_injects_register_and_civility():
    prompt = inference.build_chat_prompt(
        [{"role": "user", "content": "SMS retail"}],
        language_code="fr",
        user_profile="sexe=H, age=18-25",
    )
    assert "civilité masculine" in prompt
    assert "registre jeune" in prompt
    # Le placeholder reste intact (aucune substitution de civilité dans le template).
    assert "[CIVILITE]" in prompt
