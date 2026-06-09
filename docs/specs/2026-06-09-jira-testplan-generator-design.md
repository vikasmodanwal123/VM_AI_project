# Design Spec — Jira Test Plan Generator

**Date:** 2026-06-09
**Status:** Approved (blueprint)
**Protocol:** B.L.A.S.T. + A.N.T. 3-layer architecture

## 1. Summary

A lightweight web app that takes a Jira issue key (default `KAN-5`), fetches the issue
from Jira Cloud, and uses GROQ (`openai/gpt-oss-120b`, free) to auto-generate a Standard
QA Test Plan — including sample test cases — which is displayed in the app with a copy
button. Built with a Vite + React frontend talking to a local Node/Express proxy that
holds all secrets.

## 2. Goals / Non-goals

**Goals**
- One-click generation of a structured Test Plan from a Jira issue.
- Editable settings (Jira email, token, base URL, GROQ key) overriding `.env` defaults.
- Deterministic plan structure; explicit handling of missing info ("never invent").

**Non-goals (YAGNI)**
- Posting results back to Jira (display-in-app only for now).
- File export / .docx (display + copy only).
- Auth, multi-user, persistence/DB. Stateless local tool.

## 3. Architecture

```
Browser (React + Vite)                Local proxy (Node/Express :8787)        External
┌────────────────────────┐            ┌──────────────────────────────┐
│ Settings panel         │            │ POST /api/generate           │── Jira REST ──▶ atlassian.net
│ Jira ID input (KAN-5)  │  fetch     │   fetch → extract → generate │── GROQ ───────▶ gpt-oss-120b
│ Generate button        │ ─────────▶ │ GET  /api/health             │
│ Plan view + Copy       │ ◀───────── │ secrets stay in .env         │
└────────────────────────┘   JSON     └──────────────────────────────┘
```

- **Layer 1 — `architecture/`:** SOPs `jira-fetch.md`, `plan-generation.md`.
- **Layer 2 — Navigation:** `server/index.js` routes data fetch→extract→generate→respond.
- **Layer 3 — `server/`:** `jira.js` (REST + ADF→text), `groq.js` (two-stage calls).
- **Frontend — `web/`:** `App.jsx`, `Settings.jsx`, `PlanView.jsx`, `api.js`.

## 4. Data flow (Approach B — two-stage)

1. User enters issue key (default `KAN-5`) → Generate.
2. Proxy fetches `GET /rest/api/3/issue/:key` (Basic auth) → converts ADF description to text.
3. **GROQ Extract (call #1):** raw issue → normalized JSON `{summary, description,
   acceptanceCriteria[], issueType, gaps[]}`. Missing info → `gaps[]`.
4. **GROQ Generate (call #2):** normalized JSON → Test Plan Markdown filling a
   code-enforced section skeleton.
5. Proxy returns `{issue, normalized, testPlanMarkdown}`; UI renders plan + Copy.

## 5. Data schemas

Authoritative copy lives in `gemini.md`. Summary:

- **Normalized issue:** `{ key, summary, description, acceptanceCriteria[], issueType, gaps[] }`
- **Test Plan sections (enforced order):** Overview · Scope (In/Out) · Test Objectives ·
  Test Strategy · Test Scenarios · Sample Test Cases (`ID | Title | Steps | Expected
  Result`) · Entry & Exit Criteria · Risks & Mitigations · Open Questions / TBD (from `gaps[]`).
- **API:** `POST /api/generate {issueKey}` → `{issue, normalized, testPlanMarkdown}`.

## 6. Behavioral rules (from `gemini.md`)

1. Never invent missing details → `gaps[]` → "Open Questions / TBD".
2. Secrets stay server-side; never sent to browser or logged.
3. Plan section order enforced in code.
4. No half-plans: malformed Extract JSON → one retry → clear error.

## 7. Error handling

| Condition | Behavior |
|-----------|----------|
| Unknown/missing issue key | 404 → friendly UI message |
| Jira 401 | "Check Jira email/token" (names the credential) |
| GROQ failure / malformed Extract JSON | retry once, then clear error; render nothing partial |
| Network down | UI shows retryable error state |

New API quirks discovered during build are recorded in `architecture/*.md` (self-annealing).

## 8. Testing

- Unit: `groq.js` Extract — `gaps[]` populates when AC missing (fixture-based).
- Unit: `jira.js` ADF→text on a sample ADF payload.
- E2E: one live smoke test against `KAN-5` during the Link phase.

## 9. Tech stack

Vite + React (plain JS), Express, `dotenv`, native `fetch`. No TypeScript, no DB —
keeps the app lightweight and stateless.

## 10. File structure (all under `BLAST/`)

```
BLAST/
├── gemini.md  task_plan.md  findings.md  progress.md   # Phase 0 memory/law
├── .env  .gitignore
├── docs/specs/2026-06-09-jira-testplan-generator-design.md
├── architecture/        # SOPs
├── server/              # index.js, jira.js, groq.js
└── web/                 # index.html, src/{App,Settings,PlanView}.jsx, api.js
```
