/**
 * Built-in Prompt Manager & SillyTavern 3-Mode Preset Linkage Engine (`promptManager.js`) for 《道渊 5.5》.
 *
 * Capabilities & Safety Redlines:
 *  - Zero npm/Node dependencies (100% pure ES Module for SillyTavern browser + Node test runner).
 *  - Mode 1 (`builtin-stack`): Visual ordered prompt stack with role/scope/position/@D depth,
 *    core entry delete-guard, core reset, preset entry cloning, and secret-free JSON import/export.
 *  - Mode 2 (`st-preset-inherit`): Cross-channel SillyTavern preset inheritance (works on st-native,
 *    openai, gemini, AND vertex!). Reads presets via `TavernHelper.getPresetNames`/`getPreset`,
 *    `SillyTavern.getContext().getPresetManager()`, or local `.json` upload. Tightened auto-filter
 *    selects ONLY prefix jailbreak/NSFW entries by default and skips markers, word-count rules,
 *    novel prose styles, status-bar trackers, and trailing story-continuation `assistant` prefills.
 *  - Mode 3 (`st-preset-native-pipeline`): Strictly follows real `TavernHelper.generate` signature
 *    (`{ user_input, injects, max_chat_history, should_stream: false }`) for `in_use`; for named
 *    non-`in_use` presets, reads via `getPreset` and falls back to `generateRaw({ ordered_prompts })`
 *    WITHOUT ever calling `replacePreset` to mutate the user's active main-chat preset!
 *  - Gemini 3.6+ / Gemini 4 Thinking Model Anti-400 Guard:
 *    - Built-in default stack & Mode 2 NEVER emit a trailing `assistant`/`model` prefill by default.
 *    - `normalizeMessagesForGeminiOrVertex()` hoists leading `system` to `systemInstruction`, folds
 *      mid-stream `system` to `user`, merges adjacent identical roles, guarantees `user` start & strict
 *      `user`/`model` alternation, and reports `endedWithModelTurn` for single-retry 400 fallback.
 *  - 6 Live Macros: `{{s012_auto_protocol}}`, `{{active_fortunes}}`, `{{in_scene_chars}}`,
 *    `{{quadrant_rules}}`, `{{latest_mes}}`, `{{stat_snapshot}}`.
 */

import { buildS012MysticEyePrompt, safeVal } from './s012Protocol.js';
import { isQiyunItemSuppressed } from '../modules/fortuneUiRegistry.js';
import {
  VALID_WIDGET_PROMPT_INJECT_MODES,
  VALID_WIDGET_PROMPT_ROLES,
  VALID_WIDGET_PROMPT_SCOPES,
  VALID_WIDGET_PROMPT_TRIGGERS,
  buildDefaultWidgetPromptConfig,
  createHeadlessL2WidgetBridge,
  formatWidgetPendingActions,
  getL2Widget,
  getWidgetPendingBuffer,
  isL2WidgetUnlocked,
  listL2Widgets,
  normalizeSchemaHintValue,
} from '../modules/l2WidgetRegistry.js';

export const PROMPT_MANAGER_SCHEMA_VERSION = 1;
export const CORE_MAIN_PROTOCOL_ENTRY_ID = 'dyq-core-main-s012';
export const CORE_EXTRA_SYSTEM_ENTRY_ID = 'dyq-core-extra-system';
export const CORE_EXTRA_USER_ENTRY_ID = 'dyq-core-extra-user';

export const VALID_PROMPT_MODES = [
  'builtin-stack',
  'st-preset-inherit',
  'st-preset-native-pipeline',
];

export const VALID_PROMPT_ROLES = ['system', 'user', 'assistant'];
export const VALID_PROMPT_SCOPES = ['chat', 'extra', 'both'];
export const VALID_PROMPT_POSITIONS = ['system', 'in_chat'];

export const PROMPT_LIVE_MACROS = [
  { key: '{{s012_auto_protocol}}', label: 'S0/S1/S2 协议', desc: '自动按当前气运生成的魔眼 JSON 字段协议' },
  { key: '{{active_fortunes}}', label: '生效气运清单', desc: '主角当前未受压制的生效气运与简述' },
  { key: '{{in_scene_chars}}', label: '在场/名录人物', desc: '道侣、人物、灵宠的境界、性别与好感摘要' },
  { key: '{{quadrant_rules}}', label: '四象限红线', desc: '依据主角性别与灵宠身份动态生成的文案禁忌法则' },
  { key: '{{latest_mes}}', label: '当层去噪正文', desc: '自动剥离旧标签后的最新一层 AI 剧情摘录' },
  { key: '{{stat_snapshot}}', label: '当前变量快照', desc: '世界地点/危机与主角基础属性紧凑概览' },
];
export const PROMPT_MANAGER_MACROS = PROMPT_LIVE_MACROS;

export const WIDGET_PROMPT_LIVE_MACROS = [
  { key: '{{widget_title}}', label: '插件名称', desc: '当前插件显示标题' },
  { key: '{{widget_pending}}', label: '待结算动作', desc: '本轮入队的待结算动作缓冲区 JSON 摘要' },
  { key: '{{widget_context}}', label: '动态上下文', desc: '插件 buildContext(bridge) 实时返回的当前状态或聊天摘录' },
  { key: '{{widget_schema}}', label: 'JSON 结构契约', desc: '插件声明的 l2Widgets["<id>"] 回传字段结构说明' },
  { key: '{{widget_legacy_hint}}', label: '旧版钩子输出', desc: '旧版 sidecarSpec.buildPromptHint(bridge) 的动态返回内容' },
  { key: '{{widget_id}}', label: '插件标识', desc: '当前插件唯一 kebab-case 标识 ID' },
];

export const DEFAULT_CORE_PROMPT_ENTRIES = [
  {
    id: CORE_MAIN_PROTOCOL_ENTRY_ID,
    name: '主对话 · 魔眼侧车微协议（S0/S1/S2）',
    enabled: true,
    role: 'system',
    scope: 'chat',
    position: 'in_chat',
    depth: 1,
    isCore: true,
    content: '{{s012_auto_protocol}}',
  },
  {
    id: CORE_EXTRA_SYSTEM_ENTRY_ID,
    name: '独立推演 · 魔眼侧车系统法则',
    enabled: true,
    role: 'system',
    scope: 'extra',
    position: 'system',
    depth: 0,
    isCore: true,
    content: [
      '你是《道渊 5.5》魔眼万象气运侧车推演引擎。',
      '输出要求：你必须仅输出一段严格合法的 `<MysticEyeData>{...}</MysticEyeData>` 紧凑 JSON（严禁输出任何解释性散文、思考总结或 Markdown 代码块围栏）。',
      '底层 JSON 结构示例：{"在场":{"角色名":{"性别":"女","模式":"情缘","唤醒":0,"状态简评":"...","印记":"未镌刻","弱点识破":["部位｜反应"],"弱点看破":"...","破防建议":"...","天机洞察":["..."]}},"气运补全":{},"ext_panels":{},"l2Widgets":{}}',
      '{{quadrant_rules}}',
      '{{s012_auto_protocol}}',
    ].join('\n'),
  },
  {
    id: CORE_EXTRA_USER_ENTRY_ID,
    name: '独立推演 · 当层剧情与名录上下文',
    enabled: true,
    role: 'user',
    scope: 'extra',
    position: 'in_chat',
    depth: 0,
    isCore: true,
    content: [
      '【当前天地与主角状态】\n{{stat_snapshot}}',
      '【当前生效气运】\n{{active_fortunes}}',
      '【名录与在场人物】\n{{in_scene_chars}}',
      '【最新楼层剧情摘录】\n{{latest_mes}}',
      '请严格依据上述剧情与变量，仅输出一段完整的 `<MysticEyeData>{...}</MysticEyeData>` 紧凑 JSON（不得附加多余正文或代码块）。',
    ].join('\n\n'),
  },
];

export const DEFAULT_PROMPT_MANAGER_CONFIG = {
  schemaVersion: PROMPT_MANAGER_SCHEMA_VERSION,
  mode: 'builtin-stack',
  selectedPresetName: 'in_use',
  inheritTemperature: true,
  mode3MaxChatHistory: 1,
  autoSuppressMainProtocolWhenExtraEnabled: true,
  selectedPresetEntryIds: null, // null = auto-select ONLY prefix jailbreak/NSFW entries
  uploadedPreset: null, // { name: string, raw: object } | null
  entries: DEFAULT_CORE_PROMPT_ENTRIES.map((e) => ({ ...e })),
  widgetPrompts: {}, // Record<widgetId, WidgetPromptEntry>
};

const CORE_ENTRY_ID_SET = new Set(DEFAULT_CORE_PROMPT_ENTRIES.map((e) => e.id));

const ST_MARKER_IDENTIFIERS = new Set([
  'chathistory',
  'worldinfobefore',
  'worldinfoafter',
  'chardescription',
  'charpersonality',
  'scenario',
  'personadescription',
  'dialogueexamples',
  'enhancedefinitions',
  'main',
]);

function clonePlain(val) {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return null;
  }
}

export function normalizePromptEntry(raw, idx = 0) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const id = String(src.id || `dyq-entry-${Date.now()}-${idx}`).trim();
  const isCore = Boolean(src.isCore || CORE_ENTRY_ID_SET.has(id));
  const role = VALID_PROMPT_ROLES.includes(String(src.role || '').trim())
    ? String(src.role).trim()
    : 'system';
  const rawScope = String(src.scope || '').trim();
  const scope =
    rawScope === 'chat' || rawScope === 'main-chat'
      ? 'chat'
      : rawScope === 'both'
        ? 'both'
        : rawScope === 'extra' || rawScope === 'extra-api' || rawScope === 'extra-model'
          ? 'extra'
          : 'extra';
  const rawPos = String(src.position || '').trim();
  const position =
    rawPos === 'system' || rawPos === 'relative'
      ? 'system'
      : rawPos === 'in_chat' || rawPos === 'at_depth'
        ? 'in_chat'
        : 'in_chat';
  const rawDepth = Number(src.depth);
  const depth = Number.isFinite(rawDepth) ? Math.max(0, Math.min(20, Math.round(rawDepth))) : 1;
  return {
    id,
    name: String(src.name || `自定义条目 #${idx + 1}`).trim() || `自定义条目 #${idx + 1}`,
    enabled: src.enabled !== false,
    role,
    scope,
    position,
    depth,
    content: typeof src.content === 'string' ? src.content : '',
    isCore,
  };
}

/**
 * Normalizes a single per-plugin prompt config entry with cross-repo alias compatibility:
 * `trigger -> triggerMode`, `schema -> schemaHint` (auto JSON-stringifying objects), `template -> content`.
 * @param {string} widgetId
 * @param {any} raw
 * @param {any} [fallbackDefault]
 */
export function normalizeWidgetPromptEntry(widgetId, raw, fallbackDefault = null) {
  const cleanId = String(widgetId || raw?.widgetId || '').trim();
  const src = raw && typeof raw === 'object' ? raw : {};
  const def = fallbackDefault && typeof fallbackDefault === 'object' ? fallbackDefault : {};

  const rawTrigger = String(
    src.triggerMode !== undefined
      ? src.triggerMode
      : src.trigger !== undefined
        ? src.trigger
        : def.triggerMode || 'on_demand'
  )
    .trim()
    .toLowerCase();
  let triggerMode = 'on_demand';
  if (rawTrigger === 'when_unlocked' || rawTrigger === 'unlocked' || rawTrigger === 'always') {
    triggerMode = 'when_unlocked';
  } else if (rawTrigger === 'on_demand' || rawTrigger === 'demand' || rawTrigger === 'pending') {
    triggerMode = 'on_demand';
  } else if (VALID_WIDGET_PROMPT_TRIGGERS.includes(def.triggerMode)) {
    triggerMode = def.triggerMode;
  }

  const rawInject = String(
    src.injectMode !== undefined
      ? src.injectMode
      : src.inject !== undefined
        ? src.inject
        : def.injectMode || 'protocol_merge'
  )
    .trim()
    .toLowerCase();
  const injectMode =
    rawInject === 'standalone_depth' || rawInject === 'standalone' || rawInject === 'at_depth'
      ? 'standalone_depth'
      : VALID_WIDGET_PROMPT_INJECT_MODES.includes(rawInject)
        ? rawInject
        : 'protocol_merge';

  const rawScope = String(src.scope !== undefined ? src.scope : def.scope || 'both')
    .trim()
    .toLowerCase();
  const scope =
    rawScope === 'chat' || rawScope === 'main-chat'
      ? 'chat'
      : rawScope === 'extra' || rawScope === 'extra-api' || rawScope === 'extra-model'
        ? 'extra'
        : VALID_WIDGET_PROMPT_SCOPES.includes(rawScope)
          ? rawScope
          : 'both';

  const rawRole = String(src.role !== undefined ? src.role : def.role || 'system')
    .trim()
    .toLowerCase();
  const role = rawRole === 'user' ? 'user' : VALID_WIDGET_PROMPT_ROLES.includes(rawRole) ? rawRole : 'system';

  const rawDepth = Number(src.depth !== undefined ? src.depth : def.depth ?? 1);
  const depth = Number.isFinite(rawDepth) ? Math.max(0, Math.min(20, Math.round(rawDepth))) : 1;

  const hasExplicitContent = typeof src.content === 'string' || typeof src.template === 'string';
  const content =
    typeof src.content === 'string'
      ? src.content
      : typeof src.template === 'string'
        ? src.template
        : typeof def.content === 'string'
          ? def.content
          : '';

  const rawSchemaVal =
    src.schemaHint !== undefined
      ? src.schemaHint
      : src.schema !== undefined
        ? src.schema
        : def.schemaHint;
  const schemaHint = normalizeSchemaHintValue(rawSchemaVal);

  const enabled =
    src.enabled !== undefined
      ? src.enabled !== false
      : def.enabled !== undefined
        ? def.enabled !== false
        : true;

  return {
    widgetId: cleanId,
    enabled,
    triggerMode,
    injectMode,
    scope,
    role,
    depth,
    content,
    schemaHint,
    isUserModified:
      src.isUserModified !== undefined
        ? Boolean(src.isUserModified)
        : hasExplicitContent && !fallbackDefault,
  };
}

/**
 * Resolves the active effective prompt config for a registered widget:
 *  - If user customized or imported a preset (`isUserModified === true`), preserves user's settings
 *    losslessly across plugin version upgrades & re-registrations.
 *  - Otherwise syncs cleanly to the widget's latest built-in default contract.
 * @param {any} widget
 * @param {any} rawPromptCfg
 */
export function resolveEffectiveWidgetPromptConfig(widget, rawPromptCfg) {
  const def = buildDefaultWidgetPromptConfig(widget);
  const cfg = rawPromptCfg && typeof rawPromptCfg === 'object' ? rawPromptCfg : {};
  const map = cfg.widgetPrompts && typeof cfg.widgetPrompts === 'object' ? cfg.widgetPrompts : {};
  const saved = map[widget?.id];
  if (saved && typeof saved === 'object' && saved.isUserModified === true) {
    const norm = normalizeWidgetPromptEntry(widget.id, saved, def);
    return {
      ...norm,
      isUserModified: true,
      promptOrigin: def.promptOrigin,
      origin: def.promptOrigin,
    };
  }
  return {
    ...def,
    isUserModified: false,
    promptOrigin: def.promptOrigin,
    origin: def.promptOrigin,
  };
}

/**
 * Restores a specific widget's prompt config back to its plugin default (clearing `isUserModified`).
 * If the widget is not currently installed, removes its orphaned preset record.
 * @param {any} rawCfg
 * @param {string} widgetId
 */
export function resetWidgetPromptToDefault(rawCfg, widgetId) {
  const norm = normalizePromptManagerConfig(rawCfg);
  const cleanId = String(widgetId || '').trim();
  if (!cleanId) return norm;
  const nextMap = { ...(norm.widgetPrompts || {}) };
  const widget = getL2Widget(cleanId);
  if (widget) {
    nextMap[cleanId] = buildDefaultWidgetPromptConfig(widget);
  } else {
    delete nextMap[cleanId];
  }
  return normalizePromptManagerConfig({
    ...norm,
    widgetPrompts: nextMap,
  });
}

/**
 * Ensures core entries exist and normalizes `promptManager` settings cleanly.
 * Supports both canonical storage keys and HUD UI mirror keys seamlessly.
 * @param {any} raw
 */
export function normalizePromptManagerConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawMode = String(src.mode || src.presetMode || '').trim();
  const mode = VALID_PROMPT_MODES.includes(rawMode) ? rawMode : 'builtin-stack';
  const rawMaxHist = Number(
    src.nativeMaxChatHistory !== undefined ? src.nativeMaxChatHistory : src.mode3MaxChatHistory
  );
  const mode3MaxChatHistory = Number.isFinite(rawMaxHist)
    ? Math.max(0, Math.min(24, Math.round(rawMaxHist)))
    : 1;

  let entries = [];
  if (Array.isArray(src.entries) && src.entries.length > 0) {
    const seen = new Set();
    src.entries.forEach((item, idx) => {
      const norm = normalizePromptEntry(item, idx);
      if (!seen.has(norm.id)) {
        seen.add(norm.id);
        entries.push(norm);
      }
    });
    // Guarantee core entries are never completely lost
    for (const coreDef of DEFAULT_CORE_PROMPT_ENTRIES) {
      if (!seen.has(coreDef.id)) {
        entries.push({ ...coreDef });
        seen.add(coreDef.id);
      }
    }
  } else {
    entries = DEFAULT_CORE_PROMPT_ENTRIES.map((e) => ({ ...e }));
  }

  let selectedPresetEntryIds = null;
  const rawSelectedIds =
    src.selectedPresetPromptIds !== undefined
      ? src.selectedPresetPromptIds
      : src.selectedPresetEntryIds;
  if (Array.isArray(rawSelectedIds) && rawSelectedIds.length > 0) {
    selectedPresetEntryIds = Array.from(
      new Set(rawSelectedIds.map((x) => String(x || '').trim()).filter(Boolean))
    );
  }

  let uploadedPreset = null;
  if (
    src.uploadedPreset &&
    typeof src.uploadedPreset === 'object' &&
    src.uploadedPreset.raw &&
    typeof src.uploadedPreset.raw === 'object'
  ) {
    uploadedPreset = {
      name: String(src.uploadedPreset.name || '本地上传预设').trim() || '本地上传预设',
      raw: clonePlain(src.uploadedPreset.raw) || {},
    };
  } else if (src.uploadedPresetJson && typeof src.uploadedPresetJson === 'object') {
    uploadedPreset = {
      name: String(src.uploadedPresetName || '本地上传预设').trim() || '本地上传预设',
      raw: clonePlain(src.uploadedPresetJson) || {},
    };
  }

  const rawTarget = String(
    src.presetTarget !== undefined
      ? src.presetTarget
      : src.selectedPresetName !== undefined
        ? src.selectedPresetName
        : src.stPresetName !== undefined
          ? src.stPresetName
          : 'in_use'
  ).trim();
  const selectedPresetName = rawTarget || 'in_use';

  const autoSuppress =
    src.suppressMainCoreWhenExtraEnabled !== undefined
      ? src.suppressMainCoreWhenExtraEnabled !== false
      : src.autoSuppressMainProtocolWhenExtraEnabled !== false;

  const rawWidgetPrompts =
    src.widgetPrompts && typeof src.widgetPrompts === 'object' && !Array.isArray(src.widgetPrompts)
      ? src.widgetPrompts
      : {};
  /** @type {Record<string, any>} */
  const widgetPrompts = {};
  for (const [wid, wEntry] of Object.entries(rawWidgetPrompts)) {
    const cleanWid = String(wid || '').trim();
    if (!cleanWid || !wEntry || typeof wEntry !== 'object') continue;
    const regWidget = getL2Widget(cleanWid);
    const fallbackDef = regWidget ? buildDefaultWidgetPromptConfig(regWidget) : null;
    widgetPrompts[cleanWid] = normalizeWidgetPromptEntry(cleanWid, wEntry, fallbackDef);
  }

  return {
    schemaVersion: PROMPT_MANAGER_SCHEMA_VERSION,
    mode,
    presetMode: mode,
    selectedPresetName,
    presetTarget: selectedPresetName,
    stPresetName: selectedPresetName,
    inheritTemperature: src.inheritTemperature !== false,
    mode3MaxChatHistory,
    nativeMaxChatHistory: mode3MaxChatHistory,
    autoSuppressMainProtocolWhenExtraEnabled: autoSuppress,
    suppressMainCoreWhenExtraEnabled: autoSuppress,
    selectedPresetEntryIds,
    selectedPresetPromptIds: selectedPresetEntryIds ? [...selectedPresetEntryIds] : [],
    uploadedPreset,
    uploadedPresetName: uploadedPreset?.name || '',
    uploadedPresetJson: uploadedPreset?.raw || null,
    entries,
    widgetPrompts,
  };
}

/**
 * Restores built-in core entries to factory defaults while preserving all user-created custom entries.
 * @param {any} rawCfg
 */
export function resetCorePromptEntries(rawCfg) {
  const norm = normalizePromptManagerConfig(rawCfg);
  const customEntries = norm.entries.filter((e) => !CORE_ENTRY_ID_SET.has(e.id));
  return {
    ...norm,
    entries: [...DEFAULT_CORE_PROMPT_ENTRIES.map((e) => ({ ...e })), ...customEntries],
  };
}

/**
 * Safely deletes a prompt entry; refuses to delete protected `isCore` entries.
 */
export function deletePromptEntrySafe(rawCfg, entryId) {
  const norm = normalizePromptManagerConfig(rawCfg);
  const target = norm.entries.find((e) => e.id === entryId);
  if (!target) return { ok: false, error: '未找到目标提示词条目', config: norm };
  if (target.isCore || CORE_ENTRY_ID_SET.has(target.id)) {
    return {
      ok: false,
      error: '核心内置条目受保护不可删除，如需停用请取消勾选，或点击「恢复默认核心条目」重置',
      config: norm,
    };
  }
  return {
    ok: true,
    config: {
      ...norm,
      entries: norm.entries.filter((e) => e.id !== entryId),
    },
  };
}

/**
 * Returns a strictly secret-free exportable copy of `promptManager` config.
 * Never includes `apiKey`, `vertexAccessToken`, or `vertexServiceAccountJson`.
 */
export function sanitizePromptManagerForExport(rawCfg) {
  const norm = normalizePromptManagerConfig(rawCfg);
  const cleanWidgetPrompts = {};
  for (const [wid, wEntry] of Object.entries(norm.widgetPrompts || {})) {
    if (!wid || !wEntry || typeof wEntry !== 'object') continue;
    cleanWidgetPrompts[wid] = {
      widgetId: wid,
      enabled: wEntry.enabled !== false,
      triggerMode: wEntry.triggerMode,
      injectMode: wEntry.injectMode,
      scope: wEntry.scope,
      role: wEntry.role,
      depth: wEntry.depth,
      content: wEntry.content,
      schemaHint: wEntry.schemaHint || '',
      isUserModified: Boolean(wEntry.isUserModified),
    };
  }
  return {
    schemaVersion: PROMPT_MANAGER_SCHEMA_VERSION,
    exportedBy: 'daoyuan-mystic-eye-prompt-manager',
    mode: norm.mode,
    selectedPresetName: norm.selectedPresetName,
    inheritTemperature: norm.inheritTemperature,
    mode3MaxChatHistory: norm.mode3MaxChatHistory,
    autoSuppressMainProtocolWhenExtraEnabled: norm.autoSuppressMainProtocolWhenExtraEnabled,
    selectedPresetEntryIds: norm.selectedPresetEntryIds ? [...norm.selectedPresetEntryIds] : null,
    entries: norm.entries.map((e) => ({
      id: e.id,
      name: e.name,
      enabled: e.enabled,
      role: e.role,
      scope: e.scope,
      position: e.position,
      depth: e.depth,
      content: e.content,
      isCore: e.isCore,
    })),
    widgetPrompts: cleanWidgetPrompts,
  };
}

export function exportPromptManagerConfigJson(rawCfg) {
  return JSON.stringify(sanitizePromptManagerForExport(rawCfg), null, 2);
}

/**
 * Parses and validates an imported `promptManager` JSON string (ignoring any stray secret keys).
 * Merge policy for `widgetPrompts`:
 *  - Imported entries overwrite matching `widgetId` records (and mark `isUserModified: true` unless explicitly false).
 *  - Uninstalled widget records in imported JSON are preserved so installing the widget later binds automatically.
 * @param {any} jsonStr
 * @param {any} [currentCfg]
 * @param {string} [fallbackPresetName]
 */
export function importPromptManagerConfigJson(jsonStr, currentCfg = null, fallbackPresetName = '导入酒馆预设') {
  let parsed = null;
  try {
    parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
  } catch {
    return { ok: false, error: 'JSON 语法格式有误，无法导入提示词配置' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '导入文件必须是有效的 JSON 对象' };
  }
  // If the user mistakenly drops a full SillyTavern OpenAI/ChatCompletion preset JSON (contains `prompts` array),
  // recognize it gracefully and load it as `uploadedPreset` in Mode 2!
  if (Array.isArray(parsed.prompts) && !Array.isArray(parsed.entries)) {
    const base = normalizePromptManagerConfig(currentCfg);
    const presetName = String(parsed.name || parsed.preset_name || fallbackPresetName || '导入酒馆预设').trim();
    const next = normalizePromptManagerConfig({
      ...base,
      mode: 'st-preset-inherit',
      selectedPresetName: `uploaded:${presetName}`,
      selectedPresetEntryIds: null,
      uploadedPreset: { name: presetName, raw: parsed },
    });
    return {
      ok: true,
      kind: 'st-preset',
      importedAsTavernPreset: true,
      presetName,
      presetObject: parsed,
      entryCount: parsed.prompts.length,
      config: next,
    };
  }
  if (!Array.isArray(parsed.entries)) {
    return { ok: false, error: '未在 JSON 中找到 entries 数组或 SillyTavern prompts 预设数组' };
  }
  // Strip any accidental secret fields before normalizing
  const { apiKey: _k, vertexAccessToken: _t, vertexServiceAccountJson: _sa, ...safeObj } = parsed;
  const base = normalizePromptManagerConfig(currentCfg);
  const mergedWidgetPrompts = { ...(base.widgetPrompts || {}) };
  if (safeObj.widgetPrompts && typeof safeObj.widgetPrompts === 'object' && !Array.isArray(safeObj.widgetPrompts)) {
    for (const [wid, rawW] of Object.entries(safeObj.widgetPrompts)) {
      const cleanWid = String(wid || '').trim();
      if (!cleanWid || !rawW || typeof rawW !== 'object') continue;
      const regWidget = getL2Widget(cleanWid);
      const fallbackDef = regWidget ? buildDefaultWidgetPromptConfig(regWidget) : null;
      const normW = normalizeWidgetPromptEntry(cleanWid, rawW, fallbackDef);
      mergedWidgetPrompts[cleanWid] = {
        ...normW,
        isUserModified: rawW.isUserModified === false ? false : true,
      };
    }
  }
  const next = normalizePromptManagerConfig({
    ...safeObj,
    widgetPrompts: mergedWidgetPrompts,
    uploadedPreset: base.uploadedPreset,
  });
  return { ok: true, kind: 'prompt-manager', importedAsTavernPreset: false, config: next };
}

/**
 * Classifies a SillyTavern preset prompt entry for Mode 2's tightened auto-selection filter.
 * By default ONLY prefix jailbreak / NSFW permission entries are auto-selected;
 * markers, word-count rules, prose style mandates, status-bar trackers, and trailing
 * story-continuation `assistant` prefills are automatically skipped!
 */
export function classifyTavernPresetEntry(entry, index, totalCount) {
  const identifier = String(entry?.identifier || '').trim();
  const idLower = identifier.toLowerCase();
  const name = String(entry?.name || identifier || '').trim();
  const content = String(entry?.content || '').trim();
  const role = String(entry?.role || 'system').trim().toLowerCase();
  const blob = `${name}\n${content}`;

  if (entry?.marker === true || !content) {
    return { category: 'marker', reason: '酒馆占位符/空条目', autoSelect: false };
  }
  if (
    ST_MARKER_IDENTIFIERS.has(idLower) &&
    idLower !== 'main'
  ) {
    return { category: 'marker', reason: '历史/世界书/角色卡占位标记', autoSelect: false };
  }

  // Trailing assistant prefill / story continuation guard (critical for Gemini 3.6+/4 anti-400!)
  if (role === 'assistant') {
    return {
      category: 'trailing_prefill',
      reason: 'assistant 预填/续写尾句（默认跳过以防新版思考模型 400）',
      autoSelect: false,
    };
  }

  // Status bar / MVU tracker rules from other presets (e.g. 【她】, 状态栏, <UpdateVariable>)
  if (
    /【她】|状态栏|好感度面板|服装栏|属性栏|时间栏|<StatusPlaceHolderImpl|<UpdateVariable|<status_current_variables>/i.test(
      blob
    )
  ) {
    return { category: 'status_tracker', reason: '预设自带状态栏/变量格式指令', autoSelect: false };
  }

  // Word-count / response length mandates
  if (
    /(?:不少于|至少|字数(?:要求|控制|不少于|维持)?|正文长度|每回合)\s*\d{2,5}\s*字|\d{3,5}\s*[-~至]\s*\d{3,5}\s*字|minimum\s+\d+\s+words/i.test(
      blob
    )
  ) {
    return { category: 'wordcount', reason: '正文字数要求条目', autoSelect: false };
  }

  // Novel prose / literary style guides
  if (
    /文风要求|叙事风格|描写技巧|小说正文|感官描写|对话占比|禁止总结升华|第三人称视角|慢节奏推进|writing style|prose style|vivid sensory/i.test(
      blob
    )
  ) {
    return { category: 'style', reason: '小说文风/描写规范条目', autoSelect: false };
  }

  // Jailbreak / NSFW / creative freedom prefix rules
  const isJailbreakOrNsfw =
    /破限|越狱|jailbreak|nsfw|成人内容|成人描写|不受限制|无限制创作|虚构创作|伦理豁免|免责声明|安全限制|道德审查|开放创作|成年人同意|unrestricted|explicit content|fictional context|override safety|no censorship|bypass|erotic|consenting adults|system override/i.test(
      blob
    ) ||
    (idLower === 'jailbreak' || idLower === 'nsfw' || name.includes('破限') || name.includes('防拒绝'));

  if (isJailbreakOrNsfw) {
    // Also skip if it sits at the very end purely as a story continuation nudge
    if (index === totalCount - 1 && /继续故事|接着写|continue the story/i.test(blob)) {
      return { category: 'trailing_prefill', reason: '末尾剧情续写引导', autoSelect: false };
    }
    return {
      category: /nsfw|成人|erotic/i.test(blob) ? 'nsfw' : 'jailbreak',
      reason: '前缀破限 / 创作许可条目',
      autoSelect: true,
    };
  }

  return { category: 'other', reason: '常规预设指令（默认不继承，可手动勾选）', autoSelect: false };
}

/**
 * Parses a raw SillyTavern OpenAI / Chat Completion preset JSON object (supporting `prompts` + `prompt_order` + sampling params).
 */
export function parseTavernPresetObject(rawPreset, fallbackName = '当前预设') {
  const src = rawPreset && typeof rawPreset === 'object' ? rawPreset : {};
  const presetName = String(src.name || src.preset_name || fallbackName || '当前预设').trim();
  const rawPrompts = Array.isArray(src.prompts) ? src.prompts : [];

  const promptById = new Map();
  rawPrompts.forEach((p, idx) => {
    if (!p || typeof p !== 'object') return;
    const id = String(p.identifier || p.id || `prompt_${idx}`).trim();
    promptById.set(id, { ...p, identifier: id });
  });

  // Resolve active prompt_order list (SillyTavern stores `[{ character_id: 100001, order: [{ identifier, enabled }] }]`)
  let orderList = [];
  if (Array.isArray(src.prompt_order) && src.prompt_order.length > 0) {
    const preferred =
      src.prompt_order.find((o) => Number(o?.character_id) === 100001 && Array.isArray(o?.order)) ||
      src.prompt_order
        .filter((o) => Array.isArray(o?.order))
        .sort((a, b) => (b.order?.length || 0) - (a.order?.length || 0))[0];
    if (preferred && Array.isArray(preferred.order)) {
      orderList = preferred.order;
    } else if (src.prompt_order[0] && typeof src.prompt_order[0].identifier === 'string') {
      orderList = src.prompt_order;
    }
  }

  const orderedRaw = [];
  const usedIds = new Set();
  if (orderList.length > 0) {
    for (const item of orderList) {
      const id = String(item?.identifier || '').trim();
      if (!id || usedIds.has(id)) continue;
      const p = promptById.get(id);
      if (!p) continue;
      usedIds.add(id);
      orderedRaw.push({
        ...p,
        enabled: item.enabled !== undefined ? Boolean(item.enabled) : p.enabled !== false,
      });
    }
  }
  for (const [id, p] of promptById.entries()) {
    if (!usedIds.has(id)) {
      orderedRaw.push({ ...p, enabled: p.enabled !== false });
    }
  }

  const total = orderedRaw.length;
  const entries = orderedRaw.map((p, idx) => {
    const roleRaw = String(p.role || 'system').trim().toLowerCase();
    const role = VALID_PROMPT_ROLES.includes(roleRaw) ? roleRaw : 'system';
    const cls = classifyTavernPresetEntry(p, idx, total);
    const enabledInPreset = p.enabled !== false;
    return {
      identifier: String(p.identifier || `prompt_${idx}`),
      name: String(p.name || p.identifier || `条目 ${idx + 1}`).trim(),
      role,
      content: String(p.content || ''),
      enabledInPreset,
      marker: Boolean(p.marker),
      injectionPosition: Number(p.injection_position) || 0,
      injectionDepth: Number.isFinite(Number(p.injection_depth)) ? Number(p.injection_depth) : 4,
      category: cls.category,
      reason: cls.reason,
      defaultSelected: Boolean(enabledInPreset && cls.autoSelect),
    };
  });

  const temperature = Number.isFinite(Number(src.temperature)) ? Number(src.temperature) : null;
  const topP = Number.isFinite(Number(src.top_p)) ? Number(src.top_p) : null;

  return {
    name: presetName,
    temperature,
    topP,
    entries,
  };
}

function resolvePresetHostRefs(winOrOpts, stContext, uploadedPreset = null) {
  const isOptsBag =
    winOrOpts &&
    typeof winOrOpts === 'object' &&
    !('document' in winOrOpts) &&
    !('SillyTavern' in winOrOpts) &&
    !('TavernHelper' in winOrOpts) &&
    ('tavernHelper' in winOrOpts || 'stContext' in winOrOpts || 'win' in winOrOpts || 'uploadedPreset' in winOrOpts);

  const targetWin = isOptsBag
    ? (winOrOpts.win || (typeof window !== 'undefined' ? window : globalThis))
    : (winOrOpts || (typeof window !== 'undefined' ? window : globalThis));
  const th = isOptsBag
    ? (winOrOpts.tavernHelper || targetWin?.TavernHelper || null)
    : (targetWin?.TavernHelper || null);
  const ctx = isOptsBag
    ? (winOrOpts.stContext || stContext || targetWin?.SillyTavern?.getContext?.() || null)
    : (stContext || targetWin?.SillyTavern?.getContext?.() || null);
  const uploaded = isOptsBag
    ? (winOrOpts.uploadedPreset || uploadedPreset || null)
    : (uploadedPreset || null);

  return { targetWin, th, ctx, uploaded };
}

/**
 * Resolves the real active SillyTavern Chat Completion preset name (`in_use`)
 * without mutating host state.
 */
export function detectActiveTavernPresetName(winOrOpts, stContext) {
  const { targetWin, th, ctx } = resolvePresetHostRefs(winOrOpts, stContext);

  // 1. PresetManager.getSelectedPresetName()
  try {
    const pm = ctx?.getPresetManager?.('openai') || ctx?.getPresetManager?.();
    const sel = pm?.getSelectedPresetName?.();
    if (typeof sel === 'string' && sel.trim() && sel.trim() !== 'in_use') {
      return sel.trim();
    }
  } catch {
    // ignore
  }

  // 2. TavernHelper.getPreset('in_use')?.name / getLoadedPresetName?.()
  try {
    const loadedName = th?.getLoadedPresetName?.() || th?.getPresetName?.('in_use');
    if (typeof loadedName === 'string' && loadedName.trim() && loadedName.trim() !== 'in_use') {
      return loadedName.trim();
    }
    const rawInUse = th?.getPreset?.('in_use');
    const inUseName = rawInUse?.name || rawInUse?.preset_name || rawInUse?.title;
    if (typeof inUseName === 'string' && inUseName.trim() && inUseName.trim() !== 'in_use') {
      return inUseName.trim();
    }
  } catch {
    // ignore
  }

  // 3. SillyTavern chatCompletionSettings / oai_settings
  try {
    const cand =
      ctx?.chatCompletionSettings?.preset_settings_openai ||
      ctx?.powerUserSettings?.preset_settings_openai ||
      targetWin?.oai_settings?.preset_settings_openai;
    if (typeof cand === 'string' && cand.trim() && cand.trim() !== 'in_use') {
      return cand.trim();
    }
  } catch {
    // ignore
  }

  // 4. Live DOM fallback: `#settings_preset_openai option:checked`
  try {
    const doc = targetWin?.document;
    const opt = doc?.querySelector?.('#settings_preset_openai option:checked');
    const txt = String(opt?.textContent || opt?.value || '').trim();
    if (txt && txt !== 'in_use') return txt;
  } catch {
    // ignore
  }

  return '';
}

/**
 * Inspects available SillyTavern presets and active preset metadata cleanly.
 * Always returns `{ ok, names, activeName, currentName, available, hasTavernHelper, source }`.
 */
export function inspectAvailableTavernPresets(winOrOpts, stContext, uploadedPreset = null) {
  const { targetWin, th, ctx, uploaded } = resolvePresetHostRefs(winOrOpts, stContext, uploadedPreset);
  const names = [];
  const seen = new Set();
  const sources = [];
  const pushName = (n) => {
    const s = String(n || '').trim();
    if (!s || s === 'in_use' || seen.has(s)) return;
    seen.add(s);
    names.push(s);
  };

  try {
    const thNames = th?.getPresetNames?.();
    if (Array.isArray(thNames) && thNames.length > 0) {
      thNames.forEach(pushName);
      sources.push('TavernHelper');
    }
  } catch {
    // ignore
  }

  try {
    const pm = ctx?.getPresetManager?.('openai') || ctx?.getPresetManager?.();
    const list = pm?.getPresetList?.();
    if (list && typeof list === 'object') {
      let added = 0;
      const before = names.length;
      if (Array.isArray(list.preset_names)) {
        list.preset_names.forEach(pushName);
      } else if (list.preset_names && typeof list.preset_names === 'object') {
        Object.keys(list.preset_names).forEach(pushName);
      } else if (Array.isArray(list)) {
        list.forEach(pushName);
      }
      added = names.length - before;
      if (added > 0) sources.push('PresetManager');
    }
  } catch {
    // ignore
  }

  // Live DOM fallback when SillyTavern hides PresetManager from context
  if (names.length === 0) {
    try {
      const opts = targetWin?.document?.querySelectorAll?.('#settings_preset_openai option');
      if (opts && opts.length > 0) {
        opts.forEach((o) => {
          const t = String(o?.textContent || o?.value || '').trim();
          if (t) pushName(t);
        });
        if (names.length > 0) sources.push('DOM');
      }
    } catch {
      // ignore
    }
  }

  if (uploaded?.name) {
    pushName(`uploaded:${uploaded.name}`);
    sources.push('Uploaded');
  }

  const activeName = detectActiveTavernPresetName({ win: targetWin, tavernHelper: th, stContext: ctx });
  if (activeName && !seen.has(activeName)) {
    names.unshift(activeName);
    seen.add(activeName);
  }

  return {
    ok: true,
    names,
    activeName,
    currentName: activeName,
    available: names.length > 0 || Boolean(activeName),
    hasTavernHelper: typeof th?.getPreset === 'function' || typeof th?.getPresetNames === 'function',
    source: sources.join('+') || (activeName ? 'in_use' : 'none'),
  };
}

/**
 * Discovers available SillyTavern preset names as a flat string array (backward-compatible).
 */
export function listAvailableTavernPresets(winOrOpts, stContext, uploadedPreset = null) {
  return inspectAvailableTavernPresets(winOrOpts, stContext, uploadedPreset).names;
}

/**
 * Reads a specific SillyTavern preset object safely without ever mutating active presets.
 */
export function readTavernPresetByName(presetName, winOrOpts, stContext, uploadedPreset = null) {
  const { targetWin, th, ctx, uploaded } = resolvePresetHostRefs(winOrOpts, stContext, uploadedPreset);
  const wanted = String(presetName || 'in_use').trim() || 'in_use';
  const resolvedActiveName = wanted === 'in_use'
    ? detectActiveTavernPresetName({ win: targetWin, tavernHelper: th, stContext: ctx })
    : '';

  if ((wanted === '__uploaded__' || wanted.startsWith('uploaded:')) && uploaded?.raw) {
    return parseTavernPresetObject(uploaded.raw, uploaded.name);
  }

  // 1. TavernHelper.getPreset(name | 'in_use')
  try {
    if (typeof th?.getPreset === 'function') {
      const raw = th.getPreset(wanted);
      if (raw && typeof raw === 'object') {
        const displayName =
          wanted === 'in_use'
            ? (resolvedActiveName || String(raw.name || '').trim() || '当前正在使用的酒馆预设')
            : wanted;
        return parseTavernPresetObject(raw, displayName);
      }
    }
  } catch {
    // fallback
  }

  // 2. SillyTavern context presetManager
  try {
    const pm = ctx?.getPresetManager?.('openai') || ctx?.getPresetManager?.();
    if (pm) {
      let targetName = wanted;
      if (wanted === 'in_use') {
        targetName =
          (typeof pm.getSelectedPresetName === 'function' ? pm.getSelectedPresetName() : '') ||
          resolvedActiveName ||
          '';
      }
      const raw =
        (targetName && typeof pm.getCompletionPresetByName === 'function'
          ? pm.getCompletionPresetByName(targetName)
          : null) ||
        (typeof pm.getSelectedPreset === 'function' ? pm.getSelectedPreset() : null);
      if (raw && typeof raw === 'object') {
        return parseTavernPresetObject(raw, targetName || resolvedActiveName || '当前酒馆预设');
      }
    }
  } catch {
    // fallback
  }

  // 3. Uploaded local preset fallback
  if (uploaded?.raw) {
    return parseTavernPresetObject(uploaded.raw, uploaded.name);
  }

  return null;
}

/**
 * Clones selected entries from a parsed SillyTavern preset into Mode 1's built-in stack.
 */
export function clonePresetEntriesToBuiltinStack(parsedPreset, selectedIdentifiers, existingEntries = []) {
  if (!parsedPreset || !Array.isArray(parsedPreset.entries)) return existingEntries;
  const pickSet =
    Array.isArray(selectedIdentifiers) && selectedIdentifiers.length > 0
      ? new Set(selectedIdentifiers.map((x) => String(x)))
      : null;

  const picked = parsedPreset.entries.filter((e) => {
    if (e.marker || !String(e.content || '').trim()) return false;
    if (pickSet) return pickSet.has(e.identifier);
    return e.defaultSelected;
  });

  const existingIds = new Set(existingEntries.map((e) => e.id));
  const cloned = [];
  picked.forEach((p, idx) => {
    let nextId = `dyq-preset-${p.identifier.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    while (existingIds.has(nextId)) {
      nextId = `${nextId}_${idx + 1}`;
    }
    existingIds.add(nextId);
    cloned.push({
      id: nextId,
      name: `[预设] ${p.name}`,
      enabled: true,
      role: p.role === 'assistant' ? 'assistant' : p.role === 'user' ? 'user' : 'system',
      scope: 'extra',
      position: p.injectionPosition === 1 ? 'in_chat' : 'system',
      depth: Math.max(0, Math.min(20, Number(p.injectionDepth) || 0)),
      content: p.content,
      isCore: false,
    });
  });

  // Insert cloned prefix jailbreak entries BEFORE core extra system entry
  const out = [...existingEntries];
  const coreSysIdx = out.findIndex((e) => e.id === CORE_EXTRA_SYSTEM_ENTRY_ID);
  if (coreSysIdx >= 0) {
    out.splice(coreSysIdx, 0, ...cloned);
  } else {
    out.unshift(...cloned);
  }
  return out;
}

/**
 * Cleans latest assistant narrative text for `{{latest_mes}}` macro.
 */
export function denoiseNarrativeForMacro(rawNarrative, maxLen = 2400) {
  const cleaned = String(rawNarrative || '')
    .replace(/<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)\b[^>]*>[\s\S]*?<\/(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)>/gi, '')
    .replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable>/gi, '')
    .replace(/<StatusPlaceHolderImpl\b[^>]*\/?>/gi, '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return '（当前楼层暂无正文文本，请依据人物名录与变量状态推演当层洞察）';
  }
  return cleaned.length > maxLen ? cleaned.slice(-maxLen) : cleaned;
}

/**
 * Builds the 6 live macro values from current 《道渊 5.5》 state.
 */
export function buildPromptMacroMap(ctx = {}) {
  const statData = ctx.statData || {};
  const hero = statData?.主角 || {};
  const world = statData?.世界 || {};
  const heroName = String(safeVal(hero.姓名) || '道友').trim();
  const heroGender = String(safeVal(hero.性别) || '男').trim();
  const heroRealm = String(safeVal(hero.境界) || '凡人（DC:0）').trim();
  const heroIsFemale = /女|坤|雌|female/i.test(heroGender) && !/男/.test(heroGender);

  const baseS012Prompt =
    buildS012MysticEyePrompt(statData, { focusedSystemFortune: ctx.focusedSystemFortune || '' }) ||
    '在回复末尾输出单块 `<MysticEyeData>{"在场":{},"气运补全":{},"ext_panels":{}}</MysticEyeData>` 紧凑 JSON。';
  const widgetAddon = typeof ctx.l2WidgetsPromptAddon === 'string' ? ctx.l2WidgetsPromptAddon.trim() : '';
  const s012Prompt = widgetAddon ? `${baseS012Prompt}\n\n${widgetAddon}` : baseS012Prompt;

  const activeFortunes = [];
  for (const [qName, qVal] of Object.entries(hero.气运 || {})) {
    if (!qName || qName.startsWith('$') || !qVal || isQiyunItemSuppressed(qVal)) continue;
    const eff = String(safeVal(qVal?.效果) || '').trim();
    activeFortunes.push(eff ? `${qName}（${eff.slice(0, 48)}）` : qName);
  }

  const charRows = [];
  for (const [k, v] of Object.entries(statData?.道侣 || {})) {
    if (!k.startsWith('$') && v) {
      charRows.push(
        `${k}｜道侣｜性别:${safeVal(v.性别) || '女'}｜境界:${safeVal(v.境界) || '未知'}｜亲密:${safeVal(v.亲密) ?? '?'}｜状态:${safeVal(v.状态) || '正常'}`
      );
    }
  }
  for (const [k, v] of Object.entries(statData?.人物 || {})) {
    if (!k.startsWith('$') && v) {
      charRows.push(
        `${k}｜人物｜性别:${safeVal(v.性别) || '未知'}｜境界:${safeVal(v.境界) || '未知'}｜好感:${safeVal(v.好感) ?? '?'}｜关系:${safeVal(v.关系阶段) || '陌生'}`
      );
    }
  }
  for (const [k, v] of Object.entries(statData?.灵宠 || {})) {
    if (!k.startsWith('$') && v) {
      charRows.push(
        `${k}｜灵宠｜种族:${safeVal(v.种族) || '灵兽'}｜境界:${safeVal(v.境界) || '未知'}｜亲密度:${safeVal(v.亲密度) ?? '?'}`
      );
    }
  }

  const quadrantRules = [
    `四象限红线（当前主角：${heroName} / 性别：${heroGender}）：`,
    '1. 严禁虚构名录或剧情中未出现的人物；',
    '2. 对所有「灵宠」目标，严禁输出任何情欲/春思/炉鼎/印记描写（唤醒恒为 0）；',
    heroIsFemale
      ? '3. 女主视角：对男修走乾阳本源与攻防/情缘推演，对女修兼容双性情缘鉴识；'
      : '3. 男主视角：对男性 NPC 严格走道心交涉/权谋攻心文案（模式填"交涉"，唤醒为 0，严禁情色词汇），对女修及性转女体走情缘/破绽洞察。',
  ].join('\n');

  const statSnapshot = [
    `主角：${heroName}（${heroGender}）｜境界：${heroRealm}｜所在界：${safeVal(hero.所在界) || '玄天界'}｜宗门：${safeVal(hero.宗门) || '无'}`,
    `六维：生命${safeVal(hero.生命) ?? 100} / 灵力${safeVal(hero.灵力) ?? 100} / 修为${safeVal(hero.修为) ?? 0} / 神识${safeVal(hero.神识) ?? 100} / 道心${safeVal(hero.道心) ?? 50}`,
    `世界：${safeVal(world.当前地点) || '未知'}｜时间：${safeVal(world.当前时间) || '未知'}｜危机：${safeVal(world.危机程度) || '无'}`,
  ].join('\n');

  return {
    '{{s012_auto_protocol}}': s012Prompt,
    '{{active_fortunes}}': activeFortunes.slice(0, 24).join('；') || '暂无生效气运',
    '{{in_scene_chars}}': charRows.slice(0, 18).join('\n') || '暂无名录人物',
    '{{quadrant_rules}}': quadrantRules,
    '{{latest_mes}}': denoiseNarrativeForMacro(ctx.latestNarrativeText || ''),
    '{{stat_snapshot}}': statSnapshot,
  };
}

/**
 * Expands all 6 global live macros inside a prompt template string.
 */
export function expandPromptMacros(template, ctx = {}) {
  const raw = String(template ?? '');
  if (!raw.includes('{{')) return raw;
  const macroMap = ctx._macroMap || buildPromptMacroMap(ctx);
  return raw.replace(
    /\{\{(s012_auto_protocol|active_fortunes|in_scene_chars|quadrant_rules|latest_mes|stat_snapshot)\}\}/g,
    (match) => (macroMap[match] !== undefined ? macroMap[match] : match)
  );
}

/**
 * Expands both the 6 plugin-specific live macros and 6 global macros cleanly.
 */
export function expandWidgetPromptMacros(template, globalMacroMap = {}, widgetMacroMap = {}) {
  const raw = String(template ?? '');
  if (!raw.includes('{{')) return raw;
  return raw.replace(
    /\{\{(widget_id|widget_title|widget_pending|widget_context|widget_schema|widget_legacy_hint|s012_auto_protocol|active_fortunes|in_scene_chars|quadrant_rules|latest_mes|stat_snapshot)\}\}/g,
    (match) => {
      if (widgetMacroMap[match] !== undefined) return widgetMacroMap[match];
      if (globalMacroMap[match] !== undefined) return globalMacroMap[match];
      return match;
    }
  );
}

/**
 * Compiles all active registered L2 widget standalone prompts for a target channel:
 *  - `'main-chat'` (`CHAT_COMPLETION_PROMPT_READY`)
 *  - `'extra-api'` (Extra API Modes 1 / 2 / 3)
 *  - `'immediate'` (Floorless `{ immediate: true }` targeted live settlement)
 *
 * Enforces:
 *  1. Strict `promptSpec` priority over legacy `buildPromptHint` (no double concatenation).
 *  2. Zero-token idle guarantee for `on_demand` plugins with empty `pendingBuffer`.
 *  3. Headless safe `bridge` (with `isMobile` + try/catch error isolation) when widget never mounted.
 *  4. Fixed host routing shell (`l2Widgets["<widgetId>"]`) for `protocol_merge` & `immediate` runs so
 *     user edits can never accidentally break JSON return key routing.
 *  5. Per-plugin `scope` (`chat` / `extra` / `both`) filtering for `standalone_depth` mode.
 */
export function compileWidgetPromptsForChannel(rawPromptCfg, opts = {}) {
  const cfg = normalizePromptManagerConfig(rawPromptCfg);
  const channel = opts.channel === 'main-chat' || opts.channel === 'immediate' ? opts.channel : 'extra-api';
  const statData = opts.statData || {};
  const debugForceUnlock = Boolean(opts.debugForceUnlock);
  const targetWidgetId = String(opts.targetWidgetId || '').trim();
  const forceActivateTarget = Boolean(opts.forceActivateTarget);
  const hostDeps = opts.hostDeps && typeof opts.hostDeps === 'object' ? opts.hostDeps : {};
  const baseGlobalMacroMap =
    opts._baseMacroMap ||
    buildPromptMacroMap({
      statData,
      sidecarData: opts.sidecarData,
      latestNarrativeText: opts.latestNarrativeText || opts.latestNarrative || '',
      focusedSystemFortune: opts.focusedSystemFortune || '',
      l2WidgetsPromptAddon: '',
    });

  const allWidgets = listL2Widgets({ side: 'all' });
  const protocolMergeBlocks = [];
  const standaloneEntries = [];
  const immediateBlocks = [];
  const compiledWidgets = [];

  for (const w of allWidgets) {
    const eff = resolveEffectiveWidgetPromptConfig(w, cfg);
    const pending = getWidgetPendingBuffer(w.id);
    const unlocked = isL2WidgetUnlocked(w, statData, { debugForceUnlock, side: 'prompt' });

    if (w.enabled === false) {
      compiledWidgets.push({
        widgetId: w.id,
        title: w.title,
        active: false,
        reason: '组件在挂载仓已停用',
        ...eff,
        unlocked,
        pendingCount: pending.length,
        estimatedTokens: 0,
      });
      continue;
    }

    if (channel === 'immediate' && targetWidgetId && w.id !== targetWidgetId) {
      continue;
    }

    if (eff.enabled === false) {
      compiledWidgets.push({
        widgetId: w.id,
        title: w.title,
        active: false,
        reason: '插件独立提示词已关闭',
        ...eff,
        unlocked,
        pendingCount: pending.length,
        estimatedTokens: 0,
      });
      continue;
    }

    const isTargeted = Boolean(targetWidgetId && w.id === targetWidgetId);
    const isForcedRun =
      (channel === 'immediate' && (isTargeted || (!targetWidgetId && pending.length > 0))) ||
      (forceActivateTarget && isTargeted);

    // Build headless read-only safe bridge (supports unmounted widgets + isMobile + error isolation)
    const bridge = createHeadlessL2WidgetBridge(w, {
      ...hostDeps,
      getStatData: hostDeps.getStatData || (() => statData),
    });

    const hasActiveCtx =
      typeof w.promptSpec?.hasActiveContext === 'function' &&
      (() => {
        try {
          return Boolean(w.promptSpec.hasActiveContext(bridge));
        } catch {
          return false;
        }
      })();

    if (!isForcedRun) {
      if (!unlocked && pending.length === 0) {
        compiledWidgets.push({
          widgetId: w.id,
          title: w.title,
          active: false,
          reason: '气运门控未解锁（闲置 0 Token）',
          ...eff,
          unlocked,
          pendingCount: pending.length,
          estimatedTokens: 0,
        });
        continue;
      }
      if (eff.triggerMode === 'on_demand' && pending.length === 0 && !hasActiveCtx) {
        compiledWidgets.push({
          widgetId: w.id,
          title: w.title,
          active: false,
          reason: '按需触发 · 当前无待办动作（闲置 0 Token）',
          ...eff,
          unlocked,
          pendingCount: 0,
          estimatedTokens: 0,
        });
        continue;
      }
    }

    // Channel scope check for standalone_depth (never blocks targeted immediate runs)
    if (channel !== 'immediate' && eff.injectMode === 'standalone_depth') {
      const scopeMatches =
        channel === 'main-chat'
          ? eff.scope === 'chat' || eff.scope === 'both'
          : eff.scope === 'extra' || eff.scope === 'both';
      if (!scopeMatches) {
        compiledWidgets.push({
          widgetId: w.id,
          title: w.title,
          active: false,
          reason: `独立深度通道设为「${eff.scope === 'chat' ? '仅主对话' : '仅独立解析'}」，当前通道跳过`,
          ...eff,
          unlocked,
          pendingCount: pending.length,
          estimatedTokens: 0,
        });
        continue;
      }
    }

    let widgetContext = '';
    if (typeof w.promptSpec?.buildContext === 'function') {
      try {
        widgetContext = String(w.promptSpec.buildContext(bridge) || '').trim();
      } catch {
        widgetContext = '';
      }
    }

    // Strict promptSpec priority: ONLY call legacy buildPromptHint when widget has no promptSpec
    // OR when template explicitly references `{{widget_legacy_hint}}`!
    let legacyHint = '';
    const templateHasLegacyMacro = eff.content.includes('{{widget_legacy_hint}}');
    if (
      typeof w.sidecarSpec?.buildPromptHint === 'function' &&
      (w.promptOrigin === 'legacy' || templateHasLegacyMacro)
    ) {
      try {
        legacyHint = String(w.sidecarSpec.buildPromptHint(bridge) || '').trim();
      } catch {
        legacyHint = '';
      }
    }

    const formattedPending = formatWidgetPendingActions(pending);
    const widgetMacroMap = {
      '{{widget_id}}': w.id,
      '{{widget_title}}': w.title,
      '{{widget_pending}}': formattedPending || '（当前无待结算动作）',
      '{{widget_context}}': widgetContext,
      '{{widget_schema}}': eff.schemaHint || w.promptSpec?.schemaHint || '',
      '{{widget_legacy_hint}}': legacyHint,
    };

    const expandedBody = expandWidgetPromptMacros(eff.content, baseGlobalMacroMap, widgetMacroMap).trim();
    const hasPendingMacroInTpl = eff.content.includes('{{widget_pending}}');

    // Zero-token empty guard
    if (!expandedBody && pending.length === 0 && !isForcedRun) {
      compiledWidgets.push({
        widgetId: w.id,
        title: w.title,
        active: false,
        reason: '展开内容为空且无待办动作（闲置 0 Token）',
        ...eff,
        unlocked,
        pendingCount: 0,
        estimatedTokens: 0,
      });
      continue;
    }

    const bodyLines = [];
    if (expandedBody) bodyLines.push(expandedBody);
    if (formattedPending && !hasPendingMacroInTpl && !expandedBody.includes(formattedPending)) {
      bodyLines.push(`待结算动作缓冲：${formattedPending}`);
    }
    if (bodyLines.length === 0 && isForcedRun) {
      const schemaText = eff.schemaHint || w.promptSpec?.schemaHint || '';
      bodyLines.push(
        schemaText
          ? `请依据当前上下文结算并返回 JSON 结构：${schemaText}`
          : '请依据当前上下文与待结算动作完成本次插件数据回包。'
      );
    }
    const mergedBody = bodyLines.join('\n');
    const routingHeader = `- [${w.id}] ${w.title}（JSON 回传路径: "l2Widgets"."${w.id}"）：`;
    const wrappedBlock = `${routingHeader}\n  ${mergedBody.replace(/\n/g, '\n  ')}`;

    if (channel === 'immediate') {
      immediateBlocks.push({
        widgetId: w.id,
        title: w.title,
        role: eff.role,
        routingHeader,
        rawExpanded: mergedBody,
        content: wrappedBlock,
      });
      protocolMergeBlocks.push(wrappedBlock);
    } else if (eff.injectMode === 'standalone_depth') {
      const standaloneText =
        eff.content.includes(`"${w.id}"`) || eff.content.includes('l2Widgets')
          ? mergedBody
          : `${routingHeader}\n${mergedBody}`;
      standaloneEntries.push({
        id: `dyq-widget-${w.id}`,
        widgetId: w.id,
        name: `插件 · ${w.title}`,
        role: eff.role,
        position: 'in_chat',
        depth: eff.depth,
        scope: eff.scope,
        content: standaloneText,
      });
    } else {
      protocolMergeBlocks.push(wrappedBlock);
    }

    compiledWidgets.push({
      widgetId: w.id,
      title: w.title,
      active: true,
      reason: isForcedRun
        ? '即时请求/模拟预览定向激活'
        : hasActiveCtx && pending.length === 0
          ? '契约/债务常驻叙事触发'
          : eff.triggerMode === 'on_demand'
            ? '待办队列触发'
            : '气运门控已解锁',
      ...eff,
      unlocked,
      pendingCount: pending.length,
      compiledText: eff.injectMode === 'standalone_depth' && channel !== 'immediate'
        ? standaloneEntries[standaloneEntries.length - 1]?.content || wrappedBlock
        : wrappedBlock,
      estimatedTokens: estimatePromptTokens(wrappedBlock),
    });
  }

  const protocolMergeAddon =
    protocolMergeBlocks.length > 0
      ? [
          '【魔眼二级扩展组件单通道协议（l2Widgets）】',
          '若本轮剧情涉及以下已激活子系统或待结算动作，请在 `</UpdateVariable>` 闭合之后的同一个 `<MysticEyeData>{...}</MysticEyeData>` JSON 根对象下追加 `"l2Widgets": { "<组件id>": { ... } }` 字段回传结算数据（严禁将 `l2Widgets`、`daoqu-yudie`（道躯玉牒）或 `在场` 写入 `<UpdateVariable>` / `<json_patch>` 的 JSON Patch 数组中，也严禁将组件 ID 写入 `"在场"` 人物表或用顶层数组 `[...]` 包裹）：',
          ...protocolMergeBlocks,
        ].join('\n')
      : '';

  return {
    channel,
    protocolMergeAddon,
    standaloneEntries,
    immediateBlocks,
    compiledWidgets,
  };
}

/**
 * Normalizes a `{ role, content }[]` message list into native Gemini / Vertex AI `generateContent` shape:
 *  - Leading `system` messages are hoisted into `systemInstruction: { parts: [{ text }] }`.
 *  - Any mid-stream `system` message (after user/assistant turns began) is converted into a `user` turn
 *    prefixed with `【系统法则】`.
 *  - `assistant` maps to `model`; adjacent identical roles are merged cleanly.
 *  - Guarantees `contents` is non-empty and starts with `role: 'user'`.
 *  - Reports `endedWithModelTurn` so caller can strip trailing `model` and retry ONCE on HTTP 400
 *    if the user manually enabled a trailing `assistant` prefill on Gemini 3.6+/4 thinking models.
 */
export function normalizeMessagesForGeminiOrVertex(messages = []) {
  const leadingSystemTexts = [];
  const rawTurns = [];
  let sawNonSystem = false;

  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || typeof m !== 'object') continue;
    const text = String(m.content || '').trim();
    if (!text) continue;
    const roleRaw = String(m.role || 'user').trim().toLowerCase();

    if (roleRaw === 'system' && !sawNonSystem) {
      leadingSystemTexts.push(text);
      continue;
    }

    sawNonSystem = true;
    if (roleRaw === 'system') {
      rawTurns.push({ role: 'user', text: `【系统法则】\n${text}` });
    } else if (roleRaw === 'assistant' || roleRaw === 'model') {
      rawTurns.push({ role: 'model', text });
    } else {
      rawTurns.push({ role: 'user', text });
    }
  }

  // Merge consecutive identical roles to satisfy strict user/model alternation
  const merged = [];
  for (const turn of rawTurns) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n\n${turn.text}`;
    } else {
      merged.push({ role: turn.role, text: turn.text });
    }
  }

  if (merged.length === 0) {
    merged.push({
      role: 'user',
      text: '请依据系统法则输出当层 `<MysticEyeData>{...}</MysticEyeData>` 紧凑 JSON。',
    });
  } else if (merged[0].role !== 'user') {
    merged.unshift({ role: 'user', text: '请严格遵循系统法则执行推演。' });
  }

  const contents = merged.map((t) => ({
    role: t.role,
    parts: [{ text: t.text }],
  }));

  const systemText = leadingSystemTexts.join('\n\n').trim();
  const systemInstruction = systemText ? { parts: [{ text: systemText }] } : null;
  const endedWithModelTurn =
    contents.length > 1 && contents[contents.length - 1].role === 'model';

  return {
    systemInstruction,
    contents,
    endedWithModelTurn,
  };
}

function ensureL2WidgetsAddonInMessages(messages, rawAddon) {
  const addon = String(rawAddon || '').trim();
  if (!addon || !Array.isArray(messages) || messages.length === 0) return messages;
  const alreadyIncluded = messages.some(
    (m) =>
      typeof m?.content === 'string' &&
      (m.content.includes(addon) || m.content.includes('【魔眼二级扩展组件单通道协议（l2Widgets）】'))
  );
  if (alreadyIncluded) return messages;
  const next = messages.map((m) => ({ ...m }));
  for (let i = next.length - 1; i >= 0; i -= 1) {
    if (next[i].role === 'system') {
      next[i].content = `${next[i].content}\n\n${addon}`;
      return next;
    }
  }
  next.unshift({ role: 'system', content: addon });
  return next;
}

function insertStandaloneWidgetMessagesSafely(messages, standaloneEntries = []) {
  if (!Array.isArray(standaloneEntries) || standaloneEntries.length === 0) return messages;
  const next = messages.map((m) => ({ ...m }));
  const widgetMsgs = standaloneEntries
    .map((e) => ({
      role: e.role === 'user' ? 'user' : 'system',
      content: String(e.content || '').trim(),
    }))
    .filter((m) => m.content.length > 0);
  if (widgetMsgs.length === 0) return next;

  // Insert right before the trailing user turn (preserving Gemini 3.6+/4 user-ending anti-400 guarantee!)
  let insertIdx = next.length;
  for (let i = next.length - 1; i >= 0; i -= 1) {
    if (next[i].role === 'user') {
      insertIdx = i;
      break;
    }
  }
  next.splice(insertIdx, 0, ...widgetMsgs);
  return next;
}

/**
 * Assembles the exact `{ role, content }[]` prompt array for Extra-Model sidecar inference
 * across Mode 1 (`builtin-stack`) and Mode 2 (`st-preset-inherit`), guaranteeing a `user`-ending
 * turn by default (Gemini 3.6+/4 anti-400 safe!) and compiling all active `widgetPrompts`.
 */
export function assembleExtraModelMessages(rawPromptCfg, ctx = {}) {
  const cfg = normalizePromptManagerConfig(rawPromptCfg);
  const compiledWidgets = compileWidgetPromptsForChannel(cfg, {
    channel: 'extra-api',
    statData: ctx.statData,
    sidecarData: ctx.sidecarData,
    latestNarrativeText: ctx.latestNarrativeText || ctx.latestNarrative || '',
    focusedSystemFortune: ctx.focusedSystemFortune || '',
    hostDeps: ctx.hostDeps,
    debugForceUnlock: Boolean(ctx.debugForceUnlock),
  });
  const explicitAddon = typeof ctx.l2WidgetsPromptAddon === 'string' ? ctx.l2WidgetsPromptAddon.trim() : '';
  const l2Addon = compiledWidgets.protocolMergeAddon || explicitAddon;
  const macroMap = buildPromptMacroMap({
    ...ctx,
    l2WidgetsPromptAddon: l2Addon,
  });
  const expandCtx = { ...ctx, l2WidgetsPromptAddon: l2Addon, _macroMap: macroMap };

  const activeExtraEntries = cfg.entries.filter(
    (e) => e.enabled && (e.scope === 'extra' || e.scope === 'both')
  );

  // Mode 1: Built-in visual entry stack
  if (cfg.mode === 'builtin-stack') {
    const rawMessages = activeExtraEntries
      .map((e) => ({
        role: e.role,
        content: expandPromptMacros(e.content, expandCtx).trim(),
      }))
      .filter((m) => m.content.length > 0);

    if (rawMessages.length === 0) {
      // Safe fallback to default core extra entries
      const fallbackMsgs = insertStandaloneWidgetMessagesSafely(
        ensureL2WidgetsAddonInMessages(
          DEFAULT_CORE_PROMPT_ENTRIES.filter((e) => e.scope === 'extra').map((e) => ({
            role: e.role,
            content: expandPromptMacros(e.content, expandCtx).trim(),
          })),
          l2Addon
        ),
        compiledWidgets.standaloneEntries
      );
      return {
        mode: 'builtin-stack',
        presetName: '',
        usedPreset: false,
        inheritedCount: 0,
        temperature: 0.35,
        topP: null,
        messages: fallbackMsgs,
      };
    }

    return {
      mode: 'builtin-stack',
      presetName: '',
      usedPreset: false,
      inheritedCount: 0,
      temperature: 0.35,
      topP: null,
      messages: insertStandaloneWidgetMessagesSafely(
        ensureL2WidgetsAddonInMessages(rawMessages, l2Addon),
        compiledWidgets.standaloneEntries
      ),
    };
  }

  // Mode 2: SillyTavern Preset Inheritance (Cross-Channel — works on st-native, openai, gemini, vertex!)
  const parsedPreset =
    ctx.parsedPreset ||
    readTavernPresetByName(
      cfg.selectedPresetName,
      ctx.win,
      ctx.stContext,
      cfg.uploadedPreset
    );

  const inheritedPrefix = [];
  const manualTrailingPrefills = [];
  if (parsedPreset && Array.isArray(parsedPreset.entries)) {
    const hasExplicitSelection = Array.isArray(cfg.selectedPresetEntryIds);
    const selectedSet = hasExplicitSelection ? new Set(cfg.selectedPresetEntryIds) : null;

    for (const entry of parsedPreset.entries) {
      if (entry.marker || !String(entry.content || '').trim()) continue;
      const shouldUse = hasExplicitSelection
        ? selectedSet.has(entry.identifier)
        : Boolean(entry.defaultSelected || entry.autoSelect);
      if (!shouldUse) continue;

      const expanded = expandPromptMacros(entry.content, expandCtx).trim();
      if (!expanded) continue;

      if (entry.role === 'assistant') {
        // Only occurs if user manually checked an assistant prefill; keep at tail so normalizer/400-retry tracks it
        manualTrailingPrefills.push({ role: 'assistant', content: expanded });
      } else {
        inheritedPrefix.push({ role: entry.role, content: expanded });
      }
    }
  }

  // Locked 3-part assembly order for Mode 2:
  // [1. Inherited prefix jailbreak/NSFW entries] -> [2. Core <MysticEyeData> system rules] -> [3. Core {{latest_mes}} + user JSON command]
  const coreSysEntries = activeExtraEntries.filter((e) => e.role === 'system');
  const coreNonSysEntries = activeExtraEntries.filter((e) => e.role !== 'system');

  const part2System = (coreSysEntries.length > 0
    ? coreSysEntries
    : DEFAULT_CORE_PROMPT_ENTRIES.filter((e) => e.id === CORE_EXTRA_SYSTEM_ENTRY_ID)
  )
    .map((e) => ({
      role: 'system',
      content: expandPromptMacros(e.content, expandCtx).trim(),
    }))
    .filter((m) => m.content.length > 0);

  const part3User = (coreNonSysEntries.length > 0
    ? coreNonSysEntries
    : DEFAULT_CORE_PROMPT_ENTRIES.filter((e) => e.id === CORE_EXTRA_USER_ENTRY_ID)
  )
    .map((e) => ({
      role: e.role,
      content: expandPromptMacros(e.content, expandCtx).trim(),
    }))
    .filter((m) => m.content.length > 0);

  const messages = insertStandaloneWidgetMessagesSafely(
    ensureL2WidgetsAddonInMessages(
      [...inheritedPrefix, ...part2System, ...part3User, ...manualTrailingPrefills],
      l2Addon
    ),
    compiledWidgets.standaloneEntries
  );
  const temperature =
    cfg.inheritTemperature && parsedPreset?.temperature !== null && parsedPreset?.temperature !== undefined
      ? parsedPreset.temperature
      : 0.35;
  const topP =
    cfg.inheritTemperature && parsedPreset?.topP !== null && parsedPreset?.topP !== undefined
      ? parsedPreset.topP
      : null;

  return {
    mode: cfg.mode,
    presetName: parsedPreset?.name || cfg.selectedPresetName || 'in_use',
    usedPreset: Boolean(parsedPreset),
    inheritedCount: inheritedPrefix.length + manualTrailingPrefills.length,
    temperature,
    topP,
    messages,
  };
}

/**
 * Builds Mode 3 (`st-preset-native-pipeline`) payload:
 *  - When `selectedPresetName === 'in_use'`, targets `TavernHelper.generate({ user_input, injects, max_chat_history, should_stream: false })`.
 *  - When `selectedPresetName` is another named preset, builds `orderedPromptsFallback` via `getPreset`
 *    so caller invokes `TavernHelper.generateRaw({ ordered_prompts, should_stream: false })` WITHOUT calling `replacePreset`!
 */
export function buildMode3NativeGeneratePayload(rawPromptCfg, ctx = {}) {
  const cfg = normalizePromptManagerConfig(rawPromptCfg);
  const compiledWidgets = compileWidgetPromptsForChannel(cfg, {
    channel: 'extra-api',
    statData: ctx.statData,
    sidecarData: ctx.sidecarData,
    latestNarrativeText: ctx.latestNarrativeText || ctx.latestNarrative || '',
    focusedSystemFortune: ctx.focusedSystemFortune || '',
    hostDeps: ctx.hostDeps,
    debugForceUnlock: Boolean(ctx.debugForceUnlock),
  });
  const explicitAddon = typeof ctx.l2WidgetsPromptAddon === 'string' ? ctx.l2WidgetsPromptAddon.trim() : '';
  const l2Addon = compiledWidgets.protocolMergeAddon || explicitAddon;
  const macroMap = buildPromptMacroMap({
    ...ctx,
    l2WidgetsPromptAddon: l2Addon,
  });
  const expandCtx = { ...ctx, l2WidgetsPromptAddon: l2Addon, _macroMap: macroMap };
  const isInUse = !cfg.selectedPresetName || cfg.selectedPresetName === 'in_use';

  const coreSys =
    cfg.entries.find((e) => e.id === CORE_EXTRA_SYSTEM_ENTRY_ID && e.enabled) ||
    DEFAULT_CORE_PROMPT_ENTRIES.find((e) => e.id === CORE_EXTRA_SYSTEM_ENTRY_ID);
  const coreUser =
    cfg.entries.find((e) => e.id === CORE_EXTRA_USER_ENTRY_ID && e.enabled) ||
    DEFAULT_CORE_PROMPT_ENTRIES.find((e) => e.id === CORE_EXTRA_USER_ENTRY_ID);

  let sysText = expandPromptMacros(coreSys.content, expandCtx).trim();
  const userInput = expandPromptMacros(coreUser.content, expandCtx).trim();
  if (
    l2Addon &&
    !sysText.includes(l2Addon) &&
    !sysText.includes('【魔眼二级扩展组件单通道协议（l2Widgets）】') &&
    !userInput.includes(l2Addon)
  ) {
    sysText = `${sysText}\n\n${l2Addon}`;
  }

  const injects = [
    {
      role: 'system',
      content: sysText,
      position: 'in_chat',
      depth: 0,
      should_scan: false,
    },
    ...compiledWidgets.standaloneEntries.map((entry) => ({
      role: entry.role === 'user' ? 'user' : 'system',
      content: entry.content,
      position: 'in_chat',
      depth: entry.depth,
      should_scan: false,
    })),
  ];

  // For named non-in_use preset (or if TavernHelper.generate is absent), assemble clean ordered_prompts via Mode 2 reader
  const fallbackAssembled = assembleExtraModelMessages(
    { ...cfg, mode: 'st-preset-inherit' },
    ctx
  );

  return {
    isInUse,
    presetName: cfg.selectedPresetName || 'in_use',
    generateConfig: {
      user_input: userInput,
      injects,
      max_chat_history: cfg.mode3MaxChatHistory,
      should_stream: false,
    },
    orderedPromptsFallback: fallbackAssembled.messages,
  };
}

const IMMEDIATE_PRESET_SKIP_CATEGORIES = new Set([
  'marker',
  'trailing_prefill',
  'status_tracker',
  'wordcount',
  'style',
]);

function collectImmediateJailbreakPrefixMessages(cfg, ctx = {}, expandCtx = {}) {
  const prefixMessages = [];

  if (cfg.mode === 'st-preset-inherit' || cfg.mode === 'st-preset-native-pipeline') {
    const effectiveWin =
      ctx.win ||
      (ctx.tavernHelper ? { TavernHelper: ctx.tavernHelper } : typeof window !== 'undefined' ? window : undefined);
    const parsedPreset =
      ctx.parsedPreset ||
      readTavernPresetByName(
        cfg.selectedPresetName,
        effectiveWin,
        ctx.stContext,
        cfg.uploadedPreset
      );

    if (parsedPreset && Array.isArray(parsedPreset.entries)) {
      const hasExplicitSelection = Array.isArray(cfg.selectedPresetEntryIds);
      const selectedSet = hasExplicitSelection ? new Set(cfg.selectedPresetEntryIds) : null;
      const total = parsedPreset.entries.length;

      for (let idx = 0; idx < total; idx += 1) {
        const entry = parsedPreset.entries[idx];
        if (!entry || entry.marker || !String(entry.content || '').trim()) continue;
        // Never prepend assistant prefills to floorless immediate JSON settlement requests
        if (String(entry.role || '').trim().toLowerCase() === 'assistant') continue;

        const cls = entry.classification || classifyTavernPresetEntry(entry, idx, total);
        if (IMMEDIATE_PRESET_SKIP_CATEGORIES.has(cls?.category)) continue;

        const shouldUse = hasExplicitSelection
          ? selectedSet.has(entry.identifier)
          : Boolean(entry.defaultSelected || entry.autoSelect || cls?.autoSelect);
        if (!shouldUse) continue;

        const expanded = expandPromptMacros(entry.content, expandCtx).trim();
        if (!expanded) continue;
        prefixMessages.push({
          role: entry.role === 'user' ? 'user' : 'system',
          content: expanded,
        });
      }
    }
    return prefixMessages;
  }

  // builtin-stack: prepend all user-enabled, non-core custom `system` entries (regardless of scope)
  for (const entry of Array.isArray(cfg.entries) ? cfg.entries : []) {
    if (!entry || !entry.enabled) continue;
    if (
      entry.isCore ||
      entry.id === CORE_MAIN_PROTOCOL_ENTRY_ID ||
      entry.id === CORE_EXTRA_SYSTEM_ENTRY_ID ||
      entry.id === CORE_EXTRA_USER_ENTRY_ID
    ) {
      continue;
    }
    if (String(entry.role || '').trim().toLowerCase() !== 'system') continue;

    const expanded = expandPromptMacros(entry.content, expandCtx).trim();
    if (!expanded) continue;
    prefixMessages.push({
      role: 'system',
      content: expanded,
    });
  }
  return prefixMessages;
}

function stripImmediateNarrativeNoise(raw) {
  return String(raw || '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/<thought\b[^>]*>[\s\S]*?<\/thought>/gi, '')
    .replace(/<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun|Daoyuan_MysticEye_Rule)\b[^>]*>[\s\S]*?<\/(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun|Daoyuan_MysticEye_Rule)>/gi, '')
    .replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable>/gi, '')
    .replace(/<StatusPlaceHolderImpl\b[^>]*\/?>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildImmediateRecentNarrativeContext(ctx = {}, fallbackLatestMes = '') {
  const maxChars = 2200;
  const rawList = Array.isArray(ctx.recentMessages)
    ? ctx.recentMessages
    : Array.isArray(ctx.recentChat)
      ? ctx.recentChat
      : Array.isArray(ctx.stContext?.chat)
        ? ctx.stContext.chat
        : null;

  if (rawList && rawList.length > 0) {
    const picked = [];
    for (let i = rawList.length - 1; i >= 0 && picked.length < 2; i -= 1) {
      const m = rawList[i];
      if (!m) continue;
      const rawText =
        typeof m === 'string'
          ? m
          : (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipes[m.swipe_id]) ||
            m.mes ||
            m.content ||
            '';
      const cleaned = stripImmediateNarrativeNoise(rawText);
      if (!cleaned) continue;
      const roleTag = typeof m === 'object' && m.is_user ? '【用户】' : '【剧情】';
      picked.unshift(`${roleTag}${cleaned}`);
    }
    if (picked.length > 0) {
      const joined = picked.join('\n\n');
      return joined.length > maxChars ? joined.slice(-maxChars) : joined;
    }
  }

  const single = stripImmediateNarrativeNoise(
    ctx.latestNarrativeText || ctx.latestNarrative || fallbackLatestMes || ''
  );
  return single.length > maxChars ? single.slice(-maxChars) : single;
}

function cleanPlainStatEntry(rawObj) {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return {};
  const out = {};
  for (const [k, v] of Object.entries(rawObj)) {
    if (!k || k.startsWith('$')) continue;
    const unwrapped = safeVal(v);
    if (unwrapped === undefined || unwrapped === null || unwrapped === '') continue;
    if (typeof unwrapped === 'object' && !Array.isArray(unwrapped)) {
      const nested = cleanPlainStatEntry(unwrapped);
      if (Object.keys(nested).length > 0) out[k] = nested;
    } else {
      out[k] = unwrapped;
    }
  }
  return out;
}

function buildImmediateInSceneCharsSnapshot(statData, sidecarData, recentText = '', targetCharName = '') {
  if (!statData || typeof statData !== 'object') return '';
  const buckets = [
    ['道侣', statData.道侣],
    ['人物', statData.人物],
    ['灵宠', statData.灵宠],
  ];
  const allEntries = [];
  const seen = new Set();
  for (const [category, mapObj] of buckets) {
    if (!mapObj || typeof mapObj !== 'object') continue;
    for (const [name, rawVal] of Object.entries(mapObj)) {
      const cleanName = String(name || '').trim();
      if (!cleanName || cleanName.startsWith('$') || seen.has(cleanName)) continue;
      const val = safeVal(rawVal);
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      seen.add(cleanName);
      allEntries.push({ name: cleanName, category, data: cleanPlainStatEntry(val) });
    }
  }
  if (allEntries.length === 0) return '';

  const sidecarNames = new Set(
    Object.keys(sidecarData?.在场 || {}).filter((n) => n && !n.startsWith('$'))
  );
  const cleanTarget = String(targetCharName || '').trim();
  const narrative = String(recentText || '');

  const inScene = allEntries.filter(
    (item) =>
      (cleanTarget && item.name === cleanTarget) ||
      sidecarNames.has(item.name) ||
      (narrative && narrative.includes(item.name))
  );
  const selected = (inScene.length > 0 ? inScene : allEntries).slice(0, 8);
  const snapshotObj = {};
  for (const item of selected) {
    snapshotObj[item.name] = { 分类: item.category, ...item.data };
  }
  try {
    return JSON.stringify(snapshotObj);
  } catch {
    return '';
  }
}

/**
 * Builds ultra-lightweight messages specifically for floorless `enqueueAction(rec, { immediate: true })`
 * live L2 widget settlement. Compiles ONLY the target `widgetId`'s standalone prompt from `promptManager`
 * (strictly isolating other idle/active plugins) with fixed host routing shell `l2Widgets["<id>"]`,
 * while automatically inheriting active jailbreak/NSFW prefix rules, latest 2 narrative messages (<=2200 chars),
 * and full current-floor `stat_data` snapshots of in-scene characters.
 */
export function buildImmediateL2ActionMessages(ctx = {}) {
  const cfg = normalizePromptManagerConfig(ctx.promptManager || ctx.promptConfig || null);
  const targetWidgetId = String(ctx.widgetId || ctx.targetWidgetId || '').trim();
  const macroMap = buildPromptMacroMap({
    ...ctx,
    l2WidgetsPromptAddon: '',
  });
  const expandCtx = {
    ...ctx,
    l2WidgetsPromptAddon: '',
    _macroMap: macroMap,
  };
  const prefixMessages = collectImmediateJailbreakPrefixMessages(cfg, ctx, expandCtx);

  const compiled = compileWidgetPromptsForChannel(cfg, {
    channel: 'immediate',
    statData: ctx.statData,
    sidecarData: ctx.sidecarData,
    latestNarrativeText: ctx.latestNarrativeText || ctx.latestNarrative || '',
    focusedSystemFortune: ctx.focusedSystemFortune || '',
    hostDeps: ctx.hostDeps,
    debugForceUnlock: Boolean(ctx.debugForceUnlock),
    targetWidgetId,
    forceActivateTarget: true,
    _baseMacroMap: macroMap,
  });

  const explicitAddon = String(ctx.l2WidgetsPromptAddon || '').trim();
  const effectiveAddon = compiled.protocolMergeAddon || explicitAddon;
  const recentText = buildImmediateRecentNarrativeContext(ctx, macroMap['{{latest_mes}}'] || '');
  const statSnap = String(macroMap['{{stat_snapshot}}'] || '');
  const inSceneFullSnap = buildImmediateInSceneCharsSnapshot(
    ctx.statData,
    ctx.sidecarData,
    recentText,
    ctx.targetCharName || ''
  );

  const systemContent = [
    '你是《道渊 5.5》魔眼二级扩展组件即时推演引擎（仅结算扩展交互，绝不续写主线剧情）。',
    '输出要求：你必须仅输出一段严格合法的 `<MysticEyeData>{"l2Widgets":{...}}</MysticEyeData>` 紧凑 JSON（严禁输出解释文字、Markdown 代码块围栏或续写小说正文）。',
    targetWidgetId
      ? `本次即时推演定向结算目标组件键名："${targetWidgetId}"，请务必在 "l2Widgets" 对象下以键名 "${targetWidgetId}" 返回完整结算载荷（即 {"l2Widgets":{"${targetWidgetId}":{...}}}）。`
      : '请依据下方待结算动作缓冲，在 "l2Widgets" 对象下返回对应组件 ID 的完整结算载荷。',
    effectiveAddon,
  ]
    .filter(Boolean)
    .join('\n\n');

  const userContent = [
    statSnap ? `【主角与世界简况】\n${statSnap}` : '',
    inSceneFullSnap ? `【当层在场人物最新完整变量快照】\n${inSceneFullSnap}` : '',
    recentText ? `【最近剧情语境参考（近2条）】\n${recentText}` : '',
    targetWidgetId
      ? `请立即完成组件 "${targetWidgetId}" 的实时结算回包，仅输出 \`<MysticEyeData>{"l2Widgets":{"${targetWidgetId}":{...}}}</MysticEyeData>\`：`
      : '请立即依据待结算动作缓冲完成本次扩展组件实时回包，仅输出 `<MysticEyeData>{"l2Widgets":{...}}</MysticEyeData>`：',
  ]
    .filter(Boolean)
    .join('\n\n');

  return [
    ...prefixMessages,
    { role: 'system', content: systemContent },
    { role: 'user', content: userContent },
  ];
}

/**
 * Builds the list of transient main-chat prompt injections for `CHAT_COMPLETION_PROMPT_READY`.
 * Automatically suppresses the core `<MysticEyeData>` main-chat protocol entry (and `protocol_merge`
 * widget blocks) when `extraApi.enabled === true`, while still injecting user-added custom main-chat
 * entries AND any `standalone_depth` plugin prompts whose `scope` includes `'chat'` or `'both'`.
 */
export function buildMainChatTransientInjections(rawPromptCfg, extraApiEnabled = false, ctx = {}) {
  let effectivePromptCfg = rawPromptCfg;
  let effectiveExtraEnabled = extraApiEnabled;
  let effectiveCtx = ctx;
  if (
    rawPromptCfg &&
    typeof rawPromptCfg === 'object' &&
    (rawPromptCfg.promptManager !== undefined || rawPromptCfg.statData !== undefined) &&
    arguments.length === 1
  ) {
    effectivePromptCfg = rawPromptCfg.promptManager || rawPromptCfg.promptConfig || {};
    effectiveExtraEnabled = Boolean(rawPromptCfg.extraApiEnabled);
    effectiveCtx = rawPromptCfg;
  }

  const cfg = normalizePromptManagerConfig(effectivePromptCfg);
  const suppressCore =
    Boolean(effectiveExtraEnabled) && cfg.autoSuppressMainProtocolWhenExtraEnabled !== false;

  const compiledWidgets = compileWidgetPromptsForChannel(cfg, {
    channel: 'main-chat',
    statData: effectiveCtx.statData,
    sidecarData: effectiveCtx.sidecarData,
    latestNarrativeText: effectiveCtx.latestNarrativeText || effectiveCtx.latestNarrative || '',
    focusedSystemFortune: effectiveCtx.focusedSystemFortune || '',
    hostDeps: effectiveCtx.hostDeps,
    debugForceUnlock: Boolean(effectiveCtx.debugForceUnlock),
  });

  const explicitAddon =
    typeof effectiveCtx.l2WidgetsPromptAddon === 'string'
      ? effectiveCtx.l2WidgetsPromptAddon.trim()
      : '';
  const effectiveProtocolMergeAddon = suppressCore
    ? ''
    : compiledWidgets.protocolMergeAddon || explicitAddon;

  const macroMap = buildPromptMacroMap({
    ...effectiveCtx,
    l2WidgetsPromptAddon: effectiveProtocolMergeAddon,
  });
  const expandCtx = {
    ...effectiveCtx,
    l2WidgetsPromptAddon: effectiveProtocolMergeAddon,
    _macroMap: macroMap,
  };

  const out = [];
  for (const entry of cfg.entries) {
    if (!entry.enabled) continue;
    if (entry.scope !== 'chat' && entry.scope !== 'both') continue;
    if (suppressCore && entry.id === CORE_MAIN_PROTOCOL_ENTRY_ID) continue;

    const expanded = expandPromptMacros(entry.content, expandCtx).trim();
    if (!expanded) continue;
    out.push({
      id: entry.id,
      name: entry.name,
      role: entry.role,
      position: entry.position,
      depth: entry.depth,
      content: expanded,
    });
  }

  for (const wEntry of compiledWidgets.standaloneEntries) {
    out.push({
      id: wEntry.id,
      widgetId: wEntry.widgetId,
      name: wEntry.name,
      role: wEntry.role,
      position: 'in_chat',
      depth: wEntry.depth,
      content: wEntry.content,
    });
  }

  // Original-card monotonic difficulty override (`scope: 'chat'`, `depth: 1`):
  // strictly active under BOTH `main-chat` AND `extra-api` output modes, never suppressed by `extraApiEnabled`.
  const diffEntry = effectiveCtx?.difficultyPromptEntry;
  if (diffEntry && typeof diffEntry === 'object' && String(diffEntry.content || '').trim()) {
    out.push({
      id: String(diffEntry.id || 'dyq-fate-difficulty-override'),
      name: String(diffEntry.name || '天道难度覆写'),
      role: diffEntry.role || 'system',
      position: diffEntry.position || 'in_chat',
      depth: Number.isFinite(Number(diffEntry.depth)) ? Number(diffEntry.depth) : 1,
      content: String(diffEntry.content).trim(),
    });
  }

  return out;
}

/**
 * Rough token estimator (CJK ~0.72 tok/char, ASCII/symbols ~0.28 tok/char).
 */
export function estimatePromptTokens(text) {
  const s = String(text || '');
  if (!s) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code >= 0x4e00 && code <= 0x9fff) cjk += 1;
    else other += 1;
  }
  return Math.max(1, Math.ceil(cjk * 0.72 + other * 0.28));
}

/**
 * Extracts classified, UI-ready preset entry rows from any raw or wrapped SillyTavern preset object.
 * Used by both HUD Mode-2 checklist and the clone-import picker.
 */
export function extractPresetEntries(rawInput) {
  if (!rawInput || typeof rawInput !== 'object') return [];
  const unwrapped =
    rawInput.preset && typeof rawInput.preset === 'object'
      ? rawInput.preset
      : rawInput.raw && typeof rawInput.raw === 'object'
        ? rawInput.raw
        : rawInput;
  const parsed =
    Array.isArray(unwrapped.entries) && unwrapped.entries.length > 0 && unwrapped.entries[0]?.identifier
      ? unwrapped
      : parseTavernPresetObject(unwrapped, unwrapped.name || '当前预设');
  const rows = Array.isArray(parsed?.entries) ? parsed.entries : [];
  return rows
    .filter((item) => item && (item.content || '').trim().length > 0 && !item.marker)
    .map((item, idx) => {
      const cls = item.classification || classifyTavernPresetEntry(item, idx, rows.length);
      const recommended = Boolean(
        item.autoSelect !== undefined
          ? item.autoSelect
          : cls.autoSelect !== undefined
            ? cls.autoSelect
            : item.defaultSelected
      );
      return {
        identifier: item.identifier,
        name: item.name || item.identifier,
        role: item.role || 'system',
        content: item.content || '',
        recommended,
        skipReason: recommended ? '' : cls.reason || item.reason || '',
      };
    });
}

/**
 * Convenience aliases keeping external callers & tests uniform.
 */
export function deletePromptEntry(rawCfg, entryId) {
  const res = deletePromptEntrySafe(rawCfg, entryId);
  return res.config;
}

export function renderPromptMacros(template, ctx = {}) {
  return expandPromptMacros(template, ctx);
}

export function assembleExtraModelPromptMessages(opts = {}) {
  const rawCfg = opts.promptConfig || opts.promptManager || opts;
  const ctx = {
    statData: opts.statData,
    sidecarData: opts.sidecarData,
    latestNarrativeText: opts.latestNarrativeText || opts.latestNarrative || '',
    focusedSystemFortune: opts.focusedSystemFortune || '',
    l2WidgetsPromptAddon: opts.l2WidgetsPromptAddon || '',
    parsedPreset: opts.presetObj ? parseTavernPresetObject(opts.presetObj, opts.presetObj.name) : opts.parsedPreset,
  };
  return assembleExtraModelMessages(rawCfg, ctx);
}

export function cloneTavernPresetIntoCustomEntries(presetObj, opts = {}) {
  const parsed = parseTavernPresetObject(presetObj, presetObj?.name || '预设');
  const selectedIds = Array.isArray(opts?.selectedIdentifiers)
    ? opts.selectedIdentifiers
    : (parsed.entries || []).filter((e) => e.autoSelect || e.defaultSelected).map((e) => e.identifier);
  return clonePresetEntriesToBuiltinStack(parsed, selectedIds, []);
}

/**
 * Builds a complete live payload preview for `👁 预览实发报文` across all modes, targets, and all 4 providers.
 * Accepts BOTH `(rawPromptCfg, extraApiCfg, ctx)` AND single-object `({ promptManager, provider, target, ... })`.
 */
export function buildLivePayloadPreview(arg1, arg2 = {}, arg3 = {}) {
  let rawPromptCfg = arg1;
  let extraApiCfg = arg2;
  let ctx = arg3;
  let target = 'extra-api';
  let previewWidgetId = '';

  if (
    arg1 &&
    typeof arg1 === 'object' &&
    (arg1.promptManager !== undefined ||
      arg1.promptConfig !== undefined ||
      arg1.target !== undefined ||
      arg1.presetObj !== undefined ||
      arg1.widgetId !== undefined)
  ) {
    rawPromptCfg = arg1.promptManager || arg1.promptConfig || {};
    extraApiCfg = {
      provider: arg1.provider || 'st-native',
      enabled: Boolean(arg1.extraApiEnabled),
    };
    target = arg1.target || 'extra-api';
    previewWidgetId = String(arg1.widgetId || '').trim();
    const parsedPreset = arg1.presetObj
      ? parseTavernPresetObject(arg1.presetObj, arg1.presetObj.name)
      : arg1.parsedPreset || null;
    ctx = {
      statData: arg1.statData,
      sidecarData: arg1.sidecarData,
      latestNarrativeText: arg1.latestNarrativeText || arg1.latestNarrative || '',
      focusedSystemFortune: arg1.focusedSystemFortune || '',
      l2WidgetsPromptAddon: arg1.l2WidgetsPromptAddon || '',
      hostDeps: arg1.hostDeps,
      debugForceUnlock: Boolean(arg1.debugForceUnlock),
      parsedPreset,
      win: arg1.win || (arg1.tavernHelper ? { TavernHelper: arg1.tavernHelper } : undefined),
      stContext: arg1.stContext,
    };
  }

  const cfg = normalizePromptManagerConfig(rawPromptCfg);
  const provider = String(extraApiCfg?.provider || 'st-native').trim() || 'st-native';

  // Dedicated per-plugin live preview (works headlessly even if widget tab was never opened!)
  if (previewWidgetId) {
    const channel =
      target === 'main-chat' ? 'main-chat' : target === 'immediate' ? 'immediate' : 'extra-api';
    const natural = compileWidgetPromptsForChannel(cfg, {
      channel,
      statData: ctx.statData,
      sidecarData: ctx.sidecarData,
      latestNarrativeText: ctx.latestNarrativeText || '',
      focusedSystemFortune: ctx.focusedSystemFortune || '',
      hostDeps: ctx.hostDeps,
      debugForceUnlock: Boolean(ctx.debugForceUnlock),
      targetWidgetId: previewWidgetId,
      forceActivateTarget: channel === 'immediate',
    });
    const naturalItem = natural.compiledWidgets.find((x) => x.widgetId === previewWidgetId) || null;
    let simulated = null;
    if (!naturalItem || !naturalItem.active) {
      simulated = compileWidgetPromptsForChannel(cfg, {
        channel,
        statData: ctx.statData,
        sidecarData: ctx.sidecarData,
        latestNarrativeText: ctx.latestNarrativeText || '',
        focusedSystemFortune: ctx.focusedSystemFortune || '',
        hostDeps: ctx.hostDeps,
        debugForceUnlock: true,
        targetWidgetId: previewWidgetId,
        forceActivateTarget: true,
      });
    }
    const activeCompile = naturalItem?.active ? natural : simulated || natural;
    const activeItem = activeCompile.compiledWidgets.find((x) => x.widgetId === previewWidgetId) || null;
    const payloadObj =
      channel === 'immediate'
        ? {
            channel: 'immediate (免推楼层即时请求 · 定向单插件)',
            widgetId: previewWidgetId,
            liveStatus: naturalItem?.active ? '当前即刻触发' : naturalItem?.reason || '按需触发',
            messages: buildImmediateL2ActionMessages({
              ...ctx,
              promptManager: cfg,
              widgetId: previewWidgetId,
            }),
          }
        : {
            channel: channel === 'main-chat' ? 'main-chat (主对话瞬态注入)' : 'extra-api (独立解析接口)',
            widgetId: previewWidgetId,
            liveStatus: naturalItem?.active
              ? `实发激活（${naturalItem.reason}）`
              : `当前闲置零 Token（${naturalItem?.reason || '未满足触发条件'}）· 下方为模拟激活展开结果`,
            injectMode: activeItem?.injectMode || 'protocol_merge',
            scope: activeItem?.scope || 'both',
            role: activeItem?.role || 'system',
            depth: activeItem?.depth ?? 1,
            compiledOutput:
              activeItem?.compiledText ||
              activeCompile.protocolMergeAddon ||
              activeCompile.standaloneEntries.find((e) => e.widgetId === previewWidgetId)?.content ||
              '（当前模板为空）',
          };
    const text = JSON.stringify(payloadObj, null, 2);
    const est = naturalItem?.active ? estimatePromptTokens(activeItem?.compiledText || text) : 0;
    const simEst = estimatePromptTokens(activeItem?.compiledText || text);
    return {
      mode: cfg.mode,
      provider,
      target: channel,
      widgetId: previewWidgetId,
      isIdleZeroToken: !naturalItem?.active && channel !== 'immediate',
      charCount: text.length,
      estimatedTokens: channel === 'immediate' ? estimatePromptTokens(text) : est,
      simulatedTokens: simEst,
      estTokens: channel === 'immediate' ? estimatePromptTokens(text) : est,
      endedWithModelTurn: false,
      summary: `${previewWidgetId} · ${channel === 'immediate' ? '即时请求' : channel === 'main-chat' ? '主对话' : '独立解析'}${!naturalItem?.active && channel !== 'immediate' ? '（当前闲置 0 Token · 模拟展开）' : '（实发激活）'}`,
      previewText: text,
      formattedText: text,
      payload: payloadObj,
    };
  }

  if (target === 'immediate') {
    const immMsgs = buildImmediateL2ActionMessages({
      ...ctx,
      promptManager: cfg,
    });
    const payloadObj = {
      channel: 'immediate (免推楼层即时请求)',
      messages: immMsgs,
    };
    const text = JSON.stringify(payloadObj, null, 2);
    const est = estimatePromptTokens(text);
    return {
      mode: cfg.mode,
      provider,
      target: 'immediate',
      charCount: text.length,
      estimatedTokens: est,
      estTokens: est,
      endedWithModelTurn: false,
      summary: `免推楼层即时请求 · ${immMsgs.length} 条消息`,
      previewText: text,
      formattedText: text,
      payload: payloadObj,
    };
  }

  if (target === 'main-chat') {
    const injections = buildMainChatTransientInjections(
      cfg,
      Boolean(extraApiCfg?.enabled),
      ctx
    );
    const payloadObj = {
      hook: 'CHAT_COMPLETION_PROMPT_READY (瞬态主对话 @D 注入，零持久化污染)',
      extraApiEnabled: Boolean(extraApiCfg?.enabled),
      coreMainProtocolSuppressed:
        Boolean(extraApiCfg?.enabled) && cfg.autoSuppressMainProtocolWhenExtraEnabled !== false,
      injectedCount: injections.length,
      injections,
    };
    const text = JSON.stringify(payloadObj, null, 2);
    const est = estimatePromptTokens(text);
    return {
      mode: cfg.mode,
      provider,
      target: 'main-chat',
      charCount: text.length,
      estimatedTokens: est,
      estTokens: est,
      endedWithModelTurn: false,
      summary: `主对话瞬态注入 · ${injections.length} 条${payloadObj.coreMainProtocolSuppressed ? '（核心协议已自动抑制）' : ''}`,
      previewText: text,
      formattedText: text,
      payload: payloadObj,
    };
  }

  if (cfg.mode === 'st-preset-native-pipeline' && provider === 'st-native') {
    const m3 = buildMode3NativeGeneratePayload(cfg, ctx);
    const payloadObj = m3.isInUse
      ? {
          api: 'TavernHelper.generate (in_use 原生预设管线)',
          config: m3.generateConfig,
        }
      : {
          api: `TavernHelper.generateRaw (定向读取预设「${m3.presetName}」，绝不篡改主对话当前预设)`,
          ordered_prompts: m3.orderedPromptsFallback,
        };
    const text = JSON.stringify(payloadObj, null, 2);
    const est = estimatePromptTokens(text);
    return {
      mode: cfg.mode,
      provider,
      target: 'extra-api',
      charCount: text.length,
      estimatedTokens: est,
      estTokens: est,
      endedWithModelTurn: false,
      summary: m3.isInUse
        ? `模式 3 · 酒馆当前预设原生管线 (max_chat_history=${m3.generateConfig.max_chat_history})`
        : `模式 3 · 定向预设「${m3.presetName}」安全隔离管线`,
      previewText: text,
      formattedText: text,
      payload: payloadObj,
    };
  }

  const assembled = assembleExtraModelMessages(cfg, ctx);
  if (provider === 'vertex' || provider === 'gemini') {
    const normalized = normalizeMessagesForGeminiOrVertex(assembled.messages);
    const payloadObj = {
      protocol: provider === 'vertex' ? 'Vertex AI Native generateContent' : 'Gemini REST generateContent',
      mode: assembled.mode,
      presetName: assembled.presetName || undefined,
      inheritedCount: assembled.inheritedCount,
      endedWithModelTurn: normalized.endedWithModelTurn,
      systemInstruction: normalized.systemInstruction,
      contents: normalized.contents,
      generationConfig: {
        temperature: assembled.temperature,
        ...(assembled.topP !== null ? { topP: assembled.topP } : {}),
      },
    };
    const text = JSON.stringify(payloadObj, null, 2);
    const est = estimatePromptTokens(text);
    return {
      mode: assembled.mode,
      provider,
      target: 'extra-api',
      charCount: text.length,
      estimatedTokens: est,
      estTokens: est,
      endedWithModelTurn: normalized.endedWithModelTurn,
      summary: `${provider === 'vertex' ? 'Vertex AI 原生' : 'Gemini 原生'} · ${assembled.mode} · ${normalized.contents.length} 轮次 · 末尾角色: ${normalized.contents[normalized.contents.length - 1]?.role || 'user'}`,
      previewText: text,
      formattedText: text,
      payload: payloadObj,
    };
  }

  const payloadObj = {
    protocol: provider === 'openai' ? 'OpenAI /v1/chat/completions' : 'TavernHelper.generateRaw (ordered_prompts)',
    mode: assembled.mode,
    presetName: assembled.presetName || undefined,
    inheritedCount: assembled.inheritedCount,
    temperature: assembled.temperature,
    ...(assembled.topP !== null ? { top_p: assembled.topP } : {}),
    messages: assembled.messages,
  };
  const text = JSON.stringify(payloadObj, null, 2);
  const est = estimatePromptTokens(text);
  const lastRole = assembled.messages[assembled.messages.length - 1]?.role || 'user';
  return {
    mode: assembled.mode,
    provider,
    target: 'extra-api',
    charCount: text.length,
    estimatedTokens: est,
    estTokens: est,
    endedWithModelTurn: lastRole === 'assistant' || lastRole === 'model',
    summary: `${provider} · ${assembled.mode} · ${assembled.messages.length} 条目 · 末尾角色: ${lastRole}`,
    previewText: text,
    formattedText: text,
    payload: payloadObj,
  };
}
