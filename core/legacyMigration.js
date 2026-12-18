/**
 * Legacy v0.20~v0.28 Coexistence Takeover, Prompt Cleanup & Smooth Settings Migration.
 * Ensures users upgrading from TavernHelper single-file scripts (UUID d5558899-mvu1-4d2e-9a77-nypdaoyuan21)
 * never suffer duplicate prompts, duplicate floating orbs, or lost HUD coordinates.
 */

const VALID_EXTRA_API_PROVIDERS = ['st-native', 'openai', 'gemini', 'vertex'];

function normalizeLegacyExtraApi(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const provider = VALID_EXTRA_API_PROVIDERS.includes(String(src.provider || '').trim())
    ? String(src.provider).trim()
    : 'st-native';
  const rawTimeout = Number(src.timeoutSec);
  const timeoutSec = Number.isFinite(rawTimeout)
    ? Math.max(15, Math.min(600, Math.round(rawTimeout)))
    : 180;
  const vxMode = String(src.vertexMode || src.vertexAuthMode || '').trim() === 'gcp' ? 'gcp' : 'express';
  return {
    enabled: Boolean(src.enabled),
    provider,
    baseUrl: typeof src.baseUrl === 'string' ? src.baseUrl.trim() : '',
    apiKey: typeof src.apiKey === 'string' ? src.apiKey.trim() : '',
    model: typeof src.model === 'string' ? src.model.trim() : '',
    autoParseOnMissing: Boolean(src.autoParseOnMissing),
    timeoutSec,
    vertexAuthMode: vxMode,
    vertexMode: vxMode,
    vertexProjectId: typeof src.vertexProjectId === 'string' ? src.vertexProjectId.trim() : '',
    vertexLocation:
      typeof src.vertexLocation === 'string' && src.vertexLocation.trim()
        ? src.vertexLocation.trim()
        : 'global',
    vertexAuthType: src.vertexAuthType === 'access-token' ? 'access-token' : 'service-account',
    vertexServiceAccountJson:
      typeof src.vertexServiceAccountJson === 'string' ? src.vertexServiceAccountJson.trim() : '',
    vertexAccessToken:
      typeof src.vertexAccessToken === 'string' ? src.vertexAccessToken.trim() : '',
  };
}

export const EXT_SETTINGS_NAMESPACE = 'daoyuan_mystic_eye';
export const EXT_PROMPT_ID = 'dyq_daoyuan_mystic_eye_v100';
export const LEGACY_SCRIPT_UUID = 'd5558899-mvu1-4d2e-9a77-nypdaoyuan21';

export const LEGACY_PROMPT_IDS = [
  'nyp_daoyuan_mystic_eye_v028',
  'nyp_daoyuan_mystic_eye_v027',
  'nyp_daoyuan_mystic_eye_v026',
  'nyp_daoyuan_mystic_eye_v025',
  'nyp_daoyuan_mystic_eye_v024',
  'nyp_daoyuan_mystic_eye_v023',
  'nyp_daoyuan_mystic_eye_v022',
  'nyp_daoyuan_mystic_eye_v021',
  'nyp_daoyuan_mystic_eye_v020',
  'nyp_daoyuan_mystic_eye_stage1',
  LEGACY_SCRIPT_UUID,
];

export const LEGACY_HUD_STORAGE_KEYS = [
  'nyp_daoyuan_hud_state_v028',
  'nyp_daoyuan_hud_state_v027',
  'nyp_daoyuan_hud_state_v026',
  'nyp_daoyuan_hud_state_v025',
  'nyp_daoyuan_hud_state_v021',
];

export const LEGACY_INSIGHT_CACHE_KEYS = [
  'nyp_daoyuan_char_insight_cache_v028',
  'nyp_daoyuan_char_insight_cache_v027',
  'nyp_daoyuan_qiyun_eff_cache_v028',
  'nyp_daoyuan_qiyun_eff_cache_v027',
];

export const SANDBOX_HUD_STORAGE_KEY = 'nyp_daoyuan_sandbox_hud_v1';

export const DEFAULT_USER_MALE_PORTRAIT_URL =
  'https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.man.png';
export const DEFAULT_USER_FEMALE_PORTRAIT_URL =
  'https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.women.png';

// /*__WORKSHOP_USER_PORTRAITS_START__*/
export const DEFAULT_USER_PORTRAITS = {
  male: "https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.man.png",
  female: "https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.women.png",
};
// /*__WORKSHOP_USER_PORTRAITS_END__*/

export function normalizeUserDefaultPortraitsSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const male = typeof src.male === 'string' && src.male.trim() ? src.male.trim() : DEFAULT_USER_PORTRAITS.male;
  const female =
    typeof src.female === 'string' && src.female.trim() ? src.female.trim() : DEFAULT_USER_PORTRAITS.female;
  return { male, female };
}

export const DEFAULT_EXTENSION_SETTINGS = {
  version: '1.4.0',
  enabled: true,
  enableDomPurifier: true,
  portraitAutoSniff: true,
  debugForceUnlock: false,
  crossRealmFortuneLink: true,
  enableDarkLivestream: true,
  disabledWidgetIds: [],
  theme: 'pine-gold',
  genderFilterMode: 'male-strict-female-bi',
  hudMaxWidthPx: 940,
  minimized: true,
  mobileOrbDock: { side: 'right', yRatio: 0.72 },
  desktopOrbPos: null,
  desktopDrawerPos: null,
  userDefaultPortraits: {
    male: DEFAULT_USER_PORTRAITS.male,
    female: DEFAULT_USER_PORTRAITS.female,
  },
  extraApi: {
    enabled: false,
    provider: 'st-native',
    baseUrl: '',
    apiKey: '',
    model: '',
    autoParseOnMissing: false,
    timeoutSec: 180,
    vertexAuthMode: 'express',
    vertexProjectId: '',
    vertexLocation: 'global',
    vertexAuthType: 'service-account',
    vertexServiceAccountJson: '',
    vertexAccessToken: '',
  },
  promptManager: null,
  migratedFromLegacy: false,
};

function normalizeMobileOrbDock(rawDock, viewportHeight = 844) {
  if (!rawDock || typeof rawDock !== 'object') return null;
  const side =
    rawDock.side === 'left' || rawDock.side === 'right'
      ? rawDock.side
      : rawDock.edge === 'left' || rawDock.edge === 'right'
        ? rawDock.edge
        : null;
  if (!side) return null;

  let yRatio = Number(rawDock.yRatio);
  if (!Number.isFinite(yRatio) && Number.isFinite(Number(rawDock.y))) {
    const safeVh = Math.max(320, Number(viewportHeight) || 844);
    yRatio = Number(rawDock.y) / safeVh;
  }
  if (!Number.isFinite(yRatio)) yRatio = 0.72;
  return {
    side,
    yRatio: Number(Math.max(0.08, Math.min(0.88, yRatio)).toFixed(4)),
  };
}

function normalizeDesktopPos(rawPos) {
  if (!rawPos || typeof rawPos !== 'object') return null;
  const left = Number.isFinite(Number(rawPos.left))
    ? Number(rawPos.left)
    : Number.isFinite(Number(rawPos.x))
      ? Number(rawPos.x)
      : NaN;
  const top = Number.isFinite(Number(rawPos.top))
    ? Number(rawPos.top)
    : Number.isFinite(Number(rawPos.y))
      ? Number(rawPos.y)
      : NaN;
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  return { left: Math.round(left), top: Math.round(top) };
}

/**
 * Sets global takeover flag and cleans up legacy TavernHelper floating DOM nodes & prompts.
 * @param {{ win?: Window & typeof globalThis, stContext?: any, tavernHelper?: any }} env
 */
export function activateNativeTakeoverAndSweepLegacy(env = {}) {
  const win = env.win || (typeof window !== 'undefined' ? window : globalThis);
  if (win) {
    win.__NYP_DAOYUAN_ST_EXT_ACTIVE__ = true;
  }

  const th = env.tavernHelper || win?.TavernHelper;
  if (th && typeof th.uninjectPrompts === 'function') {
    try {
      th.uninjectPrompts(LEGACY_PROMPT_IDS);
    } catch {
      // ignore if TavernHelper has no registered prompts yet
    }
  }

  const ctx = env.stContext || win?.SillyTavern?.getContext?.();
  if (ctx && typeof ctx.setExtensionPrompt === 'function') {
    for (const legacyId of LEGACY_PROMPT_IDS) {
      try {
        ctx.setExtensionPrompt(legacyId, '', 1, 0);
      } catch {
        // ignore
      }
    }
  }

  // Deduplicate legacy floating orb/root elements injected by older v0.20~v0.28 TavernHelper scripts
  const doc = win?.document;
  if (doc && typeof doc.querySelectorAll === 'function') {
    const legacySelectors = [
      '#nyp-daoyuan-floating-root',
      '#nyp-daoyuan-hud-host',
      '#nyp-mvu-floating-orb',
      '#nyp-mvu-floating-backdrop',
      '#nyp-mvu-floating-drawer',
      '#nyp-mvu-floating-style',
      '[data-nyp-legacy-hud="1"]',
    ];
    for (const sel of legacySelectors) {
      doc.querySelectorAll(sel).forEach((el) => {
        if (el.getAttribute?.('data-nyp-native-ext') === '1') return;
        try {
          el.remove();
        } catch {
          // ignore
        }
      });
    }
  }
}

/**
 * Ensures `extensionSettings.daoyuan_mystic_eye` is initialized and smoothly migrates
 * any saved coordinates / preferences from v0.21~v0.28 `localStorage` (`drawerOpen`, `side/yRatio`, `left/top`).
 * @param {Record<string, any>} extensionSettingsRoot
 * @param {Storage | null} [storage]
 * @returns {typeof DEFAULT_EXTENSION_SETTINGS}
 */
export function ensureAndMigrateExtensionSettings(extensionSettingsRoot, storage) {
  const root =
    extensionSettingsRoot && typeof extensionSettingsRoot === 'object'
      ? extensionSettingsRoot
      : {};
  const existing =
    root[EXT_SETTINGS_NAMESPACE] && typeof root[EXT_SETTINGS_NAMESPACE] === 'object'
      ? root[EXT_SETTINGS_NAMESPACE]
      : {};

  const merged = {
    ...DEFAULT_EXTENSION_SETTINGS,
    ...existing,
    version: '1.4.0',
  };
  merged.debugForceUnlock = Boolean(merged.debugForceUnlock);
  merged.crossRealmFortuneLink = merged.crossRealmFortuneLink !== false;
  merged.enableDarkLivestream = merged.enableDarkLivestream !== false;
  merged.disabledWidgetIds = Array.isArray(merged.disabledWidgetIds)
    ? Array.from(new Set(merged.disabledWidgetIds.map((x) => String(x || '').trim()).filter(Boolean)))
    : [];

  // Normalize any legacy v1.0.0 {edge, y} or {x, y} already saved in extensionSettings
  const normExistingDock = normalizeMobileOrbDock(merged.mobileOrbDock);
  merged.mobileOrbDock = normExistingDock || { side: 'right', yRatio: 0.72 };
  merged.desktopOrbPos = normalizeDesktopPos(merged.desktopOrbPos);
  merged.desktopDrawerPos = normalizeDesktopPos(merged.desktopDrawerPos);
  merged.userDefaultPortraits = normalizeUserDefaultPortraitsSettings(
    existing.userDefaultPortraits || merged.userDefaultPortraits
  );
  merged.extraApi = normalizeLegacyExtraApi(existing.extraApi || merged.extraApi);

  const localStore =
    storage !== undefined
      ? storage
      : typeof localStorage !== 'undefined'
        ? localStorage
        : null;

  if (!merged.migratedFromLegacy && localStore) {
    for (const key of LEGACY_HUD_STORAGE_KEYS) {
      try {
        const raw = localStore.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') continue;

        const migratedDock = normalizeMobileOrbDock(parsed.mobileOrbDock);
        if (migratedDock) {
          merged.mobileOrbDock = migratedDock;
        }
        const migratedOrb = normalizeDesktopPos(parsed.desktopOrbPos);
        if (migratedOrb) {
          merged.desktopOrbPos = migratedOrb;
        }
        const migratedDrawer = normalizeDesktopPos(parsed.desktopDrawerPos);
        if (migratedDrawer) {
          merged.desktopDrawerPos = migratedDrawer;
        }

        // v0.28 stores `drawerOpen` (boolean); older drafts may store `minimized`
        if (existing.minimized === undefined) {
          if (typeof parsed.drawerOpen === 'boolean') {
            merged.minimized = !parsed.drawerOpen;
          } else if (typeof parsed.minimized === 'boolean') {
            merged.minimized = parsed.minimized;
          }
        }

        if (
          typeof parsed.theme === 'string' &&
          ['pine-gold', 'obsidian-gold', 'jade-celestial', 'crimson-lotus'].includes(parsed.theme) &&
          !existing.theme
        ) {
          merged.theme = parsed.theme;
        }
        merged.migratedFromLegacy = true;
        break;
      } catch {
        // ignore malformed legacy JSON
      }
    }
  }

  root[EXT_SETTINGS_NAMESPACE] = merged;
  return merged;
}

