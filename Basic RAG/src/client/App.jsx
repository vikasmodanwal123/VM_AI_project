import { useEffect, useMemo, useState } from 'react';
import pdfIcon from './assets/icons/pdf.svg';
import chunkIcon from './assets/icons/chunk.svg';
import embedIcon from './assets/icons/embed.svg';
import databaseIcon from './assets/icons/database.svg';
import searchIcon from './assets/icons/search.svg';
import brainIcon from './assets/icons/brain.svg';
import answerIcon from './assets/icons/answer.svg';
import chatIcon from './assets/icons/chat.svg';
import docMetricIcon from './assets/icons/doc-metric.svg';
import metricIcon from './assets/icons/metric.svg';

const suggestedQuestions = [
  'What are the key features described in this document?',
  'Who are the target users and what are their goals?',
  'What problem does this product solve better than alternatives?',
  'Summarize the requirements as implementation-ready bullet points.',
  'List possible edge cases and open risks from this PRD.',
];

const pipelineStepMeta = [
  { key: 'pdfLoader', label: 'PDF Loader', detail: 'Load document', icon: pdfIcon },
  { key: 'chunker', label: 'Chunker', detail: 'Split into chunks', icon: chunkIcon },
  { key: 'embedder', label: 'Embedder', detail: 'Create embeddings', icon: embedIcon },
  { key: 'chromaStore', label: 'ChromaDB', detail: 'Store vectors', icon: databaseIcon },
  { key: 'retriever', label: 'Retriever', detail: 'Similarity search', icon: searchIcon },
  { key: 'llm', label: 'Groq LLM', detail: 'Generate answer', icon: brainIcon },
  { key: 'answer', label: 'Answer', detail: 'Grounded response', icon: answerIcon },
];

function bytesToPrettySize(kb) {
  if (!kb) return '0 KB';
  if (kb < 1024) return `~${Math.round(kb)} KB`;
  return `~${(kb / 1024).toFixed(2)} MB`;
}

function formatNow() {
  return new Date().toLocaleString();
}

function App() {
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [status, setStatus] = useState('Load a PDF/DOCX, then ingest to activate the pipeline.');
  const [queryStatus, setQueryStatus] = useState('Ask a question about your indexed document.');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('Answer will appear here.');
  const [retrieval, setRetrieval] = useState([]);
  const [citations, setCitations] = useState([]);
  const [activeCitationRank, setActiveCitationRank] = useState(null);
  const [history, setHistory] = useState([]);
  const [isIngesting, setIsIngesting] = useState(false);
  const [isQuerying, setIsQuerying] = useState(false);

  const loadOverview = async () => {
    try {
      const res = await fetch('/api/overview');
      const data = await res.json();
      if (res.ok) {
        setOverview(data);
      }
    } catch (error) {
      setStatus(`Unable to load dashboard metrics: ${error.message}`);
    }
  };

  const loadDocuments = async () => {
    try {
      const res = await fetch('/api/documents');
      const data = await res.json();
      if (res.ok) {
        setDocuments(data.documents || []);
      }
    } catch (error) {
      setStatus(`Unable to list documents: ${error.message}`);
    }
  };

  useEffect(() => {
    loadOverview();
    loadDocuments();
  }, []);

  const ingest = async () => {
    setIsIngesting(true);
    setStatus('Ingestion started: splitting text, embedding chunks, storing vectors...');
    try {
      const response = await fetch('/api/ingest', { method: 'POST' });
      const data = await response.json();
      if (response.ok) {
        setStatus(`Indexed ${data.ingestedChunks} chunks in ${data.ingestDurationMs} ms.`);
        await Promise.all([loadOverview(), loadDocuments()]);
      } else {
        setStatus(`Ingestion failed: ${data.error}`);
      }
    } catch (error) {
      setStatus(`Ingestion failed: ${error.message}`);
    } finally {
      setIsIngesting(false);
    }
  };

  const uploadFile = async (file) => {
    const form = new FormData();
    form.append('file', file);
    setStatus('Uploading document to data folder...');

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (res.ok) {
        setStatus('Upload successful. Click Ingest to index this document.');
        await Promise.all([loadOverview(), loadDocuments()]);
      } else {
        setStatus(`Upload failed: ${data.error}`);
      }
    } catch (error) {
      setStatus(`Upload failed: ${error.message}`);
    }
  };

  const selectDocument = async (fileName) => {
    if (!fileName) return;

    setStatus(`Selecting ${fileName} and resetting vector index...`);
    try {
      const res = await fetch('/api/documents/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName }),
      });
      const data = await res.json();
      if (res.ok) {
        setQuestion('');
        setAnswer('Answer will appear here.');
        setRetrieval([]);
        setCitations([]);
        setActiveCitationRank(null);
        setQueryStatus('Document switched. Re-ingest before asking questions.');
        setStatus(`Selected document: ${data.selected}`);
        await Promise.all([loadOverview(), loadDocuments()]);
      } else {
        setStatus(`Document selection failed: ${data.error}`);
      }
    } catch (error) {
      setStatus(`Document selection failed: ${error.message}`);
    }
  };

  const reset = async () => {
    setStatus('Resetting collection and metrics...');
    try {
      const r = await fetch('/api/reset', { method: 'POST' });
      const data = await r.json();
      if (r.ok) {
        setAnswer('Answer will appear here.');
        setRetrieval([]);
        setCitations([]);
        setActiveCitationRank(null);
        setQuestion('');
        setQueryStatus('Ask a question about your indexed document.');
        setStatus('Reset complete.');
        await Promise.all([loadOverview(), loadDocuments()]);
      } else {
        setStatus(`Reset failed: ${data.error}`);
      }
    } catch (error) {
      setStatus(`Reset failed: ${error.message}`);
    }
  };

  const query = async () => {
    if (!question.trim()) {
      setQueryStatus('Type a question first.');
      return;
    }

    setIsQuerying(true);
    setQueryStatus('Retrieving top chunks and generating answer...');
    try {
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await response.json();

      if (response.ok) {
        const newAnswer = data.answer || 'No answer returned.';
        const newRetrieval = data.retrieval || [];
        const newCitations = data.citations || [];

        setAnswer(newAnswer);
        setRetrieval(newRetrieval);
        setCitations(newCitations);
        setActiveCitationRank(newCitations[0]?.rank ?? null);
        setQueryStatus(`Done in ${data.latencyMs} ms | ${data.totalTokens || 0} tokens`);

        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            timestamp: formatNow(),
            question,
            answer: newAnswer,
            citations: newCitations,
            retrieval: newRetrieval,
            latencyMs: data.latencyMs,
            totalTokens: data.totalTokens || 0,
            documentName: overview?.document?.name || 'Unknown document',
          },
          ...prev,
        ]);

        await loadOverview();
      } else {
        setAnswer('No answer available.');
        setRetrieval([]);
        setCitations([]);
        setActiveCitationRank(null);
        setQueryStatus(`Query failed: ${data.error}`);
      }
    } catch (error) {
      setAnswer('No answer available.');
      setRetrieval([]);
      setCitations([]);
      setActiveCitationRank(null);
      setQueryStatus(`Query failed: ${error.message}`);
    } finally {
      setIsQuerying(false);
    }
  };

  const explorerMetrics = useMemo(() => {
    if (!overview) {
      return {
        pages: null,
        chunks: 0,
        vectors: 0,
        chunkSize: 0,
        queries: 0,
        topK: 6,
        avgLatencyMs: 0,
        promptTokens: 0,
        completionTokens: 0,
      };
    }

    return {
      pages: overview.document.pages ?? null,
      chunks: overview.ingestion.chunkCount,
      vectors: overview.ingestion.vectorCount,
      chunkSize: overview.ingestion.averageChunkSize,
      queries: overview.retrieval.queryCount,
      topK: overview.retrieval.topK,
      avgLatencyMs: overview.retrieval.avgLatencyMs,
      promptTokens: overview.llm.lastPromptTokens,
      completionTokens: overview.llm.lastCompletionTokens,
    };
  }, [overview]);

  const timedPipelineSteps = useMemo(() => {
    const timings = overview?.pipeline?.stepTimingsMs || {};
    const values = pipelineStepMeta.map((step) => timings[step.key] || 0);
    const max = Math.max(...values, 1);

    return pipelineStepMeta.map((step) => {
      const ms = timings[step.key] || 0;
      const width = ms > 0 ? Math.max(12, Math.round((ms / max) * 100)) : 0;
      return {
        ...step,
        ms,
        width,
      };
    });
  }, [overview]);

  const canAsk = Boolean(overview?.ingestion?.vectorCount);

  const useSuggestedQuestion = (value) => {
    setQuestion(value);
  };

  const jumpToCitation = (rank) => {
    setActiveCitationRank(rank);
    const target = document.getElementById(`retrieval-${rank}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const renderAnswerWithCitations = () => {
    const citationPattern = /(\[Chunk\s*\d+\])/gi;
    const parts = answer.split(citationPattern);

    return parts.map((part, index) => {
      const match = part.match(/\[Chunk\s*(\d+)\]/i);
      if (!match) {
        return <span key={`txt-${index}`}>{part}</span>;
      }

      const rank = Number(match[1]);
      return (
        <button
          key={`cit-${index}`}
          className={`citation-chip ${activeCitationRank === rank ? 'active' : ''}`}
          onClick={() => jumpToCitation(rank)}
          type="button"
        >
          {`[Chunk ${rank}]`}
        </button>
      );
    });
  };

  const downloadFile = (content, fileName, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportMarkdown = () => {
    const markdown = [
      '# RAG Explorer Session Export',
      '',
      `- Generated: ${formatNow()}`,
      `- Document: ${overview?.document?.name || 'Unknown'}`,
      `- Queries in session: ${history.length}`,
      '',
      '## Latest Answer',
      '',
      `Question: ${question || '(none)'}`,
      '',
      answer,
      '',
      '## Citations',
      '',
      ...(citations.length
        ? citations.map((item) => `- [Chunk ${item.rank}] score=${item.score ?? '-'}: ${item.text}`)
        : ['- No citations found in latest answer.']),
      '',
      '## Conversation History',
      '',
      ...history.map((item, idx) => [
        `### ${idx + 1}. ${item.timestamp}`,
        `Question: ${item.question}`,
        `Answer: ${item.answer}`,
        item.citations.length
          ? `Citations: ${item.citations.map((c) => `[Chunk ${c.rank}]`).join(', ')}`
          : 'Citations: none',
        '',
      ].join('\n')),
    ].join('\n');

    downloadFile(markdown, `rag-explorer-${Date.now()}.md`, 'text/markdown;charset=utf-8');
  };

  const exportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      overview,
      latest: {
        question,
        answer,
        citations,
        retrieval,
      },
      history,
    };

    downloadFile(JSON.stringify(payload, null, 2), `rag-explorer-${Date.now()}.json`, 'application/json;charset=utf-8');
  };

  return (
    <div className="explorer-page">
      <header className="hero-banner">
        <h1>RAG Explorer - Interactive Pipeline Visualizer</h1>
        <p>End-to-end Retrieval Augmented Generation pipeline with live metrics and source-aware answers.</p>
      </header>

      <section className="pipeline-strip">
        {timedPipelineSteps.map((step, index) => (
          <article key={step.label} className="pipeline-card">
            <span className="pipeline-index">{index + 1}</span>
            <div className="pipeline-header">
              <div className="pipeline-icon-badge">
                <img src={step.icon} alt={`${step.label} icon`} className="pipeline-step-icon" />
              </div>
              <h3>{step.label}</h3>
            </div>
            <p>{step.detail}</p>
            <div className="step-time-row">
              <span>{step.ms} ms</span>
            </div>
            <div className="step-bar-wrap">
              <div className="step-bar" style={{ width: `${step.width}%` }} />
            </div>
          </article>
        ))}
      </section>

      <main className="main-grid">
        <section className="panel ingestion-panel">
          <div className="panel-title-row">
            <div>
              <p className="panel-kicker">Ingestion</p>
              <div className="title-with-icon">
                <img src={pdfIcon} alt="Document icon" className="section-icon" />
                <h2>Document Explorer</h2>
              </div>
            </div>
            <span className={`status-pill ${overview?.ingestion?.status === 'ready' ? 'ready' : 'idle'}`}>
              {overview?.ingestion?.status === 'ready' ? 'Status: Ready' : 'Status: Idle'}
            </span>
          </div>

          <div className="document-card">
            <p className="doc-name">{overview?.document?.name || 'No document loaded'}</p>
            <p className="doc-meta">
              Pages: {explorerMetrics.pages ?? 'N/A'} | Chunks: {explorerMetrics.chunks} | Size: {bytesToPrettySize(overview?.document?.sizeKb || 0)}
            </p>
            <div className="selector-row">
              <label htmlFor="doc-select">Switch document:</label>
              <select
                id="doc-select"
                value={overview?.document?.name || ''}
                onChange={(event) => selectDocument(event.target.value)}
              >
                {(documents.length ? documents : [overview?.document?.name].filter(Boolean)).map((doc) => (
                  <option key={doc} value={doc}>{doc}</option>
                ))}
              </select>
            </div>
          </div>

          <label className="upload-dropzone" htmlFor="upload-input">
            Drop PDF here or click to upload
          </label>
          <input
            id="upload-input"
            className="hidden-input"
            type="file"
            accept=".pdf,.docx"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) uploadFile(file);
            }}
          />

          <div className="button-row">
            <button className="btn primary" onClick={ingest} disabled={isIngesting}>
              {isIngesting ? 'Ingesting...' : 'Ingest'}
            </button>
            <button className="btn ghost" onClick={reset}>
              Reindex / Reset
            </button>
          </div>

          <p className="status-line">{status}</p>

          <div className="feature-row">
            <article>
              <strong>Indexed & Ready</strong>
              <p>Pipeline is ready for question answering.</p>
            </article>
            <article>
              <strong>{explorerMetrics.vectors} Vectors Stored</strong>
              <p>Embeddings stored in ChromaDB.</p>
            </article>
            <article>
              <strong>Fast Retrieval</strong>
              <p>Top-{explorerMetrics.topK} search with semantic similarity.</p>
            </article>
          </div>
        </section>

        <section className="panel qa-panel">
          <div className="panel-title-row">
            <div>
              <p className="panel-kicker">Ask a Question</p>
              <div className="title-with-icon">
                <img src={chatIcon} alt="Question icon" className="section-icon" />
                <h2>Grounded Answering</h2>
              </div>
            </div>
          </div>

          <textarea
            className="question-input"
            placeholder="Ask a question about the current document..."
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />

          <div className="button-row">
            <button className="btn primary" onClick={query} disabled={!canAsk || isQuerying}>
              {isQuerying ? 'Thinking...' : 'Ask'}
            </button>
            <button className="btn ghost" onClick={exportMarkdown} disabled={!history.length && !answer}>
              Export Markdown
            </button>
            <button className="btn ghost" onClick={exportJson} disabled={!history.length && !answer}>
              Export JSON
            </button>
            <p className="query-status">{queryStatus}</p>
          </div>

          <div className="suggested-block">
            <p>Suggested questions</p>
            <div className="suggested-list">
              {suggestedQuestions.map((item) => (
                <button key={item} className="suggested-item" onClick={() => useSuggestedQuestion(item)}>
                  {item}
                </button>
              ))}
            </div>
          </div>

          <article className="answer-card">
            <div className="title-with-icon">
              <img src={answerIcon} alt="Answer icon" className="section-icon" />
              <h3>Answer (click citations to trace sources)</h3>
            </div>
            <p>{renderAnswerWithCitations()}</p>
            {citations.length > 0 && (
              <div className="citation-list">
                {citations.map((item) => (
                  <button key={item.rank} className="citation-link" onClick={() => jumpToCitation(item.rank)}>
                    [Chunk {item.rank}] score {item.score ?? '-'}
                  </button>
                ))}
              </div>
            )}
          </article>

          <article className="retrieval-card">
            <div className="title-with-icon">
              <img src={searchIcon} alt="Retrieval icon" className="section-icon" />
              <h3>Retrieval Evidence</h3>
            </div>
            {retrieval.length === 0 ? (
              <p className="empty-state">Run a query to see retrieved chunks and confidence.</p>
            ) : (
              <div className="retrieval-list">
                {retrieval.map((item) => (
                  <div
                    key={item.rank}
                    id={`retrieval-${item.rank}`}
                    className={`retrieval-item ${activeCitationRank === item.rank ? 'highlighted' : ''}`}
                  >
                    <span className="retrieval-rank">Chunk {item.rank}</span>
                    <span className="retrieval-score">Score {item.score ?? '-'}</span>
                    <p>{item.text}</p>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      </main>

      <section className="history-section panel">
        <div className="panel-title-row">
          <div>
            <p className="panel-kicker">Conversation</p>
            <div className="title-with-icon">
              <img src={chatIcon} alt="History icon" className="section-icon" />
              <h2>Question History</h2>
            </div>
          </div>
          <span className="history-count">{history.length} entries</span>
        </div>
        {history.length === 0 ? (
          <p className="empty-state">No history yet. Ask your first question to start tracking the conversation.</p>
        ) : (
          <div className="history-list">
            {history.map((item) => (
              <article key={item.id} className="history-item">
                <p className="history-meta">{item.timestamp} | {item.documentName} | {item.latencyMs} ms | {item.totalTokens} tokens</p>
                <p><strong>Q:</strong> {item.question}</p>
                <p><strong>A:</strong> {item.answer}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="metrics-grid">
        <article className="metric-card">
          <div className="title-with-icon">
            <img src={docMetricIcon} alt="Document metric icon" className="section-icon" />
            <h3>Document</h3>
          </div>
          <p>Documents: {documents.length || 1}</p>
          <p>Pages: {explorerMetrics.pages ?? 'N/A'}</p>
          <p>Chunks: {explorerMetrics.chunks}</p>
          <p>Avg chunk size: {explorerMetrics.chunkSize} chars</p>
        </article>

        <article className="metric-card">
          <div className="title-with-icon">
            <img src={embedIcon} alt="Embedding metric icon" className="section-icon" />
            <h3>Embedding</h3>
          </div>
          <p>Model: Xenova/all-MiniLM-L6-v2</p>
          <p>Dimension: 384</p>
          <p>Vectors: {explorerMetrics.vectors}</p>
          <p>Ingest time: {overview?.ingestion?.ingestDurationMs || 0} ms</p>
        </article>

        <article className="metric-card">
          <div className="title-with-icon">
            <img src={searchIcon} alt="Retrieval metric icon" className="section-icon" />
            <h3>Retrieval</h3>
          </div>
          <p>Queries: {explorerMetrics.queries}</p>
          <p>Top-K: {explorerMetrics.topK}</p>
          <p>Avg latency: {explorerMetrics.avgLatencyMs} ms</p>
          <p>Last latency: {overview?.retrieval?.lastLatencyMs || 0} ms</p>
        </article>

        <article className="metric-card">
          <div className="title-with-icon">
            <img src={metricIcon} alt="LLM metric icon" className="section-icon" />
            <h3>LLM</h3>
          </div>
          <p>Provider: {overview?.llm?.provider || 'Groq'}</p>
          <p>Model: {overview?.llm?.model || 'openai/gpt-oss-120b'}</p>
          <p>Prompt tokens: {explorerMetrics.promptTokens}</p>
          <p>Output tokens: {explorerMetrics.completionTokens}</p>
        </article>
      </section>
    </div>
  );
}

export default App;
