// Vercel serverless function: POST /api/generate
// Reuses the local proxy pipeline (server/*.js untouched). Secrets come from Vercel env vars.
import { resolveConfig } from '../server/config.js';
import { GENERATORS } from '../server/groq.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const cfg = resolveConfig(process.env, req.body?.settings || {});
    if (!cfg.jiraBaseUrl || !cfg.jiraToken) return res.status(400).json({ error: 'Missing Jira config. Check environment variables or settings.' });
    if (!cfg.groqKey) return res.status(400).json({ error: 'Missing GROQ API key. Check environment variables or settings.' });
    const { docType, normalized } = req.body || {};
    const gen = GENERATORS[docType];
    if (!gen) return res.status(400).json({ error: `Unknown docType: ${docType}` });
    if (!normalized || !normalized.key) return res.status(400).json({ error: 'Missing normalized issue.' });
    res.status(200).json(await gen(cfg, normalized));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}
