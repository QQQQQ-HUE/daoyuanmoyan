/**
 * 《道渊 v5.7》气运二级扩展插件：万界天幕直播间（`celestial-livestream.js`, v1.0.0）
 *
 * 绑定气运：真·直播修仙 / 直播修仙 / 双修直播
 * 核心玩法：
 *  - 双频道无缝切换：「玄天水镜」（仙神围观弹幕、打赏星辉、天幕带货、求救投票）与「合欢暗幕」（欲念共鸣、阴阳反哺修为灵力）
 *  - 原生适配 v5.7 `主角.灵石` 五阶灵石钱包（下/中/上/极品/仙灵石）+ v5.5 储物袋兼容
 *  - 大屏 2 栏演播厅视界 + 手机/iPad/桌面三端自适应（手机端零 backdrop-filter，最小字号 >= 11.5px）
 *  - 完整 MVU 护账与楼层幂等回滚（onRollbackFloor）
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
  if (meta?.messageId !== undefined && meta.messageId !== null && meta.messageId !== 'latest' && Number.isFinite(Number(meta.messageId))) {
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

const applySectionDiff = (targetStat, sourceStat, bagKeys, stoneKeys, artifactKeys, vitalKeys) => {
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
  if (vitalKeys.size > 0) {
    const tHero = getHeroObj(targetStat, true);
    const sHero = getHeroObj(sourceStat, false) || {};
    for (const vk of vitalKeys) {
      if (vk in sHero) setMvuPreservingTuple(tHero, vk, unwrapMvuVal(sHero[vk]));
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

  const vitalKeys = new Set();
  const bHero = getHeroObj(baseStat, false) || {};
  const aHero = getHeroObj(nextStat, false) || {};
  for (const vk of ['修为', '灵力']) {
    if (Number(unwrapMvuVal(bHero[vk]) ?? 0) !== Number(unwrapMvuVal(aHero[vk]) ?? 0)) vitalKeys.add(vk);
  }

  if (typeof bridge?.mutateStatData === 'function') {
    const res = await bridge.mutateStatData((draft) => {
      applySectionDiff(draft, nextStat, bagKeys, stoneKeys, artifactKeys, vitalKeys);
    });
    if (!res || res.ok === false) return { ok: false };
  }

  if (mvu && typeof mvu.getMvuData === 'function' && typeof mvu.replaceMvuData === 'function' && stCtx?.chat?.length) {
    try {
      const anchor = resolveLiveChatAndFloor(null, bridge?.getWidgetState?.() || {});
      const scope = { type: 'message', message_id: anchor.floorNum };
      const floorMvu = clonePlain(mvu.getMvuData(scope) || {});
      if (floorMvu.stat_data && typeof floorMvu.stat_data === 'object') {
        applySectionDiff(floorMvu.stat_data, nextStat, bagKeys, stoneKeys, artifactKeys, vitalKeys);
        if (floorMvu.schema === undefined) floorMvu.schema = '没有用别管这个';
        await mvu.replaceMvuData(floorMvu, scope);
      }
    } catch (err) {
      console.warn('[celestial-livestream] MVU persistence fallback warning:', err);
    }
  }

  const anchor = resolveLiveChatAndFloor(null, bridge?.getWidgetState?.() || {});
  return { ok: true, statData: nextStat, anchor };
};

const isFortuneActiveOnStat = (stat, names) => {
  const qy = unwrapMvuVal(stat?.主角?.气运);
  if (!qy || typeof qy !== 'object') return false;
  const targets = new Set(names.map((n) => n.replace(/^真[·・]/, '').trim()));
  for (const [k, raw] of Object.entries(qy)) {
    if (!k || k.startsWith('$')) continue;
    const base = k.replace(/^真[·・]/, '').trim();
    if (!targets.has(base)) continue;
    const obj = unwrapMvuVal(raw);
    const sup = String(unwrapMvuVal(obj?.压制状态) || '').trim();
    const use = String(unwrapMvuVal(obj?.使用状态) || unwrapMvuVal(obj?.状态) || '').trim();
    if (sup && sup !== '正常' && /压制|封印|受损|禁锢|失效|禁用/.test(sup)) continue;
    if (use && /未激活|已耗尽|失效|封印|禁用/.test(use)) continue;
    return true;
  }
  return false;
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

const estimateShopSale = (cat, name, info, popularity, qty = 1) => {
  const popMult = Math.min(2.2, Math.max(1.0, 1 + Math.floor(Number(popularity || 0) / 2500) * 0.15));
  let baseLower = 24;
  if (cat === '器物') {
    const g = `${String(unwrapMvuVal(info?.tier) ?? unwrapMvuVal(info?.品阶) ?? unwrapMvuVal(info?.等级) ?? '')} ${name}`;
    if (/伪仙器/.test(g)) baseLower = 18000;
    else if (/先天灵宝/.test(g)) baseLower = 9500;
    else if (/通天灵宝|灵宝/.test(g)) baseLower = 4200;
    else if (/古宝/.test(g)) baseLower = 1400;
    else if (/法宝/.test(g)) baseLower = 320;
    else baseLower = 90;
  } else {
    const desc = `${name} ${String(unwrapMvuVal(info?.描述) || '')}`;
    if (/渡劫|虚灵丹|天罡|虚合|十万年|百万年|九纹/.test(desc)) baseLower = 1200;
    else if (/化婴|相生|万年|悟道|火莲|血玉参/.test(desc)) baseLower = 420;
    else if (/筑基|凝金|千年/.test(desc)) baseLower = 120;
    else baseLower = 35;
  }
  const totalLower = Math.max(15, Math.round(baseLower * qty * popMult));
  if (totalLower >= 1000) {
    return { stoneKey: '中品灵石', qty: Math.max(1, Math.round(totalLower / 100)), mult: popMult };
  }
  return { stoneKey: '下品灵石', qty: totalLower, mult: popMult };
};

export default {
  id: 'celestial-livestream',
  version: '1.0.0',
  title: '天幕直播间',
  icon: '映',
  side: 'user',
  matchFortunes: ['真·直播修仙', '直播修仙', '双修直播'],
  supersedeBuiltin: true,
  foldUserHeaderBlocks: true,

  css: `
    .dyw-cls, .dyw-cls * { box-sizing: border-box; min-width: 0; }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="celestial-livestream-big"] .nyp-widget-submodal-card,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="celestial-livestream-big"] .nyp-widget-submodal-card {
      width: min(96%, 1020px); max-width: 1020px; height: min(92%, 730px); max-height: 92%;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="celestial-livestream-big"] .nyp-widget-submodal-body,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="celestial-livestream-big"] .nyp-widget-submodal-body {
      padding: 10px 12px 12px; display: flex; flex-direction: column; overflow: hidden;
    }
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="celestial-livestream-big"],
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="celestial-livestream-big"] {
      backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(4, 10, 9, 0.88);
    }

    .dyw-cls {
      width: 100%; display: flex; flex-direction: column; gap: 8px; padding: 9px; border-radius: 10px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32));
      background: radial-gradient(ellipse 75% 42% at 18% 0%, rgba(90, 210, 186, 0.08) 0%, transparent 72%), linear-gradient(180deg, var(--nyp-bg1, #0d1f1d) 0%, var(--nyp-bg2, #081413) 100%);
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.14), 0 6px 18px rgba(0, 0, 0, 0.28);
      color: var(--nyp-ivory, #ebe6dd); font-size: 12.5px; line-height: 1.5; overflow-x: hidden;
    }
    .dyw-cls.is-dark-veil {
      border-color: rgba(242, 141, 168, 0.44);
      background: radial-gradient(ellipse 75% 42% at 18% 0%, rgba(242, 141, 168, 0.12) 0%, transparent 72%), linear-gradient(180deg, var(--nyp-bg1, #191016) 0%, var(--nyp-bg2, #0e090c) 100%);
    }
    .dyw-cls.is-big-shell { flex: 1 1 auto; min-height: 0; padding: 0; border: none; background: transparent; box-shadow: none; gap: 10px; }

    .dyw-cls-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 4px 6px 7px; border-bottom: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.22)); }
    .dyw-cls-brand { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .dyw-cls-crest { width: 22px; height: 22px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; background: rgba(226, 194, 133, 0.14); border: 1px solid rgba(226, 194, 133, 0.36); flex-shrink: 0; }
    .dyw-cls.is-dark-veil .dyw-cls-crest { background: rgba(242, 141, 168, 0.16); border-color: rgba(242, 141, 168, 0.48); }
    .dyw-cls-title { font-family: "Noto Serif SC", serif; font-size: 15px; font-weight: 700; color: var(--nyp-gold, #f6e3ba); }
    .dyw-cls.is-dark-veil .dyw-cls-title { color: #f6b9cc; }
    .dyw-cls-live-pill { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 700; border: 1px solid rgba(90, 210, 186, 0.48); background: rgba(90, 210, 186, 0.14); color: #7ee8d4; cursor: pointer; }
    .dyw-cls-live-pill.is-off { border-color: rgba(158, 181, 176, 0.34); background: rgba(158, 181, 176, 0.1); color: #a8bdb8; }
    .dyw-cls-live-dot { width: 7px; height: 7px; border-radius: 50%; background: #5AD2BA; }
    .dyw-cls.is-dark-veil .dyw-cls-live-pill:not(.is-off) { border-color: rgba(242, 141, 168, 0.56); background: rgba(242, 141, 168, 0.16); color: #ffc2d4; }
    .dyw-cls.is-dark-veil .dyw-cls-live-dot { background: #f28da8; }

    .dyw-cls-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 6px; width: 100%; }
    .dyw-cls-stat { padding: 5px 8px; border-radius: 7px; border: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.2)); background: rgba(8, 18, 16, 0.65); display: flex; flex-direction: column; gap: 1px; }
    .dyw-cls-stat-lbl { font-size: 11.5px; color: var(--nyp-muted, #9EB5B0); }
    .dyw-cls-stat-val { font-size: 13.5px; font-weight: 700; color: var(--nyp-gold, #f4dfae); font-variant-numeric: tabular-nums; }
    .dyw-cls.is-dark-veil .dyw-cls-stat-val.is-res { color: #f6a4be; }

    .dyw-cls-tabs { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; border-bottom: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.2)); padding-bottom: 4px; }
    .dyw-cls-tab { min-height: 30px; padding: 4px 10px; border-radius: 6px 6px 0 0; border: 1px solid transparent; border-bottom: 2px solid transparent; background: transparent; color: var(--nyp-muted, #b4c4be); font-size: 12px; font-weight: 600; cursor: pointer; transition: color .16s ease, background .16s ease, border-color .16s ease; }
    .dyw-cls-tab.is-active { color: var(--nyp-gold, #f8e5bd); background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.14)); border-bottom-color: var(--nyp-gold, #e6c17a); }
    .dyw-cls.is-dark-veil .dyw-cls-tab.is-active { color: #ffc5d6; border-bottom-color: #f28da8; }

    .dyw-cls-roombar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.2)); background: rgba(10, 22, 20, 0.72); }
    .dyw-cls-inp, .dyw-cls-sel { width: 100%; min-height: 34px; padding: 5px 9px; border-radius: 7px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32)); background: var(--nyp-card, rgba(7, 16, 15, 0.92)); color: var(--nyp-ivory, #f2eadb); font-size: 12.5px; outline: none; user-select: text; -webkit-user-select: text; }
    .dyw-cls-roombar .dyw-cls-inp { flex: 1 1 160px; min-height: 30px; font-size: 12px; }

    .dyw-cls-feed { display: flex; flex-direction: column; gap: 7px; width: 100%; max-height: 260px; overflow-y: auto; overflow-x: hidden; padding: 4px 3px; scrollbar-width: thin; scrollbar-color: rgba(226, 194, 133, 0.34) transparent; }
    .dyw-cls.is-big-shell .dyw-cls-feed { flex: 1 1 auto; max-height: none; min-height: 0; }
    .dyw-cls-dm { padding: 6px 9px; border-radius: 8px; border: 1px solid rgba(226, 194, 133, 0.22); background: rgba(13, 29, 27, 0.84); font-size: 12px; line-height: 1.48; word-break: break-word; }
    .dyw-cls-dm.is-gold { border-color: rgba(226, 194, 133, 0.62); background: linear-gradient(135deg, rgba(226, 194, 133, 0.16), rgba(18, 32, 28, 0.92)); }
    .dyw-cls-dm.is-rose { border-color: rgba(242, 141, 168, 0.56); background: linear-gradient(135deg, rgba(242, 141, 168, 0.16), rgba(26, 14, 20, 0.92)); }
    .dyw-cls-dm.is-sys { text-align: center; border-style: dashed; color: var(--nyp-muted, #bfd4ce); background: rgba(226, 194, 133, 0.06); }
    .dyw-cls-badge { display: inline-flex; align-items: center; padding: 0 5px; margin-right: 5px; border-radius: 4px; font-size: 11.5px; font-weight: 700; border: 1px solid rgba(90, 210, 186, 0.42); background: rgba(90, 210, 186, 0.14); color: #8ff0dd; }
    .dyw-cls-dm.is-gold .dyw-cls-badge { border-color: rgba(226, 194, 133, 0.6); background: rgba(226, 194, 133, 0.18); color: #f6e2b2; }
    .dyw-cls-dm.is-rose .dyw-cls-badge { border-color: rgba(242, 141, 168, 0.6); background: rgba(242, 141, 168, 0.18); color: #ffc6d7; }

    .dyw-cls-gift-card { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 9px; border: 1px solid rgba(239, 191, 112, 0.72); background: linear-gradient(135deg, rgba(132, 34, 24, 0.78) 0%, rgba(72, 16, 14, 0.9) 100%); box-shadow: inset 0 1px 0 rgba(255, 224, 172, 0.22); }
    .dyw-cls-gift-title { font-size: 13px; font-weight: 700; color: #fde8b4; }
    .dyw-cls-gift-sub { font-size: 11.5px; color: #f6d1ba; }

    .dyw-cls-subview { display: flex; flex-direction: column; gap: 8px; width: 100%; max-height: 360px; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: rgba(226, 194, 133, 0.34) transparent; }
    .dyw-cls.is-big-shell .dyw-cls-subview { flex: 1 1 auto; max-height: none; min-height: 0; }
    .dyw-cls-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; width: 100%; }
    .dyw-cls.is-mobile-mode .dyw-cls-grid { grid-template-columns: minmax(0, 1fr); }
    .dyw-cls.is-big-shell .dyw-cls-grid { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
    .dyw-cls-form-row { display: grid; grid-template-columns: minmax(0, 1fr) 86px; gap: 6px; align-items: center; }
    .dyw-cls-card { padding: 9px 10px; border-radius: 9px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.24)); background: var(--nyp-card, rgba(13, 29, 27, 0.86)); display: flex; flex-direction: column; gap: 6px; }
    .dyw-cls-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
    .dyw-cls-card-title { font-size: 13px; font-weight: 700; color: var(--nyp-gold, #f4e2bc); }
    .dyw-cls-muted { font-size: 11.5px; color: var(--nyp-muted, #a6bcb5); word-break: break-word; }

    .dyw-cls-btn-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: auto; }
    .dyw-cls-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 32px; padding: 4px 10px; border-radius: 7px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.36)); background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.14)); color: var(--nyp-gold, #f6e6c2); font-size: 12px; font-weight: 600; cursor: pointer; transition: border-color .16s ease, filter .16s ease, background .16s ease; }
    .dyw-cls-btn:hover:not(:disabled) { border-color: var(--nyp-gold, #E2C285); filter: brightness(1.08); }
    .dyw-cls-btn.is-jade { border-color: rgba(90, 210, 186, 0.48); background: rgba(90, 210, 186, 0.14); color: #bdf6ea; }
    .dyw-cls-btn.is-gold { border-color: #f4dfae; background: linear-gradient(180deg, #ebd094 0%, #c6984d 100%); color: #21160b; }
    .dyw-cls-btn.is-rose { border-color: rgba(242, 141, 168, 0.56); background: rgba(242, 141, 168, 0.18); color: #ffd4e1; }
    .dyw-cls-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .is-mobile-mode .dyw-cls-btn, .is-mobile-mode .dyw-cls-tab, .is-tablet-mode .dyw-cls-btn, .is-tablet-mode .dyw-cls-tab { min-height: 36px; }

    .dyw-cls-composer { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; width: 100%; }
    .dyw-cls-composer .dyw-cls-inp { flex: 1 1 140px; min-height: 36px; border-radius: 18px; }
    .dyw-cls-stones { display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); gap: 5px; width: 100%; }
    .dyw-cls-stone-pill { padding: 5px 7px; border-radius: 6px; border: 1px solid rgba(226, 194, 133, 0.22); background: rgba(8, 18, 16, 0.72); display: flex; flex-direction: column; }
    .dyw-cls-stone-num { font-size: 13px; font-weight: 700; color: var(--nyp-gold, #f4dfae); font-variant-numeric: tabular-nums; }

    .dyw-cls-big-layout { display: grid; gap: 10px; width: 100%; flex: 1 1 auto; min-height: 0; }
    .is-desktop-mode .dyw-cls-big-layout { grid-template-columns: 230px minmax(0, 1fr); overflow: hidden; }
    .is-mobile-mode .dyw-cls-big-layout { grid-template-columns: minmax(0, 1fr); overflow-y: auto; }
    .dyw-cls-big-col { display: flex; flex-direction: column; gap: 8px; min-height: 0; border-radius: 9px; border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22)); background: var(--nyp-card, rgba(11, 25, 23, 0.9)); padding: 10px; overflow-y: auto; }
  `,

  getBadge(bridge) {
    const st = bridge.getWidgetState() || {};
    const pending = bridge.getPendingActions();
    if (pending.length > 0) return String(pending.length);
    const gifts = Number(st?.giftPoints || 0);
    return gifts >= 50 ? '礼' : null;
  },

  mount(rootEl, initialBridge, initialCtx) {
    let bridge = initialBridge;
    let liveCtx = initialCtx || {};
    let bigScreenOpen = false;
    let bigScreenBodyEl = null;
    let actionBusy = false;
    let draftInput = '';

    const SVG_MIRROR_CREST = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true"><circle cx="12" cy="11" r="7" stroke="#E2C285" stroke-width="1.5" fill="rgba(90,210,186,0.12)"/><path d="M8 11 Q12 7.5 16 11 Q12 14.5 8 11 Z" stroke="#5AD2BA" stroke-width="1.3"/><circle cx="12" cy="11" r="1.6" fill="#F6E3BA"/><path d="M9 19.5 H15" stroke="#E2C285" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    const SVG_DARK_LOTUS = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true"><path d="M12 4 C14.5 8 14.5 13 12 17 C9.5 13 9.5 8 12 4 Z" stroke="#F28DA8" stroke-width="1.5" fill="rgba(242,141,168,0.22)"/><path d="M12 17 C7.5 16 5 12 5.5 8.5 C8.5 9.5 10.5 12.5 12 17 Z" stroke="#F28DA8" stroke-width="1.4"/><path d="M12 17 C16.5 16 19 12 18.5 8.5 C15.5 9.5 13.5 12.5 12 17 Z" stroke="#F28DA8" stroke-width="1.4"/></svg>`;
    const SVG_GIFT_BOX = `<svg viewBox="0 0 40 40" width="34" height="34" fill="none" aria-hidden="true"><rect x="7" y="15" width="26" height="18" rx="3" stroke="#FCE2A6" stroke-width="1.6" fill="rgba(226,194,133,0.16)"/><rect x="5" y="11" width="30" height="5" rx="2" fill="#D49A42" stroke="#FCE2A6" stroke-width="1.3"/><path d="M20 11 V33 M14 11 C12 7 17 5 20 11 C23 5 28 7 26 11" stroke="#FCE2A6" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    const SVG_SEND = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 3 L10 14 M21 3 L14 21 L10 14 L3 10 Z"/></svg>`;

    const esc = (raw) =>
      String(raw ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const getModeFlags = () => {
      const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
      const darkAllowed = liveCtx?.enableDarkLivestream !== false;
      const hasDark = darkAllowed && (isFortuneActiveOnStat(stat, ['双修直播']) || Boolean(liveCtx?.crossRealmFortuneLink));
      const hasNormal = !hasDark || isFortuneActiveOnStat(stat, ['直播修仙']) || !isFortuneActiveOnStat(stat, ['双修直播']);
      return { stat, hasNormal, hasDark };
    };

    const ensureState = () => {
      const st = bridge.getWidgetState() || {};
      const { hasNormal, hasDark } = getModeFlags();
      if (st.initialized) {
        const mode = st.streamMode === 'dark' && hasDark ? 'dark' : !hasNormal && hasDark ? 'dark' : 'normal';
        return mode !== st.streamMode ? bridge.setWidgetState({ ...st, streamMode: mode }) : st;
      }
      const realHost = isRealSillyTavernHost();
      const anchor = resolveLiveChatAndFloor(null, st);
      const initMode = !hasNormal && hasDark ? 'dark' : 'normal';
      const seeded = realHost
        ? {
            initialized: true,
            activeTab: 'live',
            streamMode: initMode,
            isLive: true,
            roomTitle: initMode === 'dark' ? '合欢暗幕 · 洞府隐秘直击' : '玄天水镜 · 诸天修仙现场',
            hotTopic: '初入天幕',
            viewers: 320,
            popularity: 1200,
            giftPoints: 0,
            resonance: 0,
            feed: [
              { id: 'cls_sys_real', type: 'system', text: '✦ 万界天幕水镜已连通诸天看客，开播或互动后即可招徕仙神弹幕与打赏。' },
            ],
            logs: [],
            floorSnapshots: {},
            ingestedMainSwipes: {},
            lastKnownChatId: anchor.chatId,
            lastKnownFloor: anchor.floorNum,
          }
        : {
            initialized: true,
            activeTab: 'live',
            streamMode: initMode,
            isLive: true,
            roomTitle: initMode === 'dark' ? '合欢暗幕 · 洞府双修共鸣' : '玄天水镜 · 秘境试炼直播中',
            hotTopic: '剑修破境',
            viewers: 1840,
            popularity: 5600,
            giftPoints: 240,
            resonance: 50,
            feed: [
              { id: 'cls_dm_1', type: 'danmaku', viewer: '青云散人', badge: '金丹老铁', text: '前排占座！主播这波身法有点东西啊！', tone: 'normal' },
              { id: 'cls_dm_2', type: 'danmaku', viewer: '九霄剑痴', badge: '榜一大哥', text: '打赏 120 星辉，赶紧让对面反派见识下什么叫越阶暴打！', tone: 'gold' },
              { id: 'cls_gift_1', type: 'gift', viewer: '瑶池仙子', giftName: '天降仙桃雨', starlight: 120 },
            ],
            logs: [{ id: 'cls_log_0', time: '方才', text: '水镜开播初聚千余仙神看客，收到瑶池仙子打赏 120 星辉。' }],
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
        if (logText) nextLogs.unshift({ id: `l_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, time: '记账', text: logText });
        return {
          ...prev,
          floorSnapshots: nextSnaps,
          logs: nextLogs.slice(0, 24),
          lastKnownChatId: anchor.chatId,
          lastKnownFloor: anchor.floorNum,
        };
      });
    };

    const isolateFormControls = (scopeEl) => {
      if (!scopeEl) return;
      scopeEl.querySelectorAll('input, select, textarea').forEach((ctrl) => {
        if (ctrl._dywClsIso) return;
        ctrl._dywClsIso = true;
        ['keydown', 'keyup', 'keypress'].forEach((evtName) => {
          ctrl.addEventListener(evtName, (ev) => {
            if (ev.key !== 'Escape') ev.stopPropagation();
          });
        });
      });
    };

    const dispatchStreamAction = async (record) => {
      const mode = typeof bridge.getOutputMode === 'function' ? bridge.getOutputMode() : 'main-chat';
      const immediate = mode === 'extra-api';
      return await bridge.enqueueAction(record, { immediate });
    };

    const clampIntQty = (raw, owned) => {
      const n = Number(raw);
      return Number.isFinite(n) ? Math.max(1, Math.min(owned, Math.floor(n))) : 1;
    };

    const makeUid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const collectSellOpts = (stat) => {
      const artifacts = getSectionObj(stat, '器物', false) || {};
      const bag = getSectionObj(stat, '储物袋', false) || {};
      const list = [];
      for (const k of Object.keys(artifacts).filter((x) => !x.startsWith('$'))) {
        list.push({ category: '器物', name: k, owned: 1, info: unwrapMvuVal(artifacts[k]) || {} });
      }
      for (const k of Object.keys(bag).filter((x) => !x.startsWith('$') && !isStoneKey(x) && readBagQty(stat, x) > 0)) {
        list.push({ category: '储物袋', name: k, owned: readBagQty(stat, k), info: unwrapMvuVal(bag[k]) || {} });
      }
      return list;
    };

    const GIFT_EXCHANGES = [
      { id: 'gift_stone_low', label: '下品灵石 ×50', cost: 50, kind: 'bag', itemKey: '下品灵石', qty: 50, desc: '水镜星辉凝聚的纯净下品灵石。' },
      { id: 'gift_stone_mid', label: '中品灵石 ×10', cost: 180, kind: 'bag', itemKey: '中品灵石', qty: 10, desc: '万界仙神打赏凝聚的中品灵石。' },
      { id: 'gift_stone_high', label: '上品灵石 ×2', cost: 450, kind: 'bag', itemKey: '上品灵石', qty: 2, desc: '高阶大佬打赏折算的上品灵石。' },
      { id: 'gift_dew', label: '天幕聚灵露 ×1', cost: 120, kind: 'bag', itemKey: '天幕聚灵露', qty: 1, desc: '打赏星辉所化灵露，服用可助吐纳回灵。' },
      { id: 'gift_talisman', label: '天幕护身符 ×1', cost: 160, kind: 'bag', itemKey: '天幕护身符', qty: 1, desc: '汇聚众生香火的战略保命灵符（入底牌位），危急可挡致命一击。' },
    ];

    const handleWithdrawGift = async (spec) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        if (Number(st.giftPoints || 0) < spec.cost) {
          bridge.notify('warning', `打赏星辉不足 ${spec.cost}`);
          return;
        }
        const res = await mutateStatCompat(bridge, (draft) => {
          const cur = readBagQty(draft, spec.itemKey);
          writeBagQty(draft, spec.itemKey, cur + spec.qty, readBagDesc(draft, spec.itemKey) || spec.desc);
        });
        if (!res?.ok) return;

        bridge.setWidgetState((prev) => ({
          ...prev,
          giftPoints: Math.max(0, Number(prev?.giftPoints || 0) - spec.cost),
        }));
        recordRollback(
          { bagDeltas: { [spec.itemKey]: -spec.qty }, starlightDelta: spec.cost },
          `消耗 ${spec.cost} 星辉提现「${spec.itemKey}」×${spec.qty}`,
          res.anchor
        );
        bridge.notify('success', `已将打赏折现为「${spec.itemKey}」×${spec.qty}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleDarkResonanceFeedback = async () => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        if (Number(st.resonance || 0) < 40) {
          bridge.notify('warning', '欲念共鸣值不足 40，可先开播合欢暗幕积攒共鸣');
          return;
        }
        let cultDelta = 0;
        let manaDelta = 0;
        const res = await mutateStatCompat(bridge, (draft) => {
          const hero = getHeroObj(draft, true);
          const curCult = Number(unwrapMvuVal(hero.修为) ?? 0);
          const curMana = Number(unwrapMvuVal(hero.灵力) ?? 0);
          const nextCult = Math.min(100, curCult + 8);
          const nextMana = Math.min(100, curMana + 15);
          cultDelta = nextCult - curCult;
          manaDelta = nextMana - curMana;
          setMvuPreservingTuple(hero, '修为', nextCult);
          setMvuPreservingTuple(hero, '灵力', nextMana);
        });
        if (!res?.ok) return;

        const msgId = `cls_dark_${Date.now()}`;
        bridge.setWidgetState((prev) => ({
          ...prev,
          resonance: Math.max(0, Number(prev?.resonance || 0) - 40),
          feed: [...(prev?.feed || []), { id: msgId, type: 'system', text: '🌹 合欢暗幕阴阳交泰反哺：消耗 40 共鸣，修为 +8 / 灵力 +15！' }].slice(-40),
        }));
        recordRollback(
          { vitalDeltas: { 修为: -cultDelta, 灵力: -manaDelta }, resonanceDelta: 40, removeMsgIds: [msgId] },
          `合欢暗幕共鸣反哺：修为+${cultDelta}、灵力+${manaDelta}`,
          res.anchor
        );
        await dispatchStreamAction({
          kind: 'dark-resonance',
          text: '主播在「双修直播」合欢暗幕消耗 40 欲念共鸣触发阴阳反哺，修为灵力节节攀升，请暗幕看客热烈起哄打赏',
        });
        bridge.notify('success', `阴阳共鸣反哺成功！修为 +${cultDelta}、灵力 +${manaDelta}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleSellInShop = async ({ category, name, qty, blurb }) => {
      if (actionBusy) return;
      actionBusy = true;
      try {
        const st = ensureState();
        const stat = (typeof bridge.getStatData === 'function' ? bridge.getStatData() : {}) || {};
        const artifacts = getSectionObj(stat, '器物', false) || {};
        const bag = getSectionObj(stat, '储物袋', false) || {};
        let cleanQty = 1;
        let info = {};
        if (category === '器物') {
          if (!(name in artifacts)) {
            bridge.notify('warning', `未找到器物「${name}」`);
            return;
          }
          info = clonePlain(artifacts[name]);
        } else {
          const owned = readBagQty(stat, name);
          cleanQty = clampIntQty(qty, owned);
          if (owned < cleanQty) {
            bridge.notify('warning', `「${name}」数量不足`);
            return;
          }
          info = unwrapMvuVal(bag[name]) || {};
        }

        const sale = estimateShopSale(category, name, info, st.popularity, cleanQty);
        const res = await mutateStatCompat(bridge, (draft) => {
          if (category === '器物') {
            const arts = getSectionObj(draft, '器物', false);
            if (arts) delete arts[name];
          } else {
            writeBagQty(draft, name, readBagQty(draft, name) - cleanQty, readBagDesc(draft, name));
          }
          writeBagQty(draft, sale.stoneKey, readBagQty(draft, sale.stoneKey) + sale.qty, `${sale.stoneKey}（直播带货货款）`);
        });
        if (!res?.ok) return;

        const msgId = makeUid('cls_sale');
        const label = category === '器物' ? `器物「${name}」` : `「${name}」×${cleanQty}`;
        bridge.setWidgetState((prev) => ({
          ...prev,
          popularity: Number(prev?.popularity || 0) + 180,
          feed: [
            ...(prev?.feed || []),
            { id: msgId, type: 'danmaku', viewer: '万宝阁二掌柜', badge: '下单秒抢', text: `抢到${label}！实付 ${sale.qty} ${sale.stoneKey}，主播再上点硬货！`, tone: 'gold' },
          ].slice(-40),
        }));
        recordRollback(
          {
            bagDeltas: { [sale.stoneKey]: -sale.qty, ...(category === '器物' ? {} : { [name]: cleanQty }) },
            restoreArtifacts: category === '器物' ? { [name]: info } : {},
            popularityDelta: -180,
            removeMsgIds: [msgId],
          },
          `直播带货售出${label}，入账 ${sale.qty} ${sale.stoneKey}`,
          res.anchor
        );
        await dispatchStreamAction({
          kind: 'stream-sell',
          itemName: name,
          sale: `${sale.qty} ${sale.stoneKey}`,
          text: `主播在水镜直播间以「${blurb || '诸天限时秒杀'}」话术带货售出${label}，引发弹幕疯抢入账 ${sale.qty} ${sale.stoneKey}`,
        });
        bridge.notify('success', `带货秒空！售出${label}，入账 ${sale.qty} ${sale.stoneKey}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleHostSpeak = async (rawText) => {
      const text = String(rawText || '').trim();
      if (!text) return;
      draftInput = '';
      const st = ensureState();
      const msgId = `cls_host_${Date.now()}`;
      bridge.setWidgetState((prev) => ({
        ...prev,
        feed: [...(prev?.feed || []), { id: msgId, type: 'danmaku', viewer: '主播本人', badge: st.streamMode === 'dark' ? '暗幕之主' : '水镜主播', text, tone: st.streamMode === 'dark' ? 'rose' : 'gold' }].slice(-40),
      }));
      recordRollback({ removeMsgIds: [msgId] }, `主播发言：${text.slice(0, 24)}`);
      await dispatchStreamAction({
        kind: 'stream-speak',
        mode: st.streamMode,
        text: `主播在「${st.streamMode === 'dark' ? '双修暗幕' : '玄天水镜'}」对诸天看客发话：「${text}」，请生成看客弹幕、热词与打赏反响`,
      });
      refreshViews();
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
        if (Number(st.giftPoints || 0) < 100) {
          bridge.notify('warning', '打赏星辉不足 100，无法发起跨界灵汇');
          return;
        }
        const peerId = target === 'pawn' ? 'myriad-auction-pawn' : 'xiuzhen-chat-group';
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
                  text: '✦ 诸天跨界灵汇：自「万界天幕直播间」转入 100 星辉，折算入账 +9 群积分！',
                },
              ].slice(-60),
            };
          }
          return {
            ...base,
            pawnTickets: Math.max(0, Number(base.pawnTickets || 0) + 90),
            logs: [
              { id: `xchg_${Date.now()}`, time: '灵汇', text: '自「万界天幕直播间」转入 100 星辉，折算 +90 万界当票' },
              ...(Array.isArray(base.logs) ? base.logs : []),
            ].slice(0, 30),
          };
        });
        if (!peerRes) {
          bridge.notify('warning', '当前未开启「诸天跨界气运互通」或目标模块暂不可达');
          return;
        }
        bridge.setWidgetState((prev) => ({
          ...prev,
          giftPoints: Math.max(0, Number(prev?.giftPoints || 0) - 100),
        }));
        const gainText = peerId === 'xiuzhen-chat-group' ? '+9 群积分（诸天聊天群）' : '+90 万界当票（万界当铺）';
        const peerGain = peerId === 'xiuzhen-chat-group' ? 9 : 90;
        const peerField = peerId === 'xiuzhen-chat-group' ? 'points' : 'pawnTickets';
        recordRollback(
          { starlightDelta: 100, peerDeltas: [{ widgetId: peerId, field: peerField, delta: -peerGain }] },
          `跨界灵汇：消耗 100 星辉兑换 ${gainText}`
        );
        bridge.notify('success', `跨界灵汇成功！已汇入 ${gainText}`);
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const handleInviteChatGroup = async () => {
      if (actionBusy || !canCrossRealmPeer()) return;
      actionBusy = true;
      try {
        const peerRes = bridge.setPeerWidgetState('xiuzhen-chat-group', (peerPrev) => {
          const base = peerPrev && typeof peerPrev === 'object' ? { ...peerPrev } : {};
          return {
            ...base,
            initialized: true,
            messages: [
              ...(Array.isArray(base.messages) ? base.messages : []),
              {
                id: `inv_live_${Date.now()}`,
                type: 'system',
                text: '📺 主播发出「万界天幕直播间」观礼邀约：诸位群友快来水镜围观捧场/刷打赏！',
              },
            ].slice(-60),
          };
        });
        if (!peerRes) return;
        const msgId = `cls_inv_${Date.now()}`;
        bridge.setWidgetState((prev) => ({
          ...prev,
          viewers: Number(prev?.viewers || 0) + 300,
          popularity: Number(prev?.popularity || 0) + 450,
          feed: [
            ...(prev?.feed || []),
            { id: msgId, type: 'system', text: '💬 已向「诸天聊天群」发出观礼邀约，在线看客 +300！' },
          ].slice(-40),
        }));
        recordRollback({ viewerDelta: -300, popularityDelta: -450, removeMsgIds: [msgId] }, '向诸天聊天群发出天幕直播观礼邀约');
        await dispatchStreamAction({
          kind: 'invite-chat-group',
          text: '主播在「万界天幕直播间」向「诸天聊天群」群友发出围观邀约，请韩天尊/炎帝/叶天帝等群友刷弹幕整活或打赏星辉！',
        });
        bridge.notify('success', '已邀约诸天群友前来水镜围观捧场！');
        refreshViews();
      } finally {
        actionBusy = false;
      }
    };

    const renderViewBody = (targetEl, isBig) => {
      const st = ensureState();
      const { stat, hasNormal, hasDark } = getModeFlags();
      const isDark = st.streamMode === 'dark' && hasDark;
      const hostWrap = rootEl.closest?.('.nyp-wrap');
      const isMob = Boolean(liveCtx?.isMobileMode ?? hostWrap?.classList?.contains('is-mobile-mode'));
      const isTab = !isMob && Boolean(hostWrap?.classList?.contains('is-tablet-mode') || bigScreenBodyEl?.closest?.('.nyp-widget-submodal-mask')?.classList?.contains('is-tablet-mode'));
      const bag = getSectionObj(stat, '储物袋', false) || {};
      const artifacts = getSectionObj(stat, '器物', false) || {};

      const renderMainTab = () => {
        if (st.activeTab === 'gifts') {
          return `
            <div class="dyw-cls-subview">
              <div class="dyw-cls-card">
                <div class="dyw-cls-card-head">
                  <span class="dyw-cls-card-title">星辉打赏转化炉</span>
                  <span class="dyw-cls-badge">可用星辉：${Number(st.giftPoints || 0)}</span>
                </div>
                <div class="dyw-cls-stones">
                  ${STONE_KEYS.map((sk) => `<div class="dyw-cls-stone-pill"><span class="dyw-cls-muted">${esc(sk.replace('灵石', '').replace('仙灵', '仙'))}石</span><span class="dyw-cls-stone-num">${readBagQty(stat, sk)}</span></div>`).join('')}
                </div>
              </div>
              <div class="dyw-cls-grid">
                ${GIFT_EXCHANGES.map((g) => `<div class="dyw-cls-card"><div class="dyw-cls-card-head"><span class="dyw-cls-card-title">${esc(g.label)}</span><span class="dyw-cls-badge">${g.cost} 星辉</span></div><div class="dyw-cls-muted">${esc(g.desc)}</div><div class="dyw-cls-btn-row"><button type="button" class="dyw-cls-btn is-gold" data-gift-id="${esc(g.id)}" ${Number(st.giftPoints || 0) >= g.cost ? '' : 'disabled'}>提现入袋</button></div></div>`).join('')}
                ${hasDark ? `<div class="dyw-cls-card"><div class="dyw-cls-card-head"><span class="dyw-cls-card-title">🌹 阴阳共鸣反哺</span><span class="dyw-cls-badge">40 共鸣</span></div><div class="dyw-cls-muted">把合欢暗幕积攒的欲念共鸣化为精纯修为(+8)与灵力(+15)，直接同步主角气海。</div><div class="dyw-cls-btn-row"><button type="button" class="dyw-cls-btn is-rose" data-act="dark-feedback" ${Number(st.resonance || 0) >= 40 ? '' : 'disabled'}>反哺修为灵力</button></div></div>` : ''}
                ${canCrossRealmPeer() ? `<div class="dyw-cls-card"><div class="dyw-cls-card-head"><span class="dyw-cls-card-title">✧ 诸天跨界灵汇</span><span class="dyw-cls-badge">10% 跨界损耗</span></div><div class="dyw-cls-muted">将打赏星辉跨界兑换为诸天群积分或万界当票，实时同步至对应模块。</div><div class="dyw-cls-btn-row"><button type="button" class="dyw-cls-btn is-jade" data-xchg-peer="chat" ${Number(st.giftPoints || 0) >= 100 ? '' : 'disabled'}>100 星辉 → 9 群积分</button><button type="button" class="dyw-cls-btn is-jade" data-xchg-peer="pawn" ${Number(st.giftPoints || 0) >= 100 ? '' : 'disabled'}>100 星辉 → 90 当票</button></div></div>` : ''}
              </div>
            </div>`;
        }

        if (st.activeTab === 'shop') {
          const sellOpts = collectSellOpts(stat);
          const first = sellOpts[0];
          const est = first ? estimateShopSale(first.category, first.name, first.info, st.popularity, 1) : null;
          return `
            <div class="dyw-cls-subview">
              <div class="dyw-cls-card">
                <div class="dyw-cls-card-head"><span class="dyw-cls-card-title">诸天水镜带货橱窗</span><span class="dyw-cls-badge">人气倍率 ×${est ? est.mult.toFixed(2) : '1.00'}</span></div>
                <div class="dyw-cls-muted">人气越高溢价越高！挑出储物袋余物或闲置法宝上架秒杀，直接结算真实灵石。</div>
                <div class="dyw-cls-form-row">
                  <select class="dyw-cls-sel" data-shop-sel="1">
                    ${sellOpts.length ? sellOpts.map((c, idx) => `<option value="${idx}">[${esc(c.category)}] ${esc(c.name)}（持有 ${c.owned}）</option>`).join('') : '<option value="-1">暂无可上架资产</option>'}
                  </select>
                  <input type="number" min="1" value="1" class="dyw-cls-inp" data-shop-qty="1" ${!first || first.category === '器物' ? 'disabled' : ''} />
                </div>
                <input type="text" class="dyw-cls-inp" data-shop-blurb="1" value="三二一上链接！错过了这村可没这洞天了！" />
                <div class="dyw-cls-muted" data-shop-preview="1">${est ? `预计成交价：${est.qty} ${est.stoneKey}` : '请先准备可带货物品'}</div>
                <div class="dyw-cls-btn-row"><button type="button" class="dyw-cls-btn is-gold" data-act="sell-shop" ${sellOpts.length ? '' : 'disabled'}>🔥 开播带货成交</button></div>
              </div>
            </div>`;
        }

        if (st.activeTab === 'ledger') {
          const logs = Array.isArray(st.logs) ? st.logs : [];
          return `
            <div class="dyw-cls-subview">
              <div class="dyw-cls-card"><div class="dyw-cls-card-title">天幕水镜账本</div><div class="dyw-cls-muted">已记楼层快照：${Object.keys(st.floorSnapshots || {}).length} 层 · 历史记录 ${logs.length} 条</div></div>
              ${logs.length ? logs.map((l) => `<div class="dyw-cls-card"><div class="dyw-cls-muted">${esc(l.time)}</div><div>${esc(l.text)}</div></div>`).join('') : '<div class="dyw-cls-card"><div class="dyw-cls-muted">暂无天幕流水记录。</div></div>'}
            </div>`;
        }

        // 'live' tab
        const feed = Array.isArray(st.feed) ? st.feed : [];
        return `
          <div class="dyw-cls-roombar">
            <input type="text" class="dyw-cls-inp" data-room-title="1" value="${esc(st.roomTitle || '')}" aria-label="直播间标题" />
            <span class="dyw-cls-badge"># ${esc(st.hotTopic || '直播中')}</span>
          </div>
          <div class="dyw-cls-feed" data-live-feed="1">
            ${feed.map((m) => {
              if (m.type === 'system') return `<div class="dyw-cls-dm is-sys">${esc(m.text)}</div>`;
              if (m.type === 'gift') return `<div class="dyw-cls-gift-card">${SVG_GIFT_BOX}<div><div class="dyw-cls-gift-title">${esc(m.viewer)} 投喂「${esc(m.giftName)}」</div><div class="dyw-cls-gift-sub">收获 +${Number(m.starlight || 0)} 星辉${m.bonusItem ? ` · 附赠「${esc(m.bonusItem)}」` : ''}</div></div></div>`;
              return `<div class="dyw-cls-dm ${m.tone === 'gold' ? 'is-gold' : m.tone === 'rose' ? 'is-rose' : ''}"><span class="dyw-cls-badge">${esc(m.badge || '仙友')}</span><strong>${esc(m.viewer)}：</strong><span>${esc(m.text)}</span></div>`;
            }).join('')}
          </div>
          <div class="dyw-cls-btn-row">
            <button type="button" class="dyw-cls-btn is-jade" data-act="poll">📢 弹幕求救投票</button>
            <button type="button" class="dyw-cls-btn" data-act="hype">✨ 展示奇景冲榜</button>
            ${hasDark ? `<button type="button" class="dyw-cls-btn is-rose" data-act="dark-pulse">🌹 暗幕欲念共鸣</button>` : ''}
            ${canCrossRealmPeer() ? `<button type="button" class="dyw-cls-btn is-gold" data-act="invite-chat">💬 群内邀约大佬围观</button>` : ''}
          </div>
          <div class="dyw-cls-composer">
            <input type="text" class="dyw-cls-inp" data-live-input="1" value="${esc(draftInput)}" placeholder="对诸天看客或暗幕观众说点什么..." />
            <button type="button" class="dyw-cls-btn is-gold" data-act="speak">${SVG_SEND}<span>播报</span></button>
          </div>`;
      };

      const statsHtml = `
        <div class="dyw-cls-stats">
          <div class="dyw-cls-stat"><span class="dyw-cls-stat-lbl">在线仙神</span><span class="dyw-cls-stat-val">${Number(st.viewers || 0)}</span></div>
          <div class="dyw-cls-stat"><span class="dyw-cls-stat-lbl">人气热力</span><span class="dyw-cls-stat-val">${Number(st.popularity || 0)}</span></div>
          <div class="dyw-cls-stat"><span class="dyw-cls-stat-lbl">打赏星辉</span><span class="dyw-cls-stat-val">${Number(st.giftPoints || 0)}</span></div>
          ${hasDark ? `<div class="dyw-cls-stat"><span class="dyw-cls-stat-lbl">欲念共鸣</span><span class="dyw-cls-stat-val is-res">${Number(st.resonance || 0)}</span></div>` : ''}
        </div>`;

      const tabsHtml = `
        <div class="dyw-cls-tabs" role="tablist">
          ${[
            ['live', '实时天幕'],
            ['gifts', '打赏转化'],
            ['shop', '直播带货'],
            ['ledger', '天幕账本'],
          ].map(([id, lbl]) => `<button type="button" class="dyw-cls-tab ${st.activeTab === id ? 'is-active' : ''}" data-tab="${id}">${lbl}</button>`).join('')}
        </div>`;

      const headerHtml = `
        <div class="dyw-cls-head">
          <div class="dyw-cls-brand">
            <span class="dyw-cls-crest" aria-hidden="true">${isDark ? SVG_DARK_LOTUS : SVG_MIRROR_CREST}</span>
            <span class="dyw-cls-title">${isDark ? '合欢暗幕直播间' : '万界天幕直播间'}</span>
            <button type="button" class="dyw-cls-live-pill ${st.isLive ? '' : 'is-off'}" data-act="toggle-live"><span class="dyw-cls-live-dot"></span><span>${st.isLive ? '直播中' : '已下播'}</span></button>
          </div>
          <div class="dyw-cls-btn-row">
            ${hasNormal && hasDark ? `<button type="button" class="dyw-cls-btn ${isDark ? 'is-rose' : 'is-jade'}" data-act="switch-mode">${isDark ? '切玄天水镜' : '切合欢暗幕'}</button>` : ''}
            ${!isBig && !isMob ? `<button type="button" class="dyw-cls-btn is-jade" data-act="open-big">⤢ 大屏</button>` : ''}
          </div>
        </div>`;

      const modeCls = `${isMob ? 'is-mobile-mode' : 'is-desktop-mode'}${isTab ? ' is-tablet-mode' : ''}${isDark ? ' is-dark-veil' : ''}`;
      if (isBig) {
        targetEl.innerHTML = `
          <div class="dyw-cls is-big-shell ${modeCls}">
            <div class="dyw-cls-big-layout">
              <div class="dyw-cls-big-col">
                ${headerHtml}
                ${statsHtml}
                <div class="dyw-cls-muted">房间标题与频道状态随水镜实时同步，大屏下带货与打赏转化自动多栏铺开。</div>
              </div>
              <div class="dyw-cls-big-col">
                ${tabsHtml}
                ${renderMainTab()}
              </div>
            </div>
          </div>`;
      } else {
        targetEl.innerHTML = `<div class="dyw-cls ${modeCls}">${headerHtml}${statsHtml}${tabsHtml}${renderMainTab()}</div>`;
      }

      bindEvents(targetEl, collectSellOpts(stat));
    };

    const bindEvents = (scopeEl, sellOpts) => {
      isolateFormControls(scopeEl);
      scopeEl.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          bridge.setWidgetState((prev) => ({ ...prev, activeTab: btn.getAttribute('data-tab') || 'live' }));
          refreshViews();
        });
      });
      scopeEl.querySelector('[data-act="toggle-live"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => ({ ...prev, isLive: !prev?.isLive }));
        refreshViews();
      });
      scopeEl.querySelector('[data-act="switch-mode"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => ({ ...prev, streamMode: prev?.streamMode === 'dark' ? 'normal' : 'dark' }));
        refreshViews();
      });
      scopeEl.querySelector('[data-act="open-big"]')?.addEventListener('click', () => openBigModal());
      scopeEl.querySelector('[data-room-title="1"]')?.addEventListener('change', (ev) => {
        bridge.setWidgetState((prev) => ({ ...prev, roomTitle: ev.target.value }));
      });
      scopeEl.querySelectorAll('[data-gift-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const spec = GIFT_EXCHANGES.find((g) => g.id === btn.getAttribute('data-gift-id'));
          if (spec) void handleWithdrawGift(spec);
        });
      });
      scopeEl.querySelectorAll('[data-xchg-peer]').forEach((btn) => {
        btn.addEventListener('click', () => void handleCrossExchange(btn.getAttribute('data-xchg-peer')));
      });
      scopeEl.querySelector('[data-act="invite-chat"]')?.addEventListener('click', () => void handleInviteChatGroup());
      scopeEl.querySelector('[data-act="dark-feedback"]')?.addEventListener('click', () => void handleDarkResonanceFeedback());
      scopeEl.querySelector('[data-act="poll"]')?.addEventListener('click', () => void handleHostSpeak('开启弹幕投票：当前局面诸位道友看我当进还是当退？有线索快刷出来！'));
      scopeEl.querySelector('[data-act="hype"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => ({ ...prev, viewers: Number(prev?.viewers || 0) + 120, popularity: Number(prev?.popularity || 0) + 280 }));
        void handleHostSpeak('镜头推进！诸天仙神看好了，这波绝学奇景值不值得满屏礼物？');
      });
      scopeEl.querySelector('[data-act="dark-pulse"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => ({ ...prev, resonance: Number(prev?.resonance || 0) + 15, popularity: Number(prev?.popularity || 0) + 220 }));
        void handleHostSpeak('合欢暗幕香雾缭绕，双修道韵波动已同步至暗幕看客，请诸位共鸣打赏。');
      });

      const liveInp = scopeEl.querySelector('[data-live-input="1"]');
      if (liveInp) {
        liveInp.addEventListener('input', () => { draftInput = liveInp.value; });
        liveInp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
            ev.preventDefault();
            void handleHostSpeak(liveInp.value);
          }
        });
      }
      scopeEl.querySelector('[data-act="speak"]')?.addEventListener('click', () => void handleHostSpeak(liveInp ? liveInp.value : draftInput));

      const shopSel = scopeEl.querySelector('[data-shop-sel="1"]');
      const shopQty = scopeEl.querySelector('[data-shop-qty="1"]');
      const shopPrev = scopeEl.querySelector('[data-shop-preview="1"]');
      const syncShopPreview = () => {
        const idx = Number(shopSel?.value ?? -1);
        const pick = sellOpts[idx];
        if (!pick || !shopPrev) return;
        if (shopQty) {
          shopQty.max = String(pick.owned);
          shopQty.disabled = pick.category === '器物';
          if (pick.category === '器物') shopQty.value = '1';
        }
        const q = pick.category === '器物' ? 1 : clampIntQty(shopQty?.value, pick.owned);
        const est = estimateShopSale(pick.category, pick.name, pick.info, ensureState().popularity, q);
        shopPrev.textContent = `预计成交价：${est.qty} ${est.stoneKey}（含 ${est.mult.toFixed(2)}× 人气溢价）`;
      };
      shopSel?.addEventListener('change', syncShopPreview);
      shopQty?.addEventListener('input', syncShopPreview);
      scopeEl.querySelector('[data-act="sell-shop"]')?.addEventListener('click', () => {
        const idx = Number(shopSel?.value ?? -1);
        const pick = sellOpts[idx];
        if (!pick) return;
        const q = pick.category === '器物' ? 1 : Number(shopQty?.value || 1);
        const blurb = scopeEl.querySelector('[data-shop-blurb="1"]')?.value || '';
        void handleSellInShop({ category: pick.category, name: pick.name, qty: q, blurb });
      });

      const feedEl = scopeEl.querySelector('[data-live-feed="1"]');
      if (feedEl) feedEl.scrollTop = feedEl.scrollHeight;
    };

    const refreshViews = () => {
      renderViewBody(rootEl, false);
      if (bigScreenOpen && bigScreenBodyEl) renderViewBody(bigScreenBodyEl, true);
    };

    const openBigModal = () => {
      if (bigScreenOpen) return;
      bridge.openSubModal({
        widgetId: 'celestial-livestream-big',
        title: '万界天幕直播间 · 宽屏演播视界',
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
    rootEl._dywClsUpdate = (nextBridge, nextCtx) => {
      if (nextBridge) bridge = nextBridge;
      if (nextCtx) liveCtx = nextCtx;
      refreshViews();
    };
  },

  update(rootEl, nextBridge, nextCtx) {
    rootEl?._dywClsUpdate?.(nextBridge, nextCtx);
  },

  unmount(rootEl) {
    delete rootEl._dywClsUpdate;
  },

  promptSpec: {
    role: 'system',
    triggerMode: 'on_demand',
    injectMode: 'protocol_merge',
    scope: 'both',
    depth: 1,
    schemaHint:
      '请在 <MysticEyeData> 的 l2Widgets["celestial-livestream"] 返回：{ "danmaku": [{ "viewer": "观众名", "badge": "头衔", "text": "弹幕内容", "tone": "normal|gold|rose" }], "gifts": [{ "viewer": "打赏大佬", "giftName": "礼物名", "starlight": 120, "bonusItem": "可选灵物", "bonusQty": 1 }], "viewerDelta": 600, "popularityDelta": 1200, "resonanceGain": 18, "hotTopic": "热词", "pollSummary": "弹幕投票结论" }',
    template: [
      '【万界天幕直播间 · 实时水镜弹幕与打赏反哺规则】',
      '当主角激活「直播修仙 / 真·直播修仙 / 双修直播」并与直播间交互时：',
      '1. 生成 2~4 条生动有梗的跨界修真看客弹幕（`danmaku`），若有大佬打赏请附带 `gifts`（starlight 折算星辉）。',
      '2. 若涉及「双修直播」合欢暗幕，可附带 `resonanceGain` 欲念共鸣增长与 `tone:"rose"` 暗幕弹幕。',
      '3. 若主角发起「弹幕求救投票」，务必在 `pollSummary` 给出明确避坑或反杀建议并在主线呼应。',
      '',
      '【当前直播间状态】',
      '{{widget_context}}',
      '【本轮直播互动】',
      '{{widget_pending}}',
      '【输出格式】',
      '{{widget_schema}}',
    ].join('\n'),
    buildContext(bridge) {
      const st = bridge.getWidgetState() || {};
      const stat = bridge.getStatData?.() || {};
      const heroName = String(unwrapMvuVal(stat?.主角?.姓名) || '主角');
      return `主播：${heroName} · 模式：${st.streamMode === 'dark' ? '合欢暗幕' : '玄天水镜'} · 房间：${st.roomTitle || '天幕水镜'} · 在线：${Number(st.viewers || 0)} · 人气：${Number(st.popularity || 0)} · 星辉：${Number(st.giftPoints || 0)}`;
    },
  },

  sidecarSpec: {
    appendOnly: true,
    buildPromptHint(bridge) {
      const pending = bridge.getPendingActions();
      if (!pending.length) return '';
      return `主角在「万界天幕直播间」触发了互动：${pending.slice(-3).map((p) => p.text).join('；')}。请在 l2Widgets["celestial-livestream"] 返回看客弹幕(danmaku)、打赏礼物(gifts)、在线人数/人气增量(viewerDelta/popularityDelta)与热词。`;
    },
    onIngestSidecar(payload, meta, bridge) {
      if (!payload || typeof payload !== 'object') return;
      const st = bridge.getWidgetState() || {};
      const anchor = resolveLiveChatAndFloor(meta, st);
      const dmList = Array.isArray(payload.danmaku) ? payload.danmaku : [];
      const giftList = Array.isArray(payload.gifts) ? payload.gifts : [];
      const newFeed = [];
      const addedIds = [];
      let giftStarGain = 0;
      const bonusItems = {};

      dmList.slice(0, 6).forEach((d, idx) => {
        if (!d?.text) return;
        const id = `sc_dm_${anchor.floorNum}_${idx}_${Date.now().toString(36)}`;
        addedIds.push(id);
        newFeed.push({
          id,
          type: 'danmaku',
          viewer: String(d.viewer || '天幕散修'),
          badge: String(d.badge || '仙神看客'),
          text: String(d.text),
          tone: d.tone === 'gold' || d.tone === 'rose' ? d.tone : 'normal',
        });
      });

      giftList.slice(0, 4).forEach((g, idx) => {
        if (!g?.giftName) return;
        const star = Math.max(0, Math.floor(Number(g.starlight || 50)));
        giftStarGain += star;
        const id = `sc_gift_${anchor.floorNum}_${idx}_${Date.now().toString(36)}`;
        addedIds.push(id);
        const bItem = String(g.bonusItem || '').trim();
        const bQty = bItem ? Math.max(1, Math.floor(Number(g.bonusQty || 1))) : 0;
        if (bItem && bQty > 0) bonusItems[bItem] = (bonusItems[bItem] || 0) + bQty;
        newFeed.push({ id, type: 'gift', viewer: String(g.viewer || '匿名大佬'), giftName: String(g.giftName), starlight: star, bonusItem: bItem });
      });

      if (payload.pollSummary) {
        const pid = `sc_poll_${anchor.floorNum}_${Date.now().toString(36)}`;
        addedIds.push(pid);
        newFeed.push({ id: pid, type: 'system', text: `📢 弹幕投票结论：${String(payload.pollSummary)}` });
      }

      const vDelta = Math.floor(Number(payload.viewerDelta || 0));
      const pDelta = Math.floor(Number(payload.popularityDelta || 0));
      const rDelta = Math.max(0, Math.floor(Number(payload.resonanceGain || 0)));

      if (Object.keys(bonusItems).length > 0) {
        void mutateStatCompat(bridge, (draft) => {
          for (const [k, q] of Object.entries(bonusItems)) {
            writeBagQty(draft, k, readBagQty(draft, k) + q, readBagDesc(draft, k) || '天幕直播打赏随赠灵物');
          }
        });
      }

      const bagDeltas = {};
      for (const [k, q] of Object.entries(bonusItems)) bagDeltas[k] = -q;

      bridge.setWidgetState((prev) => {
        const nextSnaps = { ...(prev?.floorSnapshots || {}) };
        nextSnaps[anchor.scopedKey] = [
          ...(Array.isArray(nextSnaps[anchor.scopedKey]) ? nextSnaps[anchor.scopedKey] : []),
          { bagDeltas, starlightDelta: -giftStarGain, viewerDelta: -vDelta, popularityDelta: -pDelta, resonanceDelta: -rDelta, removeMsgIds: addedIds },
        ];
        return {
          ...prev,
          viewers: Math.max(0, Number(prev?.viewers || 0) + vDelta),
          popularity: Math.max(0, Number(prev?.popularity || 0) + pDelta),
          giftPoints: Math.max(0, Number(prev?.giftPoints || 0) + giftStarGain),
          resonance: Math.max(0, Number(prev?.resonance || 0) + rDelta),
          hotTopic: payload.hotTopic ? String(payload.hotTopic) : prev?.hotTopic || '直播中',
          feed: [...(prev?.feed || []), ...newFeed].slice(-40),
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
      const vitalDeltas = {};
      const restoreArtifacts = {};
      const removeMsgIds = new Set();
      const peerDeltas = [];
      let starDelta = 0;
      let viewerDelta = 0;
      let popDelta = 0;
      let resDelta = 0;

      for (const rec of toConsume) {
        for (const [k, d] of Object.entries(rec.bagDeltas || {})) bagDeltas[k] = (bagDeltas[k] || 0) + Number(d || 0);
        for (const [k, d] of Object.entries(rec.vitalDeltas || {})) vitalDeltas[k] = (vitalDeltas[k] || 0) + Number(d || 0);
        Object.assign(restoreArtifacts, rec.restoreArtifacts || {});
        for (const mid of rec.removeMsgIds || []) removeMsgIds.add(mid);
        for (const pd of Array.isArray(rec.peerDeltas) ? rec.peerDeltas : []) {
          if (pd?.widgetId && pd?.field) peerDeltas.push(pd);
        }
        starDelta += Number(rec.starlightDelta || 0);
        viewerDelta += Number(rec.viewerDelta || 0);
        popDelta += Number(rec.popularityDelta || 0);
        resDelta += Number(rec.resonanceDelta || 0);
      }

      bridge.setWidgetState((prev) => {
        const nextSnaps = { ...(prev?.floorSnapshots || {}) };
        for (const k of consumedKeys) delete nextSnaps[k];
        return {
          ...prev,
          giftPoints: Math.max(0, Number(prev?.giftPoints || 0) + starDelta),
          viewers: Math.max(0, Number(prev?.viewers || 0) + viewerDelta),
          popularity: Math.max(0, Number(prev?.popularity || 0) + popDelta),
          resonance: Math.max(0, Number(prev?.resonance || 0) + resDelta),
          feed: (prev?.feed || []).filter((m) => !removeMsgIds.has(m.id)),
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

      if (Object.keys(bagDeltas).length > 0 || Object.keys(vitalDeltas).length > 0 || Object.keys(restoreArtifacts).length > 0) {
        void mutateStatCompat(bridge, (draft) => {
          for (const [k, d] of Object.entries(bagDeltas)) {
            writeBagQty(draft, k, readBagQty(draft, k) + d, readBagDesc(draft, k) || `${k}（天幕回滚退还）`);
          }
          if (Object.keys(vitalDeltas).length > 0) {
            const hero = getHeroObj(draft, true);
            for (const [vk, vd] of Object.entries(vitalDeltas)) {
              setMvuPreservingTuple(hero, vk, Math.max(0, Math.min(100, Number(unwrapMvuVal(hero[vk]) ?? 0) + vd)));
            }
          }
          if (Object.keys(restoreArtifacts).length > 0) {
            const arts = getSectionObj(draft, '器物', true);
            for (const [name, obj] of Object.entries(restoreArtifacts)) arts[name] = clonePlain(obj);
          }
        });
      }
      bridge.clearPendingActions();
    },
  },
};
