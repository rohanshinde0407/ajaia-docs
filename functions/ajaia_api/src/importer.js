'use strict';

const path = require('node:path');
const { marked } = require('marked');
const { badRequest, tooLarge } = require('./errors');
const { isSafeUrl, MAX_IMPORT_BYTES, MAX_TITLE } = require('./validation');

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m]);

const paragraph = (content) => (content.length ? { type: 'paragraph', content } : { type: 'paragraph' });
const textNode = (text, marks) => (marks.length ? { type: 'text', text, marks } : { type: 'text', text });

function inline(tokens = [], marks = []) {
  const withMark = (token, mark) =>
    inline(token.tokens, marks.some((m) => m.type === mark.type) ? marks : [...marks, mark]);
  return tokens.flatMap((t) => {
    switch (t.type) {
      case 'strong': return withMark(t, { type: 'bold' });
      case 'em': return withMark(t, { type: 'italic' });
      case 'del': return withMark(t, { type: 'strike' });
      case 'link':
        return isSafeUrl(t.href)
          ? withMark(t, { type: 'link', attrs: { href: t.href } })
          : inline(t.tokens, marks);
      case 'br': return [{ type: 'hardBreak' }];
      // Tiptap's code mark cannot be combined with other marks.
      case 'codespan': return t.text ? [textNode(decode(t.text), [{ type: 'code' }])] : [];
      case 'image': return [textNode(t.text || t.href || 'image', marks)];
      default: {
        if (t.tokens) return inline(t.tokens, marks);
        // Raw HTML lands here and is kept as literal text, never as markup.
        const text = decode(t.text ?? t.raw ?? '').replace(/\n/g, ' ');
        return text ? [textNode(text, marks)] : [];
      }
    }
  });
}

function listItem(item) {
  const content = blocks(item.tokens);
  const checkbox = item.task ? (item.checked ? '☑ ' : '☐ ') : '';
  // A Tiptap list item must start with a paragraph.
  if (content[0]?.type !== 'paragraph') content.unshift({ type: 'paragraph' });
  if (checkbox) content[0] = paragraph([textNode(checkbox, []), ...(content[0].content || [])]);
  return { type: 'listItem', content };
}

function blocks(tokens = []) {
  return tokens.flatMap((t) => {
    switch (t.type) {
      case 'space':
      case 'def': return [];
      case 'heading': {
        const content = inline(t.tokens);
        const node = { type: 'heading', attrs: { level: t.depth } };
        return [content.length ? { ...node, content } : node];
      }
      case 'list': {
        const content = t.items.map(listItem);
        return [t.ordered
          ? { type: 'orderedList', attrs: { start: t.start || 1 }, content }
          : { type: 'bulletList', content }];
      }
      case 'blockquote': {
        const content = blocks(t.tokens);
        return [{ type: 'blockquote', content: content.length ? content : [paragraph([])] }];
      }
      case 'code':
        return [{ type: 'codeBlock', ...(t.text ? { content: [textNode(t.text, [])] } : {}) }];
      case 'hr': return [{ type: 'horizontalRule' }];
      // ponytail: tables become "a | b" lines; add Tiptap's table extension if real tables matter.
      case 'table':
        return [t.header, ...t.rows].map((row) =>
          paragraph(row.flatMap((cell, i) => [...(i ? [textNode(' | ', [])] : []), ...inline(cell.tokens)])));
      default:
        return [paragraph(inline(t.tokens || [{ type: 'text', text: (t.raw || '').trim() }]))];
    }
  });
}

const toDoc = (content) => ({ type: 'doc', content: content.length ? content : [paragraph([])] });
const markdownToDoc = (text) => toDoc(blocks(marked.lexer(text)));
const textToDoc = (text) =>
  toDoc(text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')
    .map((line) => paragraph(line ? [textNode(line, [])] : [])));

/** Validates an uploaded file and converts it to { title, content, extension }. */
function importFile({ fileName, text }) {
  const { name, ext } = path.parse(fileName.replace(/\\/g, '/'));
  const extension = ext.toLowerCase();
  if (extension !== '.txt' && extension !== '.md') {
    throw badRequest('This file type is not supported. Upload a TXT or Markdown file.', 'UNSUPPORTED_FILE');
  }
  if (Buffer.byteLength(text) > MAX_IMPORT_BYTES) throw tooLarge('This file is too large. The limit is 2 MB.');
  if (text.includes('\0')) throw badRequest('This file does not contain readable text.', 'UNSUPPORTED_FILE');
  const clean = text.replace(/^\uFEFF/, '');
  return {
    title: name.trim().slice(0, MAX_TITLE).trim() || 'Imported document',
    content: extension === '.md' ? markdownToDoc(clean) : textToDoc(clean),
    extension,
  };
}

module.exports = { importFile, markdownToDoc, textToDoc };
