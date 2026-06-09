import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, normalizeIssue, fetchIssue } from './jira.js';

test('adfToText flattens paragraphs and bullet lists', () => {
  const adf = { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Login.' }] },
    { type: 'bulletList', content: [
      { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Valid' }] }] },
    ] } ] };
  const text = adfToText(adf);
  assert.match(text, /Login\./);
  assert.match(text, /- Valid/);
});

test('adfToText handles null/string', () => {
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('plain'), 'plain');
});

test('normalizeIssue maps fields', () => {
  const raw = { key: 'KAN-5', fields: { summary: 'Login', description: { type: 'doc', content: [] }, issuetype: { name: 'Story' }, status: { name: 'To Do' } } };
  const n = normalizeIssue(raw);
  assert.equal(n.key, 'KAN-5');
  assert.equal(n.issueType, 'Story');
  assert.equal(n.status, 'To Do');
  assert.equal(n.description, '');
});

test('fetchIssue rejects invalid key with status 400', async () => {
  await assert.rejects(() => fetchIssue({ jiraEmail: 'a', jiraToken: 't', jiraBaseUrl: 'https://x' }, 'bad'), (e) => e.status === 400);
});
