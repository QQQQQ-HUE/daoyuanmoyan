/**
 * 《道渊 v5.7》气运二级扩展插件：万界当铺 · 诸天拍卖会（`myriad-auction-pawn.js`, v1.0.0）
 *
 * 绑定气运：真·万界当铺 / 万界当铺 / 真·诸天拍卖会 / 诸天拍卖会 / 真·神豪大撒币 / 借贷修仙
 * 核心玩法：
 *  - 诸天拍卖台：凡物/高阶器物包装溢价寄拍（大周仙朝皇室/血煞魔宗/天机阁三方喊价） + 诸天压轴拍品竞买（完整装备结构，伪仙器默认自封）
 *  - 万界当铺：实物活当（付息原样赎回 / 绝当折尾款） + 无形筹码典当（十年寿元 / 一缕气运 / 尘缘记忆）
 *  - 当铺暗库 & 借贷修仙：万界当票兑换绝版孤品 + 急用灵石借贷与一键偿还
 *  - 原生适配 v5.7 五阶灵石钱包 + 完整 MVU 护账与楼层幂等回滚（onRollbackFloor）
 */

let _lastProbedParent = null;
let _parentCrossOriginBlocked = false;

const getAccessibleParentWindow = () => {
  const g = typeof globalThis !== 'undefined' ? globalThis : null;
  if (!g) return null;
  let p = null;
  try {
    p = g.parent && g.parent !== g ? g.parent : null;
  } catch (err) {
    if (err?.name === 'SecurityError') {
      _parentCrossOriginBlocked = true;
      return null;
    }
    return null;
  }
  if (!p) return null;
  if (_parentCrossOriginBlocked && _lastProbedParent === p) return null;
  try {
    void p.SillyTavern;
    _lastProbedParent = p;
    _parentCrossOriginBlocked = false;
    return p;
  } catch (err) {
    _lastProbedParent = p;
    if (err?.name === 'SecurityError') {
      _parentCrossOriginBlocked = true;
      return null;
    }
    return null;
  }
};

const resolveHostRuntime = () => {
  const g = typeof globalThis !== 'undefined' ? globalThis : null;
  const p = getAccessibleParentWindow();
  let stCtx = null;
  try {
    if (typeof g?.SillyTavern?.getContext === 'function') stCtx = g.SillyTavern.getContext();
    else if (typeof p?.SillyTavern?.getContext === 'function') stCtx = p.SillyTavern.getContext();
  } catch {}
  let mvu = null;
  try {
    mvu = g?.Mvu || p?.Mvu || null;
  } catch {}
  return { stCtx, mvu };
};

const isRealSillyTavernHost = () => Boolean(resolveHostRuntime().stCtx);
const isVwdTuple = (v) => Array.isArray(v) && v.length === 2 && typeof v[1] === 'string';
const unwrapMvuVal = (v) => (isVwdTuple(v) ? v[0] : v);
const clonePlain = (obj) => {
  if (obj === null || obj === undefined || typeof obj !== 'object') return obj;
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return obj;
  }
};

const setMvuPreservingTuple = (targetObj, key, nextVal) => {
  if (!targetObj || typeof targetObj !== 'object') return;
  const cur = targetObj[key];
  targetObj[key] = isVwdTuple(cur) ? [nextVal, cur[1]] : nextVal;
};

const getHeroObj = (stat, create = false) => {
  if (!stat || typeof stat !== 'object') return null;
  let hero = unwrapMvuVal(stat.主角);
  if (!hero || typeof hero !== 'object') {
    if (!create) return null;
    hero = {};
    setMvuPreservingTuple(stat, '主角', hero);
  }
  return hero;
};

const getSectionObj = (stat, key, create = false) => {
  const hero = getHeroObj(stat, create);
  if (!hero) return null;
  let sec = unwrapMvuVal(hero[key]);
  if (!sec || typeof sec !== 'object') {
    if (!create) return null;
    sec = {};
    setMvuPreservingTuple(hero, key, sec);
  }
  return sec;
};

const STONE_KEYS = ['下品灵石', '中品灵石', '上品灵石', '极品灵石', '仙灵石'];
const STONE_SET = new Set([...STONE_KEYS, '仙石']);
const STONE_TO_LOWER = { 下品灵石: 1, 中品灵石: 100, 上品灵石: 10000, 极品灵石: 1000000, 仙灵石: 100000000, 仙石: 100000000 };
const isStoneKey = (k) => STONE_SET.has(String(k || '').trim());

const hasDedicatedStoneWallet = (stat) => {
  const w = getSectionObj(stat, '灵石', false);
  return Boolean(w && typeof w === 'object' && !Array.isArray(w));
};

const canonicalStoneKey = (stat, k) => {
  const s = String(k || '').trim();
  if (s === '仙石' || s === '仙灵石') {
    const w = getSectionObj(stat, '灵石', false);
    if (w && ('仙灵石' in w || !('仙石' in w))) return '仙灵石';
    const bag = getSectionObj(stat, '储物袋', false);
    if (bag && '仙灵石' in bag && !('仙石' in bag)) return '仙灵石';
    return '仙石';
  }
  return s;
};

const readBagQty = (stat, key) => {
  if (!stat || !key) return 0;
  if (isStoneKey(key) && hasDedicatedStoneWallet(stat)) {
    const w = getSectionObj(stat, '灵石', false);
    const val = Number(unwrapMvuVal(w?.[canonicalStoneKey(stat, key)]));
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  }
  const bag = getSectionObj(stat, '储物袋', false);
  if (!bag) return 0;
  const ck = isStoneKey(key) ? canonicalStoneKey(stat, key) : key;
  const item = unwrapMvuVal(bag[ck] ?? bag[key]);
  const qty = Number(unwrapMvuVal(item?.数量));
  return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0;
};

const readBagDesc = (stat, key) => {
  if (!stat || !key) return '';
  if (isStoneKey(key) && hasDedicatedStoneWallet(stat)) return `${canonicalStoneKey(stat, key)}（修仙界流通灵石）`;
  const bag = getSectionObj(stat, '储物袋', false);
  const item = unwrapMvuVal(bag?.[key]);
  return String(unwrapMvuVal(item?.描述) || '');
};

const writeBagQty = (stat, key, qty, fallbackDesc = '') => {
  if (!stat || !key) return 0;
  const clean = Math.max(0, Math.floor(Number(qty || 0)));
  if (isStoneKey(key) && hasDedicatedStoneWallet(stat)) {
    const w = getSectionObj(stat, '灵石', true);
    if (!w) return 0;
    setMvuPreservingTuple(w, canonicalStoneKey(stat, key), clean);
    return clean;
  }
  const bag = getSectionObj(stat, '储物袋', true);
  if (!bag) return 0;
  const ck = isStoneKey(key) ? canonicalStoneKey(stat, key) : key;
  if (clean <= 0) {
    delete bag[ck];
    return 0;
  }
  const curObj = unwrapMvuVal(bag[ck]);
  if (curObj && typeof curObj === 'object') {
    setMvuPreservingTuple(curObj, '数量', clean);
    if (curObj.描述 === undefined && fallbackDesc) curObj.描述 = fallbackDesc;
  } else {
    bag[ck] = { 描述: fallbackDesc || ck, 数量: clean };
  }
  return clean;
};

const resolveLiveChatAndFloor = (meta, st) => {
  const { stCtx } = resolveHostRuntime();
  const chatId =
    String(meta?.chatId || stCtx?.chatId || stCtx?.characterId || st?.lastKnownChatId || 'default').trim() ||
    'default';
  let floorNum = 0;
  let swipeId = 0;
  if (meta?.messageId !== undefined && meta?.messageId !== null && meta?.messageId !== 'latest' && Number.isFinite(Number(meta?.messageId))) {
    floorNum = Math.max(0, Math.floor(Number(meta.messageId)));
    const msg = Array.isArray(stCtx?.chat) ? stCtx.chat[floorNum] : null;
    swipeId = Number.isInteger(meta?.swipeId) ? meta.swipeId : Number.isInteger(msg?.swipe_id) ? msg.swipe_id : 0;
  } else if (Array.isArray(stCtx?.chat) && stCtx.chat.length > 0) {
    for (let i = stCtx.chat.length - 1; i >= 0; i -= 1) {
      const m = stCtx.chat[i];
      if (!m || m.is_system || m.is_user) continue;
      floorNum = i;
      swipeId = Number.isInteger(m.swipe_id) ? m.swipe_id : 0;
      break;
    }
  } else if (Number.isFinite(Number(st?.lastKnownFloor))) {
    floorNum = Math.max(0, Math.floor(Number(st.lastKnownFloor)));
  }
  return { chatId, floorNum, swipeId, scopedKey: `${chatId}::${floorNum}` };
};

const applySectionDiff = (targetStat, sourceStat, bagKeys, stoneKeys, artifactKeys, artKeys) => {
  if (!targetStat || typeof targetStat !== 'object' || !sourceStat) return;
  if (bagKeys.size > 0) {
    const tBag = getSectionObj(targetStat, '储物袋', true);
    const sBag = getSectionObj(sourceStat, '储物袋', false) || {};
    for (const k of bagKeys) {
      if (k in sBag) setMvuPreservingTuple(tBag, k, clonePlain(unwrapMvuVal(sBag[k])));
      else delete tBag[k];
    }
  }
  if (stoneKeys.size > 0) {
    const tStones = getSectionObj(targetStat, '灵石', true);
    const sStones = getSectionObj(sourceStat, '灵石', false) || {};
    for (const sk of stoneKeys) {
      if (sk in sStones) setMvuPreservingTuple(tStones, sk, unwrapMvuVal(sStones[sk]));
    }
  }
  if (artifactKeys.size > 0) {
    const tArts = getSectionObj(targetStat, '器物', true);
    const sArts = getSectionObj(sourceStat, '器物', false) || {};
    for (const k of artifactKeys) {
      if (k in sArts) setMvuPreservingTuple(tArts, k, clonePlain(unwrapMvuVal(sArts[k])));
      else delete tArts[k];
    }
  }
  if (artKeys.size > 0) {
    const tGf = getSectionObj(targetStat, '功法', true);
    const sGf = getSectionObj(sourceStat, '功法', false) || {};
    for (const k of artKeys) {
      if (k in sGf) setMvuPreservingTuple(tGf, k, clonePlain(unwrapMvuVal(sGf[k])));
      else delete tGf[k];
    }
  }
};

const mutateStatCompat = async (bridge, mutatorFn) => {
  const { stCtx, mvu } = resolveHostRuntime();
  const baseStat = clonePlain((typeof bridge?.getStatData === 'function' ? bridge.getStatData() : {}) || {});
  const nextStat = clonePlain(baseStat);
  mutatorFn(nextStat);

  const bagKeys = new Set();
  const bBag = getSectionObj(baseStat, '储物袋', false) || {};
  const aBag = getSectionObj(nextStat, '储物袋', false) || {};
  for (const k of new Set([...Object.keys(bBag), ...Object.keys(aBag)])) {
    if (!k || k.startsWith('$')) continue;
    if (readBagQty(baseStat, k) !== readBagQty(nextStat, k) || (k in bBag) !== (k in aBag)) bagKeys.add(k);
  }

  const stoneKeys = new Set();
  const bStones = getSectionObj(baseStat, '灵石', false) || {};
  const aStones = getSectionObj(nextStat, '灵石', false) || {};
  for (const sk of new Set([...Object.keys(bStones), ...Object.keys(aStones)])) {
    if (!sk || sk.startsWith('$')) continue;
    if (Number(unwrapMvuVal(bStones[sk]) || 0) !== Number(unwrapMvuVal(aStones[sk]) || 0)) stoneKeys.add(sk);
  }

  const artifactKeys = new Set();
  const bArts = getSectionObj(baseStat, '器物', false) || {};
  const aArts = getSectionObj(nextStat, '器物', false) || {};
  for (const k of new Set([...Object.keys(bArts), ...Object.keys(aArts)])) {
    if (!k || k.startsWith('$')) continue;
    if (JSON.stringify(bArts[k]) !== JSON.stringify(aArts[k])) artifactKeys.add(k);
  }

  const artKeys = new Set();
  const bGf = getSectionObj(baseStat, '功法', false) || {};
  const aGf = getSectionObj(nextStat, '功法', false) || {};
  for (const k of new Set([...Object.keys(bGf), ...Object.keys(aGf)])) {
    if (!k || k.startsWith('$')) continue;
    if (JSON.stringify(bGf[k]) !== JSON.stringify(aGf[k])) artKeys.add(k);
  }

  if (typeof bridge?.mutateStatData === 'function') {
    const res = await bridge.mutateStatData((draft) => {
      applySectionDiff(draft, nextStat, bagKeys, stoneKeys, artifactKeys, artKeys);
    });
    if (!res || res.ok === false) return { ok: false };
  }

  if (mvu && typeof mvu.getMvuData === 'function' && typeof mvu.replaceMvuData === 'function' && stCtx?.chat?.length) {
    try {
      const anchor = resolveLiveChatAndFloor(null, bridge?.getWidgetState?.() || {});
      const scope = { type: 'message', message_id: anchor.floorNum };
      const floorMvu = clonePlain(mvu.getMvuData(scope) || {});
      if (floorMvu.stat_data && typeof floorMvu.stat_data === 'object') {
        applySectionDiff(floorMvu.stat_data, nextStat, bagKeys, stoneKeys, artifactKeys, artKeys);
        if (floorMvu.schema === undefined) floorMvu.schema = '没有用别管这个';
        await mvu.replaceMvuData(floorMvu, scope);
      }
    } catch (err) {
      console.warn('[myriad-auction-pawn] MVU persistence fallback warning:', err);
    }
  }

  const anchor = resolveLiveChatAndFloor(null, bridge?.getWidgetState?.() || {});
  return { ok: true, statData: nextStat, anchor };
};

const pruneScopedFloorMap = (mapObj, targetChatId, targetFloorNum, hasSwipeSuffix = false) => {
  if (!mapObj || typeof mapObj !== 'object') return { nextMap: {}, removedCount: 0 };
  const nextMap = { ...mapObj };
  let removedCount = 0;
  for (const key of Object.keys(nextMap)) {
    const parts = key.split('::');
    const floorPart = hasSwipeSuffix && parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1];
    const chatPart = parts.slice(0, hasSwipeSuffix && parts.length >= 3 ? -2 : -1).join('::');
    if (targetChatId && chatPart && chatPart !== targetChatId) continue;
    const fNum = floorPart === 'latest' ? targetFloorNum : Number(floorPart);
    if (Number.isFinite(fNum) && fNum >= targetFloorNum) {
      delete nextMap[key];
      removedCount += 1;
    }
  }
  return { nextMap, removedCount };
};

const appraiseLowerValue = (cat, name, info, qty = 1) => {
  let unit = 35;
  if (cat === '器物') {
    const g = `${String(unwrapMvuVal(info?.tier) ?? unwrapMvuVal(info?.品阶) ?? unwrapMvuVal(info?.等级) ?? '')} ${name}`;
    if (/伪仙器/.test(g)) unit = 16000;
    else if (/先天灵宝/.test(g)) unit = 8500;
    else if (/通天灵宝|灵宝/.test(g)) unit = 3600;
    else if (/古宝/.test(g)) unit = 1200;
    else if (/法宝/.test(g)) unit = 280;
    else unit = 80;
  } else {
    const desc = `${name} ${String(unwrapMvuVal(info?.描述) || '')}`;
    if (/渡劫|虚灵丹|天罡|虚合|十万年|百万年|九纹/.test(desc)) unit = 1100;
    else if (/化婴|相生|万年|悟道|火莲|血玉参/.test(desc)) unit = 380;
    else if (/筑基|凝金|千年/.test(desc)) unit = 110;
    else unit = 32;
  }
  return Math.max(20, Math.round(unit * Math.max(1, qty)));
};

export default {
  id: 'myriad-auction-pawn',
  version: '1.0.0',
  title: '当铺拍卖',
  icon: '拍',
  side: 'user',
  matchFortunes: ['真·万界当铺', '万界当铺', '真·诸天拍卖会', '诸天拍卖会', '真·神豪大撒币', '借贷修仙'],
  supersedeBuiltin: true,
  foldUserHeaderBlocks: true,

  css: `
    .dyw-map, .dyw-map * { box-sizing: border-box; min-width: 0; }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="myriad-auction-pawn-big"] .nyp-widget-submodal-card,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="myriad-auction-pawn-big"] .nyp-widget-submodal-card {
      width: min(96%, 1040px); max-width: 1040px; height: min(92%, 740px); max-height: 92%;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="myriad-auction-pawn-big"] .nyp-widget-submodal-body,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="myriad-auction-pawn-big"] .nyp-widget-submodal-body {
      padding: 10px 12px 12px; display: flex; flex-direction: column; overflow: hidden;
    }
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="myriad-auction-pawn-big"],
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="myriad-auction-pawn-big"] {
      backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(4, 10, 9, 0.88);
    }

    .dyw-map {
      width: 100%; display: flex; flex-direction: column; gap: 8px; padding: 9px; border-radius: 10px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32));
      background: radial-gradient(ellipse 75% 42% at 15% 0%, rgba(226, 194, 133, 0.09) 0%, transparent 72%), linear-gradient(180deg, var(--nyp-bg1, #0d1f1d) 0%, var(--nyp-bg2, #081413) 100%);
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.14), 0 6px 18px rgba(0, 0, 0, 0.28);
      color: var(--nyp-ivory, #ebe6dd); font-size: 12.5px; line-height: 1.5; overflow-x: hidden;
    }
    .dyw-map.is-big-shell { flex: 1 1 auto; min-height: 0; padding: 0; border: none; background: transparent; box-shadow: none; gap: 10px; }

    .dyw-map-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 4px 6px 7px; border-bottom: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.22)); }
    .dyw-map-brand { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .dyw-map-crest { width: 22px; height: 22px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; background: rgba(226, 194, 133, 0.16); border: 1px solid rgba(226, 194, 133, 0.4); flex-shrink: 0; }
    .dyw-map-title { font-family: "Noto Serif SC", serif; font-size: 15px; font-weight: 700; color: var(--nyp-gold, #f6e3ba); }
    .dyw-map-pill { display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 700; border: 1px solid rgba(226, 194, 133, 0.42); background: rgba(226, 194, 133, 0.14); color: #f6e3ba; font-variant-numeric: tabular-nums; }
    .dyw-map-pill.is-warn { border-color: rgba(232, 131, 120, 0.56); background: rgba(232, 131, 120, 0.16); color: #ffbdb4; }
    .dyw-map-pill.is-jade { border-color: rgba(90, 210, 186, 0.48); background: rgba(90, 210, 186, 0.14); color: #8ff0dd; }

    .dyw-map-tabs { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; border-bottom: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.2)); padding-bottom: 4px; }
    .dyw-map-tab { min-height: 30px; padding: 4px 10px; border-radius: 6px 6px 0 0; border: 1px solid transparent; border-bottom: 2px solid transparent; background: transparent; color: var(--nyp-muted, #b4c4be); font-size: 12px; font-weight: 600; cursor: pointer; transition: color .16s ease, background .16s ease, border-color .16s ease; }
    .dyw-map-tab.is-active { color: var(--nyp-gold, #f8e5bd); background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.14)); border-bottom-color: var(--nyp-gold, #e6c17a); }

    .dyw-map-subview { display: flex; flex-direction: column; gap: 8px; width: 100%; max-height: 390px; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: rgba(226, 194, 133, 0.34) transparent; }
    .dyw-map.is-big-shell .dyw-map-subview { flex: 1 1 auto; max-height: none; min-height: 0; }
    .dyw-map-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; width: 100%; }
    .dyw-map.is-mobile-mode .dyw-map-grid { grid-template-columns: minmax(0, 1fr); }
    .dyw-map.is-big-shell .dyw-map-grid { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
    .dyw-map-form-row { display: grid; grid-template-columns: minmax(0, 1fr) 86px; gap: 6px; align-items: center; }
    .dyw-map-form-row.is-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .dyw-map.is-mobile-mode .dyw-map-form-row.is-two { grid-template-columns: minmax(0, 1fr); }

    .dyw-map-card { padding: 9px 10px; border-radius: 9px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.24)); background: var(--nyp-card, rgba(13, 29, 27, 0.86)); display: flex; flex-direction: column; gap: 6px; }
    .dyw-map-card.is-sold { opacity: 0.65; border-style: dashed; }
    .dyw-map-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
    .dyw-map-card-title { font-size: 13px; font-weight: 700; color: var(--nyp-gold, #f4e2bc); }
    .dyw-map-muted { font-size: 11.5px; color: var(--nyp-muted, #a6bcb5); word-break: break-word; }

    .dyw-map-inp, .dyw-map-sel { width: 100%; min-height: 34px; padding: 5px 9px; border-radius: 7px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32)); background: var(--nyp-card, rgba(7, 16, 15, 0.92)); color: var(--nyp-ivory, #f2eadb); font-size: 12.5px; outline: none; user-select: text; -webkit-user-select: text; }
    .dyw-map-btn-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: auto; }
    .dyw-map-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 32px; padding: 4px 10px; border-radius: 7px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.36)); background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.14)); color: var(--nyp-gold, #f6e6c2); font-size: 12px; font-weight: 600; cursor: pointer; transition: border-color .16s ease, filter .16s ease, background .16s ease; }
    .dyw-map-btn:hover:not(:disabled) { border-color: var(--nyp-gold, #E2C285); filter: brightness(1.08); }
    .dyw-map-btn.is-jade { border-color: rgba(90, 210, 186, 0.48); background: rgba(90, 210, 186, 0.14); color: #bdf6ea; }
    .dyw-map-btn.is-gold { border-color: #f4dfae; background: linear-gradient(180deg, #ebd094 0%, #c6984d 100%); color: #21160b; }
    .dyw-map-btn.is-danger { border-color: rgba(232, 131, 120, 0.54); background: rgba(155, 38, 32, 0.32); color: #ffd4ce; }
    .dyw-map-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .is-mobile-mode .dyw-map-btn, .is-mobile-mode .dyw-map-tab, .is-tablet-mode .dyw-map-btn, .is-tablet-mode .dyw-map-tab { min-height: 36px; }

    .dyw-map-stones { display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); gap: 5px; width: 100%; }
    .dyw-map-stone-pill { padding: 5px 7px; border-radius: 6px; border: 1px solid rgba(226, 194, 133, 0.22); background: rgba(8, 18, 16, 0.72); display: flex; flex-direction: column; }
    .dyw-map-stone-num { font-size: 13px; font-weight: 700; color: var(--nyp-gold, #f4dfae); font-variant-numeric: tabular-nums; }

    .dyw-map-bidlog { display: flex; flex-direction: column; gap: 4px; max-height: 120px; overflow-y: auto; padding: 6px; border-radius: 7px; background: rgba(7, 16, 15, 0.72); border: 1px dashed rgba(226, 194, 133, 0.22); font-size: 12px; }
    .dyw-map-big-layout { display: grid; gap: 10px; width: 100%; flex: 1 1 auto; min-height: 0; }
    .is-desktop-mode .dyw-map-big-layout { grid-template-columns: 240px minmax(0, 1fr); overflow: hidden; }
    .is-mobile-mode .dyw-map-big-layout { grid-template-columns: minmax(0, 1fr); overflow-y: auto; }
    .dyw-map-big-col { display: flex; flex-direction: column; gap: 8px; min-height: 0; border-radius: 9px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22)); background: var(--nyp-card, rgba(11, 25, 23, 0.9)); padding: 10px; overflow-y: auto; }
  `,

  getBadge(bridge) {
    const st = bridge.getWidgetState() || {};
    const pending = bridge.getPendingActions();
    if (pending.length > 0) return String(pending.length);
    if (Number(st?.debtLower || 0) > 0) return '债';
    const openLots = (st?.lots || []).filter((l) => !l.sold).length;
    return openLots > 0 ? String(openLots) : null;
  },

  mount(rootEl, initialBridge, initialCtx) {
    let bridge = initialBridge;
    let liveCtx = initialCtx || {};
    let bigScreenOpen = false;
    let bigScreenBodyEl = null;
    let actionBusy = false;

    const SVG_GAVEL_CREST = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#E2C285" stroke-width="1.6" aria-hidden="true"><path d="M8 6 L14 12 L11 15 L5 9 Z" fill="rgba(226,194,133,0.2)"/><path d="M12.5 13.5 L19.5 20.5" stroke-width="2" stroke-linecap="round"/><path d="M3.5 20 H12.5" stroke="#5AD2BA" stroke-linecap="round"/></svg>`;
    const SVG_SCALE_CREST = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#E2C285" stroke-width="1.55" aria-hidden="true"><path d="M12 4 V19 M7 19 H17 M5 8 H19" stroke-linecap="round"/><path d="M6.5 8 L4 13.5 H9 Z M17.5 8 L15 13.5 H20 Z" stroke-linejoin="round"/></svg>`;

    const esc = (raw) =>
      String(raw ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const DEFAULT_LOTS = [
      {
        id: 'lot_huaying_dan',
        name: '化婴丹',
        kind: '丹药',
        grade: '三阶破境丹',
        priceStone: '上品灵石',
        priceQty: 3,
        currentBidder: '玄天拍卖阁·起拍',
        desc: '三阶破境奇丹，金丹大圆满破丹成婴之关键宝丹。',
        sold: false,
      },
      {
        id: 'lot_bingpo_sword',
        name: '冰魄寒玄剑',
        kind: '器物',
        grade: '上品古宝',
        slot: 'main',
        dc_req: 95,
        dc_bonus: 3,
        categories: ['攻伐', '禁锢'],
        visible_aura: '寒芒微吐',
        quirk: '蕴含极北寒髓，出鞘可凝冰封滞敌手真元',
        priceStone: '上品灵石',
        priceQty: 6,
        currentBidder: '蓬莱剑阁少主',
        desc: '上品古宝飞剑，攻伐凌厉兼带寒冰迟滞神通。',
        sold: false,
      },
      {
        id: 'lot_qiankun_armor',
        name: '乾坤星纱战衣',
        kind: '器物',
        grade: '上品通天灵宝',
        slot: 'armor',
        dc_req: 165,
        dc_bonus: 3,
        categories: ['防御', '遁行'],
        visible_aura: '星华隐现',
        quirk: '遇强袭可化星沙分担四成冲击',
        priceStone: '上品灵石',
        priceQty: 14,
        currentBidder: '大周仙朝皇室',
        desc: '上品通天灵宝级防御仙衣，护体同时微幅增幅身法遁速。',
        sold: false,
      },
      {
        id: 'lot_embryo_mirror',
        name: '太阴照天残镜',
        kind: '器物',
        grade: '上品伪仙器',
        slot: 'accessory',
        dc_req: 295,
        dc_bonus: 3,
        categories: ['探察', '防御'],
        visible_aura: '古月沉寂',
        quirk: '器灵自封（需李七夜启封），启封后可照破隐匿与幻象',
        defaultSealed: true,
        priceStone: '上品灵石',
        priceQty: 32,
        currentBidder: '天机阁神秘客',
        desc: '上古遗落的伪仙器残宝，当前处于器灵自我封印态。',
        sold: false,
      },
    ];

    const VAULT_GOODS = [
      { id: 'v_zhuji', name: '筑基丹 ×1', itemKey: '筑基丹', kind: '丹药', costTickets: 80, qty: 1, desc: '暗库绝当品，炼气冲筑基硬通货。' },
      { id: 'v_ningjin', name: '凝金丹 ×1', itemKey: '凝金丹', kind: '丹药', costTickets: 150, qty: 1, desc: '暗库压箱灵丹，筑基冲金丹必备。' },
      { id: 'v_unseal', name: '洗印解封契 ×1', itemKey: '洗印解封契', kind: '符箓', costTickets: 110, qty: 1, desc: '万界当铺特制契印（可抵黑市洗印/解封手信）。' },
      { id: 'v_sword', name: '青霜寒光剑', kind: '器物', costTickets: 360, grade: '极品古宝', slot: 'main', dc_req: 100, dc_bonus: 5, categories: ['攻伐', '遁行'], visible_aura: '寒霜内敛', quirk: '死当孤品，剑身轻灵极适合越阶奇袭', desc: '万界当铺绝当藏品，极品古宝级本命飞剑。' },
      { id: 'v_armor', name: '太乙避劫甲', kind: '器物', costTickets: 620, grade: '上品通天灵宝', slot: 'armor', dc_req: 165, dc_bonus: 3, categories: ['防御', '镇邪'], visible_aura: '道韵平稳', quirk: '可偏转一道同阶必杀灵光', desc: '上品通天灵宝护甲，稳健防身重宝。' },
      { id: 'v_ring', name: '乾坤混元戒', kind: '器物', costTickets: 1100, grade: '极品先天灵宝', slot: 'accessory', dc_req: 260, dc_bonus: 5, categories: ['储物', '增幅', '辅助'], visible_aura: '宝光内藏', quirk: '内含千里灵田洞天，挂辅物槽提供顶尖加成', desc: '先天灵宝级储物辅助奇珍，当铺压轴暗宝。' },
    ];

    const INTANGIBLE_OFFERS = [
      { id: 'int_lifespan', label: '典当十年寿元', tickets: 180, redeemCost: 234, desc: '抽取十年精元封入当票，外貌微现沧桑，可随时以 234 当票赎回。' },
      { id: 'int_luck', label: '典当一缕气运筹码', tickets: 260, redeemCost: 338, desc: '以近期小机缘抵押换取巨额当票（主线偶现小倒霉插曲，赎回即消）。' },
      { id: 'int_memory', label: '典当一段尘缘记忆', tickets: 120, redeemCost: 156, desc: '封存一段过往杂念，意外令心境短暂空明，可随时赎回。' },
    ];

    const ensureState = () => {
      const st = bridge.getWidgetState() || {};
      if (st.initialized) return st;
      const realHost = isRealSillyTavernHost();
      const anchor = resolveLiveChatAndFloor(null, st);
      const seeded = {
        initialized: true,
        activeTab: 'auction',
        pawnTickets: realHost ? 0 : 180,
        debtLower: 0,
        lots: clonePlain(DEFAULT_LOTS),
        bidLogs: realHost
          ? ['✦ 诸天拍卖台与万界当铺已开市，可上架寄拍或征集本期拍品。']
          : ['✦ 大周仙朝皇室、血煞魔宗长老与天机阁神秘客已入席贵宾包厢。'],
        activePawns: [],
        intangibleContracts: [],
        logs: [],
        floorSnapshots: {},
        ingestedMainSwipes: {},
        lastKnownChatId: anchor.chatId,
        lastKnownFloor: anchor.floorNum,
      };
      return bridge.setWidgetState(seeded);
    };

    const recordRollback = (entry, logText, explicitAnchor = null) => {
      bridge.setWidgetState((prev) => {
        const anchor = explicitAnchor || resolveLiveChatAndFloor(null, prev);
        const nextSnaps = { ...(prev?.floorSnapshots || {}) };
        nextSnaps[anchor.scopedKey] = [...(Array.isArray(nextSnaps[anchor.scopedKey]) ? nextSnaps[anchor.scopedKey] : []), entry];
        const nextLogs = Array.isArray(prev?.logs) ? [...prev.logs] : [];
        if (logText) nextLogs.unshift({ id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, time: '契录', text: logText });
        return { ...prev, floorSnapshots: nextSnaps, logs: nextLogs.slice(0, 24), lastKnownChatId: anchor.chatId, lastKnownFloor: anchor.floorNum };
      });
    };

    const isolateFormControls = (scopeEl) => {
      if (!scopeEl) return;
      scopeEl.querySelectorAll('input, select, textarea').forEach((ctrl) => {
        if (ctrl._dywMapIso) return;
        ctrl._dywMapIso = true;
        ['keydown', 'keyup', 'keypress'].forEach((evtName) => {
          ctrl.addEventListener(evtName, (ev) => { if (ev.key !== 'Escape') ev.stopPropagation(); });
        });
      });
    };

    const dispatchMarketAction = async (record) => {
      const mode = typeof bridge.getOutputMode === 'function' ? bridge.getOutputMode() : 'main-chat';
      return await bridge.enqueueAction(record, { immediate: mode === 'extra-api' });
    };

    const clampIntQty = (raw, owned) => {
      const n = Number(raw);
      return Number.isFinite(n) ? Math.max(1, Math.min(owned, Math.floor(n))) : 1;
    };

    const makeUid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const deductLowerStonesExact = (draft, debtLower) => {
      const low = readBagQty(draft, '下品灵石');
      const mid = readBagQty(draft, '中品灵石');
      const high = readBagQty(draft, '上品灵石');
      const total = low + mid * 100 + high * 10000;
      if (total < debtLower) return { ok: false, bagDeltas: {} };

      let nextHigh = high;
      let nextMid = mid;
      let nextLow = low;
      if (low + mid * 100 >= debtLower) {
        const poolMidLow = low + mid * 100 - debtLower;
        nextMid = Math.min(mid, Math.floor(poolMidLow / 100));
        nextLow = poolMidLow - nextMid * 100;
      } else {
        const poolAll = total - debtLower;
        nextHigh = Math.min(high, Math.floor(poolAll / 10000));
        const remAfterHigh = poolAll - nextHigh * 10000;
        nextMid = Math.floor(remAfterHigh / 100);
        nextLow = remAfterHigh - nextMid * 100;
      }

      const bagDeltas = {};
      if (nextHigh !== high) {
        writeBagQty(draft, '上品灵石', nextHigh, readBagDesc(draft, '上品灵石'));
        bagDeltas['上品灵石'] = high - nextHigh;
      }
      if (nextMid !== mid) {
        writeBagQty(draft, '中品灵石', nextMid, readBagDesc(draft, '中品灵石'));
        bagDeltas['中品灵石'] = mid - nextMid;
      }
      if (nextLow !== low) {
        writeBagQty(draft, '下品灵石', nextLow, readBagDesc(draft, '下品灵石'));
        bagDeltas['下品灵石'] = low - nextLow;
      }
      return { ok: true, bagDeltas };
    };

    const buildStructuredArtifact = (spec) => {
      const sealed = Boolean(spec.defaultSealed);
      return {
        id: String(spec.id || `auc_${spec.name}`),
        name: spec.name,
        tier: String(spec.grade || '上品古宝'),
        品阶: String(spec.grade || '上品古宝'),
        等级: String(spec.grade || '上品古宝'),
        类型: String(spec.kind || '器物'),
        slot: String(spec.slot || 'main'),
        dc_req: Number.isFinite(Number(spec.dc_req)) ? Number(spec.dc_req) : 0,
        dc_bonus: Number.isFinite(Number(spec.dc_bonus)) ? Number(spec.dc_bonus) : 1,
        categories: Array.isArray(spec.categories) ? [...spec.categories] : ['攻伐'],
        state: sealed ? 'sealed' : 'normal',
        状态: sealed ? '封印' : '完好',
        owner_brand: sealed ? '器灵自封' : '已炼化',
        durability: 100,
        损耗度: 0,
        visible_aura: String(spec.visible_aura || '灵光内蕴'),
        quirk: String(spec.quirk || ''),
        描述: String(spec.desc || spec.name),
      };
    };

    // 1. Consign hero asset to auction with packaging multiplier
    const handleConsignAuction = async ({ category, name, qty, hypeMult, blurb }) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
        const artifacts = getSectionObj(stat, '器物', false) || {};
        const bag = getSectionObj(stat, '储物袋', false) || {};
        let cleanQty = 1;
        let info = {};
        if (category === '器物') {
          if (!(name in artifacts)) { bridge.notify('warning', `未找到器物「${name}」`); return; }
          info = clonePlain(artifacts[name]);
        } else {
          const owned = readBagQty(stat, name);
          cleanQty = clampIntQty(qty, owned);
          if (owned < cleanQty) { bridge.notify('warning', `「${name}」数量不足`); return; }
          info = unwrapMvuVal(bag[name]) || {};
        }

        const mult = Number(hypeMult || 1.5);
        const totalLower = Math.max(25, Math.round(appraiseLowerValue(category, name, info, cleanQty) * mult));
        const payStone = totalLower >= 1000 ? '中品灵石' : '下品灵石';
        const payQty = payStone === '中品灵石' ? Math.max(1, Math.round(totalLower / 100)) : totalLower;

        const res = await mutateStatCompat(bridge, (draft) => {
          if (category === '器物') {
            const arts = getSectionObj(draft, '器物', false);
            if (arts) delete arts[name];
          } else {
            writeBagQty(draft, name, readBagQty(draft, name) - cleanQty, readBagDesc(draft, name));
          }
          writeBagQty(draft, payStone, readBagQty(draft, payStone) + payQty, `${payStone}（诸天拍卖成交款）`);
        });
        if (!res?.ok) return;

        const label = category === '器物' ? `器物「${name}」` : `「${name}」×${cleanQty}`;
        const bidLine1 = `大周仙朝皇室：出价 ${Math.max(1, Math.round(payQty * 0.72))} ${payStone}！`;
        const bidLine2 = `天机阁神秘客：加价至 ${Math.max(1, Math.round(payQty * 0.88))} ${payStone}！`;
        const bidLine3 = `血煞魔宗长老：${payQty} ${payStone} 拍下${label}，速速交割！`;

        bridge.setWidgetState((prev) => ({
          ...prev,
          bidLogs: [...(prev?.bidLogs || []), bidLine1, bidLine2, bidLine3].slice(-12),
        }));
        recordRollback(
          {
            bagDeltas: { [payStone]: -payQty, ...(category === '器物' ? {} : { [name]: cleanQty }) },
            restoreArtifacts: category === '器物' ? { [name]: info } : {},
          },
          `寄拍${label}落槌成交，实收 ${payQty} ${payStone}`,
          res.anchor
        );
        await dispatchMarketAction({
          kind: 'auction-consign',
          itemName: name,
          price: `${payQty} ${payStone}`,
          text: `主角在诸天拍卖会以「${blurb || '太古秘宝包装'}」成功寄拍${label}，引发诸天贵宾竞价，最终以 ${payQty} ${payStone} 成交`,
        });
        bridge.notify('success', `拍卖落槌！${label}拍出 ${payQty} ${payStone}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    // 2. Buy auction lot
    const handleBuyLot = async (lotId) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        const lots = Array.isArray(st.lots) ? [...st.lots] : [];
        const idx = lots.findIndex((l) => l.id === lotId);
        if (idx < 0 || lots[idx].sold) return;
        const lot = lots[idx];
        const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
        const ownedStone = readBagQty(stat, lot.priceStone);
        if (ownedStone < lot.priceQty) {
          bridge.notify('warning', `${lot.priceStone}不足 ${lot.priceQty}（当前持有 ${ownedStone}）`);
          return;
        }

        const isArtf = lot.kind === '器物';
        const isManual = lot.kind === '功法';
        const artfObj = isArtf ? buildStructuredArtifact(lot) : null;
        const manualObj = isManual ? { 类型: '拍卖孤本', 境界: '入门', 熟练度: 0, 描述: lot.desc || lot.name } : null;
        const prevArts = getSectionObj(stat, '器物', false) || {};
        const prevArtf = isArtf && lot.name in prevArts ? clonePlain(prevArts[lot.name]) : null;

        const res = await mutateStatCompat(bridge, (draft) => {
          writeBagQty(draft, lot.priceStone, readBagQty(draft, lot.priceStone) - lot.priceQty, readBagDesc(draft, lot.priceStone));
          if (artfObj) {
            const arts = getSectionObj(draft, '器物', true);
            arts[lot.name] = clonePlain(artfObj);
          } else if (manualObj) {
            const gf = getSectionObj(draft, '功法', true);
            gf[lot.name] = clonePlain(manualObj);
          } else {
            writeBagQty(draft, lot.name, readBagQty(draft, lot.name) + 1, readBagDesc(draft, lot.name) || lot.desc || lot.name);
          }
        });
        if (!res?.ok) return;

        lots[idx] = { ...lot, sold: true, currentBidder: '主角竞得' };
        bridge.setWidgetState((prev) => ({
          ...prev,
          lots,
          bidLogs: [...(prev?.bidLogs || []), `🔨 恭喜！主角以 ${lot.priceQty} ${lot.priceStone} 竞得压轴拍品「${lot.name}」！`].slice(-12),
        }));
        recordRollback(
          {
            bagDeltas: { [lot.priceStone]: lot.priceQty, ...(!artfObj && !manualObj ? { [lot.name]: -1 } : {}) },
            removedArtifacts: artfObj && !prevArtf ? [lot.name] : [],
            restoreArtifacts: prevArtf ? { [lot.name]: prevArtf } : {},
            removedArts: manualObj ? [lot.name] : [],
            revertLotIds: [lotId],
          },
          `拍下「${lot.name}」（实付 ${lot.priceQty} ${lot.priceStone}）`,
          res.anchor
        );
        await dispatchMarketAction({
          kind: 'auction-buy',
          lotName: lot.name,
          text: `主角在诸天拍卖会力压群雄，以 ${lot.priceQty} ${lot.priceStone} 拍下「${lot.name}」`,
        });
        bridge.notify('success', `成功拍下「${lot.name}」${lot.defaultSealed ? '（伪仙器自封态，可找李七夜启封）' : ''}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    // 3. Live Pawn & Redeem
    const handlePawnLive = async ({ category, name, qty }) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
        const artifacts = getSectionObj(stat, '器物', false) || {};
        const bag = getSectionObj(stat, '储物袋', false) || {};
        let cleanQty = 1;
        let info = {};
        if (category === '器物') {
          if (!(name in artifacts)) { bridge.notify('warning', `未找到器物「${name}」`); return; }
          info = clonePlain(artifacts[name]);
        } else {
          const owned = readBagQty(stat, name);
          cleanQty = clampIntQty(qty, owned);
          if (owned < cleanQty) { bridge.notify('warning', `「${name}」数量不足`); return; }
          info = unwrapMvuVal(bag[name]) || {};
        }

        const ticketsGain = Math.max(15, Math.round(appraiseLowerValue(category, name, info, cleanQty) * 0.9));
        const redeemCost = Math.ceil(ticketsGain * 1.2);

        const res = await mutateStatCompat(bridge, (draft) => {
          if (category === '器物') {
            const arts = getSectionObj(draft, '器物', false);
            if (arts) delete arts[name];
          } else {
            writeBagQty(draft, name, readBagQty(draft, name) - cleanQty, readBagDesc(draft, name));
          }
        });
        if (!res?.ok) return;

        const pawnId = `pawn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        const contract = { id: pawnId, category, name, qty: cleanQty, info: clonePlain(info), ticketsGain, redeemCost };
        bridge.setWidgetState((prev) => ({
          ...prev,
          pawnTickets: Number(prev?.pawnTickets || 0) + ticketsGain,
          activePawns: [...(prev?.activePawns || []), contract],
        }));
        recordRollback(
          {
            bagDeltas: category === '器物' ? {} : { [name]: cleanQty },
            restoreArtifacts: category === '器物' ? { [name]: info } : {},
            ticketDelta: -ticketsGain,
            removePawnIds: [pawnId],
          },
          `活当「${name}」，获 ${ticketsGain} 万界当票（可 ${redeemCost} 当票赎回）`,
          res.anchor
        );
        bridge.notify('success', `活当成契！获得 +${ticketsGain} 万界当票`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleRedeemPawn = async (pawnId) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        const pawns = Array.isArray(st.activePawns) ? [...st.activePawns] : [];
        const idx = pawns.findIndex((p) => p.id === pawnId);
        if (idx < 0) return;
        const p = pawns[idx];
        if (Number(st.pawnTickets || 0) < p.redeemCost) {
          bridge.notify('warning', `万界当票不足 ${p.redeemCost}`);
          return;
        }

        const res = await mutateStatCompat(bridge, (draft) => {
          if (p.category === '器物') {
            const arts = getSectionObj(draft, '器物', true);
            arts[p.name] = clonePlain(p.info);
          } else {
            const desc = String(unwrapMvuVal(p.info?.描述) || p.name);
            writeBagQty(draft, p.name, readBagQty(draft, p.name) + p.qty, readBagDesc(draft, p.name) || desc);
          }
        });
        if (!res?.ok) return;

        pawns.splice(idx, 1);
        bridge.setWidgetState((prev) => ({
          ...prev,
          pawnTickets: Math.max(0, Number(prev?.pawnTickets || 0) - p.redeemCost),
          activePawns: pawns,
        }));
        recordRollback(
          {
            bagDeltas: p.category === '器物' ? {} : { [p.name]: -p.qty },
            removedArtifacts: p.category === '器物' ? [p.name] : [],
            ticketDelta: p.redeemCost,
            restorePawns: [clonePlain(p)],
          },
          `付息 ${p.redeemCost} 当票赎回「${p.name}」`,
          res.anchor
        );
        bridge.notify('success', `赎回成功！「${p.name}」已原样物归原主`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleForfeitPawn = (pawnId) => {
      const st = ensureState();
      const pawns = Array.isArray(st.activePawns) ? [...st.activePawns] : [];
      const idx = pawns.findIndex((p) => p.id === pawnId);
      if (idx < 0) return;
      const p = pawns[idx];
      const bonus = Math.max(10, Math.round(p.ticketsGain * 0.25));
      pawns.splice(idx, 1);
      bridge.setWidgetState((prev) => ({
        ...prev,
        pawnTickets: Number(prev?.pawnTickets || 0) + bonus,
        activePawns: pawns,
      }));
      recordRollback({ ticketDelta: -bonus, restorePawns: [clonePlain(p)] }, `绝当结清「${p.name}」，补领 +${bonus} 当票`);
      bridge.notify('success', `已绝当结清，补领 +${bonus} 万界当票`);
      refreshViews();
    };

    const handleIntangiblePawn = async (offer) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        if ((st.intangibleContracts || []).some((c) => c.offerId === offer.id)) {
          bridge.notify('info', `当前已有一份「${offer.label}」未赎回契书`);
          return;
        }
        const cid = makeUid('int');
        const contract = {
          id: cid,
          offerId: offer.id,
          label: offer.label,
          desc: offer.desc,
          tickets: offer.tickets,
          redeemCost: offer.redeemCost,
        };
        bridge.setWidgetState((prev) => ({
          ...prev,
          pawnTickets: Number(prev?.pawnTickets || 0) + offer.tickets,
          intangibleContracts: [...(prev?.intangibleContracts || []), contract],
        }));
        recordRollback({ ticketDelta: -offer.tickets, removeIntIds: [cid] }, `签下无形天平契书「${offer.label}」，入账 +${offer.tickets} 当票`);
        await dispatchMarketAction({
          kind: 'intangible-pawn',
          contract: offer.label,
          text: `主角在「万界当铺」签下天平契书「${offer.label}」换取 ${offer.tickets} 万界当票，请在剧情中体现微妙代价`,
        });
        bridge.notify('success', `契成！获得 +${offer.tickets} 万界当票`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleRedeemIntangible = (cid) => {
      const st = ensureState();
      const list = Array.isArray(st.intangibleContracts) ? [...st.intangibleContracts] : [];
      const idx = list.findIndex((c) => c.id === cid);
      if (idx < 0) return;
      const c = list[idx];
      if (Number(st.pawnTickets || 0) < c.redeemCost) {
        bridge.notify('warning', `万界当票不足 ${c.redeemCost}`);
        return;
      }
      list.splice(idx, 1);
      bridge.setWidgetState((prev) => ({
        ...prev,
        pawnTickets: Math.max(0, Number(prev?.pawnTickets || 0) - c.redeemCost),
        intangibleContracts: list,
      }));
      recordRollback({ ticketDelta: c.redeemCost, restoreIntContracts: [clonePlain(c)] }, `付息 ${c.redeemCost} 当票赎回「${c.label}」`);
      bridge.notify('success', `已赎回「${c.label}」，天平归位！`);
      refreshViews();
    };

    // 4. Vault Buy & Debt Borrow/Repay
    const handleVaultBuy = async (spec) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        if (Number(st.pawnTickets || 0) < spec.costTickets) {
          bridge.notify('warning', `万界当票不足 ${spec.costTickets}`);
          return;
        }
        const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
        const prevArts = getSectionObj(stat, '器物', false) || {};
        const isArtf = spec.kind === '器物';
        const artfObj = isArtf ? buildStructuredArtifact(spec) : null;
        const prevArtf = isArtf && spec.name in prevArts ? clonePlain(prevArts[spec.name]) : null;
        const res = await mutateStatCompat(bridge, (draft) => {
          if (artfObj) {
            const arts = getSectionObj(draft, '器物', true);
            arts[spec.name] = clonePlain(artfObj);
          } else {
            const key = spec.itemKey || spec.name;
            writeBagQty(draft, key, readBagQty(draft, key) + (spec.qty || 1), readBagDesc(draft, key) || spec.desc);
          }
        });
        if (!res?.ok) return;

        bridge.setWidgetState((prev) => ({
          ...prev,
          pawnTickets: Math.max(0, Number(prev?.pawnTickets || 0) - spec.costTickets),
        }));
        const key = spec.itemKey || spec.name;
        recordRollback(
          {
            ticketDelta: spec.costTickets,
            bagDeltas: isArtf ? {} : { [key]: -(spec.qty || 1) },
            removedArtifacts: isArtf && !prevArtf ? [spec.name] : [],
            restoreArtifacts: prevArtf ? { [spec.name]: prevArtf } : {},
          },
          `消耗 ${spec.costTickets} 当票兑出暗库藏品「${spec.name}」`,
          res.anchor
        );
        bridge.notify('success', `已从当铺暗库取走「${spec.name}」`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleBorrowStone = async (stoneKey, qty) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const lowerVal = (STONE_TO_LOWER[stoneKey] || 1) * qty;
        const debtAdded = Math.round(lowerVal * 1.2);
        const res = await mutateStatCompat(bridge, (draft) => {
          writeBagQty(draft, stoneKey, readBagQty(draft, stoneKey) + qty, `${stoneKey}（借贷修仙暂借）`);
        });
        if (!res?.ok) return;

        bridge.setWidgetState((prev) => ({
          ...prev,
          debtLower: Number(prev?.debtLower || 0) + debtAdded,
        }));
        recordRollback({ bagDeltas: { [stoneKey]: -qty }, debtDelta: -debtAdded }, `暂借 ${qty} ${stoneKey}（计本息 ${debtAdded} 下品灵石）`, res.anchor);
        bridge.notify('success', `已入账 ${qty} ${stoneKey}，当前累计债务 ${Number(ensureState().debtLower)} 下品灵石`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleRepayDebt = async () => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        const debt = Math.max(0, Math.floor(Number(st.debtLower || 0)));
        if (debt <= 0) return;
        const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
        const totalLower =
          readBagQty(stat, '下品灵石') +
          readBagQty(stat, '中品灵石') * 100 +
          readBagQty(stat, '上品灵石') * 10000;
        if (totalLower < debt) {
          bridge.notify('warning', `当前下/中/上品灵石折合仅 ${totalLower}，不足偿清 ${debt}`);
          return;
        }

        let bagDeltas = {};
        let paidOk = false;
        const res = await mutateStatCompat(bridge, (draft) => {
          const payRes = deductLowerStonesExact(draft, debt);
          paidOk = payRes.ok;
          bagDeltas = payRes.bagDeltas;
        });
        if (!res?.ok || !paidOk) return;

        bridge.setWidgetState((prev) => ({ ...prev, debtLower: 0 }));
        recordRollback({ bagDeltas, debtDelta: debt }, `偿还债务 ${debt} 下品灵石（本息全清）`, res.anchor);
        bridge.notify('success', '债务两清！天道借贷因果已结清');
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const canCrossRealmPeer = () =>
      liveCtx?.crossRealmFortuneLink !== false &&
      typeof bridge?.setPeerWidgetState === 'function' &&
      typeof bridge?.getPeerWidgetState === 'function';

    const handleCrossExchange = async (target) => {
      if (actionBusy || !canCrossRealmPeer()) return;
      actionBusy = true;
      try {
        const st = ensureState();
        if (Number(st.pawnTickets || 0) < 100) {
          bridge.notify('warning', '万界当票不足 100，无法发起跨界灵汇');
          return;
        }
        const peerId = target === 'live' ? 'celestial-livestream' : 'xiuzhen-chat-group';
        const peerRes = bridge.setPeerWidgetState(peerId, (peerPrev) => {
          const base = peerPrev && typeof peerPrev === 'object' ? { ...peerPrev } : {};
          if (peerId === 'xiuzhen-chat-group') {
            return {
              ...base,
              initialized: true,
              points: Math.max(0, Number(base.points || 0) + 9),
              messages: [
                ...(Array.isArray(base.messages) ? base.messages : []),
                {
                  id: `xchg_${Date.now()}`,
                  type: 'system',
                  text: '✦ 诸天跨界灵汇：自「万界当铺」转入 100 当票，折算入账 +9 群积分！',
                },
              ].slice(-60),
            };
          }
          return {
            ...base,
            initialized: true,
            giftPoints: Math.max(0, Number(base.giftPoints || 0) + 90),
            feed: [
              ...(Array.isArray(base.feed) ? base.feed : []),
              { id: `xchg_${Date.now()}`, type: 'system', text: '✦ 诸天跨界灵汇：自「万界当铺」转入 100 当票，折算 +90 打赏星辉！' },
            ].slice(-40),
          };
        });
        if (!peerRes) {
          bridge.notify('warning', '当前未开启「诸天跨界气运互通」或目标模块暂不可达');
          return;
        }
        bridge.setWidgetState((prev) => ({
          ...prev,
          pawnTickets: Math.max(0, Number(prev?.pawnTickets || 0) - 100),
        }));
        const gainText = peerId === 'xiuzhen-chat-group' ? '+9 群积分（诸天聊天群）' : '+90 星辉（万界天幕直播间）';
        const peerGain = peerId === 'xiuzhen-chat-group' ? 9 : 90;
        const peerField = peerId === 'xiuzhen-chat-group' ? 'points' : 'giftPoints';
        recordRollback(
          { ticketDelta: 100, peerDeltas: [{ widgetId: peerId, field: peerField, delta: -peerGain }] },
          `跨界灵汇：消耗 100 当票兑换 ${gainText}`
        );
        bridge.notify('success', `跨界灵汇成功！已汇入 ${gainText}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleRelayToLivestream = async () => {
      if (actionBusy || !canCrossRealmPeer()) return;
      actionBusy = true;
      try {
        const peerRes = bridge.setPeerWidgetState('celestial-livestream', (peerPrev) => {
          const base = peerPrev && typeof peerPrev === 'object' ? { ...peerPrev } : {};
          return {
            ...base,
            initialized: true,
            viewers: Number(base.viewers || 0) + 420,
            popularity: Number(base.popularity || 0) + 680,
            hotTopic: '诸天拍卖会实况竞价',
            feed: [
              ...(Array.isArray(base.feed) ? base.feed : []),
              {
                id: `relay_auc_${Date.now()}`,
                type: 'system',
                text: '🔨 诸天拍卖会开启天幕实况转播！各大包厢正在激烈喊价，看客热度飙升！',
              },
            ].slice(-40),
          };
        });
        if (!peerRes) return;
        bridge.setWidgetState((prev) => ({
          ...prev,
          bidLogs: [...(prev?.bidLogs || []), '📺 已接通「万界天幕直播间」实况转播，诸天看客涌入围观叫价！'].slice(-12),
        }));
        recordRollback({ removeBidCount: 1 }, '开启诸天拍卖会天幕实况转播');
        await dispatchMarketAction({
          kind: 'relay-livestream',
          text: '主角在「诸天拍卖会」开启「万界天幕直播间」实况转播，引发贵宾包厢抬价与天幕看客围观打赏！',
        });
        bridge.notify('success', '已开启拍卖会天幕实况转播（直播间人气 +680）');
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const collectSellable = (stat) => {
      const artifacts = getSectionObj(stat, '器物', false) || {};
      const bag = getSectionObj(stat, '储物袋', false) || {};
      const list = [];
      for (const k of Object.keys(artifacts).filter((x) => !x.startsWith('$'))) list.push({ category: '器物', name: k, owned: 1, info: unwrapMvuVal(artifacts[k]) || {} });
      for (const k of Object.keys(bag).filter((x) => !x.startsWith('$') && !isStoneKey(x) && readBagQty(stat, x) > 0)) list.push({ category: '储物袋', name: k, owned: readBagQty(stat, k), info: unwrapMvuVal(bag[k]) || {} });
      return list;
    };

    const renderViewBody = (targetEl, isBig) => {
      const st = ensureState();
      const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
      const hostWrap = rootEl.closest?.('.nyp-wrap');
      const isMob = Boolean(liveCtx?.isMobileMode ?? hostWrap?.classList?.contains('is-mobile-mode'));
      const isTab = !isMob && Boolean(hostWrap?.classList?.contains('is-tablet-mode') || bigScreenBodyEl?.closest?.('.nyp-widget-submodal-mask')?.classList?.contains('is-tablet-mode'));
      const sellables = collectSellable(stat);

      const renderTabContent = () => {
        if (st.activeTab === 'pawn') {
          const firstP = sellables[0];
          const firstTickets = firstP ? Math.max(15, Math.round(appraiseLowerValue(firstP.category, firstP.name, firstP.info, 1) * 0.9)) : 0;
          return `
            <div class="dyw-map-subview">
              <div class="dyw-map-card">
                <div class="dyw-map-card-head"><span class="dyw-map-card-title">实物活当台（可付息赎回）</span><span class="dyw-map-pill">当票：${Number(st.pawnTickets || 0)}</span></div>
                <div class="dyw-map-form-row">
                  <select class="dyw-map-sel" data-pawn-sel="1">
                    ${sellables.length ? sellables.map((c, idx) => `<option value="${idx}">[${esc(c.category)}] ${esc(c.name)}（持有 ${c.owned}）</option>`).join('') : '<option value="-1">暂无可典当随身资产</option>'}
                  </select>
                  <input type="number" min="1" value="1" class="dyw-map-inp" data-pawn-qty="1" ${!firstP || firstP.category === '器物' ? 'disabled' : ''} />
                </div>
                <div class="dyw-map-muted" data-pawn-preview="1">${firstP ? `预计活当入账：+${firstTickets} 当票（赎回需 ${Math.ceil(firstTickets * 1.2)} 当票）` : '请先准备随身资产'}</div>
                <div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn is-gold" data-act="pawn-live" ${sellables.length ? '' : 'disabled'}>📜 签契活当</button></div>
              </div>
              ${(st.activePawns || []).length ? `<div class="dyw-map-grid">${st.activePawns.map((p) => `<div class="dyw-map-card"><div class="dyw-map-card-head"><span class="dyw-map-card-title">契·${esc(p.name)}</span><span class="dyw-map-pill">赎价 ${p.redeemCost}</span></div><div class="dyw-map-muted">类别：${esc(p.category)}${p.qty > 1 ? ` ×${p.qty}` : ''} · 已领 ${p.ticketsGain} 当票</div><div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn is-jade" data-redeem-pawn="${esc(p.id)}" ${Number(st.pawnTickets || 0) >= p.redeemCost ? '' : 'disabled'}>付息赎回</button><button type="button" class="dyw-map-btn" data-forfeit-pawn="${esc(p.id)}">绝当结清</button></div></div>`).join('')}</div>` : ''}
              <div class="dyw-map-grid">
                ${INTANGIBLE_OFFERS.map((o) => {
                  const held = (st.intangibleContracts || []).find((c) => c.offerId === o.id);
                  return `<div class="dyw-map-card"><div class="dyw-map-card-head"><span class="dyw-map-card-title">${esc(o.label)}</span><span class="dyw-map-pill">+${o.tickets} 当票</span></div><div class="dyw-map-muted">${esc(o.desc)}</div><div class="dyw-map-btn-row">${held ? `<button type="button" class="dyw-map-btn is-jade" data-redeem-int="${esc(held.id)}" ${Number(st.pawnTickets || 0) >= held.redeemCost ? '' : 'disabled'}>${held.redeemCost} 当票赎回</button>` : `<button type="button" class="dyw-map-btn is-gold" data-int-offer="${esc(o.id)}">签无形契书</button>`}</div></div>`;
                }).join('')}
              </div>
            </div>`;
        }

        if (st.activeTab === 'vault') {
          return `
            <div class="dyw-map-subview">
              <div class="dyw-map-card">
                <div class="dyw-map-card-head"><span class="dyw-map-card-title">天道灵石借贷（救急周转）</span><span class="dyw-map-pill ${Number(st.debtLower || 0) > 0 ? 'is-warn' : 'is-jade'}">${Number(st.debtLower || 0) > 0 ? `欠债 ${st.debtLower} 下品灵石` : '当前无债'}</span></div>
                <div class="dyw-map-muted">借贷本息 1.2 倍计算，支持以账面下/中/上品灵石一键还清。</div>
                <div class="dyw-map-btn-row">
                  <button type="button" class="dyw-map-btn" data-borrow="下品灵石:200">借 200 下品灵石</button>
                  <button type="button" class="dyw-map-btn" data-borrow="中品灵石:30">借 30 中品灵石</button>
                  <button type="button" class="dyw-map-btn" data-borrow="上品灵石:5">借 5 上品灵石</button>
                  ${Number(st.debtLower || 0) > 0 ? `<button type="button" class="dyw-map-btn is-gold" data-act="repay-debt">💰 偿清全部债务</button>` : ''}
                </div>
              </div>
              <div class="dyw-map-grid">
                ${VAULT_GOODS.map((v) => `<div class="dyw-map-card"><div class="dyw-map-card-head"><span class="dyw-map-card-title">${esc(v.name)}</span><span class="dyw-map-pill">${v.costTickets} 当票</span></div><div class="dyw-map-muted">${esc(v.kind)}${v.grade ? ` · ${esc(v.grade)}` : ''} · ${esc(v.desc)}</div><div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn is-jade" data-vault-id="${esc(v.id)}" ${Number(st.pawnTickets || 0) >= v.costTickets ? '' : 'disabled'}>当票换取</button></div></div>`).join('')}
                ${canCrossRealmPeer() ? `<div class="dyw-map-card"><div class="dyw-map-card-head"><span class="dyw-map-card-title">✧ 诸天跨界灵汇</span><span class="dyw-map-pill">10% 折损</span></div><div class="dyw-map-muted">把多余万界当票跨界兑换为群积分或天幕打赏星辉。</div><div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn is-jade" data-xchg-peer="chat" ${Number(st.pawnTickets || 0) >= 100 ? '' : 'disabled'}>100 当票 → 9 群积分</button><button type="button" class="dyw-map-btn is-jade" data-xchg-peer="live" ${Number(st.pawnTickets || 0) >= 100 ? '' : 'disabled'}>100 当票 → 90 星辉</button></div></div>` : ''}
              </div>
            </div>`;
        }

        if (st.activeTab === 'ledger') {
          const logs = Array.isArray(st.logs) ? st.logs : [];
          return `
            <div class="dyw-map-subview">
              <div class="dyw-map-card"><div class="dyw-map-card-title">当铺拍卖契书账本</div><div class="dyw-map-muted">万界当票：${Number(st.pawnTickets || 0)} · 债务：${Number(st.debtLower || 0)} · 活当契：${(st.activePawns || []).length} · 楼层快照：${Object.keys(st.floorSnapshots || {}).length}</div></div>
              ${logs.length ? logs.map((l) => `<div class="dyw-map-card"><div class="dyw-map-muted">${esc(l.time)}</div><div>${esc(l.text)}</div></div>`).join('') : '<div class="dyw-map-card"><div class="dyw-map-muted">暂无契书流水记录。</div></div>'}
            </div>`;
        }

        // 'auction' tab
        const firstA = sellables[0];
        const firstEst = firstA ? Math.max(25, Math.round(appraiseLowerValue(firstA.category, firstA.name, firstA.info, 1) * 1.5)) : 0;
        return `
          <div class="dyw-map-subview">
            <div class="dyw-map-card">
              <div class="dyw-map-card-head"><span class="dyw-map-card-title">主角寄拍台（包装溢价拍卖）</span><div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn is-jade" data-act="req-lots">⟳ 征集新拍品</button>${canCrossRealmPeer() ? `<button type="button" class="dyw-map-btn" data-act="relay-live">📺 天幕实况转播</button>` : ''}</div></div>
              <div class="dyw-map-form-row">
                <select class="dyw-map-sel" data-auc-sel="1">
                  ${sellables.length ? sellables.map((c, idx) => `<option value="${idx}">[${esc(c.category)}] ${esc(c.name)}（持有 ${c.owned}）</option>`).join('') : '<option value="-1">暂无可寄拍物品</option>'}
                </select>
                <input type="number" min="1" value="1" class="dyw-map-inp" data-auc-qty="1" ${!firstA || firstA.category === '器物' ? 'disabled' : ''} />
              </div>
              <div class="dyw-map-form-row is-two">
                <select class="dyw-map-sel" data-auc-mult="1">
                  <option value="1.0">平实起拍（1.0× 估值）</option>
                  <option value="1.5" selected>上古遗迹包装（1.5× 溢价）</option>
                  <option value="2.2">仙帝秘藏造势（2.2× 狂热溢价）</option>
                </select>
                <input type="text" class="dyw-map-inp" data-auc-blurb="1" value="此物自古禁地秘境携出，疑似藏有大道残韵！" />
              </div>
              <div class="dyw-map-muted" data-auc-preview="1">${firstA ? `预计落槌成交：约 ${firstEst >= 1000 ? `${Math.round(firstEst / 100)} 中品灵石` : `${firstEst} 下品灵石`}` : '请先选择寄拍物品'}</div>
              <div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn is-gold" data-act="consign-auc" ${sellables.length ? '' : 'disabled'}>🔨 落槌开拍</button></div>
            </div>
            <div class="dyw-map-bidlog">${(st.bidLogs || []).slice(-5).map((line) => `<div>${esc(line)}</div>`).join('')}</div>
            <div class="dyw-map-grid">
              ${(st.lots || []).map((l) => `<div class="dyw-map-card ${l.sold ? 'is-sold' : ''}"><div class="dyw-map-card-head"><span class="dyw-map-card-title">${esc(l.name)}</span><span class="dyw-map-pill">${l.priceQty} ${esc(l.priceStone)}</span></div><div class="dyw-map-muted">${esc(l.kind)} · ${esc(l.grade)} · 当前出价方：${esc(l.currentBidder)}</div><div class="dyw-map-muted">${esc(l.desc)}</div><div class="dyw-map-btn-row"><button type="button" class="dyw-map-btn ${l.sold ? '' : 'is-gold'}" data-buy-lot="${esc(l.id)}" ${l.sold ? 'disabled' : ''}>${l.sold ? '已成交拍走' : '🙋 一锤拍下'}</button></div></div>`).join('')}
            </div>
          </div>`;
      };

      const walletHtml = `
        <div class="dyw-map-stones">
          ${STONE_KEYS.map((sk) => `<div class="dyw-map-stone-pill"><span class="dyw-map-muted">${esc(sk.replace('灵石', '').replace('仙灵', '仙'))}石</span><span class="dyw-map-stone-num">${readBagQty(stat, sk)}</span></div>`).join('')}
        </div>`;

      const headHtml = `
        <div class="dyw-map-head">
          <div class="dyw-map-brand">
            <span class="dyw-map-crest" aria-hidden="true">${st.activeTab === 'pawn' ? SVG_SCALE_CREST : SVG_GAVEL_CREST}</span>
            <span class="dyw-map-title">万界当铺 · 诸天拍卖会</span>
            <span class="dyw-map-pill">当票 ${Number(st.pawnTickets || 0)}</span>
            ${Number(st.debtLower || 0) > 0 ? `<span class="dyw-map-pill is-warn">欠债 ${st.debtLower}</span>` : ''}
          </div>
          ${!isBig && !isMob ? `<button type="button" class="dyw-map-btn is-jade" data-act="open-big">⤢ 大屏</button>` : ''}
        </div>`;

      const tabsHtml = `
        <div class="dyw-map-tabs" role="tablist">
          ${[
            ['auction', '诸天拍卖台'],
            ['pawn', '万界当铺'],
            ['vault', '暗库与借贷'],
            ['ledger', '契书账本'],
          ].map(([id, lbl]) => `<button type="button" class="dyw-map-tab ${st.activeTab === id ? 'is-active' : ''}" data-tab="${id}">${lbl}</button>`).join('')}
        </div>`;

      const modeCls = `${isMob ? 'is-mobile-mode' : 'is-desktop-mode'}${isTab ? ' is-tablet-mode' : ''}`;
      if (isBig) {
        targetEl.innerHTML = `
          <div class="dyw-map is-big-shell ${modeCls}">
            <div class="dyw-map-big-layout">
              <div class="dyw-map-big-col">
                ${headHtml}
                ${walletHtml}
                <div class="dyw-map-card"><div class="dyw-map-card-title">资产与契书概览</div><div class="dyw-map-muted">万界当票：${Number(st.pawnTickets || 0)}<br/>活当契书：${(st.activePawns || []).length} 份<br/>无形契约：${(st.intangibleContracts || []).length} 份<br/>借贷负债：${Number(st.debtLower || 0)} 下品灵石</div></div>
              </div>
              <div class="dyw-map-big-col">
                ${tabsHtml}
                ${renderTabContent()}
              </div>
            </div>
          </div>`;
      } else {
        targetEl.innerHTML = `<div class="dyw-map ${modeCls}">${headHtml}${walletHtml}${tabsHtml}${renderTabContent()}</div>`;
      }

      bindEvents(targetEl, sellables);
    };

    const bindEvents = (scopeEl, sellables) => {
      isolateFormControls(scopeEl);
      scopeEl.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          bridge.setWidgetState((prev) => ({ ...prev, activeTab: btn.getAttribute('data-tab') || 'auction' }));
          refreshViews();
        });
      });
      scopeEl.querySelector('[data-act="open-big"]')?.addEventListener('click', () => openBigModal());
      scopeEl.querySelector('[data-act="req-lots"]')?.addEventListener('click', async () => {
        await dispatchMarketAction({ kind: 'request-lots', text: '主角在「诸天拍卖会」要求拍卖师呈上 2~3 件契合当前境界的压轴新拍品(newLots)' });
        bridge.notify('success', '已向诸天拍卖台征集本期压轴新拍品');
      });
      scopeEl.querySelector('[data-act="relay-live"]')?.addEventListener('click', () => void handleRelayToLivestream());
      scopeEl.querySelectorAll('[data-xchg-peer]').forEach((btn) => {
        btn.addEventListener('click', () => void handleCrossExchange(btn.getAttribute('data-xchg-peer')));
      });
      scopeEl.querySelectorAll('[data-buy-lot]').forEach((btn) => {
        btn.addEventListener('click', () => void handleBuyLot(btn.getAttribute('data-buy-lot')));
      });
      scopeEl.querySelectorAll('[data-redeem-pawn]').forEach((btn) => {
        btn.addEventListener('click', () => void handleRedeemPawn(btn.getAttribute('data-redeem-pawn')));
      });
      scopeEl.querySelectorAll('[data-forfeit-pawn]').forEach((btn) => {
        btn.addEventListener('click', () => handleForfeitPawn(btn.getAttribute('data-forfeit-pawn')));
      });
      scopeEl.querySelectorAll('[data-int-offer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const offer = INTANGIBLE_OFFERS.find((o) => o.id === btn.getAttribute('data-int-offer'));
          if (offer) void handleIntangiblePawn(offer);
        });
      });
      scopeEl.querySelectorAll('[data-redeem-int]').forEach((btn) => {
        btn.addEventListener('click', () => handleRedeemIntangible(btn.getAttribute('data-redeem-int')));
      });
      scopeEl.querySelectorAll('[data-vault-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const spec = VAULT_GOODS.find((v) => v.id === btn.getAttribute('data-vault-id'));
          if (spec) void handleVaultBuy(spec);
        });
      });
      scopeEl.querySelectorAll('[data-borrow]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [sk, qtyStr] = String(btn.getAttribute('data-borrow') || '').split(':');
          if (sk && Number(qtyStr) > 0) void handleBorrowStone(sk, Number(qtyStr));
        });
      });
      scopeEl.querySelector('[data-act="repay-debt"]')?.addEventListener('click', () => void handleRepayDebt());

      // Auction consign form
      const aucSel = scopeEl.querySelector('[data-auc-sel="1"]');
      const aucMult = scopeEl.querySelector('[data-auc-mult="1"]');
      const aucQty = scopeEl.querySelector('[data-auc-qty="1"]');
      const aucPrev = scopeEl.querySelector('[data-auc-preview="1"]');
      const syncAuc = () => {
        const pick = sellables[Number(aucSel?.value ?? -1)];
        if (!pick || !aucPrev) return;
        if (aucQty) {
          aucQty.max = String(pick.owned);
          aucQty.disabled = pick.category === '器物';
          if (pick.category === '器物') aucQty.value = '1';
        }
        const q = pick.category === '器物' ? 1 : clampIntQty(aucQty?.value, pick.owned);
        const est = Math.max(25, Math.round(appraiseLowerValue(pick.category, pick.name, pick.info, q) * Number(aucMult?.value || 1.5)));
        aucPrev.textContent = `预计落槌成交：约 ${est >= 1000 ? `${Math.round(est / 100)} 中品灵石` : `${est} 下品灵石`}`;
      };
      aucSel?.addEventListener('change', syncAuc);
      aucMult?.addEventListener('change', syncAuc);
      aucQty?.addEventListener('input', syncAuc);
      scopeEl.querySelector('[data-act="consign-auc"]')?.addEventListener('click', () => {
        const pick = sellables[Number(aucSel?.value ?? -1)];
        if (!pick) return;
        void handleConsignAuction({
          category: pick.category,
          name: pick.name,
          qty: Number(aucQty?.value || 1),
          hypeMult: Number(aucMult?.value || 1.5),
          blurb: scopeEl.querySelector('[data-auc-blurb="1"]')?.value || '',
        });
      });

      // Live pawn form
      const pSel = scopeEl.querySelector('[data-pawn-sel="1"]');
      const pQty = scopeEl.querySelector('[data-pawn-qty="1"]');
      const pPrev = scopeEl.querySelector('[data-pawn-preview="1"]');
      const syncPawn = () => {
        const pick = sellables[Number(pSel?.value ?? -1)];
        if (!pick || !pPrev) return;
        if (pQty) {
          pQty.max = String(pick.owned);
          pQty.disabled = pick.category === '器物';
          if (pick.category === '器物') pQty.value = '1';
        }
        const q = pick.category === '器物' ? 1 : clampIntQty(pQty?.value, pick.owned);
        const tk = Math.max(15, Math.round(appraiseLowerValue(pick.category, pick.name, pick.info, q) * 0.9));
        pPrev.textContent = `预计活当入账：+${tk} 当票（赎回需 ${Math.ceil(tk * 1.2)} 当票）`;
      };
      pSel?.addEventListener('change', syncPawn);
      pQty?.addEventListener('input', syncPawn);
      scopeEl.querySelector('[data-act="pawn-live"]')?.addEventListener('click', () => {
        const pick = sellables[Number(pSel?.value ?? -1)];
        if (!pick) return;
        void handlePawnLive({ category: pick.category, name: pick.name, qty: Number(pQty?.value || 1) });
      });
    };

    const refreshViews = () => {
      renderViewBody(rootEl, false);
      if (bigScreenOpen && bigScreenBodyEl) renderViewBody(bigScreenBodyEl, true);
    };

    const openBigModal = () => {
      if (bigScreenOpen) return;
      bridge.openSubModal({
        widgetId: 'myriad-auction-pawn-big',
        title: '万界当铺 · 诸天拍卖大厅',
        render(bodyEl) {
          bigScreenOpen = true;
          bigScreenBodyEl = bodyEl;
          renderViewBody(bodyEl, true);
        },
        onClose() {
          bigScreenOpen = false;
          bigScreenBodyEl = null;
          renderViewBody(rootEl, false);
        },
      });
    };

    refreshViews();
    rootEl._dywMapUpdate = (nextBridge, nextCtx) => {
      if (nextBridge) bridge = nextBridge;
      if (nextCtx) liveCtx = nextCtx;
      refreshViews();
    };
  },

  update(rootEl, nextBridge, nextCtx) {
    rootEl?._dywMapUpdate?.(nextBridge, nextCtx);
  },

  unmount(rootEl) {
    delete rootEl._dywMapUpdate;
  },

  promptSpec: {
    role: 'system',
    triggerMode: 'on_demand',
    injectMode: 'protocol_merge',
    scope: 'both',
    depth: 1,
    schemaHint:
      '请在 <MysticEyeData> 的 l2Widgets["myriad-auction-pawn"] 返回：{ "bids": [{ "bidder": "势力/人物", "amount": 500, "stone": "下品灵石", "comment": "竞价台词" }], "newLots": [{ "name": "拍品名", "kind": "器物|丹药|功法|符箓", "grade": "品阶", "slot": "main|armor|accessory|trump", "dc_req": 95, "dc_bonus": 3, "priceStone": "上品灵石", "priceQty": 8, "desc": "拍品描述" }], "auctioneerNote": "拍卖师或掌柜评语" }',
    template: [
      '【万界当铺 · 诸天拍卖会交互规则】',
      '当主角激活「万界当铺 / 诸天拍卖会 / 借贷修仙」并产生交易请求时：',
      '1. 若主角寄拍或竞买，生成 2~3 条各方贵宾包厢竞价台词（`bids`）与拍卖师评语（`auctioneerNote`）。',
      '2. 若主角征集拍品，返回 1~3 件契合当前境界的压轴拍品（`newLots`，法宝品阶最高至伪仙器）。',
      '3. 若主角典当寿元/气运/记忆或借贷灵石，请在主线剧情细腻兑现天平代价或追债风波。',
      '',
      '【当前交易行状态】',
      '{{widget_context}}',
      '【本轮交易动作】',
      '{{widget_pending}}',
      '【输出格式】',
      '{{widget_schema}}',
    ].join('\n'),
    hasActiveContext(bridge) {
      const st = bridge.getWidgetState() || {};
      const debt = Number(st.debtLower || 0);
      const contracts = Array.isArray(st.intangibleContracts) ? st.intangibleContracts : [];
      return debt > 0 || contracts.length > 0;
    },
    buildContext(bridge) {
      const st = bridge.getWidgetState() || {};
      const debt = Number(st.debtLower || 0);
      const contracts = Array.isArray(st.intangibleContracts) ? st.intangibleContracts : [];
      const parts = [
        `万界当票：${Number(st.pawnTickets || 0)} · 债务：${debt} 下品灵石 · 活当契：${(st.activePawns || []).length} 份`,
      ];
      if (debt > 0) {
        parts.push(
          `【未清偿天道债务警报：尚欠 ${debt} 下品灵石；请在剧情中自然体现万界当铺掌柜传音催债、气运滞涩或压迫感，直至玩家在当铺还清】`
        );
      }
      if (contracts.length > 0) {
        const listText = contracts
          .map((c) => `「${String(c.label || '')}」（${String(c.desc || '').slice(0, 60)}）`)
          .join('；');
        parts.push(`【未赎回无形典当契约（请于主线剧情兑现代价，赎回即消）：${listText}】`);
      }
      return parts.join('\n');
    },
  },

  sidecarSpec: {
    appendOnly: true,
    buildPromptHint(bridge) {
      const pending = bridge.getPendingActions();
      if (!pending.length) return '';
      return `主角在「万界当铺·诸天拍卖会」触发操作：${pending.slice(-3).map((p) => p.text).join('；')}。请在 l2Widgets["myriad-auction-pawn"] 返回竞价(bids)、新拍品(newLots)或掌柜评语。`;
    },
    onIngestSidecar(payload, meta, bridge) {
      if (!payload || typeof payload !== 'object') return;
      const st = bridge.getWidgetState() || {};
      const anchor = resolveLiveChatAndFloor(meta, st);
      const addedBids = [];
      for (const b of Array.isArray(payload.bids) ? payload.bids.slice(0, 4) : []) {
        if (!b?.bidder) continue;
        addedBids.push(`${b.bidder}：出价 ${b.amount || ''} ${b.stone || ''} — ${b.comment || ''}`.trim());
      }
      if (payload.auctioneerNote) addedBids.push(`🔨 拍卖师：${String(payload.auctioneerNote)}`);

      const addedLotIds = [];
      const newLots = [];
      (Array.isArray(payload.newLots) ? payload.newLots.slice(0, 3) : []).forEach((l, idx) => {
        if (!l?.name) return;
        const id = `sc_lot_${anchor.floorNum}_${idx}_${Date.now().toString(36)}`;
        addedLotIds.push(id);
        newLots.push({
          id,
          name: String(l.name),
          kind: String(l.kind || '器物'),
          grade: String(l.grade || '上品古宝'),
          slot: String(l.slot || 'main'),
          dc_req: Number.isFinite(Number(l.dc_req)) ? Number(l.dc_req) : 95,
          dc_bonus: Number.isFinite(Number(l.dc_bonus)) ? Number(l.dc_bonus) : 3,
          priceStone: String(l.priceStone || '上品灵石'),
          priceQty: Math.max(1, Math.floor(Number(l.priceQty || 5))),
          currentBidder: '玄天拍卖阁·起拍',
          desc: String(l.desc || '诸天拍卖新入拍品'),
          sold: false,
        });
      });

      bridge.setWidgetState((prev) => {
        const nextSnaps = { ...(prev?.floorSnapshots || {}) };
        nextSnaps[anchor.scopedKey] = [
          ...(Array.isArray(nextSnaps[anchor.scopedKey]) ? nextSnaps[anchor.scopedKey] : []),
          { removeLotIds: addedLotIds, removeBidCount: addedBids.length },
        ];
        return {
          ...prev,
          bidLogs: [...(prev?.bidLogs || []), ...addedBids].slice(-12),
          lots: [...newLots, ...(prev?.lots || [])].slice(0, 12),
          floorSnapshots: nextSnaps,
          lastKnownChatId: anchor.chatId,
          lastKnownFloor: anchor.floorNum,
        };
      });
    },
    onRollbackFloor(meta, bridge) {
      const st = bridge.getWidgetState() || {};
      const targetChatId = String(meta?.chatId || st.lastKnownChatId || 'default').trim() || 'default';
      const targetFloorNum = Number.isFinite(Number(meta?.messageId)) ? Math.max(0, Math.floor(Number(meta.messageId))) : 0;
      const snaps = st.floorSnapshots && typeof st.floorSnapshots === 'object' ? st.floorSnapshots : {};
      const toConsume = [];
      const consumedKeys = [];
      for (const [key, list] of Object.entries(snaps)) {
        const fNum = Number(key.split('::').pop());
        if (key.startsWith(`${targetChatId}::`) && Number.isFinite(fNum) && fNum >= targetFloorNum && Array.isArray(list)) {
          consumedKeys.push(key);
          toConsume.push(...list);
        }
      }
      if (toConsume.length === 0) return;

      const bagDeltas = {};
      const restoreArtifacts = {};
      const removeArtifacts = new Set();
      const removeArts = new Set();
      const revertLotIds = new Set();
      const removeLotIds = new Set();
      const removePawnIds = new Set();
      const restorePawns = [];
      const removeIntIds = new Set();
      const restoreInt = [];
      const peerDeltas = [];
      let ticketDelta = 0;
      let debtDelta = 0;
      let removeBidCount = 0;

      for (const rec of toConsume) {
        for (const [k, d] of Object.entries(rec.bagDeltas || {})) bagDeltas[k] = (bagDeltas[k] || 0) + Number(d || 0);
        Object.assign(restoreArtifacts, rec.restoreArtifacts || {});
        for (const a of rec.removedArtifacts || []) removeArtifacts.add(a);
        for (const g of rec.removedArts || []) removeArts.add(g);
        for (const id of rec.revertLotIds || []) revertLotIds.add(id);
        for (const id of rec.removeLotIds || []) removeLotIds.add(id);
        for (const id of rec.removePawnIds || []) removePawnIds.add(id);
        for (const p of rec.restorePawns || []) restorePawns.push(p);
        for (const id of rec.removeIntIds || []) removeIntIds.add(id);
        for (const c of rec.restoreIntContracts || []) restoreInt.push(c);
        for (const pd of Array.isArray(rec.peerDeltas) ? rec.peerDeltas : []) {
          if (pd?.widgetId && pd?.field) peerDeltas.push(pd);
        }
        ticketDelta += Number(rec.ticketDelta || 0);
        debtDelta += Number(rec.debtDelta || 0);
        removeBidCount += Math.max(0, Math.floor(Number(rec.removeBidCount || 0)));
      }

      bridge.setWidgetState((prev) => {
        const nextSnaps = { ...(prev?.floorSnapshots || {}) };
        for (const k of consumedKeys) delete nextSnaps[k];
        const nextLots = (prev?.lots || [])
          .filter((l) => !removeLotIds.has(l.id))
          .map((l) => (revertLotIds.has(l.id) ? { ...l, sold: false, currentBidder: '玄天拍卖阁·起拍' } : l));
        const nextPawns = [...(prev?.activePawns || []).filter((p) => !removePawnIds.has(p.id)), ...restorePawns];
        const nextInt = [...(prev?.intangibleContracts || []).filter((c) => !removeIntIds.has(c.id)), ...restoreInt];
        const prevBids = Array.isArray(prev?.bidLogs) ? prev.bidLogs : [];
        const nextBids = removeBidCount > 0 ? prevBids.slice(0, Math.max(0, prevBids.length - removeBidCount)) : prevBids;
        return {
          ...prev,
          pawnTickets: Math.max(0, Number(prev?.pawnTickets || 0) + ticketDelta),
          debtLower: Math.max(0, Number(prev?.debtLower || 0) + debtDelta),
          lots: nextLots,
          bidLogs: nextBids,
          activePawns: nextPawns,
          intangibleContracts: nextInt,
          floorSnapshots: nextSnaps,
          ingestedMainSwipes: pruneScopedFloorMap(prev?.ingestedMainSwipes, targetChatId, targetFloorNum, true).nextMap,
        };
      });

      for (const pd of peerDeltas) {
        bridge.setPeerWidgetState?.(
          pd.widgetId,
          (p) => ({
            ...(p || {}),
            [pd.field]: Math.max(0, Number(p?.[pd.field] || 0) + Number(pd.delta || 0)),
          }),
          { allowWhenLinkDisabled: true }
        );
      }

      if (Object.keys(bagDeltas).length > 0 || Object.keys(restoreArtifacts).length > 0 || removeArtifacts.size > 0 || removeArts.size > 0) {
        void mutateStatCompat(bridge, (draft) => {
          for (const [k, d] of Object.entries(bagDeltas)) {
            writeBagQty(draft, k, readBagQty(draft, k) + d, readBagDesc(draft, k) || `${k}（当铺拍卖回滚退还）`);
          }
          const arts = getSectionObj(draft, '器物', Object.keys(restoreArtifacts).length > 0);
          if (arts) {
            for (const a of removeArtifacts) delete arts[a];
            for (const [name, obj] of Object.entries(restoreArtifacts)) arts[name] = clonePlain(obj);
          }
          const gf = getSectionObj(draft, '功法', false);
          if (gf) {
            for (const g of removeArts) delete gf[g];
          }
        });
      }
      bridge.clearPendingActions();
    },
  },
};
