import express from 'express';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { resolveConfig } from './config.js';
import { fetchIssue } from './jira.js';
import { extractIssue, generatePlan } from './groq.js';

dotenv.config({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '.env') });

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/generate', async (req, res) => {
  try {
    const { issueKey = 'KAN-5', settings = {} } = req.body || {};
    const cfg = resolveConfig(process.env, settings);
    if (!cfg.jiraBaseUrl || !cfg.jiraToken) {
      return res.status(400).json({ error: 'Missing Jira config. Check .env or settings.' });
    }
    if (!cfg.groqKey) {
      return res.status(400).json({ error: 'Missing GROQ API key. Check .env or settings.' });
    }
    const issue = await fetchIssue(cfg, issueKey);          // 1. fetch
    const normalized = await extractIssue(cfg, issue);      // 2. extract (+gaps)
    const testPlanMarkdown = await generatePlan(cfg, normalized); // 3. generate
    res.json({ issue, normalized, testPlanMarkdown });      // 4. respond
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 8787;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, () => console.log(`BLAST proxy listening on http://localhost:${PORT}`));
}
