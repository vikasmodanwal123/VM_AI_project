async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
export const extractIssue = (issueKey, settings) => post('/api/extract', { issueKey, settings });
export const generateDoc = (docType, normalized, settings) => post('/api/generate', { docType, normalized, settings });
