import os
import uuid
import shutil
import json
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, BackgroundTasks
from routers import get_rag_pipeline, get_ingestion_status
from pipeline import KortexRAG, run_ingestion_pipeline
from pipeline.config import CONVERTED_MD_DIR

router = APIRouter()

@router.post("/api/upload")
async def upload_endpoint(
    background_tasks: BackgroundTasks, 
    file: UploadFile = File(...),
    rag_pipeline: KortexRAG = Depends(get_rag_pipeline),
    ingestion_status: dict = Depends(get_ingestion_status)
):
    if not file.filename.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
        
    ingestion_id = str(uuid.uuid4())
    file_path = f"back-end/uploads/{ingestion_id}_{file.filename}"
    
    # Save the file locally
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {e}")
        
    # Initialize progress tracking state with steps
    ingestion_status[ingestion_id] = {
        "status": "uploading",
        "progress": 10,
        "filename": file.filename,
        "message": "File uploaded. Enqueueing ingestion pipeline...",
        "steps": {
            "upload": {"status": "completed", "message": "File saved locally."},
            "convert": {"status": "pending", "message": "Pending"},
            "split": {"status": "pending", "message": "Pending"},
            "embed": {"status": "pending", "message": "Pending"},
            "graph": {"status": "pending", "message": "Pending"}
        }
    }
    
    # Start the ingestion pipeline as an asynchronous background task
    background_tasks.add_task(
        run_ingestion_pipeline, 
        ingestion_id, 
        file_path, 
        file.filename,
        ingestion_status, 
        rag_pipeline.driver
    )
    
    return {
        "ingestion_id": ingestion_id,
        "filename": file.filename
    }

@router.get("/api/ingest/status/{ingestion_id}")
async def get_ingestion_status_endpoint(
    ingestion_id: str,
    ingestion_status: dict = Depends(get_ingestion_status)
):
    if ingestion_id not in ingestion_status:
        raise HTTPException(status_code=404, detail="Ingestion ID not found.")
    return ingestion_status[ingestion_id]

@router.get("/api/documents")
async def get_documents():
    metadata_path = "back-end/uploads/documents.json"
    if not os.path.exists(metadata_path):
        return []
    try:
        with open(metadata_path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read document list: {e}")

@router.delete("/api/documents/{filename}")
async def delete_document(
    filename: str,
    rag_pipeline: KortexRAG = Depends(get_rag_pipeline)
):
    # 1. Clean Chroma and Neo4j
    try:
        rag_pipeline.delete_document_data(filename)
    except Exception as e:
        print(f"Error during database deletion: {e}")
        
    # 2. Delete local uploaded PDF file
    uploaded_deleted = False
    try:
        if os.path.exists("back-end/uploads"):
            for item in os.listdir("back-end/uploads"):
                if item.endswith(f"_{filename}") or item == filename:
                    os.remove(os.path.join("back-end/uploads", item))
                    uploaded_deleted = True
    except Exception as e:
        print(f"Error removing upload file: {e}")
        
    # 3. Delete markdown conversion file
    md_deleted = False
    try:
        stem = Path(filename).stem
        md_path = os.path.join(CONVERTED_MD_DIR, f"{stem}.md")
        if os.path.exists(md_path):
            os.remove(md_path)
            md_deleted = True
    except Exception as e:
        print(f"Error removing markdown file: {e}")
        
    # 4. Remove entry from documents.json
    metadata_path = "back-end/uploads/documents.json"
    if os.path.exists(metadata_path):
        try:
            with open(metadata_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            new_data = [doc for doc in data if doc["filename"] != filename]
            with open(metadata_path, "w", encoding="utf-8") as f:
                json.dump(new_data, f, indent=2)
        except Exception as e:
            print(f"Error updating documents metadata: {e}")
            
    return {
        "status": "success",
        "message": f"Successfully deleted document: {filename}",
        "pdf_deleted": uploaded_deleted,
        "markdown_deleted": md_deleted
    }

@router.post("/api/documents/clear")
async def clear_database(
    rag_pipeline: KortexRAG = Depends(get_rag_pipeline)
):
    # 1. Wipe vector database and Neo4j graph
    try:
        rag_pipeline.clear_all_database()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to wipe databases: {e}")
        
    # 2. Remove all local uploads (except documents.json)
    try:
        if os.path.exists("back-end/uploads"):
            for item in os.listdir("back-end/uploads"):
                if item != "documents.json":
                    item_path = os.path.join("back-end/uploads", item)
                    if os.path.isdir(item_path):
                        shutil.rmtree(item_path)
                    else:
                        os.remove(item_path)
    except Exception as e:
        print(f"Error cleaning uploads: {e}")
        
    # 3. Remove all converted markdown files
    try:
        if os.path.exists(CONVERTED_MD_DIR):
            for item in os.listdir(CONVERTED_MD_DIR):
                item_path = os.path.join(CONVERTED_MD_DIR, item)
                if os.path.isdir(item_path):
                    shutil.rmtree(item_path)
                else:
                    os.remove(item_path)
    except Exception as e:
        print(f"Error cleaning markdown conversions: {e}")
        
    # 4. Clear/Reset documents.json
    try:
        metadata_path = "back-end/uploads/documents.json"
        with open(metadata_path, "w", encoding="utf-8") as f:
            json.dump([], f, indent=2)
    except Exception as e:
        print(f"Error resetting documents list: {e}")
        
    return {
        "status": "success",
        "message": "Entire database and all files successfully cleared."
    }
