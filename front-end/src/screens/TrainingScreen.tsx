import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Upload, Database, CheckCircle2, Loader2, XCircle, FileText, Trash2, AlertTriangle, MessageSquare } from 'lucide-react';
import { uploadDocument, getIngestionStatus, getDocuments, deleteDocument, clearDatabase, DocumentMetadata, IngestionSteps } from '../services/api';
import '../styles/TrainingScreen.css';

export default function TrainingScreen() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [status, setStatus] = useState<string>('idle'); // idle, uploading, converting, splitting, embedding, graphing, success, error
  const [progress, setProgress] = useState<number>(0);
  const [statusText, setStatusText] = useState<string>('');
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [steps, setSteps] = useState<IngestionSteps>({
    upload: { status: 'pending', message: 'Pending' },
    convert: { status: 'pending', message: 'Pending' },
    split: { status: 'pending', message: 'Pending' },
    embed: { status: 'pending', message: 'Pending' },
    graph: { status: 'pending', message: 'Pending' }
  });

  const fetchDocuments = () => {
    getDocuments()
      .then((data) => {
        setDocuments(data);
      })
      .catch((err) => console.error("Error loading documents:", err));
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type === 'application/pdf') {
      simulateIngestion(files[0]);
    } else {
      alert("Please upload a PDF file.");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      simulateIngestion(files[0]);
    }
  };

  const simulateIngestion = (uploadedFile: File) => {
    setFile(uploadedFile);
    setStatus('uploading');
    setProgress(10);
    setStatusText('Uploading PDF file to server...');
    setSteps({
      upload: { status: 'active', message: 'Uploading PDF to server...' },
      convert: { status: 'pending', message: 'Pending' },
      split: { status: 'pending', message: 'Pending' },
      embed: { status: 'pending', message: 'Pending' },
      graph: { status: 'pending', message: 'Pending' }
    });

    uploadDocument(uploadedFile)
      .then((data) => {
        const ingestionId = data.ingestion_id;
        
        // Start polling the server for status updates
        const pollInterval = setInterval(() => {
          getIngestionStatus(ingestionId)
            .then((statusData) => {
              setStatus(statusData.status);
              setProgress(statusData.progress);
              setStatusText(statusData.message);
              if (statusData.steps) {
                setSteps(statusData.steps as any); // Cast step configurations gracefully
              }
              
              if (statusData.status === 'success' || statusData.status === 'error') {
                clearInterval(pollInterval);
                fetchDocuments(); // Reload index list
              }
            })
            .catch((err) => {
              clearInterval(pollInterval);
              setStatus('error');
              setStatusText(`Ingestion monitoring failed: ${err.message}`);
              setSteps(prev => ({
                ...prev,
                convert: prev.convert.status === 'active' ? { status: 'failed', message: err.message } : prev.convert,
                split: prev.split.status === 'active' ? { status: 'failed', message: err.message } : prev.split,
                embed: prev.embed.status === 'active' ? { status: 'failed', message: err.message } : prev.embed,
                graph: prev.graph.status === 'active' ? { status: 'failed', message: err.message } : prev.graph
              }));
              fetchDocuments();
            });
        }, 1200); // Poll every 1.2s
      })
      .catch((err) => {
        setStatus('error');
        setStatusText(`Upload failed: ${err.message}`);
        setSteps({
          upload: { status: 'failed', message: err.message },
          convert: { status: 'pending', message: 'Pending' },
          split: { status: 'pending', message: 'Pending' },
          embed: { status: 'pending', message: 'Pending' },
          graph: { status: 'pending', message: 'Pending' }
        });
        fetchDocuments();
      });
  };

  const handleDeleteDocument = (filename: string) => {
    if (!window.confirm(`Are you sure you want to delete "${filename}"? This will clear all its text chunks and graph relationships.`)) {
      return;
    }
    deleteDocument(filename)
      .then(() => {
        fetchDocuments();
      })
      .catch((err) => alert(`Failed to delete document: ${err.message}`));
  };

  const handleClearAll = () => {
    if (!window.confirm("WARNING: Are you sure you want to CLEAR the ENTIRE database?\nThis will permanently delete all vectors, all knowledge graph nodes & relationships, and all metadata! This action CANNOT be undone.")) {
      return;
    }
    clearDatabase()
      .then(() => {
        fetchDocuments();
        alert("The database has been completely wiped.");
      })
      .catch((err) => alert(`Failed to clear database: ${err.message}`));
  };

  const renderStepIcon = (stepStatus: 'pending' | 'active' | 'completed' | 'failed') => {
    if (stepStatus === 'completed') {
      return <CheckCircle2 size={16} className="step-status-icon completed-icon" style={{ color: '#22c55e' }} />;
    }
    if (stepStatus === 'active') {
      return <Loader2 size={16} className="step-status-icon active-icon animate-spin" style={{ color: 'var(--accent-color)', animation: 'spin 1s linear infinite' }} />;
    }
    if (stepStatus === 'failed') {
      return <XCircle size={16} className="step-status-icon failed-icon" style={{ color: '#ef4444' }} />;
    }
    return <div className="step-status-icon pending-icon" style={{ width: '12px', height: '12px', borderRadius: '50%', border: '2px solid var(--border-color)', margin: '2px' }}></div>;
  };

  return (
    <div className="screen-wrapper">
      <div className="traindata-screen fade-in">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button onClick={() => navigate(-1)} className="control-btn" title="Go Back">
              <ArrowLeft size={18} />
            </button>
            <h2 className="train-title">Knowledge Ingestion</h2>
          </div>
          <button 
            onClick={() => navigate('/chat')} 
            className="hero-btn" 
            style={{ 
              padding: '0.5rem 1.25rem', 
              fontSize: '0.85rem',
              borderRadius: '0.375rem',
              cursor: 'pointer'
            }}
            title="Go to Chat"
          >
            <MessageSquare size={14} /> Ask Kortex
          </button>
        </div>

        {status === 'idle' ? (
          <div
            className={`upload-zone ${isDragging ? 'dragging' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => {
              const picker = document.getElementById('file-picker');
              if (picker) picker.click();
            }}
          >
            <Upload className="upload-icon" />
            <h3>Drag & Drop PDF document here</h3>
            <p>or click to browse your directories</p>
            <input
              id="file-picker"
              type="file"
              accept=".pdf"
              className="upload-file-input"
              onChange={handleFileChange}
            />
          </div>
        ) : (
          <div className="ingest-card">
            <div className="ingest-card-header">
              <span className="ingest-filename">{file?.name}</span>
              <span className="ingest-status-text">{progress}%</span>
            </div>
            
            <div className="progress-bar-container">
              <div className="progress-bar" style={{ width: `${progress}%` }}></div>
            </div>

            <p style={{ 
              fontSize: '0.9rem', 
              marginBottom: '1.5rem', 
              fontWeight: 500, 
              color: status === 'error' ? '#ef4444' : 'var(--text-secondary)' 
            }}>
              {statusText}
            </p>

            <div className="ingest-steps">
              <div className={`step-item ${steps.upload.status}`}>
                {renderStepIcon(steps.upload.status)}
                <div className="step-content">
                  <span className="step-name">Upload Document</span>
                  {steps.upload.status !== 'pending' && <span className="step-desc">{steps.upload.message}</span>}
                </div>
              </div>
              
              <div className={`step-item ${steps.convert.status}`}>
                {renderStepIcon(steps.convert.status)}
                <div className="step-content">
                  <span className="step-name">Extract Layout (Docling)</span>
                  {steps.convert.status !== 'pending' && <span className="step-desc">{steps.convert.message}</span>}
                </div>
              </div>
              
              <div className={`step-item ${steps.split.status}`}>
                {renderStepIcon(steps.split.status)}
                <div className="step-content">
                  <span className="step-name">Recursive Paragraph Chunking</span>
                  {steps.split.status !== 'pending' && <span className="step-desc">{steps.split.message}</span>}
                </div>
              </div>
              
              <div className={`step-item ${steps.embed.status}`}>
                {renderStepIcon(steps.embed.status)}
                <div className="step-content">
                  <span className="step-name">Generate Text Embeddings (Chroma)</span>
                  {steps.embed.status !== 'pending' && <span className="step-desc">{steps.embed.message}</span>}
                </div>
              </div>
              
              <div className={`step-item ${steps.graph.status}`}>
                {renderStepIcon(steps.graph.status)}
                <div className="step-content">
                  <span className="step-name">Map Relationships (Neo4j)</span>
                  {steps.graph.status !== 'pending' && <span className="step-desc">{steps.graph.message}</span>}
                </div>
              </div>
            </div>

            {(status === 'success' || status === 'error') && (
              <button 
                onClick={() => setStatus('idle')} 
                className="hero-btn" 
                style={{ marginTop: '2rem', width: '100%', justifyContent: 'center' }}
              >
                Upload Another File
              </button>
            )}
          </div>
        )}

        {/* Persistent Ingested Documents List */}
        <div className="document-manager-section" style={{ marginTop: '2rem' }}>
          <h3 className="section-subtitle" style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Database size={18} /> Ingested Documents
          </h3>
          
          {documents.length === 0 ? (
            <div className="empty-documents-card" style={{
              border: '1px solid var(--border-color)',
              borderRadius: '0.75rem',
              padding: '2rem',
              textAlign: 'center',
              backgroundColor: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              fontSize: '0.9rem'
            }}>
              No documents uploaded yet. The databases are empty.
            </div>
          ) : (
            <div className="documents-container" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="documents-list" style={{
                border: '1px solid var(--border-color)',
                borderRadius: '0.75rem',
                backgroundColor: 'var(--bg-secondary)',
                overflow: 'hidden'
              }}>
                {documents.map((doc, idx) => (
                  <div key={idx} className="document-row" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '1rem 1.25rem',
                    borderBottom: idx === documents.length - 1 ? 'none' : '1px solid var(--border-color)',
                    transition: 'background-color 0.2s ease'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <FileText size={18} style={{ color: 'var(--text-secondary)' }} />
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span className="doc-name" style={{ fontSize: '0.9rem', fontWeight: 500 }}>{doc.filename}</span>
                        <span className="doc-date" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {new Date(doc.timestamp * 1000).toLocaleString()} • {doc.chunks || 0} chunks
                        </span>
                      </div>
                    </div>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      {/* Document Ingestion Status Label */}
                      <span className={`doc-status-badge ${doc.status}`} style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '0.2rem 0.5rem',
                        borderRadius: '0.25rem',
                        textTransform: 'uppercase',
                        backgroundColor: doc.status === 'success' ? 'rgba(34, 197, 94, 0.1)' : doc.status === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(234, 179, 8, 0.1)',
                        color: doc.status === 'success' ? '#22c55e' : doc.status === 'error' ? '#ef4444' : '#eab308'
                      }}>
                        {doc.status}
                      </span>
                      
                      <button 
                        onClick={() => handleDeleteDocument(doc.filename)}
                        className="delete-doc-btn" 
                        title="Delete document"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '0.25rem',
                          borderRadius: '4px',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              
              {/* Clear Entire Database Action */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button 
                  onClick={handleClearAll}
                  className="clear-db-btn"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    backgroundColor: 'transparent',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#ef4444',
                    padding: '0.6rem 1.2rem',
                    borderRadius: '0.5rem',
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    transition: 'all 0.2s'
                  }}
                >
                  <AlertTriangle size={14} /> Clear Entire Database
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
