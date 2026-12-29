const { createRequestHandler } = require('expo-server/adapter/vercel');

/** Vercel sends every address that is not a file here, and the exported app answers it. */
module.exports = createRequestHandler({
  build: require('path').join(__dirname, '../dist/server'),
});
