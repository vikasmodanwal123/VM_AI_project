# JIRA Multi-Doc Generator — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lightweight React app that fetches a Jira issue (default `KAN-5`) and generates four QA artifacts — Test Plan (.docx), Test Strategy (.docx), Test Cases (.xlsx), Traceability Matrix (.xlsx) — shown in a modern dark 2×2 UI with per-frame Generate + Download.

**Architecture:** Vite + React frontend → local Express proxy (:8787) holding `.env` secrets. One `/api/extract` (Jira fetch + GROQ normalize → `gaps[]`) is reused by four `/api/generate` calls (plan/strategy return Markdown; cases/traceability return JSON rows). Downloads are built client-side with `docx` and `xlsx` (SheetJS). All prompts live in `prompt.md` / `server/prompts.js`.

**Tech Stack:** Node 18+ (ESM, native fetch), Express, dotenv, `node:test`; Vite, React (plain JS), marked, dompurify, docx, xlsx.

**Conventions:** Paths relative to `d:\Automation\JIRA_Automation_Vibe_Coding\`. Shell PowerShell. Run npm/node from this folder; run git from repo root `d:\Automation` (paths prefixed `JIRA_Automation_Vibe_Coding/`). NEVER `git add` `.env` or `sys.env` (both git-ignored, both hold real secrets). Commit after each task.

---

## File Structure
```
JIRA_Automation_Vibe_Coding/
├── package.json                 # server deps + test script
├── server/
│   ├── config.js                # resolveConfig (env + UI overrides)
│   ├── jira.js                  # REST client + ADF→text
│   ├── prompts.js               # ALL prompts + section/column constants
│   ├── groq.js                  # extract + 4 generators
│   ├── index.js                 # /api/extract, /api/generate
│   └── *.test.js
└── web/
    ├── package.json             # react, vite, marked, dompurify, docx, xlsx
    ├── vite.config.js           # /api proxy → :8787
    ├── index.html
    └── src/
        ├── main.jsx  App.jsx  Settings.jsx  DocFrame.jsx  api.js  theme.js
        └── exporters/  xlsxExport.js  docxExport.js  exporters.test.js
```

---

## Task 1: Server scaffold + config

**Files:** Create `package.json`, `server/config.js`, `server/config.test.js`.

- [ ] **Step 1: Create `package.json`**
```json
{
  "name": "jira-multidoc-generator",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node server/index.js",
    "test": "node --test \"server/**/*.test.js\""
  },
  "dependencies": { "express": "^4.19.2", "dotenv": "^16.4.5" }
}
```

- [ ] **Step 2: Install** — Run `npm install`. Expected: `node_modules/` created, no errors.

- [ ] **Step 3: Write failing test `server/config.test.js`**
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from './config.js';

test('resolveConfig uses env defaults and trims trailing slash', () => {
  const env = { JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok', JIRA_URL: 'https://x.atlassian.net/', GROQ_KEY: 'gsk' };
  const cfg = resolveConfig(env, {});
  assert.equal(cfg.jiraEmail, 'a@b.com');
  assert.equal(cfg.jiraBaseUrl, 'https://x.atlassian.net');
  assert.equal(cfg.groqModel, 'openai/gpt-oss-120b');
});

test('resolveConfig lets non-empty UI overrides win, falls back to JIRA_TOKEN', () => {
  const env = { JIRA_EMAIL: 'a@b.com', JIRA_TOKEN: 'legacy', JIRA_URL: 'https://x.atlassian.net', GROQ_KEY: 'k' };
  const cfg = resolveConfig(env, { jiraEmail: 'c@d.com' });
  assert.equal(cfg.jiraEmail, 'c@d.com');
  assert.equal(cfg.jiraToken, 'legacy');
});
```

- [ ] **Step 4: Run, verify FAIL** — `node --test server/config.test.js` → module not found.

- [ ] **Step 5: Implement `server/config.js`**
```js
// Resolves effective config from process.env defaults + optional UI overrides.
// UI overrides take precedence; secrets never leave the server.
export function resolveConfig(env, overrides = {}) {
  const pick = (o, e) => (o !== undefined && o !== '' ? o : env[e]);
  const baseUrl = pick(overrides.jiraBaseUrl, 'JIRA_URL') || '';
  return {
    jiraEmail: pick(overrides.jiraEmail, 'JIRA_EMAIL'),
    jiraToken: pick(overrides.jiraToken, 'JIRA_API_TOKEN') || env.JIRA_TOKEN,
    jiraBaseUrl: baseUrl.replace(/\/+$/, ''),
    groqKey: pick(overrides.groqKey, 'GROQ_KEY'),
    groqModel: 'openai/gpt-oss-120b',
  };
}
```

- [ ] **Step 6: Run, verify PASS** — `node --test server/config.test.js` → 2 pass.

- [ ] **Step 7: Commit**
```
git add JIRA_Automation_Vibe_Coding/package.json JIRA_Automation_Vibe_Coding/server/config.js JIRA_Automation_Vibe_Coding/server/config.test.js
git commit -m "feat(multidoc): scaffold + config resolution"
```

---

## Task 2: Jira client + ADF→text

**Files:** Create `server/jira.js`, `server/jira.test.js`.

- [ ] **Step 1: Write failing test `server/jira.test.js`**
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, normalizeIssue, fetchIssue } from './jira.js';

test('adfToText flattens paragraphs and bullet lists', () => {
  const adf = { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Login.' }] },
    { type: 'bulletList', content: [
      { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Valid' }] }] },
    ] } ] };
  const text = adfToText(adf);
  assert.match(text, /Login\./);
  assert.match(text, /- Valid/);
});

test('adfToText handles null/string', () => {
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('plain'), 'plain');
});

test('normalizeIssue maps fields', () => {
  const raw = { key: 'KAN-5', fields: { summary: 'Login', description: { type: 'doc', content: [] }, issuetype: { name: 'Story' }, status: { name: 'To Do' } } };
  const n = normalizeIssue(raw);
  assert.equal(n.key, 'KAN-5');
  assert.equal(n.issueType, 'Story');
  assert.equal(n.status, 'To Do');
  assert.equal(n.description, '');
});

test('fetchIssue rejects invalid key with status 400', async () => {
  await assert.rejects(() => fetchIssue({ jiraEmail: 'a', jiraToken: 't', jiraBaseUrl: 'https://x' }, 'bad'), (e) => e.status === 400);
});
```

- [ ] **Step 2: Run, verify FAIL** — `node --test server/jira.test.js` → module not found.

- [ ] **Step 3: Implement `server/jira.js`**
```js
// Jira Cloud REST v3 client + ADF (Atlassian Document Format) → plain text.
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  let out = '';
  const walk = (n, bullet = false) => {
    if (!n) return;
    if (n.type === 'text') { out += n.text || ''; return; }
    if (n.type === 'hardBreak') { out += '\n'; return; }
    if (n.type === 'listItem') {
      out += (bullet ? '- ' : '');
      (n.content || []).forEach((c) => walk(c, false));
      out += '\n';
      return;
    }
    const isList = n.type === 'bulletList' || n.type === 'orderedList';
    (n.content || []).forEach((c) => walk(c, isList));
    if (n.type === 'paragraph' || n.type === 'heading') out += '\n';
  };
  walk(node);
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export function normalizeIssue(raw) {
  const f = raw.fields || {};
  return {
    key: raw.key,
    summary: f.summary || '',
    description: adfToText(f.description),
    issueType: f.issuetype?.name || 'Unknown',
    status: f.status?.name || 'Unknown',
  };
}

export async function fetchIssue(cfg, issueKey) {
  if (!issueKey || !/^[A-Za-z][A-Za-z0-9]*-\d+$/.test(issueKey)) {
    const e = new Error(`Invalid issue key: "${issueKey}"`); e.status = 400; throw e;
  }
  const auth = Buffer.from(`${cfg.jiraEmail}:${cfg.jiraToken}`).toString('base64');
  const url = `${cfg.jiraBaseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}`;
  const res = await fetch(url, { headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' } });
  if (res.status === 401) { const e = new Error('Jira auth failed — check Jira email / API token.'); e.status = 401; throw e; }
  if (res.status === 404) { const e = new Error(`Issue ${issueKey} not found.`); e.status = 404; throw e; }
  if (!res.ok) { const e = new Error(`Jira error ${res.status}`); e.status = res.status; throw e; }
  return normalizeIssue(await res.json());
}
```

- [ ] **Step 4: Run, verify PASS** — `node --test server/jira.test.js` → 4 pass.

- [ ] **Step 5: Commit**
```
git add JIRA_Automation_Vibe_Coding/server/jira.js JIRA_Automation_Vibe_Coding/server/jira.test.js
git commit -m "feat(multidoc): Jira REST client + ADF-to-text"
```

---

## Task 3: Prompts module (mirror of prompt.md) + constants

**Files:** Create `server/prompts.js`, `server/prompts.test.js`.

- [ ] **Step 1: Write failing test `server/prompts.test.js`**
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_SECTIONS, STRATEGY_SECTIONS, CASES_COLUMNS, TRACE_COLUMNS,
  buildPlanPrompt, buildStrategyPrompt, buildCasesPrompt, buildTraceabilityPrompt,
} from './prompts.js';

const n = { key: 'KAN-5', summary: 'Login', description: 'desc', acceptanceCriteria: ['AC1'], issueType: 'Story', gaps: ['No perf target'] };

test('column/section constants match the constitution', () => {
  assert.equal(PLAN_SECTIONS[0], 'Overview');
  assert.equal(PLAN_SECTIONS.at(-1), 'Open Questions / TBD');
  assert.deepEqual(CASES_COLUMNS, ['TestCase_ID','Title','Module','Pre-Condition','Test Steps','Expected Result','Priority']);
  assert.deepEqual(TRACE_COLUMNS, ['Requirement/AC ID','Requirement','Test Case ID(s)','Test Scenario','Coverage Status']);
  assert.equal(STRATEGY_SECTIONS[0], 'Objectives');
});

test('plan prompt lists every section + gaps + table header', () => {
  const p = buildPlanPrompt(n);
  for (const s of PLAN_SECTIONS) assert.ok(p.includes(s), `missing ${s}`);
  assert.ok(p.includes('No perf target'));
  assert.ok(p.includes('ID | Title | Steps | Expected Result'));
});

test('strategy prompt lists every strategy section', () => {
  const p = buildStrategyPrompt(n);
  for (const s of STRATEGY_SECTIONS) assert.ok(p.includes(s), `missing ${s}`);
});

test('cases + traceability prompts mention ID formats and feed AC/gaps', () => {
  const c = buildCasesPrompt(n);
  assert.ok(c.includes('KAN-5-TC-001'));
  assert.ok(c.includes('AC1'));
  const t = buildTraceabilityPrompt(n);
  assert.ok(t.includes('KAN-5-AC-01'));
  assert.ok(t.includes('No perf target'));
});
```

- [ ] **Step 2: Run, verify FAIL** — `node --test server/prompts.test.js` → module not found.

- [ ] **Step 3: Implement `server/prompts.js`**
```js
// Single runtime source for all GROQ prompts. Mirror of prompt.md — keep in sync.
export const PLAN_SECTIONS = [
  'Overview', 'Scope (In Scope / Out of Scope)', 'Test Objectives', 'Test Strategy',
  'Test Scenarios', 'Sample Test Cases', 'Entry & Exit Criteria', 'Risks & Mitigations',
  'Open Questions / TBD',
];
export const STRATEGY_SECTIONS = [
  'Objectives', 'Scope', 'Test Approach', 'Test Levels', 'Test Types', 'Test Environment',
  'Tools', 'Risks & Mitigations', 'Entry & Exit Criteria',
];
export const CASES_COLUMNS = ['TestCase_ID', 'Title', 'Module', 'Pre-Condition', 'Test Steps', 'Expected Result', 'Priority'];
export const TRACE_COLUMNS = ['Requirement/AC ID', 'Requirement', 'Test Case ID(s)', 'Test Scenario', 'Coverage Status'];

const bullets = (arr, fallback) => (arr && arr.length ? arr.map((x) => `- ${x}`).join('\n') : fallback);
const numbered = (arr) => arr.map((s, i) => `${i + 1}. ${s}`).join('\n');

// --- Extract ---
export const EXTRACT_SYSTEM =
  'You are a QA analyst. Extract structured data from a Jira issue. Return ONLY JSON: ' +
  '{summary, description, acceptanceCriteria[], issueType, gaps[]}. CRITICAL: never invent ' +
  'details. If acceptance criteria, scope, or requirements are missing or unclear, list them ' +
  'in gaps[] instead of guessing.';
export const buildExtractUser = (issue) =>
  `Jira issue ${issue.key} (type: ${issue.issueType}, status: ${issue.status}).\n` +
  `Summary: ${issue.summary}\n\nDescription:\n${issue.description || '(empty)'}`;

// --- Test Plan (markdown) ---
export const PLAN_SYSTEM =
  'You are a senior QA lead writing a professional, deterministic test plan. Follow the requested ' +
  'section order exactly. Never invent requirements.';
export const buildPlanPrompt = (n) => [
  `Write a Standard QA Test Plan in Markdown for Jira issue ${n.key} (${n.issueType}).`,
  `Use EXACTLY these sections, in this order, each as a level-2 Markdown heading (e.g. "## Overview"):`,
  numbered(PLAN_SECTIONS),
  ``,
  `Issue summary: ${n.summary || '(empty)'}`,
  `Description:\n${n.description || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps (put these verbatim under "Open Questions / TBD"; do NOT invent answers):\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `"Sample Test Cases" MUST be a Markdown table with columns: ID | Title | Steps | Expected Result (3-6 rows).`,
  `Where information is missing, write "TBD / needs clarification" rather than inventing it.`,
].join('\n');

// --- Test Strategy (markdown) ---
export const STRATEGY_SYSTEM =
  'You are a senior QA strategist writing a professional, deterministic test strategy. Follow the ' +
  'requested section order exactly. Never invent requirements.';
export const buildStrategyPrompt = (n) => [
  `Write a QA Test Strategy in Markdown for Jira issue ${n.key} (${n.issueType}).`,
  `Use EXACTLY these sections, in this order, each as a level-2 Markdown heading:`,
  numbered(STRATEGY_SECTIONS),
  ``,
  `Issue summary: ${n.summary || '(empty)'}`,
  `Description:\n${n.description || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps (do NOT invent answers; note them where relevant):\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `Where information is missing, write "TBD / needs clarification" rather than inventing it.`,
].join('\n');

// --- Test Cases (JSON rows) ---
export const CASES_SYSTEM =
  'You are a QA engineer authoring concrete, executable test cases. Return ONLY JSON of the form ' +
  '{"rows": [ ... ]}. Each row MUST have exactly these keys: "TestCase_ID", "Title", "Module", ' +
  '"Pre-Condition", "Test Steps", "Expected Result", "Priority". Never invent requirements; where a ' +
  'detail is unknown, use "TBD / needs clarification". Priority is one of High/Medium/Low.';
export const buildCasesPrompt = (n) => [
  `Derive 5-12 test cases for Jira issue ${n.key} (${n.issueType}).`,
  `TestCase_ID format: ${n.key}-TC-001, ${n.key}-TC-002, ...`,
  `Cover positive, negative, and boundary scenarios where applicable.`,
  ``,
  `Summary: ${n.summary || '(empty)'}`,
  `Description:\n${n.description || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps:\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `"Test Steps" should be a numbered, newline-separated string. Return ONLY {"rows":[...]}.`,
].join('\n');

// --- Traceability Matrix (JSON rows) ---
export const TRACE_SYSTEM =
  'You are a QA lead building a requirements traceability matrix. Return ONLY JSON of the form ' +
  '{"rows": [ ... ]}. Each row MUST have exactly these keys: "Requirement/AC ID", "Requirement", ' +
  '"Test Case ID(s)", "Test Scenario", "Coverage Status". Never invent requirements; if no ' +
  'acceptance criteria exist, create one row per gap with Coverage Status "Not Covered - TBD". ' +
  'Coverage Status is one of Covered / Partially Covered / Not Covered.';
export const buildTraceabilityPrompt = (n) => [
  `Build a traceability matrix for Jira issue ${n.key} (${n.issueType}).`,
  `One row per acceptance criterion (AC ID format: ${n.key}-AC-01, ...). Map each to the Test Case`,
  `ID(s) that would verify it (TC ID format: ${n.key}-TC-001, ...; you define them self-contained).`,
  ``,
  `Summary: ${n.summary || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps:\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `Return ONLY {"rows":[...]}.`,
].join('\n');
```

- [ ] **Step 4: Run, verify PASS** — `node --test server/prompts.test.js` → 4 pass.

- [ ] **Step 5: Commit**
```
git add JIRA_Automation_Vibe_Coding/server/prompts.js JIRA_Automation_Vibe_Coding/server/prompts.test.js
git commit -m "feat(multidoc): prompts module mirroring prompt.md"
```

---

## Task 4: GROQ extract + markdown generators (plan, strategy)

**Files:** Create `server/groq.js`, `server/groq.test.js`.

- [ ] **Step 1: Write failing test `server/groq.test.js`**
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtract, parseCases, parseTraceability } from './groq.js';

test('parseExtract normalizes fields + defaults arrays', () => {
  const n = parseExtract(JSON.stringify({ summary: 'x', description: 'y' }), 'KAN-9');
  assert.equal(n.key, 'KAN-9');
  assert.deepEqual(n.acceptanceCriteria, []);
  assert.deepEqual(n.gaps, []);
});

test('parseExtract throws on malformed JSON', () => {
  assert.throws(() => parseExtract('nope', 'KAN-1'));
});

test('parseCases returns columns + normalized rows (missing keys -> "")', () => {
  const out = parseCases(JSON.stringify({ rows: [{ TestCase_ID: 'KAN-5-TC-001', Title: 'Login OK' }] }), 'KAN-5');
  assert.deepEqual(out.columns, ['TestCase_ID','Title','Module','Pre-Condition','Test Steps','Expected Result','Priority']);
  assert.equal(out.rows[0].TestCase_ID, 'KAN-5-TC-001');
  assert.equal(out.rows[0].Priority, '');
});

test('parseTraceability returns columns + rows', () => {
  const out = parseTraceability(JSON.stringify({ rows: [{ 'Requirement/AC ID': 'KAN-5-AC-01', 'Requirement': 'login' }] }), 'KAN-5');
  assert.equal(out.columns[0], 'Requirement/AC ID');
  assert.equal(out.rows[0]['Requirement/AC ID'], 'KAN-5-AC-01');
  assert.equal(out.rows[0]['Coverage Status'], '');
});
```

- [ ] **Step 2: Run, verify FAIL** — `node --test server/groq.test.js` → module not found.

- [ ] **Step 3: Implement `server/groq.js`**
```js
// Two-stage GROQ flow + four document generators. Native fetch, no SDK.
import {
  EXTRACT_SYSTEM, buildExtractUser,
  PLAN_SYSTEM, buildPlanPrompt, STRATEGY_SYSTEM, buildStrategyPrompt,
  CASES_SYSTEM, buildCasesPrompt, CASES_COLUMNS,
  TRACE_SYSTEM, buildTraceabilityPrompt, TRACE_COLUMNS,
} from './prompts.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

async function groqChat(cfg, messages, jsonMode) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.groqKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.groqModel, messages, temperature: 0.2,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) { const e = new Error(`GROQ error ${res.status}: ${(await res.text()).slice(0, 300)}`); e.status = 502; throw e; }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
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
```

- [ ] **Step 4: Run, verify PASS** — `node --test server/groq.test.js` → 4 pass. Also run full `npm test` → all server tests pass.

- [ ] **Step 5: Commit**
```
git add JIRA_Automation_Vibe_Coding/server/groq.js JIRA_Automation_Vibe_Coding/server/groq.test.js
git commit -m "feat(multidoc): GROQ extract + 4 document generators"
```

---

## Task 5: Express server wiring (`/api/extract`, `/api/generate`)

**Files:** Create `server/index.js`.

- [ ] **Step 1: Implement `server/index.js`**
```js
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
```

- [ ] **Step 2: Verify syntax** — `node --check server/index.js` → exit 0.

- [ ] **Step 3: Boot smoke (no hang)** — start hidden, hit health, stop:
```powershell
$p = Start-Process node -ArgumentList "server/index.js" -PassThru -WorkingDirectory "d:\Automation\JIRA_Automation_Vibe_Coding" -WindowStyle Hidden
try { Start-Sleep 2; Invoke-RestMethod http://localhost:8787/api/health } finally { Stop-Process -Id $p.Id -Force }
```
Expected: `ok = True`; process stopped.

- [ ] **Step 4: Commit**
```
git add JIRA_Automation_Vibe_Coding/server/index.js
git commit -m "feat(multidoc): express routes /api/extract and /api/generate"
```

---

## Task 6: Link verification (live KAN-5, all 4 docs)

**Files:** Modify `progress.md`, `findings.md`.

- [ ] **Step 1: Start server (background)** — Run from `d:\Automation\JIRA_Automation_Vibe_Coding`: `node server/index.js`.

- [ ] **Step 2: Extract KAN-5**
```powershell
$ex = Invoke-RestMethod -Uri http://localhost:8787/api/extract -Method Post -ContentType 'application/json' -Body '{"issueKey":"KAN-5"}'
$ex.normalized | ConvertTo-Json -Depth 6
```
Expected: `normalized` with summary, acceptanceCriteria, gaps.

- [ ] **Step 3: Generate each docType** — for each of `plan`, `strategy`, `cases`, `traceability`:
```powershell
$body = @{ docType = 'plan'; normalized = $ex.normalized } | ConvertTo-Json -Depth 8
Invoke-RestMethod -Uri http://localhost:8787/api/generate -Method Post -ContentType 'application/json' -Body $body
```
Expected: `plan`/`strategy` → non-empty `markdown` with `## ` headings; `cases`/`traceability` → `rows` array with the right columns populated. Repeat with `docType='strategy'`, `'cases'`, `'traceability'`. Stop the server afterward (`Get-NetTCPConnection -LocalPort 8787 -State Listen | %{ Stop-Process -Id $_.OwningProcess -Force }`).

- [ ] **Step 4: Record results** — append outcomes (and any quirks) to `progress.md`; new constraints to `findings.md` and the relevant `architecture/*.md`.

- [ ] **Step 5: Commit**
```
git add JIRA_Automation_Vibe_Coding/progress.md JIRA_Automation_Vibe_Coding/findings.md
git commit -m "test(multidoc): live link verification against KAN-5 (all 4 docs)"
```

---

## Task 7: Frontend scaffold + theme

**Files:** Create `web/package.json`, `web/vite.config.js`, `web/index.html`, `web/src/main.jsx`, `web/src/api.js`, `web/src/theme.js`.

- [ ] **Step 1: `web/package.json`**
```json
{
  "name": "jira-multidoc-web",
  "private": true,
  "type": "module",
  "scripts": { "dev": "vite", "build": "vite build", "preview": "vite preview", "test": "node --test \"src/**/*.test.js\"" },
  "dependencies": { "react": "^18.3.1", "react-dom": "^18.3.1", "marked": "^12.0.2", "dompurify": "^3.1.6", "docx": "^8.5.0", "xlsx": "^0.18.5" },
  "devDependencies": { "@vitejs/plugin-react": "^4.3.1", "vite": "^5.4.0" }
}
```

- [ ] **Step 2: Install** — `npm install --prefix web`. Expected: `web/node_modules/` created.

- [ ] **Step 3: `web/vite.config.js`**
```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': 'http://localhost:8787' } } });
```

- [ ] **Step 4: `web/index.html`**
```html
<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JIRA Multi-Doc Generator</title></head>
  <body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body>
</html>
```

- [ ] **Step 5: `web/src/main.jsx`**
```jsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
```

- [ ] **Step 6: `web/src/theme.js`** (the four doc definitions + dark palette)
```js
export const COLORS = { bg: '#0f172a', card: '#1e293b', text: '#e2e8f0', sub: '#94a3b8', border: '#334155' };
export const DOCS = [
  { key: 'plan',         title: 'Test Plan',           accent: '#3b82f6', kind: 'markdown', ext: 'docx', file: 'TestPlan' },
  { key: 'strategy',     title: 'Test Strategy',       accent: '#8b5cf6', kind: 'markdown', ext: 'docx', file: 'TestStrategy' },
  { key: 'cases',        title: 'Test Cases',          accent: '#10b981', kind: 'table',    ext: 'xlsx', file: 'TestCases' },
  { key: 'traceability', title: 'Traceability Matrix', accent: '#f59e0b', kind: 'table',    ext: 'xlsx', file: 'TraceabilityMatrix' },
];
```

- [ ] **Step 7: `web/src/api.js`**
```js
async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
export const extractIssue = (issueKey, settings) => post('/api/extract', { issueKey, settings });
export const generateDoc = (docType, normalized, settings) => post('/api/generate', { docType, normalized, settings });
```

- [ ] **Step 8: Commit**
```
git add JIRA_Automation_Vibe_Coding/web/package.json JIRA_Automation_Vibe_Coding/web/vite.config.js JIRA_Automation_Vibe_Coding/web/index.html JIRA_Automation_Vibe_Coding/web/src/main.jsx JIRA_Automation_Vibe_Coding/web/src/api.js JIRA_Automation_Vibe_Coding/web/src/theme.js
git commit -m "feat(web): scaffold, dark theme config, api client"
```

---

## Task 8: Exporters (xlsx + docx) with unit tests

**Files:** Create `web/src/exporters/xlsxExport.js`, `web/src/exporters/docxExport.js`, `web/src/exporters/exporters.test.js`.

- [ ] **Step 1: Write failing test `web/src/exporters/exporters.test.js`**
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowsToAoa } from './xlsxExport.js';
import { markdownToDocxChildren } from './docxExport.js';

test('rowsToAoa puts columns first then row values in column order', () => {
  const cols = ['A', 'B'];
  const rows = [{ A: '1', B: '2' }, { A: '3' }];
  assert.deepEqual(rowsToAoa(cols, rows), [['A', 'B'], ['1', '2'], ['3', '']]);
});

test('markdownToDocxChildren returns docx elements for headings/paragraphs/lists', () => {
  const children = markdownToDocxChildren('## Overview\n\nHello **world**\n\n- one\n- two');
  assert.ok(Array.isArray(children));
  assert.ok(children.length >= 4); // heading + paragraph + 2 bullets
});

test('markdownToDocxChildren never returns empty', () => {
  assert.ok(markdownToDocxChildren('').length >= 1);
});
```

- [ ] **Step 2: Run, verify FAIL** — `node --test "web/src/exporters/exporters.test.js"` (from project root) → module not found. (Requires `web` deps installed from Task 7.)

- [ ] **Step 3: Implement `web/src/exporters/xlsxExport.js`**
```js
import * as XLSX from 'xlsx';

// Pure: build a 2D array (header row + data rows) in column order.
export function rowsToAoa(columns, rows) {
  return [columns, ...(rows || []).map((r) => columns.map((c) => (r?.[c] ?? '')))];
}

export function downloadXlsx(columns, rows, sheetName, filename) {
  const ws = XLSX.utils.aoa_to_sheet(rowsToAoa(columns, rows));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31)); // Excel sheet-name limit
  XLSX.writeFile(wb, filename);
}
```

- [ ] **Step 4: Implement `web/src/exporters/docxExport.js`**
```js
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType } from 'docx';
import { marked } from 'marked';

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

function inlineRuns(text) {
  const runs = [];
  for (const part of String(text ?? '').split(/(\*\*[^*]+\*\*)/g)) {
    if (!part) continue;
    const m = part.match(/^\*\*([^*]+)\*\*$/);
    runs.push(m ? new TextRun({ text: m[1], bold: true }) : new TextRun(part));
  }
  return runs.length ? runs : [new TextRun('')];
}

function tableToDocx(token) {
  const head = new TableRow({ children: token.header.map((c) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: c.text, bold: true })] })] })) });
  const body = token.rows.map((row) => new TableRow({ children: row.map((c) => new TableCell({ children: [new Paragraph({ children: inlineRuns(c.text) })] })) }));
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [head, ...body] });
}

// Pure: Markdown string -> array of docx children (headings, paragraphs, bullet lists, tables).
export function markdownToDocxChildren(markdown) {
  const children = [];
  for (const t of marked.lexer(markdown || '')) {
    if (t.type === 'heading') children.push(new Paragraph({ heading: HEADINGS[Math.min(t.depth, 6) - 1], children: [new TextRun({ text: t.text, bold: true })] }));
    else if (t.type === 'paragraph') children.push(new Paragraph({ children: inlineRuns(t.text) }));
    else if (t.type === 'list') for (const it of t.items) children.push(new Paragraph({ bullet: { level: 0 }, children: inlineRuns(it.text) }));
    else if (t.type === 'table') children.push(tableToDocx(t));
    else if (t.type !== 'space' && t.text) children.push(new Paragraph({ children: inlineRuns(t.text) }));
  }
  return children.length ? children : [new Paragraph('')];
}

export async function downloadDocx(markdown, filename) {
  const doc = new Document({ sections: [{ children: markdownToDocxChildren(markdown) }] });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 5: Run, verify PASS** — `node --test "web/src/exporters/exporters.test.js"` → 3 pass.

- [ ] **Step 6: Commit**
```
git add JIRA_Automation_Vibe_Coding/web/src/exporters/xlsxExport.js JIRA_Automation_Vibe_Coding/web/src/exporters/docxExport.js JIRA_Automation_Vibe_Coding/web/src/exporters/exporters.test.js
git commit -m "feat(web): client-side docx + xlsx exporters with unit tests"
```

---

## Task 9: UI — Settings, DocFrame, App (dark 2×2) + downloads

**Files:** Create `web/src/Settings.jsx`, `web/src/DocFrame.jsx`, `web/src/App.jsx`.

- [ ] **Step 1: `web/src/Settings.jsx`**
```jsx
import { COLORS } from './theme.js';

export default function Settings({ settings, onChange }) {
  const set = (k) => (e) => onChange({ ...settings, [k]: e.target.value });
  const fields = [['jiraBaseUrl', 'Jira Base URL'], ['jiraEmail', 'Jira Email'], ['jiraToken', 'Jira API Token'], ['groqKey', 'GROQ API Key']];
  return (
    <details style={{ marginBottom: 16, color: COLORS.sub }}>
      <summary style={{ cursor: 'pointer' }}>Settings (leave blank to use server .env)</summary>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
        {fields.map(([k, label]) => (
          <label key={k} style={{ display: 'grid', gap: 2 }}>
            <span style={{ fontSize: 12 }}>{label}</span>
            <input type={k.includes('Token') || k.includes('Key') ? 'password' : 'text'} value={settings[k] || ''} onChange={set(k)} placeholder="(from .env)"
              style={{ padding: 8, background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
          </label>
        ))}
      </div>
    </details>
  );
}
```

- [ ] **Step 2: `web/src/DocFrame.jsx`** (one card; renders markdown or table; Generate + Download)
```jsx
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { COLORS } from './theme.js';
import { downloadDocx } from './exporters/docxExport.js';
import { downloadXlsx } from './exporters/xlsxExport.js';

function Table({ columns, rows }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, color: COLORS.text }}>
      <thead><tr>{columns.map((c) => <th key={c} style={{ border: `1px solid ${COLORS.border}`, padding: 6, textAlign: 'left', background: COLORS.bg }}>{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c} style={{ border: `1px solid ${COLORS.border}`, padding: 6, whiteSpace: 'pre-wrap' }}>{r[c]}</td>)}</tr>)}</tbody>
    </table>
  );
}

export default function DocFrame({ doc, issueKey, state, onGenerate }) {
  const { content, loading, error } = state;
  const ready = !!content;
  const download = () => {
    const base = `${doc.file}_${issueKey || 'ISSUE'}`;
    if (doc.kind === 'markdown') downloadDocx(content.markdown, `${base}.docx`);
    else downloadXlsx(content.columns, content.rows, doc.title, `${base}.xlsx`);
  };
  const btn = (bg, label, onClick, disabled) => (
    <button onClick={onClick} disabled={disabled}
      style={{ background: disabled ? COLORS.border : bg, color: '#fff', border: 'none', padding: '8px 14px', borderRadius: 8, cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 600 }}>{label}</button>
  );
  return (
    <section style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 12, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: doc.accent, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ color: '#fff' }}>{doc.title}</strong>
        <span style={{ color: '#fff', opacity: 0.85, fontSize: 12 }}>.{doc.ext}</span>
      </header>
      <div style={{ padding: 12, display: 'flex', gap: 8 }}>
        {btn(doc.accent, loading ? 'Generating…' : 'Generate', () => onGenerate(doc.key), loading)}
        {btn('#475569', `Download .${doc.ext}`, download, !ready)}
      </div>
      <div style={{ padding: 12, paddingTop: 0, overflow: 'auto', maxHeight: 360, flex: 1 }}>
        {error && <p style={{ color: '#f87171' }}>⚠ {error}</p>}
        {!content && !loading && !error && <p style={{ color: COLORS.sub }}>Click Generate to create this document for {issueKey || 'the issue'}.</p>}
        {content && doc.kind === 'markdown' && <article style={{ color: COLORS.text }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(content.markdown)) }} />}
        {content && doc.kind === 'table' && <Table columns={content.columns} rows={content.rows} />}
      </div>
    </section>
  );
}
```

- [ ] **Step 3: `web/src/App.jsx`** (shared state, fetch-once extract, Generate All)
```jsx
import { useState } from 'react';
import { COLORS, DOCS } from './theme.js';
import Settings from './Settings.jsx';
import DocFrame from './DocFrame.jsx';
import { extractIssue, generateDoc } from './api.js';

const empty = () => Object.fromEntries(DOCS.map((d) => [d.key, { content: null, loading: false, error: '' }]));

export default function App() {
  const [issueKey, setIssueKey] = useState('KAN-5');
  const [settings, setSettings] = useState({});
  const [normalized, setNormalized] = useState(null);
  const [normKey, setNormKey] = useState('');
  const [frames, setFrames] = useState(empty());

  const setFrame = (k, patch) => setFrames((f) => ({ ...f, [k]: { ...f[k], ...patch } }));

  async function ensureExtracted(key) {
    if (normalized && normKey === key) return normalized;
    const { normalized: n } = await extractIssue(key, settings);
    setNormalized(n); setNormKey(key);
    return n;
  }

  async function generate(docKey) {
    const key = issueKey.trim();
    setFrame(docKey, { loading: true, error: '', content: null });
    try {
      const n = await ensureExtracted(key);
      const content = await generateDoc(docKey, n, settings);
      setFrame(docKey, { content, loading: false });
    } catch (e) { setFrame(docKey, { error: e.message, loading: false }); }
  }

  async function generateAll() { for (const d of DOCS) await generate(d.key); }

  return (
    <main style={{ minHeight: '100vh', background: COLORS.bg, color: COLORS.text, fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 4px' }}>🚀 JIRA Multi-Doc Generator</h1>
        <p style={{ color: COLORS.sub, marginTop: 0 }}>Fetch a Jira issue and generate Test Plan, Strategy, Cases & Traceability — then download.</p>
        <Settings settings={settings} onChange={setSettings} />
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <input value={issueKey} onChange={(e) => setIssueKey(e.target.value)} aria-label="Jira issue key" placeholder="KAN-5"
            style={{ flex: 1, padding: 10, background: COLORS.card, color: COLORS.text, border: `1px solid ${COLORS.border}`, borderRadius: 8 }} />
          <button onClick={generateAll} disabled={!issueKey.trim()}
            style={{ background: '#22d3ee', color: '#0f172a', border: 'none', padding: '10px 18px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Generate All</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {DOCS.map((d) => <DocFrame key={d.key} doc={d} issueKey={issueKey.trim()} state={frames[d.key]} onGenerate={generate} />)}
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Build-verify the whole frontend** — `npm run build --prefix web`. Expected: successful Vite build, `web/dist/` produced. (Do NOT run `npm run dev` — it hangs.)

- [ ] **Step 5: Commit**
```
git add JIRA_Automation_Vibe_Coding/web/src/Settings.jsx JIRA_Automation_Vibe_Coding/web/src/DocFrame.jsx JIRA_Automation_Vibe_Coding/web/src/App.jsx
git commit -m "feat(web): dark 2x2 UI (Settings, DocFrame, App) with downloads"
```

---

## Task 10: SOPs + README + finalize memory

**Files:** Create `architecture/jira-fetch.md`, `architecture/doc-generation.md`, `README.md`; modify `task_plan.md`, `progress.md`, `gemini.md`.

- [ ] **Step 1: `architecture/jira-fetch.md`** — SOP: endpoint, Basic auth, ADF→text rule, 400/401/404 mapping, fetch-once-then-reuse note.

- [ ] **Step 2: `architecture/doc-generation.md`** — SOP: extract → 4 generators; markdown vs JSON modes; the enforced `PLAN_SECTIONS`/`STRATEGY_SECTIONS`/`CASES_COLUMNS`/`TRACE_COLUMNS`; one-retry-on-malformed-JSON; "never invent → gaps/TBD"; client-side docx/xlsx mapping.

- [ ] **Step 3: `README.md`** — setup (`npm install`, `npm install --prefix web`), run (`npm start` + `npm run dev --prefix web`), note `.env`/`sys.env` are git-ignored and required, list the 4 docs + download formats, mention prompts live in `prompt.md`.

- [ ] **Step 4: Update memory** — tick boxes in `task_plan.md`; final entry in `progress.md`; dated line in `gemini.md` Maintenance Log.

- [ ] **Step 5: Commit**
```
git add JIRA_Automation_Vibe_Coding/architecture JIRA_Automation_Vibe_Coding/README.md JIRA_Automation_Vibe_Coding/task_plan.md JIRA_Automation_Vibe_Coding/progress.md JIRA_Automation_Vibe_Coding/gemini.md
git commit -m "docs(multidoc): SOPs, README, finalize BLAST memory"
```

---

## Self-Review notes
- **Spec coverage:** 4 generators (Tasks 4); extract fetch-once (Task 5 `/api/extract`, App `ensureExtracted`); markdown→docx + rows→xlsx downloads (Task 8); dark 2×2 color-coded UI + Generate All (Task 9); Settings overrides (Task 1/9); prompts in prompt.md + prompts.js (Task 3); schemas (gemini.md/Task 3-4); errors 400/502 + retry (Task 4/5); tests (Tasks 1-4, 8) + live E2E (Task 6) + build (Task 9). All spec sections mapped.
- **Type consistency:** `resolveConfig`, `fetchIssue`, `normalizeIssue`, `extractIssue`, `GENERATORS`, `parseCases/parseTraceability` (`{docType, columns, rows}`), `generatePlan/Strategy` (`{docType, markdown}`), `CASES_COLUMNS`/`TRACE_COLUMNS`, `extractIssue`/`generateDoc` (api), `rowsToAoa`, `markdownToDocxChildren`, `downloadDocx`/`downloadXlsx`, `DOCS` shape (`key,title,accent,kind,ext,file`) — used consistently across server, exporters, and UI.
- **Secrets:** `.env` and `sys.env` never appear in any `git add`.
```
