'use strict';

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const badRequest = (message, code = 'VALIDATION_ERROR') => new HttpError(400, code, message);
const forbidden = (message) => new HttpError(403, 'FORBIDDEN', message);
const tooLarge = (message) => new HttpError(413, 'TOO_LARGE', message);
// Same response for "missing" and "no access", so private documents are not revealed.
const documentNotFound = () =>
  new HttpError(404, 'NOT_FOUND', 'This document does not exist or you do not have access to it.');

module.exports = { HttpError, badRequest, forbidden, tooLarge, documentNotFound };
