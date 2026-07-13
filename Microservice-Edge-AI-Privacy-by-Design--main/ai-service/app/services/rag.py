import logging
from llama_index.core import VectorStoreIndex, StorageContext
from llama_index.vector_stores.qdrant import QdrantVectorStore
from llama_index.embeddings.huggingface import HuggingFaceEmbedding
from qdrant_client import QdrantClient
from app.config import settings

logger = logging.getLogger(__name__)

_client: QdrantClient | None = None
_index: VectorStoreIndex | None = None
_embed_model: HuggingFaceEmbedding | None = None


def get_qdrant_client() -> QdrantClient:
    global _client
    if _client is None:
        _client = QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)
    return _client


def get_embed_model() -> HuggingFaceEmbedding:
    global _embed_model
    if _embed_model is None:
        logger.info("Loading embedding model: %s", settings.embedding_model)
        _embed_model = HuggingFaceEmbedding(model_name=settings.embedding_model)
    return _embed_model


def get_index() -> VectorStoreIndex:
    global _index
    if _index is None:
        client = get_qdrant_client()
        vector_store = QdrantVectorStore(
            client=client,
            collection_name=settings.qdrant_collection,
        )
        storage_context = StorageContext.from_defaults(vector_store=vector_store)
        _index = VectorStoreIndex.from_vector_store(
            vector_store,
            storage_context=storage_context,
            embed_model=get_embed_model(),
        )
    return _index


def query(text: str, sector: str, language_code: str, top_k: int = 3) -> list[str]:
    """Retrieve relevant cultural context chunks from Qdrant."""
    try:
        index = get_index()
        retriever = index.as_retriever(similarity_top_k=top_k)
        enriched_query = f"sector:{sector} language:{language_code} {text}"
        nodes = retriever.retrieve(enriched_query)
        return [node.get_content() for node in nodes]
    except Exception as e:
        logger.error("RAG query failed: %s", e)
        return []


def is_connected() -> bool:
    try:
        get_qdrant_client().get_collections()
        return True
    except Exception:
        return False
