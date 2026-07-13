import pytest
from unittest.mock import patch, MagicMock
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

    response = client.post("/generate", json={
        "prompt": "Generate a loyalty message",
        "max_tokens": 100,
        "temperature": 0.2,
    })
    assert response.status_code == 200
    data = response.json()
    assert "text" in data
    assert "tokens_used" in data
    assert "inference_ms" in data


@patch("app.services.rag.get_index")
def test_rag_query_returns_chunks(mock_get_index):
    mock_node = MagicMock()
    mock_node.get_content.return_value = "Ton panier te rapporte des points wack!"
    mock_retriever = MagicMock()
    mock_retriever.retrieve.return_value = [mock_node]
    mock_index = MagicMock()
    mock_index.as_retriever.return_value = mock_retriever
    mock_get_index.return_value = mock_index

    response = client.post("/rag/query", json={
        "query": "incentive retail",
        "sector": "RETAIL",
        "language_code": "camfranglais",
        "top_k": 3,
    })
    assert response.status_code == 200
    data = response.json()
    assert data["retrieved_count"] == 1
    assert len(data["context_chunks"]) == 1


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "model_loaded" in data
    assert "qdrant_connected" in data
