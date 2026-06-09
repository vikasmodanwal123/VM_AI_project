// Two-stage GROQ flow + four document generators. Native fetch, no SDK.
import {
  EXTRACT_SYSTEM, buildExtractUser,
  PLAN_SYSTEM, buildPlanPrompt, STRATEGY_SYSTEM, buildStrategyPrompt,
  CASES_SYSTEM, buildCasesPrompt, CASES_COLUMNS,
  TRACE_SYSTEM, buildTraceabilityPrompt, TRACE_COLUMNS,
} from './prompts.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_RATE_LIMIT_RETRIES = 6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Calls GROQ. On HTTP 429 (free-tier tokens-per-minute limit), waits the server-advised
// `retry-after` (seconds) — or an exponential fallback — and retries, so single calls and
// "Generate All" survive the 8000 TPM cap. Other non-2xx → Error with .status 502.
export async function groqChat(cfg, messages, jsonMode) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.groqKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.groqModel, messages, temperature: 0.2,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (res.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500 * (attempt + 1);
      await sleep(Math.min(waitMs, 15000));
      continue;
    }
    if (!res.ok) { const e = new Error(`GROQ error ${res.status}: ${(await res.text()).slice(0, 300)}`); e.status = 502; throw e; }
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? '';
  }
}

// retry a JSON-producing call once on malformed JSON (SyntaxError only)
async function jsonCall(cfg, system, user, parse, key) {
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  let lastErr;
  for (let i = 0; i < 2; i++) {
    const content = await groqChat(cfg, messages, true);
    try { return parse(content, key); }
    catch (e) { if (!(e instanceof SyntaxError)) throw e; lastErr = e; }
  }
  const e = new Error('GROQ returned malformed JSON twice.'); e.status = 502; e.cause = lastErr; throw e;
}

function normalizeRows(rows, columns) {
  const list = Array.isArray(rows) ? rows : [];
  return list.map((r) => { const o = {}; for (const c of columns) o[c] = r?.[c] ?? ''; return o; });
}

// --- Extract ---
export function parseExtract(content, issueKey) {
  const obj = JSON.parse(content);
  return {
    key: issueKey,
    summary: obj.summary || '',
    description: obj.description || '',
    acceptanceCriteria: Array.isArray(obj.acceptanceCriteria) ? obj.acceptanceCriteria : [],
    issueType: obj.issueType || 'Unknown',
    gaps: Array.isArray(obj.gaps) ? obj.gaps : [],
  };
}
export async function extractIssue(cfg, issue) {
  return jsonCall(cfg, EXTRACT_SYSTEM, buildExtractUser(issue), parseExtract, issue.key);
}

// --- Markdown generators ---
export async function generatePlan(cfg, n) {
  const md = await groqChat(cfg, [{ role: 'system', content: PLAN_SYSTEM }, { role: 'user', content: buildPlanPrompt(n) }], false);
  return { docType: 'plan', markdown: md };
}
export async function generateStrategy(cfg, n) {
  const md = await groqChat(cfg, [{ role: 'system', content: STRATEGY_SYSTEM }, { role: 'user', content: buildStrategyPrompt(n) }], false);
  return { docType: 'strategy', markdown: md };
}

// --- JSON-row generators ---
export function parseCases(content, key) {
  const obj = JSON.parse(content);
  return { docType: 'cases', columns: CASES_COLUMNS, rows: normalizeRows(obj.rows, CASES_COLUMNS) };
}
export async function generateCases(cfg, n) {
  return jsonCall(cfg, CASES_SYSTEM, buildCasesPrompt(n), parseCases, n.key);
}
export function parseTraceability(content, key) {
  const obj = JSON.parse(content);
  return { docType: 'traceability', columns: TRACE_COLUMNS, rows: normalizeRows(obj.rows, TRACE_COLUMNS) };
}
export async function generateTraceability(cfg, n) {
  return jsonCall(cfg, TRACE_SYSTEM, buildTraceabilityPrompt(n), parseTraceability, n.key);
}

export const GENERATORS = { plan: generatePlan, strategy: generateStrategy, cases: generateCases, traceability: generateTraceability };
