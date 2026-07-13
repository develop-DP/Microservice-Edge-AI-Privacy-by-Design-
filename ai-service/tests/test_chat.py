from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_get_chat_completions_lists_model():
    response = client.get("/v1/chat/completions")
    assert response.status_code == 200
    data = response.json()
    assert data["object"] == "list"
    assert len(data["data"]) >= 1
    assert "id" in data["data"][0]


def test_post_chat_completions_stub():
    response = client.post(
        "/v1/chat/completions",
        json={
            "messages": [
                {
                    "role": "user",
                    "content": "Génère un SMS fidélité retail Zero-PII",
                }
            ],
            "max_tokens": 80,
            "temperature": 0.2,
            "sector": "RETAIL",
            "language_code": "fr",
            "use_rag": True,
            "apply_guardrails": True,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["object"] == "chat.completion"
    content = data["choices"][0]["message"]["content"]
    assert "[CIVILITE]" in content or "[SOLDE_POINTS]" in content
    assert "usage" in data
    assert data["stub_mode"] is True or data["stub_mode"] is False
