/**
 * Root-Safe Dynamic Chunk Loader for 《道渊 5.5》 SillyTavern Native Extension.
 * Anchors all relative module paths strictly against the extension root directory
 * (`new URL('../', import.meta.url)`), ensuring zero path drift across both global
 * `public/scripts/extensions/third-party/daoyuan-mystic-eye/` and multi-user
 * `data/<user>/extensions/daoyuan-mystic-eye/` installations, as well as AIS preview.
 */

export const EXT_ROOT_URL = new URL('../', import.meta.url);

const chunkPromiseCache = new Map();
const preloadedModuleFactories = new Map();

/**
 * Allows isomorphic host environments (e.g. Vite preview or Node unit tests)
 * to pre-register module loaders while keeping SillyTavern native ESM 100% pure.
 * @param {Record<string, () => Promise<any> | any>} factories
 */
export function registerPreloadedExtensionChunks(factories) {
  if (!factories || typeof factories !== 'object') return;
  for (const [rawKey, loader] of Object.entries(factories)) {
    const cleanKey = String(rawKey || '').replace(/^\.?\/+/, '');
    if (cleanKey && typeof loader === 'function') {
      preloadedModuleFactories.set(cleanKey, loader);
    }
  }
}

/**
 * Resolves a root-relative path inside `daoyuan-mystic-eye/` to an absolute URL string.
 * @param {string} rootRelPath e.g. 'modules/userSystemWidgets.js' or 'settings.html'
 * @returns {string}
 */
export function resolveExtensionAssetUrl(rootRelPath) {
  const cleanRelPath = String(rootRelPath || '').replace(/^\.?\/+/, '');
  return new URL(cleanRelPath, EXT_ROOT_URL).href;
}

/**
 * Dynamically imports an extension chunk once and caches the resolved module namespace.
 * @param {string} rootRelPath e.g. 'modules/userSystemWidgets.js'
 * @returns {Promise<any>}
 */
export function importExtensionChunk(rootRelPath) {
  const cleanRelPath = String(rootRelPath || '').replace(/^\.?\/+/, '');
  if (!cleanRelPath) {
    return Promise.reject(new Error('importExtensionChunk requires a non-empty rootRelPath'));
  }
  if (chunkPromiseCache.has(cleanRelPath)) {
    return chunkPromiseCache.get(cleanRelPath);
  }

  const preloadedFactory = preloadedModuleFactories.get(cleanRelPath);
  const loadPromise = (
    preloadedFactory
      ? Promise.resolve().then(() => preloadedFactory())
      : import(/* @vite-ignore */ new URL(cleanRelPath, EXT_ROOT_URL).href)
  ).catch((err) => {
    chunkPromiseCache.delete(cleanRelPath);
    throw err;
  });

  chunkPromiseCache.set(cleanRelPath, loadPromise);
  return loadPromise;
}

/**
 * Returns the list of chunk keys currently loaded/cached in memory.
 * @returns {string[]}
 */
export function getLoadedChunkNames() {
  return Array.from(chunkPromiseCache.keys());
}

/**
 * Convenience dynamic loader for the five-layer Portrait Manager module.
 * @returns {Promise<any>}
 */
export function loadPortraitManager() {
  return importExtensionChunk('modules/portraitManager.js');
}

