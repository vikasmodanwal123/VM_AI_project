import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType } from 'docx';
import { marked } from 'marked';

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

function inlineRuns(text) {
  const runs = [];
  for (const part of String(text ?? '').split(/(\*\*[^*]+\*\*)/g)) {
    if (!part) continue;
    const m = part.match(/^\*\*([^*]+)\*\*$/);
    runs.push(m ? new TextRun({ text: m[1], bold: true }) : new TextRun(part));
  }
  return runs.length ? runs : [new TextRun('')];
}

function tableToDocx(token) {
  const head = new TableRow({ children: token.header.map((c) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: c.text, bold: true })] })] })) });
  const body = token.rows.map((row) => new TableRow({ children: row.map((c) => new TableCell({ children: [new Paragraph({ children: inlineRuns(c.text) })] })) }));
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [head, ...body] });
}

// Pure: Markdown string -> array of docx children (headings, paragraphs, bullet lists, tables).
export function markdownToDocxChildren(markdown) {
  const children = [];
  for (const t of marked.lexer(markdown || '')) {
    if (t.type === 'heading') children.push(new Paragraph({ heading: HEADINGS[Math.max(1, Math.min(t.depth, 6)) - 1], children: [new TextRun({ text: t.text, bold: true })] }));
    else if (t.type === 'paragraph') children.push(new Paragraph({ children: inlineRuns(t.text) }));
    else if (t.type === 'list') for (const it of t.items) children.push(new Paragraph({ bullet: { level: 0 }, children: inlineRuns(it.text) }));
    else if (t.type === 'table') children.push(tableToDocx(t));
    else if (t.type !== 'space' && t.text) children.push(new Paragraph({ children: inlineRuns(t.text) }));
  }
  return children.length ? children : [new Paragraph('')];
}

export async function downloadDocx(markdown, filename) {
  const doc = new Document({ sections: [{ children: markdownToDocxChildren(markdown) }] });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
