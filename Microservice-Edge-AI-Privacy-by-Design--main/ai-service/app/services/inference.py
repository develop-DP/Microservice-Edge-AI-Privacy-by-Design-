import time
import logging
from llama_cpp import Llama
from app.config import settings

logger = logging.getLogger(__name__)
_llm: Llama | None = None


def get_llm() -> Llama:
    global _llm
    if _llm is None:
        logger.info("Loading Qwen3 model from %s", settings.model_path)
        _llm = Llama(
            model_path=settings.model_path,
            n_ctx=settings.model_n_ctx,
            n_threads=settings.model_n_threads,
            n_gpu_layers=settings.model_n_gpu_layers,
            verbose=False,
        )
        logger.info("Model loaded successfully")
    return _llm


def generate(prompt: str, max_tokens: int = 200, temperature: float = 0.2) -> dict:
    llm = get_llm()
    t0 = time.monotonic_ns()
    output = llm(
        prompt,
        max_tokens=max_tokens,
        temperature=temperature,
        stop=["</s>", "[INST]"],
        echo=False,
    )
    elapsed_ms = (time.monotonic_ns() - t0) // 1_000_000
    text = output["choices"][0]["text"].strip()
    tokens_used = output["usage"]["completion_tokens"]
    return {"text": text, "tokens_used": tokens_used, "inference_ms": elapsed_ms}
