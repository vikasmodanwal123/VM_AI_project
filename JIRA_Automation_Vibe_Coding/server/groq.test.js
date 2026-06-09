import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtract, parseCases, parseTraceability } from './groq.js';

test('parseExtract normalizes fields + defaults arrays', () => {
  const n = parseExtract(JSON.stringify({ summary: 'x', description: 'y' }), 'KAN-9');
  assert.equal(n.key, 'KAN-9');
  assert.deepEqual(n.acceptanceCriteria, []);
  assert.deepEqual(n.gaps, []);
});

test('parseExtract throws on malformed JSON', () => {
  assert.throws(() => parseExtract('nope', 'KAN-1'));
});

test('parseCases returns columns + normalized rows (missing keys -> "")', () => {
  const out = parseCases(JSON.stringify({ rows: [{ TestCase_ID: 'KAN-5-TC-001', Title: 'Login OK' }] }), 'KAN-5');
  assert.deepEqual(out.columns, ['TestCase_ID','Title','Module','Pre-Condition','Test Steps','Expected Result','Priority']);
  assert.equal(out.rows[0].TestCase_ID, 'KAN-5-TC-001');
  assert.equal(out.rows[0].Priority, '');
});

test('parseTraceability returns columns + rows', () => {
  const out = parseTraceability(JSON.stringify({ rows: [{ 'Requirement/AC ID': 'KAN-5-AC-01', 'Requirement': 'login' }] }), 'KAN-5');
  assert.equal(out.columns[0], 'Requirement/AC ID');
  assert.equal(out.rows[0]['Requirement/AC ID'], 'KAN-5-AC-01');
  assert.equal(out.rows[0]['Coverage Status'], '');
});
