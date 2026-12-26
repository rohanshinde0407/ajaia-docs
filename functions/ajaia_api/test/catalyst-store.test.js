'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createCatalystStore } = require('../src/catalyst-store');

/** Records SDK calls; `fail` names the calls that should reject. */
function fakeSdk({ fail = [], rows = [] } = {}) {
  const calls = [];
  const call = (name, result) => async (...args) => {
    calls.push([name, ...args]);
    if (fail.includes(name)) throw new Error(name);
    return typeof result === 'function' ? result(...args) : result;
  };
  const app = {
    datastore: () => ({ table: () => ({
      insertRow: call('insertRow', (row) => ({ ...row, ROWID: 7 })),
      updateRow: call('updateRow', {}),
      deleteRow: call('deleteRow', true),
    }) }),
    zcql: () => ({ executeZCQLQuery: call('query', rows) }),
    stratus: () => ({ bucket: () => ({
      putObject: call('putObject', true),
      deleteObject: call('deleteObject', {}),
      getObject: call('getObject', () => Readable.from([Buffer.from('{"type":'), Buffer.from('"doc"}')])),
    }) }),
  };
  return { store: createCatalystStore(app, 'bucket'), calls, names: () => calls.map((c) => c[0]) };
}
const input = { ownerId: '1', title: 'T', json: '{"type":"doc"}', source: { name: 'a.md', extension: '.md', text: '# secret body' } };

test('content goes to Stratus and only metadata goes to Data Store', async () => {
  const { store, calls, names } = fakeSdk();
  const doc = await store.createDocument(input);
  assert.deepEqual(names(), ['putObject', 'putObject', 'insertRow']);
  assert.equal(doc.id, '7');
  assert.doesNotMatch(JSON.stringify(calls[2]), /secret body|"type"/);
  assert.deepEqual(await store.readContent(doc), { type: 'doc' });
});

test('a failed insert removes the files already written', async () => {
  const { store, names } = fakeSdk({ fail: ['insertRow'] });
  await assert.rejects(store.createDocument(input), /insertRow/);
  assert.deepEqual(names().slice(-2), ['deleteObject', 'deleteObject']);
});

test('a failed content upload is reported and does not touch metadata', async () => {
  const { store, names } = fakeSdk({ fail: ['putObject'] });
  await assert.rejects(store.updateDocument({ id: '7', contentKey: 'k' }, { json: '{}' }), /putObject/);
  assert.deepEqual(names(), ['putObject']);
});

test('delete ends access first and tolerates file cleanup failure', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { store, names } = fakeSdk({ fail: ['deleteObject'] });
  await store.deleteDocument({ id: '7', contentKey: 'k', sourceKey: null });
  assert.deepEqual(names(), ['deleteRow', 'deleteObject']);
});

test('non-numeric IDs never reach a query', async () => {
  const { store, calls } = fakeSdk();
  await assert.rejects(store.getDocument('1 OR 1=1'), TypeError);
  assert.equal(calls.length, 0);
});
