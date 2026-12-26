'use strict';

const { randomBytes, scryptSync } = require('node:crypto');

// Works only against this in-memory store, never against Catalyst.
const LOCAL_PASSWORD = 'local-demo-only';
const salt = randomBytes(16);
const localHash = `${salt.toString('base64url')}:${scryptSync(LOCAL_PASSWORD, salt, 32).toString('base64url')}`;

/** In-memory stand-in for the Catalyst store. Used by tests and `npm run dev`; data is lost on exit. */
function createMemoryStore() {
  let next = 100;
  const newId = () => String(++next);
  const docs = new Map();
  const objects = new Map();
  const shares = new Map();
  const profiles = [
    { id: '1', displayName: 'Rohan Demo', email: 'rohan@example.test', role: 'editor', active: true },
    { id: '2', displayName: 'Amit Demo', email: 'amit@example.test', role: 'editor', active: true },
    { id: '3', displayName: 'Priya Demo', email: 'priya@example.test', role: 'editor', active: true },
    { id: '4', displayName: 'Asha Admin', email: 'admin@example.test', role: 'admin', active: true },
  ];
  const logins = new Map(profiles.map((p) => [p.id, { passwordHash: localHash, failed: 0, lockedUntil: 0 }]));
  const sessions = new Map();
  const newest = (a, b) => b.updatedAt - a.updatedAt;
  const all = (map, test) => [...map.values()].filter(test);
  return {
    objects,
    listProfiles: async () => [...profiles],
    getLogin: async (userId) => logins.get(userId),
    async recordFailures(userId, failed, lockedUntil) { Object.assign(logins.get(userId), { failed, lockedUntil }); },
    async setPassword(userId, passwordHash) {
      logins.set(userId, { passwordHash, failed: 0, lockedUntil: 0 });
      for (const [key, s] of sessions) if (s.userId === userId) sessions.delete(key);
    },
    async createSession(tokenHash, userId, expiresAt) { sessions.set(tokenHash, { userId, expiresAt }); },
    getSession: async (tokenHash) => sessions.get(tokenHash) || null,
    async deleteSession(tokenHash) { sessions.delete(tokenHash); },
    async createProfile({ passwordHash, ...user }) {
      const profile = { id: newId(), ...user, active: true };
      profiles.push(profile);
      logins.set(profile.id, { passwordHash, failed: 0, lockedUntil: 0 });
      return profile;
    },
    async updateProfile(profile, changes) {
      const updated = { ...profile, ...changes };
      profiles[profiles.findIndex((p) => p.id === profile.id)] = updated;
      return updated;
    },
    listAllDocuments: async () => [...docs.values()].sort(newest),
    listOwned: async (userId) => all(docs, (d) => d.ownerId === userId).sort(newest),
    listShared: async (userId) =>
      all(shares, (s) => s.userId === userId)
        .map((s) => ({ doc: docs.get(s.documentId), permission: s.permission }))
        .sort((a, b) => newest(a.doc, b.doc)),
    getDocument: async (docId) => docs.get(docId) || null,
    readContent: async (doc) => JSON.parse(objects.get(doc.contentKey)),
    async createDocument({ ownerId, title, json, source }) {
      const docId = newId();
      const now = Date.now();
      const doc = {
        id: docId, ownerId, title, contentKey: `${docId}/content.json`,
        sourceKey: source ? `${docId}/source${source.extension}` : null,
        sourceName: source?.name || null, createdAt: now, updatedAt: now,
      };
      objects.set(doc.contentKey, json);
      if (source) objects.set(doc.sourceKey, source.text);
      docs.set(docId, doc);
      return doc;
    },
    async updateDocument(doc, { title, json }) {
      if (json !== undefined) objects.set(doc.contentKey, json);
      const updated = { ...doc, title: title ?? doc.title, updatedAt: Date.now() };
      docs.set(doc.id, updated);
      return updated;
    },
    async deleteDocument(doc) {
      docs.delete(doc.id);
      objects.delete(doc.contentKey);
      objects.delete(doc.sourceKey);
      for (const s of all(shares, (x) => x.documentId === doc.id)) shares.delete(s.id);
    },
    getShare: async (docId, userId) =>
      all(shares, (s) => s.documentId === docId && s.userId === userId)[0] || null,
    listShares: async (docId) => all(shares, (s) => s.documentId === docId),
    async upsertShare(docId, userId, permission) {
      const existing = all(shares, (s) => s.documentId === docId && s.userId === userId)[0];
      const share = { id: existing?.id || newId(), documentId: docId, userId, permission };
      shares.set(share.id, share);
      return share;
    },
    async updateShare(share, permission) {
      const updated = { ...share, permission };
      shares.set(share.id, updated);
      return updated;
    },
    deleteShare: async (share) => { shares.delete(share.id); },
  };
}

module.exports = { createMemoryStore, LOCAL_PASSWORD };
