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

export function buildGeneratePrompt(n) {
  const sections = PLAN_SECTIONS.map((s, i) => `${i + 1}. ${s}`).join('\n');
  const gaps = n.gaps.length ? n.gaps.map((g) => `- ${g}`).join('\n') : '- (none reported)';
  const ac = n.acceptanceCriteria.length ? n.acceptanceCriteria.map((a) => `- ${a}`).join('\n') : '- (none provided)';
  return [
    `Write a Standard QA Test Plan in Markdown for Jira issue ${n.key} (${n.issueType}).`,
    `Use EXACTLY these sections, in this order, each as a level-2 Markdown heading (e.g. "## Overview"):`,
    sections,
    ``,
    `Issue summary: ${n.summary || '(empty)'}`,
    `Description:\n${n.description || '(empty)'}`,
    `Acceptance criteria:\n${ac}`,
    `Known gaps (put these verbatim under "Open Questions / TBD"; do NOT invent answers):\n${gaps}`,
    ``,
    `"Sample Test Cases" MUST be a Markdown table with columns: ID | Title | Steps | Expected Result (3-6 rows).`,
    `Where information is missing, write "TBD / needs clarification" rather than inventing it.`,
  ].join('\n');
}

const GENERATE_SYSTEM =
  'You are a senior QA lead writing a professional, deterministic test plan. ' +
  'Follow the requested section order exactly. Never invent requirements.';

export async function generatePlan(cfg, normalized) {
  const messages = [
    { role: 'system', content: GENERATE_SYSTEM },
    { role: 'user', content: buildGeneratePrompt(normalized) },
  ];
  return groqChat(cfg, messages, false);
}
