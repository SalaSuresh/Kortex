import { API_BASE_URL } from '../constants/config';

export interface HealthCheckResponse {
  status: string;
  engine: string;
  neo4j_connected: boolean;
}

export interface ChatResponse {
  answer: string;
  graph_facts: string[];
  text_chunks: string[];
}

export interface IngestionResponse {
  ingestion_id: string;
  filename: string;
}

export interface StepStatus {
  status: 'pending' | 'active' | 'completed' | 'failed';
  message: string;
}

export interface IngestionStatusResponse {
  status: string;
  progress: number;
  filename: string;
  message: string;
  steps?: {
    upload: StepStatus;
    convert: StepStatus;
    split: StepStatus;
    embed: StepStatus;
    graph: StepStatus;
  };
}

export interface DocumentMetadata {
  filename: string;
  timestamp: number;
  status: 'processing' | 'success' | 'error';
  chunks: number;
  message: string;
}

export interface DeleteDocumentResponse {
  status: string;
  message: string;
  pdf_deleted: boolean;
  markdown_deleted: boolean;
}

export interface ClearDatabaseResponse {
  status: string;
  message: string;
}

/**
 * Check health status of the Kortex RAG backend.
 */
export async function checkBackendHealth(): Promise<HealthCheckResponse> {
  const res = await fetch(`${API_BASE_URL}/api/health`);
  if (!res.ok) throw new Error('Offline');
  return res.json();
}

/**
 * Send a message to the Kortex Hybrid Chat pipeline.
 */
export async function sendChatMessage(message: string): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) {
    let errorMessage = 'Kortex database is offline or returned an error.';
    try {
      const errorData = await res.json();
      if (errorData?.detail) {
        errorMessage = String(errorData.detail);
      }
    } catch {
      // Keep default error message when response body is not JSON
    }
    throw new Error(errorMessage);
  }
  return res.json();
}

/**
 * Upload a document PDF to initiate the ingestion pipeline.
 */
export async function uploadDocument(file: File): Promise<IngestionResponse> {
  const formData = new FormData();
  formData.append('file', file);
  
  const res = await fetch(`${API_BASE_URL}/api/upload`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    throw new Error('Failed to upload file. Check if FastAPI backend is running.');
  }
  return res.json();
}

/**
 * Retrieve current ingestion step status by ID.
 */
export async function getIngestionStatus(ingestionId: string): Promise<IngestionStatusResponse> {
  const res = await fetch(`${API_BASE_URL}/api/ingest/status/${ingestionId}`);
  if (!res.ok) {
    throw new Error('Status server check failed.');
  }
  return res.json();
}

/**
 * Fetch list of ingested documents metadata log.
 */
export async function getDocuments(): Promise<DocumentMetadata[]> {
  const res = await fetch(`${API_BASE_URL}/api/documents`);
  if (!res.ok) {
    throw new Error('Failed to load document list');
  }
  return res.json();
}

/**
 * Delete a document's chunks, graph data, and local files.
 */
export async function deleteDocument(filename: string): Promise<DeleteDocumentResponse> {
  const res = await fetch(`${API_BASE_URL}/api/documents/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error('Delete request failed.');
  }
  return res.json();
}

/**
 * Wipe all data from the vector store, graph DB, and local folder uploads.
 */
export async function clearDatabase(): Promise<ClearDatabaseResponse> {
  const res = await fetch(`${API_BASE_URL}/api/documents/clear`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error('Clear request failed.');
  }
  return res.json();
}
