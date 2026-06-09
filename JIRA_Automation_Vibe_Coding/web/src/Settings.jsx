import { COLORS } from './theme.js';

export default function Settings({ settings, onChange }) {
  const set = (k) => (e) => onChange({ ...settings, [k]: e.target.value });
  const fields = [['jiraBaseUrl', 'Jira Base URL'], ['jiraEmail', 'Jira Email'], ['jiraToken', 'Jira API Token'], ['groqKey', 'GROQ API Key']];
  return (
    <details style={{ marginBottom: 16, color: COLORS.sub }}>
      <summary style={{ cursor: 'pointer' }}>Settings (leave blank to use server .env)</summary>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
        {fields.map(([k, label]) => (
          <label key={k} style={{ display: 'grid', gap: 2 }}>
            <span style={{ fontSize: 12 }}>{label}</span>
            <input type={k.includes('Token') || k.includes('Key') ? 'password' : 'text'} value={settings[k] || ''} onChange={set(k)} placeholder="(from .env)"
              style={{ padding: 8, background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.border}`, borderRadius: 6 }} />
          </label>
        ))}
      </div>
    </details>
  );
}
