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
_(populated as work proceeds)_
