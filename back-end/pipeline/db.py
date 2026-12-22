import chromadb
from neo4j import GraphDatabase
from llama_index.embeddings.ollama import OllamaEmbedding
from llama_index.llms.groq import Groq
from .config import (
    DB_PATH, 
    NEO4J_URI, 
    NEO4J_USERNAME, 
    NEO4J_PASSWORD, 
    LLM_MODEL, 
    EMBED_MODEL, 
    GROQ_API_KEY
)

def get_chroma_client():
    """Initializes and returns a Persistent Client for Chroma DB."""
    return chromadb.PersistentClient(path=DB_PATH)

def get_chroma_collection(client=None):
    """Retrieves or creates the main vector embeddings collection."""
    if client is None:
        client = get_chroma_client()
    return client.get_or_create_collection("kortex_collection")

def get_neo4j_driver():
    """Establishes connections to the local Neo4j database instance."""
    try:
        driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USERNAME, NEO4J_PASSWORD))
        driver.verify_connectivity()
        return driver
    except Exception as e:
        raise ConnectionError(f"Error connecting to Neo4j database: {e}")

def get_embeddings():
    """Returns LlamaIndex Ollama Embedding adapter."""
    return OllamaEmbedding(model_name=EMBED_MODEL)

def get_llm(temperature=0.3):
    """Returns LlamaIndex Groq LLM adapter."""
    return Groq(model=LLM_MODEL, api_key=GROQ_API_KEY, temperature=temperature)
