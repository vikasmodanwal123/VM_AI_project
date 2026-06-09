// Single runtime source for all GROQ prompts. Mirror of prompt.md — keep in sync.
export const PLAN_SECTIONS = [
  'Overview', 'Scope (In Scope / Out of Scope)', 'Test Objectives', 'Test Strategy',
  'Test Scenarios', 'Sample Test Cases', 'Entry & Exit Criteria', 'Risks & Mitigations',
  'Open Questions / TBD',
];
export const STRATEGY_SECTIONS = [
  'Objectives', 'Scope', 'Test Approach', 'Test Levels', 'Test Types', 'Test Environment',
  'Tools', 'Risks & Mitigations', 'Entry & Exit Criteria',
];
export const CASES_COLUMNS = ['TestCase_ID', 'Title', 'Module', 'Pre-Condition', 'Test Steps', 'Expected Result', 'Priority'];
export const TRACE_COLUMNS = ['Requirement/AC ID', 'Requirement', 'Test Case ID(s)', 'Test Scenario', 'Coverage Status'];

const bullets = (arr, fallback) => (arr && arr.length ? arr.map((x) => `- ${x}`).join('\n') : fallback);
const numbered = (arr) => arr.map((s, i) => `${i + 1}. ${s}`).join('\n');

// --- Extract ---
export const EXTRACT_SYSTEM =
  'You are a QA analyst. Extract structured data from a Jira issue. Return ONLY JSON: ' +
  '{summary, description, acceptanceCriteria[], issueType, gaps[]}. CRITICAL: never invent ' +
  'details. If acceptance criteria, scope, or requirements are missing or unclear, list them ' +
  'in gaps[] instead of guessing.';
export const buildExtractUser = (issue) =>
  `Jira issue ${issue.key} (type: ${issue.issueType}, status: ${issue.status}).\n` +
  `Summary: ${issue.summary}\n\nDescription:\n${issue.description || '(empty)'}`;

// --- Test Plan (markdown) ---
export const PLAN_SYSTEM =
  'You are a senior QA lead writing a professional, deterministic test plan. Follow the requested ' +
  'section order exactly. Never invent requirements.';
export const buildPlanPrompt = (n) => [
  `Write a Standard QA Test Plan in Markdown for Jira issue ${n.key} (${n.issueType}).`,
  `Use EXACTLY these sections, in this order, each as a level-2 Markdown heading (e.g. "## Overview"):`,
  numbered(PLAN_SECTIONS),
  ``,
  `Issue summary: ${n.summary || '(empty)'}`,
  `Description:\n${n.description || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps (put these verbatim under "Open Questions / TBD"; do NOT invent answers):\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `"Sample Test Cases" MUST be a Markdown table with columns: ID | Title | Steps | Expected Result (3-6 rows).`,
  `Where information is missing, write "TBD / needs clarification" rather than inventing it.`,
].join('\n');

// --- Test Strategy (markdown) ---
export const STRATEGY_SYSTEM =
  'You are a senior QA strategist writing a professional, deterministic test strategy. Follow the ' +
  'requested section order exactly. Never invent requirements.';
export const buildStrategyPrompt = (n) => [
  `Write a QA Test Strategy in Markdown for Jira issue ${n.key} (${n.issueType}).`,
  `Use EXACTLY these sections, in this order, each as a level-2 Markdown heading:`,
  numbered(STRATEGY_SECTIONS),
  ``,
  `Issue summary: ${n.summary || '(empty)'}`,
  `Description:\n${n.description || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps (do NOT invent answers; note them where relevant):\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `Where information is missing, write "TBD / needs clarification" rather than inventing it.`,
].join('\n');

// --- Test Cases (JSON rows) ---
export const CASES_SYSTEM =
  'You are a QA engineer authoring concrete, executable test cases. Return ONLY JSON of the form ' +
  '{"rows": [ ... ]}. Each row MUST have exactly these keys: "TestCase_ID", "Title", "Module", ' +
  '"Pre-Condition", "Test Steps", "Expected Result", "Priority". Never invent requirements; where a ' +
  'detail is unknown, use "TBD / needs clarification". Priority is one of High/Medium/Low.';
export const buildCasesPrompt = (n) => [
  `Derive 5-12 test cases for Jira issue ${n.key} (${n.issueType}).`,
  `TestCase_ID format: ${n.key}-TC-001, ${n.key}-TC-002, ...`,
  `Base them on the summary, description, and acceptance criteria below. Cover positive, negative, and boundary scenarios where applicable.`,
  ``,
  `Summary: ${n.summary || '(empty)'}`,
  `Description:\n${n.description || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps:\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `"Test Steps" should be a numbered, newline-separated string. Return ONLY {"rows":[...]}.`,
].join('\n');

// --- Traceability Matrix (JSON rows) ---
export const TRACE_SYSTEM =
  'You are a QA lead building a requirements traceability matrix. Return ONLY JSON of the form ' +
  '{"rows": [ ... ]}. Each row MUST have exactly these keys: "Requirement/AC ID", "Requirement", ' +
  '"Test Case ID(s)", "Test Scenario", "Coverage Status". Never invent requirements; if no ' +
  'acceptance criteria exist, create one row per gap with Coverage Status "Not Covered - TBD". ' +
  'Coverage Status is one of Covered / Partially Covered / Not Covered.';
export const buildTraceabilityPrompt = (n) => [
  `Build a traceability matrix for Jira issue ${n.key} (${n.issueType}).`,
  `One row per acceptance criterion (AC ID format: ${n.key}-AC-01, ...). Map each to the Test Case`,
  `ID(s) that would verify it (TC ID format: ${n.key}-TC-001, ...; you define them self-contained).`,
  ``,
  `Summary: ${n.summary || '(empty)'}`,
  `Acceptance criteria:\n${bullets(n.acceptanceCriteria, '- (none provided)')}`,
  `Known gaps:\n${bullets(n.gaps, '- (none reported)')}`,
  ``,
  `Return ONLY {"rows":[...]}.`,
].join('\n');
