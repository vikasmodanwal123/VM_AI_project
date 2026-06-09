// Jira Cloud REST v3 client + ADF (Atlassian Document Format) → plain text.
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  let out = '';
  const walk = (n, bullet = false) => {
    if (!n) return;
    if (n.type === 'text') { out += n.text || ''; return; }
    if (n.type === 'hardBreak') { out += '\n'; return; }
    if (n.type === 'listItem') {
      out += (bullet ? '- ' : '');
      (n.content || []).forEach((c) => walk(c, false));
      out += '\n';
      return;
    }
    const isList = n.type === 'bulletList' || n.type === 'orderedList';
    (n.content || []).forEach((c) => walk(c, isList));
    if (n.type === 'paragraph' || n.type === 'heading') out += '\n';
  };
  walk(node);
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export function normalizeIssue(raw) {
  const f = raw.fields || {};
  return {
    key: raw.key,
    summary: f.summary || '',
    description: adfToText(f.description),
    issueType: f.issuetype?.name || 'Unknown',
    status: f.status?.name || 'Unknown',
  };
}

export async function fetchIssue(cfg, issueKey) {
  if (!issueKey || !/^[A-Za-z][A-Za-z0-9]*-\d+$/.test(issueKey)) {
    const e = new Error(`Invalid issue key: "${issueKey}"`); e.status = 400; throw e;
  }
  const auth = Buffer.from(`${cfg.jiraEmail}:${cfg.jiraToken}`).toString('base64');
  const url = `${cfg.jiraBaseUrl}/rest/api/3/issue/${encodeURIComponent(issueKey)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
  });
  if (res.status === 401) { const e = new Error('Jira auth failed — check Jira email / API token.'); e.status = 401; throw e; }
  if (res.status === 404) { const e = new Error(`Issue ${issueKey} not found.`); e.status = 404; throw e; }
  if (!res.ok) { const e = new Error(`Jira error ${res.status}`); e.status = res.status; throw e; }
  return normalizeIssue(await res.json());
}
