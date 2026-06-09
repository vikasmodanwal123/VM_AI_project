# Jira Test Plan Generator — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a lightweight web app that fetches a Jira issue (default `KAN-5`) and uses GROQ to auto-generate a Standard QA Test Plan, displayed in the browser.

**Architecture:** Vite + React frontend → local Node/Express proxy (port 8787) that holds all secrets and performs a two-stage GROQ flow (Extract raw issue → normalized JSON with `gaps[]`, then Generate → Test Plan Markdown with a code-enforced section order). Jira description (ADF) is converted to text server-side.

**Tech Stack:** Node 18+ (ESM, native `fetch`), Express, dotenv, `node:test` (built-in test runner), Vite, React (plain JS).

**Conventions:** All paths relative to `d:\Automation\BLAST\`. Shell is PowerShell. ESM modules (`"type": "module"`). Commit after each task (only the listed files; never `.env`).

---

## File Structure

```
BLAST/
├── package.json              # root: server deps + scripts
├── server/
│   ├── index.js              # Express app: routes, wiring
│   ├── config.js             # loads .env + settings overrides
│   ├── jira.js               # Jira REST client + ADF→text
│   ├── groq.js               # two-stage GROQ calls + section skeleton
│   └── *.test.js             # node:test unit tests
├── architecture/
│   ├── jira-fetch.md         # SOP
│   └── plan-generation.md    # SOP
└── web/                      # Vite + React app (own package.json)
    ├── package.json
    ├── vite.config.js        # dev proxy /api -> :8787
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── Settings.jsx
        ├── PlanView.jsx
        └── api.js
```

---

## Task 1: Server scaffold + config

**Files:**
- Create: `package.json`
- Create: `server/config.js`
- Test: `server/config.test.js`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "blast-jira-testplan",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node server/index.js",
    "test": "node --test server/"
  },
  "dependencies": {
    "express": "^4.19.2",
    "dotenv": "^16.4.5"
  }
}
```

- [ ] **Step 2: Install deps**

Run: `npm install`
Expected: `node_modules/` created, no errors.

- [ ] **Step 3: Write failing test for config**

`server/config.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from './config.js';

test('resolveConfig uses env defaults', () => {
  const env = {
    JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok',
    JIRA_URL: 'https://x.atlassian.net/', GROQ_KEY: 'gsk_x'
  };
  const cfg = resolveConfig(env, {});
  assert.equal(cfg.jiraEmail, 'a@b.com');
  assert.equal(cfg.jiraBaseUrl, 'https://x.atlassian.net'); // trailing slash trimmed
  assert.equal(cfg.groqModel, 'openai/gpt-oss-120b');
});

test('resolveConfig lets UI overrides win', () => {
  const env = { JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok', JIRA_URL: 'https://x.atlassian.net', GROQ_KEY: 'k' };
  const cfg = resolveConfig(env, { jiraEmail: 'c@d.com' });
  assert.equal(cfg.jiraEmail, 'c@d.com');
});
```

- [ ] **Step 4: Run test, verify it fails**

Run: `node --test server/config.test.js`
Expected: FAIL — `resolveConfig` not exported / module not found.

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

- [ ] **Step 6: Run test, verify it passes**

Run: `node --test server/config.test.js`
Expected: PASS (2 tests).

- [ ] **Step 7: Commit**

```powershell
git add BLAST/package.json BLAST/server/config.js BLAST/server/config.test.js
git commit -m "feat(server): scaffold + config resolution"
```

---

## Task 2: Jira client + ADF→text

**Files:**
- Create: `server/jira.js`
- Test: `server/jira.test.js`

- [ ] **Step 1: Write failing test for ADF→text**

`server/jira.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, normalizeIssue } from './jira.js';

test('adfToText flattens paragraphs and bullet lists', () => {
  const adf = {
    type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Login feature.' }] },
      { type: 'bulletList', content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Valid creds' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Invalid creds' }] }] }
      ] }
    ]
  };
  const text = adfToText(adf);
  assert.match(text, /Login feature\./);
  assert.match(text, /- Valid creds/);
  assert.match(text, /- Invalid creds/);
});

test('adfToText handles null/plain string', () => {
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('plain'), 'plain');
});

test('normalizeIssue trims raw Jira fields', () => {
  const raw = { key: 'KAN-5', fields: {
    summary: 'Login', description: { type: 'doc', content: [] },
    issuetype: { name: 'Story' }, status: { name: 'To Do' } } };
  const n = normalizeIssue(raw);
  assert.equal(n.key, 'KAN-5');
  assert.equal(n.summary, 'Login');
  assert.equal(n.issueType, 'Story');
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `node --test server/jira.test.js`
Expected: FAIL — module not found.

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
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
  });
  if (res.status === 401) { const e = new Error('Jira auth failed — check Jira email / API token.'); e.status = 401; throw e; }
  if (res.status === 404) { const e = new Error(`Issue ${issueKey} not found.`); e.status = 404; throw e; }
  if (!res.ok) { const e = new Error(`Jira error ${res.status}`); e.status = res.status; throw e; }
  return normalizeIssue(await res.json());
}
```

- [ ] **Step 4: Run test, verify it passes**

Run: `node --test server/jira.test.js`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```powershell
git add BLAST/server/jira.js BLAST/server/jira.test.js
git commit -m "feat(server): Jira REST client + ADF-to-text"
```

---

## Task 3: GROQ Extract (raw issue → normalized JSON + gaps)

**Files:**
- Create: `server/groq.js`
- Test: `server/groq.test.js`

- [ ] **Step 1: Write failing test for `parseExtract` (pure parser, no network)**

`server/groq.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtract, PLAN_SECTIONS } from './groq.js';

test('parseExtract returns normalized fields and gaps array', () => {
  const json = JSON.stringify({
    summary: 'Login', description: 'desc',
    acceptanceCriteria: ['User can log in'], gaps: ['No error-state defined']
  });
  const n = parseExtract(json, 'KAN-5');
  assert.equal(n.key, 'KAN-5');
  assert.deepEqual(n.acceptanceCriteria, ['User can log in']);
  assert.deepEqual(n.gaps, ['No error-state defined']);
});

test('parseExtract defaults missing arrays to []', () => {
  const n = parseExtract(JSON.stringify({ summary: 'x', description: 'y' }), 'KAN-9');
  assert.deepEqual(n.acceptanceCriteria, []);
  assert.deepEqual(n.gaps, []);
});

test('parseExtract throws on malformed JSON', () => {
  assert.throws(() => parseExtract('not json', 'KAN-1'));
});

test('PLAN_SECTIONS is the enforced order from the constitution', () => {
  assert.equal(PLAN_SECTIONS[0], 'Overview');
  assert.equal(PLAN_SECTIONS[PLAN_SECTIONS.length - 1], 'Open Questions / TBD');
  assert.ok(PLAN_SECTIONS.includes('Sample Test Cases'));
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `node --test server/groq.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `server/groq.js` (Extract half)**

```js
// Two-stage GROQ flow. Stage 1 (Extract): raw issue -> normalized JSON with gaps[].
// Stage 2 (Generate): normalized JSON -> Test Plan markdown (added in Task 4).
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

export const PLAN_SECTIONS = [
  'Overview',
  'Scope (In Scope / Out of Scope)',
  'Test Objectives',
  'Test Strategy',
  'Test Scenarios',
  'Sample Test Cases',
  'Entry & Exit Criteria',
  'Risks & Mitigations',
  'Open Questions / TBD',
];

async function groqChat(cfg, messages, jsonMode) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.groqKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.groqModel,
      messages,
      temperature: 0.2,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) {
    const e = new Error(`GROQ error ${res.status}: ${await res.text()}`); e.status = 502; throw e;
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

export function parseExtract(content, issueKey) {
  const obj = JSON.parse(content); // throws on malformed -> caller retries
  return {
    key: issueKey,
    summary: obj.summary || '',
    description: obj.description || '',
    acceptanceCriteria: Array.isArray(obj.acceptanceCriteria) ? obj.acceptanceCriteria : [],
    issueType: obj.issueType || 'Unknown',
    gaps: Array.isArray(obj.gaps) ? obj.gaps : [],
  };
}

const EXTRACT_SYSTEM =
  'You are a QA analyst. Extract structured data from a Jira issue. ' +
  'Return ONLY JSON: {summary, description, acceptanceCriteria[], issueType, gaps[]}. ' +
  'CRITICAL: never invent details. If acceptance criteria, scope, or requirements are ' +
  'missing or unclear, list them in gaps[] instead of guessing.';

export async function extractIssue(cfg, issue) {
  const user = `Jira issue ${issue.key} (type: ${issue.issueType}, status: ${issue.status}).\n` +
    `Summary: ${issue.summary}\n\nDescription:\n${issue.description || '(empty)'}`;
  const messages = [
    { role: 'system', content: EXTRACT_SYSTEM },
    { role: 'user', content: user },
  ];
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {     // one retry on malformed JSON
    const content = await groqChat(cfg, messages, true);
    try { return parseExtract(content, issue.key); }
    catch (e) { lastErr = e; }
  }
  const e = new Error('GROQ Extract returned malformed JSON twice.'); e.status = 502; e.cause = lastErr; throw e;
}
```

- [ ] **Step 4: Run test, verify it passes**

Run: `node --test server/groq.test.js`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```powershell
git add BLAST/server/groq.js BLAST/server/groq.test.js
git commit -m "feat(server): GROQ Extract stage with gaps detection"
```

---

## Task 4: GROQ Generate (normalized JSON → Test Plan markdown)

**Files:**
- Modify: `server/groq.js` (append Generate stage)
- Modify: `server/groq.test.js` (add prompt-builder test)

- [ ] **Step 1: Add failing test for `buildGeneratePrompt`**

Append to `server/groq.test.js`:
```js
import { buildGeneratePrompt } from './groq.js';

test('buildGeneratePrompt lists every enforced section and feeds gaps', () => {
  const prompt = buildGeneratePrompt({
    key: 'KAN-5', summary: 'Login', description: 'd',
    acceptanceCriteria: ['AC1'], issueType: 'Story', gaps: ['No perf target']
  });
  for (const s of PLAN_SECTIONS) assert.ok(prompt.includes(s), `missing section: ${s}`);
  assert.ok(prompt.includes('No perf target'));
  assert.ok(prompt.includes('ID | Title | Steps | Expected Result'));
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `node --test server/groq.test.js`
Expected: FAIL — `buildGeneratePrompt` not exported.

- [ ] **Step 3: Append Generate stage to `server/groq.js`**

```js
export function buildGeneratePrompt(n) {
  const sections = PLAN_SECTIONS.map((s, i) => `${i + 1}. ## ${s}`).join('\n');
  const gaps = n.gaps.length ? n.gaps.map((g) => `- ${g}`).join('\n') : '- (none reported)';
  const ac = n.acceptanceCriteria.length ? n.acceptanceCriteria.map((a) => `- ${a}`).join('\n') : '- (none provided)';
  return [
    `Write a Standard QA Test Plan in Markdown for Jira issue ${n.key} (${n.issueType}).`,
    `Use EXACTLY these top-level sections, in this order:`,
    sections,
    ``,
    `Issue summary: ${n.summary}`,
    `Description:\n${n.description || '(empty)'}`,
    `Acceptance criteria:\n${ac}`,
    `Known gaps (put these verbatim under "Open Questions / TBD"; do NOT invent answers):\n${gaps}`,
    ``,
    `"Sample Test Cases" MUST be a Markdown table with columns: ID | Title | Steps | Expected Result (3-6 rows).`,
    `Where information is missing, write "TBD / needs clarification" rather than inventing it.`,
  ].join('\n');
}

const GENERATE_SYSTEM =
  'You are a senior QA lead writing a professional, deterministic test plan. ' +
  'Follow the requested section order exactly. Never invent requirements.';

export async function generatePlan(cfg, normalized) {
  const messages = [
    { role: 'system', content: GENERATE_SYSTEM },
    { role: 'user', content: buildGeneratePrompt(normalized) },
  ];
  return groqChat(cfg, messages, false);
}
```

- [ ] **Step 4: Run test, verify it passes**

Run: `node --test server/groq.test.js`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```powershell
git add BLAST/server/groq.js BLAST/server/groq.test.js
git commit -m "feat(server): GROQ Generate stage with enforced section order"
```

---

## Task 5: Express server wiring

**Files:**
- Create: `server/index.js`

- [ ] **Step 1: Implement `server/index.js`**

```js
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
    const issue = await fetchIssue(cfg, issueKey);          // 1. fetch
    const normalized = await extractIssue(cfg, issue);      // 2. extract (+gaps)
    const testPlanMarkdown = await generatePlan(cfg, normalized); // 3. generate
    res.json({ issue, normalized, testPlanMarkdown });      // 4. respond
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => console.log(`BLAST proxy listening on http://localhost:${PORT}`));
```

- [ ] **Step 2: Start server (manual smoke)**

Run: `npm start`
Expected: console prints `BLAST proxy listening on http://localhost:8787`. Stop with Ctrl+C.

- [ ] **Step 3: Commit**

```powershell
git add BLAST/server/index.js
git commit -m "feat(server): express routes wiring fetch->extract->generate"
```

---

## Task 6: Link verification (BLAST Phase 2 — live handshake)

**Files:**
- Modify: `progress.md`, `findings.md` (record results)

- [ ] **Step 1: Start the server**

Run (separate terminal): `npm start`

- [ ] **Step 2: Hit health endpoint**

Run: `Invoke-RestMethod http://localhost:8787/api/health`
Expected: `ok : True`

- [ ] **Step 3: Live end-to-end against KAN-5**

Run:
```powershell
Invoke-RestMethod -Uri http://localhost:8787/api/generate -Method Post -ContentType 'application/json' -Body '{"issueKey":"KAN-5"}' | ConvertTo-Json -Depth 5
```
Expected: JSON with `issue`, `normalized` (incl. `gaps`), and a non-empty `testPlanMarkdown` containing `## Overview` and `## Sample Test Cases`.

- [ ] **Step 4: Record results**

Append outcome (and any Jira/GROQ quirks discovered) to `progress.md`; if a new constraint emerged, add it to `findings.md` and the relevant `architecture/*.md` (self-annealing).

- [ ] **Step 5: Commit**

```powershell
git add BLAST/progress.md BLAST/findings.md
git commit -m "test: link verification against live KAN-5"
```

---

## Task 7: Frontend scaffold (Vite + React)

**Files:**
- Create: `web/package.json`, `web/vite.config.js`, `web/index.html`, `web/src/main.jsx`, `web/src/api.js`

- [ ] **Step 1: Create `web/package.json`**

```json
{
  "name": "blast-web",
  "private": true,
  "type": "module",
  "scripts": { "dev": "vite", "build": "vite build", "preview": "vite preview" },
  "dependencies": { "react": "^18.3.1", "react-dom": "^18.3.1", "marked": "^12.0.2" },
  "devDependencies": { "@vitejs/plugin-react": "^4.3.1", "vite": "^5.4.0" }
}
```

- [ ] **Step 2: Install**

Run: `npm install --prefix web`
Expected: `web/node_modules/` created.

- [ ] **Step 3: Create `web/vite.config.js`** (dev proxy to the Express server)

```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
```

- [ ] **Step 4: Create `web/index.html`**

```html
<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Jira Test Plan Generator</title></head>
  <body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body>
</html>
```

- [ ] **Step 5: Create `web/src/main.jsx`**

```jsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
```

- [ ] **Step 6: Create `web/src/api.js`**

```js
export async function generatePlan(issueKey, settings) {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ issueKey, settings }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
```

- [ ] **Step 7: Commit**

```powershell
git add BLAST/web/package.json BLAST/web/vite.config.js BLAST/web/index.html BLAST/web/src/main.jsx BLAST/web/src/api.js
git commit -m "feat(web): Vite + React scaffold and api client"
```

---

## Task 8: UI components (App, Settings, PlanView)

**Files:**
- Create: `web/src/App.jsx`, `web/src/Settings.jsx`, `web/src/PlanView.jsx`

- [ ] **Step 1: Create `web/src/PlanView.jsx`** (renders markdown + copy)

```jsx
import { marked } from 'marked';

export default function PlanView({ result }) {
  if (!result) return null;
  const { normalized, testPlanMarkdown } = result;
  const copy = () => navigator.clipboard.writeText(testPlanMarkdown);
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Test Plan — {normalized.key}</h2>
        <button onClick={copy}>Copy Markdown</button>
      </div>
      {normalized.gaps?.length > 0 && (
        <div style={{ background: '#fff7e6', border: '1px solid #ffd591', padding: 10, borderRadius: 6 }}>
          <strong>⚠ Gaps (not invented):</strong>
          <ul>{normalized.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}
      <article dangerouslySetInnerHTML={{ __html: marked.parse(testPlanMarkdown) }} />
    </section>
  );
}
```

- [ ] **Step 2: Create `web/src/Settings.jsx`** (override fields; blank = use .env)

```jsx
export default function Settings({ settings, onChange }) {
  const set = (k) => (e) => onChange({ ...settings, [k]: e.target.value });
  const fields = [
    ['jiraBaseUrl', 'Jira Base URL'], ['jiraEmail', 'Jira Email'],
    ['jiraToken', 'Jira API Token'], ['groqKey', 'GROQ API Key'],
  ];
  return (
    <details style={{ marginBottom: 16 }}>
      <summary>Settings (leave blank to use server .env)</summary>
      <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
        {fields.map(([k, label]) => (
          <label key={k} style={{ display: 'grid', gap: 2 }}>
            <span style={{ fontSize: 12, color: '#555' }}>{label}</span>
            <input type={k.includes('Token') || k.includes('Key') ? 'password' : 'text'}
              value={settings[k] || ''} onChange={set(k)} placeholder="(from .env)" />
          </label>
        ))}
      </div>
    </details>
  );
}
```

- [ ] **Step 3: Create `web/src/App.jsx`**

```jsx
import { useState } from 'react';
import Settings from './Settings.jsx';
import PlanView from './PlanView.jsx';
import { generatePlan } from './api.js';

export default function App() {
  const [issueKey, setIssueKey] = useState('KAN-5');
  const [settings, setSettings] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true); setError(''); setResult(null);
    try { setResult(await generatePlan(issueKey.trim(), settings)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <main style={{ maxWidth: 820, margin: '40px auto', fontFamily: 'system-ui, sans-serif', padding: '0 16px' }}>
      <h1>🚀 Jira Test Plan Generator</h1>
      <Settings settings={settings} onChange={setSettings} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input value={issueKey} onChange={(e) => setIssueKey(e.target.value)}
          placeholder="KAN-5" style={{ flex: 1, padding: 8 }} />
        <button onClick={run} disabled={loading || !issueKey.trim()}>
          {loading ? 'Generating…' : 'Generate Test Plan'}
        </button>
      </div>
      {error && <p style={{ color: '#c00' }}>⚠ {error}</p>}
      <PlanView result={result} />
    </main>
  );
}
```

- [ ] **Step 4: Run the full app (manual verification)**

Run terminal A: `npm start` (server on 8787)
Run terminal B: `npm run dev --prefix web` (Vite, prints local URL e.g. http://localhost:5173)
Open the URL, keep `KAN-5`, click **Generate Test Plan**.
Expected: a rendered Test Plan with all sections, a Sample Test Cases table, and any gaps shown in the amber box. Copy button copies the markdown.

- [ ] **Step 5: Commit**

```powershell
git add BLAST/web/src/App.jsx BLAST/web/src/Settings.jsx BLAST/web/src/PlanView.jsx
git commit -m "feat(web): App, Settings and PlanView components"
```

---

## Task 9: SOPs + README + finalize (BLAST Stylize/Trigger)

**Files:**
- Create: `architecture/jira-fetch.md`, `architecture/plan-generation.md`, `README.md`
- Modify: `task_plan.md`, `progress.md`, `gemini.md` (maintenance log)

- [ ] **Step 1: Write `architecture/jira-fetch.md`** — SOP: endpoint, Basic auth, ADF→text rule, 401/404 handling.

- [ ] **Step 2: Write `architecture/plan-generation.md`** — SOP: two-stage flow, enforced `PLAN_SECTIONS`, "never invent → gaps" rule, one-retry-on-malformed-JSON.

- [ ] **Step 3: Write `README.md`** — setup: `npm install`, `npm install --prefix web`, run server + `npm run dev --prefix web`, note `.env` is required and git-ignored.

- [ ] **Step 4: Update memory files** — tick completed boxes in `task_plan.md`, log final run in `progress.md`, add a dated entry to the `gemini.md` Maintenance Log.

- [ ] **Step 5: Commit**

```powershell
git add BLAST/architecture BLAST/README.md BLAST/task_plan.md BLAST/progress.md BLAST/gemini.md
git commit -m "docs: SOPs, README, finalize BLAST memory"
```

---

## Self-Review notes

- **Spec coverage:** settings override (Task 1/8), Jira fetch + ADF (Task 2), two-stage extract→generate with gaps (Task 3/4), enforced section order incl. Sample Test Cases table (Task 4), display + copy (Task 8), error handling 400/401/404/502 (Task 2/3/5), tests (Task 1–4, 6). All spec sections mapped.
- **Type consistency:** `resolveConfig`, `fetchIssue`, `normalizeIssue`, `adfToText`, `parseExtract`, `extractIssue`, `buildGeneratePrompt`, `generatePlan`, `PLAN_SECTIONS`, and the `{issue, normalized, testPlanMarkdown}` contract are used identically across server and `api.js`/`PlanView`.
- **Secrets:** `.env` never appears in any `git add`. All credential reads happen server-side.
```
