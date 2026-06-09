import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from './config.js';

test('resolveConfig uses env defaults and trims trailing slash', () => {
  const env = { JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok', JIRA_URL: 'https://x.atlassian.net/', GROQ_KEY: 'gsk' };
  const cfg = resolveConfig(env, {});
  assert.equal(cfg.jiraEmail, 'a@b.com');
  assert.equal(cfg.jiraBaseUrl, 'https://x.atlassian.net');
  assert.equal(cfg.groqModel, 'openai/gpt-oss-120b');
});

test('resolveConfig lets non-empty UI overrides win, falls back to JIRA_TOKEN', () => {
  const env = { JIRA_EMAIL: 'a@b.com', JIRA_TOKEN: 'legacy', JIRA_URL: 'https://x.atlassian.net', GROQ_KEY: 'k' };
  const cfg = resolveConfig(env, { jiraEmail: 'c@d.com' });
  assert.equal(cfg.jiraEmail, 'c@d.com');
  assert.equal(cfg.jiraToken, 'legacy');
});
