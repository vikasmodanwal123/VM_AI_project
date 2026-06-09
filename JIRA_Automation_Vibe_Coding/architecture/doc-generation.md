# SOP — Document Generation (Layer 1)

**Owner modules:** `server/prompts.js`, `server/groq.js`, `web/src/exporters/*` · **Route:** `POST /api/generate`

## Goal
Turn one normalized Jira issue into four QA artifacts, deterministically and without inventing facts,
then let the browser download each in the right format.

## Flow
`/api/extract` (fetch → GROQ Extract → `{normalized}` with `gaps[]`) runs once. Then `/api/generate`
`{docType, normalized}` dispatches via the `GENERATORS` map:

| docType | GROQ mode | Output | Download |
|---------|-----------|--------|----------|
| `plan` | markdown | `{docType, markdown}` — 9 enforced sections | `.docx` |
| `strategy` | markdown | `{docType, markdown}` — 9 enforced sections | `.docx` |
| `cases` | JSON | `{docType, columns, rows}` — 7 columns | `.xlsx` |
| `traceability` | JSON | `{docType, columns, rows}` — 5 columns | `.xlsx` |

## Determinism rules
- **Section orders / columns live in code** (`PLAN_SECTIONS`, `STRATEGY_SECTIONS`, `CASES_COLUMNS`,
  `TRACE_COLUMNS` in `prompts.js`), not in the prompt.
- **All prompts live in `prompt.md`** (catalog) mirrored by `server/prompts.js` (runtime). Edit both.
- **Never invent:** Extract puts missing info in `gaps[]`; generators write "TBD / needs clarification".
- **JSON safety:** `normalizeRows` forces every row to exactly the declared columns (extra keys dropped,
  missing keys → `''`). `jsonCall` retries once on malformed JSON (`SyntaxError` only); HTTP errors
  propagate immediately.

## Self-annealing learnings
- **GROQ free tier = 8000 tokens/minute (TPM)** for `openai/gpt-oss-120b`. Each generation is ~2.5–2.9k
  tokens, so "Generate All" (4 docs) exceeds the per-minute cap → HTTP **429**. **Fix:** `groqChat`
  honors the `retry-after` header (seconds) with exponential fallback (cap 15s, ≤6 retries). The UI also
  runs "Generate All" **sequentially** (`for…await`) to avoid bursting. Verified: all four docs complete.

## Downloads (client-side)
- `downloadDocx(markdown, filename)` — `marked.lexer` tokens → `docx` elements (headings, paragraphs,
  bold, bullet lists, tables) → `Packer.toBlob` → anchor download. Heading depth is clamped to 1–6.
- `downloadXlsx(columns, rows, sheetName, filename)` — `rowsToAoa` → SheetJS `aoa_to_sheet` →
  `writeFile`. Sheet name capped at 31 chars (Excel limit).
- Markdown is DOMPurify-sanitized before render.

## Verified
2026-06-09 — live KAN-5: plan/strategy = 9 sections each; cases ≈ 12 rows (KAN-5-TC-001…);
traceability ≈ 10 rows (KAN-5-AC-01…).
