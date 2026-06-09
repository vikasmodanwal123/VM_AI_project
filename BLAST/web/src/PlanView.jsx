import { useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

export default function PlanView({ result }) {
  const [copied, setCopied] = useState(false);
  if (!result) return null;
  const { normalized, testPlanMarkdown } = result;
  const copy = () =>
    navigator.clipboard.writeText(testPlanMarkdown).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  const html = DOMPurify.sanitize(marked.parse(testPlanMarkdown));
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Test Plan — {normalized.key}</h2>
        <button onClick={copy}>{copied ? 'Copied!' : 'Copy Markdown'}</button>
      </div>
      {normalized.gaps?.length > 0 && (
        <div style={{ background: '#fff7e6', border: '1px solid #ffd591', padding: 10, borderRadius: 6 }}>
          <strong>⚠ Gaps (not invented):</strong>
          <ul>{normalized.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
        </div>
      )}
      <article dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  );
}
