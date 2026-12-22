from fastapi import Request, HTTPException

def get_rag_pipeline(request: Request):
    """Dependency resolver that returns the active KortexRAG pipeline."""
    rag = getattr(request.app.state, "rag_pipeline", None)
    if not rag:
        raise HTTPException(
            status_code=503, 
            detail="Kortex RAG Engine is currently offline or failed to initialize. Check if Neo4j is running, Ollama is running (for embeddings), and your GROQ_API_KEY is configured."
        )
    return rag

def get_ingestion_status(request: Request) -> dict:
    """Dependency resolver that returns the ingestion tracking dictionary."""
    return getattr(request.app.state, "ingestion_status", {})
