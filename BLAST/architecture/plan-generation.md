# SOP — Test Plan Generation (Layer 1)

**Owner module:** `server/groq.js`

## Goal
Turn a normalized Jira issue into a Standard QA Test Plan (Markdown) using GROQ, deterministically
and without inventing facts.

## Why two stages (Approach B)
A single "write a test plan" prompt drifts in structure and silently fabricates missing
requirements. We split the work:

### Stage 1 — Extract (`extractIssue`)
- **Input:** normalized Jira issue (`{key, summary, description, issueType, status}`).
- **Call:** GROQ chat with `response_format: { type: 'json_object' }` (JSON mode), temperature 0.2.
- **Output (validated by `parseExtract`):**
  `{ key, summary, description, acceptanceCriteria[], issueType, gaps[] }`.
- **The "never invent" rule lives here.** The system prompt instructs: if acceptance criteria,
  scope, or requirements are missing/unclear, list them in `gaps[]` rather than guessing.
- **Resilience:** if the model returns non-JSON, retry once; after two failures throw
  `Error` with `.status = 502` and `.cause`. HTTP/network errors from `groqChat` propagate
  immediately (they are NOT swallowed by the JSON-retry loop — `groqChat` is awaited outside
  the `try` that wraps `parseExtract`).

### Stage 2 — Generate (`generatePlan`)
- **Input:** the normalized JSON from Stage 1.
- **Structure is enforced in CODE, not the prompt.** `PLAN_SECTIONS` (a 9-element array) is the
  single source of truth for section order:
  Overview · Scope (In/Out) · Test Objectives · Test Strategy · Test Scenarios ·
  Sample Test Cases · Entry & Exit Criteria · Risks & Mitigations · Open Questions / TBD.
- **`buildGeneratePrompt`** numbers those sections, tells the model to render each as a level-2
  Markdown heading, feeds summary/description/acceptanceCriteria, and passes `gaps[]` verbatim
  to fill "Open Questions / TBD". It mandates that "Sample Test Cases" be a Markdown table with
  columns `ID | Title | Steps | Expected Result` (3–6 rows), and that missing info be written
  as "TBD / needs clarification".
- **Call:** GROQ chat, plain Markdown (jsonMode = false), temperature 0.2.

## Model
`openai/gpt-oss-120b` — a free GROQ-hosted model (OpenAI-compatible endpoint
`https://api.groq.com/openai/v1/chat/completions`, Bearer `GROQ_KEY`). Confirmed working live.

## Edge cases / learnings
- **JSON mode is reliable on the first try** for KAN-5 — no retry was needed in live testing.
- **Gaps are genuine.** For KAN-5 the model surfaced 5 real omissions (OTP expiry, cookie/token
  format, UI specifics, network-error handling, rate-limit policy) instead of fabricating them —
  the rule works.
- If GROQ free-tier rate limits are hit on bursts, surface the 502 to the user; do not retry
  blindly (no back-off is implemented — single-request usage stays well within limits).

## Verified
2026-06-09 — live KAN-5 run produced all 9 sections in order plus a populated Sample Test Cases
table; ~9,450-char plan.
