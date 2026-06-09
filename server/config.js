// Resolves effective config from process.env defaults + optional UI overrides.
// UI overrides take precedence; secrets never leave the server.
export function resolveConfig(env, overrides = {}) {
  const pick = (o, e) => (o !== undefined && o !== '' ? o : env[e]);
  const baseUrl = pick(overrides.jiraBaseUrl, 'JIRA_URL') || '';
  return {
    jiraEmail: pick(overrides.jiraEmail, 'JIRA_EMAIL'),
    jiraToken: pick(overrides.jiraToken, 'JIRA_API_TOKEN') || env.JIRA_TOKEN,
    jiraBaseUrl: baseUrl.replace(/\/+$/, ''),
    groqKey: pick(overrides.groqKey, 'GROQ_KEY'),
    groqModel: 'openai/gpt-oss-120b',
  };
}
