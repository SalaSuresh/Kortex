from fastapi import APIRouter, Request

router = APIRouter()

@router.get("/api/health")
async def health_check(request: Request):
    rag_pipeline = getattr(request.app.state, "rag_pipeline", None)
    return {
        "status": "online" if rag_pipeline is not None else "offline",
        "engine": "Kortex RAG Pipeline",
        "neo4j_connected": rag_pipeline is not None
    }
