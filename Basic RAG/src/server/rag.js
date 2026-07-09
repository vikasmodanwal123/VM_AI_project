import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';
import fetch from 'node-fetch';
import JSZip from 'jszip';
import { ChromaClient } from 'chromadb';
import { DefaultEmbeddingFunction } from '@chroma-core/default-embed';
import pdf from 'pdf-parse';

const appRoot = path.resolve('D:/Automation/Basic RAG');
const DATA_DIR = path.join(appRoot, 'data');
const DEFAULT_DOC = path.join(DATA_DIR, 'VWO Project Requirement API Testing ( HLR).docx');
let CURRENT_DOC_PATH = DEFAULT_DOC;

const CHROMA_COLLECTION_NAME = 'vwo-docx';

const embedder = new DefaultEmbeddingFunction({ modelName: 'Xenova/all-MiniLM-L6-v2', dtype: 'fp32', wasm: false });
const CHROMA_HOST = process.env.CHROMA_HOST || 'localhost';
const CHROMA_PORT = Number(process.env.CHROMA_PORT || 8000);
const CHROMA_SSL = String(process.env.CHROMA_SSL || 'false').toLowerCase() === 'true';
const chroma = new ChromaClient({ host: CHROMA_HOST, port: CHROMA_PORT, ssl: CHROMA_SSL });

const metricsState = {
  ingestStatus: 'idle',
  ingestStartedAt: null,
  ingestCompletedAt: null,
  ingestDurationMs: 0,
  queryCount: 0,
  queryLatenciesMs: [],
  lastQueryLatencyMs: 0,
  lastPromptTokens: 0,
  lastCompletionTokens: 0,
  lastTotalTokens: 0,
  averageChunkSize: 0,
  chunkCount: 0,
  vectorCount: 0,
  stepTimingsMs: {
    pdfLoader: 0,
    chunker: 0,
    embedder: 0,
    chromaStore: 0,
    retriever: 0,
    llm: 0,
    answer: 0,
  },
};

async function getCollection() {
  try {
    return await chroma.getCollection({ name: CHROMA_COLLECTION_NAME, embeddingFunction: embedder });
  } catch (error) {
    return await chroma.createCollection({ name: CHROMA_COLLECTION_NAME, embeddingFunction: embedder });
  }
}

async function recreateCollection() {
  try {
    await chroma.deleteCollection({ name: CHROMA_COLLECTION_NAME });
  } catch (error) {
    // Ignore if collection does not exist.
  }
  return chroma.createCollection({ name: CHROMA_COLLECTION_NAME, embeddingFunction: embedder });
}

function splitTextIntoChunks(text, chunkSize = 500, overlap = 100) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end).trim());
    start += chunkSize - overlap;
  }
  return chunks.filter((chunk) => chunk.length > 0);
}

function resetMetrics(ingestStatus = 'idle') {
  metricsState.ingestStatus = ingestStatus;
  metricsState.ingestStartedAt = null;
  metricsState.ingestCompletedAt = null;
  metricsState.ingestDurationMs = 0;
  metricsState.queryCount = 0;
  metricsState.queryLatenciesMs = [];
  metricsState.lastQueryLatencyMs = 0;
  metricsState.lastPromptTokens = 0;
  metricsState.lastCompletionTokens = 0;
  metricsState.lastTotalTokens = 0;
  metricsState.averageChunkSize = 0;
  metricsState.chunkCount = 0;
  metricsState.vectorCount = 0;
  metricsState.stepTimingsMs = {
    pdfLoader: 0,
    chunker: 0,
    embedder: 0,
    chromaStore: 0,
    retriever: 0,
    llm: 0,
    answer: 0,
  };
}

function listSupportedFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    return [];
  }

  return fs.readdirSync(DATA_DIR)
    .filter((name) => /\.(pdf|docx)$/i.test(name))
    .sort((a, b) => a.localeCompare(b));
}

function parseCitations(answer, retrieval) {
  const matches = answer.match(/\[Chunk\s*(\d+)\]/gi) || [];
  const seen = new Set();
  const citations = [];

  for (const token of matches) {
    const parsed = token.match(/\d+/);
    if (!parsed) continue;
    const rank = Number(parsed[0]);
    if (!Number.isFinite(rank) || seen.has(rank)) continue;
    seen.add(rank);

    const source = retrieval.find((item) => item.rank === rank);
    if (source) {
      citations.push({
        rank,
        score: source.score,
        text: source.text,
      });
    }
  }

  return citations;
}

async function extractTextFromFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    const data = fs.readFileSync(filePath);
    const parsed = await pdf(data);
    return parsed.text || '';
  }
  // default to docx
  const fileData = fs.readFileSync(filePath);
  const data = await mammoth.extractRawText({ buffer: fileData });
  return data.value;
}

async function extractDocxPageCount(filePath) {
  const fileData = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(fileData);

  const readZipText = async (entryPath) => {
    const entry = zip.file(entryPath);
    if (!entry) return null;
    return entry.async('text');
  };

  const countMatches = (source, pattern) => {
    if (!source) return 0;
    return (source.match(pattern) || []).length;
  };

  const appPropsXml = await readZipText('docProps/app.xml');
  if (appPropsXml) {
    const pageMatch = appPropsXml.match(/<Pages>(\d+)<\/Pages>/i);
    if (pageMatch) {
      const pages = Number(pageMatch[1]);
      if (Number.isFinite(pages) && pages > 0) {
        return pages;
      }
    }
  }

  const documentXml = await readZipText('word/document.xml');
  const renderedBreaks = countMatches(documentXml, /<w:lastRenderedPageBreak\b[^/>]*\/?>(?:<\/w:lastRenderedPageBreak>)?/gi);
  const explicitPageBreaks = countMatches(documentXml, /<w:br\b[^>]*w:type=['\"]page['\"][^>]*\/?>(?:<\/w:br>)?/gi);

  const fallbackByBreaks = Math.max(renderedBreaks + 1, explicitPageBreaks + 1);
  if (fallbackByBreaks > 1) {
    return fallbackByBreaks;
  }

  // If we have document body content but no page metadata, treat it as a single page document.
  const hasBodyText = /<w:t\b[^>]*>[^<]+<\/w:t>/i.test(documentXml || '');
  return hasBodyText ? 1 : null;
}

export async function ingestPdf() {
  const started = Date.now();
  metricsState.ingestStatus = 'running';
  metricsState.ingestStartedAt = new Date(started).toISOString();

  const extractStarted = Date.now();
  const text = await extractTextFromFile(CURRENT_DOC_PATH);
  const extractMs = Date.now() - extractStarted;

  const chunkStarted = Date.now();
  const chunks = splitTextIntoChunks(text, 600, 150);
  const chunkMs = Date.now() - chunkStarted;

  const ids = chunks.map((_, idx) => `chunk-${idx + 1}`);
  const documents = chunks;

  const storeStarted = Date.now();
  const collection = await recreateCollection();
  await collection.add({ ids, documents });
  const storeMs = Date.now() - storeStarted;

  const vectorCount = await collection.count();
  const avgChunkSize = chunks.length
    ? Math.round(chunks.reduce((acc, chunk) => acc + chunk.length, 0) / chunks.length)
    : 0;
  const ended = Date.now();

  metricsState.ingestStatus = 'ready';
  metricsState.ingestCompletedAt = new Date(ended).toISOString();
  metricsState.ingestDurationMs = ended - started;
  metricsState.chunkCount = chunks.length;
  metricsState.vectorCount = vectorCount;
  metricsState.averageChunkSize = avgChunkSize;
  metricsState.stepTimingsMs.pdfLoader = extractMs;
  metricsState.stepTimingsMs.chunker = chunkMs;
  metricsState.stepTimingsMs.embedder = Math.max(1, Math.round(storeMs * 0.65));
  metricsState.stepTimingsMs.chromaStore = Math.max(1, storeMs - metricsState.stepTimingsMs.embedder);

  return {
    ingestedChunks: chunks.length,
    vectorsStored: vectorCount,
    averageChunkSize: avgChunkSize,
    ingestDurationMs: metricsState.ingestDurationMs,
    status: metricsState.ingestStatus,
    stepTimingsMs: metricsState.stepTimingsMs,
    path: CURRENT_DOC_PATH,
  };
}

export async function queryRag(question) {
  const started = Date.now();
  const collection = await getCollection();
  const retrieveStarted = Date.now();
  const queryResult = await collection.query({
    queryTexts: [question],
    nResults: 6,
    include: ['documents', 'distances'],
  });
  const retrieveMs = Date.now() - retrieveStarted;

  const docs = queryResult.documents?.[0] || [];
  const distances = queryResult.distances?.[0] || [];
  const retrieval = docs.map((doc, index) => ({
    rank: index + 1,
    text: doc,
    score: typeof distances[index] === 'number' ? Number((1 / (1 + distances[index])).toFixed(3)) : null,
  }));

  const prompt = `You are a helpful assistant. Use only the provided chunks. Include inline citations in square brackets such as [Chunk 1] when a statement is supported by a chunk.\n\nChunks:\n${docs.map((doc, idx) => `Chunk ${idx + 1}: ${doc}`).join('\n\n')}\n\nQuestion: ${question}\nAnswer:`;

  const llmStarted = Date.now();
  const llm = await generateAnswer(prompt);
  const llmMs = Date.now() - llmStarted;
  const latency = Date.now() - started;

  metricsState.queryCount += 1;
  metricsState.lastQueryLatencyMs = latency;
  metricsState.queryLatenciesMs.push(latency);
  if (metricsState.queryLatenciesMs.length > 50) {
    metricsState.queryLatenciesMs.shift();
  }
  metricsState.lastPromptTokens = llm.usage.promptTokens;
  metricsState.lastCompletionTokens = llm.usage.completionTokens;
  metricsState.lastTotalTokens = llm.usage.totalTokens;
  metricsState.stepTimingsMs.retriever = retrieveMs;
  metricsState.stepTimingsMs.llm = llmMs;
  metricsState.stepTimingsMs.answer = Math.max(1, latency - retrieveMs - llmMs);

  const citations = parseCitations(llm.answer, retrieval);

  return {
    answer: llm.answer,
    retrieved: docs,
    retrieval,
    latencyMs: latency,
    promptTokens: llm.usage.promptTokens,
    completionTokens: llm.usage.completionTokens,
    totalTokens: llm.usage.totalTokens,
    citations,
    stepTimingsMs: metricsState.stepTimingsMs,
  };
}

export async function getPageCount(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    const data = fs.readFileSync(filePath);
    const parsed = await pdf(data);
    return parsed.numpages || 0;
  }

  if (ext === '.docx') {
    return extractDocxPageCount(filePath);
  }

  return null;
}

export function setCurrentDocPath(p) {
  CURRENT_DOC_PATH = p;
}

export function getCurrentDocumentName() {
  return path.basename(CURRENT_DOC_PATH);
}

export function listAvailableDocuments() {
  return listSupportedFiles();
}

export async function selectCurrentDocument(fileName) {
  const safeName = path.basename(fileName);
  const fullPath = path.join(DATA_DIR, safeName);
  const supported = /\.(pdf|docx)$/i.test(safeName);

  if (!supported) {
    throw new Error('Only .pdf and .docx documents are supported.');
  }

  if (!fs.existsSync(fullPath)) {
    throw new Error(`Document not found in data folder: ${safeName}`);
  }

  CURRENT_DOC_PATH = fullPath;
  await recreateCollection();
  resetMetrics('idle');

  const pages = await getPageCount(fullPath);
  return {
    selected: safeName,
    path: fullPath,
    pages,
  };
}

export async function resetRagState() {
  await recreateCollection();
  CURRENT_DOC_PATH = DEFAULT_DOC;
  resetMetrics('idle');
}

export async function getExplorerOverview() {
  const pages = await getPageCount(CURRENT_DOC_PATH);
  let vectorCount = metricsState.vectorCount;

  try {
    const collection = await getCollection();
    vectorCount = await collection.count();
  } catch (error) {
    vectorCount = metricsState.vectorCount;
  }

  const avgQueryLatency = metricsState.queryLatenciesMs.length
    ? Math.round(metricsState.queryLatenciesMs.reduce((acc, value) => acc + value, 0) / metricsState.queryLatenciesMs.length)
    : 0;

  const fileName = path.basename(CURRENT_DOC_PATH);
  const fileSizeBytes = fs.existsSync(CURRENT_DOC_PATH) ? fs.statSync(CURRENT_DOC_PATH).size : 0;

  return {
    document: {
      name: fileName,
      path: CURRENT_DOC_PATH,
      pages,
      sizeBytes: fileSizeBytes,
      sizeKb: Number((fileSizeBytes / 1024).toFixed(1)),
    },
    ingestion: {
      status: metricsState.ingestStatus,
      chunkCount: metricsState.chunkCount,
      averageChunkSize: metricsState.averageChunkSize,
      vectorCount,
      ingestDurationMs: metricsState.ingestDurationMs,
      indexedAt: metricsState.ingestCompletedAt,
    },
    retrieval: {
      queryCount: metricsState.queryCount,
      topK: 6,
      avgLatencyMs: avgQueryLatency,
      lastLatencyMs: metricsState.lastQueryLatencyMs,
    },
    llm: {
      provider: 'Groq',
      model: 'openai/gpt-oss-120b',
      lastPromptTokens: metricsState.lastPromptTokens,
      lastCompletionTokens: metricsState.lastCompletionTokens,
      lastTotalTokens: metricsState.lastTotalTokens,
    },
    pipeline: {
      active: metricsState.ingestStatus === 'ready',
      steps: ['PDF Loader', 'Chunker', 'Embedder', 'ChromaDB', 'Retriever', 'Groq LLM', 'Answer'],
      stepTimingsMs: metricsState.stepTimingsMs,
    },
    documents: listSupportedFiles(),
  };
}

async function generateAnswer(prompt) {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    throw new Error('GROQ_API_KEY is required in environment variables.');
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqKey}`,
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: 'You are a helpful assistant that answers questions using the provided document chunks.' },
        { role: 'user', content: prompt },
      ],
      max_tokens: 512,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`GROQ request failed: ${response.status} ${errorText}`);
  }

  const payload = await response.json();
  return {
    answer: payload.choices?.[0]?.message?.content?.trim() ?? '',
    usage: {
      promptTokens: payload.usage?.prompt_tokens ?? 0,
      completionTokens: payload.usage?.completion_tokens ?? 0,
      totalTokens: payload.usage?.total_tokens ?? 0,
    },
  };
}
