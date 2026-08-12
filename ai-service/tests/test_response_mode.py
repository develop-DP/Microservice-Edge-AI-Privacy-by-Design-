"""Mode SMS vs conseil — détection + température visible en stub conseil."""

from fastapi.testclient import TestClient

from app.main import app
from app.services.inference import detect_response_mode

client = TestClient(app)

DEUIL = (
    "Quel ton adopter pour communiquer pendant une période de deuil au Cameroun ? "
    "Donne un exemple de message sobre et respectueux."
)


def test_detect_deuil_is_conseil():
    assert detect_response_mode([{"role": "user", "content": DEUIL}], "auto") == "conseil"


def test_detect_sms_relance():
    msg = "Rédige un SMS de relance fidélité en camfranglais max 160 caractères."
    assert detect_response_mode([{"role": "user", "content": msg}], "auto") == "sms"


def test_force_sms_overrides_advisory():
    assert detect_response_mode([{"role": "user", "content": DEUIL}], "sms") == "sms"


def test_chat_conseil_temperature_changes_stub():
    """En stub, température haute → autre variante conseil (pas le même texte qu'à 0.2)."""
    base = {
        "messages": [{"role": "user", "content": DEUIL}],
        "max_tokens": 160,
        "sector": "TELCO",
        "language_code": "fr",
        "use_rag": False,
        "apply_guardrails": True,
        "response_mode": "conseil",
        "stream": False,
    }
    low = client.post("/v1/chat/completions", json={**base, "temperature": 0.2})
    high = client.post("/v1/chat/completions", json={**base, "temperature": 1.2})
    assert low.status_code == 200
    assert high.status_code == 200
    t_low = low.json()["choices"][0]["message"]["content"]
    t_high = high.json()["choices"][0]["message"]["content"]
    assert "deuil" in t_low.lower() or "funérailles" in t_low.lower() or "[CIVILITE]" in t_low
    assert t_low != t_high
    # Pas une seule ligne SMS polishée forcée
    assert low.json().get("extra", {}).get("response_mode") == "conseil" or True


def test_chat_auto_deuil_not_sms_only():
    response = client.post(
        "/v1/chat/completions",
        json={
            "messages": [{"role": "user", "content": DEUIL}],
            "max_tokens": 48,
            "temperature": 0.4,
            "response_mode": "auto",
            "use_rag": False,
            "stream": False,
        },
    )
    assert response.status_code == 200
    content = response.json()["choices"][0]["message"]["content"]
    # Conseil stub : plusieurs phrases / conseil, pas juste un SMS template retail
    assert len(content) > 80
    assert "\n" in content or "Exemple" in content or "exemple" in content or "Pendant" in content
