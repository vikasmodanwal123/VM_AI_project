import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_SECTIONS, STRATEGY_SECTIONS, CASES_COLUMNS, TRACE_COLUMNS,
  buildPlanPrompt, buildStrategyPrompt, buildCasesPrompt, buildTraceabilityPrompt,
} from './prompts.js';

const n = { key: 'KAN-5', summary: 'Login', description: 'desc', acceptanceCriteria: ['AC1'], issueType: 'Story', gaps: ['No perf target'] };

test('column/section constants match the constitution', () => {
  assert.equal(PLAN_SECTIONS[0], 'Overview');
  assert.equal(PLAN_SECTIONS.at(-1), 'Open Questions / TBD');
  assert.deepEqual(CASES_COLUMNS, ['TestCase_ID','Title','Module','Pre-Condition','Test Steps','Expected Result','Priority']);
  assert.deepEqual(TRACE_COLUMNS, ['Requirement/AC ID','Requirement','Test Case ID(s)','Test Scenario','Coverage Status']);
  assert.equal(STRATEGY_SECTIONS[0], 'Objectives');
});

test('plan prompt lists every section + gaps + table header', () => {
  const p = buildPlanPrompt(n);
  for (const s of PLAN_SECTIONS) assert.ok(p.includes(s), `missing ${s}`);
  assert.ok(p.includes('No perf target'));
  assert.ok(p.includes('ID | Title | Steps | Expected Result'));
});

test('strategy prompt lists every strategy section', () => {
  const p = buildStrategyPrompt(n);
  for (const s of STRATEGY_SECTIONS) assert.ok(p.includes(s), `missing ${s}`);
});

test('cases + traceability prompts mention ID formats and feed AC/gaps', () => {
  const c = buildCasesPrompt(n);
  assert.ok(c.includes('KAN-5-TC-001'));
  assert.ok(c.includes('AC1'));
  const t = buildTraceabilityPrompt(n);
  assert.ok(t.includes('KAN-5-AC-01'));
  assert.ok(t.includes('No perf target'));
});
