/**
 * S0 / S1 / S2 Three-Tier On-Demand Micro-Protocol Engine for 《道渊 5.5》 v1.3.0.
 *
 * - S0: Pure `stat_data` real numeric & prose mapping with VWD tuple `safeVal` & `$meta` stripping.
 * - S1: 100% backward-compatible `<MysticEyeData>` sidecar keys (`在场`, `气运补全`),
 *       plus loose JSON repair, Swipe-level caching, and 60-floor history lookback.
 * - S2: Optional top-level `"ext_panels": {}` inside `<MysticEyeData>` strictly for dynamic-list
 *       fortunes (simulator/chat/stream/auction/pawn), capped at MAX 3 focused slots per turn.
 * - Scope Isolation: Switching to any non-《道渊》character card immediately clears `setExtensionPrompt` to `""`,
 *   and transient `evData.chat` stripping runs ONLY when `isDaoyuanCardActive()` is strictly true
 *   without ever mutating `context.chat[i].mes`.
 */

import { EXT_PROMPT_ID } from './legacyMigration.js';
import {
  FORTUNE_UI_REGISTRY,
  isQiyunItemSuppressed,
  isTrueTierFortune,
  resolveFortuneVisionDomains,
  resolveUserSystemSpec,
} from '../modules/fortuneUiRegistry.js';
import { listL2Widgets, resolveSupersededFortuneSets } from '../modules/l2WidgetRegistry.js';

export const MAX_S2_EXT_PANEL_SLOTS = 3;

export const LOCKED_S1_INSIGHT_KEYS = [
  '性别',
  '模式',
  '唤醒',
  '状态简评',
  '印记',
  '隐藏执念',
  '弱点识破',
  '弱点看破',
  '破防建议',
  '剧本剧透',
  '灵根鉴识',
  '系统任务',
  '法则支配',
  '天机洞察',
];

const SIDE_TAG_BLOCK_RE = /<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)\b[^>]*>[\s\S]*?<\/(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)>/gi;
const SIDE_TAG_UNCLOSED_RE = /<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)\b[^>]*>[\s\S]*$/gi;
const SIDE_TAG_OPEN_RE = /<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)\b/i;

// Plain list keys that must NEVER be mistaken for MVU VWD `[value, description]` 2-element tuples
export const NON_VWD_ARRAY_KEYS = new Set([
  '$器灵台词',
  '弱点识破',
  '天机洞察',
  '破防建议',
  '剧本剧透',
  '灵根鉴识',
  '弱点',
  'tags',
  'entries',
  'categories',
]);

/**
 * Unwraps VWD `[value, description]` tuples cleanly (including plain-object VWD tuples `[obj, desc]`)
 * while leaving regular arrays and protected list keys (`NON_VWD_ARRAY_KEYS`) intact.
 * @param {any} val
 * @param {string} [keyName]
 */
export function safeVal(val, keyName = '') {
  if (keyName && NON_VWD_ARRAY_KEYS.has(keyName)) {
    return val;
  }
  if (Array.isArray(val) && val.length === 2 && typeof val[1] === 'string') {
    const v0 = val[0];
    if (
      typeof v0 === 'number' ||
      typeof v0 === 'string' ||
      typeof v0 === 'boolean' ||
      (v0 !== null && typeof v0 === 'object' && !Array.isArray(v0))
    ) {
      return v0;
    }
  }
  return val;
}

/**
 * Strips MVU internal meta keys (`$meta`, `$internal`, `$__META_EXTENSIBLE__$`, etc.) recursively,
 * while preserving `stat_data.$器灵台词` at the root and respecting `NON_VWD_ARRAY_KEYS`.
 * @param {any} input
 * @param {boolean} [isRoot]
 * @param {string} [keyName]
 */
export function omitMetaKeys(input, isRoot = false, keyName = '') {
  const unwrapped = safeVal(input, keyName);
  if (unwrapped === null || unwrapped === undefined || typeof unwrapped !== 'object') {
    return unwrapped;
  }
  if (Array.isArray(unwrapped)) {
    return unwrapped.map((item) => omitMetaKeys(item, false, ''));
  }
  const out = {};
  for (const [k, v] of Object.entries(unwrapped)) {
    if (!k) continue;
    if (k === '$meta' || k === '$internal' || k === '$__META_EXTENSIBLE__$' || k === '$schema') {
      continue;
    }
    if (k.startsWith('$') && !(isRoot && k === '$器灵台词')) {
      continue;
    }
    out[k] = omitMetaKeys(v, false, k);
  }
  return out;
}

/**
 * Normalizes a cloned `stat_data` object by stripping reactive Proxies, MVU meta keys, and VWD tuples.
 * @param {any} rawStat
 */
export function normalizeStatDataTree(rawStat) {
  if (!rawStat || typeof rawStat !== 'object') return null;
  let plain = rawStat;
  try {
    plain = JSON.parse(JSON.stringify(rawStat));
  } catch {
    plain = rawStat;
  }
  return omitMetaKeys(plain, true);
}

/**
 * Strict scope check: activates ONLY when the current session belongs to 《道渊》
 * (by card name, worldbook name, TavernHelper scripts tuple/object, or valid `stat_data.主角` schema).
 * @param {any} stContext
 * @param {any} statData
 * @returns {boolean}
 */
export function isDaoyuanCardActive(stContext, statData) {
  const charId = stContext?.characterId;
  const charObj =
    charId !== undefined && charId !== null && Array.isArray(stContext?.characters)
      ? stContext.characters[charId]
      : null;

  const cardName = String(charObj?.name || stContext?.name2 || '').trim();
  if (/道渊|daoyuan/i.test(cardName)) {
    return true;
  }

  // Check worldbook / character_book names
  const worldName = String(
    charObj?.data?.extensions?.world ||
      charObj?.data?.character_book?.name ||
      ''
  ).trim();
  if (/道渊|daoyuan/i.test(worldName)) {
    return true;
  }

  // Check TavernHelper scripts in BOTH object `{ scripts: [...] }` and tuple `[['scripts', [...]]]` formats
  const thExt = charObj?.data?.extensions?.tavern_helper;
  let scriptsArr = [];
  if (Array.isArray(thExt)) {
    const scriptsTuple = thExt.find((item) => Array.isArray(item) && item[0] === 'scripts' && Array.isArray(item[1]));
    scriptsArr = scriptsTuple ? scriptsTuple[1] : thExt;
  } else if (Array.isArray(thExt?.scripts)) {
    scriptsArr = thExt.scripts;
  }
  if (
    scriptsArr.some((s) =>
      /道渊|MagVarUpdate@daoyuan/i.test(`${s?.name || ''} ${s?.content || ''}`)
    )
  ) {
    return true;
  }

  // Fallback check on valid `stat_data.主角` cultivation structure
  const hero = statData?.主角;
  if (
    hero &&
    typeof hero === 'object' &&
    ('境界' in hero || '灵根' in hero) &&
    hero.气运 &&
    typeof hero.气运 === 'object'
  ) {
    return true;
  }

  return false;
}

/**
 * Detects whether a generation request is a secondary MVU extra-model / quiet / phone analysis call
 * during which our Stage-1 prompt must stay silent.
 * @param {any} evData
 * @param {any} mvuGlobal
 * @param {boolean} mvuUpdateLock
 * @returns {boolean}
 */
export function isExtraModelAnalysisCall(evData, mvuGlobal, mvuUpdateLock = false) {
  if (mvuUpdateLock) return true;
  try {
    if (typeof mvuGlobal?.isDuringExtraAnalysis === 'function' && mvuGlobal.isDuringExtraAnalysis()) {
      return true;
    }
  } catch {
    // ignore
  }
  if (!evData || typeof evData !== 'object') return false;
  if (evData.type === 'quiet' || evData.quiet_prompt || evData.isQuiet) return true;

  const reqType = String(evData.type || evData.requestType || '').toLowerCase();
  if (reqType && !['normal', 'continue', 'regenerate', 'swipe', 'impersonate'].includes(reqType)) {
    return true;
  }

  const chatArr = Array.isArray(evData.chat) ? evData.chat : [];
  if (chatArr.length === 0) return false;

  const extractMsgText = (m) => {
    if (!m) return '';
    if (typeof m.content === 'string') return m.content;
    if (Array.isArray(m.content)) {
      return m.content.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('\n');
    }
    return '';
  };

  const allText = chatArr.map(extractMsgText).join('\n');
  const sysBlob = chatArr
    .filter((m) => m && m.role === 'system')
    .map(extractMsgText)
    .join('\n');
  const nonSysCount = chatArr.filter((m) => m && m.role !== 'system').length;

  if (/增量校正|道渊小手机|Mandatory per-category checklist/.test(sysBlob) && nonSysCount <= 2) {
    return true;
  }
  if (
    allText.includes('<status_current_variables>') &&
    allText.includes('<UpdateVariable>') &&
    chatArr.length <= 4
  ) {
    return true;
  }
  return false;
}

/**
 * Pure S0 helper: parses integer DC from strings like `化神后期（DC:103）`.
 */
export function parseRealDcNumber(realmStr) {
  const m = String(safeVal(realmStr) ?? '').match(/DC\s*[:：]?\s*([+-]?\d+)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

/**
 * Pure S0 helper: parses bounded 0~100 real numeric values from `stat_data`.
 */
export function parseRealBoundedPct(raw) {
  const unwrapped = safeVal(raw);
  if (unwrapped === null || unwrapped === undefined) return null;
  if (typeof unwrapped === 'number') {
    if (!Number.isFinite(unwrapped)) return null;
    return Math.max(0, Math.min(100, Math.round(unwrapped)));
  }
  if (typeof unwrapped === 'string') {
    const s = unwrapped.trim();
    if (!s) return null;
    const frac = s.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/);
    if (frac) {
      const num = Number(frac[1]);
      const den = Number(frac[2]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return null;
      return Math.max(0, Math.min(100, Math.round((num / den) * 100)));
    }
    const plain = s.match(/^([+-]?\d+(?:\.\d+)?)\s*%?$/);
    if (plain) {
      const val = Number(plain[1]);
      if (!Number.isFinite(val)) return null;
      return Math.max(0, Math.min(100, Math.round(val)));
    }
  }
  return null;
}

const CROSS_REALM_DELTA_RE = /(?:无视|越|跨)?\s*Δ?DC\s*[≤<=]+\s*(\d+)/i;

/**
 * Canonical non-combat preset dictionary for《道渊 5.5》(750 pure catalog).
 * Strictly ZERO individual `±DC` fields; combat effective DC is computed exclusively by
 * `computeHeavenlyDaoEffectiveDc()` per《修仙战斗系统·天道判定规则》.
 * `ignoreSuppression` / `crossDelta` govern HUD ocular viewing visibility ONLY.
 */
export const CANONICAL_FORTUNE_BONUS_PRESETS = {
  '真·天命反派': { mult: 3, cultPct: 40, ignoreSuppression: true },
  '真·天命大反派': { mult: 10, cultPct: 60, ignoreSuppression: true },
  '真·深蓝加点': { mult: 5, cultPct: 120, ignoreSuppression: true },
  '真·功法简化系统': { mult: 4, cultPct: 150, ignoreSuppression: true },
  '真·挂机修仙': { mult: 100, cultPct: 200, ignoreSuppression: true },
  '真·人生模拟器': { mult: 3, cultPct: 80, ignoreSuppression: true },
  '真·每日签到系统': { mult: 3, cultPct: 70, ignoreSuppression: true },
  '真·授徒十倍返还': { mult: 10, cultPct: 100, ignoreSuppression: true },
  '真·神级选择系统': { mult: 4, cultPct: 80, ignoreSuppression: true },
  '真·诸天聊天群': { mult: 4, cultPct: 90, ignoreSuppression: true },
  '真·好感度显示': { mult: 1.6, cultPct: 25, ignoreSuppression: true },
  '真·重瞳者': { mult: 2.5, cultPct: 40, ignoreSuppression: true },
  '真·人生剧本': { mult: 2, cultPct: 30, ignoreSuppression: true },
  '真·吞噬进化': { mult: 5, cultPct: 110, ignoreSuppression: true },
  '真·荒古圣体': { mult: 3.5, cultPct: 80, ignoreSuppression: true },
  '真·苍天霸体': { mult: 3, cultPct: 75, ignoreSuppression: true },
  '真·混沌体': { mult: 3.5, cultPct: 90, ignoreSuppression: true },
  '真·先天道胎': { mult: 3, cultPct: 100, ignoreSuppression: true },
  '真·至尊骨': { mult: 3, cultPct: 65, ignoreSuppression: true },
  '真·伴生帝兵': { mult: 3, cultPct: 45, ignoreSuppression: true },
  '真·佛怒火莲': { mult: 3, cultPct: 50, ignoreSuppression: true },
  '真·读心术': { mult: 2, cultPct: 25, ignoreSuppression: true },
  '阴阳眼': { mult: 1.5, cultPct: 15, crossDelta: 20 },
  '重瞳者': { mult: 1.8, cultPct: 25, crossDelta: 20 },
  '鉴女无数': { mult: 1.6, cultPct: 20, crossDelta: 15 },
  '深蓝加点': { mult: 2, cultPct: 60, crossDelta: 15 },
  '功法简化系统': { mult: 2, cultPct: 80, crossDelta: 10 },
  '挂机修仙': { mult: 3, cultPct: 100, crossDelta: 10 },
  '人生模拟器': { mult: 2, cultPct: 45, crossDelta: 15 },
  '每日签到系统': { mult: 2, cultPct: 40, crossDelta: 10 },
  '授徒十倍返还': { mult: 10, cultPct: 50, crossDelta: 15 },
  '神级选择系统': { mult: 2, cultPct: 40, crossDelta: 15 },
  '好感度显示': { mult: 1.25, cultPct: 10, crossDelta: 10 },
  '弱点识破': { mult: 2.5, cultPct: 10, crossDelta: 15 },
  '弱点看破': { mult: 1.5, cultPct: 15, crossDelta: 20 },
  '读心术': { mult: 1.5, cultPct: 10, crossDelta: 20 },
  '媚骨天成': { mult: 1.8, cultPct: 40, crossDelta: 15 },
  '阳精灌顶': { mult: 1.75, cultPct: 50, crossDelta: 15 },
  '采阴补阳': { mult: 2, cultPct: 60, crossDelta: 15 },
  '极品炉鼎': { mult: 2.5, cultPct: 60, crossDelta: 10 },
  '肉体遥控器': { mult: 1.6, cultPct: 10, crossDelta: 15 },
  '身体权限': { mult: 1.6, cultPct: 10, crossDelta: 15 },
  '催眠手机': { mult: 1.6, cultPct: 10, crossDelta: 15 },
  '荒古圣体': { mult: 2.5, cultPct: 50, crossDelta: 20 },
  '苍天霸体': { mult: 2.2, cultPct: 45, crossDelta: 20 },
  '混沌体': { mult: 2.5, cultPct: 65, crossDelta: 20 },
};

/**
 * Normalizes `stat_data.主角.气运` entries (handling VWD tuples, plain strings, legacy `状态` aliases,
 * sidecar `气运补全`, and registry/preset fallback text) and computes single-source `isTrueTier` & `isActivatable`.
 */
export function normalizeHeroQiyunList(qiyunMap, sidecarData = null) {
  if (!qiyunMap || typeof qiyunMap !== 'object') return [];
  const sideComp =
    sidecarData?.气运补全 && typeof sidecarData.气运补全 === 'object' ? sidecarData.气运补全 : {};
  const out = [];

  for (const [rawName, rawVal] of Object.entries(qiyunMap)) {
    const name = String(rawName || '').trim();
    if (!name || name.startsWith('$') || rawVal === null || rawVal === undefined) continue;
    const unwrapped = safeVal(rawVal);
    let objVal = null;
    let rawEff = '';
    if (typeof unwrapped === 'string') {
      rawEff = unwrapped.trim();
      objVal = { 类型: '被动', 效果: rawEff, 使用状态: '常驻', 压制状态: '正常' };
    } else if (unwrapped && typeof unwrapped === 'object') {
      objVal = unwrapped;
      rawEff = String(safeVal(unwrapped.效果) ?? safeVal(unwrapped.描述) ?? '').trim();
    } else {
      continue;
    }

    const type = String(safeVal(objVal.类型) || '被动').trim();
    const useSt = String(safeVal(objVal.使用状态) || safeVal(objVal.状态) || '常驻').trim();
    const supSt = String(safeVal(objVal.压制状态) || '正常').trim();
    const sideEff = String(safeVal(sideComp[name]) || '').trim();
    const reg = FORTUNE_UI_REGISTRY[name] || FORTUNE_UI_REGISTRY[name.replace(/^真[·・]/, '')] || null;
    const effect = rawEff || sideEff || String(reg?.subtitle || '').trim();
    const restricted = isQiyunItemSuppressed({ 使用状态: useSt, 压制状态: supSt });
    const isTrueTier = isTrueTierFortune(name, type, effect);
    const isActivatable = Boolean(
      /主动|催动|发动|施展|开启|切换|可激活/.test(`${type} ${useSt} ${effect}`) ||
        (type && !/^(?:常驻|被动)$/.test(type))
    );

    out.push({
      name,
      type,
      useSt,
      supSt,
      effect,
      restricted,
      isTrueTier,
      isActivatable,
      rawObj: objVal,
    });
  }
  return out;
}

function hasUnboundedIgnoreSuppression(effectText, isTrue = false) {
  if (isTrue) return true;
  const text = String(effectText || '');
  if (!text) return false;
  const withoutBounded = text.replace(
    /(?:无视|越|跨|免疫)?\s*Δ?DC\s*[≤<=]+\s*\d+[^。；;，,]{0,12}?(?:压制|差|差距|屏蔽|壁垒|门槛|限制|桎梏)?/gi,
    ''
  );
  return /无视(?:一切|任何|所有|全部)?\s*(?:Δ?DC|境界|等级|位格|阶位)\s*(?:差|差距|压制|屏蔽|壁垒|门槛|限制|桎梏)|(?:真·)?无视(?:一切|任何|所有)\s*(?:压制|壁垒|限制)|免疫(?:一切|任何|所有|境界|位格)\s*压制/.test(
    withoutBounded
  );
}

const EXCLUDE_COMBAT_BODY_RE =
  /炉鼎|媚骨|名器|阳精|采阴|合欢|双修|坤泽|孕育|产乳|母乳|淫纹|敏感体质|活体|受孕|发情|春药|媚体|魅体|非酋|招黑|禁地|寒毒|火毒|丹毒|走火入魔|残魂|夺舍|雷亟|绝脉|受损严重|累赘|被挖去|体质虚弱|诅咒|病弱|残缺|厄运/;

const POSITIVE_COMBAT_BODY_NAME_RE =
  /^(?:真[·・])?(?:荒古圣体|苍天霸体|混沌体|混沌道体|先天道胎|三足金乌|祖龙血脉|不化骨|神象镇狱|反伤刺甲|天命剑骨|天生剑骨|剑骨|真龙血脉|凤凰血脉|朱雀血脉|玄武血脉|白虎血脉|麒麟血脉|饕餮血脉|鲲鹏血脉|太阳真火|南明离火|太阴真火|混沌青莲火|异火|霸体|圣体|战体|金刚不坏|龙象般若)/;

const CROSS_REALM_ARTIFACT_NAME_RE = /^(?:真[·・](?:伴生帝兵|至尊骨|佛怒火莲))$/;

const NEGATIVE_TYPE_RE = /负面|诅咒|减益|瑕疵|厄运|惩罚/;

const NEGATIVE_FORTUNE_RE =
  /非酋|招黑|禁地体质|无惨女修|生命共享[（(]负面[）)]|寒毒入体|火毒攻心|丹毒缠身|走火入魔|残魂转世|夺舍重生|雷亟之体|经脉寸断|气海破碎|灵根残缺|天生绝脉|九阳绝脉|九阴绝脉|血脉诅咒|贞洁诅咒|淫纹诅咒|灾星|天煞孤星|厄运|废柴|受损严重.*累赘|曾被挖去.*虚弱/;

/**
 * Classifies a single fortune into its Heavenly Dao combat slot category.
 * Strictly excludes erotic/Kunze/Qianyuan-sensual/damaged/negative physiques from `same_realm_external_body`.
 * NOTE: Beneficial `（M）` Kunze fortunes with counter-attack or cultivation gains (e.g. 快感反噬/被缚之舞/破碎新生)
 * are NEVER blanket-classified as `negative_flaw`.
 */
export function classifyFortuneHeavenlyDaoSlot(qName, effText = '', qType = '') {
  const name = String(qName || '').trim();
  const eff = String(effText || '').trim();
  const typeStr = String(qType || '').trim();
  const blob = `${name} ${eff}`;
  const isTrue = /^真[·・]/.test(name);

  if (!isTrue && (NEGATIVE_TYPE_RE.test(typeStr) || NEGATIVE_FORTUNE_RE.test(blob))) {
    return {
      slot: 'negative_flaw',
      label: '负面瑕疵（气运+0）',
      countsAsSameRealmExternal: false,
      countsAsCrossRealmArtifact: false,
      eligibleForActiveFortune15: false,
    };
  }

  if (CROSS_REALM_ARTIFACT_NAME_RE.test(name) || /越阶外物双模式/.test(eff)) {
    return {
      slot: 'cross_realm_artifact',
      label: '越阶外物（自保+20 / 燃血攻+15）',
      countsAsSameRealmExternal: false,
      countsAsCrossRealmArtifact: true,
      eligibleForActiveFortune15: true,
    };
  }

  const excludedAsCombatBody = EXCLUDE_COMBAT_BODY_RE.test(blob);
  const isCombatBody =
    !excludedAsCombatBody &&
    (POSITIVE_COMBAT_BODY_NAME_RE.test(name) || /\[天道槽位\]\s*常驻计入同阶外物/.test(eff));

  if (isCombatBody) {
    return {
      slot: 'same_realm_external_body',
      label: '同阶外物 +1 · 催动+15',
      countsAsSameRealmExternal: true,
      countsAsCrossRealmArtifact: false,
      eligibleForActiveFortune15: true,
    };
  }

  if (/\[天道槽位\]\s*斗法(?:催动|搏杀|危局|攻心)|主动气运\s*\+15/.test(eff) || isTrue) {
    return {
      slot: 'active_fortune_15',
      label: '主动气运槽（催动 +15 封顶）',
      countsAsSameRealmExternal: false,
      countsAsCrossRealmArtifact: false,
      eligibleForActiveFortune15: true,
    };
  }

  return {
    slot: 'non_combat',
    label: '非斗法 / 催动气运槽（+15 封顶）',
    countsAsSameRealmExternal: false,
    countsAsCrossRealmArtifact: false,
    eligibleForActiveFortune15: true,
  };
}

/**
 * Two-stage priority parser for `stat_data.主角.灵根`:
 *  Stage 1: Explicit grade prefix (`天品 +4 / 地品 +2 / 玄品 +1 / 黄品·凡品 +0`) ALWAYS wins immediately
 *           (prevents `玄品异灵根` from being misread as `+2` or `黄品双灵根` as `+2`).
 *  Stage 2: Fallback to root form ONLY when no explicit grade word appears.
 */
export function parseSpiritRootBonus(spiritRootStr, isMortal = false) {
  if (isMortal) return { bonus: 0, tierLabel: '凡人无灵根加成', source: 'mortal_guard' };
  const s = String(safeVal(spiritRootStr) || '').trim();
  if (!s || /^(?:未知|无|—|-)$/.test(s)) {
    return { bonus: 0, tierLabel: '未明（+0）', source: 'empty' };
  }

  // Stage 1: Explicit grade prefix takes absolute precedence
  if (/天品|仙品|神品|圣品|极品灵根/.test(s)) {
    return { bonus: 4, tierLabel: '天品（+4）', source: 'explicit_tier' };
  }
  if (/地品/.test(s)) {
    return { bonus: 2, tierLabel: '地品（+2）', source: 'explicit_tier' };
  }
  if (/玄品/.test(s)) {
    return { bonus: 1, tierLabel: '玄品（+1）', source: 'explicit_tier' };
  }
  if (/黄品|凡品|废灵根|伪灵根|无灵根|杂灵根/.test(s)) {
    return { bonus: 0, tierLabel: '黄品/凡品（+0）', source: 'explicit_tier' };
  }

  // Stage 2: Root form fallback (only when no explicit grade keyword was found)
  if (/天灵根|极品单灵根|混沌灵根|仙灵根|神灵根|鸿蒙灵根|源初|先天道胎|先天纯阳圣骨|先天剑骨|单灵根/.test(s)) {
    return { bonus: 4, tierLabel: '天品推算（+4）', source: 'form_fallback' };
  }
  if (/地灵根|变异灵根|异灵根|雷灵根|冰灵根|风灵根|暗灵根|光灵根|剑灵根|太阴.*灵根|纯阳.*灵根|双灵根|真灵根/.test(s)) {
    return { bonus: 2, tierLabel: '地品推算（+2）', source: 'form_fallback' };
  }
  if (/玄灵根|三灵根|上品灵根/.test(s)) {
    return { bonus: 1, tierLabel: '玄品推算（+1）', source: 'form_fallback' };
  }
  return { bonus: 0, tierLabel: '黄品及以下（+0）', source: 'default' };
}

/**
 * Parses highest learned manual grade from `stat_data.主角.功法` (non-stacking: 天+6 / 地+4 / 玄+2 / 黄+0).
 */
export function parseHighestManualBonus(manualsMap, isMortal = false) {
  if (isMortal) return { bonus: 0, tierLabel: '凡人无功法加成', bestManualName: '' };
  if (!manualsMap || typeof manualsMap !== 'object') {
    return { bonus: 0, tierLabel: '无功法（+0）', bestManualName: '' };
  }
  let bestBonus = 0;
  let bestTier = '黄阶及以下（+0）';
  let bestName = '';

  for (const [mName, mVal] of Object.entries(manualsMap)) {
    if (!mName || mName.startsWith('$') || !mVal || typeof mVal !== 'object') continue;
    const stage = String(safeVal(mVal.境界) || '').trim();
    if (/未入门|未修|未习|无/.test(stage)) continue;
    const blob = `${mName} ${String(safeVal(mVal.类型) || '')} ${stage} ${String(safeVal(mVal.描述) || '')}`;
    let b = 0;
    let tier = '黄阶及以下（+0）';
    if (/天阶|天品|仙品|仙经|仙诀|帝经|帝诀|神品|神诀|镇派|太古|圣阶|圣品/.test(blob)) {
      b = 6;
      tier = '天阶（+6）';
    } else if (/地阶|地品|镇宗|上乘|灵诀|秘典/.test(blob)) {
      b = 4;
      tier = '地阶（+4）';
    } else if (/玄阶|玄品|中乘/.test(blob)) {
      b = 2;
      tier = '玄阶（+2）';
    }
    if (b > bestBonus || (b === bestBonus && !bestName)) {
      bestBonus = b;
      bestTier = tier;
      bestName = mName;
    }
  }
  if (!bestName) return { bonus: 0, tierLabel: '未习功法（+0）', bestManualName: '' };
  return { bonus: bestBonus, tierLabel: bestTier, bestManualName: bestName };
}

const ARTIFACT_TIER_SPECS = [
  {
    test: (s) => /仙器/.test(s) && !/伪仙器|胚子/.test(s),
    tier: 7,
    tierLabel: '仙器',
    thresholds: { 下品: 350, 中品: 390, 上品: 430, 极品: 470 },
  },
  {
    test: (s) => /伪仙器|仙器胚子/.test(s),
    tier: 6,
    tierLabel: '伪仙器',
    thresholds: { 下品: 285, 中品: 290, 上品: 295, 极品: 300 },
  },
  {
    test: (s) => /先天灵宝/.test(s),
    tier: 5,
    tierLabel: '先天灵宝',
    thresholds: { 下品: 205, 中品: 220, 上品: 245, 极品: 260 },
  },
  {
    test: (s) => /通天灵宝|仿制灵宝|灵宝/.test(s),
    tier: 4,
    tierLabel: '通天灵宝',
    thresholds: { 下品: 125, 中品: 140, 上品: 165, 极品: 180 },
  },
  {
    test: (s) => /古宝/.test(s),
    tier: 3,
    tierLabel: '古宝',
    thresholds: { 下品: 85, 中品: 90, 上品: 95, 极品: 100 },
  },
  {
    test: (s) => /法宝/.test(s),
    tier: 2,
    tierLabel: '法宝',
    thresholds: { 下品: 45, 中品: 50, 上品: 55, 极品: 60 },
  },
  {
    test: (s) => /法器/.test(s),
    tier: 1,
    tierLabel: '法器',
    thresholds: { 下品: 2, 中品: 8, 上品: 14, 极品: 20 },
  },
];

export const EQUIPMENT_SLOT_CONFIG = {
  main: {
    key: 'main',
    zone: '本命/丹田',
    label: '本命主战位',
    capacity: 2,
    hint: '飞剑、法宝、古宝、灵宝等主战器物 · 决定常规 DC 加成',
  },
  armor: {
    key: 'armor',
    zone: '护体/随身',
    label: '法衣/内甲',
    capacity: 1,
    hint: '避尘法衣、内甲、仙裙 · 常驻护体灵光与外显气息',
  },
  accessory: {
    key: 'accessory',
    zone: '护体/随身',
    label: '辅助/饰品',
    capacity: 2,
    hint: '护魂玉、阵盘、储物戒/手镯、灵灯 · 挂载被动词条',
  },
  trump: {
    key: 'trump',
    zone: '战略/底牌',
    label: '越阶/消耗位',
    capacity: 2,
    hint: '替死草人、保命玉符、高阶爆裂符 · 濒死/战斗触发，用完即碎',
  },
};

const TRUMP_BAG_ITEM_RE =
  /替死|草人|保命|玉符|剑意|护道阵印|掩体道印|遁逃符|剑气符|爆裂符|护心符|雷珠|木偶|火莲|杀意玉简|刀意残印|护魂晶|替劫青灯|听道玉符/;

const FUNCTION_CATEGORY_RULES = [
  { tag: '攻伐', re: /攻伐|飞剑|剑|刀|枪|戟|鞭|弓|箭|印|锤|斧|铃|幡|雷|火|杀/ },
  { tag: '防御', re: /防御|护体|法衣|道袍|仙裙|内甲|战甲|护甲|宝衣|护盾|盾|灵纱|护身|护心/ },
  { tag: '储物', re: /储物|纳戒|手镯|洞天|御兽袋/ },
  { tag: '疗伤', re: /疗伤|甘露|回春|生机|养魂|护魂/ },
  { tag: '禁锢', re: /禁锢|镇压|镇魔|困敌|封禁|锁/ },
  { tag: '遁行', re: /遁行|飞舟|灵舟|云梭|飞辇|楼船|代步|缩地|遁逃|御风/ },
  { tag: '探察', re: /探察|罗盘|测灵|留影|传讯|神识|破妄/ },
  { tag: '炼宝', re: /炼宝|丹炉|药鼎|炼器|器鼎|符笔|阵笔|百艺/ },
  { tag: '镇邪', re: /镇邪|辟邪|除魔|伏魔|镇魔/ },
  { tag: '聚灵', re: /聚灵|蒲团|灵灯|灵阵/ },
  { tag: '增幅', re: /增幅|法相|剑意|灵域/ },
  { tag: '辅助', re: /辅助|阵盘|阵旗|阵法|玉简|敛息|隐匿|替死/ },
];

/**
 * Parses an entry from `stat_data.主角.器物` (or trump item from `储物袋`) into full structured equipment schema:
 * `{ id, name, tier, slot, dc_req, dc_bonus, categories, state, owner_brand, durability, visible_aura, quirk, ... }`
 */
export function parseArtifactEquipmentInfo(aName, aVal, baseDc = 0, opts = {}) {
  const source = opts.source === 'bag' ? 'bag' : 'artifact';
  const rawName = String(safeVal(aVal?.name) || aName || '').trim();
  const itemId = String(safeVal(aVal?.id) || (source === 'bag' ? `bag_${rawName}` : `art_${rawName}`)).trim();
  const grade = String(safeVal(aVal?.tier) ?? safeVal(aVal?.品阶) ?? safeVal(aVal?.等级) ?? '').trim();
  const type = String(safeVal(aVal?.类型) ?? '').trim();
  const desc = String(safeVal(aVal?.描述) ?? safeVal(aVal?.desc) ?? '').trim();
  const rawState = String(safeVal(aVal?.state) || '').trim().toLowerCase();
  const status = String(safeVal(aVal?.状态) || (rawState ? rawState : '正常')).trim() || '正常';
  const qty = Math.max(1, Math.floor(Number(safeVal(aVal?.数量) ?? 1) || 1));

  const rawDurability = safeVal(aVal?.durability ?? aVal?.耐久度);
  const rawWear = safeVal(aVal?.损耗度);
  let durability = 100;
  let wear = 0;
  if (rawDurability !== undefined && rawDurability !== null && rawDurability !== '' && Number.isFinite(Number(rawDurability))) {
    durability = Math.max(0, Math.min(100, Math.round(Number(rawDurability))));
    wear = 100 - durability;
  } else if (rawWear !== undefined && rawWear !== null && rawWear !== '' && Number.isFinite(Number(rawWear))) {
    wear = Math.max(0, Math.min(100, Math.round(Number(rawWear))));
    durability = 100 - wear;
  }

  const gradeAndName = `${grade} ${rawName}`;
  const typeAndName = `${type} ${rawName}`;
  const allBlob = `${type} ${rawName} ${grade} ${desc}`;

  let quality = '下品';
  let gradeDcBonus = 1;
  if (/极品|顶品|绝品|至臻|帝兵|先天至宝/.test(gradeAndName)) {
    quality = '极品';
    gradeDcBonus = 5;
  } else if (/上品|高品|上乘/.test(gradeAndName)) {
    quality = '上品';
    gradeDcBonus = 3;
  } else if (/中品|中乘/.test(gradeAndName)) {
    quality = '中品';
    gradeDcBonus = 2;
  } else if (/下品|凡品/.test(gradeAndName)) {
    quality = '下品';
    gradeDcBonus = 1;
  } else if (/天阶|天品|仙品|帝品|八阶|七阶/.test(gradeAndName)) {
    quality = '极品';
    gradeDcBonus = 5;
  } else if (/地阶|地品|六阶|五阶/.test(gradeAndName)) {
    quality = '上品';
    gradeDcBonus = 3;
  } else if (/玄阶|玄品|四阶|三阶/.test(gradeAndName)) {
    quality = '中品';
    gradeDcBonus = 2;
  }

  const explicitDcBonus = safeVal(aVal?.dc_bonus);
  if (explicitDcBonus !== undefined && explicitDcBonus !== null && explicitDcBonus !== '' && Number.isFinite(Number(explicitDcBonus))) {
    gradeDcBonus = Math.max(0, Math.floor(Number(explicitDcBonus)));
  }

  let tier = 0;
  let tierLabel = grade || type || '器物';
  let reqDc = 0;
  for (const spec of ARTIFACT_TIER_SPECS) {
    if (spec.test(`${grade} ${type} ${rawName}`)) {
      tier = spec.tier;
      tierLabel = spec.tierLabel;
      reqDc = spec.thresholds[quality] || 0;
      break;
    }
  }
  if (tier === 0) {
    if (/八阶|七阶/.test(gradeAndName)) {
      tier = 6;
      tierLabel = '七/八阶器物';
      reqDc = 285;
    } else if (/六阶|五阶/.test(gradeAndName)) {
      tier = 4;
      tierLabel = '五/六阶器物';
      reqDc = 125;
    } else if (/四阶|三阶/.test(gradeAndName)) {
      tier = 2;
      tierLabel = '三/四阶器物';
      reqDc = 45;
    } else if (/二阶|一阶/.test(gradeAndName)) {
      tier = 1;
      tierLabel = '一/二阶器物';
      reqDc = 2;
    }
  }

  const explicitDcReq = safeVal(aVal?.dc_req);
  if (explicitDcReq !== undefined && explicitDcReq !== null && explicitDcReq !== '' && Number.isFinite(Number(explicitDcReq))) {
    reqDc = Math.max(0, Math.floor(Number(explicitDcReq)));
  }

  // Slot resolution: explicit slot -> trump -> armor -> accessory -> main
  const rawSlot = String(safeVal(aVal?.slot) || '').trim().toLowerCase();
  let slot = 'main';
  const trumpRe = /替死|草人|保命玉符|爆裂符|剑气符|遁逃符|剑意玉符|护道阵印|掩体道印|一次性|消耗|越阶底牌|爆器|雷珠|木偶|火莲|杀意玉简|刀意残印|护魂晶|替劫青灯/;
  const armorRe = /法衣|道袍|仙裙|仙裳|内甲|战甲|护甲|宝衣|护盾|灵纱|防具|玄黄玲珑塔/;
  const accessoryRe =
    /护魂玉|玉佩|阵盘|阵旗|阵法|储物|纳戒|手镯|洞天|灵灯|蒲团|罗盘|测灵|丹炉|药鼎|炼器炉|器鼎|符笔|阵笔|玉简|留影石|御兽|飞舟|灵舟|云梭|飞辇|楼船|辅助|饰品|聚灵|探察|敛息/;
  const offensiveWeaponRe = /剑|刀|枪|戟|鞭|弓|箭|印|锤|斧|铃|幡|刃/;

  if (rawSlot === 'main' || rawSlot === 'weapon') {
    slot = 'main';
  } else if (rawSlot === 'armor') {
    slot = 'armor';
  } else if (rawSlot === 'accessory' || rawSlot === 'auxiliary' || rawSlot === 'utility') {
    slot = 'accessory';
  } else if (rawSlot === 'trump') {
    slot = 'trump';
  } else if (source === 'bag' || trumpRe.test(typeAndName) || (/一次性|消耗/.test(type) && /符|珠|印/.test(rawName))) {
    slot = 'trump';
  } else if (armorRe.test(type) || (armorRe.test(rawName) && !offensiveWeaponRe.test(rawName))) {
    slot = 'armor';
  } else if (accessoryRe.test(type) || (accessoryRe.test(rawName) && !offensiveWeaponRe.test(rawName))) {
    slot = 'accessory';
  }

  const slotMeta = EQUIPMENT_SLOT_CONFIG[slot] || EQUIPMENT_SLOT_CONFIG.main;
  const slotLabel = slotMeta.label;

  let auxDcBonus = gradeDcBonus;
  if (slot === 'accessory') {
    auxDcBonus = gradeDcBonus >= 3 ? 2 : 1;
  } else if (slot === 'trump') {
    auxDcBonus = 0;
  }

  // Categories
  let categories = [];
  const rawCats = safeVal(aVal?.categories, 'categories');
  if (Array.isArray(rawCats) && rawCats.length > 0) {
    categories = rawCats.map((c) => String(safeVal(c) || '').trim()).filter(Boolean).slice(0, 4);
  } else {
    for (const rule of FUNCTION_CATEGORY_RULES) {
      if (rule.re.test(allBlob)) {
        categories.push(rule.tag);
        if (categories.length >= 3) break;
      }
    }
    if (categories.length === 0) {
      if (slot === 'armor') categories.push('防御');
      else if (slot === 'accessory') categories.push('辅助');
      else if (slot === 'trump') categories.push('保命');
      else categories.push('攻伐');
    }
  }

  // Owner brand & State
  const rawOwnerBrand = String(safeVal(aVal?.owner_brand) ?? safeVal(aVal?.原主烙印) ?? '').trim();
  const isBroken = durability <= 0 || /损毁|破碎|碎裂|报废|遗失|损坏/.test(status);
  const hasSoulBrandSignal =
    rawState === 'soul_branded' ||
    /soul_branded|原主烙印|烙印未除|未抹除|残魂/.test(`${status} ${rawOwnerBrand}`);
  const isSealedSignal = rawState === 'sealed' || /sealed|封印|死寂|失效|不可用/.test(status);
  const isDamagedSignal =
    rawState === 'damaged' || isBroken || durability <= 40 || /受损|裂痕|残破/.test(status);

  let state = 'normal';
  if (hasSoulBrandSignal) state = 'soul_branded';
  else if (isSealedSignal) state = 'sealed';
  else if (isDamagedSignal) state = 'damaged';

  const ownerBrand =
    rawOwnerBrand || (state === 'soul_branded' ? '原主烙印未除' : tier >= 2 ? '已炼化' : '已认主');

  const rawAura = String(safeVal(aVal?.visible_aura) ?? safeVal(aVal?.外显气息) ?? '').trim();
  let visibleAura = rawAura;
  if (!visibleAura) {
    if (/敛息|内敛|避尘|隐匿|无息/.test(allBlob)) visibleAura = '内敛';
    else if (tier >= 5 || quality === '极品') visibleAura = '宝光难掩';
    else if (tier >= 2) visibleAura = '灵光流转';
    else visibleAura = '微光内蕴';
  }

  const rawQuirk = String(safeVal(aVal?.quirk) ?? safeVal(aVal?.特性) ?? '').trim();
  const quirk = rawQuirk || (desc ? (desc.length > 36 ? `${desc.slice(0, 35)}…` : desc) : '');

  const isSoulBranded = state === 'soul_branded';
  const isSealed = state === 'sealed';
  const isUnequipped = /未装备|已卸下|收起|未启用|未开启|休眠/.test(status);
  const isDisabled = isBroken || isUnequipped || isSealed || isSoulBranded;
  const equipped = !isDisabled;
  const isCrossRealm = Boolean(
    (reqDc > 0 && reqDc - baseDc >= 25) || /帝兵|仙器|极道|越阶外物/.test(`${rawName} ${grade} ${desc}`)
  );

  return {
    id: itemId,
    name: rawName,
    tier: grade || `${quality}${tierLabel}`,
    slot,
    slotLabel,
    zone: slotMeta.zone,
    dc_req: reqDc,
    dc_bonus: gradeDcBonus,
    categories,
    state,
    owner_brand: ownerBrand,
    durability,
    visible_aura: visibleAura,
    quirk,
    source,
    qty,
    // Backward-compatible aliases
    grade: grade || `${quality}${tierLabel}`,
    type: type || categories.join('·'),
    desc,
    status,
    wear,
    tierNum: tier,
    tierLabel,
    quality,
    reqDc,
    gradeDcBonus,
    auxDcBonus,
    equipped,
    isBroken,
    isSoulBranded,
    isSealed,
    isUnequipped,
    isDisabled,
    isCrossRealm,
    inActiveSlot: false,
    reserveReason: '',
    isPrimaryActive: false,
    activeDcContribution: 0,
  };
}

/**
 * Pure read-only Heavenly Dao Effective DC Calculator strictly conforming to《修仙战斗系统·天道判定规则》.
 * Implements the 4-zone, 7-slot equipment architecture:
 *  - `main` (本命主战位, 2格): sums `dc_bonus` of up to 2 equipped main artifacts
 *  - `armor` (法衣/内甲, 1格): adds `dc_bonus` of 1 equipped armor & sets `visibleAuraSummary`
 *  - `accessory` (辅助/饰品, 2格): adds passive `auxDcBonus` into auxiliary slot cap (+5)
 *  - `trump` (越阶/消耗位, 2格): combat/near-death triggered consumables (0 passive DC)
 */
export function computeHeavenlyDaoEffectiveDc(statData, sidecarData = null) {
  const hero = statData?.主角 && typeof statData.主角 === 'object' ? statData.主角 : {};
  const realmStr = String(safeVal(hero.境界) || '凡人（DC:0）').trim();
  const baseDc = Math.max(0, parseRealDcNumber(realmStr) ?? 0);
  const isMortal =
    baseDc <= 0 &&
    !/炼气|筑基|金丹|元婴|化神|炼虚|合体|大乘|渡劫|真仙|金仙|玄仙|仙帝|超脱|太乙|大罗|道祖/.test(realmStr);

  const manualInfo = parseHighestManualBonus(hero.功法, isMortal);
  const rootInfo = parseSpiritRootBonus(hero.灵根, isMortal);

  const externalSources = [];
  let hasCrossRealmArtifact = false;
  const crossRealmArtifacts = [];

  // 1. Collect items from `主角.器物` and trump consumables from `主角.储物袋`
  const candidatesBySlot = {
    main: [],
    armor: [],
    accessory: [],
    trump: [],
  };
  const equipmentItems = [];

  const artifactsMap = hero.器物 && typeof hero.器物 === 'object' ? hero.器物 : {};
  for (const [aName, aVal] of Object.entries(artifactsMap)) {
    if (!aName || aName.startsWith('$') || !aVal || typeof aVal !== 'object') continue;
    const item = parseArtifactEquipmentInfo(aName, aVal, baseDc, { source: 'artifact' });
    equipmentItems.push(item);
    if (candidatesBySlot[item.slot]) {
      candidatesBySlot[item.slot].push(item);
    }
  }

  const bagMap = hero.储物袋 && typeof hero.储物袋 === 'object' ? hero.储物袋 : {};
  for (const [bName, bVal] of Object.entries(bagMap)) {
    if (!bName || bName.startsWith('$') || !bVal || typeof bVal !== 'object') continue;
    const qty = Math.floor(Number(safeVal(bVal.数量) ?? 0));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const rawSlot = String(safeVal(bVal.slot) || '').trim().toLowerCase();
    if (rawSlot !== 'trump' && !TRUMP_BAG_ITEM_RE.test(bName)) continue;
    if (equipmentItems.some((x) => x.name === bName)) continue;
    const item = parseArtifactEquipmentInfo(bName, bVal, baseDc, { source: 'bag' });
    item.slot = 'trump';
    item.slotLabel = EQUIPMENT_SLOT_CONFIG.trump.label;
    item.zone = EQUIPMENT_SLOT_CONFIG.trump.zone;
    equipmentItems.push(item);
    candidatesBySlot.trump.push(item);
  }

  // Allocate active slots enforcing exact capacities (main: 2, armor: 1, accessory: 2, trump: 2)
  const equippedSlots = {
    main: [],
    armor: [],
    accessory: [],
    trump: [],
  };
  const reserveItems = [];

  for (const slotKey of Object.keys(EQUIPMENT_SLOT_CONFIG)) {
    const cap = EQUIPMENT_SLOT_CONFIG[slotKey].capacity;
    const list = candidatesBySlot[slotKey] || [];
    const eligible = list.filter((it) => it.equipped);
    const ineligible = list.filter((it) => !it.equipped);

    eligible.sort((a, b) => {
      if (slotKey === 'trump') {
        return b.dc_req - a.dc_req || b.dc_bonus - a.dc_bonus || b.qty - a.qty;
      }
      return b.dc_bonus - a.dc_bonus || b.tierNum - a.tierNum || b.durability - a.durability;
    });

    for (let i = 0; i < eligible.length; i += 1) {
      const it = eligible[i];
      if (i < cap) {
        it.inActiveSlot = true;
        equippedSlots[slotKey].push(it);
        if (slotKey === 'trump' || it.isCrossRealm) {
          hasCrossRealmArtifact = true;
          crossRealmArtifacts.push(it.name);
        }
      } else {
        it.inActiveSlot = false;
        it.reserveReason = '槽位已满';
        reserveItems.push(it);
      }
    }

    for (const it of ineligible) {
      it.inActiveSlot = false;
      if (it.isBroken) it.reserveReason = '已损毁';
      else if (it.isSoulBranded) it.reserveReason = '原主烙印未除';
      else if (it.isSealed) it.reserveReason = '已封印';
      else it.reserveReason = '未装备';
      reserveItems.push(it);
    }
  }

  let mainArtifactBonus = 0;
  let armorDcBonus = 0;
  let bestWeaponName = '';
  let bestWeaponGradeLabel = '';
  let auxExternalBonus = 0;
  let equipmentDcBonus = 0;

  // 2. Active non-suppressed fortunes (combat bodies -> auxiliary external +1; non-negative -> fortune slot +15)
  const qiyunMap = hero.气运 && typeof hero.气运 === 'object' ? hero.气运 : {};
  const sidecarComp =
    sidecarData?.气运补全 && typeof sidecarData.气运补全 === 'object' ? sidecarData.气运补全 : {};
  const eligibleFortuneNames = [];
  const negativeFortuneNames = [];
  const combatBodySources = [];
  for (const [qName, qVal] of Object.entries(qiyunMap)) {
    if (!qName || qName.startsWith('$') || isQiyunItemSuppressed(qVal)) continue;
    const rawEff = String(safeVal(qVal?.效果) ?? safeVal(qVal?.描述) ?? '').trim();
    const rawType = String(safeVal(qVal?.类型) || '').trim();
    const sideEff = String(safeVal(sidecarComp[qName]) || '').trim();
    const eff = rawEff || sideEff;
    const cls = classifyFortuneHeavenlyDaoSlot(qName, eff, rawType);
    if (cls.slot === 'negative_flaw') {
      negativeFortuneNames.push(qName);
      continue;
    }
    if (cls.countsAsCrossRealmArtifact) {
      hasCrossRealmArtifact = true;
      crossRealmArtifacts.push(qName);
    }
    if (cls.countsAsSameRealmExternal) {
      combatBodySources.push(qName);
    }
    if (cls.eligibleForActiveFortune15) {
      eligibleFortuneNames.push(qName);
    }
  }

  // 3. Active combat-ready `stat_data.灵宠`
  const petsMap = statData?.灵宠 && typeof statData.灵宠 === 'object' ? statData.灵宠 : {};
  const petSources = [];
  for (const [pName, pVal] of Object.entries(petsMap)) {
    if (!pName || pName.startsWith('$') || !pVal || typeof pVal !== 'object') continue;
    const st = String(safeVal(pVal.状态) || '正常').trim();
    const hp = parseRealBoundedPct(pVal.生命);
    if (hp !== null && hp <= 0) continue;
    if (/重伤|濒死|休眠|封印|死亡|阵亡|幼生未战|未孵化|昏迷|沉睡/.test(st)) continue;
    petSources.push(pName);
  }

  if (!isMortal) {
    // 本命主战位 (2格): 计入两格内所有已装备主战器物的 dc_bonus
    for (const mainItem of equippedSlots.main) {
      mainItem.isPrimaryActive = true;
      mainItem.activeDcContribution = mainItem.dc_bonus;
      mainArtifactBonus += mainItem.dc_bonus;
      equipmentDcBonus += mainItem.dc_bonus;
      if (!bestWeaponName) {
        bestWeaponName = mainItem.name;
        bestWeaponGradeLabel = mainItem.tier;
      }
      externalSources.push({
        name: mainItem.name,
        category: '本命主战位',
        bonus: mainItem.dc_bonus,
        gradeLabel: mainItem.tier,
      });
    }

    // 法衣/内甲 (1格): 计入常驻护体 dc_bonus
    for (const armorItem of equippedSlots.armor) {
      armorItem.isPrimaryActive = true;
      armorItem.activeDcContribution = armorItem.dc_bonus;
      armorDcBonus += armorItem.dc_bonus;
      equipmentDcBonus += armorItem.dc_bonus;
      externalSources.push({
        name: armorItem.name,
        category: '法衣/内甲',
        bonus: armorItem.dc_bonus,
        gradeLabel: armorItem.tier,
      });
    }

    // 辅助/饰品 (2格) + 体质血脉 + 灵宠 -> 辅物外物总上限 +5
    let auxRemaining = 5;
    for (const accItem of equippedSlots.accessory) {
      if (auxRemaining <= 0) break;
      const add = Math.min(auxRemaining, accItem.auxDcBonus);
      if (add > 0) {
        accItem.isPrimaryActive = true;
        accItem.activeDcContribution = add;
        auxRemaining -= add;
        auxExternalBonus += add;
        equipmentDcBonus += add;
        externalSources.push({
          name: accItem.name,
          category: '辅助/饰品',
          bonus: add,
          gradeLabel: accItem.tier,
        });
      }
    }

    for (const qName of combatBodySources) {
      if (auxRemaining <= 0) break;
      auxRemaining -= 1;
      auxExternalBonus += 1;
      externalSources.push({ name: qName, category: '体质/血脉', bonus: 1 });
    }

    for (const pName of petSources) {
      if (auxRemaining <= 0) break;
      auxRemaining -= 1;
      auxExternalBonus += 1;
      externalSources.push({ name: pName, category: '灵宠', bonus: 1 });
    }
  }

  const visibleAuraSummary =
    equippedSlots.armor[0]?.visible_aura ||
    equippedSlots.main[0]?.visible_aura ||
    '寻常';
  const activeTrumpCount = equippedSlots.trump.length;
  const equippedSlotCount =
    equippedSlots.main.length +
    equippedSlots.armor.length +
    equippedSlots.accessory.length +
    equippedSlots.trump.length;

  const rawExternalCount = externalSources.length;
  const normalExternalBonus = mainArtifactBonus + armorDcBonus + auxExternalBonus;
  const fortuneSlotBonus = eligibleFortuneNames.length > 0 ? 15 : 0;

  const normalEffectiveDc = baseDc + manualInfo.bonus + rootInfo.bonus + normalExternalBonus;
  const activeFortuneDc = normalEffectiveDc + fortuneSlotBonus;
  const maxCapEffectiveDc = baseDc + manualInfo.bonus + rootInfo.bonus + 20 + fortuneSlotBonus;

  const heroHp = parseRealBoundedPct(hero.生命) ?? 100;
  const heroEssence = parseRealBoundedPct(hero.精血) ?? 100;

  return {
    baseDc,
    isMortal,
    manualBonus: manualInfo.bonus,
    manualTierLabel: manualInfo.tierLabel,
    bestManualName: manualInfo.bestManualName,
    spiritRootBonus: rootInfo.bonus,
    spiritRootTierLabel: rootInfo.tierLabel,
    mainArtifactBonus,
    armorDcBonus,
    auxExternalBonus,
    equipmentDcBonus,
    slotConfig: EQUIPMENT_SLOT_CONFIG,
    equippedSlots,
    equipmentSlots: equippedSlots,
    reserveItems,
    equipmentItems,
    equippedSlotCount,
    totalSlotCapacity: 7,
    activeTrumpCount,
    visibleAuraSummary,
    bestWeaponName,
    bestWeaponGradeLabel,
    normalExternalBonus,
    rawExternalCount,
    externalSources,
    fortuneSlotBonus,
    eligibleFortuneCount: eligibleFortuneNames.length,
    eligibleFortuneNames,
    negativeFortuneNames,
    hasCrossRealmArtifact,
    crossRealmArtifacts,
    normalBonusTotal: manualInfo.bonus + rootInfo.bonus + normalExternalBonus,
    normalEffectiveDc,
    activeFortuneDc,
    maxCapEffectiveDc,
    burstRef: {
      heroHp,
      heroEssence,
      canBurnEssence40: heroEssence >= 40,
      canDesperateCrossRealm: hasCrossRealmArtifact && heroHp >= 80 && heroEssence >= 60,
    },
  };
}

export function lookupCanonicalFortunePreset(qName, effText = '') {
  const cleanName = String(qName || '').trim();
  if (!cleanName) return null;
  if (CANONICAL_FORTUNE_BONUS_PRESETS[cleanName]) {
    return CANONICAL_FORTUNE_BONUS_PRESETS[cleanName];
  }
  const strippedTrue = cleanName.replace(/^真[·・]/, '');
  if (cleanName.startsWith('真·') || cleanName.startsWith('真・')) {
    const base = CANONICAL_FORTUNE_BONUS_PRESETS[strippedTrue];
    if (base) {
      return {
        mult: Math.max(2, Number(((base.mult || 1.5) * 1.5).toFixed(1))),
        cultPct: Math.round((base.cultPct || 30) * 1.5),
        ignoreSuppression: true,
      };
    }
    return { mult: 2.5, cultPct: 45, ignoreSuppression: true };
  }
  const blob = `${cleanName} ${effText}`;
  if (/圣体|道体|仙体|神体|帝体|剑骨|重瞳|天命/.test(blob)) {
    return { mult: 1.8, cultPct: 35, crossDelta: 15 };
  }
  if (/系统|模拟器|加点|签到|聊天群|返还/.test(blob)) {
    return { mult: 2, cultPct: 40, crossDelta: 10 };
  }
  if (/双修|炉鼎|媚骨|合欢|采补/.test(blob)) {
    return { mult: 1.8, cultPct: 40, crossDelta: 10 };
  }
  if (/看破|读心|阴阳眼|洞察|透视|破妄|天机/.test(blob)) {
    return { mult: 1.4, cultPct: 15, crossDelta: 15 };
  }
  return null;
}

/**
 * Pure S0 helper: computes Heavenly Dao Effective DC dual tracks alongside non-combat cultivation,
 * multiplier, and HUD ocular visibility-gating flags (`ignoreSuppression` / `crossRealmDelta`).
 * Accepts optional 4th argument `fullStatData` to include `主角.功法`, `主角.灵根`, `主角.器物`, and `灵宠`.
 */
export function computeRealHeroBonuses(heroRealm, qiyunMap, sidecarData = null, fullStatData = null) {
  const synthStat =
    fullStatData && typeof fullStatData === 'object'
      ? fullStatData
      : { 主角: { 境界: heroRealm, 气运: qiyunMap || {} } };
  const hd = computeHeavenlyDaoEffectiveDc(synthStat, sidecarData);

  let maxMultiplier = 1;
  let cultivationPct = 0;
  let ignoreSuppression = false;
  let crossRealmDelta = 0;
  let activeCount = 0;

  const sidecarComp =
    sidecarData?.气运补全 && typeof sidecarData.气运补全 === 'object' ? sidecarData.气运补全 : {};

  const entries = qiyunMap && typeof qiyunMap === 'object' ? Object.entries(qiyunMap) : [];
  for (const [qName, qVal] of entries) {
    if (!qName || qName.startsWith('$')) continue;
    if (isQiyunItemSuppressed(qVal)) continue;
    activeCount += 1;

    const rawEff = String(safeVal(qVal?.效果) || '').trim();
    const sideEff = String(safeVal(sidecarComp[qName]) || '').trim();
    const eff = rawEff && sideEff && !rawEff.includes(sideEff) ? `${rawEff}；${sideEff}` : (rawEff || sideEff);
    const isTrue = /^真[·・]/.test(qName);
    const preset = lookupCanonicalFortunePreset(qName, eff);

    if (hasUnboundedIgnoreSuppression(eff, isTrue) || preset?.ignoreSuppression) {
      ignoreSuppression = true;
    }

    const enhanceMatch = eff.match(/(?:\[|【)淬炼\+(\d+)(?:\]|】)/);
    const enhanceLevel = enhanceMatch ? Math.max(0, Math.min(5, Number(enhanceMatch[1]) || 0)) : 0;
    const enhanceScale = enhanceLevel > 0 ? 1 + ([0, 30, 65, 100, 135, 175][enhanceLevel] || 30) / 100 : 1;

    let bestDeltaFromEff = 0;
    for (const dm of eff.matchAll(/(?:无视|越|跨)?\s*Δ?DC\s*[≤<=]+\s*(\d+)/gi)) {
      const val = Number(dm[1]) || 0;
      if (val > bestDeltaFromEff) bestDeltaFromEff = val;
    }
    const additiveDeltaHit = eff.match(/越阶洞察\s*Δ?DC\s*[+＋]\s*(\d+)/i);
    const additiveDelta = additiveDeltaHit ? Number(additiveDeltaHit[1]) || 0 : 0;
    const presetDelta = preset?.crossDelta ? preset.crossDelta + additiveDelta : additiveDelta;
    const effectiveFortuneDelta = Math.max(bestDeltaFromEff, presetDelta);
    if (effectiveFortuneDelta > 0) {
      crossRealmDelta = Math.max(crossRealmDelta, effectiveFortuneDelta);
    }

    let foundExplicitMult = false;
    const multMatches = eff.matchAll(
      /[×x]\s*(\d+(?:\.\d+)?)(\s*[%％])?(?:~[×x]?(\d+(?:\.\d+)?)(\s*[%％])?)?/gi
    );
    for (const m of multMatches) {
      const hasHi = Boolean(m[3]);
      const rawN = Number(hasHi ? m[3] : m[1]);
      const isPct = Boolean(hasHi ? m[4] : m[2]);
      const mv = isPct ? Number((rawN / 100).toFixed(2)) : rawN;
      if (Number.isFinite(mv) && mv > 1 && mv <= 10000) {
        foundExplicitMult = true;
        if (mv > maxMultiplier) maxMultiplier = mv;
      }
    }
    if (/万倍/.test(eff)) {
      foundExplicitMult = true;
      maxMultiplier = Math.max(maxMultiplier, 10000);
    } else if (/千倍/.test(eff)) {
      foundExplicitMult = true;
      maxMultiplier = Math.max(maxMultiplier, 1000);
    } else if (/百倍/.test(eff)) {
      foundExplicitMult = true;
      maxMultiplier = Math.max(maxMultiplier, 100);
    } else if (/十倍/.test(eff)) {
      foundExplicitMult = true;
      maxMultiplier = Math.max(maxMultiplier, 10);
    } else if (!foundExplicitMult && preset?.mult) {
      const scaledMult = Number((preset.mult * enhanceScale).toFixed(2));
      if (scaledMult > maxMultiplier) maxMultiplier = scaledMult;
    }

    const cultHit = eff.match(/(?:双修|修炼|参悟|反哺|效率|增速|修为)[^。；;，,%×]{0,10}?[+＋]\s*(\d+)(?:~(\d+))?%/);
    if (cultHit) {
      cultivationPct += Number(cultHit[2] || cultHit[1]) || 0;
    } else {
      const cultMult = eff.match(/(?:双修|修炼|修为)[^。；;，,%]{0,8}?[×x]\s*(\d+(?:\.\d+)?)(\s*[%％])?/i);
      if (cultMult) {
        const cn = cultMult[2] ? Number(cultMult[1]) / 100 : Number(cultMult[1]);
        if (Number.isFinite(cn) && cn > 1) cultivationPct += Math.round((cn - 1) * 100);
      } else if (preset?.cultPct) {
        cultivationPct += Math.round(preset.cultPct * enhanceScale);
      } else if (enhanceLevel > 0) {
        cultivationPct += Math.round(([0, 30, 65, 100, 135, 175][enhanceLevel] || 30) * 0.4);
      }
    }
  }

  return {
    baseDc: hd.baseDc,
    bonusDc: hd.normalBonusTotal,
    effectiveDc: hd.normalEffectiveDc,
    normalEffectiveDc: hd.normalEffectiveDc,
    activeFortuneDc: hd.activeFortuneDc,
    maxCapEffectiveDc: hd.maxCapEffectiveDc,
    fortuneSlotBonus: hd.fortuneSlotBonus,
    heavenlyDao: hd,
    maxMultiplier,
    cultivationPct,
    ignoreSuppression,
    crossRealmDelta,
    activeCount,
  };
}

/**
 * Pure S0 helper: formats a bounded 0~100 numeric percentage safely.
 * Returns `fallback` (without a stray `%` sign) whenever the input is missing, `—`, `未知`, or non-finite.
 */
export function formatBoundedPct(raw, fallback = '未知') {
  const num = parseRealBoundedPct(raw);
  if (num === null) return String(fallback ?? '未知');
  return `${Math.round(num)}%`;
}

/**
 * Checks whether a status string is a generic placeholder (`正常`, `无异常`, `无`, `未知`, etc.)
 * that should NOT eclipse richer appearance/personality/lore quotes on L1 character cards.
 */
export function isGenericStatusPlaceholder(raw) {
  const text = String(safeVal(raw) || '').trim();
  if (!text) return true;
  return /^(?:正常|无异常|無異常|无|無|未知|待命|平稳|平穩|无恙|無恙|良好|健康|空闲|空閒|如常|—|-)+$/.test(text);
}

/**
 * Strips leading redundant bracketed prefixes like `【渡劫极境·法则机制】` or `[机制]` from a clause,
 * returning a concise single label plus cleaned body text so UI never renders `[机制] 【法则机制】...`.
 */
export function normalizeFortuneClauseItem(rawClause, idx = 0) {
  const defaultLabel = idx === 0 ? '机制' : idx === 1 ? '法则' : '细则';
  const defaultCls = idx === 0 ? 'is-mech' : idx === 1 ? 'is-val' : 'is-rule';
  let text = String(rawClause || '').trim();
  let label = defaultLabel;

  // Extract up to 2 stacked leading bracket headers (`[机制] 【渡劫极境·法则机制】...`)
  for (let pass = 0; pass < 2; pass += 1) {
    const m = text.match(/^(?:【([^】]{1,20})】|\[([^\]]{1,16})\]|〖([^〗]{1,20})〗)\s*[:：\-—·|｜]?\s*/);
    if (!m) break;
    const rawTag = String(m[1] || m[2] || m[3] || '').trim();
    const rest = text.slice(m[0].length).trim();
    if (!rest) break;
    // Condense compound tags like `渡劫极境·法则机制` -> `法则机制` (keep concise 2~6 char label)
    const parts = rawTag.split(/[·•・/|｜\s]+/).map((p) => p.trim()).filter(Boolean);
    const picked = parts.length > 1 ? parts[parts.length - 1] : rawTag;
    if (picked && picked.length <= 8) {
      label = picked;
    } else if (picked) {
      label = picked.slice(0, 6);
    }
    text = rest;
  }

  return {
    label,
    cls: defaultCls,
    text: text || String(rawClause || '').trim(),
  };
}

/**
 * Pure S0 helper: splits real fortune effect description into clean clauses,
 * enriching brief chips via canonical preset lookup when the save lacks explicit numeric tags
 * and deduplicating stacked `[机制] 【法则机制】` prefixes.
 */
export function extractRealFortuneClauses(rawEffect, fortuneName = '') {
  const cleaned = String(safeVal(rawEffect) || '').trim();
  const explicitTags = [];
  const pushTag = (t) => {
    const clean = String(t || '').trim();
    if (clean && !explicitTags.includes(clean) && explicitTags.length < 4) {
      explicitTags.push(clean);
    }
  };

  if (fortuneName) {
    const slotInfo = classifyFortuneHeavenlyDaoSlot(fortuneName, cleaned);
    if (slotInfo.slot === 'cross_realm_artifact') {
      pushTag('越阶外物');
    } else if (slotInfo.slot === 'same_realm_external_body') {
      pushTag('同阶外物+1');
    } else if (slotInfo.slot === 'negative_flaw') {
      pushTag('负面+0');
    } else if (slotInfo.slot === 'active_fortune_15') {
      pushTag('主动气运+15');
    }
  }

  if (cleaned) {
    const tagPatterns = [
      /ΔDC\s*[≤>=<]+\s*\d+/gi,
      /[×x]\s*\d+(?:\.\d+)?\s*[%％倍]?/gi,
      /(?:十倍|百倍|千倍|万倍)/g,
      /[+＋−-]\s*\d+%/g,
    ];
    for (const re of tagPatterns) {
      for (const hit of cleaned.matchAll(re)) {
        pushTag(hit[0].replace(/\s+/g, ''));
      }
    }
  }

  if (explicitTags.length < 2 && fortuneName) {
    const preset = lookupCanonicalFortunePreset(fortuneName, cleaned);
    if (preset) {
      if (preset.mult && preset.mult > 1) pushTag(`×${preset.mult}`);
      if (preset.ignoreSuppression) pushTag('真·视界无视压制');
      else if (preset.crossDelta) pushTag(`视界越阶Δ${preset.crossDelta}`);
    }
  }

  if (!cleaned) {
    const fallbackText = '道韵内敛，随宿主本源运转生效';
    return {
      clauses: [fallbackText],
      clauseItems: [{ label: '机制', cls: 'is-mech', text: fallbackText }],
      explicitTags,
    };
  }
  const rawClauses = cleaned
    .split(/[；;\n。]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const finalRaw = rawClauses.length > 0 ? rawClauses : [cleaned];
  const clauseItems = finalRaw.map((cl, idx) => normalizeFortuneClauseItem(cl, idx));

  return {
    clauses: clauseItems.map((it) => it.text),
    clauseItems,
    explicitTags,
  };
}

/**
 * String-aware single-pass scanner that repairs structural Chinese smart quotes (`“` / `”`),
 * fullwidth colons (`：`), and `//` single-line comments ONLY outside valid JSON string literals.
 * Never corrupts valid JSON strings containing Chinese dialogue quotes (e.g. `"她低语道：“不可。”"`)
 * or URLs (`"https://..."`).
 * @param {string} src
 * @returns {string}
 */
function repairJsonStructureOutsideStrings(src) {
  let out = '';
  /** @type {'' | '"' | 'smart'} */
  let strDelim = '';
  let escaped = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];

    if (strDelim) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (strDelim === '"') {
        // Inside a standard ASCII double-quoted string: preserve `“`, `”`, `：`, `//` verbatim!
        if (ch === '"') {
          strDelim = '';
        }
        out += ch;
        continue;
      }
      // Inside a malformed smart-quoted structural string (`“...”）
      if (ch === '”') {
        strDelim = '';
        out += '"';
        continue;
      }
      if (ch === '“') {
        // Handle AI accidentally using `“` as a closing delimiter before `:`, `,`, `}`, `]`
        let j = i + 1;
        while (j < src.length && /\s/.test(src[j])) j += 1;
        const nextCh = src[j] || '';
        if (!nextCh || nextCh === ':' || nextCh === '：' || nextCh === ',' || nextCh === '}' || nextCh === ']') {
          strDelim = '';
          out += '"';
          continue;
        }
      }
      if (ch === '"') {
        out += '\\"';
        continue;
      }
      out += ch;
      continue;
    }

    // Outside string literals
    if (ch === '"') {
      strDelim = '"';
      out += '"';
      continue;
    }
    if (ch === '“' || ch === '”') {
      strDelim = 'smart';
      out += '"';
      continue;
    }
    if (ch === '：') {
      out += ':';
      continue;
    }
    if (ch === '，') {
      out += ',';
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      // Strip single-line `//` comment outside strings
      let j = i + 2;
      while (j < src.length && src[j] !== '\n' && src[j] !== '\r') j += 1;
      i = j - 1;
      continue;
    }
    out += ch;
  }

  return out;
}

/**
 * Extracts a balanced JSON `{ ... }` sub-object starting at `openBraceIdx`,
 * strictly respecting ASCII double-quoted string literals and backslash escapes.
 * Returns `null` if the object is not closed before end of input.
 * @param {string} text
 * @param {number} openBraceIdx
 */
function extractBalancedJsonObjectAt(text, openBraceIdx) {
  if (!text || openBraceIdx < 0 || text[openBraceIdx] !== '{') return null;
  let inStr = false;
  let escaped = false;
  let depth = 0;

  for (let i = openBraceIdx; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return { text: text.slice(openBraceIdx, i + 1), endIndex: i };
      }
    }
  }
  return null;
}

const COMPLETE_JSON_LITERAL_RE =
  /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/;

/**
 * Finds the end index (inclusive) of a JSON string starting at `startIdx` (`"`), respecting `\` escapes.
 */
function findJsonStringEndIndex(str, startIdx) {
  if (!str || str[startIdx] !== '"') return -1;
  let esc = false;
  for (let i = startIdx + 1; i < str.length; i += 1) {
    const ch = str[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === '\\') {
      esc = true;
      continue;
    }
    if (ch === '"') return i;
  }
  return -1;
}

/**
 * Scans open `{` / `[` containers in `str` (outside double-quoted strings), tracking each open container's
 * `openIdx` and its latest top-level comma separator `lastSepIdx`.
 */
function scanOpenJsonContainers(str) {
  const containers = [];
  let inStr = false;
  let esc = false;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (inStr) {
      if (esc) {
        esc = false;
      } else if (ch === '\\') {
        esc = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === '{' || ch === '[') {
      containers.push({ type: ch, openIdx: i, lastSepIdx: i });
    } else if (ch === ',' && containers.length > 0) {
      containers[containers.length - 1].lastSepIdx = i;
    } else if (
      (ch === '}' && containers.length > 0 && containers[containers.length - 1].type === '{') ||
      (ch === ']' && containers.length > 0 && containers[containers.length - 1].type === '[')
    ) {
      containers.pop();
    }
  }
  return containers;
}

/**
 * Iteratively prunes incomplete trailing object/array entries left behind by `max_tokens` truncation
 * (e.g. `, "partialKey"` without colon, `, "key":` or `{"key":` without value, or partial literals like `tr` / `12.`),
 * so preceding completed entries (e.g. person #1 in a 2-person micro-batch) parse cleanly via `JSON.parse`.
 */
function pruneTruncatedJsonTrailingFragments(input) {
  let s = String(input || '').trimEnd();
  for (let pass = 0; pass < 32; pass += 1) {
    s = s.replace(/,\s*$/, '').trimEnd();
    const containers = scanOpenJsonContainers(s);
    if (containers.length === 0) break;
    const top = containers[containers.length - 1];
    const segStart = top.lastSepIdx;
    const isAfterComma = s[segStart] === ',';
    const cutIdx = isAfterComma ? segStart : segStart + 1;
    const tail = s.slice(segStart + 1).trim();

    if (!tail) {
      if (isAfterComma) {
        s = s.slice(0, segStart).trimEnd();
        continue;
      }
      break;
    }

    if (top.type === '{') {
      if (tail[0] !== '"') {
        s = s.slice(0, cutIdx).trimEnd();
        continue;
      }
      const keyEnd = findJsonStringEndIndex(tail, 0);
      if (keyEnd < 0) break;
      const afterKey = tail.slice(keyEnd + 1).trim();
      // Case 1: Dangling key with no colon (e.g. `, "partialKey"` or `{"partialKey"`)
      if (!afterKey) {
        s = s.slice(0, cutIdx).trimEnd();
        continue;
      }
      if (afterKey[0] !== ':') {
        s = s.slice(0, cutIdx).trimEnd();
        continue;
      }
      const afterColon = afterKey.slice(1).trim();
      // Case 2: Dangling colon with no value (e.g. `, "key":` or `{"key":`)
      if (!afterColon) {
        s = s.slice(0, cutIdx).trimEnd();
        continue;
      }
      // Case 3: Partial unquoted literal after colon (e.g. `, "ok": tr` or `, "n": 12.` or `, "n": -`)
      if (
        afterColon[0] !== '"' &&
        afterColon[0] !== '{' &&
        afterColon[0] !== '[' &&
        !COMPLETE_JSON_LITERAL_RE.test(afterColon)
      ) {
        s = s.slice(0, cutIdx).trimEnd();
        continue;
      }
      break;
    }

    // top.type === '['
    if (
      tail[0] !== '"' &&
      tail[0] !== '{' &&
      tail[0] !== '[' &&
      !COMPLETE_JSON_LITERAL_RE.test(tail)
    ) {
      s = s.slice(0, cutIdx).trimEnd();
      continue;
    }
    break;
  }
  return s.replace(/,\s*$/, '').trimEnd();
}

/**
 * Loose JSON repairer matching v0.28 + string-aware state machine + truncated tail pruner:
 * fixes structural Chinese quotes & fullwidth colons ONLY outside string literals,
 * strips `//` comments outside strings, fixes unquoted `35%`, trailing commas,
 * prunes truncated dangling keys/colons/partial literals, and auto-closes braces/brackets.
 * @param {string} raw
 * @returns {string}
 */
export function repairLooseJsonString(raw) {
  let s = String(raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  if (!s) return '';

  // Extract outermost JSON object `{...}` OR array `[...]` (whichever starts first) if surrounded by stray prose
  const firstBrace = s.indexOf('{');
  const firstBracket = s.indexOf('[');
  let firstJsonStart = -1;
  if (firstBrace >= 0 && firstBracket >= 0) {
    firstJsonStart = Math.min(firstBrace, firstBracket);
  } else if (firstBrace >= 0) {
    firstJsonStart = firstBrace;
  } else if (firstBracket >= 0) {
    firstJsonStart = firstBracket;
  }
  if (firstJsonStart > 0) s = s.slice(firstJsonStart);

  // State-machine pass: fix structural smart quotes, fullwidth colons, and `//` comments ONLY outside strings
  s = repairJsonStructureOutsideStrings(s);

  // Fix unquoted percentage numbers like `"唤醒": 35%` -> `"唤醒": 35`
  s = s.replace(/(:\s*)([+-]?\d+(?:\.\d+)?)\s*%/g, '$1$2');
  // Remove trailing commas before `}` or `]`
  s = s.replace(/,\s*([}\]])/g, '$1');

  // Step 1: Close any unclosed double-quoted string literal (stripping dangling trailing backslash)
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
    } else if (ch === '"') {
      inStr = true;
    }
  }
  if (inStr) {
    if (escaped && s.endsWith('\\')) {
      s = s.slice(0, -1);
    }
    s += '"';
  }

  // Step 2: Iteratively prune truncated trailing dangling keys / colons / partial literals BEFORE closing brackets
  s = pruneTruncatedJsonTrailingFragments(s);

  // Step 3: Recompute open container stack cleanly and close remaining `{` / `[`
  const openContainers = scanOpenJsonContainers(s);
  while (openContainers.length > 0) {
    const open = openContainers.pop();
    s += open.type === '{' ? '}' : ']';
  }
  s = s.replace(/,\s*([}\]])/g, '$1');
  return s;
}

/**
 * Rescues malformed `<MysticEyeData>` inner text via repaired JSON or scoped balanced-object extraction.
 * Independently rescues:
 *  1. Character blocks strictly scoped inside `"在场": { ... }` (excluding reserved keys, kebab-case IDs,
 *     and registered L2 widget IDs so widget payloads NEVER leak into `"在场"`).
 *  2. Properly closed `"l2Widgets": { ... }` sub-objects (or individually closed `"<widgetId>": { ... }`
 *     entries inside a truncated `"l2Widgets"` block), even when `"在场"` is absent or truncated.
 * @param {string} innerText
 */
export function rescueMalformedMysticEyeBlock(innerText) {
  const repaired = repairLooseJsonString(innerText);
  if (repaired) {
    try {
      const parsed = JSON.parse(repaired);
      if (parsed && typeof parsed === 'object') {
        if (!Array.isArray(parsed) || parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // fall through to partial scoped sub-object rescue
    }
  }

  const raw = repairJsonStructureOutsideStrings(String(innerText || ''));
  // If raw payload is a malformed/truncated top-level JSON array `[...]`, rescue all balanced object elements
  const trimmedRaw = raw.replace(/^\s*```(?:json)?\s*/i, '').trim();
  if (trimmedRaw.startsWith('[')) {
    const rescuedItems = [];
    let scanIdx = 1;
    while (scanIdx < trimmedRaw.length) {
      const objStart = trimmedRaw.indexOf('{', scanIdx);
      if (objStart < 0) break;
      const balancedItem = extractBalancedJsonObjectAt(trimmedRaw, objStart);
      if (!balancedItem) break;
      scanIdx = balancedItem.endIndex + 1;
      try {
        const obj = JSON.parse(repairLooseJsonString(balancedItem.text));
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          rescuedItems.push(obj);
        }
      } catch {
        // skip unrecoverable array element
      }
    }
    if (rescuedItems.length > 0) {
      return rescuedItems;
    }
  }
  const registeredWidgetIds = new Set(
    (typeof listL2Widgets === 'function' ? listL2Widgets({ side: 'all' }) : []).map((w) =>
      String(w?.id || '').trim()
    )
  );
  const kebabIdRe = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;

  // 1. Rescue character entries strictly scoped inside `"在场": { ... }`
  const rescuedPresent = {};
  const presentAnchor = raw.match(/"在场"\s*:\s*\{/);
  if (presentAnchor && typeof presentAnchor.index === 'number') {
    const presentOpenIdx = presentAnchor.index + presentAnchor[0].length - 1;
    const balancedPresent = extractBalancedJsonObjectAt(raw, presentOpenIdx);
    let presentSlice = '';
    if (balancedPresent) {
      presentSlice = balancedPresent.text.slice(1, -1);
    } else {
      const afterPresent = raw.slice(presentAnchor.index + presentAnchor[0].length);
      const nextSection = afterPresent.match(/"(?:气运补全|ext_panels|l2Widgets|userSystems)"\s*:/);
      presentSlice =
        nextSection && typeof nextSection.index === 'number'
          ? afterPresent.slice(0, nextSection.index)
          : afterPresent;
    }

    const entryKeyRe = /"([^"\n]{1,20})"\s*:\s*\{/g;
    let cursor = 0;
    let m;
    while ((m = entryKeyRe.exec(presentSlice)) !== null) {
      if (m.index < cursor) continue;
      const name = m[1].trim();
      const braceIdx = m.index + m[0].length - 1;
      const balancedChar = extractBalancedJsonObjectAt(presentSlice, braceIdx);
      if (!balancedChar) continue;
      cursor = balancedChar.endIndex + 1;
      if (
        !name ||
        name === '在场' ||
        isReservedNonCharSidecarKey(name) ||
        kebabIdRe.test(name) ||
        registeredWidgetIds.has(name)
      ) {
        continue;
      }
      const body = repairLooseJsonString(balancedChar.text);
      try {
        const obj = JSON.parse(body);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          rescuedPresent[name] = obj;
        }
      } catch {
        // ignore unrecoverable single block
      }
    }
  }

  // 2. Independently rescue closed `"l2Widgets": { ... }` (or closed individual widget sub-objects)
  const rescuedWidgets = {};
  const l2Anchor = raw.match(/"l2Widgets"\s*:\s*\{/);
  if (l2Anchor && typeof l2Anchor.index === 'number') {
    const l2OpenIdx = l2Anchor.index + l2Anchor[0].length - 1;
    const balancedL2 = extractBalancedJsonObjectAt(raw, l2OpenIdx);
    let wholeParsed = false;
    if (balancedL2) {
      try {
        const obj = JSON.parse(repairLooseJsonString(balancedL2.text));
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          for (const [wid, val] of Object.entries(obj)) {
            const cleanWid = String(wid || '').trim();
            if (!cleanWid || cleanWid.startsWith('$') || isReservedNonCharSidecarKey(cleanWid)) continue;
            if (val !== undefined) {
              rescuedWidgets[cleanWid] = val;
            }
          }
          wholeParsed = Object.keys(rescuedWidgets).length > 0;
        }
      } catch {
        // fall back to per-widget balanced scan below
      }
    }

    if (!wholeParsed) {
      const afterL2 = raw.slice(l2Anchor.index + l2Anchor[0].length);
      const nextRootSection = afterL2.match(/"(?:在场|气运补全|ext_panels|userSystems)"\s*:/);
      const l2Slice =
        nextRootSection && typeof nextRootSection.index === 'number'
          ? afterL2.slice(0, nextRootSection.index)
          : afterL2;

      const widKeyRe = /"([^"\n]{1,64})"\s*:\s*\{/g;
      let cursor = 0;
      let wm;
      while ((wm = widKeyRe.exec(l2Slice)) !== null) {
        if (wm.index < cursor) continue;
        const wid = wm[1].trim();
        const braceIdx = wm.index + wm[0].length - 1;
        const balancedEntry = extractBalancedJsonObjectAt(l2Slice, braceIdx);
        if (!balancedEntry) continue;
        cursor = balancedEntry.endIndex + 1;
        if (!wid || wid.startsWith('$') || wid === '在场' || isReservedNonCharSidecarKey(wid)) {
          continue;
        }
        try {
          const obj = JSON.parse(repairLooseJsonString(balancedEntry.text));
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
            rescuedWidgets[wid] = obj;
          }
        } catch {
          // ignore unrecoverable single widget entry
        }
      }
    }
  }

  // 3. Rescue top-level registered L2 widget IDs directly at root (e.g. `{"daoqu-yudie":{...}}`)
  for (const wid of registeredWidgetIds) {
    if (!wid || rescuedWidgets[wid]) continue;
    const topWidRe = new RegExp(`"${escapeRegExpLiteral(wid)}"\\s*:\\s*\\{`);
    const hit = raw.match(topWidRe);
    if (!hit || typeof hit.index !== 'number') continue;
    const openIdx = hit.index + hit[0].length - 1;
    const balanced = extractBalancedJsonObjectAt(raw, openIdx);
    const candidate = balanced ? balanced.text : raw.slice(openIdx);
    try {
      const obj = JSON.parse(repairLooseJsonString(candidate));
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        rescuedWidgets[wid] = obj;
      }
    } catch {
      // ignore unrecoverable widget entry
    }
  }

  if (Object.keys(rescuedPresent).length > 0 || Object.keys(rescuedWidgets).length > 0) {
    const out = { 在场: rescuedPresent, 气运补全: {}, ext_panels: {} };
    if (Object.keys(rescuedWidgets).length > 0) {
      out.l2Widgets = rescuedWidgets;
    }
    return out;
  }
  return null;
}

export const DAOQU_YUDIE_WHITELIST_KEYS = [
  'parts',
  'highlights',
  'toys',
  'tierLevel',
  'tierTitle',
  'sensitivityScore',
  'arousalCurrent',
  'arousalMax',
  'erosionScore',
  'chastityMark',
  'bodyFigure',
  'equippedSummary',
  'cravings',
  'servicePrefs',
  'pregnancyCount',
  'pregnancyStatus',
  'experienceCounters',
  'trainingLogs',
  'unlockedPlays',
  'targetKey',
  'targetName',
  'side',
  'updatedAt',
];

const DAOQU_YUDIE_WHITELIST_SET = new Set(DAOQU_YUDIE_WHITELIST_KEYS);
const DAOQU_YUDIE_CORE_TRIGGER_KEYS = new Set([
  'trainingLogs',
  'unlockedPlays',
  'sensitivityScore',
  'experienceCounters',
  'tierLevel',
  'arousalCurrent',
  'erosionScore',
  'toys',
]);

const BUILTIN_WIDGET_ALIAS_TO_ID = new Map([
  ['daoqu-yudie', 'daoqu-yudie'],
  ['道躯玉牒', 'daoqu-yudie'],
  ['玄牝灵枢', 'daoqu-yudie'],
  ['玄牝灵枢鉴', 'daoqu-yudie'],
  ['玉牒', 'daoqu-yudie'],
  ['xiuzhen-chat-group', 'xiuzhen-chat-group'],
  ['诸天聊天群', 'xiuzhen-chat-group'],
  ['真·诸天聊天群', 'xiuzhen-chat-group'],
  ['修真聊天群', 'xiuzhen-chat-group'],
  ['玉简群聊', 'xiuzhen-chat-group'],
]);

const UNSAFE_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function isDaoquReportObject(val) {
  if (!isPlainObject(val)) return false;
  if (val.parts && typeof val.parts === 'object') {
    return true;
  }
  for (const k of Object.keys(val)) {
    if (DAOQU_YUDIE_CORE_TRIGGER_KEYS.has(k)) return true;
  }
  return false;
}

function pickDaoquWhitelistFields(val) {
  if (!isPlainObject(val)) return {};
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (DAOQU_YUDIE_WHITELIST_SET.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function buildWidgetAliasLookupMap() {
  const map = new Map(BUILTIN_WIDGET_ALIAS_TO_ID);
  try {
    const list = typeof listL2Widgets === 'function' ? listL2Widgets({ side: 'all' }) : [];
    for (const w of Array.isArray(list) ? list : []) {
      const id = String(w?.id || '').trim();
      if (!id) continue;
      map.set(id, id);
      map.set(id.toLowerCase(), id);
      const title = String(w?.title || '').trim();
      if (title) map.set(title, id);
    }
  } catch {
    // ignore widget registry errors
  }
  return map;
}

/**
 * Resolves a raw widget ID or Chinese title/alias to its canonical registered L2 widget ID.
 * @param {string} rawKey
 * @param {Map<string, string> | null} [aliasMap]
 * @returns {string}
 */
export function resolveCanonicalL2WidgetId(rawKey, aliasMap = null) {
  const clean = String(rawKey || '').trim();
  if (!clean) return '';
  const map = aliasMap || buildWidgetAliasLookupMap();
  if (map.has(clean)) return map.get(clean);
  const lower = clean.toLowerCase();
  if (map.has(lower)) return map.get(lower);
  if (/^(?:道躯玉牒|玄牝灵枢鉴?|玉牒)$/.test(clean)) return 'daoqu-yudie';
  if (/^(?:真·)?(?:诸天聊天群|修真聊天群|玉简群聊)$/.test(clean)) return 'xiuzhen-chat-group';
  return '';
}

function deepMergeSidecarObjects(base, incoming) {
  if (!isPlainObject(incoming)) return incoming;
  if (!isPlainObject(base)) return { ...incoming };
  const out = { ...base };
  for (const [k, v] of Object.entries(incoming)) {
    if (UNSAFE_PATH_KEYS.has(k)) continue;
    if (isPlainObject(v) && isPlainObject(out[k])) {
      out[k] = deepMergeSidecarObjects(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function setNestedPathMerge(rootObj, segments, value) {
  if (!isPlainObject(rootObj)) return;
  const cleanSegs = (Array.isArray(segments) ? segments : [])
    .map((s) => String(s ?? '').trim())
    .filter((s) => s.length > 0 && !UNSAFE_PATH_KEYS.has(s));

  if (cleanSegs.length === 0) {
    if (isPlainObject(value)) {
      const merged = deepMergeSidecarObjects(rootObj, value);
      Object.assign(rootObj, merged);
    }
    return;
  }

  let cur = rootObj;
  for (let i = 0; i < cleanSegs.length - 1; i += 1) {
    const seg = cleanSegs[i];
    const nextSeg = cleanSegs[i + 1];
    if (nextSeg === '-') {
      if (!Array.isArray(cur[seg])) {
        cur[seg] = [];
      }
      cur[seg].push(value);
      return;
    }
    if (!isPlainObject(cur[seg])) {
      cur[seg] = {};
    }
    cur = cur[seg];
  }

  const last = cleanSegs[cleanSegs.length - 1];
  if (last === '-') return;
  if (isPlainObject(cur[last]) && isPlainObject(value)) {
    cur[last] = deepMergeSidecarObjects(cur[last], value);
  } else {
    cur[last] = value;
  }
}

function createEmptySidecarAccumulator() {
  return {
    在场: {},
    气运补全: {},
    ext_panels: {},
    l2Widgets: {},
    userSystems: {},
  };
}

function hasAnySidecarContent(obj) {
  if (!isPlainObject(obj)) return false;
  return (
    Object.keys(obj.在场 || {}).length > 0 ||
    Object.keys(obj.气运补全 || {}).length > 0 ||
    Object.keys(obj.ext_panels || {}).length > 0 ||
    Object.keys(obj.l2Widgets || {}).length > 0 ||
    Object.keys(obj.userSystems || {}).length > 0
  );
}

function mergeSidecarPayloads(base, incoming) {
  if (!isPlainObject(base)) return incoming || null;
  if (!isPlainObject(incoming)) return base;
  return {
    在场: deepMergeSidecarObjects(base.在场 || {}, incoming.在场 || {}),
    气运补全: deepMergeSidecarObjects(base.气运补全 || {}, incoming.气运补全 || {}),
    ext_panels: deepMergeSidecarObjects(base.ext_panels || {}, incoming.ext_panels || {}),
    l2Widgets: deepMergeSidecarObjects(base.l2Widgets || {}, incoming.l2Widgets || {}),
    userSystems: deepMergeSidecarObjects(base.userSystems || {}, incoming.userSystems || {}),
  };
}

function decodeJsonPointerPath(rawPath) {
  const str = String(rawPath || '').trim();
  if (!str) return [];
  const rawSegs = str.startsWith('/')
    ? str.slice(1).split('/')
    : str
        .replace(/\[['"]?([^\]]+)['"]?\]/g, '.$1')
        .split(/[./]+/);
  const decoded = rawSegs
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~').trim())
    .filter(Boolean);
  if (decoded[0] === 'stat_data' || decoded[0] === '$stat_data') {
    decoded.shift();
  }
  return decoded;
}

function resolveHeroDaoquTargetKey(value, batchHeroName = '', contextHeroName = '') {
  if (isPlainObject(value)) {
    const explicitKey = String(value.targetKey || '').trim();
    if (explicitKey) return explicitKey;
  }
  const fromVal = isPlainObject(value)
    ? String(value.targetName || value.姓名 || '').trim()
    : '';
  const candidate = [fromVal, String(batchHeroName || '').trim(), String(contextHeroName || '').trim()].find(
    (name) => name && name !== '未知' && name !== '无'
  );
  if (!candidate) return '主角';
  return candidate.startsWith('user::') ? candidate : `user::${candidate}`;
}

function applyOutOfBoundsPathEntry(acc, segments, value, ctx = {}) {
  if (!Array.isArray(segments) || segments.length === 0) return false;
  const aliasMap = ctx.aliasMap || buildWidgetAliasLookupMap();
  const root = segments[0];

  // 1. Explicit `/l2Widgets/<widOrAlias>[/...]`
  if (root === 'l2Widgets') {
    if (segments.length === 1 && isPlainObject(value)) {
      for (const [rawWid, wVal] of Object.entries(value)) {
        const cid = resolveCanonicalL2WidgetId(rawWid, aliasMap) || String(rawWid || '').trim();
        if (!cid || UNSAFE_PATH_KEYS.has(cid)) continue;
        setNestedPathMerge(acc.l2Widgets, [cid], wVal);
      }
      return true;
    }
    if (segments.length >= 2) {
      const cid = resolveCanonicalL2WidgetId(segments[1], aliasMap) || segments[1];
      const rest = segments.slice(2);
      if (rest.length >= 1 && resolveCanonicalL2WidgetId(rest[0], aliasMap) === cid) {
        rest.shift();
      }
      let nextVal = value;
      if (rest.length === 0 && isPlainObject(nextVal) && isPlainObject(nextVal[cid])) {
        nextVal = nextVal[cid];
      }
      setNestedPathMerge(acc.l2Widgets, [cid, ...rest], nextVal);
      return true;
    }
    return false;
  }

  // 2. Explicit `/userSystems/...` & `/ext_panels/...`
  if (root === 'userSystems' && segments.length >= 2) {
    setNestedPathMerge(acc.userSystems, segments.slice(1), value);
    return true;
  }
  if (root === 'ext_panels' && segments.length >= 2) {
    setNestedPathMerge(acc.ext_panels, segments.slice(1), value);
    return true;
  }

  // 3. Explicit `/在场/<charName>[/...]`
  if (root === '在场') {
    if (segments.length === 1 && isPlainObject(value)) {
      for (const [k, v] of Object.entries(value)) {
        const wid = resolveCanonicalL2WidgetId(k, aliasMap);
        if (wid && isPlainObject(v)) {
          setNestedPathMerge(acc.l2Widgets, [wid], v);
        } else if (!isReservedNonCharSidecarKey(k)) {
          setNestedPathMerge(acc.在场, [k], v);
        }
      }
      return true;
    }
    if (segments.length >= 2) {
      const wid = resolveCanonicalL2WidgetId(segments[1], aliasMap);
      if (wid) {
        setNestedPathMerge(acc.l2Widgets, [wid, ...segments.slice(2)], value);
        return true;
      }
      if (!isReservedNonCharSidecarKey(segments[1])) {
        setNestedPathMerge(acc.在场, segments.slice(1), value);
        return true;
      }
    }
    return false;
  }

  // 4. Direct top-level widget ID or Chinese alias (e.g. `/daoqu-yudie/夏婠婠`, `/道躯玉牒/夏婠婠`, `/诸天聊天群/...`)
  const topWid = resolveCanonicalL2WidgetId(root, aliasMap);
  if (topWid) {
    const rest = segments.slice(1);
    if (rest.length >= 1 && resolveCanonicalL2WidgetId(rest[0], aliasMap) === topWid) {
      rest.shift();
    }
    let nextVal = value;
    if (rest.length === 0 && isPlainObject(nextVal) && isPlainObject(nextVal[topWid])) {
      nextVal = nextVal[topWid];
    }
    setNestedPathMerge(acc.l2Widgets, [topWid, ...rest], nextVal);
    return true;
  }

  // 5. Character buckets: `/道侣/<名>/...`, `/人物/<名>/...`, `/灵宠/<名>/...`
  if ((root === '道侣' || root === '人物' || root === '灵宠') && segments.length >= 2) {
    const charName = segments[1];
    if (!charName || UNSAFE_PATH_KEYS.has(charName)) return false;

    // 5a. `/道侣/夏婠婠/道躯玉牒[/...]` or `/人物/玉皇/daoqu-yudie[/...]` (consume widget segment -> ZERO `.道躯玉牒` nesting!)
    if (segments.length >= 3) {
      const subWid = resolveCanonicalL2WidgetId(segments[2], aliasMap);
      if (subWid) {
        const rest = segments.slice(3);
        let nextVal = value;
        if (rest.length === 0 && isPlainObject(nextVal) && isPlainObject(nextVal[subWid])) {
          nextVal = nextVal[subWid];
        }
        setNestedPathMerge(acc.l2Widgets, [subWid, charName, ...rest], nextVal);
        return true;
      }
      // 5b. `/道侣/夏婠婠/<daoquWhitelistKey>[/...]` (e.g. `/道侣/夏婠婠/parts`, `/道侣/夏婠婠/unlockedPlays/-`)
      if (DAOQU_YUDIE_WHITELIST_SET.has(segments[2])) {
        setNestedPathMerge(acc.l2Widgets, ['daoqu-yudie', charName, ...segments.slice(2)], value);
        return true;
      }
      return false;
    }

    // 5c. `/道侣/夏婠婠` mixed character object containing out-of-bounds dao-body report fields -> strip ONLY 23-key whitelist!
    if (segments.length === 2 && isDaoquReportObject(value)) {
      const stripped = pickDaoquWhitelistFields(value);
      if (Object.keys(stripped).length > 0) {
        setNestedPathMerge(acc.l2Widgets, ['daoqu-yudie', charName], stripped);
        return true;
      }
    }
    return false;
  }

  // 6. Protagonist bucket: `/主角/<道躯玉牒|daoqu-yudie>[/...]`, `/主角/<whitelistKey>[/...]`, or `/主角` mixed object
  if (root === '主角') {
    const heroKey = resolveHeroDaoquTargetKey(value, ctx.batchHeroName, ctx.heroName);
    if (segments.length >= 2) {
      const subWid = resolveCanonicalL2WidgetId(segments[1], aliasMap);
      if (subWid) {
        if (subWid === 'daoqu-yudie') {
          setNestedPathMerge(acc.l2Widgets, ['daoqu-yudie', heroKey, ...segments.slice(2)], value);
        } else {
          setNestedPathMerge(acc.l2Widgets, [subWid, ...segments.slice(2)], value);
        }
        return true;
      }
      if (DAOQU_YUDIE_WHITELIST_SET.has(segments[1])) {
        setNestedPathMerge(acc.l2Widgets, ['daoqu-yudie', heroKey, ...segments.slice(1)], value);
        return true;
      }
      return false;
    }
    if (segments.length === 1 && isDaoquReportObject(value)) {
      const stripped = pickDaoquWhitelistFields(value);
      if (Object.keys(stripped).length > 0) {
        setNestedPathMerge(acc.l2Widgets, ['daoqu-yudie', heroKey], stripped);
        return true;
      }
    }
    return false;
  }

  // 7. Direct `char::<name>` / `user::<name>` path with dao-body payload
  if ((root.startsWith('char::') || root.startsWith('user::')) && (segments.length >= 2 || isDaoquReportObject(value))) {
    const wid = ctx.targetWidgetId || 'daoqu-yudie';
    setNestedPathMerge(acc.l2Widgets, [wid, ...segments], value);
    return true;
  }

  return false;
}

function foldJsonPatchArray(arr, acc, ctx = {}) {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  let batchHeroName = String(ctx.batchHeroName || '').trim();
  if (!batchHeroName) {
    for (const item of arr) {
      if (!isPlainObject(item) || typeof item.path !== 'string') continue;
      const segs = decodeJsonPointerPath(item.path);
      if (segs.length === 2 && segs[0] === '主角' && segs[1] === '姓名' && typeof item.value === 'string') {
        const n = item.value.trim();
        if (n && n !== '未知') {
          batchHeroName = n;
          break;
        }
      }
      if (segs.length === 1 && segs[0] === '主角' && isPlainObject(item.value) && typeof item.value.姓名 === 'string') {
        const n = item.value.姓名.trim();
        if (n && n !== '未知') {
          batchHeroName = n;
          break;
        }
      }
    }
  }

  let matchedAny = false;
  const runCtx = { ...ctx, batchHeroName };
  for (const item of arr) {
    if (!isPlainObject(item)) continue;
    const op = String(item.op || '').trim().toLowerCase();
    if (op !== 'add' && op !== 'replace') continue;
    if (typeof item.path !== 'string' || !item.path.trim()) continue;
    if (!Object.prototype.hasOwnProperty.call(item, 'value')) continue;
    const segs = decodeJsonPointerPath(item.path);
    if (applyOutOfBoundsPathEntry(acc, segs, item.value, runCtx)) {
      matchedAny = true;
    }
  }
  return matchedAny;
}

function extractBalancedJsonValueAt(text, startIdx) {
  let i = startIdx;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  if (i >= text.length) return null;
  const ch = text[i];

  if (ch === '{' || ch === '[') {
    const endIdx = findBalancedJsonEnd(text, i);
    const slice = endIdx > i ? text.slice(i, endIdx) : text.slice(i);
    try {
      return { value: JSON.parse(slice), endIndex: endIdx > i ? endIdx : text.length };
    } catch {
      try {
        const repaired = repairLooseJsonString(slice);
        if (repaired) {
          return { value: JSON.parse(repaired), endIndex: endIdx > i ? endIdx : text.length };
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  if (ch === '"' || ch === "'") {
    const quote = ch;
    let esc = false;
    for (let j = i + 1; j < text.length; j += 1) {
      const c = text[j];
      if (esc) {
        esc = false;
        continue;
      }
      if (c === '\\') {
        esc = true;
        continue;
      }
      if (c === quote) {
        const rawLit = text.slice(i + 1, j);
        return { value: rawLit, endIndex: j + 1 };
      }
    }
    return null;
  }

  // Primitive literal (number / boolean / null)
  const primMatch = text.slice(i).match(/^(true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
  if (primMatch) {
    try {
      return { value: JSON.parse(primMatch[1]), endIndex: i + primMatch[1].length };
    } catch {
      return null;
    }
  }
  return null;
}

function tryParseJsonArrayCandidatesFromBlock(blockText, acc, ctx) {
  const cleaned = String(blockText || '')
    .replace(/```(?:json|js|javascript)?\s*/gi, '')
    .replace(/```/g, '');
  let cursor = 0;
  let matched = false;
  while (cursor < cleaned.length) {
    const openIdx = cleaned.indexOf('[', cursor);
    if (openIdx < 0) break;
    const endIdx = findBalancedJsonEnd(cleaned, openIdx);
    const candidate = endIdx > openIdx ? cleaned.slice(openIdx, endIdx) : cleaned.slice(openIdx);
    cursor = endIdx > openIdx ? endIdx : cleaned.length;
    let parsedArr = null;
    try {
      parsedArr = JSON.parse(candidate);
    } catch {
      try {
        const repaired = repairLooseJsonString(candidate);
        if (repaired && repaired.startsWith('[')) {
          parsedArr = JSON.parse(repaired);
        }
      } catch {
        parsedArr = rescueMalformedMysticEyeBlock(candidate);
      }
    }
    if (Array.isArray(parsedArr) && parsedArr.length > 0) {
      if (foldJsonPatchArray(parsedArr, acc, ctx)) {
        matched = true;
      } else {
        const normalizedArr = normalizeParsedSidecarPayload(parsedArr, ctx);
        if (normalizedArr && hasAnySidecarContent(normalizedArr)) {
          const merged = mergeSidecarPayloads(acc, normalizedArr);
          Object.assign(acc, merged);
          matched = true;
        }
      }
    }
  }
  return matched;
}

function salvageLodashScriptCallsFromBlock(blockText, acc, ctx) {
  const src = String(blockText || '');
  const callRe = /_\.(?:set|assign)\(\s*(['"])([^'"]+)\1\s*,/g;
  let matched = false;
  let hit;
  while ((hit = callRe.exec(src)) !== null) {
    const rawPath = hit[2].trim();
    if (!rawPath) continue;
    const argStart = hit.index + hit[0].length;
    const extracted = extractBalancedJsonValueAt(src, argStart);
    if (!extracted) continue;
    const segs = decodeJsonPointerPath(rawPath);
    if (applyOutOfBoundsPathEntry(acc, segs, extracted.value, ctx)) {
      matched = true;
    }
  }
  return matched;
}

/**
 * Read-only salvage scanner for out-of-bounds sidecar / L2 widget data accidentally written into
 * `<UpdateVariable>...</UpdateVariable>` (including nested `<json_patch>`, raw JSON Patch `[...]`,
 * and `_.set` / `_.assign` script calls) OR standalone `<json_patch>...</json_patch>` blocks.
 * NEVER mutates original text or interferes with original-card MVU execution.
 * @param {string} rawText
 * @param {{ heroName?: string, targetWidgetId?: string }} [opts]
 * @returns {{ 在场: Record<string, any>, 气运补全: Record<string, any>, ext_panels: Record<string, any>, l2Widgets: Record<string, any>, userSystems: Record<string, any> } | null}
 */
export function salvageSidecarFromUpdateVarAndJsonPatch(rawText, opts = {}) {
  const src = String(rawText || '').replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '');
  if (!src) return null;

  const blocks = [];
  // 1. Collect all `<UpdateVariable>` blocks (closed + optional unclosed streaming tail)
  const closedUvRe = /<UpdateVariable\b[^>]*>([\s\S]*?)<\/UpdateVariable>/gi;
  let lastClosedEnd = 0;
  let m;
  while ((m = closedUvRe.exec(src)) !== null) {
    blocks.push(m[1]);
    lastClosedEnd = m.index + m[0].length;
  }
  const tailAfterUv = src.slice(lastClosedEnd);
  const unclosedUvMatch = tailAfterUv.match(/<UpdateVariable\b[^>]*>([\s\S]*)$/i);
  if (unclosedUvMatch && unclosedUvMatch[1]) {
    blocks.push(unclosedUvMatch[1]);
  }

  // 2. Collect standalone `<json_patch>` blocks outside `<UpdateVariable>`
  const outsideUv = src
    .replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable>/gi, '')
    .replace(/<UpdateVariable\b[^>]*>[\s\S]*$/i, '');
  const closedJpRe = /<json_patch\b[^>]*>([\s\S]*?)<\/json_patch>/gi;
  let lastJpEnd = 0;
  let jm;
  while ((jm = closedJpRe.exec(outsideUv)) !== null) {
    blocks.push(jm[1]);
    lastJpEnd = jm.index + jm[0].length;
  }
  const tailAfterJp = outsideUv.slice(lastJpEnd);
  const unclosedJpMatch = tailAfterJp.match(/<json_patch\b[^>]*>([\s\S]*)$/i);
  if (unclosedJpMatch && unclosedJpMatch[1]) {
    blocks.push(unclosedJpMatch[1]);
  }

  if (blocks.length === 0) return null;

  const acc = createEmptySidecarAccumulator();
  const aliasMap = buildWidgetAliasLookupMap();
  const ctx = {
    aliasMap,
    heroName: String(opts?.heroName || '').trim(),
    targetWidgetId: String(opts?.targetWidgetId || '').trim(),
  };

  for (const block of blocks) {
    // Also inspect inner `<json_patch>` blocks cleanly first (if present inside `<UpdateVariable>`)
    const innerJpMatches = Array.from(block.matchAll(/<json_patch\b[^>]*>([\s\S]*?)(?:<\/json_patch>|$)/gi));
    if (innerJpMatches.length > 0) {
      for (const hit of innerJpMatches) {
        tryParseJsonArrayCandidatesFromBlock(hit[1], acc, ctx);
      }
      const outsideInnerJp = block.replace(/<json_patch\b[^>]*>[\s\S]*?(?:<\/json_patch>|$)/gi, '');
      tryParseJsonArrayCandidatesFromBlock(outsideInnerJp, acc, ctx);
      salvageLodashScriptCallsFromBlock(outsideInnerJp, acc, ctx);
    } else {
      tryParseJsonArrayCandidatesFromBlock(block, acc, ctx);
      salvageLodashScriptCallsFromBlock(block, acc, ctx);
    }
  }

  return hasAnySidecarContent(acc) ? acc : null;
}

/**
 * Fallback extractor when legacy replies embedded character notes inside `<UpdateVariable>` comments.
 * @param {string} rawText
 */
export function extractLegacyInsightFromUpdateVar(rawText) {
  const src = String(rawText || '');
  const m = src.match(/<UpdateVariable[^>]*>([\s\S]*?)<\/UpdateVariable>/i);
  if (!m) return null;
  const present = {};
  const setRe = /_\.set\(\s*['"](?:道侣|人物|灵宠)\.([^.'"]+)\.心声['"]\s*,\s*['"]([^'"]+)['"]\s*\)/g;
  for (const hit of m[1].matchAll(setRe)) {
    const cName = hit[1].trim();
    const voice = hit[2].trim();
    if (cName && voice) {
      present[cName] = { 状态简评: voice };
    }
  }
  return Object.keys(present).length > 0
    ? { 在场: present, 气运补全: {}, ext_panels: {}, l2Widgets: {}, userSystems: {} }
    : null;
}

export const NON_CHAR_SIDECAR_META_KEYS = new Set([
  'userSystems',
  'l2Widgets',
  'ext_panels',
  '气运补全',
  '$meta',
]);

function isReservedNonCharSidecarKey(key) {
  const clean = String(key || '').trim();
  if (!clean || clean.startsWith('$')) return true;
  return NON_CHAR_SIDECAR_META_KEYS.has(clean);
}

function escapeRegExpLiteral(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getRegisteredL2WidgetIds() {
  try {
    const list = typeof listL2Widgets === 'function' ? listL2Widgets({ side: 'all' }) : [];
    return Array.from(
      new Set(
        (Array.isArray(list) ? list : [])
          .map((w) => String(w?.id || '').trim())
          .filter(Boolean)
      )
    );
  } catch {
    return [];
  }
}

function getBareSidecarRegexes() {
  const baseKeys = [
    '在场',
    '气运补全',
    'ext_panels',
    'l2Widgets',
    'userSystems',
    'daoqu-yudie',
    '道躯玉牒',
    '玄牝灵枢',
    '玄牝灵枢鉴',
    'xiuzhen-chat-group',
    '诸天聊天群',
  ];
  const widgetIds = getRegisteredL2WidgetIds();
  const alt = Array.from(new Set([...baseKeys, ...widgetIds]))
    .map(escapeRegExpLiteral)
    .join('|');
  return {
    startRe: new RegExp(`^\\{\\s*"(?:${alt})"\\s*:`),
    inlineRe: new RegExp(`\\{\\s*"(?:${alt})"\\s*:`),
    globalRe: new RegExp(`\\{\\s*"(?:${alt})"\\s*:`, 'g'),
    htmlTailRe: new RegExp(
      `(?:<br\\s*\\/?>|\\r?\\n|\\s)*(?:<code\\b[^>]*>\\s*)?(\\{\\s*(?:&quot;|")?(?:${alt})(?:&quot;|")?\\s*:[\\s\\S]*)$`,
      'i'
    ),
  };
}

/**
 * Normalizes a parsed sidecar object or top-level JSON array into the unified sidecar envelope.
 * @param {any} parsed
 * @param {{ aliasMap?: Map<string, string> | null, heroName?: string, targetWidgetId?: string }} [opts]
 */
export function normalizeParsedSidecarPayload(parsed, opts = {}) {
  if (!parsed || typeof parsed !== 'object') return null;
  const aliasMap = opts?.aliasMap || buildWidgetAliasLookupMap();

  // Support top-level & inner JSON arrays:
  //  - JSON Patch array `[{ "op": "replace", "path": "...", "value": ... }]`
  //  - Object array `[{ "daoqu-yudie": {...} }]` / `[{ "道躯玉牒": {...} }]` / `[{ "在场": {...} }]`
  //  - Prefixed target array `[{ "char::名": {...} }]` or bare dao-body report elements
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return null;
    const acc = createEmptySidecarAccumulator();
    const foldCtx = {
      aliasMap,
      heroName: String(opts?.heroName || '').trim(),
      targetWidgetId: String(opts?.targetWidgetId || '').trim(),
    };
    foldJsonPatchArray(parsed, acc, foldCtx);

    for (const el of parsed) {
      if (!isPlainObject(el)) continue;
      if (typeof el.op === 'string' && typeof el.path === 'string') continue;

      const keys = Object.keys(el);
      if (keys.length === 0) continue;

      const hasStandardOrWidgetRoot = keys.some(
        (k) =>
          k === '在场' ||
          k === '气运补全' ||
          k === 'ext_panels' ||
          k === 'l2Widgets' ||
          k === 'userSystems' ||
          Boolean(resolveCanonicalL2WidgetId(k, aliasMap))
      );
      if (hasStandardOrWidgetRoot) {
        const sub = normalizeParsedSidecarPayload(el, foldCtx);
        if (sub) {
          const merged = mergeSidecarPayloads(acc, sub);
          Object.assign(acc, merged);
        }
        continue;
      }

      const allPrefixedTargets = keys.every(
        (k) => (k.startsWith('char::') || k.startsWith('user::')) && isPlainObject(el[k])
      );
      if (allPrefixedTargets) {
        const wid = foldCtx.targetWidgetId || 'daoqu-yudie';
        for (const [tk, tv] of Object.entries(el)) {
          setNestedPathMerge(acc.l2Widgets, [wid, tk], tv);
        }
        continue;
      }

      if (isDaoquReportObject(el)) {
        const wid = foldCtx.targetWidgetId || 'daoqu-yudie';
        const targetKey =
          String(el.targetKey || el.targetName || el.姓名 || '').trim() ||
          (el.side === 'user' ? resolveHeroDaoquTargetKey(el, '', foldCtx.heroName) : '');
        if (targetKey) {
          setNestedPathMerge(acc.l2Widgets, [wid, targetKey], el);
        } else if (foldCtx.targetWidgetId) {
          setNestedPathMerge(acc.l2Widgets, [wid], el);
        }
      }
    }

    return hasAnySidecarContent(acc) ? acc : null;
  }

  const rawPresent = isPlainObject(parsed.在场) ? parsed.在场 : {};
  const cleanPresent = {};
  const hoistedL2Widgets = {};
  if (isPlainObject(parsed.l2Widgets)) {
    for (const [rawWid, wVal] of Object.entries(parsed.l2Widgets)) {
      const cid = resolveCanonicalL2WidgetId(rawWid, aliasMap) || String(rawWid || '').trim();
      if (!cid || UNSAFE_PATH_KEYS.has(cid)) continue;
      let nextVal = wVal;
      if (isPlainObject(nextVal) && isPlainObject(nextVal[cid])) {
        nextVal = nextVal[cid];
      }
      hoistedL2Widgets[cid] = isPlainObject(hoistedL2Widgets[cid])
        ? deepMergeSidecarObjects(hoistedL2Widgets[cid], nextVal)
        : nextVal;
    }
  }
  const hoistedUserSystems = isPlainObject(parsed.userSystems) ? { ...parsed.userSystems } : {};

  // Auto-hoist top-level registered L2 widget IDs & Chinese aliases (e.g. `{"daoqu-yudie": {...}}` / `{"道躯玉牒": {...}}`) into `l2Widgets[id]`
  for (const [rootKey, rootVal] of Object.entries(parsed)) {
    const cleanRootKey = String(rootKey || '').trim();
    const cid = resolveCanonicalL2WidgetId(cleanRootKey, aliasMap);
    if (cid && isPlainObject(rootVal)) {
      const unwrapped = isPlainObject(rootVal[cid]) ? rootVal[cid] : rootVal;
      const existing = hoistedL2Widgets[cid];
      hoistedL2Widgets[cid] = isPlainObject(existing)
        ? deepMergeSidecarObjects(unwrapped, existing)
        : unwrapped;
    }
  }

  for (const [k, v] of Object.entries(rawPresent)) {
    if (k === 'l2Widgets' && isPlainObject(v)) {
      for (const [rawWid, wVal] of Object.entries(v)) {
        const cid = resolveCanonicalL2WidgetId(rawWid, aliasMap) || String(rawWid || '').trim();
        if (!cid || UNSAFE_PATH_KEYS.has(cid)) continue;
        hoistedL2Widgets[cid] = isPlainObject(hoistedL2Widgets[cid])
          ? deepMergeSidecarObjects(hoistedL2Widgets[cid], wVal)
          : wVal;
      }
      continue;
    }
    if (k === 'userSystems' && isPlainObject(v)) {
      Object.assign(hoistedUserSystems, v);
      continue;
    }
    const cid = resolveCanonicalL2WidgetId(k, aliasMap);
    if (cid && isPlainObject(v)) {
      const existing = hoistedL2Widgets[cid];
      hoistedL2Widgets[cid] = isPlainObject(existing)
        ? deepMergeSidecarObjects(v, existing)
        : v;
      continue;
    }
    if (isReservedNonCharSidecarKey(k)) continue;
    cleanPresent[k] = v;
  }

  return {
    在场: cleanPresent,
    气运补全: isPlainObject(parsed.气运补全) ? parsed.气运补全 : {},
    ext_panels: isPlainObject(parsed.ext_panels) ? parsed.ext_panels : {},
    l2Widgets: hoistedL2Widgets,
    userSystems: hoistedUserSystems,
  };
}

function extractTrailingBareSidecarJson(strippedThink, opts = {}) {
  const src = String(strippedThink || '');
  const { globalRe } = getBareSidecarRegexes();
  const matches = Array.from(src.matchAll(globalRe));

  for (let idx = matches.length - 1; idx >= 0; idx -= 1) {
    const startIdx = matches[idx].index;
    if (typeof startIdx !== 'number') continue;
    const endIdx = findBalancedJsonEnd(src, startIdx);
    const candidate = endIdx > startIdx ? src.slice(startIdx, endIdx) : src.slice(startIdx);
    const trailingAfter = endIdx > startIdx ? src.slice(endIdx).replace(/```/g, '').trim() : '';
    if (endIdx > startIdx && trailingAfter.length > 0) continue;

    let parsed = null;
    try {
      parsed = JSON.parse(candidate);
    } catch {
      parsed = rescueMalformedMysticEyeBlock(candidate);
    }
    const normalized = normalizeParsedSidecarPayload(parsed, opts);
    if (normalized && hasAnySidecarContent(normalized)) return normalized;
  }

  // Also support trailing bare top-level JSON array (e.g. `[{"daoqu-yudie":{...}}]` or `[{"char::名":{...}}]`)
  const cleanedTail = src
    .replace(/<UpdateVariable\b[^>]*>[\s\S]*?(?:<\/UpdateVariable>|$)/gi, '')
    .replace(/<json_patch\b[^>]*>[\s\S]*?(?:<\/json_patch>|$)/gi, '');
  const bareArrRe = /\[\s*\{/g;
  const arrMatches = Array.from(cleanedTail.matchAll(bareArrRe));
  for (let idx = arrMatches.length - 1; idx >= 0; idx -= 1) {
    const startIdx = arrMatches[idx].index;
    if (typeof startIdx !== 'number') continue;
    const endIdx = findBalancedJsonEnd(cleanedTail, startIdx);
    const candidate = endIdx > startIdx ? cleanedTail.slice(startIdx, endIdx) : cleanedTail.slice(startIdx);
    const trailingAfter = endIdx > startIdx ? cleanedTail.slice(endIdx).replace(/```/g, '').trim() : '';
    if (endIdx > startIdx && trailingAfter.length > 0) continue;

    let parsed = null;
    try {
      parsed = JSON.parse(candidate);
    } catch {
      parsed = rescueMalformedMysticEyeBlock(candidate);
    }
    const normalized = normalizeParsedSidecarPayload(parsed, opts);
    if (normalized && hasAnySidecarContent(normalized)) return normalized;
  }

  return null;
}

function parseMysticEyeSidecarDetailed(rawText, opts = {}) {
  const src = String(rawText || '');
  const strippedThink = src.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '');

  // Always run read-only `<UpdateVariable>` / `<json_patch>` out-of-bounds salvage in parallel
  const salvaged = salvageSidecarFromUpdateVarAndJsonPatch(strippedThink, opts);

  let primary = null;
  let primarySource = 'none';

  if (SIDE_TAG_OPEN_RE.test(strippedThink)) {
    const closedMatches = Array.from(
      strippedThink.matchAll(
        /<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)\b[^>]*>([\s\S]*?)<\/(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)>/gi
      )
    );

    let rawInner = '';
    if (closedMatches.length > 0) {
      rawInner = closedMatches[closedMatches.length - 1][1];
    } else {
      const openMatch = strippedThink.match(/<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)\b[^>]*>([\s\S]*)$/i);
      if (openMatch) rawInner = openMatch[1];
    }

    const trimmed = String(rawInner || '')
      .replace(/^\s*```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();

    if (trimmed) {
      let parsed = null;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = rescueMalformedMysticEyeBlock(trimmed);
      }
      const normalized = normalizeParsedSidecarPayload(parsed, opts);
      if (normalized) {
        primary = normalized;
        primarySource = 'tag';
      }
    }
  } else {
    const bareParsed = extractTrailingBareSidecarJson(strippedThink, opts);
    if (bareParsed) {
      primary = bareParsed;
      primarySource = 'bare-json';
    }
  }

  if (primary && salvaged) {
    // Explicit `<MysticEyeData>` / bare sidecar takes precedence over salvaged `<UpdateVariable>` fields
    return {
      parsed: mergeSidecarPayloads(salvaged, primary),
      source: primarySource,
    };
  }
  if (primary) {
    return { parsed: primary, source: primarySource };
  }
  if (salvaged) {
    const legacy = extractLegacyInsightFromUpdateVar(strippedThink);
    return {
      parsed: legacy ? mergeSidecarPayloads(legacy, salvaged) : salvaged,
      source: 'update-var-salvage',
    };
  }

  const legacy = extractLegacyInsightFromUpdateVar(strippedThink);
  return legacy ? { parsed: legacy, source: 'legacy-update-var' } : { parsed: null, source: 'none' };
}

/**
 * Parses `<MysticEyeData>{...}|[...]</MysticEyeData>` (alias tags `<mystic_eye_data>` / `<daoyuan_qiyun>`,
 * unclosed streaming tails, trailing bare sidecar JSON/array, AND read-only `<UpdateVariable>` / `<json_patch>`
 * out-of-bounds salvage) with loose JSON repair & rescue.
 * @param {string} rawText
 * @param {{ heroName?: string, targetWidgetId?: string }} [opts]
 * @returns {{ 在场: Record<string, any>, 气运补全: Record<string, string>, ext_panels: Record<string, any>, l2Widgets: Record<string, any>, userSystems: Record<string, any> } | null}
 */
export function parseMysticEyeSidecarFromText(rawText, opts = {}) {
  return parseMysticEyeSidecarDetailed(rawText, opts).parsed;
}

/**
 * Collects sidecar insights up to 60 floors back with Swipe-level caching (`chatItem.extra.nyp_mystic_eye`).
 * Strictly filters out non-character reserved meta-keys (`userSystems`, `l2Widgets`, `$*`) from `在场`
 * so L2 widget payloads are NEVER misrendered as fake NPCs in the Left Pane.
 * Also reports `latestFloorHasSidecar` strictly for the latest non-user floor's own genuine sidecar
 * (`<MysticEyeData>` tag or trailing bare sidecar JSON — NEVER historical 60-floor merges or `<UpdateVariable>` fallback).
 * @param {any[]} chatArr
 * @param {number} maxIdx
 * @param {number} [lookbackDepth]
 * @returns {{ 在场: Record<string, any>, 气运补全: Record<string, any>, ext_panels: Record<string, any>, l2Widgets: Record<string, any>, userSystems: Record<string, any>, latestFloorL2Widgets: Record<string, any>, latestFloorUserSystems: Record<string, any>, latestFloorNames: string[], latestFloorHasSidecar: boolean }}
 */
export function collectRecentCharacterSidecars(chatArr, maxIdx, lookbackDepth = 60) {
  if (!Array.isArray(chatArr) || chatArr.length === 0) {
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
  const safeMax = Math.max(0, Math.min(chatArr.length - 1, Number(maxIdx)));
  const minScan = Math.max(0, safeMax - Math.max(1, lookbackDepth));

  let latestNonUserIdx = -1;
  for (let i = safeMax; i >= 0; i -= 1) {
    if (chatArr[i] && !chatArr[i].is_user) {
      latestNonUserIdx = i;
      break;
    }
  }

  const mergedPresent = {};
  const mergedBackfill = {};
  const mergedExtPanels = {};
  const mergedL2Widgets = {};
  const mergedUserSystems = {};
  let latestFloorL2Widgets = {};
  let latestFloorUserSystems = {};
  let latestFloorNames = [];
  let latestFloorHasSidecar = false;
  let lastKnownHeroName = '';

  for (let i = minScan; i <= safeMax; i += 1) {
    const msg = chatArr[i];
    if (!msg || msg.is_user) continue;
    const swipeId = Number.isFinite(Number(msg.swipe_id)) ? Number(msg.swipe_id) : 0;
    const mesText = String(msg.mes || '');

    const heroNameFromFloor = String(
      safeVal(msg?.variables?.[swipeId]?.stat_data?.主角?.姓名) ||
        safeVal(msg?.variables?.[0]?.stat_data?.主角?.姓名) ||
        ''
    ).trim();
    if (heroNameFromFloor && heroNameFromFloor !== '未知' && heroNameFromFloor !== '无') {
      lastKnownHeroName = heroNameFromFloor;
    }
    const effectiveHeroName = heroNameFromFloor || lastKnownHeroName;
    const detailed = parseMysticEyeSidecarDetailed(mesText, { heroName: effectiveHeroName });
    let parsed = detailed.parsed;
    if (parsed) {
      if (i === latestNonUserIdx) {
        if (detailed.source === 'tag' || detailed.source === 'bare-json') {
          latestFloorHasSidecar = true;
        } else if (
          detailed.source === 'update-var-salvage' &&
          Object.keys(parsed.在场 || {}).filter((k) => !isReservedNonCharSidecarKey(k)).length > 0
        ) {
          latestFloorHasSidecar = true;
        }
      }
      // Cache per-swipe inside `msg.extra.nyp_mystic_eye` (non-invasive metadata cache)
      try {
        if (!msg.extra || typeof msg.extra !== 'object') msg.extra = {};
        if (!msg.extra.nyp_mystic_eye || typeof msg.extra.nyp_mystic_eye !== 'object') {
          msg.extra.nyp_mystic_eye = {};
        }
        msg.extra.nyp_mystic_eye[String(swipeId)] = parsed;
      } catch {
        // ignore frozen chat item
      }
    } else if (msg?.extra?.nyp_mystic_eye?.[String(swipeId)]) {
      parsed = msg.extra.nyp_mystic_eye[String(swipeId)];
    }

    if (!parsed) continue;
    const namesHere = Object.keys(parsed.在场 || {}).filter((k) => !isReservedNonCharSidecarKey(k));
    if (namesHere.length > 0) latestFloorNames = namesHere;

    for (const [cName, cVal] of Object.entries(parsed.在场 || {})) {
      if (isReservedNonCharSidecarKey(cName)) continue;
      if (!cVal || typeof cVal !== 'object') continue;
      mergedPresent[cName] = {
        ...(mergedPresent[cName] || {}),
        ...cVal,
      };
    }
    Object.assign(mergedBackfill, parsed.气运补全 || {});
    Object.assign(mergedExtPanels, parsed.ext_panels || {});
    if (parsed.l2Widgets && typeof parsed.l2Widgets === 'object') {
      Object.assign(mergedL2Widgets, parsed.l2Widgets);
      if (i === latestNonUserIdx) {
        latestFloorL2Widgets = { ...parsed.l2Widgets };
      }
    }
    if (parsed.userSystems && typeof parsed.userSystems === 'object') {
      Object.assign(mergedUserSystems, parsed.userSystems);
      if (i === latestNonUserIdx) {
        latestFloorUserSystems = { ...parsed.userSystems };
      }
    }
  }

  return {
    在场: mergedPresent,
    气运补全: mergedBackfill,
    ext_panels: mergedExtPanels,
    l2Widgets: mergedL2Widgets,
    userSystems: mergedUserSystems,
    latestFloorL2Widgets,
    latestFloorUserSystems,
    latestFloorNames,
    latestFloorHasSidecar,
  };
}

/**
 * Strips `<MysticEyeData>` / `<mystic_eye_data>` / `<daoyuan_qiyun>` blocks AND trailing bare sidecar JSON
 * (`{"在场":...}`, `{"气运补全":...}`, `{"ext_panels":...}`, `{"l2Widgets":...}`, `{"userSystems":...}`,
 * plus any registered top-level L2 widget ID) from transient prompt strings without ever touching story prose.
 * @param {string} text
 */
export function stripMysticEyeBlocksFromText(text) {
  let out = String(text ?? '');
  if (SIDE_TAG_OPEN_RE.test(out)) {
    out = out.replace(SIDE_TAG_BLOCK_RE, '').replace(SIDE_TAG_UNCLOSED_RE, '').trim();
  }
  const { globalRe } = getBareSidecarRegexes();
  const bareMatches = Array.from(out.matchAll(globalRe));
  if (bareMatches.length > 0) {
    for (let idx = bareMatches.length - 1; idx >= 0; idx -= 1) {
      const startIdx = bareMatches[idx].index;
      if (typeof startIdx !== 'number') continue;
      const endIdx = findBalancedJsonEnd(out, startIdx);
      const trailingAfter = endIdx > startIdx ? out.slice(endIdx).replace(/```/g, '').trim() : '';
      if (endIdx > startIdx && trailingAfter.length > 0) continue;
      const prefix = out
        .slice(0, startIdx)
        .replace(/```(?:json)?\s*$/i, '')
        .trimEnd();
      out = prefix;
      break;
    }
  }
  return out;
}

/**
 * Safely sanitizes transient `evData.chat` inside `CHAT_COMPLETION_PROMPT_READY`:
 *  1. Runs ONLY when `isDaoyuanActive === true` for stripping `<MysticEyeData>` blocks & trailing bare sidecar JSON.
 *  2. Handles BOTH `typeof msg.content === 'string'` AND multimodal `Array.isArray(msg.content)`
 *     (leaving image/non-text parts untouched).
 *  3. Removes `<Daoyuan_MysticEye_Rule>` messages if non-Daoyuan or during extra-model analysis.
 *  4. NEVER touches `context.chat[i].mes` persistent history!
 * @param {any} evData
 * @param {boolean} isDaoyuanActive
 * @param {boolean} isExtraAnalysis
 * @param {boolean} [enablePromptInjection]
 */
export function sanitizeTransientPromptChat(
  evData,
  isDaoyuanActive,
  isExtraAnalysis = false,
  enablePromptInjection = true
) {
  if (!evData || !Array.isArray(evData.chat)) return false;
  let changed = false;
  const { inlineRe } = getBareSidecarRegexes();

  for (let i = evData.chat.length - 1; i >= 0; i -= 1) {
    const msg = evData.chat[i];
    if (!msg) continue;

    if (typeof msg.content === 'string') {
      if (msg.content.includes('<Daoyuan_MysticEye_Rule>')) {
        if (!evData.dryRun && (!isDaoyuanActive || isExtraAnalysis || !enablePromptInjection)) {
          evData.chat.splice(i, 1);
          changed = true;
        }
        continue;
      }
      if (
        isDaoyuanActive &&
        (SIDE_TAG_OPEN_RE.test(msg.content) || inlineRe.test(msg.content))
      ) {
        const nextText = stripMysticEyeBlocksFromText(msg.content);
        if (nextText !== msg.content) {
          msg.content = nextText;
          changed = true;
        }
      }
    } else if (Array.isArray(msg.content)) {
      const isRuleMsg = msg.content.some(
        (part) => part && typeof part.text === 'string' && part.text.includes('<Daoyuan_MysticEye_Rule>')
      );
      if (isRuleMsg) {
        if (!evData.dryRun && (!isDaoyuanActive || isExtraAnalysis || !enablePromptInjection)) {
          evData.chat.splice(i, 1);
          changed = true;
        }
        continue;
      }
      if (isDaoyuanActive) {
        for (const part of msg.content) {
          if (
            part &&
            typeof part.text === 'string' &&
            (SIDE_TAG_OPEN_RE.test(part.text) || inlineRe.test(part.text))
          ) {
            const nextPart = stripMysticEyeBlocksFromText(part.text);
            if (nextPart !== part.text) {
              part.text = nextPart;
              changed = true;
            }
          }
        }
      }
    }
  }
  return changed;
}

function toProtocolFortuneSet(val) {
  if (!val) return new Set();
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val.map((s) => String(s || '').trim()).filter(Boolean));
  return new Set();
}

/**
 * Selects at most `MAX_S2_EXT_PANEL_SLOTS` (3) active S2 dynamic-list system fortunes,
 * skipping any fortune superseded by an unlocked external User L2 widget so prompt generation
 * delegates cleanly to the widget's own single-channel `sidecarSpec`.
 */
export function selectFocusedS2Fortunes(qiyunMap, focusedFortuneName = '', opts = {}) {
  const entries = qiyunMap && typeof qiyunMap === 'object' ? Object.entries(qiyunMap) : [];
  const supersededUserSet =
    opts && opts.supersededUserFortunes !== undefined
      ? toProtocolFortuneSet(opts.supersededUserFortunes)
      : resolveSupersededFortuneSets({ 主角: { 气运: qiyunMap } }, opts).supersededUserFortunes;
  const candidates = [];

  for (const [qName, qVal] of entries) {
    if (!qName || qName.startsWith('$') || isQiyunItemSuppressed(qVal)) continue;
    if (supersededUserSet.has(qName)) continue;
    const spec = resolveUserSystemSpec(qName, safeVal(qVal?.效果));
    if (spec && spec.protocolTier === 'S2' && spec.s2Hint) {
      candidates.push(spec);
    }
  }

  if (focusedFortuneName) {
    candidates.sort((a, b) => {
      if (a.name === focusedFortuneName) return -1;
      if (b.name === focusedFortuneName) return 1;
      return 0;
    });
  }

  return candidates.slice(0, MAX_S2_EXT_PANEL_SLOTS);
}

/**
 * Builds the compact S0/S1/S2 `<MysticEyeData>` instruction prompt for the current turn.
 */
export function buildS012MysticEyePrompt(statData, opts = {}) {
  const qiyunMap = statData?.主角?.气运;
  if (!qiyunMap || typeof qiyunMap !== 'object') return '';

  const heroGender = String(safeVal(statData?.主角?.性别) || '未知').trim();
  const heroIsFemale = /女|坤|雌|female/i.test(heroGender) && !/男/.test(heroGender);

  const liveSupersede = resolveSupersededFortuneSets(statData, opts);
  const supersededUserSet =
    opts && opts.supersededUserFortunes !== undefined
      ? toProtocolFortuneSet(opts.supersededUserFortunes)
      : liveSupersede.supersededUserFortunes;
  const supersededCharSet =
    opts && opts.supersededCharFortunes !== undefined
      ? toProtocolFortuneSet(opts.supersededCharFortunes)
      : liveSupersede.supersededCharFortunes;

  let hasStarOrbit = false;
  const activeDomains = new Set();
  const missingEffectNames = [];

  for (const [qName, qVal] of Object.entries(qiyunMap)) {
    if (!qName || qName.startsWith('$') || isQiyunItemSuppressed(qVal)) continue;
    if (qName === '好感度显示' || qName === '真·好感度显示') {
      hasStarOrbit = true;
    }
    if (!supersededCharSet.has(qName)) {
      for (const dom of resolveFortuneVisionDomains(qName, safeVal(qVal?.效果))) {
        activeDomains.add(dom);
      }
    }
    if (!String(safeVal(qVal?.效果) || '').trim()) {
      missingEffectNames.push(qName);
    }
  }

  const s2Focused = selectFocusedS2Fortunes(qiyunMap, opts.focusedSystemFortune || '', {
    supersededUserFortunes: supersededUserSet,
  });

  if (!hasStarOrbit && activeDomains.size === 0 && s2Focused.length === 0 && missingEffectNames.length === 0) {
    return '';
  }

  const s1FieldHints = [];
  if (hasStarOrbit) {
    s1FieldHints.push('"性别","模式"("情缘"|"交涉"),"唤醒"(0~100),"状态简评","印记"');
  }
  if (activeDomains.has('obsession')) s1FieldHints.push('"隐藏执念"');
  if (activeDomains.has('acupoint')) s1FieldHints.push('"弱点识破"(["部位｜反应（倍率·破绽简析）"])');
  if (activeDomains.has('seethrough')) s1FieldHints.push('"弱点看破","破防建议"');
  if (activeDomains.has('spoiler')) s1FieldHints.push('"剧本剧透"(["事件｜时机与机缘"])');
  if (activeDomains.has('appraisal')) {
    s1FieldHints.push(
      heroIsFemale
        ? '"灵根鉴识"(["乾阳本源/仙姿灵骨品鉴条目"])'
        : '"灵根鉴识"(["灵根骨相/炉鼎秘宝品鉴条目"])'
    );
  }
  if (activeDomains.has('domination')) s1FieldHints.push('"法则支配"');
  if (activeDomains.has('resonance')) s1FieldHints.push('"天机洞察"(["共鸣状态与倍率"])');

  const s2Clause =
    s2Focused.length > 0
      ? `\n- 可选动态槽 "ext_panels"（仅限当前焦点前 ${s2Focused.length} 项）：{ ${s2Focused
          .map((item) => `"${item.name}": { "summary": "一行简评", "items": ["${item.s2Hint}"] }`)
          .join(', ')} }`
      : '';

  const backfillClause =
    missingEffectNames.length > 0
      ? `\n- "气运补全": 为空效果气运 [${missingEffectNames.slice(0, 4).join('、')}] 补齐简明法则描述（严禁编造个体 ±DC 数值，须遵守天道槽位）`
      : '';

  return `<Daoyuan_MysticEye_Rule>
【严格输出顺序与边界红线】你必须先完整输出并闭合原卡的 \`<UpdateVariable>...</UpdateVariable>\` 变量更新块（严禁省略、截断或替代原卡变量更新），再在整条回复的最末尾紧随追加单块紧凑 JSON 块 \`<MysticEyeData>...</MysticEyeData>\`（内部必须是单个 JSON 对象 \`{...}\`，切勿加代码块围栏，也勿以顶层数组 \`[...]\` 包裹）。
- 【严禁越界混写】严禁将 \`l2Widgets\`、\`daoqu-yudie\`（道躯玉牒）、\`xiuzhen-chat-group\` 或 \`在场\` 等任何魔眼侧车字段写入 \`<UpdateVariable>\` 或 \`<json_patch>\` 的 JSON Patch 数组内，所有魔眼与二级扩展数据必须统一写在 \`</UpdateVariable>\` 闭合之后的 \`<MysticEyeData>{...}</MysticEyeData>\` 根对象中。
- 底层 JSON 键名必须严格锁定为：${s1FieldHints.length > 0 ? `"在场": { "<角色名>": { ${s1FieldHints.join(', ')} } }` : '"在场": {}'}（灵宠目标严禁输出任何情欲/印记词汇；男主视直男走道心攻心博弈文案；女主视男修走阳元破绽/乾阳品鉴文案；严禁为单项气运编造个体 ±DC 或免死锁血规则）。${s2Clause}${backfillClause}
</Daoyuan_MysticEye_Rule>`;
}

/**
 * Injects transient main-chat prompt entries (from `promptManager.js`) directly into `evData.chat`
 * by `@D` depth inside `CHAT_COMPLETION_PROMPT_READY`, WITHOUT ever mutating persistent `context.chat[i].mes`
 * and WITHOUT calling `TavernHelper.injectPrompts` (which binds to script lifecycle rather than native ST extensions).
 *
 * @param {any} evData
 * @param {Array<{ id: string, role: string, position: string, depth: number, content: string }>} entries
 * @param {{ isDaoyuanActive?: boolean, activeOnDaoyuan?: boolean, isExtraAnalysis?: boolean, enabled?: boolean }} opts
 */
export function injectTransientMainChatPrompts(evData, entries, opts = {}) {
  if (!evData || !Array.isArray(evData.chat) || !Array.isArray(entries)) return 0;
  const isDaoyuan = Boolean(opts?.isDaoyuanActive ?? opts?.activeOnDaoyuan);
  if (!isDaoyuan || opts?.isExtraAnalysis || opts?.enabled === false) return 0;

  // Remove any previously injected transient entries from this extension to keep idempotency
  for (let i = evData.chat.length - 1; i >= 0; i -= 1) {
    if (evData.chat[i]?.__dyqTransientInject === true) {
      evData.chat.splice(i, 1);
    }
  }

  let injectedCount = 0;
  const sysPrefixEntries = [];
  const inChatEntries = [];

  for (const item of entries) {
    if (!item || !String(item.content || '').trim()) continue;
    const role = item.role === 'user' || item.role === 'assistant' ? item.role : 'system';
    const msgObj = {
      role,
      content: String(item.content).trim(),
      __dyqTransientInject: true,
      __dyqEntryId: item.id || '',
    };
    if (item.position === 'system') {
      sysPrefixEntries.push(msgObj);
    } else {
      inChatEntries.push({
        depth: Math.max(0, Math.min(20, Number.isFinite(Number(item.depth)) ? Number(item.depth) : 1)),
        msgObj,
      });
    }
  }

  if (sysPrefixEntries.length > 0) {
    // Insert right after leading system messages (or at index 0)
    let insertAt = 0;
    while (insertAt < evData.chat.length && evData.chat[insertAt]?.role === 'system') {
      insertAt += 1;
    }
    evData.chat.splice(insertAt, 0, ...sysPrefixEntries);
    injectedCount += sysPrefixEntries.length;
  }

  // Insert in_chat entries sorted by descending depth so higher depth sits earlier in history
  inChatEntries.sort((a, b) => b.depth - a.depth);
  for (const { depth, msgObj } of inChatEntries) {
    const insertIdx = Math.max(0, evData.chat.length - depth);
    evData.chat.splice(insertIdx, 0, msgObj);
    injectedCount += 1;
  }

  return injectedCount;
}

/**
 * Synchronizes or clears the SillyTavern extension prompt according to card scope & settings.
 * Native extension strictly uses `stContext.setExtensionPrompt` (NEVER `TavernHelper.injectPrompts`),
 * and clears `EXT_PROMPT_ID` to `""` whenever transient Prompt Manager injection or Extra API handles the protocol.
 */
export function syncExtensionPromptWithHost(params) {
  const {
    stContext,
    statData,
    settings,
    focusedSystemFortune,
    isExtraAnalysis,
    useTransientPromptManager = false,
  } = params || {};

  const activeOnDaoyuan =
    Boolean(settings?.enabled !== false) &&
    !isExtraAnalysis &&
    isDaoyuanCardActive(stContext, statData);

  const extraApiSuppressesMain =
    Boolean(settings?.extraApi?.enabled) &&
    settings?.promptManager?.autoSuppressMainProtocolWhenExtraEnabled !== false;

  const promptText =
    activeOnDaoyuan && !useTransientPromptManager && !extraApiSuppressesMain
      ? buildS012MysticEyePrompt(statData, { focusedSystemFortune })
      : '';

  if (stContext && typeof stContext.setExtensionPrompt === 'function') {
    stContext.setExtensionPrompt(EXT_PROMPT_ID, promptText, 1, 1);
  }

  return { activeOnDaoyuan, promptText };
}

/**
 * Counts net `{` / `}` brace balance of a text fragment while respecting JSON string literals and escapes.
 */
function countJsonBraceDelta(text) {
  let delta = 0;
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      delta += 1;
    } else if (ch === '}') {
      delta -= 1;
    }
  }
  return delta;
}

/**
 * Finds the end index (exclusive) of a balanced JSON object starting at `startIdx`, or -1 if unclosed.
 */
function findBalancedJsonEnd(text, startIdx) {
  const opener = text[startIdx];
  const closer = opener === '[' ? ']' : '}';
  if (opener !== '{' && opener !== '[') return -1;
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = startIdx; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === opener) {
      depth += 1;
    } else if (ch === closer) {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

const PROTECTED_STATUS_ELEMENT_RE =
  /变量更新|mvu|UpdateVariable|StatusPlaceHolder|status-bar|daoyuan-status|nyp-/i;

/**
 * Hardened exemption guard for original-card MVU / status-bar / collapsible `<details><summary>` nodes.
 * Any node whose tag, attributes, text, or descendants match protected MVU/status patterns is 100% exempt
 * from hiding or truncation.
 */
export function isProtectedStatusElement(el, txt = '') {
  if (!el) return true;
  const tagUpper = String(el.tagName || '').toUpperCase();
  if (
    tagUpper === 'DETAILS' ||
    tagUpper === 'SUMMARY' ||
    tagUpper === 'IMG' ||
    tagUpper === 'IFRAME' ||
    tagUpper === 'STATUSPLACEHOLDERIMPL' ||
    tagUpper === 'UPDATEVARIABLE'
  ) {
    return true;
  }
  const plainTxt = String(txt || el.textContent || '');
  if (
    plainTxt.includes('<UpdateVariable') ||
    plainTxt.includes('<StatusPlaceHolderImpl') ||
    PROTECTED_STATUS_ELEMENT_RE.test(plainTxt)
  ) {
    return true;
  }
  const metaBlob = [
    tagUpper,
    String(el.id || ''),
    typeof el.className === 'string' ? el.className : '',
    typeof el.getAttribute === 'function' ? String(el.getAttribute('class') || '') : '',
    typeof el.getAttribute === 'function' ? String(el.getAttribute('data-name') || '') : '',
    typeof el.getAttribute === 'function' ? String(el.getAttribute('data-type') || '') : '',
    typeof el.getAttribute === 'function' ? String(el.getAttribute('role') || '') : '',
  ].join(' ');
  if (PROTECTED_STATUS_ELEMENT_RE.test(metaBlob)) return true;

  if (el.attributes && typeof el.attributes.length === 'number') {
    for (let i = 0; i < el.attributes.length; i += 1) {
      const attr = el.attributes[i];
      if (!attr) continue;
      if (
        PROTECTED_STATUS_ELEMENT_RE.test(String(attr.name || '')) ||
        PROTECTED_STATUS_ELEMENT_RE.test(String(attr.value || ''))
      ) {
        return true;
      }
    }
  }
  if (typeof el.querySelector === 'function') {
    if (
      el.querySelector(
        'summary, details, img, iframe, [class*="nyp-"], [class*="mvu"], [class*="status-bar"], [class*="daoyuan-status"], StatusPlaceHolderImpl, UpdateVariable'
      )
    ) {
      return true;
    }
  }
  if (typeof el.closest === 'function') {
    try {
      if (
        el.closest(
          'details, summary, [class*="nyp-"], [class*="mvu"], [class*="status-bar"], [class*="daoyuan-status"], StatusPlaceHolderImpl, UpdateVariable'
        )
      ) {
        return true;
      }
    } catch {}
  }
  return false;
}

/**
 * Non-destructively strips an inline trailing bare-JSON sidecar block from a mixed paragraph
 * like `<p>她轻叹一声，拂袖转身。<br>{"在场":{"林若悠":{"唤醒":12}}}</p>` while preserving 100% of preceding prose.
 * Returns `{ stripped: boolean, stillOpenDepth: number }`.
 */
function truncateInlineTailBareJson(el, bareRegexes = getBareSidecarRegexes()) {
  if (!el) return { stripped: false, stillOpenDepth: 0 };
  const rawHtml = typeof el.innerHTML === 'string' ? el.innerHTML : '';
  if (rawHtml) {
    const match = rawHtml.match(bareRegexes.htmlTailRe);
    if (match && typeof match.index === 'number') {
      const prefix = rawHtml.slice(0, match.index).replace(/(?:<br\s*\/?>|\s)+$/i, '');
      const tailPlain = match[1]
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim();
      const endPos = findBalancedJsonEnd(tailPlain, 0);
      const isCleanTail = endPos > 0 ? tailPlain.slice(endPos).trim().length === 0 : true;
      if (prefix.trim().length > 0 && isCleanTail) {
        el.innerHTML = prefix;
        const delta = endPos > 0 ? 0 : Math.max(1, countJsonBraceDelta(tailPlain));
        return { stripped: true, stillOpenDepth: delta };
      }
    }
  }

  // Fallback for lightweight text-only DOM mocks without `innerHTML`
  const txt = String(el.textContent || '');
  const m = bareRegexes.inlineRe.exec(txt);
  if (m && typeof m.index === 'number' && m.index > 0) {
    const prefix = txt.slice(0, m.index).trimEnd();
    const tail = txt.slice(m.index).trim();
    const endPos = findBalancedJsonEnd(tail, 0);
    const isCleanTail = endPos > 0 ? tail.slice(endPos).trim().length === 0 : true;
    if (prefix.length > 0 && isCleanTail) {
      el.textContent = prefix;
      const delta = endPos > 0 ? 0 : Math.max(1, countJsonBraceDelta(tail));
      return { stripped: true, stillOpenDepth: delta };
    }
  }

  return { stripped: false, stillOpenDepth: 0 };
}

function computeMesPurifyFingerprint(mesEl) {
  if (!mesEl) return '';
  if (typeof mesEl.innerHTML === 'string' && mesEl.innerHTML.length > 0) {
    const html = mesEl.innerHTML;
    return `h:${html.length}:${html.slice(0, 48)}:${html.slice(-48)}`;
  }
  const kids = Array.from(mesEl.children || []);
  const summary = kids
    .map((c) => `${String(c?.tagName || '')}:${String(c?.textContent || '').length}:${String(c?.style?.display || '')}`)
    .join('|');
  const txt = String(mesEl.textContent || '');
  return `t:${txt.length}:${kids.length}:${summary.slice(0, 96)}:${txt.slice(-48)}`;
}

/**
 * Non-destructive idle-state DOM purifier scoped strictly to the tail-2 `.mes_text` nodes with
 * `data-dyq-purified` fingerprint idempotency (NEVER traverses full history or rewrites unchanged nodes):
 *  1. Standalone tags (`<MysticEyeData>`, `<mystic_eye_data>`, `<daoyuan_qiyun>`, `<Daoyuan_MysticEye_Rule>`, `<htmlcontent>`)
 *     and standalone stripped-tag bare JSON (including top-level registered L2 widget IDs)
 *  2. Inline mixed-paragraph tail truncation (`<p>剧情正文<br>{"在场":{...}}</p>` -> preserves story prose 100%)
 *  3. Multi-paragraph brace-balanced bare JSON spans split by blank lines across consecutive sibling `<p>` blocks
 * NEVER touches `<StatusPlaceHolderImpl/>`, `<UpdateVariable>`, `<details><summary>`, or any MVU/status element.
 * @param {ParentNode | null | undefined} rootDoc
 * @param {{ maxRecentMessages?: number }} [opts]
 */
export function purifyMysticEyeDomNodes(rootDoc, opts = {}) {
  if (!rootDoc || typeof rootDoc.querySelectorAll !== 'function') return 0;
  const SAFE_HIDE_TAGS = new Set([
    'MYSTICEYEDATA',
    'MYSTIC_EYE_DATA',
    'DAOYUAN_QIYUN',
    'DAOYUAN_MYSTICEYE_RULE',
    'HTMLCONTENT',
  ]);

  const bareRegexes = getBareSidecarRegexes();
  const allMesEls = Array.from(rootDoc.querySelectorAll('.mes_text') || []);
  const maxRecent =
    Number.isInteger(opts?.maxRecentMessages) && opts.maxRecentMessages > 0
      ? opts.maxRecentMessages
      : 2;
  const targetMesEls = allMesEls.slice(-maxRecent);

  let purifiedCount = 0;

  targetMesEls.forEach((mesEl) => {
    if (!mesEl) return;
    const preSig = computeMesPurifyFingerprint(mesEl);
    const prevSig =
      typeof mesEl.getAttribute === 'function' ? mesEl.getAttribute('data-dyq-purified') : null;
    if (prevSig && prevSig === preSig) {
      return;
    }

    let insideOpenSidecar = false;
    let openBareJsonDepth = 0;

    Array.from(mesEl.children || []).forEach((child) => {
      const tagUpper = String(child.tagName || '').toUpperCase();
      if (SAFE_HIDE_TAGS.has(tagUpper)) {
        if (child.style?.display !== 'none') {
          child.style.display = 'none';
        }
        purifiedCount += 1;
        return;
      }

      const txt = String(child.textContent || '').trim();
      if (isProtectedStatusElement(child, txt)) {
        insideOpenSidecar = false;
        openBareJsonDepth = 0;
        return;
      }

      // Continuation of unclosed <MysticEyeData> tag
      if (insideOpenSidecar) {
        if (child.style?.display !== 'none') {
          child.style.display = 'none';
        }
        purifiedCount += 1;
        if (/<\/(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)>/i.test(txt)) {
          insideOpenSidecar = false;
        }
        return;
      }

      // State 3: Continuation of multi-paragraph bare JSON split by Markdown blank lines
      if (openBareJsonDepth > 0) {
        const looksLikeJsonFragment =
          /^[}\],"]/.test(txt) ||
          /^"[^"]+"\s*:/.test(txt) ||
          /^[{\s]*"[^"]+"\s*:/.test(txt) ||
          /^[}\]\s,;]+$/.test(txt);
        if (looksLikeJsonFragment) {
          if (child.style?.display !== 'none') {
            child.style.display = 'none';
          }
          purifiedCount += 1;
          openBareJsonDepth += countJsonBraceDelta(txt);
          if (openBareJsonDepth <= 0) openBareJsonDepth = 0;
          return;
        }
        // Story prose resumed unexpectedly -> bail out safely without hiding story text
        openBareJsonDepth = 0;
      }

      if (tagUpper === 'P' || tagUpper === 'PRE' || tagUpper === 'CODE' || tagUpper === 'DIV') {
        // State 1A: Explicit <MysticEyeData> tag inside text block
        if (/^<(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)(?:[\s>]|$)/i.test(txt)) {
          if (child.style?.display !== 'none') {
            child.style.display = 'none';
          }
          purifiedCount += 1;
          if (!/<\/(?:MysticEyeData|mystic_eye_data|daoyuan_qiyun)>/i.test(txt)) {
            insideOpenSidecar = true;
          }
          return;
        }

        // State 1B: Stripped-tag standalone bare JSON block (standard sidecar keys OR top-level registered L2 widget ID)
        if (bareRegexes.startRe.test(txt)) {
          if (child.style?.display !== 'none') {
            child.style.display = 'none';
          }
          purifiedCount += 1;
          const endPos = findBalancedJsonEnd(txt, 0);
          if (endPos < 0) {
            openBareJsonDepth = Math.max(1, countJsonBraceDelta(txt));
          }
          return;
        }

        // State 2: Mixed paragraph (`<p>剧情正文<br>{"在场":{...}}</p>`) -> truncate ONLY trailing sidecar JSON
        if (bareRegexes.inlineRe.test(txt)) {
          const res = truncateInlineTailBareJson(child, bareRegexes);
          if (res.stripped) {
            purifiedCount += 1;
            if (res.stillOpenDepth > 0) {
              openBareJsonDepth = res.stillOpenDepth;
            }
          }
        }
      }
    });

    if (typeof mesEl.setAttribute === 'function') {
      mesEl.setAttribute('data-dyq-purified', computeMesPurifyFingerprint(mesEl));
    }
  });

  return purifiedCount;
}
