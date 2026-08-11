import pytest

from app.services.guardrails import validate
from app.services.language_style import contains_vulgarity, guideline_for

FALLBACK = (
    "[CIVILITE], vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]. Profitez-en!"
)


def test_valid_template_passes():
    t = "Bonjour [CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!"
    result, blocked = validate(t)
    assert result == t
    assert not blocked


def test_pii_phone_blocked():
    t = "Appelez +237699123456 pour vos [SOLDE_POINTS] points [CIVILITE] chez [NOM_SECTEUR]."
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked


def test_pii_full_name_blocked():
    t = "Bonjour Jean Dupont, vos [SOLDE_POINTS] points [CIVILITE] chez [NOM_SECTEUR]."
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked


def test_civility_pair_not_blocked():
    # « Bonjour Monsieur » = paire civilité whitelistée (pas un nom propre),
    # mais les 3 variables obligatoires doivent rester présentes.
    t = "Bonjour Monsieur, [CIVILITE] vos [SOLDE_POINTS] points vous attendent chez [NOM_SECTEUR]."
    result, blocked = validate(t)
    assert result == t
    assert not blocked


def test_pii_email_blocked():
    t = "Contactez user@example.com pour vos [SOLDE_POINTS] points [CIVILITE] chez [NOM_SECTEUR]."
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked


@pytest.mark.parametrize(
    "term",
    [
        "diagnostic",
        "prescription",
        "posologie",
        "traitement",
        "pathologie",
        "cancer",
        "diabète",
        "vih",
        "médicament",
    ],
)
def test_forbidden_medical_terms_blocked(term):
    t = f"Votre {term} est prêt. [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]"
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked


def test_vulgar_tone_blocked():
    t = "[CIVILITE], go niass with [SOLDE_POINTS] points chez [NOM_SECTEUR]."
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked
    assert contains_vulgarity(t)


def test_empty_template_returns_fallback():
    result, blocked = validate("")
    assert result == FALLBACK
    assert blocked


def test_none_template_returns_fallback():
    result, blocked = validate(None)
    assert result == FALLBACK
    assert blocked


def test_template_without_variables_gets_fallback():
    t = "Profitez de nos offres spéciales!"
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked


def test_template_missing_one_variable_gets_fallback():
    t = "[CIVILITE], vos points chez [NOM_SECTEUR]!"
    result, blocked = validate(t)
    assert result == FALLBACK
    assert blocked


def test_camfranglais_guideline_mentions_markers():
    g = guideline_for("camfranglais")
    assert "go" in g
    assert "pidgin" in g.lower()
