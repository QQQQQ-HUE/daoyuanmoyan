/**
 * Verbatim v0.28 Dual-Pane Instruments, Qianyuan/Kunze Cabins & FLIP Interactive Controller (`nypDualPaneCore.js`).
 *
 * Extracted 1:1 from `src/utils/dualPaneUiEngine.ts` & `道渊·魔眼气运洞察面板_v0.28.json`
 * with zero chat-input writes and full `.nyp-sys-cabin` / `.nyp-sys-tabs` L2 integration.
 */

import {
  KUNZE_SELF_BODY_NAMES,
  QIANYUAN_SELF_BODY_NAMES,
} from './fortuneUiRegistry.js';
import {
  extractExternalWidgetIdFromVisionTab,
  normalizeExternalVisionTabId,
  resolveSupersededFortuneSets,
} from './l2WidgetRegistry.js';
export {
  NYP_THEME_PALETTES,
  buildHostFloatingShellCss,
  buildNypShadowCss,
  hexToRgbTriplet,
  resolveNypThemePalette,
} from './nypStyles.js';

export function escapeNypHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseBoundedPct(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return Math.max(0, Math.min(100, Math.round(raw)));
  }
  if (typeof raw === 'string') {
    const s = raw.trim();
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

export function resolveUserDualRings(heroObj) {
  const h = heroObj && typeof heroObj === 'object' ? heroObj : {};
  const pickFirst = (candidates, excludeKey = '') => {
    for (const c of candidates) {
      if (c.key === excludeKey) continue;
      const pct = parseBoundedPct(h[c.key]);
      if (pct !== null) return { key: c.key, label: c.label, pct, color: c.color };
    }
    return null;
  };
  const outer = pickFirst([
    { key: '修为', label: '修为', color: '#E2C285' },
    { key: '生命', label: '生命', color: '#5AD2BA' },
    { key: '精血', label: '精血', color: '#E88378' },
  ]);
  const inner = pickFirst(
    [
      { key: '灵力', label: '灵力', color: '#5AD2BA' },
      { key: '道心', label: '道心', color: '#B29DF2' },
      { key: '神识', label: '神识', color: '#8ED7F2' },
    ],
    outer?.key || ''
  );
  return { outer, inner };
}

export function extractSealChar(rawName, fallbackChar = '主') {
  let s = String(rawName ?? '').trim();
  if (!s) return fallbackChar;
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(/[（(\[【「][^）)\]】」]*[）)\]】」]/g, '').trim();
  }
  s = s.split(/[·•・\-—_/|\s]/)[0].trim();
  s = s.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '');
  if (!s) return fallbackChar;
  const hanzi = s.match(/[\u4e00-\u9fff]/g);
  if (hanzi && hanzi.length > 0) return hanzi[hanzi.length - 1];
  return s.charAt(0).toUpperCase() || fallbackChar;
}

export function compactRailName(rawName) {
  let s = String(rawName ?? '').trim();
  if (!s) return '无名';
  s = s.replace(/[（(\[【「][^）)\]】」]*[）)\]】」]/g, '').trim();
  s = s.split(/[·•・\-—_/|\s]/)[0].trim() || s;
  return s.length > 4 ? s.slice(0, 4) : s;
}

export function resolveFavDisplay(rawFav, opts = {}) {
  let numeric = null;
  if (typeof rawFav === 'number' && Number.isFinite(rawFav)) {
    numeric = Math.round(rawFav);
  } else if (typeof rawFav === 'string') {
    const trimmed = rawFav.trim();
    if (trimmed !== '' && /^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n)) numeric = Math.round(n);
    }
  }
  const rel = String(opts.relationText ?? '').trim();
  const hasValue = numeric !== null;
  const isNegative = hasValue && numeric < 0;
  let tierTone = 'neutral';
  if (isNegative || /敌视|死敌|敌对|厌恶|杀意|仇恨|反目/.test(rel)) tierTone = 'hostile';
  else if (opts.isDaolv || /道侣|挚爱|倾心|生死相依|双修|情定|同心|痴恋/.test(rel)) tierTone = 'gold';
  else if (hasValue) {
    if (numeric >= 85) tierTone = 'gold';
    else if (numeric >= 60) tierTone = 'emerald';
    else if (numeric >= 30) tierTone = 'jade';
    else tierTone = 'muted';
  } else if (/友善|信赖|同门|故交|熟稔/.test(rel)) tierTone = 'jade';
  else if (/陌生|疏离|路人|陌路/.test(rel)) tierTone = 'muted';

  const toneColorMap = {
    hostile: '#E88378',
    muted: '#9EB5B0',
    jade: '#5AD2BA',
    emerald: '#5AD2BA',
    gold: '#E2C285',
    neutral: '#9EB5B0',
  };
  return {
    hasValue,
    numeric,
    displayText: hasValue ? String(numeric) : '—',
    isNegative,
    tierTone,
    toneColor: toneColorMap[tierTone],
  };
}

export function resolveRailGlowDot(isInScene, rawMark) {
  const m = String(rawMark ?? '').trim();
  const hasValidMark =
    Boolean(m) &&
    !/^(?:无|暂无|未镌刻|未落印|空|none|null|n\/a)$/i.test(m) &&
    !m.includes('未镌刻');
  if (hasValidMark) return 'mark';
  if (isInScene) return 'in-scene';
  return null;
}

export function renderUserDualRingSvg(rings) {
  const size = 74;
  const cx = 37;
  const cy = 37;
  const outerR = 34.5;
  const innerR = 30.2;
  const parts = [];
  if (!rings?.outer && !rings?.inner) {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="none" stroke="rgba(226,194,133,0.42)" stroke-width="1.4" stroke-dasharray="3 2.5"/>`);
  } else {
    if (rings.outer) {
      const pct = Math.max(0, Math.min(100, Math.round(rings.outer.pct)));
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="2.3"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="none" stroke="${rings.outer.color}" stroke-opacity="0.22" stroke-width="5.0" stroke-linecap="round" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 ${cx} ${cy})"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="none" stroke="${rings.outer.color}" stroke-width="2.4" stroke-linecap="round" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 ${cx} ${cy})"/>`
      );
    }
    if (rings.inner) {
      const pct = Math.max(0, Math.min(100, Math.round(rings.inner.pct)));
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="2.0"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="none" stroke="${rings.inner.color}" stroke-opacity="0.20" stroke-width="4.2" stroke-linecap="round" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 ${cx} ${cy})"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="none" stroke="${rings.inner.color}" stroke-width="2.1" stroke-linecap="round" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 ${cx} ${cy})"/>`
      );
    }
  }
  return `<svg class="nyp-user-rings-svg" viewBox="0 0 ${size} ${size}" aria-hidden="true">${parts.join('')}</svg>`;
}

export function renderMarkPlaqueHtml(rawMark, esc = escapeNypHtml) {
  const cleaned = String(rawMark || '').trim();
  if (!cleaned) return '';
  const isUnmarked = /^(?:无|暂无|未镌刻|未落印)$/i.test(cleaned) || cleaned.includes('未镌刻');
  if (isUnmarked) {
    return `<div class="nyp-mark-plaque is-unmarked" title="${esc(cleaned)}">
      <span class="nyp-mark-stamp is-empty" aria-hidden="true">空</span>
      <span class="nyp-mark-text"><strong class="nyp-mark-title">灵印未镌</strong></span>
      <span class="nyp-mark-pills"><span class="nyp-mark-pill is-muted">未镌刻</span></span>
    </div>`;
  }
  const pills = [];
  let coreText = cleaned.replace(/[（(]([^（）()]+)[）)]/g, (_full, inner) => {
    const segs = String(inner || '').split(/[、，,;；·｜|]/).map((x) => x.trim()).filter(Boolean);
    const keep = [];
    for (const seg of segs) {
      if (/(?:抗性|DC|定力|削减|压制|[-−]\d+)/i.test(seg)) pills.push({ text: seg, tone: 'coral' });
      else if (/(?:生效|激活|常驻|稳固|共鸣|加深)/.test(seg)) pills.push({ text: seg, tone: 'gold' });
      else if (/(?:[×x]\d|\+\d+%?)/.test(seg)) pills.push({ text: seg, tone: 'jade' });
      else keep.push(seg);
    }
    return keep.length > 0 ? `（${keep.join('·')}）` : '';
  });
  if (!pills.some((p) => /DC/i.test(p.text))) {
    const dcMatch = coreText.match(/((?:抗性|定力|心防)?\s*DC\s*[+−-]\s*\d+)/i);
    if (dcMatch) {
      pills.unshift({ text: dcMatch[1].replace(/\s+/g, ' ').trim(), tone: 'coral' });
      coreText = coreText.replace(dcMatch[0], '').replace(/[·｜|：:]\s*$/, '').trim();
    }
  }
  if (!pills.some((p) => p.tone === 'gold')) pills.push({ text: '生效中', tone: 'gold' });
  const segs = coreText.replace(/\s*[·｜|]\s*$/, '').split(/[：:｜|]/).map((x) => x.trim()).filter(Boolean);
  const titlePart = segs.length > 0 ? segs[0] : cleaned;
  const bodyPart = segs.length > 1 ? segs.slice(1).join(' · ') : '';
  const pillsHtml = pills.slice(0, 3).map((p) => `<span class="nyp-mark-pill is-${p.tone}">${esc(p.text)}</span>`).join('');
  return `<div class="nyp-mark-plaque is-engraved" title="${esc(cleaned)}">
    <span class="nyp-mark-stamp" aria-hidden="true">印</span>
    <span class="nyp-mark-text"><strong class="nyp-mark-title">${esc(titlePart)}</strong>${bodyPart ? `<span class="nyp-mark-desc"> · ${esc(bodyPart)}</span>` : ''}</span>
    <span class="nyp-mark-pills">${pillsHtml}</span>
  </div>`;
}

export function renderCharStarOrbitInstrument(opts, esc = escapeNypHtml) {
  const noteClean = String(opts.noteText || '').trim();
  if (opts.suppressed) {
    const supTxt = opts.supThreshold > 29 ? `ΔDC>${opts.supThreshold}` : 'ΔDC≥30';
    return `<div class="nyp-star-orbit is-suppressed">
      <div class="nyp-orbit-sup-row"><span class="nyp-orbit-dot" style="background:#E88378;"></span><span>位格威压（${esc(supTxt)}）· 灵犀星轨暂受遮蔽</span></div>
      ${noteClean ? `<div class="nyp-orbit-quote" title="点击展开完整引文">${esc(noteClean)}</div>` : ''}
    </div>`;
  }
  if (!opts.hasEmotionHud) {
    if (!noteClean) return '';
    return `<div class="nyp-orbit-quote-only" title="点击展开完整描述">${esc(noteClean)}</div>`;
  }
  const gold = '#E2C285';
  const coral = '#E88378';
  const outerColor = opts.favInfo?.isNegative ? coral : gold;
  const outerPct = opts.favInfo?.hasValue ? Math.max(0, Math.min(100, Math.abs(opts.favDisplay || 0))) : 0;
  const hasRealLust =
    opts.lustVal !== null &&
    opts.lustVal !== undefined &&
    opts.lustVal !== '' &&
    Number.isFinite(Number(opts.lustVal));
  const innerAllowed = Boolean(opts.hasEmotionHud && opts.showArousal && !opts.isTactic && hasRealLust);
  const innerPct = innerAllowed ? Math.max(0, Math.min(100, Math.round(Number(opts.lustVal)))) : 0;
  const outerPath = 'M 21.01 78.99 A 41 41 0 1 1 78.99 78.99';
  const innerPath = 'M 28.08 71.92 A 31 31 0 1 1 71.92 71.92';
  const milestones = [[21.01, 78.99, 0], [12.12, 34.31, 25], [50.0, 9.0, 50], [87.88, 34.31, 75], [78.99, 78.99, 100]];
  const svgParts = [`<path d="${outerPath}" fill="none" stroke="rgba(226,194,133,0.16)" stroke-width="5.2" stroke-linecap="round" pathLength="100"/>`];
  if (opts.favInfo?.hasValue && outerPct > 0) {
    svgParts.push(
      `<path d="${outerPath}" fill="none" stroke="${outerColor}" stroke-opacity="0.22" stroke-width="9.0" stroke-linecap="round" pathLength="100" stroke-dasharray="${outerPct} 100"/>`,
      `<path d="${outerPath}" fill="none" stroke="${outerColor}" stroke-width="5.4" stroke-linecap="round" pathLength="100" stroke-dasharray="${outerPct} 100"/>`
    );
  }
  for (const [mx, my, threshold] of milestones) {
    const lit = opts.favInfo?.hasValue && outerPct >= threshold && (threshold > 0 || outerPct > 0);
    svgParts.push(`<circle cx="${mx}" cy="${my}" r="${lit ? 2.8 : 2.1}" fill="${lit ? outerColor : 'rgba(226,194,133,0.28)'}" stroke="#0b1614" stroke-width="0.9"/>`);
  }
  if (innerAllowed) {
    svgParts.push(
      `<path d="${innerPath}" fill="none" stroke="rgba(232,131,120,0.16)" stroke-width="4.2" stroke-linecap="round" pathLength="100"/>`,
      `<path d="${innerPath}" fill="none" stroke="${coral}" stroke-opacity="0.20" stroke-width="7.4" stroke-linecap="round" pathLength="100" stroke-dasharray="${innerPct} 100"/>`,
      `<path d="${innerPath}" fill="none" stroke="${coral}" stroke-width="4.4" stroke-linecap="round" pathLength="100" stroke-dasharray="${innerPct} 100"/>`
    );
  }
  const centerNum = opts.favInfo?.displayText || '—';
  const openCaption = opts.favInfo?.isNegative ? '敌视' : opts.isPet ? '亲密度' : opts.isDaolv ? '亲密' : '好感';
  const stageTitle = String(opts.stagePlain || '').trim() || (opts.isDaolv ? '同心共鸣' : '初识');
  const tiers = ['陌路', '熟稔', '倾心', '痴恋', '同心'];
  let activeTierIdx = 0;
  if (opts.favInfo?.isNegative) activeTierIdx = -1;
  else if (opts.favInfo?.hasValue) {
    const v = opts.favInfo.numeric;
    if (v >= 90 || /同心|挚爱|道侣|生死/.test(stageTitle)) activeTierIdx = 4;
    else if (v >= 70 || /痴恋|深爱|情定/.test(stageTitle)) activeTierIdx = 3;
    else if (v >= 45 || /倾心|爱慕|信赖/.test(stageTitle)) activeTierIdx = 2;
    else if (v >= 20 || /熟稔|友善|相熟/.test(stageTitle)) activeTierIdx = 1;
  }
  const tiersHtml = tiers.map((lbl, i) => `<span class="nyp-orbit-tier${i === activeTierIdx ? ' is-current' : i < activeTierIdx ? ' is-passed' : ''}">${lbl}</span>`).join('');
  const lustRightHtml = innerAllowed ? `<span class="nyp-orbit-lust-read">情潮 <strong>${innerPct}%</strong></span>` : '';

  return `<div class="nyp-star-orbit${opts.favInfo?.isNegative ? ' is-hostile' : ''}">
    <div class="nyp-orbit-dial" title="${esc(openCaption)} ${esc(centerNum)}${innerAllowed ? ` · 情潮 ${innerPct}%` : ''}">
      <svg class="nyp-orbit-svg" viewBox="0 0 100 100" aria-hidden="true">${svgParts.join('')}</svg>
      <div class="nyp-orbit-center"><span class="nyp-orbit-num${opts.favInfo?.isNegative ? ' is-neg' : ''}">${esc(centerNum)}</span></div>
      <span class="nyp-orbit-cap${opts.favInfo?.isNegative ? ' is-neg' : ''}">${esc(openCaption)}</span>
    </div>
    <div class="nyp-orbit-side">
      <div class="nyp-orbit-top-row"><strong class="nyp-orbit-stage-title">${esc(stageTitle)}</strong>${lustRightHtml}</div>
      ${opts.isPet ? '' : `<div class="nyp-orbit-tiers" aria-label="关系五阶里程碑">${tiersHtml}</div>`}
      ${noteClean ? `<div class="nyp-orbit-quote" title="点击展开或收起完整描述">${esc(noteClean)}</div>` : ''}
    </div>
  </div>`;
}

export function renderUserAstrolabeInstrument(opts, esc = escapeNypHtml) {
  const gold = '#E2C285';
  const jade = '#5AD2BA';
  const hd = opts.heavenlyDao || null;
  const baseDc = Number.isFinite(hd?.baseDc) ? hd.baseDc : (Number(opts.baseDc) || 0);
  const manualBonus = Number.isFinite(hd?.manualBonus) ? hd.manualBonus : 0;
  const spiritRootBonus = Number.isFinite(hd?.spiritRootBonus) ? hd.spiritRootBonus : 0;
  const normalExternalBonus = Number.isFinite(hd?.normalExternalBonus) ? hd.normalExternalBonus : 0;
  const mainArtifactBonus = Number.isFinite(hd?.mainArtifactBonus) ? hd.mainArtifactBonus : 0;
  const armorDcBonus = Number.isFinite(hd?.armorDcBonus) ? hd.armorDcBonus : 0;
  const auxExternalBonus = Number.isFinite(hd?.auxExternalBonus) ? hd.auxExternalBonus : 0;
  const equipmentDcBonus = Number.isFinite(hd?.equipmentDcBonus) ? hd.equipmentDcBonus : 0;
  const activeTrumpCount = Number.isFinite(hd?.activeTrumpCount) ? hd.activeTrumpCount : 0;
  const fortuneSlotBonus = Number.isFinite(hd?.fortuneSlotBonus)
    ? hd.fortuneSlotBonus
    : (Number(opts.fortuneSlotBonus) || 0);
  const normalEffectiveDc = Number.isFinite(hd?.normalEffectiveDc)
    ? hd.normalEffectiveDc
    : (Number(opts.normalEffectiveDc) ?? Number(opts.effectiveDc) ?? baseDc);
  const maxCapEffectiveDc = Number.isFinite(hd?.maxCapEffectiveDc)
    ? hd.maxCapEffectiveDc
    : (Number(opts.maxCapEffectiveDc) ?? (normalEffectiveDc + fortuneSlotBonus));
  const isMortal = Boolean(hd?.isMortal ?? (baseDc <= 0));
  const hasCrossRealmArtifact = Boolean(hd?.hasCrossRealmArtifact);
  const canBloodBurn = Boolean(hd?.canBloodBurn ?? hd?.burstRef?.canBurnEssence40);
  const canCrossRealmDesperate = Boolean(hd?.canCrossRealmDesperate ?? hd?.burstRef?.canDesperateCrossRealm);

  const powerNorm = Math.min(1, Math.max(0.24, (maxCapEffectiveDc + 8) / 115));
  const slotRatio = ((Math.min(20, normalExternalBonus) / 20) * 0.5 + (fortuneSlotBonus > 0 ? 0.5 : 0));
  const slotNorm = Math.min(1, Math.max(0.24, 0.24 + slotRatio * 0.72));
  const cultNorm = Math.min(1, Math.max(0.22, (Math.max(0, opts.cultivationPct || 0) + Math.max(0, opts.activeCount || 0) * 8) / 160));
  const antiNorm = opts.ignoreSuppression ? 0.96 : (opts.crossRealmDelta || 0) > 0 ? Math.min(0.88, Math.max(0.32, (opts.crossRealmDelta || 0) / 60)) : 0.28;

  const cx = 112;
  const cy = 65;
  const rMax = 33;
  const topY = +(cy - powerNorm * rMax).toFixed(1);
  const rightX = +(cx + slotNorm * rMax).toFixed(1);
  const bottomY = +(cy + cultNorm * rMax).toFixed(1);
  const leftX = +(cx - antiNorm * rMax).toFixed(1);

  const powerStr = `战力 DC:${normalEffectiveDc}`;
  const slotStr = `槽位 ${normalExternalBonus}/20${fortuneSlotBonus > 0 ? '·+15' : ''}`;
  const cultStr = `修炼+${Math.max(0, Math.round(opts.cultivationPct || 0))}%`;
  const antiLabel = opts.ignoreSuppression
    ? '视界无视'
    : (opts.crossRealmDelta || 0) > 0
      ? `视界Δ${opts.crossRealmDelta}`
      : (opts.activeCount || 0) <= 0
        ? '待启共鸣'
        : `共鸣×${opts.activeCount}`;

  const formulaParts = [
    `<span class="nyp-hd-fpart"><em>境界</em><b>${baseDc}</b></span>`,
    `<span class="nyp-hd-fop">+</span>`,
    `<span class="nyp-hd-fpart"><em>功法</em><b>${manualBonus}</b></span>`,
    `<span class="nyp-hd-fop">+</span>`,
    `<span class="nyp-hd-fpart"><em>灵根</em><b>${spiritRootBonus}</b></span>`,
    `<span class="nyp-hd-fop">+</span>`,
    `<span class="nyp-hd-fpart" title="本命主战 +${mainArtifactBonus} / 法衣护体 +${armorDcBonus} / 辅助饰品+辅物 +${auxExternalBonus}（已装备器物合计 +${equipmentDcBonus}）"><em>装备</em><b>+${equipmentDcBonus}</b></span>`,
    `<span class="nyp-hd-fop">+</span>`,
    `<span class="nyp-hd-fpart" title="辅助饰品、体质血脉与灵宠，上限 +5"><em>辅物</em><b>${auxExternalBonus}/5</b></span>`,
    `<span class="nyp-hd-fop">+</span>`,
    `<span class="nyp-hd-fpart is-slot"><em>气运槽</em><b>+${fortuneSlotBonus}</b></span>`,
  ].join('');

  const burstNotes = [
    `燃40精血+3（与燃血拼命互斥${canBloodBurn ? ' · 可燃' : ''}）`,
    activeTrumpCount > 0 ? `战略底牌 ×${activeTrumpCount}` : '战略底牌：未装',
    hasCrossRealmArtifact
      ? `越阶外物：守D100+20 / 燃80血60精血攻+15免反震${canCrossRealmDesperate ? '（达标）' : '（血/精血未达）'}`
      : '越阶外物：未持',
  ];
  if (isMortal) {
    burstNotes.unshift('凡人锁：境界DC:0 时功法与灵根加成为 0');
  }

  const tickCoords = [
    [112, 30, 112, 27], [136.7, 40.3, 138.9, 38.1],
    [147, 65, 150, 65], [136.7, 89.7, 138.9, 91.9],
    [112, 100, 112, 103], [87.3, 89.7, 85.1, 91.9],
    [77, 65, 74, 65], [87.3, 40.3, 85.1, 38.1],
  ];
  const tickLinesSvg = tickCoords
    .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(226,194,133,0.44)" stroke-width="0.9"/>`)
    .join('');

  return `<div class="nyp-astrolabe-cabin nyp-hd-calculator" role="region" aria-label="天道有效DC核算器">
    <span class="nyp-astro-corner is-tl" aria-hidden="true"></span>
    <span class="nyp-astro-corner is-br" aria-hidden="true"></span>
    <div class="nyp-astro-top-row">
      <div class="nyp-astro-dc-stack">
        <div class="nyp-astro-dual-track">
          <div class="nyp-astro-track-cell is-normal" title="非战斗常态有效 DC（境界 + 功法 + 灵根 + 同阶外物）">
            <span class="nyp-astro-track-lbl">常态有效 DC</span>
            <strong class="nyp-astro-track-num">${normalEffectiveDc}</strong>
          </div>
          <div class="nyp-astro-track-cell is-max" title="实战催动主动气运（+15封顶不叠加）与满配外物上限 DC">
            <span class="nyp-astro-track-lbl">催动满配上限</span>
            <strong class="nyp-astro-track-num">${maxCapEffectiveDc}</strong>
          </div>
        </div>
      </div>
      <div class="nyp-astrolabe-svg-wrap" title="四维天道星盘：${esc(powerStr)} · ${esc(slotStr)} · ${esc(cultStr)} · ${esc(antiLabel)}">
        <svg class="nyp-astrolabe-svg" viewBox="0 0 224 130" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs>
            <radialGradient id="nypAstroPolyGrad" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stop-color="${jade}" stop-opacity="0.34"/>
              <stop offset="70%" stop-color="${gold}" stop-opacity="0.18"/>
              <stop offset="100%" stop-color="${gold}" stop-opacity="0.08"/>
            </radialGradient>
          </defs>
          <circle cx="${cx}" cy="${cy}" r="35" fill="rgba(10,20,18,0.56)" stroke="rgba(226,194,133,0.48)" stroke-width="0.95"/>
          <circle cx="${cx}" cy="${cy}" r="25" fill="none" stroke="rgba(226,194,133,0.22)" stroke-width="0.7" stroke-dasharray="2.5 2.5"/>
          <circle cx="${cx}" cy="${cy}" r="14" fill="none" stroke="rgba(90,210,186,0.24)" stroke-width="0.75"/>
          <polygon points="112,30 137,40 147,65 137,90 112,100 87,90 77,65 87,40" fill="none" stroke="rgba(226,194,133,0.18)" stroke-width="0.65"/>
          ${tickLinesSvg}
          <line x1="112" y1="28" x2="112" y2="102" stroke="rgba(226,194,133,0.26)" stroke-width="0.75"/>
          <line x1="75" y1="65" x2="149" y2="65" stroke="rgba(226,194,133,0.26)" stroke-width="0.75"/>
          <polygon points="${cx},${topY} ${rightX},${cy} ${cx},${bottomY} ${leftX},${cy}" fill="url(#nypAstroPolyGrad)" stroke="${gold}" stroke-width="1.4" stroke-linejoin="round"/>
          <circle cx="${cx}" cy="${topY}" r="2.3" fill="${gold}"/><circle cx="${rightX}" cy="${cy}" r="2.3" fill="${gold}"/>
          <circle cx="${cx}" cy="${bottomY}" r="2.3" fill="${gold}"/><circle cx="${leftX}" cy="${cy}" r="2.3" fill="${jade}"/>
          <circle cx="${cx}" cy="${cy}" r="2.4" fill="${gold}"/>
          <text x="${cx}" y="17" text-anchor="middle" fill="#EEF2EC" font-size="12" font-weight="600">${esc(powerStr)}</text>
          <text x="154" y="69" text-anchor="start" fill="#E2C285" font-size="12" font-weight="600">${esc(slotStr)}</text>
          <text x="${cx}" y="120" text-anchor="middle" fill="#9EB5B0" font-size="12" font-weight="600">${esc(cultStr)}</text>
          <text x="70" y="69" text-anchor="end" fill="#5AD2BA" font-size="12" font-weight="600">${esc(antiLabel)}</text>
        </svg>
      </div>
    </div>
    <div class="nyp-astro-formula-line" title="天道有效 DC 拆解：境界 + 功法(天+6/地+4/玄+2) + 灵根(天+4/地+2/玄+1) + 主战装备(下+1/中+2/上+3/极+5) + 辅物(上限+5) + 气运槽(+15封顶)">
      ${formulaParts}
    </div>
    <div class="nyp-astro-rule-bar">
      <div class="nyp-astro-rule-ladder">Δ0~5 双向交锋 · Δ6~24 同阶压制 · Δ25~49 跨境压制 · Δ≥50 绝对压制</div>
      <div class="nyp-astro-rule-burst">${esc(burstNotes.join(' · '))}</div>
    </div>
  </div>`;
}

const EQUIP_SUMMARY_SVG = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 19 L18 6 L19.5 4.5 L15.5 6 L4 17.5 Z" stroke="#E2C285"/><path d="M13 15 L19 19 M19 5 L15 11" stroke="#5AD2BA" stroke-linecap="round"/><path d="M6.5 14.5 L9.5 17.5" stroke="#E2C285" stroke-width="2" stroke-linecap="round"/></svg>`;

const EQUIP_ZONE_SVGS = {
  main: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><path d="M4.5 19.5 L19 5 L17 9.5 L7.5 19 Z" stroke="#E2C285" stroke-width="1.6" fill="rgba(226,194,133,0.18)"/><path d="M6.5 13.5 L10.5 17.5" stroke="#F6E3BA" stroke-width="2" stroke-linecap="round"/><circle cx="17.5" cy="6.5" r="1.4" fill="#5AD2BA"/></svg>`,
  armor: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><path d="M12 3 L19 6.2 L18 12.8 C17.3 16.8 14.8 19.4 12 21 C9.2 19.4 6.7 16.8 6 12.8 L5 6.2 Z" stroke="#5AD2BA" stroke-width="1.6" fill="rgba(90,210,186,0.15)"/><path d="M12 7.5 L12 16 M8.8 10.5 L15.2 10.5" stroke="#E2C285" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  accessory: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><polygon points="12,3 18.4,5.6 21,12 18.4,18.4 12,21 5.6,18.4 3,12 5.6,5.6" stroke="#B29DF2" stroke-width="1.55" fill="rgba(178,157,242,0.14)"/><circle cx="12" cy="12" r="3.4" stroke="#E2C285" stroke-width="1.4"/></svg>`,
  trump: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><rect x="7" y="3.5" width="10" height="17" rx="2" stroke="#F29A68" stroke-width="1.55" fill="rgba(242,154,104,0.14)"/><path d="M13 7.5 L9.8 12.2 H12.6 L11.2 16.5 L14.5 11.8 H11.8 Z" fill="#FDE9C9"/></svg>`,
};

export function renderUserEquipmentCabin(heavenlyDao, openState = true, esc = escapeNypHtml) {
  const hd = heavenlyDao || {};
  const slots = hd.equippedSlots || hd.equipmentSlots || { main: [], armor: [], accessory: [], trump: [] };
  const reserveItems = Array.isArray(hd.reserveItems) ? hd.reserveItems : [];
  const equippedSlotCount = Number.isFinite(hd.equippedSlotCount) ? hd.equippedSlotCount : 0;
  const totalSlotCapacity = Number.isFinite(hd.totalSlotCapacity) ? hd.totalSlotCapacity : 7;
  const equipmentDcBonus = Number.isFinite(hd.equipmentDcBonus) ? hd.equipmentDcBonus : 0;
  const mainArtifactBonus = Number.isFinite(hd.mainArtifactBonus) ? hd.mainArtifactBonus : 0;
  const armorDcBonus = Number.isFinite(hd.armorDcBonus) ? hd.armorDcBonus : 0;
  const visibleAuraSummary = String(hd.visibleAuraSummary || '寻常');
  const isMortal = Boolean(hd.isMortal);

  const slotDefs = [
    {
      key: 'main',
      zone: '本命/丹田',
      title: '本命主战位',
      capacity: 2,
      emptyText: '空置主战槽 · 飞剑 / 法宝 / 古宝 / 灵宝（下+1/中+2/上+3/极+5）',
    },
    {
      key: 'armor',
      zone: '护体/随身',
      title: '法衣/内甲',
      capacity: 1,
      emptyText: '空置防具槽 · 避尘法衣 / 内甲 / 仙裙（常驻护体与外显气息）',
    },
    {
      key: 'accessory',
      zone: '护体/随身',
      title: '辅助/饰品',
      capacity: 2,
      emptyText: '空置辅具槽 · 护魂玉 / 阵盘 / 储物戒 / 灵灯（挂被动词条）',
    },
    {
      key: 'trump',
      zone: '战略/底牌',
      title: '越阶/消耗位',
      capacity: 2,
      emptyText: '空置底牌槽 · 替死草人 / 保命玉符 / 高阶爆裂符（濒死或战斗触发）',
    },
  ];

  const getQualityCls = (quality) => {
    if (quality === '极品') return 'is-top';
    if (quality === '上品') return 'is-high';
    if (quality === '中品') return 'is-mid';
    return 'is-low';
  };

  const STATE_META = {
    normal: { label: '完好', cls: 'is-normal' },
    damaged: { label: '受损', cls: 'is-damaged' },
    sealed: { label: '封印', cls: 'is-sealed' },
    soul_branded: { label: '原主烙印', cls: 'is-brand-warn' },
  };

  const renderSlotCard = (item, def) => {
    const gradeLabel = item.tier || item.grade || `${item.quality}${item.tierLabel}`;
    const stateInfo = STATE_META[item.state] || STATE_META.normal;
    let dcBadgeText = '';
    let dcBadgeCls = 'is-idle';
    if (def.key === 'trump') {
      dcBadgeText = item.qty > 1 ? `战时触发 · 余 ${item.qty}` : '战时触发 · 用完即碎';
      dcBadgeCls = 'is-trump';
    } else if (isMortal) {
      dcBadgeText = '凡躯未启 · +0';
      dcBadgeCls = 'is-idle';
    } else if (item.activeDcContribution > 0) {
      const prefix = def.key === 'main' ? '主战' : def.key === 'armor' ? '护体' : '词条';
      dcBadgeText = `${prefix} +${item.activeDcContribution} DC`;
      dcBadgeCls = 'is-active';
    } else if (item.auxDcBonus > 0) {
      dcBadgeText = `辅物满槽（潜在 +${item.auxDcBonus}）`;
      dcBadgeCls = 'is-reserve';
    } else {
      dcBadgeText = '词条生效 · +0';
      dcBadgeCls = 'is-idle';
    }

    const warnHtml = item.isCrossRealm
      ? `<span class="nyp-equip-warn-pill" title="高于自身境界较多，强行催动易遭反噬">${item.dc_req > 0 ? `越阶·需DC:${item.dc_req}` : '越阶重宝'}</span>`
      : '';
    const catsHtml = (Array.isArray(item.categories) ? item.categories : [])
      .map((c) => `<span class="nyp-equip-cat-tag">${esc(c)}</span>`)
      .join('');

    const duraColor = item.durability >= 70 ? '#5AD2BA' : item.durability >= 35 ? '#E2C285' : '#E88378';
    const actionBtnsHtml =
      def.key === 'trump'
        ? `<button type="button" class="nyp-equip-trigger-btn" data-equip-trigger="${esc(item.name)}" data-equip-source="${esc(item.source)}" title="手动触发该战略/消耗底牌（用完即碎）">⚡ 触发</button>${
            item.source === 'artifact'
              ? `<button type="button" class="nyp-equip-toggle-btn is-equipped" data-equip-toggle="${esc(item.name)}" data-equip-next="unequip">卸下</button>`
              : ''
          }`
        : `<button type="button" class="nyp-equip-toggle-btn is-equipped" data-equip-toggle="${esc(item.name)}" data-equip-next="unequip" title="卸下后不再计入有效 DC">卸下</button>`;

    return `<div class="nyp-equip-row is-primary is-slot-${esc(def.key)}" data-equip-id="${esc(item.id)}">
      <div class="nyp-equip-row-top">
        <div class="nyp-equip-row-title">
          <span class="nyp-equip-name">${esc(item.name)}</span>
          <span class="nyp-equip-grade-pill ${getQualityCls(item.quality)}">${esc(gradeLabel)}</span>
          <span class="nyp-equip-state-pill ${stateInfo.cls}">${esc(stateInfo.label)}</span>
          ${warnHtml}
        </div>
        <div class="nyp-equip-row-ops">
          <span class="nyp-equip-dc-pill ${dcBadgeCls}">${esc(dcBadgeText)}</span>
          ${actionBtnsHtml}
        </div>
      </div>
      <div class="nyp-equip-row-meta">
        ${catsHtml}
        <span class="nyp-equip-meta-chip">烙印：${esc(item.owner_brand)}</span>
        <span class="nyp-equip-meta-chip">气息：${esc(item.visible_aura)}</span>
        <span class="nyp-equip-meta-chip">耐久 ${item.durability}/100</span>
      </div>
      <div class="nyp-equip-dura-bar" aria-hidden="true"><span class="nyp-equip-dura-fill" style="width:${item.durability}%;background:${duraColor};"></span></div>
      ${item.quirk ? `<div class="nyp-equip-quirk">✦ 特性：${esc(item.quirk)}</div>` : ''}
    </div>`;
  };

  const groupsHtml = slotDefs
    .map((def) => {
      const items = Array.isArray(slots[def.key]) ? slots[def.key] : [];
      const occupiedHtml = items.map((item) => renderSlotCard(item, def)).join('');
      const emptyCount = Math.max(0, def.capacity - items.length);
      const emptyHtml = Array.from({ length: emptyCount })
        .map(
          (_, idx) =>
            `<div class="nyp-equip-slot-empty"><span class="nyp-equip-slot-empty-txt">[${esc(def.title)} · 格${items.length + idx + 1}/${def.capacity}] ${esc(def.emptyText)}</span></div>`
        )
        .join('');

      return `<div class="nyp-equip-group is-zone-${esc(def.key)}">
        <div class="nyp-equip-group-head">
          <span class="nyp-equip-group-title"><span class="nyp-equip-zone-ico" aria-hidden="true">${EQUIP_ZONE_SVGS[def.key] || ''}</span><span>${esc(def.zone)} · ${esc(def.title)}（${items.length}/${def.capacity} 格）</span></span>
          <span class="nyp-equip-group-rule">${esc(def.key === 'main' ? `合计 +${mainArtifactBonus} DC` : def.key === 'armor' ? `护体 +${armorDcBonus} DC` : def.key === 'accessory' ? '词条+辅物上限5' : '战时触发·不占常规DC')}</span>
        </div>
        <div class="nyp-equip-group-list">${occupiedHtml}${emptyHtml}</div>
      </div>`;
    })
    .join('');

  const reserveHtml =
    reserveItems.length > 0
      ? `<div class="nyp-equip-reserve">
          <div class="nyp-equip-group-head">
            <span class="nyp-equip-group-title">待装 / 备用器物库（${reserveItems.length} 件）</span>
            <span class="nyp-equip-group-rule">未装备、满槽溢出、封印或带原主烙印</span>
          </div>
          <div class="nyp-equip-group-list">
            ${reserveItems
              .map((item) => {
                const gradeLabel = item.tier || item.grade;
                const brandAlert = item.isSoulBranded
                  ? `<span class="nyp-equip-warn-pill">⚠ ${esc(item.owner_brand)} · 需洗印</span>`
                  : `<span class="nyp-equip-meta-chip">烙印：${esc(item.owner_brand)}</span>`;
                const btnHtml = item.isBroken
                  ? `<button type="button" class="nyp-equip-toggle-btn is-disabled" disabled>已损毁</button>`
                  : item.isSealed
                    ? `<button type="button" class="nyp-equip-toggle-btn is-disabled" disabled title="器灵自封，请前往诸天聊天群「李七夜·万古鉴宝启封」解除封印">已封印</button>`
                    : item.isSoulBranded
                      ? `<button type="button" class="nyp-equip-toggle-btn is-disabled" data-equip-toggle="${esc(item.name)}" data-equip-slot="${esc(item.slot)}" data-equip-next="equip" title="带原主烙印，点击查看提示">需洗印</button>`
                      : item.source === 'bag'
                        ? `<span class="nyp-equip-dc-pill is-idle">储物袋备用</span>`
                        : `<button type="button" class="nyp-equip-toggle-btn" data-equip-toggle="${esc(item.name)}" data-equip-slot="${esc(item.slot)}" data-equip-next="equip">装备</button>`;
                return `<div class="nyp-equip-row is-off">
                  <div class="nyp-equip-row-top">
                    <div class="nyp-equip-row-title">
                      <span class="nyp-equip-name">${esc(item.name)}</span>
                      <span class="nyp-equip-grade-pill ${getQualityCls(item.quality)}">${esc(gradeLabel)}</span>
                      <span class="nyp-equip-dc-pill is-reserve">${esc(item.slotLabel)} · +${item.dc_bonus}</span>
                    </div>
                    <div class="nyp-equip-row-ops">
                      <span class="nyp-equip-dc-pill is-unequipped">${esc(item.reserveReason || '备用')}</span>
                      ${btnHtml}
                    </div>
                  </div>
                  <div class="nyp-equip-row-meta">
                    ${brandAlert}
                    <span class="nyp-equip-meta-chip">耐久 ${item.durability}/100</span>
                    <span class="nyp-equip-meta-chip">气息：${esc(item.visible_aura)}</span>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

  return `<details class="nyp-equip-cabin nyp-l2-subfold" data-subfold="equipment"${openState ? ' open' : ''}>
    <summary>
      <span class="nyp-equip-sum-title"><span class="nyp-equip-sum-ico" aria-hidden="true">${EQUIP_SUMMARY_SVG}</span><span>随身装备栏（已装 ${equippedSlotCount}/${totalSlotCapacity} 格 · <b>装备 DC +${equipmentDcBonus}</b> · 气息:${esc(visibleAuraSummary)}）</span></span>
      <span class="nyp-qy-chev">▾</span>
    </summary>
    <div class="nyp-equip-body">
      <div class="nyp-equip-rule-bar">
        <span>主战 +${mainArtifactBonus} · 护体 +${armorDcBonus} · 装备总计 <b>+${equipmentDcBonus} DC</b></span>
        <span>${isMortal ? '凡人境暂不激活器物 DC' : '四区七格 · 实时绑定天道 DC'}</span>
      </div>
      ${groupsHtml}
      ${reserveHtml}
    </div>
  </details>`;
}

export function renderSymmetricDaoBodyCabin(heroGender, qiyunMap, openState = true, esc = escapeNypHtml, opts = {}) {
  if (!qiyunMap || typeof qiyunMap !== 'object') return '';
  const hg = String(heroGender || '').trim();
  const isFemale = /女|坤|雌|female/i.test(hg) && !/男/.test(hg);
  const targetSet = isFemale ? KUNZE_SELF_BODY_NAMES : QIANYUAN_SELF_BODY_NAMES;
  const rawSuperseded =
    opts && opts.supersededUserFortunes !== undefined
      ? opts.supersededUserFortunes
      : resolveSupersededFortuneSets({ 主角: { 气运: qiyunMap, 性别: heroGender } }, opts).supersededUserFortunes;
  const supersededSet =
    rawSuperseded instanceof Set
      ? rawSuperseded
      : Array.isArray(rawSuperseded)
        ? new Set(rawSuperseded.map((s) => String(s || '').trim()).filter(Boolean))
        : new Set();
  const entries = [];

  for (const [name, q] of Object.entries(qiyunMap)) {
    if (!name || name.startsWith('$') || !q || typeof q !== 'object') continue;
    if (supersededSet.has(name)) continue;
    const desc = String(q.效果 || '').trim();
    const isHit = targetSet.has(name) || (isFemale && /[（(]M[)）]/i.test(`${name} ${desc}`));
    if (!isHit) continue;
    const useState = String(q.使用状态 || '常驻').trim() || '常驻';
    const supState = String(q.压制状态 || '正常').trim() || '正常';
    const isSup = /压制|封印|受损|失效|禁锢/.test(supState) || /耗尽|失效|封印/.test(useState);
    let subdomain = isFemale ? '受动共鸣' : '纯阳圣体';
    if (isFemale) {
      if (/淫纹|烙印|刻印|图腾|奴隶印记|低贱之证/.test(name)) subdomain = '灵纹烙印';
      else if (/名器|炉鼎|媚骨|魅魔|后庭|口技|万花筒|榨精|化鼎/.test(name)) subdomain = '名器炉鼎';
      else if (/子宫|受孕|魔胎|乳香|喷水|潮吹|发情|敏感|精液成瘾|扩孔|扶她|触手/.test(name + desc.slice(0, 20))) subdomain = '躯体异变';
    } else {
      if (/采补|掠夺|化阳|双修|炉鼎/.test(name + desc.slice(0, 20))) subdomain = '采补权柄';
      else if (/龙阳|巨物|金枪|阳元|精血/.test(name + desc.slice(0, 20))) subdomain = '龙阳本源';
      else if (/霸|威压|臣服|征服/.test(name + desc.slice(0, 20))) subdomain = '霸道异象';
    }
    const sents = desc.replace(/^[（(]M[)）]\s*/, '').split(/[。！？；\n]+/).map((s) => s.trim()).filter(Boolean);
    const trig = sents[0] || (isFemale ? '随坤泽躯体本源常驻共鸣' : '随乾元纯阳本源常驻运转');
    const rest = sents.slice(1).join('；');
    entries.push({ name, subdomain, useState, supState, isSup, trig, rest });
  }
  if (entries.length === 0) return '';

  const pfx = isFemale ? 'nyp-kunze' : 'nyp-qianyuan';
  const title = isFemale ? '坤泽道体 · 灵纹与躯体状态' : '乾元道体 · 纯阳本源与双修权柄';
  const secLbl = isFemale ? '体征法则' : '权柄法则';
  const activeCount = entries.filter((e) => !e.isSup).length;
  const counts = {};
  for (const e of entries) counts[e.subdomain] = (counts[e.subdomain] || 0) + 1;
  const subMeta = Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ');

  const rows = entries.map((e) => `<div class="${pfx}-item${e.isSup ? ' is-suppressed' : ''}">
    <div class="${pfx}-item-top">
      <strong class="${pfx}-item-name">${esc(e.name)}</strong>
      <div class="${pfx}-item-meta"><span>${esc(e.subdomain)}</span><span>·</span><span>${esc(e.useState)}</span>${e.isSup ? `<span class="${pfx}-sup-tag">[${esc(e.supState !== '正常' ? e.supState : e.useState)}]</span>` : ''}</div>
    </div>
    <div class="${pfx}-clause"><span class="${pfx}-lbl">触发灵机</span><span>${esc(e.trig)}</span></div>
    ${e.rest ? `<div class="${pfx}-clause"><span class="${pfx}-lbl">${secLbl}</span><span>${esc(e.rest)}</span></div>` : ''}
  </div>`).join('');

  return `<details class="${pfx}-cabin"${openState !== false ? ' open' : ''}>
    <summary class="${pfx}-sum">
      <div class="${pfx}-sum-left"><span class="${pfx}-title">${title}</span><span class="${pfx}-submeta">${esc(subMeta)}</span></div>
      <div class="${pfx}-sum-right"><span class="${pfx}-count">活跃 ${activeCount} / 共 ${entries.length} 项</span><span class="nyp-qy-chev">▾</span></div>
    </summary>
    <div class="${pfx}-body">${rows}</div>
  </details>`;
}

export function isCrestPlaceholderSrc(src) {
  const s = String(src || '').trim();
  if (!s) return true;
  if (/^(?:none|null|undefined|about:blank)$/i.test(s)) return true;
  if (/^data:image\/svg\+xml/i.test(s) && s.includes('nyp-crest-svg')) return true;
  return false;
}

export function buildXianxiaCrestSvgDataUri(name, _realm = '') {
  const seal = extractSealChar(name, '道');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-nyp-crest="nyp-crest-svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#172c28"/><stop offset="100%" stop-color="#0d1917"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#g)"/>
    <circle cx="120" cy="120" r="84" fill="none" stroke="rgba(226,194,133,0.38)" stroke-width="2"/>
    <circle cx="120" cy="120" r="70" fill="rgba(226,194,133,0.06)" stroke="rgba(90,210,186,0.26)" stroke-width="1.2" stroke-dasharray="5 4"/>
    <text x="120" y="122" text-anchor="middle" dominant-baseline="central" fill="#E2C285" font-family="Noto Serif SC, Songti SC, STKaiti, serif" font-size="94" font-weight="700">${escapeNypHtml(seal)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Pure geometry calculator for desktop bidirectional L1 <-> L2 shared-element portrait FLIP morphing.
 *
 * Uses continuous true outer-container geometry interpolation (translate3d + width/height + 4-corner border-radius)
 * inside a `contain: strict` proxy with dual-layer pure-Alpha feathering (`fillOpacity: 0 <-> 1`):
 *  - Zero frame-1 square guillotine chop or mid-flight horizontal chest cut
 *  - Aligns L2 endpoint precisely to the inner avatar image box (accounting for 1.5px button border inset)
 *    while preserving `outerRingRect` for the golden ring overlay
 *  - Inherits 4-corner L1 border-radius (e.g. Left card right-side corners `0px 9px 9px 0px`)
 *  - Inherits and interpolates real computed `object-position` (`--nyp-art-focus`)
 *  - Gracefully degrades when source card is clipped < 75% by the L1 scroll viewport
 */
export function computePortraitFlipGeometry(l1Rect, l2Rect, opts = {}) {
  const invalid = { valid: false, reason: 'invalid-rect' };
  if (!l1Rect || !l2Rect) return invalid;

  const w1 = Number(l1Rect.width);
  const h1 = Number(l1Rect.height);
  const x1 = Number(l1Rect.left);
  const y1 = Number(l1Rect.top);
  const w2Outer = Number(l2Rect.width);
  const h2Outer = Number(l2Rect.height);
  const x2Outer = Number(l2Rect.left);
  const y2Outer = Number(l2Rect.top);

  if (
    !Number.isFinite(w1) || !Number.isFinite(h1) || !Number.isFinite(x1) || !Number.isFinite(y1) ||
    !Number.isFinite(w2Outer) || !Number.isFinite(h2Outer) || !Number.isFinite(x2Outer) || !Number.isFinite(y2Outer)
  ) {
    return invalid;
  }
  if (w1 < 16 || h1 < 16 || w2Outer < 16 || h2Outer < 16) {
    return { valid: false, reason: 'rect-too-small' };
  }

  const paneW = Number(opts.paneWidth);
  const paneH = Number(opts.paneHeight);
  if (Number.isFinite(paneW) && Number.isFinite(paneH)) {
    if (paneW < 120 || paneH < 120) {
      return { valid: false, reason: 'pane-collapsed' };
    }
    const intersectsPane = (x, y, w, h) =>
      x + w > 4 && x < paneW - 4 && y + h > 4 && y < paneH - 4;
    if (!intersectsPane(x1, y1, w1, h1) || !intersectsPane(x2Outer, y2Outer, w2Outer, h2Outer)) {
      return { valid: false, reason: 'out-of-bounds' };
    }
  }

  const fmt = (n) => Number(n.toFixed(3));

  // Half-scroll clipping guard: if L1 card is clipped below minVisibleRatio (default 75%) by scroll container, degrade gracefully
  if (opts.clipViewportRect) {
    const vpTop = Number(opts.clipViewportRect.top);
    const vpBot = Number.isFinite(Number(opts.clipViewportRect.bottom))
      ? Number(opts.clipViewportRect.bottom)
      : vpTop + Number(opts.clipViewportRect.height);
    if (Number.isFinite(vpTop) && Number.isFinite(vpBot) && vpBot > vpTop) {
      const visTop = Math.max(y1, vpTop);
      const visBot = Math.min(y1 + h1, vpBot);
      const visH = Math.max(0, visBot - visTop);
      const visibleRatio = visH / h1;
      const minRatio = Number.isFinite(Number(opts.minVisibleRatio))
        ? Math.max(0, Math.min(1, Number(opts.minVisibleRatio)))
        : 0.75;
      if (visibleRatio < minRatio) {
        return { valid: false, reason: 'clipped-by-scroll', visibleRatio: fmt(visibleRatio) };
      }
    }
  }

  // Resolve exact L2 inner image content box (deducting .nyp-circle-avatar-btn 1.5px border) to prevent 56px -> 53px handoff snap
  let x2 = x2Outer;
  let y2 = y2Outer;
  let w2 = w2Outer;
  let h2 = h2Outer;
  const imgRect = opts.l2ImgRect;
  if (
    imgRect &&
    Number.isFinite(Number(imgRect.left)) &&
    Number.isFinite(Number(imgRect.top)) &&
    Number.isFinite(Number(imgRect.width)) &&
    Number.isFinite(Number(imgRect.height)) &&
    Number(imgRect.width) >= 16 &&
    Number(imgRect.height) >= 16
  ) {
    x2 = Number(imgRect.left);
    y2 = Number(imgRect.top);
    w2 = Number(imgRect.width);
    h2 = Number(imgRect.height);
  } else if (Number.isFinite(Number(opts.l2BorderInset)) && Number(opts.l2BorderInset) > 0) {
    const inset = Math.min(Number(opts.l2BorderInset), Math.min(w2Outer, h2Outer) / 4);
    x2 = x2Outer + inset;
    y2 = y2Outer + inset;
    w2 = Math.max(16, w2Outer - inset * 2);
    h2 = Math.max(16, h2Outer - inset * 2);
  }

  const direction = opts.direction === 'l2-to-l1' ? 'l2-to-l1' : 'l1-to-l2';
  const side = opts.side === 'left' ? 'left' : 'right';

  let l1BorderRadius = '0px 0px 0px 0px';
  if (typeof opts.l1BorderRadius === 'string' && opts.l1BorderRadius.trim()) {
    l1BorderRadius = opts.l1BorderRadius.trim();
  } else {
    const r = Number.isFinite(Number(opts.l1Radius)) ? Math.max(0, Number(opts.l1Radius)) : 0;
    const rf = fmt(r);
    l1BorderRadius = side === 'left' ? `0px ${rf}px ${rf}px 0px` : `${rf}px ${rf}px ${rf}px ${rf}px`;
  }

  const l2Radius = fmt(Math.min(w2, h2) / 2);
  const l2BorderRadius = `${l2Radius}px ${l2Radius}px ${l2Radius}px ${l2Radius}px`;
  const l1ObjectPosition = String(opts.l1ObjectPosition || '').trim() || 'center top';
  const l2ObjectPosition = String(opts.l2ObjectPosition || '').trim() || l1ObjectPosition;

  const l1State = {
    x: fmt(x1),
    y: fmt(y1),
    width: fmt(w1),
    height: fmt(h1),
    borderRadius: l1BorderRadius,
    transform: `translate3d(${fmt(x1)}px, ${fmt(y1)}px, 0)`,
    fillOpacity: 0,
    objectPosition: l1ObjectPosition,
  };

  const l2State = {
    x: fmt(x2),
    y: fmt(y2),
    width: fmt(w2),
    height: fmt(h2),
    borderRadius: l2BorderRadius,
    transform: `translate3d(${fmt(x2)}px, ${fmt(y2)}px, 0)`,
    fillOpacity: 1,
    objectPosition: l2ObjectPosition,
  };

  const outerRingRect = {
    left: fmt(x2Outer),
    top: fmt(y2Outer),
    width: fmt(w2Outer),
    height: fmt(h2Outer),
  };

  const fromState = direction === 'l1-to-l2' ? l1State : l2State;
  const toState = direction === 'l1-to-l2' ? l2State : l1State;

  return {
    valid: true,
    direction,
    side,
    l1State,
    l2State,
    outerRingRect,
    fromState,
    toState,
    fromTransform: fromState.transform,
    toTransform: toState.transform,
    fromWidth: fromState.width,
    toWidth: toState.width,
    fromHeight: fromState.height,
    toHeight: toState.height,
    fromBorderRadius: fromState.borderRadius,
    toBorderRadius: toState.borderRadius,
    fromFillOpacity: fromState.fillOpacity,
    toFillOpacity: toState.fillOpacity,
    fromObjectPosition: fromState.objectPosition,
    toObjectPosition: toState.objectPosition,
  };
}

/**
 * Verbatim v0.28 Keep-Alive L1/L2 + Shared-Element FLIP + Vision/System Micro-Tabs + Instant Filter Controller.
 * Zero chat-input box interactions.
 */
export function bindDualPaneInteractions(root, callbacks = {}) {
  if (!root) return;
  const wrap = root.querySelector('.nyp-wrap');
  const stage = root.querySelector('.nyp-stage');
  if (!stage || stage.dataset.nypDualBound === '1') return;
  stage.dataset.nypDualBound = '1';

  const leftPane = stage.querySelector('.nyp-pane-left');
  const rightPane = stage.querySelector('.nyp-pane-right');
  const leftL1 = leftPane?.querySelector('.nyp-layer-l1');
  const leftL2 = leftPane?.querySelector('.nyp-layer-l2');
  const rightL1 = rightPane?.querySelector('.nyp-layer-l1');
  const rightL2 = rightPane?.querySelector('.nyp-layer-l2');
  const backdrop = stage.querySelector('.nyp-drawer-backdrop');

  let reduceMotion = false;
  try {
    reduceMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {}
  const isReducedMotion = () => {
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return reduceMotion;
    }
  };

  const animSeq = { left: 0, right: 0 };
  const flipState = {
    left: { token: 0, proxy: null, ringEl: null, timer: null, fadeTimer: null, fadeRaf: 0, raf1: 0, raf2: 0, onEnd: null, fromEl: null, toEl: null },
    right: { token: 0, proxy: null, ringEl: null, timer: null, fadeTimer: null, fadeRaf: 0, raf1: 0, raf2: 0, onEnd: null, fromEl: null, toEl: null },
  };
  let syncRightRailFn = () => {};

  const isNarrowMobile = () => Boolean(wrap && wrap.classList.contains('is-mobile-mode'));

  const clearFlip = (side) => {
    const st = flipState[side];
    if (!st) return;
    st.token++;
    if (st.raf1 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(st.raf1);
      st.raf1 = 0;
    }
    if (st.raf2 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(st.raf2);
      st.raf2 = 0;
    }
    if (st.fadeRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(st.fadeRaf);
      st.fadeRaf = 0;
    }
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    if (st.fadeTimer) { clearTimeout(st.fadeTimer); st.fadeTimer = null; }
    if (st.proxy && st.onEnd) {
      try { st.proxy.removeEventListener('transitionend', st.onEnd); } catch {}
    }
    st.onEnd = null;
    if (st.proxy?.parentNode) st.proxy.parentNode.removeChild(st.proxy);
    st.proxy = null;
    if (st.ringEl?.parentNode) st.ringEl.parentNode.removeChild(st.ringEl);
    st.ringEl = null;
    if (st.fromEl) { st.fromEl.classList.remove('nyp-flip-hidden'); st.fromEl = null; }
    if (st.toEl) { st.toEl.classList.remove('nyp-flip-hidden'); st.toEl = null; }
  };

  const getTranslateYOffset = (el) => {
    if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return 0;
    try {
      const tr = window.getComputedStyle(el).transform;
      if (!tr || tr === 'none') return 0;
      const m3d = tr.match(/^matrix3d\(([^)]+)\)$/);
      if (m3d) {
        const parts = m3d[1].split(',').map(Number);
        return Number.isFinite(parts[13]) ? parts[13] : 0;
      }
      const m2d = tr.match(/^matrix\(([^)]+)\)$/);
      if (m2d) {
        const parts = m2d[1].split(',').map(Number);
        return Number.isFinite(parts[5]) ? parts[5] : 0;
      }
    } catch {}
    return 0;
  };

  const getPaneRelRect = (paneEl, el, compensateLayerEl = null) => {
    if (!paneEl || !el) return null;
    const r = el.getBoundingClientRect();
    const pr = paneEl.getBoundingClientRect();
    if (!r || !pr || r.width < 12 || r.height < 12 || pr.width < 100 || pr.height < 100) return null;
    const ty = compensateLayerEl ? getTranslateYOffset(compensateLayerEl) : 0;
    const left = r.left - pr.left;
    const top = r.top - pr.top - ty;
    return {
      left,
      top,
      width: r.width,
      height: r.height,
      cx: left + r.width / 2,
      cy: top + r.height / 2,
      paneWidth: pr.width,
      paneHeight: pr.height,
    };
  };

  const warmDecodeHeadPortraits = (containerEl) => {
    if (!containerEl) return;
    containerEl.querySelectorAll('img.nyp-head-art-img, img.nyp-circle-avatar-img').forEach((img) => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });
  };

  const readComputedObjectPosition = (imgEl) => {
    if (!imgEl) return 'center top';
    try {
      const inlinePos = String(imgEl.style?.objectPosition || '').trim();
      if (inlinePos) return inlinePos;
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const cs = window.getComputedStyle(imgEl);
        const computedPos = String(cs?.objectPosition || '').trim();
        if (computedPos) return computedPos;
        const customFocus = String(cs?.getPropertyValue('--nyp-art-focus') || '').trim();
        if (customFocus) return customFocus;
      }
    } catch {}
    return 'center top';
  };

  const isLeftRowFullPoster = (rowEl) => {
    if (!rowEl) return false;
    const wrapEl = rowEl.closest?.('.nyp-left-l1-wrap');
    if (wrapEl?.getAttribute('data-visible-chars') === '1') return true;
    try {
      const artBox = rowEl.querySelector?.('.nyp-char-art-box');
      if (artBox && rowEl.offsetWidth > 0 && artBox.offsetWidth >= rowEl.offsetWidth * 0.9) return true;
    } catch {}
    return false;
  };

  const resolveLeftRowRightRadius = (rowEl) => {
    const fullPoster = isLeftRowFullPoster(rowEl);
    if (!rowEl || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
      return fullPoster ? '9px 9px 9px 9px' : '0px 9px 9px 0px';
    }
    try {
      const cs = window.getComputedStyle(rowEl);
      const bTop = parseFloat(cs.borderTopWidth) || 1;
      const bBot = parseFloat(cs.borderBottomWidth) || 1;
      const tl = Math.max(0, (parseFloat(cs.borderTopLeftRadius) || 10) - bTop);
      const tr = Math.max(0, (parseFloat(cs.borderTopRightRadius) || 10) - bTop);
      const br = Math.max(0, (parseFloat(cs.borderBottomRightRadius) || 10) - bBot);
      const bl = Math.max(0, (parseFloat(cs.borderBottomLeftRadius) || 10) - bBot);
      if (fullPoster) {
        return `${Number(tl.toFixed(2))}px ${Number(tr.toFixed(2))}px ${Number(br.toFixed(2))}px ${Number(bl.toFixed(2))}px`;
      }
      return `0px ${Number(tr.toFixed(2))}px ${Number(br.toFixed(2))}px 0px`;
    } catch {
      return fullPoster ? '9px 9px 9px 9px' : '0px 9px 9px 0px';
    }
  };

  const runPortraitFlipMorph = ({
    pane,
    side,
    direction,
    fromEl,
    toEl,
    l2ImgEl = null,
    mediaSource,
    l1Radius = 0,
    l1BorderRadius = '',
    l1FullPoster = false,
    l1ObjectPosition = '',
    l2ObjectPosition = '',
    clipViewportRect = null,
  }) => {
    if (!pane || !fromEl || !toEl) return false;
    if (isNarrowMobile() || isReducedMotion()) return false;
    if (typeof requestAnimationFrame !== 'function') return false;
    if (!mediaSource || mediaSource.kind !== 'image' || !mediaSource.src || isCrestPlaceholderSrc(mediaSource.src)) {
      return false;
    }

    const st = flipState[side];
    if (!st) return false;
    clearFlip(side);

    const fromRect = getPaneRelRect(pane, fromEl);
    const toRect = getPaneRelRect(pane, toEl);
    if (!fromRect || !toRect) return false;

    const l1Rect = direction === 'l1-to-l2' ? fromRect : toRect;
    const l2OuterEl = direction === 'l1-to-l2' ? toEl : fromEl;
    const l2Rect = direction === 'l1-to-l2' ? toRect : fromRect;
    const l2ImgRect = l2ImgEl ? getPaneRelRect(pane, l2ImgEl) : null;
    let l2BorderInset = 0;
    if (!l2ImgRect && l2OuterEl && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      try {
        l2BorderInset = parseFloat(window.getComputedStyle(l2OuterEl).borderLeftWidth) || 0;
      } catch {}
    }

    const geom = computePortraitFlipGeometry(l1Rect, l2Rect, {
      direction,
      side,
      paneWidth: fromRect.paneWidth,
      paneHeight: fromRect.paneHeight,
      l1Radius,
      l1BorderRadius,
      l2ImgRect,
      l2BorderInset,
      l1ObjectPosition,
      l2ObjectPosition,
      clipViewportRect,
    });
    if (!geom.valid) return false;

    const doc = pane.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc) return false;

    const token = ++st.token;
    const proxy = doc.createElement('div');
    proxy.className = 'nyp-flip-morph is-no-transition';
    proxy.setAttribute('aria-hidden', 'true');
    proxy.setAttribute('data-flip-side', side);
    proxy.setAttribute('data-flip-dir', direction);
    if (l1FullPoster) {
      proxy.setAttribute('data-flip-full', '1');
    }
    proxy.style.width = `${geom.fromWidth}px`;
    proxy.style.height = `${geom.fromHeight}px`;
    proxy.style.borderRadius = geom.fromBorderRadius;
    proxy.style.transform = geom.fromTransform;

    const stageEl = doc.createElement('div');
    stageEl.className = 'nyp-flip-morph-stage';

    const featheredWrap = doc.createElement('div');
    featheredWrap.className = 'nyp-flip-morph-feathered';

    const featheredImg = doc.createElement('img');
    featheredImg.className = 'nyp-flip-morph-img nyp-flip-morph-img-feathered';
    featheredImg.src = mediaSource.src;
    featheredImg.alt = '';
    featheredImg.decoding = 'sync';
    featheredImg.referrerPolicy = 'no-referrer';
    featheredImg.style.objectPosition = geom.fromObjectPosition;
    featheredWrap.appendChild(featheredImg);

    const unmaskedImg = doc.createElement('img');
    unmaskedImg.className = 'nyp-flip-morph-img nyp-flip-morph-unmasked';
    unmaskedImg.src = mediaSource.src;
    unmaskedImg.alt = '';
    unmaskedImg.decoding = 'sync';
    unmaskedImg.referrerPolicy = 'no-referrer';
    unmaskedImg.style.objectPosition = geom.fromObjectPosition;
    unmaskedImg.style.opacity = String(geom.fromFillOpacity);

    stageEl.appendChild(featheredWrap);
    stageEl.appendChild(unmaskedImg);
    proxy.appendChild(stageEl);

    const ringEl = doc.createElement('div');
    ringEl.className = 'nyp-flip-morph-ring';
    ringEl.setAttribute('aria-hidden', 'true');
    ringEl.style.width = `${geom.outerRingRect.width}px`;
    ringEl.style.height = `${geom.outerRingRect.height}px`;
    ringEl.style.left = `${geom.outerRingRect.left}px`;
    ringEl.style.top = `${geom.outerRingRect.top}px`;
    if (direction === 'l2-to-l1') {
      ringEl.classList.add('is-visible');
    }

    fromEl.classList.add('nyp-flip-hidden');
    toEl.classList.add('nyp-flip-hidden');
    st.fromEl = fromEl;
    st.toEl = toEl;
    st.proxy = proxy;
    st.ringEl = ringEl;

    pane.appendChild(proxy);
    pane.appendChild(ringEl);

    const finalizeMorph = () => {
      if (st.token !== token) return;
      if (st.timer) { clearTimeout(st.timer); st.timer = null; }
      if (st.proxy && st.onEnd) {
        try { st.proxy.removeEventListener('transitionend', st.onEnd); } catch {}
      }
      st.onEnd = null;
      if (st.fromEl) { st.fromEl.classList.remove('nyp-flip-hidden'); st.fromEl = null; }
      if (st.toEl) { st.toEl.classList.remove('nyp-flip-hidden'); st.toEl = null; }
      if (st.ringEl?.parentNode) st.ringEl.parentNode.removeChild(st.ringEl);
      st.ringEl = null;
      if (st.proxy) {
        st.proxy.classList.remove('is-gliding');
        const detachProxy = () => {
          if (st.token !== token) return;
          st.fadeRaf = 0;
          st.fadeTimer = null;
          if (st.proxy?.parentNode) st.proxy.parentNode.removeChild(st.proxy);
          st.proxy = null;
        };
        // Wait 1 paint frame so the revealed real target anchor commits before detaching proxy (zero double-alpha flash)
        if (typeof requestAnimationFrame === 'function') {
          st.fadeRaf = requestAnimationFrame(detachProxy);
        } else {
          st.fadeTimer = setTimeout(detachProxy, 16);
        }
      }
    };

    st.raf1 = requestAnimationFrame(() => {
      st.raf1 = 0;
      if (st.token !== token || !st.proxy) return;
      // Flush initial FLIP start box before enabling transition
      void st.proxy.offsetWidth;
      st.proxy.classList.remove('is-no-transition');
      st.raf2 = requestAnimationFrame(() => {
        st.raf2 = 0;
        if (st.token !== token || !st.proxy) return;
        st.proxy.classList.add('is-gliding');
        st.proxy.style.transform = geom.toTransform;
        st.proxy.style.width = `${geom.toWidth}px`;
        st.proxy.style.height = `${geom.toHeight}px`;
        st.proxy.style.borderRadius = geom.toBorderRadius;
        if (geom.toObjectPosition !== geom.fromObjectPosition) {
          featheredImg.style.objectPosition = geom.toObjectPosition;
          unmaskedImg.style.objectPosition = geom.toObjectPosition;
        }
        unmaskedImg.style.opacity = String(geom.toFillOpacity);
        if (st.ringEl) {
          if (direction === 'l1-to-l2') {
            st.ringEl.classList.add('is-visible');
          } else {
            st.ringEl.classList.remove('is-visible');
            st.ringEl.classList.add('is-leaving');
          }
        }
        st.onEnd = (ev) => {
          // Only finalize on full 280ms transform/width completion (border-radius finishes earlier at 210ms on l1-to-l2)
          if (
            ev.target === st.proxy &&
            (ev.propertyName === 'transform' || ev.propertyName === 'width')
          ) {
            finalizeMorph();
          }
        };
        st.proxy.addEventListener('transitionend', st.onEnd);
        st.timer = setTimeout(finalizeMorph, 320);
      });
    });

    return true;
  };

  const cancelLayerTransition = (layerEl) => {
    if (!layerEl) return;
    if (layerEl._nypRaf1 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(layerEl._nypRaf1);
      layerEl._nypRaf1 = 0;
    }
    if (layerEl._nypRaf2 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(layerEl._nypRaf2);
      layerEl._nypRaf2 = 0;
    }
    if (layerEl._nypHideTimer) { clearTimeout(layerEl._nypHideTimer); layerEl._nypHideTimer = null; }
    if (layerEl._nypOnEnd) { layerEl.removeEventListener('transitionend', layerEl._nypOnEnd); layerEl._nypOnEnd = null; }
  };

  const applyLayerState = (layerEl, active, side, seq, immediate) => {
    if (!layerEl) return;
    cancelLayerTransition(layerEl);

    const useRaf = !immediate && !reduceMotion && typeof requestAnimationFrame === 'function';

    if (active) {
      layerEl.classList.remove('is-leaving');
      layerEl.style.visibility = 'visible';
      layerEl.style.pointerEvents = 'auto';
      if (!useRaf) {
        layerEl.classList.remove('is-entering', 'is-animating');
        layerEl.classList.add('is-active');
        return;
      }
      if (layerEl.classList.contains('is-active')) {
        layerEl.classList.remove('is-entering', 'is-animating');
        return;
      }
      layerEl.classList.add('is-entering', 'is-animating');
      layerEl._nypRaf1 = requestAnimationFrame(() => {
        layerEl._nypRaf1 = 0;
        if (animSeq[side] !== seq) return;
        layerEl._nypRaf2 = requestAnimationFrame(() => {
          layerEl._nypRaf2 = 0;
          if (animSeq[side] !== seq) return;
          layerEl.classList.remove('is-entering');
          layerEl.classList.add('is-active');
          layerEl._nypHideTimer = setTimeout(() => {
            layerEl.classList.remove('is-animating');
            layerEl._nypHideTimer = null;
          }, 310);
        });
      });
      return;
    }

    layerEl.classList.remove('is-entering');
    if (!useRaf) {
      layerEl.classList.remove('is-active', 'is-leaving', 'is-animating');
      layerEl.style.visibility = 'hidden';
      layerEl.style.pointerEvents = 'none';
      return;
    }

    layerEl.style.pointerEvents = 'none';
    if (!layerEl.classList.contains('is-active')) {
      layerEl.classList.remove('is-leaving', 'is-animating');
      layerEl.style.visibility = 'hidden';
      return;
    }

    layerEl.classList.add('is-animating', 'is-leaving');
    const finalizeHide = () => {
      if (animSeq[side] !== seq || layerEl.classList.contains('is-active')) return;
      cancelLayerTransition(layerEl);
      layerEl.style.visibility = 'hidden';
      layerEl.style.pointerEvents = 'none';
      layerEl.classList.remove('is-animating', 'is-leaving');
    };

    layerEl._nypRaf1 = requestAnimationFrame(() => {
      layerEl._nypRaf1 = 0;
      if (animSeq[side] !== seq) return;
      layerEl._nypRaf2 = requestAnimationFrame(() => {
        layerEl._nypRaf2 = 0;
        if (animSeq[side] !== seq) return;
        layerEl.classList.remove('is-active');
        layerEl._nypOnEnd = (ev) => { if (ev.target === layerEl) finalizeHide(); };
        layerEl.addEventListener('transitionend', layerEl._nypOnEnd);
        layerEl._nypHideTimer = setTimeout(finalizeHide, 310);
      });
    });
  };

  const syncStageClasses = () => {
    const leftOpen = Boolean(leftPane?.classList.contains('is-left-open'));
    const rightOpen = Boolean(rightPane?.classList.contains('is-right-open'));
    stage.classList.toggle('has-left-open', leftOpen);
    stage.classList.toggle('has-right-open', rightOpen);
    if (backdrop) {
      const show = isNarrowMobile() && (leftOpen || rightOpen);
      backdrop.classList.toggle('is-active', show);
      backdrop.style.visibility = show ? 'visible' : '';
    }
  };

  const railObservers = [];
  const pendingObserverRafs = new Set();

  const observeWithRafCoalescing = (targetEl, cb) => {
    if (!targetEl || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (rafId) return;
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => {
          pendingObserverRafs.delete(rafId);
          rafId = 0;
          cb();
        });
        pendingObserverRafs.add(rafId);
      } else {
        cb();
      }
    });
    ro.observe(targetEl);
    railObservers.push(ro);
  };

  const bindVerticalRail = (railEl, scrollEl) => {
    if (!railEl || !scrollEl) return () => {};
    const track = railEl.querySelector('.nyp-vrail-track');
    const thumb = railEl.querySelector('.nyp-vrail-thumb');
    const isLeftRail = railEl.classList.contains('nyp-vrail-left');
    const syncThumb = () => {
      if (!track || !thumb) return;
      const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
      const trackH = track.clientHeight || 120;
      const isIdle = maxScroll <= 2;
      railEl.classList.toggle('is-idle', isIdle);
      if (isLeftRail) {
        railEl.classList.toggle('is-rail-hidden', isIdle);
        scrollEl.classList.toggle('is-rail-hidden', isIdle);
        leftL1?.classList.toggle('is-rail-hidden', isIdle);
      }
      if (isIdle) {
        thumb.style.height = `${Math.max(28, Math.round(trackH * 0.45))}px`;
        thumb.style.transform = 'translate3d(0,0,0)';
        return;
      }
      const thumbH = Math.max(26, Math.min(trackH - 8, Math.round(trackH * (scrollEl.clientHeight / Math.max(1, scrollEl.scrollHeight)))));
      const travel = Math.max(1, trackH - thumbH);
      thumb.style.height = `${thumbH}px`;
      thumb.style.transform = `translate3d(0,${Math.round((scrollEl.scrollTop / maxScroll) * travel)}px,0)`;
    };
    scrollEl.addEventListener('scroll', syncThumb, { passive: true });
    railEl.querySelector('[data-rail-dir="up"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      scrollEl.scrollBy({ top: -Math.max(110, Math.round(scrollEl.clientHeight * 0.65)), behavior: 'smooth' });
    });
    railEl.querySelector('[data-rail-dir="down"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      scrollEl.scrollBy({ top: Math.max(110, Math.round(scrollEl.clientHeight * 0.65)), behavior: 'smooth' });
    });

    if (track) {
      const seekFromClientY = (clientY) => {
        const rect = track.getBoundingClientRect();
        if (!rect.height) return;
        const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
        if (maxScroll <= 0) return;
        const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        scrollEl.scrollTop = Math.round(ratio * maxScroll);
        syncThumb();
      };
      track.addEventListener('pointerdown', (ev) => {
        if (ev.button && ev.button !== 0) return;
        ev.stopPropagation();
        ev.preventDefault();
        railEl.classList.add('is-dragging');
        try { track.setPointerCapture(ev.pointerId); } catch {}
        seekFromClientY(ev.clientY);
        const onMove = (me) => seekFromClientY(me.clientY);
        const onEnd = () => {
          railEl.classList.remove('is-dragging');
          track.removeEventListener('pointermove', onMove);
          track.removeEventListener('pointerup', onEnd);
          track.removeEventListener('pointercancel', onEnd);
          try { track.releasePointerCapture(ev.pointerId); } catch {}
        };
        track.addEventListener('pointermove', onMove);
        track.addEventListener('pointerup', onEnd);
        track.addEventListener('pointercancel', onEnd);
      });
    }

    observeWithRafCoalescing(scrollEl, syncThumb);

    syncThumb();
    return syncThumb;
  };

  const syncLeftVisibleCharsMode = () => {
    const leftScroll = leftPane?.querySelector('.nyp-left-l1-wrap');
    if (!leftScroll) return 0;
    let visibleCount = 0;
    leftScroll.querySelectorAll('.nyp-char-row').forEach((row) => {
      if (!row.classList.contains('is-presence-hidden')) visibleCount += 1;
    });
    const modeTag =
      visibleCount <= 0
        ? '0'
        : visibleCount === 1
          ? '1'
          : visibleCount === 2
            ? '2'
            : visibleCount === 3
              ? '3'
              : 'many';
    leftScroll.setAttribute('data-visible-chars', modeTag);
    return visibleCount;
  };

  syncLeftVisibleCharsMode();
  const syncLeftRail = bindVerticalRail(stage.querySelector('.nyp-vrail-left'), stage.querySelector('.nyp-left-l1-wrap'));
  const syncAllRails = () => { syncLeftVisibleCharsMode(); syncLeftRail(); syncRightRailFn(); };

  observeWithRafCoalescing(stage, syncAllRails);

  const bindAvatarAndImgEvents = (scope) => {
    scope.querySelectorAll('img[data-fallback-src], .nyp-head-art-img, .nyp-hud-bleed-img').forEach((imgEl) => {
      if (imgEl.dataset.nypImgBound === '1') return;
      imgEl.dataset.nypImgBound = '1';
      imgEl.addEventListener('error', () => {
        const curSrc = imgEl.getAttribute('src') || '';
        const charName = imgEl.getAttribute('data-char-name') || '';
        const isUser = imgEl.getAttribute('data-is-user') === '1';
        const healed = callbacks.onPortraitError?.({ failedUrl: curSrc, charName, isUser, imgEl });
        const fb = healed?.url || imgEl.getAttribute('data-fallback-src') || '';
        if (imgEl.classList.contains('nyp-head-art-img') || imgEl.classList.contains('nyp-hud-bleed-img')) {
          if (healed?.url && healed.sourceType !== 'fallback' && healed.url !== curSrc) {
            imgEl.setAttribute('src', healed.url);
          } else {
            imgEl.style.display = 'none';
          }
          return;
        }
        if (fb && curSrc !== fb) {
          imgEl.setAttribute('src', fb);
        }
        if (imgEl.classList.contains('nyp-char-art-img') && (!healed || healed.sourceType === 'fallback')) {
          imgEl.closest?.('.nyp-char-row')?.classList.add('is-no-art');
        }
      });
    });
    scope.querySelectorAll('.nyp-circle-avatar-btn').forEach((btn) => {
      if (btn.dataset.nypZoomBound === '1') return;
      btn.dataset.nypZoomBound = '1';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const img = btn.querySelector('img');
        callbacks.onAvatarZoom?.({
          charName: btn.getAttribute('data-char-name') || '',
          isUser: btn.getAttribute('data-is-user') === '1',
          url: img?.getAttribute('src') || btn.getAttribute('data-portrait-url') || '',
          fallbackUrl: btn.getAttribute('data-fallback-url') || '',
          sourceLabel: btn.getAttribute('data-portrait-source') || '',
          title: btn.getAttribute('data-char-title') || '',
          sub: btn.getAttribute('data-char-sub') || '',
          lore: btn.getAttribute('data-char-lore') || '',
        });
      });
    });
  };

  const syncVisionTabShell = (shell) => {
    if (!shell) return;
    const tabBar = shell.querySelector('.nyp-vision-tabs');
    if (!tabBar) return;
    const maxScroll = Math.max(0, tabBar.scrollWidth - tabBar.clientWidth);
    const isOverflowing = maxScroll > 3;
    shell.classList.toggle('is-overflowing', isOverflowing);
    const prevBtn = shell.querySelector('[data-vtab-step="-1"]');
    const nextBtn = shell.querySelector('[data-vtab-step="1"]');
    if (prevBtn) prevBtn.disabled = !isOverflowing || tabBar.scrollLeft <= 2;
    if (nextBtn) nextBtn.disabled = !isOverflowing || tabBar.scrollLeft >= maxScroll - 2;
  };

  const syncAllVisionTabShells = () => {
    if (!leftL2) return;
    leftL2.querySelectorAll('.nyp-vision-tabs-shell').forEach((shell) => syncVisionTabShell(shell));
  };

  const bindLeftL2Events = () => {
    if (!leftL2 || leftL2.dataset.nypL2EventsBound === '1') return;
    leftL2.dataset.nypL2EventsBound = '1';
    bindAvatarAndImgEvents(leftL2);
    leftL2.querySelectorAll('.nyp-rail-item[data-char-key]').forEach((item) => {
      item.addEventListener('click', () => openLeftChar(item.getAttribute('data-char-key') || '', null));
    });
    leftL2.querySelectorAll('[data-nyp-left-back]').forEach((btn) => {
      btn.addEventListener('click', (ev) => { ev.stopPropagation(); closeLeftChar(); });
    });
    leftL2.querySelectorAll('.nyp-char-detail-view').forEach((view) => {
      const charName = view.getAttribute('data-char-name') || '';
      const tabShell = view.querySelector('.nyp-vision-tabs-shell');
      const tabBar = view.querySelector('.nyp-vision-tabs');

      const activateVisionTab = (rawTargetId, activateOpts = {}) => {
        if (!rawTargetId) return false;
        const normalizedTargetId = normalizeExternalVisionTabId(rawTargetId);
        const targetWidgetId = extractExternalWidgetIdFromVisionTab(rawTargetId);
        const tabBtns = Array.from(view.querySelectorAll('.nyp-vision-tab[data-vision-module]'));
        let matchedId = '';
        let activeTabEl = null;
        for (const b of tabBtns) {
          const modId = b.getAttribute('data-vision-module') || '';
          const wid = b.getAttribute('data-l2-widget-id') || '';
          if (
            modId === rawTargetId ||
            modId === normalizedTargetId ||
            (targetWidgetId && wid === targetWidgetId)
          ) {
            matchedId = modId;
            activeTabEl = b;
            break;
          }
        }
        // Handle solo-panel views (data-vision-count="1" without tab bar buttons)
        if (!matchedId && tabBtns.length === 0) {
          const soloPanel = view.querySelector('.nyp-vision-panel[data-vision-panel]');
          if (soloPanel) {
            const pId = soloPanel.getAttribute('data-vision-panel') || '';
            const pWid = soloPanel.getAttribute('data-l2-widget-panel') || '';
            if (
              pId === rawTargetId ||
              pId === normalizedTargetId ||
              (targetWidgetId && pWid === targetWidgetId)
            ) {
              matchedId = pId;
            }
          }
        }
        if (!matchedId) return false;

        view.setAttribute('data-active-vision', matchedId);
        tabBtns.forEach((b) => {
          const match = b === activeTabEl;
          b.classList.toggle('is-active', match);
          b.setAttribute('aria-selected', match ? 'true' : 'false');
        });
        view.querySelectorAll('.nyp-vision-panel[data-vision-panel]').forEach((p) => {
          const pId = p.getAttribute('data-vision-panel') || '';
          const pWid = p.getAttribute('data-l2-widget-panel') || '';
          const match = pId === matchedId || (targetWidgetId && pWid === targetWidgetId);
          p.classList.toggle('is-active', match);
        });
        if (activeTabEl && tabBar && tabBar.scrollWidth > tabBar.clientWidth) {
          const tLeft = activeTabEl.offsetLeft;
          const tRight = tLeft + activeTabEl.offsetWidth;
          if (tLeft < tabBar.scrollLeft) {
            tabBar.scrollLeft = Math.max(0, tLeft - 8);
          } else if (tRight > tabBar.scrollLeft + tabBar.clientWidth) {
            tabBar.scrollLeft = tRight - tabBar.clientWidth + 8;
          }
        }
        syncVisionTabShell(tabShell);
        if (!activateOpts?.silent) {
          callbacks.onVisionTabChange?.(charName, matchedId);
        }
        return true;
      };
      view.__nypActivateVisionTab = activateVisionTab;

      view.querySelectorAll('.nyp-vision-tab[data-vision-module]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          activateVisionTab(tabBtn.getAttribute('data-vision-module') || '');
        });
      });

      if (tabShell && tabBar) {
        tabShell.querySelectorAll('[data-vtab-step]').forEach((stepBtn) => {
          stepBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const dir = Number(stepBtn.getAttribute('data-vtab-step')) || 1;
            const stepPx = Math.max(96, Math.round((tabBar.clientWidth || 180) * 0.65));
            tabBar.scrollBy({ left: dir * stepPx, behavior: reduceMotion ? 'auto' : 'smooth' });
            setTimeout(() => syncVisionTabShell(tabShell), 140);
          });
        });
        tabBar.addEventListener('scroll', () => syncVisionTabShell(tabShell), { passive: true });
        observeWithRafCoalescing(tabBar, () => syncVisionTabShell(tabShell));
      }

      if (tabBar && tabBar.dataset.nypWheelBound !== '1') {
        tabBar.dataset.nypWheelBound = '1';
        tabBar.addEventListener('wheel', (ev) => {
          if (tabBar.scrollWidth <= tabBar.clientWidth) return;
          if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
            ev.preventDefault();
            tabBar.scrollLeft += ev.deltaY;
            syncVisionTabShell(tabShell);
          }
        }, { passive: false });
      }
    });
    leftL2.querySelectorAll('.nyp-orbit-quote, .nyp-orbit-quote-only, .nyp-desc').forEach((qEl) => {
      qEl.addEventListener('click', (ev) => { ev.stopPropagation(); qEl.classList.toggle('is-expanded'); });
    });
    setTimeout(syncAllVisionTabShells, 40);
  };

  const bindRightL2Events = () => {
    if (!rightL2 || rightL2.dataset.nypL2EventsBound === '1') return;
    rightL2.dataset.nypL2EventsBound = '1';
    bindAvatarAndImgEvents(rightL2);
    rightL2.querySelectorAll('[data-nyp-right-back]').forEach((btn) => {
      btn.addEventListener('click', (ev) => { ev.stopPropagation(); closeRightUser(); });
    });
    const scrollEl = rightL2.querySelector('.nyp-user-l2-scroll');
    const filterBtns = rightL2.querySelectorAll('.nyp-qy-filter-btn[data-qy-filter]');
    const ALL_DETAILS_SEL =
      '.nyp-qy-acc, .nyp-qianyuan-cabin, .nyp-kunze-cabin, details.nyp-sys-cabin, .nyp-l2-subfold';

    const getPrimaryDetails = () =>
      Array.from(
        rightL2.querySelectorAll(
          '.nyp-qy-acc:not(.is-filtered-out), .nyp-qianyuan-cabin, .nyp-kunze-cabin, details.nyp-sys-cabin'
        )
      );

    const syncCollapseAllBtnState = () => {
      const openCount = getPrimaryDetails().filter((det) => det.open).length;
      const mode = openCount > 0 ? 'collapse' : 'expand';
      rightL2.querySelectorAll('[data-qy-act="collapse-all"]').forEach((btn) => {
        btn.setAttribute('data-collapse-mode', mode);
        btn.textContent = mode === 'collapse' ? '一键收起' : '一键展开';
        btn.setAttribute('title', mode === 'collapse' ? '一键收起当前所有展开栏' : '一键展开当前可见气运与核心法舱');
      });
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const mode = btn.getAttribute('data-qy-filter') || 'all';
        filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        rightL2.querySelectorAll('.nyp-qy-acc[data-qy-key]').forEach((card) => {
          const isTrue = card.getAttribute('data-qy-true') === '1';
          const isAct = card.getAttribute('data-qy-active') === '1';
          const show = mode === 'all' || (mode === 'true' && isTrue) || (mode === 'active' && isAct);
          card.classList.toggle('is-filtered-out', !show);
        });
        if (scrollEl) {
          const maxTop = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
          if (scrollEl.scrollTop > maxTop) scrollEl.scrollTop = maxTop;
        }
        syncCollapseAllBtnState();
        callbacks.onQyFilterChange?.(mode);
        setTimeout(syncAllRails, 20);
      });
    });

    // Explicit <summary> click takeover for ALL Right L2 <details> so collapsing/expanding
    // never gets blocked by ShadowDOM/ST host event quirks, while ignoring inner action buttons
    // and never conflicting with native keyboard activation.
    const emitDetailsOpenState = (det, openState) => {
      if (det.classList.contains('nyp-qy-acc')) {
        callbacks.onQyToggle?.(det.getAttribute('data-qy-key') || '', openState);
      } else if (det.classList.contains('nyp-qianyuan-cabin') || det.classList.contains('nyp-kunze-cabin')) {
        callbacks.onDaoBodyToggle?.(openState);
      } else if (det.matches('details.nyp-sys-cabin')) {
        callbacks.onSysCabinToggle?.(openState);
      } else if (det.classList.contains('nyp-l2-subfold')) {
        const kind = det.getAttribute('data-subfold') || '';
        if (kind) callbacks.onSubfoldToggle?.(kind, openState);
      }
    };

    rightL2.querySelectorAll(ALL_DETAILS_SEL).forEach((det) => {
      det._nypLastOpen = Boolean(det.open);
      const notifyIfChanged = () => {
        const curOpen = Boolean(det.open);
        if (det._nypLastOpen === curOpen) return;
        det._nypLastOpen = curOpen;
        emitDetailsOpenState(det, curOpen);
        syncCollapseAllBtnState();
        setTimeout(syncAllRails, 30);
      };
      const summaryEl = det.querySelector(':scope > summary') || det.querySelector('summary');
      if (summaryEl) {
        summaryEl.addEventListener('click', (ev) => {
          if (ev.target && typeof ev.target.closest === 'function') {
            if (ev.target.closest('button, a, input, select, textarea')) return;
          }
          ev.preventDefault();
          ev.stopPropagation();
          det.open = !det.open;
          notifyIfChanged();
        });
      }
      det.addEventListener('toggle', () => {
        notifyIfChanged();
      });
    });

    // Right L2 Smart Bidirectional "一键收起 <-> 一键展开" button
    rightL2.querySelectorAll('[data-qy-act="collapse-all"]').forEach((collapseBtn) => {
      collapseBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const primaryDetails = getPrimaryDetails();
        const anyOpen = primaryDetails.some((det) => det.open);
        if (anyOpen) {
          rightL2.querySelectorAll(ALL_DETAILS_SEL).forEach((det) => {
            if (det.open) det.open = false;
            det._nypLastOpen = false;
          });
          callbacks.onCollapseAllRight?.();
        } else {
          const expandedKeys = [];
          let daoBodyOpen = false;
          let sysCabinOpen = false;
          primaryDetails.forEach((det) => {
            if (!det.open) det.open = true;
            det._nypLastOpen = true;
            if (det.classList.contains('nyp-qy-acc')) {
              const key = det.getAttribute('data-qy-key') || '';
              if (key) expandedKeys.push(key);
            } else if (det.classList.contains('nyp-qianyuan-cabin') || det.classList.contains('nyp-kunze-cabin')) {
              daoBodyOpen = true;
            } else if (det.matches('details.nyp-sys-cabin')) {
              sysCabinOpen = true;
            }
          });
          callbacks.onExpandAllRight?.({ qyKeys: expandedKeys, daoBodyOpen, sysCabinOpen });
        }
        syncCollapseAllBtnState();
        setTimeout(syncAllRails, 30);
      });
    });

    // System Pivot Cabin tabs
    const sysCabin = rightL2.querySelector('details.nyp-sys-cabin');
    if (sysCabin) {
      sysCabin.querySelectorAll('.nyp-sys-tab[data-sys-fortune]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const fName = tabBtn.getAttribute('data-sys-fortune') || '';
          sysCabin.querySelectorAll('.nyp-sys-tab[data-sys-fortune]').forEach((b) => {
            const match = b.getAttribute('data-sys-fortune') === fName;
            b.classList.toggle('is-active', match);
            b.setAttribute('aria-selected', match ? 'true' : 'false');
          });
          sysCabin.querySelectorAll('.nyp-sys-panel[data-sys-panel]').forEach((p) => {
            p.classList.toggle('is-active', p.getAttribute('data-sys-panel') === fName);
          });
          callbacks.onSysFortuneSelect?.(fName);
          setTimeout(syncAllRails, 20);
        });
      });
    }

    // Right L2 Dynamic Micro-Tab Bar (34px single-line Keep-Alive switching)
    const userTabBar = rightL2.querySelector('.nyp-user-l2-tabs');
    const qiyunWrap = rightL2.querySelector('.nyp-user-l2-qiyun-wrap');
    const widgetStage = rightL2.querySelector('.nyp-user-l2-widget-stage');
    const activateUserL2Tab = (rawTabId, opts = {}) => {
      clearFlip('right');
      const targetId = String(rawTabId || 'qiyun').trim() || 'qiyun';
      const tabBtns = rightL2.querySelectorAll('.nyp-user-l2-tab[data-user-l2-tab]');
      let matchedBtn = null;
      tabBtns.forEach((b) => {
        const isMatch = b.getAttribute('data-user-l2-tab') === targetId;
        if (isMatch) matchedBtn = b;
      });
      const resolvedId = matchedBtn ? targetId : 'qiyun';
      tabBtns.forEach((b) => {
        const isMatch = b.getAttribute('data-user-l2-tab') === resolvedId;
        b.classList.toggle('is-active', isMatch);
        b.setAttribute('aria-selected', isMatch ? 'true' : 'false');
        if (isMatch && userTabBar && userTabBar.scrollWidth > userTabBar.clientWidth) {
          const tLeft = b.offsetLeft;
          const tRight = tLeft + b.offsetWidth;
          if (tLeft < userTabBar.scrollLeft) userTabBar.scrollLeft = Math.max(0, tLeft - 8);
          else if (tRight > userTabBar.scrollLeft + userTabBar.clientWidth) {
            userTabBar.scrollLeft = tRight - userTabBar.clientWidth + 8;
          }
        }
      });

      const isWidgetTab = resolvedId !== 'qiyun';
      const shouldFold = isWidgetTab && matchedBtn?.getAttribute('data-fold-header') === '1';
      if (qiyunWrap) {
        qiyunWrap.classList.toggle('is-folded', shouldFold);
      }
      if (widgetStage) {
        widgetStage.classList.toggle('has-active-widget', isWidgetTab);
        widgetStage.querySelectorAll('.nyp-user-l2-widget-slot[data-user-widget-slot]').forEach((slot) => {
          slot.classList.toggle('is-active', isWidgetTab && slot.getAttribute('data-user-widget-slot') === resolvedId);
        });
      }
      if (scrollEl && !opts.preserveScroll) {
        scrollEl.scrollTop = 0;
      }
      if (!opts.silent) {
        callbacks.onUserL2TabChange?.(resolvedId);
      }
      setTimeout(syncAllRails, 20);
      return resolvedId;
    };
    if (userTabBar) {
      userTabBar.querySelectorAll('.nyp-user-l2-tab[data-user-l2-tab]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          activateUserL2Tab(tabBtn.getAttribute('data-user-l2-tab') || 'qiyun');
        });
      });
      userTabBar.addEventListener(
        'wheel',
        (ev) => {
          if (userTabBar.scrollWidth <= userTabBar.clientWidth) return;
          if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
            ev.preventDefault();
            userTabBar.scrollLeft += ev.deltaY;
          }
        },
        { passive: false }
      );
    }
    rightL2.querySelectorAll('[data-qy-jump-widget]').forEach((jumpBtn) => {
      jumpBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const targetWidgetId = jumpBtn.getAttribute('data-qy-jump-widget') || '';
        if (targetWidgetId) {
          activateUserL2Tab(targetWidgetId);
        }
      });
    });

    if (wrap) {
      wrap.__nypActivateUserL2Tab = activateUserL2Tab;
    }

    syncCollapseAllBtnState();
    syncRightRailFn = bindVerticalRail(rightL2.querySelector('.nyp-vrail-right'), scrollEl);
  };

  const hydrateSide = (side) => {
    const l2El = side === 'left' ? leftL2 : rightL2;
    if (!l2El || l2El.dataset.nypHydrated === '1') return false;
    const tpl =
      l2El.querySelector('template.nyp-l2-tpl') ||
      l2El.parentElement?.querySelector(`template.nyp-l2-tpl[data-nyp-tpl="${side}"]`) ||
      l2El.parentElement?.querySelector('template.nyp-l2-tpl');
    if (tpl?.content) {
      l2El.appendChild(tpl.content.cloneNode(true));
      tpl.remove();
    }
    l2El.dataset.nypHydrated = '1';
    if (side === 'left') bindLeftL2Events();
    else bindRightL2Events();
    callbacks.onL2Hydrated?.(side);
    return true;
  };

  const getDefaultCharKey = () => {
    const saved = leftPane?.getAttribute('data-active-char');
    if (saved) return saved;
    return leftPane?.querySelector('.nyp-char-row[data-char-key]')?.getAttribute('data-char-key') || '';
  };

  let switchSeq = 0;

  const cancelSwitchClass = (el) => {
    if (!el) return;
    if (el._nypSwitchRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(el._nypSwitchRaf);
      el._nypSwitchRaf = 0;
    }
    if (el._nypSwitchTimer) {
      clearTimeout(el._nypSwitchTimer);
      el._nypSwitchTimer = null;
    }
    el.classList.remove('is-switching');
  };

  const clearAllLeftSwitchClasses = () => {
    switchSeq += 1;
    if (!leftL2) return;
    leftL2.querySelectorAll('.nyp-char-l2-head, .nyp-char-detail-view').forEach((el) => cancelSwitchClass(el));
  };

  const scheduleSwitchClass = (el, seq) => {
    if (!el) return;
    cancelSwitchClass(el);
    // Force synchronous reflow so rapid side-rail clicks cleanly restart keyframes without truncation
    void el.offsetWidth;
    const arm = () => {
      if (seq !== switchSeq) return;
      el.classList.add('is-switching');
      el._nypSwitchTimer = setTimeout(() => {
        el._nypSwitchTimer = null;
        if (seq !== switchSeq) return;
        el.classList.remove('is-switching');
      }, 240);
    };
    if (typeof requestAnimationFrame === 'function') {
      el._nypSwitchRaf = requestAnimationFrame(() => {
        el._nypSwitchRaf = 0;
        arm();
      });
    } else {
      arm();
    }
  };

  const activateCharNodes = (charKey, animateSwitch) => {
    if (!leftPane || !leftL2 || !charKey) return;
    const seq = ++switchSeq;
    const shouldAnimate = Boolean(animateSwitch) && !isReducedMotion();
    const prevActiveView = leftL2.querySelector('.nyp-char-detail-view.is-active');
    const prevCharKey = prevActiveView?.getAttribute('data-char-key') || '';
    const isSwitchingChar = Boolean(prevCharKey && prevCharKey !== charKey);
    let stickyWidgetId = '';
    if (isSwitchingChar && prevActiveView) {
      const prevActiveTab = prevActiveView.querySelector('.nyp-vision-tab.is-active');
      const prevActivePanel = prevActiveView.querySelector('.nyp-vision-panel.is-active');
      const rawWid =
        prevActiveTab?.getAttribute('data-l2-widget-id') ||
        prevActivePanel?.getAttribute('data-l2-widget-panel') ||
        extractExternalWidgetIdFromVisionTab(
          prevActiveTab?.getAttribute('data-vision-module') ||
            prevActivePanel?.getAttribute('data-vision-panel') ||
            prevActiveView.getAttribute('data-active-vision') ||
            ''
        );
      stickyWidgetId = String(rawWid || '').trim();
    }

    leftPane.setAttribute('data-active-char', charKey);
    leftL2.querySelectorAll('.nyp-char-l2-head').forEach((head) => {
      const match = head.getAttribute('data-char-key') === charKey;
      head.classList.toggle('is-active', match);
      cancelSwitchClass(head);
      if (match && shouldAnimate) scheduleSwitchClass(head, seq);
    });
    leftL2.querySelectorAll('.nyp-char-detail-view').forEach((view) => {
      const match = view.getAttribute('data-char-key') === charKey;
      view.classList.toggle('is-active', match);
      cancelSwitchClass(view);
      if (match) {
        const bodyEl = view.querySelector('.nyp-char-l2-body');
        if (bodyEl) bodyEl.scrollTop = 0;

        let resolvedVisionId = '';
        if (stickyWidgetId) {
          const keptSticky = Boolean(
            view.__nypActivateVisionTab?.(`widget:${stickyWidgetId}`, { silent: true })
          );
          if (keptSticky) {
            resolvedVisionId =
              view.getAttribute('data-active-vision') || `widget:${stickyWidgetId}`;
          } else {
            // New character does not pass this plugin's canShow gate -> fall back cleanly
            const tabs = view.querySelectorAll('.nyp-vision-tab[data-vision-module]');
            if (tabs.length > 0) {
              const firstId = tabs[0].getAttribute('data-vision-module') || '';
              if (firstId) {
                view.__nypActivateVisionTab?.(firstId, { silent: true });
                resolvedVisionId = firstId;
              }
            }
          }
        }

        // Guarantee at least one vision tab/panel is active if tabs exist
        const tabs = view.querySelectorAll('.nyp-vision-tab[data-vision-module]');
        if (tabs.length > 0 && !view.querySelector('.nyp-vision-tab.is-active')) {
          const firstId = tabs[0].getAttribute('data-vision-module') || '';
          tabs[0].classList.add('is-active');
          tabs[0].setAttribute('aria-selected', 'true');
          view.setAttribute('data-active-vision', firstId);
          view.querySelectorAll('.nyp-vision-panel[data-vision-panel]').forEach((p) => {
            p.classList.toggle('is-active', p.getAttribute('data-vision-panel') === firstId);
          });
          resolvedVisionId = firstId;
        }
        if (!resolvedVisionId) {
          resolvedVisionId =
            view.querySelector('.nyp-vision-tab.is-active')?.getAttribute('data-vision-module') ||
            view.querySelector('.nyp-vision-panel.is-active')?.getAttribute('data-vision-panel') ||
            view.getAttribute('data-active-vision') ||
            '';
        }
        if (shouldAnimate) scheduleSwitchClass(view, seq);
        callbacks.onCharActiveChange?.(view.getAttribute('data-char-name') || '', charKey, {
          charActivated: true,
          visionId: resolvedVisionId,
        });
      }
    });
    leftL2.querySelectorAll('.nyp-rail-item').forEach((item) => {
      item.classList.toggle('is-active', item.getAttribute('data-char-key') === charKey);
    });
    syncAllRails();
    setTimeout(syncAllVisionTabShells, 30);
  };

  const findLeftL1RowByKey = (charKey) => {
    if (!leftL1 || !charKey) return null;
    const rows = leftL1.querySelectorAll('.nyp-char-row[data-char-key]');
    for (const r of rows) {
      if (r.getAttribute('data-char-key') === charKey) return r;
    }
    return null;
  };

  const resolveLeftL1Anchor = (rowEl) => {
    if (!rowEl || rowEl.classList.contains('is-presence-hidden') || rowEl.classList.contains('is-no-art')) {
      return null;
    }
    const artBox = rowEl.querySelector('.nyp-char-art-box');
    const artImg = artBox?.querySelector('.nyp-char-art-img');
    const src = artImg?.currentSrc || artImg?.getAttribute('src') || '';
    if (!artBox || !artImg || !src || artImg.style?.display === 'none' || isCrestPlaceholderSrc(src)) {
      return null;
    }
    return {
      anchorEl: artBox,
      imgEl: artImg,
      mediaSource: { kind: 'image', src },
      l1BorderRadius: resolveLeftRowRightRadius(rowEl),
      l1FullPoster: isLeftRowFullPoster(rowEl),
      objectPosition: readComputedObjectPosition(artImg),
    };
  };

  const resolveLeftL2Anchor = (charKey) => {
    if (!leftL2) return null;
    let activeHead = leftL2.querySelector('.nyp-char-l2-head.is-active');
    if (!activeHead && charKey) {
      const heads = leftL2.querySelectorAll('.nyp-char-l2-head[data-char-key]');
      for (const h of heads) {
        if (h.getAttribute('data-char-key') === charKey) { activeHead = h; break; }
      }
    }
    const btn = activeHead?.querySelector('.nyp-circle-avatar-btn');
    const img = btn?.querySelector('.nyp-circle-avatar-img');
    if (!btn || !img) return null;
    const src = img.currentSrc || img.getAttribute('src') || btn.getAttribute('data-portrait-url') || '';
    if (!src || img.style?.display === 'none' || isCrestPlaceholderSrc(src)) return null;
    return {
      anchorEl: btn,
      imgEl: img,
      mediaSource: { kind: 'image', src },
      objectPosition: readComputedObjectPosition(img),
    };
  };

  const resolveRightAnchors = () => {
    const artWrap = rightL1?.querySelector('.nyp-user-l1-art-wrap') || null;
    const artImg = artWrap?.querySelector('.nyp-user-l1-img') || null;
    const avatarBtn = rightL2?.querySelector('.nyp-user-l2-head .nyp-circle-avatar-btn') || null;
    const avatarImg = avatarBtn?.querySelector('.nyp-circle-avatar-img') || null;
    const src =
      artImg?.currentSrc ||
      artImg?.getAttribute('src') ||
      avatarImg?.currentSrc ||
      avatarImg?.getAttribute('src') ||
      avatarBtn?.getAttribute('data-portrait-url') ||
      '';
    if (
      !artWrap ||
      !artImg ||
      !avatarBtn ||
      !avatarImg ||
      !src ||
      artImg.style?.display === 'none' ||
      isCrestPlaceholderSrc(src)
    ) {
      return null;
    }
    return {
      l1El: artWrap,
      l1ImgEl: artImg,
      l2El: avatarBtn,
      l2ImgEl: avatarImg,
      mediaSource: { kind: 'image', src },
      l1ObjectPosition: readComputedObjectPosition(artImg),
      l2ObjectPosition: readComputedObjectPosition(avatarImg),
    };
  };

  const alignLeftL1RowIntoView = (rowEl) => {
    const scrollEl = leftPane?.querySelector('.nyp-left-l1-wrap');
    if (!scrollEl || !rowEl || rowEl.classList.contains('is-presence-hidden')) return;
    const viewH = scrollEl.clientHeight;
    if (viewH < 40) return;
    const rowTop = rowEl.offsetTop;
    const rowBot = rowTop + rowEl.offsetHeight;
    const viewTop = scrollEl.scrollTop;
    const viewBot = viewTop + viewH;
    if (rowTop < viewTop + 6 || rowBot > viewBot - 6) {
      const desired = Math.max(0, rowTop - Math.round((viewH - rowEl.offsetHeight) / 2));
      // Enforce instant synchronous scrollTop write & layout flush before getBoundingClientRect()
      const prevBehavior = scrollEl.style.scrollBehavior;
      if (prevBehavior && prevBehavior !== 'auto') scrollEl.style.scrollBehavior = 'auto';
      scrollEl.scrollTop = desired;
      void scrollEl.offsetHeight;
      if (prevBehavior && prevBehavior !== 'auto') scrollEl.style.scrollBehavior = prevBehavior;
      syncLeftRail();
    }
  };

  const openLeftChar = (charKey, sourceRowEl, opts = {}) => {
    if (!leftPane || !leftL2) return;
    const key = charKey || getDefaultCharKey();
    if (!key) return;
    const immediate = Boolean(opts.immediate);
    const hydrated = hydrateSide('left');
    warmDecodeHeadPortraits(leftL2);
    if (leftPane.classList.contains('is-left-open')) {
      clearFlip('left');
      if (leftPane.getAttribute('data-active-char') !== key) activateCharNodes(key, !immediate);
      return;
    }
    const mobile = isNarrowMobile();
    if (mobile && rightPane?.classList.contains('is-right-open')) closeRightUser({ immediate });
    const seq = ++animSeq.left;
    clearFlip('left');
    activateCharNodes(key, false);
    if (!opts.preserveScroll) {
      const activeBody = leftL2.querySelector('.nyp-char-detail-view.is-active .nyp-char-l2-body');
      if (activeBody) activeBody.scrollTop = 0;
    }
    if (hydrated && !immediate) {
      void leftL2.offsetWidth;
    }
    if (!mobile && !immediate) {
      const rowEl = sourceRowEl || findLeftL1RowByKey(key);
      const l1Anchor = resolveLeftL1Anchor(rowEl);
      const l2Anchor = resolveLeftL2Anchor(key);
      if (l1Anchor && l2Anchor) {
        const leftScrollEl = leftPane.querySelector('.nyp-left-l1-wrap');
        const clipViewportRect = leftScrollEl ? getPaneRelRect(leftPane, leftScrollEl) : null;
        runPortraitFlipMorph({
          pane: leftPane,
          side: 'left',
          direction: 'l1-to-l2',
          fromEl: l1Anchor.anchorEl,
          toEl: l2Anchor.anchorEl,
          l2ImgEl: l2Anchor.imgEl,
          mediaSource: l1Anchor.mediaSource,
          l1BorderRadius: l1Anchor.l1BorderRadius,
          l1FullPoster: Boolean(l1Anchor.l1FullPoster),
          l1ObjectPosition: l1Anchor.objectPosition,
          l2ObjectPosition: l2Anchor.objectPosition,
          clipViewportRect,
        });
      }
    }
    leftPane.classList.add('is-left-open');
    if (!mobile && leftL1) applyLayerState(leftL1, false, 'left', seq, immediate);
    applyLayerState(leftL2, true, 'left', seq, immediate);
    syncStageClasses();
    callbacks.onPaneOpenChange?.('left', true);
  };

  const closeLeftChar = (opts = {}) => {
    if (!leftPane || !leftL2 || !leftPane.classList.contains('is-left-open')) return;
    const immediate = Boolean(opts.immediate);
    const mobile = isNarrowMobile();
    const seq = ++animSeq.left;
    clearFlip('left');
    clearAllLeftSwitchClasses();
    if (!mobile && !immediate) {
      const activeKey = leftPane.getAttribute('data-active-char') || getDefaultCharKey();
      const targetRow = findLeftL1RowByKey(activeKey);
      if (targetRow && !targetRow.classList.contains('is-presence-hidden')) {
        alignLeftL1RowIntoView(targetRow);
        const l1Anchor = resolveLeftL1Anchor(targetRow);
        const l2Anchor = resolveLeftL2Anchor(activeKey);
        if (l1Anchor && l2Anchor) {
          const leftScrollEl = leftPane.querySelector('.nyp-left-l1-wrap');
          const clipViewportRect = leftScrollEl ? getPaneRelRect(leftPane, leftScrollEl) : null;
          runPortraitFlipMorph({
            pane: leftPane,
            side: 'left',
            direction: 'l2-to-l1',
            fromEl: l2Anchor.anchorEl,
            toEl: l1Anchor.anchorEl,
            l2ImgEl: l2Anchor.imgEl,
            mediaSource: l1Anchor.mediaSource,
            l1BorderRadius: l1Anchor.l1BorderRadius,
            l1FullPoster: Boolean(l1Anchor.l1FullPoster),
            l1ObjectPosition: l1Anchor.objectPosition,
            l2ObjectPosition: l2Anchor.objectPosition,
            clipViewportRect,
          });
        }
      }
    }
    leftPane.classList.remove('is-left-open');
    applyLayerState(leftL2, false, 'left', seq, immediate);
    if (!mobile && leftL1) applyLayerState(leftL1, true, 'left', seq, immediate);
    syncStageClasses();
    callbacks.onPaneOpenChange?.('left', false);
    setTimeout(syncAllRails, 40);
  };

  const openRightUser = (opts = {}) => {
    if (!rightPane || !rightL2) return;
    const immediate = Boolean(opts.immediate);
    const preserveScroll = Boolean(opts.preserveScroll);
    const hydrated = hydrateSide('right');
    warmDecodeHeadPortraits(rightL2);
    if (rightPane.classList.contains('is-right-open')) {
      clearFlip('right');
      if (!preserveScroll) {
        const rightScroll = rightL2.querySelector('.nyp-user-l2-scroll');
        if (rightScroll) rightScroll.scrollTop = 0;
      }
      return;
    }
    const mobile = isNarrowMobile();
    if (mobile && leftPane?.classList.contains('is-left-open')) closeLeftChar({ immediate });
    const seq = ++animSeq.right;
    clearFlip('right');
    if (!preserveScroll) {
      const rightScroll = rightL2.querySelector('.nyp-user-l2-scroll');
      if (rightScroll) rightScroll.scrollTop = 0;
    }
    if (hydrated && !immediate) {
      void rightL2.offsetWidth;
    }
    if (!mobile && !immediate) {
      const rightAnchors = resolveRightAnchors();
      if (rightAnchors) {
        runPortraitFlipMorph({
          pane: rightPane,
          side: 'right',
          direction: 'l1-to-l2',
          fromEl: rightAnchors.l1El,
          toEl: rightAnchors.l2El,
          l2ImgEl: rightAnchors.l2ImgEl,
          mediaSource: rightAnchors.mediaSource,
          l1BorderRadius: '0px 0px 0px 0px',
          l1ObjectPosition: rightAnchors.l1ObjectPosition,
          l2ObjectPosition: rightAnchors.l2ObjectPosition,
        });
      }
    }
    rightPane.classList.add('is-right-open');
    if (!mobile && rightL1) applyLayerState(rightL1, false, 'right', seq, immediate);
    applyLayerState(rightL2, true, 'right', seq, immediate);
    syncStageClasses();
    callbacks.onPaneOpenChange?.('right', true);
    if (!preserveScroll) {
      const rightScroll = rightL2.querySelector('.nyp-user-l2-scroll');
      if (rightScroll) {
        rightScroll.scrollTop = 0;
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => {
            if (rightScroll) rightScroll.scrollTop = 0;
            syncAllRails();
          });
        }
      }
    }
    setTimeout(syncAllRails, 50);
  };

  const closeRightUser = (opts = {}) => {
    if (!rightPane || !rightL2 || !rightPane.classList.contains('is-right-open')) return;
    const immediate = Boolean(opts.immediate);
    const mobile = isNarrowMobile();
    const seq = ++animSeq.right;
    clearFlip('right');
    if (!mobile && !immediate) {
      const rightAnchors = resolveRightAnchors();
      if (rightAnchors) {
        runPortraitFlipMorph({
          pane: rightPane,
          side: 'right',
          direction: 'l2-to-l1',
          fromEl: rightAnchors.l2El,
          toEl: rightAnchors.l1El,
          l2ImgEl: rightAnchors.l2ImgEl,
          mediaSource: rightAnchors.mediaSource,
          l1BorderRadius: '0px 0px 0px 0px',
          l1ObjectPosition: rightAnchors.l1ObjectPosition,
          l2ObjectPosition: rightAnchors.l2ObjectPosition,
        });
      }
    }
    rightPane.classList.remove('is-right-open');
    applyLayerState(rightL2, false, 'right', seq, immediate);
    if (!mobile && rightL1) applyLayerState(rightL1, true, 'right', seq, immediate);
    syncStageClasses();
    callbacks.onPaneOpenChange?.('right', false);
  };

  bindAvatarAndImgEvents(stage);
  leftPane?.querySelectorAll('.nyp-char-row[data-char-key]').forEach((row) => {
    row.addEventListener('click', () => openLeftChar(row.getAttribute('data-char-key') || '', row));
  });
  const applyLeftL1PresenceFilter = (mode) => {
    const nextMode = mode === 'present' || mode === 'away' ? mode : 'all';
    leftPane?.querySelectorAll('.nyp-l1-filter-btn[data-l1-presence]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-l1-presence') === nextMode);
    });
    let visibleCount = 0;
    leftPane?.querySelectorAll('.nyp-char-row[data-presence]').forEach((row) => {
      const p = row.getAttribute('data-presence') || 'away';
      const show = nextMode === 'all' || p === nextMode;
      row.classList.toggle('is-presence-hidden', !show);
      if (show) visibleCount += 1;
    });
    const emptyEl = leftPane?.querySelector('.nyp-l1-filter-empty');
    if (emptyEl) emptyEl.style.display = visibleCount === 0 ? '' : 'none';
    const leftScroll = leftPane?.querySelector('.nyp-left-l1-wrap');
    if (leftScroll) leftScroll.scrollTop = 0;
    syncLeftVisibleCharsMode();
    syncLeftRail();
    callbacks.onPresenceFilterChange?.(nextMode);
    setTimeout(syncAllRails, 20);
  };
  leftPane?.querySelectorAll('.nyp-l1-filter-btn[data-l1-presence]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      applyLeftL1PresenceFilter(btn.getAttribute('data-l1-presence') || 'all');
    });
  });
  const userL1 = rightPane?.querySelector('.nyp-user-l1');
  if (userL1) {
    userL1.addEventListener('click', () => openRightUser());
    userL1.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openRightUser(); }
    });
  }
  backdrop?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!isNarrowMobile()) return;
    if (leftPane?.classList.contains('is-left-open')) openRightUser();
    else if (rightPane?.classList.contains('is-right-open')) openLeftChar(getDefaultCharKey(), null);
  });

  if (wrap) {
    wrap.__nypHydrateSide = hydrateSide;
    wrap.__nypOpenLeftChar = openLeftChar;
    wrap.__nypCloseLeftChar = closeLeftChar;
    wrap.__nypOpenRightUser = openRightUser;
    wrap.__nypCloseRightUser = closeRightUser;
    wrap.__nypActivateCharByName = (charName, visionModuleId = '', opts = {}) => {
      hydrateSide('left');
      let targetKey = '';
      if (charName) {
        const views = leftL2?.querySelectorAll('.nyp-char-detail-view[data-char-name]') || [];
        for (const v of views) {
          if (v.getAttribute('data-char-name') === charName) {
            targetKey = v.getAttribute('data-char-key') || '';
            break;
          }
        }
      }
      if (!targetKey) targetKey = getDefaultCharKey();
      if (!targetKey) return false;
      openLeftChar(targetKey, null, opts);
      if (visionModuleId) {
        const activeView = leftL2?.querySelector(`.nyp-char-detail-view[data-char-key="${CSS?.escape ? CSS.escape(targetKey) : targetKey.replace(/"/g, '\\"')}"]`) ||
          leftL2?.querySelector('.nyp-char-detail-view.is-active');
        activeView?.__nypActivateVisionTab?.(visionModuleId);
      }
      return true;
    };
    wrap.__nypSyncRails = syncAllRails;
    wrap.__nypSyncLeftVisibleMode = syncLeftVisibleCharsMode;
    wrap.__nypCancelFlip = (side) => {
      if (side === 'left' || side === 'right') clearFlip(side);
      else { clearFlip('left'); clearFlip('right'); }
    };
    wrap.__nypDestroy = () => {
      clearFlip('left');
      clearFlip('right');
      clearAllLeftSwitchClasses();
      cancelLayerTransition(leftL1);
      cancelLayerTransition(leftL2);
      cancelLayerTransition(rightL1);
      cancelLayerTransition(rightL2);
      for (const rafId of pendingObserverRafs) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      }
      pendingObserverRafs.clear();
      for (const ro of railObservers) {
        try { ro.disconnect(); } catch {}
      }
      railObservers.length = 0;
    };
  }
  setTimeout(syncAllRails, 60);
}
