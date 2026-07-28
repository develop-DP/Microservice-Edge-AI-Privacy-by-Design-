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
    model_n_ctx: int = 2048
    # 0 = auto (min(os.cpu_count(), 8))
    model_n_threads: int = 0
    model_n_batch: int = 512
    model_n_gpu_layers: int = 0
    model_use_mmap: bool = True
    model_use_mlock: bool = False
    model_name: str = "loyalty-local-gguf"
    model_warmup: bool = True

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

    embedding_model: str = "BAAI/bge-m3"
    log_level: str = "INFO"
    stub_mode_force: bool = False  # nodocker/CI: templates Zero-PII + ignore Qdrant
    # false = SLM GGUF uniquement (pas de repli stub silencieux)
    allow_stub_fallback: bool = True
    cors_origins: str = "*"


settings = Settings()
