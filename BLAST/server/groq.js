// Two-stage GROQ flow. Stage 1 (Extract): raw issue -> normalized JSON with gaps[].
// Stage 2 (Generate): normalized JSON -> Test Plan markdown (added in Task 4).
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

export const PLAN_SECTIONS = [
  'Overview',
  'Scope (In Scope / Out of Scope)',
  'Test Objectives',
  'Test Strategy',
  'Test Scenarios',
  'Sample Test Cases',
  'Entry & Exit Criteria',
  'Risks & Mitigations',
  'Open Questions / TBD',
];

async function groqChat(cfg, messages, jsonMode) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.groqKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.groqModel,
      messages,
      temperature: 0.2,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) {
    const e = new Error(`GROQ error ${res.status}: ${await res.text()}`); e.status = 502; throw e;
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

export function parseExtract(content, issueKey) {
  const obj = JSON.parse(content); // throws on malformed -> caller retries
  return {
    key: issueKey,
    summary: obj.summary || '',
    description: obj.description || '',
    acceptanceCriteria: Array.isArray(obj.acceptanceCriteria) ? obj.acceptanceCriteria : [],
    issueType: obj.issueType || 'Unknown',
    gaps: Array.isArray(obj.gaps) ? obj.gaps : [],
  };
}

const EXTRACT_SYSTEM =
  'You are a QA analyst. Extract structured data from a Jira issue. ' +
  'Return ONLY JSON: {summary, description, acceptanceCriteria[], issueType, gaps[]}. ' +
  'CRITICAL: never invent details. If acceptance criteria, scope, or requirements are ' +
  'missing or unclear, list them in gaps[] instead of guessing.';

export async function extractIssue(cfg, issue) {
  const user = `Jira issue ${issue.key} (type: ${issue.issueType}, status: ${issue.status}).\n` +
    `Summary: ${issue.summary}\n\nDescription:\n${issue.description || '(empty)'}`;
  const messages = [
    { role: 'system', content: EXTRACT_SYSTEM },
    { role: 'user', content: user },
  ];
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {     // one retry on malformed JSON
    const content = await groqChat(cfg, messages, true);
    try { return parseExtract(content, issue.key); }
    catch (e) { lastErr = e; }
  }
  const e = new Error('GROQ Extract returned malformed JSON twice.'); e.status = 502; e.cause = lastErr; throw e;
}
