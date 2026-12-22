import os
import time
import json
from pathlib import Path
from docling.document_converter import DocumentConverter
from llama_index.core import StorageContext, VectorStoreIndex
from llama_index.core import Document as LlamaDocument
from llama_index.core.node_parser import SentenceSplitter
from llama_index.vector_stores.chroma import ChromaVectorStore

from .config import METADATA_PATH, CONVERTED_MD_DIR
from .db import get_chroma_collection, get_embeddings, get_llm

def update_documents_metadata(filename: str, status: str, chunks: int = 0, message: str = ""):
    """Helper to update a persistent JSON log of all uploaded/processed documents."""
    data = []
    
    # Create directory if missing
    os.makedirs(os.path.dirname(METADATA_PATH), exist_ok=True)
    
    if os.path.exists(METADATA_PATH):
        try:
            with open(METADATA_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            data = []
            
    # Find existing or append
    found = False
    for doc in data:
        if doc["filename"] == filename:
            doc["status"] = status
            doc["timestamp"] = time.time()
            doc["chunks"] = chunks
            doc["message"] = message
            found = True
            break
            
    if not found:
        data.append({
            "filename": filename,
            "timestamp": time.time(),
            "status": status,
            "chunks": chunks,
            "message": message
        })
        
    try:
        with open(METADATA_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print(f"Failed to write metadata: {e}")

def run_ingestion_pipeline(ingestion_id: str, file_path: str, original_filename: str, ingestion_status: dict, neo4j_driver):
    """Orchestrates PDF layout extraction, chunking, embedding generation, and graph indexing."""
    local_filename = os.path.basename(file_path)
    stem = Path(file_path).stem
    
    # Initialize step statuses
    steps = {
        "upload": {"status": "completed", "message": "File saved locally."},
        "convert": {"status": "pending", "message": "Pending"},
        "split": {"status": "pending", "message": "Pending"},
        "embed": {"status": "pending", "message": "Pending"},
        "graph": {"status": "pending", "message": "Pending"}
    }
    
    # Register document as processing in metadata list
    update_documents_metadata(original_filename, "processing", 0, "Ingestion queue started...")

    try:
        # --- Step 1: Layout Extraction (Docling) ---
        print(f"[{ingestion_id}] Step 1: Layout Extraction (Docling) started...")
        steps["convert"] = {"status": "active", "message": "Extracting structural layout using Docling..."}
        ingestion_status[ingestion_id].update({
            "status": "converting",
            "progress": 20,
            "message": "Extracting structural layout using Docling...",
            "steps": steps
        })
        
        converter = DocumentConverter()
        result = converter.convert(file_path)
        markdown_output = result.document.export_to_markdown()
        
        # Save markdown file
        output_folder = Path(CONVERTED_MD_DIR)
        output_folder.mkdir(exist_ok=True)
        md_file_path = output_folder / f"{stem}.md"
        with open(md_file_path, "w", encoding="utf-8") as f:
            f.write(markdown_output)
            
        print(f"[{ingestion_id}] Layout extraction finished. Markdown saved to {md_file_path}")
        steps["convert"] = {"status": "completed", "message": f"Saved structure ({len(markdown_output)} chars)."}

        # --- Step 2: LlamaIndex Sentence Splitting ---
        print(f"[{ingestion_id}] Step 2: Splitting started...")
        steps["split"] = {"status": "active", "message": "Splitting document into sentences..."}
        ingestion_status[ingestion_id].update({
            "status": "splitting",
            "progress": 45,
            "message": "Splitting paragraphs into overlapping chunks...",
            "steps": steps
        })
        
        # Initialize splitter
        splitter = SentenceSplitter(chunk_size=1000, chunk_overlap=150)
        doc = LlamaDocument(text=markdown_output, metadata={"source": original_filename})
        nodes = splitter.get_nodes_from_documents([doc])
        total_chunks = len(nodes)
        print(f"[{ingestion_id}] Created {total_chunks} nodes.")
        steps["split"] = {"status": "completed", "message": f"Split document into {total_chunks} nodes."}

        # --- Step 3: Generate Text Embeddings (Chroma) ---
        print(f"[{ingestion_id}] Step 3: Vector DB embedding started...")
        steps["embed"] = {"status": "active", "message": f"Generating vector embeddings for {total_chunks} chunks..."}
        ingestion_status[ingestion_id].update({
            "status": "embedding",
            "progress": 65,
            "message": f"Generating vector embeddings for {total_chunks} chunks...",
            "steps": steps
        })
        
        # Initialize Chroma Vector Store adapter
        chroma_collection = get_chroma_collection()
        vector_store = ChromaVectorStore(chroma_collection=chroma_collection)
        storage_context = StorageContext.from_defaults(vector_store=vector_store)
        embed_model = get_embeddings()
        
        # Write to Chroma DB in batches of 30 to manage memory
        batch_size = 30
        for i in range(0, total_chunks, batch_size):
            batch = nodes[i : i + batch_size]
            
            # Build indexing for the batch; LlamaIndex performs vectorization and saves dynamically
            VectorStoreIndex(
                nodes=batch,
                storage_context=storage_context,
                embed_model=embed_model
            )
            
            percent_done = min(65 + int((i + len(batch)) / total_chunks * 15), 80)
            steps["embed"] = {"status": "active", "message": f"Embedding chunks: {i + len(batch)}/{total_chunks}..."}
            ingestion_status[ingestion_id].update({
                "progress": percent_done,
                "message": f"Embedding chunks: {i + len(batch)}/{total_chunks}...",
                "steps": steps
            })
            
        print(f"[{ingestion_id}] Vector DB embeddings saved successfully.")
        steps["embed"] = {"status": "completed", "message": f"Embedded all {total_chunks} nodes in Chroma."}

        # --- Step 4: Map Relationships (Neo4j) ---
        print(f"[{ingestion_id}] Step 4: Extracting knowledge graph nodes & edges...")
        steps["graph"] = {"status": "active", "message": "Connecting to LLM to extract document entities and relations..."}
        ingestion_status[ingestion_id].update({
            "status": "graphing",
            "progress": 80,
            "message": "Connecting to LLM to extract document entities and relations...",
            "steps": steps
        })
        
        llm = get_llm(temperature=0)
        
        # Select up to 10 nodes to analyze (to avoid long processing times)
        sample_nodes = nodes[:10]
        total_sample = len(sample_nodes)
        
        with neo4j_driver.session() as session:
            for idx, node in enumerate(sample_nodes):
                prompt = f"""
                Extract the primary entities and their relationship from this text:
                "{node.text}"
                Format: Entity1 | Relationship | Entity2
                Example: HP Link | managed by | Platform Team
                """
                try:
                    response = llm.complete(prompt)
                    for line in response.text.strip().split("\n"):
                           if "|" in line:
                               parts = [p.strip() for p in line.split("|")]
                               if len(parts) == 3:
                                   source_val = parts[0]
                                   relation_val = parts[1]
                                   target_val = parts[2]
                                   
                                   # Merge into Neo4j and tag relationship with the filename as source
                                   session.run(
                                       "MERGE (source:Entity {name: $source}) "
                                       "MERGE (target:Entity {name: $target}) "
                                       "MERGE (source)-[r:RELATED_TO {source: $filename}]->(target) "
                                       "SET r.relation = $relation",
                                       source=source_val,
                                       target=target_val,
                                       relation=relation_val,
                                       filename=original_filename
                                   )
                except Exception as ex:
                    print(f"Warning: Failed to extract relationship from node {idx}: {ex}")
                
                percent_graphing = min(80 + int((idx + 1) / total_sample * 15), 98)
                steps["graph"] = {"status": "active", "message": f"Analyzing facts: {idx + 1}/{total_sample} nodes..."}
                ingestion_status[ingestion_id].update({
                    "progress": percent_graphing,
                    "message": f"Analyzing facts from nodes: {idx + 1}/{total_sample}...",
                    "steps": steps
                })
                
        print(f"[{ingestion_id}] Knowledge Graph ingestion complete.")
        steps["graph"] = {"status": "completed", "message": f"Knowledge Graph updated with relationships."}

        # --- Step 5: Success ---
        ingestion_status[ingestion_id].update({
            "status": "success",
            "progress": 100,
            "message": "Ingestion successful! Database updated.",
            "steps": steps
        })
        print(f"[{ingestion_id}] Ingestion pipeline finished successfully.")
        
        # Mark as success in metadata list
        update_documents_metadata(original_filename, "success", total_chunks, "Ingestion successful.")
        
    except Exception as e:
        print(f"[{ingestion_id}] Error in ingestion pipeline: {e}")
        
        # Mark the active step as failed
        for key, val in steps.items():
            if val.get("status") == "active":
                steps[key] = {"status": "failed", "message": str(e)}
                break
                
        ingestion_status[ingestion_id].update({
            "status": "error",
            "message": f"Pipeline failure: {str(e)}",
            "steps": steps
        })
        
        # Mark as error in metadata list
        update_documents_metadata(original_filename, "error", 0, f"Failed: {str(e)}")
