from unittest.mock import MagicMock, patch
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.services import inference as inference_svc

client = TestClient(app)


@patch("app.services.inference.get_llm")
def test_generate_returns_text(mock_get_llm):
    mock_llm = MagicMock()
    mock_llm.return_value = {
        "choices": [{"text": "[CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!"}],
        "usage": {"completion_tokens": 20},
    }
    mock_get_llm.return_value = mock_llm

    response = client.post(
        "/generate",
        json={"prompt": "Generate a loyalty message", "max_tokens": 100, "temperature": 0.2},
    )
    assert response.status_code == 200
    data = response.json()
    assert "text" in data
    assert "[CIVILITE]" in data["text"]
    assert "tokens_used" in data
    assert "inference_ms" in data


def test_generate_stub_without_model():
    response = client.post(
        "/generate",
        json={"prompt": "retail loyalty incentive", "max_tokens": 50, "temperature": 0.2},
    )
    assert response.status_code == 200
    data = response.json()
    assert "[SOLDE_POINTS]" in data["text"]
    assert "[NOM_SECTEUR]" in data["text"]


def test_generate_stub_pidgin():
    response = client.post(
        "/generate",
        json={
            "prompt": "Langue: pidgin\nSecteur cible: RETAIL\nloyalty incentive",
            "max_tokens": 50,
            "temperature": 0.2,
        },
    )
    assert response.status_code == 200
    text = response.json()["text"]
    assert "[CIVILITE]" in text
    assert "[SOLDE_POINTS]" in text
    assert "dey wait" in text or "Make e soft" in text


def test_generate_stub_camfranglais_health():
    response = client.post(
        "/generate",
        json={
            "prompt": "Langue: camfranglais\nSecteur cible: HEALTH\nsanté points",
            "max_tokens": 50,
            "temperature": 0.2,
        },
    )
    assert response.status_code == 200
    text = response.json()["text"]
    assert "[NOM_SECTEUR]" in text
    assert "body fine" in text.lower() or "dey ready" in text.lower()


def test_generate_rejects_too_large_prompt():
    response = client.post(
        "/generate",
        json={"prompt": "x" * (settings.generate_max_prompt_chars + 1), "max_tokens": 50},
    )
    assert response.status_code == 422


def test_rag_query_returns_chunks():
    response = client.post(
        "/rag/query",
        json={
            "query": "incentive retail points",
            "sector": "RETAIL",
            "language_code": "camfranglais",
            "top_k": 3,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["retrieved_count"] >= 1
    assert len(data["context_chunks"]) >= 1
    # Pas de mélange fr/en : chunks camfranglais du lexique
    joined = " ".join(data["context_chunks"]).lower()
    assert "wack" in joined or "go check" in joined or "weh" in joined


def test_rag_query_pidgin_filters_language():
    response = client.post(
        "/rag/query",
        json={
            "query": "loyalty points shop",
            "sector": "RETAIL",
            "language_code": "pidgin",
            "top_k": 3,
        },
    )
    assert response.status_code == 200
    chunks = response.json()["context_chunks"]
    assert len(chunks) >= 1
    joined = " ".join(chunks).lower()
    assert "don" in joined or "dey" in joined or "fit" in joined
    # Phrases FR typiques absentes du panier pidgin
    assert "vos points fidélité" not in joined


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "model_loaded" in data
    assert "stub_mode" in data
    assert "rag_backend" in data
    assert "n_threads" in data
    assert "generation_ready" in data
    assert "inference_busy" in data
    assert isinstance(data["n_threads"], int)
    assert data["inference_busy"] is False or data["inference_busy"] is True
    if data.get("status") == "unavailable":
        assert data["generation_ready"] is False
        assert data["model_loaded"] is False


def test_build_chat_prompt_chatml():
    from app.services.inference import build_chat_prompt

    prompt = build_chat_prompt(
        [{"role": "user", "content": "SMS retail"}],
        rag_context="- exemple points",
        language_code="pidgin",
    )
    assert "<|im_start|>system" in prompt
    assert "<|im_start|>user" in prompt
    assert "<|im_start|>assistant" in prompt
    assert "Langue: pidgin" in prompt
    assert "[CIVILITE]" in prompt


def test_build_chat_prompt_includes_user_profile():
    from app.services.inference import build_chat_prompt

    prompt = build_chat_prompt(
        [{"role": "user", "content": "SMS retail"}],
        language_code="fr",
        user_profile="segment=AT_RISK, solde=HIGH, recence=LAPSED",
    )
    assert "Profil (Zero-PII): segment=AT_RISK" in prompt
    assert "solde=HIGH" in prompt
    assert "Adapte le ton" in prompt


def test_build_chat_prompt_omits_profile_when_blank():
    from app.services.inference import build_chat_prompt

    prompt = build_chat_prompt(
        [{"role": "user", "content": "SMS retail"}],
        language_code="fr",
        user_profile="   ",
    )
    assert "Profil (Zero-PII)" not in prompt


def test_chat_completion_accepts_user_profile():
    response = client.post(
        "/v1/chat/completions",
        json={
            "messages": [{"role": "user", "content": "retail loyalty incentive"}],
            "sector": "RETAIL",
            "language_code": "fr",
            "user_profile": "segment=VIP, solde=HIGH",
            "stream": False,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["choices"][0]["message"]["content"]


@pytest.mark.skipif(
    os.getenv("RUN_GGUF_INTEGRATION") != "1",
    reason="RUN_GGUF_INTEGRATION!=1",
)
def test_generate_real_gguf_optional():
    if not Path(settings.model_path).is_file():
        pytest.skip("MODEL_PATH absent for GGUF integration")
    inference_svc.reset_runtime_state_for_tests()
    response = client.post(
        "/generate",
        json={"prompt": "Langue: fr\nSecteur cible: RETAIL\nSMS fidélité zero pii", "max_tokens": 48},
    )
    assert response.status_code == 200
    assert inference_svc.is_stub_mode() is False
