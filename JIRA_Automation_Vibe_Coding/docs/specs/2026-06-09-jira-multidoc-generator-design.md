# Design Spec — JIRA Multi-Doc Generator

**Date:** 2026-06-09 · **Status:** Approved (blueprint) · **Protocol:** B.L.A.S.T. + A.N.T.

## 1. Summary
A lightweight React app that fetches a Jira issue (default `KAN-5`) and generates **four** QA
artifacts via GROQ (`openai/gpt-oss-120b`), each downloadable: **Test Plan** (.docx),
**Test Strategy** (.docx), **Test Cases** (.xlsx), **Traceability Matrix** (.xlsx). A 2×2
modern-dark UI shows all four on one page. Local Express proxy holds secrets (from `sys.env`→`.env`).

## 2. Goals / Non-goals
**Goals:** one-page 4-frame generation; per-frame Generate + Download; client-side docx/xlsx;
fetch-once extract reused by all generators; "never invent" → gaps.
**Non-goals (YAGNI):** posting back to Jira; auth/multi-user; DB; cloud deploy (local tool).

## 3. Architecture
```
Browser (Vite+React, dark 2×2)        Express proxy (:8787)                 External
  Settings + JIRA ID + Generate All     POST /api/extract  → {normalized}   Jira REST
  4 cards (Generate + Download)          POST /api/generate {docType,         GROQ
  client-side docx/xlsx builders               normalized} → doc             gpt-oss-120b
```
- Layer 1 `architecture/`: SOPs. Layer 2 `server/index.js`: routes. Layer 3
  `server/{config,jira,groq,prompts}.js`. Frontend `web/`. Prompts catalog in `prompt.md`
  (runtime copy `server/prompts.js`).

## 4. Data flow (fetch once)
1. Generate (any frame) or Generate All → if issue not cached, `POST /api/extract {issueKey,settings}`
   → `{normalized}` (incl. `gaps[]`), cached client-side per key.
2. `POST /api/generate {docType, normalized, settings}` per frame → that doc.
3. Download builds the file in-browser from the cached generated content.

## 5. Data schemas (authoritative in `gemini.md`)
- **normalized:** `{key, summary, description, acceptanceCriteria[], issueType, gaps[]}`.
- **plan / strategy** → `{docType, markdown}` (code-enforced section orders).
- **cases** → `{docType, columns, rows}`; columns `TestCase_ID, Title, Module, Pre-Condition,
  Test Steps, Expected Result, Priority`.
- **traceability** → `{docType, columns, rows}`; columns `Requirement/AC ID, Requirement,
  Test Case ID(s), Test Scenario, Coverage Status`.

## 6. Prompts
All five prompts (extract, plan, strategy, cases, traceability) live in `prompt.md`; the runtime
copy is `server/prompts.js`. JSON mode for extract/cases/traceability; markdown for plan/strategy.
One-retry guard on malformed JSON.

## 7. Downloads (client-side)
- `docxExport(markdown, filename)` — `marked.lexer` tokens → `docx` elements (headings, paragraphs,
  bold, bullet lists, tables) → `Packer.toBlob` → save.
- `xlsxExport(columns, rows, sheetName, filename)` — SheetJS `aoa_to_sheet`/`json_to_sheet` → `writeFile`.
- Filenames: `TestPlan_<KEY>.docx`, `TestStrategy_<KEY>.docx`, `TestCases_<KEY>.xlsx`,
  `TraceabilityMatrix_<KEY>.xlsx`. Download enabled only after content exists.

## 8. UI (modern dark, 2×2)
- Background slate `#0f172a`; top bar: title, collapsible Settings (jira email/token/url, groq key —
  blank = `.env`), JIRA ID input (default `KAN-5`), **Generate All**.
- 4 cards, accent headers: Plan `#3b82f6`, Strategy `#8b5cf6`, Cases `#10b981`, Traceability
  `#f59e0b`. Each: Generate button (accent), content (sanitized markdown or styled table),
  Download button, per-card loading/error, gaps note where present.

## 9. Errors / testing
- 400 for missing Jira/GROQ config; per-frame error display; one retry on malformed GROQ JSON.
- Tests: config; ADF→text; 4 prompt builders + cases/traceability JSON parsers; exporter smokes;
  live E2E for all 4 docs against KAN-5; frontend build.

## 10. File structure (inside `JIRA_Automation_Vibe_Coding/`)
```
gemini.md task_plan.md findings.md progress.md prompt.md
.env(.gitignored) .gitignore sys.env B.L.A.S.T.md Objective.md
architecture/ jira-fetch.md doc-generation.md
server/ config.js jira.js prompts.js groq.js index.js *.test.js
web/ src/{main,App,Settings,DocFrame,api}.jsx  src/exporters/{docxExport,xlsxExport}.js
docs/specs|plans/
```

## 11. Config
Copy `sys.env` → `.env` (git-ignored). Server loads `.env`; UI overrides optional. Secrets never
reach the browser.
