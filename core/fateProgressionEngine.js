/**
 * Native Fate, Difficulty, Realm Breakthrough Gacha/Strengthening & Dao Companion Heart-Seal Engine
 * for 《道渊 5.5》 (`fateProgressionEngine.js`, Pure ES Module — Zero External Dependencies).
 *
 * Strict Original-Card Alignment Invariants:
 *  1. Difficulty strictly maps to original card `简单 / 普通 / 困难` (monotonically upward only).
 *  2. Worldbook difficulty rules are strictly READ-ONLY extracted & transiently injected into main chat
 *     (`scope: 'chat'`, `depth: 1`), never mutating shared worldbook entries across saves.
 *  3. Major realm table strictly follows 《道渊 5.5》 玄天界 & 仙界 realms; breakthrough draws scale
 *     smoothly by +1 every 2 major realms (`3 -> 3 -> 4 -> 4 -> 5 -> 5 -> 6 -> 6 -> 7`).
 *  4. 100% locked to authentic 749 original-card fortune names:
 *       - Fortunes WITH an authentic `真·` counterpart (62 pairs): `+1 -> +2 -> evolve to 真·<name>`.
 *       - Fortunes WITHOUT an authentic `真·` counterpart: pure numeric upgrade `+1 .. +5` keeping
 *         original key name intact (NEVER fabricates non-canonical `真·` names), writing `ΔDC≤42..110`
 *         anti-suppression scaling for ocular/insight fortunes.
 *       - All `真·` fortunes are non-strengthenable (`canStrengthen: false`), usable only as `+15%` fodder.
 *  5. Dao Companion Heart-Seal Special Pool is bidirectionally isolated (both base & paired `真·` excluded
 *     from regular breakthrough draws, and Heart-Seal entries locked in the regular strengthening furnace).
 *  6. Per-floor operation snapshots (`floorQiyunOps`) guarantee idempotent re-application during
 *     `reprocessLatestFloorVariables` and lossless rollback during `MESSAGE_SWIPED` / `MESSAGE_DELETED`.
 */

import {
  CANONICAL_749_BY_NAME,
  CANONICAL_749_FORTUNES,
  CANONICAL_TRUE_PAIR_MAP,
  HEART_SEAL_ISOLATED_ALL_NAMES,
  HEART_SEAL_SPECIAL_POOL_NAMES,
  HEART_SEAL_UNIVERSAL_INSIGHT_NAMES,
  getCanonicalTrueCounterpart,
  isHeartSealSpecialFortune,
  isTrueFortuneName,
  lookupCanonical749Fortune,
  stripTrueFortunePrefix,
} from '../modules/canonicalFortuneCatalog.js';
import {
  classifyFortuneHeavenlyDaoSlot,
  safeVal,
} from './s012Protocol.js';

export const FATE_LEDGER_SCHEMA_VERSION = 1;
export const MAX_PERSISTED_FATE_LEDGERS = 24;
export const MAX_TRUE_EVOLVE_STEP = 3; // +1, +2, then 3rd success -> 真·
export const MAX_PURE_NUMERIC_LEVEL = 5; // +1 .. +5 for fortunes without authentic 真· pair
export const FODDER_RATE_NORMAL = 5;
export const FODDER_RATE_TRUE = 15;

export const CANONICAL_DIFFICULTIES = Object.freeze(['简单', '普通', '困难']);

export const DIFFICULTY_ORDER = Object.freeze({
  简单: 0,
  普通: 1,
  困难: 2,
});

export const DIFFICULTY_PROFILES = Object.freeze({
  简单: Object.freeze({
    id: '简单',
    order: 0,
    label: '简单',
    trueRate: 0.18,
    summary: '顺遂问道 · 常规突破池真气运基础出率 18%',
    fallbackRule:
      '【原卡难度：简单】当前存档执行《道渊 5.5》「简单」难度基准：奇遇机缘更为丰厚，敌修攻势与天劫检定相对宽容，主角破境与化解危机阻力较低。',
  }),
  普通: Object.freeze({
    id: '普通',
    order: 1,
    label: '普通',
    trueRate: 0.12,
    summary: '原卡常道 · 常规突破池真气运基础出率 12%',
    fallbackRule:
      '【原卡难度：普通】当前存档执行《道渊 5.5》「普通」难度基准：世界危机、敌修博弈、资源消耗与突破天劫严格遵循玄天界/仙界常规天道法则，机缘与凶险并存。',
  }),
  困难: Object.freeze({
    id: '困难',
    order: 2,
    label: '困难',
    trueRate: 0.07,
    summary: '天劫严苛 · 常规突破池真气运基础出率 7%',
    fallbackRule:
      '【原卡难度：困难】当前存档执行《道渊 5.5》「困难」难度基准：敌修智计深沉且绝不降智放水，宗门与秘境危机演化加速、杀机频发，越阶斗法与破境天劫反噬严苛，主角必须步步为营方能存活。',
  }),
});

/**
 * Authentic 《道渊 5.5》 Major Realm Sequence (玄天界 0..9 + 仙界 10..14).
 */
export const CANONICAL_MAJOR_REALMS = Object.freeze([
  Object.freeze({ index: 0, name: '凡人', world: '玄天界', sealBaseRate: 15, re: /凡人|凡胎|肉体凡胎|未入道/ }),
  Object.freeze({ index: 1, name: '炼气', world: '玄天界', sealBaseRate: 25, re: /炼气|练气|引气/ }),
  Object.freeze({ index: 2, name: '筑基', world: '玄天界', sealBaseRate: 38, re: /筑基/ }),
  Object.freeze({ index: 3, name: '金丹', world: '玄天界', sealBaseRate: 52, re: /金丹|结丹/ }),
  Object.freeze({ index: 4, name: '元婴', world: '玄天界', sealBaseRate: 66, re: /元婴/ }),
  Object.freeze({ index: 5, name: '化神', world: '玄天界', sealBaseRate: 78, re: /化神/ }),
  Object.freeze({ index: 6, name: '炼虚', world: '玄天界', sealBaseRate: 86, re: /炼虚|返虚/ }),
  Object.freeze({ index: 7, name: '合体', world: '玄天界', sealBaseRate: 92, re: /合体/ }),
  Object.freeze({ index: 8, name: '大乘', world: '玄天界', sealBaseRate: 96, re: /大乘/ }),
  Object.freeze({ index: 9, name: '渡劫', world: '玄天界', sealBaseRate: 100, re: /渡劫|半仙/ }),
  Object.freeze({ index: 10, name: '真仙', world: '仙界', sealBaseRate: 100, re: /真仙|人仙|地仙|天仙|玄仙/ }),
  Object.freeze({ index: 11, name: '金仙', world: '仙界', sealBaseRate: 100, re: /(?<!太乙|大罗)金仙|仙王/ }),
  Object.freeze({ index: 12, name: '太乙', world: '仙界', sealBaseRate: 100, re: /太乙/ }),
  Object.freeze({ index: 13, name: '大罗', world: '仙界', sealBaseRate: 100, re: /大罗|仙帝|仙尊|准圣/ }),
  Object.freeze({ index: 14, name: '道祖', world: '仙界', sealBaseRate: 100, re: /道祖|圣人|超脱/ }),
]);

export const ENHANCE_PCT_BOOST_BY_LEVEL = Object.freeze([0, 30, 65, 100, 135, 175]);
export const OCULAR_ANTI_SUPPRESSION_DC_BY_LEVEL = Object.freeze([0, 42, 55, 70, 88, 110]);

const OCULAR_INSIGHT_FORTUNE_RE =
  /好感度显示|弱点识破|弱点看破|弱点暴露|透视神眼|心音共鸣|阴阳眼|重瞳者|思想广播|鉴女无数|贞洁掠夺者|欲望数据库|读心|魔眼|神眼|洞察|识破|看破|天机|剧本|剧透|源天师|灵魂称重|未来直播/;

const ENHANCE_TAIL_MARKER_RE = /\s*【淬炼\+\d+】[^【]*/g;
const ENHANCE_PREFIX_MARKER_RE = /^\[淬炼\+\d+\]\s*/;

function clonePlainSafe(val) {
  if (val === null || val === undefined) return val;
  try {
    return JSON.parse(JSON.stringify(val));
  } catch (err) {
    console.warn('[fateProgressionEngine] clonePlainSafe fallback:', err);
    return val;
  }
}

export function normalizeDifficultyTier(raw) {
  const s = String(raw || '').trim();
  if (s === '简单' || s === '普通' || s === '困难') return s;
  if (/困难|难/.test(s)) return '困难';
  if (/简单|易/.test(s)) return '简单';
  return '普通';
}

export function canUpgradeDifficulty(currentDiff, targetDiff) {
  const cur = normalizeDifficultyTier(currentDiff);
  const next = normalizeDifficultyTier(targetDiff);
  return DIFFICULTY_ORDER[next] > DIFFICULTY_ORDER[cur];
}

export function getDifficultyProfile(diff) {
  return DIFFICULTY_PROFILES[normalizeDifficultyTier(diff)] || DIFFICULTY_PROFILES.普通;
}

/**
 * Parses major realm index (`0..14`), canonical name, and minor stage bonus from a realm string.
 */
export function parseMajorRealmInfo(rawRealmStr) {
  const s = String(safeVal(rawRealmStr) || '').trim();
  if (!s) {
    return { index: 0, name: '凡人', world: '玄天界', minorBonus: 0, raw: '' };
  }
  let matched = null;
  // Scan from highest to lowest so `大罗金仙` / `太乙金仙` never match plain `金仙` first
  for (let i = CANONICAL_MAJOR_REALMS.length - 1; i >= 0; i -= 1) {
    const r = CANONICAL_MAJOR_REALMS[i];
    if (r.re.test(s)) {
      matched = r;
      break;
    }
  }
  if (!matched) {
    // Fallback by explicit DC number if realm text is unusual
    const dcM = s.match(/DC\s*[:：]?\s*(\d+)/i);
    if (dcM) {
      const dc = Number(dcM[1]);
      if (dc >= 160) matched = CANONICAL_MAJOR_REALMS[10];
      else if (dc >= 140) matched = CANONICAL_MAJOR_REALMS[9];
      else if (dc >= 120) matched = CANONICAL_MAJOR_REALMS[8];
      else if (dc >= 105) matched = CANONICAL_MAJOR_REALMS[7];
      else if (dc >= 90) matched = CANONICAL_MAJOR_REALMS[6];
      else if (dc >= 75) matched = CANONICAL_MAJOR_REALMS[5];
      else if (dc >= 55) matched = CANONICAL_MAJOR_REALMS[4];
      else if (dc >= 35) matched = CANONICAL_MAJOR_REALMS[3];
      else if (dc >= 15) matched = CANONICAL_MAJOR_REALMS[2];
      else if (dc >= 1) matched = CANONICAL_MAJOR_REALMS[1];
    }
  }
  const finalRealm = matched || CANONICAL_MAJOR_REALMS[0];
  let minorBonus = 0;
  if (/大圆满|圆满|巅峰|九层|十层|十二层|十三层/.test(s)) minorBonus = 6;
  else if (/后期|七层|八层/.test(s)) minorBonus = 4;
  else if (/中期|四层|五层|六层/.test(s)) minorBonus = 2;

  return {
    index: finalRealm.index,
    name: finalRealm.name,
    world: finalRealm.world,
    minorBonus,
    raw: s,
  };
}

/**
 * Breakthrough draws granted for entering `realmIndex` (`1..14`).
 * Starts at 3 draws and adds +1 every 2 major realms, capped at 7.
 *  - 炼气(1), 筑基(2) -> 3
 *  - 金丹(3), 元婴(4) -> 4
 *  - 化神(5), 炼虚(6) -> 5
 *  - 合体(7), 大乘(8) -> 6
 *  - 渡劫(9)..道祖(14) -> 7
 */
export function computeBreakthroughDrawsForRealm(realmIndex) {
  const idx = Number(realmIndex);
  if (!Number.isFinite(idx) || idx < 1) return 0;
  return Math.min(7, 3 + Math.floor((idx - 1) / 2));
}

/**
 * Computes Dao Companion Heart-Seal Pool draw/strengthen success rate (`15..100`)
 * strictly from the companion's original-card realm (higher realm -> higher probability).
 */
export function computeCompanionSealSuccessRate(realmStr) {
  const info = parseMajorRealmInfo(realmStr);
  const realmEntry = CANONICAL_MAJOR_REALMS[info.index] || CANONICAL_MAJOR_REALMS[0];
  return Math.max(15, Math.min(100, realmEntry.sealBaseRate + info.minorBonus));
}

/**
 * Normalizes a companion/character name for lifetime deduplication (strips disguise/suffix parens).
 */
export function normalizeCompanionCanonicalName(rawName) {
  return String(rawName || '')
    .trim()
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[·・].*$/, '')
    .trim();
}

/**
 * Detects initial difficulty from the `#0` opening floor (or early chat messages).
 */
export function detectOpeningDifficulty(stContext, statData = null) {
  const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];
  const texts = [];
  for (let i = 0; i < Math.min(chat.length, 3); i += 1) {
    const m = chat[i];
    if (!m) continue;
    const t =
      (Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipes[m.swipe_id]) ||
      m.mes ||
      '';
    if (t) texts.push(String(t));
  }
  const worldCrisis = String(safeVal(statData?.世界?.危机程度) || '').trim();
  const joined = `${texts.join('\n')}\n${worldCrisis}`;

  const explicit = joined.match(
    /(?:开局|游戏|当前|选择|世界|剧本)?难度\s*[:：为是]?\s*[【\["「]?\s*(简单|普通|困难)/
  );
  if (explicit) return { difficulty: explicit[1], detected: true };

  const bracket = joined.match(/[【\[「](简单|普通|困难)(?:难度|模式)[】\]」]/);
  if (bracket) return { difficulty: bracket[1], detected: true };

  return { difficulty: '普通', detected: false };
}

/**
 * STRICTLY READ-ONLY worldbook difficulty rule extractor.
 * Never mutates `character_book` or calls any SillyTavern worldbook write API.
 */
export function extractWorldbookDifficultyRuleReadOnly(stContext, targetDifficulty) {
  const diff = normalizeDifficultyTier(targetDifficulty);
  const charId = stContext?.characterId;
  const charObj =
    charId !== undefined && charId !== null && Array.isArray(stContext?.characters)
      ? stContext.characters[charId]
      : null;

  const rawBook =
    charObj?.data?.character_book ||
    charObj?.character_book ||
    stContext?.character_book ||
    null;

  if (!rawBook || typeof rawBook !== 'object') {
    return { matched: false, entryName: '', content: '' };
  }

  const rawEntries = Array.isArray(rawBook.entries)
    ? rawBook.entries
    : rawBook.entries && typeof rawBook.entries === 'object'
      ? Object.values(rawBook.entries)
      : [];

  let bestMatch = null;
  let bestScore = -1;

  for (const entry of rawEntries) {
    if (!entry || typeof entry !== 'object') continue;
    const title = String(entry.comment || entry.name || '').trim();
    const keysStr = Array.isArray(entry.keys)
      ? entry.keys.join(' ')
      : Array.isArray(entry.key)
        ? entry.key.join(' ')
        : '';
    const content = String(entry.content || '').trim();
    if (!content) continue;

    const headerBlob = `${title} ${keysStr}`;
    let score = 0;
    if (headerBlob.includes(diff) && /难度|模式/.test(headerBlob)) score += 100;
    else if (headerBlob.includes(diff) && /难度|危机|判定|天劫/.test(content)) score += 60;
    else if (/难度/.test(headerBlob) && content.includes(diff)) score += 40;

    if (score > bestScore) {
      bestScore = score;
      bestMatch = { entryName: title || `${diff}难度`, content };
    }
  }

  if (!bestMatch || bestScore <= 0) {
    return { matched: false, entryName: '', content: '' };
  }

  // If the matched worldbook entry lists all 3 difficulties together, try to extract the matching paragraph
  let excerpt = bestMatch.content;
  if (excerpt.length > 520) {
    const segRe = new RegExp(`(?:^|\\n)[^\\n]{0,16}${diff}[^\\n]*(?:\\n(?!\\s*[【#\\-]*\\s*(?:简单|普通|困难))[^\\n]*){0,8}`);
    const segM = excerpt.match(segRe);
    if (segM && segM[0].trim().length >= 16) {
      excerpt = segM[0].trim();
    }
  }
  if (excerpt.length > 520) {
    excerpt = `${excerpt.slice(0, 516).trim()}…`;
  }

  return {
    matched: true,
    entryName: bestMatch.entryName,
    content: excerpt,
  };
}

/**
 * Builds the transient `scope: 'chat'` (`depth: 1`) difficulty override prompt entry
 * for `CHAT_COMPLETION_PROMPT_READY`. Active under BOTH `main-chat` AND `extra-api` modes,
 * and strictly skipped during secondary MVU/Extra-API analysis calls.
 * @param {any} ledger
 * @param {any} [stContext]
 */
export function buildDifficultyTransientPromptEntry(ledger, stContext = null) {
  if (!ledger || typeof ledger !== 'object') return null;
  const diff = normalizeDifficultyTier(ledger.difficulty);
  const upgraded = Boolean(ledger.difficultyUpgraded);
  if (!upgraded && !ledger.openingDifficultyDetected) {
    return null;
  }
  if (!upgraded && diff === '简单') {
    return null;
  }

  const wbRule = extractWorldbookDifficultyRuleReadOnly(stContext, diff);
  const profile = getDifficultyProfile(diff);
  const lines = [
    `【天道难度法则 · 当前生效难度：${diff}${upgraded ? `（已由开局「${normalizeDifficultyTier(ledger.openingDifficulty)}」单向升阶，覆盖开局旧难度设定）` : ''}】`,
    wbRule.matched
      ? `（依据原卡世界书「${wbRule.entryName}」只读规则执行）\n${wbRule.content}`
      : profile.fallbackRule,
    '指令：本轮及后续主线剧情、敌修博弈、秘境危机与检定严格以当前生效难度为准，严禁退回开局较低难度。',
  ];

  return {
    id: 'dyq-fate-difficulty-override',
    name: `天道难度覆写 · ${diff}`,
    role: 'system',
    position: 'in_chat',
    depth: 1,
    content: lines.join('\n'),
  };
}

/**
 * Parses current enhancement level (`0..5`) from a fortune's effect text or ledger map.
 */
export function readFortuneEnhanceLevel(fortuneName, effectText = '', ledger = null) {
  const cleanName = String(fortuneName || '').trim();
  if (!cleanName || isTrueFortuneName(cleanName)) return 0;
  const eff = String(effectText || '');
  const tailM = eff.match(/【淬炼\+(\d+)】/);
  const preM = eff.match(/^\[淬炼\+(\d+)\]/);
  const textLv = Math.max(
    tailM ? Number(tailM[1]) || 0 : 0,
    preM ? Number(preM[1]) || 0 : 0
  );
  const ledgerLv = Number(ledger?.fortuneEnhanceLevels?.[cleanName] || 0);
  return Math.max(0, Math.min(MAX_PURE_NUMERIC_LEVEL, Math.max(textLv, ledgerLv)));
}

/**
 * Strips any previously appended `[淬炼+N]` / `【淬炼+N】...` markers to get clean base effect text.
 */
export function stripEnhanceMarkersFromEffect(rawEffect) {
  return String(rawEffect || '')
    .replace(ENHANCE_PREFIX_MARKER_RE, '')
    .replace(ENHANCE_TAIL_MARKER_RE, '')
    .trim();
}

export function isOcularInsightFortune(fortuneName, effectText = '') {
  const name = String(fortuneName || '').trim();
  if (HEART_SEAL_UNIVERSAL_INSIGHT_NAMES.has(name)) return true;
  if (OCULAR_INSIGHT_FORTUNE_RE.test(name)) return true;
  return /ΔDC|星轨|好感|弱点识破|弱点看破|视界压制|神识映射|透视/.test(String(effectText || ''));
}

/**
 * Scales numeric percentages, multipliers, and point ranges cleanly from the original base effect
 * for pure-numeric enhancement levels `1..5` (+30% / +65% / +100% / +135% / +175%).
 * Preserves `[天道槽位]` & `ΔDC` protocol clauses verbatim while appending the level's structured tail note.
 */
export function buildEnhancedEffectText(fortuneName, rawBaseEffect, targetLevel) {
  const lv = Math.max(1, Math.min(MAX_PURE_NUMERIC_LEVEL, Number(targetLevel) || 1));
  const boostPct = ENHANCE_PCT_BOOST_BY_LEVEL[lv] || 30;
  const factor = 1 + boostPct / 100;
  const baseClean = stripEnhanceMarkersFromEffect(rawBaseEffect);

  // Protect [天道槽位] / <battle_judge> / ΔDC clauses from unintended numeric alteration
  const protectedTokens = [];
  const masked = baseClean.replace(
    /\[天道槽位\][^。；;]*|<battle_judge>|Δ?DC\s*[≥≤<>=:：]*\s*\d+/gi,
    (seg) => {
      const idx = protectedTokens.length;
      protectedTokens.push(seg);
      return `__DYQ_PROT_${idx}__`;
    }
  );

  let scaledCount = 0;
  const scaledMasked = masked
    // Scale `×1.25` / `×2.5` multipliers (skipping extreme >=100x)
    .replace(/([×xX])\s*(\d+(?:\.\d+)?)/g, (full, sym, numStr) => {
      const n = Number(numStr);
      if (!Number.isFinite(n) || n <= 0 || n >= 100) return full;
      scaledCount += 1;
      const next = n < 10 ? Number((n * factor).toFixed(2)) : Math.round(n * factor);
      return `${sym}${next}`;
    })
    // Scale `+25%` / `40%` percentages
    .replace(/([+＋]?)(\d+(?:\.\d+)?)\s*([%％])/g, (full, sign, numStr, pctSym) => {
      const n = Number(numStr);
      if (!Number.isFinite(n) || n <= 0 || n > 5000) return full;
      scaledCount += 1;
      const next = Math.round(n * factor);
      return `${sign}${next}${pctSym}`;
    });

  const restored = scaledMasked.replace(/__DYQ_PROT_(\d+)__/g, (_, i) => protectedTokens[Number(i)] || '');
  const ocular = isOcularInsightFortune(fortuneName, baseClean);
  const antiSupDc = OCULAR_ANTI_SUPPRESSION_DC_BY_LEVEL[lv] || 42;
  const tailNote = ocular
    ? `【淬炼+${lv}】气运法则效能增幅+${boostPct}%，视界洞察无视 ΔDC≤${antiSupDc}。`
    : `【淬炼+${lv}】气运法则效能增幅+${boostPct}%，修炼增速+${Math.round(boostPct * 0.4)}%，视界越阶洞察ΔDC+${lv * 5}。`;

  const prefix = `[淬炼+${lv}] `;
  const body = restored || (scaledCount === 0 ? baseClean : restored);
  return `${prefix}${body ? `${body}${/[。！？.]$/.test(body) ? '' : '。'}` : ''}${tailNote}`;
}

/**
 * Inspects a single owned fortune's strengthening metadata for either `'regular'` or `'heart_seal'` furnace.
 */
export function inspectFortuneStrengthenTarget(fortuneName, fortuneObj, ledger, mode = 'regular') {
  const name = String(fortuneName || '').trim();
  const isTrue = isTrueFortuneName(name);
  const isHeartSeal = isHeartSealSpecialFortune(name);
  const trueCounterpart = getCanonicalTrueCounterpart(name);
  const effect = String(safeVal(fortuneObj?.效果) || '').trim();
  const level = readFortuneEnhanceLevel(name, effect, ledger);

  if (isTrue) {
    return {
      name,
      eligible: false,
      lockedReason: '真·气运已达位格极境，无法再次强化',
      level: 0,
      maxLevel: 0,
      hasCanonicalTruePair: false,
      trueCounterpartName: '',
      isHeartSeal,
      isTrue: true,
      nextPreviewLabel: '已满阶（不可强化）',
    };
  }

  if (mode === 'regular' && isHeartSeal) {
    return {
      name,
      eligible: false,
      lockedReason: '道侣心印专属词条，请通过红鸾心印淬炼',
      level,
      maxLevel: trueCounterpart ? MAX_TRUE_EVOLVE_STEP : MAX_PURE_NUMERIC_LEVEL,
      hasCanonicalTruePair: Boolean(trueCounterpart),
      trueCounterpartName: trueCounterpart?.name || '',
      isHeartSeal: true,
      isTrue: false,
      nextPreviewLabel: '红鸾心印专属（常规炉锁定）',
    };
  }

  if (mode === 'heart_seal' && !isHeartSeal) {
    return {
      name,
      eligible: false,
      lockedReason: '非道侣心印专属词条，请于常规破境强化炉淬炼',
      level,
      maxLevel: trueCounterpart ? MAX_TRUE_EVOLVE_STEP : MAX_PURE_NUMERIC_LEVEL,
      hasCanonicalTruePair: Boolean(trueCounterpart),
      trueCounterpartName: trueCounterpart?.name || '',
      isHeartSeal: false,
      isTrue: false,
      nextPreviewLabel: '常规池词条',
    };
  }

  const maxLevel = trueCounterpart ? MAX_TRUE_EVOLVE_STEP : MAX_PURE_NUMERIC_LEVEL;
  if (level >= maxLevel) {
    return {
      name,
      eligible: false,
      lockedReason: `已达纯数值强化满阶（+${maxLevel}）`,
      level,
      maxLevel,
      hasCanonicalTruePair: Boolean(trueCounterpart),
      trueCounterpartName: trueCounterpart?.name || '',
      isHeartSeal,
      isTrue: false,
      nextPreviewLabel: `已满阶（+${maxLevel}）`,
    };
  }

  const nextLv = level + 1;
  const willEvolveTrue = Boolean(trueCounterpart && nextLv >= MAX_TRUE_EVOLVE_STEP);
  const ocular = isOcularInsightFortune(name, effect);
  const nextPreviewLabel = willEvolveTrue
    ? `本次成功将蜕凡晋升为原卡「${trueCounterpart.name}」`
    : trueCounterpart
      ? `本次成功升至 +${nextLv}（效能+${ENHANCE_PCT_BOOST_BY_LEVEL[nextLv]}%，距化真还差 ${MAX_TRUE_EVOLVE_STEP - nextLv} 次）`
      : ocular
        ? `原卡无真气运 · 纯数值升至 +${nextLv}（效能+${ENHANCE_PCT_BOOST_BY_LEVEL[nextLv]}% · 无视 ΔDC≤${OCULAR_ANTI_SUPPRESSION_DC_BY_LEVEL[nextLv]}）`
        : `原卡无真气运 · 纯数值升至 +${nextLv}（效能+${ENHANCE_PCT_BOOST_BY_LEVEL[nextLv]}%，不改变原名）`;

  return {
    name,
    eligible: true,
    lockedReason: '',
    level,
    maxLevel,
    hasCanonicalTruePair: Boolean(trueCounterpart),
    trueCounterpartName: trueCounterpart?.name || '',
    willEvolveTrue,
    isHeartSeal,
    isTrue: false,
    nextPreviewLabel,
  };
}

/**
 * Computes fodder success rate (`普通 5% / 真· 15%`, capped at 100%).
 */
export function computeFodderSuccessRate(fodderNames = []) {
  let total = 0;
  let normalCount = 0;
  let trueCount = 0;
  const unique = new Set();
  for (const raw of Array.isArray(fodderNames) ? fodderNames : []) {
    const n = String(raw || '').trim();
    if (!n || unique.has(n)) continue;
    unique.add(n);
    if (isTrueFortuneName(n)) {
      trueCount += 1;
      total += FODDER_RATE_TRUE;
    } else {
      normalCount += 1;
      total += FODDER_RATE_NORMAL;
    }
  }
  return {
    rate: Math.min(100, total),
    rawTotal: total,
    normalCount,
    trueCount,
    totalCount: normalCount + trueCount,
  };
}

/**
 * Creates a fresh session fate ledger.
 */
export function createDefaultFateLedger(init = {}) {
  const openingDiff = normalizeDifficultyTier(init.openingDifficulty || init.difficulty || '普通');
  const curDiff = normalizeDifficultyTier(init.difficulty || openingDiff);
  const finalDiff =
    DIFFICULTY_ORDER[curDiff] >= DIFFICULTY_ORDER[openingDiff] ? curDiff : openingDiff;
  return {
    version: FATE_LEDGER_SCHEMA_VERSION,
    chatId: String(init.chatId || 'default'),
    initialized: Boolean(init.initialized),
    openingDifficulty: openingDiff,
    openingDifficultyDetected: Boolean(init.openingDifficultyDetected),
    difficulty: finalDiff,
    difficultyUpgraded:
      Boolean(init.difficultyUpgraded) || DIFFICULTY_ORDER[finalDiff] > DIFFICULTY_ORDER[openingDiff],
    highestClaimedRealmIndex: Number.isFinite(Number(init.highestClaimedRealmIndex))
      ? Number(init.highestClaimedRealmIndex)
      : 0,
    availableBreakthroughDraws: Math.max(0, Number(init.availableBreakthroughDraws) || 0),
    pendingTripleOffer: Array.isArray(init.pendingTripleOffer) ? init.pendingTripleOffer.slice(0, 3) : null,
    fortuneEnhanceLevels:
      init.fortuneEnhanceLevels && typeof init.fortuneEnhanceLevels === 'object'
        ? { ...init.fortuneEnhanceLevels }
        : {},
    fortuneBaseEffects:
      init.fortuneBaseEffects && typeof init.fortuneBaseEffects === 'object'
        ? { ...init.fortuneBaseEffects }
        : {},
    companionSeals: Array.isArray(init.companionSeals) ? clonePlainSafe(init.companionSeals) : [],
    claimedCompanionNames: Array.isArray(init.claimedCompanionNames)
      ? Array.from(new Set(init.claimedCompanionNames.map((n) => normalizeCompanionCanonicalName(n)).filter(Boolean)))
      : [],
    legacyBaselineCompanions: Array.isArray(init.legacyBaselineCompanions)
      ? clonePlainSafe(init.legacyBaselineCompanions)
      : [],
    historyLog: Array.isArray(init.historyLog) ? clonePlainSafe(init.historyLog).slice(-30) : [],
    floorQiyunOps:
      init.floorQiyunOps && typeof init.floorQiyunOps === 'object'
        ? clonePlainSafe(init.floorQiyunOps)
        : {},
    updatedAt: Number(init.updatedAt) || Date.now(),
  };
}

export function normalizeFateLedger(raw, chatId = 'default') {
  if (!raw || typeof raw !== 'object') {
    return createDefaultFateLedger({ chatId });
  }
  return createDefaultFateLedger({ ...raw, chatId: raw.chatId || chatId });
}

function snapshotLedgerCoreWithoutOps(ledger) {
  const { floorQiyunOps: _omitOps, ...core } = ledger;
  return clonePlainSafe(core);
}

/**
 * Extracts all current Dao Companions + Heart-Seal signals from `stat_data` and `sidecarData`.
 * Sources:
 *  1) `stat_data.道侣` entries
 *  2) `stat_data.人物` / `sidecarData.在场` with `印记` containing `心印`
 *  3) `stat_data.主角.储物袋` items containing `道侣心印` or `红鸾心印`
 */
export function detectHeartSealSignals(statData, sidecarData = null) {
  const found = new Map(); // canonicalName -> { charName, canonicalName, realm, source }

  const register = (rawName, realmStr, source) => {
    const clean = String(rawName || '').trim();
    const canon = normalizeCompanionCanonicalName(clean);
    if (!canon || canon.startsWith('$')) return;
    if (!found.has(canon)) {
      found.set(canon, {
        charName: clean,
        canonicalName: canon,
        realm: String(safeVal(realmStr) || '凡人').trim() || '凡人',
        source,
      });
    } else if (realmStr && String(safeVal(realmStr)).trim()) {
      const existing = found.get(canon);
      if (parseMajorRealmInfo(realmStr).index > parseMajorRealmInfo(existing.realm).index) {
        existing.realm = String(safeVal(realmStr)).trim();
      }
    }
  };

  // Source 1: stat_data.道侣
  const daolv = statData?.道侣 && typeof statData.道侣 === 'object' ? statData.道侣 : {};
  for (const [name, obj] of Object.entries(daolv)) {
    if (!name || name.startsWith('$') || !obj || typeof obj !== 'object') continue;
    register(name, obj.境界, 'daolv');
  }

  // Source 2: sidecarData.在场 / stat_data.人物 with explicit 道侣心印 / 红鸾心印 mark
  const inScene = sidecarData?.在场 && typeof sidecarData.在场 === 'object' ? sidecarData.在场 : {};
  const npcs = statData?.人物 && typeof statData.人物 === 'object' ? statData.人物 : {};
  for (const [name, sObj] of Object.entries(inScene)) {
    if (!name || name.startsWith('$') || !sObj || typeof sObj !== 'object') continue;
    const mark = String(safeVal(sObj.印记) || '').trim();
    if (/道侣心印|红鸾心印|双修心印|同心印/.test(mark)) {
      const npcRealm = npcs[name]?.境界 || daolv[name]?.境界 || '凡人';
      register(name, npcRealm, 'mark');
    }
  }

  // Source 3: stat_data.主角.储物袋 containing named Heart-Seal item (e.g. `云清音的道侣心印`)
  const bag = statData?.主角?.储物袋 && typeof statData.主角.储物袋 === 'object' ? statData.主角.储物袋 : {};
  for (const [itemName, itemObj] of Object.entries(bag)) {
    if (!itemName || itemName.startsWith('$') || !itemObj || typeof itemObj !== 'object') continue;
    const qty = Number(safeVal(itemObj.数量) ?? 1);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const desc = String(safeVal(itemObj.描述) || '').trim();
    const blob = `${itemName} ${desc}`;
    if (!/道侣心印|红鸾心印/.test(blob)) continue;
    // Match against known NPC / Daolv names
    for (const candidateName of [...Object.keys(daolv), ...Object.keys(npcs)]) {
      const canon = normalizeCompanionCanonicalName(candidateName);
      if (canon && canon.length >= 2 && blob.includes(canon)) {
        const realm = daolv[candidateName]?.境界 || npcs[candidateName]?.境界 || '凡人';
        register(candidateName, realm, 'bag');
      }
    }
  }

  return Array.from(found.values());
}

/**
 * Synchronizes a session ledger against live `stat_data`, `#0` opening floor, and companion signals.
 * - First boot on fresh chat (`chatLength <= 2`): detects opening difficulty, anchors initial realm
 *   (so opening preset realm doesn't falsely trigger breakthrough draws), and issues Heart-Seals for any newly formed companions.
 * - First boot on legacy save (`chatLength > 2`): anchors current realm as baseline (zero false draws)
 *   and stores pre-existing companions in `legacyBaselineCompanions` for optional manual claim.
 * - Subsequent turns: detects upward major realm breakthroughs (+3..+7 draws per step) and new companion Heart-Seals.
 */
export function syncFateLedgerWithState(rawLedger, params = {}) {
  const {
    chatId = 'default',
    stContext = null,
    statData = null,
    sidecarData = null,
    chatLength = 0,
  } = params;

  const ledger = normalizeFateLedger(rawLedger, chatId);
  if (!statData || typeof statData !== 'object' || !statData.主角) {
    return { ledger, changed: false, events: [] };
  }

  let changed = false;
  const events = [];
  const hero = statData.主角 || {};
  const realmInfo = parseMajorRealmInfo(hero.境界);
  const signals = detectHeartSealSignals(statData, sidecarData);
  const effectiveChatLen =
    Number.isFinite(Number(chatLength)) && Number(chatLength) > 0
      ? Number(chatLength)
      : Array.isArray(stContext?.chat)
        ? stContext.chat.length
        : 0;

  // 1) First-time initialization for this chat session
  if (!ledger.initialized) {
    const opening = detectOpeningDifficulty(stContext, statData);
    ledger.openingDifficulty = opening.difficulty;
    ledger.openingDifficultyDetected = opening.detected;
    if (DIFFICULTY_ORDER[opening.difficulty] > DIFFICULTY_ORDER[ledger.difficulty] || !ledger.difficultyUpgraded) {
      ledger.difficulty = opening.difficulty;
    }
    ledger.highestClaimedRealmIndex = realmInfo.index;
    ledger.initialized = true;

    const isLegacySave = effectiveChatLen > 2;
    if (isLegacySave && signals.length > 0) {
      // Legacy save protection: record pre-existing companions as baseline candidates (no mass auto-pop)
      ledger.legacyBaselineCompanions = signals.map((s) => ({
        charName: s.charName,
        canonicalName: s.canonicalName,
        realm: s.realm,
        claimed: false,
      }));
    } else if (!isLegacySave && signals.length > 0) {
      // Fresh chat already has a companion on opening -> record as baseline so only new seals trigger,
      // while also making them available for manual claim if desired
      ledger.legacyBaselineCompanions = signals.map((s) => ({
        charName: s.charName,
        canonicalName: s.canonicalName,
        realm: s.realm,
        claimed: false,
      }));
    }

    // Hydrate enhance levels from existing stat_data.主角.气运
    const qMap = hero.气运 && typeof hero.气运 === 'object' ? hero.气运 : {};
    for (const [qName, qVal] of Object.entries(qMap)) {
      if (!qName || qName.startsWith('$') || isTrueFortuneName(qName)) continue;
      const eff = String(safeVal(qVal?.效果) || '').trim();
      const lv = readFortuneEnhanceLevel(qName, eff, ledger);
      if (lv > 0) ledger.fortuneEnhanceLevels[qName] = lv;
      const baseEff = stripEnhanceMarkersFromEffect(eff);
      if (baseEff && !ledger.fortuneBaseEffects[qName]) {
        ledger.fortuneBaseEffects[qName] = baseEff;
      }
    }

    ledger.updatedAt = Date.now();
    changed = true;
    return { ledger, changed, events };
  }

  // 2) Major realm breakthrough detection (strictly monotonic upward)
  if (realmInfo.index > ledger.highestClaimedRealmIndex) {
    let addedDraws = 0;
    const crossedRealms = [];
    for (let r = ledger.highestClaimedRealmIndex + 1; r <= realmInfo.index; r += 1) {
      const grant = computeBreakthroughDrawsForRealm(r);
      addedDraws += grant;
      crossedRealms.push(`${CANONICAL_MAJOR_REALMS[r]?.name || `第${r}境`}(+${grant})`);
    }
    ledger.highestClaimedRealmIndex = realmInfo.index;
    ledger.availableBreakthroughDraws += addedDraws;
    ledger.historyLog.push({
      ts: Date.now(),
      type: 'breakthrough',
      text: `突破至「${realmInfo.name}」，获得 ${addedDraws} 次突破抽取（${crossedRealms.join(' · ')}）`,
    });
    if (ledger.historyLog.length > 30) ledger.historyLog = ledger.historyLog.slice(-30);
    events.push({ type: 'breakthrough', addedDraws, realmName: realmInfo.name, realmIndex: realmInfo.index });
    changed = true;
  }

  // 3) Companion Heart-Seal detection (lifetime deduplicated by normalized character name)
  const claimedSet = new Set(ledger.claimedCompanionNames);
  const legacySet = new Set(
    (ledger.legacyBaselineCompanions || []).map((c) => normalizeCompanionCanonicalName(c.canonicalName || c.charName))
  );

  for (const sig of signals) {
    // Refresh live realm on existing pending seal tickets
    const existingPending = ledger.companionSeals.find(
      (s) => s.canonicalName === sig.canonicalName && s.status === 'pending'
    );
    if (existingPending) {
      const nextRate = computeCompanionSealSuccessRate(sig.realm);
      if (existingPending.snapshotRealm !== sig.realm || existingPending.successRate !== nextRate) {
        existingPending.snapshotRealm = sig.realm;
        existingPending.successRate = nextRate;
        changed = true;
      }
      continue;
    }

    if (claimedSet.has(sig.canonicalName) || legacySet.has(sig.canonicalName)) {
      // Update stored realm on legacy candidate if still unclaimed
      const legItem = (ledger.legacyBaselineCompanions || []).find(
        (c) => normalizeCompanionCanonicalName(c.canonicalName || c.charName) === sig.canonicalName
      );
      if (legItem && legItem.realm !== sig.realm) {
        legItem.realm = sig.realm;
        changed = true;
      }
      continue;
    }

    // Brand-new companion Heart-Seal discovered!
    const orderIndex = ledger.companionSeals.length + 1;
    const rate = computeCompanionSealSuccessRate(sig.realm);
    const sealTicket = {
      id: `seal_${orderIndex}_${sig.canonicalName}`,
      charName: sig.charName,
      canonicalName: sig.canonicalName,
      orderIndex,
      snapshotRealm: sig.realm,
      successRate: rate,
      status: 'pending',
      actionTaken: '',
      resultSummary: '',
      source: sig.source,
      createdAt: Date.now(),
    };
    ledger.companionSeals.push(sealTicket);
    ledger.claimedCompanionNames.push(sig.canonicalName);
    claimedSet.add(sig.canonicalName);
    ledger.historyLog.push({
      ts: Date.now(),
      type: 'heart-seal-unlock',
      text: `与「${sig.charName}」（${sig.realm}）结成第 ${orderIndex} 枚道侣心印，成功率 ${rate}%`,
    });
    if (ledger.historyLog.length > 30) ledger.historyLog = ledger.historyLog.slice(-30);
    events.push({ type: 'heart-seal-unlock', seal: sealTicket });
    changed = true;
  }

  // 4) Sync base effects cache for newly added ordinary fortunes
  const qMap = hero.气运 && typeof hero.气运 === 'object' ? hero.气运 : {};
  for (const [qName, qVal] of Object.entries(qMap)) {
    if (!qName || qName.startsWith('$') || isTrueFortuneName(qName)) continue;
    const eff = String(safeVal(qVal?.效果) || '').trim();
    const baseEff = stripEnhanceMarkersFromEffect(eff);
    if (baseEff && !ledger.fortuneBaseEffects[qName]) {
      ledger.fortuneBaseEffects[qName] = baseEff;
      changed = true;
    }
  }

  if (changed) {
    ledger.updatedAt = Date.now();
  }
  return { ledger, changed, events };
}

/**
 * Manually claims a legacy/existing companion's Heart-Seal (still strictly lifetime deduplicated!).
 */
export function claimLegacyCompanionSeal(rawLedger, charName, realmStr = '凡人') {
  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  const cleanName = String(charName || '').trim();
  const canon = normalizeCompanionCanonicalName(cleanName);
  if (!canon) {
    return { ok: false, ledger, reason: '请输入有效的道侣姓名' };
  }
  if (ledger.claimedCompanionNames.includes(canon)) {
    return { ok: false, ledger, reason: `「${cleanName}」的道侣心印已登记，不可重复领取` };
  }
  const orderIndex = ledger.companionSeals.length + 1;
  const cleanRealm = String(realmStr || '凡人').trim() || '凡人';
  const rate = computeCompanionSealSuccessRate(cleanRealm);
  const ticket = {
    id: `seal_${orderIndex}_${canon}`,
    charName: cleanName,
    canonicalName: canon,
    orderIndex,
    snapshotRealm: cleanRealm,
    successRate: rate,
    status: 'pending',
    actionTaken: '',
    resultSummary: '',
    source: 'manual',
    createdAt: Date.now(),
  };
  ledger.companionSeals.push(ticket);
  ledger.claimedCompanionNames.push(canon);
  for (const leg of ledger.legacyBaselineCompanions || []) {
    if (normalizeCompanionCanonicalName(leg.canonicalName || leg.charName) === canon) {
      leg.claimed = true;
    }
  }
  ledger.historyLog.push({
    ts: Date.now(),
    type: 'heart-seal-manual',
    text: `手动补录「${cleanName}」（${cleanRealm}）第 ${orderIndex} 枚道侣心印，成功率 ${rate}%`,
  });
  ledger.updatedAt = Date.now();
  return { ok: true, ledger, seal: ticket };
}

/**
 * Upgrades difficulty strictly upward (`简单 -> 普通 -> 困难`).
 */
export function applyDifficultyUpgrade(rawLedger, targetDifficulty) {
  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  const next = normalizeDifficultyTier(targetDifficulty);
  if (!canUpgradeDifficulty(ledger.difficulty, next)) {
    return {
      ok: false,
      ledger,
      reason: `当前已为「${ledger.difficulty}」难度，仅允许向更高难度单向升阶`,
    };
  }
  const prev = ledger.difficulty;
  ledger.difficulty = next;
  ledger.difficultyUpgraded = true;
  ledger.historyLog.push({
    ts: Date.now(),
    type: 'difficulty-upgrade',
    text: `天道难度由「${prev}」单向升阶至「${next}」`,
  });
  ledger.updatedAt = Date.now();
  return { ok: true, ledger, prevDifficulty: prev, difficulty: next };
}

function resolveHeroGenderKind(statData) {
  const g = String(safeVal(statData?.主角?.性别) || '').trim();
  if (/女/.test(g)) return 'female';
  if (/男/.test(g)) return 'male';
  return 'unknown';
}

function buildOwnedBaseNameSet(statData) {
  const ownedExact = new Set();
  const ownedBase = new Set();
  const qMap = statData?.主角?.气运 && typeof statData.主角.气运 === 'object' ? statData.主角.气运 : {};
  for (const k of Object.keys(qMap)) {
    const clean = String(k || '').trim();
    if (!clean || clean.startsWith('$')) continue;
    ownedExact.add(clean);
    ownedBase.add(stripTrueFortunePrefix(clean));
  }
  return { ownedExact, ownedBase };
}

/**
 * Builds the purified regular breakthrough draw pool:
 *  - 100% strictly authentic 749 catalog
 *  - Excludes ALL Heart-Seal special pool fortunes AND their authentic `真·` pairs (e.g. `真·重瞳者`)
 *  - Excludes negative flaws (`NEGATIVE_FORTUNE_RE`)
 *  - Excludes hero-gender incompatible erotic pools
 *  - Excludes already-owned fortunes (bidirectional `base <-> 真·` deduplication)
 */
export function getEligibleBreakthroughPool(statData) {
  const gender = resolveHeroGenderKind(statData);
  const { ownedExact, ownedBase } = buildOwnedBaseNameSet(statData);
  const seen = new Set();
  const out = [];

  for (const item of CANONICAL_749_FORTUNES) {
    if (seen.has(item.name)) continue;
    seen.add(item.name);

    // 1) Bidirectional physical isolation of Heart-Seal special pool (incl. 真·重瞳者)
    if (HEART_SEAL_ISOLATED_ALL_NAMES.has(item.name)) continue;

    // 2) Exclude already owned (both exact and bidirectional base<->真·)
    if (ownedExact.has(item.name) || ownedBase.has(stripTrueFortunePrefix(item.name))) continue;

    // 3) Gender compatibility
    if (gender === 'male' && (item.poolId === 'ero_female' || item.poolId === 'heavy_female')) continue;
    if (gender === 'female' && item.poolId === 'ero_male') continue;

    // 4) Purify negative flaws from breakthrough rewards
    const slot = classifyFortuneHeavenlyDaoSlot(item.name, item.desc, '被动');
    if (slot.slot === 'negative_flaw') continue;

    out.push(item);
  }
  return out;
}

/**
 * Builds the eligible Dao Companion Heart-Seal Special Pool (unowned base special fortunes only).
 */
export function getEligibleHeartSealDrawPool(statData) {
  const gender = resolveHeroGenderKind(statData);
  const { ownedExact, ownedBase } = buildOwnedBaseNameSet(statData);
  const out = [];

  for (const name of HEART_SEAL_SPECIAL_POOL_NAMES) {
    const entry = CANONICAL_749_BY_NAME.get(name);
    if (!entry) continue;
    if (ownedExact.has(name) || ownedBase.has(name)) continue;

    if (!HEART_SEAL_UNIVERSAL_INSIGHT_NAMES.has(name)) {
      if (gender === 'male' && (entry.poolId === 'ero_female' || entry.poolId === 'heavy_female')) continue;
      if (gender === 'female' && entry.poolId === 'ero_male') continue;
    }
    out.push(entry);
  }
  return out;
}

function pickWeightedFromPool(pool, trueRate, rng) {
  const trueItems = pool.filter((x) => x.isTrue);
  const normalItems = pool.filter((x) => !x.isTrue);
  let bucket = pool;
  if (trueItems.length > 0 && normalItems.length > 0) {
    bucket = rng() < trueRate ? trueItems : normalItems;
  } else if (trueItems.length > 0) {
    bucket = trueItems;
  } else {
    bucket = normalItems;
  }
  if (bucket.length === 0) return null;
  const idx = Math.min(bucket.length - 1, Math.floor(rng() * bucket.length));
  return bucket[idx];
}

/**
 * Builds a standard 4-field MVU `stat_data.主角.气运[name]` entry from a canonical 749 catalog entry.
 */
export function buildCanonicalMvuQiyunEntry(catalogEntry) {
  const desc = String(catalogEntry?.desc || '').trim();
  const isActive = /主动|催动|发动|施展|开启|启动|召唤|模拟|签到|选择|商店|抽奖|遥控|停止|强制/.test(
    `${catalogEntry?.name || ''} ${desc}`
  );
  return {
    类型: isActive ? '主动' : '被动',
    效果: desc,
    使用状态: isActive ? '激活' : '常驻',
    压制状态: '正常',
  };
}

/**
 * Records a per-floor Qiyun operation into `ledger.floorQiyunOps[floorKey]`
 * for both `reprocessLatestFloorVariables` protection and `handleFloorRollback` reversal.
 */
export function recordFloorQiyunOperation(ledger, floorKey, prevLedgerCore, delta = {}) {
  if (!floorKey) return;
  if (!ledger.floorQiyunOps || typeof ledger.floorQiyunOps !== 'object') {
    ledger.floorQiyunOps = {};
  }
  let rec = ledger.floorQiyunOps[floorKey];
  if (!rec) {
    rec = {
      floorKey,
      createdAt: Date.now(),
      prevLedgerState: clonePlainSafe(prevLedgerCore),
      addedKeys: [],
      removedMap: {},
      mutatedBeforeMap: {},
      mutatedAfterMap: {},
    };
    ledger.floorQiyunOps[floorKey] = rec;
  }

  for (const [k, origVal] of Object.entries(delta.removedMap || {})) {
    if (!rec.removedMap[k] && !rec.addedKeys.includes(k)) {
      rec.removedMap[k] = clonePlainSafe(origVal);
    }
    delete rec.mutatedAfterMap[k];
    rec.addedKeys = rec.addedKeys.filter((x) => x !== k);
  }

  for (const [k, beforeVal] of Object.entries(delta.mutatedBeforeMap || {})) {
    if (!rec.mutatedBeforeMap[k] && !rec.addedKeys.includes(k)) {
      rec.mutatedBeforeMap[k] = clonePlainSafe(beforeVal);
    }
  }

  for (const [k, afterVal] of Object.entries(delta.mutatedAfterMap || {})) {
    rec.mutatedAfterMap[k] = clonePlainSafe(afterVal);
    delete rec.removedMap[k];
  }

  for (const k of delta.addedKeys || []) {
    if (!rec.addedKeys.includes(k)) {
      rec.addedKeys.push(k);
    }
    delete rec.removedMap[k];
  }

  // Keep floorQiyunOps bounded to 24 recent floor keys
  const keys = Object.keys(ledger.floorQiyunOps);
  if (keys.length > 24) {
    keys
      .sort((a, b) => (ledger.floorQiyunOps[a]?.createdAt || 0) - (ledger.floorQiyunOps[b]?.createdAt || 0))
      .slice(0, keys.length - 24)
      .forEach((oldKey) => {
        delete ledger.floorQiyunOps[oldKey];
      });
  }
}

/**
 * Replays recorded current-floor Qiyun operations idempotently onto `statData.主角.气运`
 * during `reprocessLatestFloorVariables` so freshly drawn/strengthened fortunes are NEVER wiped.
 */
export function applyFloorQiyunOpsToStatData(ledger, statData, floorKey) {
  if (!ledger?.floorQiyunOps || !floorKey || !statData?.主角) {
    return { applied: false, addedCount: 0, removedCount: 0, updatedCount: 0 };
  }
  const rec = ledger.floorQiyunOps[floorKey];
  if (!rec) {
    return { applied: false, addedCount: 0, removedCount: 0, updatedCount: 0 };
  }
  if (!statData.主角.气运 || typeof statData.主角.气运 !== 'object') {
    statData.主角.气运 = {};
  }
  const qMap = statData.主角.气运;
  let removedCount = 0;
  let updatedCount = 0;

  for (const remKey of Object.keys(rec.removedMap || {})) {
    if (remKey in qMap) {
      delete qMap[remKey];
      removedCount += 1;
    }
  }
  for (const [k, afterVal] of Object.entries(rec.mutatedAfterMap || {})) {
    qMap[k] = clonePlainSafe(afterVal);
    updatedCount += 1;
  }
  return {
    applied: true,
    addedCount: (rec.addedKeys || []).length,
    removedCount,
    updatedCount,
  };
}

/**
 * Rolls back `floorQiyunOps` when a floor is deleted (`>= targetFloor`) or swiped to another page.
 * Restores `availableBreakthroughDraws`, `highestClaimedRealmIndex`, `fortuneEnhanceLevels`,
 * `companionSeals`, etc. from the earliest affected snapshot's `prevLedgerState`.
 */
export function rollbackFloorQiyunOps(rawLedger, opts = {}) {
  const ledger = normalizeFateLedger(rawLedger, opts.chatId || rawLedger?.chatId);
  const chatId = String(opts.chatId || ledger.chatId || 'default');
  const targetFloor = Number(opts.targetFloor);
  const hasFloorNum = Number.isFinite(targetFloor);
  const targetSwipeId =
    opts.targetSwipeId !== undefined && opts.targetSwipeId !== null
      ? Number(opts.targetSwipeId)
      : NaN;
  const reason = String(opts.reason || 'delete');

  const opsMap = ledger.floorQiyunOps || {};
  const matchedEntries = [];

  for (const [key, rec] of Object.entries(opsMap)) {
    const parts = key.split('::');
    if (parts.length < 3) continue;
    const [kChat, kFloorStr, kSwipeStr] = parts;
    if (kChat !== chatId) continue;
    const kFloor = Number(kFloorStr);
    const kSwipe = Number(kSwipeStr);
    if (!Number.isFinite(kFloor)) continue;

    let hit = false;
    if (!hasFloorNum) {
      hit = true;
    } else if (reason === 'swipe') {
      if (kFloor > targetFloor) {
        hit = true;
      } else if (kFloor === targetFloor && Number.isFinite(targetSwipeId) && kSwipe !== targetSwipeId) {
        hit = true;
      }
    } else {
      if (kFloor >= targetFloor) hit = true;
    }

    if (hit) {
      matchedEntries.push({ key, floor: kFloor, swipe: kSwipe, rec });
    }
  }

  if (matchedEntries.length === 0) {
    return {
      rolledBack: false,
      ledger,
      revertedKeys: [],
      qiyunRestorePatch: { restoreEntries: {}, removeKeys: [] },
    };
  }

  matchedEntries.sort((a, b) => (a.rec?.createdAt || 0) - (b.rec?.createdAt || 0));
  const earliest = matchedEntries[0];
  const prevState = earliest.rec?.prevLedgerState;

  // Build reverse patch for stat_data.主角.气运 (applied newest -> oldest)
  const restoreEntries = {};
  const removeKeys = new Set();
  for (let i = matchedEntries.length - 1; i >= 0; i -= 1) {
    const rec = matchedEntries[i].rec;
    for (const k of rec.addedKeys || []) {
      removeKeys.add(k);
      delete restoreEntries[k];
    }
    for (const [k, origVal] of Object.entries(rec.mutatedBeforeMap || {})) {
      restoreEntries[k] = clonePlainSafe(origVal);
      removeKeys.delete(k);
    }
    for (const [k, origVal] of Object.entries(rec.removedMap || {})) {
      restoreEntries[k] = clonePlainSafe(origVal);
      removeKeys.delete(k);
    }
  }

  const remainingOps = { ...opsMap };
  for (const item of matchedEntries) {
    delete remainingOps[item.key];
  }

  const restoredLedger = prevState
    ? createDefaultFateLedger({
        ...prevState,
        chatId,
        floorQiyunOps: remainingOps,
        updatedAt: Date.now(),
      })
    : createDefaultFateLedger({
        ...ledger,
        floorQiyunOps: remainingOps,
        updatedAt: Date.now(),
      });

  return {
    rolledBack: true,
    ledger: restoredLedger,
    revertedKeys: matchedEntries.map((m) => m.key),
    qiyunRestorePatch: {
      restoreEntries,
      removeKeys: Array.from(removeKeys),
    },
  };
}

/**
 * Prepares a 3-choice offer (or returns existing pending offer) for breakthrough draws.
 * Consumes 1 draw only when the player confirms a choice (or executes single draw).
 */
export function generateBreakthroughTripleOffer(rawLedger, statData, rng = Math.random) {
  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  if (ledger.availableBreakthroughDraws <= 0) {
    return { ok: false, ledger, reason: '当前没有剩余突破抽取次数' };
  }
  const pool = getEligibleBreakthroughPool(statData);
  if (pool.length === 0) {
    return { ok: false, ledger, reason: '原卡常规突破气运池已全部集齐' };
  }
  const profile = getDifficultyProfile(ledger.difficulty);
  const picks = [];
  const chosenNames = new Set();
  const working = [...pool];
  const targetCount = Math.min(3, working.length);

  for (let i = 0; i < targetCount; i += 1) {
    const available = working.filter((x) => !chosenNames.has(x.name));
    const picked = pickWeightedFromPool(available, profile.trueRate, rng);
    if (!picked) break;
    chosenNames.add(picked.name);
    picks.push({
      name: picked.name,
      poolId: picked.poolId,
      poolLabel: picked.poolLabel,
      desc: picked.desc,
      isTrue: picked.isTrue,
    });
  }

  ledger.pendingTripleOffer = picks;
  ledger.updatedAt = Date.now();
  return { ok: true, ledger, choices: picks };
}

/**
 * Executes a breakthrough draw (either direct single draw OR confirming a pick from pendingTripleOffer).
 * Returns the updated ledger and a `statMutator(draft)` function for atomic MVU write-back.
 */
export function prepareBreakthroughDrawExecution(rawLedger, statData, opts = {}) {
  const {
    chosenName = '',
    floorKey = '',
    rng = Math.random,
  } = opts;

  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  if (ledger.availableBreakthroughDraws <= 0) {
    return { ok: false, ledger, reason: '当前没有剩余突破抽取次数' };
  }

  const pool = getEligibleBreakthroughPool(statData);
  if (pool.length === 0) {
    return { ok: false, ledger, reason: '原卡常规突破气运池已全部集齐' };
  }

  let selected = null;
  if (chosenName) {
    const offerMatch = (ledger.pendingTripleOffer || []).find((c) => c.name === chosenName);
    selected = (offerMatch && lookupCanonical749Fortune(offerMatch.name)) || pool.find((x) => x.name === chosenName) || null;
    if (!selected || HEART_SEAL_ISOLATED_ALL_NAMES.has(selected.name)) {
      return { ok: false, ledger, reason: `所选气运「${chosenName}」不在当前有效突破池内` };
    }
  } else {
    const profile = getDifficultyProfile(ledger.difficulty);
    selected = pickWeightedFromPool(pool, profile.trueRate, rng);
  }

  if (!selected) {
    return { ok: false, ledger, reason: '未能从常规突破池抽到有效气运' };
  }

  const prevCore = snapshotLedgerCoreWithoutOps(ledger);
  const mvuEntry = buildCanonicalMvuQiyunEntry(selected);

  ledger.availableBreakthroughDraws = Math.max(0, ledger.availableBreakthroughDraws - 1);
  ledger.pendingTripleOffer = null;
  if (!selected.isTrue) {
    ledger.fortuneBaseEffects[selected.name] = selected.desc;
  }
  ledger.historyLog.push({
    ts: Date.now(),
    type: 'breakthrough-draw',
    text: `破境造化抽得${selected.isTrue ? '真·气运' : '气运'}「${selected.name}」（剩余 ${ledger.availableBreakthroughDraws} 次）`,
  });
  if (ledger.historyLog.length > 30) ledger.historyLog = ledger.historyLog.slice(-30);
  ledger.updatedAt = Date.now();

  recordFloorQiyunOperation(ledger, floorKey, prevCore, {
    addedKeys: [selected.name],
    mutatedAfterMap: { [selected.name]: mvuEntry },
  });

  const statMutator = (draft) => {
    if (!draft.主角 || typeof draft.主角 !== 'object') draft.主角 = {};
    if (!draft.主角.气运 || typeof draft.主角.气运 !== 'object') draft.主角.气运 = {};
    draft.主角.气运[selected.name] = clonePlainSafe(mvuEntry);
  };

  return {
    ok: true,
    ledger,
    drawnFortune: selected,
    mvuEntry,
    statMutator,
  };
}

/**
 * Executes ordinary breakthrough furnace strengthening:
 *  - Strictly blocks `真·` fortunes AND Heart-Seal special pool fortunes as targets.
 *  - Accepts any other owned fortune (including opening negative flaws!) as fodder (`5%` normal / `15%` true).
 *  - Consumes ALL fodder regardless of success or failure.
 *  - On success:
 *      - Authentic `真·` pair exists: `+1 -> +2 -> evolve into authentic 真·<name>` (removes old base key).
 *      - No authentic `真·` pair: pure numeric `+1 .. +5` keeping original key name + `ΔDC≤42..110` tail note.
 */
export function prepareRegularStrengthenExecution(rawLedger, statData, opts = {}) {
  const {
    targetName = '',
    fodderNames = [],
    floorKey = '',
    rng = Math.random,
  } = opts;

  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  const qMap = statData?.主角?.气运 && typeof statData.主角.气运 === 'object' ? statData.主角.气运 : {};
  const cleanTarget = String(targetName || '').trim();
  if (!cleanTarget || !qMap[cleanTarget]) {
    return { ok: false, ledger, reason: '请先选择一项当前拥有的普通气运作为强化目标' };
  }

  const targetInfo = inspectFortuneStrengthenTarget(cleanTarget, qMap[cleanTarget], ledger, 'regular');
  if (!targetInfo.eligible) {
    return { ok: false, ledger, reason: targetInfo.lockedReason || '该气运当前无法在常规炉鼎强化' };
  }

  const cleanFodders = Array.from(
    new Set(
      (Array.isArray(fodderNames) ? fodderNames : [])
        .map((n) => String(n || '').trim())
        .filter((n) => n && n !== cleanTarget && Boolean(qMap[n]))
    )
  );
  if (cleanFodders.length === 0) {
    return { ok: false, ledger, reason: '请至少勾选 1 项其他气运作为献祭耗材' };
  }

  const rateInfo = computeFodderSuccessRate(cleanFodders);
  const roll = Math.floor(rng() * 10000) / 100; // 0.00 .. 99.99
  const succeeded = roll < rateInfo.rate;

  const prevCore = snapshotLedgerCoreWithoutOps(ledger);
  const removedMap = {};
  for (const fName of cleanFodders) {
    removedMap[fName] = clonePlainSafe(qMap[fName]);
    delete ledger.fortuneEnhanceLevels[fName];
    delete ledger.fortuneBaseEffects[fName];
  }

  const beforeTargetObj = clonePlainSafe(qMap[cleanTarget]);
  const mutatedBeforeMap = {};
  const mutatedAfterMap = {};
  const addedKeys = [];
  let resultFortuneName = cleanTarget;
  let evolvedToTrue = false;
  let newLevel = targetInfo.level;

  if (succeeded) {
    const nextLv = targetInfo.level + 1;
    const truePair = getCanonicalTrueCounterpart(cleanTarget);
    if (truePair && nextLv >= MAX_TRUE_EVOLVE_STEP) {
      // Evolve into authentic original-card `真·` fortune!
      evolvedToTrue = true;
      resultFortuneName = truePair.name;
      newLevel = MAX_TRUE_EVOLVE_STEP;
      const evolvedEntry = buildCanonicalMvuQiyunEntry(truePair);
      removedMap[cleanTarget] = beforeTargetObj;
      addedKeys.push(truePair.name);
      mutatedAfterMap[truePair.name] = evolvedEntry;
      delete ledger.fortuneEnhanceLevels[cleanTarget];
      delete ledger.fortuneBaseEffects[cleanTarget];
    } else {
      // Pure numeric strengthening keeping original key name
      newLevel = nextLv;
      const baseEff =
        ledger.fortuneBaseEffects[cleanTarget] ||
        lookupCanonical749Fortune(cleanTarget)?.desc ||
        stripEnhanceMarkersFromEffect(safeVal(beforeTargetObj?.效果));
      ledger.fortuneBaseEffects[cleanTarget] = baseEff;
      ledger.fortuneEnhanceLevels[cleanTarget] = nextLv;

      const updatedObj = {
        类型: String(safeVal(beforeTargetObj?.类型) || '被动'),
        效果: buildEnhancedEffectText(cleanTarget, baseEff, nextLv),
        使用状态: String(safeVal(beforeTargetObj?.使用状态) || '常驻'),
        压制状态: String(safeVal(beforeTargetObj?.压制状态) || '正常'),
      };
      mutatedBeforeMap[cleanTarget] = beforeTargetObj;
      mutatedAfterMap[cleanTarget] = updatedObj;
    }
  }

  const outcomeSummary = succeeded
    ? evolvedToTrue
      ? `淬炼化真成功！「${cleanTarget}」晋升为原卡「${resultFortuneName}」（成功率 ${rateInfo.rate}%，消耗 ${cleanFodders.length} 项耗材）`
      : `强化成功！「${cleanTarget}」升至 +${newLevel}（成功率 ${rateInfo.rate}%，消耗 ${cleanFodders.length} 项耗材）`
    : `强化未成（掷骰 ${roll.toFixed(1)} ≥ ${rateInfo.rate}%），「${cleanTarget}」保持原状，已消耗 ${cleanFodders.length} 项耗材`;

  ledger.historyLog.push({
    ts: Date.now(),
    type: succeeded ? 'strengthen-success' : 'strengthen-fail',
    text: outcomeSummary,
  });
  if (ledger.historyLog.length > 30) ledger.historyLog = ledger.historyLog.slice(-30);
  ledger.updatedAt = Date.now();

  recordFloorQiyunOperation(ledger, floorKey, prevCore, {
    addedKeys,
    removedMap,
    mutatedBeforeMap,
    mutatedAfterMap,
  });

  const statMutator = (draft) => {
    if (!draft.主角 || typeof draft.主角 !== 'object') draft.主角 = {};
    if (!draft.主角.气运 || typeof draft.主角.气运 !== 'object') draft.主角.气运 = {};
    for (const fName of cleanFodders) {
      delete draft.主角.气运[fName];
    }
    if (succeeded) {
      if (evolvedToTrue) {
        delete draft.主角.气运[cleanTarget];
        draft.主角.气运[resultFortuneName] = clonePlainSafe(mutatedAfterMap[resultFortuneName]);
      } else {
        draft.主角.气运[cleanTarget] = clonePlainSafe(mutatedAfterMap[cleanTarget]);
      }
    }
  };

  return {
    ok: true,
    ledger,
    succeeded,
    evolvedToTrue,
    targetName: cleanTarget,
    resultFortuneName,
    newLevel,
    rate: rateInfo.rate,
    roll,
    consumedFodders: cleanFodders,
    summary: outcomeSummary,
    statMutator,
  };
}

/**
 * Executes a Dao Companion Heart-Seal Pool action (mutually exclusive `'draw'` vs `'strengthen'`):
 *  - 1st Heart-Seal (`orderIndex === 1`): ONLY `'draw'` is permitted.
 *  - 2nd+ Heart-Seal (`orderIndex >= 2`): `'draw'` OR `'strengthen'` (mutually exclusive; consuming the seal ticket).
 *  - Probability is strictly computed from the companion's original-card realm (`15%..100%`).
 *  - `'strengthen'` requires ZERO fodder and strictly applies to owned Heart-Seal special pool fortunes.
 */
export function prepareHeartSealExecution(rawLedger, statData, opts = {}) {
  const {
    sealId = '',
    action = 'draw', // 'draw' | 'strengthen'
    targetName = '',
    floorKey = '',
    rng = Math.random,
  } = opts;

  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  const sealIdx = sealId
    ? ledger.companionSeals.findIndex((s) => s.id === sealId && s.status === 'pending')
    : ledger.companionSeals.findIndex((s) => s.status === 'pending');

  if (sealIdx < 0) {
    return { ok: false, ledger, reason: '当前暂无待开启的道侣心印机缘' };
  }

  const seal = ledger.companionSeals[sealIdx];
  const act = action === 'strengthen' ? 'strengthen' : 'draw';
  if (act === 'strengthen' && seal.orderIndex < 2) {
    return { ok: false, ledger, reason: '首次道侣心印仅开放专属池抽取，第 2 次起方可选择强化专属气运' };
  }

  // Refresh live realm from stat_data.道侣 if present
  const liveDaolvObj = statData?.道侣?.[seal.charName] || null;
  const effectiveRealm = String(safeVal(liveDaolvObj?.境界) || seal.snapshotRealm || '凡人').trim();
  const successRate = computeCompanionSealSuccessRate(effectiveRealm);

  const qMap = statData?.主角?.气运 && typeof statData.主角.气运 === 'object' ? statData.主角.气运 : {};
  let drawCandidate = null;
  let targetInfo = null;

  if (act === 'draw') {
    const specialPool = getEligibleHeartSealDrawPool(statData);
    if (specialPool.length === 0) {
      return { ok: false, ledger, reason: '道侣心印专属气运池已全部集齐' };
    }
    const pickIdx = Math.min(specialPool.length - 1, Math.floor(rng() * specialPool.length));
    drawCandidate = specialPool[pickIdx];
  } else {
    const cleanTarget = String(targetName || '').trim();
    if (!cleanTarget || !qMap[cleanTarget]) {
      return { ok: false, ledger, reason: '请选择一项已拥有的道侣心印专属气运进行强化' };
    }
    targetInfo = inspectFortuneStrengthenTarget(cleanTarget, qMap[cleanTarget], ledger, 'heart_seal');
    if (!targetInfo.eligible) {
      return { ok: false, ledger, reason: targetInfo.lockedReason || '该气运无法通过道侣心印强化' };
    }
  }

  const prevCore = snapshotLedgerCoreWithoutOps(ledger);
  const roll = Math.floor(rng() * 10000) / 100;
  const succeeded = roll < successRate;

  const addedKeys = [];
  const removedMap = {};
  const mutatedBeforeMap = {};
  const mutatedAfterMap = {};
  let resultFortuneName = '';
  let evolvedToTrue = false;
  let newLevel = 0;

  if (succeeded) {
    if (act === 'draw' && drawCandidate) {
      resultFortuneName = drawCandidate.name;
      const entry = buildCanonicalMvuQiyunEntry(drawCandidate);
      addedKeys.push(drawCandidate.name);
      mutatedAfterMap[drawCandidate.name] = entry;
      ledger.fortuneBaseEffects[drawCandidate.name] = drawCandidate.desc;
    } else if (act === 'strengthen' && targetInfo) {
      const cleanTarget = targetInfo.name;
      const beforeTargetObj = clonePlainSafe(qMap[cleanTarget]);
      const nextLv = targetInfo.level + 1;
      const truePair = getCanonicalTrueCounterpart(cleanTarget);
      if (truePair && nextLv >= MAX_TRUE_EVOLVE_STEP) {
        evolvedToTrue = true;
        resultFortuneName = truePair.name;
        newLevel = MAX_TRUE_EVOLVE_STEP;
        const evolvedEntry = buildCanonicalMvuQiyunEntry(truePair);
        removedMap[cleanTarget] = beforeTargetObj;
        addedKeys.push(truePair.name);
        mutatedAfterMap[truePair.name] = evolvedEntry;
        delete ledger.fortuneEnhanceLevels[cleanTarget];
        delete ledger.fortuneBaseEffects[cleanTarget];
      } else {
        resultFortuneName = cleanTarget;
        newLevel = nextLv;
        const baseEff =
          ledger.fortuneBaseEffects[cleanTarget] ||
          lookupCanonical749Fortune(cleanTarget)?.desc ||
          stripEnhanceMarkersFromEffect(safeVal(beforeTargetObj?.效果));
        ledger.fortuneBaseEffects[cleanTarget] = baseEff;
        ledger.fortuneEnhanceLevels[cleanTarget] = nextLv;
        mutatedBeforeMap[cleanTarget] = beforeTargetObj;
        mutatedAfterMap[cleanTarget] = {
          类型: String(safeVal(beforeTargetObj?.类型) || '被动'),
          效果: buildEnhancedEffectText(cleanTarget, baseEff, nextLv),
          使用状态: String(safeVal(beforeTargetObj?.使用状态) || '常驻'),
          压制状态: String(safeVal(beforeTargetObj?.压制状态) || '正常'),
        };
      }
    }
  }

  const summary =
    act === 'draw'
      ? succeeded
        ? `红鸾心印共鸣成功！「${seal.charName}」（${effectiveRealm}·${successRate}%）赐予专属气运「${resultFortuneName}」`
        : `红鸾心印抽取未中（掷骰 ${roll.toFixed(1)} ≥ ${successRate}%），本次「${seal.charName}」心印机缘已核销`
      : succeeded
        ? evolvedToTrue
          ? `红鸾心印化真成功！「${targetInfo.name}」借「${seal.charName}」之力晋升为原卡「${resultFortuneName}」`
          : `红鸾心印强化成功！「${resultFortuneName}」纯数值升至 +${newLevel}（无视 ΔDC≤${OCULAR_ANTI_SUPPRESSION_DC_BY_LEVEL[newLevel] || 42}）`
        : `红鸾心印强化未中（掷骰 ${roll.toFixed(1)} ≥ ${successRate}%），本次「${seal.charName}」心印机缘已核销`;

  seal.snapshotRealm = effectiveRealm;
  seal.successRate = successRate;
  seal.status = 'used';
  seal.actionTaken = act;
  seal.resultSummary = summary;
  seal.resolvedAt = Date.now();

  ledger.historyLog.push({
    ts: Date.now(),
    type: `heart-seal-${act}-${succeeded ? 'ok' : 'fail'}`,
    text: summary,
  });
  if (ledger.historyLog.length > 30) ledger.historyLog = ledger.historyLog.slice(-30);
  ledger.updatedAt = Date.now();

  recordFloorQiyunOperation(ledger, floorKey, prevCore, {
    addedKeys,
    removedMap,
    mutatedBeforeMap,
    mutatedAfterMap,
  });

  const statMutator = (draft) => {
    if (!succeeded) return;
    if (!draft.主角 || typeof draft.主角 !== 'object') draft.主角 = {};
    if (!draft.主角.气运 || typeof draft.主角.气运 !== 'object') draft.主角.气运 = {};
    for (const remKey of Object.keys(removedMap)) {
      delete draft.主角.气运[remKey];
    }
    for (const [k, v] of Object.entries(mutatedAfterMap)) {
      draft.主角.气运[k] = clonePlainSafe(v);
    }
  };

  return {
    ok: true,
    ledger,
    action: act,
    succeeded,
    evolvedToTrue,
    seal: clonePlainSafe(seal),
    resultFortuneName,
    newLevel,
    rate: successRate,
    roll,
    summary,
    statMutator,
  };
}

/**
 * Helper to prune `extension_settings.fateLedgers` to at most `MAX_PERSISTED_FATE_LEDGERS` recent chats.
 */
export function prunePersistedFateLedgers(ledgersMap) {
  if (!ledgersMap || typeof ledgersMap !== 'object') return {};
  const entries = Object.entries(ledgersMap).filter(([, v]) => v && typeof v === 'object');
  if (entries.length <= MAX_PERSISTED_FATE_LEDGERS) return ledgersMap;
  entries.sort((a, b) => (Number(a[1]?.updatedAt) || 0) - (Number(b[1]?.updatedAt) || 0));
  const keep = entries.slice(entries.length - MAX_PERSISTED_FATE_LEDGERS);
  return Object.fromEntries(keep);
}

/**
 * Builds a complete, UI-ready summary view of the Fate Progression System for HUD / API Bridge.
 */
export function buildFateSummaryView(rawLedger, statData, opts = {}) {
  const ledger = normalizeFateLedger(rawLedger, rawLedger?.chatId);
  const hero = statData?.主角 && typeof statData.主角 === 'object' ? statData.主角 : {};
  const realmInfo = parseMajorRealmInfo(hero.境界);
  const nextRealmIdx = Math.min(CANONICAL_MAJOR_REALMS.length - 1, realmInfo.index + 1);
  const nextRealmName =
    realmInfo.index < CANONICAL_MAJOR_REALMS.length - 1
      ? CANONICAL_MAJOR_REALMS[nextRealmIdx].name
      : '已至极境';
  const nextRealmDraws =
    realmInfo.index < CANONICAL_MAJOR_REALMS.length - 1
      ? computeBreakthroughDrawsForRealm(nextRealmIdx)
      : 0;

  const qMap = hero.气运 && typeof hero.气运 === 'object' ? hero.气运 : {};
  const ownedEntries = Object.entries(qMap).filter(([k]) => k && !k.startsWith('$'));
  const regularTargets = ownedEntries.map(([name, obj]) =>
    inspectFortuneStrengthenTarget(name, obj, ledger, 'regular')
  );
  const heartSealTargets = ownedEntries
    .filter(([name]) => isHeartSealSpecialFortune(name))
    .map(([name, obj]) => inspectFortuneStrengthenTarget(name, obj, ledger, 'heart_seal'));

  const pendingSeals = (ledger.companionSeals || []).filter((s) => s.status === 'pending');
  const unclaimedLegacyCompanions = (ledger.legacyBaselineCompanions || []).filter(
    (c) => !c.claimed && !ledger.claimedCompanionNames.includes(normalizeCompanionCanonicalName(c.canonicalName || c.charName))
  );

  // Also include any current `stat_data.道侣` not yet in claimedCompanionNames (for manual claim picker)
  const daolvMap = statData?.道侣 && typeof statData.道侣 === 'object' ? statData.道侣 : {};
  const manualClaimCandidates = [...unclaimedLegacyCompanions];
  const seenManual = new Set(
    manualClaimCandidates.map((c) => normalizeCompanionCanonicalName(c.canonicalName || c.charName))
  );
  for (const [dName, dObj] of Object.entries(daolvMap)) {
    const canon = normalizeCompanionCanonicalName(dName);
    if (!canon || seenManual.has(canon) || ledger.claimedCompanionNames.includes(canon)) continue;
    seenManual.add(canon);
    manualClaimCandidates.push({
      charName: dName,
      canonicalName: canon,
      realm: String(safeVal(dObj?.境界) || '凡人').trim() || '凡人',
      claimed: false,
    });
  }

  return {
    chatId: ledger.chatId,
    difficulty: ledger.difficulty,
    openingDifficulty: ledger.openingDifficulty,
    difficultyUpgraded: ledger.difficultyUpgraded,
    difficultyProfile: getDifficultyProfile(ledger.difficulty),
    realmInfo,
    nextRealmName,
    nextRealmDraws,
    highestClaimedRealmIndex: ledger.highestClaimedRealmIndex,
    availableBreakthroughDraws: ledger.availableBreakthroughDraws,
    pendingTripleOffer: ledger.pendingTripleOffer || null,
    eligibleBreakthroughCount: getEligibleBreakthroughPool(statData).length,
    eligibleHeartSealCount: getEligibleHeartSealDrawPool(statData).length,
    regularTargets,
    heartSealTargets,
    pendingSeals,
    totalSealsCount: (ledger.companionSeals || []).length,
    usedSealsCount: (ledger.companionSeals || []).filter((s) => s.status === 'used').length,
    manualClaimCandidates,
    historyLog: (ledger.historyLog || []).slice(-12).reverse(),
    pluginDrivingFortunes: opts.pluginDrivingFortunes instanceof Set
      ? Array.from(opts.pluginDrivingFortunes)
      : Array.isArray(opts.pluginDrivingFortunes)
        ? opts.pluginDrivingFortunes
        : [],
  };
}

export {
  CANONICAL_749_BY_NAME,
  CANONICAL_749_FORTUNES,
  CANONICAL_TRUE_PAIR_MAP,
  HEART_SEAL_ISOLATED_ALL_NAMES,
  HEART_SEAL_SPECIAL_POOL_NAMES,
  getCanonicalTrueCounterpart,
  isHeartSealSpecialFortune,
  isTrueFortuneName,
  lookupCanonical749Fortune,
  stripTrueFortunePrefix,
};
