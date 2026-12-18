/**
 * Verbatim v0.28 `.nyp-vision-*` Micro-Tabs + 79 Non-Star-Orbit Dedicated Char Sub-Instruments (《道渊 5.5》 v1.0.0).
 *
 * Hardened Redlines:
 *  1. 100% `.nyp-*` visual tokens & v0.28 card layout (`.nyp-vision-tabs`, `.nyp-vision-stage`, `.nyp-vision-panel`,
 *     `.nyp-tags`, `.nyp-tag`, `.nyp-ins-tag`, `.nyp-mod-box`, `.nyp-tip`, `52px` `.nyp-dc-ring`, `.nyp-mpill`).
 *  2. Zero chat-input action buttons (read-only xianxia artifact presentation).
 *  3. Sub-Widget 2x2 Gender & Spirit-Pet / Straight-Male Zero Erotic Leak:
 *     - Outer domains AND inner sub-widgets/slots share `isCharFortuneCompatibleWithTargetExt` + `isEroticSubSlotAllowed`.
 *     - Spirit Pets & Straight Male NPCs (`male_to_male`) 100% silently strip all erotic/taming/desire/seal/vessel slots.
 *  4. Same-Domain Multi-Fortune Compact Grouping (`>=2` drivers merge `.nyp-vision-driver` and group `.nyp-sub-seg` cleanly).
 *  5. Mobile `~255px~275px` Narrow-Width Safe (`min-width: 0; max-width: 100%; box-sizing: border-box`, >=11.5px font floor).
 */

import {
  CHAR_VISION_DOMAIN_LABELS,
  CHAR_VISION_DOMAIN_ORDER,
  isCharFortuneCompatibleWithTargetExt,
  isGenderBenderFemaleTarget,
  isQiyunItemSuppressed,
  lookupFortuneUiEntry,
  resolveFortuneVisionDomains,
  resolveQuadrantCopy,
} from './fortuneUiRegistry.js';
import {
  parseRealBoundedPct,
  parseRealDcNumber,
  safeVal,
} from '../core/s012Protocol.js';
import {
  normalizeExternalVisionTabId,
  resolveSupersededFortuneSets,
} from './l2WidgetRegistry.js';

function defaultEsc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toCleanArray(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/[；;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function highlightMetricsSafe(text, esc) {
  const safe = esc(text || '');
  return safe.replace(
    /(DC\s*[:：]?\s*[+-]?\d+|[×x]\d+(?:\.\d+)?|[+−-]\d+(?:\.\d+)?%|\b\d{1,3}%)/gi,
    '<span class="nyp-num-hl">$1</span>'
  );
}

/**
 * Checks whether erotic/taming/seal sub-slots are allowed on the current target.
 * Strictly returns `false` on ALL Spirit Pets and on Straight Male NPCs when hero is Male (`male_to_male`).
 */
export function isEroticSubSlotAllowed(heroGender, charItem) {
  const raceStr = String(charItem?.race || charItem?.rawObj?.种族 || '').trim();
  const isPet =
    Boolean(charItem?.isSpiritPet) ||
    /(?:灵宠|灵兽|妖兽|异兽|神兽|凶兽|仙禽|灵禽|兽族|妖宠)/.test(raceStr);
  if (isPet) return false;

  const hg = String(heroGender || '').trim();
  const heroIsFemale = /女|坤|雌|female/i.test(hg) && !/男/.test(hg);
  const tg = String(charItem?.gender || charItem?.rawObj?.性别 || '').trim();
  const targetIsMale =
    /男|乾|雄|male/i.test(tg) &&
    !/女|坤|雌|female/i.test(tg) &&
    !isGenderBenderFemaleTarget(charItem?.rawObj);

  if (!heroIsFemale && targetIsMale) {
    return false;
  }
  return true;
}

function toSupersededCharSet(val) {
  if (!val) return new Set();
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val.map((s) => String(s || '').trim()).filter(Boolean));
  return new Set();
}

/**
 * Resolves all active & target-compatible `char_hud` fortunes for a specific target character,
 * returning `hasStarOrbit` (`好感度显示` / `真·好感度显示` / `情绪感知` / `善恶感知`) and ordered micro-tab domain descriptors.
 *
 * HARD REDLINE: `hasStarOrbit` is ALWAYS evaluated BEFORE filtering `supersededCharFortunes`
 * so external Char widgets can NEVER break the core L1/L2 favorability & Star-Orbit gate.
 */
export function resolveTargetActiveCharFortunes(qiyunMap, heroGender, charItem, opts = {}) {
  if (!qiyunMap || typeof qiyunMap !== 'object') {
    return { hasStarOrbit: false, activeDomains: [], driverMap: {} };
  }

  const supersededSet =
    opts && opts.supersededCharFortunes !== undefined
      ? toSupersededCharSet(opts.supersededCharFortunes)
      : resolveSupersededFortuneSets({ 主角: { 气运: qiyunMap, 性别: heroGender } }, opts).supersededCharFortunes;

  const targetCtx = {
    heroGender,
    targetGender: charItem?.gender || charItem?.rawObj?.性别 || '',
    targetRace: charItem?.race || charItem?.rawObj?.种族 || '',
    isSpiritPet: Boolean(charItem?.isSpiritPet),
    targetRawObj: charItem?.rawObj || {},
  };

  let hasStarOrbit = false;
  /** @type {Record<string, Array<{ name: string, reg: any, effect: string }>>} */
  const domainBuckets = {};

  for (const [qName, rawQVal] of Object.entries(qiyunMap)) {
    if (!qName || qName.startsWith('$') || rawQVal === null || rawQVal === undefined) continue;
    const qVal = safeVal(rawQVal);
    let eff = '';
    let statusObj = null;
    if (typeof qVal === 'string') {
      eff = qVal.trim();
      statusObj = { 使用状态: '常驻', 压制状态: '正常' };
    } else if (qVal && typeof qVal === 'object') {
      statusObj = {
        使用状态: String(safeVal(qVal.使用状态) || safeVal(qVal.状态) || '常驻').trim(),
        压制状态: String(safeVal(qVal.压制状态) || '正常').trim(),
      };
      eff = String(safeVal(qVal.效果) ?? safeVal(qVal.描述) ?? '').trim();
    } else {
      continue;
    }
    if (isQiyunItemSuppressed(statusObj)) continue;

    const reg = lookupFortuneUiEntry(qName);
    const effectiveDesc = eff || String(reg?.subtitle || '').trim();

    if (!isCharFortuneCompatibleWithTargetExt(qName, effectiveDesc, targetCtx)) {
      continue;
    }

    // Evaluate Star-Orbit master gate BEFORE Dynamic Supersede filtering (never suppressed by external plugins)
    if (
      qName === '好感度显示' ||
      qName === '真·好感度显示' ||
      qName === '情绪感知' ||
      qName === '善恶感知'
    ) {
      hasStarOrbit = true;
    }

    if (supersededSet.has(qName)) {
      continue;
    }

    const domains = resolveFortuneVisionDomains(qName, effectiveDesc);

    for (const dom of domains) {
      if (!domainBuckets[dom]) domainBuckets[dom] = [];
      if (!domainBuckets[dom].some((d) => d.name === qName)) {
        domainBuckets[dom].push({ name: qName, reg, effect: effectiveDesc });
      }
    }
  }

  const quadCopy = resolveQuadrantCopy(heroGender, targetCtx.targetGender, {
    targetRace: targetCtx.targetRace,
    isSpiritPet: targetCtx.isSpiritPet,
    targetRawObj: targetCtx.targetRawObj,
  });

  const activeDomains = CHAR_VISION_DOMAIN_ORDER.filter(
    (dom) => Array.isArray(domainBuckets[dom]) && domainBuckets[dom].length > 0
  ).map((dom) => {
    let label = CHAR_VISION_DOMAIN_LABELS[dom] || dom;
    if (dom === 'acupoint') label = '灵眸锁穴';
    else if (dom === 'seethrough') {
      label = quadCopy.seethroughTitle.split('·')[0] || '窥破春思';
    } else if (dom === 'domination') {
      label = '灵印支配';
    } else if (dom === 'resonance') {
      label =
        quadCopy.quadrant === 'pet_neutral'
          ? '灵脉契约'
          : quadCopy.quadrant === 'male_to_male'
            ? '气机交感'
            : quadCopy.quadrant === 'female_to_male'
              ? '乾坤牵引'
              : quadCopy.quadrant === 'female_to_female'
                ? '同心共鸣'
                : '阴阳共鸣';
    }
    return {
      id: dom,
      label,
      drivers: domainBuckets[dom],
    };
  });

  return {
    hasStarOrbit,
    activeDomains,
    driverMap: domainBuckets,
  };
}

function renderDriverLine(drivers, esc) {
  const shown = drivers
    .slice(0, 3)
    .map((d) => `「${esc(d.name)}」`)
    .join(' · ');
  const more = drivers.length > 3 ? ` 等 ${drivers.length} 项` : '';
  return `<div class="nyp-vision-driver">由${shown}${more}驱动</div>`;
}

function renderDcWinRateRing(effectiveDc, targetDc) {
  if (!Number.isFinite(targetDc) || targetDc <= 0 || !Number.isFinite(effectiveDc)) return '';
  const safePlayerDc = Math.max(0, effectiveDc);
  const ratio = Math.min(100, Math.max(0, Math.round((safePlayerDc / (safePlayerDc + targetDc)) * 100)));
  const ringColor = ratio >= 50 ? '#5AD2BA' : ratio >= 30 ? '#E2C285' : '#E88378';
  const riskCls = ratio >= 50 ? 'is-favored' : ratio >= 30 ? 'is-even' : 'is-risky';
  return `<div class="nyp-dc-ring ${riskCls}" title="有效检定 DC ${safePlayerDc} vs 目标 DC ${targetDc} · 压制胜算 ${ratio}%">
    <svg class="nyp-dc-ring-svg" viewBox="0 0 56 56" aria-hidden="true">
      <circle cx="28" cy="28" r="23.5" fill="rgba(9,18,16,0.68)" stroke="rgba(255,255,255,0.09)" stroke-width="3.6"/>
      <circle cx="28" cy="28" r="23.5" fill="none" stroke="${ringColor}" stroke-opacity="0.22" stroke-width="7.0" stroke-linecap="round" pathLength="100" stroke-dasharray="${ratio} 100" transform="rotate(-90 28 28)"/>
      <circle cx="28" cy="28" r="23.5" fill="none" stroke="${ringColor}" stroke-width="3.8" stroke-linecap="round" pathLength="100" stroke-dasharray="${ratio} 100" transform="rotate(-90 28 28)"/>
    </svg>
    <div class="nyp-dc-ring-txt">
      <strong class="nyp-dc-ring-pct" style="color:${ringColor};">${ratio}%</strong>
      <span class="nyp-dc-ring-sub">DC:${targetDc}</span>
    </div>
  </div>`;
}

function extractMetricPills(text, skipDcPill, esc) {
  const raw = String(text || '');
  const pills = [];
  const dcMatch = raw.match(/DC\s*[:：]?\s*(\d+)/i);
  if (dcMatch && !skipDcPill) {
    pills.push(`<span class="nyp-mpill is-gold">DC:${esc(dcMatch[1])}</span>`);
  }
  const multMatch = raw.match(/([×x]\d+(?:\.\d+)?)/i);
  if (multMatch) {
    pills.push(`<span class="nyp-mpill is-jade">${esc(multMatch[1])}</span>`);
  }
  const pctMatches = raw.match(/([+−-]\d+(?:\.\d+)?%)/g) || [];
  for (const pm of pctMatches.slice(0, 2)) {
    const tone = pm.startsWith('-') || pm.startsWith('−') ? 'is-coral' : 'is-violet';
    pills.push(`<span class="nyp-mpill ${tone}">${esc(pm)}</span>`);
  }
  return pills.length > 0 ? `<div class="nyp-metric-pills">${pills.join('')}</div>` : '';
}

/**
 * Formats a structured tag row (`部位｜描述（DC:xx）`) into verbatim v0.28 `.nyp-tag` / `.nyp-ins-tag`.
 */
function renderNypStructuredTag(rawLine, cardCls, titleCls, effectiveDc, fallbackRealmDc, esc) {
  const line = String(rawLine || '').trim();
  const segs = line.split(/[｜|]/).map((s) => s.trim()).filter(Boolean);
  const head = segs[0] || '天机节点';
  const restRaw = segs.slice(1).join(' · ') || '';

  const dcMatch = line.match(/DC\s*[:：]?\s*(\d+)/i);
  const parsedDc = dcMatch ? Number(dcMatch[1]) : fallbackRealmDc || 0;
  const ringHtml =
    parsedDc > 0 && Number.isFinite(effectiveDc)
      ? renderDcWinRateRing(effectiveDc, parsedDc)
      : '';
  const pillsHtml = extractMetricPills(line, Boolean(ringHtml), esc);

  return `<div class="${cardCls}">
    <div class="nyp-tag-top">
      <span class="${titleCls}">${esc(head)}</span>
    </div>
    ${
      ringHtml || pillsHtml || restRaw
        ? `<div class="nyp-card-lower">
            ${ringHtml}
            <div class="nyp-card-lower-txt">
              ${pillsHtml}
              ${restRaw ? `<div class="nyp-tag-body">${highlightMetricsSafe(restRaw, esc)}</div>` : ''}
            </div>
          </div>`
        : ''
    }
  </div>`;
}

/**
 * Compact grouping helper when >=2 dedicated fortunes hit the same domain:
 * first 2 sub-widgets show inline in `.nyp-sub-seg-list`, excess items fold cleanly inside `<details class="nyp-sub-fold">`.
 */
function renderGroupedSubWidgets(blocks, foldSummaryLabel, esc) {
  if (!blocks || blocks.length === 0) return '';
  if (blocks.length <= 2) {
    return `<div class="nyp-sub-seg-list">${blocks.join('')}</div>`;
  }
  const headTwo = blocks.slice(0, 2).join('');
  const tailRest = blocks.slice(2).join('');
  return `<div class="nyp-sub-seg-list">
    ${headTwo}
    <details class="nyp-sub-fold">
      <summary class="nyp-sub-fold-sum">
        <span>▸ 其余同域器物子盘（+${blocks.length - 2} 项 · ${esc(foldSummaryLabel)}）</span>
        <span class="nyp-qy-chev">▾</span>
      </summary>
      <div class="nyp-sub-fold-body">${tailRest}</div>
    </details>
  </div>`;
}

/**
 * Domain 1 (`acupoint`) -> v0.28 `.nyp-tags` + Template C1 sub-instrument (`重瞳者` / `透视神眼` / `阴阳眼` / `弱点识破` 等)
 */
function renderDomainAcupoint(drivers, charItem, sidecar, heroBonuses, allowErotic, esc) {
  const rawPoints = toCleanArray(sidecar?.弱点识破).filter((pt) =>
    allowErotic ? true : !/(?:淫|乳|臀|蜜穴|子宫|小腹敏感|春潮|双修|情欲)/.test(pt)
  );
  const targetRealmDc = parseRealDcNumber(charItem?.realm) || 0;

  const realMana = parseRealBoundedPct(charItem?.rawObj?.灵力);
  const realHp = parseRealBoundedPct(charItem?.rawObj?.生命);
  const realDaoxin = parseRealBoundedPct(charItem?.rawObj?.道心);
  const leadOcular =
    drivers.find((d) => /混沌魔眼|重瞳|阴阳眼|透视神眼|魔眼/.test(d.name)) || drivers[0];

  const ocularGaugeHtml = leadOcular
    ? `<div class="nyp-sub-inst" data-template="c1_ocular_acupoint" data-widget="ocular_lock" data-fortune="${esc(leadOcular.name)}">
        <div class="nyp-sub-inst-head">
          <span>◈ ${esc(leadOcular.name)} · 灵脉命门锁定仪</span>
          <span class="nyp-sub-inst-read">${
            targetRealmDc > 0
              ? `目标 DC:${targetRealmDc} · 气机锁定`
              : `灵眸破妄激活`
          }</span>
        </div>
        <div class="nyp-sub-metrics">
          <div class="nyp-sub-metric">
            <span class="nyp-sub-metric-k">气血命门</span>
            <span class="nyp-sub-metric-v">${realHp !== null ? `${realHp}%` : '稳固'}</span>
          </div>
          <div class="nyp-sub-metric">
            <span class="nyp-sub-metric-k">护体灵力</span>
            <span class="nyp-sub-metric-v">${realMana !== null ? `${realMana}%` : '内敛'}</span>
          </div>
          <div class="nyp-sub-metric">
            <span class="nyp-sub-metric-k">神魂防线</span>
            <span class="nyp-sub-metric-v">${realDaoxin !== null ? `${realDaoxin}%` : '澄明'}</span>
          </div>
        </div>
      </div>`
    : '';

  const subBadges = drivers
    .filter((d) => d.reg && d.reg.subtitle)
    .map((d) => {
      const safeSub = !allowErotic
        ? String(d.reg.subtitle).replace(/贴身灵韵|敏感命门/g, '经络罩门')
        : d.reg.subtitle;
      return `<div class="nyp-sub-seg" data-template="c1_ocular_acupoint" data-fortune="${esc(d.name)}">
        <div class="nyp-sub-seg-head">
          <span class="nyp-sub-emblem" aria-hidden="true">${esc(d.reg.emblem || '瞳')}</span>
          <span class="nyp-sub-name">${esc(d.name)}</span>
          <span class="nyp-sub-meta">${esc(safeSub)}</span>
        </div>
      </div>`;
    });

  const defaultPoint = allowErotic
    ? `护体气机罩门｜周身灵力流转节点（${charItem?.realm || '未知境界'}），近身试探或交锋时可寻隙破防`
    : `周身经络罩门｜护体灵力运转枢纽（${charItem?.realm || '未知境界'}），正面交锋时可锁定招式破绽`;

  const displayPoints = rawPoints.length > 0 ? rawPoints.slice(0, 4) : [defaultPoint];

  return `${ocularGaugeHtml}${renderGroupedSubWidgets(subBadges, '锁穴瞳术', esc)}
  <div class="nyp-tags">
    ${displayPoints
      .map((pt, idx) =>
        renderNypStructuredTag(
          pt,
          'nyp-tag',
          'nyp-tag-k',
          heroBonuses?.effectiveDc ?? 0,
          idx === 0 ? targetRealmDc : 0,
          esc
        )
      )
      .join('')}
  </div>`;
}

/**
 * Domain 2 (`seethrough`) -> v0.28 `.nyp-mod-box.nyp-mod-gold` + `.nyp-tip`
 */
function renderDomainSeethrough(drivers, charItem, sidecar, heroBonuses, quadCopy, hasObsessionDomain, allowErotic, esc) {
  const rawSee = String(sidecar?.弱点看破 || '').trim();
  const safeSee =
    !allowErotic && /(?:春思|情欲|双修|淫|羞耻|雌伏)/.test(rawSee)
      ? ''
      : rawSee;
  const rawAdvice = String(sidecar?.破防建议 || '').trim();
  const safeAdvice =
    !allowErotic && /(?:春思|情欲|双修|淫|调教|抚弄)/.test(rawAdvice)
      ? ''
      : rawAdvice;
  const rawHeart = String(charItem?.rawObj?.心声 || '').trim();
  const naturePlain = String(charItem?.rawObj?.性格 || '沉静内敛').trim();

  const heartHtml =
    !hasObsessionDomain && rawHeart && rawHeart !== '无' && rawHeart !== '未知'
      ? `<div class="nyp-heart-voice">♡ ${charItem?.isSpiritPet ? '灵宠心声' : '潜藏心声'}：${highlightMetricsSafe(rawHeart, esc)}</div>`
      : '';

  const seeFallback = `表象仪态之下，性情脉络呈「${naturePlain}」之象，言辞试探可进一步洞穿心防破绽。`;
  const adviceFallback = `结合「${charItem?.name || '目标'}」当前境界（${charItem?.realm || '未知'}）与性情顺势切入，逐步瓦解心防定力。`;
  const finalAdvice = safeAdvice || adviceFallback;
  const adviceDcMatch = finalAdvice.match(/DC\s*[:：]?\s*(\d+)/i);
  const adviceDc = adviceDcMatch ? Number(adviceDcMatch[1]) : parseRealDcNumber(charItem?.realm) || 0;
  const ringHtml =
    adviceDc > 0 && Number.isFinite(heroBonuses?.effectiveDc)
      ? renderDcWinRateRing(heroBonuses.effectiveDc, adviceDc)
      : '';
  const pillsHtml = extractMetricPills(finalAdvice, Boolean(ringHtml), esc);

  return `<div class="nyp-mod-box nyp-mod-gold" data-template="c2_mind_canopy">
    <div class="nyp-mod-kicker"><span>◈ ${esc(quadCopy.seethroughTitle)}</span></div>
    ${heartHtml}
    <div>${highlightMetricsSafe(safeSee || seeFallback, esc)}</div>
  </div>
  <div class="nyp-tip">
    <div class="nyp-tip-head"><span class="nyp-tip-title">✦ ${esc(quadCopy.adviceTitle)}</span></div>
    <div class="nyp-card-lower">
      ${ringHtml}
      <div class="nyp-card-lower-txt">
        ${pillsHtml}
        <div class="nyp-tip-body">${highlightMetricsSafe(finalAdvice, esc)}</div>
      </div>
    </div>
  </div>`;
}

/**
 * Domain 3 (`obsession`) -> v0.28 `.nyp-mod-box.nyp-mod-gold` + C2 Mirror Contrast (`真·好感度显示` / `读心术` / `思想广播` / `心魔实体化` 等)
 */
function renderDomainObsession(drivers, charItem, sidecar, allowErotic, esc) {
  const rawObs = String(sidecar?.隐藏执念 || '').trim();
  const safeObs =
    !allowErotic && /(?:春思|情欲|双修|淫|肉体|精液)/.test(rawObs) ? '' : rawObs;
  const rawHeart = String(charItem?.rawObj?.心声 || '').trim();
  const surfaceState = String(sidecar?.状态简评 || charItem?.rawObj?.状态 || '神色如常').trim();

  const hasBroadcast = drivers.some((d) => d.name === '思想广播');
  const hasDemon = drivers.some((d) => d.name === '心魔实体化' || d.name === '恐惧具现');
  const kicker = hasBroadcast
    ? '✦ 天幕心音公放 · 私密杂念无所遁形'
    : hasDemon
      ? '✦ 心魔劫影具现 · 潜藏畏惧映射识海'
      : '✦ 真视心渊 · 表里执念反差盘';

  const heartHtml =
    rawHeart && rawHeart !== '无' && rawHeart !== '未知'
      ? `<div class="nyp-heart-voice">♡ ${charItem?.isSpiritPet ? '灵宠心声' : '心湖独白'}：${highlightMetricsSafe(rawHeart, esc)}</div>`
      : '';

  const mindDrivers = drivers.filter((d) => /读心|心音|好感度|混沌魔眼|催眠|广播|心魔|恐惧/.test(d.name));
  const mindInstrumentHtml =
    mindDrivers.length > 0
      ? `<div class="nyp-sub-inst" data-template="c2_mind_canopy" data-widget="mind_echo">
          <div class="nyp-sub-inst-head">
            <span>◈ 识海心音同频镜 · ${esc(mindDrivers[0].name)}</span>
            <span class="nyp-sub-inst-read">${
              parseRealBoundedPct(charItem?.rawObj?.道心) !== null
                ? `识海防线 ${parseRealBoundedPct(charItem?.rawObj?.道心)}%`
                : '心波监听中'
            }</span>
          </div>
          <div class="nyp-sub-prose">${esc(mindDrivers.map((d) => `「${d.name}」${d.reg?.subtitle ? `·${d.reg.subtitle}` : ''}`).slice(0, 2).join('；'))}</div>
        </div>`
      : '';

  return `${mindInstrumentHtml}<div class="nyp-mod-box nyp-mod-gold" data-template="c2_mind_canopy">
    <div class="nyp-mod-kicker"><span>${esc(kicker)}</span></div>
    <div class="nyp-sub-mirror">
      <div class="nyp-sub-mirror-row">
        <span class="nyp-sub-mirror-lbl">外显仪态</span>
        <span class="nyp-sub-mirror-val">${esc(surfaceState)}</span>
      </div>
      <div class="nyp-sub-mirror-row is-abyss">
        <span class="nyp-sub-mirror-lbl">识海执念</span>
        <span class="nyp-sub-mirror-val">${highlightMetricsSafe(
          safeObs || rawHeart || '识海波澜暗涌，待目光深锁时捕捞心渊隐秘执念。',
          esc
        )}</span>
      </div>
    </div>
    ${heartHtml}
  </div>`;
}

/**
 * Domain 4 (`appraisal`) -> C3 Origin Scale + v0.28 `.nyp-ins-tag` (`源天师` / `灵魂称重` / `鉴女无数` / `欲望数据库` 等)
 */
function renderDomainAppraisal(drivers, charItem, sidecar, heroBonuses, quadCopy, allowErotic, esc) {
  const rawRoots = toCleanArray(sidecar?.灵根鉴识).filter((rt) =>
    allowErotic ? true : !/(?:炉鼎|名器|处子|元阴|淫|媚骨|双修)/.test(rt)
  );
  const realSpiritPower = parseRealBoundedPct(charItem?.rawObj?.灵力);
  const realDaoxin = parseRealBoundedPct(charItem?.rawObj?.道心);
  const shentong = String(charItem?.rawObj?.神通 || '').trim();

  const scaleHtml = `<div class="nyp-sub-inst" data-template="c3_origin_scale">
    <div class="nyp-sub-inst-head">
      <span>◈ ${esc(quadCopy.appraisalHead)}</span>
      <span class="nyp-sub-inst-read">${esc(drivers[0]?.name || '望气品鉴')}</span>
    </div>
    <div class="nyp-sub-metrics">
      <div class="nyp-sub-metric">
        <span class="nyp-sub-metric-k">骨相境界</span>
        <span class="nyp-sub-metric-v">${esc(charItem?.realm || '未知')}</span>
      </div>
      <div class="nyp-sub-metric">
        <span class="nyp-sub-metric-k">灵力充盈</span>
        <span class="nyp-sub-metric-v">${realSpiritPower !== null ? `${realSpiritPower}%` : '内敛'}</span>
      </div>
      <div class="nyp-sub-metric">
        <span class="nyp-sub-metric-k">道心澄明</span>
        <span class="nyp-sub-metric-v">${realDaoxin !== null ? `${realDaoxin}%` : '未测'}</span>
      </div>
    </div>
  </div>`;

  const fallbackRoot = shentong
    ? `${quadCopy.appraisalHead}｜本命神通禀赋：${shentong}`
    : `${quadCopy.appraisalHead}｜气海华盖凝实（${charItem?.realm || '未知'}），深探可析出根骨与随身秘宝`;

  const normalized = (rawRoots.length > 0 ? rawRoots.slice(0, 4) : [fallbackRoot]).map((rt) =>
    /[｜|]/.test(rt) ? rt : `${quadCopy.appraisalHead}｜${rt}`
  );

  return `${scaleHtml}
  <div class="nyp-tags">
    ${normalized
      .map((rt) =>
        renderNypStructuredTag(rt, 'nyp-ins-tag', 'nyp-ins-k', heroBonuses?.effectiveDc ?? 0, 0, esc)
      )
      .join('')}
  </div>`;
}

/**
 * Domain 5 (`spoiler`) -> C4 Fate Trajectory + v0.28 `.nyp-ins-tag` (`真·人生剧本` / `真·强行剧透` / `天命反派` / `未来直播` 等)
 */
function renderDomainSpoiler(drivers, charItem, sidecar, heroBonuses, allowErotic, esc) {
  const spoilerItems = toCleanArray(sidecar?.剧本剧透).filter((sp) =>
    allowErotic ? true : !/(?:失身|春药|合欢|淫|雌堕|炉鼎)/.test(sp)
  );
  const isPlunder = drivers.some((d) => /反派|掠夺|窃贼/.test(d.name));

  const headBanner = `<div class="nyp-sub-inst" data-template="c4_fate_spoiler">
    <div class="nyp-sub-inst-head">
      <span>${isPlunder ? '◈ 天命截胡罗盘 · 气运节点锁定' : '◈ 天机命轨长卷 · 近期因果剧透'}</span>
      <span class="nyp-sub-inst-read">${isPlunder ? '可截胡机缘' : '因果推演中'}</span>
    </div>
  </div>`;

  const list =
    spoilerItems.length > 0
      ? spoilerItems.slice(0, 4)
      : [`近期命轨｜「${charItem?.name || '目标'}」近期因果转折与机缘坐标正随剧情交汇逐步浮现`];

  return `${headBanner}
  <div class="nyp-tags">
    ${list
      .map((sp) =>
        renderNypStructuredTag(sp, 'nyp-ins-tag', 'nyp-ins-k', heroBonuses?.effectiveDc ?? 0, 0, esc)
      )
      .join('')}
  </div>`;
}

/**
 * Domain 6 (`domination`) -> C5 Bespoke Artifact Instruments + v0.28 `.nyp-mod-box.nyp-mod-soul`
 * Strictly gates erotic/taming sub-widgets behind `allowErotic` so Spirit Pets & Straight Male NPCs have ZERO erotic leakage!
 */
function renderDomainDomination(drivers, charItem, sidecar, heroBonuses, allowErotic, esc) {
  const driverNames = new Set(drivers.map((d) => d.name));
  const arousal = allowErotic ? parseRealBoundedPct(sidecar?.唤醒) : null;
  const realDaoxin = parseRealBoundedPct(charItem?.rawObj?.道心);
  const targetDc = parseRealDcNumber(charItem?.realm);
  const rawDom = String(sidecar?.法则支配 || '').trim();
  const safeDom =
    !allowErotic && /(?:淫|精液|高潮|雌伏|肉便器|发情|排泄|春潮|母狗|羞耻)/.test(rawDom)
      ? ''
      : rawDom;
  const rawMark = allowErotic ? String(sidecar?.印记 || '').trim() : '';

  const subWidgets = [];

  // 1) 4-Gear Resonance Dial (`肉体遥控器` / `远程遥控`) — strictly gated by `allowErotic`
  if (allowErotic && (driverNames.has('肉体遥控器') || driverNames.has('远程遥控'))) {
    const activeGearIdx =
      arousal === null ? 0 : arousal >= 80 ? 3 : arousal >= 50 ? 2 : arousal >= 20 ? 1 : 0;
    const gears = ['静默', '微澜', '酥麻', '溃防'];
    subWidgets.push(`<div class="nyp-sub-inst" data-template="c5_artifact_edict" data-widget="remote_dial">
      <div class="nyp-sub-inst-head">
        <span>◈ 玄玉灵枢四档共振盘</span>
        <span class="nyp-sub-inst-read">${arousal !== null ? `情潮 ${arousal}%` : '待机感应'}</span>
      </div>
      <div class="nyp-remote-gears" role="group" aria-label="灵枢共振四档">
        ${gears
          .map(
            (gLbl, idx) => `<div class="nyp-gear-step${idx === activeGearIdx ? ' is-current' : idx < activeGearIdx ? ' is-passed' : ''}">
              <span class="nyp-gear-num">0${idx + 1}</span>
              <span class="nyp-gear-name">${gLbl}</span>
            </div>`
          )
          .join('')}
      </div>
    </div>`);
  }

  // 2) 5D Bodily Permission Matrix (`身体权限`) — strictly gated by `allowErotic`
  if (allowErotic && driverNames.has('身体权限')) {
    const dcAdvantage =
      targetDc !== null
        ? (heroBonuses?.effectiveDc ?? 0) - targetDc
        : heroBonuses?.ignoreSuppression
          ? 30
          : 0;
    const resistance = realDaoxin !== null ? realDaoxin : 60;
    const unlockedCount = Math.max(
      1,
      Math.min(5, Math.round((100 - resistance) / 22) + (dcAdvantage >= 15 ? 2 : dcAdvantage >= 0 ? 1 : 0))
    );
    const dims = ['视觉', '听觉', '言语', '痛觉', '行止'];
    subWidgets.push(`<div class="nyp-sub-inst" data-template="c5_artifact_edict" data-widget="body_permission">
      <div class="nyp-sub-inst-head">
        <span>◈ 五维躯体底层权限矩阵</span>
        <span class="nyp-sub-inst-read">${
          realDaoxin !== null
            ? `道心 ${realDaoxin}%`
            : `ΔDC ${dcAdvantage >= 0 ? `+${dcAdvantage}` : dcAdvantage}`
        }</span>
      </div>
      <div class="nyp-perm-matrix">
        ${dims
          .map((dName, idx) => {
            const unlocked = idx < unlockedCount;
            return `<div class="nyp-perm-cell${unlocked ? ' is-unlocked' : ''}">
              <span class="nyp-perm-axis">${dName}</span>
              <span class="nyp-perm-state">${unlocked ? '已接管' : '待破防'}</span>
            </div>`;
          })
          .join('')}
      </div>
    </div>`);
  }

  // 3) Hypnotic Cognitive Lens (`催眠怀表` / `催眠手机` / `常识改写` / `催眠常识` / `催眠眼` / `催眠魔眼`) — gated by `allowErotic`
  const hypnoDriver = drivers.find((d) =>
    /催眠怀表|催眠手机|常识改写|催眠常识|催眠眼|催眠魔眼|催眠魔瞳|催眠/.test(d.name)
  );
  if (allowErotic && hypnoDriver) {
    const isWatch = /怀表|钟/.test(hypnoDriver.name);
    const daoxinVal = realDaoxin !== null ? realDaoxin : 60;
    const hypnoDepth = Math.max(10, Math.min(100, Math.round(100 - daoxinVal * 0.65 + (arousal ?? 0) * 0.35)));
    subWidgets.push(`<div class="nyp-sub-inst nyp-sub-hypno" data-template="c5_artifact_edict" data-widget="${isWatch ? 'hypno_watch' : 'hypno_lens'}" data-fortune="${esc(hypnoDriver.name)}">
      <div class="nyp-sub-inst-head">
        <span>◈ ${isWatch ? '玄金钟摆催眠怀表 · 认知覆写盘' : '幻光认知覆写镜面'}</span>
        <span class="nyp-sub-inst-read">${rawMark ? esc(rawMark) : `暗示渗透 ${hypnoDepth}%`}</span>
      </div>
      <div class="nyp-sub-prose">${highlightMetricsSafe(
        safeDom ||
          (isWatch
            ? `钟摆律动已锁定「${charItem?.name || '目标'}」识海（道心防线 ${daoxinVal}%），随剧情推进映射催眠暗示深度与认知改写边界。`
            : '认知覆写灵屏已锁定目标识海，随剧情交锋实时映照被改写后的认知边界。'),
        esc
      )}</div>
    </div>`);
  }

  // 4) Time-Freeze Stasis Dial (`时间停止` / `真·时间停止`)
  const timeFreezeDriver = drivers.find((d) => /时间停止|时停/.test(d.name));
  if (timeFreezeDriver) {
    const heroEffDc = heroBonuses?.effectiveDc ?? 0;
    const tDc = targetDc || 0;
    const freezePct =
      heroBonuses?.ignoreSuppression || /^真[·・]/.test(timeFreezeDriver.name)
        ? 100
        : tDc > 0
          ? Math.max(15, Math.min(99, Math.round((heroEffDc / Math.max(1, heroEffDc + tDc)) * 115)))
          : 85;
    const stasisStage = freezePct >= 95 ? 3 : freezePct >= 70 ? 2 : freezePct >= 45 ? 1 : 0;
    const stasisLabels = ['微滞', '凝流', '停宙', '绝对静止'];
    subWidgets.push(`<div class="nyp-sub-inst" data-template="c5_artifact_edict" data-widget="time_freeze" data-fortune="${esc(timeFreezeDriver.name)}">
      <div class="nyp-sub-inst-head">
        <span>◈ 时空凝滞刻度盘 · ${esc(timeFreezeDriver.name)}</span>
        <span class="nyp-sub-inst-read">压制率 ${freezePct}%${tDc > 0 ? ` · 对 DC:${tDc}` : ''}</span>
      </div>
      <div class="nyp-remote-gears" role="group" aria-label="时空凝滞四阶">
        ${stasisLabels
          .map(
            (lbl, idx) => `<div class="nyp-gear-step${idx === stasisStage ? ' is-lit is-current' : idx < stasisStage ? ' is-passed' : ''}">
              <span class="nyp-gear-num">0${idx + 1}</span>
              <span class="nyp-gear-name">${lbl}</span>
            </div>`
          )
          .join('')}
      </div>
    </div>`);
  }

  // 5) Heaven Edict Law Dial (`真·强制尬舞` / `真·强制拔网线` / `真·强制下线` / `真·强制和解` / `真·强制休假`)
  const edictLawDriver = drivers.find((d) => /^真·强制(?:尬舞|拔网线|下线|和解|休假)$/.test(d.name));
  if (edictLawDriver) {
    const heroEffDc = heroBonuses?.normalEffectiveDc ?? heroBonuses?.effectiveDc ?? 0;
    const tDc = targetDc || 0;
    const daoxinVal = realDaoxin !== null ? realDaoxin : 60;
    const deltaDc = heroEffDc - tDc;
    const decreeState =
      heroBonuses?.ignoreSuppression || /^真[·・]/.test(edictLawDriver.name) || deltaDc >= 20
        ? '法旨必行'
        : deltaDc >= 0
          ? '优势抗衡'
          : '道心角力';
    subWidgets.push(`<div class="nyp-sub-inst nyp-sub-edict" data-template="c5_artifact_edict" data-widget="heaven_edict" data-fortune="${esc(edictLawDriver.name)}">
      <div class="nyp-sub-inst-head">
        <span>◈ 天宪敕令律盘 · ${esc(edictLawDriver.name)}</span>
        <span class="nyp-sub-inst-read">${decreeState} · 道心 ${daoxinVal}%</span>
      </div>
      <div class="nyp-sub-prose">${highlightMetricsSafe(
        safeDom ||
          `常态有效 DC:${heroEffDc}${tDc > 0 ? ` 对决目标 DC:${tDc}` : ''} · 敕令权柄引动法则干预，斗法催动归入主动气运槽（+15封顶）并遵循大境界鸿沟。`,
        esc
      )}</div>
    </div>`);
  }

  // 6) Remaining Edict / Artifact Drivers
  const handledNames = new Set([
    '肉体遥控器',
    '远程遥控',
    '身体权限',
    hypnoDriver?.name || '',
    timeFreezeDriver?.name || '',
    edictLawDriver?.name || '',
  ]);
  const edictDrivers = drivers.filter((d) => !handledNames.has(d.name));
  for (const ed of edictDrivers) {
    subWidgets.push(`<div class="nyp-sub-seg nyp-sub-edict" data-template="c5_artifact_edict" data-fortune="${esc(ed.name)}">
      <div class="nyp-sub-seg-head">
        <span class="nyp-sub-seal" aria-hidden="true">${esc(ed.reg?.emblem || '敕')}</span>
        <span class="nyp-sub-name">${esc(ed.name)}</span>
        <span class="nyp-sub-meta">${esc(ed.reg?.subtitle || '法则敕令生效中')}</span>
      </div>
    </div>`);
  }

  const domFallback =
    drivers[0]?.effect ||
    `权柄道印已笼罩「${charItem?.name || '目标'}」（道心防线 ${realDaoxin ?? 50}%），检定通过后即刻显现法则支配实效。`;

  return `${renderGroupedSubWidgets(subWidgets, '敕令枢机', esc)}
  <div class="nyp-mod-box nyp-mod-soul">
    <div class="nyp-mod-kicker is-violet"><span>✦ 神魂敕令 · 道心防线与支配阈值</span></div>
    <div>${highlightMetricsSafe(safeDom || domFallback, esc)}</div>
  </div>`;
}

/**
 * Domain 7 (`resonance`) -> C6 Yin-Yang Resonance + v0.28 `.nyp-mod-box.nyp-mod-pink`
 */
function renderDomainResonance(drivers, charItem, sidecar, quadCopy, allowErotic, esc) {
  const resonanceItems = toCleanArray(sidecar?.天机洞察).filter((line) =>
    allowErotic ? true : !/(?:淫|精液|炉鼎|名器|春潮|双修|高潮)/.test(line)
  );
  const markText = allowErotic ? String(sidecar?.印记 || '').trim() : '';
  const arousal = allowErotic ? parseRealBoundedPct(sidecar?.唤醒) : null;
  const intimacy =
    parseRealBoundedPct(charItem?.rawObj?.亲密) ??
    parseRealBoundedPct(charItem?.rawObj?.亲密度) ??
    parseRealBoundedPct(charItem?.rawObj?.好感);
  const daoxin = parseRealBoundedPct(charItem?.rawObj?.道心) ?? 50;

  const metaParts = [];
  if (intimacy !== null) metaParts.push(`羁绊契合 ${intimacy}%`);
  if (allowErotic && arousal !== null) metaParts.push(`情潮共鸣 ${arousal}%`);
  if (allowErotic && markText) metaParts.push(`灵纹 ${markText}`);

  const fallbackDual =
    quadCopy.quadrant === 'pet_neutral'
      ? `神识灵息与「${charItem?.name || '灵兽'}」血脉契约相连（亲和共鸣就绪）`
      : quadCopy.quadrant === 'male_to_male'
        ? `周身气机与「${charItem?.name || '对方'}」护体灵压隐隐对峙交感（道心防线 ${daoxin}/100）`
        : quadCopy.quadrant === 'female_to_male'
          ? `坤泽灵韵与「${charItem?.name || '对方'}」乾阳气血产生强烈牵引共鸣（道心防线 ${daoxin}/100 · 采补反哺就绪）`
          : `体魄气机与「${charItem?.name || '对方'}」产生阴阳交感共鸣（道心防线 ${daoxin}/100 · 双修反哺就绪）`;

  const kickerTitle =
    quadCopy.quadrant === 'male_to_male'
      ? `气机交感 · ${quadCopy.resonanceHead}`
      : `阴阳心印 · ${quadCopy.resonanceHead}`;

  return `<div class="nyp-mod-box nyp-mod-pink" data-template="c6_yinyang_resonance">
    <div class="nyp-mod-kicker is-coral"><span>✦ ${esc(kickerTitle)}</span></div>
    ${
      metaParts.length > 0
        ? `<div class="nyp-sub-inline-meta">${metaParts.map((m) => `<span>${esc(m)}</span>`).join('<span class="nyp-l2-head-sep">·</span>')}</div>`
        : ''
    }
    <div>${highlightMetricsSafe(
      resonanceItems.length > 0 ? resonanceItems.slice(0, 3).join('；') : fallbackDual,
      esc
    )}</div>
  </div>`;
}

function renderWidgetBadgeMarkup(badgeVal, esc) {
  if (badgeVal === null || badgeVal === undefined || badgeVal === false || badgeVal === '') return '';
  if (badgeVal === true) {
    return '<span class="nyp-l2-badge-dot" aria-hidden="true"></span>';
  }
  const str = String(badgeVal).trim();
  if (!str || str === '0') return '';
  return `<span class="nyp-l2-badge-count">${esc(str.slice(0, 6))}</span>`;
}

/**
 * Renders the complete dynamic horizontal micro-tab vision cabin for Char L2 using verbatim v0.28 `.nyp-vision-*` DOM:
 *  - 0 active compatible domains & 0 extraCharWidgets -> `""` (zero empty boxes, zero fake spoilers)
 *  - 1 total entry  -> `.nyp-vision-stage.is-solo` (hides redundant 1-tab bar)
 *  - >=2 total entries -> `.nyp-vision-tabs` + `.nyp-vision-stage` (all `.nyp-vision-panel` pre-rendered for 0ms switching)
 */
export function renderCharDynamicVisionSection(params, escapeFn = defaultEsc) {
  const esc = typeof escapeFn === 'function' ? escapeFn : defaultEsc;
  const {
    qiyunMap,
    heroGender,
    heroBonuses,
    charItem,
    sidecar,
    activeDomainId,
    extraCharWidgets = [],
    supersededCharFortunes,
  } = params || {};

  const resolved = resolveTargetActiveCharFortunes(qiyunMap, heroGender, charItem, {
    supersededCharFortunes,
  });
  const domains = resolved.activeDomains;
  const widgetItems = Array.isArray(extraCharWidgets)
    ? extraCharWidgets
        .filter((w) => w && w.id)
        .map((w) => ({
          id: `widget:${w.id}`,
          widgetId: String(w.id),
          label: `${w.icon ? `${w.icon} ` : ''}${w.title || w.id}`,
          badge: w.badge,
          isWidget: true,
        }))
    : [];

  const allEntries = [
    ...domains.map((d) => ({ ...d, isWidget: false })),
    ...widgetItems,
  ];

  if (allEntries.length === 0) {
    return {
      html: '',
      hasStarOrbit: resolved.hasStarOrbit,
      activeDomains: [],
      selectedDomainId: '',
    };
  }

  const normalizedActiveDomainId = normalizeExternalVisionTabId(activeDomainId);
  const selected = allEntries.find((d) => d.id === normalizedActiveDomainId) || allEntries[0];
  const allowErotic = isEroticSubSlotAllowed(heroGender, charItem);
  const hasObsessionDomain = domains.some((d) => d.id === 'obsession');

  const quadCopy = resolveQuadrantCopy(heroGender, charItem?.gender, {
    targetRace: charItem?.race,
    isSpiritPet: charItem?.isSpiritPet,
    targetRawObj: charItem?.rawObj,
  });

  const renderPanelBody = (dom) => {
    if (dom.isWidget) {
      return `<div class="nyp-char-widget-mount" data-l2-widget-mount="${esc(dom.widgetId)}" data-char-name="${esc(charItem?.name || '')}"></div>`;
    }
    switch (dom.id) {
      case 'acupoint':
        return renderDomainAcupoint(dom.drivers, charItem, sidecar, heroBonuses, allowErotic, esc);
      case 'seethrough':
        return renderDomainSeethrough(
          dom.drivers,
          charItem,
          sidecar,
          heroBonuses,
          quadCopy,
          hasObsessionDomain,
          allowErotic,
          esc
        );
      case 'obsession':
        return renderDomainObsession(dom.drivers, charItem, sidecar, allowErotic, esc);
      case 'appraisal':
        return renderDomainAppraisal(
          dom.drivers,
          charItem,
          sidecar,
          heroBonuses,
          quadCopy,
          allowErotic,
          esc
        );
      case 'spoiler':
        return renderDomainSpoiler(dom.drivers, charItem, sidecar, heroBonuses, allowErotic, esc);
      case 'domination':
        return renderDomainDomination(
          dom.drivers,
          charItem,
          sidecar,
          heroBonuses,
          allowErotic,
          esc
        );
      case 'resonance':
        return renderDomainResonance(dom.drivers, charItem, sidecar, quadCopy, allowErotic, esc);
      default:
        return renderDomainAcupoint(dom.drivers, charItem, sidecar, heroBonuses, allowErotic, esc);
    }
  };

  if (allEntries.length === 1) {
    const solo = allEntries[0];
    const html = `<div class="nyp-vision-stage is-solo" data-vision-count="1">
      <div class="nyp-vision-panel is-active" data-vision-panel="${esc(solo.id)}"${solo.isWidget ? ` data-l2-widget-panel="${esc(solo.widgetId)}"` : ''}>
        ${solo.isWidget ? '' : renderDriverLine(solo.drivers, esc)}
        ${renderPanelBody(solo)}
      </div>
    </div>`;
    return {
      html,
      hasStarOrbit: resolved.hasStarOrbit,
      activeDomains: allEntries,
      selectedDomainId: solo.id,
    };
  }

  const tabsHtml = allEntries
    .map((dom) => {
      const isAct = dom.id === selected.id;
      const badgeHtml = dom.isWidget ? renderWidgetBadgeMarkup(dom.badge, esc) : '';
      return `<button type="button" class="nyp-vision-tab${isAct ? ' is-active' : ''}" data-vision-module="${esc(dom.id)}"${dom.isWidget ? ` data-l2-widget-id="${esc(dom.widgetId)}"` : ''} role="tab" aria-selected="${isAct ? 'true' : 'false'}"><span>${esc(dom.label)}</span>${badgeHtml}</button>`;
    })
    .join('');

  const panelsHtml = allEntries
    .map((dom) => {
      const isAct = dom.id === selected.id;
      return `<div class="nyp-vision-panel${isAct ? ' is-active' : ''}" data-vision-panel="${esc(dom.id)}"${dom.isWidget ? ` data-l2-widget-panel="${esc(dom.widgetId)}"` : ''}>
        ${dom.isWidget ? '' : renderDriverLine(dom.drivers, esc)}
        ${renderPanelBody(dom)}
      </div>`;
    })
    .join('');

  const html = `<div class="nyp-vision-tabs-shell">
    <button type="button" class="nyp-vtab-step is-prev" data-vtab-step="-1" aria-label="向左滑动视界页签" title="向左滑动视界页签">‹</button>
    <div class="nyp-vision-tabs" role="tablist" aria-label="魔眼动态视界">
      ${tabsHtml}
    </div>
    <button type="button" class="nyp-vtab-step is-next" data-vtab-step="1" aria-label="向右滑动视界页签" title="向右滑动视界页签">›</button>
  </div>
  <div class="nyp-vision-stage" data-vision-count="${allEntries.length}">
    ${panelsHtml}
  </div>`;

  return {
    html,
    hasStarOrbit: resolved.hasStarOrbit,
    activeDomains: allEntries,
    selectedDomainId: selected.id,
  };
}
