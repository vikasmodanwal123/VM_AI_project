import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, '../../');

dotenv.config({ path: path.join(appRoot, '.env') });
dotenv.config({ path: path.join(appRoot, '.env.example') });

// Show whether GROQ key is available before importing the RAG module
const maskedKey = process.env.GROQ_API_KEY ? `${process.env.GROQ_API_KEY.slice(0,6)}...` : '[NOT SET]';
console.log('Startup env check: GROQ_API_KEY =', maskedKey);

const {
  ingestPdf,
  queryRag,
  getPageCount,
  setCurrentDocPath,
  resetRagState,
  getExplorerOverview,
  listAvailableDocuments,
  selectCurrentDocument,
} = await import('./rag.js');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../dist')));

app.post('/api/ingest', async (req, res) => {
  try {
    const result = await ingestPdf();
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// Upload endpoint for replacing the current document
const upload = multer({ dest: path.join(appRoot, 'uploads') });

app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'No file uploaded' });
    const dest = path.join(appRoot, 'data', file.originalname);
    if (fs.existsSync(dest)) {
      fs.unlinkSync(dest);
    }
    fs.renameSync(file.path, dest);
    setCurrentDocPath(dest);
    const pages = await getPageCount(dest);
    res.json({ ok: true, path: dest, fileName: file.originalname, pages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Reset collection and current doc
app.post('/api/reset', async (req, res) => {
  try {
    await resetRagState();
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/overview', async (req, res) => {
  try {
    const overview = await getExplorerOverview();
    res.json(overview);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/documents', async (req, res) => {
  try {
    const documents = listAvailableDocuments();
    res.json({ documents });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/documents/select', async (req, res) => {
  try {
    const { fileName } = req.body;
    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required.' });
    }
    const selected = await selectCurrentDocument(fileName);
    res.json({ ok: true, ...selected });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/query', async (req, res) => {
  try {
    const { question } = req.body;
    const answer = await queryRag(question);
    res.json(answer);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/status', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../dist/index.html'));
});

const port = process.env.PORT || 4100;
app.listen(port, () => {
  console.log(`Basic RAG Explorer server listening on http://localhost:${port}`);
});
