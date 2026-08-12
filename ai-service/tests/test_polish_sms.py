"""Polish SMS Zero-PII — artefacts GGUF."""

from app.services.inference import polish_sms_template


def test_polish_keeps_placeholders():
    raw = '  "[CIVILITE], vos [SOLDE_POINTS] points d\' fidelite chez [NOM_SECTEUR]."  '
    out = polish_sms_template(raw)
    assert "[CIVILITE]" in out
    assert "[SOLDE_POINTS]" in out
    assert "[NOM_SECTEUR]" in out
    assert "de fidélité" in out or "de fidelite" in out.lower()
    assert "\n" not in out


def test_polish_single_line():
    out = polish_sms_template("[CIVILITE] hello\nsecond line [SOLDE_POINTS] [NOM_SECTEUR]")
    assert out.startswith("[CIVILITE]")
    assert "second line" not in out


def test_polish_strips_hallucination_after_sector():
    raw = (
        "[CIVILITE], bon retour — [SOLDE_POINTS] points pour vos achats "
        "chez [NOM_SECTEUR] des activités économiques camer"
    )
    out = polish_sms_template(raw)
    assert out.endswith("[NOM_SECTEUR]") or out.endswith("[NOM_SECTEUR].")
    assert "activités" not in out
    assert "NACAM" not in out
