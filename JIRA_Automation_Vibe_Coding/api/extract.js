// Vercel serverless function: POST /api/extract
// Reuses the local proxy pipeline (server/*.js untouched). Secrets come from Vercel env vars.
import { resolveConfig } from '../server/config.js';
import { fetchIssue } from '../server/jira.js';
import { extractIssue } from '../server/groq.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const cfg = resolveConfig(process.env, req.body?.settings || {});
    if (!cfg.jiraBaseUrl || !cfg.jiraToken) return res.status(400).json({ error: 'Missing Jira config. Check environment variables or settings.' });
    if (!cfg.groqKey) return res.status(400).json({ error: 'Missing GROQ API key. Check environment variables or settings.' });
    const issueKey = req.body?.issueKey || 'KAN-5';
    const issue = await fetchIssue(cfg, issueKey);
    const normalized = await extractIssue(cfg, issue);
    res.status(200).json({ normalized });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}
