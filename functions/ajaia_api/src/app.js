'use strict';

const express = require('express');
const { HttpError, badRequest, documentNotFound } = require('./errors');
const {
  requireAccess, requireSharingAccess, requireAdmin, requireCanCreate, effectiveRole,
} = require('./permissions');
const { schemas, parse, serializeContent } = require('./validation');
const {
  hashPassword, hashToken, newPassword, sessionUserId, signIn, startSession, verifyPassword,
} = require('./auth');
const { importFile } = require('./importer');

const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] };

function createApp({ getStore }) {
  const app = express();
  app.disable('x-powered-by');

  // CORS is handled by Catalyst's allowed-domains setting. Adding headers here would duplicate them.
  app.use((req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });
  app.use(express.json({ limit: '6mb' }));

  const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

  app.get('/health', (req, res) => ok(res, { status: 'ok' }));

  app.use(async (req, res, next) => {
    req.store = getStore(req);
    next();
  });

  app.post('/auth/login', async (req, res) =>
    ok(res, await signIn(req.store, parse(schemas.login, req.body))));

  // Everything below needs a valid session. Identity always comes from it, never from the request body.
  app.use(async (req, res, next) => {
    const [profiles, userId] = await Promise.all([
      req.store.listProfiles(),
      sessionUserId(req.store, req.get('X-Session')),
    ]);
    req.profiles = profiles;
    req.user = userId && profiles.find((p) => p.id === userId);
    if (!req.user) throw new HttpError(401, 'NO_SESSION', 'Your session has ended. Please sign in again.');
    next();
  });

  app.post('/auth/logout', async (req, res) => {
    await req.store.deleteSession(hashToken(req.get('X-Session')));
    ok(res, null);
  });

  app.use((req, res, next) => {
    if (!req.user.active) {
      throw new HttpError(403, 'ACCESS_BLOCKED', 'Your access has been turned off. Contact an admin.');
    }
    next();
  });

  app.get('/auth/me', (req, res) => ok(res, { user: req.user, people: req.profiles }));

  app.post('/auth/password', async (req, res) => {
    const { currentPassword, newPassword: next } = parse(schemas.changePassword, req.body);
    const { passwordHash } = await req.store.getLogin(req.user.id);
    if (!(await verifyPassword(currentPassword, passwordHash))) throw badRequest('Your current password is not correct.');
    await req.store.setPassword(req.user.id, await hashPassword(next));
    ok(res, { token: await startSession(req.store, req.user.id) });
  });

  app.param('id', (req, res, next, value) =>
    next(schemas.id.safeParse(value).success ? undefined : documentNotFound()));

  const profile = (req, userId) => {
    const p = req.profiles.find((x) => x.id === userId);
    return p ? { id: p.id, displayName: p.displayName, email: p.email } : null;
  };
  const present = (req, doc, role) => ({
    id: doc.id,
    title: doc.title,
    owner: profile(req, doc.ownerId),
    role,
    sourceName: doc.sourceName,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  });
  const presentShare = (req, share) => ({
    id: share.id,
    permission: share.permission,
    user: profile(req, share.userId),
  });

  app.get('/documents', async (req, res) => {
    const [owned, shared] = await Promise.all([
      req.store.listOwned(req.user.id),
      req.store.listShared(req.user.id),
    ]);
    ok(res, {
      owned: owned.map((doc) => present(req, doc, effectiveRole(req.user, 'owner'))),
      shared: shared.map(({ doc, permission }) => present(req, doc, effectiveRole(req.user, permission))),
    });
  });

  app.post('/documents', async (req, res) => {
    requireCanCreate(req.user);
    const { title = 'Untitled document' } = parse(schemas.create, req.body);
    const doc = await req.store.createDocument({
      ownerId: req.user.id, title, json: serializeContent(EMPTY_DOC),
    });
    ok(res, present(req, doc, 'owner'), 201);
  });

  app.post('/import', async (req, res) => {
    requireCanCreate(req.user);
    const file = parse(schemas.import, req.body);
    const { title, content, extension } = importFile(file);
    const doc = await req.store.createDocument({
      ownerId: req.user.id,
      title,
      json: serializeContent(content),
      source: { name: file.fileName, extension, text: file.text },
    });
    ok(res, present(req, doc, 'owner'), 201);
  });

  app.get('/documents/:id', async (req, res) => {
    const { doc, role } = await requireAccess(req.store, req.params.id, req.user, 'read');
    ok(res, { ...present(req, doc, role), content: await req.store.readContent(doc) });
  });

  app.patch('/documents/:id', async (req, res) => {
    const body = parse(schemas.update, req.body);
    // Renaming is owner-only; editing content is open to editors.
    const { doc, role } = await requireAccess(
      req.store, req.params.id, req.user, body.title !== undefined ? 'own' : 'edit');
    const json = body.content !== undefined ? serializeContent(body.content) : undefined;
    ok(res, present(req, await req.store.updateDocument(doc, { title: body.title, json }), role));
  });

  app.delete('/documents/:id', async (req, res) => {
    const { doc } = await requireAccess(req.store, req.params.id, req.user, 'own');
    await req.store.deleteDocument(doc);
    ok(res, { id: doc.id });
  });

  app.get('/documents/:id/shares', async (req, res) => {
    const doc = await requireSharingAccess(req.store, req.params.id, req.user);
    ok(res, (await req.store.listShares(doc.id)).map((s) => presentShare(req, s)));
  });

  app.post('/documents/:id/shares', async (req, res) => {
    const doc = await requireSharingAccess(req.store, req.params.id, req.user);
    const { email, permission } = parse(schemas.share, req.body);
    const recipient = req.profiles.find((p) => p.email.toLowerCase() === email);
    if (!recipient) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'No registered user was found with that email address.');
    }
    if (recipient.id === doc.ownerId) throw badRequest('This person already owns the document.');
    if (!recipient.active) throw badRequest('This person’s access is turned off. An admin can turn it back on.');
    ok(res, presentShare(req, await req.store.upsertShare(doc.id, recipient.id, permission)), 201);
  });

  async function findShare(req) {
    const doc = await requireSharingAccess(req.store, req.params.id, req.user);
    const share = (await req.store.listShares(doc.id)).find((s) => s.id === req.params.shareId);
    if (!share) throw new HttpError(404, 'SHARE_NOT_FOUND', 'This person no longer has access.');
    return share;
  }

  app.patch('/documents/:id/shares/:shareId', async (req, res) => {
    const share = await findShare(req);
    const { permission } = parse(schemas.permission, req.body);
    ok(res, presentShare(req, await req.store.updateShare(share, permission)));
  });

  app.delete('/documents/:id/shares/:shareId', async (req, res) => {
    const share = await findShare(req);
    await req.store.deleteShare(share);
    ok(res, { id: share.id });
  });

  app.use('/admin', (req, res, next) => {
    requireAdmin(req.user);
    next();
  });

  function findPerson(req) {
    const target = req.profiles.find((p) => p.id === req.params.userId);
    if (!target) throw new HttpError(404, 'USER_NOT_FOUND', 'This person no longer exists.');
    // Admins cannot demote or block themselves, so the workspace always keeps an admin.
    if (target.id === req.user.id) throw badRequest('You cannot change your own access here.');
    return target;
  }

  app.post('/admin/users', async (req, res) => {
    const user = parse(schemas.createUser, req.body);
    if (req.profiles.some((p) => p.email.toLowerCase() === user.email)) {
      throw new HttpError(409, 'EMAIL_IN_USE', 'Someone with this email address already exists.');
    }
    // Shown to the admin once; only its hash is stored.
    const temporaryPassword = newPassword();
    const created = await req.store.createProfile({ ...user, passwordHash: await hashPassword(temporaryPassword) });
    ok(res, { user: created, temporaryPassword }, 201);
  });

  app.post('/admin/users/:userId/password', async (req, res) => {
    const target = findPerson(req);
    const temporaryPassword = newPassword();
    await req.store.setPassword(target.id, await hashPassword(temporaryPassword));
    ok(res, { temporaryPassword });
  });

  app.patch('/admin/users/:userId', async (req, res) => {
    ok(res, await req.store.updateProfile(findPerson(req), parse(schemas.updateUser, req.body)));
  });

  // Titles and owners only: admins can manage who has access, but reading still needs a share.
  app.get('/admin/documents', async (req, res) =>
    ok(res, (await req.store.listAllDocuments()).map((doc) => present(req, doc, null))));

  app.use((req, res, next) => next(new HttpError(404, 'NOT_FOUND', 'Not found.')));

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    let e = error;
    if (error.type === 'entity.too.large') e = new HttpError(413, 'TOO_LARGE', 'This request is too large.');
    else if (error.type === 'entity.parse.failed') e = badRequest('The request is not valid JSON.');
    if (!(e instanceof HttpError)) {
      console.error(req.method, req.path, error);
      e = new HttpError(500, 'SERVER_ERROR', 'Something went wrong. Please try again.');
    }
    res.status(e.status).json({ success: false, error: { code: e.code, message: e.message } });
  });

  return app;
}

module.exports = { createApp };
