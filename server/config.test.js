import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from './config.js';

test('resolveConfig uses env defaults', () => {
  const env = {
    JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok',
    JIRA_URL: 'https://x.atlassian.net/', GROQ_KEY: 'gsk_x'
  };
  const cfg = resolveConfig(env, {});
  assert.equal(cfg.jiraEmail, 'a@b.com');
  assert.equal(cfg.jiraBaseUrl, 'https://x.atlassian.net'); // trailing slash trimmed
  assert.equal(cfg.groqModel, 'openai/gpt-oss-120b');
});

test('resolveConfig lets UI overrides win', () => {
  const env = { JIRA_EMAIL: 'a@b.com', JIRA_API_TOKEN: 'tok', JIRA_URL: 'https://x.atlassian.net', GROQ_KEY: 'k' };
  const cfg = resolveConfig(env, { jiraEmail: 'c@d.com' });
  assert.equal(cfg.jiraEmail, 'c@d.com');
});
