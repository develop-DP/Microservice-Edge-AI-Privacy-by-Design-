from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    model_path: str = "/models/qwen3-8b-instruct-q4_k_m.gguf"
    model_n_ctx: int = 2048
    model_n_threads: int = 4
    model_n_gpu_layers: int = 0  # CPU-only par défaut

    qdrant_host: str = "localhost"
    qdrant_port: int = 6333
    qdrant_collection: str = "cultural_lexicon"

    embedding_model: str = "BAAI/bge-m3"

    otel_endpoint: str = "http://localhost:4318"
    log_level: str = "INFO"

    class Config:
        env_file = ".env"


settings = Settings()
