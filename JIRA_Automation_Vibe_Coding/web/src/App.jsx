import { useState } from 'react';
import { COLORS, DOCS } from './theme.js';
import Settings from './Settings.jsx';
import DocFrame from './DocFrame.jsx';
import { extractIssue, generateDoc } from './api.js';

const empty = () => Object.fromEntries(DOCS.map((d) => [d.key, { content: null, loading: false, error: '' }]));

export default function App() {
  const [issueKey, setIssueKey] = useState('KAN-5');
  const [settings, setSettings] = useState({});
  const [normalized, setNormalized] = useState(null);
  const [normKey, setNormKey] = useState('');
  const [frames, setFrames] = useState(empty());

  const setFrame = (k, patch) => setFrames((f) => ({ ...f, [k]: { ...f[k], ...patch } }));

  async function ensureExtracted(key) {
    if (normalized && normKey === key) return normalized;
    const { normalized: n } = await extractIssue(key, settings);
    setNormalized(n); setNormKey(key);
    return n;
  }

  async function generate(docKey) {
    const key = issueKey.trim();
    setFrame(docKey, { loading: true, error: '', content: null });
    try {
      const n = await ensureExtracted(key);
      const content = await generateDoc(docKey, n, settings);
      setFrame(docKey, { content, loading: false });
    } catch (e) { setFrame(docKey, { error: e.message, loading: false }); }
  }

  async function generateAll() { for (const d of DOCS) await generate(d.key); }

  return (
    <main style={{ minHeight: '100vh', background: COLORS.bg, color: COLORS.text, fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 4px' }}>🚀 JIRA Multi-Doc Generator</h1>
        <p style={{ color: COLORS.sub, marginTop: 0 }}>Fetch a Jira issue and generate Test Plan, Strategy, Cases & Traceability — then download.</p>
        <Settings settings={settings} onChange={setSettings} />
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <input value={issueKey} onChange={(e) => setIssueKey(e.target.value)} aria-label="Jira issue key" placeholder="KAN-5"
            style={{ flex: 1, padding: 10, background: COLORS.card, color: COLORS.text, border: `1px solid ${COLORS.border}`, borderRadius: 8 }} />
          <button onClick={generateAll} disabled={!issueKey.trim()}
            style={{ background: '#22d3ee', color: '#0f172a', border: 'none', padding: '10px 18px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Generate All</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {DOCS.map((d) => <DocFrame key={d.key} doc={d} issueKey={issueKey.trim()} state={frames[d.key]} onGenerate={generate} />)}
        </div>
      </div>
    </main>
  );
}
