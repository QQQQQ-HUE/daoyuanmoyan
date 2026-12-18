/**
 * Isomorphic Verbatim v0.28 Dual-Pane Mystic Eye HUD Renderer (`hudRenderer.js`, v1.3.0).
 *
 * Unifies Real SillyTavern Native Extension AND AI Studio Sandbox Preview on ONE exact runtime:
 *  - Identical expand/collapse state machine (`openFloatingDrawer` / `closeFloatingDrawer` + `--nyp-origin-x/y` radial zoom)
 *  - Identical dual-device physically isolated Pointer drag engine (Desktop free drag + Mobile 42px snap-to-edge `side/yRatio`)
 *  - Strict opposite-side inline geometry & `visualViewport` (`--nyp-vvh` / `--nyp-vv-top`) cleanup on mode flip
 *  - Incremental `data-nyp-hud-sig` (incl. `portraitRev`) + in-place portrait hot-patch + full L2 state/scroll preservation
 *  - Full Five-Layer Portrait Engine & 6-action Interactive Lightbox (lossless `.webp`, 12-tile picker, URL bind, batch pack)
 *  - 80 Char L2 + 67 User L2 sub-instruments, Spirit-Pet universal keep + zero erotic leak, ZERO chat-input writes!
 */

import {
  getExtraApiProviderLabel,
  normalizeExtraApiConfig,
  validateExtraApiCredentials,
} from '../core/extraApiEngine.js';
import {
  CANONICAL_DIFFICULTIES,
  CANONICAL_MAJOR_REALMS,
  canUpgradeDifficulty,
  computeFodderSuccessRate,
  getDifficultyProfile,
  isTrueFortuneName,
} from '../core/fateProgressionEngine.js';
import { SANDBOX_HUD_STORAGE_KEY } from '../core/legacyMigration.js';
import {
  PROMPT_MANAGER_MACROS,
  WIDGET_PROMPT_LIVE_MACROS,
  clonePresetEntriesToBuiltinStack,
  exportPromptManagerConfigJson,
  extractPresetEntries,
  normalizePromptManagerConfig,
  parseTavernPresetObject,
  resetCorePromptEntries,
  resetWidgetPromptToDefault,
  resolveEffectiveWidgetPromptConfig,
} from '../core/promptManager.js';
import {
  EQUIPMENT_SLOT_CONFIG,
  computeHeavenlyDaoEffectiveDc,
  computeRealHeroBonuses,
  extractRealFortuneClauses,
  formatBoundedPct,
  isGenericStatusPlaceholder,
  normalizeHeroQiyunList,
  parseArtifactEquipmentInfo,
  parseRealBoundedPct,
  parseRealDcNumber,
  safeVal,
} from '../core/s012Protocol.js';
import { renderCharDynamicVisionSection } from './charVisionWidgets.js';
import {
  isGenderBenderFemaleTarget,
  resolveFortuneVisionDomains,
  resolveQuadrantCopy,
} from './fortuneUiRegistry.js';
import {
  bindDualPaneInteractions,
  compactRailName,
  extractSealChar,
  renderCharStarOrbitInstrument,
  renderMarkPlaqueHtml,
  renderSymmetricDaoBodyCabin,
  renderUserAstrolabeInstrument,
  renderUserDualRingSvg,
  renderUserEquipmentCabin,
  resolveFavDisplay,
  resolveRailGlowDot,
  resolveUserDualRings,
} from './nypDualPaneCore.js';
import { buildHostFloatingShellCss, buildNypShadowCss } from './nypStyles.js';
import { createPortraitManager } from './portraitManager.js';
import { renderUserSystemPivotCabin } from './userSystemWidgets.js';
import {
  createL2WidgetBridge,
  detectWidgetActiveInput,
  ensureWidgetCssInShadowRoot,
  extractExternalWidgetIdFromVisionTab,
  getL2Widget,
  getL2WidgetCrossRealmLink,
  getL2WidgetDebugForceUnlock,
  getPendingActionBuffersSignature,
  getUnlockedL2Widgets,
  getWidgetPendingBuffer,
  isL2WidgetUnlocked,
  isWidgetFormControlElement,
  listL2Widgets,
  normalizeExternalVisionTabId,
  resolveSupersededFortuneSets,
  setL2WidgetCrossRealmLink,
  setL2WidgetDebugForceUnlock,
  setL2WidgetEnabled,
} from './l2WidgetRegistry.js';

const HOST_STYLE_ID = 'nyp-mvu-floating-host-style';

const HUD_BRAND_CREST_SVG = `<svg class="nyp-hud-crest-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M12 3.5 L20.5 12 L12 20.5 L3.5 12 Z" stroke="#E2C285" stroke-width="1.35" fill="rgba(226,194,133,0.10)"/><path d="M5.5 12 Q12 6.8 18.5 12 Q12 17.2 5.5 12 Z" stroke="#5AD2BA" stroke-width="1.25" fill="rgba(90,210,186,0.12)"/><circle cx="12" cy="12" r="2.2" fill="#E2C285"/></svg>`;

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isVwdTuple(val) {
  return Array.isArray(val) && val.length === 2 && typeof val[1] === 'string';
}

function setVwdPreserving(obj, key, nextVal) {
  if (!obj || typeof obj !== 'object') return;
  const cur = obj[key];
  obj[key] = isVwdTuple(cur) ? [nextVal, cur[1]] : nextVal;
}

function cssAttrEscape(val) {
  const s = String(val ?? '');
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(s);
  }
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ');
}

/**
 * Smart compact display formatter for dual-endpoint HUD topbar meta (location / time / crisis).
 * Always preserves full raw values for `title` tooltips while preventing triple-ellipsis truncation.
 */
export function formatCompactHudMeta(rawLoc, rawTime, rawCrisis, isMobile = false) {
  const fullLoc = String(rawLoc || '玄天界').trim() || '玄天界';
  const fullTime = String(rawTime || '').trim();
  const hasRealTime = Boolean(fullTime && fullTime !== '未知');
  const fullCrisis = String(rawCrisis || '无').trim() || '无';

  const locParts = fullLoc
    .split(/\s*[·•・/／>→]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  let displayLoc = fullLoc;
  if (locParts.length >= 2) {
    const tail2 = locParts.slice(-2).join('·');
    if (isMobile) {
      displayLoc = tail2.length <= 9 ? tail2 : locParts[locParts.length - 1];
    } else if (locParts.length > 2) {
      displayLoc = tail2;
    }
  }

  let displayTime = hasRealTime ? fullTime : '';
  if (hasRealTime) {
    const stripEra = (t) =>
      t
        .replace(/^[^·•・\d]{2,12}[历纪元代朝]\s*[·•・\s]+/, '')
        .replace(/(\d+)\s*年\s*[·•・]\s*(\d+)\s*月/g, '$1年$2月')
        .replace(/(\d+)\s*日\s*[·•・]\s*(\d{1,2})\s*[点时:]\s*(\d{1,2})\s*分?/g, (_, d, h, m) => `${d}日 ${h.padStart(2, '0')}:${m.padStart(2, '0')}`)
        .replace(/(\d{1,2})\s*[点时]\s*(\d{1,2})\s*分?/g, (_, h, m) => `${h.padStart(2, '0')}:${m.padStart(2, '0')}`)
        .replace(/\s*[·•・]\s*/g, ' ')
        .trim();
    if (isMobile) {
      displayTime = stripEra(fullTime) || fullTime;
    } else if (fullTime.length > 20) {
      displayTime = stripEra(fullTime) || fullTime;
    }
  }

  const metaTitlePlain = `${fullLoc}${hasRealTime ? ` · ${fullTime}` : ''} · 危机：${fullCrisis}`;
  return {
    fullLoc,
    fullTime,
    fullCrisis,
    hasRealTime,
    displayLoc,
    displayTime,
    displayCrisis: fullCrisis,
    metaTitlePlain,
  };
}

function highlightMetricsHtml(rawText) {
  const safe = escapeHtml(rawText || '');
  return safe.replace(
    /(Δ?DC(?:\s*[:：≥≤]\s*|\s+)[+-]?\s*\d+(?:~\d+)?|Δ?DC\s*[+-]\s*\d+(?:~\d+)?|[+−-]\d+(?:\.\d+)?(?:~\d+(?:\.\d+)?)?%?|[×x]\d+(?:\.\d+)?(?:~[×x]?\d+(?:\.\d+)?)?|\d+(?:~\d+)?%)/gi,
    '<span class="nyp-num-hl">$1</span>'
  );
}

function classifyQiyunChipTone(chipText) {
  if (/ΔDC|无视|真·/.test(chipText)) return 'is-gold';
  if (/DC|[×x]\d|倍/.test(chipText)) return 'is-violet';
  return '';
}

function computeEffectiveDeltaBadge(curVal, prevVal) {
  if (curVal === null || curVal === undefined || prevVal === null || prevVal === undefined) return '';
  const diff = Math.round(Number(curVal) - Number(prevVal));
  if (!Number.isFinite(diff) || diff === 0) return '';
  return diff > 0
    ? `<span class="nyp-delta-badge is-up">▲+${diff}</span>`
    : `<span class="nyp-delta-badge is-down">▼${diff}</span>`;
}

function lookupPrevBondVal(prevStatData, category, name) {
  if (!prevStatData || typeof prevStatData !== 'object') return null;
  if (category === '道侣') return parseRealBoundedPct(prevStatData?.道侣?.[name]?.亲密);
  if (category === '灵宠') return parseRealBoundedPct(prevStatData?.灵宠?.[name]?.亲密度);
  if (category === '人物') return parseRealBoundedPct(prevStatData?.人物?.[name]?.好感);
  return null;
}

/**
 * Collects & partitions characters from verified `stat_data` branches (`道侣`, `灵宠`, `人物`).
 * Fixes v1.0.0 regression: Spirit Pets are ALWAYS kept regardless of gender filter mode (1:1 v0.28),
 * while strictly stripped of all erotic/taming/desire slots downstream.
 */
export function collectCharactersFromStatData(statData, prevStatData, sidecarData, genderFilterMode, heroGender) {
  const rawList = [];
  const presentMap = sidecarData?.在场 && typeof sidecarData.在场 === 'object' ? sidecarData.在场 : {};
  const latestNames = new Set(
    Array.isArray(sidecarData?.latestFloorNames) && sidecarData.latestFloorNames.length > 0
      ? sidecarData.latestFloorNames
      : Object.keys(presentMap)
  );
  const beautyMap = statData?.绝色榜 && typeof statData.绝色榜 === 'object' ? statData.绝色榜 : {};
  const heroIsFemale = /女|坤|雌|female/i.test(String(heroGender || '')) && !/男/.test(String(heroGender || ''));

  const pushGroup = (record, category, bondKey, bondLabel, appearanceKeys, isDaolv, isSpiritPet) => {
    if (!record || typeof record !== 'object') return;
    for (const [name, obj] of Object.entries(record)) {
      if (!name || name.startsWith('$') || !obj || typeof obj !== 'object') continue;
      const side = presentMap[name] || null;
      const gender = String(safeVal(obj.性别) || side?.性别 || '未知').trim();
      const appearance = appearanceKeys
        .map((k) => String(safeVal(obj[k]) || '').trim())
        .filter((v) => v && v !== '未知' && v !== '无')
        .join(' · ');
      const beauty = beautyMap[name] || null;
      const bondVal = parseRealBoundedPct(obj[bondKey]);
      const prevBondVal = lookupPrevBondVal(prevStatData, category, name);

      rawList.push({
        key: `${category}:${name}`,
        name,
        category,
        isDaolv,
        isSpiritPet,
        gender,
        race: String(safeVal(obj.种族) || (isSpiritPet ? '灵兽' : '人族')).trim(),
        realm: String(safeVal(obj.境界) || '未知').trim(),
        status: String(safeVal(obj.状态) || '正常').trim(),
        relation: isDaolv
          ? '道侣'
          : isSpiritPet
            ? '灵宠'
            : String(safeVal(obj.关系阶段) || '陌生').trim(),
        rolePlain: isDaolv
          ? '道侣'
          : isSpiritPet
            ? String(safeVal(obj.种族) || '灵宠')
            : String(safeVal(obj.头衔) || safeVal(obj.关系阶段) || '修士').trim(),
        bondLabel,
        bondVal,
        bondDeltaHtml: computeEffectiveDeltaBadge(bondVal, prevBondVal),
        personality: String(safeVal(obj.性格) || '').trim(),
        heartVoice: String(safeVal(obj.心声) || side?.状态简评 || '').trim(),
        appearance,
        beautyRank: beauty?.排名 ? `绝色榜·${beauty.排名}` : '',
        beautyLore: beauty ? `${beauty.头衔 || ''} ${beauty.仙姿 || ''}`.trim() : '',
        rawObj: obj,
        sidecar: side,
        inSidecar: Boolean(side && latestNames.has(name)),
        hasSidecarHistory: Boolean(side),
      });
    }
  };

  pushGroup(statData?.道侣, '道侣', '亲密', '亲密', ['外观', '身高'], true, false);
  pushGroup(statData?.灵宠, '灵宠', '亲密度', '亲密度', ['容貌外观'], false, true);
  pushGroup(statData?.人物, '人物', '好感', '好感', ['描述'], false, false);

  const mode = genderFilterMode || 'male-strict-female-bi';
  const filtered = rawList.filter((c) => {
    // 1:1 v0.28 rule: Spirit Pets are ALWAYS kept (never hidden by gender filter)
    if (c.isSpiritPet) return true;
    if (mode === 'all') return true;
    const isFemale = /女|坤|雌|female/i.test(c.gender) || isGenderBenderFemaleTarget(c.rawObj);
    const isMale = /男|乾|雄|male/i.test(c.gender) && !isFemale;
    if (mode === 'female-only') return !isMale;
    if (mode === 'male-strict-female-bi') {
      return heroIsFemale ? true : !isMale;
    }
    if (mode === 'opposite-only') {
      if (heroIsFemale) return !isFemale || c.isDaolv;
      return !isMale;
    }
    return true;
  });

  // `partitionInSceneCharacters`: in-scene characters first, then Daolv, then Spirit Pets, then NPCs
  return filtered.sort((a, b) => {
    if (a.inSidecar !== b.inSidecar) return a.inSidecar ? -1 : 1;
    if (a.hasSidecarHistory !== b.hasSidecarHistory) return a.hasSidecarHistory ? -1 : 1;
    if (a.isDaolv !== b.isDaolv) return a.isDaolv ? -1 : 1;
    if (a.isSpiritPet !== b.isSpiritPet) return a.isSpiritPet ? -1 : 1;
    return (b.bondVal ?? -1) - (a.bondVal ?? -1);
  });
}

function readSandboxHudPrefs() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SANDBOX_HUD_STORAGE_KEY) : null;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSandboxHudPrefs(partial) {
  try {
    if (typeof localStorage === 'undefined') return;
    const next = { ...readSandboxHudPrefs(), ...(partial || {}) };
    localStorage.setItem(SANDBOX_HUD_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function isValidCoordPos(pos) {
  return Boolean(
    pos &&
    typeof pos === 'object' &&
    Number.isFinite(Number(pos.left)) &&
    Number.isFinite(Number(pos.top))
  );
}

function isValidMobileDock(dock) {
  return Boolean(
    dock &&
    typeof dock === 'object' &&
    (dock.side === 'left' || dock.side === 'right') &&
    Number.isFinite(Number(dock.yRatio))
  );
}

/**
 * Clears opposite-side inline geometry & `visualViewport` custom properties on mode transitions
 * (Constraint #2: strict desktop/mobile physical isolation).
 */
export function clearOppositeModeInlineStyles(drawerEl, orbEl, nextMode) {
  const geomProps = ['left', 'top', 'right', 'bottom', 'width', 'height', 'max-height', 'transform'];
  if (drawerEl) {
    for (const prop of geomProps) {
      drawerEl.style.removeProperty(prop);
    }
    if (nextMode === 'desktop') {
      drawerEl.style.removeProperty('--nyp-vvh');
      drawerEl.style.removeProperty('--nyp-vv-top');
    }
  }
  if (orbEl) {
    for (const prop of geomProps) {
      orbEl.style.removeProperty(prop);
    }
    if (nextMode === 'desktop') {
      orbEl.style.removeProperty('--nyp-vvh');
      orbEl.style.removeProperty('--nyp-vv-top');
    }
  }
}

/**
 * Creates the isomorphic v0.28 Dual-Pane Mystic Eye HUD controller.
 * @param {any} hostAdapter
 * @param {{ mountTarget?: HTMLElement | null, embedded?: boolean, forcedDeviceMode?: 'desktop' | 'mobile' | null }} [options]
 */
export function createDaoyuanExtensionHud(hostAdapter, options = {}) {
  const win = typeof window !== 'undefined' ? window : globalThis;
  const doc = win?.document || null;
  const embedded = Boolean(options.embedded && options.mountTarget);
  const mountTarget = options.mountTarget || null;
  let forcedDeviceMode = options.forcedDeviceMode || null;

  let fallbackPortraitMgr = null;
  let lastMissingPortraitRescanAt = 0;

  let hostStyleEl = null;
  let floatingBackdropEl = null;
  let floatingOrbEl = null;
  let floatingDrawerEl = null;
  let shadowRoot = null;
  let activeLightboxEl = null;
  let activeLightboxCleanup = null;
  /** @type {Array<{ id: string, maskEl: HTMLElement, onClose: (() => void) | null, stacked: boolean }>} */
  const subModalStack = [];
  let subModalSeq = 0;
  let subModalEscCleanup = null;
  let shadowRootGuardCleanup = null;
  let deferredPassiveHudRefresh = false;
  let deferredPassivePortraitUpdate = false;
  const deferredPassiveUserWidgetIds = new Set();
  const deferredPassiveCharWidgetKeys = new Set();
  let focusOutFlushTimer = null;
  let isApiPopoverOpen = false;
  let apiPopoverActiveTab = 'api';
  let apiPopoverCleanup = null;
  let apiPopoverModels = [];
  let apiPopoverStatus = { state: 'idle', message: '' };

  /** @type {Map<string, { widget: any, rootEl: HTMLElement, cleanup: (() => void) | null, ctx: any }>} */
  const mountedUserWidgets = new Map();
  /** @type {Map<string, { widget: any, rootEl: HTMLElement, cleanup: (() => void) | null, ctx: any }>} */
  const mountedCharWidgets = new Map();
  /** @type {Map<string, any>} */
  let lastCollectedCharsByName = new Map();

  let hostListenersBound = false;
  let lastDeviceMode = null;
  let lastRenderSig = '';
  let lastSyncedOutputMode = '';
  let lastDrawerOpenedAt = 0;
  let justDraggedUntil = 0;
  let resizeRafId = null;
  let openPrepRaf1 = null;
  let openPrepRaf2 = null;
  let isDrawerOpen = !embedded ? false : true;
  let destroyed = false;

  // Persistent L2 & scroll memory across redraws / portrait updates (Constraint #3 + Clue #2)
  const uiMem = {
    leftL2Open: false,
    rightL2Open: false,
    activeCharKey: '',
    activeCharName: '',
    activeVisionByChar: {},
    activeUserL2Tab: 'qiyun',
    leftL1PresenceFilter: 'all',
    qyFilter: 'all',
    openQyKeys: new Set(),
    daoBodyOpen: false,
    equipFoldOpen: true,
    sysCabinOpen: false,
    restrictedFoldOpen: false,
    jadeSpiritFoldOpen: false,
    activeSysFortune: '',
    leftL1ScrollTop: 0,
    leftL2ScrollTop: 0,
    rightL2ScrollTop: 0,
  };

  // Sandbox keeps its own isolated coordinate storage key (`nyp_daoyuan_sandbox_hud_v1`)
  const sandboxState = embedded
    ? {
        drawerOpen: true,
        mobileOrbDock: { side: 'right', yRatio: 0.72 },
        desktopOrbPos: null,
        desktopDrawerPos: null,
        ...readSandboxHudPrefs(),
      }
    : null;

  if (embedded && sandboxState && typeof sandboxState.drawerOpen === 'boolean') {
    isDrawerOpen = sandboxState.drawerOpen;
  }

  function getPortraitManagerSafe(snapshotPortraits) {
    const adapterPm = hostAdapter.getPortraitManager?.();
    if (adapterPm) return adapterPm;
    if (!fallbackPortraitMgr) {
      fallbackPortraitMgr = createPortraitManager({
        win,
        doc,
        autoSniff: !embedded,
        disableRemoteFetch: embedded,
        seedPortraits: snapshotPortraits || {},
      });
      void fallbackPortraitMgr.init();
    } else if (snapshotPortraits && Object.keys(snapshotPortraits).length > 0 && fallbackPortraitMgr.getCustomCount() === 0) {
      // keep seed synced if adapter provides fresh portraits
    }
    return fallbackPortraitMgr;
  }

  function getActiveHudState(settings) {
    if (embedded && sandboxState) {
      return sandboxState;
    }
    return {
      drawerOpen: settings?.minimized === false,
      mobileOrbDock: isValidMobileDock(settings?.mobileOrbDock)
        ? settings.mobileOrbDock
        : { side: 'right', yRatio: 0.72 },
      desktopOrbPos: isValidCoordPos(settings?.desktopOrbPos) ? settings.desktopOrbPos : null,
      desktopDrawerPos: isValidCoordPos(settings?.desktopDrawerPos) ? settings.desktopDrawerPos : null,
    };
  }

  function persistHudCoordPatch(patch) {
    if (embedded && sandboxState) {
      Object.assign(sandboxState, patch);
      writeSandboxHudPrefs(patch);
      if (typeof patch.drawerOpen === 'boolean') {
        hostAdapter.onUpdateSettings?.({ minimized: !patch.drawerOpen });
      }
      return;
    }
    const settingsPatch = {};
    if (typeof patch.drawerOpen === 'boolean') settingsPatch.minimized = !patch.drawerOpen;
    if ('mobileOrbDock' in patch) settingsPatch.mobileOrbDock = patch.mobileOrbDock;
    if ('desktopOrbPos' in patch) settingsPatch.desktopOrbPos = patch.desktopOrbPos;
    if ('desktopDrawerPos' in patch) settingsPatch.desktopDrawerPos = patch.desktopDrawerPos;
    hostAdapter.onUpdateSettings?.(settingsPatch);
  }

  function getBoundsMetrics() {
    if (embedded && mountTarget) {
      const w = Math.max(320, Math.round(mountTarget.clientWidth || 960));
      const h = Math.max(460, Math.round(mountTarget.clientHeight || 680));
      return { vw: w, vh: h, vvTop: 0 };
    }
    const vv = win?.visualViewport;
    const vw = Math.max(320, Math.round((vv && vv.width) || win?.innerWidth || 1200));
    const vh = Math.max(400, Math.round((vv && vv.height) || win?.innerHeight || 800));
    const vvTop = vv && Number.isFinite(vv.offsetTop) ? Math.round(vv.offsetTop) : 0;
    return { vw, vh, vvTop };
  }

  function getDeviceMode() {
    // Constraint #2: Sandbox uses its explicit desktop/mobile toggle strictly!
    if (forcedDeviceMode === 'mobile' || forcedDeviceMode === 'desktop') {
      return forcedDeviceMode;
    }
    const { vw, vh } = getBoundsMetrics();
    const coarseOrNoHover = Boolean(
      win?.matchMedia?.('(pointer: coarse)')?.matches ||
      win?.matchMedia?.('(hover: none)')?.matches
    );
    return vw <= 640 || (coarseOrNoHover && Math.min(vw, vh) <= 480 && vw <= 920)
      ? 'mobile'
      : 'desktop';
  }

  function isTabletViewport(mode = getDeviceMode()) {
    if (mode === 'mobile') return false;
    const { vw } = getBoundsMetrics();
    const coarseOrNoHover = Boolean(
      win?.matchMedia?.('(pointer: coarse)')?.matches ||
      win?.matchMedia?.('(hover: none)')?.matches
    );
    return vw >= 641 && vw <= 1366 && (coarseOrNoHover || vw <= 1180);
  }

  function clampCoords(left, top, elW, elH, pad = 8) {
    const { vw, vh } = getBoundsMetrics();
    const safeLeft = Math.max(pad, Math.min(Math.max(pad, vw - elW - pad), left));
    const safeTop = Math.max(pad, Math.min(Math.max(pad, vh - elH - pad), top));
    return { left: Math.round(safeLeft), top: Math.round(safeTop) };
  }

  function getOrbDimensions(mode) {
    if (mode === 'mobile') return { w: 42, h: 42 };
    const measuredW = floatingOrbEl && floatingOrbEl.offsetWidth > 60 ? floatingOrbEl.offsetWidth : 186;
    const measuredH = floatingOrbEl && floatingOrbEl.offsetHeight > 20 ? floatingOrbEl.offsetHeight : 36;
    return { w: measuredW, h: measuredH };
  }

  function getSafeOrbCoords(mode, settings) {
    const { vw, vh } = getBoundsMetrics();
    const { w: orbW, h: orbH } = getOrbDimensions(mode);
    const st = getActiveHudState(settings);
    if (mode === 'mobile') {
      const dock = isValidMobileDock(st.mobileOrbDock) ? st.mobileOrbDock : { side: 'right', yRatio: 0.72 };
      const targetLeft = dock.side === 'left' ? 10 : vw - orbW - 10;
      const targetTop = Math.round(vh * Math.max(0.08, Math.min(0.88, dock.yRatio)) - orbH / 2);
      return clampCoords(targetLeft, targetTop, orbW, orbH, 10);
    }
    if (!isValidCoordPos(st.desktopOrbPos)) {
      return clampCoords(vw - orbW - 18, Math.round(vh * 0.62 - orbH / 2), orbW, orbH, 10);
    }
    return clampCoords(Number(st.desktopOrbPos.left), Number(st.desktopOrbPos.top), orbW, orbH, 10);
  }

  function getDrawerTargetMetrics(mode, settings) {
    const { vw, vh } = getBoundsMetrics();
    const isMob = mode === 'mobile';
    const isTablet = isTabletViewport(mode);
    const maxDeskW = Math.max(760, Number(settings?.hudMaxWidthPx) || 940);
    const hudW = isMob
      ? Math.max(300, Math.round(vw * 0.94))
      : isTablet
        ? Math.min(Math.round(vw * (embedded ? 0.96 : 0.92)), Math.max(maxDeskW, vw >= 1024 ? 1080 : 960))
        : Math.min(Math.round(vw * (embedded ? 0.94 : 0.88)), Math.max(maxDeskW, vw >= 1440 ? 1120 : maxDeskW));
    const maxH = isMob
      ? Math.min(Math.round(vh * (embedded ? 0.92 : 0.84)), 700)
      : isTablet
        ? Math.min(Math.round(vh * (embedded ? 0.92 : 0.86)), 840)
        : Math.min(Math.round(vh * (embedded ? 0.90 : 0.84)), 780);
    return { hudW, maxH, isMob, isTablet };
  }

  function getSafeDrawerCoords(mode, hudW, maxH, settings) {
    const { vw, vh } = getBoundsMetrics();
    if (mode === 'mobile') {
      return clampCoords(Math.round((vw - hudW) / 2), Math.round((vh - maxH) / 2), hudW, maxH, 8);
    }
    const st = getActiveHudState(settings);
    if (!isValidCoordPos(st.desktopDrawerPos)) {
      return clampCoords(Math.round((vw - hudW) / 2), Math.round((vh - maxH) / 2), hudW, maxH, 10);
    }
    return clampCoords(Number(st.desktopDrawerPos.left), Number(st.desktopDrawerPos.top), hudW, maxH, 10);
  }

  function syncDrawerOriginToOrb(mode, dPos, _hudW, _maxH, settings) {
    if (!floatingDrawerEl || !dPos) return;
    const orbPos = getSafeOrbCoords(mode, settings);
    const { w: orbW, h: orbH } = getOrbDimensions(mode);
    // Exact live orb center relative to drawer top-left (never clamped so radial zoom aims directly at the orb)
    const ox = Math.round(orbPos.left + orbW / 2 - dPos.left);
    const oy = Math.round(orbPos.top + orbH / 2 - dPos.top);
    floatingDrawerEl.style.setProperty('--nyp-origin-x', `${ox}px`);
    floatingDrawerEl.style.setProperty('--nyp-origin-y', `${oy}px`);
  }

  function applyLayoutGeometry(mode, settings, forceCleanOpposite = false) {
    if (!floatingDrawerEl || !floatingOrbEl) return;
    const { vh, vvTop } = getBoundsMetrics();

    if (forceCleanOpposite || lastDeviceMode !== mode) {
      clearOppositeModeInlineStyles(floatingDrawerEl, floatingOrbEl, mode);
    }

    const isMob = mode === 'mobile';
    const isTablet = isTabletViewport(mode);
    floatingOrbEl.classList.toggle('is-mobile-mode', isMob);
    floatingOrbEl.classList.toggle('is-desktop-mode', !isMob);
    floatingOrbEl.classList.toggle('is-tablet-mode', isTablet);
    floatingDrawerEl.classList.toggle('is-mobile-mode', isMob);
    floatingDrawerEl.classList.toggle('is-desktop-mode', !isMob);
    floatingDrawerEl.classList.toggle('is-tablet-mode', isTablet);

    if (isMob) {
      // Mobile-only visualViewport CSS custom properties (strictly isolated from desktop)
      floatingDrawerEl.style.setProperty('--nyp-vvh', `${vh}px`);
      floatingDrawerEl.style.setProperty('--nyp-vv-top', `${vvTop}px`);
      floatingOrbEl.style.setProperty('--nyp-vvh', `${vh}px`);
      floatingOrbEl.style.setProperty('--nyp-vv-top', `${vvTop}px`);
    }

    const orbPos = getSafeOrbCoords(mode, settings);
    floatingOrbEl.style.transform = `translate3d(${orbPos.left}px, ${orbPos.top}px, 0)`;

    const { hudW, maxH } = getDrawerTargetMetrics(mode, settings);
    const dPos = getSafeDrawerCoords(mode, hudW, maxH, settings);
    floatingDrawerEl.style.left = `${dPos.left}px`;
    floatingDrawerEl.style.top = `${dPos.top + (isMob && !embedded ? vvTop : 0)}px`;
    floatingDrawerEl.style.width = `${hudW}px`;
    floatingDrawerEl.style.height = `${maxH}px`;
    floatingDrawerEl.style.maxHeight = `${maxH}px`;

    syncDrawerOriginToOrb(mode, dPos, hudW, maxH, settings);
  }

  function cancelDrawerOpenPrep() {
    if (openPrepRaf1) {
      win.cancelAnimationFrame?.(openPrepRaf1);
      openPrepRaf1 = null;
    }
    if (openPrepRaf2) {
      win.cancelAnimationFrame?.(openPrepRaf2);
      openPrepRaf2 = null;
    }
    floatingDrawerEl?.classList?.remove('is-opening-prep');
  }

  function applyDrawerOpenVisuals(open, settings, animateOpen = true) {
    if (!floatingDrawerEl || !floatingOrbEl || !floatingBackdropEl) return;
    cancelDrawerOpenPrep();
    const mode = getDeviceMode();
    const wasAlreadyOpen = floatingDrawerEl.classList.contains('is-open');
    applyLayoutGeometry(mode, settings, false);

    if (open && !wasAlreadyOpen && animateOpen && typeof win.requestAnimationFrame === 'function') {
      // Pre-commit `--nyp-origin-x/y` and collapsed scale(0.08)/opacity:0 BEFORE triggering `.is-open`
      // so the topbar never flashes at full scale on the first frame.
      floatingDrawerEl.classList.add('is-opening-prep');
      floatingDrawerEl.classList.remove('is-open');
      floatingDrawerEl.inert = false;
      floatingDrawerEl.setAttribute('aria-hidden', 'false');
      floatingOrbEl.classList.add('is-hidden-for-drawer');
      floatingBackdropEl.classList.add('is-open');
      floatingBackdropEl.classList.remove('is-clickable');
      lastDrawerOpenedAt = Date.now();
      void floatingDrawerEl.offsetWidth;
      openPrepRaf1 = win.requestAnimationFrame(() => {
        openPrepRaf1 = null;
        if (destroyed || !isDrawerOpen || !floatingDrawerEl) return;
        floatingDrawerEl.classList.remove('is-opening-prep');
        void floatingDrawerEl.offsetWidth;
        floatingDrawerEl.classList.add('is-open');
        openPrepRaf2 = win.requestAnimationFrame(() => {
          openPrepRaf2 = null;
          if (!destroyed && isDrawerOpen && floatingBackdropEl) {
            floatingBackdropEl.classList.add('is-clickable');
          }
        });
      });
      return;
    }

    floatingDrawerEl.classList.toggle('is-open', open);
    floatingDrawerEl.inert = !open;
    floatingDrawerEl.setAttribute('aria-hidden', open ? 'false' : 'true');
    floatingOrbEl.classList.toggle('is-hidden-for-drawer', open);
    floatingBackdropEl.classList.toggle('is-open', open);

    if (open) {
      if (!wasAlreadyOpen) lastDrawerOpenedAt = Date.now();
      floatingBackdropEl.classList.add('is-clickable');
    } else {
      floatingBackdropEl.classList.remove('is-clickable');
    }
  }

  function openFloatingDrawer(persist = true) {
    isDrawerOpen = true;
    const snap = hostAdapter.getSnapshot();
    // Clue #2 guard: ensure remembered L2 character is hydrated & active BEFORE first visible frame
    const wrapEl = shadowRoot?.querySelector?.('.nyp-wrap');
    if (wrapEl && uiMem.leftL2Open && uiMem.activeCharKey) {
      wrapEl.__nypOpenLeftChar?.(uiMem.activeCharKey, null, { immediate: true });
    }
    applyDrawerOpenVisuals(true, snap.settings || {}, true);
    if (persist) persistHudCoordPatch({ drawerOpen: true });
    wrapEl?.__nypSyncRails?.();
  }

  function closeFloatingDrawer(persist = true) {
    shadowRoot?.querySelector?.('.nyp-wrap')?.__nypCancelFlip?.();
    closeSubModal({ all: true });
    closeApiPopover();
    isDrawerOpen = false;
    const snap = hostAdapter.getSnapshot();
    applyDrawerOpenVisuals(false, snap.settings || {}, false);
    if (persist) persistHudCoordPatch({ drawerOpen: false });
  }

  function ensureHostStyles(themeKey) {
    if (!doc) return;
    if (!hostStyleEl || !hostStyleEl.isConnected) {
      hostStyleEl = doc.getElementById(HOST_STYLE_ID);
      if (!hostStyleEl) {
        hostStyleEl = doc.createElement('style');
        hostStyleEl.id = HOST_STYLE_ID;
        hostStyleEl.setAttribute('data-nyp-native-ext', '1');
        doc.head?.appendChild(hostStyleEl);
      }
    }
    const nextCss = buildHostFloatingShellCss(themeKey);
    if (hostStyleEl.textContent !== nextCss) {
      hostStyleEl.textContent = nextCss;
    }
  }

  function ensureFloatingDom(themeKey) {
    if (!doc) return;
    ensureHostStyles(themeKey);

    const parentContainer = embedded && mountTarget ? mountTarget : doc.body;
    if (!parentContainer) return;

    if (embedded && mountTarget) {
      const compPos = win.getComputedStyle?.(mountTarget)?.position;
      if (!compPos || compPos === 'static') {
        mountTarget.style.position = 'relative';
      }
    }

    if (!floatingBackdropEl || !floatingBackdropEl.isConnected) {
      floatingBackdropEl = doc.createElement('div');
      floatingBackdropEl.id = 'nyp-mvu-floating-backdrop';
      floatingBackdropEl.setAttribute('data-nyp-native-ext', '1');
      if (embedded) floatingBackdropEl.classList.add('is-sandbox-scoped');
      parentContainer.appendChild(floatingBackdropEl);
    }

    if (!floatingOrbEl || !floatingOrbEl.isConnected) {
      floatingOrbEl = doc.createElement('button');
      floatingOrbEl.type = 'button';
      floatingOrbEl.id = 'nyp-mvu-floating-orb';
      floatingOrbEl.setAttribute('data-nyp-native-ext', '1');
      floatingOrbEl.setAttribute('aria-label', '展开道渊魔眼视界');
      if (embedded) floatingOrbEl.classList.add('is-sandbox-scoped');
      parentContainer.appendChild(floatingOrbEl);
    }

    if (!floatingDrawerEl || !floatingDrawerEl.isConnected) {
      floatingDrawerEl = doc.createElement('div');
      floatingDrawerEl.id = 'nyp-mvu-floating-drawer';
      floatingDrawerEl.setAttribute('data-nyp-native-ext', '1');
      floatingDrawerEl.setAttribute('role', 'dialog');
      floatingDrawerEl.setAttribute('aria-label', '道渊·魔眼视界');
      if (embedded) floatingDrawerEl.classList.add('is-sandbox-scoped');
      parentContainer.appendChild(floatingDrawerEl);
      shadowRoot = floatingDrawerEl.shadowRoot || floatingDrawerEl.attachShadow({ mode: 'open' });
      bindShadowRootInputGuards(shadowRoot);
    } else if (shadowRoot && !shadowRootGuardCleanup) {
      bindShadowRootInputGuards(shadowRoot);
    }

    bindPersistentHostListenersOnce();
  }

  function isEventFromFormControl(ev) {
    if (!ev) return false;
    const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
    for (const node of path) {
      if (node === shadowRoot || node === floatingDrawerEl || node === doc || node === win) break;
      if (isWidgetFormControlElement(node)) return true;
    }
    return isWidgetFormControlElement(ev.target);
  }

  function hasAnyActiveWidgetInput() {
    if (!shadowRoot) return false;
    for (const entry of mountedUserWidgets.values()) {
      if (detectWidgetActiveInput(shadowRoot, entry.rootEl)) return true;
    }
    for (const entry of mountedCharWidgets.values()) {
      if (detectWidgetActiveInput(shadowRoot, entry.rootEl)) return true;
    }
    for (const item of subModalStack) {
      if (detectWidgetActiveInput(shadowRoot, item.maskEl)) return true;
    }
    return false;
  }

  function flushDeferredPassiveUpdates() {
    if (destroyed || !shadowRoot) return;
    if (hasAnyActiveWidgetInput()) return;

    if (deferredPassiveHudRefresh) {
      const needPortrait = deferredPassivePortraitUpdate;
      deferredPassiveHudRefresh = false;
      deferredPassivePortraitUpdate = false;
      deferredPassiveUserWidgetIds.clear();
      deferredPassiveCharWidgetKeys.clear();
      void refresh(needPortrait, { bypassFocusGuard: true });
      return;
    }

    if (deferredPassivePortraitUpdate) {
      deferredPassivePortraitUpdate = false;
      handlePortraitUpdate();
    }

    if (deferredPassiveUserWidgetIds.size > 0) {
      const ids = Array.from(deferredPassiveUserWidgetIds);
      deferredPassiveUserWidgetIds.clear();
      for (const wid of ids) {
        if (mountedUserWidgets.has(wid)) {
          mountOrUpdateUserWidget(wid, { reason: 'active' });
        }
      }
    }

    if (deferredPassiveCharWidgetKeys.size > 0) {
      deferredPassiveCharWidgetKeys.clear();
      mountOrUpdateActiveCharWidget('', '', { reason: 'active' });
    }
  }

  function bindShadowRootInputGuards(sr) {
    if (!sr || typeof sr.addEventListener !== 'function') return;
    if (shadowRootGuardCleanup) {
      try { shadowRootGuardCleanup(); } catch {}
      shadowRootGuardCleanup = null;
    }
    // Host-level bubble guard: stops non-Escape key events from form controls inside ShadowRoot
    // from leaking to SillyTavern global keyboard shortcuts while preserving internal widget handlers.
    const onKeyBubble = (ev) => {
      if (!ev || ev.key === 'Escape') return;
      if (isEventFromFormControl(ev)) {
        ev.stopPropagation();
      }
    };
    const onFocusOut = () => {
      if (focusOutFlushTimer) clearTimeout(focusOutFlushTimer);
      focusOutFlushTimer = setTimeout(() => {
        focusOutFlushTimer = null;
        flushDeferredPassiveUpdates();
      }, 24);
    };
    sr.addEventListener('keydown', onKeyBubble, false);
    sr.addEventListener('keyup', onKeyBubble, false);
    sr.addEventListener('keypress', onKeyBubble, false);
    sr.addEventListener('focusout', onFocusOut, false);
    shadowRootGuardCleanup = () => {
      sr.removeEventListener('keydown', onKeyBubble, false);
      sr.removeEventListener('keyup', onKeyBubble, false);
      sr.removeEventListener('keypress', onKeyBubble, false);
      sr.removeEventListener('focusout', onFocusOut, false);
    };
  }

  function bindPersistentHostListenersOnce() {
    if (hostListenersBound || !floatingOrbEl || !floatingBackdropEl) return;
    hostListenersBound = true;

    // Backdrop click follows 4-tier priority: Lightbox (L4) -> Widget SubModal Stack (L3.5) -> Pivot Hub (L2) -> Floating Drawer (L1)
    floatingBackdropEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (Date.now() - lastDrawerOpenedAt < 350) return;
      if (activeLightboxEl) return;
      if (subModalStack.length > 0) {
        closeSubModal();
        return;
      }
      if (isApiPopoverOpen) {
        closeApiPopover();
        return;
      }
      if (isDrawerOpen) closeFloatingDrawer(true);
    });

    // Floating Orb Pointer Drag + Snap-to-Edge (Mobile) / Free Float (Desktop) + Clean Tap Expand
    floatingOrbEl.addEventListener('pointerdown', (ev) => {
      if (ev.button && ev.button !== 0) return;
      ev.preventDefault();
      const mode = getDeviceMode();
      const snap = hostAdapter.getSnapshot();
      const settings = snap.settings || {};
      const startPos = getSafeOrbCoords(mode, settings);
      const startX = ev.clientX;
      const startY = ev.clientY;
      const dragSlop = mode === 'mobile' ? 12 : 5;
      let dragging = false;
      let curLeft = startPos.left;
      let curTop = startPos.top;
      let dragRaf = null;

      try { floatingOrbEl.setPointerCapture(ev.pointerId); } catch {}

      const flushPos = () => {
        dragRaf = null;
        if (floatingOrbEl) {
          floatingOrbEl.style.transform = `translate3d(${curLeft}px, ${curTop}px, 0)`;
        }
      };

      const onMove = (me) => {
        const dx = me.clientX - startX;
        const dy = me.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) > dragSlop) {
          dragging = true;
          floatingOrbEl.classList.add('is-dragging');
        }
        if (!dragging) return;
        const { w, h } = getOrbDimensions(mode);
        const clamped = clampCoords(startPos.left + dx, startPos.top + dy, w, h, mode === 'mobile' ? 10 : 8);
        curLeft = clamped.left;
        curTop = clamped.top;
        if (!dragRaf) dragRaf = win.requestAnimationFrame?.(flushPos) || (flushPos(), null);
      };

      const onEnd = () => {
        if (dragRaf) {
          win.cancelAnimationFrame?.(dragRaf);
          dragRaf = null;
        }
        floatingOrbEl.classList.remove('is-dragging');
        win.removeEventListener('pointermove', onMove);
        win.removeEventListener('pointerup', onEnd);
        win.removeEventListener('pointercancel', onEnd);
        try { floatingOrbEl.releasePointerCapture(ev.pointerId); } catch {}

        if (dragging) {
          justDraggedUntil = Date.now() + 260;
          if (mode === 'mobile') {
            const { vw, vh } = getBoundsMetrics();
            const { w, h } = getOrbDimensions('mobile');
            const side = curLeft + w / 2 < vw / 2 ? 'left' : 'right';
            const yRatio = Number(Math.max(0.08, Math.min(0.88, (curTop + h / 2) / Math.max(1, vh))).toFixed(4));
            const snapped = clampCoords(side === 'left' ? 10 : vw - w - 10, curTop, w, h, 10);
            floatingOrbEl.style.transform = `translate3d(${snapped.left}px, ${snapped.top}px, 0)`;
            persistHudCoordPatch({ mobileOrbDock: { side, yRatio } });
          } else {
            persistHudCoordPatch({ desktopOrbPos: { left: curLeft, top: curTop } });
          }
          const latestSettings = hostAdapter.getSnapshot()?.settings || {};
          const { hudW, maxH } = getDrawerTargetMetrics(mode, latestSettings);
          const dPos = getSafeDrawerCoords(mode, hudW, maxH, latestSettings);
          syncDrawerOriginToOrb(mode, dPos, hudW, maxH, latestSettings);
        } else {
          // Fresh non-drag tap: open immediately and suppress only the trailing synthetic click
          justDraggedUntil = Date.now() + 200;
          openFloatingDrawer(true);
        }
      };

      win.addEventListener('pointermove', onMove);
      win.addEventListener('pointerup', onEnd);
      win.addEventListener('pointercancel', onEnd);
    });

    // Fallback click & keyboard activation (accessibility + touch/synthetic click resilience)
    floatingOrbEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (isDrawerOpen || Date.now() <= justDraggedUntil) return;
      openFloatingDrawer(true);
    });
    floatingOrbEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        if (!isDrawerOpen) openFloatingDrawer(true);
      }
    });
  }

  function closeLightbox() {
    if (activeLightboxCleanup) {
      activeLightboxCleanup();
      activeLightboxCleanup = null;
    }
    if (activeLightboxEl) {
      try { activeLightboxEl.remove(); } catch {}
      activeLightboxEl = null;
    }
  }

  function closeApiPopover() {
    isApiPopoverOpen = false;
    if (apiPopoverCleanup) {
      apiPopoverCleanup();
      apiPopoverCleanup = null;
    }
    const mask = shadowRoot?.querySelector?.('.nyp-api-popover-mask');
    if (mask) {
      try { mask.remove(); } catch {}
    }
  }

  function ensureSubModalEscListener() {
    if (subModalEscCleanup || !win?.addEventListener) return;
    // Centralized L3.5 Escape handler: pops ONLY the topmost submodal layer first
    const onEsc = (ev) => {
      if (ev.key !== 'Escape' || activeLightboxEl || subModalStack.length === 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation?.();
      closeSubModal();
    };
    win.addEventListener('keydown', onEsc, true);
    subModalEscCleanup = () => {
      win.removeEventListener?.('keydown', onEsc, true);
    };
  }

  function teardownSubModalEscListener() {
    if (subModalEscCleanup) {
      try { subModalEscCleanup(); } catch {}
      subModalEscCleanup = null;
    }
  }

  function closeSubModal(closeOpts) {
    if (subModalStack.length === 0) {
      teardownSubModalEscListener();
      return;
    }
    const closeAll =
      closeOpts === true || Boolean(closeOpts && typeof closeOpts === 'object' && closeOpts.all === true);
    const targetId =
      closeOpts && typeof closeOpts === 'object' && closeOpts.id ? String(closeOpts.id) : '';

    const removed = [];
    if (closeAll) {
      while (subModalStack.length > 0) {
        removed.push(subModalStack.pop());
      }
    } else if (targetId) {
      const idx = subModalStack.findIndex((item) => item.id === targetId);
      if (idx >= 0) {
        removed.push(subModalStack.splice(idx, 1)[0]);
      }
    } else {
      removed.push(subModalStack.pop());
    }

    for (const item of removed) {
      if (!item) continue;
      try { item.maskEl?.remove?.(); } catch {}
      if (typeof item.onClose === 'function') {
        try { item.onClose(); } catch {}
      }
    }

    if (subModalStack.length === 0) {
      teardownSubModalEscListener();
    }
  }

  function openSubModal(opts = {}) {
    if (!shadowRoot || !doc) return;
    shadowRoot.querySelector('.nyp-wrap')?.__nypCancelFlip?.();
    const scrollHost = shadowRoot.querySelector('.nyp-hud-scroll');
    if (!scrollHost) return;

    const wantsStack = Boolean(opts?.stack);
    if (!wantsStack) {
      closeSubModal({ all: true });
    } else if (subModalStack.length >= 2) {
      // Strictly cap at 2 layers: replace the topmost stacked modal if already at depth 2
      closeSubModal();
    }

    const isStacked = wantsStack && subModalStack.length >= 1;
    const devModeNow = getDeviceMode();
    const isMobileNow = devModeNow === 'mobile';
    const isTabletNow = isTabletViewport(devModeNow);
    subModalSeq += 1;
    const modalId = `sm_${subModalSeq}`;

    const titleText = String(opts.title || '组件详情').trim() || '组件详情';
    const mask = doc.createElement('div');
    mask.className = `nyp-widget-submodal-mask${isStacked ? ' is-stacked' : ''}${isMobileNow ? ' is-mobile-mode' : ''}${isTabletNow ? ' is-tablet-mode' : ''}`;
    mask.setAttribute('data-widget-submodal', String(opts.widgetId || ''));
    mask.setAttribute('data-submodal-depth', isStacked ? '2' : '1');
    mask.setAttribute('data-submodal-id', modalId);
    mask.innerHTML = `<div class="nyp-widget-submodal-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(titleText)}">
      <div class="nyp-widget-submodal-head">
        <span class="nyp-widget-submodal-title">${escapeHtml(titleText)}</span>
        <button type="button" class="nyp-widget-submodal-close" data-submodal-close="1" aria-label="关闭子弹窗">关闭 ✕</button>
      </div>
      <div class="nyp-widget-submodal-body"></div>
    </div>`;

    const closeThisLayer = (cOpts) => {
      if (cOpts === undefined) {
        closeSubModal({ id: modalId });
      } else {
        closeSubModal(cOpts);
      }
    };

    const bodyEl = mask.querySelector('.nyp-widget-submodal-body');
    if (bodyEl) {
      if (typeof opts.render === 'function') {
        try {
          opts.render(bodyEl, { close: closeThisLayer });
        } catch (err) {
          bodyEl.innerHTML = `<div class="nyp-widget-err-card">子弹窗渲染异常：${escapeHtml(err?.message || '未知错误')}</div>`;
        }
      } else if (opts.node && typeof opts.node === 'object' && opts.node.nodeType) {
        bodyEl.appendChild(opts.node);
      } else if (typeof opts.html === 'string') {
        bodyEl.innerHTML = opts.html;
      } else if (typeof opts.content === 'string') {
        bodyEl.textContent = opts.content;
      }
    }

    mask.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target === mask || ev.target?.closest?.('[data-submodal-close="1"]')) {
        closeThisLayer();
      }
    });

    scrollHost.appendChild(mask);
    subModalStack.push({
      id: modalId,
      maskEl: mask,
      onClose: typeof opts.onClose === 'function' ? opts.onClose : null,
      stacked: isStacked,
    });
    ensureSubModalEscListener();
  }

  /**
   * Native Fate Progression Workbench (`✦ 天命造化台`):
   *  - Original-card monotonic difficulty ratchet (`简单 → 普通 → 困难`)
   *  - Major realm breakthrough draws (single draw or 3-choice offer)
   *  - Dual-track strengthening furnace (62 authentic `真·` pairs + pure numeric `+1..+5`, Heart-Seal locked, plugin-driving lock confirmation)
   *  - Dao Companion Heart-Seal special pool (`红鸾心印`: 1st seal draw-only, 2nd+ seal mutex draw vs zero-fodder strengthen, legacy manual claim)
   */
  function openFateProgressionModal(initialTab = 'draw') {
    const validTabs = ['draw', 'strengthen', 'heart-seal'];
    let activeTab = validTabs.includes(initialTab) ? initialTab : 'draw';
    let pendingDiffUpgrade = '';
    let selectedTargetName = '';
    const selectedFodders = new Set();
    let pendingPluginFodderConfirm = false;
    let selectedSealId = '';
    let selectedSealAction = 'draw';
    let selectedSealTarget = '';
    let resultBanner = null; // { tone: 'ok'|'warn'|'error', text: string }
    let busyAction = false;

    const readLatestFateState = () => {
      const snap = hostAdapter.getSnapshot?.() || {};
      const fromMethod =
        typeof hostAdapter.getFateState === 'function' ? hostAdapter.getFateState() : null;
      return fromMethod || snap.fateState || null;
    };

    if (!isDrawerOpen) {
      openFloatingDrawer(true);
    }

    openSubModal({
      title: '✦ 天命造化台 · 难度 · 破境 · 淬炼 · 红鸾心印',
      widgetId: 'fate-progression',
      render: (bodyEl) => {
        const renderContent = () => {
          const snap = hostAdapter.getSnapshot?.() || {};
          const fate = readLatestFateState();
          if (!fate) {
            bodyEl.innerHTML =
              '<div class="nyp-fate-empty">当前会话尚未接入天命造化状态（请确认处于《道渊》角色卡并已载入主角数据）。</div>';
            return;
          }

          const diffProfile = fate.difficultyProfile || getDifficultyProfile(fate.difficulty);
          const pluginDrivingSet = new Set(
            Array.isArray(fate.pluginDrivingFortunes) ? fate.pluginDrivingFortunes : []
          );
          const regularTargets = Array.isArray(fate.regularTargets) ? fate.regularTargets : [];
          const heartSealTargets = Array.isArray(fate.heartSealTargets) ? fate.heartSealTargets : [];
          const pendingSeals = Array.isArray(fate.pendingSeals) ? fate.pendingSeals : [];
          const manualCandidates = Array.isArray(fate.manualClaimCandidates)
            ? fate.manualClaimCandidates
            : [];

          // Keep selections valid after state mutations
          if (selectedTargetName) {
            const found = regularTargets.find((t) => t.name === selectedTargetName && t.eligible);
            if (!found) {
              selectedTargetName = '';
              pendingPluginFodderConfirm = false;
            }
          }
          if (!selectedTargetName) {
            const firstEligible = regularTargets.find((t) => t.eligible);
            if (firstEligible) selectedTargetName = firstEligible.name;
          }
          const ownedNamesSet = new Set(regularTargets.map((t) => t.name));
          for (const fn of Array.from(selectedFodders)) {
            if (!ownedNamesSet.has(fn) || fn === selectedTargetName) {
              selectedFodders.delete(fn);
            }
          }

          if (selectedSealId && !pendingSeals.some((s) => s.id === selectedSealId)) {
            selectedSealId = '';
          }
          if (!selectedSealId && pendingSeals.length > 0) {
            selectedSealId = pendingSeals[0].id;
          }
          const activeSeal = pendingSeals.find((s) => s.id === selectedSealId) || null;
          if (activeSeal && activeSeal.orderIndex <= 1) {
            selectedSealAction = 'draw';
          }
          const eligibleSealTargets = heartSealTargets.filter((t) => t.eligible);
          if (selectedSealTarget && !eligibleSealTargets.some((t) => t.name === selectedSealTarget)) {
            selectedSealTarget = '';
          }
          if (!selectedSealTarget && eligibleSealTargets.length > 0) {
            selectedSealTarget = eligibleSealTargets[0].name;
          }

          // Top Monotonic Difficulty Bar
          const diffButtonsHtml = CANONICAL_DIFFICULTIES.map((tier) => {
            const isCur = fate.difficulty === tier;
            const canUp = canUpgradeDifficulty(fate.difficulty, tier);
            const disabledAttr = !isCur && !canUp ? ' disabled' : '';
            const titleTxt = isCur
              ? `当前天道难度：${tier}`
              : canUp
                ? `单向升阶至「${tier}」（不可回退）`
                : '天道难度仅可调高，不可回退';
            return `<button type="button" class="nyp-fate-diff-btn${isCur ? ' is-active' : ''}" data-fate-diff="${escapeHtml(tier)}"${disabledAttr} title="${escapeHtml(titleTxt)}">${!isCur && !canUp ? '🔒 ' : ''}${escapeHtml(tier)}</button>`;
          }).join('');

          const diffConfirmHtml = pendingDiffUpgrade
            ? (() => {
                const nextProf = getDifficultyProfile(pendingDiffUpgrade);
                return `<div class="nyp-fate-confirm-box">
                  <div><strong>确认单向调高天道难度至「${escapeHtml(pendingDiffUpgrade)}」？</strong></div>
                  <div class="nyp-fate-item-sub">升阶后<strong>不可降回</strong>：主对话将自动按原卡世界书注入「${escapeHtml(pendingDiffUpgrade)}」法则，破境真气运出率调整为 <strong>${Math.round(nextProf.trueRate * 100)}%</strong>。</div>
                  <div class="nyp-fate-confirm-ops">
                    <button type="button" class="nyp-fate-btn is-primary" data-fate-act="confirm-diff" data-diff-target="${escapeHtml(pendingDiffUpgrade)}"${busyAction ? ' disabled' : ''}>确认升阶至「${escapeHtml(pendingDiffUpgrade)}」</button>
                    <button type="button" class="nyp-fate-btn" data-fate-act="cancel-diff">暂不调整</button>
                  </div>
                </div>`;
              })()
            : '';

          const bannerHtml = resultBanner
            ? `<div class="nyp-fate-result-banner${resultBanner.tone === 'error' ? ' is-error' : resultBanner.tone === 'warn' ? ' is-warn' : ''}">${escapeHtml(resultBanner.text)}</div>`
            : '';

          // Tab Content
          let tabPanelHtml = '';
          if (activeTab === 'draw') {
            const choices = Array.isArray(fate.pendingTripleOffer) ? fate.pendingTripleOffer : [];
            const tripleHtml =
              choices.length > 0
                ? `<div class="nyp-fate-card">
                    <div class="nyp-fate-card-head">
                      <span class="nyp-fate-card-title">✦ 天命三选一 · 请择一纳为己用（确认后消耗 1 次）</span>
                    </div>
                    <div class="nyp-fate-choice-grid">
                      ${choices
                        .map(
                          (c) => `<div class="nyp-fate-choice-card${c.isTrue ? ' is-true' : ''}">
                            <div>
                              <div class="nyp-fate-item-top">
                                <span class="nyp-fate-choice-name">${escapeHtml(c.name)}</span>
                                <span class="nyp-fate-tag${c.isTrue ? ' is-gold' : ''}">${escapeHtml(c.isTrue ? '真气运' : c.poolLabel || '普通')}</span>
                              </div>
                              <div class="nyp-fate-choice-eff" style="margin-top:6px;">${escapeHtml(c.desc || '原卡气运词条')}</div>
                            </div>
                            <button type="button" class="nyp-fate-btn is-primary" data-fate-act="pick-triple" data-choice-name="${escapeHtml(c.name)}"${busyAction ? ' disabled' : ''}>择取此气运</button>
                          </div>`
                        )
                        .join('')}
                    </div>
                  </div>`
                : '';

            tabPanelHtml = `<div class="nyp-fate-card">
              <div class="nyp-fate-card-head">
                <span class="nyp-fate-card-title">破境天命抽取（原卡玄天界 / 仙界大境界序列）</span>
                <span class="nyp-fate-tag is-gold">剩余 ${fate.availableBreakthroughDraws} 次</span>
              </div>
              <div class="nyp-fate-stat-row">
                <span>当前境界：<strong>${escapeHtml(fate.realmInfo?.name || '凡人')}</strong>（${escapeHtml(fate.realmInfo?.world || '玄天界')}）</span>
                <span>·</span>
                <span>下一大境「${escapeHtml(fate.nextRealmName || '未知')}」突破奖励：<strong>+${fate.nextRealmDraws || 0} 次</strong></span>
                <span>·</span>
                <span>真气运出率：<strong>${Math.round((diffProfile.trueRate || 0.12) * 100)}%</strong></span>
                <span>·</span>
                <span>常规池余量：${fate.eligibleBreakthroughCount || 0} 项</span>
              </div>
              <div class="nyp-fate-confirm-ops">
                <button type="button" class="nyp-fate-btn is-primary" data-fate-act="draw-single"${busyAction || fate.availableBreakthroughDraws <= 0 ? ' disabled' : ''}>✦ 直接抽取 1 次</button>
                <button type="button" class="nyp-fate-btn" data-fate-act="draw-triple"${busyAction || fate.availableBreakthroughDraws <= 0 ? ' disabled' : ''}>◈ 天命三选一（耗 1 次）</button>
              </div>
            </div>${tripleHtml}`;
          } else if (activeTab === 'strengthen') {
            const fodderRateInfo = computeFodderSuccessRate(Array.from(selectedFodders));
            const activeTargetObj = regularTargets.find((t) => t.name === selectedTargetName) || null;
            const selectedPluginFodders = Array.from(selectedFodders).filter((n) =>
              pluginDrivingSet.has(n)
            );
            const fodderCandidates = regularTargets.filter((t) => t.name !== selectedTargetName);

            const targetListHtml =
              regularTargets.length === 0
                ? '<div class="nyp-fate-empty">主角当前尚无气运词条</div>'
                : regularTargets
                    .map((t) => {
                      const isSel = t.name === selectedTargetName;
                      const badgeTxt = t.isTrue
                        ? '真·满境'
                        : t.isHeartSeal
                          ? '心印专属'
                          : t.hasCanonicalTruePair
                            ? `Lv.${t.level} → 可化真`
                            : `Lv.${t.level}/${t.maxLevel}`;
                      const subTxt = t.eligible ? t.nextPreviewLabel : t.lockedReason;
                      return `<button type="button" class="nyp-fate-target-item${isSel ? ' is-selected' : ''}${t.eligible ? '' : ' is-locked'}" data-fate-target="${escapeHtml(t.name)}"${t.eligible ? '' : ' disabled'}>
                        <div class="nyp-fate-item-top">
                          <span>${escapeHtml(t.name)}</span>
                          <span class="nyp-fate-tag${t.isHeartSeal ? ' is-seal' : t.hasCanonicalTruePair ? ' is-gold' : ''}">${escapeHtml(badgeTxt)}</span>
                        </div>
                        <div class="nyp-fate-item-sub">${escapeHtml(subTxt)}</div>
                      </button>`;
                    })
                    .join('');

            const fodderListHtml =
              fodderCandidates.length === 0
                ? '<div class="nyp-fate-empty">暂无可作为耗材献祭的其他气运</div>'
                : fodderCandidates
                    .map((f) => {
                      const checked = selectedFodders.has(f.name);
                      const isTrue = isTrueFortuneName(f.name);
                      const isPluginCore = pluginDrivingSet.has(f.name);
                      return `<button type="button" class="nyp-fate-fodder-item${checked ? ' is-selected' : ''}${isPluginCore ? ' is-plugin-locked' : ''}" data-fate-fodder="${escapeHtml(f.name)}">
                        <div class="nyp-fate-item-top">
                          <span>${checked ? '☑ ' : '☐ '}${escapeHtml(f.name)}</span>
                          <span class="nyp-fate-tag${isTrue ? ' is-gold' : ''}">+${isTrue ? 15 : 5}%</span>
                        </div>
                        ${isPluginCore ? '<div class="nyp-fate-item-sub">🔒 核心插件驱动气运（献祭前需二次确认）</div>' : ''}
                      </button>`;
                    })
                    .join('');

            const pluginConfirmHtml =
              pendingPluginFodderConfirm && selectedPluginFodders.length > 0
                ? `<div class="nyp-fate-confirm-box is-danger">
                    <div><strong>⚠ 即将献祭核心插件驱动气运</strong></div>
                    <div class="nyp-fate-item-sub">已选耗材包含：<strong>${escapeHtml(selectedPluginFodders.join('、'))}</strong>。无论本次强化成功与否，这些耗材均会被永久移除，可能关闭对应的视界仪或系统模块。</div>
                    <div class="nyp-fate-confirm-ops">
                      <button type="button" class="nyp-fate-btn is-danger" data-fate-act="confirm-strengthen"${busyAction ? ' disabled' : ''}>确认永久献祭并强化</button>
                      <button type="button" class="nyp-fate-btn" data-fate-act="cancel-strengthen">取消</button>
                    </div>
                  </div>`
                : '';

            tabPanelHtml = `<div class="nyp-fate-grid2">
              <div class="nyp-fate-card">
                <div class="nyp-fate-card-head">
                  <span class="nyp-fate-card-title">1. 选择待强化主气运</span>
                  <span class="nyp-fate-tag">仅常规普通气运</span>
                </div>
                <div class="nyp-fate-list">${targetListHtml}</div>
              </div>
              <div class="nyp-fate-card">
                <div class="nyp-fate-card-head">
                  <span class="nyp-fate-card-title">2. 勾选献祭耗材（成败均消耗）</span>
                  <span class="nyp-fate-tag is-jade">普通+5% / 真+15%</span>
                </div>
                <div class="nyp-fate-list">${fodderListHtml}</div>
              </div>
            </div>
            <div class="nyp-fate-card">
              <div class="nyp-fate-stat-row">
                <span>目标：<strong>${escapeHtml(activeTargetObj?.name || '未选择')}</strong></span>
                <span>·</span>
                <span>已选耗材：<strong>${fodderRateInfo.totalCount} 项</strong>（普通 ${fodderRateInfo.normalCount} / 真 ${fodderRateInfo.trueCount}）</span>
                <span>·</span>
                <span>本次成功率：<strong>${fodderRateInfo.rate}%</strong></span>
              </div>
              <div class="nyp-fate-confirm-ops">
                <button type="button" class="nyp-fate-btn is-primary" data-fate-act="run-strengthen"${busyAction || !selectedTargetName || fodderRateInfo.totalCount === 0 ? ' disabled' : ''}>✦ 开始献祭淬炼（${fodderRateInfo.rate}%）</button>
              </div>
            </div>${pluginConfirmHtml}`;
          } else {
            // Heart-Seal Tab
            const sealListHtml =
              pendingSeals.length === 0
                ? '<div class="nyp-fate-empty">当前暂无待启封的道侣红鸾心印（新结道侣契约后自动识别，或可在下方手动补录老档道侣）。</div>'
                : pendingSeals
                    .map((s) => {
                      const isSel = s.id === selectedSealId;
                      return `<button type="button" class="nyp-fate-target-item${isSel ? ' is-selected' : ''}" data-fate-seal-id="${escapeHtml(s.id)}">
                        <div class="nyp-fate-item-top">
                          <span>♡ ${escapeHtml(s.charName)} · 第 ${s.orderIndex} 枚心印</span>
                          <span class="nyp-fate-tag is-seal">成功率 ${s.successRate}%</span>
                        </div>
                        <div class="nyp-fate-item-sub">道侣境界：${escapeHtml(s.realm || '凡人')} · ${s.orderIndex === 1 ? '首次心印：仅开放特殊池抽取' : '第2+枚心印：抽取新气运 / 免耗材强化互斥二选一'}</div>
                      </button>`;
                    })
                    .join('');

            const activeSealOpHtml = activeSeal
              ? (() => {
                  const allowStrengthen = activeSeal.orderIndex >= 2 && eligibleSealTargets.length > 0;
                  const strengthenPickHtml =
                    selectedSealAction === 'strengthen' && allowStrengthen
                      ? `<div class="nyp-fate-list" style="max-height:150px;">
                          ${eligibleSealTargets
                            .map((t) => {
                              const isSel = t.name === selectedSealTarget;
                              return `<button type="button" class="nyp-fate-target-item${isSel ? ' is-selected' : ''}" data-fate-seal-target="${escapeHtml(t.name)}">
                                <div class="nyp-fate-item-top">
                                  <span>${escapeHtml(t.name)}</span>
                                  <span class="nyp-fate-tag is-seal">Lv.${t.level}/${t.maxLevel}</span>
                                </div>
                                <div class="nyp-fate-item-sub">${escapeHtml(t.nextPreviewLabel)}</div>
                              </button>`;
                            })
                            .join('')}
                        </div>`
                      : '';
                  return `<div class="nyp-fate-card">
                    <div class="nyp-fate-card-head">
                      <span class="nyp-fate-card-title">启封「${escapeHtml(activeSeal.charName)}」第 ${activeSeal.orderIndex} 枚红鸾心印</span>
                      <span class="nyp-fate-tag is-seal">成功率 ${activeSeal.successRate}%（按道侣境界计算）</span>
                    </div>
                    <div class="nyp-fate-mutex-grid">
                      <button type="button" class="nyp-fate-mutex-opt${selectedSealAction === 'draw' ? ' is-selected' : ''}" data-fate-seal-action="draw">
                        <div class="nyp-fate-item-top"><span>✦ 抽取道侣专属特殊气运</span><span class="nyp-fate-tag is-seal">池余 ${fate.eligibleHeartSealCount || 0}</span></div>
                        <div class="nyp-fate-item-sub">仅从道侣心印物理隔离池抽取（含好感度显示、弱点识破、透视神眼等）。</div>
                      </button>
                      <button type="button" class="nyp-fate-mutex-opt${selectedSealAction === 'strengthen' ? ' is-selected' : ''}" data-fate-seal-action="strengthen"${allowStrengthen ? '' : ' disabled'}>
                        <div class="nyp-fate-item-top"><span>◈ 免耗材强化已有特殊气运</span><span class="nyp-fate-tag">互斥</span></div>
                        <div class="nyp-fate-item-sub">${activeSeal.orderIndex <= 1 ? '首次心印仅限抽取，第 2 枚起解锁强化。' : eligibleSealTargets.length === 0 ? '当前尚未拥有可强化的特殊道侣池气运。' : '与抽取互斥，成功概率同此心印成功率，无需消耗其他气运。'}</div>
                      </button>
                    </div>
                    ${strengthenPickHtml}
                    <div class="nyp-fate-confirm-ops">
                      <button type="button" class="nyp-fate-btn is-seal" data-fate-act="run-heart-seal"${busyAction || (selectedSealAction === 'strengthen' && !selectedSealTarget) ? ' disabled' : ''}>♡ 启封心印执行${selectedSealAction === 'strengthen' ? `强化「${escapeHtml(selectedSealTarget)}」` : '特殊池抽取'}（${activeSeal.successRate}%）</button>
                    </div>
                  </div>`;
                })()
              : '';

            const manualRowsHtml =
              manualCandidates.length > 0
                ? `<div class="nyp-fate-confirm-ops">${manualCandidates
                    .map(
                      (c) =>
                        `<button type="button" class="nyp-fate-btn" data-fate-act="claim-candidate" data-claim-name="${escapeHtml(c.charName)}" data-claim-realm="${escapeHtml(c.realm || '凡人')}">+ 补录「${escapeHtml(c.charName)}」(${escapeHtml(c.realm || '凡人')})</button>`
                    )
                    .join('')}</div>`
                : '';

            const realmOptionsHtml = CANONICAL_MAJOR_REALMS.map(
              (r) => `<option value="${escapeHtml(r.name)}">${escapeHtml(r.name)}（${escapeHtml(r.world)}）</option>`
            ).join('');

            tabPanelHtml = `<div class="nyp-fate-card">
              <div class="nyp-fate-card-head">
                <span class="nyp-fate-card-title">待启封红鸾心印（累计已结 ${fate.totalSealsCount || 0} 枚 · 已用 ${fate.usedSealsCount || 0} 枚）</span>
                <span class="nyp-fate-tag is-seal">物理隔离池</span>
              </div>
              <div class="nyp-fate-list">${sealListHtml}</div>
            </div>
            ${activeSealOpHtml}
            <div class="nyp-fate-card">
              <div class="nyp-fate-card-head">
                <span class="nyp-fate-card-title">老档道侣心印补录（每人终身去重 1 枚）</span>
              </div>
              ${manualRowsHtml}
              <div class="nyp-fate-input-row">
                <input type="text" class="nyp-fate-inp" data-fate-claim-inp placeholder="输入已结心印道侣姓名..." />
                <select class="nyp-fate-sel" data-fate-claim-realm>${realmOptionsHtml}</select>
                <button type="button" class="nyp-fate-btn" data-fate-act="claim-manual">手动补录</button>
              </div>
            </div>`;
          }

          bodyEl.innerHTML = `<div class="nyp-fate-modal-wrap">
            <div class="nyp-fate-diff-bar">
              <div class="nyp-fate-diff-meta">
                <span class="nyp-fate-diff-title">原卡天道难度：${escapeHtml(fate.difficulty || '普通')}（开局：${escapeHtml(fate.openingDifficulty || '普通')}）</span>
                <span class="nyp-fate-diff-sub">仅可单向调高 · 真气运出率 ${Math.round((diffProfile.trueRate || 0.12) * 100)}% · 自动同步主对话天道规则</span>
              </div>
              <div class="nyp-fate-diff-seg" role="group" aria-label="原卡天道难度切换">${diffButtonsHtml}</div>
            </div>
            ${diffConfirmHtml}
            ${bannerHtml}
            <div class="nyp-fate-tabs" role="tablist">
              <button type="button" class="nyp-fate-tab${activeTab === 'draw' ? ' is-active' : ''}" data-fate-tab="draw" role="tab" aria-selected="${activeTab === 'draw' ? 'true' : 'false'}">✦ 破境抽取 (${fate.availableBreakthroughDraws || 0})</button>
              <button type="button" class="nyp-fate-tab${activeTab === 'strengthen' ? ' is-active' : ''}" data-fate-tab="strengthen" role="tab" aria-selected="${activeTab === 'strengthen' ? 'true' : 'false'}">◈ 气运强化</button>
              <button type="button" class="nyp-fate-tab${activeTab === 'heart-seal' ? ' is-active' : ''}" data-fate-tab="heart-seal" role="tab" aria-selected="${activeTab === 'heart-seal' ? 'true' : 'false'}">♡ 红鸾心印 (${pendingSeals.length})</button>
            </div>
            ${tabPanelHtml}
          </div>`;
        };

        renderContent();

        bodyEl.addEventListener('click', async (ev) => {
          const targetEl = ev.target?.closest?.('button');
          if (!targetEl || targetEl.disabled) return;
          ev.stopPropagation();

          const tabAttr = targetEl.getAttribute('data-fate-tab');
          if (tabAttr) {
            activeTab = tabAttr;
            pendingPluginFodderConfirm = false;
            renderContent();
            return;
          }

          const diffAttr = targetEl.getAttribute('data-fate-diff');
          if (diffAttr) {
            const curFate = readLatestFateState();
            if (curFate && canUpgradeDifficulty(curFate.difficulty, diffAttr)) {
              pendingDiffUpgrade = diffAttr;
              renderContent();
            }
            return;
          }

          const targetFortuneAttr = targetEl.getAttribute('data-fate-target');
          if (targetFortuneAttr) {
            selectedTargetName = targetFortuneAttr;
            selectedFodders.delete(targetFortuneAttr);
            pendingPluginFodderConfirm = false;
            renderContent();
            return;
          }

          const fodderAttr = targetEl.getAttribute('data-fate-fodder');
          if (fodderAttr) {
            if (selectedFodders.has(fodderAttr)) selectedFodders.delete(fodderAttr);
            else selectedFodders.add(fodderAttr);
            pendingPluginFodderConfirm = false;
            renderContent();
            return;
          }

          const sealIdAttr = targetEl.getAttribute('data-fate-seal-id');
          if (sealIdAttr) {
            selectedSealId = sealIdAttr;
            renderContent();
            return;
          }

          const sealActionAttr = targetEl.getAttribute('data-fate-seal-action');
          if (sealActionAttr === 'draw' || sealActionAttr === 'strengthen') {
            selectedSealAction = sealActionAttr;
            renderContent();
            return;
          }

          const sealTargetAttr = targetEl.getAttribute('data-fate-seal-target');
          if (sealTargetAttr) {
            selectedSealTarget = sealTargetAttr;
            renderContent();
            return;
          }

          const act = targetEl.getAttribute('data-fate-act');
          if (!act || busyAction) return;

          if (act === 'cancel-diff') {
            pendingDiffUpgrade = '';
            renderContent();
            return;
          }
          if (act === 'confirm-diff') {
            const nextTier = targetEl.getAttribute('data-diff-target') || pendingDiffUpgrade;
            pendingDiffUpgrade = '';
            const res = hostAdapter.upgradeDifficulty?.(nextTier);
            resultBanner = res?.ok
              ? { tone: 'ok', text: `天道难度已单向升阶至「${res.difficulty}」，主对话规则与真气运出率已同步生效。` }
              : { tone: 'error', text: res?.reason || '调整难度失败' };
            await refresh(true, { bypassFocusGuard: true });
            renderContent();
            return;
          }
          if (act === 'draw-triple') {
            const res = hostAdapter.generateBreakthroughTriple?.();
            resultBanner = res?.ok
              ? { tone: 'ok', text: '天机已化三象，请任选其一纳为己用（择取后消耗 1 次破境抽取）。' }
              : { tone: 'error', text: res?.reason || '生成天命三选一失败' };
            renderContent();
            return;
          }
          if (act === 'draw-single' || act === 'pick-triple') {
            busyAction = true;
            renderContent();
            try {
              const chosenName = act === 'pick-triple' ? targetEl.getAttribute('data-choice-name') || '' : '';
              const res = await hostAdapter.executeBreakthroughDraw?.({ chosenName });
              resultBanner = res?.ok
                ? { tone: 'ok', text: `✦ 破境造化已成：获得「${res.drawnFortune?.name || ''}」！` }
                : { tone: 'error', text: res?.reason || '破境抽取失败' };
              await refresh(true, { bypassFocusGuard: true });
            } catch (err) {
              console.warn('[hudRenderer] breakthrough draw failed:', err);
              resultBanner = { tone: 'error', text: err?.message || '破境抽取异常' };
            } finally {
              busyAction = false;
              renderContent();
            }
            return;
          }
          if (act === 'cancel-strengthen') {
            pendingPluginFodderConfirm = false;
            renderContent();
            return;
          }
          if (act === 'run-strengthen' || act === 'confirm-strengthen') {
            const curFate = readLatestFateState();
            const pluginSet = new Set(curFate?.pluginDrivingFortunes || []);
            const fodderArr = Array.from(selectedFodders);
            const hasPluginFodder = fodderArr.some((n) => pluginSet.has(n));
            if (act === 'run-strengthen' && hasPluginFodder && !pendingPluginFodderConfirm) {
              pendingPluginFodderConfirm = true;
              renderContent();
              return;
            }
            pendingPluginFodderConfirm = false;
            busyAction = true;
            renderContent();
            try {
              const res = await hostAdapter.executeRegularStrengthen?.({
                targetName: selectedTargetName,
                fodderNames: fodderArr,
              });
              selectedFodders.clear();
              resultBanner = res?.ok
                ? { tone: res.succeeded ? 'ok' : 'warn', text: res.summary || '强化结算完成' }
                : { tone: 'error', text: res?.reason || '气运强化失败' };
              await refresh(true, { bypassFocusGuard: true });
            } catch (err) {
              console.warn('[hudRenderer] regular strengthen failed:', err);
              resultBanner = { tone: 'error', text: err?.message || '气运强化异常' };
            } finally {
              busyAction = false;
              renderContent();
            }
            return;
          }
          if (act === 'run-heart-seal') {
            busyAction = true;
            renderContent();
            try {
              const res = await hostAdapter.executeHeartSealAction?.({
                sealId: selectedSealId,
                action: selectedSealAction,
                targetName: selectedSealAction === 'strengthen' ? selectedSealTarget : '',
              });
              resultBanner = res?.ok
                ? { tone: res.succeeded ? 'ok' : 'warn', text: res.summary || '红鸾心印启封完成' }
                : { tone: 'error', text: res?.reason || '红鸾心印启封失败' };
              await refresh(true, { bypassFocusGuard: true });
            } catch (err) {
              console.warn('[hudRenderer] heart seal execution failed:', err);
              resultBanner = { tone: 'error', text: err?.message || '红鸾心印启封异常' };
            } finally {
              busyAction = false;
              renderContent();
            }
            return;
          }
          if (act === 'claim-candidate' || act === 'claim-manual') {
            const cName =
              act === 'claim-candidate'
                ? targetEl.getAttribute('data-claim-name') || ''
                : String(bodyEl.querySelector('[data-fate-claim-inp]')?.value || '').trim();
            const cRealm =
              act === 'claim-candidate'
                ? targetEl.getAttribute('data-claim-realm') || '凡人'
                : String(bodyEl.querySelector('[data-fate-claim-realm]')?.value || '凡人');
            const res = hostAdapter.manualClaimCompanionSeal?.(cName, cRealm);
            resultBanner = res?.ok
              ? {
                  tone: 'ok',
                  text: `已补录「${res.seal?.charName || cName}」第 ${res.seal?.orderIndex || 1} 枚红鸾心印（成功率 ${res.seal?.successRate || 15}%）。`,
                }
              : { tone: 'error', text: res?.reason || '补录心印失败' };
            await refresh(true, { bypassFocusGuard: true });
            renderContent();
          }
        });
      },
    });
  }

  function unmountAllL2Widgets() {
    for (const entry of mountedUserWidgets.values()) {
      try { entry.cleanup?.(); } catch {}
      try { entry.widget?.unmount?.(entry.rootEl, entry.ctx); } catch {}
    }
    mountedUserWidgets.clear();
    for (const entry of mountedCharWidgets.values()) {
      try { entry.cleanup?.(); } catch {}
      try { entry.widget?.unmount?.(entry.rootEl, entry.ctx); } catch {}
    }
    mountedCharWidgets.clear();
  }

  function renderWidgetBadgeHtml(badgeVal) {
    if (badgeVal === null || badgeVal === undefined || badgeVal === false || badgeVal === '') return '';
    if (badgeVal === true) {
      return '<span class="nyp-l2-badge-dot" aria-hidden="true"></span>';
    }
    const str = String(badgeVal).trim();
    if (!str || str === '0') return '';
    return `<span class="nyp-l2-badge-count">${escapeHtml(str.slice(0, 6))}</span>`;
  }

  function navigateToPeer(opts = {}) {
    closeSubModal({ all: true });
    if (!isDrawerOpen) openFloatingDrawer(true);
    const wrap = shadowRoot?.querySelector?.('.nyp-wrap');
    if (!wrap) return;
    const targetSide = opts?.side === 'user' ? 'user' : 'char';
    const rawWidgetId = String(opts?.widgetId || '').trim();
    const targetWidgetId = extractExternalWidgetIdFromVisionTab(rawWidgetId) || rawWidgetId;
    if (targetSide === 'user') {
      wrap.__nypOpenRightUser?.({ preserveScroll: false });
      wrap.__nypActivateUserL2Tab?.(targetWidgetId || 'qiyun');
      return;
    }
    const targetCharName = String(opts?.charName || '').trim();
    const visionModule = targetWidgetId ? `widget:${targetWidgetId}` : '';
    wrap.__nypActivateCharByName?.(targetCharName, visionModule, { preserveScroll: false });
  }

  function getCurrentOutputMode(snapOverride = null) {
    if (typeof hostAdapter.getOutputMode === 'function') {
      try {
        return hostAdapter.getOutputMode() === 'extra-api' ? 'extra-api' : 'main-chat';
      } catch {
        // fallback below
      }
    }
    const snap = snapOverride || hostAdapter.getSnapshot() || {};
    return normalizeExtraApiConfig(snap.settings?.extraApi).enabled ? 'extra-api' : 'main-chat';
  }

  function buildWidgetHostDeps() {
    const getLiveSnap = () => hostAdapter.getSnapshot() || {};
    return {
      getOutputMode: () => getCurrentOutputMode(),
      getStatData: () => getLiveSnap().statData || {},
      mutateStatData: async (fn) => {
        if (typeof hostAdapter.mutateStatDataSafeViaMvu === 'function') {
          const res = await hostAdapter.mutateStatDataSafeViaMvu(fn);
          if (res?.ok) {
            void refresh(true);
          }
          return res;
        }
        return { ok: false, reason: '当前宿主未挂载 stat_data 写回接口' };
      },
      getWidgetState: (widgetId) =>
        typeof hostAdapter.getL2WidgetState === 'function' ? hostAdapter.getL2WidgetState(widgetId) : {},
      setWidgetState: (widgetId, patchOrFn) =>
        typeof hostAdapter.setL2WidgetState === 'function'
          ? hostAdapter.setL2WidgetState(widgetId, patchOrFn)
          : {},
      getUiSettings: (widgetId) =>
        typeof hostAdapter.getL2WidgetUiSettings === 'function'
          ? hostAdapter.getL2WidgetUiSettings(widgetId)
          : {},
      setUiSettings: (widgetId, patch) =>
        typeof hostAdapter.setL2WidgetUiSettings === 'function'
          ? hostAdapter.setL2WidgetUiSettings(widgetId, patch)
          : {},
      triggerImmediateAction: async (widgetId, record) => {
        if (typeof hostAdapter.triggerImmediateL2Action === 'function') {
          return await hostAdapter.triggerImmediateL2Action(widgetId, record);
        }
        return { ok: false, reason: '当前宿主未挂载即时触发通道' };
      },
      abortExtraApiRequest: (reason) => hostAdapter.abortExtraApiRequest?.(reason),
      openSubModal,
      closeSubModal,
      navigateToPeer,
      isMobile: getDeviceMode() === 'mobile',
      resolvePortrait: (name, opts = {}) => {
        const snap = getLiveSnap();
        const pm = getPortraitManagerSafe(snap.portraits);
        const heroName = String(safeVal(snap.statData?.主角?.姓名) || '道友').trim();
        const heroGender = String(safeVal(snap.statData?.主角?.性别) || '').trim();
        return pm.resolvePortraitForTarget(
          { name: name || heroName, ...(opts || {}) },
          { heroName, heroGender }
        );
      },
      notify: (level, msg) => {
        if (typeof hostAdapter.notifyHost === 'function') {
          hostAdapter.notifyHost(level, msg);
        } else {
          console.info(`[DaoyuanL2Widget][${level}] ${msg}`);
        }
      },
      onWidgetStateChanged: (changedWidgetId) => {
        refreshMountedL2WidgetsOnStateChange(changedWidgetId);
      },
    };
  }

  function resolveCharRecordForWidgetCtx(statData, charName) {
    const clean = String(charName || '').trim();
    if (!clean) return { charData: null, charItem: null, isSpiritPet: false };
    const cached = lastCollectedCharsByName.get(clean) || null;
    if (cached) {
      return {
        charData: cached.rawObj ?? null,
        charItem: cached,
        isSpiritPet: Boolean(cached.isSpiritPet),
      };
    }
    const sd = statData || {};
    if (sd.道侣 && Object.prototype.hasOwnProperty.call(sd.道侣, clean)) {
      return { charData: safeVal(sd.道侣[clean]) || sd.道侣[clean], charItem: null, isSpiritPet: false };
    }
    if (sd.灵宠 && Object.prototype.hasOwnProperty.call(sd.灵宠, clean)) {
      return { charData: safeVal(sd.灵宠[clean]) || sd.灵宠[clean], charItem: null, isSpiritPet: true };
    }
    if (sd.人物 && Object.prototype.hasOwnProperty.call(sd.人物, clean)) {
      return { charData: safeVal(sd.人物[clean]) || sd.人物[clean], charItem: null, isSpiritPet: false };
    }
    return { charData: null, charItem: null, isSpiritPet: false };
  }

  function buildWidgetCtx(side, targetCharName = '', containerEl = null, extraCtx = {}) {
    const snap = hostAdapter.getSnapshot() || {};
    const cleanCharName = side === 'char' ? String(targetCharName || '').trim() : '';
    const resolvedChar =
      side === 'char'
        ? resolveCharRecordForWidgetCtx(snap.statData || {}, cleanCharName)
        : { charData: null, charItem: null, isSpiritPet: false };
    return {
      side,
      charName: cleanCharName,
      targetCharName: cleanCharName,
      charData: resolvedChar.charData,
      charItem: resolvedChar.charItem,
      isSpiritPet: resolvedChar.isSpiritPet,
      charActivated: Boolean(extraCtx?.charActivated),
      isMobileMode: getDeviceMode() === 'mobile',
      theme: snap.settings?.theme || 'pine-gold',
      outputMode: getCurrentOutputMode(snap),
      crossRealmFortuneLink: Boolean(hostAdapter.getCrossRealmFortuneLink?.() ?? getL2WidgetCrossRealmLink()),
      enableDarkLivestream: Boolean(
        hostAdapter.getEnableDarkLivestream?.() ?? (snap.settings?.enableDarkLivestream !== false)
      ),
      hasActiveInput: detectWidgetActiveInput(shadowRoot, containerEl),
    };
  }

  function mountOrUpdateUserWidget(widgetId, updateOpts = {}) {
    if (!shadowRoot || !widgetId || widgetId === 'qiyun') return;
    const widget = getL2Widget(widgetId);
    if (!widget) return;
    const slotEl = shadowRoot.querySelector(
      `.nyp-user-l2-widget-slot[data-user-widget-slot="${cssAttrEscape(widgetId)}"]`
    );
    if (!slotEl) return;

    ensureWidgetCssInShadowRoot(shadowRoot, widget);
    const bridge = createL2WidgetBridge(widget, {
      ...buildWidgetHostDeps(),
      side: 'user',
      targetCharName: '',
    });
    const ctx = buildWidgetCtx('user', '', slotEl);
    const existing = mountedUserWidgets.get(widgetId);
    const reason = updateOpts?.reason === 'passive' ? 'passive' : 'active';

    if (existing && existing.rootEl === slotEl) {
      existing.ctx = ctx;
      if (reason === 'passive' && ctx.hasActiveInput) {
        deferredPassiveUserWidgetIds.add(widgetId);
        return;
      }
      if (typeof widget.update === 'function') {
        try {
          widget.update(slotEl, bridge, ctx);
        } catch (err) {
          slotEl.innerHTML = `<div class="nyp-widget-err-card">组件「${escapeHtml(widget.title)}」更新失败：${escapeHtml(err?.message || '未知异常')}</div>`;
        }
      }
      return;
    }

    if (existing) {
      try { existing.cleanup?.(); } catch {}
      try { existing.widget?.unmount?.(existing.rootEl, existing.ctx); } catch {}
      mountedUserWidgets.delete(widgetId);
    }

    slotEl.innerHTML = '';
    try {
      const cleanup = widget.mount(slotEl, bridge, ctx);
      mountedUserWidgets.set(widgetId, {
        widget,
        rootEl: slotEl,
        cleanup: typeof cleanup === 'function' ? cleanup : null,
        ctx,
      });
    } catch (err) {
      slotEl.innerHTML = `<div class="nyp-widget-err-card">组件「${escapeHtml(widget.title)}」挂载失败：${escapeHtml(err?.message || '未知异常')}</div>`;
    }
  }

  function mountOrUpdateActiveCharWidget(charNameOverride = '', visionIdOverride = '', updateOpts = {}) {
    if (!shadowRoot) return;
    const activeView = shadowRoot.querySelector('.nyp-char-detail-view.is-active');
    if (!activeView) return;
    const charName = charNameOverride || activeView.getAttribute('data-char-name') || '';
    const normalizedVisionId = normalizeExternalVisionTabId(visionIdOverride);
    const overrideWidgetId = extractExternalWidgetIdFromVisionTab(visionIdOverride);
    const activePanel =
      (normalizedVisionId
        ? activeView.querySelector(`.nyp-vision-panel[data-vision-panel="${cssAttrEscape(normalizedVisionId)}"]`)
        : null) ||
      (overrideWidgetId
        ? activeView.querySelector(`.nyp-vision-panel[data-l2-widget-panel="${cssAttrEscape(overrideWidgetId)}"]`)
        : null) ||
      activeView.querySelector('.nyp-vision-panel.is-active');
    const widgetId = activePanel?.getAttribute('data-l2-widget-panel') || '';
    if (!widgetId) return;

    const widget = getL2Widget(widgetId);
    if (!widget) return;
    const mountEl = activePanel.querySelector(
      `.nyp-char-widget-mount[data-l2-widget-mount="${cssAttrEscape(widgetId)}"]`
    );
    if (!mountEl) return;

    ensureWidgetCssInShadowRoot(shadowRoot, widget);
    const bridge = createL2WidgetBridge(widget, {
      ...buildWidgetHostDeps(),
      side: 'char',
      targetCharName: charName,
    });
    const ctx = buildWidgetCtx('char', charName, mountEl, {
      charActivated: Boolean(updateOpts?.charActivated),
    });
    const mapKey = `${charName}::${widgetId}`;
    const existing = mountedCharWidgets.get(mapKey);
    const reason = updateOpts?.reason === 'passive' ? 'passive' : 'active';

    if (existing && existing.rootEl === mountEl) {
      existing.ctx = ctx;
      if (reason === 'passive' && ctx.hasActiveInput) {
        deferredPassiveCharWidgetKeys.add(mapKey);
        return;
      }
      if (typeof widget.update === 'function') {
        try {
          widget.update(mountEl, bridge, ctx);
        } catch (err) {
          mountEl.innerHTML = `<div class="nyp-widget-err-card">组件「${escapeHtml(widget.title)}」更新失败：${escapeHtml(err?.message || '未知异常')}</div>`;
        }
      }
      return;
    }

    if (existing) {
      try { existing.cleanup?.(); } catch {}
      try { existing.widget?.unmount?.(existing.rootEl, existing.ctx); } catch {}
      mountedCharWidgets.delete(mapKey);
    }

    mountEl.innerHTML = '';
    try {
      const cleanup = widget.mount(mountEl, bridge, ctx);
      mountedCharWidgets.set(mapKey, {
        widget,
        rootEl: mountEl,
        cleanup: typeof cleanup === 'function' ? cleanup : null,
        ctx,
      });
    } catch (err) {
      mountEl.innerHTML = `<div class="nyp-widget-err-card">组件「${escapeHtml(widget.title)}」挂载失败：${escapeHtml(err?.message || '未知异常')}</div>`;
    }
  }

  function refreshMountedL2WidgetsOnStateChange(changedWidgetId) {
    if (!shadowRoot || destroyed) return;
    const hostDeps = buildWidgetHostDeps();
    const widget = getL2Widget(changedWidgetId);
    if (widget && typeof widget.getBadge === 'function') {
      const escWid = cssAttrEscape(changedWidgetId);
      // Update Right-Pane User tab badge with `side: 'user'`
      let userBadgeVal = null;
      try {
        userBadgeVal = widget.getBadge(
          createL2WidgetBridge(widget, { ...hostDeps, side: 'user', targetCharName: '' }),
          { side: 'user', charName: '', targetCharName: '' }
        );
      } catch {}
      const userBadgeHtml = renderWidgetBadgeHtml(userBadgeVal);
      shadowRoot
        .querySelectorAll(`.nyp-user-l2-tab[data-user-l2-tab="${escWid}"]`)
        .forEach((btn) => {
          btn.querySelectorAll('.nyp-l2-badge-dot, .nyp-l2-badge-count').forEach((n) => n.remove());
          if (userBadgeHtml) btn.insertAdjacentHTML('beforeend', userBadgeHtml);
        });
      // Update Left-Pane Char micro-tab badges independently per character view
      shadowRoot
        .querySelectorAll(`.nyp-vision-tab[data-l2-widget-id="${escWid}"]`)
        .forEach((btn) => {
          const charView = btn.closest?.('.nyp-char-detail-view');
          const cName = String(charView?.getAttribute?.('data-char-name') || '').trim();
          let charBadgeVal = null;
          try {
            charBadgeVal = widget.getBadge(
              createL2WidgetBridge(widget, { ...hostDeps, side: 'char', targetCharName: cName }),
              { side: 'char', charName: cName, targetCharName: cName }
            );
          } catch {}
          const charBadgeHtml = renderWidgetBadgeHtml(charBadgeVal);
          btn.querySelectorAll('.nyp-l2-badge-dot, .nyp-l2-badge-count').forEach((n) => n.remove());
          if (charBadgeHtml) btn.insertAdjacentHTML('beforeend', charBadgeHtml);
        });
    }
    // Active state updates execute immediately with live `ctx.hasActiveInput`
    if (mountedUserWidgets.has(changedWidgetId)) {
      mountOrUpdateUserWidget(changedWidgetId, { reason: 'active' });
    }
    for (const [k] of mountedCharWidgets.entries()) {
      if (k.endsWith(`::${changedWidgetId}`)) {
        mountOrUpdateActiveCharWidget('', '', { reason: 'active' });
        break;
      }
    }
  }

  function refreshAllMountedL2WidgetsPassive(opts = {}) {
    if (!shadowRoot || destroyed) return;
    const includeBadges = opts?.includeBadges !== false;
    const hostDeps = buildWidgetHostDeps();
    if (includeBadges) {
      const seenBadgeIds = new Set();
      for (const widgetId of mountedUserWidgets.keys()) seenBadgeIds.add(widgetId);
      for (const [mapKey, entry] of mountedCharWidgets.entries()) {
        const sepIdx = mapKey.lastIndexOf('::');
        const wid = sepIdx > 0 ? mapKey.slice(sepIdx + 2) : entry?.widget?.id || '';
        if (wid) seenBadgeIds.add(wid);
      }
      shadowRoot.querySelectorAll('.nyp-user-l2-tab[data-user-l2-tab]').forEach((btn) => {
        const wid = String(btn.getAttribute('data-user-l2-tab') || '').trim();
        if (wid) seenBadgeIds.add(wid);
      });
      shadowRoot.querySelectorAll('.nyp-vision-tab[data-l2-widget-id]').forEach((btn) => {
        const wid = String(btn.getAttribute('data-l2-widget-id') || '').trim();
        if (wid) seenBadgeIds.add(wid);
      });
      for (const wid of seenBadgeIds) {
        const widget = getL2Widget(wid);
        if (!widget || typeof widget.getBadge !== 'function') continue;
        const escWid = cssAttrEscape(wid);
        let userBadgeVal = null;
        try {
          userBadgeVal = widget.getBadge(
            createL2WidgetBridge(widget, { ...hostDeps, side: 'user', targetCharName: '' }),
            { side: 'user', charName: '', targetCharName: '' }
          );
        } catch {}
        const userBadgeHtml = renderWidgetBadgeHtml(userBadgeVal);
        shadowRoot
          .querySelectorAll(`.nyp-user-l2-tab[data-user-l2-tab="${escWid}"]`)
          .forEach((btn) => {
            btn.querySelectorAll('.nyp-l2-badge-dot, .nyp-l2-badge-count').forEach((n) => n.remove());
            if (userBadgeHtml) btn.insertAdjacentHTML('beforeend', userBadgeHtml);
          });
        shadowRoot
          .querySelectorAll(`.nyp-vision-tab[data-l2-widget-id="${escWid}"]`)
          .forEach((btn) => {
            const charView = btn.closest?.('.nyp-char-detail-view');
            const cName = String(charView?.getAttribute?.('data-char-name') || '').trim();
            let charBadgeVal = null;
            try {
              charBadgeVal = widget.getBadge(
                createL2WidgetBridge(widget, { ...hostDeps, side: 'char', targetCharName: cName }),
                { side: 'char', charName: cName, targetCharName: cName }
              );
            } catch {}
            const charBadgeHtml = renderWidgetBadgeHtml(charBadgeVal);
            btn.querySelectorAll('.nyp-l2-badge-dot, .nyp-l2-badge-count').forEach((n) => n.remove());
            if (charBadgeHtml) btn.insertAdjacentHTML('beforeend', charBadgeHtml);
          });
      }
    }
    // Notify all mounted User-side L2 widgets with focus-protection (`reason: 'passive'`)
    for (const widgetId of Array.from(mountedUserWidgets.keys())) {
      mountOrUpdateUserWidget(widgetId, { reason: 'passive' });
    }
    // Notify all mounted Char-side L2 widgets with focus-protection (`reason: 'passive'`)
    for (const [mapKey, entry] of Array.from(mountedCharWidgets.entries())) {
      const sepIdx = mapKey.lastIndexOf('::');
      const charName = sepIdx > 0 ? mapKey.slice(0, sepIdx) : '';
      const widgetId = sepIdx > 0 ? mapKey.slice(sepIdx + 2) : entry?.widget?.id || '';
      if (!widgetId || !entry?.rootEl || entry.rootEl.isConnected === false) continue;
      const widget = getL2Widget(widgetId);
      if (!widget) continue;
      const ctx = buildWidgetCtx('char', charName, entry.rootEl);
      entry.ctx = ctx;
      if (ctx.hasActiveInput) {
        deferredPassiveCharWidgetKeys.add(mapKey);
        continue;
      }
      if (typeof widget.update === 'function') {
        try {
          const bridge = createL2WidgetBridge(widget, {
            ...hostDeps,
            side: 'char',
            targetCharName: charName,
          });
          widget.update(entry.rootEl, bridge, ctx);
        } catch (err) {
          entry.rootEl.innerHTML = `<div class="nyp-widget-err-card">组件「${escapeHtml(widget.title)}」更新失败：${escapeHtml(err?.message || '未知异常')}</div>`;
        }
      }
    }
  }

  function refreshMountedL2WidgetsOnOutputModeChange() {
    refreshAllMountedL2WidgetsPassive({ includeBadges: true });
  }

  function buildOutputModeBtnState(settings, liveStatus, isMobileMode) {
    const apiCfg = normalizeExtraApiConfig(settings?.extraApi);
    const enabled = Boolean(apiCfg.enabled);
    const running = liveStatus?.state === 'running';
    const chanLabel = getExtraApiProviderLabel(apiCfg.provider);
    if (!enabled) {
      return {
        mode: 'main-chat',
        active: false,
        running: false,
        label: isMobileMode ? '✦ 随AI' : '✦ 随AI直出',
        title: '当前：随主对话 AI 一并直出侧车洞察；点击切换为额外 API 独立静默输出',
      };
    }
    if (running) {
      return {
        mode: 'extra-api',
        active: true,
        running: true,
        label: isMobileMode ? '⚡ 推演中' : '⚡ 推演中…',
        title: `当前：额外 API 正在后台静默推演（通道：${chanLabel}）`,
      };
    }
    return {
      mode: 'extra-api',
      active: true,
      running: false,
      label: '⚡ 额外API',
      title: `当前：额外 API 独立静默输出（通道：${chanLabel}）；点击切回随主对话 AI 直出`,
    };
  }

  function syncApiHeaderBtnVisual() {
    if (!shadowRoot) return;
    const snap = hostAdapter.getSnapshot();
    const apiCfg = normalizeExtraApiConfig(snap.settings?.extraApi);
    const liveStatus = hostAdapter.getExtraApiStatus?.() || apiPopoverStatus;
    const isMobileMode = getDeviceMode() === 'mobile';
    const modeState = buildOutputModeBtnState(snap.settings, liveStatus, isMobileMode);

    const modeBtn = shadowRoot.querySelector('[data-hud-act="toggle-output-mode"]');
    if (modeBtn) {
      modeBtn.textContent = modeState.label;
      modeBtn.setAttribute('title', modeState.title);
      modeBtn.setAttribute('aria-pressed', modeState.active ? 'true' : 'false');
      modeBtn.setAttribute('data-output-mode', modeState.mode);
      modeBtn.classList.toggle('is-api-active', modeState.active);
      modeBtn.classList.toggle('is-api-running', modeState.running);
    }

    const apiBtn = shadowRoot.querySelector('[data-hud-act="toggle-api"]');
    if (apiBtn) {
      apiBtn.classList.toggle('is-api-active', Boolean(apiCfg.enabled));
      apiBtn.classList.toggle('is-api-running', liveStatus?.state === 'running');
    }

    if (isApiPopoverOpen && apiPopoverMaskEl) {
      apiPopoverMaskEl.querySelectorAll('[data-api-output-mode]').forEach((segBtn) => {
        const isExtraBtn = segBtn.getAttribute('data-api-output-mode') === 'extra-api';
        const isAct = isExtraBtn ? Boolean(apiCfg.enabled) : !apiCfg.enabled;
        segBtn.classList.toggle('is-active', isAct);
        segBtn.classList.toggle('is-extra', isExtraBtn && isAct);
        segBtn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      const popEnabledChk = apiPopoverMaskEl.querySelector('[data-api-field="enabled"]');
      if (popEnabledChk && popEnabledChk !== shadowRoot.activeElement) {
        popEnabledChk.checked = Boolean(apiCfg.enabled);
      }
      const popAutoChk = apiPopoverMaskEl.querySelector('[data-api-field="autoParseOnMissing"]');
      if (popAutoChk && popAutoChk !== shadowRoot.activeElement) {
        popAutoChk.checked = Boolean(apiCfg.autoParseOnMissing);
      }
    }

    const curOutputMode = modeState.mode;
    if (lastSyncedOutputMode && lastSyncedOutputMode !== curOutputMode) {
      lastSyncedOutputMode = curOutputMode;
      refreshMountedL2WidgetsOnOutputModeChange();
    } else if (!lastSyncedOutputMode) {
      lastSyncedOutputMode = curOutputMode;
    }
  }

  function handleExtraApiStatusChange(status) {
    if (destroyed) return;
    apiPopoverStatus = status && typeof status === 'object' ? { ...status } : { state: 'idle', message: '' };
    syncApiHeaderBtnVisual();
    const statusBox = shadowRoot?.querySelector?.('.nyp-api-pop-status');
    if (statusBox && apiPopoverStatus.message) {
      statusBox.textContent = apiPopoverStatus.message;
      statusBox.setAttribute('data-tone', apiPopoverStatus.state === 'error' ? 'error' : 'info');
    }
  }

  function openApiPopover(initialTab = apiPopoverActiveTab, openOpts = {}) {
    if (!shadowRoot) return;
    shadowRoot.querySelector('.nyp-wrap')?.__nypCancelFlip?.();
    const scrollHost = shadowRoot.querySelector('.nyp-hud-scroll');
    if (!scrollHost) return;
    closeApiPopover();
    apiPopoverActiveTab = initialTab === 'prompts' ? 'prompts' : 'api';

    const snap = hostAdapter.getSnapshot();
    const curApi = normalizeExtraApiConfig(snap.settings?.extraApi);
    let curPm = normalizePromptManagerConfig(
      hostAdapter.getPromptConfig?.() || snap.settings?.promptManager
    );
    let pmSubView = 'core'; // 'core' | 'widgets'
    let editingEntryId = null;
    let isCreatingEntry = false;
    let editingWidgetId = null;
    let previewWidgetId = null;
    let widgetPreviewChannel = 'immediate'; // 'immediate' | 'extra-api' | 'main-chat'
    let importPickerOpen = false;
    let previewOpen = false;
    let previewTarget = 'extra-api';

    const hasSavedKey = Boolean(curApi.apiKey && String(curApi.apiKey).trim().length > 0);
    const hasSavedVertexToken = Boolean(curApi.vertexAccessToken && String(curApi.vertexAccessToken).trim().length > 0);
    const hasSavedVertexSa = Boolean(curApi.vertexServiceAccountJson && String(curApi.vertexServiceAccountJson).trim().length > 0);
    const liveStatus = hostAdapter.getExtraApiStatus?.() || apiPopoverStatus;
    const customOpenNotice =
      typeof openOpts === 'string'
        ? openOpts
        : typeof openOpts?.statusMessage === 'string'
          ? openOpts.statusMessage
          : '';
    const customOpenNoticeIsErr = Boolean(openOpts && typeof openOpts === 'object' && openOpts.isError);
    const statusInitMsg =
      customOpenNotice ||
      liveStatus?.message ||
      (curApi.enabled
        ? `当前通道：${curApi.provider === 'st-native' ? '酒馆原生通道' : `${curApi.provider} · ${curApi.model || '未指定模型'}`}（超时 ${curApi.timeoutSec || 180}s）`
        : '独立解析未启用；开启后可由独立 API 异步补全当层侧车洞察。');

    const readReprocessStatus = () => {
      if (typeof hostAdapter.getReprocessFloorStatus === 'function') {
        return hostAdapter.getReprocessFloorStatus();
      }
      const floorNum = Number(snap?.sidecarFloorId ?? snap?.floorId);
      if (Number.isInteger(floorNum) && floorNum >= 1) {
        return {
          canReprocess: typeof hostAdapter.reprocessLatestFloorVariables === 'function',
          running: false,
          targetIdx: floorNum,
          prevFloorIdx: floorNum - 1,
          swipeId: 0,
          reason:
            typeof hostAdapter.reprocessLatestFloorVariables === 'function'
              ? `将以 #${floorNum - 1} 楼为基线重算 #${floorNum} 楼 MVU 变量与侧车`
              : '当前宿主未挂载本层变量重算接口',
        };
      }
      return {
        canReprocess: false,
        running: false,
        targetIdx: Number.isInteger(floorNum) ? floorNum : -1,
        prevFloorIdx: -1,
        swipeId: 0,
        reason: '开局第 #0 层为初始变量层，请从第 #1 层起使用重新处理变量',
      };
    };
    const initReprocess = readReprocessStatus();
    const formatReprocessBtnLabel = (st) =>
      st?.running
        ? `⟳ 正在重算${Number.isInteger(st?.targetIdx) && st.targetIdx >= 1 ? ` #${st.targetIdx}` : ''}…`
        : Number.isInteger(st?.targetIdx) && st.targetIdx >= 1
          ? `⟳ 重新处理本层变量 (#${st.targetIdx})`
          : '⟳ 重新处理本层变量';
    const formatReprocessMetaTitle = (st) =>
      Number.isInteger(st?.targetIdx) && st.targetIdx >= 1
        ? `楼层维护 · 目标 #${st.targetIdx}${Number.isInteger(st?.prevFloorIdx) && st.prevFloorIdx >= 0 ? `（基线 #${st.prevFloorIdx}）` : ''}`
        : '楼层维护 · MVU 变量重算';

    const mask = doc.createElement('div');
    mask.className = 'nyp-api-popover-mask';
    mask.innerHTML = `<div class="nyp-api-popover" role="dialog" aria-label="道渊枢机：API 通道与提示词管理">
      <div class="nyp-api-pop-top">
        <div class="nyp-api-pop-head">
          <span class="nyp-api-pop-title">⚙ 道渊枢机 · 通道与提示词</span>
          <button type="button" class="nyp-hud-btn" data-api-act="close">关闭 ✕</button>
        </div>
        <div class="nyp-api-maint-bar" data-reprocess-bar>
          <div class="nyp-api-maint-meta">
            <span class="nyp-api-maint-title" data-reprocess-title>${escapeHtml(formatReprocessMetaTitle(initReprocess))}</span>
            <span class="nyp-api-maint-sub" data-reprocess-sub title="${escapeHtml(initReprocess.reason || '')}">${escapeHtml(initReprocess.reason || '')}</span>
          </div>
          <button type="button" class="nyp-hud-btn" data-api-act="open-fate" title="打开天命造化台（原卡难度 / 破境抽取 / 气运强化 / 红鸾心印）">✦ 天命造化台${snap.fateState?.difficulty ? ` (${escapeHtml(snap.fateState.difficulty)})` : ''}</button>
          <button type="button" class="nyp-hud-btn nyp-reprocess-btn${initReprocess.running ? ' is-running' : ''}" data-api-act="reprocess-vars"${initReprocess.canReprocess ? '' : ' disabled'} title="${escapeHtml(initReprocess.reason || '')}">${escapeHtml(formatReprocessBtnLabel(initReprocess))}</button>
        </div>
        <div class="nyp-api-tabs" role="tablist">
          <button type="button" class="nyp-api-tab${apiPopoverActiveTab === 'api' ? ' is-active' : ''}" data-pop-tab="api" role="tab" aria-selected="${apiPopoverActiveTab === 'api' ? 'true' : 'false'}">⚙ API 通道</button>
          <button type="button" class="nyp-api-tab${apiPopoverActiveTab === 'prompts' ? ' is-active' : ''}" data-pop-tab="prompts" role="tab" aria-selected="${apiPopoverActiveTab === 'prompts' ? 'true' : 'false'}">📜 提示词与预设</button>
        </div>
      </div>

      <div class="nyp-api-pop-body">
        <!-- Tab 1: API 通道（含 Google Vertex AI 原生直连） -->
        <div class="nyp-api-tab-panel${apiPopoverActiveTab === 'api' ? ' is-active' : ''}" data-pop-panel="api">
          <div class="nyp-output-mode-row">
            <span class="nyp-api-pop-lbl">侧车输出模式</span>
            <div class="nyp-output-mode-seg" role="group" aria-label="侧车输出模式切换">
              <button type="button" class="nyp-output-mode-seg-btn${!curApi.enabled ? ' is-active' : ''}" data-api-output-mode="main-chat" aria-pressed="${!curApi.enabled ? 'true' : 'false'}">✦ 随 AI 直出</button>
              <button type="button" class="nyp-output-mode-seg-btn${curApi.enabled ? ' is-active is-extra' : ''}" data-api-output-mode="extra-api" aria-pressed="${curApi.enabled ? 'true' : 'false'}">⚡ 额外 API 输出</button>
            </div>
          </div>
          <div class="nyp-api-pop-row is-inline">
            <label class="nyp-api-pop-lbl"><input type="checkbox" data-api-field="enabled"${curApi.enabled ? ' checked' : ''} /> 启用独立解析 API</label>
            <label class="nyp-api-pop-lbl"><input type="checkbox" data-api-field="autoParseOnMissing"${curApi.autoParseOnMissing ? ' checked' : ''} /> 缺侧车时自动补全</label>
          </div>
          <div class="nyp-api-pop-row is-inline">
            <label class="nyp-api-pop-lbl"><input type="checkbox" data-api-field="debugForceUnlock"${(hostAdapter.getDebugForceUnlock?.() ?? Boolean(snap.settings?.debugForceUnlock) ?? getL2WidgetDebugForceUnlock()) ? ' checked' : ''} /> 调试强开全部二级扩展组件（跳过气运门控，保留性别/灵宠裁剪）</label>
          </div>
          <div class="nyp-api-pop-row is-inline">
            <label class="nyp-api-pop-lbl"><input type="checkbox" data-api-field="crossRealmFortuneLink"${(hostAdapter.getCrossRealmFortuneLink?.() ?? (snap.settings?.crossRealmFortuneLink !== false) ?? getL2WidgetCrossRealmLink()) ? ' checked' : ''} /> 诸天跨界气运互通解锁（当铺/拍卖/神豪/借贷/直播/聊天群任一气运解锁全部诸天扩展）</label>
          </div>
          <div class="nyp-api-pop-row is-inline">
            <label class="nyp-api-pop-lbl"><input type="checkbox" data-api-field="enableDarkLivestream"${(hostAdapter.getEnableDarkLivestream?.() ?? (snap.settings?.enableDarkLivestream !== false)) ? ' checked' : ''} /> 开放「合欢暗幕」双修直播频道（关闭仅保留玄天水镜）</label>
          </div>
          <div class="nyp-api-pop-row">
            <span class="nyp-api-pop-lbl">二级扩展组件独立启停</span>
            <div class="nyp-api-pop-row is-inline" style="flex-wrap:wrap;gap:6px 10px;">
              ${listL2Widgets({ side: 'all' })
                .map(
                  (w) =>
                    `<label class="nyp-api-pop-lbl"><input type="checkbox" data-api-widget-toggle="${escapeHtml(w.id)}"${w.enabled !== false ? ' checked' : ''} /> ${escapeHtml(w.icon || '◈')} ${escapeHtml(w.title || w.id)}</label>`
                )
                .join('')}
            </div>
          </div>
          <div class="nyp-api-pop-row">
            <span class="nyp-api-pop-lbl">通道类型</span>
            <select class="nyp-api-pop-sel" data-api-field="provider">
              <option value="st-native"${curApi.provider === 'st-native' ? ' selected' : ''}>酒馆原生通道 (TavernHelper.generateRaw)</option>
              <option value="openai"${curApi.provider === 'openai' ? ' selected' : ''}>OpenAI 兼容接口 (/v1/chat/completions)</option>
              <option value="gemini"${curApi.provider === 'gemini' ? ' selected' : ''}>Gemini REST 接口 (v1beta generateContent)</option>
              <option value="vertex"${curApi.provider === 'vertex' ? ' selected' : ''}>Google Vertex AI 原生接口 (generateContent)</option>
            </select>
          </div>

          <div class="nyp-api-pop-row" data-api-custom-std>
            <span class="nyp-api-pop-lbl">接口地址 (Base URL · 自动防重复 /v1/v1)</span>
            <input type="url" class="nyp-api-pop-inp" data-api-field="baseUrl" value="${escapeHtml(curApi.baseUrl || '')}" placeholder="https://api.openai.com/v1 或自定义反代地址" />
          </div>
          <div class="nyp-api-pop-row" data-api-custom-std>
            <span class="nyp-api-pop-lbl">API Key（仅存本地浏览器，绝不导出或打印）</span>
            <input type="password" class="nyp-api-pop-inp" data-api-field="apiKey" value="" autocomplete="off" placeholder="${hasSavedKey ? '已保存本地密钥（留空保留原密钥，输入则更新）' : 'sk-... 或 Gemini API Key'}" />
          </div>

          <!-- Vertex AI 原生专用区 -->
          <div class="nyp-vertex-box" data-api-vertex-only style="display:none;">
            <div class="nyp-vertex-box-head">
              <span>☁ Google Vertex AI 原生直连（不走 OpenAI 转换）</span>
            </div>
            <div class="nyp-api-pop-grid2">
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">接入模式</span>
                <select class="nyp-api-pop-sel" data-api-field="vertexMode">
                  <option value="express"${curApi.vertexMode === 'express' ? ' selected' : ''}>Express 模式 (API Key)</option>
                  <option value="gcp"${curApi.vertexMode === 'gcp' ? ' selected' : ''}>标准 GCP 项目模式 (Project+Region)</option>
                </select>
              </div>
              <div class="nyp-api-pop-row" data-vertex-gcp-only>
                <span class="nyp-api-pop-lbl">鉴权方式</span>
                <select class="nyp-api-pop-sel" data-api-field="vertexAuthType">
                  <option value="service-account"${curApi.vertexAuthType === 'service-account' ? ' selected' : ''}>Service Account JSON（自动换 Token）</option>
                  <option value="access-token"${curApi.vertexAuthType === 'access-token' ? ' selected' : ''}>OAuth2 Access Token</option>
                </select>
              </div>
            </div>
            <div class="nyp-api-pop-row" data-vertex-express-only>
              <span class="nyp-api-pop-lbl">Vertex Express API Key（本地加密留存）</span>
              <input type="password" class="nyp-api-pop-inp" data-api-field="vertexExpressApiKey" value="" autocomplete="off" placeholder="${hasSavedKey ? '已保存本地 Express Key（留空保留）' : 'AQ.Ab8RN6... 或 Vertex API Key'}" />
            </div>
            <div class="nyp-api-pop-grid2" data-vertex-gcp-only>
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">GCP Project ID</span>
                <input type="text" class="nyp-api-pop-inp" data-api-field="vertexProjectId" value="${escapeHtml(curApi.vertexProjectId || '')}" placeholder="my-gcp-project-id" />
              </div>
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">Location（新模型推荐 global）</span>
                <input type="text" class="nyp-api-pop-inp" data-api-field="vertexLocation" value="${escapeHtml(curApi.vertexLocation || 'global')}" placeholder="global / us-central1" />
              </div>
            </div>
            <div class="nyp-api-pop-chips" data-vertex-gcp-only>
              ${['global', 'us-central1', 'asia-northeast1', 'europe-west4']
                .map(
                  (loc) =>
                    `<button type="button" class="nyp-api-chip${(curApi.vertexLocation || 'global') === loc ? ' is-active' : ''}" data-vertex-loc="${loc}">${loc}</button>`
                )
                .join('')}
            </div>
            <div class="nyp-api-pop-row" data-vertex-sa-only>
              <div class="nyp-api-pop-row is-inline">
                <span class="nyp-api-pop-lbl">Service Account JSON（纯本地 WebCrypto RS256 签发）</span>
                <button type="button" class="nyp-pm-mini-btn" data-api-act="upload-sa">📁 导入 JSON</button>
                <input type="file" accept=".json,application/json" style="display:none" data-api-file="sa" />
              </div>
              <textarea class="nyp-api-pop-ta" data-api-field="vertexServiceAccountJson" placeholder="${hasSavedVertexSa ? '已保存 Service Account JSON（留空保留原密钥，粘贴或导入则更新）' : '{"type":"service_account","project_id":"...","private_key":"-----BEGIN PRIVATE KEY-----...","client_email":"..."}'}"></textarea>
            </div>
            <div class="nyp-api-pop-row" data-vertex-token-only>
              <span class="nyp-api-pop-lbl">OAuth2 Access Token（ya29...）</span>
              <input type="password" class="nyp-api-pop-inp" data-api-field="vertexAccessToken" value="" autocomplete="off" placeholder="${hasSavedVertexToken ? '已保存本地 Access Token（留空保留）' : 'ya29.a0...'}" />
            </div>
            <div class="nyp-api-pop-row">
              <span class="nyp-api-pop-lbl">自定义原生 Vertex 反代根域名（留空直连 Google 官方）</span>
              <input type="url" class="nyp-api-pop-inp" data-api-field="vertexBaseUrl" value="${escapeHtml(curApi.baseUrl || '')}" placeholder="https://aiplatform.googleapis.com 或自建原生反代" />
            </div>
          </div>

          <div class="nyp-api-pop-row" data-api-model-row>
            <span class="nyp-api-pop-lbl">模型名称（可一键拉取或手填）</span>
            <div class="nyp-api-pop-combo">
              <input type="text" class="nyp-api-pop-inp" data-api-field="model" list="nyp-api-model-datalist" value="${escapeHtml(curApi.model || '')}" placeholder="如 gemini-2.5-flash / gemini-2.5-pro / gpt-4o-mini" />
              <datalist id="nyp-api-model-datalist">${apiPopoverModels.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('')}</datalist>
              <button type="button" class="nyp-hud-btn" data-api-act="fetch-models">拉取模型</button>
            </div>
          </div>
          <div class="nyp-api-pop-row is-inline">
            <span class="nyp-api-pop-lbl">请求超时上限（秒，推荐 ≥180 兼容长思考模型）</span>
            <input type="number" min="15" max="600" class="nyp-api-pop-inp" style="width:92px;" data-api-field="timeoutSec" value="${escapeHtml(curApi.timeoutSec || 180)}" />
          </div>
          <div class="nyp-api-pop-note">全局脚本接口已挂载：<code>window.DaoyuanMysticEye</code>（支持外部脚本读取状态、切人、重扫立绘、中止请求与独立解析）。</div>
        </div>

        <!-- Tab 2: 提示词与酒馆预设联动 -->
        <div class="nyp-api-tab-panel${apiPopoverActiveTab === 'prompts' ? ' is-active' : ''}" data-pop-panel="prompts"></div>
      </div>

      <div class="nyp-api-pop-foot">
        <div class="nyp-api-pop-ops" data-foot-ops="api" style="${apiPopoverActiveTab === 'api' ? '' : 'display:none;'}">
          <button type="button" class="nyp-hud-btn" data-api-act="save">保存配置</button>
          <button type="button" class="nyp-hud-btn" data-api-act="test">连通性测试</button>
          <button type="button" class="nyp-hud-btn is-api-active" data-api-act="run-now">✦ 立即推演当层</button>
          <button type="button" class="nyp-hud-btn is-abort" data-api-act="abort" style="${liveStatus?.state === 'running' ? '' : 'display:none;'}">⏹ 中止请求</button>
        </div>
        <div class="nyp-api-pop-ops" data-foot-ops="prompts" style="${apiPopoverActiveTab === 'prompts' ? '' : 'display:none;'}">
          <button type="button" class="nyp-hud-btn is-api-active" data-pm-foot-act="toggle-preview">👁 预览实发报文</button>
          <button type="button" class="nyp-hud-btn" data-pm-foot-act="export-pm">📤 导出 JSON</button>
          <button type="button" class="nyp-hud-btn" data-pm-foot-act="import-pm">📥 导入 JSON</button>
        </div>
        <div class="nyp-api-pop-status" data-tone="${customOpenNoticeIsErr || (!customOpenNotice && liveStatus?.state === 'error') ? 'error' : 'info'}">${escapeHtml(statusInitMsg)}</div>
      </div>
    </div>`;

    const statusBox = mask.querySelector('.nyp-api-pop-status');
    const providerSel = mask.querySelector('[data-api-field="provider"]');
    const stdRows = mask.querySelectorAll('[data-api-custom-std]');
    const vertexBox = mask.querySelector('[data-api-vertex-only]');
    const vertexModeSel = mask.querySelector('[data-api-field="vertexMode"]');
    const vertexAuthSel = mask.querySelector('[data-api-field="vertexAuthType"]');
    const vertexLocInput = mask.querySelector('[data-api-field="vertexLocation"]');
    const vertexSaFile = mask.querySelector('[data-api-file="sa"]');
    const modelRow = mask.querySelector('[data-api-model-row]');
    const modelInput = mask.querySelector('[data-api-field="model"]');
    const modelListEl = mask.querySelector('#nyp-api-model-datalist');
    const promptsPanelEl = mask.querySelector('[data-pop-panel="prompts"]');
    const apiFootOps = mask.querySelector('[data-foot-ops="api"]');
    const pmFootOps = mask.querySelector('[data-foot-ops="prompts"]');
    const abortBtn = mask.querySelector('[data-api-act="abort"]');
    const footPreviewBtn = mask.querySelector('[data-pm-foot-act="toggle-preview"]');
    const reprocessBtn = mask.querySelector('[data-api-act="reprocess-vars"]');
    const reprocessTitleEl = mask.querySelector('[data-reprocess-title]');
    const reprocessSubEl = mask.querySelector('[data-reprocess-sub]');

    const setPopStatus = (msg, isErr = false) => {
      if (!statusBox) return;
      statusBox.textContent = msg;
      statusBox.setAttribute('data-tone', isErr ? 'error' : 'info');
    };

    const syncReprocessBtnState = (overrideBusy = false) => {
      const st = readReprocessStatus();
      const effectiveSt = overrideBusy ? { ...st, running: true, canReprocess: false } : st;
      if (reprocessTitleEl) {
        reprocessTitleEl.textContent = formatReprocessMetaTitle(effectiveSt);
      }
      if (reprocessSubEl) {
        reprocessSubEl.textContent = effectiveSt.reason || '';
        reprocessSubEl.setAttribute('title', effectiveSt.reason || '');
      }
      if (reprocessBtn) {
        reprocessBtn.disabled = Boolean(overrideBusy || !effectiveSt.canReprocess);
        reprocessBtn.classList.toggle('is-running', Boolean(effectiveSt.running));
        reprocessBtn.textContent = formatReprocessBtnLabel(effectiveSt);
        reprocessBtn.setAttribute('title', effectiveSt.reason || '');
      }
    };

    const setBusyUi = (busy) => {
      if (abortBtn) abortBtn.style.display = busy ? '' : 'none';
      ['test', 'run-now', 'fetch-models'].forEach((actName) => {
        const b = mask.querySelector(`[data-api-act="${actName}"]`);
        if (b) b.disabled = Boolean(busy);
      });
      if (busy) {
        if (reprocessBtn) reprocessBtn.disabled = true;
      } else {
        syncReprocessBtnState(false);
      }
    };

    const syncProviderVisibility = () => {
      const prov = String(providerSel?.value || 'st-native');
      const isNative = prov === 'st-native';
      const isVertex = prov === 'vertex';
      stdRows.forEach((row) => {
        row.style.display = !isNative && !isVertex ? '' : 'none';
      });
      if (vertexBox) vertexBox.style.display = isVertex ? '' : 'none';
      if (modelRow) modelRow.style.display = isNative ? 'none' : '';
      if (isVertex && vertexBox) {
        const vMode = String(vertexModeSel?.value || 'express');
        const vAuth = String(vertexAuthSel?.value || 'service-account');
        vertexBox.querySelectorAll('[data-vertex-express-only]').forEach((el) => {
          el.style.display = vMode === 'express' ? '' : 'none';
        });
        vertexBox.querySelectorAll('[data-vertex-gcp-only]').forEach((el) => {
          el.style.display = vMode === 'gcp' ? '' : 'none';
        });
        vertexBox.querySelectorAll('[data-vertex-sa-only]').forEach((el) => {
          el.style.display = vMode === 'gcp' && vAuth === 'service-account' ? '' : 'none';
        });
        vertexBox.querySelectorAll('[data-vertex-token-only]').forEach((el) => {
          el.style.display = vMode === 'gcp' && vAuth === 'access-token' ? '' : 'none';
        });
      }
    };
    syncProviderVisibility();
    providerSel?.addEventListener('change', syncProviderVisibility);
    vertexModeSel?.addEventListener('change', syncProviderVisibility);
    vertexAuthSel?.addEventListener('change', syncProviderVisibility);

    const enabledChk = mask.querySelector('[data-api-field="enabled"]');
    const autoParseChk = mask.querySelector('[data-api-field="autoParseOnMissing"]');
    const syncPopoverOutputModeSeg = (isExtra) => {
      mask.querySelectorAll('[data-api-output-mode]').forEach((b) => {
        const isExtraBtn = b.getAttribute('data-api-output-mode') === 'extra-api';
        const active = isExtraBtn ? Boolean(isExtra) : !isExtra;
        b.classList.toggle('is-active', active);
        b.classList.toggle('is-extra', isExtraBtn && active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };
    enabledChk?.addEventListener('change', () => {
      syncPopoverOutputModeSeg(Boolean(enabledChk.checked));
    });

    const debugUnlockChk = mask.querySelector('[data-api-field="debugForceUnlock"]');
    debugUnlockChk?.addEventListener('change', () => {
      const nextVal = Boolean(debugUnlockChk.checked);
      if (typeof hostAdapter.setDebugForceUnlock === 'function') {
        hostAdapter.setDebugForceUnlock(nextVal);
      } else {
        setL2WidgetDebugForceUnlock(nextVal);
        hostAdapter.onUpdateSettings?.({ debugForceUnlock: nextVal });
      }
      setPopStatus(
        nextVal
          ? '已开启「调试强开全部二级扩展组件」（仅跳过气运门控，仍遵循性别与灵宠过滤）'
          : '已关闭调试强开模式，恢复正常气运解锁门控'
      );
      void refresh(true);
    });

    const crossRealmChk = mask.querySelector('[data-api-field="crossRealmFortuneLink"]');
    crossRealmChk?.addEventListener('change', () => {
      const nextVal = Boolean(crossRealmChk.checked);
      if (typeof hostAdapter.setCrossRealmFortuneLink === 'function') {
        hostAdapter.setCrossRealmFortuneLink(nextVal);
      } else {
        setL2WidgetCrossRealmLink(nextVal);
        hostAdapter.onUpdateSettings?.({ crossRealmFortuneLink: nextVal });
      }
      setPopStatus(
        nextVal
          ? '已开启「诸天跨界气运互通解锁」（当铺/拍卖/直播/聊天群等任一气运可联动解锁全部诸天扩展）'
          : '已关闭跨界气运互通，恢复各扩展严格独立气运门控'
      );
      void refresh(true);
    });

    const darkStreamChk = mask.querySelector('[data-api-field="enableDarkLivestream"]');
    darkStreamChk?.addEventListener('change', () => {
      const nextVal = Boolean(darkStreamChk.checked);
      if (typeof hostAdapter.setEnableDarkLivestream === 'function') {
        hostAdapter.setEnableDarkLivestream(nextVal);
      } else {
        hostAdapter.onUpdateSettings?.({ enableDarkLivestream: nextVal });
      }
      setPopStatus(
        nextVal
          ? '已开放「合欢暗幕」双修直播频道'
          : '已关闭「合欢暗幕」频道，天幕直播间仅保留玄天水镜'
      );
      void refresh(true);
    });

    mask.querySelectorAll('[data-api-widget-toggle]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const wid = String(chk.getAttribute('data-api-widget-toggle') || '').trim();
        if (!wid) return;
        const nextVal = Boolean(chk.checked);
        if (typeof hostAdapter.setWidgetEnabled === 'function') {
          hostAdapter.setWidgetEnabled(wid, nextVal);
        } else {
          setL2WidgetEnabled(wid, nextVal);
        }
        setPopStatus(`组件「${wid}」已${nextVal ? '启用' : '隐藏停用'}`);
        void refresh(true);
      });
    });

    vertexSaFile?.addEventListener('change', async () => {
      const file = vertexSaFile.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed.client_email || !parsed.private_key) {
          setPopStatus('导入失败：JSON 缺少 client_email 或 private_key 字段', true);
          return;
        }
        const saTa = mask.querySelector('[data-api-field="vertexServiceAccountJson"]');
        if (saTa) saTa.value = text;
        const projInp = mask.querySelector('[data-api-field="vertexProjectId"]');
        if (projInp && !projInp.value && parsed.project_id) {
          projInp.value = String(parsed.project_id);
        }
        setPopStatus(`已载入 Service Account：${parsed.client_email}（点击「保存配置」写入本地）`);
      } catch (err) {
        setPopStatus(`无法解析 Service Account JSON：${err?.message || '格式错误'}`, true);
      } finally {
        vertexSaFile.value = '';
      }
    });

    const readFormConfig = () => {
      const latestSaved = normalizeExtraApiConfig(hostAdapter.getSnapshot()?.settings?.extraApi || curApi);
      const prov = String(providerSel?.value || 'st-native');
      const enteredStdKey = String(mask.querySelector('[data-api-field="apiKey"]')?.value || '').trim();
      const enteredVertexKey = String(mask.querySelector('[data-api-field="vertexExpressApiKey"]')?.value || '').trim();
      const enteredVertexToken = String(mask.querySelector('[data-api-field="vertexAccessToken"]')?.value || '').trim();
      const enteredVertexSa = String(mask.querySelector('[data-api-field="vertexServiceAccountJson"]')?.value || '').trim();
      const timeoutVal = Number(mask.querySelector('[data-api-field="timeoutSec"]')?.value);
      const baseUrl =
        prov === 'vertex'
          ? String(mask.querySelector('[data-api-field="vertexBaseUrl"]')?.value || '').trim()
          : String(mask.querySelector('[data-api-field="baseUrl"]')?.value || '').trim();
      const apiKey =
        prov === 'vertex'
          ? enteredVertexKey || latestSaved.apiKey
          : enteredStdKey || latestSaved.apiKey;
      return normalizeExtraApiConfig({
        enabled: Boolean(mask.querySelector('[data-api-field="enabled"]')?.checked),
        autoParseOnMissing: Boolean(mask.querySelector('[data-api-field="autoParseOnMissing"]')?.checked),
        provider: prov,
        baseUrl,
        apiKey,
        model: String(modelInput?.value || '').trim(),
        timeoutSec: Number.isFinite(timeoutVal) ? Math.max(15, Math.min(600, Math.round(timeoutVal))) : 180,
        vertexMode: String(vertexModeSel?.value || latestSaved.vertexMode || 'express'),
        vertexAuthType: String(vertexAuthSel?.value || latestSaved.vertexAuthType || 'service-account'),
        vertexProjectId: String(mask.querySelector('[data-api-field="vertexProjectId"]')?.value || '').trim(),
        vertexLocation: String(vertexLocInput?.value || 'global').trim() || 'global',
        vertexAccessToken: enteredVertexToken || latestSaved.vertexAccessToken,
        vertexServiceAccountJson: enteredVertexSa || latestSaved.vertexServiceAccountJson,
      });
    };

    // ==================== Tab 2: Prompt Manager & ST Preset Linkage Renderer ====================
    let pmStatusMsg = '';
    let pmStatusIsErr = false;

    const persistPm = (nextPm, statusNote = '') => {
      curPm = normalizePromptManagerConfig(nextPm);
      hostAdapter.onUpdateSettings?.({ promptManager: curPm });
      if (statusNote) {
        pmStatusMsg = statusNote;
        pmStatusIsErr = false;
      }
      renderPromptsTab();
    };

    const resolveActivePresetObj = (targetName) => {
      if (targetName === '__uploaded__') return curPm.uploadedPresetJson || null;
      return hostAdapter.readTavernPreset?.(targetName || 'in_use') || null;
    };

    const readNormalizedPresetInfo = () => {
      const raw = hostAdapter.listTavernPresets?.();
      if (Array.isArray(raw)) {
        return { names: raw, activeName: '', available: raw.length > 0 };
      }
      const names = Array.isArray(raw?.names) ? raw.names : [];
      const activeName = String(raw?.activeName || raw?.currentName || '').trim();
      return { names, activeName, available: Boolean(raw?.available || names.length > 0 || activeName) };
    };

    const renderPromptsTab = () => {
      if (!promptsPanelEl) return;
      const presetInfo = readNormalizedPresetInfo();
      const presetNames = presetInfo.names;
      const activeTarget = curPm.presetTarget || 'in_use';
      const activePresetObj = resolveActivePresetObj(activeTarget);
      const extracted = activePresetObj ? extractPresetEntries(activePresetObj) : [];

      const editingEntry = editingEntryId
        ? curPm.entries.find((e) => e.id === editingEntryId) || null
        : isCreatingEntry
          ? {
              id: `custom_${Date.now()}`,
              name: '',
              enabled: true,
              role: 'system',
              scope: 'extra-api',
              position: 'relative',
              depth: 1,
              content: '',
              isCore: false,
            }
          : null;

      const modeCardsHtml = [
        { id: 'builtin-stack', title: '模式 1 · 内置条目栈', sub: '自定义多条目顺序与 @D 深度' },
        { id: 'st-preset-inherit', title: '模式 2 · 破限继承', sub: '自动挑酒馆破限/NSFW 跨通道生效' },
        { id: 'st-preset-native-pipeline', title: '模式 3 · 原生管线', sub: '酒馆原生预设管线（零覆盖）' },
      ]
        .map(
          (m) =>
            `<button type="button" class="nyp-pm-mode-btn${curPm.mode === m.id ? ' is-active' : ''}" data-pm-mode="${m.id}">
              <span class="nyp-pm-mode-title">${m.title}</span>
              <span class="nyp-pm-mode-sub">${m.sub}</span>
            </button>`
        )
        .join('');

      const normalizedActiveTarget =
        curPm.uploadedPresetJson && String(activeTarget).startsWith('uploaded:')
          ? '__uploaded__'
          : activeTarget;
      const dedupPresetNames = presetNames.filter((n) => {
        const sName = String(n || '').trim();
        if (!sName) return false;
        if (curPm.uploadedPresetJson && sName.startsWith('uploaded:')) return false;
        return true;
      });
      const inUseLabel = presetInfo.activeName
        ? `当前酒馆启用预设 (in_use · ${escapeHtml(presetInfo.activeName)})`
        : '当前酒馆启用预设 (in_use)';
      const presetOptsHtml = [
        `<option value="in_use"${normalizedActiveTarget === 'in_use' ? ' selected' : ''}>${inUseLabel}</option>`,
        ...dedupPresetNames.map(
          (n) => `<option value="${escapeHtml(n)}"${normalizedActiveTarget === n ? ' selected' : ''}>${escapeHtml(n)}</option>`
        ),
        curPm.uploadedPresetJson
          ? `<option value="__uploaded__"${normalizedActiveTarget === '__uploaded__' ? ' selected' : ''}>本地上传：${escapeHtml(curPm.uploadedPresetName || '自定义预设')}</option>`
          : '',
      ].join('');

      const selectedSet = new Set(curPm.selectedPresetPromptIds || []);
      const useAutoSelect = selectedSet.size === 0;
      const presetChecklistHtml =
        curPm.mode === 'st-preset-inherit'
          ? `<div class="nyp-pm-section">
              <div class="nyp-pm-sec-head">
                <span class="nyp-pm-sec-title">破限/NSFW 继承清单（${extracted.length} 条 · 已跳过状态栏/字数/文风/末尾预填）</span>
                <button type="button" class="nyp-pm-mini-btn" data-pm-act="reset-preset-pick">↺ 重置智能筛选</button>
              </div>
              ${
                extracted.length === 0
                  ? '<div class="nyp-api-pop-note">尚未读取到酒馆预设条目；可点击上方「📁 上传预设 JSON」导入任意 ST 预设文件。</div>'
                  : `<div class="nyp-pm-checklist">${extracted
                      .map((item) => {
                        const checked = useAutoSelect ? item.recommended : selectedSet.has(item.identifier);
                        const badgeCls = item.recommended
                          ? 'is-jade'
                          : item.skipReason
                            ? 'is-muted'
                            : '';
                        const badgeTxt = item.recommended
                          ? '破限·默认继承'
                          : item.skipReason || item.role;
                        return `<div class="nyp-pm-check-row">
                          <label>
                            <input type="checkbox" data-pm-preset-id="${escapeHtml(item.identifier)}"${checked ? ' checked' : ''} />
                            <span class="nyp-pm-check-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                          </label>
                          <span class="nyp-pm-badge ${badgeCls}">${escapeHtml(badgeTxt)}</span>
                        </div>`;
                      })
                      .join('')}</div>`
              }
            </div>`
          : '';

      const mode3Html =
        curPm.mode === 'st-preset-native-pipeline'
          ? `<div class="nyp-pm-section">
              <div class="nyp-api-pop-row is-inline">
                <span class="nyp-api-pop-lbl">携带最近历史消息条数 (max_chat_history)</span>
                <input type="number" min="0" max="24" class="nyp-api-pop-inp" style="width:78px;" data-pm-field="nativeMaxChatHistory" value="${escapeHtml(curPm.nativeMaxChatHistory)}" />
              </div>
              <div class="nyp-api-pop-note">当前选择「当前启用预设」时走 <code>TavernHelper.generate</code> 原生管线；选择其他命名预设时走只读 <code>getPreset + generateRaw</code> 复现，绝不覆盖切换用户的酒馆预设。</div>
            </div>`
          : '';

      const presetSectionHtml =
        curPm.mode !== 'builtin-stack'
          ? `<div class="nyp-pm-section">
              <div class="nyp-pm-sec-head">
                <span class="nyp-pm-sec-title">酒馆预设源</span>
                <div class="nyp-pm-entry-ops">
                  <button type="button" class="nyp-pm-mini-btn" data-pm-act="refresh-presets">⟳ 刷新</button>
                  <button type="button" class="nyp-pm-mini-btn" data-pm-act="upload-preset">📁 上传预设 JSON</button>
                </div>
              </div>
              <select class="nyp-api-pop-sel" data-pm-field="presetTarget">${presetOptsHtml}</select>
              ${presetChecklistHtml}
              ${mode3Html}
            </div>`
          : '';

      const importPickerHtml = importPickerOpen
        ? `<div class="nyp-pm-editor">
            <div class="nyp-pm-sec-head">
              <span class="nyp-pm-sec-title">📥 从酒馆预设挑条目克隆导入</span>
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="close-import-picker">关闭</button>
            </div>
            <div class="nyp-api-pop-combo">
              <select class="nyp-api-pop-sel" data-pm-field="importSourceTarget">${presetOptsHtml}</select>
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="upload-preset">📁 上传预设</button>
            </div>
            ${
              extracted.length === 0
                ? '<div class="nyp-api-pop-note">当前所选预设暂无可导入条目，请切换预设或上传预设 JSON。</div>'
                : `<div class="nyp-pm-checklist">${extracted
                    .map(
                      (item) => `<div class="nyp-pm-check-row">
                        <label>
                          <input type="checkbox" data-pm-clone-id="${escapeHtml(item.identifier)}"${item.recommended ? ' checked' : ''} />
                          <span class="nyp-pm-check-name">${escapeHtml(item.name)}</span>
                        </label>
                        <span class="nyp-pm-badge ${item.recommended ? 'is-jade' : 'is-muted'}">${escapeHtml(item.recommended ? '破限推荐' : item.role)}</span>
                      </div>`
                    )
                    .join('')}</div>
                  <div class="nyp-api-pop-ops">
                    <button type="button" class="nyp-hud-btn is-api-active" data-pm-act="confirm-clone-import">确认克隆导入到条目栈</button>
                  </div>`
            }
          </div>`
        : '';

      const editorHtml = editingEntry
        ? `<div class="nyp-pm-editor" data-pm-editor-id="${escapeHtml(editingEntry.id)}">
            <div class="nyp-pm-sec-head">
              <span class="nyp-pm-sec-title">${isCreatingEntry ? '✦ 新增提示词条目' : `编辑条目：${escapeHtml(editingEntry.name)}`}</span>
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="cancel-edit">取消</button>
            </div>
            <div class="nyp-api-pop-row">
              <span class="nyp-api-pop-lbl">条目名称</span>
              <input type="text" class="nyp-api-pop-inp" data-pm-ed="name" value="${escapeHtml(editingEntry.name)}" placeholder="如：专属破限指令 / 剧情文风补充" />
            </div>
            <div class="nyp-api-pop-grid2">
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">角色 Role</span>
                <select class="nyp-api-pop-sel" data-pm-ed="role">
                  <option value="system"${editingEntry.role === 'system' ? ' selected' : ''}>system</option>
                  <option value="user"${editingEntry.role === 'user' ? ' selected' : ''}>user</option>
                  <option value="assistant"${editingEntry.role === 'assistant' ? ' selected' : ''}>assistant (慎用末尾预填)</option>
                </select>
              </div>
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">作用域 Scope</span>
                <select class="nyp-api-pop-sel" data-pm-ed="scope">
                  <option value="extra"${editingEntry.scope === 'extra' || editingEntry.scope === 'extra-api' ? ' selected' : ''}>仅独立解析 API</option>
                  <option value="chat"${editingEntry.scope === 'chat' || editingEntry.scope === 'main-chat' ? ' selected' : ''}>仅主对话注入</option>
                  <option value="both"${editingEntry.scope === 'both' ? ' selected' : ''}>主对话 + 独立解析</option>
                </select>
              </div>
            </div>
            <div class="nyp-api-pop-grid2">
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">插入位置</span>
                <select class="nyp-api-pop-sel" data-pm-ed="position">
                  <option value="system"${editingEntry.position === 'system' || editingEntry.position === 'relative' ? ' selected' : ''}>按序排列 (system/relative)</option>
                  <option value="in_chat"${editingEntry.position === 'in_chat' || editingEntry.position === 'at_depth' ? ' selected' : ''}>按深度插入 (@D)</option>
                </select>
              </div>
              <div class="nyp-api-pop-row">
                <span class="nyp-api-pop-lbl">@D 深度（0=最末）</span>
                <input type="number" min="0" max="20" class="nyp-api-pop-inp" data-pm-ed="depth" value="${escapeHtml(editingEntry.depth ?? 1)}" />
              </div>
            </div>
            <div class="nyp-api-pop-row">
              <span class="nyp-api-pop-lbl">一键插入实时宏</span>
              <div class="nyp-api-pop-chips">
                ${PROMPT_MANAGER_MACROS.map(
                  (m) =>
                    `<button type="button" class="nyp-api-chip" data-pm-macro="${escapeHtml(m.key)}" title="${escapeHtml(m.desc)}">${escapeHtml(m.key)}</button>`
                ).join('')}
              </div>
            </div>
            <div class="nyp-api-pop-row">
              <span class="nyp-api-pop-lbl">提示词正文</span>
              <textarea class="nyp-api-pop-ta" data-pm-ed="content" placeholder="支持 {{s012_auto_protocol}}、{{latest_mes}} 等实时宏...">${escapeHtml(editingEntry.content || '')}</textarea>
            </div>
            <div class="nyp-api-pop-ops">
              <button type="button" class="nyp-hud-btn is-api-active" data-pm-act="save-entry">保存条目</button>
              <button type="button" class="nyp-hud-btn" data-pm-act="cancel-edit">取消</button>
            </div>
          </div>`
        : '';

      const entriesHtml = curPm.entries
        .map((entry, idx) => {
          const scopeLbl =
            entry.scope === 'both'
              ? '双向'
              : entry.scope === 'chat' || entry.scope === 'main-chat'
                ? '主对话'
                : '独立解析';
          const posLbl =
            entry.position === 'in_chat' || entry.position === 'at_depth'
              ? `@D${entry.depth}`
              : '顺序';
          return `<div class="nyp-pm-entry${entry.enabled ? '' : ' is-disabled'}">
            <div class="nyp-pm-entry-row1">
              <div class="nyp-pm-entry-left">
                <input type="checkbox" data-pm-toggle-id="${escapeHtml(entry.id)}"${entry.enabled ? ' checked' : ''} />
                <span class="nyp-pm-entry-name" title="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}</span>
              </div>
              <div class="nyp-pm-entry-ops">
                <button type="button" class="nyp-pm-mini-btn" data-pm-move="${escapeHtml(entry.id)}:-1"${idx === 0 ? ' disabled' : ''} title="上移">↑</button>
                <button type="button" class="nyp-pm-mini-btn" data-pm-move="${escapeHtml(entry.id)}:1"${idx === curPm.entries.length - 1 ? ' disabled' : ''} title="下移">↓</button>
                <button type="button" class="nyp-pm-mini-btn" data-pm-edit="${escapeHtml(entry.id)}">编辑</button>
                <button type="button" class="nyp-pm-mini-btn" data-pm-del="${escapeHtml(entry.id)}"${entry.isCore ? ' disabled title="核心协议条目不可删除，可关闭或恢复默认"' : ' title="删除条目"'}>删</button>
              </div>
            </div>
            <div class="nyp-pm-entry-row2">
              <span class="nyp-pm-meta-tag is-jade">${escapeHtml(entry.role)}</span>
              <span class="nyp-pm-meta-dot">·</span>
              <span class="nyp-pm-meta-tag is-gold">${scopeLbl}</span>
              <span class="nyp-pm-meta-dot">·</span>
              <span class="nyp-pm-meta-tag">${posLbl}</span>
              ${entry.isCore ? '<span class="nyp-pm-meta-dot">·</span><span class="nyp-pm-meta-tag is-warn">核心协议</span>' : ''}
            </div>
          </div>`;
        })
        .join('');

      let previewHtml = '';
      if (previewOpen && typeof hostAdapter.previewAssembledPrompts === 'function') {
        const liveFormApi = readFormConfig();
        const pv = hostAdapter.previewAssembledPrompts({
          promptManager: curPm,
          provider: liveFormApi.provider,
          target: previewTarget,
        });
        previewHtml = `<div class="nyp-pm-section">
          <div class="nyp-pm-sec-head">
            <span class="nyp-pm-sec-title">👁 实发报文预览 · ${escapeHtml(pv.summary || '')}</span>
            <div class="nyp-pm-entry-ops">
              <button type="button" class="nyp-pm-mini-btn" data-pm-preview-target="extra-api">${previewTarget === 'extra-api' ? '● ' : ''}独立解析</button>
              <button type="button" class="nyp-pm-mini-btn" data-pm-preview-target="main-chat">${previewTarget === 'main-chat' ? '● ' : ''}主对话注入</button>
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="toggle-preview">收起</button>
            </div>
          </div>
          <div class="nyp-api-pop-note">总字符：${pv.charCount || 0} · 估算 Token：~${pv.estimatedTokens || 0}${pv.endedWithModelTurn ? ' · ⚠ 当前以 model/assistant 结尾（新版 Gemini/Vertex 思考模型将自动降级防 400）' : ' · ✓ 以 user 收尾（兼容 Gemini 3.6+/4 与 Vertex AI）'}</div>
          <pre class="nyp-pm-preview-box">${escapeHtml(pv.formattedText || '(空)')}</pre>
        </div>`;
      }

      const allRegisteredWidgets = listL2Widgets({ side: 'all' });
      const liveSnapForPm = hostAdapter.getSnapshot?.() || snap || {};
      const debugUnlockNow = getL2WidgetDebugForceUnlock();
      const registeredIdSet = new Set(allRegisteredWidgets.map((w) => w.id));
      const orphanedWidgetIds = Object.keys(curPm.widgetPrompts || {}).filter(
        (wid) => wid && !registeredIdSet.has(wid)
      );

      const subTabsHtml = `<div class="nyp-pm-subtabs" role="tablist" aria-label="提示词视图切换">
        <button type="button" class="nyp-pm-subtab${pmSubView === 'core' ? ' is-active' : ''}" data-pm-subview="core" role="tab" aria-selected="${pmSubView === 'core' ? 'true' : 'false'}">📜 核心底座管线 (${curPm.entries.length})</button>
        <button type="button" class="nyp-pm-subtab${pmSubView === 'widgets' ? ' is-active' : ''}" data-pm-subview="widgets" role="tab" aria-selected="${pmSubView === 'widgets' ? 'true' : 'false'}">🧩 插件独立提示词 (${allRegisteredWidgets.length})</button>
      </div>`;

      const renderWidgetsSubView = () => {
        if (allRegisteredWidgets.length === 0 && orphanedWidgetIds.length === 0) {
          return `<div class="nyp-pm-wempty">
            当前尚未挂载任何外部 L2 二级菜单插件。<br/>
            在酒馆扩展目录或工坊「🧩 二级菜单组件挂载仓」载入任意 <code>.js</code> 插件后，即可在此统一编辑其专属提示词、触发时机、注入方式与动态宏。
          </div>`;
        }

        const widgetCardsHtml = allRegisteredWidgets
          .map((w) => {
            const eff = resolveEffectiveWidgetPromptConfig(w, curPm);
            const unlocked = isL2WidgetUnlocked(w, liveSnapForPm.statData || {}, {
              debugForceUnlock: debugUnlockNow,
              side: 'prompt',
            });
            const pendingCount = getWidgetPendingBuffer(w.id).length;
            const isEditingThis = editingWidgetId === w.id;
            const isPreviewingThis = previewWidgetId === w.id;
            const originLabel =
              eff.isUserModified
                ? '已自定义'
                : eff.origin === 'promptSpec'
                  ? '契约默认'
                  : eff.origin === 'legacy'
                    ? '旧版兼容'
                    : '纯前端可自建';
            const originCls = eff.isUserModified
              ? 'is-gold'
              : eff.origin === 'promptSpec'
                ? 'is-jade'
                : 'is-muted';
            const isAllMode = w.matchMode === 'all';
            const gateJoiner = isAllMode ? ' + ' : ' / ';
            const gatePrefix = isAllMode ? '全满足：' : '';
            const dynamicTag = typeof w.canShow === 'function' ? ' · 动态裁剪' : '';
            const gateText =
              w.matchFortunes.length === 0
                ? `常驻解锁${dynamicTag}`
                : unlocked
                  ? `已解锁（${gatePrefix}${w.matchFortunes.join(gateJoiner)}）${dynamicTag}`
                  : `未解锁（需${gatePrefix}${w.matchFortunes.join(gateJoiner)}）${dynamicTag}`;
            const gateCls = unlocked ? 'is-jade' : 'is-warn';
            const triggerLabel = eff.triggerMode === 'on_demand' ? '有动作触发(闲置0Tok)' : '门控解锁每轮生效';
            const injectLabel =
              eff.injectMode === 'standalone_depth'
                ? `独立@D${eff.depth}·${eff.scope === 'chat' ? '主对话' : eff.scope === 'extra' ? '独立解析' : '双端'}`
                : '随侧车聚合';

            const editorBlock = isEditingThis
              ? `<div class="nyp-pm-weditor" data-pm-weditor="${escapeHtml(w.id)}">
                  <div class="nyp-api-pop-grid2">
                    <div class="nyp-api-pop-row">
                      <span class="nyp-pm-weditor-lbl">触发时机</span>
                      <select class="nyp-api-pop-sel" data-pm-wed="triggerMode">
                        <option value="on_demand"${eff.triggerMode === 'on_demand' ? ' selected' : ''}>有待结算动作 / 即时请求时注入（平时 0 Token）</option>
                        <option value="when_unlocked"${eff.triggerMode === 'when_unlocked' ? ' selected' : ''}>门控解锁即每轮自动注入</option>
                      </select>
                    </div>
                    <div class="nyp-api-pop-row">
                      <span class="nyp-pm-weditor-lbl">注入方式</span>
                      <select class="nyp-api-pop-sel" data-pm-wed="injectMode">
                        <option value="protocol_merge"${eff.injectMode === 'protocol_merge' ? ' selected' : ''}>随侧车协议聚合 (protocol_merge)</option>
                        <option value="standalone_depth"${eff.injectMode === 'standalone_depth' ? ' selected' : ''}>独立按 @D 深度插入 (standalone_depth)</option>
                      </select>
                    </div>
                  </div>
                  <div class="nyp-api-pop-grid2" data-pm-wed-standalone-row style="${eff.injectMode === 'standalone_depth' ? '' : 'display:none;'}">
                    <div class="nyp-api-pop-row">
                      <span class="nyp-pm-weditor-lbl">通道作用域 (Scope)</span>
                      <select class="nyp-api-pop-sel" data-pm-wed="scope">
                        <option value="both"${eff.scope === 'both' ? ' selected' : ''}>主对话 + 独立解析双端</option>
                        <option value="chat"${eff.scope === 'chat' ? ' selected' : ''}>仅主对话注入</option>
                        <option value="extra"${eff.scope === 'extra' ? ' selected' : ''}>仅独立解析 API</option>
                      </select>
                    </div>
                    <div class="nyp-api-pop-row">
                      <span class="nyp-pm-weditor-lbl">角色 Role · @D 深度</span>
                      <div style="display:grid;grid-template-columns:1fr 78px;gap:6px;">
                        <select class="nyp-api-pop-sel" data-pm-wed="role">
                          <option value="system"${eff.role === 'system' ? ' selected' : ''}>system</option>
                          <option value="user"${eff.role === 'user' ? ' selected' : ''}>user</option>
                        </select>
                        <input type="number" min="0" max="20" class="nyp-api-pop-inp" data-pm-wed="depth" value="${escapeHtml(eff.depth)}" />
                      </div>
                    </div>
                  </div>
                  <div class="nyp-api-pop-row">
                    <span class="nyp-pm-weditor-lbl">回传 JSON Schema 提示（可通过 <code>{{widget_schema}}</code> 引用）</span>
                    <input type="text" class="nyp-api-pop-inp" data-pm-wed="schemaHint" value="${escapeHtml(eff.schemaHint || '')}" placeholder='如：{"replies":[{"from":"...","text":"..."}]}' />
                  </div>
                  <div class="nyp-api-pop-row">
                    <span class="nyp-pm-weditor-lbl">一键插入插件专属宏 &amp; 全局状态宏</span>
                    <div class="nyp-pm-wmacro-bar">
                      ${WIDGET_PROMPT_LIVE_MACROS.map(
                        (m) =>
                          `<button type="button" class="nyp-pm-wmacro-btn" data-pm-wmacro="${escapeHtml(m.key)}" title="${escapeHtml(m.desc)}">${escapeHtml(m.key)}</button>`
                      ).join('')}
                      ${PROMPT_MANAGER_MACROS.map(
                        (m) =>
                          `<button type="button" class="nyp-pm-wmacro-btn is-global" data-pm-wmacro="${escapeHtml(m.key)}" title="${escapeHtml(m.desc)}">${escapeHtml(m.key)}</button>`
                      ).join('')}
                    </div>
                  </div>
                  <div class="nyp-api-pop-row">
                    <span class="nyp-pm-weditor-lbl">插件独立提示词正文</span>
                    <textarea class="nyp-pm-weditor-ta" data-pm-wed="content" placeholder="编写该插件的专属指令，可使用 {{widget_context}}、{{widget_pending}}、{{widget_schema}} 等动态宏...">${escapeHtml(eff.content || '')}</textarea>
                  </div>
                  <div class="nyp-pm-weditor-note">
                    宿主路由保底：在「随侧车聚合」与「免推楼层即时请求」通道下，宿主会自动在外层附加 <code>l2Widgets["${escapeHtml(w.id)}"]</code> 路由归属头，你可放心改写提示词正文而不会破坏回包落盘。
                  </div>
                  <div class="nyp-api-pop-ops">
                    <button type="button" class="nyp-pm-wbtn is-primary" data-pm-wact="save:${escapeHtml(w.id)}">保存该插件提示词</button>
                    <button type="button" class="nyp-pm-wbtn" data-pm-wact="cancel">取消</button>
                  </div>
                </div>`
              : '';

            let widgetPreviewBlock = '';
            if (isPreviewingThis && typeof hostAdapter.previewAssembledPrompts === 'function') {
              const liveFormApi = readFormConfig();
              const wpv = hostAdapter.previewAssembledPrompts({
                promptManager: curPm,
                provider: liveFormApi.provider,
                target: widgetPreviewChannel,
                widgetId: w.id,
              });
              widgetPreviewBlock = `<div class="nyp-pm-wpreview">
                <div class="nyp-pm-wpreview-head">
                  <span>👁 实发预览 · ${escapeHtml(w.title)}</span>
                  <div class="nyp-pm-wops">
                    <button type="button" class="nyp-pm-wbtn${widgetPreviewChannel === 'immediate' ? ' is-active' : ''}" data-pm-wpv-ch="immediate">即时请求</button>
                    <button type="button" class="nyp-pm-wbtn${widgetPreviewChannel === 'extra-api' ? ' is-active' : ''}" data-pm-wpv-ch="extra-api">独立解析</button>
                    <button type="button" class="nyp-pm-wbtn${widgetPreviewChannel === 'main-chat' ? ' is-active' : ''}" data-pm-wpv-ch="main-chat">主对话</button>
                    <button type="button" class="nyp-pm-wbtn" data-pm-wact="close-preview">收起</button>
                  </div>
                </div>
                <div class="nyp-pm-wpreview-meta">
                  ${escapeHtml(wpv.summary || '')} · 实发 Token：~${wpv.estimatedTokens || 0}${wpv.isIdleZeroToken ? `（模拟激活约 ~${wpv.simulatedTokens || 0} Token）` : ''}
                </div>
                <pre class="nyp-pm-wpreview-pre">${escapeHtml(wpv.formattedText || '(空)')}</pre>
              </div>`;
            }

            return `<div class="nyp-pm-wcard${eff.enabled ? '' : ' is-disabled'}${isEditingThis ? ' is-editing' : ''}" data-pm-wcard="${escapeHtml(w.id)}">
              <div class="nyp-pm-whead">
                <div class="nyp-pm-whead-left">
                  <input type="checkbox" data-pm-wtoggle="${escapeHtml(w.id)}"${eff.enabled ? ' checked' : ''} title="启用/停用该插件的提示词注入" />
                  <span class="nyp-pm-wtitle">${escapeHtml(w.icon || '◈')} ${escapeHtml(w.title)}</span>
                  <span class="nyp-pm-wid">${escapeHtml(w.id)}</span>
                </div>
                <div class="nyp-pm-wops">
                  <button type="button" class="nyp-pm-wbtn" data-pm-wact="toggle-trigger:${escapeHtml(w.id)}" title="快速切换触发策略">${eff.triggerMode === 'on_demand' ? '按需触发' : '常驻门控'}</button>
                  <button type="button" class="nyp-pm-wbtn${isEditingThis ? ' is-active' : ''}" data-pm-wact="edit:${escapeHtml(w.id)}">${isEditingThis ? '收起编辑' : '编辑'}</button>
                  <button type="button" class="nyp-pm-wbtn${isPreviewingThis ? ' is-active' : ''}" data-pm-wact="preview:${escapeHtml(w.id)}">👁 预览</button>
                  <button type="button" class="nyp-pm-wbtn" data-pm-wact="reset:${escapeHtml(w.id)}"${eff.isUserModified ? '' : ' disabled title="当前已是插件默认配置"'}>↺ 恢复默认</button>
                </div>
              </div>
              <div class="nyp-pm-wmeta">
                <span class="nyp-pm-wmeta-txt ${gateCls}">${escapeHtml(gateText)}</span>
                <span class="nyp-pm-wmeta-sep">·</span>
                <span class="nyp-pm-wmeta-txt ${originCls}">${escapeHtml(originLabel)}</span>
                <span class="nyp-pm-wmeta-sep">·</span>
                <span class="nyp-pm-wmeta-txt">${escapeHtml(triggerLabel)}</span>
                <span class="nyp-pm-wmeta-sep">·</span>
                <span class="nyp-pm-wmeta-txt">${escapeHtml(injectLabel)}</span>
                ${pendingCount > 0 ? `<span class="nyp-pm-wmeta-sep">·</span><span class="nyp-pm-wmeta-txt is-gold">待结算 ${pendingCount} 项</span>` : ''}
              </div>
              ${editorBlock}
              ${widgetPreviewBlock}
            </div>`;
          })
          .join('');

        const orphanedHtml =
          orphanedWidgetIds.length > 0
            ? `<div class="nyp-pm-worp">
                <div>已导入但当前未安装的插件预设（装入对应 <code>.js</code> 插件后自动匹配生效）：</div>
                ${orphanedWidgetIds
                  .map(
                    (wid) => `<div class="nyp-pm-worp-row">
                      <span><code>${escapeHtml(wid)}</code> · ${curPm.widgetPrompts[wid]?.triggerMode === 'when_unlocked' ? '门控即生效' : '按需触发'}</span>
                      <button type="button" class="nyp-pm-wbtn" data-pm-wact="remove-orphan:${escapeHtml(wid)}">移除记录</button>
                    </div>`
                  )
                  .join('')}
              </div>`
            : '';

        return `<div class="nyp-pm-wlist">${widgetCardsHtml}</div>${orphanedHtml}`;
      };

      const coreSubViewHtml = `
        <div class="nyp-pm-modes">${modeCardsHtml}</div>
        <label class="nyp-api-pop-lbl">
          <input type="checkbox" data-pm-field="suppressMainCoreWhenExtraEnabled"${curPm.suppressMainCoreWhenExtraEnabled !== false ? ' checked' : ''} />
          启用独立 API 时自动抑制主对话核心协议（保留你自建的主对话自定义条目与插件独立深度条目）
        </label>
        ${presetSectionHtml}
        <div class="nyp-pm-section">
          <div class="nyp-pm-sec-head">
            <span class="nyp-pm-sec-title">提示词条目栈（${curPm.entries.length} 条）</span>
            <div class="nyp-pm-entry-ops">
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="add-entry">+ 新增</button>
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="open-import-picker">📥 从预设挑条目</button>
              <button type="button" class="nyp-pm-mini-btn" data-pm-act="reset-core">↺ 恢复默认核心</button>
            </div>
          </div>
          ${importPickerHtml}
          ${editorHtml}
          <div class="nyp-pm-entry-list">${entriesHtml}</div>
        </div>
      `;

      promptsPanelEl.innerHTML = `
        ${subTabsHtml}
        ${pmSubView === 'widgets' ? renderWidgetsSubView() : coreSubViewHtml}
        <input type="file" accept=".json,application/json" style="display:none" data-pm-file="upload" />
        ${previewHtml}
      `;
      if (footPreviewBtn) {
        footPreviewBtn.textContent = previewOpen ? '👁 收起预览报文' : '👁 预览实发报文';
      }
      if (apiPopoverActiveTab === 'prompts' && pmStatusMsg) {
        setPopStatus(pmStatusMsg, pmStatusIsErr);
      }
    };

    renderPromptsTab();

    // Prompt tab change & click delegation
    promptsPanelEl?.addEventListener('change', async (ev) => {
      ev.stopPropagation();
      const t = ev.target;
      if (!t) return;
      if (t.matches('[data-pm-file="upload"]')) {
        const file = t.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsedObj = JSON.parse(text);
          const res = hostAdapter.importTavernPresetObject?.(parsedObj, file.name.replace(/\.json$/i, ''));
          if (res?.ok && res.config) {
            curPm = normalizePromptManagerConfig(res.config);
            pmStatusMsg =
              res.kind === 'st-preset'
                ? `已导入酒馆预设「${res.presetName}」（${res.entryCount || 0} 条，零密钥）`
                : `已导入提示词配置（共 ${curPm.entries.length} 条）`;
            pmStatusIsErr = false;
          } else {
            pmStatusMsg = res?.error || '未能识别该 JSON 文件格式';
            pmStatusIsErr = true;
          }
          renderPromptsTab();
        } catch (err) {
          pmStatusMsg = `JSON 解析失败：${err?.message || '格式错误'}`;
          pmStatusIsErr = true;
          renderPromptsTab();
        } finally {
          t.value = '';
        }
        return;
      }
      if (t.matches('[data-pm-field="suppressMainCoreWhenExtraEnabled"]')) {
        persistPm({ ...curPm, suppressMainCoreWhenExtraEnabled: Boolean(t.checked) }, '已更新主对话核心协议自动抑制策略');
      } else if (t.matches('[data-pm-field="presetTarget"]') || t.matches('[data-pm-field="importSourceTarget"]')) {
        persistPm({ ...curPm, presetTarget: String(t.value || 'in_use'), selectedPresetPromptIds: [] }, `已切换预设源：${t.value}`);
      } else if (t.matches('[data-pm-field="nativeMaxChatHistory"]')) {
        const v = Math.max(0, Math.min(24, Math.round(Number(t.value) || 0)));
        persistPm({ ...curPm, nativeMaxChatHistory: v }, `原生管线历史消息数已设为 ${v}`);
      } else if (t.matches('[data-pm-toggle-id]')) {
        const id = t.getAttribute('data-pm-toggle-id');
        const nextEntries = curPm.entries.map((e) => (e.id === id ? { ...e, enabled: Boolean(t.checked) } : e));
        persistPm({ ...curPm, entries: nextEntries });
      } else if (t.matches('[data-pm-preset-id]')) {
        const checkedIds = Array.from(promptsPanelEl.querySelectorAll('[data-pm-preset-id]:checked'))
          .map((inp) => inp.getAttribute('data-pm-preset-id'))
          .filter(Boolean);
        persistPm({ ...curPm, selectedPresetPromptIds: checkedIds }, `已自定义勾选 ${checkedIds.length} 条破限/预设条目`);
      } else if (t.matches('[data-pm-wtoggle]')) {
        const wid = String(t.getAttribute('data-pm-wtoggle') || '').trim();
        const w = getL2Widget(wid);
        if (w) {
          const eff = resolveEffectiveWidgetPromptConfig(w, curPm);
          const nextMap = {
            ...(curPm.widgetPrompts || {}),
            [wid]: { ...eff, enabled: Boolean(t.checked), isUserModified: true },
          };
          persistPm(
            { ...curPm, widgetPrompts: nextMap },
            `已${t.checked ? '启用' : '停用'}插件「${w.title}」的独立提示词`
          );
        }
      } else if (t.matches('[data-pm-wed="injectMode"]')) {
        const editorEl = t.closest?.('[data-pm-weditor]');
        const standaloneRow = editorEl?.querySelector?.('[data-pm-wed-standalone-row]');
        if (standaloneRow) {
          standaloneRow.style.display = t.value === 'standalone_depth' ? '' : 'none';
        }
      }
    });

    promptsPanelEl?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const subBtn = ev.target.closest?.('[data-pm-subview]');
      if (subBtn) {
        pmSubView = subBtn.getAttribute('data-pm-subview') === 'widgets' ? 'widgets' : 'core';
        renderPromptsTab();
        return;
      }
      const wMacroBtn = ev.target.closest?.('[data-pm-wmacro]');
      if (wMacroBtn) {
        const macro = wMacroBtn.getAttribute('data-pm-wmacro') || '';
        const editorEl = wMacroBtn.closest?.('[data-pm-weditor]');
        const ta = editorEl?.querySelector?.('[data-pm-wed="content"]');
        if (ta && macro) {
          const start = ta.selectionStart ?? ta.value.length;
          const end = ta.selectionEnd ?? ta.value.length;
          ta.value = `${ta.value.slice(0, start)}${macro}${ta.value.slice(end)}`;
          ta.focus();
          ta.setSelectionRange(start + macro.length, start + macro.length);
        }
        return;
      }
      const wPvChBtn = ev.target.closest?.('[data-pm-wpv-ch]');
      if (wPvChBtn) {
        const ch = wPvChBtn.getAttribute('data-pm-wpv-ch') || 'immediate';
        widgetPreviewChannel = ch === 'main-chat' || ch === 'extra-api' ? ch : 'immediate';
        renderPromptsTab();
        return;
      }
      const wActBtn = ev.target.closest?.('[data-pm-wact]');
      if (wActBtn && !wActBtn.disabled) {
        const rawAct = String(wActBtn.getAttribute('data-pm-wact') || '');
        const sepIdx = rawAct.indexOf(':');
        const wAct = sepIdx >= 0 ? rawAct.slice(0, sepIdx) : rawAct;
        const wid = sepIdx >= 0 ? rawAct.slice(sepIdx + 1) : '';
        if (wAct === 'edit') {
          editingWidgetId = editingWidgetId === wid ? null : wid;
          renderPromptsTab();
          return;
        }
        if (wAct === 'cancel') {
          editingWidgetId = null;
          renderPromptsTab();
          return;
        }
        if (wAct === 'preview') {
          previewWidgetId = previewWidgetId === wid ? null : wid;
          renderPromptsTab();
          return;
        }
        if (wAct === 'close-preview') {
          previewWidgetId = null;
          renderPromptsTab();
          return;
        }
        if (wAct === 'toggle-trigger' && wid) {
          const w = getL2Widget(wid);
          if (w) {
            const eff = resolveEffectiveWidgetPromptConfig(w, curPm);
            const nextTrigger = eff.triggerMode === 'on_demand' ? 'when_unlocked' : 'on_demand';
            const nextMap = {
              ...(curPm.widgetPrompts || {}),
              [wid]: { ...eff, triggerMode: nextTrigger, isUserModified: true },
            };
            persistPm(
              { ...curPm, widgetPrompts: nextMap },
              `插件「${w.title}」已切换为${nextTrigger === 'on_demand' ? '按需触发（闲置 0 Token）' : '门控解锁每轮生效'}`
            );
          }
          return;
        }
        if (wAct === 'save' && wid) {
          const editorEl = promptsPanelEl.querySelector(`[data-pm-weditor="${cssAttrEscape(wid)}"]`);
          const w = getL2Widget(wid);
          if (editorEl && w) {
            const eff = resolveEffectiveWidgetPromptConfig(w, curPm);
            const triggerMode = String(editorEl.querySelector('[data-pm-wed="triggerMode"]')?.value || eff.triggerMode);
            const injectMode = String(editorEl.querySelector('[data-pm-wed="injectMode"]')?.value || eff.injectMode);
            const scope = String(editorEl.querySelector('[data-pm-wed="scope"]')?.value || eff.scope);
            const role = String(editorEl.querySelector('[data-pm-wed="role"]')?.value || eff.role);
            const depth = Math.max(0, Math.min(20, Math.round(Number(editorEl.querySelector('[data-pm-wed="depth"]')?.value) || 0)));
            const schemaHint = String(editorEl.querySelector('[data-pm-wed="schemaHint"]')?.value || '');
            const content = String(editorEl.querySelector('[data-pm-wed="content"]')?.value || '');
            const nextEnabled =
              !eff.isUserModified && eff.origin === 'none' && content.trim().length > 0
                ? true
                : eff.enabled !== false;
            const nextMap = {
              ...(curPm.widgetPrompts || {}),
              [wid]: {
                enabled: nextEnabled,
                triggerMode,
                injectMode,
                scope,
                role,
                depth,
                schemaHint,
                content,
                isUserModified: true,
              },
            };
            editingWidgetId = null;
            persistPm({ ...curPm, widgetPrompts: nextMap }, `已保存插件「${w.title}」的独立提示词配置`);
          }
          return;
        }
        if (wAct === 'reset' && wid) {
          const next =
            typeof hostAdapter.resetWidgetPrompt === 'function'
              ? hostAdapter.resetWidgetPrompt(wid)
              : resetWidgetPromptToDefault(curPm, wid);
          editingWidgetId = null;
          persistPm(next, `已将插件「${getL2Widget(wid)?.title || wid}」恢复为默认提示词契约`);
          return;
        }
        if (wAct === 'remove-orphan' && wid) {
          const nextMap = { ...(curPm.widgetPrompts || {}) };
          delete nextMap[wid];
          persistPm({ ...curPm, widgetPrompts: nextMap }, `已移除未安装插件预设「${wid}」`);
          return;
        }
      }
      const modeBtn = ev.target.closest?.('[data-pm-mode]');
      if (modeBtn) {
        const mode = modeBtn.getAttribute('data-pm-mode');
        persistPm({ ...curPm, mode }, `已切换提示词模式：${mode}`);
        return;
      }
      const macroBtn = ev.target.closest?.('[data-pm-macro]');
      if (macroBtn) {
        const macro = macroBtn.getAttribute('data-pm-macro') || '';
        const ta = promptsPanelEl.querySelector('[data-pm-ed="content"]');
        if (ta && macro) {
          const start = ta.selectionStart ?? ta.value.length;
          const end = ta.selectionEnd ?? ta.value.length;
          ta.value = `${ta.value.slice(0, start)}${macro}${ta.value.slice(end)}`;
          ta.focus();
          ta.setSelectionRange(start + macro.length, start + macro.length);
        }
        return;
      }
      const moveBtn = ev.target.closest?.('[data-pm-move]');
      if (moveBtn) {
        const [id, dirStr] = String(moveBtn.getAttribute('data-pm-move') || '').split(':');
        const dir = Number(dirStr) || 0;
        const idx = curPm.entries.findIndex((e) => e.id === id);
        const swapIdx = idx + dir;
        if (idx >= 0 && swapIdx >= 0 && swapIdx < curPm.entries.length) {
          const next = [...curPm.entries];
          const [moved] = next.splice(idx, 1);
          next.splice(swapIdx, 0, moved);
          persistPm({ ...curPm, entries: next });
        }
        return;
      }
      const editBtn = ev.target.closest?.('[data-pm-edit]');
      if (editBtn) {
        isCreatingEntry = false;
        editingEntryId = editBtn.getAttribute('data-pm-edit') || null;
        renderPromptsTab();
        return;
      }
      const delBtn = ev.target.closest?.('[data-pm-del]');
      if (delBtn && !delBtn.disabled) {
        const id = delBtn.getAttribute('data-pm-del');
        const target = curPm.entries.find((e) => e.id === id);
        if (target && !target.isCore) {
          persistPm({ ...curPm, entries: curPm.entries.filter((e) => e.id !== id) }, `已删除条目「${target.name}」`);
        }
        return;
      }
      const pvBtn = ev.target.closest?.('[data-pm-preview-target]');
      if (pvBtn) {
        previewTarget = pvBtn.getAttribute('data-pm-preview-target') || 'extra-api';
        previewOpen = true;
        renderPromptsTab();
        return;
      }
      const actBtn = ev.target.closest?.('[data-pm-act]');
      if (!actBtn) return;
      const act = actBtn.getAttribute('data-pm-act');
      if (act === 'add-entry') {
        editingEntryId = null;
        isCreatingEntry = true;
        renderPromptsTab();
      } else if (act === 'cancel-edit') {
        editingEntryId = null;
        isCreatingEntry = false;
        renderPromptsTab();
      } else if (act === 'save-entry') {
        const editorEl = promptsPanelEl.querySelector('[data-pm-editor-id]');
        if (!editorEl) return;
        const id = editorEl.getAttribute('data-pm-editor-id');
        const name = String(editorEl.querySelector('[data-pm-ed="name"]')?.value || '').trim() || '自定义条目';
        const role = String(editorEl.querySelector('[data-pm-ed="role"]')?.value || 'system');
        const scope = String(editorEl.querySelector('[data-pm-ed="scope"]')?.value || 'extra-api');
        const position = String(editorEl.querySelector('[data-pm-ed="position"]')?.value || 'relative');
        const depth = Math.max(0, Math.min(20, Math.round(Number(editorEl.querySelector('[data-pm-ed="depth"]')?.value) || 0)));
        const content = String(editorEl.querySelector('[data-pm-ed="content"]')?.value || '');
        const existingIdx = curPm.entries.findIndex((e) => e.id === id);
        const nextEntries = [...curPm.entries];
        if (existingIdx >= 0) {
          nextEntries[existingIdx] = {
            ...nextEntries[existingIdx],
            name,
            role,
            scope,
            position,
            depth,
            content,
          };
        } else {
          nextEntries.push({
            id: id || `custom_${Date.now()}`,
            name,
            enabled: true,
            role,
            scope,
            position,
            depth,
            content,
            isCore: false,
          });
        }
        editingEntryId = null;
        isCreatingEntry = false;
        persistPm({ ...curPm, entries: nextEntries }, `已保存条目「${name}」`);
      } else if (act === 'reset-core') {
        const next = hostAdapter.resetCorePrompts?.() || resetCorePromptEntries(curPm);
        curPm = normalizePromptManagerConfig(next);
        pmStatusMsg = '已恢复核心协议默认条目（你的自定义条目均已完整保留）';
        pmStatusIsErr = false;
        renderPromptsTab();
      } else if (act === 'reset-preset-pick') {
        persistPm({ ...curPm, selectedPresetPromptIds: [] }, '已重置为智能破限/NSFW 筛选');
      } else if (act === 'refresh-presets') {
        const refreshed = readNormalizedPresetInfo();
        const activeLabel = refreshed.activeName ? ` · 当前启用：${refreshed.activeName}` : '';
        pmStatusMsg =
          refreshed.names.length > 0
            ? `已同步 ${refreshed.names.length} 个酒馆预设${activeLabel}`
            : refreshed.activeName
              ? `已检测当前启用预设：${refreshed.activeName}`
              : '暂未检测到酒馆命名预设（可使用「📁 上传预设 JSON」离线导入）';
        pmStatusIsErr = false;
        renderPromptsTab();
        const freshBtn = promptsPanelEl.querySelector('[data-pm-act="refresh-presets"]');
        if (freshBtn) {
          freshBtn.classList.add('nyp-spin-once');
          setTimeout(() => freshBtn.classList.remove('nyp-spin-once'), 460);
        }
      } else if (act === 'upload-preset' || act === 'import-pm') {
        promptsPanelEl.querySelector('[data-pm-file="upload"]')?.click();
      } else if (act === 'open-import-picker') {
        importPickerOpen = !importPickerOpen;
        renderPromptsTab();
      } else if (act === 'close-import-picker') {
        importPickerOpen = false;
        renderPromptsTab();
      } else if (act === 'confirm-clone-import') {
        const checkedIds = Array.from(
          promptsPanelEl.querySelectorAll('[data-pm-clone-id]:checked')
        )
          .map((i) => i.getAttribute('data-pm-clone-id'))
          .filter(Boolean);
        const srcObj = resolveActivePresetObj(curPm.presetTarget || 'in_use');
        const parsedSrc = srcObj ? parseTavernPresetObject(srcObj, curPm.uploadedPresetName || curPm.presetTarget || '当前预设') : null;
        if (checkedIds.length === 0 || !parsedSrc) {
          pmStatusMsg = '请至少勾选 1 条预设条目后再导入';
          pmStatusIsErr = true;
          renderPromptsTab();
          return;
        }
        const mergedEntries = clonePresetEntriesToBuiltinStack(parsedSrc, checkedIds, curPm.entries);
        const addedCount = Math.max(0, mergedEntries.length - curPm.entries.length);
        if (addedCount === 0) {
          pmStatusMsg = '所选条目均为空内容或标记占位，未导入新条目';
          pmStatusIsErr = true;
          renderPromptsTab();
          return;
        }
        importPickerOpen = false;
        persistPm(
          { ...curPm, mode: 'builtin-stack', entries: mergedEntries },
          `已从预设克隆导入 ${addedCount} 条至内置条目栈`
        );
      } else if (act === 'toggle-preview') {
        previewOpen = !previewOpen;
        renderPromptsTab();
      } else if (act === 'export-pm') {
        try {
          const jsonText = exportPromptManagerConfigJson(curPm);
          const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = doc.createElement('a');
          a.href = url;
          a.download = `daoyuan-prompts-${new Date().toISOString().slice(0, 10)}.json`;
          doc.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          pmStatusMsg = '已导出提示词配置 JSON（严格零密钥，可安全分享）';
          pmStatusIsErr = false;
        } catch (err) {
          pmStatusMsg = `导出失败：${err?.message || '浏览器限制'}`;
          pmStatusIsErr = true;
        }
        renderPromptsTab();
      }
    });

    mask.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      if (ev.target === mask) {
        closeApiPopover();
        return;
      }
      const tabBtn = ev.target.closest?.('[data-pop-tab]');
      if (tabBtn) {
        apiPopoverActiveTab = tabBtn.getAttribute('data-pop-tab') === 'prompts' ? 'prompts' : 'api';
        mask.querySelectorAll('[data-pop-tab]').forEach((b) => {
          const active = b.getAttribute('data-pop-tab') === apiPopoverActiveTab;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        mask.querySelectorAll('[data-pop-panel]').forEach((p) => {
          p.classList.toggle('is-active', p.getAttribute('data-pop-panel') === apiPopoverActiveTab);
        });
        if (apiFootOps) apiFootOps.style.display = apiPopoverActiveTab === 'api' ? '' : 'none';
        if (pmFootOps) pmFootOps.style.display = apiPopoverActiveTab === 'prompts' ? '' : 'none';
        if (apiPopoverActiveTab === 'prompts') renderPromptsTab();
        return;
      }
      const pmFootBtn = ev.target.closest?.('[data-pm-foot-act]');
      if (pmFootBtn) {
        const footAct = pmFootBtn.getAttribute('data-pm-foot-act');
        if (footAct === 'toggle-preview') {
          previewOpen = !previewOpen;
          renderPromptsTab();
          if (previewOpen) {
            const bodyEl = mask.querySelector('.nyp-api-pop-body');
            if (bodyEl) bodyEl.scrollTop = bodyEl.scrollHeight;
          }
        } else if (footAct === 'import-pm') {
          promptsPanelEl?.querySelector('[data-pm-file="upload"]')?.click();
        } else if (footAct === 'export-pm') {
          try {
            const jsonText = exportPromptManagerConfigJson(curPm);
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = doc.createElement('a');
            a.href = url;
            a.download = `daoyuan-prompts-${new Date().toISOString().slice(0, 10)}.json`;
            doc.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            pmStatusMsg = '已导出提示词配置 JSON（严格零密钥，可安全分享）';
            pmStatusIsErr = false;
            setPopStatus(pmStatusMsg, false);
          } catch (err) {
            pmStatusMsg = `导出失败：${err?.message || '浏览器限制'}`;
            pmStatusIsErr = true;
            setPopStatus(pmStatusMsg, true);
          }
        }
        return;
      }
      const locChip = ev.target.closest?.('[data-vertex-loc]');
      if (locChip && vertexLocInput) {
        const loc = locChip.getAttribute('data-vertex-loc') || 'global';
        vertexLocInput.value = loc;
        mask.querySelectorAll('[data-vertex-loc]').forEach((c) => {
          c.classList.toggle('is-active', c.getAttribute('data-vertex-loc') === loc);
        });
        return;
      }
      const outModeBtn = ev.target.closest?.('[data-api-output-mode]');
      if (outModeBtn) {
        const targetMode = outModeBtn.getAttribute('data-api-output-mode') === 'extra-api' ? 'extra-api' : 'main-chat';
        // CRITICAL: Read unsaved form draft fields FIRST to prevent deadlocking newly entered keys/URLs
        const draftCfg = readFormConfig();
        let res = null;
        if (typeof hostAdapter.setOutputMode === 'function') {
          res = hostAdapter.setOutputMode(targetMode, { draftExtraApi: draftCfg });
        } else if (targetMode === 'extra-api') {
          const check = validateExtraApiCredentials(draftCfg);
          if (!check.ready) {
            hostAdapter.notifyHost?.('warning', check.reason);
            res = { ok: false, switched: false, reason: check.reason, message: check.reason };
          } else {
            hostAdapter.onUpdateSettings?.({
              extraApi: normalizeExtraApiConfig({ ...draftCfg, enabled: true, autoParseOnMissing: true }),
            });
            res = { ok: true, switched: true, mode: 'extra-api', message: '已切换为「额外 API 输出」' };
          }
        } else {
          hostAdapter.onUpdateSettings?.({
            extraApi: normalizeExtraApiConfig({ ...draftCfg, enabled: false }),
          });
          res = { ok: true, switched: true, mode: 'main-chat', message: '已切换为「随 AI 直出」' };
        }
        if (res?.switched) {
          const isExtraNow = targetMode === 'extra-api';
          if (enabledChk) enabledChk.checked = isExtraNow;
          if (autoParseChk && isExtraNow) autoParseChk.checked = true;
          syncPopoverOutputModeSeg(isExtraNow);
          syncApiHeaderBtnVisual();
          setPopStatus(res.message || (isExtraNow ? '已切换为「额外 API 输出」' : '已切换为「随 AI 直出」'), false);
        } else {
          if (enabledChk) enabledChk.checked = false;
          syncPopoverOutputModeSeg(false);
          syncApiHeaderBtnVisual();
          setPopStatus(res?.reason || res?.message || '当前通道缺少必填配置，已保持「随 AI 直出」', true);
        }
        return;
      }
      const actBtn = ev.target.closest?.('[data-api-act]');
      if (!actBtn) return;
      const act = actBtn.getAttribute('data-api-act');
      if (act === 'close') {
        closeApiPopover();
        return;
      }
      if (act === 'upload-sa') {
        vertexSaFile?.click();
        return;
      }
      if (act === 'abort') {
        const res = hostAdapter.abortExtraApiRequest?.('已手动中止当前请求');
        setBusyUi(false);
        syncApiHeaderBtnVisual();
        setPopStatus(res?.message || '已手动中止当前请求', false);
        return;
      }
      if (act === 'open-fate') {
        closeApiPopover();
        openFateProgressionModal('draw');
        return;
      }
      if (act === 'reprocess-vars') {
        if (typeof hostAdapter.reprocessLatestFloorVariables !== 'function') {
          setPopStatus('当前宿主未挂载本层变量重算接口', true);
          return;
        }
        setBusyUi(true);
        syncReprocessBtnState(true);
        setPopStatus('正在以基线楼层重新解析本层 MVU 变量与魔眼侧车…');
        try {
          const res = await hostAdapter.reprocessLatestFloorVariables();
          if (res?.ok) {
            refreshAllMountedL2Widgets();
            await refresh(true);
            setPopStatus(
              res.message || `✓ 已重算 #${res.targetIdx} 楼 MVU 变量与魔眼侧车`,
              false
            );
          } else {
            setPopStatus(res?.reason || res?.error || '未能重新处理本层变量', true);
          }
        } catch (err) {
          console.warn('[hudRenderer] reprocess-vars action failed:', err);
          setPopStatus(err?.message || '重新处理本层变量异常', true);
        } finally {
          setBusyUi(false);
          syncReprocessBtnState(false);
          syncApiHeaderBtnVisual();
        }
        return;
      }
      const nextCfg = readFormConfig();
      if (act === 'save') {
        const debugVal = Boolean(mask.querySelector('[data-api-field="debugForceUnlock"]')?.checked);
        const crossRealmVal = Boolean(mask.querySelector('[data-api-field="crossRealmFortuneLink"]')?.checked);
        const darkStreamEl = mask.querySelector('[data-api-field="enableDarkLivestream"]');
        const darkStreamVal = darkStreamEl ? Boolean(darkStreamEl.checked) : true;
        if (typeof hostAdapter.setDebugForceUnlock === 'function') {
          hostAdapter.setDebugForceUnlock(debugVal);
        } else {
          setL2WidgetDebugForceUnlock(debugVal);
        }
        if (typeof hostAdapter.setCrossRealmFortuneLink === 'function') {
          hostAdapter.setCrossRealmFortuneLink(crossRealmVal);
        } else {
          setL2WidgetCrossRealmLink(crossRealmVal);
        }
        if (typeof hostAdapter.setEnableDarkLivestream === 'function') {
          hostAdapter.setEnableDarkLivestream(darkStreamVal);
        }
        hostAdapter.onUpdateSettings?.({
          extraApi: nextCfg,
          debugForceUnlock: debugVal,
          crossRealmFortuneLink: crossRealmVal,
          enableDarkLivestream: darkStreamVal,
        });
        syncApiHeaderBtnVisual();
        setPopStatus(
          `已保存配置（通道：${nextCfg.provider}${nextCfg.provider === 'vertex' ? `·${nextCfg.vertexMode}/${nextCfg.vertexLocation}` : ''} · 超时 ${nextCfg.timeoutSec}s）`
        );
      } else if (act === 'fetch-models') {
        if (typeof hostAdapter.fetchExtraApiModels !== 'function') {
          setPopStatus('当前环境未挂载模型拉取接口', true);
          return;
        }
        setBusyUi(true);
        setPopStatus('正在拉取远端模型列表…（可随时点击「⏹ 中止请求」）');
        try {
          const res = await hostAdapter.fetchExtraApiModels(nextCfg);
          if (res?.aborted) {
            setPopStatus(res.error || '已手动中止拉取模型列表', false);
          } else if (res?.ok && Array.isArray(res.models)) {
            apiPopoverModels = res.models;
            if (modelListEl) {
              modelListEl.innerHTML = res.models.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');
            }
            if (!nextCfg.model && res.models[0] && modelInput) {
              modelInput.value = res.models[0];
            }
            setPopStatus(res.message || `已拉取 ${res.models.length} 个可用模型，可在输入框下拉或手填选用`);
          } else {
            setPopStatus(res?.error || res?.message || '未能拉取到模型列表，请检查地址与密钥', true);
          }
        } finally {
          setBusyUi(false);
        }
      } else if (act === 'test') {
        if (typeof hostAdapter.testExtraApiConnection !== 'function') {
          setPopStatus('当前环境未挂载连通性测试接口', true);
          return;
        }
        setBusyUi(true);
        setPopStatus('正在发送极简探针测试连通性…（可随时点击「⏹ 中止请求」）');
        try {
          const res = await hostAdapter.testExtraApiConnection(nextCfg);
          if (res?.aborted) {
            setPopStatus(res.message || '已手动中止连通性测试', false);
          } else {
            setPopStatus(res?.message || (res?.ok ? '连通正常' : '连通失败'), !res?.ok);
          }
        } finally {
          setBusyUi(false);
          syncApiHeaderBtnVisual();
        }
      } else if (act === 'run-now') {
        if (typeof hostAdapter.runExtraSidecarAnalysis !== 'function') {
          setPopStatus('当前环境未挂载独立推演引擎', true);
          return;
        }
        hostAdapter.onUpdateSettings?.({ extraApi: nextCfg });
        syncApiHeaderBtnVisual();
        setBusyUi(true);
        setPopStatus('正在异步推演当前楼层侧车洞察…（不干扰主对话，可随时点击「⏹ 中止请求」）');
        try {
          const res = await hostAdapter.runExtraSidecarAnalysis({ force: true, overrideConfig: nextCfg });
          if (res?.aborted) {
            setPopStatus(res.message || '已手动中止当前请求', false);
          } else if (res?.ok) {
            setPopStatus(res.message || `推演成功：已热回填 ${res.inSceneCount || 0} 名角色洞察，画卷已同步刷新`);
            void refresh(true);
          } else {
            setPopStatus(res?.error || res?.message || res?.reason || '推演未完成', true);
          }
        } finally {
          setBusyUi(false);
          syncApiHeaderBtnVisual();
        }
      }
    });

    // 4-Tier Escape stack: L4 Lightbox -> L3.5 Widget SubModal Stack -> L3 Entry Editor / Import Picker / Preview -> L2 Pivot Hub
    const onEsc = (ev) => {
      if (ev.key !== 'Escape' || activeLightboxEl || subModalStack.length > 0 || !isApiPopoverOpen) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation?.();
      if (importPickerOpen) {
        importPickerOpen = false;
        renderPromptsTab();
        return;
      }
      if (editingEntryId || isCreatingEntry || editingWidgetId) {
        editingEntryId = null;
        isCreatingEntry = false;
        editingWidgetId = null;
        renderPromptsTab();
        return;
      }
      if (previewOpen || previewWidgetId) {
        previewOpen = false;
        previewWidgetId = null;
        renderPromptsTab();
        return;
      }
      closeApiPopover();
    };
    win.addEventListener?.('keydown', onEsc, true);
    apiPopoverCleanup = () => {
      win.removeEventListener?.('keydown', onEsc, true);
    };

    scrollHost.appendChild(mask);
    isApiPopoverOpen = true;
  }

  /**
   * Full v0.28 6-action Interactive Portrait Lightbox & Local Library Picker.
   */
  function openLightbox(payload) {
    if (!doc || !doc.body) return;
    shadowRoot?.querySelector?.('.nyp-wrap')?.__nypCancelFlip?.();
    closeLightbox();
    // Dedupe any stale/orphan lightbox nodes in the host document before mounting at end of <body>
    doc.querySelectorAll('#nyp-global-lightbox').forEach((stale) => {
      try { stale.remove(); } catch {}
    });

    const snap = hostAdapter.getSnapshot();
    const themeKey = snap.settings?.theme || 'pine-gold';
    ensureHostStyles(themeKey);
    const pm = getPortraitManagerSafe(snap.portraits);
    const isUserTarget = Boolean(payload.isUser);
    const charKey = isUserTarget ? (payload.charName || '主角') : (payload.charName || payload.title || '');
    const persistCharKey = isUserTarget ? '__user__' : charKey;
    const heroGender = String(safeVal(snap.statData?.主角?.性别) || '').trim();
    const inSceneNames = [
      ...Object.keys(snap.sidecarData?.在场 || {}),
      ...Object.keys(snap.statData?.道侣 || {}),
      ...Object.keys(snap.statData?.灵宠 || {}),
      ...Object.keys(snap.statData?.人物 || {}),
    ].filter((n) => n && !n.startsWith('$'));
    let currentScope = charKey ? 'current' : 'all';
    let currentThemeTag = '';
    let currentPage = 1;
    let currentQuery = '';

    const el = doc.createElement('div');
    el.id = 'nyp-global-lightbox';
    el.setAttribute('data-nyp-native-ext', '1');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="nyp-lb-card" data-picker-open="0">
      <div class="nyp-lb-head">
        <div class="nyp-lb-title-wrap">
          <div class="nyp-lb-title-row">
            <span class="nyp-lb-title">${escapeHtml(payload.title || charKey)}</span>
            <span class="nyp-lb-src-tag">${escapeHtml(payload.sourceLabel || '立绘预览')}</span>
          </div>
          ${payload.sub ? `<div class="nyp-lb-sub">${escapeHtml(payload.sub)}</div>` : ''}
        </div>
        <button type="button" class="nyp-lb-btn" data-lb-act="close">关闭 ✕</button>
      </div>
      <div class="nyp-lb-img-wrap">
        <img class="nyp-lb-img" src="${escapeHtml(payload.url || payload.fallbackUrl || '')}" alt="${escapeHtml(payload.title || '')}" referrerpolicy="no-referrer">
      </div>
      ${payload.lore ? `<div class="nyp-lb-lore">${escapeHtml(payload.lore)}</div>` : ''}
      <div class="nyp-lb-actions">
        <button type="button" class="nyp-lb-btn" data-lb-act="pick-file">📁 本地换图</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="toggle-picker">🖼️ 本地库选配</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="toggle-url">🔗 URL 绑定</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="toggle-pack">📦 立绘包</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="rescan">⟳ 同步重扫</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="clean-dirty" title="扫描并清理错绑其他角色或世界卡封面的立绘缓存">🧹 清理错绑</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="reset">↺ 重置</button>
        <input type="file" class="nyp-lb-file" accept="image/*" style="display:none" />
        <input type="file" class="nyp-lb-pack-files" accept="image/*,.json,application/json" multiple style="display:none" />
      </div>
      <div class="nyp-lb-status"></div>
      <div class="nyp-lb-url-bar" data-open="0">
        <input type="url" class="nyp-lb-inp nyp-lb-url-inp" placeholder="输入 https:// 或 /characters/... 图片链接（支持 .webp 原图）" />
        <button type="button" class="nyp-lb-btn" data-lb-act="apply-url">确认绑定</button>
      </div>
      <div class="nyp-lb-pack-bar" data-open="0">
        <button type="button" class="nyp-lb-btn" data-lb-act="import-pack">📥 批量导入图片 / JSON包</button>
        <button type="button" class="nyp-lb-btn" data-lb-act="export-pack">📤 导出本地立绘包 (.json)</button>
      </div>
      <div class="nyp-glb-picker" data-open="0">
        <div class="nyp-glb-scope-tabs" role="tablist" aria-label="立绘库作用域筛选">
          <button type="button" class="nyp-glb-scope-btn${currentScope === 'current' ? ' is-active' : ''}" data-lb-scope="current">当前角色 (0)</button>
          <button type="button" class="nyp-glb-scope-btn${currentScope === 'inScene' ? ' is-active' : ''}" data-lb-scope="inScene">在场角色 (0)</button>
          <button type="button" class="nyp-glb-scope-btn${currentScope === 'all' ? ' is-active' : ''}" data-lb-scope="all">全部图库 (0)</button>
        </div>
        <div class="nyp-glb-theme-pills" style="display:none;"></div>
        <div class="nyp-glb-pk-bar">
          <input type="text" class="nyp-lb-inp nyp-glb-pk-inp" placeholder="按姓名 / 主题 / 编号筛选当前范围" />
          <button type="button" class="nyp-lb-btn" data-lb-act="pk-prev">◀</button>
          <span class="nyp-glb-pk-page">1/1</span>
          <button type="button" class="nyp-lb-btn" data-lb-act="pk-next">▶</button>
        </div>
        <div class="nyp-glb-pk-grid"></div>
      </div>
    </div>`;

    const cardEl = el.querySelector('.nyp-lb-card');
    const imgEl = el.querySelector('.nyp-lb-img');
    const srcTagEl = el.querySelector('.nyp-lb-src-tag');
    const statusEl = el.querySelector('.nyp-lb-status');
    const fileInput = el.querySelector('.nyp-lb-file');
    const packInput = el.querySelector('.nyp-lb-pack-files');
    const urlBar = el.querySelector('.nyp-lb-url-bar');
    const urlInp = el.querySelector('.nyp-lb-url-inp');
    const packBar = el.querySelector('.nyp-lb-pack-bar');
    const pickerBox = el.querySelector('.nyp-glb-picker');
    const scopeTabBtns = el.querySelectorAll('.nyp-glb-scope-btn[data-lb-scope]');
    const themePillsEl = el.querySelector('.nyp-glb-theme-pills');
    const pkInp = el.querySelector('.nyp-glb-pk-inp');
    const pkGrid = el.querySelector('.nyp-glb-pk-grid');
    const pkPageEl = el.querySelector('.nyp-glb-pk-page');

    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    const refreshPreviewImg = (info) => {
      if (!info) return;
      if (imgEl && info.url) imgEl.setAttribute('src', info.url);
      if (srcTagEl && info.sourceLabel) srcTagEl.textContent = info.sourceLabel;
    };

    imgEl?.addEventListener('error', () => {
      const healed = pm.evictDeadLocalBlobAndHeal(
        imgEl.getAttribute('src') || '',
        { name: charKey, isUser: Boolean(payload.isUser), gender: payload.isUser ? heroGender : undefined },
        { heroName: charKey, heroGender }
      );
      if (healed?.url && imgEl.getAttribute('src') !== healed.url) {
        refreshPreviewImg(healed);
      } else if (payload.fallbackUrl && imgEl.getAttribute('src') !== payload.fallbackUrl) {
        imgEl.setAttribute('src', payload.fallbackUrl);
      }
    });

    const renderPickerPage = async () => {
      if (!pkGrid) return;
      const res = pm.queryLocalLibrary(currentQuery, currentPage, 12, {
        scope: currentScope,
        targetName: charKey,
        inSceneNames,
        themeTag: currentThemeTag,
      });
      currentPage = res.page;
      const counts = res.scopeCounts || { current: 0, inScene: 0, all: res.total || 0 };
      scopeTabBtns.forEach((btn) => {
        const sc = btn.getAttribute('data-lb-scope');
        btn.classList.toggle('is-active', sc === currentScope);
        if (sc === 'current') btn.textContent = `当前角色 (${counts.current})`;
        else if (sc === 'inScene') btn.textContent = `在场角色 (${counts.inScene})`;
        else if (sc === 'all') btn.textContent = `全部图库 (${counts.all})`;
      });

      if (themePillsEl) {
        const themes = Array.isArray(res.availableThemes) ? res.availableThemes : [];
        if (themes.length > 0) {
          themePillsEl.style.display = '';
          themePillsEl.innerHTML = [
            `<button type="button" class="nyp-glb-theme-pill${!currentThemeTag ? ' is-active' : ''}" data-lb-theme="">全部主题</button>`,
            ...themes.slice(0, 12).map(
              (t) =>
                `<button type="button" class="nyp-glb-theme-pill${currentThemeTag === t ? ' is-active' : ''}" data-lb-theme="${escapeHtml(t)}">${escapeHtml(t)}</button>`
            ),
          ].join('');
        } else {
          themePillsEl.style.display = 'none';
          themePillsEl.innerHTML = '';
        }
      }

      if (pkPageEl) pkPageEl.textContent = `${res.page}/${res.totalPages} (${res.total})`;
      if (res.items.length === 0) {
        const canSwitchAll = currentScope !== 'all' && counts.all > 0;
        const canClearTheme = Boolean(currentThemeTag);
        pkGrid.innerHTML = `<div class="nyp-glb-empty">
          <div>${
            currentScope === 'current'
              ? `「${escapeHtml(charKey)}」在本地/官图库中暂无专属匹配立绘${currentThemeTag ? `（主题：${escapeHtml(currentThemeTag)}）` : ''}。`
              : '当前筛选条件下暂无匹配立绘，可先点击「📁 本地换图」或「⟳ 同步重扫」。'
          }</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
            ${canClearTheme ? '<button type="button" class="nyp-lb-btn" data-lb-act="clear-theme">重置主题筛选</button>' : ''}
            ${canSwitchAll ? `<button type="button" class="nyp-lb-btn" data-lb-act="scope-all">切换至全部图库 (${counts.all})</button>` : ''}
          </div>
        </div>`;
        return;
      }
      pkGrid.innerHTML = res.items
        .map(
          (item, idx) => `<button type="button" class="nyp-glb-pk-cell" data-pk-idx="${idx}" title="${escapeHtml(item.labelHint || item.key)}">
            <img class="nyp-glb-pk-thumb" src="${escapeHtml(item.url || payload.fallbackUrl || '')}" alt="${escapeHtml(item.labelHint || item.key)}" referrerpolicy="no-referrer" />
            <span class="nyp-glb-pk-lbl">${escapeHtml(item.labelHint || item.normKey || item.key)}</span>
          </button>`
        )
        .join('');

      res.items.forEach((item, idx) => {
        const cell = pkGrid.querySelector(`[data-pk-idx="${idx}"]`);
        const thumb = cell?.querySelector('.nyp-glb-pk-thumb');
        const labelText = item.labelHint || item.normKey || item.key || '灵';
        const replaceWithSeal = () => {
          if (!cell || !cell.isConnected) return;
          const curThumb = cell.querySelector('.nyp-glb-pk-thumb');
          if (!curThumb) return;
          const sealDiv = doc.createElement('div');
          sealDiv.className = 'nyp-glb-pk-seal';
          sealDiv.textContent = extractSealChar(labelText, '灵');
          curThumb.replaceWith(sealDiv);
        };
        if (thumb) {
          thumb.addEventListener('error', () => {
            const failedSrc = thumb.getAttribute('src') || '';
            if (failedSrc && failedSrc !== payload.fallbackUrl) {
              pm.evictDeadLocalBlobAndHeal(failedSrc, { name: labelText, isUser: false }, { heroName: charKey });
            }
            replaceWithSeal();
          });
        }
        if (!item.url && thumb) {
          void pm.hydrateLibraryEntry(item).then((hydrated) => {
            if (!cell || !cell.isConnected) return;
            if (hydrated && thumb.isConnected) {
              thumb.setAttribute('src', hydrated);
            } else if (!hydrated) {
              replaceWithSeal();
            }
          });
        }
        cell?.addEventListener('click', async () => {
          const url = item.url || (await pm.hydrateLibraryEntry(item));
          if (!url) {
            setStatus('该立绘条目标记已失效，请换选其他立绘');
            return;
          }
          await pm.bindCustomPortraitUrl(persistCharKey, url);
          refreshPreviewImg({ url, sourceLabel: '本地库选配' });
          setStatus(`已为「${charKey}」绑定立绘：${item.labelHint || item.key}`);
          handlePortraitUpdate();
        });
      });
    };

    el.addEventListener('click', async (ev) => {
      if (ev.target === el) {
        closeLightbox();
        return;
      }
      const scopeBtn = ev.target.closest?.('[data-lb-scope]');
      if (scopeBtn) {
        const nextScope = scopeBtn.getAttribute('data-lb-scope') || 'all';
        if (nextScope !== currentScope) {
          currentScope = nextScope;
          currentThemeTag = '';
          currentPage = 1;
          void renderPickerPage();
        }
        return;
      }
      const themeBtn = ev.target.closest?.('[data-lb-theme]');
      if (themeBtn) {
        currentThemeTag = themeBtn.getAttribute('data-lb-theme') || '';
        currentPage = 1;
        void renderPickerPage();
        return;
      }
      const btn = ev.target.closest?.('[data-lb-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-lb-act');

      if (act === 'close') {
        closeLightbox();
      } else if (act === 'pick-file') {
        fileInput?.click();
      } else if (act === 'toggle-picker') {
        const next = pickerBox?.getAttribute('data-open') === '1' ? '0' : '1';
        pickerBox?.setAttribute('data-open', next);
        cardEl?.setAttribute('data-picker-open', next);
        btn.classList.toggle('is-active', next === '1');
        if (next === '1') void renderPickerPage();
      } else if (act === 'scope-all') {
        currentScope = 'all';
        currentThemeTag = '';
        currentPage = 1;
        void renderPickerPage();
      } else if (act === 'clear-theme') {
        currentThemeTag = '';
        currentPage = 1;
        void renderPickerPage();
      } else if (act === 'toggle-url') {
        const next = urlBar?.getAttribute('data-open') === '1' ? '0' : '1';
        urlBar?.setAttribute('data-open', next);
        btn.classList.toggle('is-active', next === '1');
        if (next === '1') urlInp?.focus();
      } else if (act === 'toggle-pack') {
        const next = packBar?.getAttribute('data-open') === '1' ? '0' : '1';
        packBar?.setAttribute('data-open', next);
        btn.classList.toggle('is-active', next === '1');
      } else if (act === 'apply-url') {
        const rawUrl = String(urlInp?.value || '').trim();
        try {
          const bound = await pm.bindCustomPortraitUrl(persistCharKey, rawUrl);
          refreshPreviewImg({ url: bound, sourceLabel: '自定义 URL' });
          setStatus(`已为「${charKey}」绑定自定义立绘链接`);
          handlePortraitUpdate();
        } catch (err) {
          setStatus(err?.message || 'URL 绑定失败');
        }
      } else if (act === 'import-pack') {
        packInput?.click();
      } else if (act === 'export-pack') {
        const jsonStr = pm.exportPortraitPackJson();
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const dlUrl = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = dlUrl;
        a.download = `daoyuan-portraits-pack_${Date.now()}.json`;
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 2500);
        setStatus(`已导出本地自定义立绘包（共 ${pm.getCustomCount()} 项）`);
      } else if (act === 'rescan') {
        setStatus('正在同步原卡状态栏库、道渊官图库与楼层立绘…');
        const info = await pm.rescanAllPortraitSources(true);
        const resolved = pm.resolvePortraitForTarget(
          { name: charKey, isUser: Boolean(payload.isUser), gender: payload.isUser ? heroGender : undefined },
          { heroName: charKey, heroGender }
        );
        refreshPreviewImg(resolved);
        const evictedSeg = info.evictedDirtyCount > 0 ? ` · 清退错绑 ${info.evictedDirtyCount}` : '';
        setStatus(
          `同步完成：状态栏库 ${info.statusBarDbCount || 0} · 官图库 ${info.officialCatalogCount || 0} · 嗅探 ${info.domSniffCount || 0} · 自定义 ${info.customCount || 0}${evictedSeg}（共索引 ${info.totalIndexed}）`
        );
        if (pickerBox?.getAttribute('data-open') === '1') void renderPickerPage();
        handlePortraitUpdate();
      } else if (act === 'clean-dirty') {
        setStatus('正在排查跨角色错绑与世界卡封面污染…');
        const cleanRes = await pm.cleanDirtyPortraitCaches?.({ evictSharedDuplicates: true });
        const resolved = pm.resolvePortraitForTarget(
          { name: charKey, isUser: Boolean(payload.isUser), gender: payload.isUser ? heroGender : undefined },
          { heroName: charKey, heroGender }
        );
        refreshPreviewImg(resolved);
        setStatus(
          cleanRes && cleanRes.evictedCount > 0
            ? `已清退 ${cleanRes.evictedCount} 项错绑/封面污染缓存，当前索引 ${cleanRes.totalIndexed} 项`
            : `自检通过：未发现跨角色错绑或世界卡封面污染（共 ${pm.queryLocalLibrary('', 1, 1, { scope: 'all' }).total} 项）`
        );
        if (pickerBox?.getAttribute('data-open') === '1') void renderPickerPage();
        handlePortraitUpdate();
      } else if (act === 'reset') {
        await pm.deleteCustomPortrait(persistCharKey);
        if (isUserTarget && charKey && charKey !== persistCharKey) {
          await pm.deleteCustomPortrait(charKey);
        }
        const resolved = pm.resolvePortraitForTarget(
          { name: charKey, isUser: isUserTarget, gender: isUserTarget ? heroGender : undefined },
          { heroName: charKey, heroGender }
        );
        refreshPreviewImg(resolved);
        setStatus(`已重置「${charKey}」立绘并恢复自动匹配`);
        handlePortraitUpdate();
      } else if (act === 'pk-prev') {
        if (currentPage > 1) {
          currentPage -= 1;
          void renderPickerPage();
        }
      } else if (act === 'pk-next') {
        currentPage += 1;
        void renderPickerPage();
      }
    });

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        const encoded = await pm.saveCustomPortraitFile(persistCharKey, file);
        refreshPreviewImg({
          url: encoded.dataUrl,
          sourceLabel: encoded.preservedLosslessWebp ? '本地 WebP 无损直存' : '本地自定义',
        });
        setStatus(
          encoded.preservedLosslessWebp
            ? `已无损直存「${charKey}」WebP 立绘（完整保留透明与动效）`
            : `已保存「${charKey}」本地立绘并持久化至 IndexedDB`
        );
        handlePortraitUpdate();
      } catch (err) {
        setStatus(err?.message || '读取本地图片失败');
      }
    });

    packInput?.addEventListener('change', async () => {
      const files = packInput.files;
      if (!files || files.length === 0) return;
      try {
        const res = await pm.importPortraitPack(files);
        packInput.value = '';
        const resolved = pm.resolvePortraitForTarget(
          { name: charKey, isUser: Boolean(payload.isUser), gender: payload.isUser ? heroGender : undefined },
          { heroName: charKey, heroGender }
        );
        refreshPreviewImg(resolved);
        setStatus(
          `批量导入完成：成功挂载 ${res.importedCount} 项（其中 WebP 无损直存 ${res.losslessWebpCount} 项）`
        );
        if (pickerBox?.getAttribute('data-open') === '1') void renderPickerPage();
        handlePortraitUpdate();
      } catch (err) {
        packInput.value = '';
        setStatus(err?.message || '批量导入失败');
      }
    });

    pkInp?.addEventListener('input', () => {
      currentQuery = pkInp.value || '';
      currentPage = 1;
      void renderPickerPage();
    });

    // Escape closes ONLY the lightbox (never the underlying floating drawer)
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
        closeLightbox();
      }
    };
    win.addEventListener?.('keydown', onKeyDown, true);
    activeLightboxCleanup = () => {
      win.removeEventListener?.('keydown', onKeyDown, true);
    };

    doc.body.appendChild(el);
    activeLightboxEl = el;
  }

  function snapshotScrollAndOpenState() {
    if (!shadowRoot) return;
    const leftL1 = shadowRoot.querySelector('.nyp-left-l1-wrap');
    const activeLeftBody = shadowRoot.querySelector('.nyp-char-detail-view.is-active .nyp-char-l2-body');
    const rightScroll = shadowRoot.querySelector('.nyp-user-l2-scroll');
    if (leftL1) uiMem.leftL1ScrollTop = leftL1.scrollTop;
    if (activeLeftBody) uiMem.leftL2ScrollTop = activeLeftBody.scrollTop;
    if (rightScroll) uiMem.rightL2ScrollTop = rightScroll.scrollTop;
  }

  function restoreL2AndScrollState(wrapEl, mode) {
    if (!wrapEl) return;
    const isMob = mode === 'mobile';
    // Restore already-open L2 panes immediately with scroll preservation (only fresh user clicks reset scrollTop = 0)
    if (isMob) {
      if (uiMem.leftL2Open && uiMem.activeCharKey) {
        wrapEl.__nypOpenLeftChar?.(uiMem.activeCharKey, null, { immediate: true, preserveScroll: true });
      } else if (uiMem.rightL2Open) {
        wrapEl.__nypOpenRightUser?.({ immediate: true, preserveScroll: true });
      }
    } else {
      if (uiMem.leftL2Open && uiMem.activeCharKey) {
        wrapEl.__nypOpenLeftChar?.(uiMem.activeCharKey, null, { immediate: true, preserveScroll: true });
      }
      if (uiMem.rightL2Open) {
        wrapEl.__nypOpenRightUser?.({ immediate: true, preserveScroll: true });
      }
    }

    const leftL1 = shadowRoot?.querySelector('.nyp-left-l1-wrap');
    const activeLeftBody = shadowRoot?.querySelector('.nyp-char-detail-view.is-active .nyp-char-l2-body');
    const rightScroll = shadowRoot?.querySelector('.nyp-user-l2-scroll');
    if (leftL1 && uiMem.leftL1ScrollTop > 0) leftL1.scrollTop = uiMem.leftL1ScrollTop;
    if (uiMem.leftL2Open && activeLeftBody && uiMem.leftL2ScrollTop > 0) activeLeftBody.scrollTop = uiMem.leftL2ScrollTop;
    if (uiMem.rightL2Open && rightScroll && uiMem.rightL2ScrollTop > 0) rightScroll.scrollTop = uiMem.rightL2ScrollTop;
    wrapEl.__nypSyncRails?.();
  }

  /**
   * In-place hot-patch for asynchronous portrait updates: avoids tearing down ShadowRoot when structure didn't change.
   */
  function handlePortraitUpdate() {
    if (destroyed) return;
    if (!shadowRoot) {
      void refresh(true);
      return;
    }
    const snap = hostAdapter.getSnapshot();
    const pm = getPortraitManagerSafe(snap.portraits);
    const heroName = String(safeVal(snap.statData?.主角?.姓名) || '道友').trim();
    const heroGender = String(safeVal(snap.statData?.主角?.性别) || '').trim();
    let needsStructuralRedraw = false;

    const patchScopeImages = (scope) => {
      if (!scope) return;
      scope.querySelectorAll('img[data-char-name]').forEach((imgEl) => {
        const cName = imgEl.getAttribute('data-char-name') || '';
        const isUser = imgEl.getAttribute('data-is-user') === '1';
        if (!cName && !isUser) return;
        const resolved = pm.resolvePortraitForTarget(
          { name: cName || heroName, isUser, gender: isUser ? heroGender : undefined },
          { heroName, heroGender }
        );
        if (resolved.sourceType !== 'fallback') {
          if (imgEl.getAttribute('src') !== resolved.url) {
            imgEl.setAttribute('src', resolved.url);
            imgEl.style.display = '';
          }
          const btn = imgEl.closest?.('.nyp-circle-avatar-btn');
          if (btn) {
            btn.setAttribute('data-portrait-url', resolved.url);
            btn.setAttribute('data-portrait-source', resolved.sourceLabel || '');
          }
        }
      });
    };

    patchScopeImages(shadowRoot);
    // Also hot-patch unhydrated L2 <template> fragments so subsequent L2 open uses latest portraits immediately
    shadowRoot.querySelectorAll('template.nyp-l2-tpl').forEach((tpl) => {
      if (tpl.content) patchScopeImages(tpl.content);
    });

    // Only upgrade `.is-no-art` -> art via structural redraw; avoid tearing down active L2 tabs on dead-image fallback (Clue #1)
    shadowRoot.querySelectorAll('.nyp-char-row[data-char-name]').forEach((row) => {
      const cName = row.getAttribute('data-char-name') || '';
      const resolved = pm.resolvePortraitForTarget({ name: cName }, { heroName });
      const wasNoArt = row.classList.contains('is-no-art');
      const nowHasArt = resolved.sourceType !== 'fallback' && Boolean(resolved.url);
      if (wasNoArt && nowHasArt) {
        needsStructuralRedraw = true;
      } else if (!wasNoArt && !nowHasArt) {
        row.classList.add('is-no-art');
      }
    });

    if (needsStructuralRedraw) {
      if (hasAnyActiveWidgetInput()) {
        deferredPassivePortraitUpdate = true;
        deferredPassiveHudRefresh = true;
      } else {
        void refresh(true);
      }
    }
  }

  function computeHudSignature(snap, mode, portraitRev) {
    const s = snap.settings || {};
    const hero = snap.statData?.主角 || {};
    const world = snap.statData?.世界 || {};
    const qKeys = Object.entries(hero.气运 || {})
      .filter(([k]) => k && !k.startsWith('$'))
      .map(([k, v]) => {
        const uv = safeVal(v);
        if (!uv || typeof uv !== 'object') return k;
        return `${k}:${safeVal(uv.使用状态) || ''}:${safeVal(uv.压制状态) || ''}`;
      })
      .join(',');
    const charDigest = [
      Object.entries(snap.statData?.道侣 || {})
        .map(([k, v]) => `${k}:${safeVal(v?.亲密)}:${safeVal(v?.性别) || ''}:${safeVal(v?.种族) || ''}`)
        .join(','),
      Object.entries(snap.statData?.灵宠 || {})
        .map(([k, v]) => `${k}:${safeVal(v?.亲密度)}:${safeVal(v?.性别) || ''}:${safeVal(v?.种族) || ''}`)
        .join(','),
      Object.entries(snap.statData?.人物 || {})
        .map(([k, v]) => `${k}:${safeVal(v?.好感)}:${safeVal(v?.性别) || ''}:${safeVal(v?.种族) || ''}`)
        .join(','),
    ].join('|');
    const sideDigest = [
      Object.keys(snap.sidecarData?.在场 || {}).join(','),
      Object.keys(snap.sidecarData?.ext_panels || {}).join(','),
      Object.keys(snap.sidecarData?.l2Widgets || {}).join(','),
    ].join('|');
    const gongfaDigest = Object.entries(hero.功法 || {})
      .filter(([k]) => k && !k.startsWith('$'))
      .map(([k, v]) => {
        const uv = safeVal(v);
        if (!uv || typeof uv !== 'object') return k;
        return `${k}:${safeVal(uv.境界) || ''}:${safeVal(uv.熟练度) ?? ''}`;
      })
      .join(',');
    const gearDigest = [
      Object.entries(hero.器物 || {})
        .filter(([k]) => k && !k.startsWith('$'))
        .map(([k, v]) => {
          const uv = safeVal(v);
          if (!uv || typeof uv !== 'object') return k;
          return `${k}:${safeVal(uv.tier) || safeVal(uv.等级) || ''}:${safeVal(uv.slot) || ''}:${safeVal(uv.state) || safeVal(uv.状态) || ''}:${safeVal(uv.durability) ?? safeVal(uv.损耗度) ?? ''}:${safeVal(uv.owner_brand) || ''}`;
        })
        .join(','),
      Object.entries(hero.储物袋 || {})
        .filter(([k]) => k && !k.startsWith('$'))
        .map(([k, v]) => `${k}:${safeVal(safeVal(v)?.数量) ?? ''}`)
        .join(','),
    ].join('|');
    const widgetDigest =
      (getL2WidgetDebugForceUnlock() ? 'U1:' : 'U0:') +
      (getL2WidgetCrossRealmLink() ? 'L1:' : 'L0:') +
      (hostAdapter.getEnableDarkLivestream?.() !== false ? 'D1:' : 'D0:') +
      listL2Widgets({ side: 'all' })
        .map(
          (w) =>
            `${w.id}@${w.version}:${w.side}:${w.enabled !== false ? 1 : 0}:${w.supersedeBuiltin !== false ? 1 : 0}:${w.foldUserHeaderBlocks ? 1 : 0}:${w.matchMode || 'any'}:${typeof w.canShow === 'function' ? 1 : 0}:${(w.matchFortunes || []).join('|')}`
        )
        .join(',');
    return [
      mode,
      s.theme || 'pine-gold',
      s.genderFilterMode || 'male-strict-female-bi',
      s.hudMaxWidthPx || 940,
      Boolean(s.extraApi?.enabled) ? '1' : '0',
      String(s.extraApi?.provider || 'st-native'),
      snap.floorId || 'latest',
      snap.floorLabel || '',
      portraitRev,
      s.userDefaultPortraits?.male || '',
      s.userDefaultPortraits?.female || '',
      safeVal(hero.姓名),
      safeVal(hero.境界),
      safeVal(hero.性别),
      safeVal(hero.灵根),
      safeVal(hero.生命),
      safeVal(hero.精血),
      safeVal(hero.修为),
      safeVal(hero.灵力),
      safeVal(world.当前地点),
      safeVal(world.危机程度),
      qKeys,
      gongfaDigest,
      gearDigest,
      charDigest,
      sideDigest,
      widgetDigest,
      snap.fateState
        ? `${snap.fateState.difficulty}:${snap.fateState.availableBreakthroughDraws}:${snap.fateState.pendingSeals?.length || 0}:${snap.fateState.totalSealsCount || 0}`
        : '',
      getPendingActionBuffersSignature(),
    ].join('::');
  }

  async function refresh(forceRedraw = false, refreshOpts = {}) {
    if (!doc || destroyed) return;
    const snap = hostAdapter.getSnapshot();
    const {
      statData,
      prevStatData,
      sidecarData,
      settings,
      activeOnDaoyuan,
      portraits,
      floorLabel,
      isLatestFloor = true,
    } = snap;

    const themeKey = settings?.theme || 'pine-gold';
    const enabled = settings?.enabled !== false;

    if (!embedded && (!activeOnDaoyuan || !enabled)) {
      if (floatingOrbEl) floatingOrbEl.style.display = 'none';
      if (floatingDrawerEl) floatingDrawerEl.classList.remove('is-open');
      if (floatingBackdropEl) floatingBackdropEl.classList.remove('is-open', 'is-clickable');
      return;
    }

    ensureFloatingDom(themeKey);
    if (floatingOrbEl) floatingOrbEl.style.display = '';

    const pm = getPortraitManagerSafe(portraits);
    if (pm && typeof pm.setKnownCharacterNames === 'function' && statData) {
      const liveNames = [
        ...Object.keys(statData.道侣 || {}),
        ...Object.keys(statData.灵宠 || {}),
        ...Object.keys(statData.人物 || {}),
        ...Object.keys(statData.绝色榜 || {}),
        ...Object.keys(sidecarData?.在场 || {}),
      ].filter((n) => n && !n.startsWith('$'));
      pm.setKnownCharacterNames(liveNames);
    }

    const portraitRev = pm ? pm.getPortraitRevision() : (snap.portraitRev || 0);
    const mode = getDeviceMode();
    const isMobile = mode === 'mobile';
    const isTablet = isTabletViewport(mode);

    // Sync initial open/minimized state from host settings on first real ST mount
    if (!embedded && lastDeviceMode === null) {
      isDrawerOpen = settings?.minimized === false;
    }

    const modeChanged = lastDeviceMode !== null && lastDeviceMode !== mode;
    const nextSig = computeHudSignature(snap, mode, portraitRev);

    const hero = statData?.主角 || {};
    const world = statData?.世界 || {};
    const crisis = String(safeVal(world.危机程度) || '无').trim();
    const heroName = String(safeVal(hero.姓名) || '道友').trim();
    const heroGender = String(safeVal(hero.性别) || '男').trim();
    const heroRealm = String(safeVal(hero.境界) || '凡人（DC:0）').trim();

    const chars = collectCharactersFromStatData(
      statData,
      prevStatData,
      sidecarData,
      settings?.genderFilterMode || 'male-strict-female-bi',
      heroGender
    );

    const qiyunMap = hero.气运 && typeof hero.气运 === 'object' ? hero.气运 : {};
    const allQiyun = normalizeHeroQiyunList(qiyunMap, sidecarData);

    const activeQiyun = allQiyun.filter((q) => !q.restricted);
    const restrictedQiyun = allQiyun.filter((q) => q.restricted);
    const inSceneCount = chars.filter((c) => c.inSidecar).length || chars.length;

    // Update Floating Orb label & crisis state (v0.28 dynamic summary)
    if (floatingOrbEl) {
      const hasCrisis = Boolean(crisis && crisis !== '无' && crisis !== '低' && crisis !== '正常');
      floatingOrbEl.classList.toggle('is-crisis', hasCrisis);
      if (isMobile) {
        floatingOrbEl.innerHTML = `<span class="nyp-orb-glyph">瞳</span><span class="nyp-orb-badge">${inSceneCount}</span>`;
      } else {
        floatingOrbEl.innerHTML = `<span>◈ 魔眼 · 在场 ${inSceneCount} · 气运 ${activeQiyun.length}</span>`;
      }
    }

    applyLayoutGeometry(mode, settings || {}, modeChanged);
    lastDeviceMode = mode;

    // Always synchronize topbar output-mode / API buttons in-place BEFORE signature early-return
    syncApiHeaderBtnVisual();

    // Incremental diff check: skip rebuilding ShadowRoot if signature is identical
    if (!forceRedraw && !modeChanged && nextSig === lastRenderSig && shadowRoot?.querySelector('.nyp-wrap')) {
      applyDrawerOpenVisuals(isDrawerOpen, settings || {});
      return;
    }

    // Focus-protection guard: defer passive full-DOM host refreshes while user is actively typing
    // inside any mounted L2 widget or submodal form control; auto-flushed on `focusout`.
    if (
      !refreshOpts?.bypassFocusGuard &&
      !modeChanged &&
      shadowRoot?.querySelector('.nyp-wrap') &&
      hasAnyActiveWidgetInput()
    ) {
      deferredPassiveHudRefresh = true;
      applyDrawerOpenVisuals(isDrawerOpen, settings || {});
      return;
    }

    // Snapshot L2 & scroll state before rebuilding ShadowRoot (Constraint #3)
    snapshotScrollAndOpenState();
    closeSubModal({ all: true });
    unmountAllL2Widgets();
    shadowRoot?.querySelector?.('.nyp-wrap')?.__nypDestroy?.();
    lastRenderSig = nextSig;

    const bonuses = computeRealHeroBonuses(heroRealm, qiyunMap, sidecarData, statData);
    const widgetHostDeps = buildWidgetHostDeps();
    lastCollectedCharsByName = new Map(chars.map((c) => [c.name, c]));
    const unlockedUserWidgets = getUnlockedL2Widgets('user', statData);
    const charWidgetBadgeCache = new Map();
    const resolveCharWidgetBadge = (w, charName = '') => {
      const cleanName = String(charName || '').trim();
      const cacheKey = `${w.id}::${cleanName}`;
      if (charWidgetBadgeCache.has(cacheKey)) return charWidgetBadgeCache.get(cacheKey);
      let badge = null;
      if (typeof w.getBadge === 'function') {
        try {
          badge = w.getBadge(
            createL2WidgetBridge(w, { ...widgetHostDeps, side: 'char', targetCharName: cleanName }),
            { side: 'char', charName: cleanName, targetCharName: cleanName }
          );
        } catch {}
      }
      charWidgetBadgeCache.set(cacheKey, badge);
      return badge;
    };
    const supersedeInfo = resolveSupersededFortuneSets(statData);
    if (
      uiMem.activeUserL2Tab !== 'qiyun' &&
      !unlockedUserWidgets.some((w) => w.id === uiMem.activeUserL2Tab)
    ) {
      uiMem.activeUserL2Tab = 'qiyun';
    }

    const hasEmotionHud = activeQiyun.some((q) => q.name === '好感度显示' || q.name === '真·好感度显示');
    const hasTrueFortune = activeQiyun.some((q) => q.name.startsWith('真·') || bonuses.ignoreSuppression);
    const hasAnyOcular = hasEmotionHud || activeQiyun.some((q) => resolveFortuneVisionDomains(q.name, q.effect).length > 0);
    const hasDualAllure = activeQiyun.some((q) => resolveFortuneVisionDomains(q.name, q.effect).includes('resonance'));

    if (chars.length > 0) {
      const matchedByKey = chars.find((c) => c.key === uiMem.activeCharKey);
      const matchedByName = !matchedByKey && uiMem.activeCharName
        ? chars.find((c) => c.name === uiMem.activeCharName)
        : null;
      const resolvedActive = matchedByKey || matchedByName || chars[0];
      uiMem.activeCharKey = resolvedActive.key;
      uiMem.activeCharName = resolvedActive.name;
    } else {
      uiMem.activeCharKey = '';
      uiMem.activeCharName = '';
      uiMem.leftL2Open = false;
    }

    const l1CharRowsHtml = [];
    const railItemsHtml = [];
    const l2CharHeadsHtml = [];
    const l2CharViewsHtml = [];

    chars.forEach((c) => {
      const isActChar = c.key === uiMem.activeCharKey;
      const favInfo = resolveFavDisplay(c.bondVal, { isDaolv: c.isDaolv, relationText: c.relation });
      const sealChar = extractSealChar(c.name, '灵');
      const explicitMark = String(c.sidecar?.印记 || safeVal(c.rawObj?.印记) || '').trim();
      const glowDot = resolveRailGlowDot(c.inSidecar, explicitMark);
      const pInfo = pm.resolvePortraitForTarget(
        { name: c.name, isDaolv: c.isDaolv, status: c.status, relation: c.relation },
        { heroName }
      );
      const hasRealArt = pInfo.sourceType !== 'fallback';

      const curTargetDc = parseRealDcNumber(c.realm) || 0;
      const supThreshold = bonuses.crossRealmDelta > 0 ? Math.max(29, bonuses.crossRealmDelta) : 29;
      const suppressed = hasAnyOcular && curTargetDc > 0 && curTargetDc - bonuses.effectiveDc > supThreshold && !hasTrueFortune;

      const quadCopy = resolveQuadrantCopy(heroGender, c.gender, {
        isSpiritPet: c.isSpiritPet,
        targetRace: c.race,
        targetRawObj: c.rawObj,
      });
      const charMode = c.isSpiritPet
        ? '情缘'
        : c.sidecar?.模式 === '交涉' || quadCopy.quadrant === 'male_to_male'
          ? '交涉'
          : '情缘';
      const isTactic = charMode === '交涉';

      const meaningfulStatus = !isGenericStatusPlaceholder(c.status) ? c.status : '';
      const quotePlain = (c.heartVoice && c.heartVoice !== '无' && c.heartVoice !== '未知')
        ? c.heartVoice
        : explicitMark && !explicitMark.includes('未镌刻')
          ? explicitMark
          : meaningfulStatus || c.beautyLore || c.appearance || (c.personality ? `性格：${c.personality}` : `${c.rolePlain} · ${c.relation}`);

      const favLabelHtml = `<span class="nyp-mob-hide">当前</span>${escapeHtml(c.bondLabel)}`;
      const favChipText = hasEmotionHud
        ? `<span>${favLabelHtml}</span><strong>${escapeHtml(favInfo.displayText)}</strong>${c.bondDeltaHtml}`
        : `<span>${c.inSidecar ? '在场状态' : '名录状态'}</span><strong>${escapeHtml(c.relation)}</strong>`;
      const realmShortL1 = c.realm.replace(/[（(][^）)]*[）)]/g, '').trim() || c.realm;
      const presenceKind = c.inSidecar ? 'present' : 'away';
      const hideByPresence =
        (uiMem.leftL1PresenceFilter === 'present' && presenceKind !== 'present') ||
        (uiMem.leftL1PresenceFilter === 'away' && presenceKind !== 'away');

      l1CharRowsHtml.push(`<button type="button" class="nyp-char-row${hasRealArt ? '' : ' is-no-art'}${hideByPresence ? ' is-presence-hidden' : ''}" data-char-key="${escapeHtml(c.key)}" data-char-name="${escapeHtml(c.name)}" data-presence="${presenceKind}" aria-label="${escapeHtml(c.name)} · ${escapeHtml(c.rolePlain)}">
        <div class="nyp-char-art-box">${
          hasRealArt
            ? `<img class="nyp-char-art-img" src="${escapeHtml(pInfo.url)}" data-fallback-src="${escapeHtml(pInfo.fallbackUrl)}" data-char-name="${escapeHtml(c.name)}" alt="${escapeHtml(c.name)}" decoding="async" referrerpolicy="no-referrer"><div class="nyp-char-art-mask"></div>`
            : `<div class="nyp-no-art-ornament" aria-hidden="true"></div>`
        }</div>
        <div class="nyp-char-row-top">
          <div class="nyp-char-id-line">
            <span class="nyp-seal" title="${escapeHtml(c.name)} · ${escapeHtml(c.rolePlain)}">${escapeHtml(sealChar)}</span>
            <span class="nyp-char-row-name" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</span>
            <span class="nyp-char-role" title="${escapeHtml(c.name)} · ${escapeHtml(c.rolePlain)}">${escapeHtml(c.rolePlain)}</span>
          </div>
          <div class="nyp-c-quote">${escapeHtml(quotePlain)}</div>
        </div>
        <div class="nyp-char-row-foot">
          <div class="nyp-char-foot-left">
            <div class="nyp-fav-box${favInfo.isNegative ? ' is-neg' : ''}">${favChipText}</div>
            <span class="nyp-char-foot-meta">${c.inSidecar ? '✦ 在场' : '◇ 远游'} · ${escapeHtml(realmShortL1)}</span>
          </div>
          <span class="nyp-char-foot-cta">详单 →</span>
        </div>
      </button>`);

      const railGlowHtml = glowDot
        ? `<span class="nyp-rail-glow is-${glowDot}" title="${glowDot === 'mark' ? '已镌印记' : '当前在场'}"></span>`
        : '';
      const railArtHtml = hasRealArt
        ? `<img class="nyp-rail-card-img" src="${escapeHtml(pInfo.url)}" data-fallback-src="${escapeHtml(pInfo.fallbackUrl)}" data-char-name="${escapeHtml(c.name)}" alt="${escapeHtml(c.name)}" decoding="async" referrerpolicy="no-referrer">`
        : `<span class="nyp-rail-card-seal" aria-hidden="true">${escapeHtml(sealChar)}</span>`;
      const railFavHtml = hasEmotionHud
        ? `<span class="nyp-rail-fav${favInfo.isNegative ? ' is-neg' : ''}">${escapeHtml(favInfo.displayText)}</span>`
        : '';

      railItemsHtml.push(`<button type="button" class="nyp-rail-item${isActChar ? ' is-active' : ''}" data-char-key="${escapeHtml(c.key)}" title="${escapeHtml(c.name)} · ${escapeHtml(c.relation)}">
        ${railGlowHtml}
        ${railArtHtml}
        <span class="nyp-rail-card-foot"><span class="nyp-rail-name">${escapeHtml(compactRailName(c.name))}</span>${railFavHtml}</span>
        <span class="nyp-rail-tone-bar" style="background:${favInfo.toneColor};"></span>
      </button>`);

      const allowEroticMark = !c.isSpiritPet && quadCopy.quadrant !== 'male_to_male';
      const markPlaqueHtml = !suppressed && allowEroticMark && explicitMark
        ? renderMarkPlaqueHtml(explicitMark, escapeHtml)
        : '';

      const realLustVal = allowEroticMark ? parseRealBoundedPct(c.sidecar?.唤醒) : null;
      const showArousal =
        hasEmotionHud &&
        !isTactic &&
        allowEroticMark &&
        realLustVal !== null &&
        (hasDualAllure || realLustVal > 0);
      const orbitNote = c.appearance || c.heartVoice || (!isGenericStatusPlaceholder(c.status) ? c.status : c.beautyLore || '');
      const starOrbitHtml = renderCharStarOrbitInstrument(
        {
          favInfo,
          favDisplay: c.bondVal ?? 0,
          hasEmotionHud,
          showArousal,
          lustVal: realLustVal,
          isDaolv: c.isDaolv,
          isPet: c.isSpiritPet,
          isTactic,
          suppressed,
          supThreshold,
          stagePlain: c.relation,
          noteText: orbitNote,
        },
        escapeHtml
      );

      let visionHtml = '';
      let visionCount = 0;
      if (!suppressed) {
        const perCharUnlockedWidgets = getUnlockedL2Widgets('char', statData, {
          charName: c.name,
          charData: c.rawObj,
          charItem: c,
          isSpiritPet: c.isSpiritPet,
        }).map((w) => ({
          id: w.id,
          title: w.title,
          icon: w.icon,
          badge: resolveCharWidgetBadge(w, c.name),
        }));
        const perCharSupersede = resolveSupersededFortuneSets(statData, {
          charName: c.name,
          charData: c.rawObj,
          charItem: c,
          isSpiritPet: c.isSpiritPet,
        });
        const visRes = renderCharDynamicVisionSection(
          {
            qiyunMap,
            heroGender,
            heroBonuses: bonuses,
            charItem: c,
            sidecar: c.sidecar,
            activeDomainId: uiMem.activeVisionByChar[c.name] || '',
            extraCharWidgets: perCharUnlockedWidgets,
            supersededCharFortunes: perCharSupersede.supersededCharFortunes,
          },
          escapeHtml
        );
        visionHtml = visRes.html;
        visionCount = visRes.activeDomains?.length || 0;
        if (visRes.selectedDomainId) uiMem.activeVisionByChar[c.name] = visRes.selectedDomainId;
      }

      const daoxinNum = parseRealBoundedPct(c.rawObj?.道心);
      const lingliText = formatBoundedPct(c.rawObj?.灵力, '未知');
      const pureBasicBlock = visionCount === 0
        ? `<div class="nyp-pure-status-row">
            <span>阶段：${escapeHtml(c.relation)}</span><span>·</span><span>状态：${escapeHtml(c.status)}</span><span>·</span><span>性格：${escapeHtml(c.personality || '沉静')}</span><span>·</span><span>道心：${daoxinNum !== null ? daoxinNum : '—'}</span><span>·</span><span>灵力：${escapeHtml(lingliText)}</span>
          </div>`
        : '';

      const realmShort = c.realm.replace(/[（(][^）)]*[）)]/g, '').trim() || c.realm;
      const dcInline = curTargetDc > 0 ? ` (DC:${curTargetDc})` : '';
      const headFavPill = hasEmotionHud && !suppressed
        ? `<span class="nyp-head-fav-pill${favInfo.isNegative ? ' is-neg' : ''}">${escapeHtml(c.bondLabel)} ${escapeHtml(favInfo.displayText)}${c.bondDeltaHtml}</span>`
        : '';
      const charHeadRow2 = suppressed
        ? `<span class="nyp-lbl-hostile">${supThreshold > 29 ? `ΔDC&gt;${supThreshold}` : 'ΔDC≥30'} 压制</span><span class="nyp-l2-head-sep">·</span><span>${escapeHtml(realmShort)}${dcInline}</span>`
        : `<span class="nyp-char-l2-role">${escapeHtml(c.beautyRank || c.rolePlain)}</span><span class="nyp-l2-head-sep">·</span><span class="nyp-char-l2-realm" title="${escapeHtml(c.realm)}">${escapeHtml(realmShort)}${dcInline}</span>`;
      const charHeadArt = hasRealArt
        ? `<div class="nyp-head-art-layer is-left" aria-hidden="true"><img class="nyp-head-art-img" src="${escapeHtml(pInfo.url)}" data-char-name="${escapeHtml(c.name)}" alt="" decoding="async" referrerpolicy="no-referrer"><div class="nyp-head-art-scrim"></div></div>`
        : '';

      l2CharHeadsHtml.push(`<div class="nyp-char-l2-head${isActChar ? ' is-active' : ''}" data-char-key="${escapeHtml(c.key)}">
        ${charHeadArt}
        <button type="button" class="nyp-l2-back-btn" data-nyp-left-back title="返回角色总览">← 返回</button>
        <div class="nyp-char-l2-meta">
          <div class="nyp-char-l2-row1">
            <span class="nyp-name" data-char-name="${escapeHtml(c.name)}">${escapeHtml(c.name)}</span>
            ${headFavPill}
          </div>
          <div class="nyp-char-l2-row2">${charHeadRow2}</div>
        </div>
        <button type="button" class="nyp-circle-avatar-btn nyp-avatar-btn" data-char-name="${escapeHtml(c.name)}" data-portrait-url="${escapeHtml(pInfo.url)}" data-fallback-url="${escapeHtml(pInfo.fallbackUrl)}" data-portrait-source="${escapeHtml(pInfo.sourceLabel || '')}" data-char-title="${escapeHtml(c.name)}" data-char-sub="${escapeHtml(c.rolePlain)} · ${escapeHtml(c.realm)}" data-char-lore="${escapeHtml((c.beautyLore || c.appearance || '').slice(0, 120))}" title="点击放大查看与管理「${escapeHtml(c.name)}」立绘">
          <img class="nyp-circle-avatar-img" src="${escapeHtml(pInfo.url)}" data-fallback-src="${escapeHtml(pInfo.fallbackUrl)}" data-char-name="${escapeHtml(c.name)}" alt="${escapeHtml(c.name)}" decoding="async" referrerpolicy="no-referrer">
          <span class="nyp-avatar-zoom">⤢</span>
        </button>
      </div>`);

      l2CharViewsHtml.push(`<div class="nyp-char-detail-view${isActChar ? ' is-active' : ''}" data-char-key="${escapeHtml(c.key)}" data-char-name="${escapeHtml(c.name)}" data-char-mode="${charMode}" data-vision-count="${visionCount}">
        <div class="nyp-char-l2-body">
          ${markPlaqueHtml}${starOrbitHtml}${visionHtml}${pureBasicBlock}
        </div>
      </div>`);
    });

    // Right Pane (User L1 + User L2)
    const userPortrait = pm.resolvePortraitForTarget(
      { name: heroName, isUser: true, gender: heroGender },
      { heroName, heroGender }
    );
    const userHasRealArt = userPortrait.sourceType !== 'fallback';
    const userRings = resolveUserDualRings(hero);
    const userRingsSvg = renderUserDualRingSvg(userRings);

    const astrolabeHtml = renderUserAstrolabeInstrument(
      {
        baseDc: bonuses.baseDc,
        fortuneDcBonus: bonuses.bonusDc,
        effectiveDc: bonuses.normalEffectiveDc ?? bonuses.effectiveDc,
        normalEffectiveDc: bonuses.normalEffectiveDc ?? bonuses.effectiveDc,
        maxCapEffectiveDc: bonuses.maxCapEffectiveDc ?? bonuses.effectiveDc,
        fortuneSlotBonus: bonuses.fortuneSlotBonus ?? 0,
        heavenlyDao: bonuses.heavenlyDao || null,
        maxMultiplier: bonuses.maxMultiplier || 1,
        cultivationPct: bonuses.cultivationPct || 0,
        ignoreSuppression: bonuses.ignoreSuppression,
        crossRealmDelta: bonuses.crossRealmDelta || 0,
        activeCount: activeQiyun.length,
      },
      escapeHtml
    );

    const equipmentHtml = renderUserEquipmentCabin(bonuses.heavenlyDao, uiMem.equipFoldOpen, escapeHtml);

    const daoBodyHtml = renderSymmetricDaoBodyCabin(heroGender, qiyunMap, uiMem.daoBodyOpen, escapeHtml, {
      supersededUserFortunes: supersedeInfo.supersededUserFortunes,
    });

    let sysCabinHtml = '';
    {
      const sysRes = renderUserSystemPivotCabin(
        statData,
        sidecarData?.ext_panels || {},
        uiMem.activeSysFortune,
        escapeHtml,
        {
          cabinOpen: uiMem.sysCabinOpen,
          supersededUserFortunes: supersedeInfo.supersededUserFortunes,
        }
      );
      sysCabinHtml = sysRes.html;
      if (sysRes.activeName) uiMem.activeSysFortune = sysRes.activeName;
    }

    const trueTierCount = activeQiyun.filter((q) => q.isTrueTier).length;
    const activatableCount = activeQiyun.filter((q) => q.isActivatable).length;
    const qCardsHtml = activeQiyun.length > 0
      ? activeQiyun.map((q) => {
          const isTrueTier = Boolean(q.isTrueTier);
          const isActivatable = Boolean(q.isActivatable);

          const jumpWidget = supersedeInfo.userFortuneToWidget.get(q.name) || null;
          const { clauseItems, explicitTags } = extractRealFortuneClauses(q.effect, q.name);
          const maxChips = jumpWidget ? 1 : 3;
          const chips = (explicitTags.length > 0 ? explicitTags : [q.useSt || '常驻']).slice(0, maxChips);
          const chipsHtml = chips
            .map((ch, cIdx) => {
              const tone = classifyQiyunChipTone(ch);
              return `<span class="nyp-qy-chip${tone ? ` ${tone}` : ''}${cIdx === 2 ? ' is-wide-only' : ''}">${escapeHtml(ch)}</span>`;
            })
            .join('');

          const clausesHtml = (clauseItems || []).slice(0, 3).map((item) => {
            return `<div class="nyp-qy-clause"><span class="nyp-qy-clause-lbl ${item.cls}">[${escapeHtml(item.label)}]</span><span>${highlightMetricsHtml(item.text)}</span></div>`;
          }).join('');

          const fMode = uiMem.qyFilter;
          const show = fMode === 'all' || (fMode === 'true' && isTrueTier) || (fMode === 'active' && isActivatable);
          const isOpen = uiMem.openQyKeys.has(q.name);
          const jumpBtnHtml = jumpWidget
            ? `<button type="button" class="nyp-qy-jump-btn" data-qy-jump-widget="${escapeHtml(jumpWidget.id)}" title="直达「${escapeHtml(jumpWidget.title)}」独立面板">↗ 独立面板</button>`
            : '';

          return `<details class="nyp-qy-acc${isTrueTier ? ' is-true-tier' : ''}${jumpWidget ? ' has-jump' : ''}${!show ? ' is-filtered-out' : ''}" data-qy-key="${escapeHtml(q.name)}" data-qy-true="${isTrueTier ? '1' : '0'}" data-qy-active="${isActivatable ? '1' : '0'}"${isOpen ? ' open' : ''}>
            <summary class="nyp-qy-sum">
              <span class="nyp-qy-sum-left">
                <span class="nyp-qy-name">${escapeHtml(q.name)}</span>
                <span class="nyp-qy-chips">${chipsHtml}</span>
              </span>
              <span class="nyp-qy-sum-right">${jumpBtnHtml}<span class="nyp-qy-chev">▾</span></span>
            </summary>
            <div class="nyp-qy-drawer">${clausesHtml}</div>
          </details>`;
        }).join('')
      : `<div class="nyp-qy-card-off"><div class="nyp-qy-eff-off"><span class="nyp-empty-hint">当前暂无生效中气运${restrictedQiyun.length > 0 ? `（下方有 ${restrictedQiyun.length} 项受限气运）` : '，待开局或奇遇获取后显化'}。</span></div></div>`;

    const qySupBadgeHtml = bonuses.ignoreSuppression
      ? '<span class="nyp-qy-sup-badge">真·无视压制</span>'
      : bonuses.crossRealmDelta > 0
        ? `<span class="nyp-qy-sup-badge">越阶 Δ${bonuses.crossRealmDelta}</span>`
        : '<span class="nyp-qy-sup-badge is-muted">常规 Δ&lt;30</span>';

    const qyFilterBarHtml = `<div class="nyp-qy-filter-bar" role="group" aria-label="气运快速筛选">
      <div class="nyp-qy-filter-group">
        <button type="button" class="nyp-qy-filter-btn${uiMem.qyFilter === 'all' ? ' is-active' : ''}" data-qy-filter="all">全部 ${activeQiyun.length}</button>
        <button type="button" class="nyp-qy-filter-btn${uiMem.qyFilter === 'true' ? ' is-active' : ''}" data-qy-filter="true">真·逆天 ${trueTierCount}</button>
        <button type="button" class="nyp-qy-filter-btn${uiMem.qyFilter === 'active' ? ' is-active' : ''}" data-qy-filter="active">可催动 ${activatableCount}</button>
      </div>
      <div class="nyp-qy-filter-right">
        ${qySupBadgeHtml}
        <button type="button" class="nyp-qy-collapse-btn" data-qy-act="collapse-all" title="收起右侧全部已展开的气运、道体舱、系统枢机与传讯折叠区">一键收起</button>
      </div>
    </div>`;

    const restrictedHtml = restrictedQiyun.length > 0
      ? `<details class="nyp-l2-subfold" data-subfold="restricted"${uiMem.restrictedFoldOpen ? ' open' : ''}>
          <summary><span>▸ 受限 / 压制中气运（${restrictedQiyun.length} 项）</span><span class="nyp-qy-chev">▾</span></summary>
          <div class="nyp-qy-list">
            ${restrictedQiyun.map((rq) => `<div class="nyp-qy-card-off">
              <div class="nyp-qy-top"><span class="nyp-qy-name-off">◇ ${escapeHtml(rq.name)}</span><span class="nyp-qy-st-off">${escapeHtml(rq.supSt !== '正常' ? rq.supSt : rq.useSt)}</span></div>
              <div class="nyp-qy-eff-off">${rq.effect ? highlightMetricsHtml(rq.effect) : '（暂无气运效果说明）'}</div>
            </div>`).join('')}
          </div>
        </details>`
      : '';

    const jadeEntries = Object.entries(statData?.玉简 || {}).filter(([k]) => !k.startsWith('$'));
    const spiritLines = Array.isArray(statData?.$器灵台词) ? statData.$器灵台词 : [];
    const jadeSlipHtml = jadeEntries.length > 0 || spiritLines.length > 0
      ? `<details class="nyp-l2-subfold" data-subfold="jade-spirit"${uiMem.jadeSpiritFoldOpen ? ' open' : ''}>
          <summary><span>▸ 传讯玉简 &amp; 器灵（×${jadeEntries.length}）</span><span class="nyp-qy-chev">▾</span></summary>
          <div class="nyp-mod-box nyp-mod-cyan">
            ${spiritLines.length > 0 ? `<div style="margin-bottom:4px;">♡ 器灵：${escapeHtml(spiritLines[spiritLines.length - 1])}</div>` : ''}
            ${jadeEntries.length > 0
              ? jadeEntries.slice(0, 4).map(([fName, info]) => {
                  const favSeg = hasEmotionHud ? `（好感 ${escapeHtml(safeVal(info?.好感度) ?? '—')}）` : '';
                  return `<div><strong>✦ ${escapeHtml(fName)}</strong>${favSeg}</div>`;
                }).join('')
              : '<div>暂无传讯记录</div>'}
          </div>
        </details>`
      : '';

    const hd = bonuses.heavenlyDao || {
      baseDc: bonuses.baseDc,
      manualBonus: 0,
      spiritRootBonus: 0,
      normalExternalBonus: 0,
      fortuneSlotBonus: bonuses.fortuneSlotBonus ?? 0,
      normalEffectiveDc: bonuses.normalEffectiveDc ?? bonuses.effectiveDc,
      maxCapEffectiveDc: bonuses.maxCapEffectiveDc ?? bonuses.effectiveDc,
    };
    const summaryMetrics = isMobile
      ? [
          `功法+${hd.manualBonus}`,
          `灵根+${hd.spiritRootBonus}`,
          `装备+${hd.equipmentDcBonus ?? 0}`,
          `槽位${hd.equippedSlotCount ?? 0}/7`,
          hd.fortuneSlotBonus > 0 ? '气运+15' : '气运+0',
        ]
      : [
          `功法+${hd.manualBonus}`,
          `灵根+${hd.spiritRootBonus}`,
          `装备 +${hd.equipmentDcBonus ?? 0}`,
          `槽位 ${hd.equippedSlotCount ?? 0}/7`,
          `气息:${hd.visibleAuraSummary || '寻常'}`,
          hd.fortuneSlotBonus > 0 ? '气运槽 +15' : '气运槽 +0',
        ];
    if ((bonuses.maxMultiplier || 1) > 1) {
      summaryMetrics.push(isMobile ? `倍率×${bonuses.maxMultiplier}` : `倍率 ×${bonuses.maxMultiplier}`);
    }
    if ((bonuses.cultivationPct || 0) > 0) {
      summaryMetrics.push(isMobile ? `修炼+${bonuses.cultivationPct}%` : `修炼 +${bonuses.cultivationPct}%`);
    }

    const dcChunksHtml = `<span class="nyp-dc-chunk is-normal">常态 DC ${hd.normalEffectiveDc}</span><span class="nyp-dc-chunk is-sep">·</span><span class="nyp-dc-chunk is-max">催动上限 ${hd.maxCapEffectiveDc}</span>`;

    const heroRealmShort = heroRealm.replace(/[（(][^）)]*[）)]/g, '').trim() || heroRealm;
    const heroHeadRow2Parts = [`<span class="nyp-char-l2-realm">${escapeHtml(heroRealmShort)}</span>`];
    if (userRings.outer) {
      heroHeadRow2Parts.push(`<span class="nyp-user-l2-ring-item"><i class="nyp-ring-dot is-gold"></i>${escapeHtml(userRings.outer.label)}${userRings.outer.pct}%</span>`);
    }
    if (userRings.inner) {
      heroHeadRow2Parts.push(`<span class="nyp-user-l2-ring-item"><i class="nyp-ring-dot is-jade"></i>${escapeHtml(userRings.inner.label)}${userRings.inner.pct}%</span>`);
    }

    const userHeadArt = userHasRealArt
      ? `<div class="nyp-head-art-layer is-right" aria-hidden="true"><img class="nyp-head-art-img" src="${escapeHtml(userPortrait.url)}" data-char-name="${escapeHtml(heroName)}" data-is-user="1" alt="" decoding="async" referrerpolicy="no-referrer"><div class="nyp-head-art-scrim"></div></div>`
      : '';
    const hudBleedHtml = userHasRealArt
      ? `<div class="nyp-hud-bleed-layer" aria-hidden="true"><img class="nyp-hud-bleed-img" src="${escapeHtml(userPortrait.url)}" data-char-name="${escapeHtml(heroName)}" data-is-user="1" alt="" decoding="async" referrerpolicy="no-referrer"><div class="nyp-hud-bleed-scrim"></div></div>`
      : '';
    const presentCharCount = chars.filter((c) => c.inSidecar).length;
    const awayCharCount = chars.length - presentCharCount;
    const initialVisibleCharCount = chars.filter((c) => {
      const pk = c.inSidecar ? 'present' : 'away';
      if (uiMem.leftL1PresenceFilter === 'present') return pk === 'present';
      if (uiMem.leftL1PresenceFilter === 'away') return pk === 'away';
      return true;
    }).length;
    const initialVisibleCharsAttr =
      initialVisibleCharCount <= 0
        ? '0'
        : initialVisibleCharCount === 1
          ? '1'
          : initialVisibleCharCount === 2
            ? '2'
            : initialVisibleCharCount === 3
              ? '3'
              : 'many';
    const showPresenceBar = chars.length >= 4 || (presentCharCount > 0 && awayCharCount > 0);
    const presenceFilterBarHtml = showPresenceBar
      ? `<div class="nyp-l1-filter-bar" role="group" aria-label="人物在场筛选">
          <button type="button" class="nyp-l1-filter-btn${uiMem.leftL1PresenceFilter === 'all' ? ' is-active' : ''}" data-l1-presence="all">全部 ${chars.length}</button>
          <button type="button" class="nyp-l1-filter-btn${uiMem.leftL1PresenceFilter === 'present' ? ' is-active' : ''}" data-l1-presence="present">✦ 在场 ${presentCharCount}</button>
          <button type="button" class="nyp-l1-filter-btn${uiMem.leftL1PresenceFilter === 'away' ? ' is-active' : ''}" data-l1-presence="away">◇ 远游 ${awayCharCount}</button>
        </div>`
      : '';
    const leftEmptyHtml = l1CharRowsHtml.length === 0
      ? '<div class="nyp-empty-pane">当前暂无在场或名录人物，待剧情推进后自动收纳入卷</div>'
      : `${presenceFilterBarHtml}${l1CharRowsHtml.join('\n')}<div class="nyp-empty-pane nyp-l1-filter-empty" style="display:none;">当前筛选条件下暂无匹配人物</div>`;

    const compactMeta = formatCompactHudMeta(
      safeVal(world.当前地点) || '玄天界',
      safeVal(world.当前时间) || '',
      crisis,
      isMobile
    );
    const isCrisisAlert = Boolean(crisis && crisis !== '无' && crisis !== '平稳' && crisis !== '安全');
    const metaTitlePlain = compactMeta.metaTitlePlain;
    const metaSegmentsHtml = `<span class="nyp-meta-loc" title="${escapeHtml(compactMeta.fullLoc)}">${escapeHtml(compactMeta.displayLoc)}</span>${
      compactMeta.hasRealTime
        ? `<span class="nyp-meta-sep">·</span><span class="nyp-meta-time" title="${escapeHtml(compactMeta.fullTime)}">${escapeHtml(compactMeta.displayTime)}</span>`
        : ''
    }<span class="nyp-meta-sep">·</span><span class="nyp-meta-crisis${isCrisisAlert ? ' is-alert' : ''}" title="危机：${escapeHtml(compactMeta.fullCrisis)}">危机：${escapeHtml(compactMeta.displayCrisis)}</span>`;
    const floorTag = String(floorLabel || '最新楼层');
    const compactMobileFloor = (floorTag.match(/#\d+/)?.[0] || floorTag).trim();
    const liveExtraStatus = hostAdapter.getExtraApiStatus?.() || apiPopoverStatus;
    const extraApiEnabled = Boolean(settings?.extraApi?.enabled);
    const extraApiRunning = liveExtraStatus?.state === 'running';
    const outModeState = buildOutputModeBtnState(settings, liveExtraStatus, isMobile);
    const outputModeBtnHtml = `<button type="button" class="nyp-hud-btn nyp-output-mode-btn${outModeState.active ? ' is-api-active' : ''}${outModeState.running ? ' is-api-running' : ''}" data-hud-act="toggle-output-mode" data-output-mode="${outModeState.mode}" data-no-drag="1" aria-pressed="${outModeState.active ? 'true' : 'false'}" title="${escapeHtml(outModeState.title)}">${escapeHtml(outModeState.label)}</button>`;
    const apiHubBtnHtml = `<button type="button" class="nyp-hud-btn${extraApiEnabled ? ' is-api-active' : ''}${extraApiRunning ? ' is-api-running' : ''}" data-hud-act="toggle-api" data-no-drag="1" title="独立模型解析 API 枢机配置">⚙ 枢机</button>`;

    const topBarHtml = isMobile
      ? `<div class="nyp-hud-bar is-mobile-bar" data-role="hud-drag-bar">
          <div class="nyp-hud-row1">
            <div class="nyp-hud-title" title="道渊·魔眼视界"><span class="nyp-hud-title-brand">${HUD_BRAND_CREST_SVG}<span>魔眼视界</span></span></div>
            <div class="nyp-hud-ops">
              ${outputModeBtnHtml}
              ${apiHubBtnHtml}
              <button type="button" class="nyp-hud-btn" data-hud-act="minimize" data-no-drag="1" title="收起为灵瞳悬浮球">收起 ✕</button>
            </div>
          </div>
          <div class="nyp-hud-row2" title="${escapeHtml(`${compactMobileFloor} · ${metaTitlePlain}`)}"><span class="nyp-hud-floor-tag is-row2-floor" data-no-drag="1" title="已自动锁定最新有效楼层状态">${escapeHtml(compactMobileFloor)}</span><span class="nyp-meta-sep">·</span>${metaSegmentsHtml}</div>
        </div>`
      : `<div class="nyp-hud-bar is-desktop-bar${isTablet ? ' is-tablet-mode' : ''}" data-role="hud-drag-bar">
          <div class="nyp-hud-title"><span class="nyp-hud-title-brand">${HUD_BRAND_CREST_SVG}<span>道渊·魔眼视界</span></span><span class="nyp-hud-meta" title="${escapeHtml(metaTitlePlain)}">${metaSegmentsHtml}</span></div>
          <div class="nyp-hud-ops">
            <span class="nyp-hud-floor-tag" data-no-drag="1" title="已自动锁定最新有效楼层状态">${escapeHtml(floorTag)}</span>
            ${outputModeBtnHtml}
            ${apiHubBtnHtml}
            <button type="button" class="nyp-hud-btn" data-hud-act="minimize" data-no-drag="1" title="收起为悬浮球">收起 —</button>
          </div>
        </div>`;

    const activeUserWidget = unlockedUserWidgets.find((w) => w.id === uiMem.activeUserL2Tab) || null;
    const shouldFoldUserQiyunInit = Boolean(activeUserWidget && activeUserWidget.foldUserHeaderBlocks);
    const userL2TabsHtml =
      unlockedUserWidgets.length > 0
        ? `<div class="nyp-user-l2-tabs" role="tablist" aria-label="主角二级扩展页签">
            <button type="button" class="nyp-user-l2-tab${!activeUserWidget ? ' is-active' : ''}" data-user-l2-tab="qiyun" data-fold-header="0" role="tab" aria-selected="${!activeUserWidget ? 'true' : 'false'}"><span class="nyp-l2-tab-ico">✦</span><span>气运录</span></button>
            ${unlockedUserWidgets
              .map((w) => {
                const isAct = activeUserWidget?.id === w.id;
                let badgeVal = null;
                if (typeof w.getBadge === 'function') {
                  try {
                    badgeVal = w.getBadge(
                      createL2WidgetBridge(w, { ...widgetHostDeps, side: 'user', targetCharName: '' }),
                      { side: 'user', charName: '', targetCharName: '' }
                    );
                  } catch {}
                }
                const badgeHtml = renderWidgetBadgeHtml(badgeVal);
                return `<button type="button" class="nyp-user-l2-tab${isAct ? ' is-active' : ''}" data-user-l2-tab="${escapeHtml(w.id)}" data-fold-header="${w.foldUserHeaderBlocks ? '1' : '0'}" role="tab" aria-selected="${isAct ? 'true' : 'false'}"><span class="nyp-l2-tab-ico">${escapeHtml(w.icon || '◈')}</span><span>${escapeHtml(w.title)}</span>${badgeHtml}</button>`;
              })
              .join('')}
          </div>`
        : '';
    const userWidgetSlotsHtml =
      unlockedUserWidgets.length > 0
        ? `<div class="nyp-user-l2-widget-stage${activeUserWidget ? ' has-active-widget' : ''}">
            ${unlockedUserWidgets
              .map(
                (w) =>
                  `<div class="nyp-user-l2-widget-slot${activeUserWidget?.id === w.id ? ' is-active' : ''}" data-user-widget-slot="${escapeHtml(w.id)}"></div>`
              )
              .join('')}
          </div>`
        : '';

    const shadowCss = buildNypShadowCss(themeKey, { isLatestFloor });
    const wasApiPopoverOpen = isApiPopoverOpen;
    closeApiPopover();

    shadowRoot.innerHTML = `<style>${shadowCss}</style>
      <div class="nyp-hud-shell">
        ${topBarHtml}
        <div class="nyp-hud-scroll${isMobile ? ' is-mobile-mode' : ''}${isTablet ? ' is-tablet-mode' : ''}">
          <div class="nyp-wrap is-hud-mode ${isMobile ? 'is-mobile-mode' : 'is-desktop-mode'}${isTablet ? ' is-tablet-mode' : ''}" data-nyp-hud-sig="${escapeHtml(nextSig)}">
            <div class="nyp-body">
              <div class="nyp-stage" data-device-mode="${mode}">
                ${hudBleedHtml}
                <div class="nyp-pane nyp-pane-left" data-active-char="${escapeHtml(uiMem.activeCharKey)}">
                  <div class="nyp-layer-l1 is-left-l1 is-active">
                    <div class="nyp-vrail nyp-vrail-left" aria-label="角色列表滚动控制">
                      <button type="button" class="nyp-vrail-btn" data-rail-dir="up" title="向上滚动">▲</button>
                      <div class="nyp-vrail-track"><div class="nyp-vrail-thumb"></div></div>
                      <button type="button" class="nyp-vrail-btn" data-rail-dir="down" title="向下滚动">▼</button>
                    </div>
                    <div class="nyp-left-l1-wrap" data-visible-chars="${initialVisibleCharsAttr}">${leftEmptyHtml}</div>
                  </div>
                  <div class="nyp-layer-l2 is-left-l2" data-nyp-hydrated="0">
                    <template class="nyp-l2-tpl" data-nyp-tpl="left">
                      <div class="nyp-left-l2-head-stack">${l2CharHeadsHtml.join('\n')}</div>
                      <div class="nyp-left-l2-lower">
                        <div class="nyp-char-rail-wrap">
                          <div class="nyp-char-rail">${railItemsHtml.join('\n')}</div>
                          <div class="nyp-scroll-fade-bot" aria-hidden="true"></div>
                        </div>
                        <div class="nyp-left-l2-main">${l2CharViewsHtml.join('\n')}</div>
                      </div>
                    </template>
                  </div>
                </div>

                <div class="nyp-split-divider" aria-hidden="true"></div>
                <div class="nyp-drawer-backdrop" aria-hidden="true"></div>

                <div class="nyp-pane nyp-pane-right">
                  <div class="nyp-layer-l1 is-right-l1 is-active">
                    <div class="nyp-user-l1" role="button" tabindex="0" title="点击展开自身气运法则详单">
                      <div class="nyp-user-l1-art-wrap">
                        <img class="nyp-user-l1-img" src="${escapeHtml(userPortrait.url)}" data-fallback-src="${escapeHtml(userPortrait.fallbackUrl)}" data-char-name="${escapeHtml(heroName)}" data-is-user="1" alt="${escapeHtml(heroName)}" decoding="async" referrerpolicy="no-referrer">
                      </div>
                      <div class="nyp-user-l1-fade" aria-hidden="true"></div>
                      <div class="nyp-user-l1-badge-top"><span>✦ 生效气运 ${activeQiyun.length} 项</span></div>
                      <div class="nyp-user-l1-summary">
                        <div class="nyp-user-sum-head">
                          <span class="nyp-user-sum-title">道躯法相 · ${escapeHtml(heroName)}</span>
                          <span class="nyp-user-sum-dc">${dcChunksHtml}</span>
                        </div>
                        <div class="nyp-user-sum-metrics">
                          ${summaryMetrics.map((m) => `<span class="nyp-metric-item">${escapeHtml(m)}</span>`).join('')}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="nyp-layer-l2 is-right-l2" data-nyp-hydrated="0">
                    <template class="nyp-l2-tpl" data-nyp-tpl="right">
                      <div class="nyp-user-l2-head">
                        ${userHeadArt}
                        <div class="nyp-user-ring-box">
                          ${userRingsSvg}
                          <button type="button" class="nyp-circle-avatar-btn nyp-avatar-btn" data-char-name="${escapeHtml(heroName)}" data-is-user="1" data-portrait-url="${escapeHtml(userPortrait.url)}" data-fallback-url="${escapeHtml(userPortrait.fallbackUrl)}" data-portrait-source="${escapeHtml(userPortrait.sourceLabel || '')}" data-char-title="${escapeHtml(heroName)}" data-char-sub="${escapeHtml(heroRealm)} · 生效气运 ${activeQiyun.length} 项" data-char-lore="灵根：${escapeHtml(safeVal(hero.灵根) || '未知')} · 宗门：${escapeHtml(safeVal(hero.宗门) || '散修')}" title="点击放大查看与管理主角立绘">
                            <img class="nyp-circle-avatar-img" src="${escapeHtml(userPortrait.url)}" data-fallback-src="${escapeHtml(userPortrait.fallbackUrl)}" data-char-name="${escapeHtml(heroName)}" data-is-user="1" alt="${escapeHtml(heroName)}" decoding="async" referrerpolicy="no-referrer">
                            <span class="nyp-avatar-zoom">⤢</span>
                          </button>
                        </div>
                        <div class="nyp-user-l2-meta">
                          <div class="nyp-user-l2-row1"><span class="nyp-name">${escapeHtml(heroName)}</span></div>
                          <div class="nyp-user-l2-row2">${heroHeadRow2Parts.join('')}</div>
                        </div>
                        <button type="button" class="nyp-l2-back-btn" data-nyp-right-back title="返回道躯全像">返回 →</button>
                      </div>
                      ${userL2TabsHtml}
                      <div class="nyp-user-l2-body-wrap">
                        <div class="nyp-user-l2-scroll">
                          <div class="nyp-user-l2-qiyun-wrap${shouldFoldUserQiyunInit ? ' is-folded' : ''}">
                            ${astrolabeHtml}
                            ${equipmentHtml}
                            ${daoBodyHtml}
                            ${sysCabinHtml}
                            ${(() => {
                              const fateSnap = snap.fateState || hostAdapter.getFateState?.() || null;
                              if (!fateSnap) return '';
                              const pendingSealCnt = Array.isArray(fateSnap.pendingSeals) ? fateSnap.pendingSeals.length : 0;
                              const drawsCnt = Number(fateSnap.availableBreakthroughDraws || 0);
                              return `<div class="nyp-fate-strip" data-fate-strip="1">
                                <div class="nyp-fate-strip-meta">
                                  <span class="nyp-fate-strip-badge">原卡难度：${escapeHtml(fateSnap.difficulty || '普通')}</span>
                                  <span class="nyp-fate-strip-badge">破境抽取 ${drawsCnt}</span>
                                  ${pendingSealCnt > 0 ? `<span class="nyp-fate-strip-badge is-seal">红鸾心印 ${pendingSealCnt}</span>` : ''}
                                </div>
                                <div class="nyp-fate-strip-ops">
                                  <button type="button" class="nyp-fate-open-btn" data-fate-open="draw">✦ 天命造化台</button>
                                  ${pendingSealCnt > 0 ? `<button type="button" class="nyp-fate-open-btn is-seal" data-fate-open="heart-seal">♡ 启封心印 (${pendingSealCnt})</button>` : ''}
                                </div>
                              </div>`;
                            })()}
                            ${qyFilterBarHtml}
                            <div class="nyp-qy-list">${qCardsHtml}</div>
                            ${restrictedHtml}
                            ${jadeSlipHtml}
                          </div>
                          ${userWidgetSlotsHtml}
                        </div>
                        <div class="nyp-vrail nyp-vrail-right" aria-label="气运法则滚动控制">
                          <button type="button" class="nyp-vrail-btn" data-rail-dir="up" title="向上滚动">▲</button>
                          <div class="nyp-vrail-track"><div class="nyp-vrail-thumb"></div></div>
                          <button type="button" class="nyp-vrail-btn" data-rail-dir="down" title="向下滚动">▼</button>
                        </div>
                      </div>
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    const wrapEl = shadowRoot.querySelector('.nyp-wrap');
    bindDualPaneInteractions(shadowRoot, {
      onL2Hydrated: (side) => {
        if (side === 'right' && uiMem.activeUserL2Tab && uiMem.activeUserL2Tab !== 'qiyun') {
          mountOrUpdateUserWidget(uiMem.activeUserL2Tab);
        } else if (side === 'left') {
          mountOrUpdateActiveCharWidget();
        }
      },
      onUserL2TabChange: (tabId) => {
        uiMem.activeUserL2Tab = tabId || 'qiyun';
        if (uiMem.activeUserL2Tab !== 'qiyun') {
          mountOrUpdateUserWidget(uiMem.activeUserL2Tab);
        }
      },
      onCharActiveChange: (charName, charKey, meta = {}) => {
        uiMem.activeCharKey = charKey;
        if (charName) uiMem.activeCharName = charName;
        if (charName && meta?.visionId) {
          uiMem.activeVisionByChar[charName] = meta.visionId;
        }
        mountOrUpdateActiveCharWidget(charName, meta?.visionId || '', {
          reason: 'active',
          charActivated: meta?.charActivated !== false,
        });
      },
      onVisionTabChange: (charName, domainId) => {
        uiMem.activeVisionByChar[charName] = domainId;
        mountOrUpdateActiveCharWidget(charName, domainId, { reason: 'active' });
      },
      onQyFilterChange: (filterMode) => {
        uiMem.qyFilter = filterMode;
      },
      onQyToggle: (qyKey, isOpen) => {
        if (isOpen) uiMem.openQyKeys.add(qyKey);
        else uiMem.openQyKeys.delete(qyKey);
      },
      onDaoBodyToggle: (isOpen) => {
        uiMem.daoBodyOpen = isOpen;
      },
      onSysCabinToggle: (isOpen) => {
        uiMem.sysCabinOpen = isOpen;
      },
      onSubfoldToggle: (kind, isOpen) => {
        if (kind === 'restricted') uiMem.restrictedFoldOpen = isOpen;
        else if (kind === 'jade-spirit') uiMem.jadeSpiritFoldOpen = isOpen;
        else if (kind === 'equipment') uiMem.equipFoldOpen = isOpen;
      },
      onCollapseAllRight: () => {
        uiMem.openQyKeys.clear();
        uiMem.daoBodyOpen = false;
        uiMem.equipFoldOpen = false;
        uiMem.sysCabinOpen = false;
        uiMem.restrictedFoldOpen = false;
        uiMem.jadeSpiritFoldOpen = false;
      },
      onExpandAllRight: (payload) => {
        uiMem.openQyKeys.clear();
        for (const k of payload?.qyKeys || []) {
          if (k) uiMem.openQyKeys.add(k);
        }
        if (payload?.daoBodyOpen) uiMem.daoBodyOpen = true;
        if (payload?.sysCabinOpen) uiMem.sysCabinOpen = true;
      },
      onSysFortuneSelect: (fortuneName) => {
        uiMem.activeSysFortune = fortuneName;
        hostAdapter.onUpdateSettings?.({ focusedSystemFortune: fortuneName });
      },
      onPresenceFilterChange: (nextMode) => {
        uiMem.leftL1PresenceFilter = nextMode || 'all';
      },
      onPaneOpenChange: (side, isOpen) => {
        if (side === 'left') {
          uiMem.leftL2Open = isOpen;
          if (!isOpen) uiMem.leftL2ScrollTop = 0;
        }
        if (side === 'right') {
          uiMem.rightL2Open = isOpen;
          if (!isOpen) uiMem.rightL2ScrollTop = 0;
        }
      },
      onAvatarZoom: (payload) => openLightbox(payload),
      onPortraitError: ({ failedUrl, charName, isUser }) =>
        pm.evictDeadLocalBlobAndHeal(
          failedUrl,
          { name: charName || heroName, isUser, gender: isUser ? heroGender : undefined },
          { heroName, heroGender }
        ),
    });

    // Gently trigger a background local rescan (throttled 15s) if any live character still has fallback portrait
    if (!embedded && pm && chars.length > 0) {
      const now = Date.now();
      const hasMissingArt = chars.some(
        (c) => pm.resolvePortraitForTarget({ name: c.name }, { heroName }).sourceType === 'fallback'
      );
      if (hasMissingArt && now - lastMissingPortraitRescanAt > 15_000) {
        lastMissingPortraitRescanAt = now;
        const allowRemote = (pm.getLastScanReport?.()?.officialCatalogCount || 0) === 0;
        void pm.rescanAllPortraitSources(allowRemote);
      }
    }

    // Topbar actions (Minimize / One-Click Output Mode Toggle / In-HUD Extra API Config Popover)
    shadowRoot.querySelectorAll('[data-hud-act]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const act = btn.getAttribute('data-hud-act');
        if (act === 'minimize') {
          closeFloatingDrawer(true);
        } else if (act === 'toggle-output-mode') {
          const curMode =
            typeof hostAdapter.getOutputMode === 'function'
              ? hostAdapter.getOutputMode()
              : Boolean(hostAdapter.getSnapshot()?.settings?.extraApi?.enabled)
                ? 'extra-api'
                : 'main-chat';
          const nextMode = curMode === 'extra-api' ? 'main-chat' : 'extra-api';
          let res = null;
          if (typeof hostAdapter.setOutputMode === 'function') {
            res = hostAdapter.setOutputMode(nextMode);
          } else {
            const curApiCfg = normalizeExtraApiConfig(hostAdapter.getSnapshot()?.settings?.extraApi);
            if (nextMode === 'extra-api') {
              const check = validateExtraApiCredentials(curApiCfg);
              if (!check.ready) {
                hostAdapter.notifyHost?.('warning', check.reason);
                res = { ok: false, switched: false, openConfigHub: true, reason: check.reason };
              } else {
                hostAdapter.onUpdateSettings?.({
                  extraApi: normalizeExtraApiConfig({ ...curApiCfg, enabled: true, autoParseOnMissing: true }),
                });
                res = { ok: true, switched: true, mode: 'extra-api', openConfigHub: false };
              }
            } else {
              hostAdapter.onUpdateSettings?.({
                extraApi: normalizeExtraApiConfig({ ...curApiCfg, enabled: false }),
              });
              res = { ok: true, switched: true, mode: 'main-chat', openConfigHub: false };
            }
          }
          syncApiHeaderBtnVisual();
          if (res?.openConfigHub) {
            openApiPopover('api', {
              statusMessage: res.reason || res.message || '请先补全外部 API 通道必填配置',
              isError: true,
            });
          }
        } else if (act === 'toggle-api') {
          if (isApiPopoverOpen) closeApiPopover();
          else openApiPopover();
        }
      });
    });

    // Fate Progression Workbench & Equipment Slot toggles inside Right-Pane User L2 (delegated for lazy-hydrated template)
    if (wrapEl) {
      wrapEl.addEventListener('click', (ev) => {
        const triggerBtn = ev.target?.closest?.('[data-equip-trigger]');
        if (triggerBtn) {
          ev.stopPropagation();
          const itemName = triggerBtn.getAttribute('data-equip-trigger') || '';
          const itemSource = triggerBtn.getAttribute('data-equip-source') || 'bag';
          if (!itemName) return;
          const mutatorFn = (draft) => {
            const heroDraft = safeVal(draft?.主角);
            if (!heroDraft || typeof heroDraft !== 'object') return;
            if (itemSource === 'bag') {
              const bag = safeVal(heroDraft.储物袋);
              if (!bag || typeof bag !== 'object' || !(itemName in bag)) return;
              const entry = safeVal(bag[itemName]);
              const curQty = Math.floor(Number(safeVal(entry?.数量) ?? 0));
              if (!Number.isFinite(curQty) || curQty <= 1) {
                delete bag[itemName];
              } else if (entry && typeof entry === 'object') {
                setVwdPreserving(entry, '数量', curQty - 1);
              }
            } else {
              const arts = safeVal(heroDraft.器物);
              if (!arts || typeof arts !== 'object' || !(itemName in arts)) return;
              const item = safeVal(arts[itemName]);
              if (!item || typeof item !== 'object') return;
              setVwdPreserving(item, '损耗度', 100);
              if ('durability' in item) setVwdPreserving(item, 'durability', 0);
              if ('state' in item) setVwdPreserving(item, 'state', 'damaged');
              setVwdPreserving(item, '状态', '已损毁');
            }
          };
          const mutateCall =
            typeof hostAdapter.mutateStatDataSafeViaMvu === 'function'
              ? hostAdapter.mutateStatDataSafeViaMvu(mutatorFn)
              : typeof widgetHostDeps?.mutateStatData === 'function'
                ? widgetHostDeps.mutateStatData(mutatorFn)
                : null;
          if (!mutateCall) {
            hostAdapter.notifyHost?.('warning', '当前宿主未挂载 stat_data 写回接口');
            return;
          }
          triggerBtn.disabled = true;
          Promise.resolve(mutateCall)
            .then((res) => {
              if (res?.ok) {
                hostAdapter.notifyHost?.('success', `已触发底牌「${itemName}」（用完即碎），状态已同步至主角面板`);
                void refresh(true, { bypassFocusGuard: true });
              }
            })
            .catch((err) => {
              console.warn('[DaoyuanMysticEye] trump trigger failed:', err);
            })
            .finally(() => {
              triggerBtn.disabled = false;
            });
          return;
        }

        const equipBtn = ev.target?.closest?.('[data-equip-toggle]');
        if (equipBtn) {
          ev.stopPropagation();
          const itemName = equipBtn.getAttribute('data-equip-toggle') || '';
          const nextAction = equipBtn.getAttribute('data-equip-next') || 'equip';
          if (!itemName) return;

          const liveStat = hostAdapter.getSnapshot()?.statData || {};
          const liveHero = safeVal(liveStat?.主角) || {};
          const liveArts = safeVal(liveHero.器物) && typeof safeVal(liveHero.器物) === 'object' ? safeVal(liveHero.器物) : {};
          const targetRaw = liveArts[itemName];
          const baseDcNow = Math.max(0, parseRealDcNumber(String(safeVal(liveHero.境界) || '')) ?? 0);

          if (nextAction === 'equip' && targetRaw && typeof targetRaw === 'object') {
            const parsedTarget = parseArtifactEquipmentInfo(itemName, safeVal(targetRaw), baseDcNow, { source: 'artifact' });
            if (parsedTarget.isSoulBranded) {
              hostAdapter.notifyHost?.(
                'warning',
                '该器物仍留有原主神识烙印，强行催动必遭反击，请先在诸天聊天群「跨界器尊·洗印修复」抹除烙印'
              );
              return;
            }
            if (parsedTarget.isBroken) {
              hostAdapter.notifyHost?.('warning', `「${itemName}」已损毁，无法直接装备`);
              return;
            }
            if (parsedTarget.isSealed) {
              hostAdapter.notifyHost?.(
                'warning',
                `「${itemName}」处于器灵封印状态，暂不可装备，请先在诸天聊天群「李七夜·万古鉴宝启封」解除封印`
              );
              return;
            }
            const slotKey = parsedTarget.slot;
            const slotCap = EQUIPMENT_SLOT_CONFIG[slotKey]?.capacity ?? 2;
            const slotList = computeHeavenlyDaoEffectiveDc(liveStat)?.equippedSlots?.[slotKey] || [];
            if (slotCap > 1 && slotList.length >= slotCap && !slotList.some((it) => it.name === itemName)) {
              hostAdapter.notifyHost?.('warning', `「${EQUIPMENT_SLOT_CONFIG[slotKey]?.label || slotKey}」槽位已满（${slotList.length}/${slotCap}），请先卸下一件再装备`);
              return;
            }
          }

          const mutatorFn = (draft) => {
            const heroDraft = safeVal(draft?.主角);
            const arts = safeVal(heroDraft?.器物);
            if (!arts || typeof arts !== 'object' || !(itemName in arts)) return;
            const item = safeVal(arts[itemName]);
            if (!item || typeof item !== 'object') return;
            const parsed = parseArtifactEquipmentInfo(itemName, item, baseDcNow, { source: 'artifact' });
            if (parsed.isBroken || parsed.isSealed || parsed.isSoulBranded) return;
            if (nextAction === 'equip' && parsed.slot === 'armor') {
              for (const [k, rawV] of Object.entries(arts)) {
                if (!k || k.startsWith('$') || k === itemName || !rawV || typeof rawV !== 'object') continue;
                const v = safeVal(rawV);
                if (!v || typeof v !== 'object') continue;
                const other = parseArtifactEquipmentInfo(k, v, baseDcNow, { source: 'artifact' });
                if (other.slot === 'armor' && other.equipped) {
                  setVwdPreserving(v, '状态', '未装备');
                }
              }
            }
            setVwdPreserving(item, '状态', nextAction === 'unequip' ? '未装备' : '已装备');
          };
          const mutateCall =
            typeof hostAdapter.mutateStatDataSafeViaMvu === 'function'
              ? hostAdapter.mutateStatDataSafeViaMvu(mutatorFn)
              : typeof widgetHostDeps?.mutateStatData === 'function'
                ? widgetHostDeps.mutateStatData(mutatorFn)
                : null;
          if (!mutateCall) {
            hostAdapter.notifyHost?.('warning', '当前宿主未挂载 stat_data 写回接口');
            return;
          }
          equipBtn.disabled = true;
          Promise.resolve(mutateCall)
            .then((res) => {
              if (res?.ok) {
                hostAdapter.notifyHost?.(
                  'success',
                  nextAction === 'unequip' ? `已卸下「${itemName}」并重算 DC` : `已装备「${itemName}」并重算 DC`
                );
                void refresh(true, { bypassFocusGuard: true });
              }
            })
            .catch((err) => {
              console.warn('[DaoyuanMysticEye] equipment toggle failed:', err);
            })
            .finally(() => {
              equipBtn.disabled = false;
            });
          return;
        }
        const fateBtn = ev.target?.closest?.('[data-fate-open]');
        if (!fateBtn) return;
        ev.stopPropagation();
        const targetTab = fateBtn.getAttribute('data-fate-open') || 'draw';
        openFateProgressionModal(targetTab);
      });
    }

    if (wasApiPopoverOpen) {
      openApiPopover();
    }

    // Desktop Floating Drawer Topbar Pointer Drag (works identically in ST & AIS Sandbox!)
    const dragBar = shadowRoot.querySelector('[data-role="hud-drag-bar"]');
    if (dragBar && floatingDrawerEl && !isMobile) {
      dragBar.addEventListener('pointerdown', (ev) => {
        if (ev.button && ev.button !== 0) return;
        if (ev.target.closest?.('[data-no-drag="1"], button, a, input, select')) return;
        if (getDeviceMode() === 'mobile') return;
        ev.preventDefault();
        const latestSettings = hostAdapter.getSnapshot()?.settings || {};
        const { hudW, maxH } = getDrawerTargetMetrics('desktop', latestSettings);
        // Sample live rendered coordinates relative to container to eliminate any first-frame drag jump
        const drawerRect = floatingDrawerEl.getBoundingClientRect();
        const containerRect = embedded && mountTarget ? mountTarget.getBoundingClientRect() : { left: 0, top: 0 };
        const hasLiveRect = drawerRect && drawerRect.width > 40 && drawerRect.height > 40;
        const startPos = hasLiveRect
          ? {
              left: Math.round(drawerRect.left - containerRect.left),
              top: Math.round(drawerRect.top - containerRect.top),
            }
          : getSafeDrawerCoords('desktop', hudW, maxH, latestSettings);
        const startX = ev.clientX;
        const startY = ev.clientY;
        let curLeft = startPos.left;
        let curTop = startPos.top;
        let dragRaf = null;
        let moved = false;

        floatingDrawerEl.classList.add('is-dragging');
        dragBar.classList.add('is-dragging');
        try { dragBar.setPointerCapture(ev.pointerId); } catch {}

        const flushDrawer = () => {
          dragRaf = null;
          if (floatingDrawerEl) {
            floatingDrawerEl.style.left = `${curLeft}px`;
            floatingDrawerEl.style.top = `${curTop}px`;
          }
        };

        const onMove = (me) => {
          const dx = me.clientX - startX;
          const dy = me.clientY - startY;
          if (!moved && Math.hypot(dx, dy) > 4) moved = true;
          if (!moved) return;
          const clamped = clampCoords(startPos.left + dx, startPos.top + dy, hudW, maxH, 10);
          curLeft = clamped.left;
          curTop = clamped.top;
          if (!dragRaf) dragRaf = win.requestAnimationFrame?.(flushDrawer) || (flushDrawer(), null);
        };

        const onEnd = () => {
          if (dragRaf) {
            win.cancelAnimationFrame?.(dragRaf);
            dragRaf = null;
          }
          floatingDrawerEl.classList.remove('is-dragging');
          dragBar.classList.remove('is-dragging');
          win.removeEventListener('pointermove', onMove);
          win.removeEventListener('pointerup', onEnd);
          win.removeEventListener('pointercancel', onEnd);
          try { dragBar.releasePointerCapture(ev.pointerId); } catch {}
          if (moved) {
            persistHudCoordPatch({ desktopDrawerPos: { left: curLeft, top: curTop } });
            syncDrawerOriginToOrb('desktop', { left: curLeft, top: curTop }, hudW, maxH, hostAdapter.getSnapshot()?.settings || {});
          }
        };

        win.addEventListener('pointermove', onMove);
        win.addEventListener('pointerup', onEnd);
        win.addEventListener('pointercancel', onEnd);
      });
    }

    // Restore L2 panes & scroll positions cleanly (Constraint #3) without re-triggering open zoom flash
    restoreL2AndScrollState(wrapEl, mode);
    applyDrawerOpenVisuals(isDrawerOpen, settings || {}, false);
  }

  // rAF-throttled viewport / visualViewport resize handler (never rebuilds ShadowRoot unless deviceMode flips!)
  const handleHudViewportResize = () => {
    if (destroyed || resizeRafId) return;
    resizeRafId = win.requestAnimationFrame?.(() => {
      resizeRafId = null;
      if (destroyed) return;
      const nextMode = getDeviceMode();
      const snap = hostAdapter.getSnapshot();
      if (lastDeviceMode !== null && nextMode !== lastDeviceMode) {
        void refresh(true);
      } else {
        applyLayoutGeometry(nextMode, snap.settings || {}, false);
        shadowRoot?.querySelector?.('.nyp-wrap')?.__nypSyncRails?.();
      }
    });
  };

  let mountResizeObserver = null;
  if (embedded && mountTarget && typeof ResizeObserver !== 'undefined') {
    mountResizeObserver = new ResizeObserver(handleHudViewportResize);
    mountResizeObserver.observe(mountTarget);
  } else if (typeof win?.addEventListener === 'function') {
    win.addEventListener('resize', handleHudViewportResize, { passive: true });
    win.visualViewport?.addEventListener?.('resize', handleHudViewportResize, { passive: true });
    win.visualViewport?.addEventListener?.('scroll', handleHudViewportResize, { passive: true });
  }

  return {
    refresh,
    handlePortraitUpdate,
    handleExtraApiStatusChange,
    refreshMountedL2Widget: (widgetId) => refreshMountedL2WidgetsOnStateChange(widgetId),
    refreshMountedL2WidgetPassive: (widgetId) => {
      if (mountedUserWidgets.has(widgetId)) {
        mountOrUpdateUserWidget(widgetId, { reason: 'passive' });
      }
      for (const [k] of mountedCharWidgets.entries()) {
        if (k.endsWith(`::${widgetId}`)) {
          mountOrUpdateActiveCharWidget('', '', { reason: 'passive' });
          break;
        }
      }
    },
    refreshAllMountedL2Widgets: (opts) => refreshAllMountedL2WidgetsPassive(opts),
    syncTopbarControls: syncApiHeaderBtnVisual,
    openApiPopover,
    closeApiPopover,
    openFateModal: (tab = 'draw') => openFateProgressionModal(tab),
    openSubModal,
    closeSubModal,
    getSubModalCount: () => subModalStack.length,
    setForcedDeviceMode: (nextMode) => {
      forcedDeviceMode = nextMode || null;
      void refresh(true, { bypassFocusGuard: true });
    },
    openDrawer: () => openFloatingDrawer(true),
    closeDrawer: () => closeFloatingDrawer(true),
    setMinimized: (minimized) => {
      if (minimized) closeFloatingDrawer(true);
      else openFloatingDrawer(true);
    },
    toggleMinimized: () => {
      if (isDrawerOpen) closeFloatingDrawer(true);
      else openFloatingDrawer(true);
    },
    openCharDetail: (charName) => {
      if (!isDrawerOpen) openFloatingDrawer(true);
      const wrap = shadowRoot?.querySelector?.('.nyp-wrap');
      const rows = wrap?.querySelectorAll?.('.nyp-char-row[data-char-name]');
      if (!rows || rows.length === 0) return;
      for (const r of rows) {
        if (!charName || r.getAttribute('data-char-name') === charName) {
          r.click();
          break;
        }
      }
    },
    openUserSystemPivot: (fortuneName) => {
      if (!isDrawerOpen) openFloatingDrawer(true);
      const wrap = shadowRoot?.querySelector?.('.nyp-wrap');
      const userCard = wrap?.querySelector?.('.nyp-user-l1');
      if (userCard && !wrap?.querySelector?.('.nyp-pane-right')?.classList.contains('is-right-open')) {
        userCard.click();
      }
      if (fortuneName && wrap) {
        const tabs = wrap.querySelectorAll('.nyp-sys-tab[data-sys-fortune]');
        for (const tab of tabs) {
          if (tab.getAttribute('data-sys-fortune') === fortuneName) {
            tab.click();
            break;
          }
        }
      }
    },
    resetPositions: () => {
      persistHudCoordPatch({
        desktopOrbPos: null,
        desktopDrawerPos: null,
        mobileOrbDock: { side: 'right', yRatio: 0.72 },
      });
      const mode = getDeviceMode();
      applyLayoutGeometry(mode, hostAdapter.getSnapshot()?.settings || {}, true);
    },
    getShadowRoot: () => shadowRoot,
    getStateForDebug: () => ({
      isDrawerOpen,
      isApiPopoverOpen,
      subModalDepth: subModalStack.length,
      deferredPassiveHudRefresh,
      deviceMode: getDeviceMode(),
      uiMem: { ...uiMem, openQyKeys: Array.from(uiMem.openQyKeys) },
    }),
    destroy: () => {
      destroyed = true;
      cancelDrawerOpenPrep();
      if (focusOutFlushTimer) {
        clearTimeout(focusOutFlushTimer);
        focusOutFlushTimer = null;
      }
      if (resizeRafId) win.cancelAnimationFrame?.(resizeRafId);
      closeSubModal({ all: true });
      closeApiPopover();
      closeLightbox();
      unmountAllL2Widgets();
      if (shadowRootGuardCleanup) {
        try { shadowRootGuardCleanup(); } catch {}
        shadowRootGuardCleanup = null;
      }
      shadowRoot?.querySelector?.('.nyp-wrap')?.__nypDestroy?.();
      if (mountResizeObserver) {
        try { mountResizeObserver.disconnect(); } catch {}
        mountResizeObserver = null;
      } else if (typeof win?.removeEventListener === 'function') {
        win.removeEventListener('resize', handleHudViewportResize);
        win.visualViewport?.removeEventListener?.('resize', handleHudViewportResize);
        win.visualViewport?.removeEventListener?.('scroll', handleHudViewportResize);
      }
      fallbackPortraitMgr?.destroy?.();
      fallbackPortraitMgr = null;
      if (floatingOrbEl) floatingOrbEl.remove();
      if (floatingDrawerEl) floatingDrawerEl.remove();
      if (floatingBackdropEl) floatingBackdropEl.remove();
      if (!embedded && hostStyleEl) hostStyleEl.remove();
    },
  };
}
