# task_plan.md — Phases, Goals & Checklist

**Project:** Jira Test Plan Generator (B.L.A.S.T. protocol)
**Approved blueprint:** Approach B — two-stage extract→generate, local Node/Express proxy + Vite/React UI.
**Status:** ✅ Built, unit-tested, and live-verified end-to-end against KAN-5.

---

## Phase 0 — Initialization ✅
- [x] Read BLAST.md, Objective.md, .env
- [x] Run Phase 1 discovery (BLAST questions answered)
- [x] Create constitution `gemini.md` (schema + rules)
- [x] Create memory files (`task_plan.md`, `findings.md`, `progress.md`)
- [x] Add `.gitignore` (protect `.env`)
- [x] Write & commit design spec
- [x] Create implementation plan (writing-plans skill)

## Phase 1 — Blueprint ✅
- [x] North Star, Integrations, Source of truth, Delivery payload, Behavioral rules
- [x] Data schema defined in `gemini.md`
- [x] Research (Jira ADF parsing, GROQ JSON mode) — captured in `findings.md`

## Phase 2 — Link (Connectivity) ✅
- [x] Scaffold `server/` (Express, dotenv, port 8787)
- [x] `jira.js`: fetch KAN-5, verify 200 + credentials (live)
- [x] `groq.js`: chat handshake with `openai/gpt-oss-120b` (live)
- [x] Confirmed both Links live before full logic

## Phase 3 — Architect (3-layer build) ✅
- [x] SOPs in `architecture/` (jira-fetch.md, plan-generation.md)
- [x] `jira.js`: ADF → text conversion
- [x] `groq.js`: Extract call (raw → normalized JSON + gaps)
- [x] `groq.js`: Generate call (normalized → Test Plan markdown, enforced sections)
- [x] `server/index.js`: route fetch→extract→generate→respond (+ 400 guards)
- [x] `web/`: Vite + React UI (Settings, Jira ID input, PlanView, Copy)

## Phase 4 — Stylize ✅
- [x] Markdown plan rendered (DOMPurify-sanitized) + amber gaps box
- [x] Error/loading states; Copy feedback; a11y label
- [ ] Present to user for feedback  ← awaiting user run

## Phase 5 — Trigger
- [x] README with run instructions (local app)
- [x] Maintenance log in `gemini.md`
- [ ] (Optional) package as a single `npm run` / cloud deploy if desired later

---

## Tests ✅
- [x] config resolution (3 tests)
- [x] ADF→text + normalizeIssue + fetchIssue error contract (5 tests)
- [x] GROQ Extract: gaps, defaults, malformed-JSON, PLAN_SECTIONS order (4 tests)
- [x] GROQ Generate: buildGeneratePrompt sections/gaps/table (5 tests total in groq)
- [x] Live E2E smoke against KAN-5 (HTTP 200, 9 sections, gaps populated)
- [x] Frontend production build passes (`npm run build --prefix web`)
