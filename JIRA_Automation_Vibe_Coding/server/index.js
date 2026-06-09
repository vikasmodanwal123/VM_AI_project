import express from 'express';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { resolveConfig } from './config.js';
import { fetchIssue } from './jira.js';
import { extractIssue, GENERATORS } from './groq.js';

dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '.env') });

const app = express();
app.use(express.json({ limit: '1mb' }));

function configFrom(req, res) {
  const cfg = resolveConfig(process.env, req.body?.settings || {});
  if (!cfg.jiraBaseUrl || !cfg.jiraToken) { res.status(400).json({ error: 'Missing Jira config. Check .env or settings.' }); return null; }
  if (!cfg.groqKey) { res.status(400).json({ error: 'Missing GROQ API key. Check .env or settings.' }); return null; }
  return cfg;
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/extract', async (req, res) => {
  try {
    const cfg = configFrom(req, res); if (!cfg) return;
    const issueKey = req.body?.issueKey || 'KAN-5';
    const issue = await fetchIssue(cfg, issueKey);
    const normalized = await extractIssue(cfg, issue);
    res.json({ normalized });
  } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
});

app.post('/api/generate', async (req, res) => {
  try {
    const cfg = configFrom(req, res); if (!cfg) return;
    const { docType, normalized } = req.body || {};
    const gen = GENERATORS[docType];
    if (!gen) return res.status(400).json({ error: `Unknown docType: ${docType}` });
    if (!normalized || !normalized.key) return res.status(400).json({ error: 'Missing normalized issue.' });
    res.json(await gen(cfg, normalized));
  } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
});

const PORT = process.env.PORT || 8787;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, () => console.log(`JIRA multidoc proxy listening on http://localhost:${PORT}`));
}
