'use strict';

const catalyst = require('zcatalyst-sdk-node');
const { createApp } = require('./src/app');
const { createCatalystStore } = require('./src/catalyst-store');

// Admin scope: there are no Catalyst logins, so this function is the only gate to the data.
module.exports = createApp({
  getStore: (req) =>
    createCatalystStore(catalyst.initialize(req, { scope: 'admin' }), process.env.STRATUS_BUCKET),
});
