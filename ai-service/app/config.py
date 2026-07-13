from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # GGUF local (optionnel) — si absent, mode stub Zero-PII
    # Fichier recommandé: bartowski Qwen2.5-7B-Instruct-Q4_K_M.gguf
    model_path: str = "/models/Qwen2.5-7B-Instruct-Q4_K_M.gguf"
    model_n_ctx: int = 2048
    model_n_threads: int = 4
    model_n_gpu_layers: int = 0
    model_name: str = "loyalty-local-gguf"

    # RAG — lexique embarqué + Qdrant optionnel
    lexicon_path: str = str(Path(__file__).resolve().parent.parent / "data" / "cultural_lexicon.json")
    qdrant_host: str = "localhost"
    qdrant_port: int = 6333
    qdrant_collection: str = "cultural_lexicon"
    qdrant_enabled: bool = False

    embedding_model: str = "BAAI/bge-m3"
    log_level: str = "INFO"
    stub_mode_force: bool = False
    cors_origins: str = "*"


settings = Settings()
