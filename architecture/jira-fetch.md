# SOP — Jira Fetch (Layer 1)

**Owner module:** `server/jira.js`

## Goal
Given an issue key (e.g. `KAN-5`), retrieve the issue from Jira Cloud and reduce it to a
clean, normalized shape the GROQ Extract stage can consume.

## Inputs
- `cfg`: `{ jiraEmail, jiraToken, jiraBaseUrl }` (resolved by `server/config.js` from `.env`
  or UI overrides).
- `issueKey`: string matching `^[A-Za-z][A-Za-z0-9]*-\d+$` (e.g. `KAN-5`).

## Procedure
1. **Validate the key** before any network call. Invalid → throw `Error` with `.status = 400`.
2. **Auth:** HTTP Basic = `base64(email + ":" + apiToken)` in the `Authorization` header.
3. **Request:** `GET {jiraBaseUrl}/rest/api/3/issue/{issueKey}` with `Accept: application/json`.
4. **Map errors by status:**
   - `401` → "Jira auth failed — check Jira email / API token." (`.status = 401`)
   - `404` → "Issue {key} not found." (`.status = 404`)
   - other non-2xx → "Jira error {status}" (`.status = status`)
5. **Normalize** (`normalizeIssue`): `{ key, summary, description, issueType, status }`.

## Edge cases / learnings
- **Description is ADF**, not plain text. Jira Cloud REST v3 returns `fields.description` as an
  Atlassian Document Format JSON tree. `adfToText` walks it: paragraphs/headings end with a
  newline, `bulletList`/`orderedList` items are prefixed `- `, `hardBreak` → newline, text
  nodes contribute their `text`. 3+ consecutive newlines collapse to 2; output is trimmed.
- **Acceptance criteria** are not a dedicated field on KAN-5 — they live inside the description
  body. The GROQ Extract stage is responsible for pulling them out of the normalized text.
- **Never log the auth header or token.** The base64 string is built inline and never assigned
  to a logged variable.

## Verified
2026-06-09 — live fetch of `KAN-5` ("User Login Page") succeeded; 10 acceptance criteria were
recoverable from the ADF-converted description.
