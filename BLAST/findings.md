# findings.md — Research, Discoveries & Constraints

## Constraints (known at blueprint time)

- **CORS / secrets:** A browser-only React app cannot call Jira or GROQ directly —
  Atlassian blocks cross-origin browser requests and embedding tokens in client code
  exposes them. A local proxy (port 8787, per `.env` hint) is required.
- **Jira description format:** Jira Cloud REST v3 returns `description` as **ADF**
  (Atlassian Document Format, a JSON tree), not plain text. Must walk the node tree to
  extract readable text.
- **GROQ model:** `openai/gpt-oss-120b` is free. Use OpenAI-compatible endpoint
  `POST https://api.groq.com/openai/v1/chat/completions`. Supports JSON-style responses;
  for the Extract step, request strict JSON and validate before use.
- **Auth:** Jira uses HTTP Basic auth = base64(`email:apiToken`).

## To research during Phase 1/2
- [ ] Whether `KAN-5` has acceptance criteria in a custom field vs. description body.
- [ ] GROQ JSON-mode / `response_format` support for the Extract call reliability.
- [ ] Rate limits on GROQ free tier.

## Discoveries

- **KAN-5 exists and is a Story** — "User Login Page" (a Flipkart-style login feature) with
  10 acceptance criteria in the description. Jira token has read access to the project.
- **ADF→text converter handles KAN-5's real description** — the acceptance criteria and body
  came through cleanly enough for GROQ to extract 10 AC items.
- **`response_format: json_object` works with `openai/gpt-oss-120b` on GROQ** — the Extract
  step returned valid JSON first try (no retry needed) during live verification.
- **"Never invent → gaps[]" verified live** — for KAN-5, GROQ flagged 5 genuinely missing
  details (OTP expiry/retry limits, secure cookie/token format, UI design specifics beyond
  Figma, network/server error handling, rate-limit/lockout policy) instead of fabricating them.
- **Two-stage flow latency** — one full fetch→extract→generate request completed comfortably
  within the 150s client timeout. No GROQ rate-limit errors hit on the free tier for single
  requests.
