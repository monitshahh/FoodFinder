// Vercel Function entry. Vercel runs this file for every /api/* request (see the rewrite in vercel.json).
// It exports the same Express app that backend/server.js serves locally, so there is one implementation of the API.
const { createApp } = require('../backend/app');

module.exports = createApp();
