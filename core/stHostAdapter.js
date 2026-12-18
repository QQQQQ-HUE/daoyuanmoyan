/**
 * Native SillyTavern Host Bridge Adapter (`stHostAdapter.js`) for 《道渊 5.5》 v1.3.0.
 *
 * Strict Host Isolation & Anti-Blank Guarantees:
 *  - Zero relative host script imports! Resolves via `window.SillyTavern?.getContext()`,
 *    `window.Mvu`, and `window.TavernHelper`.
 *  - Zero chat input box DOM writes!
 *  - Latest-Valid-Floor Anti-Blank Anchoring: Removes manual historical floor stepping; when the user just sent
 *    a message or AI is currently streaming and the trailing floor lacks a valid `stat_data.主角` snapshot,
 *    automatically reverse-scans backward to anchor on the most recent floor with valid MVU state (falling back to
 *    chat-level MVU variables on opening turn 0), preventing any mid-generation blank flash.
 *  - Built-in Independent Extra-Model Sidecar Engine integration (`extraApiEngine.js`) with non-destructive cache
 *    merging and 180s reasoning-model timeout tolerance.
 */

import { loadPortraitManager } from './chunkLoader.js';
import {
  createExtraApiEngine,
  getExtraApiProviderLabel,
  invokeSilentStGeneration,
  normalizeExtraApiConfig,
  parseExtraModelSidecarOutput,
  sanitizeExtraApiForPublic,
  validateExtraApiCredentials,
} from './extraApiEngine.js';
import {
  DEFAULT_EXTENSION_SETTINGS,
  DEFAULT_USER_PORTRAITS,
  EXT_SETTINGS_NAMESPACE,
  ensureAndMigrateExtensionSettings,
  normalizeUserDefaultPortraitsSettings,
} from './legacyMigration.js';
import {
  buildImmediateL2ActionMessages,
  buildLivePayloadPreview,
  buildMainChatTransientInjections,
  compileWidgetPromptsForChannel,
  importPromptManagerConfigJson,
  inspectAvailableTavernPresets,
  normalizePromptManagerConfig,
  readTavernPresetByName,
  resetCorePromptEntries,
  resetWidgetPromptToDefault,
} from './promptManager.js';
import {
  collectRecentCharacterSidecars,
  injectTransientMainChatPrompts,
  isDaoyuanCardActive,
  normalizeStatDataTree,
  parseMysticEyeSidecarFromText,
  purifyMysticEyeDomNodes,
  syncExtensionPromptWithHost,
} from './s012Protocol.js';
import {
  L2_WIDGET_METADATA_KEY,
  dispatchL2WidgetsRollbackFloor,
  dispatchL2WidgetsSidecarIngest,
  getL2WidgetCrossRealmLink,
  getL2WidgetDebugForceUnlock,
  listL2Widgets,
  mutateStatDataSafe,
  setL2WidgetCrossRealmLink,
  setL2WidgetDebugForceUnlock,
  setL2WidgetEnabled,
} from '../modules/l2WidgetRegistry.js';
import {
  applyDifficultyUpgrade,
  applyFloorQiyunOpsToStatData,
  buildDifficultyTransientPromptEntry,
  buildFateSummaryView,
  claimLegacyCompanionSeal,
  generateBreakthroughTripleOffer,
  normalizeFateLedger,
  prepareBreakthroughDrawExecution,
  prepareHeartSealExecution,
  prepareRegularStrengthenExecution,
  prunePersistedFateLedgers,
  rollbackFloorQiyunOps,
  stripTrueFortunePrefix,
  syncFateLedgerWithState,
} from './fateProgressionEngine.js';

const FATE_LEDGER_CHAT_META_KEY = 'daoyuan_fate_ledger_v1';

const EXTRA_ANALYSIS_LOCK_TIMEOUT_MS = 180_000;
export const MVU_DEFAULT_SCHEMA_SENTINEL = '没有用别管这个';
const MVU_PERSISTED_FIELDS = [
  'initialized_lorebooks',
  'stat_data',
  'schema',
  'display_data',
  'delta_data',
];

/** @type {WeakMap<object, boolean>} */
const sameOriginWindowAccessCache = new WeakMap();
/** @type {WeakMap<object, any>} */
const safeParentWindowCache = new WeakMap();

/**
 * Classifies browser cross-origin SecurityError exceptions so cross-origin frame probes
 * stay silent while genuine runtime bugs still surface via `console.warn`.
 * @param {any} err
 * @returns {boolean}
 */
export function isCrossOriginSecurityError(err) {
  if (!err) return false;
  const name = String(err?.name || '');
  const msg = String(err?.message || '');
  return (
    name === 'SecurityError' ||
    /blocked a frame with origin|cross-origin|permission denied to access property/i.test(msg)
  );
}

function logUnexpectedFrameError(contextLabel, err) {
  if (isCrossOriginSecurityError(err)) return;
  console.warn(`[stHostAdapter] ${contextLabel}:`, err);
}

function isWindowSameOriginAccessible(w) {
  if (!w || typeof w !== 'object') return false;
  if (sameOriginWindowAccessCache.has(w)) {
    return sameOriginWindowAccessCache.get(w) === true;
  }
  try {
    void w.Mvu;
    void w.TavernHelper;
    void w.document;
    sameOriginWindowAccessCache.set(w, true);
    return true;
  } catch (err) {
    sameOriginWindowAccessCache.set(w, false);
    logUnexpectedFrameError('same-origin frame probe failed', err);
    return false;
  }
}

/**
 * Safely probes `win.parent` with per-window WeakMap caching:
 * silently returns `null` on cross-origin `SecurityError`, warns on unexpected errors.
 * @param {any} rootWin
 * @returns {any | null}
 */
export function probeSafeParentWindow(rootWin) {
  if (!rootWin || typeof rootWin !== 'object') return null;
  if (safeParentWindowCache.has(rootWin)) {
    return safeParentWindowCache.get(rootWin);
  }
  let resolvedParent = null;
  try {
    const p = rootWin.parent;
    if (p && p !== rootWin && isWindowSameOriginAccessible(p)) {
      resolvedParent = p;
    }
  } catch (err) {
    logUnexpectedFrameError('parent window probe failed', err);
    resolvedParent = null;
  }
  safeParentWindowCache.set(rootWin, resolvedParent);
  return resolvedParent;
}

function hasValidDaoyuanProtagonistStat(rawStat) {
  if (!rawStat || typeof rawStat !== 'object') return false;
  const hero = rawStat.主角;
  if (!hero || typeof hero !== 'object') return false;
  return (
    Object.keys(hero).some((k) => !k.startsWith('$')) &&
    (hero.姓名 !== undefined ||
      hero.境界 !== undefined ||
      hero.气运 !== undefined ||
      hero.生命 !== undefined)
  );
}

/**
 * Safely enumerates the host window, accessible same-origin parent, plus all accessible
 * same-origin child iframe windows (caching cross-origin SecurityError results via WeakMap).
 * @param {any} [rootWin]
 * @returns {any[]}
 */
export function collectSameOriginWindows(rootWin) {
  const baseWin = rootWin || (typeof window !== 'undefined' ? window : globalThis);
  if (!baseWin) return [];
  const out = [];
  const visited = new Set();
  const queue = [baseWin];

  const parentWin = probeSafeParentWindow(baseWin);
  if (parentWin && parentWin !== baseWin) {
    queue.push(parentWin);
  }

  while (queue.length > 0 && out.length < 32) {
    const w = queue.shift();
    if (!w || visited.has(w)) continue;
    visited.add(w);
    out.push(w);

    // 1. Probe same-origin DOM <iframe> elements
    try {
      const iframes = w.document?.querySelectorAll?.('iframe');
      if (iframes && typeof iframes.length === 'number') {
        for (let i = 0; i < iframes.length; i += 1) {
          try {
            const cw = iframes[i]?.contentWindow;
            if (cw && !visited.has(cw) && isWindowSameOriginAccessible(cw)) {
              queue.push(cw);
            }
          } catch (err) {
            logUnexpectedFrameError('iframe contentWindow probe failed', err);
          }
        }
      }
    } catch (err) {
      logUnexpectedFrameError('document iframe scan failed', err);
    }

    // 2. Probe window.frames array-like fallback (covers TauriTavern / lightweight frame hosts)
    try {
      const frames = w.frames;
      const len = Number(frames?.length) || 0;
      for (let i = 0; i < len && i < 24; i += 1) {
        try {
          const fw = frames[i];
          if (fw && !visited.has(fw) && isWindowSameOriginAccessible(fw)) {
            queue.push(fw);
          }
        } catch (err) {
          logUnexpectedFrameError('window.frames entry probe failed', err);
        }
      }
    } catch (err) {
      logUnexpectedFrameError('window.frames list access failed', err);
    }
  }
  return out;
}

/**
 * Discovers all accessible `Mvu` and `TavernHelper` runtime instances across the host window
 * and all same-origin frames (TauriTavern floor/script iframe compatibility).
 * @param {any} [rootWin]
 */
export function resolveCrossFrameMvuAndTavernHelper(rootWin) {
  const wins = collectSameOriginWindows(rootWin);
  const mvuList = [];
  const tavernHelperList = [];
  const seenMvu = new Set();
  const seenTh = new Set();

  for (const w of wins) {
    try {
      if (w?.Mvu && typeof w.Mvu === 'object' && !seenMvu.has(w.Mvu)) {
        seenMvu.add(w.Mvu);
        mvuList.push({ win: w, mvu: w.Mvu });
      }
    } catch (err) {
      logUnexpectedFrameError('Mvu property probe failed', err);
    }
    try {
      if (w?.TavernHelper && typeof w.TavernHelper === 'object' && !seenTh.has(w.TavernHelper)) {
        seenTh.add(w.TavernHelper);
        tavernHelperList.push({ win: w, tavernHelper: w.TavernHelper });
      }
    } catch (err) {
      logUnexpectedFrameError('TavernHelper property probe failed', err);
    }
  }

  return {
    windows: wins,
    mvuList,
    tavernHelperList,
    primaryMvu: mvuList[0]?.mvu || null,
    primaryTavernHelper: tavernHelperList[0]?.tavernHelper || null,
  };
}

/**
 * Checks whether upstream MVU setting `兼容性.更新到聊天变量` is enabled.
 * @param {any} stContext
 * @param {any} [rootWin]
 * @returns {boolean}
 */
export function isMvuSyncToChatEnabled(stContext, rootWin = null) {
  const probe = resolveCrossFrameMvuAndTavernHelper(rootWin);
  const readFlag = (cfg) => {
    if (!cfg || typeof cfg !== 'object') return undefined;
    const v = cfg?.兼容性?.更新到聊天变量;
    return typeof v === 'boolean' ? v : undefined;
  };

  for (const { mvu } of probe.mvuList) {
    if (typeof mvu?.getSettings === 'function') {
      try {
        const flag = readFlag(mvu.getSettings());
        if (typeof flag === 'boolean') return flag;
      } catch (err) {
        logUnexpectedFrameError('Mvu.getSettings probe failed', err);
      }
    }
  }

  const extSettings = stContext?.extensionSettings;
  const fromMvuExt = readFlag(extSettings?.mvu_settings);
  if (typeof fromMvuExt === 'boolean') return fromMvuExt;

  const fromMagVarExt = readFlag(extSettings?.MagVarUpdate);
  if (typeof fromMagVarExt === 'boolean') return fromMagVarExt;

  for (const { tavernHelper: th } of probe.tavernHelperList) {
    if (typeof th?.getVariables !== 'function') continue;
    try {
      const globalVars = th.getVariables({ type: 'global' });
      const flag = readFlag(globalVars?.mvu_settings) ?? readFlag(globalVars?.MagVarUpdate);
      if (typeof flag === 'boolean') return flag;
    } catch (err) {
      logUnexpectedFrameError('global mvu_settings probe failed', err);
    }
  }
  return false;
}

/**
 * Checks all extra-analysis locks: local MVU lock flag, `Mvu.isDuringExtraAnalysis()`,
 * and global variable scope `getVariables({ type: 'global' })?.extra_analysis === true`.
 * @param {{ mvuList?: any[], tavernHelperList?: any[] }} probe
 * @param {boolean} [localLock]
 * @returns {boolean}
 */
export function isGlobalExtraAnalysisActive(probe, localLock = false) {
  if (localLock) return true;
  for (const item of probe?.mvuList || []) {
    const mvu = item?.mvu;
    if (typeof mvu?.isDuringExtraAnalysis !== 'function') continue;
    try {
      if (mvu.isDuringExtraAnalysis() === true) return true;
    } catch (err) {
      logUnexpectedFrameError('Mvu.isDuringExtraAnalysis check failed', err);
    }
  }
  for (const item of probe?.tavernHelperList || []) {
    const th = item?.tavernHelper;
    if (typeof th?.getVariables !== 'function') continue;
    try {
      const globalVars = th.getVariables({ type: 'global' });
      if (globalVars && typeof globalVars === 'object' && globalVars.extra_analysis === true) {
        return true;
      }
    } catch (err) {
      logUnexpectedFrameError('global extra_analysis check failed', err);
    }
  }
  return false;
}

function clonePlainObjectSafe(val) {
  if (val === null || val === undefined) return val;
  try {
    return JSON.parse(JSON.stringify(val));
  } catch (err) {
    console.warn('[stHostAdapter] clonePlainObjectSafe failed:', err);
    return val;
  }
}

function getMessageActiveText(msg) {
  if (!msg || typeof msg !== 'object') return '';
  const swipeId = Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
  if (Array.isArray(msg.swipes) && typeof msg.swipes[swipeId] === 'string') {
    return msg.swipes[swipeId];
  }
  return String(msg.mes || '');
}

function getMessageActiveSwipeId(msg) {
  return Number.isInteger(msg?.swipe_id) ? msg.swipe_id : 0;
}

function readFullMvuBucketAtFloor(stContext, probe, floorIdx) {
  if (!Number.isInteger(floorIdx) || floorIdx < 0) return null;
  const scope = { type: 'message', message_id: floorIdx };

  for (const { mvu } of probe?.mvuList || []) {
    if (!mvu || typeof mvu.getMvuData !== 'function') continue;
    try {
      const data = mvu.getMvuData(scope);
      if (data && typeof data === 'object' && hasValidDaoyuanProtagonistStat(data.stat_data)) {
        return data;
      }
    } catch (err) {
      logUnexpectedFrameError(`Mvu.getMvuData(#${floorIdx}) failed`, err);
    }
  }

  for (const { tavernHelper: th } of probe?.tavernHelperList || []) {
    if (!th || typeof th.getVariables !== 'function') continue;
    try {
      const vars = th.getVariables(scope);
      if (vars && typeof vars === 'object' && hasValidDaoyuanProtagonistStat(vars.stat_data)) {
        return vars;
      }
    } catch (err) {
      logUnexpectedFrameError(`TavernHelper.getVariables(#${floorIdx}) failed`, err);
    }
  }

  const msg = Array.isArray(stContext?.chat) ? stContext.chat[floorIdx] : null;
  if (!msg || typeof msg !== 'object') return null;
  const swipeId = getMessageActiveSwipeId(msg);
  const swipeVars = msg.variables?.[swipeId] || msg.variables?.[0] || null;
  if (swipeVars && typeof swipeVars === 'object' && hasValidDaoyuanProtagonistStat(swipeVars.stat_data)) {
    return swipeVars;
  }
  if (hasValidDaoyuanProtagonistStat(msg.stat_data)) {
    return { stat_data: msg.stat_data, schema: msg.schema };
  }
  return null;
}

function readRawVariableBucketAtScope(stContext, probe, scope) {
  for (const { tavernHelper: th } of probe?.tavernHelperList || []) {
    if (!th || typeof th.getVariables !== 'function') continue;
    try {
      const vars = th.getVariables(scope);
      if (vars && typeof vars === 'object') return vars;
    } catch (err) {
      logUnexpectedFrameError('readRawVariableBucketAtScope(th) failed', err);
    }
  }
  for (const { mvu } of probe?.mvuList || []) {
    if (!mvu || typeof mvu.getMvuData !== 'function') continue;
    try {
      const data = mvu.getMvuData(scope);
      if (data && typeof data === 'object') return data;
    } catch (err) {
      logUnexpectedFrameError('readRawVariableBucketAtScope(mvu) failed', err);
    }
  }
  if (scope?.type === 'message' && Number.isInteger(scope.message_id)) {
    const msg = Array.isArray(stContext?.chat) ? stContext.chat[scope.message_id] : null;
    if (msg && typeof msg === 'object') {
      const swipeId = getMessageActiveSwipeId(msg);
      const bucket = msg.variables?.[swipeId];
      if (bucket && typeof bucket === 'object') return bucket;
    }
  }
  return null;
}

function mergeMvuFieldsPreservingBucket(existingBucket, nextMvuData) {
  const base =
    existingBucket && typeof existingBucket === 'object' && !Array.isArray(existingBucket)
      ? clonePlainObjectSafe(existingBucket)
      : {};
  const nextClean =
    nextMvuData && typeof nextMvuData === 'object' ? clonePlainObjectSafe(nextMvuData) : {};
  if (nextClean && typeof nextClean === 'object') {
    delete nextClean.$internal;
  }
  delete base.$internal;

  for (const field of MVU_PERSISTED_FIELDS) {
    if (nextClean[field] !== undefined) {
      base[field] = nextClean[field];
    }
  }
  if (base.schema === undefined || base.schema === null || base.schema === '') {
    base.schema = MVU_DEFAULT_SCHEMA_SENTINEL;
  }
  return base;
}

function decodeJsonPointerToken(token) {
  return String(token || '').replace(/~1/g, '/').replace(/~0/g, '~');
}

function parseJsonPointerSegments(rawPath) {
  const clean = String(rawPath || '').trim();
  if (!clean) return [];
  let parts = clean.startsWith('/')
    ? clean.slice(1).split('/').map(decodeJsonPointerToken)
    : clean.split('.').map((s) => s.trim());
  parts = parts.filter((seg) => seg !== '');
  if (parts[0] === 'stat_data') parts.shift();
  return parts;
}

function isVwdTupleValue(val) {
  return Array.isArray(val) && val.length === 2 && typeof val[1] === 'string';
}

function setValueAtSegmentsPreservingVwd(rootObj, segments, newValue) {
  if (!rootObj || typeof rootObj !== 'object' || segments.length === 0) return;
  let cur = rootObj;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    if (!cur[seg] || typeof cur[seg] !== 'object' || Array.isArray(cur[seg])) {
      cur[seg] = {};
    }
    cur = cur[seg];
  }
  const leaf = segments[segments.length - 1];
  const prev = cur[leaf];
  if (
    isVwdTupleValue(prev) &&
    !Array.isArray(newValue) &&
    (typeof newValue !== 'object' || newValue === null)
  ) {
    cur[leaf] = [newValue, prev[1]];
  } else {
    cur[leaf] = clonePlainObjectSafe(newValue);
  }
}

function getValueAtSegments(rootObj, segments) {
  let cur = rootObj;
  for (const seg of segments) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = cur[seg];
  }
  return cur;
}

function removeValueAtSegments(rootObj, segments) {
  if (!rootObj || typeof rootObj !== 'object' || segments.length === 0) return;
  let cur = rootObj;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    if (!cur[seg] || typeof cur[seg] !== 'object') return;
    cur = cur[seg];
  }
  const leaf = segments[segments.length - 1];
  if (Array.isArray(cur)) {
    const idx = Number(leaf);
    if (Number.isInteger(idx) && idx >= 0 && idx < cur.length) {
      cur.splice(idx, 1);
    }
  } else {
    delete cur[leaf];
  }
}

function parseJsLiteralArg(rawExpr) {
  const s = String(rawExpr || '').trim();
  if (!s) return undefined;
  try {
    return JSON.parse(s);
  } catch (err) {
    void err;
  }
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"');
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  const num = Number(s);
  if (Number.isFinite(num)) return num;
  return s;
}

function splitTopLevelCallArgs(argText) {
  const args = [];
  let cur = '';
  let quote = '';
  let depth = 0;
  let escaped = false;
  for (let i = 0; i < argText.length; i += 1) {
    const ch = argText[i];
    if (escaped) {
      cur += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote) {
      cur += ch;
      escaped = true;
      continue;
    }
    if (quote) {
      cur += ch;
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '{' || ch === '[' || ch === '(') {
      depth += 1;
      cur += ch;
      continue;
    }
    if (ch === '}' || ch === ']' || ch === ')') {
      depth = Math.max(0, depth - 1);
      cur += ch;
      continue;
    }
    if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

/**
 * Fallback `<UpdateVariable>` patch applier used when `Mvu.parseMessage` is unavailable
 * (sandbox / lightweight host). Supports RFC 6902 JSON Patch arrays (`<json_patch>` or raw `[...]`)
 * and `_.set` / `_.add` / `_.assign` / `_.unset` calls while preserving VWD tuples, `$meta`, and schema.
 * @param {string} rawMessageText
 * @param {any} baseMvuData
 */
export function applyFallbackUpdateVariablePatches(rawMessageText, baseMvuData) {
  const cloned = clonePlainObjectSafe(baseMvuData || {});
  if (!cloned || typeof cloned !== 'object') {
    return { stat_data: {}, schema: MVU_DEFAULT_SCHEMA_SENTINEL };
  }
  delete cloned.$internal;
  const src = String(rawMessageText || '').replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '');
  const blocks = [];
  for (const hit of src.matchAll(/<UpdateVariable\b[^>]*>([\s\S]*?)<\/UpdateVariable>/gi)) {
    if (hit[1]) blocks.push(hit[1]);
  }
  const outsideUv = src.replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable>/gi, '');
  for (const hit of outsideUv.matchAll(/<json_patch\b[^>]*>([\s\S]*?)<\/json_patch>/gi)) {
    if (hit[1]) blocks.push(hit[1]);
  }

  const nextStat = mutateStatDataSafe(cloned.stat_data || {}, (draft) => {
    for (const block of blocks) {
      // 1. Apply JSON Patch arrays inside `<json_patch>` or bare `[...]`
      const jsonCandidates = [];
      for (const jp of block.matchAll(/<json_patch\b[^>]*>([\s\S]*?)<\/json_patch>/gi)) {
        if (jp[1]) jsonCandidates.push(jp[1]);
      }
      if (jsonCandidates.length === 0) {
        const arrStart = block.indexOf('[');
        const arrEnd = block.lastIndexOf(']');
        if (arrStart >= 0 && arrEnd > arrStart) {
          jsonCandidates.push(block.slice(arrStart, arrEnd + 1));
        }
      }
      for (const rawJson of jsonCandidates) {
        const cleanedJson = String(rawJson || '')
          .replace(/^\s*```(?:json)?\s*/i, '')
          .replace(/\s*```\s*$/i, '')
          .trim();
        if (!cleanedJson) continue;
        try {
          const ops = JSON.parse(cleanedJson);
          if (!Array.isArray(ops)) continue;
          for (const opItem of ops) {
            if (!opItem || typeof opItem !== 'object') continue;
            const op = String(opItem.op || '').toLowerCase();
            const segs = parseJsonPointerSegments(opItem.path);
            if (segs.length === 0) continue;
            if (op === 'replace' || op === 'add') {
              setValueAtSegmentsPreservingVwd(draft, segs, opItem.value);
            } else if (op === 'remove') {
              removeValueAtSegments(draft, segs);
            } else if (op === 'copy' || op === 'move') {
              const fromSegs = parseJsonPointerSegments(opItem.from);
              if (fromSegs.length === 0) continue;
              const copiedVal = getValueAtSegments(draft, fromSegs);
              if (copiedVal !== undefined) {
                setValueAtSegmentsPreservingVwd(draft, segs, copiedVal);
                if (op === 'move') removeValueAtSegments(draft, fromSegs);
              }
            }
          }
        } catch (err) {
          console.warn('[stHostAdapter] Fallback JSON Patch parse skipped:', err);
        }
      }

      // 2. Apply lodash-style `_.set` / `_.add` / `_.assign` / `_.unset` calls
      const cmdRe = /_\.(set|add|assign|unset|remove|delete)\s*\(([^;\n]+)\)/g;
      for (const cmdHit of block.matchAll(cmdRe)) {
        const method = cmdHit[1];
        const args = splitTopLevelCallArgs(cmdHit[2]);
        if (args.length === 0) continue;
        const pathStr = parseJsLiteralArg(args[0]);
        const segs = parseJsonPointerSegments(pathStr);
        if (segs.length === 0) continue;

        if (method === 'set' && args.length >= 2) {
          // MVU supports `_.set('path', oldVal, newVal)` or `_.set('path', newVal)`
          const valExpr = args.length >= 3 ? args[2] : args[1];
          const val = parseJsLiteralArg(valExpr);
          setValueAtSegmentsPreservingVwd(draft, segs, val);
        } else if (method === 'add' && args.length >= 2) {
          const delta = Number(parseJsLiteralArg(args[1]));
          if (!Number.isFinite(delta)) continue;
          const prev = getValueAtSegments(draft, segs);
          const curNum = Number(isVwdTupleValue(prev) ? prev[0] : prev) || 0;
          setValueAtSegmentsPreservingVwd(draft, segs, curNum + delta);
        } else if (method === 'assign' && args.length >= 2) {
          const patchObj = parseJsLiteralArg(args[1]);
          if (patchObj && typeof patchObj === 'object' && !Array.isArray(patchObj)) {
            const prev = getValueAtSegments(draft, segs);
            const merged =
              prev && typeof prev === 'object' && !Array.isArray(prev)
                ? { ...prev, ...patchObj }
                : { ...patchObj };
            setValueAtSegmentsPreservingVwd(draft, segs, merged);
          }
        } else if (method === 'unset' || method === 'remove' || method === 'delete') {
          removeValueAtSegments(draft, segs);
        }
      }
    }
    return draft;
  });

  cloned.stat_data = nextStat;
  if (cloned.schema === undefined || cloned.schema === null || cloned.schema === '') {
    cloned.schema = MVU_DEFAULT_SCHEMA_SENTINEL;
  }
  return cloned;
}

/**
 * Resolves the target AI floor (`targetIdx >= 1`, skipping system/user floors) and the
 * reverse-scanned previous valid MVU baseline (`0 .. targetIdx - 1`, prioritizing floors
 * with BOTH `stat_data` and `schema`, falling back to latest valid `stat_data`).
 * @param {any} stContext
 * @param {any} [rootWin]
 */
export function resolveReprocessTargetAndBaseline(stContext, rootWin = null) {
  const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];
  const probe = resolveCrossFrameMvuAndTavernHelper(rootWin);

  let targetIdx = -1;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    const mes = chat[i];
    if (mes && !mes.is_user && !mes.is_system) {
      targetIdx = i;
      break;
    }
  }

  if (targetIdx < 0) {
    return {
      ok: false,
      targetIdx: -1,
      prevFloorIdx: -1,
      swipeId: 0,
      prevMvuData: null,
      reason: '当前对话尚无 AI 正文楼层，无法重新处理变量',
    };
  }

  if (targetIdx < 1) {
    return {
      ok: false,
      targetIdx: 0,
      prevFloorIdx: -1,
      swipeId: getMessageActiveSwipeId(chat[0]),
      prevMvuData: null,
      reason: '开局第 #0 层为初始变量层，请从第 #1 层起使用重新处理变量',
    };
  }

  const swipeId = getMessageActiveSwipeId(chat[targetIdx]);
  let fallbackFloorIdx = -1;
  let fallbackMvuData = null;

  for (let i = targetIdx - 1; i >= 0; i -= 1) {
    const bucket = readFullMvuBucketAtFloor(stContext, probe, i);
    if (!bucket || !hasValidDaoyuanProtagonistStat(bucket.stat_data)) continue;
    const hasSchema =
      bucket.schema !== undefined && bucket.schema !== null && bucket.schema !== '';
    if (hasSchema) {
      return {
        ok: true,
        targetIdx,
        prevFloorIdx: i,
        swipeId,
        prevMvuData: bucket,
        reason: '',
      };
    }
    if (fallbackFloorIdx < 0) {
      fallbackFloorIdx = i;
      fallbackMvuData = bucket;
    }
  }

  if (fallbackFloorIdx >= 0 && fallbackMvuData) {
    return {
      ok: true,
      targetIdx,
      prevFloorIdx: fallbackFloorIdx,
      swipeId,
      prevMvuData: fallbackMvuData,
      reason: '',
    };
  }

  return {
    ok: false,
    targetIdx,
    prevFloorIdx: -1,
    swipeId,
    prevMvuData: null,
    reason: '未在前序楼层找到有效的 MVU 基线变量，已安全中止以避免清空本层数据',
  };
}

function extractStatDataFromVariablesPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (hasValidDaoyuanProtagonistStat(payload.stat_data)) return payload.stat_data;
  if (hasValidDaoyuanProtagonistStat(payload.variables?.stat_data)) return payload.variables.stat_data;
  return null;
}

function readFloorStatRawAt(stContext, mvu, floorIdx, rootWin = null) {
  const probe = resolveCrossFrameMvuAndTavernHelper(rootWin);
  const candidateMvus = [];
  const seenMvu = new Set();
  if (mvu && typeof mvu.getMvuData === 'function') {
    seenMvu.add(mvu);
    candidateMvus.push(mvu);
  }
  for (const item of probe.mvuList) {
    if (item?.mvu && typeof item.mvu.getMvuData === 'function' && !seenMvu.has(item.mvu)) {
      seenMvu.add(item.mvu);
      candidateMvus.push(item.mvu);
    }
  }

  // 1 & 2. Probe host Mvu -> same-origin child-iframe Mvu
  for (const curMvu of candidateMvus) {
    try {
      const msgData = curMvu.getMvuData({ type: 'message', message_id: floorIdx });
      const stat = extractStatDataFromVariablesPayload(msgData);
      if (stat) return stat;
    } catch {
      // try next Mvu instance
    }
  }

  // 3. Probe host & same-origin child-iframe TavernHelper.getVariables({ type: 'message', message_id: floorIdx })
  for (const item of probe.tavernHelperList) {
    const th = item?.tavernHelper;
    if (!th || typeof th.getVariables !== 'function') continue;
    try {
      const vars = th.getVariables({ type: 'message', message_id: floorIdx });
      const stat = extractStatDataFromVariablesPayload(vars);
      if (stat) return stat;
    } catch {
      // try next TavernHelper instance
    }
  }

  // 4. Fallback to chat[floorIdx].variables[swipeId].stat_data
  const msg = Array.isArray(stContext?.chat) ? stContext.chat[floorIdx] : null;
  if (!msg || typeof msg !== 'object') return null;
  const swipeId = Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
  const cand =
    msg.variables?.[swipeId]?.stat_data ||
    msg.variables?.[0]?.stat_data ||
    msg.stat_data ||
    null;
  return hasValidDaoyuanProtagonistStat(cand) ? cand : null;
}

/**
 * Waits safely for `Mvu` global initialization (across host window & same-origin child iframes) with timeout protection.
 * @param {number} [timeoutMs]
 * @param {any} [rootWin]
 */
export async function waitMvuReadySafe(timeoutMs = 3500, rootWin = null) {
  const probeBefore = resolveCrossFrameMvuAndTavernHelper(rootWin);
  if (probeBefore.primaryMvu && typeof probeBefore.primaryMvu.getMvuData === 'function') {
    return probeBefore.primaryMvu;
  }
  const waiters = probeBefore.tavernHelperList
    .map((item) => item?.tavernHelper)
    .filter((th) => th && typeof th.waitGlobalInitialized === 'function')
    .map((th) => {
      try {
        return th.waitGlobalInitialized('Mvu');
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  if (waiters.length > 0) {
    try {
      await Promise.race([
        Promise.any(waiters).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    } catch {
      // ignore timeout
    }
  }
  return resolveCrossFrameMvuAndTavernHelper(rootWin).primaryMvu || null;
}

/**
 * Reverse-scans chat messages from the end to resolve BOTH:
 *  - `latestValidIdx` / `statData` (anti-blank anchor on the latest floor containing valid `stat_data.主角`), AND
 *  - `latestAssistantIdx` / `sidecarFloorIdx` (actual latest non-user reply floor in `stContext.chat`, decoupled
 *    from MVU async calculation lag so `<MysticEyeData>` reading, extra-API caching, and `getLatestFloorMeta`
 *    never mis-anchor to an older floor while MVU is still computing `<UpdateVariable>`).
 * @param {any} stContext
 * @param {any} [rootWin]
 */
export function resolveLatestValidFloorSnapshot(stContext, rootWin = null) {
  const win = rootWin || (typeof window !== 'undefined' ? window : globalThis);
  const probe = resolveCrossFrameMvuAndTavernHelper(win);
  const mvu = probe.primaryMvu;
  const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];

  let latestValidIdx = -1;
  let latestRawStat = null;
  let prevValidIdx = -1;
  let prevRawStat = null;

  for (let i = chat.length - 1; i >= 0; i -= 1) {
    const raw = readFloorStatRawAt(stContext, mvu, i, win);
    if (!raw) continue;
    if (latestValidIdx < 0) {
      latestValidIdx = i;
      latestRawStat = raw;
    } else {
      prevValidIdx = i;
      prevRawStat = raw;
      break;
    }
  }

  // Fallback to cross-frame MVU latest / chat-level state when opening floor 0 hasn't stamped message variables yet
  if (!latestRawStat) {
    for (const { mvu: curMvu } of probe.mvuList) {
      if (!curMvu || typeof curMvu.getMvuData !== 'function') continue;
      for (const scope of [{ type: 'message', message_id: 'latest' }, { type: 'chat' }]) {
        try {
          const stat = extractStatDataFromVariablesPayload(curMvu.getMvuData(scope));
          if (stat) {
            latestRawStat = stat;
            break;
          }
        } catch {
          // ignore
        }
      }
      if (latestRawStat) break;
    }
  }

  if (!latestRawStat) {
    for (const { tavernHelper: th } of probe.tavernHelperList) {
      if (!th || typeof th.getVariables !== 'function') continue;
      for (const scope of [{ type: 'message', message_id: 'latest' }, { type: 'chat' }]) {
        try {
          const stat = extractStatDataFromVariablesPayload(th.getVariables(scope));
          if (stat) {
            latestRawStat = stat;
            break;
          }
        } catch {
          // ignore
        }
      }
      if (latestRawStat) break;
    }
  }

  let latestAssistantIdx = -1;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    if (chat[i] && !chat[i].is_user) {
      latestAssistantIdx = i;
      break;
    }
  }

  // Anti-blank stat display floor preserves `latestValidIdx` (backward-compatible),
  // while `sidecarFloorIdx` strictly anchors to the actual latest non-user reply floor (`latestAssistantIdx`).
  const displayFloorIdx = latestValidIdx >= 0 ? latestValidIdx : latestAssistantIdx;
  const sidecarFloorIdx = latestAssistantIdx >= 0 ? latestAssistantIdx : displayFloorIdx;

  return {
    latestValidIdx,
    prevValidIdx,
    displayFloorIdx,
    latestAssistantIdx,
    sidecarFloorIdx,
    statData: latestRawStat ? normalizeStatDataTree(latestRawStat) : null,
    prevStatData: prevRawStat ? normalizeStatDataTree(prevRawStat) : null,
  };
}

/**
 * Safely reads `stat_data` from cross-frame MVU, TavernHelper, or chat message variables, stripped of Proxies, VWD tuples, and `$meta` keys.
 * When `floorTarget === 'latest'`, automatically reverse-anchors on the most recent floor with valid `stat_data.主角`
 * so newly sent User messages or in-flight AI streams never flash the HUD empty.
 * @param {any} stContext
 * @param {string | number} [floorTarget]
 * @param {any} [rootWin]
 */
export function readSafeDaoyuanStatData(stContext, floorTarget = 'latest', rootWin = null) {
  if (floorTarget === 'latest' || floorTarget === undefined || floorTarget === null) {
    return resolveLatestValidFloorSnapshot(stContext, rootWin).statData;
  }
  const win = rootWin || (typeof window !== 'undefined' ? window : globalThis);
  const mvu = resolveCrossFrameMvuAndTavernHelper(win).primaryMvu;
  const idx = Number(floorTarget);
  if (Number.isInteger(idx) && idx >= 0) {
    const exact = readFloorStatRawAt(stContext, mvu, idx, win);
    if (exact) return normalizeStatDataTree(exact);
  }
  return resolveLatestValidFloorSnapshot(stContext, rootWin).statData;
}

/**
 * Scans SillyTavern `chat` messages up to 60 floors back with Swipe-level caching.
 */
export function readAggregatedSidecarFromChat(stContext, maxFloorIdx = -1) {
  const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];
  if (chat.length === 0) {
    return {
      在场: {},
      气运补全: {},
      ext_panels: {},
      l2Widgets: {},
      userSystems: {},
      latestFloorL2Widgets: {},
      latestFloorUserSystems: {},
      latestFloorNames: [],
      latestFloorHasSidecar: false,
    };
  }
  const safeMaxIdx =
    Number.isInteger(maxFloorIdx) && maxFloorIdx >= 0
      ? Math.min(chat.length - 1, maxFloorIdx)
      : chat.length - 1;
  return collectRecentCharacterSidecars(chat, safeMaxIdx, 60);
}

function mergeSidecarWithExtraOverride(baseSidecar, extraOverride) {
  if (!extraOverride || typeof extraOverride !== 'object') return baseSidecar;
  const baseInScene = baseSidecar?.在场 || {};
  const extraInScene = extraOverride.在场 || {};
  const mergedInScene = { ...baseInScene };
  for (const [k, v] of Object.entries(extraInScene)) {
    if (!k || !v || typeof v !== 'object') continue;
    mergedInScene[k] = mergedInScene[k]
      ? { ...mergedInScene[k], ...v }
      : { ...v };
  }
  const mergedLatestNames = Array.from(
    new Set([
      ...(Array.isArray(baseSidecar?.latestFloorNames) ? baseSidecar.latestFloorNames : []),
      ...Object.keys(extraInScene),
    ])
  );
  const extraHasAny =
    Object.keys(extraInScene).length > 0 ||
    Object.keys(extraOverride.l2Widgets || {}).length > 0 ||
    Object.keys(extraOverride.ext_panels || {}).length > 0 ||
    Object.keys(extraOverride.气运补全 || {}).length > 0;
  return {
    在场: mergedInScene,
    气运补全: { ...(baseSidecar?.气运补全 || {}), ...(extraOverride.气运补全 || {}) },
    ext_panels: { ...(baseSidecar?.ext_panels || {}), ...(extraOverride.ext_panels || {}) },
    l2Widgets: { ...(baseSidecar?.l2Widgets || {}), ...(extraOverride.l2Widgets || {}) },
    userSystems: { ...(baseSidecar?.userSystems || {}), ...(extraOverride.userSystems || {}) },
    latestFloorL2Widgets: {
      ...(baseSidecar?.latestFloorL2Widgets || {}),
      ...(extraOverride.l2Widgets || {}),
    },
    latestFloorUserSystems: {
      ...(baseSidecar?.latestFloorUserSystems || {}),
      ...(extraOverride.userSystems || {}),
    },
    latestFloorNames: mergedLatestNames,
    latestFloorHasSidecar: Boolean(baseSidecar?.latestFloorHasSidecar || extraHasAny),
  };
}

/**
 * Creates the live SillyTavern host adapter consumed by `createDaoyuanExtensionHud`.
 */
export function createStHostAdapter(opts = {}) {
  const win = opts?.win || (typeof window !== 'undefined' ? window : globalThis);
  let focusedSystemFortune = '';
  let mvuExtraAnalysisLock = false;
  let hostStreaming = false;
  let reprocessingVariables = false;
  let extraLockTimer = null;
  let portraitManager = null;
  let portraitInitPromise = null;
  /** @type {Map<string, any>} */
  const extraSidecarCache = new Map();
  /** @type {Set<(partial: Record<string, any>) => void>} */
  const settingsListeners = new Set();
  /** @type {Set<(rev: number, reason: string) => void>} */
  const portraitListeners = new Set();
  /** @type {Set<(status: any) => void>} */
  const extraApiStatusListeners = new Set();
  /** @type {Set<(widgetId: string) => void>} */
  const widgetStateListeners = new Set();
  /** @type {Set<string>} */
  const inFlightImmediateWidgets = new Set();
  /** @type {AbortController | null} */
  let silentImmediateController = null;

  function emitWidgetStateChanged(widgetId) {
    const cleanId = String(widgetId || '').trim();
    if (!cleanId) return;
    for (const cb of widgetStateListeners) {
      try {
        cb(cleanId);
      } catch {
        // ignore
      }
    }
  }

  function getStContext() {
    return win?.SillyTavern?.getContext?.() || null;
  }

  function getSettings() {
    const ctx = getStContext();
    if (!ctx) {
      return {
        ...DEFAULT_EXTENSION_SETTINGS,
        extraApi: normalizeExtraApiConfig(null),
        promptManager: normalizePromptManagerConfig(null),
      };
    }
    if (!ctx.extensionSettings) ctx.extensionSettings = {};
    const ensured = ensureAndMigrateExtensionSettings(ctx.extensionSettings);
    ensured.extraApi = normalizeExtraApiConfig(ensured.extraApi);
    ensured.promptManager = normalizePromptManagerConfig(ensured.promptManager);
    return ensured;
  }

  function syncDisabledWidgetsToRegistry(idsOverride) {
    const rawIds = Array.isArray(idsOverride) ? idsOverride : getSettings().disabledWidgetIds;
    const disabledSet = new Set(
      (Array.isArray(rawIds) ? rawIds : []).map((x) => String(x || '').trim()).filter(Boolean)
    );
    for (const w of listL2Widgets({ side: 'all' })) {
      setL2WidgetEnabled(w.id, !disabledSet.has(w.id));
    }
    return Array.from(disabledSet);
  }

  function saveSettings(partial) {
    const ctx = getStContext();
    const current = getSettings();
    if (partial && typeof partial === 'object') {
      if (typeof partial.focusedSystemFortune === 'string') {
        focusedSystemFortune = partial.focusedSystemFortune;
      }
      const {
        focusedSystemFortune: _omit,
        extraApi: rawExtraApi,
        promptManager: rawPromptManager,
        userDefaultPortraits: rawUserDefaultPortraits,
        ...persisted
      } = partial;
      Object.assign(current, persisted);
      if ('debugForceUnlock' in persisted) {
        current.debugForceUnlock = Boolean(current.debugForceUnlock);
        setL2WidgetDebugForceUnlock(current.debugForceUnlock);
      }
      if ('crossRealmFortuneLink' in persisted) {
        current.crossRealmFortuneLink = Boolean(current.crossRealmFortuneLink);
        setL2WidgetCrossRealmLink(current.crossRealmFortuneLink);
      }
      if ('enableDarkLivestream' in persisted) {
        current.enableDarkLivestream = persisted.enableDarkLivestream !== false;
      }
      if ('disabledWidgetIds' in persisted) {
        current.disabledWidgetIds = Array.isArray(persisted.disabledWidgetIds)
          ? Array.from(new Set(persisted.disabledWidgetIds.map((x) => String(x || '').trim()).filter(Boolean)))
          : [];
        syncDisabledWidgetsToRegistry(current.disabledWidgetIds);
      }
      if (rawUserDefaultPortraits && typeof rawUserDefaultPortraits === 'object') {
        current.userDefaultPortraits = normalizeUserDefaultPortraitsSettings({
          ...(current.userDefaultPortraits || DEFAULT_USER_PORTRAITS),
          ...rawUserDefaultPortraits,
        });
        portraitManager?.setUserDefaultPortraits?.(current.userDefaultPortraits);
      }
      if (rawExtraApi && typeof rawExtraApi === 'object') {
        current.extraApi = normalizeExtraApiConfig({
          ...(current.extraApi || {}),
          ...rawExtraApi,
        });
      }
      if (rawPromptManager && typeof rawPromptManager === 'object') {
        current.promptManager = normalizePromptManagerConfig({
          ...(current.promptManager || {}),
          ...rawPromptManager,
        });
      }
      if (ctx?.extensionSettings) {
        ctx.extensionSettings[EXT_SETTINGS_NAMESPACE] = current;
      }
      if (typeof ctx?.saveSettingsDebounced === 'function') {
        ctx.saveSettingsDebounced();
      }
    }
    return current;
  }

  // Sync persisted debugForceUnlock & crossRealmFortuneLink flags once on adapter startup if explicitly configured
  try {
    const bootCtx = getStContext();
    const bootSaved = bootCtx?.extensionSettings?.[EXT_SETTINGS_NAMESPACE];
    if (bootSaved && typeof bootSaved === 'object') {
      if ('debugForceUnlock' in bootSaved) {
        setL2WidgetDebugForceUnlock(Boolean(bootSaved.debugForceUnlock));
      }
      if ('crossRealmFortuneLink' in bootSaved) {
        setL2WidgetCrossRealmLink(Boolean(bootSaved.crossRealmFortuneLink));
      }
    }
  } catch {
    // ignore boot sync error
  }

  function getLatestNarrativeText() {
    const ctx = getStContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    for (let i = chat.length - 1; i >= 0; i -= 1) {
      const m = chat[i];
      if (!m || m.is_user) continue;
      const text =
        (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipes[m.swipe_id]) ||
        m.mes ||
        '';
      if (String(text).trim()) return String(text);
    }
    return '';
  }

  function getChatFloorCacheKey(ctx, floorIdx) {
    const chatKey = String(ctx?.chatId || ctx?.characterId || 'default');
    return `${chatKey}::${floorIdx >= 0 ? floorIdx : 'latest'}`;
  }

  async function ensurePortraitManager() {
    if (portraitManager) return portraitManager;
    if (!portraitInitPromise) {
      portraitInitPromise = loadPortraitManager()
        .then(async (mod) => {
          const settings = getSettings();
          const mgr = mod.createPortraitManager({
            win,
            doc: win?.document || null,
            autoSniff: settings.portraitAutoSniff !== false,
            userDefaultPortraits: settings.userDefaultPortraits,
            getStContext,
          });
          mgr.onPortraitChange((rev, reason) => {
            for (const cb of portraitListeners) {
              try {
                cb(rev, reason);
              } catch {
                // ignore
              }
            }
          });
          await mgr.init();
          portraitManager = mgr;
          return mgr;
        })
        .catch(() => null);
    }
    return portraitInitPromise;
  }

  function getSnapshot() {
    const ctx = getStContext();
    const settings = getSettings();
    const resolved = resolveLatestValidFloorSnapshot(ctx, win);
    const statData = resolved.statData;
    const prevStatData = resolved.prevStatData;
    const activeOnDaoyuan = isDaoyuanCardActive(ctx, statData);
    // Decouple anti-blank `statData` floor (`resolved.latestValidIdx`) from actual latest AI reply floor (`resolved.sidecarFloorIdx`)
    const sidecarFloorIdx = resolved.sidecarFloorIdx;

    let sidecarData = activeOnDaoyuan
      ? readAggregatedSidecarFromChat(ctx, sidecarFloorIdx)
      : {
          在场: {},
          气运补全: {},
          ext_panels: {},
          l2Widgets: {},
          userSystems: {},
          latestFloorL2Widgets: {},
          latestFloorUserSystems: {},
          latestFloorNames: [],
          latestFloorHasSidecar: false,
        };

    let hasExtraCacheForFloor = false;
    if (activeOnDaoyuan) {
      const cacheKey = getChatFloorCacheKey(ctx, sidecarFloorIdx);
      const cachedExtra = extraSidecarCache.get(cacheKey);
      if (cachedExtra) {
        hasExtraCacheForFloor = true;
        sidecarData = mergeSidecarWithExtraOverride(sidecarData, cachedExtra);
      }
    }

    const hasCurrentFloorSidecar = activeOnDaoyuan
      ? Boolean(sidecarData?.latestFloorHasSidecar || hasExtraCacheForFloor)
      : false;

    const floorLabel =
      sidecarFloorIdx >= 0
        ? `#${sidecarFloorIdx} · 最新楼层`
        : '开局初层 · 最新楼层';

    const effectiveStatData = statData || { 世界: {}, 主角: { 气运: {} } };
    let fateState = null;
    if (activeOnDaoyuan) {
      const syncedLedger = syncAndPersistFateLedger(ctx, effectiveStatData, sidecarData);
      fateState = buildFateSummaryView(syncedLedger, effectiveStatData, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(effectiveStatData),
      });
    }

    return {
      statData: effectiveStatData,
      prevStatData,
      sidecarData,
      hasCurrentFloorSidecar,
      settings,
      activeOnDaoyuan,
      portraits: settings.customPortraits || {},
      portraitRev: portraitManager ? portraitManager.getPortraitRevision() : 0,
      floorId: sidecarFloorIdx >= 0 ? sidecarFloorIdx : 'latest',
      statFloorId: resolved.latestValidIdx >= 0 ? resolved.latestValidIdx : 'latest',
      sidecarFloorId: sidecarFloorIdx >= 0 ? sidecarFloorIdx : 'latest',
      floorLabel,
      isLatestFloor: true,
      canPrevFloor: false,
      canNextFloor: false,
      extraApiStatus: extraApiEngine.getStatus(),
      fateState,
    };
  }

  function getActiveChatId(ctx) {
    return String(ctx?.chatId || ctx?.characterId || 'default').trim() || 'default';
  }

  function readPersistedFateLedger(ctx) {
    const chatId = getActiveChatId(ctx);
    const settings = getSettings();
    const fromExt = settings?.fateLedgers && typeof settings.fateLedgers === 'object'
      ? settings.fateLedgers[chatId]
      : null;
    const fromMeta = ctx?.chatMetadata?.[FATE_LEDGER_CHAT_META_KEY] || null;
    if (fromExt && fromMeta) {
      const extTs = Number(fromExt.updatedAt) || 0;
      const metaTs = Number(fromMeta.updatedAt) || 0;
      return normalizeFateLedger(metaTs > extTs ? fromMeta : fromExt, chatId);
    }
    return normalizeFateLedger(fromExt || fromMeta, chatId);
  }

  function persistFateLedger(ctx, ledger) {
    const chatId = getActiveChatId(ctx);
    const normalized = normalizeFateLedger(ledger, chatId);
    normalized.updatedAt = Date.now();
    const settings = getSettings();
    const nextMap = prunePersistedFateLedgers({
      ...(settings?.fateLedgers && typeof settings.fateLedgers === 'object' ? settings.fateLedgers : {}),
      [chatId]: normalized,
    });
    saveSettings({ fateLedgers: nextMap });
    if (ctx && typeof ctx === 'object') {
      if (!ctx.chatMetadata || typeof ctx.chatMetadata !== 'object') {
        ctx.chatMetadata = {};
      }
      ctx.chatMetadata[FATE_LEDGER_CHAT_META_KEY] = clonePlainObjectSafe(normalized);
      try {
        if (typeof ctx.saveMetadataDebounced === 'function') {
          ctx.saveMetadataDebounced();
        } else if (typeof ctx.saveMetadata === 'function') {
          void ctx.saveMetadata();
        }
      } catch (err) {
        console.warn('[stHostAdapter] saveMetadata for fate ledger failed:', err);
      }
    }
    return normalized;
  }

  function syncAndPersistFateLedger(ctx, statData, sidecarData) {
    const chatId = getActiveChatId(ctx);
    const current = readPersistedFateLedger(ctx);
    const res = syncFateLedgerWithState(current, {
      chatId,
      stContext: ctx,
      statData,
      sidecarData,
      chatLength: Array.isArray(ctx?.chat) ? ctx.chat.length : 0,
    });
    if (res.changed) {
      return persistFateLedger(ctx, res.ledger);
    }
    return res.ledger;
  }

  function collectPluginDrivingFortuneNames(statData) {
    const driving = new Set();
    const qKeys = Object.keys(statData?.主角?.气运 || {}).filter((k) => k && !k.startsWith('$'));
    const widgets = listL2Widgets({ includeDisabled: false }) || [];
    for (const w of widgets) {
      const matchList = Array.isArray(w?.matchFortunes) ? w.matchFortunes : [];
      if (matchList.length === 0) continue;
      for (const qName of qKeys) {
        const baseQ = stripTrueFortunePrefix(qName);
        const hit = matchList.some((m) => {
          const cleanM = String(m || '').trim();
          return cleanM && (cleanM === qName || stripTrueFortunePrefix(cleanM) === baseQ);
        });
        if (hit) driving.add(qName);
      }
    }
    return driving;
  }

  function getCurrentFloorOpsKey(ctx) {
    const chatId = getActiveChatId(ctx);
    const resolved = resolveLatestValidFloorSnapshot(ctx, win);
    const floorIdx = resolved.latestValidIdx >= 0 ? resolved.latestValidIdx : 0;
    const msg = Array.isArray(ctx?.chat) ? ctx.chat[floorIdx] : null;
    const swipeId = msg ? getMessageActiveSwipeId(msg) : 0;
    return `${chatId}::${floorIdx}::${swipeId}`;
  }

  function getFateState() {
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) return null;
    return snap.fateState || null;
  }

  function upgradeDifficulty(targetDifficulty) {
    const ctx = getStContext();
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      return { ok: false, reason: '当前非《道渊》角色卡会话' };
    }
    const ledger = readPersistedFateLedger(ctx);
    const res = applyDifficultyUpgrade(ledger, targetDifficulty);
    if (!res.ok) {
      notifyHost('warning', res.reason);
      return res;
    }
    persistFateLedger(ctx, res.ledger);
    syncPrompt(false);
    notifyHost('success', `天道难度已单向升阶至「${res.difficulty}」`);
    return {
      ...res,
      fateState: buildFateSummaryView(res.ledger, snap.statData, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(snap.statData),
      }),
    };
  }

  function generateBreakthroughTriple() {
    const ctx = getStContext();
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      return { ok: false, reason: '当前非《道渊》角色卡会话' };
    }
    const ledger = syncAndPersistFateLedger(ctx, snap.statData, snap.sidecarData);
    const res = generateBreakthroughTripleOffer(ledger, snap.statData);
    if (!res.ok) {
      notifyHost('warning', res.reason);
      return res;
    }
    persistFateLedger(ctx, res.ledger);
    return {
      ...res,
      fateState: buildFateSummaryView(res.ledger, snap.statData, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(snap.statData),
      }),
    };
  }

  async function executeBreakthroughDraw(opts = {}) {
    const ctx = getStContext();
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      return { ok: false, reason: '当前非《道渊》角色卡会话' };
    }
    const ledger = syncAndPersistFateLedger(ctx, snap.statData, snap.sidecarData);
    const floorKey = getCurrentFloorOpsKey(ctx);
    const prep = prepareBreakthroughDrawExecution(ledger, snap.statData, {
      chosenName: opts?.chosenName || '',
      floorKey,
      rng: typeof opts?.rng === 'function' ? opts.rng : Math.random,
    });
    if (!prep.ok) {
      notifyHost('warning', prep.reason);
      return prep;
    }
    const writeRes = await mutateStatDataSafeViaMvu(prep.statMutator);
    if (!writeRes?.ok) {
      return { ok: false, blocked: Boolean(writeRes?.blocked), reason: writeRes?.reason || '写入气运失败' };
    }
    persistFateLedger(ctx, prep.ledger);
    syncPrompt(false);
    notifyHost('success', `破境造化抽得「${prep.drawnFortune.name}」`);
    const nextStat = writeRes.statData || snap.statData;
    return {
      ok: true,
      drawnFortune: prep.drawnFortune,
      statData: nextStat,
      fateState: buildFateSummaryView(prep.ledger, nextStat, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(nextStat),
      }),
    };
  }

  async function executeRegularStrengthen(opts = {}) {
    const ctx = getStContext();
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      return { ok: false, reason: '当前非《道渊》角色卡会话' };
    }
    const ledger = syncAndPersistFateLedger(ctx, snap.statData, snap.sidecarData);
    const floorKey = getCurrentFloorOpsKey(ctx);
    const prep = prepareRegularStrengthenExecution(ledger, snap.statData, {
      targetName: opts?.targetName || '',
      fodderNames: Array.isArray(opts?.fodderNames) ? opts.fodderNames : [],
      floorKey,
      rng: typeof opts?.rng === 'function' ? opts.rng : Math.random,
    });
    if (!prep.ok) {
      notifyHost('warning', prep.reason);
      return prep;
    }
    const writeRes = await mutateStatDataSafeViaMvu(prep.statMutator);
    if (!writeRes?.ok) {
      return { ok: false, blocked: Boolean(writeRes?.blocked), reason: writeRes?.reason || '强化写入失败' };
    }
    persistFateLedger(ctx, prep.ledger);
    syncPrompt(false);
    notifyHost(prep.succeeded ? 'success' : 'info', prep.summary);
    const nextStat = writeRes.statData || snap.statData;
    return {
      ok: true,
      succeeded: prep.succeeded,
      evolvedToTrue: prep.evolvedToTrue,
      targetName: prep.targetName,
      resultFortuneName: prep.resultFortuneName,
      newLevel: prep.newLevel,
      rate: prep.rate,
      roll: prep.roll,
      consumedFodders: prep.consumedFodders,
      summary: prep.summary,
      statData: nextStat,
      fateState: buildFateSummaryView(prep.ledger, nextStat, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(nextStat),
      }),
    };
  }

  async function executeHeartSealAction(opts = {}) {
    const ctx = getStContext();
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      return { ok: false, reason: '当前非《道渊》角色卡会话' };
    }
    const ledger = syncAndPersistFateLedger(ctx, snap.statData, snap.sidecarData);
    const floorKey = getCurrentFloorOpsKey(ctx);
    const prep = prepareHeartSealExecution(ledger, snap.statData, {
      sealId: opts?.sealId || '',
      action: opts?.action || 'draw',
      targetName: opts?.targetName || '',
      floorKey,
      rng: typeof opts?.rng === 'function' ? opts.rng : Math.random,
    });
    if (!prep.ok) {
      notifyHost('warning', prep.reason);
      return prep;
    }
    if (prep.succeeded) {
      const writeRes = await mutateStatDataSafeViaMvu(prep.statMutator);
      if (!writeRes?.ok) {
        return { ok: false, blocked: Boolean(writeRes?.blocked), reason: writeRes?.reason || '道侣心印写入失败' };
      }
      persistFateLedger(ctx, prep.ledger);
      syncPrompt(false);
      notifyHost('success', prep.summary);
      const nextStat = writeRes.statData || snap.statData;
      return {
        ok: true,
        action: prep.action,
        succeeded: true,
        evolvedToTrue: prep.evolvedToTrue,
        resultFortuneName: prep.resultFortuneName,
        newLevel: prep.newLevel,
        rate: prep.rate,
        roll: prep.roll,
        summary: prep.summary,
        statData: nextStat,
        fateState: buildFateSummaryView(prep.ledger, nextStat, {
          pluginDrivingFortunes: collectPluginDrivingFortuneNames(nextStat),
        }),
      };
    }
    persistFateLedger(ctx, prep.ledger);
    notifyHost('info', prep.summary);
    return {
      ok: true,
      action: prep.action,
      succeeded: false,
      evolvedToTrue: false,
      resultFortuneName: '',
      newLevel: 0,
      rate: prep.rate,
      roll: prep.roll,
      summary: prep.summary,
      statData: snap.statData,
      fateState: buildFateSummaryView(prep.ledger, snap.statData, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(snap.statData),
      }),
    };
  }

  function manualClaimCompanionSeal(charName, realmStr = '') {
    const ctx = getStContext();
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      return { ok: false, reason: '当前非《道渊》角色卡会话' };
    }
    const ledger = syncAndPersistFateLedger(ctx, snap.statData, snap.sidecarData);
    const liveRealm =
      String(realmStr || '').trim() ||
      String(snap.statData?.道侣?.[charName]?.境界 || snap.statData?.人物?.[charName]?.境界 || '凡人').trim();
    const res = claimLegacyCompanionSeal(ledger, charName, liveRealm);
    if (!res.ok) {
      notifyHost('warning', res.reason);
      return res;
    }
    persistFateLedger(ctx, res.ledger);
    notifyHost('success', `已补录「${res.seal.charName}」第 ${res.seal.orderIndex} 枚道侣心印（成功率 ${res.seal.successRate}%）`);
    return {
      ...res,
      fateState: buildFateSummaryView(res.ledger, snap.statData, {
        pluginDrivingFortunes: collectPluginDrivingFortuneNames(snap.statData),
      }),
    };
  }

  function notifyHost(level, msg) {
    const cleanLevel = ['info', 'success', 'warning', 'error'].includes(level) ? level : 'info';
    const text = String(msg || '').trim();
    if (!text) return;
    try {
      if (win?.toastr && typeof win.toastr[cleanLevel] === 'function') {
        win.toastr[cleanLevel](text);
        return;
      }
    } catch {
      // fallback below
    }
    console.info(`[道渊魔眼][${cleanLevel}] ${text}`);
  }

  function getL2WidgetState(widgetId) {
    const ctx = getStContext();
    const id = String(widgetId || '').trim();
    if (!id) return {};
    const store = ctx?.chatMetadata?.[L2_WIDGET_METADATA_KEY];
    if (store && typeof store === 'object' && store[id] && typeof store[id] === 'object') {
      try {
        return JSON.parse(JSON.stringify(store[id]));
      } catch {
        return { ...store[id] };
      }
    }
    return {};
  }

  function setL2WidgetState(widgetId, patchOrFn) {
    const ctx = getStContext();
    const id = String(widgetId || '').trim();
    if (!id) return {};
    const cur = getL2WidgetState(id);
    const nextRaw =
      typeof patchOrFn === 'function'
        ? patchOrFn(cur)
        : { ...cur, ...(patchOrFn && typeof patchOrFn === 'object' ? patchOrFn : {}) };
    let safeNext = {};
    try {
      safeNext = JSON.parse(JSON.stringify(nextRaw && typeof nextRaw === 'object' ? nextRaw : {}));
    } catch {
      safeNext = {};
    }
    if (ctx) {
      if (!ctx.chatMetadata || typeof ctx.chatMetadata !== 'object') {
        ctx.chatMetadata = {};
      }
      if (
        !ctx.chatMetadata[L2_WIDGET_METADATA_KEY] ||
        typeof ctx.chatMetadata[L2_WIDGET_METADATA_KEY] !== 'object'
      ) {
        ctx.chatMetadata[L2_WIDGET_METADATA_KEY] = {};
      }
      ctx.chatMetadata[L2_WIDGET_METADATA_KEY][id] = safeNext;
      try {
        if (typeof ctx.saveMetadataDebounced === 'function') {
          ctx.saveMetadataDebounced();
        } else if (typeof ctx.saveMetadata === 'function') {
          void ctx.saveMetadata();
        }
      } catch (err) {
        notifyHost('warning', `保存组件元数据失败：${err?.message || '未知异常'}`);
      }
    }
    return safeNext;
  }

  function getL2WidgetUiSettings(widgetId) {
    const id = String(widgetId || '').trim();
    if (!id) return {};
    const s = getSettings();
    const map = s.l2WidgetUiSettings && typeof s.l2WidgetUiSettings === 'object' ? s.l2WidgetUiSettings : {};
    return map[id] && typeof map[id] === 'object' ? { ...map[id] } : {};
  }

  function setL2WidgetUiSettings(widgetId, patch) {
    const id = String(widgetId || '').trim();
    if (!id) return {};
    const s = getSettings();
    const map =
      s.l2WidgetUiSettings && typeof s.l2WidgetUiSettings === 'object'
        ? { ...s.l2WidgetUiSettings }
        : {};
    const next = {
      ...(map[id] && typeof map[id] === 'object' ? map[id] : {}),
      ...(patch && typeof patch === 'object' ? patch : {}),
    };
    map[id] = next;
    saveSettings({ l2WidgetUiSettings: map });
    return next;
  }

  async function writeMvuScopeAtomically(probe, ctx, scope, nextMvuData) {
    const existingBucket = readRawVariableBucketAtScope(ctx, probe, scope);
    const mergedBucket = mergeMvuFieldsPreservingBucket(existingBucket, nextMvuData);

    for (const { mvu } of probe.mvuList) {
      if (!mvu || typeof mvu.replaceMvuData !== 'function') continue;
      try {
        await mvu.replaceMvuData(mergedBucket, scope);
        return { ok: true, via: 'mvu', bucket: mergedBucket };
      } catch (err) {
        logUnexpectedFrameError('Mvu.replaceMvuData failed', err);
      }
    }

    for (const { tavernHelper: th } of probe.tavernHelperList) {
      if (!th || typeof th.replaceVariables !== 'function') continue;
      try {
        await th.replaceVariables(mergedBucket, scope);
        return { ok: true, via: 'tavern-helper', bucket: mergedBucket };
      } catch (err) {
        logUnexpectedFrameError('TavernHelper.replaceVariables failed', err);
      }
    }

    if (scope?.type === 'message' && Number.isInteger(scope.message_id)) {
      const msg = Array.isArray(ctx?.chat) ? ctx.chat[scope.message_id] : null;
      if (msg && typeof msg === 'object') {
        const swipeId = getMessageActiveSwipeId(msg);
        if (!Array.isArray(msg.variables)) msg.variables = [];
        msg.variables[swipeId] = mergedBucket;
        return { ok: true, via: 'chat-variables', bucket: mergedBucket };
      }
    }

    return { ok: false, via: 'none', bucket: mergedBucket };
  }

  function dispatchCrossFrameCustomEvent(probe, eventName, detail) {
    const targets = [];
    if (win) targets.push(win);
    for (const frameWin of probe?.windows || []) {
      if (frameWin && !targets.includes(frameWin)) {
        targets.push(frameWin);
      }
    }
    for (const targetWin of targets) {
      if (typeof targetWin?.dispatchEvent !== 'function') continue;
      try {
        const EventCtor =
          typeof targetWin.CustomEvent === 'function'
            ? targetWin.CustomEvent
            : typeof CustomEvent === 'function'
              ? CustomEvent
              : null;
        if (!EventCtor) continue;
        targetWin.dispatchEvent(new EventCtor(eventName, { detail }));
      } catch (err) {
        logUnexpectedFrameError(`dispatchEvent(${eventName}) failed`, err);
      }
    }
  }

  function getReprocessFloorStatus() {
    const ctx = getStContext();
    const probe = resolveCrossFrameMvuAndTavernHelper(win);
    const located = resolveReprocessTargetAndBaseline(ctx, win);

    if (reprocessingVariables) {
      return {
        canReprocess: false,
        running: true,
        targetIdx: located.targetIdx,
        prevFloorIdx: located.prevFloorIdx,
        swipeId: located.swipeId,
        reason: '正在重新处理本层变量，请稍候…',
      };
    }
    if (extraApiEngine.isRunning() || inFlightImmediateWidgets.size > 0) {
      return {
        canReprocess: false,
        running: false,
        targetIdx: located.targetIdx,
        prevFloorIdx: located.prevFloorIdx,
        swipeId: located.swipeId,
        reason: '魔眼独立 API 推演进行中，请等待完成或中止后再操作',
      };
    }
    if (hostStreaming) {
      return {
        canReprocess: false,
        running: false,
        targetIdx: located.targetIdx,
        prevFloorIdx: located.prevFloorIdx,
        swipeId: located.swipeId,
        reason: '主对话流式生成中，请待生成结束后再重新处理变量',
      };
    }
    if (isGlobalExtraAnalysisActive(probe, mvuExtraAnalysisLock)) {
      return {
        canReprocess: false,
        running: false,
        targetIdx: located.targetIdx,
        prevFloorIdx: located.prevFloorIdx,
        swipeId: located.swipeId,
        reason: 'MVU 正在进行额外模型解析，已暂时锁定变量重算',
      };
    }
    if (!located.ok) {
      return {
        canReprocess: false,
        running: false,
        targetIdx: located.targetIdx,
        prevFloorIdx: located.prevFloorIdx,
        swipeId: located.swipeId,
        reason: located.reason,
      };
    }
    return {
      canReprocess: true,
      running: false,
      targetIdx: located.targetIdx,
      prevFloorIdx: located.prevFloorIdx,
      swipeId: located.swipeId,
      reason: `将以 #${located.prevFloorIdx} 楼为基线重算 #${located.targetIdx} 楼 MVU 变量与侧车`,
    };
  }

  /**
   * Re-runs upstream MVU + `mvu_zod` variable parsing on the latest non-system AI floor
   * starting from the latest prior valid baseline floor (`0 .. targetIdx - 1`),
   * orchestrates `daoyuan:reprocess-variables-start` / `done` ledger-protection events,
   * persists atomically while preserving non-MVU keys & honoring `兼容性.更新到聊天变量`,
   * refreshes inline floor statusbar, and performs idempotent `<MysticEyeData>` sidecar re-scan.
   * @param {{ silent?: boolean }} [opts]
   */
  async function reprocessLatestFloorVariables(opts = {}) {
    const silent = Boolean(opts?.silent);
    const probe = resolveCrossFrameMvuAndTavernHelper(win);

    if (reprocessingVariables) {
      const reason = '正在重新处理本层变量，请稍候完成后再试';
      if (!silent) notifyHost('warning', reason);
      return { ok: false, blocked: true, reason };
    }
    if (extraApiEngine.isRunning() || inFlightImmediateWidgets.size > 0) {
      const reason = '魔眼独立 API 推演进行中，请等待完成或中止后再重新处理变量';
      if (!silent) notifyHost('warning', reason);
      return { ok: false, blocked: true, reason };
    }
    if (hostStreaming) {
      const reason = '主对话正在流式生成中，请待生成结束后再重新处理变量';
      if (!silent) notifyHost('warning', reason);
      return { ok: false, blocked: true, reason };
    }
    if (isGlobalExtraAnalysisActive(probe, mvuExtraAnalysisLock)) {
      const reason = 'MVU 正在进行额外模型解析，已安全拦截变量重算以防状态冲突';
      if (!silent) notifyHost('warning', reason);
      return { ok: false, blocked: true, reason };
    }

    const ctx = getStContext();
    const located = resolveReprocessTargetAndBaseline(ctx, win);
    if (!located.ok) {
      if (!silent) notifyHost('warning', located.reason);
      return {
        ok: false,
        blocked: true,
        targetIdx: located.targetIdx,
        prevFloorIdx: located.prevFloorIdx,
        reason: located.reason,
      };
    }

    const { targetIdx, prevFloorIdx, swipeId, prevMvuData } = located;
    const chatId = String(ctx?.chatId || ctx?.characterId || 'default');
    const targetMsg = ctx?.chat?.[targetIdx];
    const rawMessageText = getMessageActiveText(targetMsg);

    reprocessingVariables = true;
    let reprocessOk = false;
    let reprocessError = '';
    try {
      dispatchCrossFrameCustomEvent(probe, 'daoyuan:reprocess-variables-start', {
        chatId,
        messageId: targetIdx,
        swipeId,
        prevFloorIdx,
      });

      const clonedPrev = clonePlainObjectSafe(prevMvuData);
      if (clonedPrev && typeof clonedPrev === 'object') {
        delete clonedPrev.$internal;
      }

      let nextMvuData = null;
      let usedFallbackParser = false;
      const primaryMvu = probe.primaryMvu;

      if (primaryMvu && typeof primaryMvu.parseMessage === 'function') {
        const parsedRes = await primaryMvu.parseMessage(rawMessageText, clonedPrev);
        const candidate =
          parsedRes && typeof parsedRes === 'object' && parsedRes.stat_data
            ? parsedRes
            : clonedPrev;
        nextMvuData = clonePlainObjectSafe(candidate);
      } else {
        usedFallbackParser = true;
        nextMvuData = applyFallbackUpdateVariablePatches(rawMessageText, clonedPrev);
      }

      if (!nextMvuData || typeof nextMvuData !== 'object' || !nextMvuData.stat_data) {
        throw new Error('变量解析未返回有效的 stat_data 结构');
      }
      delete nextMvuData.$internal;
      if (
        nextMvuData.schema === undefined ||
        nextMvuData.schema === null ||
        nextMvuData.schema === ''
      ) {
        nextMvuData.schema = MVU_DEFAULT_SCHEMA_SENTINEL;
      }

      // P0 Reprocess Protection: idempotently replay current-floor Qiyun gacha/strengthen ops
      // so clicking「重新处理本层变量」never wipes freshly drawn or evolved fortunes!
      const activeFateLedger = readPersistedFateLedger(ctx);
      const targetFloorOpsKey = `${chatId}::${targetIdx}::${swipeId}`;
      applyFloorQiyunOpsToStatData(activeFateLedger, nextMvuData.stat_data, targetFloorOpsKey);

      const writeMsgRes = await writeMvuScopeAtomically(
        probe,
        ctx,
        { type: 'message', message_id: targetIdx },
        nextMvuData
      );
      if (!writeMsgRes.ok) {
        throw new Error('未能写入目标楼层变量作用域');
      }

      const shouldSyncChat = isMvuSyncToChatEnabled(ctx, win);
      let syncedChatScope = false;
      if (shouldSyncChat) {
        const writeChatRes = await writeMvuScopeAtomically(
          probe,
          ctx,
          { type: 'chat' },
          nextMvuData
        );
        syncedChatScope = Boolean(writeChatRes.ok);
      }

      // Sync inline floor statusbar via TavernHelper.setChatMessages if available
      const primaryTh = probe.primaryTavernHelper;
      if (primaryTh && typeof primaryTh.setChatMessages === 'function') {
        try {
          await primaryTh.setChatMessages([{ message_id: targetIdx }], { refresh: 'affected' });
        } catch (err) {
          console.warn('[stHostAdapter] setChatMessages refresh failed after reprocess:', err);
        }
      }

      // Invalidate swipe-level cached sidecar on targetMsg so fresh `<MysticEyeData>` / salvage is parsed
      if (targetMsg?.extra && typeof targetMsg.extra === 'object' && targetMsg.extra.nyp_mystic_eye) {
        delete targetMsg.extra.nyp_mystic_eye;
      }
      const normalizedStat = normalizeStatDataTree(nextMvuData.stat_data);
      const heroName = String(normalizedStat?.主角?.姓名 || '');
      const reparsedFloorSidecar = parseMysticEyeSidecarFromText(rawMessageText, { heroName });
      const floorCacheKey = getChatFloorCacheKey(ctx, targetIdx);
      if (reparsedFloorSidecar) {
        extraSidecarCache.delete(floorCacheKey);
      }

      const cachedFloorSidecar = extraSidecarCache.get(floorCacheKey) || null;
      const sidecarForIngest = reparsedFloorSidecar || cachedFloorSidecar;
      let ingestRes = { dispatchedIds: [], skippedDuplicateIds: [] };
      if (sidecarForIngest) {
        ingestRes = ingestLatestL2WidgetSidecars(sidecarForIngest, {
          source: 'reprocess-variables',
          chatId,
          messageId: targetIdx,
          swipeId,
          isReprocess: true,
        });
      }

      syncPrompt(false);
      reprocessOk = true;
      const message = `✓ 已重算 #${targetIdx} 楼 MVU 变量与魔眼侧车`;
      if (!silent) notifyHost('success', message);
      return {
        ok: true,
        targetIdx,
        prevFloorIdx,
        swipeId,
        usedFallbackParser,
        syncedChatScope,
        dispatchedWidgetIds: ingestRes?.dispatchedIds || [],
        skippedDuplicateWidgetIds: ingestRes?.skippedDuplicateIds || [],
        statData: normalizedStat,
        message,
      };
    } catch (err) {
      reprocessError = String(err?.message || '重新处理本层变量失败');
      console.warn('[stHostAdapter] reprocessLatestFloorVariables failed:', err);
      if (!silent) notifyHost('error', `重新处理 #${targetIdx} 楼变量失败：${reprocessError}`);
      return {
        ok: false,
        targetIdx,
        prevFloorIdx,
        swipeId,
        error: reprocessError,
        reason: reprocessError,
      };
    } finally {
      reprocessingVariables = false;
      dispatchCrossFrameCustomEvent(probe, 'daoyuan:reprocess-variables-done', {
        ok: reprocessOk,
        chatId,
        messageId: targetIdx,
        swipeId,
        prevFloorIdx,
        error: reprocessError || undefined,
      });
    }
  }

  async function mutateStatDataSafeViaMvu(mutatorFn) {
    if (reprocessingVariables) {
      const reason = '正在重新处理本层变量，已安全拦截本次并发写入';
      notifyHost('warning', reason);
      return { ok: false, blocked: true, reason };
    }
    const probe = resolveCrossFrameMvuAndTavernHelper(win);
    if (isGlobalExtraAnalysisActive(probe, mvuExtraAnalysisLock)) {
      const reason = 'MVU 正在进行额外模型解析，已安全拦截本次变量写入以防状态覆盖';
      notifyHost('warning', reason);
      return { ok: false, blocked: true, reason };
    }

    const ctx = getStContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    const resolved = resolveLatestValidFloorSnapshot(ctx, win);

    // Reverse-anchor on `resolved.latestValidIdx` (latest floor holding valid `stat_data.主角`),
    // strictly avoiding writing into a trailing empty User message floor that awaits an AI reply.
    let writeScope = null;
    let sourceBucket = null;
    if (resolved.latestValidIdx >= 0) {
      const targetFloorBucket = readFullMvuBucketAtFloor(ctx, probe, resolved.latestValidIdx);
      if (targetFloorBucket && hasValidDaoyuanProtagonistStat(targetFloorBucket.stat_data)) {
        writeScope = { type: 'message', message_id: resolved.latestValidIdx };
        sourceBucket = targetFloorBucket;
      }
    }
    if (!writeScope) {
      // Turn-0 fallback before any floor message has stamped `stat_data`
      const chatBucket = readRawVariableBucketAtScope(ctx, probe, { type: 'chat' });
      if (chatBucket && chatBucket.stat_data) {
        writeScope = { type: 'chat' };
        sourceBucket = chatBucket;
      } else if (chat.length === 0) {
        const latestBucket = readRawVariableBucketAtScope(ctx, probe, {
          type: 'message',
          message_id: 'latest',
        });
        if (latestBucket && latestBucket.stat_data) {
          writeScope = { type: 'message', message_id: 'latest' };
          sourceBucket = latestBucket;
        }
      }
    }

    if (writeScope && sourceBucket) {
      const nextBucket = clonePlainObjectSafe(sourceBucket);
      delete nextBucket.$internal;
      nextBucket.stat_data = mutateStatDataSafe(nextBucket.stat_data || {}, mutatorFn);
      if (
        nextBucket.schema === undefined ||
        nextBucket.schema === null ||
        nextBucket.schema === ''
      ) {
        nextBucket.schema = MVU_DEFAULT_SCHEMA_SENTINEL;
      }

      const writeRes = await writeMvuScopeAtomically(probe, ctx, writeScope, nextBucket);
      if (writeRes.ok) {
        if (writeScope.type === 'message' && isMvuSyncToChatEnabled(ctx, win)) {
          await writeMvuScopeAtomically(probe, ctx, { type: 'chat' }, nextBucket);
        }
        return {
          ok: true,
          floorIdx: writeScope.type === 'message' ? resolved.latestValidIdx : -1,
          scopeType: writeScope.type,
          statData: normalizeStatDataTree(nextBucket.stat_data),
        };
      }
    }

    const hasAnyBridge =
      probe.mvuList.some(({ mvu }) => typeof mvu?.replaceMvuData === 'function') ||
      probe.tavernHelperList.some(({ tavernHelper }) => typeof tavernHelper?.replaceVariables === 'function');
    const reason = hasAnyBridge
      ? '当前楼层尚无有效 MVU stat_data 快照'
      : '未检测到 Mvu 接口，无法写入 stat_data';
    notifyHost('warning', reason);
    return { ok: false, reason };
  }

  async function triggerImmediateL2Action(widgetId, record) {
    const cleanWidgetId = String(widgetId || '').trim();
    if (!cleanWidgetId) {
      return { ok: false, error: '无效的组件 ID' };
    }
    if (inFlightImmediateWidgets.has(cleanWidgetId)) {
      const msg = '当前组件正在等待上一条即时推演回包，请稍候再试';
      notifyHost('warning', msg);
      return { ok: false, busy: true, error: msg, notified: true };
    }

    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) {
      const msg = '当前非《道渊》角色卡作用域，无法触发即时推演';
      notifyHost('warning', msg);
      return { ok: false, error: msg, notified: true };
    }

    const settings = getSettings();
    const extraCfg = normalizeExtraApiConfig(settings.extraApi);
    const pmCfg = getPromptConfig();
    const requestId = String(record?.id || `imm_${Date.now()}`).trim();

    inFlightImmediateWidgets.add(cleanWidgetId);
    try {
      // Channel 1: Independent Extra API enabled -> lightweight `<MysticEyeData>` request via extraApiEngine
      if (extraCfg.enabled) {
        const res = await extraApiEngine.runImmediateWidgetAnalysis({
          widgetId: cleanWidgetId,
          requestId,
        });
        if (!res?.ok) {
          const msg = String(res?.error || '独立接口即时推演失败');
          notifyHost('error', `即时推演失败：${msg}（待办动作已保留在队列中）`);
          return { ok: false, error: msg, channel: res?.channel || 'extra-api', notified: true };
        }
        return {
          ok: true,
          channel: res.channel || `extra-api:${extraCfg.provider}`,
          parsed: res.parsed,
          requestId,
        };
      }

      // Channel 2: SillyTavern silent native generation (`TavernHelper.generateRaw` -> `stContext.generateQuietPrompt`)
      // STRICT REDLINE: Never touch the main chat composer DOM, never invoke `/trigger` or `generate('normal')`!
      const crossFrameTh = resolveCrossFrameMvuAndTavernHelper(win).primaryTavernHelper;
      const messages = buildImmediateL2ActionMessages({
        promptManager: pmCfg,
        statData: snap.statData || {},
        sidecarData: snap.sidecarData || {},
        latestNarrativeText: getLatestNarrativeText(),
        hostDeps: buildWidgetHostDeps(),
        widgetId: cleanWidgetId,
        targetCharName: String(
          record?.targetCharName ||
            record?.target ||
            record?.payload?.targetCharName ||
            record?.payload?.target ||
            ''
        ).trim(),
        win,
        tavernHelper: crossFrameTh || win?.TavernHelper || null,
        stContext: getStContext(),
      });
      const timeoutMs = Math.min(180_000, Math.max(15_000, (Number(extraCfg.timeoutSec) || 120) * 1000));
      const ch2Ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      silentImmediateController = ch2Ctrl;
      let silentRes = null;
      try {
        silentRes = await invokeSilentStGeneration({
          messages,
          tavernHelper: crossFrameTh || win?.TavernHelper || null,
          stContext: getStContext(),
          timeoutMs,
          signal: ch2Ctrl?.signal || null,
        });
      } finally {
        if (silentImmediateController === ch2Ctrl) {
          silentImmediateController = null;
        }
      }

      const parsed = parseExtraModelSidecarOutput(String(silentRes.text || ''), {
        targetWidgetId: cleanWidgetId,
      });
      if (!parsed) {
        const msg = '静默推演返回未能解析出有效侧车 JSON（待办动作已保留在队列中，可重试）';
        notifyHost('error', msg);
        return { ok: false, error: msg, channel: silentRes.channel, notified: true };
      }

      const ctx = getStContext();
      const resolved = resolveLatestValidFloorSnapshot(ctx, win);
      const cacheKey = getChatFloorCacheKey(ctx, resolved.sidecarFloorIdx);
      const prevCached = extraSidecarCache.get(cacheKey);
      extraSidecarCache.set(
        cacheKey,
        prevCached ? mergeSidecarWithExtraOverride(prevCached, parsed) : parsed
      );
      if (extraSidecarCache.size > 16) {
        const firstKey = extraSidecarCache.keys().next().value;
        if (firstKey) extraSidecarCache.delete(firstKey);
      }

      const ingestRes = ingestLatestL2WidgetSidecars(parsed, {
        source: 'immediate-st-quiet',
        requestId,
        widgetId: cleanWidgetId,
      });
      for (const wid of new Set([cleanWidgetId, ...(ingestRes?.dispatchedIds || [])])) {
        emitWidgetStateChanged(wid);
      }
      return {
        ok: true,
        channel: silentRes.channel,
        parsed,
        dispatchedIds: ingestRes?.dispatchedIds || [],
        requestId,
      };
    } catch (err) {
      if (err?.isManualAbort || err?.name === 'ManualAbortError') {
        return { ok: false, aborted: true, error: '已手动中止即时推演', notified: true };
      }
      const msg = err?.message || '免推楼层静默推演异常';
      notifyHost('error', `即时推演失败：${msg}（待办动作已保留在队列中）`);
      return { ok: false, error: msg, notified: true };
    } finally {
      inFlightImmediateWidgets.delete(cleanWidgetId);
    }
  }

  function getLatestFloorMeta() {
    const ctx = getStContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    const resolved = resolveLatestValidFloorSnapshot(ctx, win);
    const idx = resolved.sidecarFloorIdx >= 0 ? resolved.sidecarFloorIdx : chat.length - 1;
    const msg = idx >= 0 && chat[idx] ? chat[idx] : null;
    const swipeId = Number.isInteger(msg?.swipe_id) ? msg.swipe_id : 0;
    return {
      chatId: String(ctx?.chatId || ctx?.characterId || 'default'),
      messageId: idx >= 0 ? idx : 'latest',
      swipeId,
    };
  }

  function abortExtraApiRequest(reason) {
    const res = extraApiEngine.abortCurrentRequest(reason);
    let abortedSilent = false;
    if (silentImmediateController) {
      abortedSilent = true;
      const ctrl = silentImmediateController;
      silentImmediateController = null;
      try {
        ctrl.abort(reason || '已手动中止当前请求');
      } catch {
        // ignore
      }
    }
    inFlightImmediateWidgets.clear();
    return {
      ok: Boolean(res?.ok || abortedSilent),
      aborted: Boolean(res?.aborted || abortedSilent),
      message:
        res?.aborted || abortedSilent
          ? reason || '已手动中止当前请求'
          : res?.message || '当前无进行中的请求',
    };
  }

  function buildWidgetHostDeps() {
    return {
      getOutputMode: () => (normalizeExtraApiConfig(getSettings().extraApi).enabled ? 'extra-api' : 'main-chat'),
      getStatData: () => getSnapshot().statData,
      mutateStatData: mutateStatDataSafeViaMvu,
      getWidgetState: getL2WidgetState,
      setWidgetState: setL2WidgetState,
      getUiSettings: getL2WidgetUiSettings,
      setUiSettings: setL2WidgetUiSettings,
      triggerImmediateAction: triggerImmediateL2Action,
      abortExtraApiRequest: (reason) => abortExtraApiRequest(reason),
      onWidgetStateChanged: emitWidgetStateChanged,
      isMobile: typeof win?.innerWidth === 'number' ? win.innerWidth <= 640 : false,
      resolvePortrait: (name, opts = {}) => {
        const snap = getSnapshot();
        const heroName = String(snap.statData?.主角?.姓名 || '主角');
        const heroGender = String(snap.statData?.主角?.性别 || '');
        if (portraitManager) {
          return portraitManager.resolvePortraitForTarget(
            { name: String(name || '').trim(), ...(opts || {}) },
            { heroName, heroGender }
          );
        }
        return { url: '', fallbackUrl: '', sourceType: 'fallback', sourceLabel: '国风灵印兜底' };
      },
      notify: notifyHost,
    };
  }

  function getL2WidgetsPromptAddon(addonOpts = {}) {
    const snap = getSnapshot();
    const ignoreExtraLock = Boolean(addonOpts && typeof addonOpts === 'object' && addonOpts.ignoreExtraLock);
    const probe = resolveCrossFrameMvuAndTavernHelper(win);
    const isDuringExtra =
      Boolean(mvuExtraAnalysisLock) ||
      probe.mvuList.some(
        ({ mvu }) => typeof mvu?.isDuringExtraAnalysis === 'function' && mvu.isDuringExtraAnalysis()
      );
    if (!snap.activeOnDaoyuan || (!ignoreExtraLock && isDuringExtra)) return '';
    const onlyPending = Boolean(addonOpts && typeof addonOpts === 'object' && addonOpts.onlyPending);
    const targetWidgetId = String(addonOpts && typeof addonOpts === 'object' ? addonOpts.targetWidgetId || '' : '');
    const channel =
      addonOpts && typeof addonOpts === 'object' && addonOpts.channel
        ? addonOpts.channel
        : onlyPending
          ? 'immediate'
          : 'extra-api';
    const compiled = compileWidgetPromptsForChannel(getPromptConfig(), {
      channel,
      statData: snap.statData,
      sidecarData: snap.sidecarData,
      latestNarrativeText: getLatestNarrativeText(),
      focusedSystemFortune,
      hostDeps: buildWidgetHostDeps(),
      targetWidgetId,
      forceActivateTarget: onlyPending && Boolean(targetWidgetId),
    });
    if (channel === 'immediate') {
      return (
        (compiled.immediateBlocks || []).map((b) => String(b?.content || '')).filter(Boolean).join('\n') ||
        compiled.protocolMergeAddon ||
        ''
      );
    }
    return compiled.protocolMergeAddon || '';
  }

  /**
   * @param {any} [overrideParsed]
   * @param {any} [overrideMeta]
   */
  function ingestLatestL2WidgetSidecars(overrideParsed = null, overrideMeta = null) {
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) return { dispatchedIds: [] };
    const meta = { ...getLatestFloorMeta(), ...(overrideMeta || {}) };
    // Passive floor ingest (`overrideParsed === null`) MUST ONLY dispatch the latest non-user floor's own
    // `latestFloorL2Widgets` / `latestFloorUserSystems` (plus current-floor `extraSidecarCache`), NEVER replaying
    // 60-floor historic widget payloads from older floors!
    const effectiveSidecar = overrideParsed
      ? overrideParsed
      : {
          ...(snap.sidecarData || {}),
          l2Widgets:
            snap.sidecarData?.latestFloorL2Widgets &&
            typeof snap.sidecarData.latestFloorL2Widgets === 'object'
              ? snap.sidecarData.latestFloorL2Widgets
              : {},
          userSystems:
            snap.sidecarData?.latestFloorUserSystems &&
            typeof snap.sidecarData.latestFloorUserSystems === 'object'
              ? snap.sidecarData.latestFloorUserSystems
              : {},
        };
    const res = dispatchL2WidgetsSidecarIngest({
      parsedSidecar: effectiveSidecar,
      meta,
      statData: snap.statData,
      hostDeps: buildWidgetHostDeps(),
      isReprocess: Boolean(overrideMeta?.isReprocess),
    });
    for (const wid of res?.dispatchedIds || []) {
      emitWidgetStateChanged(wid);
    }
    return res;
  }

  function handleFloorRollback(rollbackMeta = {}) {
    const ctx = getStContext();
    const cleanMeta = {};
    if (rollbackMeta && typeof rollbackMeta === 'object') {
      for (const [k, v] of Object.entries(rollbackMeta)) {
        if (v !== undefined && v !== null) cleanMeta[k] = v;
      }
    }
    const chatKey = String(cleanMeta.chatId || ctx?.chatId || ctx?.characterId || 'default');
    const prefix = `${chatKey}::`;
    const hasExplicitNum =
      cleanMeta.messageId !== undefined &&
      cleanMeta.messageId !== '' &&
      Number.isFinite(Number(cleanMeta.messageId));
    const targetFloor = hasExplicitNum ? Number(cleanMeta.messageId) : NaN;

    for (const key of Array.from(extraSidecarCache.keys())) {
      if (!key.startsWith(prefix)) continue;
      const floorPart = key.slice(prefix.length);
      if (!hasExplicitNum || floorPart === 'latest') {
        extraSidecarCache.delete(key);
        continue;
      }
      const floorNum = Number(floorPart);
      if (!Number.isFinite(floorNum) || floorNum >= targetFloor) {
        extraSidecarCache.delete(key);
      }
    }

    // P0 Rollback Guard: revert Fate Ledger & per-floor Qiyun operations on MESSAGE_SWIPED / MESSAGE_DELETED
    const activeLedgerBeforeRollback = readPersistedFateLedger(ctx);
    const targetSwipeId =
      cleanMeta.swipeId !== undefined && cleanMeta.swipeId !== null
        ? Number(cleanMeta.swipeId)
        : hasExplicitNum && Array.isArray(ctx?.chat) && ctx.chat[targetFloor]
          ? getMessageActiveSwipeId(ctx.chat[targetFloor])
          : NaN;
    const rollbackRes = rollbackFloorQiyunOps(activeLedgerBeforeRollback, {
      chatId: chatKey,
      targetFloor: hasExplicitNum ? targetFloor : NaN,
      targetSwipeId,
      reason: String(cleanMeta.reason || 'delete'),
    });
    if (rollbackRes.rolledBack) {
      persistFateLedger(ctx, rollbackRes.ledger);
    }

    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) return { notifiedIds: [], fateRolledBack: rollbackRes.rolledBack };
    const meta = { ...getLatestFloorMeta(), ...cleanMeta };
    const widgetRes = dispatchL2WidgetsRollbackFloor({
      meta,
      statData: snap.statData,
      hostDeps: buildWidgetHostDeps(),
    });
    return {
      ...widgetRes,
      fateRolledBack: rollbackRes.rolledBack,
      revertedFateFloorKeys: rollbackRes.revertedKeys,
    };
  }

  const extraApiEngine = createExtraApiEngine({
    getSettings,
    getSnapshot,
    getLatestNarrativeText,
    getL2WidgetsPromptAddon,
    getWidgetHostDeps: buildWidgetHostDeps,
    getStContext,
    getTavernHelper: () => resolveCrossFrameMvuAndTavernHelper(win).primaryTavernHelper || win?.TavernHelper || null,
    getWindow: () => win,
    onSidecarParsed: (parsed, meta = {}) => {
      const ctx = getStContext();
      const resolved = resolveLatestValidFloorSnapshot(ctx, win);
      const cacheKey = getChatFloorCacheKey(ctx, resolved.sidecarFloorIdx);
      const prevCached = extraSidecarCache.get(cacheKey);
      extraSidecarCache.set(
        cacheKey,
        prevCached ? mergeSidecarWithExtraOverride(prevCached, parsed) : parsed
      );
      // Keep cache bounded to 16 recent floors
      if (extraSidecarCache.size > 16) {
        const firstKey = extraSidecarCache.keys().next().value;
        if (firstKey) extraSidecarCache.delete(firstKey);
      }
      const ingestRes = ingestLatestL2WidgetSidecars(parsed, {
        source: meta?.source || 'extra-api',
        requestId: meta?.requestId || '',
        widgetId: meta?.widgetId || '',
      });
      if (meta?.widgetId) {
        emitWidgetStateChanged(meta.widgetId);
      }
      for (const wid of ingestRes?.dispatchedIds || []) {
        emitWidgetStateChanged(wid);
      }
    },
    onStatusChange: (nextStatus) => {
      for (const cb of extraApiStatusListeners) {
        try {
          cb(nextStatus);
        } catch {
          // ignore
        }
      }
    },
    isSandbox: false,
  });

  function syncPrompt(isExtraAnalysis = false) {
    const ctx = getStContext();
    const settings = getSettings();
    const statData = readSafeDaoyuanStatData(ctx, 'latest', win);
    return syncExtensionPromptWithHost({
      stContext: ctx,
      tavernHelper: resolveCrossFrameMvuAndTavernHelper(win).primaryTavernHelper || win?.TavernHelper,
      statData,
      settings,
      focusedSystemFortune,
      isExtraAnalysis: isExtraAnalysis || mvuExtraAnalysisLock || extraApiEngine.isRunning(),
      useTransientPromptManager: true,
    });
  }

  /**
   * Returns the unified sidecar output mode derived directly from `extraApi.enabled`.
   * @returns {'main-chat' | 'extra-api'}
   */
  function getOutputMode() {
    const api = normalizeExtraApiConfig(getSettings().extraApi);
    return api.enabled ? 'extra-api' : 'main-chat';
  }

  /**
   * Atomically switches between `'main-chat'` (随 AI 直出) and `'extra-api'` (额外 API 输出),
   * merging optional unsaved form drafts, validating provider readiness before switching,
   * syncing prompt suppression/restoration immediately, and silently completing the current
   * floor if it lacks sidecar data.
   *
   * @param {'main-chat' | 'extra-api'} targetMode
   * @param {{
   *   draftExtraApi?: Record<string, any> | null,
   *   silent?: boolean,
   *   triggerMissingAnalysis?: boolean,
   * }} [opts]
   */
  function setOutputMode(targetMode, opts = {}) {
    const nextMode = targetMode === 'extra-api' ? 'extra-api' : 'main-chat';
    const curSaved = normalizeExtraApiConfig(getSettings().extraApi);
    const mergedCfg =
      opts?.draftExtraApi && typeof opts.draftExtraApi === 'object'
        ? normalizeExtraApiConfig({ ...curSaved, ...opts.draftExtraApi })
        : curSaved;

    if (nextMode === 'main-chat') {
      const nextApi = normalizeExtraApiConfig({ ...mergedCfg, enabled: false });
      saveSettings({ extraApi: nextApi });
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb({ extraApi: nextApi, outputMode: 'main-chat' });
        } catch {
          // ignore
        }
      }
      return {
        ok: true,
        switched: true,
        mode: 'main-chat',
        openConfigHub: false,
        triggeredAnalysis: false,
        missingFields: [],
        extraApi: sanitizeExtraApiForPublic(nextApi),
        message: '已切换为「随 AI 直出」：主对话将一并输出侧车洞察',
      };
    }

    // Switching to 'extra-api': validate channel readiness BEFORE mutating `enabled`
    const check = validateExtraApiCredentials(mergedCfg);
    if (!check.ready) {
      if (!opts?.silent) {
        notifyHost('warning', check.reason);
      }
      return {
        ok: false,
        switched: false,
        mode: getOutputMode(),
        openConfigHub: true,
        triggeredAnalysis: false,
        missingFields: check.missingFields,
        reason: check.reason,
        message: check.reason,
      };
    }

    const nextApi = normalizeExtraApiConfig({
      ...mergedCfg,
      enabled: true,
      autoParseOnMissing: true,
    });
    saveSettings({ extraApi: nextApi });
    syncPrompt(false);
    for (const cb of settingsListeners) {
      try {
        cb({ extraApi: nextApi, outputMode: 'extra-api' });
      } catch {
        // ignore
      }
    }

    let triggeredAnalysis = false;
    const snap = getSnapshot();
    if (
      opts?.triggerMissingAnalysis !== false &&
      snap.activeOnDaoyuan &&
      !snap.hasCurrentFloorSidecar
    ) {
      triggeredAnalysis = true;
      void extraApiEngine.runSidecarAnalysis({ force: false }).catch(() => {
        // errors are already reported via extraApiEngine status listeners
      });
    }

    const chanLabel = getExtraApiProviderLabel(nextApi.provider);
    return {
      ok: true,
      switched: true,
      mode: 'extra-api',
      openConfigHub: false,
      triggeredAnalysis,
      missingFields: [],
      extraApi: sanitizeExtraApiForPublic(nextApi),
      message: triggeredAnalysis
        ? `已切换为「额外 API 输出」（${chanLabel}），并已静默补全当前楼层洞察`
        : `已切换为「额外 API 输出」（${chanLabel}），主对话核心协议已自动抑制`,
    };
  }

  /**
   * Transiently injects main-chat prompt entries directly into `evData.chat` during
   * `CHAT_COMPLETION_PROMPT_READY`. Zero `TavernHelper.injectPrompts` writes; respects
   * `extraApi.enabled` auto-suppression of core `<MysticEyeData>` protocol while preserving
   * user-authored custom main-chat entries.
   * @param {any} evData
   * @param {boolean} [isExtraAnalysis]
   */
  function injectMainChatPromptsOnReady(evData, isExtraAnalysis = false) {
    const ctx = getStContext();
    const settings = getSettings();
    const snap = getSnapshot();
    if (
      !snap.activeOnDaoyuan ||
      settings.enabled === false ||
      settings.enableProtocolInjection === false ||
      isExtraAnalysis ||
      mvuExtraAnalysisLock ||
      extraApiEngine.isRunning()
    ) {
      return { injectedCount: 0, skipped: true };
    }
    const pmCfg = normalizePromptManagerConfig(settings.promptManager);
    const activeFateLedger = readPersistedFateLedger(ctx);
    const difficultyPromptEntry = buildDifficultyTransientPromptEntry(activeFateLedger, ctx);
    const entries = buildMainChatTransientInjections({
      promptManager: pmCfg,
      statData: snap.statData,
      sidecarData: snap.sidecarData,
      latestNarrative: getLatestNarrativeText(),
      focusedSystemFortune,
      hostDeps: buildWidgetHostDeps(),
      extraApiEnabled: Boolean(settings.extraApi?.enabled),
      difficultyPromptEntry,
    });
    const injectedCount = injectTransientMainChatPrompts(evData, entries, {
      isDaoyuanActive: snap.activeOnDaoyuan,
      activeOnDaoyuan: snap.activeOnDaoyuan,
      enabled: settings.enabled !== false && settings.enableProtocolInjection !== false,
      isExtraAnalysis: false,
    });
    return { injectedCount, skipped: false };
  }

  function getPromptConfig() {
    return normalizePromptManagerConfig(getSettings().promptManager);
  }

  function resetCorePrompts() {
    const nextPm = resetCorePromptEntries(getPromptConfig());
    saveSettings({ promptManager: nextPm });
    syncPrompt(false);
    for (const cb of settingsListeners) {
      try {
        cb({ promptManager: nextPm });
      } catch {
        // ignore
      }
    }
    return nextPm;
  }

  function resetWidgetPrompt(widgetId) {
    const nextPm = resetWidgetPromptToDefault(getPromptConfig(), widgetId);
    saveSettings({ promptManager: nextPm });
    syncPrompt(false);
    for (const cb of settingsListeners) {
      try {
        cb({ promptManager: nextPm });
      } catch {
        // ignore
      }
    }
    return nextPm;
  }

  function listTavernPresets() {
    const pmCfg = getPromptConfig();
    const uploadedPreset = pmCfg.uploadedPresetJson
      ? { name: pmCfg.uploadedPresetName || '已上传预设', raw: pmCfg.uploadedPresetJson }
      : null;
    return inspectAvailableTavernPresets({
      win,
      tavernHelper: resolveCrossFrameMvuAndTavernHelper(win).primaryTavernHelper || win?.TavernHelper || null,
      stContext: getStContext(),
      uploadedPreset,
    });
  }

  function readTavernPreset(presetName) {
    const pmCfg = getPromptConfig();
    const uploadedPreset = pmCfg.uploadedPresetJson
      ? { name: pmCfg.uploadedPresetName || '已上传预设', raw: pmCfg.uploadedPresetJson }
      : null;
    return readTavernPresetByName(presetName, {
      win,
      tavernHelper: resolveCrossFrameMvuAndTavernHelper(win).primaryTavernHelper || win?.TavernHelper || null,
      stContext: getStContext(),
      uploadedPreset,
    });
  }

  function importTavernPresetObject(rawObj, fallbackName = '自定义上传预设') {
    const parsed = importPromptManagerConfigJson(rawObj, getPromptConfig(), fallbackName);
    if (!parsed.ok) return parsed;
    if (parsed.kind === 'prompt-manager' && parsed.config) {
      saveSettings({ promptManager: parsed.config });
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb({ promptManager: parsed.config });
        } catch {
          // ignore
        }
      }
    } else if (parsed.kind === 'st-preset' && parsed.presetObject) {
      const cur = getPromptConfig();
      const nextPm = normalizePromptManagerConfig({
        ...cur,
        uploadedPresetName: parsed.presetName || fallbackName,
        uploadedPresetJson: parsed.presetObject,
        presetTarget: '__uploaded__',
        selectedPresetPromptIds: [],
      });
      saveSettings({ promptManager: nextPm });
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb({ promptManager: nextPm });
        } catch {
          // ignore
        }
      }
      return { ...parsed, config: nextPm };
    }
    return parsed;
  }

  function previewAssembledPrompts(opts = {}) {
    const settings = getSettings();
    const snap = getSnapshot();
    const pmCfg = normalizePromptManagerConfig(opts.promptManager || settings.promptManager);
    const provider = opts.provider || settings.extraApi?.provider || 'st-native';
    const target = opts.target || 'extra-api';
    return buildLivePayloadPreview({
      promptManager: pmCfg,
      provider,
      target,
      widgetId: opts?.widgetId || '',
      statData: snap.statData,
      sidecarData: snap.sidecarData,
      latestNarrative: getLatestNarrativeText(),
      focusedSystemFortune,
      hostDeps: buildWidgetHostDeps(),
      extraApiEnabled: Boolean(settings.extraApi?.enabled),
      tavernHelper: resolveCrossFrameMvuAndTavernHelper(win).primaryTavernHelper || win?.TavernHelper || null,
      stContext: getStContext(),
    });
  }

  function runDomPurifierIfEnabled() {
    if (hostStreaming) return 0;
    const settings = getSettings();
    if (settings.enableDomPurifier !== false && win?.document) {
      return purifyMysticEyeDomNodes(win.document);
    }
    return 0;
  }

  function setHostStreaming(streaming) {
    hostStreaming = Boolean(streaming);
    return hostStreaming;
  }

  function isHostStreaming() {
    return hostStreaming;
  }

  function setExtraAnalysisLock(locked) {
    mvuExtraAnalysisLock = Boolean(locked);
    if (extraLockTimer) {
      clearTimeout(extraLockTimer);
      extraLockTimer = null;
    }
    if (mvuExtraAnalysisLock) {
      extraLockTimer = setTimeout(() => {
        mvuExtraAnalysisLock = false;
        extraLockTimer = null;
        syncPrompt(false);
      }, EXTRA_ANALYSIS_LOCK_TIMEOUT_MS);
    }
  }

  async function triggerPortraitRescan(allowRemote = false) {
    const pm = await ensurePortraitManager();
    if (!pm) return null;
    const snap = getSnapshot();
    if (!snap.activeOnDaoyuan) return null;
    const sd = snap.statData || {};
    const known = [
      ...Object.keys(sd.道侣 || {}),
      ...Object.keys(sd.灵宠 || {}),
      ...Object.keys(sd.人物 || {}),
      ...Object.keys(sd.绝色榜 || {}),
      ...Object.keys(snap.sidecarData?.在场 || {}),
    ].filter((n) => n && !n.startsWith('$'));
    pm.setKnownCharacterNames?.(known);
    return pm.rescanAllPortraitSources(allowRemote);
  }

  function destroy() {
    if (extraLockTimer) {
      clearTimeout(extraLockTimer);
      extraLockTimer = null;
    }
    if (silentImmediateController) {
      try {
        silentImmediateController.abort('宿主适配器销毁');
      } catch {
        // ignore
      }
      silentImmediateController = null;
    }
    extraSidecarCache.clear();
    settingsListeners.clear();
    portraitListeners.clear();
    extraApiStatusListeners.clear();
    widgetStateListeners.clear();
    inFlightImmediateWidgets.clear();
    portraitManager?.destroy?.();
    portraitManager = null;
    portraitInitPromise = null;
  }

  return {
    getStContext,
    getSettings,
    getSnapshot,
    ensurePortraitManager,
    getPortraitManager: () => portraitManager,
    getUserDefaultPortraits: () =>
      normalizeUserDefaultPortraitsSettings(getSettings().userDefaultPortraits),
    setUserDefaultPortraits: (partial) => {
      const cur = normalizeUserDefaultPortraitsSettings(getSettings().userDefaultPortraits);
      const next = normalizeUserDefaultPortraitsSettings({
        ...cur,
        ...(partial && typeof partial === 'object' ? partial : {}),
      });
      saveSettings({ userDefaultPortraits: next });
      for (const cb of settingsListeners) {
        try {
          cb({ userDefaultPortraits: next });
        } catch {
          // ignore
        }
      }
      return next;
    },
    resetUserDefaultPortraits: () => {
      const next = { ...DEFAULT_USER_PORTRAITS };
      saveSettings({ userDefaultPortraits: next });
      portraitManager?.resetUserDefaultPortraits?.();
      for (const cb of settingsListeners) {
        try {
          cb({ userDefaultPortraits: next });
        } catch {
          // ignore
        }
      }
      return next;
    },
    triggerPortraitRescan,
    onPortraitChange: (cb) => {
      if (typeof cb === 'function') portraitListeners.add(cb);
      return () => portraitListeners.delete(cb);
    },
    onSettingsChanged: (cb) => {
      if (typeof cb === 'function') settingsListeners.add(cb);
      return () => settingsListeners.delete(cb);
    },
    onExtraApiStatusChange: (cb) => {
      if (typeof cb === 'function') extraApiStatusListeners.add(cb);
      return () => extraApiStatusListeners.delete(cb);
    },
    onL2WidgetStateChange: (cb) => {
      if (typeof cb === 'function') widgetStateListeners.add(cb);
      return () => widgetStateListeners.delete(cb);
    },
    getExtraApiStatus: () => extraApiEngine.getStatus(),
    abortExtraApiRequest,
    getDebugForceUnlock: () => Boolean(getSettings().debugForceUnlock || getL2WidgetDebugForceUnlock()),
    setDebugForceUnlock: (enabled) => {
      const flag = Boolean(enabled);
      saveSettings({ debugForceUnlock: flag });
      setL2WidgetDebugForceUnlock(flag);
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb({ debugForceUnlock: flag });
        } catch {
          // ignore
        }
      }
      return flag;
    },
    getCrossRealmFortuneLink: () => {
      const s = getSettings();
      if (s && 'crossRealmFortuneLink' in s) return Boolean(s.crossRealmFortuneLink);
      return Boolean(getL2WidgetCrossRealmLink());
    },
    setCrossRealmFortuneLink: (enabled) => {
      const flag = Boolean(enabled);
      saveSettings({ crossRealmFortuneLink: flag });
      setL2WidgetCrossRealmLink(flag);
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb({ crossRealmFortuneLink: flag });
        } catch {
          // ignore
        }
      }
      return flag;
    },
    getEnableDarkLivestream: () => {
      const s = getSettings();
      return s ? s.enableDarkLivestream !== false : true;
    },
    setEnableDarkLivestream: (enabled) => {
      const flag = Boolean(enabled);
      saveSettings({ enableDarkLivestream: flag });
      for (const cb of settingsListeners) {
        try {
          cb({ enableDarkLivestream: flag });
        } catch {
          // ignore
        }
      }
      return flag;
    },
    getDisabledWidgetIds: () => {
      const s = getSettings();
      return Array.isArray(s?.disabledWidgetIds) ? [...s.disabledWidgetIds] : [];
    },
    syncDisabledWidgetsToRegistry: () => syncDisabledWidgetsToRegistry(),
    listL2Widgets: (opts = {}) => listL2Widgets({ ...(opts || {}), side: 'all', summaryOnly: true }),
    setWidgetEnabled: (widgetId, enabled) => {
      const cleanId = String(widgetId || '').trim();
      if (!cleanId) return false;
      const nextEnabled = Boolean(enabled);
      const curSet = new Set(
        (Array.isArray(getSettings().disabledWidgetIds) ? getSettings().disabledWidgetIds : [])
          .map((x) => String(x || '').trim())
          .filter(Boolean)
      );
      if (nextEnabled) curSet.delete(cleanId);
      else curSet.add(cleanId);
      const updated = setL2WidgetEnabled(cleanId, nextEnabled);
      saveSettings({ disabledWidgetIds: Array.from(curSet) });
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb({ disabledWidgetIds: Array.from(curSet) });
        } catch {
          // ignore
        }
      }
      return updated;
    },
    getOutputMode,
    setOutputMode,
    fetchExtraApiModels: (overrideCfg) => extraApiEngine.fetchAvailableModels(overrideCfg),
    testExtraApiConnection: (overrideCfg) => extraApiEngine.testConnection(overrideCfg),
    runExtraSidecarAnalysis: (runOpts) => extraApiEngine.runSidecarAnalysis(runOpts),
    runImmediateL2WidgetAnalysis: (runOpts) => extraApiEngine.runImmediateWidgetAnalysis(runOpts),
    getPromptConfig,
    resetCorePrompts,
    resetWidgetPrompt,
    listTavernPresets,
    readTavernPreset,
    importTavernPresetObject,
    previewAssembledPrompts,
    injectMainChatPromptsOnReady,
    onUpdateSettings: (partial) => {
      saveSettings(partial);
      syncPrompt(false);
      for (const cb of settingsListeners) {
        try {
          cb(partial || {});
        } catch {
          // ignore
        }
      }
    },
    resetFloorToLatest: () => {
      // Latest-floor-only mode: kept as no-op for caller compatibility
    },
    setExtraAnalysisLock,
    getExtraAnalysisLock: () => mvuExtraAnalysisLock,
    setHostStreaming,
    isHostStreaming,
    getL2WidgetState,
    setL2WidgetState,
    getL2WidgetUiSettings,
    setL2WidgetUiSettings,
    mutateStatDataSafeViaMvu,
    reprocessLatestFloorVariables,
    getReprocessFloorStatus,
    isReprocessingVariables: () => reprocessingVariables,
    getFateState,
    upgradeDifficulty,
    generateBreakthroughTriple,
    executeBreakthroughDraw,
    executeRegularStrengthen,
    executeHeartSealAction,
    manualClaimCompanionSeal,
    triggerImmediateL2Action,
    getL2WidgetsPromptAddon,
    ingestLatestL2WidgetSidecars,
    handleFloorRollback,
    notifyHost,
    syncPrompt,
    runDomPurifierIfEnabled,
    getLatestFloorMeta,
    destroy,
  };
}
