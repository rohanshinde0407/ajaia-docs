'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { markdownToDoc } = require('../src/importer');
const { serializeContent } = require('../src/validation');

test('Markdown converts to valid editor content', () => {
  const doc = markdownToDoc([
    '# Title', '', 'A **bold *both*** and `a<b` [ok](https://x.test) [bad](javascript:alert(1)) & <b>raw</b>', '',
    '- one', '  - nested', '- [x] done', '', '3. three', '', '> quote', '', '```js', 'a < b', '```', '', '---', '',
    '| a | b |', '|---|---|', '| 1 | 2 |', '', '<script>alert(1)</script>',
  ].join('\n'));
  const json = serializeContent(doc); // throws if any node or mark is unsupported
  assert.deepEqual(doc.content.map((n) => n.type), [
    'heading', 'paragraph', 'bulletList', 'orderedList', 'blockquote', 'codeBlock',
    'horizontalRule', 'paragraph', 'paragraph', 'paragraph',
  ]);
  assert.equal(doc.content[2].content[0].content[1].type, 'bulletList');
  assert.equal(doc.content[3].attrs.start, 3);
  assert.equal(doc.content[5].content[0].text, 'a < b');
  assert.match(json, /"text":"a<b"/);
  assert.doesNotMatch(json, /javascript:/);
  assert.match(json, /"text":"<script>alert\(1\)<\/script>"/);
});
