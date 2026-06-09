# 🚀 Jira Test Plan Generator

A lightweight local app that fetches a Jira issue (default **KAN-5**) and auto-generates a
**Standard QA Test Plan** — including sample test cases — using GROQ (`openai/gpt-oss-120b`, free).

Built with the **B.L.A.S.T.** protocol and the **A.N.T.** 3-layer architecture.

```
Browser (React + Vite)  ──/api──▶  Local proxy (Express :8787)  ──▶  Jira REST + GROQ
   issue key + settings              holds .env secrets, runs the         (your data)
   renders the plan                  2-stage extract → generate flow
```

## How it works
1. You enter a Jira issue key and click **Generate**.
2. The proxy fetches the issue from Jira and converts its ADF description to text.
3. **GROQ Extract** normalizes it to JSON and records anything missing in `gaps[]`
   (it never invents requirements).
4. **GROQ Generate** writes the Test Plan into a fixed 9-section structure with a
   Sample Test Cases table.
5. The plan renders in the browser with a **Copy Markdown** button; gaps show in an amber box.

## Prerequisites
- Node.js 18+ (tested on v24).
- A `.env` file in this folder (already git-ignored — never commit it):

```dotenv
GROQ_KEY="gsk_..."
JIRA_EMAIL="you@example.com"
JIRA_API_TOKEN="..."            # JIRA_TOKEN also accepted as a fallback
JIRA_URL="https://your-domain.atlassian.net"
# PORT=8787                     # optional, default 8787
```
Get a Jira API token at https://id.atlassian.com/manage-profile/security/api-tokens and a
free GROQ key at https://console.groq.com/keys.

## Setup
```bash
npm install                 # backend deps (express, dotenv)
npm install --prefix web    # frontend deps (react, vite, marked, dompurify)
```

## Run (two terminals)
```bash
# Terminal A — the proxy (holds your secrets)
npm start                   # → BLAST proxy listening on http://localhost:8787

# Terminal B — the web UI
npm run dev --prefix web    # → Vite prints a local URL, e.g. http://localhost:5173
```
Open the Vite URL, keep `KAN-5` (or enter any key), click **Generate Test Plan**.

> The **Settings** panel lets you override Jira/GROQ credentials per-session; leave fields blank
> to use the server's `.env`. Tokens entered there are sent only to your local proxy.

## Tests
```bash
npm test                    # node --test over server/ (unit tests)
```

## Project layout
```
gemini.md            # Constitution: data schemas + behavioral rules (LAW)
task_plan.md         # Phase checklist        findings.md / progress.md  # memory
architecture/        # Layer 1 SOPs (jira-fetch.md, plan-generation.md)
server/              # Layer 3: config.js, jira.js, groq.js, index.js
web/                 # Vite + React frontend (src/App, Settings, PlanView, api)
docs/specs|plans/    # Design spec + implementation plan
```

## Notes
- Secrets stay server-side; the browser never receives your tokens.
- Rendered Markdown is sanitized with DOMPurify before display.
- A project is "complete" per BLAST when the payload reaches its destination — here, the
  rendered Test Plan in the browser (with copy-to-clipboard).
