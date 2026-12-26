'use strict';

const { randomUUID } = require('node:crypto');
const { text: readStream } = require('node:stream/consumers');

// ZCQL returns at most 300 rows per query.
// ponytail: one page only, so a user sees their 300 newest documents; add paging when that is not enough.
const LIMIT = 300;
const DOC_COLUMNS = 'ROWID, owner_id, title, content_key, source_key, source_name, created_at, updated_at';
const SHARE_COLUMNS = 'ROWID, document_id, shared_with_user_id, permission';

const PROFILE_COLUMNS = 'ROWID, display_name, email, role, status';
const toProfile = (r) => ({
  id: String(r.ROWID),
  displayName: r.display_name,
  email: r.email,
  role: r.role || 'viewer', // least access if the column was never set
  active: r.status === 'active',
});
const toDoc = (r) => ({
  id: String(r.ROWID),
  ownerId: String(r.owner_id),
  title: r.title,
  contentKey: r.content_key,
  sourceKey: r.source_key || null,
  sourceName: r.source_name || null,
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});
const toShare = (r) => ({
  id: String(r.ROWID),
  documentId: String(r.document_id),
  userId: String(r.shared_with_user_id),
  permission: r.permission,
});

/** ZCQL has no bind parameters, so only checked numeric IDs and hex hashes are placed in a query. */
function id(value) {
  if (!/^\d{1,19}$/.test(String(value))) throw new TypeError('Invalid record ID');
  return String(value);
}

function sha256(value) {
  if (!/^[0-9a-f]{64}$/.test(value)) throw new TypeError('Invalid token hash');
  return value;
}

/** Metadata lives in Data Store; document content and imported files live in Stratus. */
function createCatalystStore(app, bucketName) {
  if (!bucketName) throw new Error('STRATUS_BUCKET is not configured');
  const table = (name) => app.datastore().table(name);
  const bucket = app.stratus().bucket(bucketName);

  async function query(tableName, sql) {
    const rows = await app.zcql().executeZCQLQuery(sql);
    return rows.map((row) => row[tableName]);
  }

  const put = (key, body, contentType) =>
    bucket.putObject(key, Buffer.from(body, 'utf8'), { overwrite: true, contentType });

  async function removeObjects(keys) {
    const results = await Promise.allSettled(keys.filter(Boolean).map((key) => bucket.deleteObject(key)));
    for (const r of results) {
      if (r.status === 'rejected') console.error('Stratus cleanup failed', r.reason?.message);
    }
  }

  const store = {
    async listProfiles() {
      return (await query('profiles',
        `SELECT ${PROFILE_COLUMNS} FROM profiles ORDER BY ROWID ASC LIMIT ${LIMIT}`)).map(toProfile);
    },

    async createProfile({ displayName, email, role, passwordHash }) {
      return toProfile(await table('profiles').insertRow({
        display_name: displayName, email, role, status: 'active', password_hash: passwordHash,
      }));
    },

    async getLogin(userId) {
      const [row] = await query('profiles',
        `SELECT password_hash, failed_logins, locked_until FROM profiles WHERE ROWID = ${id(userId)}`);
      return row && {
        passwordHash: row.password_hash,
        failed: Number(row.failed_logins || 0),
        lockedUntil: Number(row.locked_until || 0),
      };
    },

    async recordFailures(userId, failed, lockedUntil) {
      await table('profiles').updateRow({ ROWID: id(userId), failed_logins: failed, locked_until: lockedUntil });
    },

    /** Changing a password signs the person out everywhere. */
    async setPassword(userId, passwordHash) {
      await table('profiles').updateRow({ ROWID: id(userId), password_hash: passwordHash, failed_logins: 0, locked_until: 0 });
      await app.zcql().executeZCQLQuery(`DELETE FROM sessions WHERE user_id = ${id(userId)}`);
    },

    async createSession(tokenHash, userId, expiresAt) {
      await app.zcql().executeZCQLQuery(
        `DELETE FROM sessions WHERE user_id = ${id(userId)} AND expires_at < ${Date.now()}`);
      await table('sessions').insertRow({ token_hash: tokenHash, user_id: id(userId), expires_at: expiresAt });
    },

    async getSession(tokenHash) {
      const [row] = await query('sessions',
        `SELECT ROWID, user_id, expires_at FROM sessions WHERE token_hash = '${sha256(tokenHash)}'`);
      return row ? { id: String(row.ROWID), userId: String(row.user_id), expiresAt: Number(row.expires_at) } : null;
    },

    async deleteSession(tokenHash) {
      const session = await store.getSession(tokenHash);
      if (session) await table('sessions').deleteRow(session.id);
    },

    async updateProfile(profile, { role = profile.role, active = profile.active }) {
      await table('profiles').updateRow({ ROWID: profile.id, role, status: active ? 'active' : 'blocked' });
      return { ...profile, role, active };
    },

    async listAllDocuments() {
      return (await query('documents',
        `SELECT ${DOC_COLUMNS} FROM documents ORDER BY updated_at DESC LIMIT ${LIMIT}`)).map(toDoc);
    },

    async listOwned(userId) {
      return (await query('documents',
        `SELECT ${DOC_COLUMNS} FROM documents WHERE owner_id = ${id(userId)} ORDER BY updated_at DESC LIMIT ${LIMIT}`)).map(toDoc);
    },

    async listShared(userId) {
      const shares = (await query('document_shares',
        `SELECT ${SHARE_COLUMNS} FROM document_shares WHERE shared_with_user_id = ${id(userId)} ORDER BY ROWID DESC LIMIT ${LIMIT}`)).map(toShare);
      if (!shares.length) return [];
      const permissions = new Map(shares.map((s) => [s.documentId, s.permission]));
      const docs = (await query('documents',
        `SELECT ${DOC_COLUMNS} FROM documents WHERE ROWID IN (${[...permissions.keys()].map(id).join(',')}) ORDER BY updated_at DESC LIMIT ${LIMIT}`)).map(toDoc);
      return docs.map((doc) => ({ doc, permission: permissions.get(doc.id) }));
    },

    async getDocument(documentId) {
      const [row] = await query('documents',
        `SELECT ${DOC_COLUMNS} FROM documents WHERE ROWID = ${id(documentId)}`);
      return row ? toDoc(row) : null;
    },

    async readContent(doc) {
      return JSON.parse(await readStream(await bucket.getObject(doc.contentKey)));
    },

    // Files are written first, so a half-finished create never leaves a document without content.
    async createDocument({ ownerId, title, json, source }) {
      const folder = `documents/${randomUUID()}`;
      const contentKey = `${folder}/content.json`;
      const sourceKey = source ? `${folder}/source${source.extension}` : null;
      const now = Date.now();
      try {
        await put(contentKey, json, 'application/json');
        if (source) await put(sourceKey, source.text, 'text/plain; charset=utf-8');
        const row = await table('documents').insertRow({
          owner_id: id(ownerId),
          title,
          content_key: contentKey,
          ...(source ? { source_key: sourceKey, source_name: source.name } : {}),
          content_bytes: Buffer.byteLength(json),
          created_at: now,
          updated_at: now,
        });
        return toDoc(row);
      } catch (error) {
        await removeObjects([contentKey, sourceKey]);
        throw error;
      }
    },

    async updateDocument(doc, { title, json }) {
      const updatedAt = Date.now();
      if (json !== undefined) await put(doc.contentKey, json, 'application/json');
      await table('documents').updateRow({
        ROWID: doc.id,
        updated_at: updatedAt,
        ...(title !== undefined ? { title } : {}),
        ...(json !== undefined ? { content_bytes: Buffer.byteLength(json) } : {}),
      });
      return { ...doc, title: title ?? doc.title, updatedAt };
    },

    // The row goes first (shares cascade), so access ends even if file cleanup fails.
    async deleteDocument(doc) {
      await table('documents').deleteRow(doc.id);
      await removeObjects([doc.contentKey, doc.sourceKey]);
    },

    async getShare(documentId, userId) {
      const [row] = await query('document_shares',
        `SELECT ${SHARE_COLUMNS} FROM document_shares WHERE share_key = '${id(documentId)}_${id(userId)}'`);
      return row ? toShare(row) : null;
    },

    async listShares(documentId) {
      return (await query('document_shares',
        `SELECT ${SHARE_COLUMNS} FROM document_shares WHERE document_id = ${id(documentId)} ORDER BY ROWID ASC LIMIT ${LIMIT}`)).map(toShare);
    },

    async upsertShare(documentId, userId, permission) {
      const existing = await store.getShare(documentId, userId);
      if (existing) return store.updateShare(existing, permission);
      const now = Date.now();
      try {
        return toShare(await table('document_shares').insertRow({
          document_id: id(documentId),
          shared_with_user_id: id(userId),
          share_key: `${id(documentId)}_${id(userId)}`,
          permission,
          created_at: now,
          updated_at: now,
        }));
      } catch (error) {
        // The unique share_key rejects a simultaneous duplicate; update that one instead.
        const raced = await store.getShare(documentId, userId);
        if (!raced) throw error;
        return store.updateShare(raced, permission);
      }
    },

    async updateShare(share, permission) {
      await table('document_shares').updateRow({ ROWID: share.id, permission, updated_at: Date.now() });
      return { ...share, permission };
    },

    async deleteShare(share) {
      await table('document_shares').deleteRow(share.id);
    },
  };
  return store;
}

module.exports = { createCatalystStore };
