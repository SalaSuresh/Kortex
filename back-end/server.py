import os
import json
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from pipeline import KortexRAG
from routers.health import router as health_router
from routers.chat import router as chat_router
from routers.documents import router as documents_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Starting Kortex RAG Backend...")
    # Create uploads directory if it doesn't exist
    os.makedirs("back-end/uploads", exist_ok=True)
    
    # Initialize documents metadata json if missing
    metadata_path = "back-end/uploads/documents.json"
    if not os.path.exists(metadata_path):
        with open(metadata_path, "w", encoding="utf-8") as f:
            json.dump([], f)
            
    # Initialize global state variables on the app object
    app.state.ingestion_status = {}
    
    try:
        app.state.rag_pipeline = KortexRAG()
        print("Kortex RAG Engine successfully loaded!")
    except Exception as e:
        print(f"Error starting Kortex RAG pipeline: {e}")
        app.state.rag_pipeline = None
        
    yield
    
    # Shutdown logic
    rag_pipeline = getattr(app.state, "rag_pipeline", None)
    if rag_pipeline:
        print("Closing Kortex RAG connections...")
        rag_pipeline.close()

app = FastAPI(title="Kortex API Server", lifespan=lifespan)

# Configure CORS so the React app running on port 5173 can query the API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust in production as needed
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(health_router)
app.include_router(chat_router)
app.include_router(documents_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
