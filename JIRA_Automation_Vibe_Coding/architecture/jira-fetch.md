# SOP — Jira Fetch (Layer 1)

**Owner module:** `server/jira.js` · **Route:** `POST /api/extract`

## Goal
Given an issue key (default `KAN-5`), retrieve the issue once and normalize it for reuse by all
four document generators.

## Inputs
- `cfg`: `{ jiraEmail, jiraToken, jiraBaseUrl }` (from `server/config.js`; `.env` or UI overrides).
- `issueKey`: matches `^[A-Za-z][A-Za-z0-9]*-\d+$`.

## Procedure
1. Validate the key before any network call → invalid throws `Error` `.status = 400`.
2. Auth: HTTP Basic = base64(`email:apiToken`).
3. `GET {jiraBaseUrl}/rest/api/3/issue/{issueKey}` with `Accept: application/json`.
4. Map errors: 401 → "Jira auth failed…" (.status 401); 404 → "Issue … not found." (.status 404);
   other non-2xx → "Jira error {status}" (.status = status).
5. `normalizeIssue` → `{ key, summary, description, issueType, status }`.
6. The route then calls GROQ Extract to add `acceptanceCriteria[]` and `gaps[]`.

## Edge cases / learnings
- **Description is ADF** (Atlassian Document Format JSON). `adfToText` walks it: paragraphs/headings
  → newline; bullet/ordered list items → `- ` prefix; hardBreak → newline; collapse 3+ newlines; trim.
- **Fetch once:** the frontend caches `normalized` per issue key (`ensureExtracted`) and reuses it for
  all four generators — one Jira call + one Extract per issue.
- Missing credentials are caught at the route layer (`configFrom` → 400) before `fetchIssue` runs.

## Verified
2026-06-09 — live fetch of `KAN-5` ("User Login Page", Story) returned ~10 acceptance criteria.
