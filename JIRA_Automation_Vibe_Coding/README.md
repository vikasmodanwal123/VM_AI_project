# 🚀 JIRA Multi-Doc Generator

A lightweight local app that fetches a Jira issue (default **KAN-5**) and generates **four** QA
artifacts with GROQ (`openai/gpt-oss-120b`, free), each downloadable — shown in a modern dark 2×2 UI.

| Document | Output | Download |
|----------|--------|----------|
| Test Plan | Markdown (9 sections) | **.docx** |
| Test Strategy | Markdown (9 sections) | **.docx** |
| Test Cases | Table (7 columns) | **.xlsx** |
| Traceability Matrix | Table (5 columns) | **.xlsx** |

Built with the **B.L.A.S.T.** protocol and **A.N.T.** 3-layer architecture.

```
Browser (React + Vite, dark 2×2)  ──/api──▶  Express proxy (:8787)  ──▶  Jira REST + GROQ
   one fetch (extract) is reused by all four generators; downloads built client-side
```

## How it works
1. Enter a Jira issue key and click **Generate** on a frame (or **Generate All**).
2. The proxy fetches the issue once and GROQ normalizes it (recording anything missing in `gaps[]` —
   it never invents requirements).
3. Each generator produces its doc: plan/strategy as Markdown, cases/traceability as table rows.
4. **Download** builds a `.docx` (plan/strategy) or `.xlsx` (cases/traceability) in your browser.

## Prerequisites
- Node.js 18+ (tested on v24).
- A `.env` file in this folder (git-ignored — never commit it). Copy from `sys.env`:
```dotenv
GROQ_KEY="gsk_..."
JIRA_EMAIL="you@example.com"
JIRA_API_TOKEN="..."            # JIRA_TOKEN also accepted as a fallback
JIRA_URL="https://your-domain.atlassian.net"
# PORT=8787                     # optional, default 8787
```
Jira token: https://id.atlassian.com/manage-profile/security/api-tokens · GROQ key: https://console.groq.com/keys

## Setup
```bash
npm install                 # backend (express, dotenv)
npm install --prefix web    # frontend (react, vite, marked, dompurify, docx, xlsx)
```

## Run (two terminals)
```bash
npm start                   # proxy → http://localhost:8787
npm run dev --prefix web    # Vite prints a local URL, e.g. http://localhost:5173
```
Open the Vite URL, keep `KAN-5` (or enter any key), click **Generate** / **Generate All**, then download.

> **Settings** panel overrides Jira/GROQ credentials per session; blank = use `.env`. Tokens go only to
> your local proxy.

## Tests
```bash
npm test                       # server unit tests (node --test)
npm test --prefix web          # exporter unit tests
```

## Notes
- **Prompts** live in [`prompt.md`](prompt.md) (catalog) and `server/prompts.js` (runtime) — keep in sync.
- Secrets stay server-side; rendered Markdown is DOMPurify-sanitized.
- **GROQ free tier is 8000 tokens/min** — "Generate All" paces itself; `groqChat` auto-retries on 429.

## Project layout
```
gemini.md  prompt.md  task_plan.md  findings.md  progress.md   # constitution + memory
.env / sys.env (git-ignored, real secrets)  .gitignore
architecture/  jira-fetch.md  doc-generation.md                # Layer-1 SOPs
server/  config.js  jira.js  prompts.js  groq.js  index.js  *.test.js
web/  src/{main,App,Settings,DocFrame,api,theme}  src/exporters/{docxExport,xlsxExport}
docs/specs|plans/
```
