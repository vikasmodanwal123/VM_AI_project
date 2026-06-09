import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { COLORS } from './theme.js';
import { downloadDocx } from './exporters/docxExport.js';
import { downloadXlsx } from './exporters/xlsxExport.js';

function Table({ columns, rows }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, color: COLORS.text }}>
      <thead><tr>{columns.map((c) => <th key={c} style={{ border: `1px solid ${COLORS.border}`, padding: 6, textAlign: 'left', background: COLORS.bg }}>{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c} style={{ border: `1px solid ${COLORS.border}`, padding: 6, whiteSpace: 'pre-wrap' }}>{r[c]}</td>)}</tr>)}</tbody>
    </table>
  );
}

export default function DocFrame({ doc, issueKey, state, onGenerate }) {
  const { content, loading, error } = state;
  const ready = !!content;
  const download = () => {
    const base = `${doc.file}_${issueKey || 'ISSUE'}`;
    try {
      if (doc.kind === 'markdown') downloadDocx(content.markdown, `${base}.docx`).catch((e) => alert(`Download failed: ${e.message}`));
      else downloadXlsx(content.columns, content.rows, doc.title, `${base}.xlsx`);
    } catch (e) { alert(`Download failed: ${e.message}`); }
  };
  const btn = (bg, label, onClick, disabled) => (
    <button onClick={onClick} disabled={disabled}
      style={{ background: disabled ? COLORS.border : bg, color: '#fff', border: 'none', padding: '8px 14px', borderRadius: 8, cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 600 }}>{label}</button>
  );
  return (
    <section style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 12, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: doc.accent, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ color: '#fff' }}>{doc.title}</strong>
        <span style={{ color: '#fff', opacity: 0.85, fontSize: 12 }}>.{doc.ext}</span>
      </header>
      <div style={{ padding: 12, display: 'flex', gap: 8 }}>
        {btn(doc.accent, loading ? 'Generating…' : 'Generate', () => onGenerate(doc.key), loading)}
        {btn('#475569', `Download .${doc.ext}`, download, !ready)}
      </div>
      <div style={{ padding: 12, paddingTop: 0, overflow: 'auto', maxHeight: 360, flex: 1 }}>
        {error && <p style={{ color: '#f87171' }}>⚠ {error}</p>}
        {!content && !loading && !error && <p style={{ color: COLORS.sub }}>Click Generate to create this document for {issueKey || 'the issue'}.</p>}
        {content && doc.kind === 'markdown' && <article style={{ color: COLORS.text }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(marked.parse(content.markdown)) }} />}
        {content && doc.kind === 'table' && <Table columns={content.columns} rows={content.rows} />}
      </div>
    </section>
  );
}
