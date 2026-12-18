/**
 * 《道渊 5.5》核心气运二级菜单插件：真·诸天聊天群（User 端标准单文件 ES Module）
 *
 * 特性：
 *  - 零外部 npm/TS 依赖，纯浏览器原生 ES6+ `export default { ... }`，可直接拖入 daoyuan-qiyun 挂载仓
 *  - 视觉 1:1 还原松烟玄玉 × 朱砂织金美学（宣纸气泡、瑶池红包、玄天剑胎鉴宝灵卡、双端频道栏、仅记缓冲拨杆）
 *  - 窄栏 380px 紧凑自适应（零横向溢出）+ 顶栏「⤢ 大屏」自包含宽屏模态（防 openSubModal 单槽位互顶）
 *  - 严守 stat_data 封闭契约：群聊与积分存组件私有状态，真实资产收支走 mutateStatData 且支持一次性幂等回滚
 *  - v1.0.5 实机全链路加固：实机酒馆零演示污染短路、顶栏双模通道联动与待办纯净直发、180s 长思考链等待+随时取消、异构/JSON Patch 侧车与全品类动态悬赏/晒宝入账、${chatId}::${floor} 实时锚定回滚、布尔 isMobile 安全兜底与空态熄灯角标
 *  - v1.0.6 MVU & Zod v4 & 基座「重新处理变量」全协同：缓存跨域安全探测、双通道零重扣同步（bridge.mutateStatData + Mvu 有效楼层保留 VWD/schema/chat同步）、额外模型解析写锁、ended_for_zod 内存原地原子合入 + 精确楼层重试核验、主楼层侧车 ingestedMainSwipes 幂等防重刷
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
    console.warn('[xiuzhen-chat-group] parent reference lookup failed:', err);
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
    console.warn('[xiuzhen-chat-group] parent window probe failed:', err);
    return null;
  }
};

const resolveHostRuntime = () => {
  const g = typeof globalThis !== 'undefined' ? globalThis : null;
  const p = getAccessibleParentWindow();
  let stCtx = null;
  let hostWin = g;
  try {
    if (typeof g?.SillyTavern?.getContext === 'function') {
      stCtx = g.SillyTavern.getContext();
      hostWin = g;
    } else if (typeof p?.SillyTavern?.getContext === 'function') {
      stCtx = p.SillyTavern.getContext();
      hostWin = p;
    }
  } catch (err) {
    if (err?.name !== 'SecurityError') {
      console.warn('[xiuzhen-chat-group] SillyTavern context lookup failed:', err);
    }
  }
  let mvu = null;
  let th = null;
  try {
    mvu = g?.Mvu || p?.Mvu || null;
    th = g?.TavernHelper || p?.TavernHelper || null;
  } catch (err) {
    if (err?.name !== 'SecurityError') {
      console.warn('[xiuzhen-chat-group] MVU/TavernHelper lookup failed:', err);
    }
  }
  return { stCtx, mvu, th, hostWin };
};

const isRealSillyTavernHost = () => Boolean(resolveHostRuntime().stCtx);

const isVwdTuple = (v) => Array.isArray(v) && v.length === 2 && typeof v[1] === 'string';

const unwrapMvuVal = (v) => (isVwdTuple(v) ? v[0] : v);

const setMvuPreservingTuple = (targetObj, key, nextValue) => {
  if (!targetObj || typeof targetObj !== 'object') return;
  const cur = targetObj[key];
  if (isVwdTuple(cur)) {
    targetObj[key] = [nextValue, cur[1]];
  } else {
    targetObj[key] = nextValue;
  }
};

const clonePlainData = (obj) => {
  if (obj === null || obj === undefined || typeof obj !== 'object') return obj;
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch (err) {
    console.warn('[xiuzhen-chat-group] clonePlainData fallback:', err);
    return obj;
  }
};

const getStatHeroObject = (stat, createIfMissing = false) => {
  if (!stat || typeof stat !== 'object') return null;
  let hero = unwrapMvuVal(stat.主角);
  if (!hero || typeof hero !== 'object') {
    if (!createIfMissing) return null;
    hero = {};
    setMvuPreservingTuple(stat, '主角', hero);
  }
  return hero;
};

const getStatSectionObject = (stat, sectionKey, createIfMissing = false) => {
  const hero = getStatHeroObject(stat, createIfMissing);
  if (!hero) return null;
  let sec = unwrapMvuVal(hero[sectionKey]);
  if (!sec || typeof sec !== 'object') {
    if (!createIfMissing) return null;
    sec = {};
    setMvuPreservingTuple(hero, sectionKey, sec);
  }
  return sec;
};

const getStatBagObject = (stat, createIfMissing = false) =>
  getStatSectionObject(stat, '储物袋', createIfMissing);

const getStatStonesObject = (stat, createIfMissing = false) =>
  getStatSectionObject(stat, '灵石', createIfMissing);

const STONE_KEY_SET = new Set(['下品灵石', '中品灵石', '上品灵石', '极品灵石', '仙灵石', '仙石']);

const isStoneAssetKey = (key) => STONE_KEY_SET.has(String(key || '').trim());

const hasDedicatedStoneWallet = (stat) => {
  const w = getStatStonesObject(stat, false);
  return Boolean(w && typeof w === 'object' && !Array.isArray(w));
};

const resolveCanonicalStoneKey = (stat, key) => {
  const k = String(key || '').trim();
  if (k === '仙石' || k === '仙灵石') {
    const wallet = getStatStonesObject(stat, false);
    if (wallet && typeof wallet === 'object') {
      if ('仙灵石' in wallet || !('仙石' in wallet)) return '仙灵石';
      return '仙石';
    }
    const bag = getStatBagObject(stat, false);
    if (bag && typeof bag === 'object' && '仙灵石' in bag && !('仙石' in bag)) return '仙灵石';
    return '仙石';
  }
  return k;
};

const readBagItemQty = (stat, key) => {
  if (!stat || !key) return 0;
  if (isStoneAssetKey(key) && hasDedicatedStoneWallet(stat)) {
    const wallet = getStatStonesObject(stat, false);
    const ck = resolveCanonicalStoneKey(stat, key);
    const val = Number(unwrapMvuVal(wallet?.[ck]));
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  }
  const bag = getStatBagObject(stat, false);
  if (!bag) return 0;
  const ck = isStoneAssetKey(key) ? resolveCanonicalStoneKey(stat, key) : key;
  const item = unwrapMvuVal(bag[ck] ?? bag[key]);
  const qty = Number(unwrapMvuVal(item?.数量));
  return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0;
};

const readBagItemDesc = (stat, key) => {
  if (!stat || !key) return '';
  if (isStoneAssetKey(key) && hasDedicatedStoneWallet(stat)) {
    return `${resolveCanonicalStoneKey(stat, key)}（修仙界流通灵石）`;
  }
  const bag = getStatBagObject(stat, false);
  if (!bag) return '';
  const item = unwrapMvuVal(bag[key]);
  return String(unwrapMvuVal(item?.描述) || '');
};

const writeBagItemQty = (stat, key, nextQty, fallbackDesc = '') => {
  if (!stat || !key) return 0;
  const cleanQty = Math.max(0, Math.floor(Number(nextQty || 0)));
  if (isStoneAssetKey(key) && hasDedicatedStoneWallet(stat)) {
    const wallet = getStatStonesObject(stat, true);
    if (!wallet) return 0;
    const ck = resolveCanonicalStoneKey(stat, key);
    setMvuPreservingTuple(wallet, ck, Number.isFinite(cleanQty) ? cleanQty : 0);
    return Number.isFinite(cleanQty) ? cleanQty : 0;
  }
  const bag = getStatBagObject(stat, true);
  if (!bag) return 0;
  const ck = isStoneAssetKey(key) ? resolveCanonicalStoneKey(stat, key) : key;
  if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
    delete bag[ck];
    return 0;
  }
  const existingRaw = bag[ck];
  const existingObj = unwrapMvuVal(existingRaw);
  if (existingObj && typeof existingObj === 'object') {
    setMvuPreservingTuple(existingObj, '数量', cleanQty);
    if (existingObj.描述 === undefined && fallbackDesc) {
      existingObj.描述 = fallbackDesc;
    }
  } else {
    bag[ck] = {
      描述: fallbackDesc || ck,
      数量: cleanQty,
    };
  }
  return cleanQty;
};

const sanitizeStatDataForZod = (statData) => {
  if (!statData || typeof statData !== 'object') return statData;
  const hero = getStatHeroObject(statData, false);
  if (!hero) return statData;
  const bag = getStatBagObject(statData, false);
  if (bag && typeof bag === 'object') {
    for (const [k, rawItem] of Object.entries(bag)) {
      if (!k || k.startsWith('$')) continue;
      const item = unwrapMvuVal(rawItem);
      const qty = Number(unwrapMvuVal(item?.数量));
      if (!Number.isFinite(qty) || qty <= 0) {
        delete bag[k];
      } else if (item && typeof item === 'object' && qty !== Math.floor(qty)) {
        setMvuPreservingTuple(item, '数量', Math.floor(qty));
      }
    }
  }
  const stones = getStatStonesObject(statData, false);
  if (stones && typeof stones === 'object') {
    for (const [sk, rawVal] of Object.entries(stones)) {
      if (!sk || sk.startsWith('$')) continue;
      const num = Number(unwrapMvuVal(rawVal));
      const clamped = Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
      if (clamped !== num) {
        setMvuPreservingTuple(stones, sk, clamped);
      }
    }
  }
  const vitalKeys = ['生命', '精血', '灵力', '修为', '神识', '道心'];
  for (const vk of vitalKeys) {
    if (vk in hero) {
      const num = Number(unwrapMvuVal(hero[vk]));
      if (Number.isFinite(num)) {
        const clamped = Math.max(0, Math.min(100, num));
        if (clamped !== num) {
          setMvuPreservingTuple(hero, vk, clamped);
        }
      }
    }
  }
  return statData;
};

const shouldSyncToChatVariables = (stCtx) => {
  try {
    const charIdx = stCtx?.characterId;
    const charSettings =
      charIdx !== undefined && charIdx !== null
        ? stCtx?.characters?.[charIdx]?.data?.extensions?.mvu_settings
        : null;
    const charVal = charSettings?.兼容性?.更新到聊天变量;
    if (typeof charVal === 'boolean') return charVal;
    const globalExtVal = stCtx?.extensionSettings?.mvu_settings?.兼容性?.更新到聊天变量;
    if (typeof globalExtVal === 'boolean') return globalExtVal;
    const rt = resolveHostRuntime();
    if (typeof rt.th?.getVariables === 'function') {
      const gVars = rt.th.getVariables({ type: 'global' });
      const thVal = gVars?.兼容性?.更新到聊天变量 ?? gVars?.mvu_settings?.兼容性?.更新到聊天变量;
      if (typeof thVal === 'boolean') return thVal;
    }
  } catch (err) {
    console.warn('[xiuzhen-chat-group] mvu_settings lookup failed:', err);
  }
  return true;
};

const resolveLatestValidMvuFloor = (stCtx, mvu) => {
  if (!stCtx || !Array.isArray(stCtx.chat) || stCtx.chat.length === 0) {
    let chatData = null;
    if (typeof mvu?.getMvuData === 'function') {
      try {
        chatData = mvu.getMvuData({ type: 'chat' });
      } catch (err) {
        console.warn('[xiuzhen-chat-group] Mvu.getMvuData(chat) failed:', err);
      }
    }
    return {
      floorIdx: 0,
      swipeId: 0,
      scope: { type: 'chat' },
      mvuData: chatData,
    };
  }
  for (let i = stCtx.chat.length - 1; i >= 0; i -= 1) {
    const msg = stCtx.chat[i];
    const swipeId = Number.isInteger(msg?.swipe_id) ? msg.swipe_id : 0;
    let data = null;
    if (typeof mvu?.getMvuData === 'function') {
      try {
        data = mvu.getMvuData({ type: 'message', message_id: i });
      } catch (err) {
        console.warn('[xiuzhen-chat-group] Mvu.getMvuData failed at floor', i, err);
      }
    }
    const stat = unwrapMvuVal(data?.stat_data);
    if (stat && typeof stat === 'object' && unwrapMvuVal(stat.主角)) {
      return {
        floorIdx: i,
        swipeId,
        scope: { type: 'message', message_id: i },
        mvuData: data,
      };
    }
  }
  let chatData = null;
  if (typeof mvu?.getMvuData === 'function') {
    try {
      chatData = mvu.getMvuData({ type: 'chat' });
    } catch (err) {
      console.warn('[xiuzhen-chat-group] Mvu.getMvuData(chat) fallback failed:', err);
    }
  }
  const fallbackIdx = Math.max(0, stCtx.chat.length - 1);
  const fallbackMsg = stCtx.chat[fallbackIdx];
  return {
    floorIdx: fallbackIdx,
    swipeId: Number.isInteger(fallbackMsg?.swipe_id) ? fallbackMsg.swipe_id : 0,
    scope: chatData?.stat_data ? { type: 'chat' } : { type: 'message', message_id: fallbackIdx },
    mvuData: chatData,
  };
};

const resolveLiveChatAndFloor = (meta, widgetState) => {
  const rawChatId = String(meta?.chatId || '').trim();
  const rawMsgId = meta?.messageId;
  const parsedMetaNum =
    rawMsgId !== undefined && rawMsgId !== null && rawMsgId !== '' && rawMsgId !== 'latest'
      ? Number(rawMsgId)
      : NaN;

  const { stCtx, mvu } = resolveHostRuntime();

  const chatId =
    rawChatId ||
    String(stCtx?.chatId || stCtx?.characterId || widgetState?.lastKnownChatId || 'default').trim() ||
    'default';

  let floorNum = 0;
  let swipeId = Number.isInteger(meta?.swipeId) ? meta.swipeId : 0;

  if (Number.isFinite(parsedMetaNum)) {
    floorNum = Math.max(0, Math.floor(parsedMetaNum));
    if (!Number.isInteger(meta?.swipeId) && stCtx && Array.isArray(stCtx.chat) && stCtx.chat[floorNum]) {
      const s = stCtx.chat[floorNum]?.swipe_id;
      if (Number.isInteger(s)) swipeId = s;
    }
  } else if (stCtx && typeof mvu?.getMvuData === 'function') {
    const valid = resolveLatestValidMvuFloor(stCtx, mvu);
    floorNum = valid.floorIdx;
    if (!Number.isInteger(meta?.swipeId)) swipeId = valid.swipeId;
  } else if (stCtx && Array.isArray(stCtx.chat)) {
    floorNum = stCtx.chat.length > 0 ? stCtx.chat.length - 1 : 0;
    const msg = stCtx.chat[floorNum];
    if (!Number.isInteger(meta?.swipeId) && Number.isInteger(msg?.swipe_id)) {
      swipeId = msg.swipe_id;
    }
  } else if (Number.isFinite(Number(widgetState?.lastKnownFloor))) {
    floorNum = Math.max(0, Math.floor(Number(widgetState.lastKnownFloor)));
  }

  return {
    chatId,
    floorNum,
    swipeId,
    scopedKey: `${chatId}::${floorNum}`,
  };
};

const isMvuExtraAnalysisRunning = (localLock = false) => {
  if (localLock) return true;
  const { mvu, th } = resolveHostRuntime();
  try {
    if (typeof mvu?.isDuringExtraAnalysis === 'function' && mvu.isDuringExtraAnalysis()) {
      return true;
    }
  } catch (err) {
    console.warn('[xiuzhen-chat-group] isDuringExtraAnalysis check failed:', err);
  }
  try {
    const globalVars =
      typeof th?.getVariables === 'function' ? th.getVariables({ type: 'global' }) : null;
    if (globalVars && globalVars.extra_analysis) {
      return true;
    }
  } catch (err) {
    console.warn('[xiuzhen-chat-group] global extra_analysis check failed:', err);
  }
  return false;
};

const readLiveStatDataCompat = (bridge) => {
  const { stCtx, mvu } = resolveHostRuntime();
  if (stCtx && typeof mvu?.getMvuData === 'function') {
    const valid = resolveLatestValidMvuFloor(stCtx, mvu);
    const liveStat = unwrapMvuVal(valid?.mvuData?.stat_data);
    if (liveStat && typeof liveStat === 'object' && unwrapMvuVal(liveStat.主角)) {
      return liveStat;
    }
  }
  return (typeof bridge?.getStatData === 'function' ? bridge.getStatData() : null) || {};
};

const applyTargetSectionDiff = (targetStat, nextStat, bagKeys, artifactKeys, artKeys, stoneKeys = new Set()) => {
  if (!targetStat || typeof targetStat !== 'object') return;
  const useStoneWallet = hasDedicatedStoneWallet(targetStat) || hasDedicatedStoneWallet(nextStat);
  if (bagKeys.size > 0) {
    const targetBag = getStatBagObject(targetStat, true);
    const nextBag = getStatBagObject(nextStat, false) || {};
    for (const k of bagKeys) {
      if (isStoneAssetKey(k) && useStoneWallet) {
        const nextQty = readBagItemQty(nextStat, k);
        writeBagItemQty(targetStat, k, nextQty);
      } else if (!(k in nextBag)) {
        delete targetBag[k];
      } else {
        const nextQty = readBagItemQty(nextStat, k);
        const nextDesc = readBagItemDesc(nextStat, k);
        writeBagItemQty(targetStat, k, nextQty, nextDesc);
      }
    }
  }
  if (stoneKeys.size > 0 && useStoneWallet) {
    const targetStones = getStatStonesObject(targetStat, true);
    const nextStones = getStatStonesObject(nextStat, false) || {};
    for (const sk of stoneKeys) {
      if (!(sk in nextStones)) continue;
      const nextVal = Math.max(0, Math.floor(Number(unwrapMvuVal(nextStones[sk]) || 0)));
      setMvuPreservingTuple(targetStones, sk, nextVal);
    }
  }
  if (artifactKeys.size > 0) {
    const targetArts = getStatSectionObject(targetStat, '器物', true);
    const nextArts = getStatSectionObject(nextStat, '器物', false) || {};
    for (const k of artifactKeys) {
      if (!(k in nextArts)) delete targetArts[k];
      else targetArts[k] = clonePlainData(nextArts[k]);
    }
  }
  if (artKeys.size > 0) {
    const targetGongfa = getStatSectionObject(targetStat, '功法', true);
    const nextGongfa = getStatSectionObject(nextStat, '功法', false) || {};
    for (const k of artKeys) {
      if (!(k in nextGongfa)) delete targetGongfa[k];
      else targetGongfa[k] = clonePlainData(nextGongfa[k]);
    }
  }
  sanitizeStatDataForZod(targetStat);
};

const mutateStatDataCompat = async (bridge, mutatorFn, opts = {}) => {
  const { stCtx, mvu } = resolveHostRuntime();
  const hasRealMvu =
    Boolean(stCtx) &&
    typeof mvu?.getMvuData === 'function' &&
    typeof mvu?.replaceMvuData === 'function';

  let floorInfo = null;
  let baseMvu = null;
  if (hasRealMvu) {
    if (Number.isFinite(Number(opts?.exactFloorIdx))) {
      const fIdx = Math.max(0, Math.floor(Number(opts.exactFloorIdx)));
      const scope = { type: 'message', message_id: fIdx };
      let exactData = null;
      try {
        exactData = mvu.getMvuData(scope);
      } catch (err) {
        console.warn('[xiuzhen-chat-group] exact floor getMvuData failed:', err);
      }
      const msg = Array.isArray(stCtx.chat) ? stCtx.chat[fIdx] : null;
      floorInfo = {
        floorIdx: fIdx,
        swipeId: Number.isInteger(msg?.swipe_id) ? msg.swipe_id : 0,
        scope,
        mvuData: exactData,
      };
    } else {
      floorInfo = resolveLatestValidMvuFloor(stCtx, mvu);
    }
    baseMvu = floorInfo?.mvuData ? clonePlainData(floorInfo.mvuData) : null;
  }

  const rawBaseStat =
    baseMvu?.stat_data && typeof baseMvu.stat_data === 'object'
      ? baseMvu.stat_data
      : (typeof bridge?.getStatData === 'function' ? bridge.getStatData() : {}) || {};

  const baseStatBefore = clonePlainData(rawBaseStat);
  const nextStat = clonePlainData(rawBaseStat);
  mutatorFn(nextStat);
  sanitizeStatDataForZod(nextStat);

  // Collect changed keys across 储物袋 / 灵石 / 器物 / 功法 so both channels perform idempotent target assignment (ZERO double-deduction)
  const bagKeys = new Set();
  const beforeBag = getStatBagObject(baseStatBefore, false) || {};
  const afterBag = getStatBagObject(nextStat, false) || {};
  for (const k of new Set([...Object.keys(beforeBag), ...Object.keys(afterBag)])) {
    if (!k || k.startsWith('$')) continue;
    const prevQty = readBagItemQty(baseStatBefore, k);
    const nextQty = readBagItemQty(nextStat, k);
    const existedBefore = k in beforeBag;
    const existsAfter = k in afterBag;
    if (prevQty !== nextQty || existedBefore !== existsAfter) {
      bagKeys.add(k);
    }
  }

  const stoneKeys = new Set();
  const beforeStones = getStatStonesObject(baseStatBefore, false) || {};
  const afterStones = getStatStonesObject(nextStat, false) || {};
  for (const sk of new Set([...Object.keys(beforeStones), ...Object.keys(afterStones)])) {
    if (!sk || sk.startsWith('$')) continue;
    const prevVal = Math.max(0, Math.floor(Number(unwrapMvuVal(beforeStones[sk]) || 0)));
    const nextVal = Math.max(0, Math.floor(Number(unwrapMvuVal(afterStones[sk]) || 0)));
    if (prevVal !== nextVal || (sk in beforeStones) !== (sk in afterStones)) {
      stoneKeys.add(sk);
    }
  }

  const artifactKeys = new Set();
  const beforeArtifacts = getStatSectionObject(baseStatBefore, '器物', false) || {};
  const afterArtifacts = getStatSectionObject(nextStat, '器物', false) || {};
  for (const k of new Set([...Object.keys(beforeArtifacts), ...Object.keys(afterArtifacts)])) {
    if (!k || k.startsWith('$')) continue;
    if (JSON.stringify(beforeArtifacts[k]) !== JSON.stringify(afterArtifacts[k])) {
      artifactKeys.add(k);
    }
  }

  const artKeys = new Set();
  const beforeArts = getStatSectionObject(baseStatBefore, '功法', false) || {};
  const afterArts = getStatSectionObject(nextStat, '功法', false) || {};
  for (const k of new Set([...Object.keys(beforeArts), ...Object.keys(afterArts)])) {
    if (!k || k.startsWith('$')) continue;
    if (JSON.stringify(beforeArts[k]) !== JSON.stringify(afterArts[k])) {
      artKeys.add(k);
    }
  }

  // Channel 1: Sync host in-memory snapshot via bridge.mutateStatData using idempotent target values
  if (typeof bridge?.mutateStatData === 'function') {
    const hostRes = await bridge.mutateStatData((draft) => {
      applyTargetSectionDiff(draft, nextStat, bagKeys, artifactKeys, artKeys, stoneKeys);
    });
    if (hostRes && typeof hostRes === 'object' && hostRes.ok === false) {
      return { ok: false, blocked: Boolean(hostRes.blocked) };
    }
    if (!hostRes) {
      return { ok: false };
    }
  }

  // Channel 2: Persist exact target values into real MVU effective floor (preserving VWD/$meta/schema) & optional chat scope
  if (hasRealMvu && floorInfo) {
    try {
      const freshFloorMvu = clonePlainData(mvu.getMvuData(floorInfo.scope) || baseMvu || {});
      if (!freshFloorMvu.stat_data || typeof freshFloorMvu.stat_data !== 'object') {
        freshFloorMvu.stat_data = clonePlainData(nextStat);
      } else {
        applyTargetSectionDiff(freshFloorMvu.stat_data, nextStat, bagKeys, artifactKeys, artKeys, stoneKeys);
      }
      if (freshFloorMvu.schema === undefined) {
        freshFloorMvu.schema = '没有用别管这个';
      }
      await mvu.replaceMvuData(freshFloorMvu, floorInfo.scope);

      if (floorInfo.scope.type === 'message' && shouldSyncToChatVariables(stCtx)) {
        const chatMvu = clonePlainData(mvu.getMvuData({ type: 'chat' }) || {});
        if (!chatMvu.stat_data || typeof chatMvu.stat_data !== 'object') {
          chatMvu.stat_data = clonePlainData(freshFloorMvu.stat_data);
        } else {
          applyTargetSectionDiff(chatMvu.stat_data, nextStat, bagKeys, artifactKeys, artKeys, stoneKeys);
        }
        if (chatMvu.schema === undefined) {
          chatMvu.schema = freshFloorMvu.schema;
        }
        await mvu.replaceMvuData(chatMvu, { type: 'chat' });
      }
    } catch (err) {
      console.warn('[xiuzhen-chat-group] MVU floor persistence sync failed:', err);
    }
  }

  const chatId =
    String(stCtx?.chatId || stCtx?.characterId || bridge?.getWidgetState?.()?.lastKnownChatId || 'default').trim() ||
    'default';
  const anchorFloor =
    floorInfo && Number.isFinite(floorInfo.floorIdx)
      ? floorInfo.floorIdx
      : resolveLiveChatAndFloor(null, bridge?.getWidgetState?.() || {}).floorNum;
  const anchorSwipe =
    floorInfo && Number.isInteger(floorInfo.swipeId)
      ? floorInfo.swipeId
      : resolveLiveChatAndFloor(null, bridge?.getWidgetState?.() || {}).swipeId;

  return {
    ok: true,
    statData: nextStat,
    baseStatBefore,
    anchor: {
      chatId,
      floorNum: anchorFloor,
      swipeId: anchorSwipe,
      scopedKey: `${chatId}::${anchorFloor}`,
    },
  };
};

const statMatchesLedger = (statData, ledger) => {
  if (!statData || !ledger) return false;
  const bagDeltas = ledger.netBagDeltas || {};
  const expectedBag = ledger.expectedBag || {};
  let checkedCount = 0;
  for (const [k, delta] of Object.entries(bagDeltas)) {
    if (!Number(delta)) continue;
    checkedCount += 1;
    const cur = readBagItemQty(statData, k);
    const exp = Number(expectedBag[k] ?? 0);
    if (cur !== exp) return false;
  }
  const arts = getStatSectionObject(statData, '器物', false) || {};
  for (const name of Object.keys(ledger.grantedArtifacts || {})) {
    checkedCount += 1;
    if (!(name in arts)) return false;
  }
  for (const name of Array.isArray(ledger.removedArtifactNames) ? ledger.removedArtifactNames : []) {
    checkedCount += 1;
    if (name in arts) return false;
  }
  for (const [name, expectedObj] of Object.entries(ledger.updatedArtifacts || {})) {
    checkedCount += 1;
    const curObj = unwrapMvuVal(arts[name]);
    if (!curObj || typeof curObj !== 'object') return false;
    const expWear = Number(unwrapMvuVal(expectedObj?.损耗度) ?? 0);
    const curWear = Number(unwrapMvuVal(curObj?.损耗度) ?? 0);
    const expState = String(unwrapMvuVal(expectedObj?.状态) || '');
    const curState = String(unwrapMvuVal(curObj?.状态) || '');
    if (curWear !== expWear || (expState && curState !== expState)) return false;
  }
  const gongfa = getStatSectionObject(statData, '功法', false) || {};
  for (const name of Object.keys(ledger.grantedArts || {})) {
    checkedCount += 1;
    if (!(name in gongfa)) return false;
  }
  return checkedCount > 0;
};

const applyLedgerToStatDataInPlace = (statData, ledger) => {
  if (!statData || typeof statData !== 'object' || !ledger) {
    return { changed: false, nextExpectedBag: {} };
  }
  let changed = false;
  const nextExpectedBag = { ...(ledger.expectedBag || {}) };
  for (const [k, deltaRaw] of Object.entries(ledger.netBagDeltas || {})) {
    const delta = Math.trunc(Number(deltaRaw || 0));
    if (!delta) continue;
    const cur = readBagItemQty(statData, k);
    const merged = Math.max(0, cur + delta);
    const desc = readBagItemDesc(statData, k) || `${k}（诸天聊天群本层资产）`;
    writeBagItemQty(statData, k, merged, desc);
    nextExpectedBag[k] = merged;
    changed = true;
  }
  const grantedArtifacts = ledger.grantedArtifacts || {};
  const updatedArtifacts = ledger.updatedArtifacts || {};
  const removedArtifactNames = Array.isArray(ledger.removedArtifactNames) ? ledger.removedArtifactNames : [];
  if (
    Object.keys(grantedArtifacts).length > 0 ||
    Object.keys(updatedArtifacts).length > 0 ||
    removedArtifactNames.length > 0
  ) {
    const arts = getStatSectionObject(statData, '器物', true);
    for (const [name, obj] of Object.entries(grantedArtifacts)) {
      if (!(name in arts)) {
        arts[name] = clonePlainData(obj);
        changed = true;
      }
    }
    for (const [name, obj] of Object.entries(updatedArtifacts)) {
      if (name && obj) {
        arts[name] = clonePlainData(obj);
        changed = true;
      }
    }
    for (const name of removedArtifactNames) {
      if (name && name in arts) {
        delete arts[name];
        changed = true;
      }
    }
  }
  const grantedArts = ledger.grantedArts || {};
  if (Object.keys(grantedArts).length > 0) {
    const gongfa = getStatSectionObject(statData, '功法', true);
    for (const [name, obj] of Object.entries(grantedArts)) {
      if (!(name in gongfa)) {
        gongfa[name] = clonePlainData(obj);
        changed = true;
      }
    }
  }
  if (changed) {
    sanitizeStatDataForZod(statData);
  }
  return { changed, nextExpectedBag };
};

const pruneScopedFloorMap = (mapObj, targetChatId, targetFloorNum, hasSwipeSuffix = false) => {
  if (!mapObj || typeof mapObj !== 'object') return { nextMap: {}, removedCount: 0 };
  const nextMap = { ...mapObj };
  let removedCount = 0;
  for (const key of Object.keys(nextMap)) {
    let chatPart = '';
    let floorPart = key;
    if (hasSwipeSuffix) {
      const parts = key.split('::');
      if (parts.length >= 3) {
        floorPart = parts[parts.length - 2];
        chatPart = parts.slice(0, -2).join('::');
      }
    } else if (key.includes('::')) {
      const sepIdx = key.lastIndexOf('::');
      chatPart = key.slice(0, sepIdx);
      floorPart = key.slice(sepIdx + 2);
    }
    if (targetChatId && chatPart && chatPart !== targetChatId) continue;
    const fNum = floorPart === 'latest' ? targetFloorNum : Number(floorPart);
    if (Number.isFinite(fNum) && fNum >= targetFloorNum) {
      delete nextMap[key];
      removedCount += 1;
    }
  }
  return { nextMap, removedCount };
};

const isFortuneInactiveOrSuppressed = (item) => {
  if (!item || typeof item !== 'object') return false;
  const sup = String(unwrapMvuVal(item?.压制状态) || '').trim();
  if (sup && sup !== '正常' && /压制|封印|受损|禁锢|失效|禁用/.test(sup)) return true;
  const use = String(unwrapMvuVal(item?.使用状态) || unwrapMvuVal(item?.状态) || '').trim();
  if (use && /未激活|已耗尽|失效|封印|禁用/.test(use)) return true;
  return false;
};

const resolveGroupSealText = (stat) => {
  const qy = unwrapMvuVal(stat?.主角?.气运);
  if (qy && typeof qy === 'object') {
    for (const [k, raw] of Object.entries(qy)) {
      if (!k || k.startsWith('$')) continue;
      if (/^真[·・.\-\s]*诸天聊天群$/.test(k.trim()) && !isFortuneInactiveOrSuppressed(unwrapMvuVal(raw))) {
        return { text: '逆天·真仙', isTrueGrade: true };
      }
    }
  }
  return { text: '诸天', isTrueGrade: false };
};

export default {
  id: 'xiuzhen-chat-group',
  version: '1.3.0',
  title: '诸天聊天群',
  icon: '💬',
  side: 'user',
  matchFortunes: ['真·诸天聊天群', '诸天聊天群'],
  foldUserHeaderBlocks: true,

  css: `
    .dyw-xzcg,
    .dyw-xzcg *,
    .dyw-xzcg-modal,
    .dyw-xzcg-modal * {
      box-sizing: border-box;
      min-width: 0;
    }

    /* Self-contained Big-Screen wide modal card inside ShadowRoot (Desktop & iPad)
       Note: hudRenderer appends .nyp-widget-submodal-mask as a sibling of .nyp-wrap.is-desktop-mode inside .nyp-hud-scroll */
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group-bigscreen"] .nyp-widget-submodal-card,
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group"][data-xzcg-bigscreen="1"] .nyp-widget-submodal-card,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group-bigscreen"] .nyp-widget-submodal-card,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group"][data-xzcg-bigscreen="1"] .nyp-widget-submodal-card {
      width: min(96%, 1040px);
      max-width: 1040px;
      height: min(92%, 740px);
      max-height: 92%;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group"][data-xzcg-bigscreen="1"] .nyp-widget-submodal-body,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group"][data-xzcg-bigscreen="1"] .nyp-widget-submodal-body {
      padding: 10px 12px 12px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    /* Mobile: strictly disable backdrop-filter on widget submodal mask for smooth performance */
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group"],
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group-bigscreen"],
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group"],
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="xiuzhen-chat-group-bigscreen"] {
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      background: rgba(4, 10, 9, 0.86);
    }

    /* Root container (inherits host --nyp-* theme tokens across all 4 light/dark themes) */
    .dyw-xzcg {
      width: 100%;
      max-width: 100%;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 9px;
      border-radius: 10px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.30));
      background:
        radial-gradient(ellipse 72% 40% at 15% 0%, rgba(226, 194, 133, 0.08) 0%, transparent 70%),
        linear-gradient(180deg, var(--nyp-bg1, rgba(13, 31, 29, 0.96)) 0%, var(--nyp-bg2, rgba(8, 20, 19, 0.98)) 100%);
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.14), 0 6px 18px rgba(0, 0, 0, 0.28);
      color: var(--nyp-ivory, var(--nyp-text-main, #ebe6dd));
      font-size: 12.5px;
      line-height: 1.5;
      overflow-x: hidden;
    }
    .dyw-xzcg.is-big-shell {
      flex: 1 1 auto;
      min-height: 0;
      padding: 0;
      border: none;
      background: transparent;
      box-shadow: none;
      gap: 10px;
    }

    /* Top Header Plaque */
    .dyw-xzcg-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding: 4px 6px 7px;
      border-radius: 8px 8px 0 0;
      background: linear-gradient(90deg, rgba(226, 194, 133, 0.08) 0%, rgba(90, 210, 186, 0.04) 65%, transparent 100%);
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.22));
    }
    .dyw-xzcg-brand {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .dyw-xzcg-crest {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(145deg, rgba(226, 194, 133, 0.18), rgba(90, 210, 186, 0.10));
      border: 1px solid rgba(226, 194, 133, 0.36);
      flex-shrink: 0;
    }
    .dyw-xzcg-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 15px;
      font-weight: 700;
      color: var(--nyp-gold, #f6e3ba);
      letter-spacing: 0.04em;
    }
    .dyw-xzcg-seal {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 1px 6px;
      border-radius: 4px;
      border: 1px solid rgba(242, 186, 134, 0.5);
      background: linear-gradient(180deg, #9b2620 0%, #6d1713 100%);
      color: #fde9c9;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.3;
      max-width: 100%;
    }
    .dyw-xzcg-seal.is-normal {
      border-color: var(--nyp-border, rgba(226, 194, 133, 0.42));
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.16));
      color: var(--nyp-gold, #f5e2ba);
    }
    .dyw-xzcg-channel-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 1px 6px;
      border-radius: 4px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32));
      background: var(--nyp-card, rgba(16, 36, 33, 0.85));
      color: var(--nyp-muted, #c9dad4);
      font-size: 12px;
      font-weight: 600;
      line-height: 1.35;
      max-width: 100%;
    }
    .dyw-xzcg-channel-badge.is-extra {
      border-color: var(--nyp-jade, rgba(90, 210, 186, 0.5));
      color: var(--nyp-jade, #aef5e7);
    }
    .dyw-xzcg-header-ops {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .dyw-xzcg-points-tag {
      font-size: 12px;
      color: var(--nyp-muted, #c8d8d2);
      font-variant-numeric: tabular-nums;
    }
    .dyw-xzcg-pending-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      width: 100%;
      padding: 6px 9px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32));
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.1));
      color: var(--nyp-gold, #f5e2ba);
      font-size: 12px;
    }

    /* Channel Tabs: Desktop 5-tab underline bar vs Mobile capsule bar */
    .dyw-xzcg-tabs-desktop {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.2));
      padding-bottom: 4px;
    }
    .is-mobile-mode .dyw-xzcg-tabs-desktop {
      display: none;
    }
    .dyw-xzcg-tab-desk {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 8px;
      min-height: 32px;
      border: 1px solid transparent;
      border-bottom: 2px solid transparent;
      border-radius: 6px 6px 0 0;
      background: transparent;
      color: var(--nyp-muted, #b4c4be);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
    }
    .dyw-xzcg-tab-desk:hover {
      color: var(--nyp-gold, #f5e2ba);
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.08));
    }
    .dyw-xzcg-tab-desk.is-active {
      color: var(--nyp-gold, #f8e5bd);
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.14));
      border-bottom-color: var(--nyp-accent, var(--nyp-gold, #e6c17a));
    }

    .dyw-xzcg-tabs-mobile {
      display: none;
    }
    .is-mobile-mode .dyw-xzcg-tabs-mobile {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
    }
    .dyw-xzcg-capsule-row {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
      padding: 4px;
      border-radius: 22px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.36));
      background: var(--nyp-card, rgba(7, 17, 16, 0.85));
      width: 100%;
    }
    .dyw-xzcg-capsule-btn {
      flex: 1 1 72px;
      min-height: 36px;
      padding: 4px 10px;
      border: none;
      border-radius: 18px;
      background: transparent;
      color: var(--nyp-muted, #c9d7d2);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .dyw-xzcg-capsule-btn.is-active {
      background: linear-gradient(180deg, #ecd096 0%, #c99d56 100%);
      color: #1f160c;
    }
    .dyw-xzcg-mob-subrow {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .dyw-xzcg-unread {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 9px;
      background: #c6362c;
      color: #fff6ec;
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }

    /* Group Roster Accordion Bar */
    .dyw-xzcg-roster-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22));
      background: var(--nyp-card, rgba(16, 36, 33, 0.84));
      color: var(--nyp-gold, #f2dfb7);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
    }
    .dyw-xzcg-roster-bar:hover {
      border-color: var(--nyp-accent, rgba(226, 194, 133, 0.48));
    }
    .dyw-xzcg-roster-left {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .dyw-xzcg-roster-drawer {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 8px;
      max-height: 150px;
      overflow-y: auto;
      border-radius: 8px;
      border: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.18));
      background: var(--nyp-card, rgba(8, 20, 19, 0.78));
    }
    .dyw-xzcg-member-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 8px;
      min-height: 32px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22));
      background: var(--nyp-bg1, rgba(17, 37, 34, 0.8));
      color: var(--nyp-ivory, var(--nyp-text-main, #e6e0d4));
      font-size: 12px;
      cursor: pointer;
    }
    .dyw-xzcg-member-chip:hover {
      border-color: var(--nyp-accent, rgba(226, 194, 133, 0.5));
      background: var(--nyp-topbar-bg, rgba(25, 50, 46, 0.9));
    }

    /* Main Scrollable Feed */
    .dyw-xzcg-feed {
      display: flex;
      flex-direction: column;
      gap: 9px;
      width: 100%;
      max-height: 290px;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 4px 3px;
      scrollbar-width: thin;
      scrollbar-color: rgba(226, 194, 133, 0.34) transparent;
    }
    .dyw-xzcg-feed::-webkit-scrollbar,
    .dyw-xzcg-subview::-webkit-scrollbar,
    .dyw-xzcg-big-col::-webkit-scrollbar,
    .dyw-xzcg-roster-drawer::-webkit-scrollbar {
      width: 5px;
    }
    .dyw-xzcg-feed::-webkit-scrollbar-thumb,
    .dyw-xzcg-subview::-webkit-scrollbar-thumb,
    .dyw-xzcg-big-col::-webkit-scrollbar-thumb,
    .dyw-xzcg-roster-drawer::-webkit-scrollbar-thumb {
      border-radius: 999px;
      background: rgba(226, 194, 133, 0.34);
    }
    .dyw-xzcg.is-big-shell .dyw-xzcg-feed {
      flex: 1 1 auto;
      max-height: none;
      min-height: 0;
      padding-right: 5px;
    }

    /* Message Row */
    .dyw-xzcg-msg {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      width: 100%;
    }
    .dyw-xzcg-msg.is-self {
      flex-direction: row-reverse;
    }
    .dyw-xzcg-avatar {
      flex: 0 0 38px;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 1.5px solid var(--nyp-border, rgba(226, 194, 133, 0.62));
      box-shadow: 0 0 0 2px rgba(9, 18, 16, 0.85), 0 3px 10px rgba(0, 0, 0, 0.35);
      background: radial-gradient(circle at 30% 25%, var(--nyp-bg2, #244842) 0%, var(--nyp-bg1, #102320) 100%);
      color: var(--nyp-gold, #f6e2b8);
      font-family: "Noto Serif SC", serif;
      font-size: 14.5px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      overflow: hidden;
      padding: 0;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .dyw-xzcg-avatar:hover {
      transform: scale(1.05);
      border-color: var(--nyp-gold, #f6e2b8);
    }
    .dyw-xzcg-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .dyw-xzcg-msg-col {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 5px;
      align-items: flex-start;
    }
    .dyw-xzcg-msg.is-self .dyw-xzcg-msg-col {
      align-items: flex-end;
    }
    .dyw-xzcg-sender-line {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 12px;
    }
    .dyw-xzcg-sender-name {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--nyp-ivory, var(--nyp-text-main, #e8dec8));
    }
    .dyw-xzcg-rank-stamp {
      display: inline-flex;
      align-items: center;
      padding: 0 5px;
      border-radius: 3px;
      border: 1px solid rgba(238, 165, 118, 0.5);
      background: rgba(138, 30, 26, 0.88);
      color: #fce6c5;
      font-size: 12px;
      line-height: 1.35;
    }
    .dyw-xzcg-time-text {
      font-size: 12px;
      color: var(--nyp-muted, #8ea7a1);
      font-variant-numeric: tabular-nums;
    }

    /* Xuan-paper Cream Bubble & Hero Pine-Gold Bubble */
    .dyw-xzcg-bubble {
      max-width: 100%;
      padding: 8px 12px;
      border-radius: 4px 12px 12px 12px;
      background: linear-gradient(180deg, #f5ead2 0%, #e8d6b4 100%);
      border: 1px solid rgba(217, 178, 110, 0.78);
      box-shadow: inset 0 1px 0 rgba(255, 252, 240, 0.65), 0 3px 10px rgba(0, 0, 0, 0.22);
      color: #241b12;
      font-size: 12.5px;
      font-weight: 500;
      line-height: 1.54;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-xzcg-msg.is-self .dyw-xzcg-bubble {
      border-radius: 12px 4px 12px 12px;
      background: linear-gradient(180deg, var(--nyp-card, rgba(31, 68, 60, 0.96)) 0%, var(--nyp-bg2, rgba(19, 46, 41, 0.98)) 100%);
      border-color: var(--nyp-border, rgba(226, 194, 133, 0.48));
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.14), 0 3px 10px rgba(0, 0, 0, 0.25);
      color: var(--nyp-ivory, var(--nyp-text-main, #f4ebd8));
    }

    .dyw-xzcg-sys-note {
      width: 100%;
      text-align: center;
      padding: 5px 10px;
      border-radius: 6px;
      background: linear-gradient(90deg, transparent 0%, var(--nyp-topbar-bg, rgba(226, 194, 133, 0.10)) 25%, var(--nyp-topbar-bg, rgba(226, 194, 133, 0.10)) 75%, transparent 100%);
      border: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.18));
      color: var(--nyp-muted, #c8d4cf);
      font-size: 12px;
      word-break: break-word;
    }

    /* Yaochi Red Packet Card (Cinnabar + Silk Gold) */
    .dyw-xzcg-packet-card {
      width: 100%;
      max-width: 100%;
      border-radius: 10px;
      border: 1.5px solid rgba(239, 191, 112, 0.82);
      background:
        radial-gradient(circle at 85% 20%, rgba(255, 206, 115, 0.26) 0%, transparent 55%),
        radial-gradient(circle at 18% 85%, rgba(255, 176, 86, 0.20) 0%, transparent 50%),
        linear-gradient(135deg, #7c1512 0%, #b3261b 50%, #6d100e 100%);
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      box-shadow: inset 0 1px 0 rgba(255, 232, 180, 0.28), 0 6px 18px rgba(0, 0, 0, 0.36);
      transition: transform 0.16s ease, box-shadow 0.16s ease;
    }
    .dyw-xzcg-packet-card:hover {
      transform: translateY(-1px);
      box-shadow: inset 0 1px 0 rgba(255, 232, 180, 0.34), 0 8px 22px rgba(0, 0, 0, 0.44);
    }
    .dyw-xzcg-packet-card.is-opened {
      border-color: rgba(226, 194, 133, 0.42);
      background: linear-gradient(135deg, #4b1817 0%, #62201d 55%, #3d1312 100%);
    }
    .dyw-xzcg-packet-art {
      flex: 0 0 58px;
      width: 58px;
      height: 58px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .dyw-xzcg-packet-body {
      flex: 1 1 150px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .dyw-xzcg-packet-title {
      font-size: 15px;
      font-weight: 700;
      color: #fde8b2;
      letter-spacing: 0.04em;
      word-break: break-word;
    }
    .dyw-xzcg-packet-sub {
      font-size: 12px;
      color: #f8d4bc;
      word-break: break-word;
    }
    .dyw-xzcg-packet-btn {
      align-self: flex-start;
      min-height: 34px;
      padding: 5px 14px;
      border-radius: 18px;
      border: 1px solid #fff0c4;
      background: linear-gradient(180deg, #f6dc9c 0%, #d4a353 100%);
      color: #341b0b;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s ease, filter 0.15s ease;
    }
    .dyw-xzcg-packet-btn:hover {
      filter: brightness(1.06);
    }
    .dyw-xzcg-packet-card.is-opened .dyw-xzcg-packet-btn {
      border-color: rgba(235, 200, 136, 0.45);
      background: rgba(235, 200, 136, 0.16);
      color: #f3dfb6;
    }

    /* Mystic Treasure Appraisal Card (Celadon Sword Aura) */
    .dyw-xzcg-treasure-card {
      width: 100%;
      max-width: 100%;
      border-radius: 10px;
      border: 1.5px solid rgba(112, 212, 201, 0.58);
      background:
        radial-gradient(circle at 22% 50%, rgba(74, 218, 224, 0.26) 0%, transparent 56%),
        radial-gradient(circle at 86% 24%, rgba(226, 194, 133, 0.20) 0%, transparent 48%),
        linear-gradient(135deg, #0b2229 0%, #103842 52%, #0a1e25 100%);
      box-shadow: inset 0 1px 0 rgba(169, 230, 224, 0.22), 0 5px 16px rgba(0, 0, 0, 0.3);
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      cursor: pointer;
      text-align: left;
      transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    }
    .dyw-xzcg-treasure-card:hover {
      border-color: rgba(229, 195, 137, 0.78);
      transform: translateY(-1px);
      box-shadow: inset 0 1px 0 rgba(229, 195, 137, 0.28), 0 8px 20px rgba(0, 0, 0, 0.38);
    }
    .dyw-xzcg-treasure-art {
      flex: 0 0 64px;
      width: 64px;
      height: 54px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .dyw-xzcg-treasure-body {
      flex: 1 1 150px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .dyw-xzcg-treasure-title {
      font-size: 14px;
      font-weight: 700;
      color: #f4e3bc;
      word-break: break-word;
    }
    .dyw-xzcg-treasure-meta {
      font-size: 12px;
      color: #a9e6e0;
      word-break: break-word;
    }

    /* Bottom Action Strip & Composer */
    .dyw-xzcg-tools {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      padding-top: 6px;
      border-top: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.18));
    }
    .dyw-xzcg-tool-group {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .dyw-xzcg-tool-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 36px;
      padding: 5px 10px;
      border-radius: 18px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.36));
      background: var(--nyp-card, rgba(15, 34, 31, 0.9));
      color: var(--nyp-gold, #f4e4c2);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .dyw-xzcg-tool-btn:hover {
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.18));
      border-color: var(--nyp-accent, rgba(226, 194, 133, 0.62));
    }
    .is-mobile-mode .dyw-xzcg-tool-btn {
      min-height: 40px;
      flex: 1 1 auto;
    }

    /* Buffer-Only Toggle Switch */
    .dyw-xzcg-switch-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 4px 10px;
      border-radius: 18px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.3));
      background: var(--nyp-card, rgba(12, 28, 26, 0.9));
      color: var(--nyp-ivory, var(--nyp-text-main, #dce5e0));
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .is-mobile-mode .dyw-xzcg-switch-btn {
      min-height: 40px;
    }
    .dyw-xzcg-switch-track {
      width: 32px;
      height: 18px;
      border-radius: 9px;
      background: rgba(128, 128, 128, 0.24);
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.42));
      position: relative;
      display: inline-block;
      flex: 0 0 auto;
    }
    .dyw-xzcg-switch-btn.is-on .dyw-xzcg-switch-track {
      background: var(--nyp-jade, rgba(90, 210, 186, 0.48));
    }
    .dyw-xzcg-switch-knob {
      position: absolute;
      top: 1px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #f8eed7;
      transition: transform 0.15s ease;
    }
    .dyw-xzcg-switch-btn.is-on .dyw-xzcg-switch-knob {
      transform: translateX(13px);
    }

    /* Lotus Quick Drawer */
    .dyw-xzcg-lotus-drawer {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.24));
      background: var(--nyp-card, rgba(10, 24, 22, 0.92));
    }
    .dyw-xzcg-quick-phrases {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    /* Bottom Composer Row */
    .dyw-xzcg-composer {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      width: 100%;
    }
    .dyw-xzcg-lotus-btn {
      flex: 0 0 38px;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.42));
      background: var(--nyp-card, radial-gradient(circle at 50% 40%, #1d3c36 0%, #0d201d 100%));
      color: var(--nyp-gold, #f3dfb6);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .dyw-xzcg-lotus-btn.is-active {
      border-color: var(--nyp-accent, #f3d28e);
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.22));
    }
    .is-mobile-mode .dyw-xzcg-lotus-btn {
      flex: 0 0 40px;
      width: 40px;
      height: 40px;
    }
    .dyw-xzcg-input {
      flex: 1 1 130px;
      width: 100%;
      min-height: 38px;
      padding: 6px 11px;
      border-radius: 19px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.34));
      background: var(--nyp-card, rgba(7, 16, 15, 0.9));
      color: var(--nyp-ivory, var(--nyp-text-main, #f1eadc));
      font-size: 12.5px;
      outline: none;
      user-select: text;
      -webkit-user-select: text;
      pointer-events: auto;
    }
    .dyw-xzcg-input:focus {
      border-color: var(--nyp-accent, rgba(235, 200, 130, 0.72));
    }
    .is-mobile-mode .dyw-xzcg-input {
      min-height: 40px;
    }
    .dyw-xzcg-send-btn {
      flex: 0 0 auto;
      min-height: 38px;
      padding: 6px 14px;
      border-radius: 19px;
      border: 1px solid #f7e4b6;
      background: linear-gradient(180deg, #ecd094 0%, #c89a4d 100%);
      color: #21160b;
      font-size: 12.5px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      cursor: pointer;
    }
    .dyw-xzcg-send-btn:hover {
      filter: brightness(1.06);
    }
    .dyw-xzcg-send-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
      filter: none;
    }
    .is-mobile-mode .dyw-xzcg-send-btn {
      min-height: 40px;
    }
    .dyw-xzcg-typing-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 7px;
      flex-wrap: wrap;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--nyp-jade, rgba(90, 210, 186, 0.34));
      background: var(--nyp-card, rgba(14, 34, 32, 0.88));
      color: var(--nyp-jade, #b7efe3);
      font-size: 12px;
      font-weight: 600;
      word-break: break-word;
    }
    .dyw-xzcg-typing-left {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .dyw-xzcg-cancel-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 28px;
      padding: 3px 9px;
      border-radius: 6px;
      border: 1px solid rgba(235, 130, 120, 0.52);
      background: rgba(145, 36, 30, 0.28);
      color: #ffd7d0;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .dyw-xzcg-cancel-btn:hover {
      background: rgba(175, 46, 38, 0.42);
    }
    .dyw-xzcg-typing-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--nyp-jade, #6ee7cf);
      flex: 0 0 auto;
      animation: dyw-xzcg-pulse 1.2s ease-in-out infinite;
    }
    @keyframes dyw-xzcg-pulse {
      0%, 100% { opacity: 0.35; transform: scale(0.88); }
      50% { opacity: 1; transform: scale(1.12); }
    }

    /* Secondary Sub-Views (World Bounties, Sect Sign-in, Members, Inbox) */
    .dyw-xzcg-subview {
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: 100%;
      max-height: 390px;
      overflow-y: auto;
      overflow-x: hidden;
    }
    .dyw-xzcg.is-big-shell .dyw-xzcg-subview {
      flex: 1 1 auto;
      max-height: none;
      min-height: 0;
    }
    .dyw-xzcg-card {
      width: 100%;
      border-radius: 9px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22));
      background: var(--nyp-card, rgba(13, 29, 27, 0.84));
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .dyw-xzcg-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .dyw-xzcg-card-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--nyp-gold, #f4e2bc);
      word-break: break-word;
    }
    .dyw-xzcg-muted {
      font-size: 12px;
      color: var(--nyp-muted, #a6bcb5);
      word-break: break-word;
    }
    .dyw-xzcg-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 34px;
      padding: 5px 11px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.36));
      background: var(--nyp-topbar-bg, rgba(226, 194, 133, 0.14));
      color: var(--nyp-gold, #f6e6c2);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .dyw-xzcg-btn:hover {
      border-color: var(--nyp-accent, rgba(226, 194, 133, 0.6));
      filter: brightness(1.06);
    }
    .dyw-xzcg-btn.is-jade {
      border-color: var(--nyp-jade, rgba(90, 210, 186, 0.44));
      background: var(--nyp-card, rgba(90, 210, 186, 0.14));
      color: var(--nyp-jade, #cbf7ee);
    }
    .dyw-xzcg-btn.is-gold {
      border-color: #f4dfae;
      background: linear-gradient(180deg, #ebd094 0%, #c6984d 100%);
      color: #21160b;
    }
    .dyw-xzcg-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .is-mobile-mode .dyw-xzcg-btn {
      min-height: 40px;
    }
    .dyw-xzcg-btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: auto;
      padding-top: 2px;
    }

    /* Big-Screen Multi-Column Grid (Desktop & iPad / Mobile 1-col) */
    .dyw-xzcg-big-layout {
      display: grid;
      gap: 10px;
      width: 100%;
      flex: 1 1 auto;
      min-height: 0;
    }
    .is-desktop-mode .dyw-xzcg-big-layout {
      grid-template-columns: 184px minmax(0, 1fr);
      overflow: hidden;
    }
    .is-desktop-mode .dyw-xzcg-big-layout.has-drawer {
      grid-template-columns: 158px minmax(0, 1fr) 264px;
    }
    @media (max-width: 860px) {
      .is-desktop-mode .dyw-xzcg-big-layout {
        grid-template-columns: 146px minmax(0, 1fr);
      }
      .is-desktop-mode .dyw-xzcg-big-layout.has-drawer {
        grid-template-columns: minmax(0, 1fr) 240px;
      }
      .is-desktop-mode .dyw-xzcg-big-layout.has-drawer .dyw-xzcg-big-rail {
        display: none;
      }
    }
    .is-mobile-mode .dyw-xzcg-big-layout {
      grid-template-columns: minmax(0, 1fr);
      overflow-y: auto;
    }
    .dyw-xzcg-big-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 0;
      border-radius: 9px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22));
      background: var(--nyp-card, rgba(11, 25, 23, 0.90));
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.08);
      padding: 10px;
      overflow-y: auto;
      overflow-x: hidden;
      scrollbar-width: thin;
      scrollbar-color: rgba(226, 194, 133, 0.34) transparent;
    }
    .is-mobile-mode .dyw-xzcg-big-rail {
      display: none;
    }

    /* Left Immortal Rail inside Big-Screen Modal */
    .dyw-xzcg-rail-card {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.22));
      background: linear-gradient(135deg, var(--nyp-bg2, rgba(20, 44, 40, 0.92)) 0%, var(--nyp-bg1, rgba(11, 26, 24, 0.94)) 100%);
      color: var(--nyp-ivory, var(--nyp-text-main, #f2e4c7));
      cursor: pointer;
      text-align: left;
      width: 100%;
      transition: border-color 0.15s ease, transform 0.14s ease;
    }
    .dyw-xzcg-rail-card:hover {
      border-color: var(--nyp-accent, rgba(235, 200, 130, 0.62));
      transform: translateX(2px);
    }

    /* Responsive Shop & World & Member Grids */
    .dyw-xzcg-shop-grid,
    .dyw-xzcg-card-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      width: 100%;
    }
    .dyw-xzcg.is-big-shell .dyw-xzcg-shop-grid,
    .dyw-xzcg.is-big-shell .dyw-xzcg-card-grid {
      grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      gap: 9px;
      align-items: stretch;
    }
    .dyw-xzcg-shop-grid .dyw-xzcg-card,
    .dyw-xzcg-card-grid .dyw-xzcg-card {
      height: 100%;
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.06);
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .dyw-xzcg-shop-grid .dyw-xzcg-card:hover,
    .dyw-xzcg-card-grid .dyw-xzcg-card:hover {
      border-color: var(--nyp-accent, rgba(226, 194, 133, 0.5));
      box-shadow: inset 0 1px 0 rgba(246, 226, 184, 0.12), 0 4px 12px rgba(0, 0, 0, 0.25);
    }
    .dyw-xzcg-shop-card {
      border-left-width: 3px;
    }
    .dyw-xzcg-shop-card.is-cat-help {
      border-left-color: rgba(242, 164, 114, 0.78);
      background: linear-gradient(135deg, rgba(145, 36, 30, 0.18) 0%, var(--nyp-card, rgba(13, 29, 27, 0.88)) 52%);
    }
    .dyw-xzcg-shop-card.is-cat-art {
      border-left-color: rgba(178, 157, 242, 0.72);
    }
    .dyw-xzcg-shop-card.is-cat-artifact {
      border-left-color: rgba(226, 194, 133, 0.72);
    }
    .dyw-xzcg-shop-card.is-cat-pill {
      border-left-color: rgba(90, 210, 186, 0.68);
    }
    .dyw-xzcg-shop-title-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .dyw-xzcg-shop-ico {
      width: 20px;
      height: 20px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(226, 194, 133, 0.12);
      border: 1px solid rgba(226, 194, 133, 0.28);
      color: var(--nyp-gold, #f4e2bc);
      flex-shrink: 0;
    }

    /* Form controls inside SubModal or Big-Screen side drawer */
    .dyw-xzcg-modal {
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      font-size: 12.5px;
      color: var(--nyp-ivory, var(--nyp-text-main, #ebe6dd));
    }
    .dyw-xzcg-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
    }
    .dyw-xzcg-label {
      font-size: 12px;
      color: var(--nyp-muted, #b4c8c1);
      font-weight: 600;
    }
    .dyw-xzcg-select,
    .dyw-xzcg-field-input {
      width: 100%;
      min-height: 36px;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.3));
      background: var(--nyp-card, rgba(7, 16, 15, 0.92));
      color: var(--nyp-ivory, var(--nyp-text-main, #f2eadb));
      font-size: 12.5px;
      outline: none;
      user-select: text;
      -webkit-user-select: text;
      pointer-events: auto;
    }
    .dyw-xzcg-stones-mini {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(78px, 1fr));
      gap: 6px;
      width: 100%;
    }
    .dyw-xzcg-stone-pill {
      padding: 6px 8px;
      border-radius: 7px;
      border: 1px solid var(--nyp-topbar-border, rgba(226, 194, 133, 0.22));
      border-top-width: 2px;
      background: var(--nyp-bg1, rgba(7, 16, 15, 0.76));
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .dyw-xzcg-stone-pill.is-stone-0 { border-top-color: rgba(158, 181, 176, 0.65); }
    .dyw-xzcg-stone-pill.is-stone-1 { border-top-color: rgba(90, 210, 186, 0.72); }
    .dyw-xzcg-stone-pill.is-stone-2 { border-top-color: rgba(178, 157, 242, 0.75); }
    .dyw-xzcg-stone-pill.is-stone-3 { border-top-color: rgba(226, 194, 133, 0.85); }
    .dyw-xzcg-stone-pill.is-stone-4 { border-top-color: rgba(242, 154, 104, 0.90); }
    .dyw-xzcg-stone-num {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--nyp-gold, #f4dfae);
      font-variant-numeric: tabular-nums;
    }
    .dyw-xzcg-shop-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      width: 100%;
    }
    .dyw-xzcg-shop-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.28));
      background: var(--nyp-card, rgba(16, 36, 33, 0.72));
      color: var(--nyp-muted, #c8d8d2);
      font-size: 12px;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .dyw-xzcg-shop-pill:hover {
      border-color: rgba(226, 194, 133, 0.56);
      color: var(--nyp-ivory, #EEF2EC);
    }
    .dyw-xzcg-shop-pill.is-active {
      border-color: var(--nyp-gold, #e7c67f);
      background: linear-gradient(180deg, rgba(226, 194, 133, 0.28) 0%, rgba(182, 136, 62, 0.2) 100%);
      color: var(--nyp-gold, #f6e3ba);
      font-weight: 700;
    }
    .dyw-xzcg-kind-badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11.5px;
      font-weight: 600;
      border: 1px solid var(--nyp-border, rgba(226, 194, 133, 0.32));
      background: var(--nyp-bg1, rgba(12, 28, 26, 0.75));
      color: var(--nyp-gold, #f1d9a2);
    }
    .dyw-xzcg-kind-badge.is-help {
      border-color: rgba(242, 186, 134, 0.55);
      background: linear-gradient(180deg, rgba(155, 38, 32, 0.5) 0%, rgba(109, 23, 19, 0.45) 100%);
      color: #fde9c9;
    }
    .dyw-xzcg-kind-badge.is-owned {
      border-color: var(--nyp-jade, rgba(90, 210, 186, 0.5));
      color: var(--nyp-jade, #aef5e7);
    }

    /* Tablet / iPad Touch Ergonomics */
    .is-tablet-mode .dyw-xzcg-btn,
    .is-tablet-mode .dyw-xzcg-tool-btn,
    .is-tablet-mode .dyw-xzcg-shop-pill,
    .is-tablet-mode .dyw-xzcg-tab-desk {
      min-height: 36px;
    }
  `,

  getBadge(bridge) {
    const st = bridge.getWidgetState() || {};
    const pending = bridge.getPendingActions();
    if (pending.length > 0) return String(pending.length);
    const msgs = Array.isArray(st?.messages) ? st.messages : [];
    const unopened = msgs.filter((m) => m && m.type === 'redpacket' && !m.opened).length;
    if (unopened > 0) return String(unopened);
    const unread = Number(st?.unreadCount || 0);
    return unread > 0 ? String(unread) : null;
  },

  mount(rootEl, initialBridge, initialCtx) {
    let bridge = initialBridge;
    let liveCtx = initialCtx && typeof initialCtx === 'object' ? initialCtx : {};
    const STONE_KEYS = ['下品灵石', '中品灵石', '上品灵石', '极品灵石', '仙灵石'];
    const SHOP_CATEGORIES = [
      { id: 'all', label: '全部' },
      { id: '功法', label: '功法秘典' },
      { id: '灵石', label: '灵石仙资' },
      { id: '丹药', label: '丹药灵材' },
      { id: '器物', label: '法宝器物' },
      { id: '符箓', label: '符箓杂物' },
      { id: '帮助', label: '大佬帮助' },
    ];

    const CORE_MEMBERS = [
      {
        name: '荒天帝',
        title: '仙帝',
        realm: '独断万古·仙帝',
        sect: '九天十地·荒天庭',
        bio: '独断万古的绝世强者，爱在群里吹牛聊吃兽奶与烤凶兽，兴起时随手发出的雷劫液红包皆是逆天造化。',
        glyph: '荒',
      },
      {
        name: '叶天帝',
        title: '天帝',
        realm: '红尘仙·天庭之主',
        sect: '遮天宇宙·天庭',
        bio: '镇压世间一切敌的叶天帝，最爱在群里与荒天帝、黑皇互相拆台打屁，随手丢出的悟道古茶叶可助人破境。',
        glyph: '叶',
      },
      {
        name: '狠人大帝',
        title: '女帝',
        realm: '红尘仙·荒古女帝',
        sect: '荒古禁地',
        bio: '风华绝代、惜字如金的绝世女帝，平日多在群中静观，唯见奇珍剑胎或逆天因果时才偶露一语。',
        glyph: '狠',
      },
      {
        name: '无始大帝',
        title: '大帝',
        realm: '仙道绝巅·背对众生',
        sect: '紫山·无始道统',
        bio: '仙路尽头谁为峰，一见无始道成空。偶尔在群里晒出无始钟道纹残片，顺带吐槽黑皇又在外头惹祸。',
        glyph: '始',
      },
      {
        name: '韩天尊',
        title: '道祖',
        realm: '时间道祖·大罗巅峰',
        sect: '人界·黄枫谷旧脉',
        bio: '谨慎稳健的跨界老怪，逢红包必抢、逢宝必砍价，常在群里收购千年灵药并传授保命跑路心得。',
        glyph: '韩',
      },
      {
        name: '九天玄女',
        title: '真仙',
        realm: '真仙后期',
        sect: '瑶池仙宫',
        bio: '掌瑶池琼浆与玄门阵道，性情温雅，常在群内发放瑶池灵石红包提携跨界后辈。',
        glyph: '玄',
      },
      {
        name: '方源',
        title: '仙尊',
        realm: '九转炼道尊者',
        sect: '蛊界·天地一家大爱盟',
        bio: '满口“大爱无疆、以德服人”的极度理智利己尊者，爱算计利益得失、兜售奇门蛊虫，常与韩天尊一唱一和。',
        glyph: '方',
      },
      {
        name: '炎帝萧炎',
        title: '炎帝',
        realm: '斗帝·无尽火域之主',
        sect: '大千世界·无尽火域',
        bio: '热血仗义的异火炼药宗师，常挂“三十年河东三十年河西”与佛怒火莲梗，爱高价收珍稀灵药、帮小辈点评丹药火候。',
        glyph: '炎',
      },
      {
        name: '王林',
        title: '古神',
        realm: '踏天境·古神之尊',
        sect: '仙罡大陆·顺逆道统',
        bio: '沉默寡言、杀伐果断、念头通达，听闻有人遭欺辱或灭门纠葛便淡然留下一句“顺为凡，逆则仙，杀个痛快便是”。',
        glyph: '林',
      },
      {
        name: '孟奇',
        title: '彼岸',
        realm: '彼岸境·一世之尊',
        sect: '真实界·玉虚宫',
        bio: '爱玩梗吐槽的穿越者刀客前辈，精通八九玄功与阿难破戒刀，最擅插科打诨、精准拆台诸天套路。',
        glyph: '孟',
      },
      {
        name: '白小纯',
        title: '药主',
        realm: '永恒境·通天道主',
        sect: '永恒仙域',
        bio: '极度怕死惜命却总爱炼制副作用离谱奇葩丹药的炼药狂魔，开口必喊“我只是想长生啊！”。',
        glyph: '白',
      },
      {
        name: '李七夜',
        title: '阴鸦',
        realm: '十三命宫·终极主宰',
        sect: '三仙界·帝统幕后',
        bio: '漫步万古的老怪，张口闭口“顺我者昌，逆我者亡”“当年我也曾指点过某位仙帝”，酷爱讲古与鉴宝。',
        glyph: '夜',
      },
      {
        name: '宋书航',
        title: '霸宋',
        realm: '九幽主宰·玄圣前辈',
        sect: '现代修真·九州一号群',
        bio: '一年速通成圣的现代修真水群奇才，随和热心，常发“前辈好”“注意避雷”，擅长跨界水群与分享玄圣讲法经验。',
        glyph: '航',
      },
      {
        name: '罗峰',
        title: '领主',
        realm: '浑源领主·宇宙之主',
        sect: '吞噬星空·人类族群',
        bio: '出身科技与武道并存的星空宇宙，沉稳重义，习惯用宇宙法则与精神念师视角点评修仙功法，偶会晒出星空重宝。',
        glyph: '罗',
      },
    ];

    const QUICK_PHRASES = [
      '@荒天帝 荒大佬烤太古凶兽算我一份，吹牛打屁我最在行！',
      '@叶天帝 多谢叶天帝造化红包，悟道古茶叶真是逆天机缘！',
      '@韩天尊 韩老魔可有稳健保命法门分享一二？',
      '在下刚闭关出关，诸天各位大佬今日有何逆天奇珍出货？',
      '@炎帝萧炎 炎帝老哥，我这炼丹火候和异火搭配求指点一二！',
      '@方源 @白小纯 两位前辈，一个大爱无疆一个奇丹炸炉，今日群里谁来镇场子？',
    ];

    const DEFAULT_MESSAGES = [
      {
        id: 'seed_msg_1',
        type: 'text',
        sender: '荒天帝',
        rank: '仙帝',
        time: '戌时初',
        text: '刚在界海边烤了头太古遗种，群里哪个小友在线？吹两句牛，本帝心情好再撒波雷劫液造化红包！',
      },
      {
        id: 'seed_pkt_1',
        type: 'redpacket',
        sender: '叶天帝',
        rank: '天帝',
        time: '戌时初',
        packetTitle: '天庭造化红包',
        packetMode: 'lucky',
        targetName: '',
        rewardItem: '下品灵石',
        rewardQty: 120,
        bonusItem: '悟道古茶叶',
        bonusQty: 1,
        opened: false,
        claims: [
          { name: '韩天尊', detail: '88 下品灵石' },
          { name: '荒天帝', detail: '106 下品灵石' },
        ],
      },
      {
        id: 'seed_trs_1',
        type: 'treasure',
        sender: '无始大帝',
        rank: '大帝',
        time: '戌时一刻',
        treasureName: '无始道纹剑胎 · 鉴宝灵卡',
        itemName: '无始道纹剑胎',
        itemKind: '器物',
        grade: '天阶极品',
        artifactType: '剑胚',
        costStone: '上品灵石',
        costQty: 2,
        desc: '沾染一丝无始钟先天道韵的奇异剑胚，温养百年可引动时间剑意。',
        exchanged: false,
      },
    ];

    const DEFAULT_BOUNTIES = [
      {
        id: 'bounty_1',
        publisher: '韩天尊',
        rank: '道祖',
        title: '求购千年寒潭玉露',
        costItem: '寒潭玉露',
        costQty: 1,
        rewardKind: '功法',
        rewardName: '青元剑诀残卷',
        rewardDesc: '韩天尊珍藏的跨界剑道残篇，研习可大幅增幅本命飞剑威力。',
        rewardStone: '下品灵石',
        rewardStoneQty: 220,
        done: false,
      },
      {
        id: 'bounty_2',
        publisher: '荒天帝',
        rank: '仙帝',
        title: '界海十凶雷羽易物',
        costItem: '中品灵石',
        costQty: 10,
        rewardKind: '器物',
        rewardName: '真凰雷火羽',
        rewardDesc: '自太古十凶遗迹拾得的真凰宝羽，护身焚邪、引动天雷两相宜。',
        rewardStone: '',
        rewardStoneQty: 0,
        done: false,
      },
      {
        id: 'bounty_3',
        publisher: '叶天帝',
        rank: '天帝',
        title: '天庭丹阁急收青灵凝元丹',
        costItem: '青灵凝元丹',
        costQty: 1,
        rewardKind: '灵石',
        rewardName: '上品灵石',
        rewardDesc: '叶天帝替天庭小辈高价收购基础灵丹，溢价回馈上品灵石并赠 40 群积分。',
        rewardStone: '上品灵石',
        rewardStoneQty: 4,
        rewardPoints: 40,
        done: false,
      },
    ];

    const POINTS_SHOP = [
      // —— 功法秘典（写入 主角.功法，严格遵循《道渊 v5.7》格式） ——
      {
        id: 'pts_art_taiqing',
        name: '太清养神诀',
        category: '功法',
        kind: '功法',
        costPoints: 60,
        artType: '玄阶-神魂防御秘术',
        desc: '群主亲授的神识吐纳心法，常修可令识海澄明、稳固道心，并在遭逢低阶神魂冲击或心魔扰境时护持灵台不失。',
      },
      {
        id: 'pts_art_dari',
        name: '大日焚天诀',
        category: '功法',
        kind: '功法',
        costPoints: 140,
        artType: '地阶-火系强攻杀伐',
        desc: '源自上古炎阳道统的炽烈攻伐秘典，引火灵力化作大日金焰焚灭阴邪与妖煞，筑基至化神境催动皆具凌厉破防之威。',
      },
      {
        id: 'pts_art_xukongdu',
        name: '九天虚空渡',
        category: '功法',
        kind: '功法',
        costPoints: 160,
        artType: '地阶-空间身法遁术',
        desc: '参悟空间褶皱所创的绝顶遁行身法，催动时身形虚实闪烁、瞬息缩地成寸，是散修遭遇强敌截杀时绝佳的保命脱身法门。',
      },
      {
        id: 'pts_art_wangqing',
        name: '太上忘情真解',
        category: '功法',
        kind: '功法',
        costPoints: 260,
        artType: '天阶-神魂辅助真解',
        desc: '自仙界流落诸天的至高守心奇书，可涤荡心魔劫火、化解情欲迷障与神魂暗伤，并显著拓展神识探测范围与法则悟性。',
      },
      {
        id: 'pts_art_tianlei',
        name: '九大天雷秘术',
        category: '功法',
        kind: '功法',
        costPoints: 300,
        artType: '天阶-雷系强攻杀伐',
        desc: '九霄神雷伐魔秘传，可引动庚金劫雷与辟邪神雷轰杀强敌，对尸魔、阴煞、血修及高阶鬼物皆具备极强克制破灭之效。',
      },

      // —— 灵石仙资（v5.7 优先写入 主角.灵石，兼容旧存档储物袋） ——
      {
        id: 'pts_stone_low',
        name: '下品灵石 ×100',
        category: '灵石',
        kind: '灵石',
        costPoints: 15,
        stoneKey: '下品灵石',
        qty: 100,
        desc: '玄天界炼气期日常闭关与坊市流通的基础灵石，足可支撑十个炼气期标准闭关周期或采买一阶丹符。',
      },
      {
        id: 'pts_stone_mid',
        name: '中品灵石 ×10',
        category: '灵石',
        kind: '灵石',
        costPoints: 35,
        stoneKey: '中品灵石',
        qty: 10,
        desc: '筑基与金丹期常用灵石，灵气精纯百倍于下品灵石，可用于标准闭关、租住中等洞府或坊市购置法宝。',
      },
      {
        id: 'pts_stone_high',
        name: '上品灵石 ×3',
        category: '灵石',
        kind: '灵石',
        costPoints: 65,
        stoneKey: '上品灵石',
        qty: 3,
        desc: '元婴与化神期战略储备灵石，可用于启动超远距离跨洲传送阵、竞拍高阶灵宝或补充大阵灵眼。',
      },
      {
        id: 'pts_stone_top',
        name: '极品灵石 ×1',
        category: '灵石',
        kind: '灵石',
        costPoints: 180,
        stoneKey: '极品灵石',
        qty: 1,
        desc: '玄天界坊市无公开兑换渠道的合体大乘级稀缺灵资，蕴含精纯天地本源灵气，亦可作高阶阵法核心。',
      },
      {
        id: 'pts_stone_immortal',
        name: '仙灵石 ×1',
        category: '灵石',
        kind: '灵石',
        costPoints: 450,
        stoneKey: '仙灵石',
        qty: 1,
        desc: '仙界独有的至高仙道通货，内蕴纯正仙灵之气，凡界大乘修士持之一块即可感悟一丝仙道法则气息。',
      },

      // —— 丹药灵材（对齐《道渊 v5.7》突破丹药与本源灵药体系，写入 主角.储物袋） ——
      {
        id: 'pts_pill_bige',
        name: '辟谷回灵丹 ×3',
        category: '丹药',
        kind: '丹药',
        itemKey: '辟谷回灵丹',
        qty: 3,
        costPoints: 20,
        desc: '一阶修真日常必备灵丹，一粒可辟谷旬月并快速补充丹田灵力、辅助战后调息恢复生机。',
      },
      {
        id: 'pts_pill_zhuji',
        name: '筑基丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '筑基丹',
        qty: 1,
        costPoints: 80,
        desc: '一阶破境硬通货（蒲灵果、玉髓芝炼制），炼气大圆满修为满100后冲击筑基期的唯一硬性破境钥匙。',
      },
      {
        id: 'pts_pill_ningjin',
        name: '凝金丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '凝金丹',
        qty: 1,
        costPoints: 150,
        desc: '二阶破境灵丹（金灵玉髓为主药），筑基大圆满凝结金丹必备，散修坊市流通极少、拍卖行常年天价。',
      },
      {
        id: 'pts_pill_huaying',
        name: '化婴丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '化婴丹',
        qty: 1,
        costPoints: 280,
        desc: '三阶破境奇丹（九曲灵参、造化青莲子炼制），金丹大圆满破丹成婴的宗门丹鼎阁管制秘丹。',
      },
      {
        id: 'pts_pill_shenyou',
        name: '相生神游丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '相生神游丹',
        qty: 1,
        costPoints: 420,
        desc: '四阶破境灵丹（五行灵髓、虚空花炼制），元婴大圆满感悟天地法则碎片、踏入化神期的关键圣药。',
      },
      {
        id: 'pts_pill_xuhe',
        name: '虚合破元丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '虚合破元丹',
        qty: 1,
        costPoints: 620,
        desc: '五阶破境灵丹（空灵晶液为主药，辅以星辰砂、九天雷击木、无根神水），化神大圆满肉身融道、突破炼虚期专属秘丹。',
      },
      {
        id: 'pts_pill_tiangang',
        name: '天罡合体丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '天罡合体丹',
        qty: 1,
        costPoints: 900,
        desc: '六阶破境战略神丹（三元归一果为主药，辅以阳噬金、万年玉髓），炼虚大圆满叩关合体期必备，宗门亦需长老会表决方可动用。',
      },
      {
        id: 'pts_pill_xuling',
        name: '虚灵丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '虚灵丹',
        qty: 1,
        costPoints: 1350,
        desc: '七阶镇宗级破境神丹（九转还魂草根须为主药，辅以血玉参、珑心兰、朱月莲、龙血提），合体大圆满迈入大乘期的无上依仗。',
      },
      {
        id: 'pts_pill_dujie',
        name: '渡劫仙丹 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '渡劫仙丹',
        qty: 1,
        costPoints: 2000,
        desc: '八阶飞升奇丹（玄黄之气为主药，辅以仙界遗种朱雀果、玄武鳞粉），大乘大圆满引动丹劫而成，助修士硬抗九重飞升天劫踏入渡劫期。',
      },
      {
        id: 'pts_tea_wudao',
        name: '悟道古茶叶 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '悟道古茶叶',
        qty: 1,
        costPoints: 120,
        desc: '叶天帝自遮天宇宙随手流出的太古神茶叶，泡饮可澄明道心、助益功法顿悟与法则瓶颈参悟。',
      },
      {
        id: 'pts_herb_xueyushen',
        name: '万年血玉参 ×1',
        category: '丹药',
        kind: '丹药',
        itemKey: '万年血玉参',
        qty: 1,
        costPoints: 110,
        desc: '罕见的先天本源灵药，服食炼化可迅速滋补亏损的精血本源与肉身生机，化解重创暗疾。',
      },

      // —— 法宝器物（对齐《道渊 v5.7》法器/法宝/古宝/通天灵宝/先天灵宝/伪仙器体系，完整写入 主角.器物 四区结构） ——
      {
        id: 'pts_artf_robe',
        name: '避尘青云法衣',
        category: '器物',
        kind: '器物',
        costPoints: 45,
        slot: 'armor',
        grade: '上品法器',
        dc_req: 14,
        dc_bonus: 3,
        categories: ['防御', '辅助'],
        visible_aura: '青光内敛',
        quirk: '自带避尘恒温阵纹，低阶攻伐近身自散',
        artifactType: '防御法衣',
        desc: '以冰蚕灵丝织就并刻有避尘、恒温与微型护体阵纹的玄门法衣，灵力微动即可凝出青色灵罩，弹开低阶攻伐。',
      },
      {
        id: 'pts_artf_ring',
        name: '须弥纳戒',
        category: '器物',
        kind: '器物',
        costPoints: 85,
        slot: 'accessory',
        grade: '中品法宝',
        dc_req: 50,
        dc_bonus: 2,
        categories: ['储物', '敛息'],
        visible_aura: '温润无华',
        quirk: '内辟百丈分区空间且防神识窥探储物',
        artifactType: '储物器具',
        desc: '融入虚空石与空间阵法炼制的温润玉戒，内辟百丈分区储物空间且可打入神识烙印认主，隐蔽防盗且灵药保鲜。',
      },
      {
        id: 'pts_artf_shuttle',
        name: '青羽云梭',
        category: '器物',
        kind: '器物',
        costPoints: 110,
        slot: 'accessory',
        grade: '上品法宝',
        dc_req: 55,
        dc_bonus: 3,
        categories: ['遁行', '防御'],
        visible_aura: '流风轻盈',
        quirk: '穿云破雾日行万里，遇敌可瞬间化虹遁走',
        artifactType: '遁行代步',
        desc: '刻有聚灵、破风与御空护罩三重阵法的精致飞舟法宝，可随心意变大变小收入纳戒，载人穿云破雾日行万里。',
      },
      {
        id: 'pts_artf_array',
        name: '太虚聚灵阵盘',
        category: '器物',
        kind: '器物',
        costPoints: 95,
        slot: 'accessory',
        grade: '中品法宝',
        dc_req: 50,
        dc_bonus: 2,
        categories: ['聚灵', '辅助'],
        visible_aura: '内敛清宁',
        quirk: '展开可隔绝神识窥探并加速吐纳灵气',
        artifactType: '便携阵法',
        desc: '刻满聚灵与隐匿隔音双阵的玉盘配六面阵旗，抛出嵌入灵石即可展开光幕，野外闭关可隔绝神识探查并提速吐纳。',
      },
      {
        id: 'pts_artf_furnace',
        name: '星辰紫金丹炉',
        category: '器物',
        kind: '器物',
        costPoints: 160,
        slot: 'accessory',
        grade: '极品法宝',
        dc_req: 60,
        dc_bonus: 5,
        categories: ['炼宝', '聚灵'],
        visible_aura: '星辉微烁',
        quirk: '大幅提升丹药成丹率与灵丹品相，防炸炉反噬',
        artifactType: '百艺炼制',
        desc: '以星辰砂与紫金精铁铸就的高阶丹炉，通体铭刻聚火、控温、凝香与锁灵阵法，引地火炼丹可大幅提升成丹率防炸炉。',
      },
      {
        id: 'pts_artf_seal',
        name: '玄天镇魔古印',
        category: '器物',
        kind: '器物',
        costPoints: 220,
        slot: 'main',
        grade: '中品古宝',
        dc_req: 90,
        dc_bonus: 2,
        categories: ['攻伐', '镇邪'],
        visible_aura: '古意沉凝',
        quirk: '金丹期催动即引古雷破甲，克制邪祟护体灵光',
        artifactType: '攻伐古宝',
        desc: '上古遗迹流传的镇魔仿古真品，器身古阵完整、威压沉重，金丹境催动可施展古雷破甲神通，轻易崩碎同阶护体灵光。',
      },
      {
        id: 'pts_artf_xuanming_armor',
        name: '玄冥鎏金战甲',
        category: '器物',
        kind: '器物',
        costPoints: 320,
        slot: 'armor',
        grade: '上品古宝',
        dc_req: 95,
        dc_bonus: 3,
        categories: ['防御', '增幅'],
        visible_aura: '古朴厚重',
        quirk: '引雷入甲可稳固灵光，硬抗元婴后期全力一击不碎',
        artifactType: '护体古宝',
        desc: '以深海玄冥铁融合鎏金秘纹铸成的上古战甲，穿戴周身如山岳镇海，可大幅抵御雷法轰击与物理重创。',
      },
      {
        id: 'pts_artf_niying_jade',
        name: '匿影太虚玉佩',
        category: '器物',
        kind: '器物',
        costPoints: 380,
        slot: 'accessory',
        grade: '极品古宝',
        dc_req: 100,
        dc_bonus: 5,
        categories: ['辅助', '探察'],
        visible_aura: '凡俗无华',
        quirk: '常驻掩盖自身真实境界两阶，防元婴大能神识扫视',
        artifactType: '敛息古宝',
        desc: '以太虚古玉雕琢的隐匿奇珍，佩戴后可自如收敛真元与气血波动，令同阶乃至高一阶修士误判深浅。',
      },
      {
        id: 'pts_artf_zixiao_sword',
        name: '紫霄斩龙剑',
        category: '器物',
        kind: '器物',
        costPoints: 560,
        slot: 'main',
        grade: '中品通天灵宝',
        dc_req: 140,
        dc_bonus: 2,
        categories: ['攻伐', '镇邪'],
        visible_aura: '紫电内敛',
        quirk: '斩妖破魔自带天雷灼魂，饮雷后剑威微涨',
        artifactType: '攻伐灵宝',
        desc: '聚九霄神雷紫金锻造的通天灵宝飞剑，剑鸣如龙吟九天，斩邪破阵威力暴烈，化神真君催动可一剑分江断岳。',
      },
      {
        id: 'pts_artf_qinglian_robe',
        name: '青莲护世宝衣',
        category: '器物',
        kind: '器物',
        costPoints: 680,
        slot: 'armor',
        grade: '上品通天灵宝',
        dc_req: 165,
        dc_bonus: 3,
        categories: ['防御', '疗伤'],
        visible_aura: '清气氤氲',
        quirk: '自动凝出三寸青莲罡罩，万毒不侵、免疫化神神魂威压',
        artifactType: '护体灵宝',
        desc: '织入造化青莲丝的上品通天法衣，灵光自成护世青莲，遇袭不需主动分神即可化解大部分剧毒与神识冲击。',
      },
      {
        id: 'pts_artf_xingdou_array',
        name: '周天星斗阵盘',
        category: '器物',
        kind: '器物',
        costPoints: 780,
        slot: 'accessory',
        grade: '极品通天灵宝',
        dc_req: 180,
        dc_bonus: 5,
        categories: ['禁锢', '遁行', '辅助'],
        visible_aura: '星辉暗涌',
        quirk: '瞬发微型星斗困阵，可困杀强敌或撕裂虚空远遁',
        artifactType: '阵道灵宝',
        desc: '仿效太古周天星辰轨迹炼制的极品通天阵盘，内嵌三百六十五道星枢符纹，攻防困遁一体。',
      },
      {
        id: 'pts_artf_hunyuan_gourd',
        name: '混元紫金葫芦',
        category: '器物',
        kind: '器物',
        costPoints: 1150,
        slot: 'main',
        grade: '上品先天灵宝',
        dc_req: 245,
        dc_bonus: 3,
        categories: ['攻伐', '禁锢', '储物'],
        visible_aura: '混沌晦暗',
        quirk: '呼名摄宝、镇压合体修士法宝灵性并吞炼敌手',
        artifactType: '镇压先天灵宝',
        desc: '孕育于先天混沌灵根之上的无上紫金葫芦，腹内自成小天地，催动先天禁制可收摄天地万物与仇敌重宝。',
      },
      {
        id: 'pts_artf_xuanhuang_tower',
        name: '太初玄黄玲珑塔',
        category: '器物',
        kind: '器物',
        costPoints: 1350,
        slot: 'armor',
        grade: '极品先天灵宝',
        dc_req: 260,
        dc_bonus: 5,
        categories: ['防御', '镇邪'],
        visible_aura: '玄黄垂落',
        quirk: '垂落玄黄母气护体，先天立于不败之地挡跨阶杀劫',
        artifactType: '至防先天灵宝',
        desc: '蕴含一丝开天玄黄母气的极品防御先天灵宝，悬于顶门可垂落万重玄黄光幕，合体大能亦难轻易破防。',
      },
      {
        id: 'pts_artf_jiuming_lamp',
        name: '九命替劫青灯',
        category: '器物',
        kind: '器物',
        costPoints: 980,
        slot: 'trump',
        grade: '上品先天灵宝',
        dc_req: 245,
        dc_bonus: 3,
        categories: ['辅助', '疗伤'],
        visible_aura: '青焰微摇',
        quirk: '濒死自动点燃灯芯代承致命杀劫，用完灯灭',
        artifactType: '战略底牌',
        desc: '以先天魂焰铸就的保命战略奇宝，专占「战略/底牌」位，危机濒死时燃灯替劫重塑生机，护主脱出死地。',
      },
      {
        id: 'pts_artf_huanggu_embryo',
        name: '荒古帝剑残胚',
        category: '器物',
        kind: '器物',
        costPoints: 1850,
        slot: 'main',
        grade: '上品伪仙器',
        dc_req: 295,
        dc_bonus: 3,
        categories: ['攻伐', '增幅'],
        visible_aura: '剑意蛰伏',
        quirk: '沾染仙道残韵可斩因果法则，初得器灵自封（需李七夜启封），低阶强催反噬极重',
        defaultSealed: true,
        artifactType: '攻伐伪仙器',
        desc: '疑似大帝兵碎片重铸而成的上品伪仙器胚胎，锋芒足以割裂大乘因果法则；初得时器灵自我封印避祸，需请群内李七夜鉴宝启封。',
      },
      {
        id: 'pts_artf_zhimeng_gown',
        name: '九天织梦仙裳',
        category: '器物',
        kind: '器物',
        costPoints: 2100,
        slot: 'armor',
        grade: '极品伪仙器',
        dc_req: 300,
        dc_bonus: 5,
        categories: ['防御', '辅助'],
        visible_aura: '仙雾朦胧',
        quirk: '自带法则级护体与迷障，初得器灵自封（需李七夜启封），启封后大乘之下难窥真容',
        defaultSealed: true,
        artifactType: '护体伪仙器',
        desc: '以九天仙蚕道丝织就的极品伪仙器宝裳，蕴含准仙级护体与幻梦迷障；初得时器灵自我封印，需请李七夜鉴宝启封后方可穿戴。',
      },

      // —— 符箓杂物（对齐《道渊 v5.7》斗法符箓/保命/御兽器具，写入 主角.储物袋） ——
      {
        id: 'pts_talisman',
        name: '九转护心符 ×2',
        category: '符箓',
        kind: '符箓',
        itemKey: '九转护心符',
        qty: 2,
        costPoints: 30,
        desc: '仙盟秘制护心玄符，危急关头激发可稳固道心、抵御一次心魔侵袭与高阶神魂震荡。',
      },
      {
        id: 'pts_talisman_sword',
        name: '三阶剑气符 ×2',
        category: '符箓',
        kind: '符箓',
        itemKey: '三阶剑气符',
        qty: 2,
        costPoints: 55,
        desc: '封存金丹剑修凌厉一击的斗法灵符，注入一丝灵力即可瞬发丈许剑虹，乃炼气筑基修士防身反杀利器。',
      },
      {
        id: 'pts_talisman_escape',
        name: '虚空遁逃符 ×1',
        category: '符箓',
        kind: '符箓',
        itemKey: '虚空遁逃符',
        qty: 1,
        costPoints: 90,
        desc: '高阶空间逃遁灵符，捏碎瞬间撕开百里空间褶皱强行随机挪移，遭遇强敌围杀时的首选脱身底牌。',
      },
      {
        id: 'pts_item_puppet',
        name: '替死木偶 ×1',
        category: '符箓',
        kind: '符箓',
        itemKey: '替死木偶',
        qty: 1,
        costPoints: 180,
        desc: '跨界秘制替劫傀儡，可在战前暗算或绝境危机中代承一次致命杀机并借机脱身（正面斗法仍循天道判定规则）。',
      },
      {
        id: 'pts_item_petbag',
        name: '中级御兽袋 ×1',
        category: '符箓',
        kind: '符箓',
        itemKey: '中级御兽袋',
        qty: 1,
        costPoints: 75,
        desc: '内辟温养灵气活物空间的御兽法袋，可随时收容契约灵宠随身携带、疗伤潜修，筑基至金丹期御兽必备。',
      },

      // —— 大佬帮助（跨界神通支援/情报/护道，触发群聊互动与主线剧情联动） ——
      {
        id: 'pts_help_han_plan',
        name: '韩天尊·跑路避祸妙计',
        category: '帮助',
        kind: '帮助',
        helper: '韩天尊',
        costPoints: 50,
        grantItem: '敛息匿踪符',
        grantQty: 1,
        grantDesc: '韩天尊隔空赐下的稳健保命灵符，催动可收敛周身灵力与因果气息，规避高阶神识搜查。',
        helpPrompt: '向韩天尊请教针对当前处境与潜在敌手的稳健避祸/脱身/反阴方案，韩天尊在群内给出细致稳健锦囊并隔空赐下一枚「敛息匿踪符」',
        desc: '请稳健道祖韩天尊推演当前危局的脱身与反制妙计，附赠一枚「敛息匿踪符」并由韩天尊亲自在群内传授保命真经。',
      },
      {
        id: 'pts_help_intel',
        name: '天机阁·诸天隐秘情报',
        category: '帮助',
        kind: '帮助',
        helper: '诸天灵网',
        costPoints: 60,
        helpPrompt: '通过诸天聊天群跨界因果线买断一条关于当前敌手弱点、附近秘境禁制或关键人物近况的核心机密情报，请群内大佬结合当前剧情即时回传精准情报',
        desc: '借诸天灵网因果线买断一条关于当前敌手弱点、秘境禁制或关键人物动向的核心情报，即时回传助你先知先觉。',
      },
      {
        id: 'pts_help_xuannv_heal',
        name: '九天玄女·瑶池疗伤甘露',
        category: '帮助',
        kind: '帮助',
        helper: '九天玄女',
        costPoints: 70,
        grantItem: '瑶池疗伤甘露',
        grantQty: 1,
        grantDesc: '九天玄女自瑶池仙泉隔空赐下的疗伤灵露，服之可迅速愈合肉身重创、清除异种灵毒并安抚受损神魂。',
        helpPrompt: '向九天玄女求赐一滴瑶池疗伤甘露以疗愈伤势、驱散灵毒并安抚神魂，九天玄女在群内温言宽慰并隔空送达甘露',
        desc: '请九天玄女隔空赐下一滴「瑶池疗伤甘露」入袋，可快速愈合重创、驱除异种灵毒并温养受损神魂。',
      },
      {
        id: 'pts_help_ye_teach',
        name: '叶天帝·隔空传道解惑',
        category: '帮助',
        kind: '帮助',
        helper: '叶天帝',
        costPoints: 90,
        helpPrompt: '请叶天帝隔空点拨主角当前修炼功法、瓶颈难题或斗法破绽，叶天帝在群内以红尘仙眼界亲口指点，助主角在主线中有所顿悟并稳固道心',
        desc: '请叶天帝以红尘仙眼界隔空指点当前功法瓶颈或破境迷津，触发群内传道并在主线剧情中助你顿悟、稳固道心。',
      },
      {
        id: 'pts_help_wushi_mask',
        name: '无始大帝·天机遮掩一刻',
        category: '帮助',
        kind: '帮助',
        helper: '无始大帝',
        costPoints: 100,
        helpPrompt: '请无始大帝隔空落下一道无始道纹，短暂遮掩主角天机因果、屏蔽仇家与高阶大能的神识追踪及天机推演，请无始大帝在群内回应并在主线生效',
        desc: '请无始大帝隔空落下一道无始道纹，短暂遮掩主角自身天机与因果行踪，屏蔽高阶神识追踪与天机推演。',
      },
      {
        id: 'pts_help_huang_sword',
        name: '荒天帝·一缕剑意护身',
        category: '帮助',
        kind: '帮助',
        helper: '荒天帝',
        costPoints: 120,
        grantItem: '荒天帝剑意玉符',
        grantQty: 1,
        grantDesc: '荒天帝随手封存了一缕草字剑意的护身玉符，危急关头激发可震慑宵小、斩破低阶禁制或护持脱身。',
        helpPrompt: '向荒天帝求取一缕护身剑意撑腰，荒天帝豪爽应允并在群内霸气发话，隔空凝出一枚「荒天帝剑意玉符」护持主角',
        desc: '兑换荒天帝隔空封存的「荒天帝剑意玉符」一枚，同时触发荒天帝在群内现身撑腰，危急时刻可激发威慑强敌。',
      },
      {
        id: 'pts_help_han_ripen',
        name: '韩天尊·小绿瓶催熟',
        category: '帮助',
        kind: '帮助',
        helper: '韩天尊',
        costPoints: 85,
        interactivePanel: 'herb-ripen',
        desc: '消耗积分请韩天尊滴出一缕掌天绿液，将储物袋中的普通/百年灵药直接催熟为千年或万年破境主药（无灵药时亦可单取绿液备用）。',
      },
      {
        id: 'pts_help_wash_repair',
        name: '跨界器尊·洗印修复',
        category: '帮助',
        kind: '帮助',
        helper: '无始大帝',
        costPoints: 100,
        interactivePanel: 'artifact-repair',
        desc: '免去黑市洗印被黑吃黑风险！请群内器道大能隔空抹除高阶法宝上的原主神识烙印，并将器物损耗度彻底清零、恢复完好。',
      },
      {
        id: 'pts_help_henren_veil',
        name: '狠人大帝·一念掩体',
        category: '帮助',
        kind: '帮助',
        helper: '狠人大帝',
        costPoints: 140,
        grantItem: '荒古掩体道印',
        grantQty: 1,
        grantDesc: '狠人大帝一念凝出的混沌遮蔽道印，可替身怀特殊体质或逆天重宝的主角屏蔽大能神识窥探与因果锁定。',
        helpPrompt: '向狠人大帝求取「一念掩体」遮蔽自身特殊体质与重宝气息，狠人大帝现身落下一道「荒古掩体道印」助主角屏蔽高阶窥探与因果锁定',
        desc: '请狠人大帝以绝世手段掩盖主角特殊体质、异象或随身重宝气息，屏蔽大能窥探与因果锁定，附赠「荒古掩体道印」×1。',
      },
      {
        id: 'pts_help_tribulation_guard',
        name: '渡劫/心魔护道阵',
        category: '帮助',
        kind: '帮助',
        helper: '诸天群友',
        costPoints: 160,
        grantItem: '诸天护道阵印',
        grantQty: 1,
        grantDesc: '汇聚荒天帝、叶天帝与九天玄女道韵的跨界护道阵印，突破大境界遭遇雷劫与心魔劫时可隔空稳固道心、压劫护法。',
        helpPrompt: '主角在大境界破境关键节点兑换「渡劫/心魔护道阵」，请诸天群友共同隔空显化护道光幕，助主角稳固道心、分担雷劫与心魔威压（严守天道破境丹规则）',
        desc: '大境界突破必经雷劫与心魔劫！花积分请诸天群友隔空布下护道阵法稳固道心、护法压劫，附赠「诸天护道阵印」×1。',
      },
      {
        id: 'pts_help_avatar',
        name: '跨界大佬·降临虚影威慑',
        category: '帮助',
        kind: '帮助',
        helper: '诸天大帝',
        costPoints: 250,
        helpPrompt: '主角消耗重金群积分触发「跨界大佬·降临虚影威慑」，请荒天帝、叶天帝、狠人大帝或无始大帝中一位在群内霸气接单，并于主线剧情中投射一道跨界法相虚影降临震慑宵小、强行逼退敌手或护持主角安然脱险（遵循世界底层法则，不无脑越界篡改生死）',
        desc: '消耗重金积分请群内大帝级大佬投射一道跨界法相虚影限时降临主界，震慑强敌、逼退围杀或护持主角安然脱险。',
      },
      {
        id: 'pts_help_fangyuan_plot',
        name: '方源·蛊道布局·借刀移祸',
        category: '帮助',
        kind: '帮助',
        helper: '方源',
        costPoints: 110,
        grantItem: '伪装换面蛊',
        grantQty: 1,
        grantDesc: '方源隔空赐下的奇门蛊虫，可彻底易容换面、伪装周身气机与因果气息，借机嫁祸强敌或金蝉脱壳。',
        helpPrompt: '主角消耗积分请方源出谋「蛊道布局·借刀移祸」，请方源以极度理智利己的大爱仙尊视角剖析当前困局，设计借刀杀人/嫁祸围敌并吞并战利品的毒辣方案，同时隔空赐下一只「伪装换面蛊」入袋',
        desc: '请方源以极度理智视角拆解当前危局，筹谋借刀移祸、渔翁得利之策，并隔空赐下「伪装换面蛊」×1 用于易容掩息。',
      },
      {
        id: 'pts_help_xiaoyan_refine',
        name: '炎帝萧炎·异火提纯',
        category: '帮助',
        kind: '帮助',
        helper: '炎帝萧炎',
        costPoints: 130,
        interactivePanel: 'pill-refine',
        desc: '请炎帝萧炎隔空借来一缕帝炎替你提纯储物袋丹药/灵材，去除丹毒、大幅拔高丹效品相；无目标时可凝一枚「迷你佛怒火莲」作越阶底牌！',
      },
      {
        id: 'pts_help_wanglin_intent',
        name: '王林·古神杀意·因果锁定',
        category: '帮助',
        kind: '帮助',
        helper: '王林',
        costPoints: 145,
        grantItem: '踏天杀意玉简',
        grantQty: 1,
        grantDesc: '封存王林一缕踏天古神杀意的玉简，战时捏碎可震碎同阶幻阵、锁死仇敌神魂因果线并震慑心魔。',
        helpPrompt: '主角消耗积分请王林隔空出手「古神杀意·因果锁定」，请王林在群内冷冽留下一句顺逆之道并投射一缕古神杀意，帮助主角震破幻阵压制、锁定遁逃仇敌因果，同时赐下「踏天杀意玉简」×1',
        desc: '借王林一缕踏天古神杀意震碎幻阵与神魂领域，或锁死仇敌逃遁因果线；附赠可入战略底牌槽的「踏天杀意玉简」×1。',
      },
      {
        id: 'pts_help_mengqi_insight',
        name: '孟奇·彼岸拆台·功法合参',
        category: '帮助',
        kind: '帮助',
        helper: '孟奇',
        costPoints: 95,
        grantItem: '阿难刀意残印',
        grantQty: 1,
        grantDesc: '孟奇随手凝出的阿难破戒刀意残印，催动可斩断敌方招式破绽与外魔防线（战略底牌，用完即消）。',
        helpPrompt: '主角消耗积分请孟奇发动「彼岸拆台·功法合参」，请孟奇以穿越者+彼岸前辈视角精准吐槽拆解附近秘境套路与敌手功法破绽，同时指点主角功法融合并赐下「阿难刀意残印」×1',
        desc: '请孟奇精准拆解敌手功法破绽与秘境套路，顺便指点主角功法合参突破瓶颈，附赠「阿难刀意残印」×1。',
      },
      {
        id: 'pts_help_baixiaochun_box',
        name: '白小纯·奇葩秘丹盲盒',
        category: '帮助',
        kind: '帮助',
        helper: '白小纯',
        costPoints: 55,
        randomGrantPool: [
          {
            itemKey: '致幻草木丹',
            qty: 1,
            desc: '白小纯秘制奇葩灵丹，散发浓郁灵草芳香，对敌投掷或混入饮水可令同阶修士当场沉溺幻境、灵力紊乱（偶有自己闻多也晕的风险）。',
            note: '闻着怪香的，专坑对面灵力走岔',
          },
          {
            itemKey: '极速遁地丹',
            qty: 1,
            desc: '白小纯跑路保命奇丹，服下瞬间土行遁速暴涨三倍，代价是半个时辰内头发会暂时变成土黄色。',
            note: '跑路真快，就是发型有点发土',
          },
          {
            itemKey: '不死皮护体丹',
            qty: 1,
            desc: '白小纯按不死卷理念炼制的怪丹，服后体表短时间坚韧如老树古皮、硬扛刀剑劈砍，就是行动显得略微僵硬。',
            note: '皮糙肉厚死不掉，活命最重要',
          },
          {
            itemKey: '社死引雷丹',
            qty: 1,
            desc: '白小纯炼炸边角料搓出的奇门轰雷丹，砸向敌阵可召来一片尴尬又狂暴的紫雷乌云劈头盖脸乱砸一通（顺带附带巨响社死音效）。',
            note: '炸出去又响又劈人，连老祖都懵',
          },
        ],
        helpPrompt: '主角消耗积分抽了白小纯一发「奇葩秘丹盲盒」，请白小纯在群内大喊长生口号并吹嘘这枚丹药的绝妙用处（和离谱副作用），主线剧情中务必切实兑现该丹药奇效',
        desc: '低价趣味盲盒！请白小纯开炉随机送出「致幻草木丹 / 极速遁地丹 / 不死皮护体丹 / 社死引雷丹」之一，效果离谱但往往奇效保命！',
      },
      {
        id: 'pts_help_liqiye_unseal',
        name: '李七夜·万古鉴宝启封',
        category: '帮助',
        kind: '帮助',
        helper: '李七夜',
        costPoints: 120,
        interactivePanel: 'artifact-unseal',
        desc: '请横推十三洲的阴鸦老怪隔空鉴宝，揭露古物来历暗秘，并亲自唤醒沉睡器灵、解除伪仙器等高阶重宝的封印态！',
      },
      {
        id: 'pts_help_songshuhang_lecture',
        name: '宋书航·玄圣讲法·避雷指点',
        category: '帮助',
        kind: '帮助',
        helper: '宋书航',
        costPoints: 65,
        grantItem: '玄圣听道玉符',
        grantQty: 1,
        grantDesc: '记录霸宋玄圣讲法余韵的随身玉符，危急或悟道时催动可宁心定神、避开一次修炼走火或低级陷阱。',
        helpPrompt: '主角消耗积分请宋书航开展「玄圣讲法·避雷指点」，请霸宋以现代修真水群热心前辈口吻在群内发“前辈/道友莫慌”，点出近期避坑要点并赐下「玄圣听道玉符」×1 稳固主角修为与道心',
        desc: '高性价比日常福利！请霸宋隔空开一场玄圣避雷讲法，稳固修为境界与道心防走火，附赠「玄圣听道玉符」×1。',
      },
      {
        id: 'pts_help_luofeng_shield',
        name: '罗峰·星空念力·识海防火墙',
        category: '帮助',
        kind: '帮助',
        helper: '罗峰',
        costPoints: 135,
        grantItem: '星空念力护魂晶',
        grantQty: 1,
        grantDesc: '封存宇宙级精神念力秘纹的晶石，可隔绝一次夺舍、搜魂与高阶神识强袭（战略底牌，激发后晶石碎裂）。',
        helpPrompt: '主角消耗积分请罗峰构筑「星空念力·识海防火墙」，请浑源领主罗峰以宇宙精神念师法则视角点评局势，替主角识海铺开稳固防护并隔空送达「星空念力护魂晶」×1',
        desc: '请罗峰以宇宙精神念师秘法隔空加固主角识海，免疫一次搜魂夺舍与神魂重击，附赠可入战略底牌槽的「星空念力护魂晶」×1。',
      },
    ];

    // Pure SVG <path> art assets (zero external URLs, zero <text> below 12px)
    const SVG_POUCH = `
      <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
        <defs>
          <radialGradient id="dywXzcgPouch" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#f25738"/>
            <stop offset="55%" stop-color="#b91e19"/>
            <stop offset="100%" stop-color="#6b0d0c"/>
          </radialGradient>
        </defs>
        <path d="M23 14 C25 8 39 8 41 14 L38 21 L26 21 Z" fill="#d99a3e" stroke="#fce2a6" stroke-width="1.5"/>
        <path d="M22 22 C11 28 9 47 18 55 C25 60 39 60 46 55 C55 47 53 28 42 22 Z" fill="url(#dywXzcgPouch)" stroke="#f5cf84" stroke-width="1.8"/>
        <path d="M21 23 Q32 27 43 23" fill="none" stroke="#fce2a6" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M32 31 L39 39 L32 47 L25 39 Z" fill="none" stroke="#f8d88d" stroke-width="1.8"/>
        <circle cx="32" cy="39" r="3" fill="#fce2a6"/>
      </svg>
    `;

    const SVG_SWORD = `
      <svg viewBox="0 0 72 56" width="62" height="48" aria-hidden="true">
        <defs>
          <linearGradient id="dywXzcgBlade" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#2ea3b8"/>
            <stop offset="55%" stop-color="#8bf7ff"/>
            <stop offset="100%" stop-color="#ffffff"/>
          </linearGradient>
        </defs>
        <path d="M10 46 C22 40 44 26 62 10" fill="none" stroke="rgba(120,240,255,0.35)" stroke-width="9" stroke-linecap="round"/>
        <path d="M19 42 L59 9 L53 19 L23 45 Z" fill="url(#dywXzcgBlade)" stroke="#d9fcff" stroke-width="1"/>
        <path d="M17 34 L27 45" stroke="#f0cd87" stroke-width="3" stroke-linecap="round"/>
        <path d="M12 49 L21 40" stroke="#c89a4d" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="11" cy="50" r="2.6" fill="#f7e2b2"/>
      </svg>
    `;

    const SVG_USERS = `
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ecd094" stroke-width="1.8" aria-hidden="true">
        <circle cx="9" cy="8" r="3.2"/>
        <path d="M3.5 18.5 C4 14.8 14 14.8 14.5 18.5" stroke-linecap="round"/>
        <circle cx="16.2" cy="9.2" r="2.5"/>
        <path d="M15 15.2 C18.2 15.4 20.4 16.8 20.8 18.5" stroke-linecap="round"/>
      </svg>
    `;

    const SVG_LOTUS = `
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f2d699" stroke-width="1.6" aria-hidden="true">
        <path d="M12 4 C14.5 8 14.5 13 12 17 C9.5 13 9.5 8 12 4 Z" fill="rgba(242,214,153,0.2)"/>
        <path d="M12 17 C8 16 5 12.5 5 8.5 C8.5 9.5 10.8 12.5 12 17 Z"/>
        <path d="M12 17 C16 16 19 12.5 19 8.5 C15.5 9.5 13.2 12.5 12 17 Z"/>
        <path d="M4 18.5 Q12 20.5 20 18.5" stroke-linecap="round"/>
      </svg>
    `;

    const SVG_SEND = `
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M21 3 L10 14"/>
        <path d="M21 3 L14 21 L10 14 L3 10 Z"/>
      </svg>
    `;

    const SVG_GROUP_CREST = `
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="#E2C285" stroke-width="1.4" stroke-dasharray="3 2"/>
        <path d="M5.5 12 Q12 6.8 18.5 12 Q12 17.2 5.5 12 Z" stroke="#5AD2BA" stroke-width="1.35" fill="rgba(90,210,186,0.14)"/>
        <circle cx="12" cy="12" r="2.1" fill="#F6E3BA"/>
      </svg>
    `;

    const SVG_PAWN_SCALE = `
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path d="M12 4 V19 M7 19 H17 M5 8 H19" stroke-linecap="round"/>
        <path d="M6.5 8 L4 13.5 H9 Z M17.5 8 L15 13.5 H20 Z" stroke-linejoin="round"/>
      </svg>
    `;

    const SVG_SHOP_CAT_ICONS = {
      all: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><polygon points="12,3 21,12 12,21 3,12"/><circle cx="12" cy="12" r="2.5"/></svg>`,
      功法: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9.5 8.5 H14.5 M9.5 12 H14.5 M9.5 15.5 H13" stroke-linecap="round"/></svg>`,
      灵石: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><polygon points="12,3 18.5,9 16,20 8,20 5.5,9"/><path d="M12 3 V20 M5.5 9 H18.5"/></svg>`,
      丹药: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="13" r="6.5"/><path d="M8.5 7 L15.5 7 M10 4.5 H14" stroke-linecap="round"/></svg>`,
      器物: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 19 L19 5 L16.5 10 L8 18.5 Z M7 13.5 L10.5 17" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
      符箓: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="7" y="3.5" width="10" height="17" rx="1.5"/><path d="M10 8.5 H14 M12 8.5 V15.5 M10 13 H14" stroke-linecap="round"/></svg>`,
      帮助: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M12 7.5 L13.8 11.2 L17.5 12 L13.8 12.8 L12 16.5 L10.2 12.8 L6.5 12 L10.2 11.2 Z" fill="currentColor" stroke="none"/></svg>`,
    };

    const esc = (raw) =>
      String(raw ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const unwrapVal = unwrapMvuVal;

    const getBagQty = (stat, key) => readBagItemQty(stat, key);

    const getHostOutputMode = () => {
      try {
        const mode =
          (typeof bridge?.getOutputMode === 'function' ? bridge.getOutputMode() : '') ||
          liveCtx?.outputMode ||
          'main-chat';
        return mode === 'extra-api' ? 'extra-api' : 'main-chat';
      } catch (err) {
        console.warn('[xiuzhen-chat-group] getOutputMode failed:', err);
        return 'main-chat';
      }
    };

    const resolveSendModePref = (st) => {
      if (st?.sendModePref === 'immediate' || st?.sendModePref === 'buffer' || st?.sendModePref === 'auto') {
        return st.sendModePref;
      }
      if (st?.bufferOnly === true) return 'buffer';
      return 'auto';
    };

    const resolveEffectiveImmediate = (st) => {
      const pref = resolveSendModePref(st);
      if (pref === 'immediate') return true;
      if (pref === 'buffer') return false;
      return getHostOutputMode() === 'extra-api';
    };

    const resolveIsMobile = () => {
      if (typeof liveCtx?.isMobileMode === 'boolean') return liveCtx.isMobileMode;
      const hostWrap = rootEl.closest?.('.nyp-wrap');
      if (hostWrap) return hostWrap.classList.contains('is-mobile-mode');
      return Boolean(typeof bridge?.isMobile === 'function' ? bridge.isMobile() : bridge?.isMobile);
    };

    const resolveIsTablet = () => {
      if (resolveIsMobile()) return false;
      const hostWrap = rootEl.closest?.('.nyp-wrap');
      if (hostWrap?.classList?.contains('is-tablet-mode')) return true;
      const maskEl = bigScreenBodyEl?.closest?.('.nyp-widget-submodal-mask');
      return Boolean(maskEl?.classList?.contains('is-tablet-mode'));
    };

    const ensureState = () => {
      const st = bridge.getWidgetState() || {};
      if (st.initialized) {
        if (st.awaitingReply && Date.now() - Number(st.awaitingSince || 0) > 180000) {
          return bridge.setWidgetState((prev) => ({
            ...prev,
            awaitingReply: false,
            awaitingSince: 0,
          }));
        }
        return st;
      }
      const realHost = isRealSillyTavernHost();
      const worldTime = String(unwrapVal(readLiveStatDataCompat(bridge)?.世界?.当前时间) || '戌时初');
      const shortTime = worldTime.split('·').pop()?.trim() || '戌时初';
      const existingLogs = Array.isArray(st.inboxLogs) ? st.inboxLogs : [];
      const liveAnchor = resolveLiveChatAndFloor(null, st);

      if (realHost) {
        const existingMsgs = Array.isArray(st.messages) ? st.messages.filter(Boolean) : [];
        const initialMessages =
          existingMsgs.length > 0
            ? existingMsgs.slice(-40)
            : [
                {
                  id: 'sys_welcome_real',
                  type: 'system',
                  text: '✦ 诸天聊天群灵网已接通，静候道友发言，或前往「世界」刷新诸天悬赏。',
                },
              ];
        const seededReal = {
          initialized: true,
          isRealHostSeed: true,
          activeChannel: st.activeChannel || 'chat',
          rosterExpanded: Boolean(st.rosterExpanded),
          lotusOpen: Boolean(st.lotusOpen),
          sendModePref: resolveSendModePref(st),
          bufferOnly: Boolean(st.bufferOnly),
          awaitingReply: Boolean(st.awaitingReply),
          awaitingSince: Number(st.awaitingSince || 0),
          points: Number.isFinite(Number(st.points)) ? Number(st.points) : 0,
          lastSignInTime: String(st.lastSignInTime || ''),
          unreadCount: Number.isFinite(Number(st.unreadCount)) ? Math.max(0, Number(st.unreadCount)) : 0,
          memberCount: Number.isFinite(Number(st.memberCount)) ? Number(st.memberCount) : 128,
          messages: initialMessages,
          bounties: Array.isArray(st.bounties) ? st.bounties : [],
          inboxLogs: [
            ...existingLogs,
            {
              id: 'init_log_real',
              time: shortTime,
              text: '已连通「诸天聊天群」灵网，静候诸天传讯。',
            },
          ].slice(0, 24),
          pendingRefunds: Array.isArray(st.pendingRefunds) ? [...st.pendingRefunds] : [],
          floorSnapshots:
            st.floorSnapshots && typeof st.floorSnapshots === 'object' ? { ...st.floorSnapshots } : {},
          floorLedgers:
            st.floorLedgers && typeof st.floorLedgers === 'object' ? { ...st.floorLedgers } : {},
          ingestedMainSwipes:
            st.ingestedMainSwipes && typeof st.ingestedMainSwipes === 'object'
              ? { ...st.ingestedMainSwipes }
              : {},
          lastKnownChatId: liveAnchor.chatId,
          lastKnownFloor: liveAnchor.floorNum,
          rollbacks: Array.isArray(st.rollbacks) ? [...st.rollbacks] : [],
        };
        return bridge.setWidgetState(seededReal);
      }

      const existingMsgs = Array.isArray(st.messages)
        ? st.messages.filter((m) => m && !DEFAULT_MESSAGES.some((d) => d.id === m.id))
        : [];
      const seeded = {
        initialized: true,
        isRealHostSeed: false,
        activeChannel: st.activeChannel || 'chat',
        rosterExpanded: Boolean(st.rosterExpanded),
        lotusOpen: Boolean(st.lotusOpen),
        sendModePref: resolveSendModePref(st),
        bufferOnly: Boolean(st.bufferOnly),
        awaitingReply: Boolean(st.awaitingReply),
        awaitingSince: Number(st.awaitingSince || 0),
        points: Number.isFinite(Number(st.points)) ? Number(st.points) : 80,
        lastSignInTime: String(st.lastSignInTime || ''),
        unreadCount: Math.max(1, Number(st.unreadCount || 0)),
        memberCount: Number.isFinite(Number(st.memberCount)) ? Number(st.memberCount) : 128,
        messages: [...DEFAULT_MESSAGES, ...existingMsgs].slice(-40),
        bounties: Array.isArray(st.bounties) && st.bounties.length > 0 ? st.bounties : DEFAULT_BOUNTIES,
        inboxLogs: [
          ...existingLogs,
          {
            id: 'init_log',
            time: '戌时初',
            text: '已连通诸天万界「真·诸天聊天群」，荒天帝正在吹水，叶天帝刚发出天庭造化红包。',
          },
        ].slice(0, 24),
        pendingRefunds: Array.isArray(st.pendingRefunds) ? [...st.pendingRefunds] : [],
        floorSnapshots:
          st.floorSnapshots && typeof st.floorSnapshots === 'object' ? { ...st.floorSnapshots } : {},
        floorLedgers:
          st.floorLedgers && typeof st.floorLedgers === 'object' ? { ...st.floorLedgers } : {},
        ingestedMainSwipes:
          st.ingestedMainSwipes && typeof st.ingestedMainSwipes === 'object'
            ? { ...st.ingestedMainSwipes }
            : {},
        lastKnownChatId: liveAnchor.chatId,
        lastKnownFloor: liveAnchor.floorNum,
        rollbacks: Array.isArray(st.rollbacks) ? [...st.rollbacks] : [],
      };
      return bridge.setWidgetState(seeded);
    };

    // Local runtime state for Big-Screen Modal anti-collision routing, waiting guard & MVU reprocess handshake
    let bigScreenOpen = false;
    let bigScreenBodyEl = null;
    let bigScreenPanel = null; // null | { kind: 'send-packet' | 'show-treasure' | 'packet-detail' | 'treasure-detail' | 'member-card', data?: any }
    let bigScreenEscHandler = null;
    let draftInputValue = '';
    let isDispatchingImmediate = false;
    let shopActionBusy = false;
    let awaitingReplyTimer = null;
    let localMvuUpdateLock = false;
    let mvuLockSafetyTimer = null;
    let mvuUpdateOrigin = null; // null | { scopedKey, floorNum, swipeId, mode: 'wiped-base' | 'with-ledger', mergedInMemory: boolean, hostReprocessActive: boolean }
    let mvuVerifyTimer = null;
    let boundMvuChannelKey = '';
    let boundCustomEvents = false;
    const runtimeUnsubscribers = [];
    const handledCustomEvents = typeof WeakSet !== 'undefined' ? new WeakSet() : null;

    const getAllRosterMembers = () =>
      CORE_MEMBERS.map((m) => ({
        ...m,
        source: '诸天群友',
        bondText: '群内道友',
        portraitUrl: '',
      }));

    const recordPendingRefund = (refundEntry, logText, explicitAnchor = null) => {
      const worldTime = String(unwrapVal(readLiveStatDataCompat(bridge)?.世界?.当前时间) || '方才');
      const shortTime = worldTime.split('·').pop()?.trim() || '方才';
      bridge.setWidgetState((prev) => {
        const anchor = explicitAnchor || resolveLiveChatAndFloor(null, prev);
        const nextSnapshots =
          prev?.floorSnapshots && typeof prev.floorSnapshots === 'object'
            ? { ...prev.floorSnapshots }
            : {};
        nextSnapshots[anchor.scopedKey] = [
          ...(Array.isArray(nextSnapshots[anchor.scopedKey]) ? nextSnapshots[anchor.scopedKey] : []),
          refundEntry,
        ];
        const nextLogs = Array.isArray(prev?.inboxLogs) ? [...prev.inboxLogs] : [];
        if (logText) {
          nextLogs.unshift({
            id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            time: shortTime,
            text: logText,
          });
        }
        return {
          ...prev,
          floorSnapshots: nextSnapshots,
          lastKnownChatId: anchor.chatId,
          lastKnownFloor: anchor.floorNum,
          inboxLogs: nextLogs.slice(0, 24),
        };
      });
    };

    // Positive per-floor asset ledger for atomic in-memory merge during MVU / host reprocess
    const recordFloorLedger = ({
      anchor,
      baseStatBefore,
      afterStat,
      netBagDeltas = {},
      grantedArtifacts = {},
      updatedArtifacts = {},
      removedArtifactNames = [],
      grantedArts = {},
    }) => {
      if (!anchor) return;
      bridge.setWidgetState((prev) => {
        const prevLedgers =
          prev?.floorLedgers && typeof prev.floorLedgers === 'object' ? { ...prev.floorLedgers } : {};
        const existing = prevLedgers[anchor.scopedKey];
        const sameSwipe = existing && Number(existing.swipeId) === Number(anchor.swipeId);
        const nextLedger = sameSwipe
          ? {
              ...existing,
              baseBag: { ...(existing.baseBag || {}) },
              netBagDeltas: { ...(existing.netBagDeltas || {}) },
              expectedBag: { ...(existing.expectedBag || {}) },
              grantedArtifacts: { ...(existing.grantedArtifacts || {}) },
              updatedArtifacts: { ...(existing.updatedArtifacts || {}) },
              removedArtifactNames: Array.isArray(existing.removedArtifactNames)
                ? [...existing.removedArtifactNames]
                : [],
              grantedArts: { ...(existing.grantedArts || {}) },
              updatedAt: Date.now(),
            }
          : {
              chatId: anchor.chatId,
              floorNum: anchor.floorNum,
              swipeId: anchor.swipeId,
              baseBag: {},
              netBagDeltas: {},
              expectedBag: {},
              grantedArtifacts: {},
              updatedArtifacts: {},
              removedArtifactNames: [],
              grantedArts: {},
              updatedAt: Date.now(),
            };

        for (const [k, rawDelta] of Object.entries(netBagDeltas || {})) {
          const delta = Math.trunc(Number(rawDelta || 0));
          if (!delta) continue;
          if (!(k in nextLedger.baseBag)) {
            nextLedger.baseBag[k] = readBagItemQty(baseStatBefore, k);
          }
          nextLedger.netBagDeltas[k] = (Number(nextLedger.netBagDeltas[k]) || 0) + delta;
          nextLedger.expectedBag[k] = readBagItemQty(afterStat, k);
        }
        for (const [name, obj] of Object.entries(grantedArtifacts || {})) {
          if (name && obj) nextLedger.grantedArtifacts[name] = clonePlainData(obj);
        }
        for (const [name, obj] of Object.entries(updatedArtifacts || {})) {
          if (name && obj) nextLedger.updatedArtifacts[name] = clonePlainData(obj);
        }
        for (const name of Array.isArray(removedArtifactNames) ? removedArtifactNames : []) {
          if (name && !nextLedger.removedArtifactNames.includes(name)) {
            nextLedger.removedArtifactNames.push(name);
            delete nextLedger.grantedArtifacts[name];
            delete nextLedger.updatedArtifacts[name];
          }
        }
        for (const [name, obj] of Object.entries(grantedArts || {})) {
          if (name && obj) nextLedger.grantedArts[name] = clonePlainData(obj);
        }

        prevLedgers[anchor.scopedKey] = nextLedger;
        // Keep most recent 12 floors to avoid unbounded state growth
        const keys = Object.keys(prevLedgers);
        if (keys.length > 12) {
          keys
            .sort((a, b) => Number(prevLedgers[a]?.updatedAt || 0) - Number(prevLedgers[b]?.updatedAt || 0))
            .slice(0, keys.length - 12)
            .forEach((oldKey) => {
              delete prevLedgers[oldKey];
            });
        }
        return {
          ...prev,
          floorLedgers: prevLedgers,
          lastKnownChatId: anchor.chatId,
          lastKnownFloor: anchor.floorNum,
        };
      });
    };

    const appendMessage = (msg) => {
      bridge.setWidgetState((prev) => {
        const msgs = Array.isArray(prev?.messages) ? [...prev.messages] : [];
        msgs.push(msg);
        return {
          ...prev,
          messages: msgs.slice(-40),
        };
      });
    };

    const clearAwaitingTimer = () => {
      if (awaitingReplyTimer !== null) {
        clearTimeout(awaitingReplyTimer);
        awaitingReplyTimer = null;
      }
    };

    const isWaitingImmediateReply = () => {
      const st = ensureState();
      return Boolean(isDispatchingImmediate || st.awaitingReply);
    };

    const scrollFeedToBottom = (scopeEl) => {
      if (!scopeEl) return;
      const applyScroll = () => {
        const feedEl = scopeEl.querySelector('[data-chat-feed="1"]');
        if (feedEl) {
          feedEl.scrollTop = feedEl.scrollHeight;
        }
      };
      applyScroll();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(applyScroll);
      }
    };

    const isEditingInside = (containerEl) => {
      if (!containerEl) return false;
      const rootNode = containerEl.getRootNode?.();
      const active = rootNode && 'activeElement' in rootNode ? rootNode.activeElement : null;
      if (!active || !containerEl.contains(active)) return false;
      const tag = String(active.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    };

    const isolateFormControls = (scopeEl) => {
      if (!scopeEl) return;
      if (!scopeEl._dywXzcgKeyDelegated) {
        scopeEl._dywXzcgKeyDelegated = true;
        ['keydown', 'keyup', 'keypress'].forEach((evtName) => {
          scopeEl.addEventListener(evtName, (ev) => {
            if (ev.key === 'Escape') return;
            const origin = (typeof ev.composedPath === 'function' ? ev.composedPath()[0] : null) || ev.target;
            const tag = String(origin?.tagName || '').toUpperCase();
            if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || origin?.isContentEditable) {
              ev.stopPropagation();
            }
          });
        });
      }
      scopeEl
        .querySelectorAll('.dyw-xzcg-input, .dyw-xzcg-field-input, .dyw-xzcg-select, input, select, textarea')
        .forEach((ctrl) => {
          if (ctrl._dywXzcgKeyIsolated) return;
          ctrl._dywXzcgKeyIsolated = true;
          ['keydown', 'keyup', 'keypress'].forEach((evtName) => {
            ctrl.addEventListener(evtName, (ev) => {
              if (ev.key === 'Escape') return;
              ev.stopPropagation();
            });
          });
        });
    };

    const dispatchAction = async (record, opts = {}) => {
      const st = ensureState();
      const immediate =
        typeof opts?.forceImmediate === 'boolean'
          ? opts.forceImmediate
          : resolveEffectiveImmediate(st);
      if (!immediate) {
        return await bridge.enqueueAction(record, { immediate: false });
      }
      isDispatchingImmediate = true;
      clearAwaitingTimer();
      bridge.setWidgetState((prev) => ({
        ...prev,
        awaitingReply: true,
        awaitingSince: Date.now(),
      }));
      refreshAllViews();

      let enqueueRes = null;
      try {
        enqueueRes = await bridge.enqueueAction(record, { immediate: true });
      } finally {
        isDispatchingImmediate = false;
        const ch = enqueueRes?.triggerRes?.channel;
        const isSandbox = Boolean(enqueueRes?.triggerRes?.sandbox);
        if (!enqueueRes?.ok || ch === 'buffered') {
          bridge.setWidgetState((prev) => ({ ...prev, awaitingReply: false, awaitingSince: 0 }));
          refreshAllViews();
        } else {
          const timeoutMs = isSandbox ? 1800 : 180000;
          awaitingReplyTimer = setTimeout(() => {
            awaitingReplyTimer = null;
            const cur = bridge.getWidgetState() || {};
            if (cur.awaitingReply) {
              bridge.setWidgetState((prev) => ({
                ...prev,
                awaitingReply: false,
                awaitingSince: 0,
              }));
              refreshAllViews();
            }
          }, timeoutMs);
        }
      }
      return enqueueRes;
    };

    const handleCancelWait = () => {
      clearAwaitingTimer();
      isDispatchingImmediate = false;
      try {
        bridge.abortExtraApiRequest?.('玩家手动取消聊天群传音等待');
      } catch (err) {
        console.warn('[xiuzhen-chat-group] abortExtraApiRequest failed:', err);
      }
      bridge.setWidgetState((prev) => ({
        ...prev,
        awaitingReply: false,
        awaitingSince: 0,
      }));
      bridge.notify('info', '已取消神念传音等待');
      refreshAllViews();
    };

    // Pure queue flush: merge buffered actions -> clearPendingActions -> immediate dispatch (ZERO duplicate bubbles / ZERO double deductions)
    const handleFlushPendingNow = async () => {
      if (isWaitingImmediateReply()) {
        bridge.notify('info', '诸天群友正在神念传音，请稍候...');
        return;
      }
      const queued = bridge.getPendingActions();
      if (!Array.isArray(queued) || queued.length === 0) {
        bridge.notify('info', '当前暂无待结算的群内动作');
        return;
      }
      const mergedText = queued
        .map((item, idx) => `${idx + 1}. ${String(item?.text || item?.kind || '群内互动').trim()}`)
        .join('；');
      bridge.clearPendingActions();
      await dispatchAction(
        {
          kind: 'flush-pending',
          count: queued.length,
          text: `【诸天聊天群积压传讯汇总（共${queued.length}条）】${mergedText}`,
        },
        { forceImmediate: true }
      );
      bridge.notify('success', `已将 ${queued.length} 条待结算传讯立即发往诸天群友`);
      refreshAllViews();
    };

    const handleRefreshBounties = async () => {
      const st = ensureState();
      const willImmediate = resolveEffectiveImmediate(st);
      if (willImmediate && isWaitingImmediateReply()) {
        bridge.notify('info', '诸天群友正在神念传音，请稍候...');
        return;
      }
      const stat = readLiveStatDataCompat(bridge);
      const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
      await dispatchAction({
        kind: 'refresh-bounties',
        sender: heroName,
        text: `${heroName}在诸天聊天群「世界悬赏榜」发帖征集最新跨界悬赏与百宝易物，请群内各位大佬通过 newBounties 给出 1~3 条新悬赏任务`,
      });
      bridge.notify(
        'success',
        willImmediate ? '已即时向诸天群友征集最新悬赏' : '征集悬赏请求已记入待结算队列，下轮正文一并刷新'
      );
      refreshAllViews();
    };

    const refreshAllViews = () => {
      renderInlineView();
      if (bigScreenOpen && bigScreenBodyEl) {
        renderBigScreenView();
      }
    };

    const passiveUpdateViews = () => {
      const st = ensureState();
      if (!st.awaitingReply) {
        clearAwaitingTimer();
        isDispatchingImmediate = false;
      }
      if (!isEditingInside(rootEl)) {
        renderInlineView();
      }
      if (bigScreenOpen && bigScreenBodyEl && !isEditingInside(bigScreenBodyEl)) {
        renderBigScreenView();
      }
    };

    // Action: Send chat message
    const handleSendChat = async (rawText) => {
      if (isWaitingImmediateReply()) {
        bridge.notify('info', '诸天群友正在神念传音，请稍候...');
        return;
      }
      const text = String(rawText || '').trim();
      if (!text) {
        bridge.notify('warning', '请先输入传讯内容');
        return;
      }
      try {
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const heroRealm = String(unwrapVal(stat?.主角?.境界) || '修士').split('（')[0];
        const worldTime = String(unwrapVal(stat?.世界?.当前时间) || '方才');
        const shortTime = worldTime.split('·').pop()?.trim() || '方才';
        const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        draftInputValue = '';

        appendMessage({
          id: msgId,
          type: 'text',
          sender: heroName,
          rank: heroRealm.slice(0, 4),
          time: shortTime,
          text,
          isSelf: true,
        });
        recordPendingRefund({ messageIdsAdded: [msgId] }, `你在群内传讯：「${text.slice(0, 24)}」`);
        const willImmediate = resolveEffectiveImmediate(ensureState());
        await dispatchAction({
          kind: 'chat',
          sender: heroName,
          text: `${heroName}在诸天聊天群发言：「${text}」`,
        });
        bridge.notify('success', willImmediate ? '已即时发往诸天聊天群' : '传讯已记入随AI直出队列，待下轮群友回应');
        refreshAllViews();
      } catch (err) {
        bridge.notify('error', `发送群传讯失败：${err?.message || '未知异常'}`);
      }
    };

    // Action: Open Red Packet
    const handleOpenRedPacket = async (msgId) => {
      try {
        const st = ensureState();
        const msgs = Array.isArray(st.messages) ? [...st.messages] : [];
        const idx = msgs.findIndex((m) => m.id === msgId);
        if (idx < 0) return;
        const pkt = msgs[idx];
        if (pkt.opened) {
          openDetailOrDrawer('packet-detail', { msgId });
          return;
        }
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const rewardItem = String(pkt.rewardItem || '下品灵石');
        const rewardQty = Math.max(1, Math.floor(Number(pkt.rewardQty || 60)));
        const bonusItem = String(pkt.bonusItem || '');
        const bonusQty = Math.max(0, Math.floor(Number(pkt.bonusQty || 0)));

        const res = await mutateStatDataCompat(bridge, (draft) => {
          const curMain = readBagItemQty(draft, rewardItem);
          writeBagItemQty(
            draft,
            rewardItem,
            curMain + rewardQty,
            readBagItemDesc(draft, rewardItem) || `来自诸天聊天群「${pkt.packetTitle}」的灵石/灵物`
          );
          if (bonusItem && bonusQty > 0) {
            const curBonus = readBagItemQty(draft, bonusItem);
            writeBagItemQty(
              draft,
              bonusItem,
              curBonus + bonusQty,
              readBagItemDesc(draft, bonusItem) || `来自诸天聊天群「${pkt.packetTitle}」的附赠灵物`
            );
          }
        });
        if (!res?.ok) return;

        const gainLabel = bonusItem && bonusQty > 0
          ? `${rewardQty} ${rewardItem} + ${bonusQty} ${bonusItem}`
          : `${rewardQty} ${rewardItem}`;

        msgs[idx] = {
          ...pkt,
          opened: true,
          claims: [
            ...(Array.isArray(pkt.claims) ? pkt.claims : []),
            { name: heroName, detail: gainLabel, isSelf: true },
          ],
        };
        bridge.setWidgetState((prev) => ({
          ...prev,
          messages: msgs,
          unreadCount: Math.max(0, Number(prev?.unreadCount || 0) - 1),
        }));

        const bagDeltas = { [rewardItem]: -rewardQty };
        const netBagDeltas = { [rewardItem]: rewardQty };
        if (bonusItem && bonusQty > 0) {
          bagDeltas[bonusItem] = (bagDeltas[bonusItem] || 0) - bonusQty;
          netBagDeltas[bonusItem] = (netBagDeltas[bonusItem] || 0) + bonusQty;
        }
        recordPendingRefund(
          {
            bagDeltas,
            reopenPacketIds: [msgId],
          },
          `拆开「${pkt.packetTitle}」，实得 ${gainLabel}`,
          res.anchor
        );
        recordFloorLedger({
          anchor: res.anchor,
          baseStatBefore: res.baseStatBefore,
          afterStat: res.statData,
          netBagDeltas,
        });
        await dispatchAction({
          kind: 'open-packet',
          packetTitle: pkt.packetTitle,
          gain: gainLabel,
          text: `${heroName}拆开了${pkt.sender}的「${pkt.packetTitle}」，抢得 ${gainLabel}`,
        });
        bridge.notify('success', `已拆开「${pkt.packetTitle}」，入账 ${gainLabel}`);
        refreshAllViews();
      } catch (err) {
        bridge.notify('error', `拆开红包失败：${err?.message || '未知异常'}`);
      }
    };

    // Action: Send Red Packet (deduct real stones or bag item)
    const handleCreateRedPacket = async ({ title, mode, targetName, itemKey, qty }) => {
      if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
        bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
        return false;
      }
      const cleanQty = Math.floor(Number(qty || 0));
      if (!itemKey || !Number.isFinite(cleanQty) || cleanQty <= 0) {
        bridge.notify('warning', '请输入大于 0 的灵石或灵物数量');
        return false;
      }
      try {
        const stat = readLiveStatDataCompat(bridge);
        const available = getBagQty(stat, itemKey);
        if (available < cleanQty) {
          bridge.notify('warning', `储物袋中「${itemKey}」仅有 ${available}，不足 ${cleanQty}`);
          return false;
        }
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const heroRealm = String(unwrapVal(stat?.主角?.境界) || '修士').split('（')[0];
        const worldTime = String(unwrapVal(stat?.世界?.当前时间) || '方才');
        const shortTime = worldTime.split('·').pop()?.trim() || '方才';

        const res = await mutateStatDataCompat(bridge, (draft) => {
          const cur = readBagItemQty(draft, itemKey);
          writeBagItemQty(draft, itemKey, cur - cleanQty, readBagItemDesc(draft, itemKey));
        });
        if (!res?.ok) return false;

        const pktId = `pkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cleanTitle = String(title || '').trim() || (mode === 'exclusive' && targetName ? `致${targetName}专属灵包` : '大道贺喜红包');

        appendMessage({
          id: pktId,
          type: 'redpacket',
          sender: heroName,
          rank: heroRealm.slice(0, 4),
          time: shortTime,
          isSelf: true,
          packetTitle: cleanTitle,
          packetMode: mode === 'exclusive' ? 'exclusive' : 'lucky',
          targetName: mode === 'exclusive' ? String(targetName || '') : '',
          rewardItem: itemKey,
          rewardQty: cleanQty,
          bonusItem: '',
          bonusQty: 0,
          opened: true,
          claims: [{ name: '群友抢包中', detail: `总额 ${cleanQty} ${itemKey}` }],
        });

        recordPendingRefund(
          {
            bagDeltas: { [itemKey]: cleanQty },
            messageIdsAdded: [pktId],
          },
          `发出${mode === 'exclusive' ? `专属(@${targetName})` : '拼手气'}红包「${cleanTitle}」：${cleanQty} ${itemKey}`,
          res.anchor
        );
        recordFloorLedger({
          anchor: res.anchor,
          baseStatBefore: res.baseStatBefore,
          afterStat: res.statData,
          netBagDeltas: { [itemKey]: -cleanQty },
        });
        await dispatchAction({
          kind: 'send-packet',
          packetId: pktId,
          packetTitle: cleanTitle,
          mode,
          targetName: targetName || '',
          itemKey,
          qty: cleanQty,
          text: `${heroName}在诸天聊天群发出${mode === 'exclusive' ? `给${targetName}的专属` : '拼手气'}红包「${cleanTitle}」（${cleanQty} ${itemKey}）`,
        });
        bridge.notify('success', `已扣除 ${cleanQty} ${itemKey} 并发出「${cleanTitle}」`);
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `发红包失败：${err?.message || '未知异常'}`);
        return false;
      }
    };

    // Action: Showcase treasure from protagonist's real 器物 / 功法 / 储物袋
    const handleShowcaseTreasure = async ({ category, itemName, askPriceStone, askPriceQty, note }) => {
      if (!itemName) {
        bridge.notify('warning', '请选择要晒出的灵宝或功法');
        return false;
      }
      try {
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const heroRealm = String(unwrapVal(stat?.主角?.境界) || '修士').split('（')[0];
        const worldTime = String(unwrapVal(stat?.世界?.当前时间) || '方才');
        const shortTime = worldTime.split('·').pop()?.trim() || '方才';

        let grade = '灵品';
        let desc = String(note || '').trim();
        if (category === '器物') {
          const obj = unwrapVal(getStatSectionObject(stat, '器物', false)?.[itemName]) || {};
          grade = String(unwrapVal(obj.等级) || '玄阶法宝');
          if (!desc) desc = String(unwrapVal(obj.描述) || '主角随身祭炼的灵器法宝。');
        } else if (category === '功法') {
          const obj = unwrapVal(getStatSectionObject(stat, '功法', false)?.[itemName]) || {};
          grade = String(unwrapVal(obj.境界) || '珍稀功法');
          if (!desc) desc = String(unwrapVal(obj.描述) || '玄妙非凡的修真法门。');
        } else {
          const obj = unwrapVal(getStatBagObject(stat, false)?.[itemName]) || {};
          grade = `存量 ${Number(unwrapVal(obj.数量) || 1)}`;
          if (!desc) desc = String(unwrapVal(obj.描述) || '储物袋珍藏灵物。');
        }

        const msgId = `trs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        appendMessage({
          id: msgId,
          type: 'treasure',
          sender: heroName,
          rank: heroRealm.slice(0, 4),
          time: shortTime,
          isSelf: true,
          treasureName: `${itemName} · 鉴宝灵卡`,
          itemName,
          itemKind: category,
          grade,
          costStone: askPriceStone || '中品灵石',
          costQty: Math.max(0, Math.floor(Number(askPriceQty || 0))),
          desc,
          exchanged: false,
          isHeroShowcase: true,
        });
        recordPendingRefund(
          { messageIdsAdded: [msgId] },
          `在群内晒出${category}「${itemName}」求诸天道友品鉴`
        );
        await dispatchAction({
          kind: 'showcase',
          category,
          itemName,
          grade,
          text: `${heroName}在诸天聊天群晒出${category}「${itemName}」（${grade}）邀群友鉴宝估价`,
        });
        bridge.notify('success', `已晒出「${itemName} · 鉴宝灵卡」并入队等待群友品评`);
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `晒宝失败：${err?.message || '未知异常'}`);
        return false;
      }
    };

    // Action: Exchange for a group member's treasure card (full-category routing: 功法 / 储物袋灵物丹药 / 器物)
    const handleBuyTreasureCard = async (msgId) => {
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return false;
        }
        const st = ensureState();
        const msgs = Array.isArray(st.messages) ? [...st.messages] : [];
        const idx = msgs.findIndex((m) => m.id === msgId);
        if (idx < 0) return false;
        const card = msgs[idx];
        if (card.exchanged || card.isHeroShowcase) return false;

        const stat = readLiveStatDataCompat(bridge);
        const costStone = String(card.costStone || '上品灵石');
        const costQty = Math.max(1, Math.floor(Number(card.costQty || 1)));
        if (getBagQty(stat, costStone) < costQty) {
          bridge.notify('warning', `${costStone}不足 ${costQty}，暂无法与${card.sender}易物`);
          return false;
        }

        const itemName = String(card.itemName || card.treasureName).trim();
        const itemKind = String(card.itemKind || '器物').trim();
        const isArt = itemKind === '功法';
        const isBagItem = !isArt && /(储物袋|丹药|灵物|灵药|材料|符箓|灵石)/.test(itemKind);
        const grantQty = Math.max(1, Math.floor(Number(card.itemQty || card.qty || 1)));

        const artObj = isArt
          ? {
              类型: String(card.artifactType || '跨界秘典'),
              境界: String(card.grade || '初窥门径'),
              熟练度: 10,
              描述: String(card.desc || '自诸天聊天群易物所得功法。'),
            }
          : null;
        const artifactObj =
          !isArt && !isBagItem
            ? {
                等级: String(card.grade || '天阶下品'),
                类型: String(card.artifactType || '法宝'),
                损耗度: 0,
                状态: '完好',
                描述: String(card.desc || '自诸天聊天群易物所得珍品。'),
              }
            : null;

        const res = await mutateStatDataCompat(bridge, (draft) => {
          const curCost = readBagItemQty(draft, costStone);
          writeBagItemQty(draft, costStone, curCost - costQty, readBagItemDesc(draft, costStone));

          if (isArt && artObj) {
            const gongfa = getStatSectionObject(draft, '功法', true);
            gongfa[itemName] = clonePlainData(artObj);
          } else if (isBagItem) {
            const curItemQty = readBagItemQty(draft, itemName);
            writeBagItemQty(
              draft,
              itemName,
              curItemQty + grantQty,
              readBagItemDesc(draft, itemName) || String(card.desc || '自诸天聊天群易物所得灵物。')
            );
          } else if (artifactObj) {
            const artifacts = getStatSectionObject(draft, '器物', true);
            artifacts[itemName] = clonePlainData(artifactObj);
          }
        });
        if (!res?.ok) return false;

        msgs[idx] = { ...card, exchanged: true };
        bridge.setWidgetState((prev) => ({ ...prev, messages: msgs }));
        const bagDeltas = { [costStone]: costQty };
        const netBagDeltas = { [costStone]: -costQty };
        if (isBagItem) {
          bagDeltas[itemName] = (bagDeltas[itemName] || 0) - grantQty;
          netBagDeltas[itemName] = (netBagDeltas[itemName] || 0) + grantQty;
        }
        const categoryLabel = isArt ? '功法' : isBagItem ? '灵物' : '器物';
        const targetLabel = isArt ? '主角功法栏' : isBagItem ? '主角储物袋' : '主角器物栏';
        recordPendingRefund(
          {
            bagDeltas,
            removedArtifacts: !isArt && !isBagItem ? [itemName] : [],
            removedArts: isArt ? [itemName] : [],
            revertTreasureIds: [msgId],
          },
          `花费 ${costQty} ${costStone} 购入${categoryLabel}「${itemName}」${isBagItem && grantQty > 1 ? ` ×${grantQty}` : ''}`,
          res.anchor
        );
        recordFloorLedger({
          anchor: res.anchor,
          baseStatBefore: res.baseStatBefore,
          afterStat: res.statData,
          netBagDeltas,
          grantedArtifacts: artifactObj ? { [itemName]: artifactObj } : {},
          grantedArts: artObj ? { [itemName]: artObj } : {},
        });
        await dispatchAction({
          kind: 'trade-treasure',
          seller: card.sender,
          itemName,
          itemKind: categoryLabel,
          cost: `${costQty} ${costStone}`,
          text: `与群友${card.sender}完成鉴宝交割，以 ${costQty} ${costStone} 购得${categoryLabel}「${itemName}」`,
        });
        bridge.notify('success', `已购入${categoryLabel}「${itemName}」并收入${targetLabel}`);
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `易物交割失败：${err?.message || '未知异常'}`);
        return false;
      }
    };

    // Action: Complete World Bounty (full-category reward ledger & rollback parity)
    const handleCompleteBounty = async (bountyId) => {
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return;
        }
        const st = ensureState();
        const bounties = Array.isArray(st.bounties) ? [...st.bounties] : [];
        const idx = bounties.findIndex((b) => b.id === bountyId);
        if (idx < 0 || bounties[idx].done) return;
        const b = bounties[idx];
        const stat = readLiveStatDataCompat(bridge);

        if (getBagQty(stat, b.costItem) < b.costQty) {
          bridge.notify('warning', `储物袋「${b.costItem}」不足 ${b.costQty}，无法交付悬赏`);
          return;
        }

        const rewardName = String(b.rewardName || '').trim();
        const rewardKind = String(b.rewardKind || '').trim();
        const hasExplicitStone = Boolean(b.rewardStone && Number(b.rewardStoneQty) > 0);
        const shouldGrantBagReward =
          rewardKind !== '器物' &&
          rewardKind !== '功法' &&
          Boolean(rewardName) &&
          !(hasExplicitStone && rewardName === String(b.rewardStone).trim());
        const bagRewardQty = Math.max(1, Math.floor(Number(b.rewardQty || 1)));
        const rewardArtifactObj =
          rewardKind === '器物' && rewardName
            ? {
                等级: '地阶上品',
                类型: '群易灵宝',
                损耗度: 0,
                状态: '完好',
                描述: b.rewardDesc || `群悬赏报酬（${b.publisher}）`,
              }
            : null;
        const rewardArtObj =
          rewardKind === '功法' && rewardName
            ? {
                类型: '跨界秘典',
                境界: '初窥门径',
                熟练度: 12,
                描述: b.rewardDesc || `群悬赏报酬（${b.publisher}）`,
              }
            : null;

        const res = await mutateStatDataCompat(bridge, (draft) => {
          const curCost = readBagItemQty(draft, b.costItem);
          writeBagItemQty(draft, b.costItem, curCost - b.costQty, readBagItemDesc(draft, b.costItem));

          if (hasExplicitStone) {
            const curS = readBagItemQty(draft, b.rewardStone);
            writeBagItemQty(
              draft,
              b.rewardStone,
              curS + Number(b.rewardStoneQty),
              readBagItemDesc(draft, b.rewardStone) || `群悬赏报酬（${b.publisher}）`
            );
          }
          if (rewardArtifactObj) {
            const artifacts = getStatSectionObject(draft, '器物', true);
            artifacts[rewardName] = clonePlainData(rewardArtifactObj);
          } else if (rewardArtObj) {
            const gongfa = getStatSectionObject(draft, '功法', true);
            gongfa[rewardName] = clonePlainData(rewardArtObj);
          } else if (shouldGrantBagReward) {
            const curBag = readBagItemQty(draft, rewardName);
            writeBagItemQty(
              draft,
              rewardName,
              curBag + bagRewardQty,
              readBagItemDesc(draft, rewardName) || b.rewardDesc || `群悬赏报酬（${b.publisher}）`
            );
          }
        });
        if (!res?.ok) return;

        bounties[idx] = { ...b, done: true };
        const ptsGain = Number(b.rewardPoints || 20);
        bridge.setWidgetState((prev) => ({
          ...prev,
          bounties,
          points: Number(prev?.points || 0) + ptsGain,
        }));

        const bagDeltas = { [b.costItem]: b.costQty };
        const netBagDeltas = { [b.costItem]: -b.costQty };
        if (hasExplicitStone) {
          bagDeltas[b.rewardStone] = (bagDeltas[b.rewardStone] || 0) - Number(b.rewardStoneQty);
          netBagDeltas[b.rewardStone] = (netBagDeltas[b.rewardStone] || 0) + Number(b.rewardStoneQty);
        }
        if (shouldGrantBagReward) {
          bagDeltas[rewardName] = (bagDeltas[rewardName] || 0) - bagRewardQty;
          netBagDeltas[rewardName] = (netBagDeltas[rewardName] || 0) + bagRewardQty;
        }
        recordPendingRefund(
          {
            bagDeltas,
            removedArtifacts: rewardArtifactObj ? [rewardName] : [],
            removedArts: rewardArtObj ? [rewardName] : [],
            pointsDelta: -ptsGain,
            revertBountyIds: [bountyId],
          },
          `交付${b.publisher}悬赏「${b.title}」，获「${rewardName || b.rewardStone}」+${ptsGain} 群积分`,
          res.anchor
        );
        recordFloorLedger({
          anchor: res.anchor,
          baseStatBefore: res.baseStatBefore,
          afterStat: res.statData,
          netBagDeltas,
          grantedArtifacts: rewardArtifactObj ? { [rewardName]: rewardArtifactObj } : {},
          grantedArts: rewardArtObj ? { [rewardName]: rewardArtObj } : {},
        });
        await dispatchAction({
          kind: 'bounty',
          publisher: b.publisher,
          title: b.title,
          reward: rewardName || b.rewardStone,
          text: `在诸天聊天群交付${b.publisher}悬赏「${b.title}」，消耗 ${b.costQty} ${b.costItem} 换得「${rewardName || b.rewardStone}」`,
        });
        bridge.notify('success', `悬赏交割完成！已获得「${rewardName || b.rewardStone}」并 +${ptsGain} 群积分`);
        refreshAllViews();
      } catch (err) {
        bridge.notify('error', `交付悬赏失败：${err?.message || '未知异常'}`);
      }
    };

    // Action: Daily Group Sign-in (keyed to 世界.当前时间)
    const handleSignIn = async () => {
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return;
        }
        const st = ensureState();
        const stat = readLiveStatDataCompat(bridge);
        const worldTime = String(unwrapVal(stat?.世界?.当前时间) || '玄天历 · 默认时辰');
        if (st.lastSignInTime === worldTime) {
          bridge.notify('info', '当前时辰已签到，可在左栏推进修真历后再次签到');
          return;
        }
        const res = await mutateStatDataCompat(bridge, (draft) => {
          const cur = readBagItemQty(draft, '下品灵石');
          writeBagItemQty(
            draft,
            '下品灵石',
            cur + 60,
            readBagItemDesc(draft, '下品灵石') || '修真界基础流通灵石'
          );
        });
        if (!res?.ok) return;

        const prevStamp = st.lastSignInTime || '';
        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Number(prev?.points || 0) + 35,
          lastSignInTime: worldTime,
        }));
        recordPendingRefund(
          {
            bagDeltas: { 下品灵石: -60 },
            pointsDelta: -35,
            restoreSignInTime: prevStamp,
          },
          `完成群签到（${worldTime}），获得 60 下品灵石 + 35 群积分`,
          res.anchor
        );
        recordFloorLedger({
          anchor: res.anchor,
          baseStatBefore: res.baseStatBefore,
          afterStat: res.statData,
          netBagDeltas: { 下品灵石: 60 },
        });
        await dispatchAction({
          kind: 'signin',
          worldTime,
          text: `于 ${worldTime} 在诸天聊天群完成每日签到，获 60 下品灵石与 35 群积分`,
        });
        bridge.notify('success', '群签到成功！入账 60 下品灵石与 35 群积分');
        refreshAllViews();
      } catch (err) {
        bridge.notify('error', `群签到失败：${err?.message || '未知异常'}`);
      }
    };

    const resolveArtifactGradeLabel = (info) =>
      String(
        unwrapVal(info?.tier) ?? unwrapVal(info?.品阶) ?? unwrapVal(info?.等级) ?? '器物'
      ).trim() || '器物';

    const resolveArtifactWear = (info) => {
      const rawWear = unwrapVal(info?.损耗度);
      if (rawWear !== undefined && rawWear !== null && rawWear !== '' && Number.isFinite(Number(rawWear))) {
        return Math.max(0, Math.min(100, Math.round(Number(rawWear))));
      }
      const rawDura = unwrapVal(info?.durability ?? info?.耐久度);
      if (rawDura !== undefined && rawDura !== null && rawDura !== '' && Number.isFinite(Number(rawDura))) {
        return Math.max(0, Math.min(100, 100 - Math.round(Number(rawDura))));
      }
      return 0;
    };

    const estimatePawnValuation = (category, name, info, qty = 1) => {
      const cleanQty = Math.max(1, Math.floor(Number(qty || 1)));
      const nm = String(name || '').trim();
      if (category === '灵石') {
        if (nm === '下品灵石') return Math.floor(cleanQty / 10);
        if (nm === '中品灵石') return cleanQty * 2;
        if (nm === '上品灵石') return cleanQty * 12;
        if (nm === '极品灵石') return cleanQty * 110;
        if (nm === '仙灵石' || nm === '仙石') return cleanQty * 280;
        return Math.floor(cleanQty / 10);
      }
      if (category === '器物') {
        const gradeText = `${resolveArtifactGradeLabel(info)} ${String(unwrapVal(info?.类型) || '')} ${nm}`;
        let base = 24;
        if (/仙器/.test(gradeText) && !/伪仙器|胚子/.test(gradeText)) base = 680;
        else if (/伪仙器|仙器胚子/.test(gradeText)) base = 480;
        else if (/先天灵宝/.test(gradeText)) base = 360;
        else if (/通天灵宝|仿制灵宝|灵宝/.test(gradeText)) base = 200;
        else if (/古宝/.test(gradeText)) base = 110;
        else if (/四阶|五阶/.test(gradeText)) base = 90;
        else if (/法宝|三阶/.test(gradeText)) base = 50;
        else if (/法器|一阶|二阶/.test(gradeText)) base = 22;
        const wear = resolveArtifactWear(info);
        const wearFactor = wear >= 100 ? 0.25 : Math.max(0.35, 1 - wear * 0.005);
        return Math.max(5, Math.round(base * wearFactor));
      }
      const descText = `${nm} ${String(unwrapVal(info?.描述) || '')}`;
      let unitPts = 5;
      if (/玄黄|超脱|帝流浆|混沌道果|渡劫仙丹|蕴仙|化界|玄道|不死花|九纹仙韵/.test(descText)) unitPts = 160;
      else if (/虚灵丹|天罡合体|虚合破元|十万年|百万年|九转还魂|三元归一|空灵晶|化婴丹|替死|无瑕极品/.test(descText)) unitPts = 90;
      else if (/万年|悟道古茶|血玉参|相生神游|凝金丹|龙血|绿液|御兽袋|遁逃|佛怒火莲/.test(descText)) unitPts = 45;
      else if (/千年|筑基丹|妖丹|内丹|剑气符|护道|掩体/.test(descText)) unitPts = 18;
      else if (/百年|护心符|灵药|灵草|精血|材料|符|奇葩/.test(descText)) unitPts = 10;
      return unitPts * cleanQty;
    };

    const getHanHaggleQuote = (category, name, pts) => {
      if (pts <= 0) {
        return '韩天尊斜睨一眼：「十块下品灵石都凑不齐？莫拿沙砾来糊弄老夫！」';
      }
      if (category === '器物') {
        return `韩天尊捏着算盘打量「${name}」：「成色也就一般，还带旧主气机，最多作价 ${pts} 积分，爱当不当！」`;
      }
      if (category === '灵石') {
        return `韩天尊飞快扫过灵石纯度：「跨界折算损耗大得很，给足你 ${pts} 积分算老夫厚道了。」`;
      }
      return `韩天尊拨弄小绿瓶撇嘴道：「这「${name}」灵气散了不少，勉强折你 ${pts} 积分，换不换痛快点！」`;
    };

    const buildRipenedHerbResult = (sourceName, sourceDesc) => {
      const clean = String(sourceName || '').trim();
      let nextName = '';
      if (/十万年/.test(clean)) nextName = clean.replace(/十万年/g, '百万年');
      else if (/百万年/.test(clean)) nextName = clean.startsWith('仙品·') ? clean : `仙品·${clean}`;
      else if (/百年/.test(clean)) nextName = clean.replace(/百年/g, '千年');
      else if (/千年/.test(clean)) nextName = clean.replace(/千年/g, '万年');
      else if (/万年/.test(clean)) nextName = clean.replace(/万年/g, '十万年');
      else nextName = `千年·${clean}`;
      const baseDesc = String(sourceDesc || clean).trim();
      const nextDesc = baseDesc.includes('掌天小绿瓶灵液隔空催熟')
        ? baseDesc
        : `${baseDesc}（经韩天尊掌天小绿瓶灵液隔空催熟，药龄暴涨、药性醇厚精纯，可充作高阶炼丹或破境丹药主药）`;
      return { nextName, nextDesc };
    };

    const buildRefinedPillResult = (sourceName, sourceDesc) => {
      const clean = String(sourceName || '').trim();
      let nextName = '';
      if (/残次|下品|次品|粗制/.test(clean)) {
        nextName = clean.replace(/残次|下品|次品|粗制/g, '无瑕极品');
      } else if (/中品|上品|普通/.test(clean)) {
        nextName = clean.replace(/中品|上品|普通/g, '无瑕极品');
      } else if (/极品/.test(clean)) {
        nextName = clean.replace(/极品/g, '九纹仙韵');
      } else if (/无瑕|九纹/.test(clean)) {
        nextName = clean.startsWith('九纹仙韵·') ? clean : `九纹仙韵·${clean.replace(/^无瑕极品·/, '')}`;
      } else {
        nextName = `无瑕极品·${clean}`;
      }
      const baseDesc = String(sourceDesc || clean).trim();
      const nextDesc = baseDesc.includes('炎帝萧炎隔空帝炎淬炼提纯')
        ? baseDesc
        : `${baseDesc}（经炎帝萧炎隔空帝炎淬炼提纯，杂质与丹毒彻底焚净，药效倍增、温润易化）`;
      return { nextName, nextDesc };
    };

    // Action: Redeem Points Shop Item (supports 功法 / 灵石 / 丹药 / 器物 / 符箓 / 大佬帮助 + 随机盲盒 + 伪仙器方案B自封)
    const handleRedeemPoints = async (itemSpec) => {
      if (shopActionBusy) {
        bridge.notify('info', '正在结算上一笔兑换，请稍候...');
        return;
      }
      shopActionBusy = true;
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return;
        }
        const st = ensureState();
        if (Number(st.points || 0) < itemSpec.costPoints) {
          bridge.notify('warning', `群积分不足 ${itemSpec.costPoints}，请先签到或交付群悬赏`);
          return;
        }
        if (itemSpec.interactivePanel) {
          openDetailOrDrawer(itemSpec.interactivePanel, { itemSpecId: itemSpec.id });
          return;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');

        const isHelp = itemSpec.kind === '帮助';
        if (isHelp && resolveEffectiveImmediate(st) && isWaitingImmediateReply()) {
          bridge.notify('info', '诸天群友正在神念传音，请稍候...');
          return;
        }

        const rolledPoolItem =
          Array.isArray(itemSpec.randomGrantPool) && itemSpec.randomGrantPool.length > 0
            ? itemSpec.randomGrantPool[Math.floor(Math.random() * itemSpec.randomGrantPool.length)]
            : null;

        const redeemedArtObj =
          itemSpec.kind === '功法'
            ? {
                类型: String(itemSpec.artType || '玄阶-跨界秘典'),
                境界: '入门',
                熟练度: 0,
                描述: itemSpec.desc,
              }
            : null;

        const isDefaultSealed = Boolean(itemSpec.defaultSealed);
        const redeemedArtifactObj =
          itemSpec.kind === '器物'
            ? {
                id: String(itemSpec.id || `art_${itemSpec.name}`),
                name: itemSpec.name,
                tier: String(itemSpec.grade || '上品法器'),
                品阶: String(itemSpec.grade || '上品法器'),
                等级: String(itemSpec.grade || '上品法器'),
                类型: String(itemSpec.artifactType || '群易灵宝'),
                slot: String(itemSpec.slot || 'main'),
                dc_req: Number.isFinite(Number(itemSpec.dc_req)) ? Number(itemSpec.dc_req) : 0,
                dc_bonus: Number.isFinite(Number(itemSpec.dc_bonus)) ? Number(itemSpec.dc_bonus) : 1,
                categories: Array.isArray(itemSpec.categories) ? [...itemSpec.categories] : ['攻伐'],
                state: isDefaultSealed ? 'sealed' : 'normal',
                状态: isDefaultSealed ? '封印' : '完好',
                owner_brand: isDefaultSealed ? '器灵自封' : '已炼化',
                durability: 100,
                损耗度: 0,
                visible_aura: String(itemSpec.visible_aura || '灵光内蕴'),
                quirk: String(itemSpec.quirk || ''),
                描述: itemSpec.desc,
              }
            : null;

        const bagOrStoneKey = rolledPoolItem
          ? String(rolledPoolItem.itemKey || '').trim()
          : isHelp
            ? String(itemSpec.grantItem || '').trim()
            : String(itemSpec.stoneKey || itemSpec.itemKey || itemSpec.name).trim();
        const addQty = Math.max(
          1,
          Math.floor(Number(rolledPoolItem ? rolledPoolItem.qty || 1 : isHelp ? itemSpec.grantQty || 1 : itemSpec.qty || 1))
        );
        const bagOrStoneDesc = rolledPoolItem
          ? String(rolledPoolItem.desc || itemSpec.desc || '')
          : isHelp
            ? String(itemSpec.grantDesc || itemSpec.desc || '')
            : String(itemSpec.desc || '');
        const needsStatMutation = Boolean(redeemedArtObj || redeemedArtifactObj || bagOrStoneKey);

        let mutateRes = null;
        if (needsStatMutation) {
          mutateRes = await mutateStatDataCompat(bridge, (draft) => {
            if (redeemedArtObj) {
              const gongfa = getStatSectionObject(draft, '功法', true);
              gongfa[itemSpec.name] = clonePlainData(redeemedArtObj);
            } else if (redeemedArtifactObj) {
              const artifacts = getStatSectionObject(draft, '器物', true);
              artifacts[itemSpec.name] = clonePlainData(redeemedArtifactObj);
            } else if (bagOrStoneKey) {
              const cur = readBagItemQty(draft, bagOrStoneKey);
              writeBagItemQty(
                draft,
                bagOrStoneKey,
                cur + addQty,
                readBagItemDesc(draft, bagOrStoneKey) || bagOrStoneDesc
              );
            }
          });
          if (!mutateRes?.ok) return;
        }

        const addedMsgIds = [];
        if (isHelp) {
          const helpMsgId = `help_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          addedMsgIds.push(helpMsgId);
          appendMessage({
            id: helpMsgId,
            type: 'system',
            text: `✦ ${heroName}消耗 ${itemSpec.costPoints} 群积分发起跨界求援：【${itemSpec.name}】${bagOrStoneKey ? `（已随阵赐下「${bagOrStoneKey}」×${addQty}${rolledPoolItem?.note ? ` · ${rolledPoolItem.note}` : ''}）` : ''}，静候${itemSpec.helper || '诸天大佬'}显圣回应！`,
          });
        }

        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Math.max(0, Number(prev?.points || 0) - itemSpec.costPoints),
        }));

        const grantsBagOrStone = !redeemedArtObj && !redeemedArtifactObj && Boolean(bagOrStoneKey);
        const anchor = mutateRes?.anchor || resolveLiveChatAndFloor(null, bridge.getWidgetState() || {});
        recordPendingRefund(
          {
            bagDeltas: grantsBagOrStone ? { [bagOrStoneKey]: -addQty } : {},
            removedArtifacts: redeemedArtifactObj ? [itemSpec.name] : [],
            removedArts: redeemedArtObj ? [itemSpec.name] : [],
            messageIdsAdded: addedMsgIds,
            pointsDelta: itemSpec.costPoints,
          },
          `消耗 ${itemSpec.costPoints} 群积分兑换${isHelp ? '跨界帮助' : ''}「${itemSpec.name}」${rolledPoolItem ? `（开出「${bagOrStoneKey}」）` : ''}`,
          anchor
        );

        if (mutateRes?.ok) {
          recordFloorLedger({
            anchor: mutateRes.anchor,
            baseStatBefore: mutateRes.baseStatBefore,
            afterStat: mutateRes.statData,
            netBagDeltas: grantsBagOrStone ? { [bagOrStoneKey]: addQty } : {},
            grantedArtifacts: redeemedArtifactObj ? { [itemSpec.name]: redeemedArtifactObj } : {},
            grantedArts: redeemedArtObj ? { [itemSpec.name]: redeemedArtObj } : {},
          });
        }

        if (isHelp) {
          const rolledSummary = rolledPoolItem ? `，手气抽中了「${bagOrStoneKey}」×${addQty}` : '';
          await dispatchAction({
            kind: 'redeem-help',
            helper: itemSpec.helper || '诸天大佬',
            serviceName: itemSpec.name,
            costPoints: itemSpec.costPoints,
            grantItem: bagOrStoneKey || '',
            text: `${heroName}在诸天聊天群积分阁消耗 ${itemSpec.costPoints} 积分兑换「${itemSpec.name}」${rolledSummary}：${itemSpec.helpPrompt || itemSpec.desc}`,
          });
          const willImmediate = resolveEffectiveImmediate(ensureState());
          bridge.notify(
            'success',
            rolledPoolItem
              ? `开出奇丹「${bagOrStoneKey}」×${addQty}！${willImmediate ? '白小纯正在群里嘚瑟回应' : '已入储物袋'}`
              : willImmediate
                ? `已兑换「${itemSpec.name}」，${itemSpec.helper || '诸天大佬'}正在隔空回应！`
                : `已兑换「${itemSpec.name}」${bagOrStoneKey ? `（获「${bagOrStoneKey}」）` : ''}，大佬支援已记入下轮剧情结算`
          );
        } else {
          const targetLabel = redeemedArtObj
            ? '主角功法栏'
            : redeemedArtifactObj
              ? '主角器物栏'
              : itemSpec.kind === '灵石' && hasDedicatedStoneWallet(stat)
                ? '主角灵石袋'
                : '主角储物袋';
          const sealedHint = isDefaultSealed ? '（初得为器灵自封态，请前往「李七夜·万古鉴宝启封」解封后穿戴）' : '';
          bridge.notify('success', `已兑换「${itemSpec.name}」并同步至${targetLabel}${sealedHint}`);
        }
        refreshAllViews();
      } catch (err) {
        bridge.notify('error', `积分兑换失败：${err?.message || '未知异常'}`);
      } finally {
        shopActionBusy = false;
      }
    };

    // Action: Pawn surplus stones, bag items, or artifacts for group points
    const handlePawnAsset = async ({ category, name, qty }) => {
      if (shopActionBusy) {
        bridge.notify('info', '正在处理上一笔操作，请稍候...');
        return false;
      }
      shopActionBusy = true;
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return false;
        }
        const st = ensureState();
        if (resolveEffectiveImmediate(st) && isWaitingImmediateReply()) {
          bridge.notify('info', '诸天群友正在神念传音，请稍候...');
          return false;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const artifacts = getStatSectionObject(stat, '器物', false) || {};
        const bag = getStatBagObject(stat, false) || {};

        let cleanQty = 1;
        let info = null;
        if (category === '器物') {
          if (!name || !(name in artifacts)) {
            bridge.notify('warning', `器物栏中未找到「${name}」`);
            return false;
          }
          info = clonePlainData(artifacts[name]);
        } else {
          const owned = getBagQty(stat, name);
          cleanQty = Math.floor(Number(qty || 0));
          if (!Number.isFinite(cleanQty) || cleanQty <= 0 || owned < cleanQty) {
            bridge.notify('warning', `「${name}」数量不足 ${cleanQty}（当前持有 ${owned}）`);
            return false;
          }
          info = unwrapVal(bag[name]) || {};
        }

        const gainPoints = estimatePawnValuation(category, name, info, cleanQty);
        if (gainPoints <= 0) {
          bridge.notify('warning', '下品灵石典当至少需 10 枚起兑（每 10 枚折 1 积分）');
          return false;
        }

        const mutateRes = await mutateStatDataCompat(bridge, (draft) => {
          if (category === '器物') {
            const artsObj = getStatSectionObject(draft, '器物', false);
            if (artsObj) delete artsObj[name];
          } else {
            const cur = readBagItemQty(draft, name);
            writeBagItemQty(draft, name, cur - cleanQty, readBagItemDesc(draft, name));
          }
        });
        if (!mutateRes?.ok) return false;

        const msgId = `pawn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const itemLabel = category === '器物' ? `器物「${name}」` : `「${name}」×${cleanQty}`;
        appendMessage({
          id: msgId,
          type: 'system',
          text: `🪙 ${heroName}在群内典当${itemLabel}，经韩天尊压价折算入账 +${gainPoints} 群积分！`,
        });

        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Number(prev?.points || 0) + gainPoints,
        }));

        recordPendingRefund(
          {
            bagDeltas: category === '器物' ? {} : { [name]: cleanQty },
            restoreArtifacts: category === '器物' ? { [name]: info } : {},
            messageIdsAdded: [msgId],
            pointsDelta: -gainPoints,
          },
          `典当${itemLabel}，获 +${gainPoints} 群积分`,
          mutateRes.anchor
        );
        recordFloorLedger({
          anchor: mutateRes.anchor,
          baseStatBefore: mutateRes.baseStatBefore,
          afterStat: mutateRes.statData,
          netBagDeltas: category === '器物' ? {} : { [name]: -cleanQty },
          removedArtifactNames: category === '器物' ? [name] : [],
        });

        await dispatchAction({
          kind: 'pawn-item',
          category,
          itemName: name,
          qty: cleanQty,
          gainPoints,
          text: `${heroName}在诸天聊天群典当${itemLabel}换取 ${gainPoints} 群积分（请韩天尊接茬压价砍价吐槽或群友打趣品评）`,
        });
        bridge.notify('success', `典当成功！已扣除${itemLabel}，入账 +${gainPoints} 群积分`);
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `典当换分失败：${err?.message || '未知异常'}`);
        return false;
      } finally {
        shopActionBusy = false;
      }
    };

    const canCrossRealmPeer = () =>
      liveCtx?.crossRealmFortuneLink !== false &&
      typeof bridge?.setPeerWidgetState === 'function' &&
      typeof bridge?.getPeerWidgetState === 'function';

    const handleCrossRealmExchange = async (target) => {
      if (shopActionBusy || !canCrossRealmPeer()) return false;
      shopActionBusy = true;
      try {
        const st = ensureState();
        if (Number(st.points || 0) < 10) {
          bridge.notify('warning', '群积分不足 10，无法发起跨界灵汇');
          return false;
        }
        const peerId = target === 'pawn' ? 'myriad-auction-pawn' : 'celestial-livestream';
        const peerRes = bridge.setPeerWidgetState(peerId, (peerPrev) => {
          const base = peerPrev && typeof peerPrev === 'object' ? { ...peerPrev } : {};
          if (peerId === 'myriad-auction-pawn') {
            return {
              ...base,
              pawnTickets: Math.max(0, Number(base.pawnTickets || 0) + 90),
              logs: [
                { id: `xchg_${Date.now()}`, time: '灵汇', text: '自「诸天聊天群」转入 10 群积分，折算 +90 万界当票' },
                ...(Array.isArray(base.logs) ? base.logs : []),
              ].slice(0, 30),
            };
          }
          return {
            ...base,
            initialized: true,
            giftPoints: Math.max(0, Number(base.giftPoints || 0) + 90),
            feed: [
              ...(Array.isArray(base.feed) ? base.feed : []),
              { id: `xchg_${Date.now()}`, type: 'system', text: '✦ 诸天跨界灵汇：自「诸天聊天群」转入 10 群积分，折算 +90 打赏星辉！' },
            ].slice(-40),
          };
        });
        if (!peerRes) {
          bridge.notify('warning', '当前未开启「诸天跨界气运互通」或目标模块暂不可达');
          return false;
        }
        const msgId = `xzcg_xchg_${Date.now()}`;
        const gainText = peerId === 'myriad-auction-pawn' ? '+90 万界当票（万界当铺）' : '+90 打赏星辉（天幕直播间）';
        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Math.max(0, Number(prev?.points || 0) - 10),
          messages: [
            ...(prev?.messages || []),
            { id: msgId, type: 'system', text: `✦ 跨界灵汇：消耗 10 群积分兑换 ${gainText}！` },
          ].slice(-60),
        }));
        recordPendingRefund(
          {
            pointsDelta: 10,
            messageIdsAdded: [msgId],
            peerDeltas: [{ widgetId: peerId, field: peerId === 'myriad-auction-pawn' ? 'pawnTickets' : 'giftPoints', delta: -90 }],
          },
          `跨界灵汇：10 群积分兑换 ${gainText}`
        );
        bridge.notify('success', `跨界灵汇成功！已汇入 ${gainText}`);
        refreshAllViews();
        return true;
      } finally {
        shopActionBusy = false;
      }
    };

    const handleInviteCrossRealm = async () => {
      if (shopActionBusy || !canCrossRealmPeer()) return false;
      shopActionBusy = true;
      try {
        const heroName = String(unwrapVal(readLiveStatDataCompat(bridge)?.主角?.姓名) || '我');
        bridge.setPeerWidgetState('celestial-livestream', (peerPrev) => {
          const base = peerPrev && typeof peerPrev === 'object' ? { ...peerPrev } : {};
          return {
            ...base,
            initialized: true,
            viewers: Number(base.viewers || 0) + 260,
            popularity: Number(base.popularity || 0) + 320,
            feed: [
              ...(Array.isArray(base.feed) ? base.feed : []),
              { id: `inv_chat_${Date.now()}`, type: 'system', text: `💬 ${heroName}在诸天聊天群转发了本直播间，群友大佬正在赶来捧场！` },
            ].slice(-40),
          };
        });
        bridge.setPeerWidgetState('myriad-auction-pawn', (peerPrev) => {
          const base = peerPrev && typeof peerPrev === 'object' ? { ...peerPrev } : {};
          return {
            ...base,
            bidLogs: [...(Array.isArray(base.bidLogs) ? base.bidLogs : []), `💬 ${heroName}已邀约诸天聊天群大佬前来拍卖台/当铺围观！`].slice(-12),
          };
        });
        const msgId = `xzcg_inv_${Date.now()}`;
        bridge.setWidgetState((prev) => ({
          ...prev,
          messages: [
            ...(prev?.messages || []),
            { id: msgId, type: 'system', text: `📢 ${heroName}在群内发出联动呼唤：请诸位前辈移步天幕水镜与万界拍卖台捧场抬价/刷礼物！` },
          ].slice(-60),
        }));
        recordPendingRefund({ messageIdsAdded: [msgId] }, '发起诸天跨界联动捧场邀约');
        await dispatchAction({
          kind: 'invite-cross-realm',
          text: `${heroName}在诸天聊天群转发了「万界天幕直播间」与「诸天拍卖会」，邀请韩天尊、炎帝、叶天帝等群友前往围观刷礼物或下场抬价竞拍！`,
        });
        bridge.notify('success', '已向诸天群友发出跨界联动捧场邀约！');
        refreshAllViews();
        return true;
      } finally {
        shopActionBusy = false;
      }
    };

    // Action: Han Tianzun Little Green Bottle Herb Ripening
    const handleHerbRipen = async ({ itemSpec, sourceItem }) => {
      if (shopActionBusy) {
        bridge.notify('info', '正在处理上一笔操作，请稍候...');
        return false;
      }
      shopActionBusy = true;
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return false;
        }
        const st = ensureState();
        if (Number(st.points || 0) < itemSpec.costPoints) {
          bridge.notify('warning', `群积分不足 ${itemSpec.costPoints}`);
          return false;
        }
        if (resolveEffectiveImmediate(st) && isWaitingImmediateReply()) {
          bridge.notify('info', '诸天群友正在神念传音，请稍候...');
          return false;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const hasSource = Boolean(sourceItem && sourceItem !== '__GREEN_LIQUID__');
        if (hasSource && getBagQty(stat, sourceItem) < 1) {
          bridge.notify('warning', `储物袋中「${sourceItem}」不足 1`);
          return false;
        }

        const sourceDesc = hasSource ? readBagItemDesc(stat, sourceItem) : '';
        const ripened = hasSource
          ? buildRipenedHerbResult(sourceItem, sourceDesc)
          : {
              nextName: '掌天绿液',
              nextDesc: '韩天尊自掌天小绿瓶隔空滴下的一滴神秘绿液，可令凡草化灵药、百年灵植一夜蜕变为千年破境主药。',
            };

        const mutateRes = await mutateStatDataCompat(bridge, (draft) => {
          if (hasSource) {
            const curSrc = readBagItemQty(draft, sourceItem);
            writeBagItemQty(draft, sourceItem, curSrc - 1, readBagItemDesc(draft, sourceItem));
          }
          const curDst = readBagItemQty(draft, ripened.nextName);
          writeBagItemQty(
            draft,
            ripened.nextName,
            curDst + 1,
            readBagItemDesc(draft, ripened.nextName) || ripened.nextDesc
          );
        });
        if (!mutateRes?.ok) return false;

        const msgId = `ripen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const summaryTxt = hasSource
          ? `将「${sourceItem}」隔空催熟为「${ripened.nextName}」`
          : `赐下一滴「${ripened.nextName}」`;
        appendMessage({
          id: msgId,
          type: 'system',
          text: `🌿 ${heroName}消耗 ${itemSpec.costPoints} 群积分请韩天尊动用掌天小绿瓶，${summaryTxt}！`,
        });

        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Math.max(0, Number(prev?.points || 0) - itemSpec.costPoints),
        }));

        const bagDeltas = { [ripened.nextName]: -1 };
        const netBagDeltas = { [ripened.nextName]: 1 };
        if (hasSource) {
          bagDeltas[sourceItem] = (bagDeltas[sourceItem] || 0) + 1;
          netBagDeltas[sourceItem] = (netBagDeltas[sourceItem] || 0) - 1;
        }
        recordPendingRefund(
          {
            bagDeltas,
            messageIdsAdded: [msgId],
            pointsDelta: itemSpec.costPoints,
          },
          `消耗 ${itemSpec.costPoints} 群积分催熟灵药：${summaryTxt}`,
          mutateRes.anchor
        );
        recordFloorLedger({
          anchor: mutateRes.anchor,
          baseStatBefore: mutateRes.baseStatBefore,
          afterStat: mutateRes.statData,
          netBagDeltas,
        });

        await dispatchAction({
          kind: 'redeem-help',
          helper: '韩天尊',
          serviceName: itemSpec.name,
          costPoints: itemSpec.costPoints,
          text: `${heroName}在诸天聊天群消耗 ${itemSpec.costPoints} 积分请韩天尊以「小绿瓶催熟」${summaryTxt}，请韩天尊在群内叮嘱主角财不外露并稳健使用`,
        });
        bridge.notify('success', `小绿瓶催熟完成！已获得「${ripened.nextName}」`);
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `灵药催熟失败：${err?.message || '未知异常'}`);
        return false;
      } finally {
        shopActionBusy = false;
      }
    };

    // Action: Emperor Yan (Xiao Yan) Heavenly Flame Pill/Material Refining
    const handlePillRefine = async ({ itemSpec, sourceItem }) => {
      if (shopActionBusy) {
        bridge.notify('info', '正在处理上一笔操作，请稍候...');
        return false;
      }
      shopActionBusy = true;
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return false;
        }
        const st = ensureState();
        if (Number(st.points || 0) < itemSpec.costPoints) {
          bridge.notify('warning', `群积分不足 ${itemSpec.costPoints}`);
          return false;
        }
        if (resolveEffectiveImmediate(st) && isWaitingImmediateReply()) {
          bridge.notify('info', '诸天群友正在神念传音，请稍候...');
          return false;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const hasSource = Boolean(sourceItem && sourceItem !== '__FIRE_LOTUS__');
        if (hasSource && getBagQty(stat, sourceItem) < 1) {
          bridge.notify('warning', `储物袋中「${sourceItem}」不足 1`);
          return false;
        }

        const sourceDesc = hasSource ? readBagItemDesc(stat, sourceItem) : '';
        const refined = hasSource
          ? buildRefinedPillResult(sourceItem, sourceDesc)
          : {
              nextName: '迷你佛怒火莲',
              nextDesc:
                '炎帝萧炎融合多种异火凝成的封印火莲底牌（战略/底牌槽），战时抛出引爆可越阶重创强敌（一次性，用完即消）。',
            };

        const mutateRes = await mutateStatDataCompat(bridge, (draft) => {
          if (hasSource) {
            const curSrc = readBagItemQty(draft, sourceItem);
            writeBagItemQty(draft, sourceItem, curSrc - 1, readBagItemDesc(draft, sourceItem));
          }
          const curDst = readBagItemQty(draft, refined.nextName);
          writeBagItemQty(
            draft,
            refined.nextName,
            curDst + 1,
            readBagItemDesc(draft, refined.nextName) || refined.nextDesc
          );
        });
        if (!mutateRes?.ok) return false;

        const msgId = `refine_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const summaryTxt = hasSource
          ? `以帝炎将「${sourceItem}」提纯淬炼为「${refined.nextName}」`
          : `凝出一枚「${refined.nextName}」入袋作战略底牌`;
        appendMessage({
          id: msgId,
          type: 'system',
          text: `🔥 ${heroName}消耗 ${itemSpec.costPoints} 群积分请炎帝萧炎借来帝炎，${summaryTxt}！`,
        });

        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Math.max(0, Number(prev?.points || 0) - itemSpec.costPoints),
        }));

        const bagDeltas = { [refined.nextName]: -1 };
        const netBagDeltas = { [refined.nextName]: 1 };
        if (hasSource) {
          bagDeltas[sourceItem] = (bagDeltas[sourceItem] || 0) + 1;
          netBagDeltas[sourceItem] = (netBagDeltas[sourceItem] || 0) - 1;
        }
        recordPendingRefund(
          {
            bagDeltas,
            messageIdsAdded: [msgId],
            pointsDelta: itemSpec.costPoints,
          },
          `消耗 ${itemSpec.costPoints} 群积分请炎帝异火提纯：${summaryTxt}`,
          mutateRes.anchor
        );
        recordFloorLedger({
          anchor: mutateRes.anchor,
          baseStatBefore: mutateRes.baseStatBefore,
          afterStat: mutateRes.statData,
          netBagDeltas,
        });

        await dispatchAction({
          kind: 'redeem-help',
          helper: '炎帝萧炎',
          serviceName: itemSpec.name,
          costPoints: itemSpec.costPoints,
          text: `${heroName}在诸天聊天群消耗 ${itemSpec.costPoints} 积分触发「炎帝萧炎·异火提纯」${summaryTxt}，请萧炎豪气回应并指点药力/火候运用`,
        });
        bridge.notify('success', `异火提纯完成！已获得「${refined.nextName}」`);
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `异火提纯失败：${err?.message || '未知异常'}`);
        return false;
      } finally {
        shopActionBusy = false;
      }
    };

    // Action: Cross-realm Artifact Imprint Cleansing & Wear Repair (preserves Scheme B sealed state!)
    const handleArtifactRepair = async ({ itemSpec, targetArtifact }) => {
      if (shopActionBusy) {
        bridge.notify('info', '正在处理上一笔操作，请稍候...');
        return false;
      }
      shopActionBusy = true;
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return false;
        }
        const st = ensureState();
        if (Number(st.points || 0) < itemSpec.costPoints) {
          bridge.notify('warning', `群积分不足 ${itemSpec.costPoints}`);
          return false;
        }
        if (resolveEffectiveImmediate(st) && isWaitingImmediateReply()) {
          bridge.notify('info', '诸天群友正在神念传音，请稍候...');
          return false;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const artifacts = getStatSectionObject(stat, '器物', false) || {};
        const hasTarget = Boolean(targetArtifact && targetArtifact !== '__REPAIR_TOKEN__');

        if (hasTarget && !(targetArtifact in artifacts)) {
          bridge.notify('warning', `器物栏中未找到「${targetArtifact}」`);
          return false;
        }

        let beforeObj = null;
        let repairedObj = null;
        let wasSealed = false;
        if (hasTarget) {
          beforeObj = clonePlainData(artifacts[targetArtifact]);
          const base = unwrapVal(beforeObj) || {};
          const rawState = String(unwrapVal(base.state) || unwrapVal(base.状态) || '').trim().toLowerCase();
          wasSealed = rawState === 'sealed' || /sealed|封印/.test(rawState);
          const rawBrand = String(unwrapVal(base.owner_brand) ?? unwrapVal(base.原主烙印) ?? '').trim();
          const nextBrand = wasSealed && (!rawBrand || rawBrand === '器灵自封') ? '器灵自封' : '已炼化';
          const rawDesc = String(unwrapVal(base.描述) || `${targetArtifact}。`);
          const cleansedDesc = rawDesc.includes('抹除原主神识烙印')
            ? rawDesc
            : `${rawDesc}（已由跨界器尊隔空抹除原主神识烙印并修复如初）`;
          repairedObj = {
            ...clonePlainData(base),
            损耗度: 0,
            状态: wasSealed ? '封印' : '完好',
            描述: cleansedDesc,
            ...('durability' in base ? { durability: 100 } : {}),
            ...('state' in base ? { state: wasSealed ? 'sealed' : 'normal' } : {}),
            ...('owner_brand' in base ? { owner_brand: nextBrand } : {}),
            ...('原主烙印' in base ? { 原主烙印: nextBrand } : {}),
          };
        }

        const mutateRes = await mutateStatDataCompat(bridge, (draft) => {
          if (hasTarget && repairedObj) {
            const artsObj = getStatSectionObject(draft, '器物', true);
            setMvuPreservingTuple(artsObj, targetArtifact, clonePlainData(repairedObj));
          } else {
            const cur = readBagItemQty(draft, '洗印修复玉符');
            writeBagItemQty(
              draft,
              '洗印修复玉符',
              cur + 1,
              readBagItemDesc(draft, '洗印修复玉符') ||
                '封存跨界器道大能抹印神通的玉符，可消除高阶战利品上的原主神识烙印并修复法宝损耗。'
            );
          }
        });
        if (!mutateRes?.ok) return false;

        const msgId = `repair_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const summaryTxt = hasTarget
          ? `抹除「${targetArtifact}」原主神识烙印并将损耗度清零${wasSealed ? '（保留原有器灵封印态）' : ''}`
          : '隔空赐下一枚「洗印修复玉符」入袋备用';
        appendMessage({
          id: msgId,
          type: 'system',
          text: `🔨 ${heroName}消耗 ${itemSpec.costPoints} 群积分请群内器尊出手，${summaryTxt}！`,
        });

        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Math.max(0, Number(prev?.points || 0) - itemSpec.costPoints),
        }));

        recordPendingRefund(
          {
            bagDeltas: hasTarget ? {} : { 洗印修复玉符: -1 },
            restoreArtifacts: hasTarget && beforeObj ? { [targetArtifact]: beforeObj } : {},
            messageIdsAdded: [msgId],
            pointsDelta: itemSpec.costPoints,
          },
          `消耗 ${itemSpec.costPoints} 群积分请器尊洗印修复：${summaryTxt}`,
          mutateRes.anchor
        );
        recordFloorLedger({
          anchor: mutateRes.anchor,
          baseStatBefore: mutateRes.baseStatBefore,
          afterStat: mutateRes.statData,
          netBagDeltas: hasTarget ? {} : { 洗印修复玉符: 1 },
          updatedArtifacts: hasTarget && repairedObj ? { [targetArtifact]: repairedObj } : {},
        });

        await dispatchAction({
          kind: 'redeem-help',
          helper: itemSpec.helper || '无始大帝',
          serviceName: itemSpec.name,
          costPoints: itemSpec.costPoints,
          text: `${heroName}在诸天聊天群消耗 ${itemSpec.costPoints} 积分触发「跨界器尊·洗印修复」${summaryTxt}，请群内大佬回应并消除原主追踪隐患`,
        });
        bridge.notify('success', hasTarget ? `「${targetArtifact}」已洗印并修复如初！` : '已获得「洗印修复玉符」×1');
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `洗印修复失败：${err?.message || '未知异常'}`);
        return false;
      } finally {
        shopActionBusy = false;
      }
    };

    // Action: Li Qiye Ancient Appraisal & Unsealing (解封伪仙器/高阶重宝 + 鉴宝)
    const handleArtifactUnseal = async ({ itemSpec, targetArtifact }) => {
      if (shopActionBusy) {
        bridge.notify('info', '正在处理上一笔操作，请稍候...');
        return false;
      }
      shopActionBusy = true;
      try {
        if (isMvuExtraAnalysisRunning(localMvuUpdateLock)) {
          bridge.notify('warning', 'MVU 正在进行变量解析，请待解析完成后再操作');
          return false;
        }
        const st = ensureState();
        if (Number(st.points || 0) < itemSpec.costPoints) {
          bridge.notify('warning', `群积分不足 ${itemSpec.costPoints}`);
          return false;
        }
        if (resolveEffectiveImmediate(st) && isWaitingImmediateReply()) {
          bridge.notify('info', '诸天群友正在神念传音，请稍候...');
          return false;
        }
        const stat = readLiveStatDataCompat(bridge);
        const heroName = String(unwrapVal(stat?.主角?.姓名) || '我');
        const artifacts = getStatSectionObject(stat, '器物', false) || {};
        const hasTarget = Boolean(targetArtifact && targetArtifact !== '__APPRAISAL_TOKEN__');

        if (hasTarget && !(targetArtifact in artifacts)) {
          bridge.notify('warning', `器物栏中未找到「${targetArtifact}」`);
          return false;
        }

        let beforeObj = null;
        let updatedObj = null;
        let wasSealed = false;
        if (hasTarget) {
          beforeObj = clonePlainData(artifacts[targetArtifact]);
          const base = unwrapVal(beforeObj) || {};
          const rawState = String(unwrapVal(base.state) || unwrapVal(base.状态) || '').trim().toLowerCase();
          wasSealed = rawState === 'sealed' || /sealed|封印|死寂/.test(rawState);
          const rawBrand = String(unwrapVal(base.owner_brand) ?? unwrapVal(base.原主烙印) ?? '').trim();
          const hasEnemyBrand =
            rawState === 'soul_branded' || /原主烙印|烙印未除|未抹除|残魂/.test(`${rawState} ${rawBrand}`);
          const nextBrand = hasEnemyBrand ? rawBrand : '已炼化';
          const rawDesc = String(unwrapVal(base.描述) || `${targetArtifact}。`);
          const tagNote = wasSealed ? '已由李七夜指点秘法解封器灵' : '已由李七夜万古鉴宝点破根脚';
          const nextDesc = rawDesc.includes(tagNote) ? rawDesc : `${rawDesc}（${tagNote}）`;
          updatedObj = {
            ...clonePlainData(base),
            状态: hasEnemyBrand ? '原主烙印' : '完好',
            描述: nextDesc,
            ...('state' in base || wasSealed ? { state: hasEnemyBrand ? 'soul_branded' : 'normal' } : {}),
            ...('owner_brand' in base || wasSealed ? { owner_brand: nextBrand } : {}),
            ...('原主烙印' in base ? { 原主烙印: nextBrand } : {}),
          };
        }

        const mutateRes = await mutateStatDataCompat(bridge, (draft) => {
          if (hasTarget && updatedObj) {
            const artsObj = getStatSectionObject(draft, '器物', true);
            setMvuPreservingTuple(artsObj, targetArtifact, clonePlainData(updatedObj));
          } else {
            const cur = readBagItemQty(draft, '阴鸦鉴宝诀印');
            writeBagItemQty(
              draft,
              '阴鸦鉴宝诀印',
              cur + 1,
              readBagItemDesc(draft, '阴鸦鉴宝诀印') ||
                '李七夜随手留下的一道鉴宝真诀印记，可辨识上古遗物来历与暗藏秘藏禁制。'
            );
          }
        });
        if (!mutateRes?.ok) return false;

        const msgId = `unseal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const summaryTxt = hasTarget
          ? wasSealed
            ? `唤醒「${targetArtifact}」沉睡器灵并彻底解除封印`
            : `对「${targetArtifact}」进行万古鉴宝并点破其核心潜能`
          : '隔空赐下一枚「阴鸦鉴宝诀印」入袋备用';
        appendMessage({
          id: msgId,
          type: 'system',
          text: `🗝 ${heroName}消耗 ${itemSpec.costPoints} 群积分请李七夜出手，${summaryTxt}！`,
        });

        bridge.setWidgetState((prev) => ({
          ...prev,
          points: Math.max(0, Number(prev?.points || 0) - itemSpec.costPoints),
        }));

        recordPendingRefund(
          {
            bagDeltas: hasTarget ? {} : { 阴鸦鉴宝诀印: -1 },
            restoreArtifacts: hasTarget && beforeObj ? { [targetArtifact]: beforeObj } : {},
            messageIdsAdded: [msgId],
            pointsDelta: itemSpec.costPoints,
          },
          `消耗 ${itemSpec.costPoints} 群积分请李七夜鉴宝启封：${summaryTxt}`,
          mutateRes.anchor
        );
        recordFloorLedger({
          anchor: mutateRes.anchor,
          baseStatBefore: mutateRes.baseStatBefore,
          afterStat: mutateRes.statData,
          netBagDeltas: hasTarget ? {} : { 阴鸦鉴宝诀印: 1 },
          updatedArtifacts: hasTarget && updatedObj ? { [targetArtifact]: updatedObj } : {},
        });

        await dispatchAction({
          kind: 'redeem-help',
          helper: '李七夜',
          serviceName: itemSpec.name,
          costPoints: itemSpec.costPoints,
          text: `${heroName}在诸天聊天群消耗 ${itemSpec.costPoints} 积分触发「李七夜·万古鉴宝启封」${summaryTxt}，请阴鸦老怪以讲古口吻点破该宝或当前局势玄机`,
        });
        bridge.notify(
          'success',
          hasTarget
            ? wasSealed
              ? `「${targetArtifact}」已启封完好，可在随身装备栏中直接穿戴！`
              : `已完成「${targetArtifact}」万古鉴宝！`
            : '已获得「阴鸦鉴宝诀印」×1'
        );
        refreshAllViews();
        return true;
      } catch (err) {
        bridge.notify('error', `鉴宝启封失败：${err?.message || '未知异常'}`);
        return false;
      } finally {
        shopActionBusy = false;
      }
    };

    // Build reusable sub-panel DOM (used BOTH in narrow-view openSubModal AND Big-Screen right inner drawer!)
    const renderSubPanelContent = (containerEl, panelSpec, onDone) => {
      const stat = readLiveStatDataCompat(bridge);
      const st = ensureState();
      const bag = unwrapVal(stat?.主角?.储物袋) || {};
      const artifacts = unwrapVal(stat?.主角?.器物) || {};
      const arts = unwrapVal(stat?.主角?.功法) || {};
      const members = getAllRosterMembers(stat);

      if (panelSpec.kind === 'send-packet') {
        const walletStones = hasDedicatedStoneWallet(stat)
          ? STONE_KEYS.filter((sk) => getBagQty(stat, sk) > 0)
          : [];
        const bagKeys = Object.keys(bag).filter(
          (k) => !k.startsWith('$') && !walletStones.includes(k) && getBagQty(stat, k) > 0
        );
        const itemOptions = [...walletStones, ...bagKeys];
        if (itemOptions.length === 0) itemOptions.push('下品灵石');
        const presetTarget = String(panelSpec.data?.targetName || '');
        const defaultMode = presetTarget ? 'exclusive' : 'lucky';

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">红包类型</span>
              <select class="dyw-xzcg-select" data-f="mode">
                <option value="lucky" ${defaultMode === 'lucky' ? 'selected' : ''}>拼手气群红包（全群可抢）</option>
                <option value="exclusive" ${defaultMode === 'exclusive' ? 'selected' : ''}>专属定向灵包（指定道友）</option>
              </select>
            </div>
            <div class="dyw-xzcg-field" data-target-wrap="1" style="${defaultMode === 'exclusive' ? '' : 'display:none;'}">
              <span class="dyw-xzcg-label">指定接收道友</span>
              <select class="dyw-xzcg-select" data-f="target">
                ${members
                  .map(
                    (m) =>
                      `<option value="${esc(m.name)}" ${m.name === presetTarget ? 'selected' : ''}>${esc(m.name)}（${esc(m.title)}）</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">选择扣减资产（五阶灵石 / 储物袋灵物）</span>
              <select class="dyw-xzcg-select" data-f="item">
                ${itemOptions
                  .map((k) => `<option value="${esc(k)}">${esc(k)}（当前 ${getBagQty(stat, k)}）</option>`)
                  .join('')}
              </select>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">发放数量</span>
              <input type="number" min="1" value="50" class="dyw-xzcg-field-input" data-f="qty" />
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">红包祝词标题</span>
              <input type="text" value="${esc(presetTarget ? `赠${presetTarget}仙缘红包` : '瑶池同庆灵石包')}" class="dyw-xzcg-field-input" data-f="title" />
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1">扣减灵石并发包</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;

        const modeSel = containerEl.querySelector('[data-f="mode"]');
        const targetWrap = containerEl.querySelector('[data-target-wrap="1"]');
        modeSel?.addEventListener('change', () => {
          if (targetWrap) {
            targetWrap.style.display = modeSel.value === 'exclusive' ? '' : 'none';
          }
        });
        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        containerEl.querySelector('[data-submit="1"]')?.addEventListener('click', async () => {
          if (isWaitingImmediateReply()) {
            bridge.notify('info', '诸天群友正在神念传音，请稍候...');
            return;
          }
          const mode = containerEl.querySelector('[data-f="mode"]')?.value || 'lucky';
          const targetName = containerEl.querySelector('[data-f="target"]')?.value || '';
          const itemKey = containerEl.querySelector('[data-f="item"]')?.value || '';
          const qty = containerEl.querySelector('[data-f="qty"]')?.value || '0';
          const title = containerEl.querySelector('[data-f="title"]')?.value || '';
          const ok = await handleCreateRedPacket({ title, mode, targetName, itemKey, qty });
          if (ok) onDone();
        });
        return;
      }

      if (panelSpec.kind === 'show-treasure') {
        const choices = [];
        for (const k of Object.keys(artifacts).filter((x) => !x.startsWith('$'))) {
          choices.push({ category: '器物', name: k });
        }
        for (const k of Object.keys(arts).filter((x) => !x.startsWith('$'))) {
          choices.push({ category: '功法', name: k });
        }
        for (const k of Object.keys(bag).filter((x) => !x.startsWith('$') && !STONE_KEYS.includes(x))) {
          choices.push({ category: '储物袋', name: k });
        }

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">从主角真实随身资产挑选晒宝</span>
              <select class="dyw-xzcg-select" data-f="choice">
                ${
                  choices.length > 0
                    ? choices
                        .map(
                          (c, idx) =>
                            `<option value="${idx}">[${esc(c.category)}] ${esc(c.name)}</option>`
                        )
                        .join('')
                    : '<option value="-1">当前无随身器物/功法/灵物</option>'
                }
              </select>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">期望估价参考（灵石阶位）</span>
              <select class="dyw-xzcg-select" data-f="stone">
                ${STONE_KEYS.map((s) => `<option value="${esc(s)}" ${s === '中品灵石' ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">参考估价数量（0 为纯鉴宝不售）</span>
              <input type="number" min="0" value="12" class="dyw-xzcg-field-input" data-f="price" />
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">附言说明</span>
              <input type="text" value="请群内诸位仙尊道友品鉴一番！" class="dyw-xzcg-field-input" data-f="note" />
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1" ${choices.length === 0 ? 'disabled' : ''}>生成鉴宝灵卡</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;

        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        containerEl.querySelector('[data-submit="1"]')?.addEventListener('click', async () => {
          if (isWaitingImmediateReply()) {
            bridge.notify('info', '诸天群友正在神念传音，请稍候...');
            return;
          }
          const idx = Number(containerEl.querySelector('[data-f="choice"]')?.value ?? -1);
          const pick = choices[idx];
          if (!pick) return;
          const askPriceStone = containerEl.querySelector('[data-f="stone"]')?.value || '中品灵石';
          const askPriceQty = containerEl.querySelector('[data-f="price"]')?.value || '0';
          const note = containerEl.querySelector('[data-f="note"]')?.value || '';
          const ok = await handleShowcaseTreasure({
            category: pick.category,
            itemName: pick.name,
            askPriceStone,
            askPriceQty,
            note,
          });
          if (ok) onDone();
        });
        return;
      }

      if (panelSpec.kind === 'packet-detail') {
        const msg = (st.messages || []).find((m) => m.id === panelSpec.data?.msgId);
        if (!msg) {
          containerEl.innerHTML = '<div class="dyw-xzcg-muted">未找到该红包记录。</div>';
          return;
        }
        const claims = Array.isArray(msg.claims) ? msg.claims : [];
        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-title">${esc(msg.packetTitle)}</div>
              <div class="dyw-xzcg-muted">发包道友：${esc(msg.sender)}（${esc(msg.rank)}） · 类型：${msg.packetMode === 'exclusive' ? `专属(@${esc(msg.targetName)})` : '拼手气'}</div>
            </div>
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-title">手气领取榜单 (${claims.length})</div>
              ${claims
                .map(
                  (c) =>
                    `<div class="dyw-xzcg-card-head"><span class="dyw-xzcg-sender-name">${esc(c.name)}${c.isSelf ? '（你）' : ''}</span><span class="dyw-xzcg-muted">${esc(c.detail)}</span></div>`
                )
                .join('')}
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        return;
      }

      if (panelSpec.kind === 'treasure-detail') {
        const msg = (st.messages || []).find((m) => m.id === panelSpec.data?.msgId);
        if (!msg) {
          containerEl.innerHTML = '<div class="dyw-xzcg-muted">未找到该鉴宝灵卡。</div>';
          return;
        }
        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">${esc(msg.treasureName)}</span>
                <span class="dyw-xzcg-rank-stamp">${esc(msg.grade)}</span>
              </div>
              <div class="dyw-xzcg-muted">持宝人：${esc(msg.sender)} · 类别：${esc(msg.itemKind || '器物')}</div>
              <div>${esc(msg.desc)}</div>
              <div class="dyw-xzcg-muted">交割参考价：${Number(msg.costQty || 0) > 0 ? `${msg.costQty} ${esc(msg.costStone)}` : '纯品鉴展示'}</div>
            </div>
            <div class="dyw-xzcg-btn-row">
              ${
                !msg.isHeroShowcase && !msg.exchanged && Number(msg.costQty || 0) > 0
                  ? `<button type="button" class="dyw-xzcg-btn is-gold" data-buy="1">以 ${msg.costQty} ${esc(msg.costStone)} 一键易物</button>`
                  : `<span class="dyw-xzcg-muted">${msg.exchanged ? '已完成交割并收入器物栏' : '主角晒宝展示中，静候群友出价'}</span>`
              }
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        containerEl.querySelector('[data-buy="1"]')?.addEventListener('click', async () => {
          const ok = await handleBuyTreasureCard(msg.id);
          if (ok) onDone();
        });
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        return;
      }

      if (panelSpec.kind === 'member-card') {
        const m = members.find((x) => x.name === panelSpec.data?.name) || members[0];
        if (!m) return;
        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">${esc(m.name)}</span>
                <span class="dyw-xzcg-rank-stamp">${esc(m.title)}</span>
              </div>
              <div class="dyw-xzcg-muted">境界：${esc(m.realm)} · 势力：${esc(m.sect)} · ${esc(m.bondText)}</div>
              <div>${esc(m.bio)}</div>
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-jade" data-at="1">@TA 传讯</button>
              <button type="button" class="dyw-xzcg-btn is-gold" data-pkt="1">发专属红包</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        containerEl.querySelector('[data-at="1"]')?.addEventListener('click', () => {
          draftInputValue = `@${m.name} `;
          bridge.setWidgetState((prev) => ({ ...prev, activeChannel: 'chat' }));
          onDone();
          refreshAllViews();
        });
        containerEl.querySelector('[data-pkt="1"]')?.addEventListener('click', () => {
          if (bigScreenOpen) {
            bigScreenPanel = { kind: 'send-packet', data: { targetName: m.name } };
            renderBigScreenView();
          } else {
            openDetailOrDrawer('send-packet', { targetName: m.name });
          }
        });
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        return;
      }

      if (panelSpec.kind === 'pawn-item') {
        const pawnChoices = [];
        for (const sk of STONE_KEYS) {
          const qtyOwned = getBagQty(stat, sk);
          if (qtyOwned > 0) {
            pawnChoices.push({ category: '灵石', name: sk, owned: qtyOwned, info: { 数量: qtyOwned } });
          }
        }
        if (getBagQty(stat, '仙石') > 0 && !pawnChoices.some((x) => x.name === '仙石' || x.name === '仙灵石')) {
          const qtyOwned = getBagQty(stat, '仙石');
          pawnChoices.push({ category: '灵石', name: '仙石', owned: qtyOwned, info: { 数量: qtyOwned } });
        }
        for (const k of Object.keys(bag).filter((x) => !x.startsWith('$') && !isStoneAssetKey(x))) {
          const qtyOwned = getBagQty(stat, k);
          if (qtyOwned > 0) {
            pawnChoices.push({ category: '储物袋', name: k, owned: qtyOwned, info: unwrapVal(bag[k]) || {} });
          }
        }
        for (const k of Object.keys(artifacts).filter((x) => !x.startsWith('$'))) {
          pawnChoices.push({ category: '器物', name: k, owned: 1, info: unwrapVal(artifacts[k]) || {} });
        }

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-title">群内典当 · 以物换分</div>
              <div class="dyw-xzcg-muted">将多余灵石、妖丹、灵材或闲置器物折算为群积分（韩天尊常驻压价，重 Roll 自动回滚退还）。</div>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">选择要典当的随身资产</span>
              <select class="dyw-xzcg-select" data-f="choice">
                ${
                  pawnChoices.length > 0
                    ? pawnChoices
                        .map(
                          (c, idx) =>
                            `<option value="${idx}">[${esc(c.category)}] ${esc(c.name)}（持有 ${c.owned}${c.category === '器物' ? ` · ${esc(resolveArtifactGradeLabel(c.info))}` : ''}）</option>`
                        )
                        .join('')
                    : '<option value="-1">当前无可典当的灵石、灵物或器物</option>'
                }
              </select>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">典当数量</span>
              <input type="number" min="1" value="1" class="dyw-xzcg-field-input" data-f="qty" ${pawnChoices.length === 0 ? 'disabled' : ''} />
            </div>
            <div class="dyw-xzcg-card" data-pawn-preview="1">
              <div class="dyw-xzcg-muted">请选择物品查看估价</div>
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1" ${pawnChoices.length === 0 ? 'disabled' : ''}>确认典当换分</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;

        const choiceSel = containerEl.querySelector('[data-f="choice"]');
        const qtyInput = containerEl.querySelector('[data-f="qty"]');
        const previewEl = containerEl.querySelector('[data-pawn-preview="1"]');
        const submitBtn = containerEl.querySelector('[data-submit="1"]');

        const syncPawnPreview = (resetDefaultQty = false) => {
          const idx = Number(choiceSel?.value ?? -1);
          const pick = pawnChoices[idx];
          if (!pick) {
            if (previewEl) previewEl.innerHTML = '<div class="dyw-xzcg-muted">当前暂无可典当资产。</div>';
            if (submitBtn) submitBtn.disabled = true;
            return;
          }
          if (qtyInput) {
            qtyInput.max = String(pick.owned);
            if (pick.category === '器物') {
              qtyInput.value = '1';
              qtyInput.disabled = true;
            } else {
              qtyInput.disabled = false;
              if (resetDefaultQty) {
                qtyInput.value = pick.name === '下品灵石' ? String(Math.min(pick.owned, 10)) : '1';
              } else {
                const curV = Math.max(1, Math.min(pick.owned, Math.floor(Number(qtyInput.value || 1))));
                qtyInput.value = String(curV);
              }
            }
          }
          const curQty = pick.category === '器物' ? 1 : Math.max(1, Math.min(pick.owned, Math.floor(Number(qtyInput?.value || 1))));
          const pts = estimatePawnValuation(pick.category, pick.name, pick.info, curQty);
          const quote = getHanHaggleQuote(pick.category, pick.name, pts);
          if (previewEl) {
            previewEl.innerHTML = `
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">预计折算：+${pts} 群积分</span>
                <span class="dyw-xzcg-points-tag">${esc(pick.category)}</span>
              </div>
              <div class="dyw-xzcg-muted">${esc(quote)}</div>
            `;
          }
          if (submitBtn) submitBtn.disabled = pts <= 0;
        };

        syncPawnPreview(true);
        choiceSel?.addEventListener('change', () => syncPawnPreview(true));
        qtyInput?.addEventListener('input', () => syncPawnPreview(false));
        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        submitBtn?.addEventListener('click', async () => {
          const idx = Number(choiceSel?.value ?? -1);
          const pick = pawnChoices[idx];
          if (!pick) return;
          const curQty = pick.category === '器物' ? 1 : Math.max(1, Math.min(pick.owned, Math.floor(Number(qtyInput?.value || 1))));
          const ok = await handlePawnAsset({ category: pick.category, name: pick.name, qty: curQty });
          if (ok) onDone();
        });
        return;
      }

      if (panelSpec.kind === 'herb-ripen') {
        const itemSpec = POINTS_SHOP.find((x) => x.id === panelSpec.data?.itemSpecId) || POINTS_SHOP.find((x) => x.id === 'pts_help_han_ripen');
        const herbCandidates = Object.keys(bag)
          .filter((k) => !k.startsWith('$') && !isStoneAssetKey(k) && getBagQty(stat, k) > 0)
          .sort((a, b) => {
            const isHerbA = /草|药|果|莲|参|芝|花|露|藤|叶|木|灵植/.test(a) ? 0 : 1;
            const isHerbB = /草|药|果|莲|参|芝|花|露|藤|叶|木|灵植/.test(b) ? 0 : 1;
            return isHerbA - isHerbB;
          });

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">韩天尊·小绿瓶催熟</span>
                <span class="dyw-xzcg-points-tag">消耗 ${itemSpec.costPoints} 积分</span>
              </div>
              <div class="dyw-xzcg-muted">选定储物袋灵药由韩天尊隔空滴绿液催熟（百年→千年→万年→十万年）；也可直接领取一滴「掌天绿液」备用。</div>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">选择要催熟的灵药/灵物</span>
              <select class="dyw-xzcg-select" data-f="herb">
                ${herbCandidates
                  .map((k) => {
                    const preview = buildRipenedHerbResult(k, readBagItemDesc(stat, k));
                    return `<option value="${esc(k)}">${esc(k)}（持有 ${getBagQty(stat, k)}） → ${esc(preview.nextName)}</option>`;
                  })
                  .join('')}
                <option value="__GREEN_LIQUID__">暂不选灵药 · 隔空赐一滴「掌天绿液」入袋</option>
              </select>
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1">扣除 ${itemSpec.costPoints} 积分催熟</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        containerEl.querySelector('[data-submit="1"]')?.addEventListener('click', async () => {
          const sourceItem = containerEl.querySelector('[data-f="herb"]')?.value || '__GREEN_LIQUID__';
          const ok = await handleHerbRipen({ itemSpec, sourceItem });
          if (ok) onDone();
        });
        return;
      }

      if (panelSpec.kind === 'pill-refine') {
        const itemSpec = POINTS_SHOP.find((x) => x.id === panelSpec.data?.itemSpecId) || POINTS_SHOP.find((x) => x.id === 'pts_help_xiaoyan_refine');
        const pillCandidates = Object.keys(bag)
          .filter((k) => !k.startsWith('$') && !isStoneAssetKey(k) && getBagQty(stat, k) > 0)
          .sort((a, b) => {
            const isPillA = /丹|药|散|膏|液|丸|草|果|参|芝|莲|花|露|髓|灵材/.test(a) ? 0 : 1;
            const isPillB = /丹|药|散|膏|液|丸|草|果|参|芝|莲|花|露|髓|灵材/.test(b) ? 0 : 1;
            return isPillA - isPillB;
          });

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">炎帝萧炎·异火提纯</span>
                <span class="dyw-xzcg-points-tag">消耗 ${itemSpec.costPoints} 积分</span>
              </div>
              <div class="dyw-xzcg-muted">借帝炎灼净储物袋丹药/灵材中的丹毒与杂质，大幅提升成色药效；也可直接求取一枚「迷你佛怒火莲」作越阶战略底牌！</div>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">选择要异火提纯的丹药 / 灵材</span>
              <select class="dyw-xzcg-select" data-f="pill">
                ${pillCandidates
                  .map((k) => {
                    const preview = buildRefinedPillResult(k, readBagItemDesc(stat, k));
                    return `<option value="${esc(k)}">${esc(k)}（持有 ${getBagQty(stat, k)}） → ${esc(preview.nextName)}</option>`;
                  })
                  .join('')}
                <option value="__FIRE_LOTUS__">暂不提纯丹药 · 隔空凝一枚「迷你佛怒火莲」入战略底牌</option>
              </select>
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1">扣除 ${itemSpec.costPoints} 积分异火提纯</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        containerEl.querySelector('[data-submit="1"]')?.addEventListener('click', async () => {
          const sourceItem = containerEl.querySelector('[data-f="pill"]')?.value || '__FIRE_LOTUS__';
          const ok = await handlePillRefine({ itemSpec, sourceItem });
          if (ok) onDone();
        });
        return;
      }

      if (panelSpec.kind === 'artifact-repair') {
        const itemSpec = POINTS_SHOP.find((x) => x.id === panelSpec.data?.itemSpecId) || POINTS_SHOP.find((x) => x.id === 'pts_help_wash_repair');
        const artifactNames = Object.keys(artifacts).filter((k) => !k.startsWith('$'));

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">跨界器尊·洗印修复</span>
                <span class="dyw-xzcg-points-tag">消耗 ${itemSpec.costPoints} 积分</span>
              </div>
              <div class="dyw-xzcg-muted">抹除战利品法宝上的原主神识烙印，并将器物损耗度清零、恢复完好（不破坏器灵自封保护）。</div>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">选择要洗印修复的器物</span>
              <select class="dyw-xzcg-select" data-f="artifact">
                ${artifactNames
                  .map((k) => {
                    const obj = unwrapVal(artifacts[k]) || {};
                    const wear = resolveArtifactWear(obj);
                    const stateTxt = String(unwrapVal(obj.状态) || unwrapVal(obj.state) || '完好');
                    const gradeTxt = resolveArtifactGradeLabel(obj);
                    return `<option value="${esc(k)}">${esc(k)}（${esc(gradeTxt)} · 损耗${wear} · ${esc(stateTxt)}）</option>`;
                  })
                  .join('')}
                <option value="__REPAIR_TOKEN__">暂不选器物 · 换取「洗印修复玉符」×1 备用</option>
              </select>
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1">扣除 ${itemSpec.costPoints} 积分洗印修复</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        containerEl.querySelector('[data-submit="1"]')?.addEventListener('click', async () => {
          const targetArtifact = containerEl.querySelector('[data-f="artifact"]')?.value || '__REPAIR_TOKEN__';
          const ok = await handleArtifactRepair({ itemSpec, targetArtifact });
          if (ok) onDone();
        });
        return;
      }

      if (panelSpec.kind === 'artifact-unseal') {
        const itemSpec = POINTS_SHOP.find((x) => x.id === panelSpec.data?.itemSpecId) || POINTS_SHOP.find((x) => x.id === 'pts_help_liqiye_unseal');
        const artifactNames = Object.keys(artifacts)
          .filter((k) => !k.startsWith('$'))
          .sort((a, b) => {
            const objA = unwrapVal(artifacts[a]) || {};
            const objB = unwrapVal(artifacts[b]) || {};
            const sA = /sealed|封印|死寂/i.test(`${unwrapVal(objA.state) || ''} ${unwrapVal(objA.状态) || ''}`) ? 0 : 1;
            const sB = /sealed|封印|死寂/i.test(`${unwrapVal(objB.state) || ''} ${unwrapVal(objB.状态) || ''}`) ? 0 : 1;
            return sA - sB;
          });

        containerEl.innerHTML = `
          <div class="dyw-xzcg-modal">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">李七夜·万古鉴宝启封</span>
                <span class="dyw-xzcg-points-tag">消耗 ${itemSpec.costPoints} 积分</span>
              </div>
              <div class="dyw-xzcg-muted">请阴鸦老怪隔空点化沉睡器灵、解除伪仙器等高阶重宝封印态，或对来历不明器物进行万古鉴宝。</div>
            </div>
            <div class="dyw-xzcg-field">
              <span class="dyw-xzcg-label">选择要启封或鉴宝的器物</span>
              <select class="dyw-xzcg-select" data-f="artifact">
                ${artifactNames
                  .map((k) => {
                    const obj = unwrapVal(artifacts[k]) || {};
                    const stateTxt = String(unwrapVal(obj.状态) || unwrapVal(obj.state) || '完好');
                    const isSealedItem = /sealed|封印|死寂/i.test(`${unwrapVal(obj.state) || ''} ${stateTxt}`);
                    const gradeTxt = resolveArtifactGradeLabel(obj);
                    return `<option value="${esc(k)}">${isSealedItem ? '[待启封] ' : ''}${esc(k)}（${esc(gradeTxt)} · ${esc(stateTxt)}）</option>`;
                  })
                  .join('')}
                <option value="__APPRAISAL_TOKEN__">暂不选器物 · 换取「阴鸦鉴宝诀印」×1 备用</option>
              </select>
            </div>
            <div class="dyw-xzcg-btn-row">
              <button type="button" class="dyw-xzcg-btn is-gold" data-submit="1">扣除 ${itemSpec.costPoints} 积分鉴宝启封</button>
              <button type="button" class="dyw-xzcg-btn" data-cancel="1">返回</button>
            </div>
          </div>
        `;
        isolateFormControls(containerEl);
        containerEl.querySelector('[data-cancel="1"]')?.addEventListener('click', () => onDone());
        containerEl.querySelector('[data-submit="1"]')?.addEventListener('click', async () => {
          const targetArtifact = containerEl.querySelector('[data-f="artifact"]')?.value || '__APPRAISAL_TOKEN__';
          const ok = await handleArtifactUnseal({ itemSpec, targetArtifact });
          if (ok) onDone();
        });
      }
    };

    // Anti-collision router:
    //  - When Big-Screen modal is open: NEVER call bridge.openSubModal again! Switch internal right drawer.
    //  - When inside narrow 380px User L2 pane: open via bridge.openSubModal (L3.5 Escape stack).
    const openDetailOrDrawer = (kind, data = {}) => {
      if (bigScreenOpen && bigScreenBodyEl) {
        bigScreenPanel = { kind, data };
        renderBigScreenView();
        return;
      }
      const titles = {
        'send-packet': '发红包 · 扣减主角灵石/灵物',
        'show-treasure': '晒宝 · 生成鉴宝灵卡',
        'packet-detail': '瑶池红包 · 手气明细榜',
        'treasure-detail': '鉴宝灵卡 · 详情与易物',
        'member-card': '群友道号名片',
        'pawn-item': '群内典当 · 以物换分',
        'herb-ripen': '韩天尊 · 小绿瓶催熟',
        'pill-refine': '炎帝萧炎 · 异火提纯',
        'artifact-repair': '跨界器尊 · 洗印修复',
        'artifact-unseal': '李七夜 · 万古鉴宝启封',
      };
      bridge.openSubModal({
        title: titles[kind] || '诸天聊天群详情',
        render(bodyEl, modalCtrl) {
          renderSubPanelContent(bodyEl, { kind, data }, () => {
            modalCtrl.close();
          });
        },
      });
    };

    const buildChannelHtml = (st, stat, isBig) => {
      const ch = st.activeChannel || 'chat';
      const members = getAllRosterMembers(stat);

      if (ch === 'world') {
        const bounties = Array.isArray(st.bounties) ? st.bounties : [];
        return `
          <div class="dyw-xzcg-subview">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">诸天跨界悬赏与百宝易物</span>
                <button type="button" class="dyw-xzcg-btn is-jade" data-act="refresh-bounties">⟳ 刷新诸天悬赏</button>
              </div>
              <div class="dyw-xzcg-muted">交割直连主角真实储物袋、器物与功法，重 Roll 自动逆向退还。</div>
            </div>
            ${
              bounties.length > 0
                ? `<div class="dyw-xzcg-card-grid">${bounties
                    .map((b) => {
                      const owned = getBagQty(stat, b.costItem);
                      const enough = owned >= b.costQty;
                      const rewardQtySuffix =
                        Number(b.rewardQty || 0) > 1 && b.rewardKind !== '器物' && b.rewardKind !== '功法'
                          ? ` ×${Math.floor(Number(b.rewardQty))}`
                          : '';
                      const extraStoneTxt =
                        b.rewardStone &&
                        Number(b.rewardStoneQty) > 0 &&
                        b.rewardStone !== b.rewardName
                          ? ` + ${b.rewardStoneQty} ${esc(b.rewardStone)}`
                          : '';
                      return `
                        <div class="dyw-xzcg-card">
                          <div class="dyw-xzcg-card-head">
                            <span class="dyw-xzcg-card-title">${esc(b.title)}</span>
                            <span class="dyw-xzcg-rank-stamp">${esc(b.publisher)} · ${esc(b.rank)}</span>
                          </div>
                          <div class="dyw-xzcg-muted">需交付：${b.costQty} ${esc(b.costItem)}（当前持有 ${owned}）</div>
                          <div>回馈：${esc(b.rewardName || b.rewardStone || '诸天灵赏')}${rewardQtySuffix}${extraStoneTxt}</div>
                          <div class="dyw-xzcg-muted">${esc(b.rewardDesc || '诸天群友发布的跨界悬赏任务。')}</div>
                          <div class="dyw-xzcg-btn-row">
                            <button type="button" class="dyw-xzcg-btn ${b.done ? '' : 'is-gold'}" data-bounty-id="${esc(b.id)}" ${b.done || !enough ? 'disabled' : ''}>
                              ${b.done ? '已交割完成' : enough ? '一键交付易物' : `缺少 ${esc(b.costItem)}`}
                            </button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}</div>`
                : `
                  <div class="dyw-xzcg-card">
                    <div class="dyw-xzcg-card-title">当前暂无跨界悬赏</div>
                    <div class="dyw-xzcg-muted">可点击上方「⟳ 刷新诸天悬赏」向诸天群友征集最新易物悬赏，或等待群友随剧情发布。</div>
                  </div>
                `
            }
          </div>
        `;
      }

      if (ch === 'sect') {
        const worldTime = String(unwrapVal(stat?.世界?.当前时间) || '未知时辰');
        const signed = st.lastSignInTime === worldTime;
        const activeShopCat = String(st.shopCategory || 'all');
        const filteredShop =
          activeShopCat === 'all'
            ? POINTS_SHOP
            : POINTS_SHOP.filter((p) => p.category === activeShopCat || p.kind === activeShopCat);
        const heroArts = getStatSectionObject(stat, '功法', false) || {};
        const heroArtifacts = getStatSectionObject(stat, '器物', false) || {};
        return `
          <div class="dyw-xzcg-subview">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">仙盟每日签到与诸天积分阁</span>
                <span class="dyw-xzcg-points-tag">当前积分：${Number(st.points || 0)}</span>
              </div>
              <div class="dyw-xzcg-muted">当前历法：${esc(worldTime)} · 签到奖励 60 下品灵石 + 35 群积分</div>
              <div class="dyw-xzcg-stones-mini">
                ${STONE_KEYS.map((sk, idx) => {
                  const shortName = sk.replace('灵石', '').replace('仙灵', '仙');
                  return `<div class="dyw-xzcg-stone-pill is-stone-${idx}"><span class="dyw-xzcg-muted">${esc(shortName)}石</span><span class="dyw-xzcg-stone-num">${getBagQty(stat, sk)}</span></div>`;
                }).join('')}
              </div>
              <div class="dyw-xzcg-btn-row">
                <button type="button" class="dyw-xzcg-btn ${signed ? '' : 'is-gold'}" data-act="signin" ${signed ? 'disabled' : ''}>
                  ${signed ? '本时辰已签到' : '立即签到领灵石'}
                </button>
                <button type="button" class="dyw-xzcg-btn is-jade" data-act="pawn-item">${SVG_PAWN_SCALE}<span>典当换分</span></button>
              </div>
            </div>
            ${
              canCrossRealmPeer()
                ? `<div class="dyw-xzcg-card">
                    <div class="dyw-xzcg-card-head">
                      <span class="dyw-xzcg-card-title">✧ 诸天跨界灵汇与联动邀约</span>
                      <span class="dyw-xzcg-points-tag">10% 跨界折损</span>
                    </div>
                    <div class="dyw-xzcg-muted">群积分可与天幕打赏星辉、万界当票实时互换，也可呼唤大佬前去直播间/拍卖台捧场抬价。</div>
                    <div class="dyw-xzcg-btn-row">
                      <button type="button" class="dyw-xzcg-btn is-jade" data-xchg-peer="live" ${Number(st.points || 0) >= 10 ? '' : 'disabled'}>10 积分 → 90 星辉</button>
                      <button type="button" class="dyw-xzcg-btn is-jade" data-xchg-peer="pawn" ${Number(st.points || 0) >= 10 ? '' : 'disabled'}>10 积分 → 90 当票</button>
                      <button type="button" class="dyw-xzcg-btn is-gold" data-act="invite-cross-realm">📢 邀群友捧场直播/拍卖</button>
                    </div>
                  </div>`
                : ''
            }
            <div class="dyw-xzcg-shop-filters" role="tablist" aria-label="积分阁分类筛选">
              ${SHOP_CATEGORIES.map((cat) => {
                const count =
                  cat.id === 'all'
                    ? POINTS_SHOP.length
                    : POINTS_SHOP.filter((p) => p.category === cat.id || p.kind === cat.id).length;
                const catIco = SVG_SHOP_CAT_ICONS[cat.id] || '';
                return `<button type="button" class="dyw-xzcg-shop-pill ${activeShopCat === cat.id ? 'is-active' : ''}" data-shop-cat="${esc(cat.id)}">${catIco}<span>${esc(cat.label)} (${count})</span></button>`;
              }).join('')}
            </div>
            <div class="dyw-xzcg-shop-grid">
            ${filteredShop.map((p) => {
              const canAfford = Number(st.points || 0) >= p.costPoints;
              const alreadyOwned =
                (p.kind === '功法' && Object.prototype.hasOwnProperty.call(heroArts, p.name)) ||
                (p.kind === '器物' && Object.prototype.hasOwnProperty.call(heroArtifacts, p.name));
              const isHelp = p.kind === '帮助';
              const catCls = isHelp
                ? 'is-cat-help'
                : p.kind === '功法'
                  ? 'is-cat-art'
                  : p.kind === '器物'
                    ? 'is-cat-artifact'
                    : p.kind === '丹药'
                      ? 'is-cat-pill'
                      : '';
              const itemIco = SVG_SHOP_CAT_ICONS[p.category || p.kind] || SVG_SHOP_CAT_ICONS.all;
              const actionText = !canAfford
                ? '积分不足'
                : isHelp
                  ? '请大佬出手'
                  : p.kind === '功法'
                    ? alreadyOwned
                      ? '重新参悟'
                      : '习得功法'
                    : p.kind === '器物'
                      ? alreadyOwned
                        ? '再次兑换'
                        : '收入器物'
                      : '兑换入袋';
              return `
                <div class="dyw-xzcg-card dyw-xzcg-shop-card ${catCls}">
                  <div class="dyw-xzcg-card-head">
                    <span class="dyw-xzcg-shop-title-wrap"><span class="dyw-xzcg-shop-ico" aria-hidden="true">${itemIco}</span><span class="dyw-xzcg-card-title">${esc(p.name)}</span></span>
                    <span class="dyw-xzcg-points-tag">${p.costPoints} 积分</span>
                  </div>
                  <div class="dyw-xzcg-card-head">
                    <span class="dyw-xzcg-kind-badge ${isHelp ? 'is-help' : ''}">${esc(p.category || p.kind)}${p.grade ? ` · ${esc(p.grade)}` : p.artType ? ` · ${esc(p.artType.split('-')[0])}` : p.helper ? ` · ${esc(p.helper)}` : ''}</span>
                    ${alreadyOwned ? `<span class="dyw-xzcg-kind-badge is-owned">${p.kind === '功法' ? '已习得' : '已持有'}</span>` : p.defaultSealed ? `<span class="dyw-xzcg-kind-badge is-help">初得自封</span>` : ''}
                  </div>
                  <div class="dyw-xzcg-muted">${esc(p.desc)}</div>
                  <div class="dyw-xzcg-btn-row">
                    <button type="button" class="dyw-xzcg-btn ${isHelp ? 'is-gold' : 'is-jade'}" data-redeem-id="${esc(p.id)}" ${canAfford ? '' : 'disabled'}>
                      ${actionText}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
            </div>
          </div>
        `;
      }

      if (ch === 'members') {
        return `
          <div class="dyw-xzcg-subview">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">诸天聊天群名录（共 ${Number(st.memberCount || 128)} 人）</span>
                <span class="dyw-xzcg-muted">跨界诸天群友名录</span>
              </div>
            </div>
            <div class="dyw-xzcg-card-grid">
            ${members
              .map(
                (m) => `
                  <div class="dyw-xzcg-card">
                    <div class="dyw-xzcg-card-head">
                      <span class="dyw-xzcg-card-title">${esc(m.name)}</span>
                      <span class="dyw-xzcg-rank-stamp">${esc(m.title)}</span>
                    </div>
                    <div class="dyw-xzcg-muted">${esc(m.realm)} · ${esc(m.sect)} · ${esc(m.bondText)}</div>
                    <div class="dyw-xzcg-btn-row">
                      <button type="button" class="dyw-xzcg-btn is-jade" data-at-member="${esc(m.name)}">@TA 传讯</button>
                      <button type="button" class="dyw-xzcg-btn" data-member-card="${esc(m.name)}">查看名片</button>
                      <button type="button" class="dyw-xzcg-btn" data-exclusive-pkt="${esc(m.name)}">发专属红包</button>
                    </div>
                  </div>
                `
              )
              .join('')}
            </div>
          </div>
        `;
      }

      if (ch === 'inbox') {
        const logs = Array.isArray(st.inboxLogs) ? st.inboxLogs : [];
        const pending = bridge.getPendingActions();
        const rollbacks = Array.isArray(st.rollbacks) ? st.rollbacks : [];
        return `
          <div class="dyw-xzcg-subview">
            <div class="dyw-xzcg-card">
              <div class="dyw-xzcg-card-title">个人传讯账本与回滚状态</div>
              <div class="dyw-xzcg-muted">
                待结算单通道队列：${pending.length} 条 · 已落盘楼层快照：${Object.keys(st.floorSnapshots || {}).length} 层 · 历史回滚：${rollbacks.length} 次
              </div>
            </div>
            ${
              logs.length > 0
                ? logs
                    .map(
                      (item) => `
                        <div class="dyw-xzcg-card">
                          <div class="dyw-xzcg-card-head">
                            <span class="dyw-xzcg-muted">${esc(item.time)}</span>
                          </div>
                          <div>${esc(item.text)}</div>
                        </div>
                      `
                    )
                    .join('')
                : '<div class="dyw-xzcg-card"><div class="dyw-xzcg-muted">暂无账本记录。</div></div>'
            }
          </div>
        `;
      }

      // Default: 'chat' channel
      const messages = Array.isArray(st.messages) ? st.messages : [];
      const feedHtml = messages
        .map((m) => {
          if (m.type === 'system') {
            return `<div class="dyw-xzcg-sys-note">${esc(m.text)}</div>`;
          }
          const avatarText = esc(String(m.sender || '道').slice(0, 1));
          const resolved = m.isSelf ? {} : bridge.resolvePortrait?.(m.sender, { statData: stat }) || {};
          const avatarInner = resolved.url
            ? `<img src="${esc(resolved.url)}" alt="${esc(m.sender)}" referrerpolicy="no-referrer" />`
            : avatarText;

          if (m.type === 'redpacket') {
            return `
              <div class="dyw-xzcg-msg ${m.isSelf ? 'is-self' : ''}">
                <button type="button" class="dyw-xzcg-avatar" data-member-card="${esc(m.sender)}" aria-label="查看${esc(m.sender)}名片">${avatarInner}</button>
                <div class="dyw-xzcg-msg-col">
                  <div class="dyw-xzcg-sender-line">
                    <span class="dyw-xzcg-sender-name">${esc(m.sender)}</span>
                    <span class="dyw-xzcg-rank-stamp">${esc(m.rank || '真仙')}</span>
                    <span class="dyw-xzcg-time-text">${esc(m.time || '')}</span>
                  </div>
                  <div class="dyw-xzcg-packet-card ${m.opened ? 'is-opened' : ''}">
                    <div class="dyw-xzcg-packet-art">${SVG_POUCH}</div>
                    <div class="dyw-xzcg-packet-body">
                      <div class="dyw-xzcg-packet-title">${esc(m.packetTitle)}</div>
                      <div class="dyw-xzcg-packet-sub">
                        ${m.packetMode === 'exclusive' && m.targetName ? `专属 · @${esc(m.targetName)}` : '拼手气 · 逆天造化'}${m.bonusItem && Number(m.bonusQty || 0) > 0 ? ` · 附赠「${esc(m.bonusItem)}」` : ''}
                      </div>
                      <button type="button" class="dyw-xzcg-packet-btn" data-open-pkt="${esc(m.id)}">
                        ${m.opened ? '查看手气榜' : '点击拆开'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }

          if (m.type === 'treasure') {
            return `
              <div class="dyw-xzcg-msg ${m.isSelf ? 'is-self' : ''}">
                <button type="button" class="dyw-xzcg-avatar" data-member-card="${esc(m.sender)}" aria-label="查看${esc(m.sender)}名片">${avatarInner}</button>
                <div class="dyw-xzcg-msg-col">
                  <div class="dyw-xzcg-sender-line">
                    <span class="dyw-xzcg-sender-name">${esc(m.sender)}</span>
                    <span class="dyw-xzcg-rank-stamp">${esc(m.rank || '合体')}</span>
                    <span class="dyw-xzcg-time-text">${esc(m.time || '')}</span>
                  </div>
                  <button type="button" class="dyw-xzcg-treasure-card" data-open-treasure="${esc(m.id)}">
                    <div class="dyw-xzcg-treasure-art">${SVG_SWORD}</div>
                    <div class="dyw-xzcg-treasure-body">
                      <div class="dyw-xzcg-treasure-title">${esc(m.treasureName)}</div>
                      <div class="dyw-xzcg-treasure-meta">
                        ${esc(m.grade)}${m.exchanged ? ' · 已交割' : Number(m.costQty) > 0 ? ` · 易物 ${m.costQty} ${esc(m.costStone)}` : ' · 点击鉴宝'}
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            `;
          }

          return `
            <div class="dyw-xzcg-msg ${m.isSelf ? 'is-self' : ''}">
              <button type="button" class="dyw-xzcg-avatar" data-member-card="${esc(m.sender)}" aria-label="查看${esc(m.sender)}名片">${avatarInner}</button>
              <div class="dyw-xzcg-msg-col">
                <div class="dyw-xzcg-sender-line">
                  <span class="dyw-xzcg-sender-name">${esc(m.sender)}</span>
                  <span class="dyw-xzcg-rank-stamp">${esc(m.rank || '修士')}</span>
                  <span class="dyw-xzcg-time-text">${esc(m.time || '')}</span>
                </div>
                <div class="dyw-xzcg-bubble">${esc(m.text)}</div>
              </div>
            </div>
          `;
        })
        .join('');

      const effectiveImmediate = resolveEffectiveImmediate(st);
      const isWaiting = Boolean(st.awaitingReply || isDispatchingImmediate);
      const pending = bridge.getPendingActions();

      return `
        ${
          !isBig
            ? `
          <button type="button" class="dyw-xzcg-roster-bar" data-act="toggle-roster">
            <span class="dyw-xzcg-roster-left">${SVG_USERS}<span>诸天聊天群 (${Number(st.memberCount || 128)}人)</span></span>
            <span>${st.rosterExpanded ? '收起 ▲' : '群友 ▼'}</span>
          </button>
          ${
            st.rosterExpanded
              ? `<div class="dyw-xzcg-roster-drawer">
                  ${members
                    .map(
                      (m) =>
                        `<button type="button" class="dyw-xzcg-member-chip" data-member-card="${esc(m.name)}"><span>${esc(m.name)}</span><span class="dyw-xzcg-muted">${esc(m.title)}</span></button>`
                    )
                    .join('')}
                </div>`
              : ''
          }
        `
            : ''
        }
        <div class="dyw-xzcg-feed" data-chat-feed="1">
          ${feedHtml}
          ${
            isWaiting
              ? `<div class="dyw-xzcg-typing-banner" data-typing-banner="1" role="status" aria-live="polite"><span class="dyw-xzcg-typing-left"><span class="dyw-xzcg-typing-dot"></span><span>✦ 诸天群友正在神念传音...</span></span><button type="button" class="dyw-xzcg-cancel-btn" data-act="cancel-wait">⏹ 取消等待</button></div>`
              : ''
          }
        </div>
        ${
          pending.length > 0 && !isWaiting
            ? `<div class="dyw-xzcg-pending-bar" data-pending-bar="1"><span>待随下轮结算：${pending.length} 条互动</span><button type="button" class="dyw-xzcg-btn is-jade" data-act="flush-pending">⚡ 立即神念传讯</button></div>`
            : ''
        }
        ${
          st.lotusOpen
            ? `<div class="dyw-xzcg-lotus-drawer">
                <div class="dyw-xzcg-muted">快捷水群短语与一键操作</div>
                <div class="dyw-xzcg-quick-phrases">
                  ${QUICK_PHRASES.map(
                    (p, idx) =>
                      `<button type="button" class="dyw-xzcg-btn" data-quick-phrase="${idx}">${esc(p.slice(0, 14))}...</button>`
                  ).join('')}
                  <button type="button" class="dyw-xzcg-btn is-gold" data-act="signin">一键群签到</button>
                </div>
              </div>`
            : ''
        }
        <div class="dyw-xzcg-tools">
          <div class="dyw-xzcg-tool-group">
            <button type="button" class="dyw-xzcg-tool-btn" data-act="send-packet">发红包</button>
            <button type="button" class="dyw-xzcg-tool-btn" data-act="show-treasure">晒宝</button>
            <button type="button" class="dyw-xzcg-tool-btn" data-act="pawn-item">典当</button>
          </div>
          <button type="button" role="switch" aria-checked="${effectiveImmediate ? 'true' : 'false'}" class="dyw-xzcg-switch-btn ${effectiveImmediate ? 'is-on' : ''}" data-act="toggle-immediate">
            <span class="dyw-xzcg-switch-track"><span class="dyw-xzcg-switch-knob"></span></span>
            <span>即时传音</span>
          </button>
        </div>
        <div class="dyw-xzcg-composer">
          <button type="button" class="dyw-xzcg-lotus-btn ${st.lotusOpen ? 'is-active' : ''}" data-act="toggle-lotus" aria-label="快捷水群与签到">${SVG_LOTUS}</button>
          <input type="text" class="dyw-xzcg-input" data-chat-input="1" value="${esc(draftInputValue)}" placeholder="请输入传讯内容..." />
          <button type="button" class="dyw-xzcg-send-btn" data-act="send-chat" ${isWaiting ? 'disabled' : ''}>${SVG_SEND}<span>${isWaiting ? '传音中' : '传讯'}</span></button>
        </div>
      `;
    };

    const buildChannelTabsHtml = (st) => {
      const ch = st.activeChannel || 'chat';
      const unopened = (st.messages || []).filter((m) => m.type === 'redpacket' && !m.opened).length;
      const badgeNum = unopened > 0 ? unopened : Number(st.unreadCount || 0);
      const desktopTabs = [
        { id: 'world', label: '世界' },
        { id: 'chat', label: '诸天聊天群', badge: badgeNum },
        { id: 'sect', label: '宗门' },
        { id: 'members', label: '好友' },
        { id: 'inbox', label: '消息' },
      ];
      const mobilePrimary = [
        { id: 'chat', label: '全部' },
        { id: 'members', label: '群友' },
        { id: 'sect', label: '仙盟' },
      ];
      return `
        <div class="dyw-xzcg-tabs-desktop" role="tablist">
          ${desktopTabs
            .map(
              (t) =>
                `<button type="button" role="tab" aria-selected="${ch === t.id ? 'true' : 'false'}" class="dyw-xzcg-tab-desk ${ch === t.id ? 'is-active' : ''}" data-channel="${t.id}"><span>${t.label}</span>${t.badge ? `<span class="dyw-xzcg-unread">${t.badge}</span>` : ''}</button>`
            )
            .join('')}
        </div>
        <div class="dyw-xzcg-tabs-mobile">
          <div class="dyw-xzcg-capsule-row" role="tablist">
            ${mobilePrimary
              .map(
                (t) =>
                  `<button type="button" role="tab" aria-selected="${ch === t.id ? 'true' : 'false'}" class="dyw-xzcg-capsule-btn ${ch === t.id ? 'is-active' : ''}" data-channel="${t.id}">${t.label}</button>`
              )
              .join('')}
          </div>
          <div class="dyw-xzcg-mob-subrow">
            <button type="button" class="dyw-xzcg-btn ${ch === 'world' ? 'is-gold' : ''}" data-channel="world">世界悬赏</button>
            <button type="button" class="dyw-xzcg-btn ${ch === 'inbox' ? 'is-gold' : ''}" data-channel="inbox">消息账本</button>
          </div>
        </div>
      `;
    };

    const bindCommonInteractions = (scopeEl) => {
      scopeEl.querySelectorAll('[data-channel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextCh = btn.getAttribute('data-channel') || 'chat';
          bridge.setWidgetState((prev) => ({
            ...prev,
            activeChannel: nextCh,
            unreadCount: nextCh === 'chat' ? 0 : prev?.unreadCount || 0,
          }));
          refreshAllViews();
        });
      });

      scopeEl.querySelector('[data-act="toggle-roster"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => ({ ...prev, rosterExpanded: !prev?.rosterExpanded }));
        refreshAllViews();
      });

      scopeEl.querySelector('[data-act="toggle-lotus"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => ({ ...prev, lotusOpen: !prev?.lotusOpen }));
        refreshAllViews();
      });

      scopeEl.querySelector('[data-act="toggle-immediate"]')?.addEventListener('click', () => {
        bridge.setWidgetState((prev) => {
          const currentlyImmediate = resolveEffectiveImmediate(prev);
          const nextImmediate = !currentlyImmediate;
          return {
            ...prev,
            sendModePref: nextImmediate ? 'immediate' : 'buffer',
            bufferOnly: !nextImmediate,
          };
        });
        refreshAllViews();
      });

      scopeEl.querySelector('[data-act="cancel-wait"]')?.addEventListener('click', () => {
        handleCancelWait();
      });

      scopeEl.querySelector('[data-act="flush-pending"]')?.addEventListener('click', () => {
        void handleFlushPendingNow();
      });

      scopeEl.querySelectorAll('[data-act="refresh-bounties"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          void handleRefreshBounties();
        });
      });

      scopeEl.querySelectorAll('[data-act="send-packet"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openDetailOrDrawer('send-packet');
        });
      });

      scopeEl.querySelectorAll('[data-act="show-treasure"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openDetailOrDrawer('show-treasure');
        });
      });

      scopeEl.querySelectorAll('[data-act="pawn-item"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openDetailOrDrawer('pawn-item');
        });
      });

      scopeEl.querySelectorAll('[data-act="signin"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          void handleSignIn();
        });
      });

      scopeEl.querySelector('[data-act="open-bigscreen"]')?.addEventListener('click', () => {
        openBigScreenModal();
      });

      scopeEl.querySelectorAll('[data-open-pkt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-open-pkt');
          if (id) void handleOpenRedPacket(id);
        });
      });

      scopeEl.querySelectorAll('[data-open-treasure]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-open-treasure');
          if (id) openDetailOrDrawer('treasure-detail', { msgId: id });
        });
      });

      scopeEl.querySelectorAll('[data-member-card]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.getAttribute('data-member-card');
          if (name) openDetailOrDrawer('member-card', { name });
        });
      });

      scopeEl.querySelectorAll('[data-at-member]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.getAttribute('data-at-member');
          if (!name) return;
          draftInputValue = `@${name} `;
          bridge.setWidgetState((prev) => ({ ...prev, activeChannel: 'chat' }));
          refreshAllViews();
        });
      });

      scopeEl.querySelectorAll('[data-exclusive-pkt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.getAttribute('data-exclusive-pkt');
          if (name) openDetailOrDrawer('send-packet', { targetName: name });
        });
      });

      scopeEl.querySelectorAll('[data-bounty-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-bounty-id');
          if (id) void handleCompleteBounty(id);
        });
      });

      scopeEl.querySelectorAll('[data-shop-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = btn.getAttribute('data-shop-cat') || 'all';
          bridge.setWidgetState((prev) => ({ ...prev, shopCategory: cat }));
          refreshAllViews();
        });
      });

      scopeEl.querySelectorAll('[data-redeem-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-redeem-id');
          const spec = POINTS_SHOP.find((x) => x.id === id);
          if (spec) void handleRedeemPoints(spec);
        });
      });

      scopeEl.querySelectorAll('[data-xchg-peer]').forEach((btn) => {
        btn.addEventListener('click', () => void handleCrossRealmExchange(btn.getAttribute('data-xchg-peer')));
      });

      scopeEl.querySelector('[data-act="invite-cross-realm"]')?.addEventListener('click', () => void handleInviteCrossRealm());

      scopeEl.querySelectorAll('[data-quick-phrase]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-quick-phrase') || 0);
          const phrase = QUICK_PHRASES[idx];
          if (phrase) {
            bridge.setWidgetState((prev) => ({ ...prev, lotusOpen: false }));
            void handleSendChat(phrase);
          }
        });
      });

      isolateFormControls(scopeEl);

      const inputEl = scopeEl.querySelector('[data-chat-input="1"]');
      const sendBtn = scopeEl.querySelector('[data-act="send-chat"]');
      if (inputEl) {
        inputEl.addEventListener('input', () => {
          draftInputValue = inputEl.value;
        });
        inputEl.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') return;
          ev.stopPropagation();
          if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
            ev.preventDefault();
            void handleSendChat(inputEl.value);
          }
        });
      }
      sendBtn?.addEventListener('click', () => {
        const val = inputEl ? inputEl.value : draftInputValue;
        void handleSendChat(val);
      });

      scrollFeedToBottom(scopeEl);
    };

    // Big-Screen Multi-Column Renderer (runs inside bridge.openSubModal without nesting)
    const renderBigScreenView = () => {
      if (!bigScreenBodyEl) return;
      const st = ensureState();
      const stat = readLiveStatDataCompat(bridge);
      const members = getAllRosterMembers(stat);
      const worldTime = String(unwrapVal(stat?.世界?.当前时间) || '未知时辰');
      const signed = st.lastSignInTime === worldTime;
      const pending = bridge.getPendingActions();

      const isMob = resolveIsMobile();
      const isTablet = resolveIsTablet();
      const modeClass = `${isMob ? 'is-mobile-mode' : 'is-desktop-mode'}${isTablet ? ' is-tablet-mode' : ''}`;

      bigScreenBodyEl.innerHTML = `
        <div class="dyw-xzcg is-big-shell ${modeClass}">
          <div class="dyw-xzcg-big-layout${bigScreenPanel ? ' has-drawer' : ''}">
            <!-- Left Rail: Iconic Immortals & Daily Sign-in Summary -->
            <div class="dyw-xzcg-big-col dyw-xzcg-big-rail">
              <div class="dyw-xzcg-card-head">
                <span class="dyw-xzcg-card-title">诸天仙友</span>
                <span class="dyw-xzcg-points-tag">${Number(st.points || 0)} 分</span>
              </div>
              <button type="button" class="dyw-xzcg-btn ${signed ? '' : 'is-gold'}" data-act="signin" ${signed ? 'disabled' : ''}>
                ${signed ? '本时辰已签到' : '每日签到 +60灵石'}
              </button>
              ${members
                .map((m) => {
                  const av = m.portraitUrl
                    ? `<img src="${esc(m.portraitUrl)}" alt="${esc(m.name)}" referrerpolicy="no-referrer" />`
                    : esc(m.glyph);
                  return `
                    <button type="button" class="dyw-xzcg-rail-card" data-member-card="${esc(m.name)}">
                      <span class="dyw-xzcg-avatar">${av}</span>
                      <span>
                        <span class="dyw-xzcg-sender-name" style="display:block;">${esc(m.name)}</span>
                        <span class="dyw-xzcg-muted" style="display:block;">${esc(m.title)} · ${esc(m.realm.slice(0, 4))}</span>
                      </span>
                    </button>
                  `;
                })
                .join('')}
              <div class="dyw-xzcg-muted">待结算动作：${pending.length} 条</div>
            </div>

            <!-- Center Stage: Channel Bar + Chat Feed / SubView + Composer -->
            <div class="dyw-xzcg-big-col" data-big-center="1">
              ${buildChannelTabsHtml(st)}
              ${buildChannelHtml(st, stat, true)}
            </div>

            ${
              bigScreenPanel
                ? `
                  <!-- Right Column: Anti-Collision Inner Sub-Drawer -->
                  <div class="dyw-xzcg-big-col" data-big-right="1">
                    <div class="dyw-xzcg-card-head">
                      <span class="dyw-xzcg-card-title">群内交互操作面板</span>
                      <button type="button" class="dyw-xzcg-btn" data-close-inner="1">收起</button>
                    </div>
                    <div data-inner-slot="1"></div>
                  </div>
                `
                : ''
            }
          </div>
        </div>
      `;

      bindCommonInteractions(bigScreenBodyEl);

      if (bigScreenPanel) {
        const slot = bigScreenBodyEl.querySelector('[data-inner-slot="1"]');
        if (slot) {
          renderSubPanelContent(slot, bigScreenPanel, () => {
            bigScreenPanel = null;
            renderBigScreenView();
          });
        }
        bigScreenBodyEl.querySelector('[data-close-inner="1"]')?.addEventListener('click', () => {
          bigScreenPanel = null;
          renderBigScreenView();
        });
      }
    };

    const cleanupBigScreenListeners = () => {
      if (bigScreenEscHandler && typeof window !== 'undefined') {
        window.removeEventListener('keydown', bigScreenEscHandler, true);
        bigScreenEscHandler = null;
      }
      if (bigScreenBodyEl) {
        const maskEl = bigScreenBodyEl.closest?.('.nyp-widget-submodal-mask');
        maskEl?.removeAttribute('data-xzcg-bigscreen');
      }
      bigScreenOpen = false;
      bigScreenBodyEl = null;
      bigScreenPanel = null;
    };

    const openBigScreenModal = () => {
      if (bigScreenOpen) return;
      bigScreenPanel = null;
      bridge.openSubModal({
        widgetId: 'xiuzhen-chat-group-bigscreen',
        title: '诸天聊天群 · 诸天宽屏视界',
        render(bodyEl) {
          bigScreenOpen = true;
          bigScreenBodyEl = bodyEl;
          const maskEl = bodyEl.closest?.('.nyp-widget-submodal-mask');
          if (maskEl) {
            maskEl.setAttribute('data-xzcg-bigscreen', '1');
          }
          // Capture Escape locally: close inner drawer first before letting L3.5 stack close Big-Screen modal
          bigScreenEscHandler = (ev) => {
            if (ev.key === 'Escape' && bigScreenOpen && bigScreenPanel) {
              ev.preventDefault();
              ev.stopPropagation();
              ev.stopImmediatePropagation?.();
              bigScreenPanel = null;
              renderBigScreenView();
            }
          };
          if (typeof window !== 'undefined') {
            window.addEventListener('keydown', bigScreenEscHandler, true);
          }
          renderBigScreenView();
        },
        onClose() {
          cleanupBigScreenListeners();
          renderInlineView();
        },
      });
    };

    // Narrow 380px / Mobile Inline View
    const renderInlineView = () => {
      const st = ensureState();
      const stat = readLiveStatDataCompat(bridge);
      const modeClass = `${resolveIsMobile() ? 'is-mobile-mode' : 'is-desktop-mode'}${resolveIsTablet() ? ' is-tablet-mode' : ''}`;
      const seal = resolveGroupSealText(stat);
      const outputMode = getHostOutputMode();

      rootEl.innerHTML = `
        <div class="dyw-xzcg ${modeClass}">
          <div class="dyw-xzcg-header">
            <div class="dyw-xzcg-brand">
              <span class="dyw-xzcg-crest" aria-hidden="true">${SVG_GROUP_CREST}</span>
              <span class="dyw-xzcg-title">诸天聊天群</span>
              <span class="dyw-xzcg-seal ${seal.isTrueGrade ? '' : 'is-normal'}">${esc(seal.text)}</span>
              <span class="dyw-xzcg-channel-badge ${outputMode === 'extra-api' ? 'is-extra' : 'is-main'}">${outputMode === 'extra-api' ? '⚡ 额外API' : '✦ 随AI直出'}</span>
            </div>
            <div class="dyw-xzcg-header-ops">
              <button type="button" class="dyw-xzcg-btn is-jade" data-act="open-bigscreen">⤢ 大屏</button>
            </div>
          </div>
          ${buildChannelTabsHtml(st)}
          ${buildChannelHtml(st, stat, false)}
        </div>
      `;

      bindCommonInteractions(rootEl);
    };

    // --- MVU & Host Reprocess Atomic Ledger Guard Lifecycle ---
    const clearMvuLockSafetyTimer = () => {
      if (mvuLockSafetyTimer !== null) {
        clearTimeout(mvuLockSafetyTimer);
        mvuLockSafetyTimer = null;
      }
    };

    const setLocalMvuLock = (locked) => {
      localMvuUpdateLock = Boolean(locked);
      clearMvuLockSafetyTimer();
      if (localMvuUpdateLock) {
        mvuLockSafetyTimer = setTimeout(() => {
          mvuLockSafetyTimer = null;
          localMvuUpdateLock = false;
        }, 180000);
      }
    };

    const clearMvuVerifyTimer = () => {
      if (mvuVerifyTimer !== null) {
        clearTimeout(mvuVerifyTimer);
        mvuVerifyTimer = null;
      }
    };

    const resolveReprocessTargetFloor = (detail) => {
      const rt = resolveHostRuntime();
      const st = bridge.getWidgetState() || {};
      const chatId =
        String(
          detail?.chatId || rt.stCtx?.chatId || rt.stCtx?.characterId || st.lastKnownChatId || 'default'
        ).trim() || 'default';
      if (detail && detail.messageId !== undefined && detail.messageId !== null && detail.messageId !== '') {
        const explicitFloor = Number(detail.messageId);
        if (Number.isFinite(explicitFloor)) {
          const f = Math.max(0, Math.floor(explicitFloor));
          const msg = Array.isArray(rt.stCtx?.chat) ? rt.stCtx.chat[f] : null;
          const swipeId = Number.isInteger(detail.swipeId)
            ? detail.swipeId
            : Number.isInteger(msg?.swipe_id)
              ? msg.swipe_id
              : 0;
          return { chatId, floorNum: f, swipeId, scopedKey: `${chatId}::${f}` };
        }
      }
      if (rt.stCtx && Array.isArray(rt.stCtx.chat) && rt.stCtx.chat.length > 0) {
        for (let i = rt.stCtx.chat.length - 1; i >= 0; i -= 1) {
          const msg = rt.stCtx.chat[i];
          if (!msg || msg.is_system || msg.is_user) continue;
          const swipeId = Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
          return { chatId, floorNum: i, swipeId, scopedKey: `${chatId}::${i}` };
        }
        const lastIdx = rt.stCtx.chat.length - 1;
        const lastMsg = rt.stCtx.chat[lastIdx];
        return {
          chatId,
          floorNum: lastIdx,
          swipeId: Number.isInteger(lastMsg?.swipe_id) ? lastMsg.swipe_id : 0,
          scopedKey: `${chatId}::${lastIdx}`,
        };
      }
      const fallbackFloor = Number.isFinite(Number(st.lastKnownFloor))
        ? Math.max(0, Math.floor(Number(st.lastKnownFloor)))
        : 0;
      return { chatId, floorNum: fallbackFloor, swipeId: 0, scopedKey: `${chatId}::${fallbackFloor}` };
    };

    const getMatchingLedgerForTarget = (target) => {
      if (!target) return null;
      const st = bridge.getWidgetState() || {};
      const ledger = st?.floorLedgers?.[target.scopedKey];
      if (!ledger) return null;
      if (Number(ledger.floorNum) !== Number(target.floorNum)) return null;
      if (Number(ledger.swipeId) !== Number(target.swipeId)) return null;
      return ledger;
    };

    const syncHostBridgeFromPersistedStat = async (persistedStat, ledger) => {
      if (!persistedStat || !ledger || typeof bridge?.mutateStatData !== 'function') return;
      const bagKeys = new Set(Object.keys(ledger.netBagDeltas || {}));
      const artifactKeys = new Set([
        ...Object.keys(ledger.grantedArtifacts || {}),
        ...Object.keys(ledger.updatedArtifacts || {}),
        ...(Array.isArray(ledger.removedArtifactNames) ? ledger.removedArtifactNames : []),
      ]);
      const artKeys = new Set(Object.keys(ledger.grantedArts || {}));
      if (bagKeys.size === 0 && artifactKeys.size === 0 && artKeys.size === 0) return;
      try {
        await bridge.mutateStatData((draft) => {
          applyTargetSectionDiff(draft, persistedStat, bagKeys, artifactKeys, artKeys);
        });
      } catch (err) {
        console.warn('[xiuzhen-chat-group] host bridge sync after reprocess failed:', err);
      }
    };

    // Strict exact-floor post-verification: reads ONLY { type: 'message', message_id: origin.floorNum }, NEVER falls back to floor - 1!
    const verifyExactFloorLedger = async (origin, attempt = 0) => {
      if (!origin) return;
      const rt = resolveHostRuntime();
      const ledger = getMatchingLedgerForTarget(origin);
      if (!ledger) {
        if (mvuUpdateOrigin === origin) mvuUpdateOrigin = null;
        passiveUpdateViews();
        return;
      }

      if (!rt.mvu || typeof rt.mvu.getMvuData !== 'function') {
        if (mvuUpdateOrigin === origin) mvuUpdateOrigin = null;
        passiveUpdateViews();
        return;
      }

      const exactScope = { type: 'message', message_id: origin.floorNum };
      let exactMvu = null;
      try {
        exactMvu = rt.mvu.getMvuData(exactScope);
      } catch (err) {
        console.warn('[xiuzhen-chat-group] exact floor verify getMvuData failed:', err);
      }

      const persistedStat = unwrapMvuVal(exactMvu?.stat_data);
      if (!persistedStat || typeof persistedStat !== 'object' || !unwrapMvuVal(persistedStat.主角)) {
        // Exact floor is still in transient unset/flush window -> retry up to 2 times, NEVER write to floor - 1!
        if (attempt < 2) {
          clearMvuVerifyTimer();
          const delayMs = attempt === 0 ? 120 : 260;
          mvuVerifyTimer = setTimeout(() => {
            mvuVerifyTimer = null;
            void verifyExactFloorLedger(origin, attempt + 1);
          }, delayMs);
        } else {
          if (mvuUpdateOrigin === origin) mvuUpdateOrigin = null;
        }
        return;
      }

      if (origin.mode === 'with-ledger') {
        // Incremental repair path: NEVER replay netBagDeltas! Shift expectedBag if persisted qty changed.
        const shiftedExpected = { ...(ledger.expectedBag || {}) };
        const shiftedBase = { ...(ledger.baseBag || {}) };
        let shifted = false;
        for (const [k, deltaRaw] of Object.entries(ledger.netBagDeltas || {})) {
          const delta = Math.trunc(Number(deltaRaw || 0));
          if (!delta) continue;
          const liveQty = readBagItemQty(persistedStat, k);
          if (liveQty !== Number(shiftedExpected[k] ?? 0)) {
            shiftedExpected[k] = liveQty;
            shiftedBase[k] = Math.max(0, liveQty - delta);
            shifted = true;
          }
        }
        if (shifted) {
          bridge.setWidgetState((prev) => {
            const nextLedgers = { ...(prev?.floorLedgers || {}) };
            if (nextLedgers[origin.scopedKey]) {
              nextLedgers[origin.scopedKey] = {
                ...nextLedgers[origin.scopedKey],
                baseBag: shiftedBase,
                expectedBag: shiftedExpected,
                updatedAt: Date.now(),
              };
            }
            return { ...prev, floorLedgers: nextLedgers };
          });
          await syncHostBridgeFromPersistedStat(persistedStat, ledger);
        }
        if (mvuUpdateOrigin === origin) mvuUpdateOrigin = null;
        passiveUpdateViews();
        return;
      }

      // origin.mode === 'wiped-base'
      if (!origin.mergedInMemory && !statMatchesLedger(persistedStat, ledger)) {
        // Fallback when reprocess bypassed ended_for_zod: apply once strictly to exact floorNum (NEVER floor - 1!)
        const nextMvu = clonePlainData(exactMvu);
        const mergeRes = applyLedgerToStatDataInPlace(nextMvu.stat_data, ledger);
        if (mergeRes.changed) {
          if (nextMvu.schema === undefined) {
            nextMvu.schema = '没有用别管这个';
          }
          try {
            if (typeof rt.mvu.replaceMvuData === 'function') {
              await rt.mvu.replaceMvuData(nextMvu, exactScope);
              if (shouldSyncToChatVariables(rt.stCtx)) {
                const chatMvu = clonePlainData(rt.mvu.getMvuData({ type: 'chat' }) || {});
                if (!chatMvu.stat_data || typeof chatMvu.stat_data !== 'object') {
                  chatMvu.stat_data = clonePlainData(nextMvu.stat_data);
                } else {
                  applyTargetSectionDiff(
                    chatMvu.stat_data,
                    nextMvu.stat_data,
                    new Set(Object.keys(ledger.netBagDeltas || {})),
                    new Set([
                      ...Object.keys(ledger.grantedArtifacts || {}),
                      ...Object.keys(ledger.updatedArtifacts || {}),
                      ...(Array.isArray(ledger.removedArtifactNames) ? ledger.removedArtifactNames : []),
                    ]),
                    new Set(Object.keys(ledger.grantedArts || {}))
                  );
                }
                if (chatMvu.schema === undefined) chatMvu.schema = nextMvu.schema;
                await rt.mvu.replaceMvuData(chatMvu, { type: 'chat' });
              }
            }
          } catch (err) {
            console.warn('[xiuzhen-chat-group] exact floor fallback merge write failed:', err);
          }
          origin.mergedInMemory = true;
          bridge.setWidgetState((prev) => {
            const nextLedgers = { ...(prev?.floorLedgers || {}) };
            if (nextLedgers[origin.scopedKey]) {
              nextLedgers[origin.scopedKey] = {
                ...nextLedgers[origin.scopedKey],
                expectedBag: mergeRes.nextExpectedBag,
                updatedAt: Date.now(),
              };
            }
            const nextLogs = Array.isArray(prev?.inboxLogs) ? [...prev.inboxLogs] : [];
            nextLogs.unshift({
              id: `mvu_guard_${Date.now()}`,
              time: '护账',
              text: `楼层 #${origin.floorNum} 变量重算已完成群资产护账核验`,
            });
            return { ...prev, floorLedgers: nextLedgers, inboxLogs: nextLogs.slice(0, 24) };
          });
          await syncHostBridgeFromPersistedStat(nextMvu.stat_data, ledger);
        }
      } else {
        await syncHostBridgeFromPersistedStat(persistedStat, ledger);
      }

      if (mvuUpdateOrigin === origin) mvuUpdateOrigin = null;
      passiveUpdateViews();
    };

    const scheduleExactFloorVerify = (origin, delayMs = 120) => {
      clearMvuVerifyTimer();
      mvuVerifyTimer = setTimeout(() => {
        mvuVerifyTimer = null;
        void verifyExactFloorLedger(origin, 0);
      }, delayMs);
    };

    const handleHostReprocessStart = (ev) => {
      if (handledCustomEvents && ev && typeof ev === 'object') {
        if (handledCustomEvents.has(ev)) return;
        handledCustomEvents.add(ev);
      }
      setLocalMvuLock(true);
      clearMvuVerifyTimer();
      const target = resolveReprocessTargetFloor(ev?.detail || null);
      const ledger = getMatchingLedgerForTarget(target);
      if (ledger) {
        mvuUpdateOrigin = {
          scopedKey: target.scopedKey,
          floorNum: target.floorNum,
          swipeId: target.swipeId,
          mode: 'wiped-base',
          mergedInMemory: false,
          hostReprocessActive: true,
        };
      } else {
        mvuUpdateOrigin = null;
      }
    };

    const handleHostReprocessDone = (ev) => {
      if (handledCustomEvents && ev && typeof ev === 'object') {
        if (handledCustomEvents.has(ev)) return;
        handledCustomEvents.add(ev);
      }
      setLocalMvuLock(false);
      const target = resolveReprocessTargetFloor(ev?.detail || null);
      const activeOrigin =
        mvuUpdateOrigin &&
        mvuUpdateOrigin.scopedKey === target.scopedKey &&
        Number(mvuUpdateOrigin.swipeId) === Number(target.swipeId)
          ? mvuUpdateOrigin
          : getMatchingLedgerForTarget(target)
            ? {
                scopedKey: target.scopedKey,
                floorNum: target.floorNum,
                swipeId: target.swipeId,
                mode: 'wiped-base',
                mergedInMemory: false,
                hostReprocessActive: false,
              }
            : null;
      if (activeOrigin) {
        activeOrigin.hostReprocessActive = false;
        clearMvuVerifyTimer();
        void verifyExactFloorLedger(activeOrigin, 0);
      } else {
        passiveUpdateViews();
      }
    };

    const handleMvuUpdateStarted = (varsObj) => {
      setLocalMvuLock(true);
      clearMvuVerifyTimer();
      // If host reprocess start already pinned the exact floor, refine its mode using varsObj
      if (mvuUpdateOrigin && mvuUpdateOrigin.hostReprocessActive) {
        const ledger = getMatchingLedgerForTarget(mvuUpdateOrigin);
        if (ledger && varsObj?.stat_data && statMatchesLedger(varsObj.stat_data, ledger)) {
          mvuUpdateOrigin.mode = 'with-ledger';
        } else {
          mvuUpdateOrigin.mode = 'wiped-base';
        }
        return;
      }
      const target = resolveReprocessTargetFloor(null);
      const ledger = getMatchingLedgerForTarget(target);
      if (!ledger) {
        mvuUpdateOrigin = null;
        return;
      }
      const startedWithLedger = Boolean(varsObj?.stat_data && statMatchesLedger(varsObj.stat_data, ledger));
      mvuUpdateOrigin = {
        scopedKey: target.scopedKey,
        floorNum: target.floorNum,
        swipeId: target.swipeId,
        mode: startedWithLedger ? 'with-ledger' : 'wiped-base',
        mergedInMemory: false,
        hostReprocessActive: false,
      };
    };

    const handleMvuEndedForZod = (varsObj, startVarsObj) => {
      if (!mvuUpdateOrigin?.hostReprocessActive) {
        setLocalMvuLock(false);
      }
      let origin = mvuUpdateOrigin;
      if (!origin) {
        const target = resolveReprocessTargetFloor(null);
        const ledger = getMatchingLedgerForTarget(target);
        if (!ledger) {
          passiveUpdateViews();
          return;
        }
        const startHadLedger = Boolean(startVarsObj?.stat_data && statMatchesLedger(startVarsObj.stat_data, ledger));
        origin = {
          scopedKey: target.scopedKey,
          floorNum: target.floorNum,
          swipeId: target.swipeId,
          mode: startHadLedger ? 'with-ledger' : 'wiped-base',
          mergedInMemory: false,
          hostReprocessActive: false,
        };
        mvuUpdateOrigin = origin;
      }

      const ledger = getMatchingLedgerForTarget(origin);
      if (!ledger) {
        mvuUpdateOrigin = null;
        passiveUpdateViews();
        return;
      }

      if (
        origin.mode === 'wiped-base' &&
        !origin.mergedInMemory &&
        varsObj &&
        typeof varsObj === 'object' &&
        varsObj.stat_data &&
        typeof varsObj.stat_data === 'object'
      ) {
        // Atomic in-memory merge BEFORE upstream cn(e) or host Mvu.replaceMvuData persists to disk!
        const mergeRes = applyLedgerToStatDataInPlace(varsObj.stat_data, ledger);
        if (varsObj.schema === undefined) {
          varsObj.schema = '没有用别管这个';
        }
        if (mergeRes.changed) {
          origin.mergedInMemory = true;
          bridge.setWidgetState((prev) => {
            const nextLedgers = { ...(prev?.floorLedgers || {}) };
            if (nextLedgers[origin.scopedKey]) {
              nextLedgers[origin.scopedKey] = {
                ...nextLedgers[origin.scopedKey],
                expectedBag: mergeRes.nextExpectedBag,
                updatedAt: Date.now(),
              };
            }
            const nextLogs = Array.isArray(prev?.inboxLogs) ? [...prev.inboxLogs] : [];
            nextLogs.unshift({
              id: `mvu_atomic_${Date.now()}`,
              time: '护账',
              text: `楼层 #${origin.floorNum} 重算变量已原子合入本层群资产`,
            });
            return { ...prev, floorLedgers: nextLedgers, inboxLogs: nextLogs.slice(0, 24) };
          });
        }
      }

      // Schedule exact-floor post-verification (waits for done/ended event, with short safety fallback)
      scheduleExactFloorVerify(origin, origin.hostReprocessActive ? 260 : 120);
    };

    const handleMvuUpdateEnded = () => {
      if (!mvuUpdateOrigin?.hostReprocessActive) {
        setLocalMvuLock(false);
      }
      if (mvuUpdateOrigin && !mvuUpdateOrigin.hostReprocessActive) {
        const origin = mvuUpdateOrigin;
        clearMvuVerifyTimer();
        void verifyExactFloorLedger(origin, 0);
      }
    };

    const handleMvuInitialized = () => {
      setLocalMvuLock(false);
      passiveUpdateViews();
    };

    const ensureRuntimeListenersBound = () => {
      const rt = resolveHostRuntime();
      // 1) Bind CustomEvents for host '重新处理变量' handshake (deduped via WeakSet across window/document)
      if (!boundCustomEvents) {
        boundCustomEvents = true;
        const targets = [];
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          targets.push(window);
        }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          targets.push(document);
        }
        if (
          rt.hostWin &&
          rt.hostWin !== (typeof window !== 'undefined' ? window : null) &&
          typeof rt.hostWin.addEventListener === 'function'
        ) {
          targets.push(rt.hostWin);
        }
        for (const t of targets) {
          t.addEventListener('daoyuan:reprocess-variables-start', handleHostReprocessStart);
          t.addEventListener('daoyuan:reprocess-variables-done', handleHostReprocessDone);
          runtimeUnsubscribers.push(() => {
            t.removeEventListener('daoyuan:reprocess-variables-start', handleHostReprocessStart);
            t.removeEventListener('daoyuan:reprocess-variables-done', handleHostReprocessDone);
          });
        }
      }

      // 2) Bind MVU lifecycle events via TavernHelper.eventOn (or stCtx.eventSource.on fallback)
      const hasTh = typeof rt.th?.eventOn === 'function';
      const hasEs = typeof rt.stCtx?.eventSource?.on === 'function';
      const nextKey = hasTh ? 'th' : hasEs ? 'es' : '';
      if (!nextKey || boundMvuChannelKey === nextKey) return;
      boundMvuChannelKey = nextKey;

      const initEvents = Array.from(
        new Set(
          [
            rt.mvu?.events?.VARIABLE_INITIALIZED,
            'mag_variable_initialized',
            'mag_variable_initiailized',
          ].filter(Boolean)
        )
      );
      const startEvents = Array.from(
        new Set([rt.mvu?.events?.VARIABLE_UPDATE_STARTED, 'mag_variable_update_started'].filter(Boolean))
      );
      const zodEndEvents = Array.from(
        new Set(['mag_variable_update_ended_for_zod'].filter(Boolean))
      );
      const endEvents = Array.from(
        new Set([rt.mvu?.events?.VARIABLE_UPDATE_ENDED, 'mag_variable_update_ended'].filter(Boolean))
      );

      const subscribeEvent = (evtName, handler) => {
        if (hasTh) {
          const handle = rt.th.eventOn(evtName, handler);
          runtimeUnsubscribers.push(() => {
            try {
              if (typeof handle?.stop === 'function') handle.stop();
              else if (typeof rt.th.eventRemoveListener === 'function') {
                rt.th.eventRemoveListener(evtName, handler);
              }
            } catch (err) {
              console.warn('[xiuzhen-chat-group] eventOn cleanup failed:', err);
            }
          });
        } else if (hasEs) {
          rt.stCtx.eventSource.on(evtName, handler);
          runtimeUnsubscribers.push(() => {
            try {
              if (typeof rt.stCtx.eventSource.removeListener === 'function') {
                rt.stCtx.eventSource.removeListener(evtName, handler);
              } else if (typeof rt.stCtx.eventSource.off === 'function') {
                rt.stCtx.eventSource.off(evtName, handler);
              }
            } catch (err) {
              console.warn('[xiuzhen-chat-group] eventSource cleanup failed:', err);
            }
          });
        }
      };

      initEvents.forEach((evtName) => subscribeEvent(evtName, handleMvuInitialized));
      startEvents.forEach((evtName) => subscribeEvent(evtName, handleMvuUpdateStarted));
      zodEndEvents.forEach((evtName) => subscribeEvent(evtName, handleMvuEndedForZod));
      endEvents.forEach((evtName) => subscribeEvent(evtName, handleMvuUpdateEnded));
    };

    const unbindRuntimeListeners = () => {
      clearMvuLockSafetyTimer();
      clearMvuVerifyTimer();
      localMvuUpdateLock = false;
      mvuUpdateOrigin = null;
      boundMvuChannelKey = '';
      boundCustomEvents = false;
      while (runtimeUnsubscribers.length > 0) {
        const unsub = runtimeUnsubscribers.pop();
        try {
          unsub?.();
        } catch (err) {
          console.warn('[xiuzhen-chat-group] unsubscriber failed:', err);
        }
      }
    };

    ensureRuntimeListenersBound();
    renderInlineView();
    rootEl._dywXzcgRender = passiveUpdateViews;
    rootEl._dywXzcgUpdate = (nextBridge, nextCtx) => {
      if (nextBridge) bridge = nextBridge;
      if (nextCtx && typeof nextCtx === 'object') liveCtx = nextCtx;
      ensureRuntimeListenersBound();
      passiveUpdateViews();
    };
    rootEl._dywXzcgCleanup = () => {
      clearAwaitingTimer();
      cleanupBigScreenListeners();
      unbindRuntimeListeners();
    };
  },

  update(rootEl, nextBridge, nextCtx) {
    if (typeof rootEl?._dywXzcgUpdate === 'function') {
      rootEl._dywXzcgUpdate(nextBridge, nextCtx);
    } else {
      rootEl?._dywXzcgRender?.();
    }
  },

  unmount(rootEl) {
    rootEl?._dywXzcgCleanup?.();
    delete rootEl._dywXzcgRender;
    delete rootEl._dywXzcgUpdate;
    delete rootEl._dywXzcgCleanup;
  },

  promptSpec: {
    role: 'system',
    triggerMode: 'on_demand',
    injectMode: 'protocol_merge',
    scope: 'both',
    depth: 1,
    schemaHint:
      '请在 <MysticEyeData> 的 l2Widgets["xiuzhen-chat-group"] 返回合法 JSON：{ "replies": [{ "sender": "群友道号", "rank": "境界", "text": "鲜活吹牛水群回复（15~65字）" }], "packetClaims": [{ "packetId": "可选红包ID", "name": "抢包群友", "detail": "抢得数额或调侃" }], "incomingPacket": { "sender": "发包大佬道号", "rank": "境界", "title": "红包标题", "stone": "下品灵石", "qty": 120, "bonusItem": "可选逆天造化灵物名", "bonusQty": 1 }, "incomingTreasure": { "sender": "晒宝大佬", "rank": "境界", "itemName": "宝物名", "itemKind": "器物|功法|丹药|灵物", "grade": "品阶", "costStone": "上品灵石", "costQty": 2, "desc": "简述" }, "newBounties": [{ "publisher": "发布大佬", "rank": "境界", "title": "悬赏标题", "costItem": "需交付物品", "costQty": 1, "rewardKind": "器物|功法|丹药|灵物|灵石", "rewardName": "奖励名", "rewardQty": 1, "rewardStone": "可选附赠灵石阶位", "rewardStoneQty": 0, "rewardDesc": "奖励说明", "rewardPoints": 30 }], "appraisalNote": "可选：群内鉴宝评语" }（仅返回本轮实际发生的字段，勿编造未发生的灵石扣除）。',
    template: [
      '【真·诸天聊天群 · 《道渊 v5.7》原味跨界水群与积分支援法则】',
      '原卡气运定位：「加入跨界聊天群，与荒天帝、叶天帝等大佬吹牛打屁，偶尔抢个红包就是逆天造化」。',
      '1. 诸天跨界大佬名录与随机轮换铁律（每轮务必从诸天不同纪元、位面的群友中随机轮换 1~3 位不同人物接梗发言，严禁每轮只由固定两人复读！严禁让本界在场道侣或未入群NPC混入诸天群发言，严禁生硬客服腔）：',
      '   - 荒天帝（仙帝·九天十地）：独断万古却爱在群里吹牛聊烤凶兽、喝兽奶，兴起时随手发出的雷劫液、护身剑意或宝术残片皆为逆天造化。',
      '   - 叶天帝（天帝·遮天宇宙）：镇压世间一切敌却最爱与荒天帝、黑皇互怼打屁，随手丢出的悟道古茶叶、源石或隔空传道指点皆能让下界修士破境。',
      '   - 狠人大帝（女帝·荒古禁地）：风华绝代、惜字如金，常潜水观望，唯见奇珍剑胎、特殊体质遮掩或执念因果时方才现身一语定乾坤。',
      '   - 无始大帝（大帝·紫山道统）：背对众生的高冷大佬，偶在群里晒无始道纹、帮后辈遮掩天机或洗印修宝，顺带吐槽大黑狗惹祸，反差感十足。',
      '   - 韩天尊（道祖·凡人界）：谨慎稳健、逢红包必秒抢、逢宝必砍价的跨界老怪，常传授“打不过就跑、灵药先催熟”的保命真经与跑路锦囊，也爱在群内典当收货时疯狂压价吐槽。',
      '   - 九天玄女（真仙·瑶池仙宫）：温雅大度，偶尔发瑶池灵石红包或赐下瑶池疗伤甘露提携后辈。',
      '   - 方源（仙尊·蛊界）：满口“大爱无疆、以德服人”的极度理智利己尊者，爱算计利益得失、兜售奇门蛊虫，常与韩天尊一唱一和。',
      '   - 炎帝萧炎（炎帝·大千世界）：热血仗义的异火炼药宗师，常挂“三十年河东三十年河西”与佛怒火莲梗，爱高价收珍稀灵药、指点炼丹火候。',
      '   - 王林（古神·仙罡大陆）：沉默寡言、杀伐果断、念头通达，听闻有人遭欺辱便淡然留下一句“顺为凡，逆则仙，杀个痛快便是”。',
      '   - 孟奇（彼岸·一世之尊）：爱玩梗吐槽的穿越者刀客前辈，精通八九玄功与阿难破戒刀，最擅插科打诨、精准拆台诸天套路。',
      '   - 白小纯（药主·永恒仙域）：极度怕死惜命却总爱炼制奇葩副作用丹药的炼药狂魔，开口必喊“我只是想长生啊！”。',
      '   - 李七夜（阴鸦·三仙界）：漫步万古的老怪，张口闭口“顺我者昌，逆我者亡”“当年我也曾指点过某位仙帝”，酷爱讲古与鉴宝。',
      '   - 宋书航（霸宋·九州一号群）：一年速通成圣的现代修真水群奇才，随和热心，常发“前辈好”“注意避雷”，擅长跨界水群与分享玄圣讲法经验。',
      '   - 罗峰（领主·吞噬星空）：出身科技与武道并存的星空宇宙，沉稳重义，习惯用宇宙法则与精神念师视角点评修仙功法，偶会晒出星空重宝。',
      '2. 红包、晒宝与跨界悬赏规则：群友兴起时可回发 `incomingPacket`（支持 `下品灵石/中品灵石/上品灵石/极品灵石/仙灵石` 及 `bonusItem/bonusQty`，可含《道渊 v5.7》破境丹药如筑基丹/凝金丹/化婴丹/相生神游丹/虚合破元丹/天罡合体丹/虚灵丹/渡劫仙丹等）、`incomingTreasure`（法器/法宝/古宝/通天灵宝/功法/丹药）或响应悬赏征集返回 `newBounties`（1~3条）。',
      '3. 积分阁「大佬帮助」与「群内典当」响应铁律：',
      '   - 若本轮主角动作包含兑换「韩天尊·小绿瓶催熟」「跨界器尊·洗印修复」「渡劫/心魔护道阵」「狠人大帝·一念掩体」「荒天帝·一缕剑意护身」「叶天帝·隔空传道」「无始大帝·天机遮掩」「九天玄女·瑶池疗伤甘露」「方源·蛊道布局·借刀移祸」「炎帝萧炎·异火提纯」「王林·古神杀意·因果锁定」「孟奇·彼岸拆台·功法合参」「白小纯·奇葩秘丹盲盒」「李七夜·万古鉴宝启封」「宋书航·玄圣讲法·避雷指点」「罗峰·星空念力·识海防火墙」「天机情报」或「大帝虚影威慑」，对应大佬务必在群内亲自霸气/风趣回应，并在主线剧情中切实兑现支援效果（同时严守《道渊 v5.7》天道境界法则）。',
      '   - 若本轮主角在群内「典当换分」（`pawn-item`），韩天尊或相关大佬务必借机压价砍价、嫌弃品相或调侃打趣一番。',
      '',
      '【当前群聊上下文】',
      '{{widget_context}}',
      '',
      '【本轮主角群内动作】',
      '{{widget_pending}}',
      '',
      '【返回数据格式约束】',
      '{{widget_schema}}',
    ].join('\n'),
    buildContext(bridge) {
      const stat = readLiveStatDataCompat(bridge) || {};
      const st = bridge.getWidgetState() || {};
      const realHost = isRealSillyTavernHost();

      const heroName = String(unwrapMvuVal(stat?.主角?.姓名) || '主角');
      const heroRealm = String(unwrapMvuVal(stat?.主角?.境界) || '未知境界');
      const worldTime = String(unwrapMvuVal(stat?.世界?.当前时间) || '未知历法');

      const rosterSummary = [
        '荒天帝(仙帝)',
        '叶天帝(天帝)',
        '狠人大帝(女帝)',
        '无始大帝(大帝)',
        '韩天尊(道祖)',
        '九天玄女(真仙)',
        '方源(仙尊)',
        '炎帝萧炎(炎帝)',
        '王林(古神)',
        '孟奇(彼岸)',
        '白小纯(药主)',
        '李七夜(阴鸦)',
        '宋书航(霸宋)',
        '罗峰(领主)',
      ].join('、');

      const rawMsgs = Array.isArray(st.messages)
        ? st.messages.filter((m) => m && m.id !== 'sys_welcome_real')
        : [];
      const liveMsgs = rawMsgs.length > 0 ? rawMsgs.slice(-6) : null;

      let recentSummary;
      if (liveMsgs) {
        recentSummary = liveMsgs
          .map((m) => {
            if (m.type === 'redpacket') {
              return `${m.sender || '群友'}发红包「${m.packetTitle || '红包'}」(${m.opened ? '已拆' : '未拆'}${m.bonusItem ? `·含${m.bonusItem}` : ''})`;
            }
            if (m.type === 'treasure') {
              return `${m.sender || '群友'}晒宝「${m.treasureName || '灵宝'}」`;
            }
            if (m.type === 'system') {
              return `[系统]${String(m.text || '').slice(0, 36)}`;
            }
            return `${m.sender || '群友'}:${String(m.text || '').slice(0, 52)}`;
          })
          .join(' | ');
      } else if (realHost || st.initialized) {
        recentSummary = '群内刚连通，静候道友发言';
      } else {
        recentSummary = [
          '荒天帝:刚在界海边烤了头太古遗种，群里哪个小友在线？吹两句牛，本帝心情好再撒波雷劫液造化红包！',
          '叶天帝发红包「天庭造化红包」(未拆，内含120下品灵石+悟道古茶叶)',
          '无始大帝晒宝「无始道纹剑胎 · 鉴宝灵卡」(天阶极品剑胚，2上品灵石可易物)',
        ].join(' | ');
      }

      const points = Number.isFinite(Number(st.points)) ? Number(st.points) : realHost ? 0 : 80;
      return [
        `主角：${heroName}（${heroRealm}） · 当前历法：${worldTime} · 群积分：${points}`,
        `跨界诸天群友：${rosterSummary}`,
        `近期群聊（最近6条${liveMsgs ? '' : realHost || st.initialized ? '·初入群' : '·初始群幕'}）：${recentSummary}`,
      ].join('\n');
    },
  },

  sidecarSpec: {
    buildPromptHint(bridge) {
      const pending = bridge.getPendingActions();
      if (!pending.length) return '';

      const stat = readLiveStatDataCompat(bridge) || {};
      const st = bridge.getWidgetState() || {};

      const heroName = String(unwrapMvuVal(stat?.主角?.姓名) || '主角');
      const heroRealm = String(unwrapMvuVal(stat?.主角?.境界) || '未知境界');

      const rosterSummary = [
        '荒天帝(仙帝)',
        '叶天帝(天帝)',
        '狠人大帝(女帝)',
        '无始大帝(大帝)',
        '韩天尊(道祖)',
        '九天玄女(真仙)',
        '方源(仙尊)',
        '炎帝萧炎(炎帝)',
        '王林(古神)',
        '孟奇(彼岸)',
        '白小纯(药主)',
        '李七夜(阴鸦)',
        '宋书航(霸宋)',
        '罗峰(领主)',
      ].join('、');

      const msgs = Array.isArray(st.messages)
        ? st.messages.filter((m) => m && m.id !== 'sys_welcome_real').slice(-6)
        : [];
      const recentSummary =
        msgs.length > 0
          ? msgs
              .map((m) => {
                if (m.type === 'redpacket') {
                  return `${m.sender || '群友'}发红包「${m.packetTitle || '红包'}」(${m.opened ? '已拆' : '未拆'})`;
                }
                if (m.type === 'treasure') {
                  return `${m.sender || '群友'}晒宝「${m.treasureName || '灵宝'}」`;
                }
                if (m.type === 'system') {
                  return `[系统]${String(m.text || '').slice(0, 32)}`;
                }
                return `${m.sender || '群友'}:${String(m.text || '').slice(0, 48)}`;
              })
              .join(' | ')
          : '群内刚连通，静候道友发言';

      const pendingSummary = pending
        .slice(-5)
        .map((p) => String(p?.text || p?.kind || '群内互动').slice(0, 72))
        .join('；');

      return [
        `本轮主角「${heroName}」（${heroRealm}）在「真·诸天聊天群」触发互动。`,
        `跨界诸天群友：${rosterSummary}（请随机轮换不同纪元大佬吹牛接梗，勿固定同一两人复读；严禁本界道侣或未入群NPC发言；若涉及典当请韩天尊压价吐槽，若涉及大佬帮助请对应大佬回应并在主线兑现）。`,
        `近期群聊（最近6条）：${recentSummary}。`,
        `本轮主角动作：${pendingSummary}。`,
        '请在 <MysticEyeData> 的 l2Widgets["xiuzhen-chat-group"] 返回：{ "replies": [{ "sender": "大佬道号", "rank": "境界", "text": "鲜活吹水回复" }], "packetClaims": [{ "packetId": "可选", "name": "抢包群友", "detail": "抢得数额" }], "incomingPacket": { "sender": "发包大佬", "rank": "境界", "title": "造化红包标题", "stone": "下品灵石", "qty": 120, "bonusItem": "可选逆天造化灵物", "bonusQty": 1 }, "incomingTreasure": { "sender": "晒宝大佬", "rank": "境界", "itemName": "宝物名", "itemKind": "器物|功法|丹药|灵物", "grade": "品阶", "costStone": "上品灵石", "costQty": 2, "desc": "简述" }, "newBounties": [{ "publisher": "发布大佬", "rank": "境界", "title": "悬赏标题", "costItem": "需交付物品", "costQty": 1, "rewardKind": "器物|功法|丹药|灵物|灵石", "rewardName": "奖励名", "rewardQty": 1, "rewardDesc": "说明" }] }。',
      ].join('\n');
    },

    onIngestSidecar(rawPayload, meta, bridge) {
      const prevState = bridge.getWidgetState() || {};
      const anchor = resolveLiveChatAndFloor(meta, prevState);
      const floorKey = anchor.scopedKey;
      const displayFloor = String(anchor.floorNum);
      const rawMsgId = meta?.messageId;
      const hasConcreteFloor =
        rawMsgId !== undefined &&
        rawMsgId !== null &&
        rawMsgId !== '' &&
        rawMsgId !== 'latest' &&
        Number.isFinite(Number(rawMsgId));
      const sourceTag = String(meta?.source || '').trim().toLowerCase();
      const isReprocessScan = Boolean(meta?.isReprocess);
      const isImmediateChannel =
        !isReprocessScan &&
        (sourceTag === 'extra-api' || sourceTag === 'widget-immediate' || sourceTag === 'immediate');
      const swipeId = Number.isInteger(meta?.swipeId) ? meta.swipeId : anchor.swipeId;
      const mainSwipeKey = `${anchor.chatId}::${anchor.floorNum}::${swipeId}`;
      const shouldDedupMainSwipe = (!isImmediateChannel && hasConcreteFloor) || isReprocessScan;

      const worldTime = String(unwrapMvuVal(readLiveStatDataCompat(bridge)?.世界?.当前时间) || '方才');
      const shortTime = worldTime.split('·').pop()?.trim() || '方才';

      // Unpack RFC 6902 JSON Patch arrays into a normalized object payload
      let payload = rawPayload;
      if (Array.isArray(rawPayload)) {
        const unpacked = {};
        const pushInto = (key, val) => {
          if (!Array.isArray(unpacked[key])) unpacked[key] = [];
          if (Array.isArray(val)) unpacked[key].push(...val);
          else if (val !== undefined && val !== null) unpacked[key].push(val);
        };
        for (const opItem of rawPayload) {
          if (!opItem || typeof opItem !== 'object') continue;
          const op = String(opItem.op || 'add').toLowerCase();
          if (op !== 'add' && op !== 'replace') continue;
          const cleanPath = String(opItem.path || '')
            .replace(/^\/+/, '')
            .replace(/\/-$/, '');
          const seg = cleanPath.split('/')[0];
          const val = opItem.value;
          if (!seg) {
            if (val && typeof val === 'object' && !Array.isArray(val)) Object.assign(unpacked, val);
          } else if (
            seg === 'replies' ||
            seg === 'packetClaims' ||
            seg === 'incomingPackets' ||
            seg === 'incomingTreasures' ||
            seg === 'newBounties' ||
            seg === 'bounties'
          ) {
            pushInto(seg, val);
          } else if (seg === 'incomingPacket' || seg === 'incomingTreasure') {
            if (Array.isArray(val)) pushInto(`${seg}s`, val);
            else unpacked[seg] = val;
          } else {
            unpacked[seg] = val;
          }
        }
        payload = unpacked;
      }

      const addedMsgIds = [];
      const newMessages = [];
      const incomingBounties = [];
      const nowToken = Date.now().toString(36);

      const parseReplyItem = (rep) => {
        if (typeof rep === 'string') {
          const trimmed = rep.trim();
          if (!trimmed) return null;
          const m = trimmed.match(/^([^：:]{1,16})[：:]\s*(.+)$/);
          if (m) {
            return { sender: m[1].trim(), rank: '仙帝', text: m[2].trim() };
          }
          return { sender: '荒天帝', rank: '仙帝', text: trimmed };
        }
        if (rep && typeof rep === 'object') {
          const txt = String(rep.text ?? rep.content ?? rep.message ?? '').trim();
          if (!txt) return null;
          return {
            sender: String(rep.sender || rep.name || rep.author || '荒天帝').trim(),
            rank: String(rep.rank || rep.realm || rep.title || '仙帝').trim(),
            text: txt,
          };
        }
        return null;
      };

      const normalizePacketItem = (inc, idx) => {
        if (!inc || typeof inc !== 'object') return null;
        const cleanBonusItem = String(inc.bonusItem || inc.extraItem || '').trim();
        const cleanBonusQty = cleanBonusItem
          ? Math.max(1, Math.floor(Number(inc.bonusQty ?? inc.extraQty ?? 1) || 1))
          : 0;
        const id = `ai_pkt_${displayFloor}_${idx}_${nowToken}`;
        addedMsgIds.push(id);
        return {
          id,
          type: 'redpacket',
          sender: String(inc.sender || inc.name || '叶天帝').trim(),
          rank: String(inc.rank || inc.realm || '天帝').trim(),
          time: shortTime,
          packetTitle: String(inc.title || inc.packetTitle || '诸天造化红包').trim(),
          packetMode: inc.packetMode === 'exclusive' ? 'exclusive' : 'lucky',
          targetName: String(inc.targetName || '').trim(),
          rewardItem: String(inc.stone || inc.rewardItem || inc.item || '下品灵石').trim(),
          rewardQty: Math.max(1, Math.floor(Number(inc.qty ?? inc.rewardQty ?? inc.amount ?? 80) || 80)),
          bonusItem: cleanBonusItem,
          bonusQty: cleanBonusQty,
          opened: false,
          claims: [],
        };
      };

      const normalizeTreasureItem = (tr, idx) => {
        if (!tr || typeof tr !== 'object') return null;
        const rawItemName = String(tr.itemName || tr.name || tr.treasureName || '').trim();
        if (!rawItemName) return null;
        const id = `ai_trs_${displayFloor}_${idx}_${nowToken}`;
        addedMsgIds.push(id);
        const rawTitle = String(tr.treasureName || '').trim();
        return {
          id,
          type: 'treasure',
          sender: String(tr.sender || tr.name_sender || '无始大帝').trim(),
          rank: String(tr.rank || tr.realm || '大帝').trim(),
          time: shortTime,
          treasureName: rawTitle || `${rawItemName} · 鉴宝灵卡`,
          itemName: rawItemName,
          itemKind: String(tr.itemKind || tr.kind || tr.category || '器物').trim(),
          grade: String(tr.grade || tr.rankGrade || '天阶下品').trim(),
          artifactType: String(tr.artifactType || tr.type || '法宝').trim(),
          costStone: String(tr.costStone || tr.stone || '上品灵石').trim(),
          costQty: Math.max(0, Math.floor(Number(tr.costQty ?? tr.price ?? tr.qty ?? 2) || 0)),
          itemQty: Math.max(1, Math.floor(Number(tr.itemQty ?? tr.rewardQty ?? 1) || 1)),
          desc: String(tr.desc || tr.description || '自诸天聊天群晒出的稀世灵珍。').trim(),
          exchanged: false,
        };
      };

      const normalizeBountyItem = (b, idx) => {
        if (!b || typeof b !== 'object') return null;
        const title = String(b.title || b.name || '').trim();
        const costItem = String(b.costItem || b.needItem || b.cost || '').trim();
        if (!title || !costItem) return null;
        const rewardKind = String(b.rewardKind || b.kind || '灵物').trim();
        const rewardName = String(b.rewardName || b.reward || b.rewardStone || '').trim();
        const rewardStone = String(b.rewardStone || '').trim();
        const rewardStoneQty = Math.max(0, Math.floor(Number(b.rewardStoneQty || 0)));
        const rewardQty = Math.max(1, Math.floor(Number(b.rewardQty ?? b.qty ?? 1) || 1));
        if (!rewardName && !(rewardStone && rewardStoneQty > 0)) return null;
        return {
          id: String(b.id || `ai_bty_${displayFloor}_${idx}_${nowToken}`),
          publisher: String(b.publisher || b.sender || '荒天帝').trim(),
          rank: String(b.rank || b.realm || '仙帝').trim(),
          title,
          costItem,
          costQty: Math.max(1, Math.floor(Number(b.costQty ?? b.needQty ?? 1) || 1)),
          rewardKind,
          rewardName: rewardName || rewardStone,
          rewardQty,
          rewardDesc: String(b.rewardDesc || b.desc || '诸天群友发布的跨界悬赏报酬。').trim(),
          rewardStone,
          rewardStoneQty,
          rewardPoints: Math.max(0, Math.floor(Number(b.rewardPoints ?? 25) || 0)),
          done: false,
        };
      };

      if (payload && typeof payload === 'object') {
        const rawReplies = Array.isArray(payload.replies)
          ? payload.replies
          : payload.replies
            ? [payload.replies]
            : [];
        for (const rep of rawReplies.slice(0, 6)) {
          const parsed = parseReplyItem(rep);
          if (!parsed) continue;
          const id = `ai_rep_${displayFloor}_${addedMsgIds.length}_${nowToken}`;
          addedMsgIds.push(id);
          newMessages.push({
            id,
            type: 'text',
            sender: parsed.sender,
            rank: parsed.rank,
            time: shortTime,
            text: parsed.text,
          });
        }

        const rawPackets = [];
        if (payload.incomingPacket && typeof payload.incomingPacket === 'object') {
          if (Array.isArray(payload.incomingPacket)) rawPackets.push(...payload.incomingPacket);
          else rawPackets.push(payload.incomingPacket);
        }
        if (Array.isArray(payload.incomingPackets)) {
          rawPackets.push(...payload.incomingPackets);
        }
        rawPackets.slice(0, 4).forEach((pkt, idx) => {
          const norm = normalizePacketItem(pkt, idx);
          if (norm) newMessages.push(norm);
        });

        const rawTreasures = [];
        if (payload.incomingTreasure && typeof payload.incomingTreasure === 'object') {
          if (Array.isArray(payload.incomingTreasure)) rawTreasures.push(...payload.incomingTreasure);
          else rawTreasures.push(payload.incomingTreasure);
        }
        if (Array.isArray(payload.incomingTreasures)) {
          rawTreasures.push(...payload.incomingTreasures);
        }
        rawTreasures.slice(0, 3).forEach((tr, idx) => {
          const norm = normalizeTreasureItem(tr, idx);
          if (norm) newMessages.push(norm);
        });

        const rawBounties = [
          ...(Array.isArray(payload.newBounties) ? payload.newBounties : []),
          ...(Array.isArray(payload.bounties) ? payload.bounties : []),
        ];
        rawBounties.slice(0, 6).forEach((b, idx) => {
          const norm = normalizeBountyItem(b, idx);
          if (norm) incomingBounties.push(norm);
        });

        if (typeof payload.appraisalNote === 'string' && payload.appraisalNote.trim()) {
          const id = `ai_app_${displayFloor}_${nowToken}`;
          addedMsgIds.push(id);
          newMessages.push({
            id,
            type: 'system',
            text: `【诸天鉴宝】${payload.appraisalNote.trim()}`,
          });
        }
      }

      // Main-swipe sidecar idempotency lock: prevent duplicate bubbles/packets when host re-scans <MysticEyeData> on reprocess
      let payloadSig = '';
      try {
        payloadSig = JSON.stringify({
          m: newMessages.map((x) => [
            x.type,
            x.sender || '',
            x.text || x.packetTitle || x.treasureName || '',
            x.rewardQty || x.costQty || 0,
          ]),
          b: incomingBounties.map((x) => [x.publisher || '', x.title || '', x.rewardName || '']),
          c: Array.isArray(payload?.packetClaims)
            ? payload.packetClaims.map((x) => [x?.name || x?.sender || '', x?.detail || x?.text || ''])
            : [],
        });
      } catch (err) {
        console.warn('[xiuzhen-chat-group] sidecar signature failed:', err);
        payloadSig = `${newMessages.length}:${incomingBounties.length}`;
      }

      if (shouldDedupMainSwipe) {
        const prevSwipes =
          prevState?.ingestedMainSwipes && typeof prevState.ingestedMainSwipes === 'object'
            ? prevState.ingestedMainSwipes
            : {};
        const existingSig = prevSwipes[mainSwipeKey];
        const hasPayloadContent =
          newMessages.length > 0 ||
          incomingBounties.length > 0 ||
          (Array.isArray(payload?.packetClaims) && payload.packetClaims.length > 0);
        if ((isReprocessScan && existingSig) || (existingSig && hasPayloadContent && existingSig === payloadSig)) {
          if (prevState?.awaitingReply) {
            bridge.setWidgetState((prev) => ({
              ...prev,
              awaitingReply: false,
              awaitingSince: 0,
            }));
          }
          return;
        }
      }

      let appliedClaimCount = 0;
      let addedBountyCount = 0;

      bridge.setWidgetState((prev) => {
        const curMsgs = Array.isArray(prev?.messages) ? [...prev.messages] : [];
        if (payload && Array.isArray(payload.packetClaims) && payload.packetClaims.length > 0) {
          for (const cl of payload.packetClaims) {
            if (!cl || typeof cl !== 'object') continue;
            const targetIdx = cl.packetId
              ? curMsgs.findIndex((m) => m.id === cl.packetId)
              : curMsgs.map((m) => m.type).lastIndexOf('redpacket');
            if (targetIdx >= 0) {
              const target = curMsgs[targetIdx];
              const claims = Array.isArray(target.claims) ? [...target.claims] : [];
              claims.push({
                name: String(cl.name || cl.sender || '神秘大佬'),
                detail: String(cl.detail || cl.text || '抢得灵石一份'),
              });
              curMsgs[targetIdx] = { ...target, claims };
              appliedClaimCount += 1;
            }
          }
        }

        const curBounties = Array.isArray(prev?.bounties) ? [...prev.bounties] : [];
        const addedBountyIds = [];
        for (const nb of incomingBounties) {
          const dup = curBounties.some(
            (ex) => ex && ex.title === nb.title && ex.publisher === nb.publisher
          );
          if (!dup) {
            curBounties.push(nb);
            addedBountyIds.push(nb.id);
          }
        }
        addedBountyCount = addedBountyIds.length;
        const mergedBounties = curBounties.slice(-8);

        const mergedMsgs = [...curMsgs, ...newMessages].slice(-40);
        const legacyPending = Array.isArray(prev?.pendingRefunds) ? [...prev.pendingRefunds] : [];
        const sidecarRefunds = [...legacyPending];
        if (addedMsgIds.length > 0 || addedBountyIds.length > 0) {
          sidecarRefunds.push({
            ...(addedMsgIds.length > 0 ? { messageIdsAdded: addedMsgIds } : {}),
            ...(addedBountyIds.length > 0 ? { bountyIdsAdded: addedBountyIds } : {}),
          });
        }

        const floorSnapshots =
          prev?.floorSnapshots && typeof prev.floorSnapshots === 'object'
            ? { ...prev.floorSnapshots }
            : {};
        if (sidecarRefunds.length > 0) {
          floorSnapshots[floorKey] = [
            ...(Array.isArray(floorSnapshots[floorKey]) ? floorSnapshots[floorKey] : []),
            ...sidecarRefunds,
          ];
        }

        const totalChanges = newMessages.length + appliedClaimCount + addedBountyCount;
        const nextIngestedMainSwipes =
          prev?.ingestedMainSwipes && typeof prev.ingestedMainSwipes === 'object'
            ? { ...prev.ingestedMainSwipes }
            : {};
        if (shouldDedupMainSwipe && totalChanges > 0) {
          nextIngestedMainSwipes[mainSwipeKey] = payloadSig;
          const swipeKeys = Object.keys(nextIngestedMainSwipes);
          if (swipeKeys.length > 60) {
            swipeKeys.slice(0, swipeKeys.length - 60).forEach((oldKey) => {
              delete nextIngestedMainSwipes[oldKey];
            });
          }
        }

        const nextLogs = Array.isArray(prev?.inboxLogs) ? [...prev.inboxLogs] : [];
        if (totalChanges > 0) {
          const parts = [];
          if (newMessages.length > 0) parts.push(`${newMessages.length} 条群消息`);
          if (appliedClaimCount > 0) parts.push(`${appliedClaimCount} 条抢包记录`);
          if (addedBountyCount > 0) parts.push(`${addedBountyCount} 条新悬赏`);
          nextLogs.unshift({
            id: `ing_${Date.now()}`,
            time: shortTime,
            text: `楼层 #${displayFloor} 群友侧车已回填（新增 ${parts.join('、')}）`,
          });
        }

        return {
          ...prev,
          messages: mergedMsgs,
          bounties: mergedBounties,
          unreadCount: Number(prev?.unreadCount || 0) + newMessages.length,
          awaitingReply: false,
          awaitingSince: 0,
          floorSnapshots,
          ingestedMainSwipes: nextIngestedMainSwipes,
          lastKnownChatId: anchor.chatId,
          lastKnownFloor: anchor.floorNum,
          pendingRefunds: [],
          inboxLogs: nextLogs.slice(0, 24),
        };
      });

      const effectiveChanges = newMessages.length + appliedClaimCount + addedBountyCount;
      if (effectiveChanges > 0) {
        const parts = [];
        if (newMessages.length > 0) parts.push(`${newMessages.length} 条互动`);
        if (appliedClaimCount > 0) parts.push(`${appliedClaimCount} 条抢包`);
        if (addedBountyCount > 0) parts.push(`${addedBountyCount} 条悬赏`);
        bridge.notify(
          'success',
          `诸天聊天群已接收楼层 #${displayFloor} 回包（新增 ${parts.join('、')}）`
        );
      }
    },

    onRollbackFloor(meta, bridge) {
      const st = bridge.getWidgetState() || {};
      const anchor = resolveLiveChatAndFloor(meta, st);
      const rawMsgId = meta?.messageId;
      const parsedRawNum =
        rawMsgId !== undefined && rawMsgId !== null && rawMsgId !== '' && rawMsgId !== 'latest'
          ? Number(rawMsgId)
          : NaN;
      const targetFloorNum = Number.isFinite(parsedRawNum) ? Math.max(0, Math.floor(parsedRawNum)) : anchor.floorNum;
      const floorKey = anchor.scopedKey;
      const displayFloor = String(targetFloorNum);
      const targetChatId = String(meta?.chatId || anchor.chatId || '').trim();

      const snapshots =
        st.floorSnapshots && typeof st.floorSnapshots === 'object' ? st.floorSnapshots : {};

      const consumedKeys = [];
      const floorRecords = [];
      const matchedEntries = [];

      for (const [snapKey, snapList] of Object.entries(snapshots)) {
        if (!Array.isArray(snapList)) continue;
        let floorPart = snapKey;
        if (snapKey.includes('::')) {
          const sepIdx = snapKey.lastIndexOf('::');
          const snapChatId = snapKey.slice(0, sepIdx);
          if (targetChatId && snapChatId && snapChatId !== targetChatId) continue;
          floorPart = snapKey.slice(sepIdx + 2);
        }
        const snapFloorNum = floorPart === 'latest' ? targetFloorNum : Number(floorPart);
        if (Number.isFinite(snapFloorNum) && snapFloorNum >= targetFloorNum) {
          matchedEntries.push({ key: snapKey, floorNum: snapFloorNum, list: snapList });
        }
      }
      matchedEntries.sort((a, b) => a.floorNum - b.floorNum);
      for (const entry of matchedEntries) {
        consumedKeys.push(entry.key);
        floorRecords.push(...entry.list);
      }

      const pendingList = Array.isArray(st.pendingRefunds) ? st.pendingRefunds : [];
      const toConsume = [...floorRecords, ...pendingList];

      // One-shot idempotency guard: if nothing remains to consume, STILL purge >= targetFloor ledgers & main-swipe locks
      if (toConsume.length === 0) {
        const ledgerPrune = pruneScopedFloorMap(st.floorLedgers, targetChatId, targetFloorNum, false);
        const swipePrune = pruneScopedFloorMap(st.ingestedMainSwipes, targetChatId, targetFloorNum, true);
        if (ledgerPrune.removedCount > 0 || swipePrune.removedCount > 0) {
          bridge.setWidgetState((prev) => ({
            ...prev,
            floorLedgers: ledgerPrune.nextMap,
            ingestedMainSwipes: swipePrune.nextMap,
          }));
        }
        bridge.clearPendingActions();
        bridge.notify('info', `楼层 #${displayFloor} 无待回滚资产（已幂等跳过）`);
        return;
      }

      // Immediately consume & delete all matching >= targetFloor snapshots BEFORE mutating stat_data so re-entrant calls cannot double-refund
      const aggBagDeltas = {};
      const removeArtifacts = new Set();
      const restoreArtifacts = {};
      const removeArts = new Set();
      const removeMsgIds = new Set();
      const reopenPktIds = new Set();
      const revertTreasureIds = new Set();
      const revertBountyIds = new Set();
      const removeBountyIds = new Set();
      const peerDeltas = [];
      let totalPointsDelta = 0;
      let restoreSignIn = null;

      for (const rec of toConsume) {
        if (!rec || typeof rec !== 'object') continue;
        if (rec.bagDeltas && typeof rec.bagDeltas === 'object') {
          for (const [k, delta] of Object.entries(rec.bagDeltas)) {
            const n = Number(delta);
            if (Number.isFinite(n) && n !== 0) {
              aggBagDeltas[k] = (aggBagDeltas[k] || 0) + n;
            }
          }
        }
        for (const a of Array.isArray(rec.removedArtifacts) ? rec.removedArtifacts : []) {
          removeArtifacts.add(a);
        }
        if (rec.restoreArtifacts && typeof rec.restoreArtifacts === 'object') {
          for (const [aName, aObj] of Object.entries(rec.restoreArtifacts)) {
            if (aName && aObj && !(aName in restoreArtifacts)) {
              restoreArtifacts[aName] = clonePlainData(aObj);
            }
          }
        }
        for (const g of Array.isArray(rec.removedArts) ? rec.removedArts : []) {
          removeArts.add(g);
        }
        for (const mid of Array.isArray(rec.messageIdsAdded) ? rec.messageIdsAdded : []) {
          removeMsgIds.add(mid);
        }
        for (const pid of Array.isArray(rec.reopenPacketIds) ? rec.reopenPacketIds : []) {
          reopenPktIds.add(pid);
        }
        for (const tid of Array.isArray(rec.revertTreasureIds) ? rec.revertTreasureIds : []) {
          revertTreasureIds.add(tid);
        }
        for (const bid of Array.isArray(rec.revertBountyIds) ? rec.revertBountyIds : []) {
          revertBountyIds.add(bid);
        }
        for (const bid of Array.isArray(rec.bountyIdsAdded) ? rec.bountyIdsAdded : []) {
          removeBountyIds.add(bid);
        }
        if (Number.isFinite(Number(rec.pointsDelta))) {
          totalPointsDelta += Number(rec.pointsDelta);
        }
        if (typeof rec.restoreSignInTime === 'string' && restoreSignIn === null) {
          restoreSignIn = rec.restoreSignInTime;
        }
        for (const pd of Array.isArray(rec.peerDeltas) ? rec.peerDeltas : []) {
          if (pd?.widgetId && pd?.field) peerDeltas.push(pd);
        }
      }

      // Delete all consumed snapshots & revert widget state immediately
      bridge.setWidgetState((prev) => {
        const nextSnapshots = {
          ...(prev?.floorSnapshots && typeof prev.floorSnapshots === 'object'
            ? prev.floorSnapshots
            : {}),
        };
        for (const key of consumedKeys) {
          delete nextSnapshots[key];
        }
        delete nextSnapshots[floorKey];

        const nextMsgs = (Array.isArray(prev?.messages) ? prev.messages : [])
          .filter((m) => !removeMsgIds.has(m.id))
          .map((m) => {
            if (reopenPktIds.has(m.id)) {
              const cleanedClaims = (Array.isArray(m.claims) ? m.claims : []).filter((c) => !c.isSelf);
              return { ...m, opened: false, claims: cleanedClaims };
            }
            if (revertTreasureIds.has(m.id)) {
              return { ...m, exchanged: false };
            }
            return m;
          });

        const nextBounties = (Array.isArray(prev?.bounties) ? prev.bounties : [])
          .filter((b) => !removeBountyIds.has(b.id))
          .map((b) => (revertBountyIds.has(b.id) ? { ...b, done: false } : b));

        const nextRollbacks = Array.isArray(prev?.rollbacks) ? [...prev.rollbacks] : [];
        nextRollbacks.push({
          messageId: displayFloor,
          scopedKey: floorKey,
          consumedKeys: [...consumedKeys],
          consumedCount: toConsume.length,
          at: Date.now(),
        });

        const nextLogs = Array.isArray(prev?.inboxLogs) ? [...prev.inboxLogs] : [];
        nextLogs.unshift({
          id: `rb_${Date.now()}`,
          time: '回滚',
          text:
            consumedKeys.length > 1
              ? `楼层 #${displayFloor} 级联回滚 ${consumedKeys.length} 层：逆向退还 ${toConsume.length} 项记录`
              : `楼层 #${displayFloor} 已回滚：逆向退还 ${toConsume.length} 项记录并销毁快照`,
        });

        const ledgerPrune = pruneScopedFloorMap(prev?.floorLedgers, targetChatId, targetFloorNum, false);
        const swipePrune = pruneScopedFloorMap(prev?.ingestedMainSwipes, targetChatId, targetFloorNum, true);

        return {
          ...prev,
          messages: nextMsgs,
          bounties: nextBounties,
          points: Math.max(0, Number(prev?.points || 0) + totalPointsDelta),
          lastSignInTime: restoreSignIn !== null ? restoreSignIn : prev?.lastSignInTime || '',
          awaitingReply: false,
          awaitingSince: 0,
          floorSnapshots: nextSnapshots,
          floorLedgers: ledgerPrune.nextMap,
          ingestedMainSwipes: swipePrune.nextMap,
          pendingRefunds: [],
          rollbacks: nextRollbacks.slice(-12),
          inboxLogs: nextLogs.slice(0, 24),
        };
      });

      const hasRestoreArtifacts = Object.keys(restoreArtifacts).length > 0;
      const hasStatChanges =
        Object.keys(aggBagDeltas).length > 0 ||
        removeArtifacts.size > 0 ||
        hasRestoreArtifacts ||
        removeArts.size > 0;
      if (hasStatChanges) {
        void mutateStatDataCompat(bridge, (draft) => {
          for (const [key, delta] of Object.entries(aggBagDeltas)) {
            const cur = readBagItemQty(draft, key);
            const nextQty = cur + Number(delta);
            writeBagItemQty(draft, key, nextQty, readBagItemDesc(draft, key) || `${key}（回滚退还）`);
          }
          const arts = getStatSectionObject(draft, '器物', hasRestoreArtifacts);
          if (arts) {
            for (const name of removeArtifacts) {
              delete arts[name];
            }
            for (const [name, obj] of Object.entries(restoreArtifacts)) {
              arts[name] = clonePlainData(obj);
            }
          }
          const gongfa = getStatSectionObject(draft, '功法', false);
          if (gongfa) {
            for (const name of removeArts) {
              delete gongfa[name];
            }
          }
        });
      }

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

      bridge.clearPendingActions();
      bridge.notify(
        'info',
        consumedKeys.length > 1
          ? `诸天聊天群已从楼层 #${displayFloor} 级联回滚 ${consumedKeys.length} 层资产并释放幂等锁`
          : `诸天聊天群楼层 #${displayFloor} 已回滚：资产已逆向退还并释放幂等锁`
      );
    },
  },
};
