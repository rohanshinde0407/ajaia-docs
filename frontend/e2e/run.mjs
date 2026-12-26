// Full user flow in installed Google Chrome. Creates and deletes its own "E2E ..." documents.
// Set APP_URL to test a deployed site; the default is the local dev server.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const URL = process.env.APP_URL || 'http://localhost:5173/';
const dir = new globalThis.URL('../../docs/screenshots/', import.meta.url).pathname;
const T = `E2E ${Date.now()}`;
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
p.setDefaultTimeout(12000);
const logs = []; p.on('console', (m) => m.type() === 'error' && logs.push(m.text())); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
const step = async (n, f) => { try { await f(); console.log('ok  ', n); } catch (e) { console.log('FAIL', n, '\n', e.message.slice(0, 700)); console.log(logs); await b.close(); process.exit(1); } };
const saved = async () => { await p.waitForTimeout(150); await p.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor(); };
// OFFLINE=1 uses the in-memory API's password; otherwise passwords come from an untracked local file.
const offline = process.env.OFFLINE === '1';
const passwords = offline ? {} : JSON.parse(readFileSync(new globalThis.URL('../../demo-logins.local.json', import.meta.url)));
const EMAIL = { 'Rohan Demo': 'rohan@example.test', 'Amit Demo': 'amit@example.test', 'Priya Demo': 'priya@example.test', 'Asha Admin': 'admin@example.test' };
const signIn = async (email, password) => { await p.getByLabel('Email', { exact: true }).fill(email); await p.getByLabel('Password', { exact: true }).fill(password); await p.getByRole('button', { name: 'Sign in' }).click(); };
const sessions = {};
const as = async (name) => {
  if (p.url() === 'about:blank') await p.goto(URL);
  await p.evaluate((t) => t ? localStorage.setItem('ajaia-session', t) : localStorage.removeItem('ajaia-session'), sessions[name]);
  await p.goto(URL); await p.reload();
  if (sessions[name]) return;
  await signIn(EMAIL[name], offline ? 'local-demo-only' : passwords[EMAIL[name]]);
  await p.getByRole('button', { name: `Account: ${name}` }).waitFor(); sessions[name] = await p.evaluate(() => localStorage.getItem('ajaia-session'));
};
const body = p.getByRole('textbox', { name: 'Document content' });
const openShared = async () => { await p.getByRole('link', { name: 'Shared with me' }).click(); await p.getByRole('link', { name: T }).click(); await body.waitFor(); };
const focused = () => p.waitForFunction(() => document.activeElement?.classList.contains('doc-content'));
let docUrl;
await step('sign-in is required; wrong password rejected', async () => {
  await p.goto(URL + '#/admin/users'); await p.getByRole('heading', { name: 'Sign in' }).waitFor(); await p.screenshot({ path: dir + 'login.png' });
  await signIn('rohan@example.test', 'wrong-password'); await p.getByText('email or password is not correct').waitFor();
});
await step('create document', async () => { await as('Rohan Demo'); await p.getByRole('button', { name: 'New document' }).click(); await body.waitFor(); docUrl = p.url(); });
await step('rename; blank title rejected', async () => {
  const t = p.getByLabel('Document title'); await t.fill('  '); await t.press('Enter'); await p.getByText('Please enter a document title.').waitFor();
  await t.fill(T); await Promise.all([p.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok()), t.press('Enter')]);
});
await step('format and autosave', async () => {
  await body.click(); const btn = (n) => p.getByRole('button', { name: n, exact: true }).click();
  const style = async (n) => { await p.getByRole('combobox', { name: 'Styles' }).click(); await p.getByRole('option', { name: n }).click(); await focused(); };
  await style('Heading 1'); await p.keyboard.type('Title one'); await p.keyboard.press('Enter');
  await style('Heading 2'); await p.keyboard.type('Title two'); await p.keyboard.press('Enter');
  for (const n of ['Bold', 'Italic', 'Underline']) { await btn(n); await p.keyboard.type(n + ' '); await btn(n); }
  await p.keyboard.press('Enter'); await btn('Bulleted list'); await p.keyboard.type('bullet'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await btn('Numbered list'); await p.keyboard.type('number'); await saved();
});
await step('formatting survives refresh', async () => {
  await p.reload(); await body.waitFor(); const h = await body.innerHTML();
  for (const r of [/<h1>Title one/, /<h2>Title two/, /<strong>Bold/, /<em>Italic/, /<u>Underline/, /<ul><li><p>bullet/, /<ol[^>]*><li><p>number/]) assert.match(h, r);
  await p.screenshot({ path: dir + 'editor.png' });
});
await step('fonts, colours, alignment, checklist, table, link and menus persist', async () => {
  const btn = (n) => p.getByRole('button', { name: n, exact: true }).click();
  const menu = async (...path) => { for (const [i, n] of path.entries()) await p.getByRole('menuitem', { name: n }).first()[i && i < path.length - 1 ? 'hover' : 'click'](); };
  await body.click(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await p.getByRole('combobox', { name: 'Font', exact: true }).click(); await p.getByRole('option', { name: 'Georgia' }).click();
  await p.getByLabel('Font size', { exact: true }).fill('18'); await p.keyboard.press('Enter');
  await btn('Text color'); await btn('#ff0000'); await btn('Highlight color'); await btn('#ffff00'); await focused();
  await p.keyboard.type('fancy'); await btn('Align'); await p.getByRole('menuitem', { name: 'Center align' }).click(); await focused();
  await p.keyboard.press('Enter'); await btn('Clear formatting'); await btn('Checklist'); await p.keyboard.type('todo'); await body.getByRole('checkbox').first().check();
  await body.click(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await p.keyboard.press('ControlOrMeta+k'); await p.getByLabel('Link address').fill('javascript:alert(1)'); await p.getByRole('button', { name: 'Apply' }).click(); await p.getByText('Enter a web address').waitFor();
  await p.getByLabel('Link address').fill('example.com'); await p.getByRole('button', { name: 'Apply' }).click(); await body.locator('a[href="https://example.com"]').waitFor();
  await menu('Insert', 'Table'); await focused(); await p.keyboard.type('cell'); await menu('Format', 'Table', 'Insert row below');
  await saved(); await p.reload(); await body.waitFor(); const h = await body.innerHTML();
  for (const r of [/font-family: Georgia/, /font-size: 18pt/, /color: (#ff0000|rgb\(255, 0, 0\))/, /background-color: (#ffff00|rgb\(255, 255, 0\))/, /text-align: center/, /data-checked="true"/, /<td/]) assert.match(h, r);
  assert.equal(await body.locator('tr').count(), 4);
  await menu('Tools', 'Word count'); await p.getByText('Characters excluding spaces').waitFor(); await p.getByRole('button', { name: 'Close', exact: true }).click();
  await p.getByRole('navigation', { name: 'Document outline' }).getByText('Title two').waitFor();
  await p.screenshot({ path: dir + 'editor.png' });
});
await step('leaving right after typing still saves', async () => {
  await body.click(); await p.keyboard.press('ControlOrMeta+End'); await p.keyboard.type(' lastwords'); await p.getByRole('link', { name: 'Back to documents' }).click();
  await p.getByRole('link', { name: T }).click(); await body.waitFor(); await p.getByText('lastwords').waitFor();
});
await step('failed save is shown and can be retried', async () => {
  await p.route('**/documents/*', (r) => r.request().method() === 'PATCH' ? r.abort() : r.continue());
  await body.click(); await p.keyboard.type('X'); await p.getByText('We couldn’t save your changes.', { exact: false }).waitFor();
  await p.getByRole('link', { name: 'Back to documents' }).click(); await p.getByRole('button', { name: 'Stay' }).click();
  await p.unroute('**/documents/*'); await p.getByRole('button', { name: 'Try again' }).click(); await saved();
});
await step('share as viewer; unknown user rejected', async () => {
  await p.getByRole('button', { name: 'Share', exact: true }).click(); const d = p.getByRole('dialog');
  const send = async (e) => { await d.getByLabel('Recipient email').fill(e); await d.getByRole('button', { name: 'Share', exact: true }).click(); };
  await send('nobody@example.test'); await d.getByText('No registered user was found').waitFor();
  await send('amit@example.test'); await d.getByText('Shared with amit@example.test.').waitFor(); await p.screenshot({ path: dir + 'sharing.png' });
});
await step('viewer is read-only', async () => { await as('Amit Demo'); await openShared(); assert.equal(await body.getAttribute('contenteditable'), 'false'); await p.getByText('View only').waitFor(); assert.equal(await p.getByRole('toolbar').count(), 0); });
const manage = async (f) => { await as('Rohan Demo'); await p.goto(docUrl); await p.getByRole('button', { name: 'Share', exact: true }).click(); await f(p.getByRole('dialog')); };
await step('promoted to editor; edit works', async () => {
  await manage(async (d) => { await d.getByLabel('Permission for amit@example.test').selectOption('editor'); await d.getByText('is now an editor').waitFor(); });
  await as('Amit Demo'); await openShared(); await body.click(); await p.keyboard.type('Amit'); await saved(); assert.equal(await p.getByRole('button', { name: 'Share', exact: true }).count(), 0);
});
await step('revoked user is locked out', async () => {
  await manage(async (d) => { await d.getByRole('button', { name: /Remove access/ }).click(); await d.getByText('Removed amit').waitFor(); });
  await as('Amit Demo'); await p.goto(docUrl); await p.getByText('Document unavailable').waitFor();
});
await step('import: bad type rejected, markdown and txt open', async () => {
  await as('Rohan Demo'); const input = p.getByTestId('import-input');
  await input.setInputFiles({ name: 'x.docx', mimeType: 'x/y', buffer: Buffer.from('x') }); await p.getByText('This file type is not supported').waitFor();
  await input.setInputFiles({ name: `${T} md.md`, mimeType: 'text/markdown', buffer: Buffer.from('# Imported\n\n- a **b**\n') }); await body.waitFor(); assert.match(await body.innerHTML(), /<h1>Imported<\/h1><ul><li><p>a <strong>b/);
  await p.goto(URL); await input.setInputFiles({ name: `${T} txt.txt`, mimeType: 'text/plain', buffer: Buffer.from('plain') }); await body.waitFor(); await p.getByText('plain').waitFor();
});
await step('admin changes a role, blocks access and restores both', async () => {
  const set = async (act, done) => { await as('Asha Admin'); await p.getByRole('link', { name: 'People' }).click(); await act(); await p.getByText(done).waitFor(); };
  const role = (r) => p.getByLabel('Role for Priya Demo').selectOption(r); const access = () => p.getByRole('switch', { name: 'Access for Priya Demo' }).click();
  await as('Priya Demo'); await p.getByRole('heading', { name: 'My documents' }).waitFor(); assert.equal(await p.getByRole('link', { name: 'People' }).count(), 0);
  try {
    await set(() => role('viewer'), 'role is now Viewer'); await p.screenshot({ path: dir + 'admin-people.png' });
    await as('Priya Demo'); await p.getByText('No documents yet').or(p.getByRole('list', { name: 'Documents' })).first().waitFor(); assert.equal(await p.getByRole('button', { name: 'New document' }).count(), 0);
    await set(access, 'access is off'); await as('Priya Demo'); await p.getByText('Your access has been turned off').waitFor();
    await set(access, 'access is on');
  } finally { await set(() => role('editor'), 'role is now Editor'); }
  await p.getByRole('button', { name: 'Add person' }).click(); await p.getByLabel('Name').fill('Dup'); await p.getByLabel('Email').fill('priya@example.test');
  await p.getByRole('dialog').getByRole('button', { name: 'Add person' }).click(); await p.getByText('already exists').waitFor();
});
await step('admin gives and removes access to any document', async () => {
  await as('Asha Admin'); await p.getByRole('link', { name: 'Document access' }).click(); await p.getByRole('button', { name: `Manage access to ${T}`, exact: true }).click();
  const d = p.getByRole('dialog'); await d.getByLabel('Recipient email').fill('amit@example.test'); await d.getByRole('button', { name: 'Share', exact: true }).click(); await d.getByText('Shared with amit').waitFor();
  await d.getByRole('button', { name: /Remove access/ }).click(); await d.getByText('Removed amit').waitFor(); await as('Rohan Demo');
});
await step('session ending mid-edit keeps the text; signing in again saves it', async () => {
  await as('Rohan Demo'); await p.goto(docUrl); await body.waitFor(); const old = sessions['Rohan Demo'];
  await p.route('**/documents/*', (r) => r.request().method() === 'PATCH' ? r.fulfill({ status: 401, json: { success: false, error: { code: 'NO_SESSION', message: 'ended' } } }) : r.continue());
  await body.click(); await p.keyboard.type('keepme'); await p.getByText('continue where you left off').waitFor(); await p.unroute('**/documents/*');
  await signIn(EMAIL['Rohan Demo'], offline ? 'local-demo-only' : passwords[EMAIL['Rohan Demo']]); await p.getByRole('button', { name: 'Try again' }).click(); await saved();
  await p.reload(); await body.getByText('keepme').waitFor(); assert.ok(old);
});
if (offline) await step('add person, change password, reset password, sign out', async () => {
  const out = async () => { await p.getByRole('button', { name: /^Account:/ }).click(); await p.getByRole('menuitem', { name: 'Sign out' }).click(); await p.getByRole('heading', { name: 'Sign in' }).waitFor(); };
  const issued = async () => { const v = await p.getByLabel('Temporary password', { exact: true }).inputValue(); await p.getByRole('button', { name: 'Done' }).click(); return v; };
  await as('Asha Admin'); await p.getByRole('link', { name: 'People' }).click(); await p.getByRole('button', { name: 'Add person' }).click();
  await p.getByLabel('Name').fill('Neha Test'); await p.getByLabel('Email').fill('neha@example.test'); await p.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
  const first = await issued(); await out(); delete sessions['Asha Admin']; await signIn('neha@example.test', first);
  await p.getByRole('button', { name: /^Account:/ }).click(); await p.getByRole('menuitem', { name: 'Change password' }).click();
  await p.getByLabel('Current password').fill(first); await p.getByLabel(/New password/).fill('a-better-one'); await p.getByRole('dialog').getByRole('button', { name: 'Change password' }).click();
  await p.getByText('Your password was changed').waitFor(); await p.getByRole('button', { name: 'Done' }).click(); await p.reload(); await out();
  await as('Asha Admin'); await p.getByRole('link', { name: 'People' }).click(); await p.getByRole('button', { name: 'Reset password for Neha Test' }).click(); await p.getByRole('button', { name: 'Reset password', exact: true }).click();
  const second = await issued(); await out(); delete sessions['Asha Admin']; await signIn('neha@example.test', 'a-better-one'); await p.getByText('not correct').waitFor();
  await signIn('neha@example.test', second); await p.getByRole('button', { name: 'Account: Neha Test' }).waitFor(); await as('Rohan Demo');
});
await step('dashboard looks right, incl. mobile width', async () => {
  await p.goto(URL); await p.getByRole('link', { name: `${T} md` }).waitFor(); await p.screenshot({ path: dir + 'dashboard.png' });
  await p.getByRole('button', { name: 'Table' }).click(); await p.reload(); await p.getByRole('columnheader', { name: 'Title' }).waitFor(); await p.getByRole('link', { name: `${T} md` }).waitFor();
  await p.screenshot({ path: dir + 'dashboard-table.png' }); await p.getByRole('button', { name: 'Cards' }).click();
  await p.setViewportSize({ width: 375, height: 700 }); await p.screenshot({ path: dir + 'mobile.png' });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page scrolls sideways');
  await p.getByRole('link', { name: `${T} md` }).click(); await body.waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'editor scrolls sideways'); await p.setViewportSize({ width: 1200, height: 800 });
});
await step('delete with confirmation', async () => {
  await p.goto(URL);
  for (const n of [`${T} md`, `${T} txt`, T]) {
    await p.getByRole('button', { name: `Actions for ${n}`, exact: true }).click(); await p.getByRole('menuitem', { name: 'Delete' }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Delete' }).click(); await p.getByRole('dialog').waitFor({ state: 'detached' });
  }
  await p.reload(); await p.getByRole('heading', { name: 'My documents' }).waitFor(); await p.waitForLoadState('networkidle'); assert.equal(await p.getByText(T).count(), 0);
});
if (await p.locator('script[src*="assets/index-"]').count()) await step('an outdated page updates itself once', async () => {
  const c = await b.newContext(); const q = await c.newPage(); let loads = 0;
  await q.route(URL, async (r) => {
    loads++; const res = await r.fetch(); const html = await res.text();
    await r.fulfill({ response: res, body: loads === 1 ? html.replace(/(assets\/index-)[\w-]+(\.(js|css))/g, '$1old$2') : html });
  });
  await q.goto(URL); await q.getByRole('heading', { name: 'Sign in' }).waitFor(); await q.waitForLoadState('networkidle'); assert.equal(loads, 2); await c.close();
});
const unexpected = logs.filter((l) => !l.startsWith('Failed to load resource')); // refused requests are part of the test
console.log('unexpected console errors:', unexpected); await b.close(); process.exit(unexpected.length ? 1 : 0);
