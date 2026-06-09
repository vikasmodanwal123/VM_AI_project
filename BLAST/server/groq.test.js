import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtract, PLAN_SECTIONS } from './groq.js';

test('parseExtract returns normalized fields and gaps array', () => {
  const json = JSON.stringify({
    summary: 'Login', description: 'desc',
    acceptanceCriteria: ['User can log in'], gaps: ['No error-state defined']
  });
  const n = parseExtract(json, 'KAN-5');
  assert.equal(n.key, 'KAN-5');
  assert.deepEqual(n.acceptanceCriteria, ['User can log in']);
  assert.deepEqual(n.gaps, ['No error-state defined']);
});

test('parseExtract defaults missing arrays to []', () => {
  const n = parseExtract(JSON.stringify({ summary: 'x', description: 'y' }), 'KAN-9');
  assert.deepEqual(n.acceptanceCriteria, []);
  assert.deepEqual(n.gaps, []);
});

test('parseExtract throws on malformed JSON', () => {
  assert.throws(() => parseExtract('not json', 'KAN-1'));
});

test('PLAN_SECTIONS is the enforced order from the constitution', () => {
  assert.equal(PLAN_SECTIONS[0], 'Overview');
  assert.equal(PLAN_SECTIONS[PLAN_SECTIONS.length - 1], 'Open Questions / TBD');
  assert.ok(PLAN_SECTIONS.includes('Sample Test Cases'));
});
