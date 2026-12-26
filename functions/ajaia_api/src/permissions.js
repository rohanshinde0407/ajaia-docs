'use strict';

const { documentNotFound, forbidden } = require('./errors');

const ALLOWED = {
  read: ['owner', 'editor', 'viewer'],
  edit: ['owner', 'editor'],
  own: ['owner'],
};

const DENIED_MESSAGE = {
  edit: 'You do not have permission to edit this document.',
  own: 'Only the document owner can do this.',
};

/** A person whose workspace role is Viewer can only read, whatever they own or were given. */
const effectiveRole = (user, role) => (role && user.role === 'viewer' ? 'viewer' : role);

/** Loads a document and checks that the user may perform the action ('read' | 'edit' | 'own'). */
async function requireAccess(store, documentId, user, action) {
  const doc = await store.getDocument(documentId);
  if (!doc) throw documentNotFound();
  const granted =
    doc.ownerId === user.id ? 'owner' : (await store.getShare(doc.id, user.id))?.permission;
  const role = effectiveRole(user, granted);
  if (!ALLOWED.read.includes(role)) throw documentNotFound();
  if (!ALLOWED[action].includes(role)) throw forbidden(DENIED_MESSAGE[action]);
  return { doc, role };
}

/** Owners manage sharing on their documents; admins manage it on any document. */
async function requireSharingAccess(store, documentId, user) {
  if (user.role !== 'admin') return (await requireAccess(store, documentId, user, 'own')).doc;
  const doc = await store.getDocument(documentId);
  if (!doc) throw documentNotFound();
  return doc;
}

function requireAdmin(user) {
  if (user.role !== 'admin') throw forbidden('Only an admin can do this.');
}

function requireCanCreate(user) {
  if (user.role === 'viewer') throw forbidden('Your access is view only. Ask an admin for Editor access.');
}

module.exports = { requireAccess, requireSharingAccess, requireAdmin, requireCanCreate, effectiveRole };
