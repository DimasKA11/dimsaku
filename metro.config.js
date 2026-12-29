const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

config.resolver.sourceExts.push('sql');

// Metro can read its whole cache at once, for every open screen. Windows allows 8192 open files
// per program, and past that the dev server fails with "EMFILE: too many open files".
const MAX_READS = 500;
for (const store of config.cacheStores) {
  const get = store.get.bind(store);
  const waiting = [];
  let reading = 0;
  store.get = async (key) => {
    if (reading < MAX_READS) reading++;
    else await new Promise((resolve) => waiting.push(resolve));
    try {
      return await get(key);
    } finally {
      // Hand the place to the next in line, or free it.
      if (waiting.length) waiting.shift()();
      else reading--;
    }
  };
}

module.exports = withNativeWind(config, { input: './src/global.css' });
