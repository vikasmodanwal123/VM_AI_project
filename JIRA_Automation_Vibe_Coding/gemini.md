# gemini.md — Project Constitution (LAW)

> Law. Code conforms to this. Update only when a schema changes, a rule is added, or the
> architecture changes. Planning files (`task_plan.md`, `findings.md`, `progress.md`) are memory.

## Project

**JIRA Multi-Doc Generator** — a lightweight React app that fetches a Jira issue (default
`KAN-5`) and generates four QA artifacts with GROQ (`openai/gpt-oss-120b`, free), each
downloadable:

| Doc | Output | Download |
|-----|--------|----------|
| Test Plan | Markdown | `.docx` |
| Test Strategy | Markdown | `.docx` |
| Test Cases | JSON rows | `.xlsx` |
| Traceability Matrix | JSON rows | `.xlsx` |

Built under B.L.A.S.T. + the A.N.T. 3-layer architecture.

## Architecture (A.N.T.)
- **Layer 1 — `architecture/`:** SOPs (`jira-fetch.md`, `doc-generation.md`).
- **Layer 2 — Navigation:** `server/index.js` routes `/api/extract` and `/api/generate`.
- **Layer 3 — Tools:** `server/{config,jira,groq}.js` (native fetch, no SDK).
- **Prompts:** ALL LLM prompts live in `prompt.md` (the single human-facing catalog). The runtime
  copy is `server/prompts.js` (exports the same strings). Update both together — `prompt.md` is
  the reference, `prompts.js` is what the code imports.
- **Frontend — `web/`:** Vite + React, 2×2 dark UI; holds no secrets. Downloads built
  client-side via `docx` and `xlsx` (SheetJS).

```
Browser (React/Vite) ──/api──▶ Express proxy (:8787) ──▶ Jira REST + GROQ
   fetch issue ONCE (extract), reuse normalized for all 4 generators
```

## Behavioral Rules (invariants)
1. **Never invent.** Missing info → `gaps[]`, surfaced in the UI; for prose docs it becomes an
   "Open Questions / TBD" section; for tables, unknown cells = "TBD / needs clarification".
2. **Secrets stay server-side.** Tokens read from `.env` only; never sent to the browser or logged.
3. **Deterministic structure.** Section orders and table columns are defined in code, not prompts.
4. **No half-docs.** For the JSON docs (cases/traceability), malformed GROQ JSON → one retry,
   then a clear error. Never render a partial document.
5. **Fetch once.** A single extract per issue key feeds all four generators.

## Data Schemas

### Input — raw Jira issue (`/rest/api/3/issue/:key`)
`fields.summary`, `fields.description` (ADF → text), `fields.issuetype.name`, `fields.status.name`.

### Shared — normalized issue (output of `/api/extract`)
```jsonc
{ "key": "KAN-5", "summary": "string", "description": "string",
  "acceptanceCriteria": ["string"], "issueType": "Story|Bug|Task|...", "gaps": ["string"] }
```

### Generator outputs (`POST /api/generate { docType, normalized }`)
```jsonc
// docType: "plan"     -> { docType, markdown }   // 9 sections (Overview..Open Questions)
// docType: "strategy" -> { docType, markdown }   // Objectives..Entry/Exit Criteria
// docType: "cases"    -> { docType, columns, rows }
//   columns: ["TestCase_ID","Title","Module","Pre-Condition","Test Steps","Expected Result","Priority"]
// docType: "traceability" -> { docType, columns, rows }
//   columns: ["Requirement/AC ID","Requirement","Test Case ID(s)","Test Scenario","Coverage Status"]
```

### Enforced section orders (in code)
```
PLAN_SECTIONS     = [Overview, Scope (In/Out), Test Objectives, Test Strategy, Test Scenarios,
                     Sample Test Cases, Entry & Exit Criteria, Risks & Mitigations, Open Questions / TBD]
STRATEGY_SECTIONS = [Objectives, Scope, Test Approach, Test Levels, Test Types, Test Environment,
                     Tools, Risks & Mitigations, Entry & Exit Criteria]
```

### Download filenames
`TestPlan_<KEY>.docx` · `TestStrategy_<KEY>.docx` · `TestCases_<KEY>.xlsx` · `TraceabilityMatrix_<KEY>.xlsx`

## External Services
| Service | Endpoint | Auth |
|---------|----------|------|
| Jira Cloud | `{JIRA_URL}/rest/api/3/issue/:key` | Basic (email + API token) |
| GROQ | `https://api.groq.com/openai/v1/chat/completions` | Bearer `GROQ_KEY`, model `openai/gpt-oss-120b` |

## UI Theme
Dark slate `#0f172a`; 2×2 cards color-coded: Plan `#3b82f6`, Strategy `#8b5cf6`,
Cases `#10b981`, Traceability `#f59e0b`. Each card: Generate + Download buttons, content area,
per-card loading/error/gaps.

## Maintenance Log
- 2026-06-09: Blueprint approved — 4 generators, fetch-once extract, client-side docx/xlsx,
  modern dark 2×2 UI. Config from `sys.env` → `.env`.
- 2026-06-09: Built under TDD (15 server + 3 web tests). Live-verified all 4 docs for KAN-5.
  Self-anneal: GROQ free-tier 8000 TPM → 429 handled via retry-after backoff in `groqChat`
  ([[doc-generation]] SOP). Frontend production build passes. Prompts catalogued in `prompt.md`.
