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


def test_post_chat_completions_stub_pidgin():
    response = client.post(
        "/v1/chat/completions",
        json={
            "messages": [
                {"role": "user", "content": "Generate loyalty SMS retail Zero-PII"}
            ],
            "max_tokens": 80,
            "temperature": 0.2,
            "sector": "RETAIL",
            "language_code": "pidgin",
            "use_rag": True,
            "apply_guardrails": True,
        },
    )
    assert response.status_code == 200
    content = response.json()["choices"][0]["message"]["content"]
    assert "[SOLDE_POINTS]" in content
    assert "dey wait" in content or "Make e soft" in content


def test_post_chat_completions_stream_sse():
    """stream=true → SSE (plus de 400)."""
    response = client.post(
        "/v1/chat/completions",
        json={
            "messages": [{"role": "user", "content": "SMS retail Zero-PII"}],
            "stream": True,
            "max_tokens": 40,
            "use_rag": False,
            "apply_guardrails": True,
        },
    )
    assert response.status_code == 200
    assert "text/event-stream" in response.headers.get("content-type", "")
    body = response.text
    assert "data:" in body
    assert "[DONE]" in body
    assert "chat.completion.chunk" in body
    assert "edgeia.meta" in body


def test_chat_rejects_too_many_messages():
    payload = {
        "messages": [{"role": "user", "content": "ok"}] * 25,
        "stream": False,
    }
    response = client.post("/v1/chat/completions", json=payload)
    assert response.status_code == 422


def test_chat_rejects_too_large_total_content():
    big = "x" * 1800
    payload = {
        "messages": [
            {"role": "user", "content": big},
            {"role": "assistant", "content": big},
            {"role": "user", "content": big},
            {"role": "assistant", "content": big},
            {"role": "user", "content": big},
            {"role": "assistant", "content": big},
            {"role": "user", "content": big},
        ],
    }
    response = client.post("/v1/chat/completions", json=payload)
    assert response.status_code == 422
