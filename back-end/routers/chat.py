from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List
from routers import get_rag_pipeline
from pipeline import KortexRAG

router = APIRouter()

class ChatRequest(BaseModel):
    message: str

class ChatResponse(BaseModel):
    answer: str
    graph_facts: List[str]
    text_chunks: List[str]

@router.post("/api/chat", response_model=ChatResponse)
async def chat_endpoint(
    request: ChatRequest,
    rag_pipeline: KortexRAG = Depends(get_rag_pipeline)
):
    try:
        result = rag_pipeline.query(request.message)
        return ChatResponse(
            answer=result["answer"],
            graph_facts=result["graph_facts"],
            text_chunks=result["text_chunks"]
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
