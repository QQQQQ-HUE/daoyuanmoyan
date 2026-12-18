/**
 * Char & User Universal L2 Dynamic Widget Registry & Isomorphic Bridge (`l2WidgetRegistry.js`)
 * for 《道渊 5.5》 SillyTavern Native Extension & AIS Workshop Isomorphic Sandbox.
 *
 * Standard Single-File ES Module L2Widget Contract (`export default { ... }`):
 *   - id: string (required, unique kebab-case e.g. 'alchemy-furnace')
 *   - version?: string (default '1.0.0')
 *   - title: string (required, display label on L2 micro-tab)
 *   - icon?: string (default '◈')
 *   - side: 'user' | 'char' | 'both' (required)
 *   - matchFortunes?: string[] (active & non-suppressed fortune names; supports bidirectional '真·' equivalence; empty = always unlocked)
 *   - matchMode?: 'any' | 'all' (default 'any'; 'all' requires every fortune in matchFortunes to be active & non-suppressed)
 *   - canShow?: (ctx: { side: 'char' | 'user' | 'prompt', charName: string, charData: any, charItem: any, isSpiritPet: boolean, statData: any, activeFortunes: string[], isFortuneActive: (name: string) => boolean }) => boolean
 *   - enabled?: boolean (default true; disabled widgets never unlock or supersede built-in panels)
 *   - supersedeBuiltin?: boolean (default true; set false to keep built-in panels alongside this widget)
 *   - foldUserHeaderBlocks?: boolean (when true on User L2, folds astrolabe/dao-body/filter/qy-list via Keep-Alive)
 *   - css?: string (deduplicated injection inside Shadow DOM <style>)
 *   - getBadge?: (bridge) => string | number | boolean | null
 *   - mount: (rootEl, bridge, ctx) => void | (() => void)
 *   - update?: (rootEl, bridge, ctx) => void
 *   - unmount?: (rootEl, ctx) => void
 *   - sidecarSpec?: {
 *       buildPromptHint?: (bridge) => string,
 *       onIngestSidecar?: (payload, meta, bridge) => void,
 *       onRollbackFloor?: (meta, bridge) => void,
 *       promptSpec?: WidgetPromptSpec,
 *     }
 *   - promptSpec?: {
 *       template?: string, // alias: content
 *       content?: string,
 *       role?: 'system' | 'user',
 *       triggerMode?: 'on_demand' | 'when_unlocked', // alias: trigger
 *       injectMode?: 'protocol_merge' | 'standalone_depth',
 *       scope?: 'chat' | 'extra' | 'both',
 *       depth?: number,
 *       schemaHint?: string | object, // alias: schema
 *       buildContext?: (bridge) => string,
 *       enabled?: boolean,
 *     }
 *
 * Zero npm/Node dependencies — 100% browser ES Module & Node `tsx --test` isomorphic.
 */

import { isQiyunItemSuppressed } from './fortuneUiRegistry.js';
import { NON_VWD_ARRAY_KEYS, safeVal } from '../core/s012Protocol.js';

export const L2_WIDGET_METADATA_KEY = 'daoyuan_l2_widgets_v1';
export const VALID_L2_WIDGET_SIDES = ['user', 'char', 'both'];
export const VALID_L2_MATCH_MODES = ['any', 'all'];
export const VALID_WIDGET_PROMPT_TRIGGERS = ['on_demand', 'when_unlocked'];
export const VALID_WIDGET_PROMPT_INJECT_MODES = ['protocol_merge', 'standalone_depth'];
export const VALID_WIDGET_PROMPT_SCOPES = ['chat', 'extra', 'both'];
export const VALID_WIDGET_PROMPT_ROLES = ['system', 'user'];
const KEBAB_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Strips leading `真·` / `真・` prefix from a fortune name for bidirectional equivalence matching.
 * @param {string} name
 * @returns {string}
 */
export function stripTrueFortunePrefix(name) {
  return String(name || '').trim().replace(/^真[·・]/, '').trim();
}

/**
 * Checks bidirectional equivalence between a base fortune name and its `真·` variant
 * (e.g. `'弱点识破'` <-> `'真·弱点识破'`).
 * @param {string} nameA
 * @param {string} nameB
 * @returns {boolean}
 */
export function areFortuneNamesEquivalent(nameA, nameB) {
  const a = String(nameA || '').trim();
  const b = String(nameB || '').trim();
  if (!a || !b) return false;
  if (a === b) return true;
  const baseA = stripTrueFortunePrefix(a);
  const baseB = stripTrueFortunePrefix(b);
  return Boolean(baseA && baseB && baseA === baseB);
}

/**
 * Extracts an external L2 widget ID from either `widget:<id>` or `l2w:<id>` vision tab tokens.
 * @param {string} tabId
 * @returns {string}
 */
export function extractExternalWidgetIdFromVisionTab(tabId) {
  const clean = String(tabId || '').trim();
  if (clean.startsWith('widget:')) return clean.slice('widget:'.length).trim();
  if (clean.startsWith('l2w:')) return clean.slice('l2w:'.length).trim();
  return '';
}

/**
 * Normalizes any external vision tab token (`l2w:<id>` or `widget:<id>`) to canonical `widget:<id>`.
 * Non-widget built-in domain IDs are returned unchanged.
 * @param {string} tabId
 * @returns {string}
 */
export function normalizeExternalVisionTabId(tabId) {
  const wid = extractExternalWidgetIdFromVisionTab(tabId);
  return wid ? `widget:${wid}` : String(tabId || '').trim();
}

/**
 * Collects all active (non-suppressed) fortune names from `stat_data.主角.气运` (unwrapping VWD tuples)
 * and builds a bidirectional `真·`-aware `isFortuneActive(name)` matcher.
 * @param {any} statData
 * @returns {{ activeFortunes: string[], isFortuneActive: (name: string) => boolean }}
 */
export function extractActiveHeroFortunes(statData) {
  const qiyunMap = safeVal(statData?.主角?.气运);
  const activeFortunes = [];
  const activeExactSet = new Set();
  const activeBaseSet = new Set();

  if (qiyunMap && typeof qiyunMap === 'object') {
    for (const [rawName, rawItem] of Object.entries(qiyunMap)) {
      const qName = String(rawName || '').trim();
      if (!qName || qName.startsWith('$') || rawItem === null || rawItem === undefined) continue;
      const unwrapped = safeVal(rawItem);
      let isActive = false;
      if (typeof unwrapped === 'string') {
        isActive = true;
      } else if (unwrapped && typeof unwrapped === 'object') {
        const statusObj = {
          使用状态: String(safeVal(unwrapped.使用状态) || safeVal(unwrapped.状态) || '常驻').trim(),
          压制状态: String(safeVal(unwrapped.压制状态) || '正常').trim(),
        };
        isActive = !isQiyunItemSuppressed(statusObj);
      }
      if (isActive) {
        activeFortunes.push(qName);
        activeExactSet.add(qName);
        const base = stripTrueFortunePrefix(qName);
        if (base) activeBaseSet.add(base);
      }
    }
  }

  const isFortuneActive = (fortuneName) => {
    const clean = String(fortuneName || '').trim();
    if (!clean) return false;
    if (activeExactSet.has(clean)) return true;
    const base = stripTrueFortunePrefix(clean);
    return Boolean(base && activeBaseSet.has(base));
  };

  return { activeFortunes, isFortuneActive };
}

// Re-use canonical `NON_VWD_ARRAY_KEYS` imported from `../core/s012Protocol.js`

const PROTAGONIST_BOUNDED_VITALS = new Set([
  '生命',
  '精血',
  '灵力',
  '修为',
  '神识',
  '道心',
]);

/** @type {Map<string, any>} */
const widgetRegistry = new Map();
/** @type {Set<(event: { type: string, id?: string }) => void>} */
const registryListeners = new Set();
/** @type {Map<string, Array<any>>} */
const pendingActionBuffers = new Map();
/** @type {Set<string>} */
const ingestedSidecarKeys = new Set();
/** @type {Map<string, string>} */
const ingestedSidecarPayloads = new Map();
const APPEND_ONLY_SIDECAR_WIDGET_IDS = new Set(['xiuzhen-chat-group', 'celestial-livestream', 'myriad-auction-pawn']);
let actionSeq = 0;

let globalDebugForceUnlock = false;
let globalCrossRealmFortuneLink = true;

const CROSS_REALM_LINKED_WIDGET_IDS = new Set([
  'xiuzhen-chat-group',
  'celestial-livestream',
  'myriad-auction-pawn',
]);

const CROSS_REALM_LINK_FALLBACK_FORTUNES = [
  '真·诸天聊天群',
  '诸天聊天群',
  '真·直播修仙',
  '直播修仙',
  '双修直播',
  '真·万界当铺',
  '万界当铺',
  '真·诸天拍卖会',
  '诸天拍卖会',
  '真·神豪大撒币',
  '借贷修仙',
];

function clonePlain(val) {
  if (val === null || val === undefined) return val;
  try {
    return JSON.parse(JSON.stringify(val));
  } catch (err) {
    console.warn('[L2WidgetRegistry] clonePlain fallback:', err);
    return val;
  }
}

function stableSerializeSidecarPayload(val) {
  if (val === null || val === undefined) return String(val);
  if (typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) {
    return `[${val.map((item) => stableSerializeSidecarPayload(item)).join(',')}]`;
  }
  const keys = Object.keys(val).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableSerializeSidecarPayload(val[k])}`)
    .join(',')}}`;
}

function notifyRegistryChanged(type, id) {
  for (const fn of registryListeners) {
    try {
      fn({ type, id });
    } catch {
      // isolate subscriber error
    }
  }
}

/**
 * Normalizes `schemaHint` (or cross-repo alias `schema`):
 * strings are trimmed; objects/arrays are safely serialized to compact JSON.
 * @param {any} rawSchema
 * @returns {string}
 */
export function normalizeSchemaHintValue(rawSchema) {
  if (typeof rawSchema === 'string') return rawSchema.trim();
  if (rawSchema && typeof rawSchema === 'object') {
    try {
      return JSON.stringify(rawSchema);
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * Normalizes cross-repo `promptSpec` declarations (accepting both canonical keys and aliases:
 * `trigger -> triggerMode`, `schema -> schemaHint`, `template -> content`).
 * @param {any} rawSpec
 * @param {{ defaultTriggerMode?: 'on_demand' | 'when_unlocked' }} [opts]
 */
export function normalizeWidgetPromptSpec(rawSpec, opts = {}) {
  if (!rawSpec || typeof rawSpec !== 'object' || Array.isArray(rawSpec)) return null;
  const rawTrigger = String(
    rawSpec.triggerMode !== undefined ? rawSpec.triggerMode : rawSpec.trigger ?? ''
  )
    .trim()
    .toLowerCase();
  let triggerMode = opts.defaultTriggerMode === 'when_unlocked' ? 'when_unlocked' : 'on_demand';
  if (rawTrigger === 'when_unlocked' || rawTrigger === 'unlocked' || rawTrigger === 'always') {
    triggerMode = 'when_unlocked';
  } else if (rawTrigger === 'on_demand' || rawTrigger === 'demand' || rawTrigger === 'pending') {
    triggerMode = 'on_demand';
  }

  const rawInject = String(
    rawSpec.injectMode !== undefined ? rawSpec.injectMode : rawSpec.inject ?? ''
  )
    .trim()
    .toLowerCase();
  const injectMode =
    rawInject === 'standalone_depth' || rawInject === 'standalone' || rawInject === 'at_depth'
      ? 'standalone_depth'
      : 'protocol_merge';

  const rawScope = String(rawSpec.scope || '').trim().toLowerCase();
  const scope =
    rawScope === 'chat' || rawScope === 'main-chat'
      ? 'chat'
      : rawScope === 'extra' || rawScope === 'extra-api' || rawScope === 'extra-model'
        ? 'extra'
        : 'both';

  const rawRole = String(rawSpec.role || '').trim().toLowerCase();
  const role = rawRole === 'user' ? 'user' : 'system';

  const rawDepth = Number(rawSpec.depth);
  const depth = Number.isFinite(rawDepth) ? Math.max(0, Math.min(20, Math.round(rawDepth))) : 1;

  const content =
    typeof rawSpec.content === 'string'
      ? rawSpec.content
      : typeof rawSpec.template === 'string'
        ? rawSpec.template
        : '';

  const schemaHint = normalizeSchemaHintValue(
    rawSpec.schemaHint !== undefined ? rawSpec.schemaHint : rawSpec.schema
  );

  return {
    enabled: rawSpec.enabled !== false,
    triggerMode,
    injectMode,
    scope,
    role,
    depth,
    content,
    template: content,
    schemaHint,
    buildContext: typeof rawSpec.buildContext === 'function' ? rawSpec.buildContext : null,
    hasActiveContext: typeof rawSpec.hasActiveContext === 'function' ? rawSpec.hasActiveContext : null,
  };
}

/**
 * Synthesizes the default managed prompt config for any registered L2Widget:
 *  - `promptSpec` present (`promptOrigin === 'promptSpec'`): STRICTLY uses `promptSpec`
 *    (never duplicates legacy `buildPromptHint` unless user's template explicitly references `{{widget_legacy_hint}}`).
 *  - Legacy-only (`sidecarSpec.buildPromptHint` without `promptSpec`): defaults to `when_unlocked`
 *    and `content: '{{widget_legacy_hint}}'` for 100% backward compatibility.
 *  - Pure UI widget (`promptOrigin === 'none'`): listed with empty template (`on_demand`) so users
 *    can author a custom prompt gated by its fortune at any time.
 * @param {any} widget
 */
export function buildDefaultWidgetPromptConfig(widget) {
  const widgetId = String(widget?.id || '').trim();
  if (widget?.promptSpec && typeof widget.promptSpec === 'object') {
    const spec = widget.promptSpec;
    let defaultContent = typeof spec.content === 'string' ? spec.content : '';
    if (!defaultContent.trim()) {
      const parts = [];
      if (typeof spec.buildContext === 'function') {
        parts.push('{{widget_context}}');
      }
      parts.push('待结算动作：{{widget_pending}}');
      if (spec.schemaHint) {
        parts.push('返回 JSON 结构：{{widget_schema}}');
      }
      defaultContent = parts.join('\n');
    }
    return {
      widgetId,
      enabled: spec.enabled !== false,
      triggerMode: VALID_WIDGET_PROMPT_TRIGGERS.includes(spec.triggerMode)
        ? spec.triggerMode
        : 'on_demand',
      injectMode: VALID_WIDGET_PROMPT_INJECT_MODES.includes(spec.injectMode)
        ? spec.injectMode
        : 'protocol_merge',
      scope: VALID_WIDGET_PROMPT_SCOPES.includes(spec.scope) ? spec.scope : 'both',
      role: VALID_WIDGET_PROMPT_ROLES.includes(spec.role) ? spec.role : 'system',
      depth: Number.isFinite(Number(spec.depth))
        ? Math.max(0, Math.min(20, Math.round(Number(spec.depth))))
        : 1,
      content: defaultContent,
      schemaHint: String(spec.schemaHint || ''),
      isUserModified: false,
      promptOrigin: 'promptSpec',
    };
  }

  if (typeof widget?.sidecarSpec?.buildPromptHint === 'function') {
    return {
      widgetId,
      enabled: true,
      triggerMode: 'when_unlocked',
      injectMode: 'protocol_merge',
      scope: 'both',
      role: 'system',
      depth: 1,
      content: '{{widget_legacy_hint}}',
      schemaHint: '',
      isUserModified: false,
      promptOrigin: 'legacy',
    };
  }

  return {
    widgetId,
    enabled: false,
    triggerMode: 'on_demand',
    injectMode: 'protocol_merge',
    scope: 'both',
    role: 'system',
    depth: 1,
    content: '',
    schemaHint: '',
    isUserModified: false,
    promptOrigin: 'none',
  };
}

/**
 * Validates a candidate L2Widget descriptor against the standard contract.
 * @param {any} raw
 * @returns {{ ok: boolean, error?: string, widget?: any }}
 */
export function validateL2Widget(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: '组件默认导出必须是一个标准对象（export default { ... }）' };
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id || !KEBAB_ID_RE.test(id)) {
    return {
      ok: false,
      error: `组件 id 必须为非空短横线标识（kebab-case，如 "spirit-shop"），当前为 "${id || '(空)'}"`,
    };
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) {
    return { ok: false, error: `组件 "${id}" 缺少必填字段 title（页签显示标题）` };
  }
  const side = typeof raw.side === 'string' ? raw.side.trim() : '';
  if (!VALID_L2_WIDGET_SIDES.includes(side)) {
    return {
      ok: false,
      error: `组件 "${id}" 的 side 必须为 'user' | 'char' | 'both' 之一，当前为 "${side || '(空)'}"`,
    };
  }
  if (typeof raw.mount !== 'function') {
    return { ok: false, error: `组件 "${id}" 缺少必填渲染函数 mount(rootEl, bridge, ctx)` };
  }
  if (raw.update != null && typeof raw.update !== 'function') {
    return { ok: false, error: `组件 "${id}" 的 update 必须为函数` };
  }
  if (raw.unmount != null && typeof raw.unmount !== 'function') {
    return { ok: false, error: `组件 "${id}" 的 unmount 必须为函数` };
  }
  if (raw.getBadge != null && typeof raw.getBadge !== 'function') {
    return { ok: false, error: `组件 "${id}" 的 getBadge 必须为函数` };
  }
  if (raw.matchFortunes != null && !Array.isArray(raw.matchFortunes)) {
    return { ok: false, error: `组件 "${id}" 的 matchFortunes 必须为字符串数组` };
  }
  let matchMode = 'any';
  if (raw.matchMode != null && String(raw.matchMode).trim() !== '') {
    const cleanMatchMode = String(raw.matchMode).trim();
    if (!VALID_L2_MATCH_MODES.includes(cleanMatchMode)) {
      return {
        ok: false,
        error: `组件 "${id}" 的 matchMode 必须为 'any' | 'all' 之一，当前为 "${cleanMatchMode}"`,
      };
    }
    matchMode = cleanMatchMode;
  }
  if (raw.canShow != null && typeof raw.canShow !== 'function') {
    return { ok: false, error: `组件 "${id}" 的 canShow 必须为函数` };
  }
  if (raw.sidecarSpec != null && typeof raw.sidecarSpec !== 'object') {
    return { ok: false, error: `组件 "${id}" 的 sidecarSpec 必须为对象` };
  }
  const rawPromptSpec =
    raw.promptSpec !== undefined
      ? raw.promptSpec
      : raw.sidecarSpec && typeof raw.sidecarSpec === 'object'
        ? raw.sidecarSpec.promptSpec
        : undefined;
  if (rawPromptSpec != null && (typeof rawPromptSpec !== 'object' || Array.isArray(rawPromptSpec))) {
    return { ok: false, error: `组件 "${id}" 的 promptSpec 必须为对象` };
  }

  const normalizedPromptSpec = rawPromptSpec ? normalizeWidgetPromptSpec(rawPromptSpec) : null;
  const normalizedSidecarSpec =
    raw.sidecarSpec && typeof raw.sidecarSpec === 'object'
      ? {
          buildPromptHint:
            typeof raw.sidecarSpec.buildPromptHint === 'function'
              ? raw.sidecarSpec.buildPromptHint
              : null,
          onIngestSidecar:
            typeof raw.sidecarSpec.onIngestSidecar === 'function'
              ? raw.sidecarSpec.onIngestSidecar
              : null,
          onRollbackFloor:
            typeof raw.sidecarSpec.onRollbackFloor === 'function'
              ? raw.sidecarSpec.onRollbackFloor
              : null,
          promptSpec: normalizedPromptSpec,
        }
      : null;

  const promptOrigin = normalizedPromptSpec
    ? 'promptSpec'
    : typeof normalizedSidecarSpec?.buildPromptHint === 'function'
      ? 'legacy'
      : 'none';

  const normalized = {
    id,
    version: typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.0.0',
    title,
    icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : '◈',
    side,
    matchFortunes: Array.isArray(raw.matchFortunes)
      ? Array.from(new Set(raw.matchFortunes.map((s) => String(s || '').trim()).filter(Boolean)))
      : [],
    matchMode,
    canShow: typeof raw.canShow === 'function' ? raw.canShow : null,
    enabled: raw.enabled !== false,
    supersedeBuiltin: raw.supersedeBuiltin !== false,
    foldUserHeaderBlocks: Boolean(raw.foldUserHeaderBlocks),
    css: typeof raw.css === 'string' ? raw.css : '',
    getBadge: typeof raw.getBadge === 'function' ? raw.getBadge : null,
    mount: raw.mount,
    update: typeof raw.update === 'function' ? raw.update : null,
    unmount: typeof raw.unmount === 'function' ? raw.unmount : null,
    promptSpec: normalizedPromptSpec,
    promptOrigin,
    sidecarSpec: normalizedSidecarSpec,
  };

  return { ok: true, widget: normalized };
}

/**
 * Registers or updates an L2Widget in the global registry.
 */
export function registerL2Widget(rawWidget) {
  const checked = validateL2Widget(rawWidget);
  if (!checked.ok || !checked.widget) {
    throw new Error(checked.error || '无效的 L2Widget 组件定义');
  }
  widgetRegistry.set(checked.widget.id, checked.widget);
  notifyRegistryChanged('register', checked.widget.id);
  return checked.widget;
}

/**
 * Unregisters an L2Widget by id and cleans its transient pending buffer.
 */
export function unregisterL2Widget(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId || !widgetRegistry.has(cleanId)) return false;
  widgetRegistry.delete(cleanId);
  pendingActionBuffers.delete(cleanId);
  notifyRegistryChanged('unregister', cleanId);
  return true;
}

/**
 * Clears all registered L2Widgets (primarily for test isolation or clean reloads).
 */
export function clearL2Widgets() {
  widgetRegistry.clear();
  pendingActionBuffers.clear();
  ingestedSidecarKeys.clear();
  ingestedSidecarPayloads.clear();
  notifyRegistryChanged('clear', '');
}

/**
 * Returns a single registered L2Widget descriptor by id.
 */
export function getL2Widget(id) {
  return widgetRegistry.get(String(id || '').trim()) || null;
}

/**
 * Enables or disables a registered L2Widget in place, immediately releasing or activating
 * dynamic supersede without needing to unregister its descriptor.
 */
export function setL2WidgetEnabled(id, enabled) {
  const cleanId = String(id || '').trim();
  const widget = widgetRegistry.get(cleanId);
  if (!widget) return false;
  const next = Boolean(enabled);
  if (widget.enabled === next) return true;
  widget.enabled = next;
  notifyRegistryChanged('toggle', cleanId);
  return true;
}

/**
 * Lists registered L2Widgets (optionally filtered by side: 'user' | 'char').
 * @param {{ side?: 'user' | 'char' | 'all', summaryOnly?: boolean }} [opts]
 */
export function listL2Widgets(opts = {}) {
  const side = opts?.side || 'all';
  const summaryOnly = Boolean(opts?.summaryOnly);
  const all = Array.from(widgetRegistry.values()).filter((w) => {
    if (side === 'user') return w.side === 'user' || w.side === 'both';
    if (side === 'char') return w.side === 'char' || w.side === 'both';
    return true;
  });
  if (!summaryOnly) return all;
  return all.map((w) => ({
    id: w.id,
    version: w.version,
    title: w.title,
    icon: w.icon,
    side: w.side,
    enabled: w.enabled !== false,
    supersedeBuiltin: w.supersedeBuiltin !== false,
    matchFortunes: [...w.matchFortunes],
    matchMode: w.matchMode || 'any',
    hasCanShow: typeof w.canShow === 'function',
    foldUserHeaderBlocks: w.foldUserHeaderBlocks,
    hasSidecarSpec: Boolean(w.sidecarSpec),
    hasPromptSpec: Boolean(w.promptSpec),
    promptOrigin: w.promptOrigin || 'none',
  }));
}

/**
 * Subscribes to registry mutations (register / unregister / clear / debugForceUnlock).
 */
export function subscribeL2Widgets(listener) {
  if (typeof listener !== 'function') return () => {};
  registryListeners.add(listener);
  return () => registryListeners.delete(listener);
}

export function setL2WidgetDebugForceUnlock(enabled) {
  const next = Boolean(enabled);
  if (next === globalDebugForceUnlock) return next;
  globalDebugForceUnlock = next;
  notifyRegistryChanged('debug-unlock', next ? '1' : '0');
  return next;
}

export function getL2WidgetDebugForceUnlock() {
  return globalDebugForceUnlock;
}

export function setL2WidgetCrossRealmLink(enabled) {
  const next = Boolean(enabled);
  if (next === globalCrossRealmFortuneLink) return next;
  globalCrossRealmFortuneLink = next;
  notifyRegistryChanged('cross-realm-link', next ? '1' : '0');
  return next;
}

export function getL2WidgetCrossRealmLink() {
  return globalCrossRealmFortuneLink;
}

function collectCrossRealmLinkFortunes() {
  const set = new Set(CROSS_REALM_LINK_FALLBACK_FORTUNES);
  for (const wid of CROSS_REALM_LINKED_WIDGET_IDS) {
    const w = widgetRegistry.get(wid);
    if (!w || !Array.isArray(w.matchFortunes)) continue;
    for (const raw of w.matchFortunes) {
      const f = String(raw || '').trim();
      if (f) set.add(f);
    }
  }
  return Array.from(set);
}

/**
 * Safely invokes a widget's optional `canShow(ctx)` dynamic gate hook.
 * Catches any runtime exception and degrades safely to `false` so the host HUD never crashes.
 *
 * @param {any} widget
 * @param {any} statData
 * @param {{ side?: 'char' | 'user' | 'prompt', charName?: string, charData?: any, charItem?: any, isSpiritPet?: boolean }} [opts]
 * @param {{ activeFortunes: string[], isFortuneActive: (name: string) => boolean } | null} [fortuneInfo]
 * @returns {boolean}
 */
export function evaluateL2WidgetCanShow(widget, statData, opts = {}, fortuneInfo = null) {
  if (!widget || typeof widget.canShow !== 'function') return true;
  const side =
    opts?.side === 'char' || opts?.side === 'user' || opts?.side === 'prompt'
      ? opts.side
      : 'prompt';
  const resolvedFortune = fortuneInfo || extractActiveHeroFortunes(statData);
  const isCharSide = side === 'char';
  const ctx = {
    side,
    charName: isCharSide ? String(opts?.charName || opts?.charItem?.name || '').trim() : '',
    charData: isCharSide ? (opts?.charData ?? opts?.charItem?.rawObj ?? null) : null,
    charItem: isCharSide ? (opts?.charItem ?? null) : null,
    isSpiritPet: isCharSide ? Boolean(opts?.isSpiritPet ?? opts?.charItem?.isSpiritPet) : false,
    statData: statData || {},
    activeFortunes: [...resolvedFortune.activeFortunes],
    isFortuneActive: resolvedFortune.isFortuneActive,
    debugForceUnlock: Boolean(opts?.debugForceUnlock || globalDebugForceUnlock),
  };
  try {
    return widget.canShow(ctx) !== false;
  } catch {
    return false;
  }
}

/**
 * Checks whether an L2Widget is unlocked for the given `statData` and target context:
 *  - Supports `matchMode: 'any' | 'all'` (default `'any'`).
 *  - Supports bidirectional base <-> `真·` prefix equivalence when matching fortunes.
 *  - Unwraps MVU VWD `[value, desc]` tuples via `safeVal` and excludes suppressed/sealed fortunes.
 *  - `debugForceUnlock` bypasses `matchFortunes` gating ONLY; `canShow(ctx)` still executes to
 *    preserve gender / spirit-pet / side safety boundaries.
 */
export function isL2WidgetUnlocked(widget, statData, opts = {}) {
  if (!widget || widget.enabled === false) return false;
  const forceUnlock = Boolean(opts?.debugForceUnlock || globalDebugForceUnlock);
  const crossRealmLink =
    opts?.crossRealmFortuneLink !== undefined
      ? Boolean(opts.crossRealmFortuneLink)
      : globalCrossRealmFortuneLink;
  const fortuneInfo = extractActiveHeroFortunes(statData);

  if (!forceUnlock) {
    const required = Array.isArray(widget.matchFortunes)
      ? widget.matchFortunes.map((n) => String(n || '').trim()).filter(Boolean)
      : [];
    if (required.length > 0) {
      const mode = widget.matchMode === 'all' ? 'all' : 'any';
      let fortuneMatched =
        mode === 'all'
          ? required.every((name) => fortuneInfo.isFortuneActive(name))
          : required.some((name) => fortuneInfo.isFortuneActive(name));
      if (!fortuneMatched && crossRealmLink && CROSS_REALM_LINKED_WIDGET_IDS.has(widget.id)) {
        const linkFortunes = collectCrossRealmLinkFortunes();
        fortuneMatched = linkFortunes.some((name) => fortuneInfo.isFortuneActive(name));
      }
      if (!fortuneMatched) return false;
    }
  }

  if (opts?.skipCanShow !== true && typeof widget.canShow === 'function') {
    if (!evaluateL2WidgetCanShow(widget, statData, opts, fortuneInfo)) {
      return false;
    }
  }

  return true;
}

/**
 * Resolves all unlocked widgets for a given pane side ('user' | 'char').
 * Automatically passes `side` into `isL2WidgetUnlocked` so `canShow(ctx)` receives the exact side.
 */
export function getUnlockedL2Widgets(side, statData, opts = {}) {
  const normalizedSide =
    side === 'user' || side === 'char' || side === 'prompt'
      ? side
      : opts?.side || 'prompt';
  const nextOpts = { ...(opts || {}), side: normalizedSide };
  return listL2Widgets({ side }).filter((w) => isL2WidgetUnlocked(w, statData, nextOpts));
}

function isExactFortuneItemSuppressedInStatData(qiyunMap, exactName) {
  if (!qiyunMap || typeof qiyunMap !== 'object') return false;
  if (!Object.prototype.hasOwnProperty.call(qiyunMap, exactName)) return false;
  const rawItem = qiyunMap[exactName];
  if (rawItem === null || rawItem === undefined) return false;
  const unwrapped = safeVal(rawItem);
  if (!unwrapped || typeof unwrapped !== 'object') return false;
  return isQiyunItemSuppressed({
    使用状态: String(safeVal(unwrapped.使用状态) || safeVal(unwrapped.状态) || '常驻').trim(),
    压制状态: String(safeVal(unwrapped.压制状态) || '正常').trim(),
  });
}

/**
 * Computes the live Dynamic Supersede fortune sets from all currently registered, enabled,
 * and gate-unlocked external `.js` L2 widgets (unless opted out via `supersedeBuiltin: false`).
 *
 * Rules:
 *  - Widgets with `supersedeBuiltin === false` NEVER supersede any built-in fortune.
 *  - Widgets with empty `matchFortunes: []` NEVER supersede any built-in fortune.
 *  - Disabled (`enabled === false`) or gate-locked widgets NEVER supersede any built-in fortune.
 *  - Evaluated independently per side (`user` vs `char`) so a widget hidden on `user` via
 *    `canShow({ side: 'user' }) === false` NEVER hides built-in User panels.
 *  - Individual fortunes currently in a suppressed/sealed state (when not `debugForceUnlock`)
 *    are excluded from supersede so built-in panels continue showing their `[封印]` / `[受限]` fallback.
 *
 * @param {any} statData
 * @param {{ debugForceUnlock?: boolean, charName?: string, charData?: any, charItem?: any, isSpiritPet?: boolean }} [opts]
 * @returns {{
 *   supersededUserFortunes: Set<string>,
 *   supersededCharFortunes: Set<string>,
 *   userFortuneToWidget: Map<string, { id: string, title: string, icon: string }>,
 * }}
 */
export function resolveSupersededFortuneSets(statData, opts = {}) {
  const supersededUserFortunes = new Set();
  const supersededCharFortunes = new Set();
  const userFortuneToWidget = new Map();

  const forceUnlock = Boolean(opts?.debugForceUnlock || globalDebugForceUnlock);
  const qiyunMap = safeVal(statData?.主角?.气运);
  const hasExplicitCharCtx = Boolean(opts?.charName || opts?.charItem || opts?.charData);

  for (const w of widgetRegistry.values()) {
    if (!w || w.enabled === false) continue;
    if (w.supersedeBuiltin === false) continue;
    const matchList = Array.isArray(w.matchFortunes) ? w.matchFortunes : [];
    if (matchList.length === 0) continue;

    const coversUser =
      (w.side === 'user' || w.side === 'both') &&
      isL2WidgetUnlocked(w, statData, { ...(opts || {}), side: 'user' });
    const coversChar =
      (w.side === 'char' || w.side === 'both') &&
      isL2WidgetUnlocked(w, statData, {
        ...(opts || {}),
        side: hasExplicitCharCtx ? 'char' : 'prompt',
      });
    if (!coversUser && !coversChar) continue;

    for (const rawName of matchList) {
      const fName = String(rawName || '').trim();
      if (!fName || fName.startsWith('$')) continue;
      const namesToMark = [fName];
      if (qiyunMap && typeof qiyunMap === 'object') {
        for (const ownedKey of Object.keys(qiyunMap)) {
          const cleanOwned = String(ownedKey || '').trim();
          if (cleanOwned && !cleanOwned.startsWith('$') && areFortuneNamesEquivalent(cleanOwned, fName)) {
            if (!namesToMark.includes(cleanOwned)) namesToMark.push(cleanOwned);
          }
        }
      }
      for (const markName of namesToMark) {
        // Suppressed individual fortunes fall back to built-in panels to display [封印]/[受限]
        if (!forceUnlock && isExactFortuneItemSuppressedInStatData(qiyunMap, markName)) {
          continue;
        }
        if (coversUser) {
          supersededUserFortunes.add(markName);
          if (!userFortuneToWidget.has(markName)) {
            userFortuneToWidget.set(markName, {
              id: w.id,
              title: w.title,
              icon: w.icon || '◈',
            });
          }
        }
        if (coversChar) {
          supersededCharFortunes.add(markName);
        }
      }
    }
  }

  return {
    supersededUserFortunes,
    supersededCharFortunes,
    userFortuneToWidget,
  };
}

/**
 * Deduplicated injection of a widget's scoped CSS string into the Mystic Eye ShadowRoot.
 */
export function ensureWidgetCssInShadowRoot(shadowRoot, widget) {
  if (!shadowRoot || !widget || !widget.css || !widget.css.trim()) return false;
  const doc = shadowRoot.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc) return false;
  const selector = `style[data-l2-widget-css="${widget.id}"]`;
  const existing = shadowRoot.querySelector(selector);
  if (existing) {
    if (existing.textContent !== widget.css) {
      existing.textContent = widget.css;
    }
    return false;
  }
  const styleEl = doc.createElement('style');
  styleEl.setAttribute('data-l2-widget-css', widget.id);
  styleEl.textContent = widget.css;
  shadowRoot.appendChild(styleEl);
  return true;
}

function isLikelyVwdTuple(val, keyName = '') {
  if (!Array.isArray(val) || val.length !== 2) return false;
  if (NON_VWD_ARRAY_KEYS.has(keyName)) return false;
  if (typeof val[1] !== 'string') return false;
  const v0 = val[0];
  return (
    typeof v0 === 'number' ||
    typeof v0 === 'string' ||
    typeof v0 === 'boolean' ||
    (v0 !== null && typeof v0 === 'object' && !Array.isArray(v0))
  );
}

function unwrapTreeCollectingVwdMeta(node, pathKey, vwdMetaMap, keyName = '') {
  if (isLikelyVwdTuple(node, keyName)) {
    vwdMetaMap.set(pathKey, node[1]);
    return unwrapTreeCollectingVwdMeta(node[0], pathKey, vwdMetaMap, keyName);
  }
  if (Array.isArray(node)) {
    return node.map((item, idx) =>
      unwrapTreeCollectingVwdMeta(item, `${pathKey}[${idx}]`, vwdMetaMap, '')
    );
  }
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === '$meta' || k.startsWith('$meta')) {
        // Keep $meta untouched in original form
        out[k] = clonePlain(v);
        continue;
      }
      out[k] = unwrapTreeCollectingVwdMeta(v, pathKey ? `${pathKey}.${k}` : k, vwdMetaMap, k);
    }
    return out;
  }
  return node;
}

function rewrapTreeWithVwdMeta(node, pathKey, vwdMetaMap, keyName = '') {
  const savedDesc = vwdMetaMap.get(pathKey);
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === '$meta' || k.startsWith('$meta')) {
        out[k] = clonePlain(v);
        continue;
      }
      out[k] = rewrapTreeWithVwdMeta(v, pathKey ? `${pathKey}.${k}` : k, vwdMetaMap, k);
    }
    return savedDesc !== undefined ? [out, savedDesc] : out;
  }
  if (Array.isArray(node)) {
    // If mutator explicitly wrote a valid VWD tuple itself, keep it intact
    if (isLikelyVwdTuple(node, keyName)) {
      return [node[0], node[1]];
    }
    return node.map((item, idx) =>
      rewrapTreeWithVwdMeta(item, `${pathKey}[${idx}]`, vwdMetaMap, '')
    );
  }
  return savedDesc !== undefined ? [node, savedDesc] : node;
}

/**
 * Pure, Zod-v4-safe `stat_data` mutator used by `bridge.mutateStatData(fn)`:
 *  1. Deep-clones raw stat_data to strip Vue Reactive / Proxy wrappers.
 *  2. Unwraps VWD `[value, desc]` tuples into clean JS values for ergonomic mutation,
 *     then losslessly re-wraps mutated paths back into `[nextValue, originalDesc]`.
 *  3. Preserves original `$meta` reserved keys on every object level.
 *  4. Auto-prunes `stat_data.主角.储物袋` items whose `数量 <= 0` (preventing Zod v4 zeroing/errors).
 *  5. Clamps protagonist 0~100 bounded vitals (`生命`/`精血`/`灵力`/`修为`/`神识`/`道心`).
 *
 * @param {any} rawStatData
 * @param {(draft: any) => any} mutatorFn
 */
export function mutateStatDataSafe(rawStatData, mutatorFn) {
  if (typeof mutatorFn !== 'function') {
    throw new Error('mutateStatData 需要传入一个修改函数 fn(statData)');
  }
  const clonedRaw = clonePlain(rawStatData && typeof rawStatData === 'object' ? rawStatData : {});
  const vwdMetaMap = new Map();
  const draft = unwrapTreeCollectingVwdMeta(clonedRaw, '', vwdMetaMap, '');

  // Preserve root & hero $meta snapshots in case mutator accidentally deletes them
  const origRootMeta = clonedRaw.$meta !== undefined ? clonePlain(clonedRaw.$meta) : undefined;
  const origHeroMeta =
    clonedRaw.主角 && typeof clonedRaw.主角 === 'object' && clonedRaw.主角.$meta !== undefined
      ? clonePlain(clonedRaw.主角.$meta)
      : undefined;
  const origBagRaw = safeVal(clonedRaw.主角?.储物袋);
  const origBagMeta =
    origBagRaw && typeof origBagRaw === 'object' && origBagRaw.$meta !== undefined
      ? clonePlain(origBagRaw.$meta)
      : undefined;
  const origStonesRaw = safeVal(clonedRaw.主角?.灵石);
  const origStonesMeta =
    origStonesRaw && typeof origStonesRaw === 'object' && origStonesRaw.$meta !== undefined
      ? clonePlain(origStonesRaw.$meta)
      : undefined;

  const returned = mutatorFn(draft);
  const mutatedDraft =
    returned && typeof returned === 'object' && !Array.isArray(returned) ? returned : draft;

  // Clamp protagonist 0~100 vitals & prune 储物袋 items with 数量 <= 0
  if (mutatedDraft.主角 && typeof mutatedDraft.主角 === 'object') {
    for (const vitalKey of PROTAGONIST_BOUNDED_VITALS) {
      if (mutatedDraft.主角[vitalKey] !== undefined) {
        const rawV = safeVal(mutatedDraft.主角[vitalKey]);
        if (typeof rawV === 'number' && Number.isFinite(rawV)) {
          const clamped = Math.max(0, Math.min(100, rawV));
          if (Array.isArray(mutatedDraft.主角[vitalKey]) && mutatedDraft.主角[vitalKey].length === 2) {
            mutatedDraft.主角[vitalKey] = [clamped, mutatedDraft.主角[vitalKey][1]];
          } else {
            mutatedDraft.主角[vitalKey] = clamped;
          }
        }
      }
    }

    const bag = mutatedDraft.主角.储物袋;
    if (bag && typeof bag === 'object' && !Array.isArray(bag)) {
      for (const [itemName, itemVal] of Object.entries(bag)) {
        if (itemName.startsWith('$')) continue;
        if (!itemVal || typeof itemVal !== 'object') {
          delete bag[itemName];
          continue;
        }
        const qty = Number(safeVal(itemVal.数量));
        if (!Number.isFinite(qty) || qty <= 0) {
          delete bag[itemName];
        }
      }
      if (origBagMeta !== undefined && bag.$meta === undefined) {
        bag.$meta = origBagMeta;
      }
    }

    const stones = mutatedDraft.主角.灵石;
    if (stones && typeof stones === 'object' && !Array.isArray(stones)) {
      for (const [stoneKey, stoneVal] of Object.entries(stones)) {
        if (stoneKey.startsWith('$')) continue;
        const num = Number(safeVal(stoneVal));
        const clamped = Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
        if (Array.isArray(stoneVal) && stoneVal.length === 2) {
          stones[stoneKey] = [clamped, stoneVal[1]];
        } else {
          stones[stoneKey] = clamped;
        }
      }
      if (origStonesMeta !== undefined && stones.$meta === undefined) {
        stones.$meta = origStonesMeta;
      }
    }

    if (origHeroMeta !== undefined && mutatedDraft.主角.$meta === undefined) {
      mutatedDraft.主角.$meta = origHeroMeta;
    }
  }

  if (origRootMeta !== undefined && mutatedDraft.$meta === undefined) {
    mutatedDraft.$meta = origRootMeta;
  }

  return rewrapTreeWithVwdMeta(mutatedDraft, '', vwdMetaMap, '');
}

/**
 * Returns a copy of pending actions queued for a specific widget id.
 */
export function getWidgetPendingBuffer(widgetId) {
  const list = pendingActionBuffers.get(String(widgetId || '').trim());
  return Array.isArray(list) ? clonePlain(list) : [];
}

/**
 * Clears pending actions queued for a specific widget id (or all widgets if omitted).
 */
export function clearWidgetPendingBuffer(widgetId) {
  if (!widgetId) {
    pendingActionBuffers.clear();
    return;
  }
  pendingActionBuffers.delete(String(widgetId).trim());
}

/**
 * Returns a compact deterministic signature of all non-empty `pendingActionBuffers` lengths
 * (e.g. `"dao-body-jade:1,storage-bag:2"`) so HUD signature & badge refresh stay in sync.
 */
export function getPendingActionBuffersSignature() {
  if (pendingActionBuffers.size === 0) return '';
  const parts = [];
  for (const [wid, list] of pendingActionBuffers.entries()) {
    const len = Array.isArray(list) ? list.length : 0;
    if (wid && len > 0) {
      parts.push(`${wid}:${len}`);
    }
  }
  parts.sort();
  return parts.join(',');
}

/**
 * Formats a widget's pendingActionBuffers into a compact structured summary string.
 * @param {Array<any>} pendingList
 * @returns {string}
 */
export function formatWidgetPendingActions(pendingList) {
  if (!Array.isArray(pendingList) || pendingList.length === 0) return '';
  return pendingList
    .slice(-5)
    .map((item) => {
      if (!item || typeof item !== 'object') return String(item || '');
      const { id: _id, widgetId: _wid, timestamp: _ts, ...rest } = item;
      return JSON.stringify(rest);
    })
    .filter(Boolean)
    .join('；');
}

function resolveBridgeIsMobile(hostDeps) {
  if (typeof hostDeps?.getIsMobile === 'function') {
    try {
      return Boolean(hostDeps.getIsMobile());
    } catch {
      return false;
    }
  }
  if (typeof hostDeps?.isMobile === 'boolean') return hostDeps.isMobile;
  if (typeof window !== 'undefined' && typeof window.innerWidth === 'number') {
    return window.innerWidth <= 640;
  }
  return false;
}

function resolveBridgeOutputMode(hostDeps) {
  if (typeof hostDeps?.getOutputMode === 'function') {
    try {
      return hostDeps.getOutputMode() === 'extra-api' ? 'extra-api' : 'main-chat';
    } catch {
      return 'main-chat';
    }
  }
  if (hostDeps?.outputMode === 'extra-api') return 'extra-api';
  return 'main-chat';
}

/**
 * Builds the standardized isomorphic `bridge` instance injected into a widget's
 * `mount / update / getBadge / sidecarSpec / promptSpec.buildContext` hooks.
 *
 * @param {any} widget
 * @param {{
 *   getStatData?: () => any,
 *   mutateStatData?: (fn: (draft: any) => any) => Promise<{ ok: boolean, statData?: any, blocked?: boolean, reason?: string }>,
 *   getWidgetState?: (widgetId: string) => any,
 *   setWidgetState?: (widgetId: string, patchOrFn: any) => any,
 *   getUiSettings?: (widgetId: string) => any,
 *   setUiSettings?: (widgetId: string, patch: any) => any,
 *   triggerImmediateAction?: (widgetId: string, record: any) => Promise<any>,
 *   abortExtraApiRequest?: (reason?: string) => any,
 *   openSubModal?: (opts: any) => void,
 *   closeSubModal?: (closeOpts?: any) => void,
 *   navigateToPeer?: (opts: { side?: 'user' | 'char', charName?: string, widgetId?: string }) => void,
 *   resolvePortrait?: (name: string, opts?: any) => any,
 *   notify?: (level: 'info' | 'success' | 'warning' | 'error', msg: string) => void,
 *   onWidgetStateChanged?: (widgetId: string) => void,
 *   getOutputMode?: () => 'main-chat' | 'extra-api',
 *   outputMode?: 'main-chat' | 'extra-api',
 *   isMobile?: boolean,
 *   getIsMobile?: () => boolean,
 * }} [hostDeps]
 */
export function createL2WidgetBridge(widget, hostDeps = {}) {
  const widgetId = widget?.id || 'unknown-widget';

  const safeNotify = (level, msg) => {
    const cleanLevel = ['info', 'success', 'warning', 'error'].includes(level) ? level : 'info';
    const text = String(msg || '').trim();
    if (!text) return;
    if (typeof hostDeps.notify === 'function') {
      try {
        hostDeps.notify(cleanLevel, text);
        return;
      } catch (err) {
        console.warn(`[L2Widget:${widgetId}] notify callback failed:`, err);
      }
    }
    try {
      const t = typeof window !== 'undefined' ? window.toastr : null;
      if (t && typeof t[cleanLevel] === 'function') {
        t[cleanLevel](text);
        return;
      }
    } catch {
      // fallback to console below
    }
    console.info(`[L2Widget:${widgetId}][${cleanLevel}] ${text}`);
  };

  return {
    widgetId,
    side: String(hostDeps?.side || ''),
    targetCharName: String(hostDeps?.targetCharName || ''),
    get isMobile() {
      return resolveBridgeIsMobile(hostDeps);
    },
    getOutputMode: () => resolveBridgeOutputMode(hostDeps),
    getStatData: () => {
      try {
        const raw = typeof hostDeps.getStatData === 'function' ? hostDeps.getStatData() : {};
        return clonePlain(raw || {});
      } catch (err) {
        safeNotify('error', `读取 stat_data 失败：${err?.message || '未知异常'}`);
        return {};
      }
    },
    mutateStatData: async (fn) => {
      if (typeof hostDeps.mutateStatData !== 'function') {
        safeNotify('warning', '当前宿主环境不支持直接修改 stat_data');
        return { ok: false, reason: '当前宿主不支持修改 stat_data' };
      }
      try {
        return await hostDeps.mutateStatData(fn);
      } catch (err) {
        safeNotify('error', `修改 stat_data 失败：${err?.message || '未知异常'}`);
        return { ok: false, error: err?.message || '修改失败' };
      }
    },
    getWidgetState: () => {
      try {
        const st =
          typeof hostDeps.getWidgetState === 'function' ? hostDeps.getWidgetState(widgetId) : {};
        return clonePlain(st && typeof st === 'object' ? st : {});
      } catch (err) {
        safeNotify('error', `读取组件状态失败：${err?.message || '未知异常'}`);
        return {};
      }
    },
    setWidgetState: (patchOrFn) => {
      try {
        if (typeof hostDeps.setWidgetState === 'function') {
          const next = hostDeps.setWidgetState(widgetId, patchOrFn);
          hostDeps.onWidgetStateChanged?.(widgetId);
          return clonePlain(next || {});
        }
        return {};
      } catch (err) {
        safeNotify('error', `保存组件状态失败：${err?.message || '未知异常'}`);
        return {};
      }
    },
    getPeerWidgetState: (targetWidgetId) => {
      const cleanTarget = String(targetWidgetId || '').trim();
      if (
        !globalCrossRealmFortuneLink ||
        !CROSS_REALM_LINKED_WIDGET_IDS.has(widgetId) ||
        !CROSS_REALM_LINKED_WIDGET_IDS.has(cleanTarget)
      ) {
        return null;
      }
      try {
        const st =
          typeof hostDeps.getWidgetState === 'function' ? hostDeps.getWidgetState(cleanTarget) : {};
        return clonePlain(st && typeof st === 'object' ? st : {});
      } catch {
        return null;
      }
    },
    setPeerWidgetState: (targetWidgetId, patchOrFn, opts = {}) => {
      const cleanTarget = String(targetWidgetId || '').trim();
      const bypassLinkCheck = Boolean(opts?.allowWhenLinkDisabled);
      if (
        (!globalCrossRealmFortuneLink && !bypassLinkCheck) ||
        !CROSS_REALM_LINKED_WIDGET_IDS.has(widgetId) ||
        !CROSS_REALM_LINKED_WIDGET_IDS.has(cleanTarget)
      ) {
        return null;
      }
      try {
        if (typeof hostDeps.setWidgetState === 'function') {
          const next = hostDeps.setWidgetState(cleanTarget, patchOrFn);
          hostDeps.onWidgetStateChanged?.(cleanTarget);
          return clonePlain(next || {});
        }
        return null;
      } catch (err) {
        safeNotify('error', `跨模块联动写入失败：${err?.message || '未知异常'}`);
        return null;
      }
    },
    getUiSettings: () => {
      try {
        const st =
          typeof hostDeps.getUiSettings === 'function' ? hostDeps.getUiSettings(widgetId) : {};
        return clonePlain(st && typeof st === 'object' ? st : {});
      } catch (err) {
        safeNotify('error', `读取组件界面偏好失败：${err?.message || '未知异常'}`);
        return {};
      }
    },
    setUiSettings: (patch) => {
      try {
        if (typeof hostDeps.setUiSettings === 'function') {
          return clonePlain(hostDeps.setUiSettings(widgetId, patch) || {});
        }
        return {};
      } catch (err) {
        safeNotify('error', `保存组件界面偏好失败：${err?.message || '未知异常'}`);
        return {};
      }
    },
    getPendingActions: () => getWidgetPendingBuffer(widgetId),
    clearPendingActions: () => {
      clearWidgetPendingBuffer(widgetId);
      try {
        hostDeps.onWidgetStateChanged?.(widgetId);
      } catch {
        // ignore listener failure
      }
    },
    enqueueAction: async (record, opts = {}) => {
      actionSeq += 1;
      const normalized = {
        id: `act_${Date.now()}_${actionSeq.toString(36)}`,
        widgetId,
        timestamp: Date.now(),
        ...(record && typeof record === 'object' ? clonePlain(record) : { text: String(record || '') }),
      };
      const cur = pendingActionBuffers.get(widgetId) || [];
      cur.push(normalized);
      if (cur.length > 20) cur.splice(0, cur.length - 20);
      pendingActionBuffers.set(widgetId, cur);
      try {
        hostDeps.onWidgetStateChanged?.(widgetId);
      } catch {
        // ignore listener failure
      }

      if (opts?.immediate) {
        if (typeof hostDeps.triggerImmediateAction === 'function') {
          try {
            const triggerRes = await hostDeps.triggerImmediateAction(widgetId, normalized);
            if (triggerRes && triggerRes.ok === false) {
              const errMsg = String(triggerRes.error || triggerRes.reason || '即时推演请求失败');
              if (!triggerRes.notified) {
                safeNotify('error', `即时推演失败：${errMsg}`);
              }
              return {
                ok: false,
                queued: normalized,
                immediate: true,
                triggerRes,
                error: errMsg,
              };
            }
            return { ok: true, queued: normalized, immediate: true, triggerRes };
          } catch (err) {
            const errMsg = err?.message || '未知异常';
            safeNotify('error', `即时触发推演失败：${errMsg}`);
            return { ok: false, queued: normalized, immediate: true, error: errMsg };
          }
        }
        safeNotify('info', `已入队「${widget?.title || widgetId}」即时操作（当前宿主未挂载自动发送）`);
      }
      return { ok: true, queued: normalized, immediate: Boolean(opts?.immediate) };
    },
    openSubModal: (opts) => {
      if (typeof hostDeps.openSubModal === 'function') {
        hostDeps.openSubModal({ ...(opts || {}), widgetId });
      } else {
        safeNotify('warning', '当前宿主未挂载 Shadow DOM 子弹窗容器');
      }
    },
    closeSubModal: (closeOpts) => {
      hostDeps.closeSubModal?.(closeOpts);
    },
    navigateToPeer: (opts) => {
      if (typeof hostDeps.navigateToPeer === 'function') {
        hostDeps.navigateToPeer(opts || {});
      } else {
        safeNotify('warning', '当前宿主未挂载跨栏跳转控制器');
      }
    },
    resolvePortrait: (name, opts = {}) => {
      if (typeof hostDeps.resolvePortrait === 'function') {
        return hostDeps.resolvePortrait(name, opts);
      }
      return {
        url: '',
        fallbackUrl: '',
        sourceType: 'fallback',
        sourceLabel: '国风灵印兜底',
      };
    },
    abortExtraApiRequest: (reason) => hostDeps.abortExtraApiRequest?.(reason),
    notify: safeNotify,
  };
}

/**
 * Builds a complete read-only headless `bridge` safe to invoke BEFORE a widget has ever mounted
 * (e.g. minimized HUD floor prompt injection, Extra API background parsing, or live payload preview).
 * Exposes `getStatData`, `getWidgetState`, `getUiSettings`, `getPendingActions`, `resolvePortrait`,
 * `isMobile`, and isolated `notify`; blocks mutations to guarantee pure side-effect-free compilation.
 * @param {any} widget
 * @param {any} [hostDeps]
 */
export function createHeadlessL2WidgetBridge(widget, hostDeps = {}) {
  const base = createL2WidgetBridge(widget, {
    ...(hostDeps || {}),
    notify: () => {}, // suppress toast spam during silent compilation/preview
  });
  return {
    widgetId: base.widgetId,
    side: base.side,
    targetCharName: base.targetCharName,
    get isMobile() {
      return base.isMobile;
    },
    isHeadless: true,
    getOutputMode: base.getOutputMode,
    getStatData: base.getStatData,
    getWidgetState: base.getWidgetState,
    getUiSettings: base.getUiSettings,
    getPendingActions: base.getPendingActions,
    resolvePortrait: base.resolvePortrait,
    mutateStatData: async () => ({ ok: false, readonly: true, reason: '无头提示词编译态仅支持只读访问' }),
    setWidgetState: () => base.getWidgetState(),
    getPeerWidgetState: base.getPeerWidgetState,
    setPeerWidgetState: () => null,
    setUiSettings: () => base.getUiSettings(),
    clearPendingActions: () => {},
    enqueueAction: async () => ({ ok: false, readonly: true }),
    openSubModal: () => {},
    closeSubModal: () => {},
    navigateToPeer: () => {},
    abortExtraApiRequest: (_reason) => ({ ok: false, aborted: false, readonly: true }),
    notify: () => {},
  };
}

/**
 * Checks whether a DOM node is an interactive form/editable control whose keyboard
 * input and live focus must be protected from SillyTavern global hotkeys & passive redraws.
 * @param {any} el
 * @returns {boolean}
 */
export function isWidgetFormControlElement(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable === true) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce !== null && ce !== undefined) {
      const low = String(ce).trim().toLowerCase();
      if (low === '' || low === 'true' || low === 'plaintext-only') return true;
    }
  }
  return false;
}

/**
 * Detects whether `shadowRoot.activeElement` (descending nested shadow roots if any)
 * currently resides on an interactive form control inside `containerEl` (or anywhere in `shadowRoot` when `containerEl` is omitted).
 * @param {ShadowRoot | Document | any} shadowRoot
 * @param {HTMLElement | null} [containerEl]
 * @returns {boolean}
 */
export function detectWidgetActiveInput(shadowRoot, containerEl = null) {
  if (!shadowRoot || typeof shadowRoot !== 'object') return false;
  let active = shadowRoot.activeElement || null;
  let guard = 0;
  while (active && active.shadowRoot && active.shadowRoot.activeElement && guard < 4) {
    active = active.shadowRoot.activeElement;
    guard += 1;
  }
  if (!active || !isWidgetFormControlElement(active)) return false;
  if (!containerEl) return true;
  if (containerEl === active) return true;
  try {
    return typeof containerEl.contains === 'function' ? containerEl.contains(active) : false;
  } catch {
    return false;
  }
}

/**
 * Builds the optional `<MysticEyeData>` single-channel prompt addon for active unlocked L2Widgets
 * and any queued `pendingActionBuffers` (used directly by lightweight callers & backward-compatible tests).
 *
 * ZERO-INJECTION GUARANTEE:
 *   Returns `""` when no unlocked widget emits a prompt hint AND no widget has pending actions!
 *
 * @param {{ statData?: any, hostDeps?: any, debugForceUnlock?: boolean, onlyPending?: boolean, targetWidgetId?: string }} [params]
 */
export function buildActiveL2WidgetsPromptAddon(params = {}) {
  const {
    statData,
    hostDeps = {},
    debugForceUnlock = false,
    onlyPending = false,
    targetWidgetId = '',
  } = params || {};
  const allWidgets = listL2Widgets({ side: 'all' });
  if (allWidgets.length === 0) return '';

  const cleanTargetId = String(targetWidgetId || '').trim();
  const hintBlocks = [];
  for (const w of allWidgets) {
    if (w.enabled === false) continue;
    const pending = getWidgetPendingBuffer(w.id);
    if (onlyPending && pending.length === 0 && (!cleanTargetId || w.id !== cleanTargetId)) {
      continue;
    }
    if (cleanTargetId && onlyPending && w.id !== cleanTargetId && pending.length === 0) {
      continue;
    }
    const unlocked = isL2WidgetUnlocked(w, statData, { debugForceUnlock, side: 'prompt' });
    if (!unlocked && pending.length === 0) continue;

    const bridge = createHeadlessL2WidgetBridge(w, {
      ...(hostDeps || {}),
      getStatData: hostDeps?.getStatData || (() => statData || {}),
    });
    let hintText = '';

    // Strict priority: if promptSpec is declared, NEVER duplicate legacy buildPromptHint
    if (w.promptSpec && typeof w.promptSpec === 'object') {
      const defCfg = buildDefaultWidgetPromptConfig(w);
      const hasActiveCtx =
        typeof w.promptSpec.hasActiveContext === 'function' &&
        (() => {
          try {
            return Boolean(w.promptSpec.hasActiveContext(bridge));
          } catch {
            return false;
          }
        })();
      if (defCfg.triggerMode === 'on_demand' && pending.length === 0 && !hasActiveCtx && (!cleanTargetId || w.id !== cleanTargetId)) {
        continue;
      }
      let ctxStr = '';
      if (typeof w.promptSpec.buildContext === 'function') {
        try {
          ctxStr = String(w.promptSpec.buildContext(bridge) || '').trim();
        } catch {
          ctxStr = '';
        }
      }
      const pendingStr = formatWidgetPendingActions(pending);
      let legacyStr = '';
      if (defCfg.content.includes('{{widget_legacy_hint}}') && typeof w.sidecarSpec?.buildPromptHint === 'function') {
        try {
          legacyStr = String(w.sidecarSpec.buildPromptHint(bridge) || '').trim();
        } catch {
          legacyStr = '';
        }
      }
      hintText = defCfg.content
        .replace(/\{\{widget_id\}\}/g, w.id)
        .replace(/\{\{widget_title\}\}/g, w.title)
        .replace(/\{\{widget_pending\}\}/g, pendingStr || '（当前无待结算动作）')
        .replace(/\{\{widget_context\}\}/g, ctxStr)
        .replace(/\{\{widget_schema\}\}/g, defCfg.schemaHint || '')
        .replace(/\{\{widget_legacy_hint\}\}/g, legacyStr)
        .trim();
    } else if ((unlocked || pending.length > 0) && typeof w.sidecarSpec?.buildPromptHint === 'function') {
      try {
        hintText = String(w.sidecarSpec.buildPromptHint(bridge) || '').trim();
      } catch (err) {
        if (typeof hostDeps?.notify === 'function') {
          hostDeps.notify('warning', `组件「${w.title}」生成侧车提示词失败：${err?.message || '异常'}`);
        }
      }
    }

    if (!hintText && pending.length === 0) continue;

    const lines = [`- [${w.id}] ${w.title}（回传键 l2Widgets["${w.id}"]）：`];
    if (hintText) lines.push(`  规则：${hintText}`);
    if (pending.length > 0) {
      const compactPending = formatWidgetPendingActions(pending);
      if (!hintText.includes(compactPending)) {
        lines.push(`  待结算动作缓冲：${compactPending}`);
      }
    }
    hintBlocks.push(lines.join('\n'));
  }

  if (hintBlocks.length === 0) return '';

  return [
    '【魔眼二级扩展组件单通道协议（l2Widgets）】',
    '若本轮剧情涉及以下已激活子系统或待结算动作，请在 `</UpdateVariable>` 闭合之后的同一个 `<MysticEyeData>{...}</MysticEyeData>` JSON 根对象下追加 `"l2Widgets": { "<组件id>": { ... } }` 字段回传结算数据（严禁将 `l2Widgets`、`daoqu-yudie`（道躯玉牒）或 `在场` 写入 `<UpdateVariable>` / `<json_patch>` 的 JSON Patch 数组中，也严禁将组件 ID 写入 `"在场"` 人物表或用顶层数组 `[...]` 包裹）：',
    ...hintBlocks,
  ].join('\n');
}

/**
 * Idempotently dispatches `sidecarSpec.onIngestSidecar(payload, meta, bridge)` keyed by
 * `(chatId, messageId, swipeId, widgetId)` (or `...::requestId` for immediate/manual runs)
 * so repeated passive refreshes never double-ingest while multiple immediate actions on the
 * same floor each settle cleanly.
 *
 * When `isReprocess` is `true` (triggered by "重新处理本层变量"):
 *  - Overwrite-style widgets are allowed to re-ingest with `meta.isReprocess = true` so their
 *    state stays aligned with the reprocessed floor.
 *  - Append-only widgets (such as `xiuzhen-chat-group` or `sidecarSpec.appendOnly === true`)
 *    whose `(chatId, messageId, swipeId)` was already ingested with the same payload fingerprint
 *    are blocked at the registry layer so re-processing NEVER duplicates chat bubbles or red packets.
 *
 * @param {{ parsedSidecar?: any, meta?: any, statData?: any, hostDeps?: any, debugForceUnlock?: boolean, isReprocess?: boolean }} [params]
 */
export function dispatchL2WidgetsSidecarIngest(params = {}) {
  const {
    parsedSidecar,
    meta = {},
    statData,
    hostDeps = {},
    debugForceUnlock = false,
  } = params || {};
  if (!parsedSidecar || typeof parsedSidecar !== 'object') {
    return { dispatchedIds: [], skippedDuplicateIds: [] };
  }
  const isReprocess = Boolean(params?.isReprocess || meta?.isReprocess);
  const chatId = String(meta.chatId ?? 'default');
  const messageId = meta.messageId !== undefined && meta.messageId !== null ? String(meta.messageId) : 'latest';
  const swipeId = meta.swipeId !== undefined && meta.swipeId !== null ? String(meta.swipeId) : '0';
  const reqId =
    meta.requestId !== undefined && meta.requestId !== null && String(meta.requestId).trim()
      ? String(meta.requestId).trim()
      : '';

  const l2Bag =
    parsedSidecar.l2Widgets && typeof parsedSidecar.l2Widgets === 'object'
      ? parsedSidecar.l2Widgets
      : {};
  const userSysBag =
    parsedSidecar.userSystems && typeof parsedSidecar.userSystems === 'object'
      ? parsedSidecar.userSystems
      : {};
  const extBag =
    parsedSidecar.ext_panels && typeof parsedSidecar.ext_panels === 'object'
      ? parsedSidecar.ext_panels
      : {};

  const dispatchedIds = [];
  const skippedDuplicateIds = [];
  for (const w of listL2Widgets({ side: 'all' })) {
    if (w.enabled === false) continue;
    if (typeof w.sidecarSpec?.onIngestSidecar !== 'function') continue;
    const payload =
      l2Bag[w.id] !== undefined
        ? l2Bag[w.id]
        : userSysBag[w.id] !== undefined
          ? userSysBag[w.id]
          : extBag[w.id] !== undefined
            ? extBag[w.id]
            : undefined;
    if (payload === undefined) continue;

    const idemKey = JSON.stringify([chatId, messageId, swipeId, w.id, reqId || '']);
    const floorKey = JSON.stringify([chatId, messageId, swipeId, w.id]);
    const payloadFingerprint = stableSerializeSidecarPayload(payload);
    const prevFingerprint = ingestedSidecarPayloads.get(floorKey);
    const isAppendOnly = Boolean(
      APPEND_ONLY_SIDECAR_WIDGET_IDS.has(w.id) ||
        w.sidecarSpec?.appendOnly === true ||
        w.sidecarSpec?.dedupeOnReprocess === true
    );

    if (!isReprocess) {
      if (ingestedSidecarKeys.has(idemKey)) {
        skippedDuplicateIds.push(w.id);
        continue;
      }
    } else if (
      isAppendOnly &&
      (ingestedSidecarKeys.has(idemKey) ||
        (prevFingerprint !== undefined && prevFingerprint === payloadFingerprint))
    ) {
      skippedDuplicateIds.push(w.id);
      continue;
    }

    const unlocked = isL2WidgetUnlocked(w, statData, { debugForceUnlock, side: 'prompt' });
    const hasPending = getWidgetPendingBuffer(w.id).length > 0;
    if (!unlocked && !hasPending) continue;

    const bridge = createL2WidgetBridge(w, hostDeps);
    try {
      const ingestMeta = isReprocess
        ? { chatId, messageId, swipeId, ...meta, isReprocess: true }
        : { chatId, messageId, swipeId, ...meta };
      const ingestResult = w.sidecarSpec.onIngestSidecar(
        clonePlain(payload),
        ingestMeta,
        bridge
      );
      ingestedSidecarKeys.add(idemKey);
      if (ingestedSidecarKeys.size > 400) {
        const first = ingestedSidecarKeys.values().next().value;
        if (first) ingestedSidecarKeys.delete(first);
      }
      ingestedSidecarPayloads.set(floorKey, payloadFingerprint);
      if (ingestedSidecarPayloads.size > 400) {
        const firstFloor = ingestedSidecarPayloads.keys().next().value;
        if (firstFloor) ingestedSidecarPayloads.delete(firstFloor);
      }
      const shouldKeepPending = Boolean(
        ingestResult && typeof ingestResult === 'object' && ingestResult.keepPending === true
      );
      if (hasPending && !shouldKeepPending) {
        clearWidgetPendingBuffer(w.id);
      }
      dispatchedIds.push(w.id);
    } catch (err) {
      bridge.notify('error', `组件「${w.title}」回填侧车数据异常：${err?.message || '未知错误'}`);
    }
  }
  return { dispatchedIds, skippedDuplicateIds };
}

/**
 * Triggers `sidecarSpec.onRollbackFloor(meta, bridge)` on MESSAGE_SWIPED / MESSAGE_DELETED
 * and invalidates matching idempotency keys & payload fingerprints so re-rolled floors can be cleanly re-ingested.
 * @param {{ meta?: any, statData?: any, hostDeps?: any, debugForceUnlock?: boolean }} [params]
 */
export function dispatchL2WidgetsRollbackFloor(params = {}) {
  const {
    meta = {},
    statData,
    hostDeps = {},
    debugForceUnlock = false,
  } = params || {};
  const chatId = String(meta.chatId ?? 'default');
  const targetMsgNum = Number(meta.messageId);
  const hasNum = Number.isFinite(targetMsgNum);

  const matchesRollbackFloor = (rawKey) => {
    let keyChatId = '';
    let keyMsgRaw = '';
    try {
      const parsedKey = JSON.parse(rawKey);
      if (Array.isArray(parsedKey)) {
        keyChatId = String(parsedKey[0] ?? '');
        keyMsgRaw = String(parsedKey[1] ?? '');
      }
    } catch (err) {
      console.warn('[L2WidgetRegistry] Legacy rollback key fallback:', err);
      const parts = String(rawKey).split('::');
      keyChatId = parts[0] || '';
      keyMsgRaw = parts[1] || '';
    }
    if (keyChatId !== chatId) return false;
    const keyMsgNum = Number(keyMsgRaw);
    return !hasNum || !Number.isFinite(keyMsgNum) || keyMsgNum >= targetMsgNum;
  };

  for (const key of Array.from(ingestedSidecarKeys)) {
    if (matchesRollbackFloor(key)) {
      ingestedSidecarKeys.delete(key);
    }
  }
  for (const key of Array.from(ingestedSidecarPayloads.keys())) {
    if (matchesRollbackFloor(key)) {
      ingestedSidecarPayloads.delete(key);
    }
  }

  const notifiedIds = [];
  for (const w of listL2Widgets({ side: 'all' })) {
    if (w.enabled === false) continue;
    if (typeof w.sidecarSpec?.onRollbackFloor !== 'function') continue;
    const unlocked = isL2WidgetUnlocked(w, statData, { debugForceUnlock, side: 'prompt' });
    if (!unlocked) continue;
    const bridge = createL2WidgetBridge(w, hostDeps);
    try {
      w.sidecarSpec.onRollbackFloor({ chatId, ...meta }, bridge);
      notifiedIds.push(w.id);
    } catch (err) {
      bridge.notify('warning', `组件「${w.title}」楼层回滚回调异常：${err?.message || '未知错误'}`);
    }
  }
  return { notifiedIds };
}
