'use strict';

const { createApp } = require('../src/app');
const { createMemoryStore } = require('./memory-store');

const store = createMemoryStore();
const port = Number(process.env.PORT) || 3901;
createApp({ getStore: () => store }).listen(port, '127.0.0.1', () =>
  console.log(`API on http://127.0.0.1:${port} using IN-MEMORY data (not Catalyst)`));
