import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowsToAoa } from './xlsxExport.js';
import { markdownToDocxChildren } from './docxExport.js';

test('rowsToAoa puts columns first then row values in column order', () => {
  const cols = ['A', 'B'];
  const rows = [{ A: '1', B: '2' }, { A: '3' }];
  assert.deepEqual(rowsToAoa(cols, rows), [['A', 'B'], ['1', '2'], ['3', '']]);
});

test('markdownToDocxChildren returns docx elements for headings/paragraphs/lists', () => {
  const children = markdownToDocxChildren('## Overview\n\nHello **world**\n\n- one\n- two');
  assert.ok(Array.isArray(children));
  assert.ok(children.length >= 4);
});

test('markdownToDocxChildren never returns empty', () => {
  assert.ok(markdownToDocxChildren('').length >= 1);
});
