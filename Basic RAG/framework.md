# Basic RAG Explorer Framework

## 1. Objective
Build an end-to-end Retrieval Augmented Generation (RAG) experience where users can upload a PDF/DOCX, index it into ChromaDB, ask questions, and receive grounded answers with source chunks.

## 2. System Framework

### Frontend Layer (React + Vite)
- Dashboard UI with pipeline visualization
- Upload and document selection controls
- Ingestion trigger and query interface
- Retrieval evidence, citation trace, and export actions
- Metrics dashboard (Document, Embedding, Retrieval, LLM)

### API Layer (Express)
- `POST /api/upload`: upload a document into data directory
- `POST /api/ingest`: chunk + embed + store vectors
- `POST /api/query`: retrieve top-k chunks + generate answer
- `GET /api/overview`: aggregated dashboard metrics
- `GET /api/documents`: list available docs
- `POST /api/documents/select`: switch active document
- `POST /api/reset`: reset collection and local metrics

### Retrieval Layer (ChromaDB)
- Local/remote Chroma collection as vector store
- Similarity search for semantic retrieval
- Collection recreation on re-ingestion for clean state

### LLM Layer (Groq)
- Prompt assembly with retrieved chunks
- Response generation with optional chunk citations
- Token usage and latency metrics captured

## 3. Pipeline Framework
1. PDF/DOCX Loader
2. Chunker
3. Embedder (Xenova/all-MiniLM-L6-v2)
4. ChromaDB Storage
5. Retriever (Top-K semantic search)
6. Groq LLM Generation
7. Answer + Evidence + Metrics

## 4. Runtime Configuration
- `PORT`: API server port (default 4100)
- `CHROMA_HOST`, `CHROMA_PORT`, `CHROMA_SSL`: Chroma connectivity
- `GROQ_API_KEY`: LLM API key

## 5. Deployment Framework
For cloud deployment (Vercel or similar):
- Frontend can be hosted directly
- API routes need access to persistent storage and remote Chroma
- Local file paths and local Chroma assumptions should be replaced with hosted equivalents

## 6. Suggested Production Hardening
- Replace local uploads with object storage
- Use managed/remote Chroma deployment
- Add auth + rate limiting for API routes
- Add structured logs and uptime checks
- Add background ingestion jobs for larger documents
