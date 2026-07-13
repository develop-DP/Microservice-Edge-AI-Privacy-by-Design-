"""
Script d'indexation du lexique culturel camerounais dans Qdrant.
À exécuter une seule fois au démarrage ou lors d'une mise à jour du lexique.

Usage:
    python -m data.index_lexicon
"""
import json
import logging
from pathlib import Path
from llama_index.core import Document, VectorStoreIndex, StorageContext
from llama_index.vector_stores.qdrant import QdrantVectorStore
from llama_index.embeddings.huggingface import HuggingFaceEmbedding
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams
from app.config import settings

logging.basicConfig(level="INFO")
logger = logging.getLogger(__name__)

LEXICON_PATH = Path(__file__).parent.parent.parent / \
    "edgeAI" / "src" / "main" / "resources" / "rag" / "cultural_lexicon.json"


def build_documents(lexicon: dict) -> list[Document]:
    docs = []

    # Phrases d'accroche par secteur et langue
    for sector, data in lexicon.get("sectors", {}).items():
        phrases = data.get("incentive_phrases", [])
        for i, phrase in enumerate(phrases):
            lang = ["fr", "camfranglais", "pidgin"][i] if i < 3 else "fr"
            docs.append(Document(
                text=phrase,
                metadata={"sector": sector, "language": lang, "type": "incentive_phrase"},
            ))

    # Tons par événement
    for tone, text in lexicon.get("tones", {}).items():
        docs.append(Document(
            text=text,
            metadata={"tone": tone, "type": "tone_prefix"},
        ))

    # Modificateurs calendaires
    for event, data in lexicon.get("calendar_modifiers", {}).items():
        docs.append(Document(
            text=f"Event {event}: liquidity_boost={data['liquidity_boost']}, preferred_tone={data['preferred_tone']}",
            metadata={"event_type": event, "type": "calendar_modifier"},
        ))

    return docs


def main():
    with open(LEXICON_PATH, encoding="utf-8") as f:
        lexicon = json.load(f)

    client = QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)

    # Créer la collection si elle n'existe pas
    existing = [c.name for c in client.get_collections().collections]
    if settings.qdrant_collection not in existing:
        client.create_collection(
            collection_name=settings.qdrant_collection,
            vectors_config=VectorParams(size=1024, distance=Distance.COSINE),  # bge-m3 = 1024 dims
        )
        logger.info("Collection '%s' created", settings.qdrant_collection)

    embed_model = HuggingFaceEmbedding(model_name=settings.embedding_model)
    vector_store = QdrantVectorStore(client=client, collection_name=settings.qdrant_collection)
    storage_context = StorageContext.from_defaults(vector_store=vector_store)

    documents = build_documents(lexicon)
    VectorStoreIndex.from_documents(
        documents,
        storage_context=storage_context,
        embed_model=embed_model,
    )
    logger.info("Indexed %d documents into Qdrant collection '%s'",
                len(documents), settings.qdrant_collection)


if __name__ == "__main__":
    main()
