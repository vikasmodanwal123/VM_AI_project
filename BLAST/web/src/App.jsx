import { useState } from 'react';
import Settings from './Settings.jsx';
import PlanView from './PlanView.jsx';
import { generatePlan } from './api.js';

export default function App() {
  const [issueKey, setIssueKey] = useState('KAN-5');
  const [settings, setSettings] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true); setError(''); setResult(null);
    try { setResult(await generatePlan(issueKey.trim(), settings)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <main style={{ maxWidth: 820, margin: '40px auto', fontFamily: 'system-ui, sans-serif', padding: '0 16px' }}>
      <h1>🚀 Jira Test Plan Generator</h1>
      <Settings settings={settings} onChange={setSettings} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input value={issueKey} onChange={(e) => setIssueKey(e.target.value)}
          aria-label="Jira issue key" placeholder="KAN-5" style={{ flex: 1, padding: 8 }} />
        <button onClick={run} disabled={loading || !issueKey.trim()}>
          {loading ? 'Generating…' : 'Generate Test Plan'}
        </button>
      </div>
      {error && <p style={{ color: '#c00' }}>⚠ {error}</p>}
      <PlanView result={result} />
    </main>
  );
}
