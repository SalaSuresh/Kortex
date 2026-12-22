import os
from dotenv import load_dotenv

load_dotenv()

# Paths
DB_PATH = "back-end/vectordb"
METADATA_PATH = "back-end/uploads/documents.json"
CONVERTED_MD_DIR = "back-end/md_data"
UPLOADS_DIR = "back-end/uploads"

# Model configurations
LLM_MODEL = "openai/gpt-oss-120b"
EMBED_MODEL = "nomic-embed-text"

# Neo4j Configurations
NEO4J_URI = os.getenv("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USERNAME = os.getenv("NEO4J_USERNAME", "neo4j")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD", "password")

# Groq Credentials
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
