'use strict';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { createMemoryStore, LOCAL_PASSWORD } = require('./memory-store');
const { hashToken } = require('../src/auth');

const [ROHAN, AMIT, PRIYA, ADMIN] = ['1', '2', '3', '4'];
const CONTENT = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Plan' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Hi', marks: [{ type: 'bold' }, { type: 'underline' }] }] },
  ],
};
let server, base, store;

before(async () => {
  const app = createApp({ getStore: () => store });
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(async () => {
  store = createMemoryStore();
  for (const id of [ROHAN, AMIT, PRIYA, ADMIN]) await store.createSession(hashToken(id), id, Date.now() + 60000);
});
const login = (email, password) => api(null, 'POST', '/auth/login', { email, password });

async function api(user, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { 'X-Session': user } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, data: json.data, error: json.error };
}
const create = async (title = 'Proposal') => (await api(ROHAN, 'POST', '/documents', { title })).data;
const share = (id, permission, email = 'amit@example.test') =>
  api(ROHAN, 'POST', `/documents/${id}/shares`, { email, permission });

test('creating a document makes the current user its owner, ignoring a client-sent owner', async () => {
  const res = await api(ROHAN, 'POST', '/documents', { title: ' Proposal ', ownerId: AMIT, owner_id: AMIT });
  assert.equal(res.status, 201);
  assert.equal(res.data.title, 'Proposal');
  assert.equal(res.data.owner.id, ROHAN);
  assert.equal((await api(ROHAN, 'GET', '/documents')).data.owned.length, 1);
  assert.equal((await api(AMIT, 'GET', '/documents')).data.owned.length, 0);
});

test('saved title and content can be read back unchanged', async () => {
  const { id } = await create();
  assert.equal((await api(ROHAN, 'PATCH', `/documents/${id}`, { title: 'New', content: CONTENT })).status, 200);
  const { data } = await api(ROHAN, 'GET', `/documents/${id}`);
  assert.equal(data.title, 'New');
  assert.deepEqual(data.content, CONTENT);
});

test('signing in gives a working session; signing out ends it', async () => {
  const { status, data } = await login(' ROHAN@example.test ', LOCAL_PASSWORD);
  assert.equal(status, 200);
  assert.doesNotMatch(JSON.stringify(data), /hash/i);
  const me = await api(data.token, 'GET', '/auth/me');
  assert.equal(me.data.user.id, ROHAN);
  assert.doesNotMatch(JSON.stringify(me.data), /hash|locked/i);
  assert.equal((await api(data.token, 'POST', '/auth/logout')).status, 200);
  assert.equal((await api(data.token, 'GET', '/auth/me')).status, 401);
});

test('wrong passwords and unknown emails look the same; repeated failures pause the account', async () => {
  const unknown = await login('nobody@example.test', LOCAL_PASSWORD);
  for (let i = 0; i < 5; i++) assert.deepEqual(await login('amit@example.test', 'wrong'), unknown);
  assert.equal(unknown.status, 401);
  assert.equal((await login('amit@example.test', LOCAL_PASSWORD)).status, 429);
  store.recordFailures(AMIT, 0, Date.now() - 1);
  assert.equal((await login('amit@example.test', LOCAL_PASSWORD)).status, 200);
});

test('expired sessions and blocked people are refused', async () => {
  await store.createSession(hashToken('old'), ROHAN, Date.now() - 1);
  assert.equal((await api('old', 'GET', '/documents')).status, 401);
  await api(ADMIN, 'PATCH', `/admin/users/${AMIT}`, { active: false });
  assert.equal((await login('amit@example.test', LOCAL_PASSWORD)).error.code, 'ACCESS_BLOCKED');
});

test('changing or resetting a password ends older sessions', async () => {
  const change = (currentPassword, newPassword) => api(ROHAN, 'POST', '/auth/password', { currentPassword, newPassword });
  assert.equal((await change('wrong', 'a-new-password')).status, 400);
  assert.equal((await change(LOCAL_PASSWORD, 'short')).status, 400);
  const { data } = await change(LOCAL_PASSWORD, 'a-new-password');
  assert.equal((await api(ROHAN, 'GET', '/documents')).status, 401);
  assert.equal((await api(data.token, 'GET', '/documents')).status, 200);
  assert.equal((await api(AMIT, 'POST', `/admin/users/${ROHAN}/password`)).status, 403);
  const reset = await api(ADMIN, 'POST', `/admin/users/${ROHAN}/password`);
  assert.equal((await api(data.token, 'GET', '/documents')).status, 401);
  assert.equal((await login('rohan@example.test', reset.data.temporaryPassword)).status, 200);
});

test('a missing or unknown session is rejected', async () => {
  assert.equal((await api(null, 'GET', '/documents')).status, 401);
  assert.equal((await api('999', 'GET', '/documents')).status, 401);
});

test('a user without access gets the same 404 as for a missing document', async () => {
  const { id } = await create();
  const missing = await api(PRIYA, 'GET', '/documents/999999');
  for (const [method, path, body] of [
    ['GET', `/documents/${id}`], ['PATCH', `/documents/${id}`, { content: CONTENT }],
    ['DELETE', `/documents/${id}`], ['GET', `/documents/${id}/shares`],
    ['POST', `/documents/${id}/shares`, { email: 'priya@example.test', permission: 'editor' }],
  ]) {
    const res = await api(PRIYA, method, path, body);
    assert.equal(res.status, 404, `${method} ${path}`);
    assert.deepEqual(res.error, missing.error);
  }
  assert.equal((await api(ROHAN, 'GET', '/documents/1%20OR%201=1')).status, 404);
});

test('a viewer can read but not edit, rename, delete or manage sharing', async () => {
  const { id } = await create();
  const s = (await share(id, 'viewer')).data;
  const { data } = await api(AMIT, 'GET', `/documents/${id}`);
  assert.equal(data.role, 'viewer');
  assert.equal((await api(AMIT, 'GET', '/documents')).data.shared[0].id, id);
  for (const [method, path, body] of [
    ['PATCH', `/documents/${id}`, { content: CONTENT }], ['PATCH', `/documents/${id}`, { title: 'x' }],
    ['DELETE', `/documents/${id}`], ['GET', `/documents/${id}/shares`],
    ['PATCH', `/documents/${id}/shares/${s.id}`, { permission: 'editor' }],
    ['DELETE', `/documents/${id}/shares/${s.id}`],
  ]) assert.equal((await api(AMIT, method, path, body)).status, 403, `${method} ${path}`);
});

test('an editor can edit content but not rename, delete or manage sharing', async () => {
  const { id } = await create();
  await share(id, 'editor');
  assert.equal((await api(AMIT, 'PATCH', `/documents/${id}`, { content: CONTENT })).status, 200);
  assert.deepEqual((await api(ROHAN, 'GET', `/documents/${id}`)).data.content, CONTENT);
  assert.equal((await api(AMIT, 'PATCH', `/documents/${id}`, { title: 'x', content: CONTENT })).status, 403);
  assert.equal((await api(AMIT, 'DELETE', `/documents/${id}`)).status, 403);
  assert.equal((await api(AMIT, 'POST', `/documents/${id}/shares`, { email: 'priya@example.test', permission: 'viewer' })).status, 403);
});

test('sharing twice updates one record; changes and revokes apply immediately', async () => {
  const { id } = await create();
  await share(id, 'viewer');
  const { data: s } = await share(id, 'editor', ' AMIT@example.test ');
  assert.equal((await api(ROHAN, 'GET', `/documents/${id}/shares`)).data.length, 1);
  assert.equal((await api(AMIT, 'GET', `/documents/${id}`)).data.role, 'editor');
  await api(ROHAN, 'PATCH', `/documents/${id}/shares/${s.id}`, { permission: 'viewer' });
  assert.equal((await api(AMIT, 'PATCH', `/documents/${id}`, { content: CONTENT })).status, 403);
  assert.equal((await api(ROHAN, 'DELETE', `/documents/${id}/shares/${s.id}`)).status, 200);
  assert.equal((await api(AMIT, 'GET', `/documents/${id}`)).status, 404);
});

test('a share can only be changed through its own document', async () => {
  const [a, b] = [await create('A'), await create('B')];
  const { data: s } = await share(a.id, 'viewer');
  assert.equal((await api(ROHAN, 'DELETE', `/documents/${b.id}/shares/${s.id}`)).status, 404);
});

test('invalid shares are rejected', async () => {
  const { id } = await create();
  assert.equal((await share(id, 'viewer', 'nobody@example.test')).status, 404);
  assert.equal((await share(id, 'viewer', 'not-an-email')).status, 400);
  assert.equal((await share(id, 'viewer', 'rohan@example.test')).status, 400);
  assert.equal((await share(id, 'owner')).status, 400);
});

test('only admins can use admin routes', async () => {
  for (const [method, path, body] of [
    ['GET', '/admin/documents'], ['PATCH', `/admin/users/${AMIT}`, { role: 'admin' }],
    ['POST', '/admin/users', { displayName: 'X', email: 'x@example.test', role: 'admin' }],
  ]) {
    assert.equal((await api(ROHAN, method, path, body)).status, 403, path);
    assert.equal((await api(null, method, path, body)).status, 401, path);
  }
});

test('an admin adds people and turns their access off and on', async () => {
  const add = (body) => api(ADMIN, 'POST', '/admin/users', body);
  const added = await add({ displayName: ' Neha ', email: 'NEHA@example.test', role: 'editor' });
  assert.equal(added.status, 201);
  const data = added.data.user;
  const { token } = (await login('neha@example.test', added.data.temporaryPassword)).data;
  assert.deepEqual([data.displayName, data.email, data.role, data.active], ['Neha', 'neha@example.test', 'editor', true]);
  assert.equal((await add({ displayName: 'N', email: 'neha@example.test', role: 'viewer' })).status, 409);
  assert.equal((await add({ displayName: 'N', email: 'n2@example.test', role: 'owner' })).status, 400);
  const { id } = await create();
  const set = (active) => api(ADMIN, 'PATCH', `/admin/users/${data.id}`, { active });
  await set(false);
  assert.equal((await api(token, 'GET', '/documents')).error.code, 'ACCESS_BLOCKED');
  assert.equal((await share(id, 'viewer', 'neha@example.test')).status, 400);
  await set(true);
  assert.equal((await api(token, 'GET', '/documents')).status, 200);
});

test('a blocked admin loses admin access; admins cannot change themselves', async () => {
  assert.equal((await api(ADMIN, 'PATCH', `/admin/users/${ADMIN}`, { role: 'viewer' })).status, 400);
  assert.equal((await api(ADMIN, 'PATCH', `/admin/users/${ADMIN}`, { active: false })).status, 400);
  await api(ADMIN, 'PATCH', `/admin/users/${AMIT}`, { role: 'admin' });
  assert.equal((await api(AMIT, 'GET', '/admin/documents')).status, 200);
  await api(ADMIN, 'PATCH', `/admin/users/${AMIT}`, { active: false });
  assert.equal((await api(AMIT, 'GET', '/admin/documents')).status, 403);
});

test('a workspace viewer can only read, even their own documents', async () => {
  const { id } = await create();
  await share(id, 'editor');
  await api(ADMIN, 'PATCH', `/admin/users/${AMIT}`, { role: 'viewer' });
  assert.equal((await api(AMIT, 'GET', `/documents/${id}`)).data.role, 'viewer');
  assert.equal((await api(AMIT, 'PATCH', `/documents/${id}`, { content: CONTENT })).status, 403);
  assert.equal((await api(AMIT, 'POST', '/documents', {})).status, 403);
  assert.equal((await api(AMIT, 'POST', '/import', { fileName: 'a.md', text: 'x' })).status, 403);
  await api(ADMIN, 'PATCH', `/admin/users/${ROHAN}`, { role: 'viewer' });
  assert.equal((await api(ROHAN, 'GET', '/documents')).data.owned[0].role, 'viewer');
  assert.equal((await api(ROHAN, 'DELETE', `/documents/${id}`)).status, 403);
  assert.equal((await share(id, 'viewer', 'priya@example.test')).status, 403);
});

test('an admin manages sharing on any document but cannot read or delete it', async () => {
  const { id } = await create();
  assert.equal((await api(ADMIN, 'GET', '/admin/documents')).data[0].owner.id, ROHAN);
  assert.equal((await api(ADMIN, 'GET', `/documents/${id}`)).status, 404);
  assert.equal((await api(ADMIN, 'DELETE', `/documents/${id}`)).status, 404);
  const { data: s, status } = await api(ADMIN, 'POST', `/documents/${id}/shares`, { email: 'amit@example.test', permission: 'viewer' });
  assert.equal(status, 201);
  assert.equal((await api(AMIT, 'GET', `/documents/${id}`)).status, 200);
  assert.equal((await api(ADMIN, 'DELETE', `/documents/${id}/shares/${s.id}`)).status, 200);
  assert.equal((await api(AMIT, 'GET', `/documents/${id}`)).status, 404);
});

test('deleting removes the document, its files and shared access', async () => {
  const { data } = await api(ROHAN, 'POST', '/import', { fileName: 'a.md', text: '# A' });
  await share(data.id, 'viewer');
  assert.equal(store.objects.size, 2);
  assert.equal((await api(ROHAN, 'DELETE', `/documents/${data.id}`)).status, 200);
  assert.equal(store.objects.size, 0);
  assert.equal((await api(AMIT, 'GET', '/documents')).data.shared.length, 0);
});

test('invalid titles and content are rejected', async () => {
  const { id } = await create();
  const patch = (body) => api(ROHAN, 'PATCH', `/documents/${id}`, body);
  const para = (node) => ({ type: 'doc', content: [{ type: 'paragraph', content: [node] }] });
  for (const body of [
    { title: '   ' }, { title: 'x'.repeat(151) }, {}, { content: null }, { content: 'hi' },
    { content: { type: 'doc', content: [{ type: 'script' }] } },
    { content: para({ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }) },
  ]) assert.equal((await patch(body)).status, 400, JSON.stringify(body).slice(0, 80));
  assert.equal((await patch({ content: para({ type: 'text', text: 'x'.repeat(5.5 * 1024 * 1024) }) })).status, 413);
});

test('rich formatting is accepted, style injection is not', async () => {
  const { id } = await create();
  const doc = (color, textAlign = 'center', colwidth = [120]) => ({ type: 'doc', content: [
    { type: 'paragraph', attrs: { textAlign }, content: [{ type: 'text', text: 'x', marks: [
      { type: 'textStyle', attrs: { color, backgroundColor: 'rgb(0 0 0 / 50%)', fontFamily: '"Times New Roman", serif', fontSize: '12pt', lineHeight: null } }] }] },
    { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph' }] }] },
    { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth }, content: [{ type: 'paragraph' }] }] }] },
  ] });
  const save = async (content) => (await api(ROHAN, 'PATCH', `/documents/${id}`, { content })).status;
  assert.equal(await save(doc('#ff0000')), 200);
  assert.equal(await save(doc('red; background: url(https://evil.example)')), 400);
  assert.equal(await save(doc('red', 'center; color: red')), 400);
  assert.equal(await save(doc('red', 'left', ['1px; color: red'])), 400);
});

test('import accepts TXT and Markdown and rejects other or oversized files', async () => {
  const imp = (fileName, text) => api(AMIT, 'POST', '/import', { fileName, text });
  const txt = await imp('notes.TXT', 'one\r\n\r\ntwo');
  assert.equal(txt.status, 201);
  assert.equal(txt.data.title, 'notes');
  assert.equal(txt.data.owner.id, AMIT);
  assert.equal((await api(AMIT, 'GET', `/documents/${txt.data.id}`)).data.content.content.length, 3);
  assert.equal((await imp('a.docx', 'x')).error.code, 'UNSUPPORTED_FILE');
  assert.equal((await imp('a.txt', 'bin\0ary')).status, 400);
  assert.equal((await imp('a.txt', 'x'.repeat(2 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await imp('empty.md', '')).status, 201);
});

test('storage failures return a safe message', async (t) => {
  t.mock.method(console, 'error', () => {});
  store.listOwned = async () => { throw new Error('secret table name'); };
  const res = await api(ROHAN, 'GET', '/documents');
  assert.equal(res.status, 500);
  assert.doesNotMatch(res.error.message, /secret/);
});
