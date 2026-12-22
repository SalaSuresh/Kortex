# Kortex: Interactive Hybrid RAG & Knowledge Graph System

Kortex is an advanced, high-performance web application designed for interactive document ingestion, analysis, and semantic querying. By combining a **Dense Vector Database** (ChromaDB) with a **Knowledge Graph Database** (Neo4j), Kortex resolves complex relational queries and factual contexts.

---

## 🏛️ System Architecture

The following diagram illustrates the flow of data during ingestion and query execution, showing the connection between the React frontend, the FastAPI routers, and the hybrid databases.

```
                              +---------------------------------------+
                              |         React + TypeScript Frontend   |
                              +---------------------------------------+
                                          |             ^
                 (PDF File / Actions)     |             | (Status / Chat Response)
                                          v             |
                              +---------------------------------------+
                              |         FastAPI Async Router          |
                              +---------------------------------------+
                                          |
                +-------------------------+-------------------------+
                | Ingestion (Background Tasks)                      | Chat Query
                v                                                   v
+-------------------------------+                       +-------------------------------+
|  PDF Layout Parse (Docling)   |                       |    KortexRAG Query Engine     |
+-------------------------------+                       +-------------------------------+
                |                                                   |
                v (Markdown saved to md_data/)                      v (1. Entity Extraction via Groq)
+-------------------------------+                       +-------------------------------+
| Chunking (SentenceSplitter)   |                       |  Semantic Vector Search       |
+-------------------------------+                       |  - Embed via Ollama           |
                |                                       |  - Retrieve from ChromaDB     |
                v (LlamaIndex collection adapter)       +-------------------------------+
+-------------------------------+                                   |
| Chroma DB Dense Indexing      |                                   v (2. Keyword Search Backup)
| (Ollama / nomic-embed-text)   |                       +-------------------------------+
+-------------------------------+                       |  Graph Relational Search      |
                |                                       |  - Cypher MATCH via Neo4j     |
                v (LLM entity/relation parse via Groq)  +-------------------------------+
+-------------------------------+                                   |
| Neo4j Graph DB Merging        | <---------------------------------+ (3. Synthesis Prompt Context)
| (RELATED_TO relationship facts)  |                                   |
+-------------------------------+                                   v
                                                        +-------------------------------+
                                                        |      Groq LLM Generation      |
                                                        |     (openai/gpt-oss-120b)     |
                                                        +-------------------------------+
                                                                    |
                                                                    v (Grounded User Answer)
```

---

## 🚀 Technology Stack

### Frontend Application
* **Core Framework**: React 19 built with **Vite 8**, **React Router 7**, and **TypeScript**.
* **Styling**: Vanilla CSS utilizing modern CSS Grid, Flexbox layouts, and keyframe animations with a **Dark/Light mode** theme toggle (persisted in `localStorage`).
* **Libraries & Components**: Lucide React (vector iconography) and a custom `MarkdownRenderer.tsx` component.

### Backend Application
* **Core Framework**: **FastAPI** (Python 3.11+; local `venv` uses Python 3.14) implementing asynchronous requests and dynamic lifespan lifecycle contexts.
* **Routing**: Modular endpoints segmented into domain routers (`health.py`, `chat.py`, `documents.py`) utilizing FastAPI dependency injection.
* **RAG Pipeline Engine**: Customized orchestration engine linking LlamaIndex storage collection schemas, Chroma DB vector stores, and Neo4j connection APIs. Also includes an optional standalone CLI chat entrypoint (`back-end/pipeline/main.py`).

### Databases
* **Vector Database**: **ChromaDB** for saving and matching semantic cosine dense vector chunks.
* **Graph Database**: **Neo4j** (Graph Database Community/Enterprise) running Cypher query transactions for mapping nodes and edges.

### Large Language Models (LLMs)
* **Embedding Vector Generation**: Local **Ollama** server hosting the `nomic-embed-text` model.
* **Orchestration Inference**: **Groq Cloud API** hosting `openai/gpt-oss-120b` (configured as `LLM_MODEL` in `back-end/pipeline/config.py`) for fast structural fact extraction and prompt response generation.

---

## 💻 Frontend Application Details & Flow

The React client consists of three primary views:

1. **Dashboard Home Screen (`HomeScreen.tsx`)**:
   - Serves as the landing hub, verifying the active health status of the backend API.
   - Provides glassmorphic navigation tiles linking to Chat Mode and Ingestion (Training) Mode.

2. **Chat Screen (`ChatScreen.tsx`)**:
   - An interactive conversational chat environment with instant text response streaming.
   - Includes inspectable collapsible drawers revealing the specific retrieval facts:
     - **Graph Facts**: The entities and relationship chains extracted from Neo4j matching the query.
     - **Text Chunks**: The raw paragraph content chunks returned from ChromaDB semantic search.

3. **Training & Document Screen (`TrainingScreen.tsx`)**:
   - Upload UI supporting PDF files.
   - **Step-by-Step Progress Tracking Cards**: Displays real-time progress of ingestion steps:
     - **Upload**: File transfer to local backend storage (`back-end/uploads/`).
     - **Convert**: Running structural document layout parsing.
     - **Split**: Paragraph segmentation.
     - **Embed**: Generating dense embeddings.
     - **Graph**: Generating relationship facts.
   - **Document Logs Table**: Lists all successfully parsed documents, creation timestamps, and extracted chunk metrics.
   - **Database Actions**: Offers single-item document deleting or complete database wiping.

### Frontend-Backend Connection Flow
1. **Health Verification**: `App.tsx` polls `GET /api/health` every 5 seconds and displays the live connection status in `Header.tsx` (alongside the Dark/Light mode toggle).
2. **Ingestion Loop**:
   - User drops a PDF. Frontend initiates a `multipart/form-data` upload to `POST /api/upload`.
   - The backend immediately returns a unique `ingestion_id`.
   - The frontend enters a polling interval (every 1 second), checking status at `GET /api/ingest/status/{ingestion_id}` to update step states until success or failure is returned.
3. **Chat Loop**:
   - The user submits a prompt to `POST /api/chat`.
   - On success, the response containing `answer`, `graph_facts`, and `text_chunks` is rendered.
   - On error, `front-end/src/services/api.ts` parses and surfaces the backend's JSON `detail` message directly in the chat UI (falling back to `"Kortex database is offline or returned an error."`).
4. **API Base URL**: Configured via `VITE_API_BASE_URL` in `front-end/src/constants/config.ts` (defaults to `http://localhost:8000`).

---

## 🧠 Backend Pipeline & Algorithms

### 1. Document Parsing: Docling Layout Analysis
- **Technique**: Docling Document Converter.
- **Why**: Traditional text extractors parse documents line-by-line, splitting lists, losing structures, and rendering tables unreadable. Docling uses layout models to identify structural boundaries, tables, and headings, saving the output as structured Markdown in the local `back-end/md_data/` folder.

### 2. Chunking Strategy
- **Technique**: LlamaIndex `SentenceSplitter`.
- **Parameters**: `chunk_size = 1000` characters, `chunk_overlap = 150` characters.
- **Process**: Iterates through the generated Markdown and groups sentences into overlapping blocks. The 150-character overlap maintains syntactic cohesion across boundaries, ensuring definitions or entity references are preserved.

### 3. Embeddings & Semantic Search
- **Embedding Generation**: Local Ollama serving `nomic-embed-text` vector models.
- **Chroma Storage**: Dynamic Chroma index mappings (`kortex_collection`) linked to source file metadata tags, written in batches of 30 chunks to manage memory.
- **Keyword Fallback Matching**:
  - To prevent semantic embeddings from missing exact matches (e.g. specific IP addresses, server IDs, or city names like "Jaipur"), Kortex implements a python-based exact keyword scanning matching algorithm.
  - User query terms and extracted entities are matched against all document chunks in the database.
  - The top matches are merged and deduplicated with semantic cosine matches.

### 4. Graph Construction & Database Architecture
- **Knowledge Graph Database**: Neo4j.
- **Extraction Pipeline**: Chunks (up to a sample of 10 to keep processing times light) are passed to `openai/gpt-oss-120b` on Groq using the prompt:
  ```
  Extract the primary entities and their relationship from this text:
  "{text}"
  Format: Entity1 | Relationship | Entity2
  ```
- **Cypher Ingestion Query**:
  ```cypher
  MERGE (source:Entity {name: $source})
  MERGE (target:Entity {name: $target})
  MERGE (source)-[r:RELATED_TO {source: $filename}]->(target)
  SET r.relation = $relation
  ```
- **Orphan Node Cleanup (During Deletions)**:
  When a document is deleted, Kortex deletes relationships containing the matching file source and wipes orphaned entity nodes:
  ```cypher
  MATCH ()-[r:RELATED_TO {source: $filename}]->() DELETE r;
  MATCH (n:Entity) WHERE NOT (n)--() DELETE n;
  ```

### 5. Hybrid Query Execution Flow
1. **Entity Identification**: Prompts Groq LLM to isolate technical key entities in the query (IPs, servers, applications, teams).
2. **Dual-Retrieval Stage**:
   - **Vector DB**: Performs semantic similarity retrieval (Cosine top 5 matching blocks).
   - **Keyword Fallback**: Collects exact string query match chunks.
3. **Graph Retrieval**: Matches extracted entities in Neo4j to pull structural context:
   ```cypher
   MATCH (n:Entity)-[r:RELATED_TO]-(neighbor:Entity)
   WHERE toLower(n.name) CONTAINS toLower($entity)
   RETURN n.name AS node, r.relation AS relation, neighbor.name AS neighbor
   LIMIT 15
   ```
4. **Grounding Synthesis**: Assembles graph facts and raw text chunks into a unified context prompt.
5. **LLM Generation**: Groq LLM (`openai/gpt-oss-120b`) synthesizes a grounded answer, completely removing hallucination risks.

---

## 📡 API Endpoints

### 1. GET `/api/health`
Checks server and database connectivity status.
- **Response**:
  ```json
  {
    "status": "online",
    "engine": "Kortex RAG Pipeline",
    "neo4j_connected": true
  }
  ```

### 2. POST `/api/chat`
Submits a query to the hybrid query engine.
- **Request**:
  ```json
  { "message": "Who manages the HP Printer link?" }
  ```
- **Response**:
  ```json
  {
    "answer": "The Platform Team manages the HP Printer link...",
    "graph_facts": ["HP Link managed by Platform Team"],
    "text_chunks": ["Chroma text chunk block contents..."]
  }
  ```

### 3. POST `/api/upload`
Uploads a document to start the ingestion pipeline.
- **Request**: `multipart/form-data` containing `file` (PDF format only).
- **Response**:
  ```json
  {
    "ingestion_id": "865e30e8-aa5e-4211-bde2-2951b0008147",
    "filename": "operations_guide.pdf"
  }
  ```

### 4. GET `/api/ingest/status/{ingestion_id}`
Returns step status updates for an active upload ingestion pipeline task.
- **Response**:
  ```json
  {
    "status": "graphing",
    "progress": 85,
    "filename": "operations_guide.pdf",
    "message": "Analyzing facts from nodes: 4/10...",
    "steps": {
      "upload": { "status": "completed", "message": "File saved locally." },
      "convert": { "status": "completed", "message": "Saved structure (45000 chars)." },
      "split": { "status": "completed", "message": "Split document into 45 nodes." },
      "embed": { "status": "completed", "message": "Embedded all 45 nodes in Chroma." },
      "graph": { "status": "active", "message": "Analyzing facts: 4/10 nodes..." }
    }
  }
  ```

### 5. GET `/api/documents`
Lists ingested document metadata records.
- **Response**:
  ```json
  [
    {
      "filename": "operations_guide.pdf",
      "timestamp": 1718974865.0,
      "status": "success",
      "chunks": 45,
      "message": "Ingestion successful."
    }
  ]
  ```

### 6. DELETE `/api/documents/{filename}`
Deletes a document's files, embeddings, and relationship graphs.
- **Response**:
  ```json
  {
    "status": "success",
    "message": "Successfully deleted document: operations_guide.pdf",
    "pdf_deleted": true,
    "markdown_deleted": true
  }
  ```

### 7. POST `/api/documents/clear`
Wipes the Chroma collections, Neo4j graph nodes, metadata file logs, and local folders.
- **Response**:
  ```json
  {
    "status": "success",
    "message": "Entire database and all files successfully cleared."
  }
  ```

---

## ⚙️ Connection & Environment Setup

### Prerequisites
1. **Ollama**: [Download Ollama](https://ollama.com/), ensure it is running (`http://localhost:11434`), and pull the embedding model:
   ```bash
   ollama pull nomic-embed-text
   ```
2. **Neo4j**: Run a local Neo4j instance (`bolt://localhost:7687`) or a cloud instance (e.g. Neo4j Aura).
   - For local Neo4j, you can verify it is running in the browser at `http://localhost:7474` or in the terminal with:
     ```bash
     lsof -nP -iTCP:7687 -sTCP:LISTEN
     ```
3. **Groq**: Obtain an active API Key from the [Groq Console](https://console.groq.com/).
   - The chat/extraction model is configured via `LLM_MODEL` in `back-end/pipeline/config.py` (currently `openai/gpt-oss-120b`, replacing `llama-3.3-70b-versatile` which Groq deprecated for Free/Developer tiers on August 16, 2026).

### Backend Configuration
Create a `.env` file in the **project root directory**:
```ini
GROQ_API_KEY=gsk_your_actual_groq_api_key_goes_here
NEO4J_URI=bolt://localhost:7687
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=your_password
```
*(To use a cloud Neo4j instance instead of local, change `NEO4J_URI` to your `neo4j+s://...` URI and update the credentials.)*

---

## 🛠️ Step-by-Step Running Guide

### 1. Running the Backend API Server (FastAPI)
Always run the backend from the **project root directory** (not inside `back-end/`), because `back-end/server.py` and `back-end/pipeline/config.py` use relative paths (`back-end/uploads`, `back-end/vectordb`, `back-end/md_data`).

```bash
./venv/bin/python back-end/server.py
```
*(Calling `./venv/bin/python` directly works even if the project folder was moved or renamed after `venv` was created. If your `venv` is in its original path, you can also run `source venv/bin/activate && python back-end/server.py`.)*

- The backend API runs on `http://localhost:8000` with auto-reload.
- Verify it is healthy by opening `http://localhost:8000/api/health` and confirming:
  ```json
  {"status":"online","engine":"Kortex RAG Pipeline","neo4j_connected":true}
  ```

### 2. Running the Frontend Application (React + Vite)
In a separate terminal session, navigate to the `front-end` directory and start the Vite dev server:
```bash
cd front-end
yarn dev
```
- The interface loads at `http://localhost:5173`.
- It connects to `http://localhost:8000` by default (override with `VITE_API_BASE_URL` if needed).

### 3. Optional: Standalone Python CLI Chat
To query `KortexRAG` directly from the terminal without the web UI (not required when running `back-end/server.py`), run it as a module from the project root:
```bash
PYTHONPATH=back-end ./venv/bin/python -m pipeline.main
```
Type `exit` or `quit` to stop.

---

## 🔧 Troubleshooting

- **`zsh: command not found: python` after `source venv/bin/activate`**: If the project directory was renamed or moved, `venv/bin/activate` still references the old path. Run `./venv/bin/python back-end/server.py` directly, or recreate the virtual environment.
- **Header shows offline icon / `neo4j_connected: false`**: Confirm the FastAPI server (`back-end/server.py`) is running on port `8000` (not just `pipeline.main`), check that local Neo4j is running at `http://localhost:7474`, and check the backend terminal for `Error starting Kortex RAG pipeline: ...`.
- **Groq `404 model_not_found` error**: Update `LLM_MODEL` in `back-end/pipeline/config.py` to an active model available to your key. You can list available models with:
  ```bash
  ./venv/bin/python -c "import os; from dotenv import load_dotenv; from groq import Groq; load_dotenv(); print('\n'.join(m.id for m in Groq(api_key=os.getenv('GROQ_API_KEY')).models.list().data))"
  ```
- **Verify Neo4j credentials directly**:
  ```bash
  ./venv/bin/python -c "import sys; sys.path.insert(0, 'back-end'); from pipeline.db import get_neo4j_driver; d = get_neo4j_driver(); print('Connected!'); d.close()"
  ```
- **After changing `.env`**: Restart `back-end/server.py` so `load_dotenv()` reloads updated values (such as a new `GROQ_API_KEY`).
- **Stopping local servers**: Press `Ctrl+C` in each terminal, or check/stop ports `8000` and `5173`:
  ```bash
  lsof -nP -iTCP:8000 -sTCP:LISTEN
  lsof -nP -iTCP:5173 -sTCP:LISTEN
  ```

---

## 📁 Key Project Files

- `.env` — Groq API key and Neo4j connection settings (project root)
- `back-end/server.py` — FastAPI server entrypoint (port `8000`)
- `back-end/pipeline/config.py` — Model names (`LLM_MODEL`, `EMBED_MODEL`), database defaults, and local storage paths
- `back-end/pipeline/main.py` — Optional standalone CLI chat entrypoint
- `back-end/uploads/`, `back-end/md_data/`, `back-end/vectordb/` — Local PDFs, converted Markdown, and ChromaDB persistence
- `front-end/src/constants/config.ts` — `API_BASE_URL` configuration (`VITE_API_BASE_URL`)
- `front-end/src/services/api.ts` — API client helpers and chat error surfacing
