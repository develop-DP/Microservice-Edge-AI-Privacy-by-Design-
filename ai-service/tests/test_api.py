from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.main import app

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


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "model_loaded" in data
    assert "stub_mode" in data
    assert "rag_backend" in data
