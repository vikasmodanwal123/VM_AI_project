// Vercel serverless function: POST /api/generate
// Reuses the same pipeline as the local Express proxy (server/*.js untouched).
import { resolveConfig } from '../server/config.js';
import { fetchIssue } from '../server/jira.js';
import { extractIssue, generatePlan } from '../server/groq.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const { issueKey = 'KAN-5', settings = {} } = req.body || {};
    const cfg = resolveConfig(process.env, settings);
    if (!cfg.jiraBaseUrl || !cfg.jiraToken) {
      return res.status(400).json({ error: 'Missing Jira config. Check environment variables or settings.' });
    }
    if (!cfg.groqKey) {
      return res.status(400).json({ error: 'Missing GROQ API key. Check environment variables or settings.' });
    }
    const issue = await fetchIssue(cfg, issueKey);          // 1. fetch
    const normalized = await extractIssue(cfg, issue);      // 2. extract (+gaps)
    const testPlanMarkdown = await generatePlan(cfg, normalized); // 3. generate
    res.status(200).json({ issue, normalized, testPlanMarkdown }); // 4. respond
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}
