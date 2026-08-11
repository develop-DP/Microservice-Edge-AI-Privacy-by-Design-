from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        protected_namespaces=("settings_",),
    )

    # GGUF local (optionnel) — si absent, mode stub Zero-PII
    # Fichier recommandé: bartowski Qwen2.5-7B-Instruct-Q4_K_M.gguf
    # Fine-tune: loyalty-lora-Q4_K_M.gguf (voir training/export_gguf.md)
    model_path: str = "/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf"
    # n_ctx 2048 : SMS/chat courts — KV plus léger sur CPU Windows (ex-4096 trop lourd)
    model_n_ctx: int = 2048
    model_n_threads: int = 0
    # n_batch 128 : stable sur Qwen2.5 + llama-cpp 0.3.x (512 → GGML_ASSERT)
    model_n_batch: int = 128
    model_n_gpu_layers: int = 0
    model_use_mmap: bool = True
    model_use_mlock: bool = False
    model_name: str = "loyalty-local-gguf"
    model_warmup: bool = True
    # SMS court : 28–32 tokens suffisent (1 ligne) ; mode rapide backend envoie ~28
    model_max_tokens_sms: int = 28
    model_temperature_sms: float = 0.1
    # Chat mode rapide (démo CPU) : plafond decode + prompt
    chat_fast_max_tokens: int = 28
    chat_fast_max_prompt_chars: int = 1100

    # RAG — lexique embarqué + Qdrant optionnel
    lexicon_path: str = str(Path(__file__).resolve().parent.parent / "data" / "cultural_lexicon.json")
    cameroon_stats_path: str = str(
        Path(__file__).resolve().parent.parent / "data" / "cameroon_stats.json"
    )
    ethno_calendar_path: str = str(
        Path(__file__).resolve().parent.parent / "data" / "ethno_calendar.json"
    )
    qdrant_host: str = "localhost"
    qdrant_port: int = 6333
    qdrant_collection: str = "cultural_lexicon"
    qdrant_enabled: bool = False
    # Timeout client (s) — indexation host peut coincider avec CPU GGUF
    qdrant_timeout: float = 120.0

    embedding_model: str = "BAAI/bge-m3"
    log_level: str = "INFO"
    stub_mode_force: bool = False  # nodocker/CI: templates Zero-PII + ignore Qdrant
    # false = SLM GGUF uniquement (pas de repli stub silencieux)
    allow_stub_fallback: bool = False
    chat_max_messages: int = 20
    chat_max_message_chars: int = 2000
    chat_max_total_chars: int = 12000
    # Prefill CPU ≈ linéaire en longueur de prompt — plafonner pour le host
    # Assez haut pour prompts riches backend ; truncate soft dans generate()
    generate_max_prompt_chars: int = 2800
    environment: str = "development"
    cors_origins: str = "*"


settings = Settings()
