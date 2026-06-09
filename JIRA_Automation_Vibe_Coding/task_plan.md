# task_plan.md — Phases, Goals & Checklist

**Project:** JIRA Multi-Doc Generator (B.L.A.S.T.)
**Blueprint:** 4 generators (Plan/Strategy → docx, Cases/Traceability → xlsx), fetch-once extract,
client-side downloads, modern dark 2×2 UI. Architecture reused from prior BLAST project.

## Phase 0 — Initialization ✅
- [x] Read B.L.A.S.T.md, Objective.md, sys.env
- [x] Phase 1 discovery (downloads, schemas, traceability source, UI theme)
- [x] `.gitignore`, copy `sys.env` → `.env` (git-ignored)
- [x] Constitution `gemini.md` (schemas + rules)
- [x] `prompt.md` (all GROQ prompts catalog)
- [x] Memory files (`findings.md`, `progress.md`, `task_plan.md`)
- [ ] Design spec written & committed
- [ ] Implementation plan (writing-plans)

## Phase 1 — Blueprint ✅
- [x] North Star: KAN-5 → 4 downloadable QA docs
- [x] Integrations: Jira + GROQ (keys in `.env`)
- [x] Source of truth: Jira issue (default KAN-5)
- [x] Delivery payload: rendered in 4 frames + downloaded as docx/xlsx
- [x] Behavioral rules: never invent; secrets server-side; deterministic structure
- [x] Data schemas in `gemini.md`; prompts in `prompt.md`

## Phase 2 — Link
- [ ] Scaffold `server/` (Express, dotenv, :8787)
- [ ] `/api/extract` live against KAN-5
- [ ] GROQ handshake for each docType

## Phase 3 — Architect
- [ ] SOPs `architecture/{jira-fetch,doc-generation}.md`
- [ ] `server/config.js`, `server/jira.js` (ADF)
- [ ] `server/prompts.js` (from prompt.md)
- [ ] `server/groq.js`: extract + 4 generators (plan/strategy markdown; cases/traceability JSON)
- [ ] `server/index.js`: `/api/extract`, `/api/generate`
- [ ] `web/`: dark 2×2 UI (App, Settings, DocFrame, api)
- [ ] `web/src/exporters/`: docxExport (markdown→docx), xlsxExport (rows→xlsx)

## Phase 4 — Stylize
- [ ] Modern dark theme, color-coded cards, button styling, loading/error/gaps states
- [ ] Verify docx/xlsx open cleanly; present to user

## Phase 5 — Trigger
- [ ] README run instructions; maintenance log in `gemini.md`

## Tests
- [ ] config, ADF→text unit tests
- [ ] groq: 4 prompt builders + JSON parsers (cases/traceability)
- [ ] exporters: xlsx rows→sheet smoke; markdown→docx smoke
- [ ] live E2E: all 4 docs for KAN-5
- [ ] frontend build
