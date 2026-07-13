"""Runtime/static evidence for PFE gap claims. Writes NDJSON to debug-71c0e4.log."""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOG = ROOT / "debug-71c0e4.log"
SESSION = "71c0e4"
RUN = "pfe-gaps-1"


def log(hypothesis_id: str, location: str, message: str, data: dict) -> None:
    # #region agent log
    payload = {
        "sessionId": SESSION,
        "runId": RUN,
        "hypothesisId": hypothesis_id,
        "location": location,
        "message": message,
        "data": data,
        "timestamp": int(time.time() * 1000),
    }
    with LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps(payload, ensure_ascii=False) + "\n")
    # #endregion
    print(f"[{hypothesis_id}] {message} -> {data}")


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""


def main() -> None:
    compose = read(ROOT / "docker-compose.yml")
    services = set(re.findall(r"(?m)^  ([a-z0-9_-]+):", compose))
    # volumes/networks also match — filter known infra noise later in data

    # H1 Auth: no keycloak in compose; SPRING_PROFILES_ACTIVE=dev; SecurityConfig permitAll
    security = read(ROOT / "backend-service/src/main/java/com/loyaltyswitch/edgeAI/config/SecurityConfig.java")
    env_example = read(ROOT / ".env.example")
    log(
        "H1",
        "debug_pfe_gaps.py:auth",
        "Auth stack presence",
        {
            "compose_has_keycloak": "keycloak" in services or "keycloak:" in compose.lower(),
            "compose_services": sorted(s for s in services if s not in {"postgres_data", "grafana_data", "qdrant_data", "loyalty_net"}),
            "env_mentions_jwt_issuer": "JWT_ISSUER_URI" in env_example,
            "security_dev_permit_all": "permitAll()" in security and '@Profile("dev | test")' in security,
            "frontend_package_has_keycloak": "keycloak" in read(ROOT / "frontend/package.json").lower(),
            "frontend_src_has_authorization": "Authorization" in read(ROOT / "frontend/src/api/client.ts")
            if (ROOT / "frontend/src/api/client.ts").exists()
            else False,
        },
    )

    # H2 Gateway: no dedicated gateway / prod reverse-proxy beyond frontend nginx
    frontend_nginx = read(ROOT / "frontend/nginx.conf") if (ROOT / "frontend/nginx.conf").exists() else ""
    log(
        "H2",
        "debug_pfe_gaps.py:gateway",
        "Gateway / reverse-proxy presence",
        {
            "compose_has_gateway": any(x in services for x in ("gateway", "api-gateway", "traefik", "nginx")),
            "frontend_has_nginx_conf": bool(frontend_nginx),
            "nginx_proxy_api": "/api" in frontend_nginx,
            "checklist_gateway_open": "- [ ] Gateway" in read(ROOT / "docs/CHECKLIST.md"),
        },
    )

    # H3 OTEL: endpoint configured, no collector in stack
    props = read(ROOT / "backend-service/src/main/resources/application.properties")
    log(
        "H3",
        "debug_pfe_gaps.py:otel",
        "OTEL collector vs backend config",
        {
            "backend_has_otlp_endpoint": "OTEL_EXPORTER_OTLP_ENDPOINT" in props or "otlp.tracing" in props,
            "compose_has_otel_collector": any(
                x in compose.lower() for x in ("otel-collector", "opentelemetry-collector", "otel/opentelemetry")
            ),
            "compose_has_prometheus_profile": "prometheus:" in compose,
        },
    )

    # H4 Qdrant: optional profile, default lexicon
    cfg = read(ROOT / "ai-service/app/config.py")
    rag = read(ROOT / "ai-service/app/services/rag.py")
    log(
        "H4",
        "debug_pfe_gaps.py:qdrant",
        "RAG backend defaults",
        {
            "qdrant_enabled_default_false": "qdrant_enabled: bool = False" in cfg,
            "compose_qdrant_has_profile": "profiles:" in compose and "qdrant" in compose,
            "rag_mentions_lexicon": "lexicon" in rag.lower(),
            "gguf_files_present": [p.name for p in (ROOT / "ai-service/models").glob("*.gguf")]
            if (ROOT / "ai-service/models").exists()
            else [],
        },
    )

    # H5 Streaming SSE (stream=true → StreamingResponse, plus de 400 dédié stream)
    chat = read(ROOT / "ai-service/app/routers/chat.py")
    stream_probe: dict = {
        "source_has_stream_branch": "request.stream" in chat,
        "source_uses_sse": "text/event-stream" in chat and "StreamingResponse" in chat,
        "source_raises_400_on_stream": (
            "if request.stream" in chat
            and "HTTPException(status_code=400" in chat
            and "stream" in chat[chat.find("if request.stream") : chat.find("if request.stream") + 200]
        ),
    }
    try:
        req = urllib.request.Request(
            "http://127.0.0.1:8000/v1/chat/completions",
            data=json.dumps(
                {
                    "model": "loyalty-local-gguf",
                    "messages": [{"role": "user", "content": "ping"}],
                    "stream": True,
                }
            ).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            stream_probe["runtime_status"] = resp.status
            stream_probe["runtime_body"] = resp.read()[:200].decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        stream_probe["runtime_status"] = e.code
        stream_probe["runtime_body"] = e.read()[:200].decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001 — diagnose offline stack
        stream_probe["runtime_error"] = type(e).__name__
        stream_probe["runtime_error_msg"] = str(e)[:120]
    log("H5", "debug_pfe_gaps.py:stream", "Streaming chat behavior", stream_probe)

    # H6 JaCoCo configured at 70%, coverage unknown until mvn
    pom = read(ROOT / "backend-service/pom.xml")
    log(
        "H6",
        "debug_pfe_gaps.py:jacoco",
        "JaCoCo gate configuration",
        {
            "jacoco_plugin_present": "jacoco-maven-plugin" in pom,
            "minimum_0_70": "<minimum>0.70</minimum>" in pom,
            "jacoco_report_exists": (ROOT / "backend-service/target/site/jacoco/index.html").exists(),
        },
    )

    # H7 Frontend tests absent
    pkg = read(ROOT / "frontend/package.json")
    test_files = list((ROOT / "frontend").rglob("*.test.*")) + list((ROOT / "frontend").rglob("*.spec.*"))
    log(
        "H7",
        "debug_pfe_gaps.py:frontend-tests",
        "Frontend test tooling",
        {
            "has_vitest_dep": "vitest" in pkg.lower(),
            "has_test_script": '"test"' in pkg,
            "test_files_count": len(test_files),
            "test_files": [str(p.relative_to(ROOT)) for p in test_files[:10]],
        },
    )

    # H8 Academic deliverables absent
    docs = list((ROOT / "docs").glob("*")) if (ROOT / "docs").exists() else []
    academic = [
        p.name
        for p in ROOT.rglob("*")
        if p.is_file()
        and any(k in p.name.lower() for k in ("rapport", "soutenance", "slides", "presentation", "demo"))
        and "node_modules" not in str(p)
    ][:20]
    log(
        "H8",
        "debug_pfe_gaps.py:academic",
        "Academic deliverables scan",
        {
            "docs_files": [p.name for p in docs],
            "academic_named_files": academic,
        },
    )

    print(f"\nWrote evidence to {LOG}")


if __name__ == "__main__":
    main()
