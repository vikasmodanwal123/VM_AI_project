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

## Phase 2 — Link ✅
- [x] Scaffold `server/` (Express, dotenv, :8787)
- [x] `/api/extract` live against KAN-5
- [x] GROQ handshake for each docType (all 4 verified live)

## Phase 3 — Architect ✅
- [x] SOPs `architecture/{jira-fetch,doc-generation}.md`
- [x] `server/config.js`, `server/jira.js` (ADF)
- [x] `server/prompts.js` (mirror of prompt.md)
- [x] `server/groq.js`: extract + 4 generators (plan/strategy markdown; cases/traceability JSON) + 429 backoff
- [x] `server/index.js`: `/api/extract`, `/api/generate`
- [x] `web/`: dark 2×2 UI (App, Settings, DocFrame, api, theme)
- [x] `web/src/exporters/`: docxExport (markdown→docx), xlsxExport (rows→xlsx)

## Phase 4 — Stylize ✅
- [x] Modern dark theme, color-coded cards, button styling, loading/error/gaps states
- [ ] Verify docx/xlsx open cleanly in Word/Excel; present to user  ← awaiting user run

## Phase 5 — Trigger
- [x] README run instructions; maintenance log in `gemini.md`
- [ ] (Optional) cloud deploy if desired later

## Tests ✅
- [x] config (2), ADF→text + fetchIssue (4) unit tests
- [x] prompts: 4 builders + constants (4); groq: parsers + 429 retry (5)
- [x] exporters: rows→aoa + markdown→docx smokes (3)
- [x] live E2E: all 4 docs for KAN-5 (after 429 self-anneal)
- [x] frontend production build passes
Total: 15 server tests + 3 web exporter tests, all passing.
