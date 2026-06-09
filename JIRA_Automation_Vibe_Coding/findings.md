# findings.md — Research, Discoveries & Constraints

## Reused knowledge (from the prior BLAST Test Plan Generator)
- **CORS/secrets:** browser can't call Jira/GROQ directly → local Express proxy on :8787 holds
  `.env` secrets and proxies. Verified working pattern.
- **Jira description is ADF** (Atlassian Document Format JSON tree) → walk to plain text.
- **GROQ `openai/gpt-oss-120b` works** with `response_format: json_object`; returns valid JSON
  first-try in practice (one-retry guard for safety).
- **Auth:** Jira Basic = base64(`email:apiToken`).
- **KAN-5 exists** on `vikasgkp88.atlassian.net` — "User Login Page" Story with ~10 acceptance
  criteria in the ADF description (confirmed live in the prior project).

## New for this project
- **Client-side downloads:** `docx` (dolanmiu) renders to a Blob in-browser via `Packer.toBlob`;
  `xlsx` (SheetJS) builds sheets from JSON rows via `XLSX.utils.json_to_sheet` + `writeFile`.
- **Markdown → DOCX:** convert with a small mapper over `marked` tokens (headings, paragraphs,
  bold, bullet lists, tables) → `docx` Paragraph/Table elements. Keep mapping minimal/deterministic.
- **Structured docs need JSON from GROQ** so the xlsx has real columns (Test Cases, Traceability).

## To verify during build (Link phase)
- [ ] Each of the 4 generators returns usable output for KAN-5.
- [ ] docx opens cleanly in Word; xlsx opens cleanly in Excel.
- [ ] GROQ JSON mode reliability for the two structured docs.

## Discoveries

- **KAN-5 live (2026-06-09):** Story "User Login Page", ~10 acceptance criteria. Extract +
  all four generators produce correct output (plan/strategy = 9 sections each; cases ≈ 12 rows;
  traceability ≈ 10 rows mapping AC → TC IDs).
- **GROQ free-tier rate limit = 8000 tokens/minute (TPM)** on `openai/gpt-oss-120b`. Each
  generation uses ~2.5–2.9k tokens, so firing all four back-to-back exceeds the per-minute cap
  and returns **HTTP 429** ("try again in ~765ms"). **Self-anneal fix:** `groqChat` now honors the
  `retry-after` header (seconds) with an exponential fallback, capped at 15s, up to 6 retries —
  so single generations and "Generate All" pace through the limit automatically. Unit-tested
  (mock fetch 429→200). After the fix, all four docs complete end-to-end for KAN-5.
- GROQ JSON mode reliable for extract/cases/traceability; no malformed-JSON retries needed live.
