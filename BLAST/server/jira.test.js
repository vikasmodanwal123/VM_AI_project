import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, normalizeIssue, fetchIssue } from './jira.js';

test('adfToText flattens paragraphs and bullet lists', () => {
  const adf = {
    type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Login feature.' }] },
      { type: 'bulletList', content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Valid creds' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Invalid creds' }] }] }
      ] }
    ]
  };
  const text = adfToText(adf);
  assert.match(text, /Login feature\./);
  assert.match(text, /- Valid creds/);
  assert.match(text, /- Invalid creds/);
});

test('adfToText handles null/plain string', () => {
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('plain'), 'plain');
});

test('normalizeIssue trims raw Jira fields', () => {
  const raw = { key: 'KAN-5', fields: {
    summary: 'Login', description: { type: 'doc', content: [] },
    issuetype: { name: 'Story' }, status: { name: 'To Do' } } };
  const n = normalizeIssue(raw);
  assert.equal(n.key, 'KAN-5');
  assert.equal(n.summary, 'Login');
  assert.equal(n.issueType, 'Story');
  assert.equal(n.status, 'To Do');
  assert.equal(n.description, '');
});

test('fetchIssue rejects an invalid issue key with status 400', async () => {
  await assert.rejects(
    () => fetchIssue({ jiraEmail: 'a@b.com', jiraToken: 't', jiraBaseUrl: 'https://x.atlassian.net' }, 'not-a-key'),
    (e) => e.status === 400
  );
});

test('fetchIssue maps Jira 401 to status 401', async () => {
  const cfg = { jiraEmail: 'a@b.com', jiraToken: 't', jiraBaseUrl: 'https://x.atlassian.net' };
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 401, ok: false });
  try {
    await assert.rejects(() => fetchIssue(cfg, 'KAN-5'), (e) => e.status === 401);
  } finally {
    globalThis.fetch = original;
  }
});
