import { marked } from 'marked';

export default function PlanView({ result }) {
  if (!result) return null;
  const { normalized, testPlanMarkdown } = result;
  const copy = () => navigator.clipboard.writeText(testPlanMarkdown);
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Test Plan — {normalized.key}</h2>
        <button onClick={copy}>Copy Markdown</button>
      </div>
      {normalized.gaps?.length > 0 && (
        <div style={{ background: '#fff7e6', border: '1px solid #ffd591', padding: 10, borderRadius: 6 }}>
          <strong>⚠ Gaps (not invented):</strong>
          <ul>{normalized.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}
      <article dangerouslySetInnerHTML={{ __html: marked.parse(testPlanMarkdown) }} />
    </section>
  );
}
