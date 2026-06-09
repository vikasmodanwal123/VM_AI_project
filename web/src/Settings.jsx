export default function Settings({ settings, onChange }) {
  const set = (k) => (e) => onChange({ ...settings, [k]: e.target.value });
  const fields = [
    ['jiraBaseUrl', 'Jira Base URL'], ['jiraEmail', 'Jira Email'],
    ['jiraToken', 'Jira API Token'], ['groqKey', 'GROQ API Key'],
  ];
  return (
    <details style={{ marginBottom: 16 }}>
      <summary>Settings (leave blank to use server .env)</summary>
      <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
        {fields.map(([k, label]) => (
          <label key={k} style={{ display: 'grid', gap: 2 }}>
            <span style={{ fontSize: 12, color: '#555' }}>{label}</span>
            <input type={k.includes('Token') || k.includes('Key') ? 'password' : 'text'}
              value={settings[k] || ''} onChange={set(k)} placeholder="(from .env)" />
          </label>
        ))}
      </div>
    </details>
  );
}
