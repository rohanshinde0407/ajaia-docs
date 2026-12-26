'use strict';

const { z } = require('zod');
const { badRequest, tooLarge } = require('./errors');

const MAX_TITLE = 150;
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_CONTENT_BYTES = 5 * 1024 * 1024;
const MAX_DEPTH = 60;

const title = z
  .string({ error: 'Please enter a document title.' })
  .trim()
  .min(1, 'Please enter a document title.')
  .max(MAX_TITLE, `Title must be ${MAX_TITLE} characters or fewer.`);
const email = z.string({ error: 'Please enter a valid email address.' }).trim().toLowerCase()
  .pipe(z.email('Please enter a valid email address.').max(255));
const displayName = z.string({ error: 'Please enter a name.' }).trim().min(1, 'Please enter a name.')
  .max(100, 'Name must be 100 characters or fewer.');
const userRole = z.enum(['admin', 'editor', 'viewer'], { error: 'Role must be admin, editor or viewer.' });
const permission = z.enum(['viewer', 'editor'], { error: 'Permission must be viewer or editor.' });

const newPassword = z.string({ error: 'Please enter a new password.' })
  .min(10, 'Use at least 10 characters.').max(200, 'Use 200 characters or fewer.');

const schemas = {
  login: z.object({
    email: z.string({ error: 'Please enter your email.' }).trim().toLowerCase().min(1, 'Please enter your email.').max(255),
    password: z.string({ error: 'Please enter your password.' }).min(1, 'Please enter your password.').max(200),
  }),
  changePassword: z.object({
    currentPassword: z.string({ error: 'Please enter your current password.' }).min(1, 'Please enter your current password.').max(200),
    newPassword,
  }),
  id: z.string().regex(/^\d{1,19}$/),
  create: z.object({ title: title.optional() }),
  update: z
    .object({ title: title.optional(), content: z.unknown().optional() })
    .refine((b) => b.title !== undefined || b.content !== undefined, 'Nothing to update.'),
  share: z.object({ email, permission }),
  createUser: z.object({ displayName, email, role: userRole }),
  updateUser: z
    .object({ role: userRole.optional(), active: z.boolean().optional() })
    .refine((b) => b.role !== undefined || b.active !== undefined, 'Nothing to update.'),
  permission: z.object({ permission }),
  import: z.object({
    fileName: z.string({ error: 'A file name is required.' }).trim().min(1, 'A file name is required.').max(255),
    text: z.string({ error: 'The file could not be read as text.' }),
  }),
};

function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (!result.success) throw badRequest(result.error.issues[0].message);
  return result.data;
}

const NODES = new Set([
  'doc', 'paragraph', 'text', 'heading', 'bulletList', 'orderedList', 'listItem',
  'blockquote', 'codeBlock', 'horizontalRule', 'hardBreak',
  'taskList', 'taskItem', 'table', 'tableRow', 'tableCell', 'tableHeader',
]);
const MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'link', 'textStyle']);
const ALIGNMENTS = [undefined, null, 'left', 'center', 'right', 'justify'];
const isSafeUrl = (href) => typeof href === 'string' && /^(https?:\/\/|mailto:)/i.test(href);
// These values end up inside a style attribute, so nothing may close or start a declaration.
const isSafeStyle = (v) => v == null || (typeof v === 'string' && /^[^;:{}<>\\]{0,200}$/.test(v));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function isValidNode(node, depth) {
  if (depth > MAX_DEPTH || !isObject(node) || !NODES.has(node.type)) return false;
  if (depth > 0 === (node.type === 'doc')) return false;
  if (node.type === 'text' && (typeof node.text !== 'string' || !node.text)) return false;
  if (node.type === 'heading' && ![1, 2, 3, 4, 5, 6].includes(node.attrs?.level)) return false;
  if (!ALIGNMENTS.includes(node.attrs?.textAlign)) return false;
  const widths = node.attrs?.colwidth;
  if (widths != null && !(Array.isArray(widths) && widths.every(Number.isFinite))) return false;
  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks)) return false;
    for (const mark of node.marks) {
      if (!isObject(mark) || !MARKS.has(mark.type)) return false;
      if (mark.type === 'link' && !isSafeUrl(mark.attrs?.href)) return false;
      if (mark.type === 'textStyle' && !Object.values(mark.attrs ?? {}).every(isSafeStyle)) return false;
    }
  }
  if (node.content === undefined) return true;
  return Array.isArray(node.content) && node.content.every((child) => isValidNode(child, depth + 1));
}

/** Validates Tiptap JSON and returns the exact string to store. */
function serializeContent(content) {
  if (!isValidNode(content, 0)) throw badRequest('The document content is not in a supported format.');
  const json = JSON.stringify(content);
  if (Buffer.byteLength(json) > MAX_CONTENT_BYTES) throw tooLarge('This document is too large to save.');
  return json;
}

module.exports = { schemas, parse, serializeContent, isSafeUrl, MAX_TITLE, MAX_IMPORT_BYTES };
