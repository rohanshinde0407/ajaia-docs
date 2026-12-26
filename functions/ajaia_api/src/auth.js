'use strict';

const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { HttpError } = require('./errors');

const derive = promisify(scrypt);
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 5;
// ponytail: short per-account pause; add per-IP limits if password guessing becomes a real problem.
const LOCK_MS = 60 * 1000;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const newPassword = () => randomBytes(12).toString('base64url');

async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64url')}:${(await derive(password, salt, 32)).toString('base64url')}`;
}

const DUMMY = `${'A'.repeat(22)}:${'A'.repeat(43)}`;

async function verifyPassword(password, stored) {
  // Unknown accounts do the same work, so response time does not reveal which emails exist.
  const [salt, hash] = (stored || DUMMY).split(':').map((part) => Buffer.from(part, 'base64url'));
  const matches = timingSafeEqual(await derive(password, salt, 32), hash);
  return matches && Boolean(stored);
}

/** Only a hash of the token is stored, so a leaked database cannot be used to sign in. */
async function startSession(store, userId) {
  const token = randomBytes(32).toString('base64url');
  await store.createSession(hashToken(token), userId, Date.now() + SESSION_MS);
  return token;
}

async function signIn(store, { email, password }) {
  const user = (await store.listProfiles()).find((p) => p.email.toLowerCase() === email);
  const login = user ? await store.getLogin(user.id) : null;
  if (login && login.lockedUntil > Date.now()) {
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Wait a minute and try again.');
  }
  if (!(await verifyPassword(password, login?.passwordHash))) {
    if (user) {
      const failed = login.failed + 1;
      const locked = failed >= MAX_FAILURES;
      await store.recordFailures(user.id, locked ? 0 : failed, locked ? Date.now() + LOCK_MS : 0);
    }
    throw new HttpError(401, 'BAD_LOGIN', 'The email or password is not correct.');
  }
  if (!user.active) throw new HttpError(403, 'ACCESS_BLOCKED', 'Your access has been turned off. Contact an admin.');
  if (login.failed || login.lockedUntil) await store.recordFailures(user.id, 0, 0);
  return { token: await startSession(store, user.id), user };
}

/** Returns the signed-in user's ID, or null. */
async function sessionUserId(store, token) {
  if (!token) return null;
  const session = await store.getSession(hashToken(token));
  return session && session.expiresAt > Date.now() ? session.userId : null;
}

module.exports = { hashPassword, verifyPassword, hashToken, newPassword, startSession, signIn, sessionUserId };
