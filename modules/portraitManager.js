/**
 * Five-Layer Portrait Engine for 《道渊 5.5》 SillyTavern Native Extension (v1.1.0, Full Real-Device Bridge).
 *
 * Layer 1: User Custom Portraits in IndexedDB (`nyp_daoyuan_custom_portraits_db` -> `portraits`)
 *          - Single upload, URL binding, reset, batch pack JSON & multi-file import/export
 *          - Lossless `.webp` passthrough (MIME / extension / RIFF..WEBP magic bytes -> ZERO Canvas re-encoding!)
 * Layer 2: 187 Canonical Character Registry (`DAOYUAN_CANONICAL_CHAR_REGISTRY`, incl. `玖柒` 135, `韩立` 139, `祈` 316)
 *          + `normalizePortraitAssetKey` (strips `idb:daoyuan-portrait:` / `char_` prefixes)
 *          + `pickBestVariantPortrait` (Schema v2 `data.entities` + StatusBar `catalog.characters[name][theme]` + user theme prefs)
 * Layer 3: Real 《道渊 5.5》 StatusBar IndexedDB & Official Catalog Bridge:
 *          - `IndexedDB("daoyuan_statusbar_portraits")` -> `catalogs` -> `last-successful-v1`
 *          - `IndexedDB("daoyuan_statusbar_custom_portraits")` -> `portraits`
 *          - `IndexedDB("daoyuan_status_assets")` -> `portrait_images` (zero-decode + 60-slot LRU)
 *          - Dynamic `indexedDB.databases()` discovery for Daoyuan/portrait DBs
 *          - `localStorage`: `daoyuan_portraits_cache`, `daoyuan_custom_portraits`, `daoyuan_images_cache_v2`,
 *            `daoyuan_portrait_preferences_v2`, `daoyuan_portrait_theme(_index)` / `daoyuan_portrait_set_index`
 *          - Real official mirrors (`YttriumCarbide/Daoyuan@main/images.json`: testingcf.jsdelivr / cdn.jsdelivr / raw.githubusercontent)
 * Layer 4: Cross-iframe & ShadowRoot StatusBar Memory Pools + Triple Anti-Misbinding DOM Sniffer
 *          - Probes `win`, `win.parent`, `#chat iframe`, `#tavern_helper iframe`, `#daoyuan-floating-mvu-root iframe`
 *          - Supports dual-shape `portraitPools` (`[char][theme]` AND `[theme][char]`)
 *          - Sniffs `img[src]`, `data-src`, CSS `background-image` across `#chat`, same-origin iframes & open `shadowRoot`
 *          - Triple Anti-Misbinding Gate: blocks `.mes .avatar` & world cover, aborts multi-character (`>= 2`) ancestor containers,
 *            and runs `detectConflictingCharacterInAsset` + dirty-cache self-eviction (`cleanDirtyPortraitCaches`)
 * Layer 5: Dead-Link Self-Healer (`evictDeadLocalBlobAndHeal`) + Built-In Ink-Seal SVG Crest Fallback
 */

import { isCrossOriginSecurityError, probeSafeParentWindow } from '../core/stHostAdapter.js';

export const CUSTOM_PORTRAIT_DB_NAME = 'nyp_daoyuan_custom_portraits_db';
export const CUSTOM_PORTRAIT_STORE = 'portraits';
export const DAOYUAN_IMAGES_CACHE_KEY = 'daoyuan_images_cache_v2';
export const DAOYUAN_PORTRAIT_PREFS_KEY = 'daoyuan_portrait_preferences_v2';
export const DAOYUAN_STATUS_ASSETS_DB = 'daoyuan_status_assets';
export const DAOYUAN_STATUS_ASSETS_STORE = 'portrait_images';

// Real 《道渊 5.5》 StatusBar IndexedDB & localStorage storage keys
export const DAOYUAN_STATUSBAR_PORTRAITS_DB = 'daoyuan_statusbar_portraits';
export const DAOYUAN_STATUSBAR_CATALOGS_STORE = 'catalogs';
export const DAOYUAN_STATUSBAR_CATALOG_KEY = 'last-successful-v1';
export const DAOYUAN_STATUSBAR_CUSTOM_DB = 'daoyuan_statusbar_custom_portraits';
export const DAOYUAN_PORTRAITS_CACHE_KEY = 'daoyuan_portraits_cache';
export const DAOYUAN_CUSTOM_PORTRAITS_KEY = 'daoyuan_custom_portraits';
export const DAOYUAN_PORTRAIT_THEME_KEY = 'daoyuan_portrait_theme';
export const DAOYUAN_PORTRAIT_THEME_INDEX_KEY = 'daoyuan_portrait_theme_index';
export const DAOYUAN_PORTRAIT_SET_INDEX_KEY = 'daoyuan_portrait_set_index';
export const DAOYUAN_STATUSBAR_SETTINGS_KEY = 'daoyuan_statusbar_settings';

export const OFFICIAL_IMAGES_URLS = [
  'https://testingcf.jsdelivr.net/gh/YttriumCarbide/Daoyuan@main/images.json',
  'https://cdn.jsdelivr.net/gh/YttriumCarbide/Daoyuan@main/images.json',
  'https://raw.githubusercontent.com/YttriumCarbide/Daoyuan/main/images.json',
];

export const DEFAULT_USER_MALE_PORTRAIT_URL =
  'https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.man.png';
export const DEFAULT_USER_FEMALE_PORTRAIT_URL =
  'https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.women.png';

export const DEFAULT_USER_MALE_PORTRAIT_MIRRORS = [
  'https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.man.png',
  'https://testingcf.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.man.png',
  'https://raw.githubusercontent.com/Huamuy/daoyuan-mystic-eye/user.img/user.man.png',
];

export const DEFAULT_USER_FEMALE_PORTRAIT_MIRRORS = [
  'https://cdn.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.women.png',
  'https://testingcf.jsdelivr.net/gh/Huamuy/daoyuan-mystic-eye@user.img/user.women.png',
  'https://raw.githubusercontent.com/Huamuy/daoyuan-mystic-eye/user.img/user.women.png',
];

const ST_DEFAULT_PLACEHOLDER_AVATAR_RE =
  /(?:\/img\/ai4|user-default|default[-_]avatar|unknown[-_]avatar|anonymous|placeholder|silhouette|unsplash\.com|picsum\.photos|via\.placeholder\.com)/i;
const USER_PORTRAIT_NON_IMAGE_EXT_RE =
  /\.(?:js|mjs|cjs|css|html?|json|xml|txt|md|pdf|zip|rar|7z|mp3|mp4|wav|ogg|woff2?|ttf|eot)(?:[?#]|$)/i;
const USER_PORTRAIT_TRUSTED_CDN_RE =
  /(?:cdn\.jsdelivr\.net|testingcf\.jsdelivr\.net|gcore\.jsdelivr\.net|raw\.githubusercontent\.com)/i;

export function isFemaleHeroGender(heroGender) {
  const g = String(heroGender || '').trim();
  return /女|坤|雌|female/i.test(g) && !/男/.test(g);
}

export function isStDefaultPlaceholderAvatar(url) {
  const s = String(url || '').trim();
  if (!s) return true;
  return ST_DEFAULT_PLACEHOLDER_AVATAR_RE.test(s);
}

export function isAllowedUserPortraitUrl(url) {
  const s = String(url || '').trim();
  if (!s || isPlaceholderPortraitSrc(s) || isStDefaultPlaceholderAvatar(s)) return false;
  if (/^(?:embedd?ed|javascript|vbscript):/i.test(s)) return false;
  if (/^data:image\//i.test(s) || /^blob:/i.test(s)) return true;
  if (/^https?:\/\//i.test(s)) {
    if (USER_PORTRAIT_NON_IMAGE_EXT_RE.test(s)) return false;
    try {
      const parsed = new URL(s);
      if (!parsed.hostname || !parsed.pathname || parsed.pathname === '/') return false;
      if (USER_PORTRAIT_TRUSTED_CDN_RE.test(parsed.hostname)) return true;
      return true;
    } catch {
      return false;
    }
  }
  if (/^(?:\/|\.\.?\/)/.test(s)) {
    return !USER_PORTRAIT_NON_IMAGE_EXT_RE.test(s);
  }
  return false;
}

export function normalizeUserDefaultPortraitsConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const maleRaw = typeof src.male === 'string' ? src.male.trim() : '';
  const femaleRaw = typeof src.female === 'string' ? src.female.trim() : '';
  return {
    male: maleRaw && isAllowedUserPortraitUrl(maleRaw) ? maleRaw : DEFAULT_USER_MALE_PORTRAIT_URL,
    female: femaleRaw && isAllowedUserPortraitUrl(femaleRaw) ? femaleRaw : DEFAULT_USER_FEMALE_PORTRAIT_URL,
  };
}

export function buildUserPortraitCandidateChain(heroGender, customConfig = null) {
  const isFemale = isFemaleHeroGender(heroGender);
  const mirrors = isFemale ? DEFAULT_USER_FEMALE_PORTRAIT_MIRRORS : DEFAULT_USER_MALE_PORTRAIT_MIRRORS;
  const builtInPrimary = isFemale ? DEFAULT_USER_FEMALE_PORTRAIT_URL : DEFAULT_USER_MALE_PORTRAIT_URL;
  const normalized = normalizeUserDefaultPortraitsConfig(customConfig);
  const configuredPrimary = isFemale ? normalized.female : normalized.male;
  const isCustomPrimary = Boolean(
    configuredPrimary && configuredPrimary !== builtInPrimary && isAllowedUserPortraitUrl(configuredPrimary)
  );
  const out = [];
  const pushUnique = (u) => {
    const clean = String(u || '').trim();
    if (clean && !out.includes(clean)) out.push(clean);
  };
  if (isCustomPrimary) pushUnique(configuredPrimary);
  for (const m of mirrors) pushUnique(m);
  return {
    isFemale,
    isCustomPrimary,
    configuredPrimary: isCustomPrimary ? configuredPrimary : builtInPrimary,
    candidates: out,
  };
}

export const DAOYUAN_CANONICAL_CHAR_REGISTRY = [
  { id: '2', name: '林若悠' }, { id: '3', name: '宫银叶' }, { id: '6', name: '慕欣心' },
  { id: '11', name: '青衣' }, { id: '37', name: '幽悦' }, { id: '38', name: '凌月' },
  { id: '39', name: '阴罗' }, { id: '40', name: '晚絮' }, { id: '41', name: '瑶汐' },
  { id: '42', name: '林雪' }, { id: '43', name: '白薇' }, { id: '44', name: '苏清雪' },
  { id: '45', name: '玄虚' }, { id: '46', name: '陆雪琪' }, { id: '47', name: '紫薇' },
  { id: '48', name: '曦和' }, { id: '49', name: '绯月' }, { id: '50', name: '天妤' },
  { id: '51', name: '叶清' }, { id: '52', name: '龙傲飞' }, { id: '53', name: '苏沐雪' },
  { id: '54', name: '叶冰' }, { id: '55', name: '炎帝' }, { id: '56', name: '秦心' },
  { id: '57', name: '红绡' }, { id: '58', name: '苏琉璃' }, { id: '59', name: '秦无夜' },
  { id: '60', name: '云舒窈' }, { id: '61', name: '大衍' }, { id: '62', name: '烈阳' },
  { id: '63', name: '构军' }, { id: '64', name: '林欣' }, { id: '65', name: '慧空' },
  { id: '66', name: '般若' }, { id: '68', name: '韩月灵' }, { id: '69', name: '林妙音' },
  { id: '70', name: '广慧' }, { id: '71', name: '幽梦' }, { id: '72', name: '噬魂' },
  { id: '80', name: '冰凤' }, { id: '81', name: '姬紫月' }, { id: '82', name: '苏媚' },
  { id: '83', name: '萧婉儿' }, { id: '84', name: '姬昊天' }, { id: '85', name: '李牧' },
  { id: '86', name: '萧衍' }, { id: '88', name: '青练' }, { id: '94', name: '敖凌霜' },
  { id: '95', name: '袁琪' }, { id: '96', name: '孔灵月' }, { id: '97', name: '蛛心儿' },
  { id: '106', name: '苏千媚' }, { id: '113', name: '江楚楚' }, { id: '116', name: '苏灿灿' },
  { id: '117', name: '苏辰' }, { id: '118', name: '慕清弦' }, { id: '119', name: '温月清' },
  { id: '120', name: '温小暖' }, { id: '135', name: '玖柒' }, { id: '139', name: '韩立' },
  { id: '140', name: '南宫婉' }, { id: '141', name: '银月' }, { id: '149', name: '石昊' },
  { id: '150', name: '白小纯' }, { id: '151', name: '侯小妹' }, { id: '152', name: '古月方源' },
  { id: '153', name: '宋文' }, { id: '154', name: '商心慈' }, { id: '166', name: '嫣雨烟' },
  { id: '167', name: '唐弎' }, { id: '168', name: '银黎' }, { id: '169', name: '红蝶' },
  { id: '170', name: '王林' }, { id: '171', name: '楚星绾' }, { id: '173', name: '灵玥' },
  { id: '174', name: '上官玥' }, { id: '187', name: '秦浅月' }, { id: '190', name: '许千寻' },
  { id: '191', name: '玄清' }, { id: '192', name: '柳依依' }, { id: '193', name: '顾长枫' },
  { id: '194', name: '萧玉寒' }, { id: '195', name: '苏清禾' }, { id: '196', name: '云糯糯' },
  { id: '197', name: '苏绾影' }, { id: '198', name: 'LB阮阮' }, { id: '199', name: '叶倾心' },
  { id: '200', name: '汐怡' }, { id: '201', name: '桃夭夭' }, { id: '202', name: '顾幽梵' },
  { id: '203', name: '苏珞刹' }, { id: '204', name: '霖仙怡' }, { id: '205', name: '冥霜儿' },
  { id: '206', name: '楚玉璃' }, { id: '207', name: '白玖璃' }, { id: '208', name: '青木璇' },
  { id: '209', name: '璃杏' }, { id: '210', name: '杜月菲' }, { id: '211', name: '慕容无尘' },
  { id: '212', name: '慕容初袖' }, { id: '213', name: '慕容落羽' }, { id: '214', name: '萌梦' },
  { id: '215', name: '钰仙儿' }, { id: '216', name: '青渝' }, { id: '217', name: '齐天麟' },
  { id: '218', name: '风梧音' }, { id: '219', name: '秦汐雅' }, { id: '220', name: '凌天辰' },
  { id: '221', name: '凌紫嫣' }, { id: '222', name: '叶婷' }, { id: '224', name: '舞弦琴' },
  { id: '232', name: '星宿' }, { id: '233', name: '红莲' }, { id: '235', name: '南可熙' },
  { id: '236', name: '凤灵儿' }, { id: '237', name: '公孙清' }, { id: '241', name: '魏喑' },
  { id: '251', name: '乔梦玉' }, { id: '252', name: '元容' }, { id: '253', name: '玄璃' },
  { id: '254', name: '阳宇' }, { id: '255', name: '林寒绾' }, { id: '256', name: '朱离' },
  { id: '257', name: '侯景' }, { id: '258', name: '长孙镜华' }, { id: '259', name: '柳青螭' },
  { id: '260', name: '希夷' }, { id: '261', name: '辟易川' }, { id: '262', name: '欧阳灵' },
  { id: '263', name: '黑姬结灯' }, { id: '264', name: '李未晞' }, { id: '265', name: '阴丽华' },
  { id: '266', name: '九歌' }, { id: '267', name: '晏青' }, { id: '268', name: '小D' },
  { id: '269', name: '白祈昼' }, { id: '271', name: '璃宫花火' }, { id: '272', name: '紫澪' },
  { id: '276', name: '金玉满' }, { id: '277', name: '小翠' }, { id: '278', name: '万金柝' },
  { id: '279', name: '万璇玑' }, { id: '280', name: '叶焚渊' }, { id: '281', name: '小显示' },
  { id: '282', name: '海伊' }, { id: '283', name: '柳舞蝶' }, { id: '284', name: '白疏影' },
  { id: '287', name: '李溯' }, { id: '288', name: '百铃' }, { id: '289', name: '樊月汐' },
  { id: '290', name: '卡斯蒂利亚·哈布斯堡' }, { id: '291', name: '君姝' }, { id: '292', name: '代安池' },
  { id: '293', name: '桃幽' }, { id: '294', name: '颜小落' }, { id: '295', name: '桃夭诺' },
  { id: '296', name: '苏慕渊' }, { id: '297', name: '姬觅弥' }, { id: '298', name: '燕重微' },
  { id: '299', name: '林素铃' }, { id: '300', name: '李铭' }, { id: '301', name: '苏清漪' },
  { id: '303', name: '姜梦' }, { id: '304', name: '云初未来' }, { id: '305', name: '白倾颜' },
  { id: '306', name: '顾清清' }, { id: '307', name: '萝敏' }, { id: '308', name: '檀虹羽' },
  { id: '309', name: '尹熙雯' }, { id: '310', name: '岚清影' }, { id: '311', name: '岚德' },
  { id: '312', name: '艾瑟莉雅' }, { id: '313', name: '谭茜' }, { id: '314', name: '残无心' },
  { id: '315', name: '毋忘' }, { id: '316', name: '祈' }, { id: '317', name: '龙清宛' },
  { id: '318', name: '苏半夏' }, { id: '319', name: '洛挽心' }, { id: '320', name: '叶云娇' },
  { id: '321', name: '夜魅魇' }, { id: '322', name: '古娜扎' }, { id: '323', name: '苏灵素' },
  { id: '324', name: '白玖' }, { id: '325', name: '白噗噜' }, { id: '326', name: '天铭虚' },
  { id: '327', name: '文十七' },
];

const CANONICAL_ID_BY_NAME = new Map();
const CANONICAL_NAME_BY_ID = new Map();
for (const entry of DAOYUAN_CANONICAL_CHAR_REGISTRY) {
  CANONICAL_ID_BY_NAME.set(entry.name, entry.id);
  CANONICAL_NAME_BY_ID.set(String(entry.id), entry.name);
}

const CANONICAL_NAMES_LONGEST_FIRST = DAOYUAN_CANONICAL_CHAR_REGISTRY
  .map((e) => e.name)
  .filter((n) => n.length >= 2)
  .sort((a, b) => b.length - a.length);

const HERO_ALIAS_KEYS = ['主角', '__user__', 'user', 'User', '玩家', '道友'];
const MAX_LRU_HYDRATED = 60;
const MAX_NON_WEBP_DIM = 960;

const KNOWN_THEME_KEYS_RE =
  /^(?:default|normal|base|idle|classic|xianxia|modern|swimsuit|wedding|battle|daolv|nsfw|alt|special|skin\d*|theme\d*|默认|常服|经典|仙侠|古风|现代|泳装|婚纱|道侣|战斗|立绘|正装|日常|睡衣|私服|节日|新春|清凉|福利|涩图|双修)$/i;

const NON_CHAR_METADATA_KEYS = new Set([
  'schemaVersion',
  'cacheSchemaVersion',
  'version',
  'updatedAt',
  'savedAt',
  'timestamp',
  'meta',
  'sectMaps',
  'sects',
  'drawers',
  'backgrounds',
  'banners',
  'ui',
  'icons',
  'type',
  'entities',
  'characters',
  'images',
  'data',
  'catalog',
]);

/**
 * Checks whether a Blob, File, URL, data URI, or magic byte buffer represents a WebP image.
 * Used to enforce 100% lossless `.webp` passthrough (preserving alpha & animated WebP frames without Canvas).
 */
export function isWebpSource(fileOrBlob, nameOrUrl = '', headerBytes = null) {
  if (typeof fileOrBlob === 'string') {
    const str = fileOrBlob.trim();
    if (/^data:image\/webp(?:;|,)/i.test(str) || /\.webp(?:[?#].*)?$/i.test(str)) {
      return true;
    }
  }
  if (fileOrBlob && typeof fileOrBlob.type === 'string' && /image\/webp/i.test(fileOrBlob.type)) {
    return true;
  }
  const s = String(nameOrUrl || (fileOrBlob && typeof fileOrBlob.name === 'string' ? fileOrBlob.name : '') || '').trim();
  if (/^data:image\/webp(?:;|,)/i.test(s) || /\.webp(?:[?#].*)?$/i.test(s)) {
    return true;
  }
  if (headerBytes && headerBytes.length >= 12) {
    // RIFF .... WEBP
    if (
      headerBytes[0] === 0x52 && headerBytes[1] === 0x49 && headerBytes[2] === 0x46 && headerBytes[3] === 0x46 &&
      headerBytes[8] === 0x57 && headerBytes[9] === 0x45 && headerBytes[10] === 0x42 && headerBytes[11] === 0x50
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Inspects first 12 bytes of a Blob/File/Uint8Array asynchronously to catch renamed/MIME-less WebP files.
 */
export async function detectWebpMagic(blob) {
  if (!blob) return false;
  if (blob instanceof Uint8Array) {
    return isWebpSource(null, '', blob);
  }
  if (isWebpSource(blob, blob.name || '')) return true;
  try {
    const slice = blob.slice(0, 12);
    const buf = typeof slice.arrayBuffer === 'function'
      ? await slice.arrayBuffer()
      : await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(fr.result);
          fr.onerror = () => reject(fr.error);
          fr.readAsArrayBuffer(slice);
        });
    return isWebpSource(blob, blob.name || '', new Uint8Array(buf));
  } catch {
    return false;
  }
}

export function normalizePortraitAssetKey(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (HERO_ALIAS_KEYS.includes(s)) return '__user__';

  // Strip IDB / StatusBar key prefixes (`idb:daoyuan-portrait:135`, `daoyuan-portrait:139`, `char_135`, etc.)
  const withoutStoragePrefix = s
    .replace(/^idb:daoyuan[-_]portrait:/i, '')
    .replace(/^daoyuan[-_]portrait:/i, '')
    .replace(/^(?:char|portrait|avatar|npc)[-_:/]/i, '')
    .trim();

  // Strip common honorifics / parenthetical tags / extensions / theme suffixes
  const stripped = withoutStoragePrefix
    .replace(/\.(?:webp|png|jpe?g|gif|avif|bmp|svg)(?:[?#].*)?$/i, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/^(?:道侣|人物|灵宠|仙子|前辈|师姐|师妹|师尊|宗主|长老|器灵)[:：_\-\s]+/, '')
    .replace(/[_\-\s]+(?:normal|default|base|idle|happy|shy|blush|battle|daolv|nsfw|alt|xianxia|modern|swimsuit|v\d+|\d+)$/i, '')
    .trim();

  if (!stripped) return withoutStoragePrefix || s;
  if (HERO_ALIAS_KEYS.includes(stripped)) return '__user__';
  if (CANONICAL_NAME_BY_ID.has(stripped)) {
    return CANONICAL_NAME_BY_ID.get(stripped);
  }
  const numPrefix = stripped.match(/^(\d{1,4})(?:[_\-\s]|$)/);
  if (numPrefix && CANONICAL_NAME_BY_ID.has(numPrefix[1])) {
    return CANONICAL_NAME_BY_ID.get(numPrefix[1]);
  }
  if (CANONICAL_ID_BY_NAME.has(stripped)) {
    return stripped;
  }
  // Exact substring match for canonical names (>= 2 chars, longest-first to avoid partial clashes)
  for (const cName of CANONICAL_NAMES_LONGEST_FIRST) {
    if (stripped.includes(cName)) {
      return cName;
    }
  }
  return stripped;
}

const GENERIC_BANNER_OR_COVER_RE =
  /(?:道渊(?:5\.5(?:\.\d+)?)?|状态栏|封面|横幅|标题图|背景图|logo|banner|cover|header_bg|title_bg|status_bg|watermark|bg_banner|sect_map|宗门地图)/i;

const MANUAL_CUSTOM_SOURCE_TYPES = new Set([
  'custom',
  'custom-file',
  'custom-webp-lossless',
  'pack-file',
  'pack-webp-lossless',
  'pack-json',
]);

/**
 * Returns true when `url` is an opaque raster Base64 DataURL (never an SVG or remote URL path).
 * Multi-megabyte Base64 payloads randomly contain short English tokens like `logo`/`cover`,
 * so they MUST bypass filename/banner regex matching!
 */
export function isOpaqueRasterDataUrl(url) {
  const u = String(url || '').trim();
  if (!u || /^data:image\/svg\+xml/i.test(u)) return false;
  return /^data:image\/(?!svg\+xml)/i.test(u) || /^data:[^,]*;base64,/i.test(u);
}

/**
 * Checks whether a portrait URL or label looks like a generic world-card cover, status-bar banner,
 * sect map, or decorative background rather than an individual character portrait.
 */
export function isGenericBannerOrCoverPortrait(url, nameHint = '') {
  const u = String(url || '').trim();
  const hint = String(nameHint || '').trim();
  if (!u) return true;
  if (isOpaqueRasterDataUrl(u)) return false;
  let decodedUrl = u;
  try {
    decodedUrl = decodeURIComponent(u);
  } catch {
    decodedUrl = u;
  }
  if (/\/characters\/[^/]*道渊/i.test(decodedUrl)) return true;
  if (/(?:^|\/|\\)道渊(?:5\.5)?(?:\.\d+)?\.(?:png|webp|jpe?g|gif|avif)/i.test(decodedUrl)) return true;
  if (/\/sect(?:s|maps?)?\//i.test(decodedUrl)) return true;
  if (GENERIC_BANNER_OR_COVER_RE.test(decodedUrl) && !CANONICAL_ID_BY_NAME.has(normalizePortraitAssetKey(hint))) {
    return true;
  }
  if (hint && GENERIC_BANNER_OR_COVER_RE.test(hint) && !CANONICAL_ID_BY_NAME.has(normalizePortraitAssetKey(hint))) {
    return true;
  }
  return false;
}

/**
 * Triple Anti-Misbinding Gate helper:
 * Inspects a portrait URL, filename, or inline SVG text against `targetCharName` and the full known character
 * roster (`187` canonical + live `stat_data` names) to catch cross-character misbindings
 * (e.g., `柳如烟` bound to `白霜.webp` or `陆雪琪` bound to `/characters/道渊5.5.png`).
 *
 * @param {string} urlOrData
 * @param {string} targetCharName
 * @param {Iterable<string>} [extraKnownNames]
 * @returns {{ conflict: boolean, reason: string, conflictingName?: string }}
 */
export function detectConflictingCharacterInAsset(urlOrData, targetCharName, extraKnownNames = []) {
  const u = String(urlOrData || '').trim();
  if (!u) return { conflict: true, reason: 'empty-url' };
  if (isOpaqueRasterDataUrl(u)) {
    return { conflict: false, reason: 'ok' };
  }

  const targetRaw = String(targetCharName || '').trim();
  const targetNorm = normalizePortraitAssetKey(targetRaw);
  const isUser = targetNorm === '__user__' || HERO_ALIAS_KEYS.includes(targetRaw);

  if (isGenericBannerOrCoverPortrait(u, targetRaw)) {
    return { conflict: true, reason: 'world-card-cover' };
  }

  let inspectText = '';
  if (/^data:image\/svg\+xml/i.test(u)) {
    try {
      inspectText = decodeURIComponent(u);
    } catch {
      inspectText = u;
    }
  } else {
    try {
      inspectText = decodeURIComponent(u);
    } catch {
      inspectText = u;
    }
  }

  // Extract last 2 URL path segments (e.g., `/白霜/default_01.webp` or `/135/01.webp`)
  const cleanNoQuery = inspectText.split(/[?#]/)[0];
  const segments = cleanNoQuery.split(/[\\/]+/).filter(Boolean);
  const tailText = /^data:image\/svg\+xml/i.test(u)
    ? inspectText
    : segments.slice(-2).join('/');

  if (!tailText) return { conflict: false, reason: 'ok' };

  // Build deduplicated known character roster (>= 2 chars, longest-first)
  const nameSet = new Set(CANONICAL_NAMES_LONGEST_FIRST);
  if (extraKnownNames) {
    for (const n of extraKnownNames) {
      const clean = String(n || '').trim();
      if (clean.length >= 2 && !HERO_ALIAS_KEYS.includes(clean)) nameSet.add(clean);
    }
  }
  const sortedNames = Array.from(nameSet).sort((a, b) => b.length - a.length);

  // If the asset path/SVG explicitly contains the target character's own name or ID, it's valid
  const targetId = CANONICAL_ID_BY_NAME.get(targetNorm) || '';
  if (!isUser) {
    if (targetNorm && targetNorm.length >= 2 && tailText.includes(targetNorm)) {
      return { conflict: false, reason: 'ok' };
    }
    if (targetRaw && targetRaw.length >= 2 && tailText.includes(targetRaw)) {
      return { conflict: false, reason: 'ok' };
    }
    if (targetId) {
      const idRe = new RegExp(`(?:^|[/_\\-\\s])${targetId}(?:[/_\\-.\\s]|$)`);
      if (idRe.test(tailText)) return { conflict: false, reason: 'ok' };
    }
  }

  // Check if path/filename/SVG explicitly names a DIFFERENT known character
  for (const otherName of sortedNames) {
    if (otherName === targetNorm || otherName === targetRaw) continue;
    if (targetNorm && (targetNorm.includes(otherName) || otherName.includes(targetNorm))) continue;
    if (tailText.includes(otherName)) {
      return { conflict: true, reason: 'cross-character-name', conflictingName: otherName };
    }
  }

  // Check if filename/folder explicitly uses a DIFFERENT canonical numeric ID (e.g. `char_135.webp` or `/135/01.webp`)
  const idMatch = tailText.match(/(?:^|\/)(?:char_|portrait_)?(\d{2,4})(?:\/|[_\-.])/i);
  if (idMatch && CANONICAL_NAME_BY_ID.has(idMatch[1])) {
    const ownerName = CANONICAL_NAME_BY_ID.get(idMatch[1]);
    if (ownerName && ownerName !== targetNorm && ownerName !== targetRaw && !isUser) {
      return { conflict: true, reason: 'cross-character-id', conflictingName: ownerName };
    }
  }

  return { conflict: false, reason: 'ok' };
}

export function isPlaceholderPortraitSrc(url) {
  const s = String(url || '').trim();
  if (!s) return true;
  if (/^(?:none|null|undefined|about:blank)$/i.test(s)) return true;
  if (/^data:image\/svg\+xml/i.test(s) && s.includes('nyp-crest-svg')) return true;
  return false;
}

export function isValidPortraitSrc(url) {
  const s = String(url || '').trim();
  if (!s || isPlaceholderPortraitSrc(s)) return false;
  return /^(?:https?:\/\/|data:image\/|blob:|\/|\.\.?\/)/i.test(s);
}

function extractCrestSealChar(rawName, fallbackChar = '灵') {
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

/**
 * Generates an inline lossless 1:1 SVG Xianxia ink-seal portrait fallback (never breaks, zero network requests).
 * Uses symmetric 240x240 geometry with central baseline so the seal glyph stays dead-center in circular avatars.
 */
export function buildXianxiaCrestSvgDataUri(label, opts = {}) {
  const isUser = Boolean(opts.isUser);
  const isDaolv = Boolean(opts.isDaolv);
  const safeLabel = extractCrestSealChar(label, isUser ? '道' : '灵');
  const bg1 = isUser ? '#172d29' : isDaolv ? '#241b2a' : '#132421';
  const bg2 = isUser ? '#0b1715' : isDaolv ? '#130e18' : '#0b1614';
  const ring = isDaolv ? '#E88378' : '#E2C285';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-nyp-crest="nyp-crest-svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#g)"/>
    <circle cx="120" cy="120" r="84" fill="rgba(226,194,133,0.06)" stroke="${ring}" stroke-opacity="0.45" stroke-width="2"/>
    <circle cx="120" cy="120" r="70" fill="none" stroke="${ring}" stroke-opacity="0.24" stroke-width="1.2" stroke-dasharray="5 5"/>
    <text x="120" y="122" text-anchor="middle" dominant-baseline="central" fill="${ring}" font-size="94" font-family="Noto Serif SC, Songti SC, STKaiti, serif" font-weight="700">${safeLabel.replace(/[<>&"']/g, '')}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * Extracts a flat list of `{ url, theme, tag, label }` items from any Daoyuan portrait variant structure:
 *  - plain string URL
 *  - array of strings / `{ url, src, theme, tags, tag, comment, label }`
 *  - Schema v2 entity `{ type: 'character', images: [{ url, theme, tags }] }`
 *  - StatusBar catalog record `{ default: [{ url, theme }], xianxia: [...] }`
 *  - Internal normalized record `{ __nypThemes: { [theme]: [...] }, items: [...] }`
 */
export function extractPortraitVariants(variants) {
  const out = [];
  const seenUrls = new Set();

  const pushItem = (url, theme = '', tag = '', label = '') => {
    const cleanUrl = String(url || '').trim();
    if (!isValidPortraitSrc(cleanUrl) || seenUrls.has(cleanUrl)) return;
    seenUrls.add(cleanUrl);
    out.push({
      url: cleanUrl,
      theme: String(theme || '').trim(),
      tag: String(tag || '').trim(),
      label: String(label || '').trim(),
    });
  };

  const walk = (node, themeHint = '') => {
    if (!node) return;
    if (typeof node === 'string') {
      pushItem(node, themeHint, themeHint, '');
      return;
    }
    if (Array.isArray(node)) {
      for (const el of node) walk(el, themeHint);
      return;
    }
    if (typeof node === 'object') {
      if (node.type === 'sect' || node.type === 'map' || node.type === 'banner') return;
      if (typeof node.url === 'string' || typeof node.src === 'string' || typeof node.dataUrl === 'string') {
        const t = node.theme || themeHint || '';
        const tagsStr = Array.isArray(node.tags) ? node.tags.join(' ') : String(node.tags || node.tag || '');
        pushItem(node.url || node.src || node.dataUrl, t, `${t} ${tagsStr}`.trim(), node.comment || node.label || '');
        return;
      }
      if (node.__nypThemes && typeof node.__nypThemes === 'object') {
        for (const [tKey, arr] of Object.entries(node.__nypThemes)) {
          walk(arr, tKey);
        }
        return;
      }
      if (Array.isArray(node.images)) {
        walk(node.images, node.theme || themeHint);
        return;
      }
      for (const [k, v] of Object.entries(node)) {
        if (NON_CHAR_METADATA_KEYS.has(k) || k.startsWith('$')) continue;
        walk(v, k);
      }
    }
  };

  walk(variants, '');
  return out;
}

/**
 * Picks the best matching portrait URL from any variant list/object based on:
 *  1) User's saved StatusBar theme / set index preferences (`userPrefs`)
 *  2) Character state / daolv / battle context (`charMeta`)
 *  3) Default/first valid portrait URL
 */
export function pickBestVariantPortrait(variants, charMeta = {}, userPrefs = {}) {
  if (!variants) return '';
  if (typeof variants === 'string') return isValidPortraitSrc(variants) ? variants : '';

  const items = extractPortraitVariants(variants);
  if (items.length === 0) return '';
  if (items.length === 1) return items[0].url;

  const charName = String(charMeta?.name || '').trim();
  const normName = normalizePortraitAssetKey(charName);

  // 1. Honor explicit user-saved StatusBar theme / index preferences
  const preferredTheme = String(
    userPrefs?.themeByChar?.[charName] ||
    userPrefs?.themeByChar?.[normName] ||
    userPrefs?.activeTheme ||
    ''
  ).trim();
  const preferredIdxRaw =
    userPrefs?.setIndexByChar?.[charName] ??
    userPrefs?.setIndexByChar?.[normName] ??
    userPrefs?.themeIndexByChar?.[charName] ??
    userPrefs?.themeIndexByChar?.[normName];

  if (preferredTheme) {
    const themeMatches = items.filter(
      (it) => it.theme.toLowerCase() === preferredTheme.toLowerCase() || it.tag.toLowerCase().includes(preferredTheme.toLowerCase())
    );
    if (themeMatches.length > 0) {
      const idx = Number.isInteger(Number(preferredIdxRaw))
        ? Math.max(0, Math.min(themeMatches.length - 1, Number(preferredIdxRaw)))
        : 0;
      return themeMatches[idx].url;
    }
  } else if (Number.isInteger(Number(preferredIdxRaw)) && Number(preferredIdxRaw) >= 0) {
    const idx = Number(preferredIdxRaw) % items.length;
    if (items[idx]?.url) return items[idx].url;
  }

  // 2. Context-aware state selection (intimate / battle / default)
  const statusText = `${charMeta?.status || ''} ${charMeta?.relation || ''} ${charMeta?.isDaolv ? '道侣' : ''}`;
  const wantIntimate = /道侣|双修|情动|动情|羞|媚|合欢/.test(statusText);
  const wantBattle = /战斗|受伤|危|怒|杀|交锋/.test(statusText);

  for (const item of items) {
    const hay = `${item.theme} ${item.tag} ${item.label} ${item.url}`;
    if (wantIntimate && /daolv|shy|blush|intimate|道侣|媚|羞/i.test(hay)) {
      return item.url;
    }
    if (wantBattle && /battle|combat|angry|战|怒/i.test(hay)) {
      return item.url;
    }
  }

  const defaultItem = items.find((it) => /^(?:default|normal|base|默认|常服)$/i.test(it.theme));
  return (defaultItem || items[0]).url;
}

/**
 * Sniffs true raster image MIME type from the first 16 magic bytes of a Blob/File.
 * Fixes Android TauriTavern WebView content:// pickers that yield `file.type === ""` or `"application/octet-stream"`.
 */
export async function detectImageMimeFromBlob(blob, nameHint = '') {
  try {
    if (blob && typeof blob.slice === 'function') {
      const headBuf = await blob.slice(0, 16).arrayBuffer();
      const b = new Uint8Array(headBuf);
      // WebP: RIFF....WEBP
      if (
        b.length >= 12 &&
        b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
      ) {
        return 'image/webp';
      }
      // PNG: 89 50 4E 47 0D 0A 1A 0A
      if (
        b.length >= 8 &&
        b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
        b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
      ) {
        return 'image/png';
      }
      // JPEG: FF D8 FF
      if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
        return 'image/jpeg';
      }
      // GIF: GIF87a / GIF89a
      if (
        b.length >= 6 &&
        b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 &&
        (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61
      ) {
        return 'image/gif';
      }
      // AVIF / HEIF ISO BMFF: ....ftyp(avif|avis|mif1)
      if (
        b.length >= 12 &&
        b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70
      ) {
        const brand = String.fromCharCode(b[8], b[9], b[10], b[11]).toLowerCase();
        if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
          return 'image/avif';
        }
      }
    }
  } catch {
    // fall through to declared MIME / extension
  }
  const declared = String(blob?.type || '').trim().toLowerCase();
  if (/^image\/[a-z0-9.+-]+$/i.test(declared)) {
    return declared;
  }
  const hint = String(nameHint || blob?.name || '').trim().toLowerCase();
  if (/\.webp(?:[?#].*)?$/.test(hint)) return 'image/webp';
  if (/\.jpe?g(?:[?#].*)?$/.test(hint)) return 'image/jpeg';
  if (/\.gif(?:[?#].*)?$/.test(hint)) return 'image/gif';
  if (/\.avif(?:[?#].*)?$/.test(hint)) return 'image/avif';
  return 'image/png';
}

function repairDataUrlImageMime(rawUrl, fallbackMime = 'image/png') {
  const s = String(rawUrl || '').trim();
  if (!s.startsWith('data:')) return s;
  const commaIdx = s.indexOf(',');
  if (commaIdx < 0) return s;
  const head = s.slice(0, commaIdx);
  const safeMime = /^image\/[a-z0-9.+-]+$/i.test(fallbackMime) ? fallbackMime : 'image/png';
  if (/^data:image\/[a-z0-9.+-]+;base64$/i.test(head)) {
    return s;
  }
  if (/^data:(?:application\/octet-stream|);base64$/i.test(head) || !/^data:image\//i.test(head)) {
    return `data:${safeMime};base64${s.slice(commaIdx)}`;
  }
  return s;
}

async function blobToDataUrl(blob, forcedMime = '') {
  const resolvedMime =
    /^image\/[a-z0-9.+-]+$/i.test(forcedMime)
      ? forcedMime
      : await detectImageMimeFromBlob(blob);
  const normalizeMime = (rawUrl) => {
    if (!rawUrl.startsWith('data:')) return rawUrl;
    const commaIdx = rawUrl.indexOf(',');
    if (commaIdx < 0) return rawUrl;
    const head = rawUrl.slice(0, commaIdx);
    const needOverride =
      (forcedMime && !head.toLowerCase().includes(forcedMime.toLowerCase())) ||
      !/^data:image\//i.test(head);
    if (needOverride) {
      return `data:${resolvedMime};base64${rawUrl.slice(commaIdx)}`;
    }
    return rawUrl;
  };
  if (typeof FileReader !== 'undefined') {
    const res = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });
    return normalizeMime(res);
  }
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : '';
  return `data:${resolvedMime};base64,${b64}`;
}

/**
 * Converts a File/Blob to a persisted DataURL with 100% lossless `.webp` passthrough.
 * - WebP (including transparent & animated WebP) ALWAYS bypasses `<canvas>` completely!
 * - Non-WebP oversized images (> 960px & > 1.4MB) may gently scale down via `<canvas>` to keep IDB lean.
 */
export async function encodePortraitBlobLosslessAware(fileOrBlob, opts = {}) {
  const nameHint = String(opts.nameHint || fileOrBlob?.name || '').trim();
  const sniffedMime = await detectImageMimeFromBlob(fileOrBlob, nameHint);
  const isWebp = sniffedMime === 'image/webp' || (await detectWebpMagic(fileOrBlob)) || isWebpSource(fileOrBlob, nameHint);
  if (isWebp) {
    const dataUrl = await blobToDataUrl(fileOrBlob, 'image/webp');
    return { dataUrl, preservedLosslessWebp: true, mime: 'image/webp' };
  }

  const rawDataUrl = await blobToDataUrl(fileOrBlob, sniffedMime);
  if (
    opts.skipCanvasResize ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    (fileOrBlob.size || 0) <= 1_400_000
  ) {
    return {
      dataUrl: rawDataUrl,
      preservedLosslessWebp: false,
      mime: sniffedMime,
    };
  }

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= MAX_NON_WEBP_DIM && h <= MAX_NON_WEBP_DIM) {
      return { dataUrl: rawDataUrl, preservedLosslessWebp: false, mime: sniffedMime };
    }
    const scale = MAX_NON_WEBP_DIM / Math.max(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUrl: rawDataUrl, preservedLosslessWebp: false, mime: sniffedMime };
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const targetMime = /png/i.test(sniffedMime) ? 'image/png' : 'image/jpeg';
    const resized = canvas.toDataURL(targetMime, 0.9);
    return { dataUrl: resized || rawDataUrl, preservedLosslessWebp: false, mime: targetMime };
  } catch {
    return { dataUrl: rawDataUrl, preservedLosslessWebp: false, mime: sniffedMime };
  }
}

/**
 * Lossless `#chat` `blob:` URL cloner:
 * Always attempts `fetch(blobUrl).then(r => r.blob())` -> `FileReader.readAsDataURL(blob)` FIRST,
 * preserving WebP alpha & animation 100% losslessly without touching `<canvas>`.
 */
export async function cloneBlobImgLossless(srcUrl, imgEl = null) {
  const s = String(srcUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s;

  if (s.startsWith('blob:') && typeof fetch === 'function') {
    try {
      const resp = await fetch(s);
      if (resp.ok) {
        const blob = await resp.blob();
        const encoded = await encodePortraitBlobLosslessAware(blob, {
          nameHint: s,
          skipCanvasResize: true,
        });
        if (encoded.dataUrl) return encoded.dataUrl;
      }
    } catch {
      // fall through only for non-WebP
    }
  }

  if (isWebpSource(null, s)) {
    return s;
  }

  if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(imgEl.naturalWidth, MAX_NON_WEBP_DIM);
      canvas.height = Math.round((imgEl.naturalHeight / imgEl.naturalWidth) * canvas.width);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
      }
    } catch {
      // tainted canvas -> return original src
    }
  }
  return s;
}

function openCustomIdb(dbName = CUSTOM_PORTRAIT_DB_NAME, storeName = CUSTOM_PORTRAIT_STORE, idbRef = null) {
  const idb = idbRef || (typeof indexedDB !== 'undefined' ? indexedDB : null);
  return new Promise((resolve, reject) => {
    if (!idb) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = idb.open(dbName, 1);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (db && db.objectStoreNames && !db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName);
          }
        } catch (err) {
          reject(err);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open failed'));
    } catch (err) {
      reject(err);
    }
  });
}

function openExistingIdbReadonly(dbName, idbRef = null) {
  const idb = idbRef || (typeof indexedDB !== 'undefined' ? indexedDB : null);
  return new Promise((resolve) => {
    if (!idb) {
      resolve(null);
      return;
    }
    try {
      const req = idb.open(dbName);
      let abortedNew = false;
      req.onupgradeneeded = () => {
        abortedNew = true;
        try {
          req.transaction?.abort();
        } catch {
          // ignore
        }
      };
      req.onsuccess = () => {
        if (abortedNew) {
          try { req.result.close(); } catch {}
          resolve(null);
        } else {
          resolve(req.result);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function extractCssBackgroundUrl(el, winRef) {
  if (!el) return '';
  let bg = el.style?.backgroundImage || '';
  if (!bg && winRef && typeof winRef.getComputedStyle === 'function') {
    try {
      bg = winRef.getComputedStyle(el)?.backgroundImage || '';
    } catch {
      bg = '';
    }
  }
  if (!bg || bg === 'none') return '';
  const m = bg.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
  return m ? String(m[1] || '').trim() : '';
}

/**
 * Creates a full Five-Layer Portrait Manager instance shared by SillyTavern Native Extension & AI Studio Sandbox.
 */
export function createPortraitManager(opts = {}) {
  const win = opts.win || (typeof window !== 'undefined' ? window : globalThis);
  const doc = opts.doc || win?.document || null;
  const idbApi = opts.indexedDB || win?.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
  const fetchApi = opts.fetch || win?.fetch || (typeof fetch === 'function' ? fetch : null);
  const dbName = opts.dbName || CUSTOM_PORTRAIT_DB_NAME;
  const autoSniff = opts.autoSniff !== false;
  const getStContext = typeof opts.getStContext === 'function' ? opts.getStContext : () => win?.SillyTavern?.getContext?.() || null;
  let userDefaultPortraits = normalizeUserDefaultPortraitsConfig(opts.userDefaultPortraits);

  /** @type {Map<string, { url: string, sourceType: string, label: string, updatedAt: number }>} */
  const customMap = new Map();
  /** @type {Map<string, any>} */
  const statusBarCustomMap = new Map();
  /** @type {Map<string, any>} */
  const statusBarDbMap = new Map();
  /** @type {Map<string, any>} */
  const nativeApiMap = new Map();
  /** @type {Map<string, any>} */
  const officialCacheMap = new Map();
  /** @type {Map<string, any>} */
  const siblingPoolMap = new Map();
  /** @type {Map<string, string>} */
  const domSniffMap = new Map();
  /** @type {Map<string, string>} */
  const seedFallbackMap = new Map();
  /** @type {Set<string>} */
  const deadUrlSet = new Set();
  /** @type {Set<string>} */
  const liveKnownNames = new Set();

  // User portrait theme preferences synced from StatusBar `localStorage`
  const userPortraitPrefs = {
    activeTheme: '',
    themeByChar: {},
    themeIndexByChar: {},
    setIndexByChar: {},
  };

  // Zero-decode local library index & 60-slot LRU hydrated cache
  /** @type {Array<{ id: string, key: string, normKey: string, ownerName?: string, themeTag?: string, labelHint: string, sourceType: string, url?: string, dbName?: string, storeName?: string, rawKey?: any }>} */
  let localLibIndex = [];
  /** @type {Array<{ id: string, key: string, normKey: string, labelHint: string, sourceType: string, dbName: string, storeName: string, rawKey: any }>} */
  const lazyIdbEntries = [];
  /** @type {Map<string, string>} */
  const lruHydratedMap = new Map();

  let portraitRev = 1;
  let initialized = false;
  let destroyed = false;
  let lastScanReport = {
    statusBarDbCount: 0,
    officialCatalogCount: 0,
    siblingPoolCount: 0,
    domSniffCount: 0,
    customCount: 0,
    evictedDirtyCount: 0,
    newlyMatchedCount: 0,
    totalIndexed: 0,
    portraitRev: 1,
  };

  /** @type {Set<(rev: number, reason: string) => void>} */
  const listeners = new Set();

  if (opts.seedPortraits && typeof opts.seedPortraits === 'object') {
    for (const [k, v] of Object.entries(opts.seedPortraits)) {
      if (typeof v === 'string' && isValidPortraitSrc(v)) {
        seedFallbackMap.set(k, v);
        const nk = normalizePortraitAssetKey(k);
        if (nk) seedFallbackMap.set(nk, v);
      }
    }
  }

  function getAllKnownNames() {
    const out = new Set(CANONICAL_NAMES_LONGEST_FIRST);
    for (const n of liveKnownNames) {
      if (n && n.length >= 2) out.add(n);
    }
    return out;
  }

  function setKnownCharacterNames(names = []) {
    if (!Array.isArray(names)) return;
    for (const n of names) {
      const clean = String(n || '').trim();
      if (clean && clean.length >= 2 && !HERO_ALIAS_KEYS.includes(clean)) {
        liveKnownNames.add(clean);
      }
    }
  }

  function bumpRevision(reason = 'update') {
    portraitRev += 1;
    lastScanReport.portraitRev = portraitRev;
    for (const cb of listeners) {
      try {
        cb(portraitRev, reason);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  function touchLru(entryId, dataUrl) {
    if (!entryId || !dataUrl) return;
    if (lruHydratedMap.has(entryId)) lruHydratedMap.delete(entryId);
    lruHydratedMap.set(entryId, dataUrl);
    while (lruHydratedMap.size > MAX_LRU_HYDRATED) {
      const oldestKey = lruHydratedMap.keys().next().value;
      lruHydratedMap.delete(oldestKey);
    }
  }

  function collectAccessibleLocalStorages() {
    const storages = [];
    const pushStorageFromWin = (targetWin, label) => {
      if (!targetWin) return;
      try {
        if (targetWin.localStorage && !storages.includes(targetWin.localStorage)) {
          storages.push(targetWin.localStorage);
        }
      } catch (err) {
        if (!isCrossOriginSecurityError(err)) {
          console.warn(`[portraitManager] ${label} localStorage access warning:`, err);
        }
      }
    };
    pushStorageFromWin(win, 'host');
    const safeParent = probeSafeParentWindow(win);
    if (safeParent && safeParent !== win) {
      pushStorageFromWin(safeParent, 'parent');
    }
    return storages;
  }

  function readStorageJsonSafe(key) {
    const storages = collectAccessibleLocalStorages();
    for (const st of storages) {
      try {
        const raw = st.getItem(key);
        if (!raw) continue;
        return JSON.parse(raw);
      } catch (err) {
        if (!isCrossOriginSecurityError(err)) {
          console.warn(`[portraitManager] readStorageJsonSafe(${key}) parse fallback:`, err);
        }
      }
    }
    return null;
  }

  function readStorageStringSafe(key) {
    const storages = collectAccessibleLocalStorages();
    for (const st of storages) {
      try {
        const raw = st.getItem(key);
        if (raw) return String(raw);
      } catch (err) {
        if (!isCrossOriginSecurityError(err)) {
          console.warn(`[portraitManager] readStorageStringSafe(${key}) warning:`, err);
        }
      }
    }
    return '';
  }

  function syncUserPortraitPrefsFromStorage() {
    // 1. `daoyuan_portrait_theme` (may be string theme name or JSON `{ charName: theme }`)
    const rawTheme = readStorageStringSafe(DAOYUAN_PORTRAIT_THEME_KEY).trim();
    if (rawTheme) {
      if (rawTheme.startsWith('{')) {
        try {
          const obj = JSON.parse(rawTheme);
          if (obj && typeof obj === 'object') {
            Object.assign(userPortraitPrefs.themeByChar, obj);
          }
        } catch {}
      } else {
        userPortraitPrefs.activeTheme = rawTheme;
      }
    }

    // 2. `daoyuan_portrait_theme_index` & `daoyuan_portrait_set_index`
    const themeIdxObj = readStorageJsonSafe(DAOYUAN_PORTRAIT_THEME_INDEX_KEY);
    if (themeIdxObj && typeof themeIdxObj === 'object') {
      Object.assign(userPortraitPrefs.themeIndexByChar, themeIdxObj);
    }
    const setIdxObj = readStorageJsonSafe(DAOYUAN_PORTRAIT_SET_INDEX_KEY);
    if (setIdxObj && typeof setIdxObj === 'object') {
      Object.assign(userPortraitPrefs.setIndexByChar, setIdxObj);
    }

    // 3. `daoyuan_portrait_preferences_v2`
    const prefsV2 = readStorageJsonSafe(DAOYUAN_PORTRAIT_PREFS_KEY);
    if (prefsV2 && typeof prefsV2 === 'object') {
      if (typeof prefsV2.activeTheme === 'string') userPortraitPrefs.activeTheme = prefsV2.activeTheme;
      if (prefsV2.activeThemes && typeof prefsV2.activeThemes === 'object') {
        for (const [k, v] of Object.entries(prefsV2.activeThemes)) {
          if (typeof v === 'string' && !isValidPortraitSrc(v)) {
            userPortraitPrefs.themeByChar[k] = v;
          }
        }
      }
    }
  }

  /**
   * Unwraps any Daoyuan catalog / dictionary shape (`schemaVersion: 2` `data.entities`,
   * StatusBar `catalog.characters`, flat `{ [char]: url/array/themes }`, OR inverted `[theme][char]`)
   * and ingests clean character entries into `targetMap`.
   */
  function ingestPortraitCatalogPayload(targetMap, payload) {
    if (!payload || typeof payload !== 'object') return 0;
    let ingested = 0;

    // Unwrap nested containers recursively
    if (payload.catalog && typeof payload.catalog === 'object') {
      ingested += ingestPortraitCatalogPayload(targetMap, payload.catalog);
    }
    if (payload.data && typeof payload.data === 'object') {
      if (payload.data.entities && typeof payload.data.entities === 'object') {
        ingested += ingestEntityDict(targetMap, payload.data.entities);
      } else {
        ingested += ingestPortraitCatalogPayload(targetMap, payload.data);
      }
    }
    if (payload.entities && typeof payload.entities === 'object') {
      ingested += ingestEntityDict(targetMap, payload.entities);
    }
    if (payload.characters && typeof payload.characters === 'object') {
      ingested += ingestEntityDict(targetMap, payload.characters);
    }
    if (payload.images && typeof payload.images === 'object' && !Array.isArray(payload.images)) {
      ingested += ingestPortraitCatalogPayload(targetMap, payload.images);
    }
    if (payload.portraits && typeof payload.portraits === 'object' && !Array.isArray(payload.portraits)) {
      ingested += ingestPortraitCatalogPayload(targetMap, payload.portraits);
    }
    if (ingested > 0) return ingested;

    // Detect inverted theme-first pools (`portraitPools[theme][charName]`)
    const entries = Object.entries(payload).filter(([k]) => k && !k.startsWith('$') && !NON_CHAR_METADATA_KEYS.has(k));
    if (entries.length === 0) return 0;

    const themeFirstCount = entries.filter(
      ([k, v]) => KNOWN_THEME_KEYS_RE.test(k) && v && typeof v === 'object' && !Array.isArray(v) && !v.url && !v.src
    ).length;

    if (themeFirstCount > 0 && themeFirstCount >= Math.ceil(entries.length * 0.5)) {
      for (const [themeKey, charDict] of entries) {
        if (!charDict || typeof charDict !== 'object') continue;
        for (const [charKey, val] of Object.entries(charDict)) {
          if (!charKey || charKey.startsWith('$') || NON_CHAR_METADATA_KEYS.has(charKey)) continue;
          ingested += mergeCharacterVariantIntoMap(targetMap, charKey, { [themeKey]: val });
        }
      }
      return ingested;
    }

    return ingestEntityDict(targetMap, payload);
  }

  function ingestEntityDict(targetMap, dict) {
    if (!dict || typeof dict !== 'object') return 0;
    let count = 0;
    for (const [rawKey, rawVal] of Object.entries(dict)) {
      if (!rawKey || rawKey.startsWith('$') || NON_CHAR_METADATA_KEYS.has(rawKey)) continue;
      if (!rawVal) continue;
      if (typeof rawVal === 'object' && !Array.isArray(rawVal) && (rawVal.type === 'sect' || rawVal.type === 'map' || rawVal.type === 'banner')) {
        continue;
      }
      count += mergeCharacterVariantIntoMap(targetMap, rawKey, rawVal);
    }
    return count;
  }

  function mergeCharacterVariantIntoMap(targetMap, rawKey, rawVal) {
    const items = extractPortraitVariants(rawVal);
    if (items.length === 0) return 0;

    const nk = normalizePortraitAssetKey(rawKey);
    const knownNames = getAllKnownNames();
    const cleanItems = items.filter((it) => {
      if (isGenericBannerOrCoverPortrait(it.url, nk || rawKey)) return false;
      const check = detectConflictingCharacterInAsset(it.url, nk || rawKey, knownNames);
      return !check.conflict;
    });
    if (cleanItems.length === 0) return 0;

    const mergeUnderKey = (k) => {
      if (!k) return;
      const existing = targetMap.get(k);
      if (!existing) {
        const themes = {};
        for (const it of cleanItems) {
          const tKey = it.theme || 'default';
          if (!themes[tKey]) themes[tKey] = [];
          themes[tKey].push(it);
        }
        targetMap.set(k, { __nypThemes: themes });
        return;
      }
      const existingItems = extractPortraitVariants(existing);
      const existingUrls = new Set(existingItems.map((x) => x.url));
      const mergedThemes = existing.__nypThemes ? { ...existing.__nypThemes } : { default: existingItems };
      for (const it of cleanItems) {
        if (existingUrls.has(it.url)) continue;
        existingUrls.add(it.url);
        const tKey = it.theme || 'default';
        if (!mergedThemes[tKey]) mergedThemes[tKey] = [];
        else mergedThemes[tKey] = [...mergedThemes[tKey]];
        mergedThemes[tKey].push(it);
      }
      targetMap.set(k, { __nypThemes: mergedThemes });
    };

    const hadKey = targetMap.has(nk || rawKey);
    mergeUnderKey(rawKey);
    if (nk && nk !== rawKey) mergeUnderKey(nk);
    return hadKey ? 0 : 1;
  }

  async function deleteIdbCustomKeys(keysToDelete) {
    if (!keysToDelete || keysToDelete.length === 0) return;
    try {
      const db = await openCustomIdb(dbName, CUSTOM_PORTRAIT_STORE, idbApi);
      await new Promise((resolve) => {
        const tx = db.transaction(CUSTOM_PORTRAIT_STORE, 'readwrite');
        const store = tx.objectStore(CUSTOM_PORTRAIT_STORE);
        for (const k of keysToDelete) {
          try { store.delete(k); } catch {}
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      try { db.close(); } catch {}
    } catch {
      // ignore if IDB unavailable
    }
  }

  /**
   * Scans `customMap`, `domSniffMap`, and `siblingPoolMap` for cross-character misbindings or world-card covers
   * (e.g., `柳如烟 -> 白霜.webp` or `陆雪琪 -> /characters/道渊5.5.png`) and evicts them from memory + IDB.
   */
  async function cleanDirtyPortraitCaches(optsClean = {}) {
    const knownNames = getAllKnownNames();
    const idbKeysToRemove = [];
    let evicted = 0;

    // 1. Check `customMap` for conflicting character names/IDs or world-card covers
    // Automatic floor rescans (`!optsClean.evictSharedDuplicates`) strictly exempt explicit manual custom/pack uploads!
    const urlOwnersCustom = new Map();
    for (const [k, rec] of Array.from(customMap.entries())) {
      if (!rec?.url) continue;
      const srcType = String(rec.sourceType || '').trim();
      const isProtagonistKey = k === '__user__' || HERO_ALIAS_KEYS.includes(k);
      const isManualLocalUpload =
        MANUAL_CUSTOM_SOURCE_TYPES.has(srcType) || isOpaqueRasterDataUrl(rec.url);
      if ((isManualLocalUpload || isProtagonistKey) && !optsClean.evictSharedDuplicates) {
        continue;
      }
      const check = detectConflictingCharacterInAsset(rec.url, k, knownNames);
      if (check.conflict) {
        customMap.delete(k);
        idbKeysToRemove.push(k);
        evicted += 1;
        continue;
      }
      const normOwner = normalizePortraitAssetKey(k) || k;
      if (normOwner !== '__user__') {
        if (!urlOwnersCustom.has(rec.url)) urlOwnersCustom.set(rec.url, new Set());
        urlOwnersCustom.get(rec.url).add(normOwner);
      }
    }

    // If explicitly invoked by user ("清理错绑"), also clear non-manual/auto-duplicated URLs shared by >= 2 characters
    if (optsClean.evictSharedDuplicates) {
      for (const [u, owners] of urlOwnersCustom.entries()) {
        if (owners.size >= 2) {
          for (const [k, rec] of Array.from(customMap.entries())) {
            if (rec?.url === u) {
              customMap.delete(k);
              idbKeysToRemove.push(k);
              evicted += 1;
            }
          }
        }
      }
    }

    // 2. Check `domSniffMap` for conflicting assets or shared multi-character URLs
    const domUrlOwners = new Map();
    for (const [k, u] of Array.from(domSniffMap.entries())) {
      const check = detectConflictingCharacterInAsset(u, k, knownNames);
      if (check.conflict) {
        domSniffMap.delete(k);
        evicted += 1;
        continue;
      }
      if (!domUrlOwners.has(u)) domUrlOwners.set(u, new Set());
      domUrlOwners.get(u).add(k);
    }
    for (const [u, owners] of domUrlOwners.entries()) {
      if (owners.size >= 2) {
        for (const k of owners) {
          domSniffMap.delete(k);
          evicted += 1;
        }
      }
    }

    if (idbKeysToRemove.length > 0) {
      await deleteIdbCustomKeys(idbKeysToRemove);
    }

    if (evicted > 0) {
      rebuildLocalLibraryIndex();
      bumpRevision('clean-dirty');
    }

    lastScanReport.evictedDirtyCount = evicted;
    return { evictedCount: evicted, totalIndexed: localLibIndex.length, customCount: customMap.size };
  }

  async function loadCustomPortraitsFromIdb() {
    try {
      const db = await openCustomIdb(dbName, CUSTOM_PORTRAIT_STORE, idbApi);
      await new Promise((resolve) => {
        const tx = db.transaction(CUSTOM_PORTRAIT_STORE, 'readonly');
        const store = tx.objectStore(CUSTOM_PORTRAIT_STORE);
        const curReq = store.openCursor();
        curReq.onsuccess = () => {
          const cur = curReq.result;
          if (!cur) {
            resolve();
            return;
          }
          const k = String(cur.key || '').trim();
          const val = cur.value;
          const rawUrl = typeof val === 'string' ? val : val?.url || val?.dataUrl || '';
          const url = repairDataUrlImageMime(rawUrl, 'image/png');
          if (k && isValidPortraitSrc(url)) {
            const entry = {
              url,
              sourceType: typeof val === 'object' && val?.sourceType ? val.sourceType : 'custom',
              label: typeof val === 'object' && val?.label ? val.label : k,
              updatedAt: typeof val === 'object' && val?.updatedAt ? val.updatedAt : Date.now(),
            };
            customMap.set(k, entry);
            const isUserKey = k === '__user__' || HERO_ALIAS_KEYS.includes(k);
            if (!isUserKey) {
              const nk = normalizePortraitAssetKey(k);
              if (nk && !customMap.has(nk)) customMap.set(nk, entry);
            } else {
              customMap.set('__user__', entry);
            }
          }
          cur.continue();
        };
        curReq.onerror = () => resolve();
      });
      try { db.close(); } catch {}
    } catch {
      // IDB unavailable (e.g. private mode or Node unit tests)
    }
  }

  async function persistCustomRecord(charKey, record) {
    const cleanKey = String(charKey || '').trim();
    if (!cleanKey) return;
    const isUserKey = cleanKey === '__user__' || HERO_ALIAS_KEYS.includes(cleanKey);
    const storageKey = isUserKey ? '__user__' : cleanKey;
    const healedRecord = {
      ...record,
      url: repairDataUrlImageMime(record?.url || '', 'image/png'),
    };
    customMap.set(storageKey, healedRecord);
    if (isUserKey) {
      if (cleanKey !== '__user__') customMap.set(cleanKey, healedRecord);
    } else {
      const nk = normalizePortraitAssetKey(cleanKey);
      if (nk) customMap.set(nk, healedRecord);
    }
    deadUrlSet.delete(healedRecord.url);

    try {
      const db = await openCustomIdb(dbName, CUSTOM_PORTRAIT_STORE, idbApi);
      await new Promise((resolve, reject) => {
        const tx = db.transaction(CUSTOM_PORTRAIT_STORE, 'readwrite');
        tx.objectStore(CUSTOM_PORTRAIT_STORE).put(healedRecord, storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      try { db.close(); } catch {}
    } catch {
      // keep in memory map if IDB blocked
    }
    rebuildLocalLibraryIndex();
    bumpRevision('custom-save');
  }

  async function deleteCustomPortrait(charKey) {
    const cleanKey = String(charKey || '').trim();
    if (!cleanKey) return;
    const isUserKey = cleanKey === '__user__' || HERO_ALIAS_KEYS.includes(cleanKey);
    const keysToDelete = new Set([cleanKey]);
    customMap.delete(cleanKey);
    if (isUserKey) {
      keysToDelete.add('__user__');
      customMap.delete('__user__');
      for (const alias of HERO_ALIAS_KEYS) {
        keysToDelete.add(alias);
        customMap.delete(alias);
      }
    } else {
      const nk = normalizePortraitAssetKey(cleanKey);
      if (nk) {
        keysToDelete.add(nk);
        customMap.delete(nk);
      }
    }

    await deleteIdbCustomKeys(Array.from(keysToDelete));
    rebuildLocalLibraryIndex();
    bumpRevision('custom-reset');
  }

  /**
   * Reads real 《道渊 5.5》 StatusBar IndexedDB databases:
   *  1) `daoyuan_statusbar_portraits` -> `catalogs` -> `last-successful-v1` (and any other catalog keys)
   *  2) `daoyuan_statusbar_custom_portraits` -> `portraits`
   *  3) `daoyuan_status_assets` -> `portrait_images` (zero-decode index)
   *  4) Any other Daoyuan/portrait IndexedDB discovered via `indexedDB.databases()`
   */
  async function scanStatusBarIndexedDbs() {
    let added = 0;
    const seenLazyIds = new Set(lazyIdbEntries.map((e) => e.id));

    const inspectCatalogDb = async (targetDbName) => {
      const db = await openExistingIdbReadonly(targetDbName, idbApi);
      if (!db) return;
      const isStatusCustomDb = targetDbName === DAOYUAN_STATUSBAR_CUSTOM_DB;
      const targetMap = isStatusCustomDb ? statusBarCustomMap : statusBarDbMap;
      try {
        const storeNames = Array.from(db.objectStoreNames || []);
        for (const sName of storeNames) {
          const isCatalogStore = /catalog|cache|manifest|index|meta/i.test(sName);
          const isPortraitBlobStore = /portrait|image|asset/i.test(sName);

          if (isCatalogStore) {
            await new Promise((resolve) => {
              try {
                const tx = db.transaction(sName, 'readonly');
                const store = tx.objectStore(sName);
                const req = store.openCursor();
                req.onsuccess = () => {
                  const cur = req.result;
                  if (!cur) {
                    resolve();
                    return;
                  }
                  const val = cur.value;
                  if (val && typeof val === 'object') {
                    added += ingestPortraitCatalogPayload(targetMap, val);
                  }
                  cur.continue();
                };
                req.onerror = () => resolve();
              } catch {
                resolve();
              }
            });
          } else if (isPortraitBlobStore) {
            await new Promise((resolve) => {
              try {
                const tx = db.transaction(sName, 'readonly');
                const store = tx.objectStore(sName);
                const req = store.openCursor();
                req.onsuccess = () => {
                  const cur = req.result;
                  if (!cur) {
                    resolve();
                    return;
                  }
                  const rawKey = String(cur.key || '').trim();
                  const val = cur.value;
                  const normKey = normalizePortraitAssetKey(rawKey);
                  if (rawKey) {
                    if (typeof val === 'string') {
                      const healedStr = repairDataUrlImageMime(val, 'image/png');
                      if (isValidPortraitSrc(healedStr)) {
                        added += mergeCharacterVariantIntoMap(targetMap, normKey || rawKey, healedStr);
                      }
                    } else if (val && typeof val === 'object' && !(val instanceof Blob)) {
                      const directUrl = repairDataUrlImageMime(val.url || val.dataUrl || val.src || '', 'image/png');
                      if (isValidPortraitSrc(directUrl)) {
                        added += mergeCharacterVariantIntoMap(targetMap, normKey || rawKey, directUrl);
                      } else if (val.catalog || val.characters || val.entities || val.images) {
                        added += ingestPortraitCatalogPayload(targetMap, val);
                      } else {
                        const entryId = `idb:${targetDbName}:${sName}:${rawKey}`;
                        if (!seenLazyIds.has(entryId)) {
                          seenLazyIds.add(entryId);
                          lazyIdbEntries.push({
                            id: entryId,
                            key: rawKey,
                            normKey: normKey || rawKey,
                            labelHint: normKey || rawKey,
                            sourceType: 'daoyuan-idb',
                            dbName: targetDbName,
                            storeName: sName,
                            rawKey: cur.key,
                          });
                        }
                      }
                    } else {
                      // Zero-decode Blob descriptor -> hydrate lazily via 60-slot LRU
                      const entryId = `idb:${targetDbName}:${sName}:${rawKey}`;
                      if (!seenLazyIds.has(entryId)) {
                        seenLazyIds.add(entryId);
                        lazyIdbEntries.push({
                          id: entryId,
                          key: rawKey,
                          normKey: normKey || rawKey,
                          labelHint: normKey || rawKey,
                          sourceType: 'daoyuan-idb',
                          dbName: targetDbName,
                          storeName: sName,
                          rawKey: cur.key,
                        });
                      }
                    }
                  }
                  cur.continue();
                };
                req.onerror = () => resolve();
              } catch {
                resolve();
              }
            });
          }
        }
      } finally {
        try { db.close(); } catch {}
      }
    };

    const candidateDbNames = new Set([
      DAOYUAN_STATUSBAR_PORTRAITS_DB,
      DAOYUAN_STATUSBAR_CUSTOM_DB,
      DAOYUAN_STATUS_ASSETS_DB,
    ]);

    try {
      if (typeof idbApi?.databases === 'function') {
        const dbs = await idbApi.databases();
        for (const info of dbs || []) {
          const name = String(info?.name || '').trim();
          if (name && name !== dbName && /daoyuan|portrait|status/i.test(name)) {
            candidateDbNames.add(name);
          }
        }
      }
    } catch {
      // `indexedDB.databases()` unsupported in some browsers
    }

    for (const candidateName of candidateDbNames) {
      if (candidateName === dbName) continue;
      try {
        await inspectCatalogDb(candidateName);
      } catch {
        // ignore individual DB access errors
      }
    }

    return added;
  }

  function collectAccessibleWindows() {
    const scopes = [];
    const pushWin = (w) => {
      if (!w || scopes.includes(w)) return;
      try {
        // Test same-origin readability
        void w.document;
        scopes.push(w);
      } catch (err) {
        if (!isCrossOriginSecurityError(err)) {
          console.warn('[portraitManager] window readability probe warning:', err);
        }
      }
    };
    pushWin(win);
    const safeParent = probeSafeParentWindow(win);
    if (safeParent && safeParent !== win) {
      pushWin(safeParent);
    }
    if (doc) {
      const iframeSelectors = [
        '#chat iframe',
        '#tavern_helper iframe',
        '#daoyuan-floating-mvu-root iframe',
        'iframe.TH-render',
        'iframe[srcdoc]',
      ];
      try {
        const frames = doc.querySelectorAll(iframeSelectors.join(','));
        for (const fr of frames) {
          try {
            if (fr.contentWindow) pushWin(fr.contentWindow);
          } catch (err) {
            if (!isCrossOriginSecurityError(err)) {
              console.warn('[portraitManager] iframe contentWindow access warning:', err);
            }
          }
        }
      } catch (err) {
        if (!isCrossOriginSecurityError(err)) {
          console.warn('[portraitManager] iframe query warning:', err);
        }
      }
    }
    return scopes;
  }

  async function scanDaoyuanNativePortraitApis() {
    syncUserPortraitPrefsFromStorage();
    const prevStatusCustomSize = statusBarCustomMap.size;
    const prevStatusSize = statusBarDbMap.size;
    const prevNativeSize = nativeApiMap.size;

    // 1. Real StatusBar IndexedDBs (`daoyuan_statusbar_portraits`, `daoyuan_statusbar_custom_portraits`, `daoyuan_status_assets`)
    await scanStatusBarIndexedDbs();

    // 2. Real StatusBar localStorage caches (`daoyuan_portraits_cache`, `daoyuan_custom_portraits`, `daoyuan_images_cache_v2`, `daoyuan_portrait_preferences_v2`)
    const statusBarLsCache = readStorageJsonSafe(DAOYUAN_PORTRAITS_CACHE_KEY);
    if (statusBarLsCache) {
      ingestPortraitCatalogPayload(statusBarDbMap, statusBarLsCache);
    }
    const statusBarLsCustom = readStorageJsonSafe(DAOYUAN_CUSTOM_PORTRAITS_KEY);
    if (statusBarLsCustom) {
      ingestPortraitCatalogPayload(statusBarCustomMap, statusBarLsCustom);
    }
    const prefsV2 = readStorageJsonSafe(DAOYUAN_PORTRAIT_PREFS_KEY);
    if (prefsV2 && typeof prefsV2 === 'object') {
      if (prefsV2.customImages) ingestPortraitCatalogPayload(statusBarCustomMap, prefsV2.customImages);
      if (prefsV2.activeThemes) ingestPortraitCatalogPayload(nativeApiMap, prefsV2.activeThemes);
    }
    const imagesCacheV2 = readStorageJsonSafe(DAOYUAN_IMAGES_CACHE_KEY);
    if (imagesCacheV2) {
      ingestPortraitCatalogPayload(officialCacheMap, imagesCacheV2);
    }

    // 3. Cross-iframe & host Daoyuan APIs (`DaoyuanWorkshopAPI`, `DaoyuanStatusStorage`, `getImageLibraryState`)
    const scopes = collectAccessibleWindows();
    for (const sc of scopes) {
      try {
        if (sc.DaoyuanWorkshopAPI && typeof sc.DaoyuanWorkshopAPI.getImages === 'function') {
          const imgs = await Promise.resolve(sc.DaoyuanWorkshopAPI.getImages());
          ingestPortraitCatalogPayload(nativeApiMap, imgs);
        }
      } catch {}
      try {
        if (sc.DaoyuanStatusStorage && typeof sc.DaoyuanStatusStorage.getCatalog === 'function') {
          const cat = await Promise.resolve(sc.DaoyuanStatusStorage.getCatalog());
          ingestPortraitCatalogPayload(statusBarDbMap, cat);
        }
      } catch {}
    }

    // 4. Card / Extension offline portrait dicts & embedded image-mapping hints (strictly skips world cover)
    try {
      const ctx = getStContext();
      const ch = Array.isArray(ctx?.characters) ? ctx.characters[ctx.characterId] : null;
      const extData = ch?.data?.extensions || ch?.extensions || {};
      const candidateDicts = [
        extData?.daoyuan_portraits,
        extData?.portraits,
        extData?.nyp_portraits,
        ctx?.extensionSettings?.daoyuan_portraits,
      ];
      for (const dict of candidateDicts) {
        if (dict && typeof dict === 'object') {
          ingestPortraitCatalogPayload(nativeApiMap, dict);
        }
      }
    } catch {}

    // 5. Browser CacheStorage zero-decode index (daoyuan / portrait image caches)
    try {
      if (typeof win?.caches?.keys === 'function') {
        const cacheNames = await win.caches.keys();
        for (const cName of cacheNames) {
          if (!/daoyuan|portrait|image|status/i.test(cName)) continue;
          try {
            const cache = await win.caches.open(cName);
            const reqs = await cache.keys();
            for (const req of reqs) {
              const reqUrl = String(req?.url || '');
              if (!/\.(?:webp|png|jpe?g|avif)(?:[?#].*)?$/i.test(reqUrl)) continue;
              if (isGenericBannerOrCoverPortrait(reqUrl)) continue;
              const seg = decodeURIComponent((reqUrl.split('/').pop() || '').split(/[?#]/)[0]);
              const nk = normalizePortraitAssetKey(seg);
              if (!nk || nk.length > 24) continue;
              if (!nativeApiMap.has(nk)) {
                mergeCharacterVariantIntoMap(nativeApiMap, nk, reqUrl);
              }
            }
          } catch {}
        }
      }
    } catch {}

    return (
      statusBarCustomMap.size !== prevStatusCustomSize ||
      statusBarDbMap.size !== prevStatusSize ||
      nativeApiMap.size !== prevNativeSize
    );
  }

  function scanSiblingStatusBarMemoryPortraits() {
    const scopes = collectAccessibleWindows();
    const propNames = ['portraitPools', 'charPortraits', 'charPortraitsMap', 'specialPortraits', 'DAOYUAN_PORTRAITS'];
    for (const sc of scopes) {
      if (!sc) continue;
      for (const prop of propNames) {
        try {
          if (sc[prop] && typeof sc[prop] === 'object') {
            ingestPortraitCatalogPayload(siblingPoolMap, sc[prop]);
          }
        } catch {}
      }
      try {
        if (typeof sc.getImageLibraryState === 'function') {
          const st = sc.getImageLibraryState();
          if (st) ingestPortraitCatalogPayload(siblingPoolMap, st);
        }
      } catch {}
    }
  }

  /**
   * Resolves a single unambiguous character name from an ancestor container (max 4 levels up).
   * TRIPLE ANTI-MISBINDING GATE:
   *  - Returns `''` (ABORT!) immediately if any inspected ancestor text contains `>= 2` distinct known characters!
   */
  function inferSingleCharacterFromAncestors(el, knownNamesList) {
    let cur = el?.parentElement || null;
    for (let depth = 0; depth < 4 && cur; depth += 1) {
      const explicit =
        cur.getAttribute?.('data-char-name') ||
        cur.getAttribute?.('data-character') ||
        cur.getAttribute?.('data-npc') ||
        '';
      if (explicit) {
        const nk = normalizePortraitAssetKey(explicit);
        if (nk && nk.length <= 24) return nk;
      }

      const txt = String(cur.textContent || '').trim();
      if (txt && txt.length <= 160) {
        const matched = new Set();
        for (const name of knownNamesList) {
          if (txt.includes(name)) {
            matched.add(name);
            if (matched.size >= 2) {
              // Multi-character container (e.g. grid / list / card row) -> NEVER guess!
              return '';
            }
          }
        }
        if (matched.size === 1) {
          return Array.from(matched)[0];
        }
      } else if (txt.length > 160) {
        // Wide narrative container -> stop walking up
        return '';
      }
      cur = cur.parentElement;
    }
    return '';
  }

  async function sniffFloorMvuStatusBarPortraits() {
    if (!doc) return 0;
    let found = 0;
    const candidatePairs = [];
    const urlToNames = new Map();
    const knownNamesSet = getAllKnownNames();
    const knownNamesList = Array.from(knownNamesSet).sort((a, b) => b.length - a.length);

    const pushCandidate = (src, nameHint, el, isImgEl, winRef) => {
      if (!isValidPortraitSrc(src) || deadUrlSet.has(src)) return;
      if (isGenericBannerOrCoverPortrait(src, nameHint)) return;

      if (isImgEl && el) {
        const nw = Number(el.naturalWidth || 0);
        const nh = Number(el.naturalHeight || 0);
        if (nw > 0 && nh > 0 && nw > nh * 1.15) return;
      }

      let nk = normalizePortraitAssetKey(nameHint);
      // Fallback 1: check filename/path for canonical character name
      if (!nk || nk.length > 24 || GENERIC_BANNER_OR_COVER_RE.test(nk)) {
        try {
          const decoded = decodeURIComponent(src.split(/[?#]/)[0]);
          const seg = decoded.split(/[\\/]/).pop() || '';
          const fromFile = normalizePortraitAssetKey(seg);
          if (fromFile && (CANONICAL_ID_BY_NAME.has(fromFile) || knownNamesSet.has(fromFile))) {
            nk = fromFile;
          }
        } catch {}
      }
      // Fallback 2: unambiguous single-character ancestor container (aborts on >= 2 chars!)
      if (!nk || nk.length > 24 || GENERIC_BANNER_OR_COVER_RE.test(nk)) {
        nk = inferSingleCharacterFromAncestors(el, knownNamesList);
      }

      if (!nk || nk.length > 24 || GENERIC_BANNER_OR_COVER_RE.test(nk)) return;
      const conflictCheck = detectConflictingCharacterInAsset(src, nk, knownNamesSet);
      if (conflictCheck.conflict) return;

      if (!urlToNames.has(src)) urlToNames.set(src, new Set());
      urlToNames.get(src).add(nk);
      candidatePairs.push({ nk, src, img: isImgEl ? el : null, winRef });
    };

    const collectFromRoot = (rootNode, winRef, isIframeDoc = false) => {
      if (!rootNode || typeof rootNode.querySelectorAll !== 'function') return;

      const imgSelector = isIframeDoc
        ? 'img, [data-char-name] img'
        : '#chat .mes_text img, #daoyuan-floating-mvu-root img, [data-char-name] img';
      const imgs = rootNode.querySelectorAll(imgSelector);
      for (const img of imgs) {
        if (img.closest?.('.avatar, #user_avatar_block, #nyp-mvu-floating-drawer, #nyp-global-lightbox')) continue;
        const src =
          img.getAttribute('src') ||
          img.getAttribute('data-src') ||
          img.getAttribute('data-original') ||
          img.currentSrc ||
          '';
        const nameHint =
          img.getAttribute('data-char-name') ||
          img.closest?.('[data-char-name]')?.getAttribute?.('data-char-name') ||
          img.getAttribute('alt') ||
          img.getAttribute('title') ||
          '';
        pushCandidate(src, nameHint, img, true, winRef);
      }

      // Also inspect CSS `background-image` portrait cards inside StatusBar / iframe / shadow DOM
      const bgSelector = isIframeDoc
        ? '[style*="background-image"], [data-char-name], .portrait, .char-portrait, .avatar-box'
        : '#chat .mes_text [style*="background-image"], #chat .mes_text [data-char-name], #daoyuan-floating-mvu-root [style*="background-image"]';
      const bgEls = rootNode.querySelectorAll(bgSelector);
      for (const el of bgEls) {
        if (el.closest?.('.avatar, #user_avatar_block, #nyp-mvu-floating-drawer, #nyp-global-lightbox')) continue;
        const bgUrl = extractCssBackgroundUrl(el, winRef);
        if (!bgUrl) continue;
        const nameHint =
          el.getAttribute('data-char-name') ||
          el.closest?.('[data-char-name]')?.getAttribute?.('data-char-name') ||
          el.getAttribute('title') ||
          el.getAttribute('aria-label') ||
          '';
        pushCandidate(bgUrl, nameHint, el, false, winRef);
      }

      // Recursively traverse open ShadowRoot trees (excluding our own floating HUD)
      const allNodes = rootNode.querySelectorAll(isIframeDoc ? '*' : '#chat *, #daoyuan-floating-mvu-root *');
      for (const node of allNodes) {
        if (node.id === 'nyp-mvu-floating-drawer' || node.id === 'nyp-global-lightbox') continue;
        if (node.shadowRoot) {
          collectFromRoot(node.shadowRoot, winRef, true);
        }
      }
    };

    try {
      collectFromRoot(doc, win, false);
      const iframes = doc.querySelectorAll('#chat iframe, #tavern_helper iframe, #daoyuan-floating-mvu-root iframe, iframe.TH-render');
      for (const fr of iframes) {
        try {
          if (fr.contentDocument) {
            collectFromRoot(fr.contentDocument, fr.contentWindow || win, true);
          }
        } catch {
          // cross-origin iframe
        }
      }

      for (const { nk, src, img } of candidatePairs) {
        const namesUsingUrl = urlToNames.get(src);
        if (namesUsingUrl && namesUsingUrl.size >= 2) continue;
        if (domSniffMap.has(nk)) continue;

        if (src.startsWith('blob:')) {
          const cloned = await cloneBlobImgLossless(src, img);
          if (isValidPortraitSrc(cloned)) {
            domSniffMap.set(nk, cloned);
            found += 1;
          }
        } else {
          domSniffMap.set(nk, src);
          found += 1;
        }
      }
    } catch {
      // ignore
    }
    return found;
  }

  function resolveOrderedOfficialUrls() {
    const urls = [...OFFICIAL_IMAGES_URLS];
    const sbSettings = readStorageJsonSafe(DAOYUAN_STATUSBAR_SETTINGS_KEY);
    const sourcePref = String(sbSettings?.portraitSource || sbSettings?.imageSource || '').trim();
    if (!sourcePref) return urls;

    if (/^https?:\/\/.+\.json(?:[?#].*)?$/i.test(sourcePref) && !urls.includes(sourcePref)) {
      return [sourcePref, ...urls];
    }
    if (/github|raw/i.test(sourcePref)) {
      return [urls[2], urls[0], urls[1]].filter(Boolean);
    }
    if (/cdn\.jsdelivr/i.test(sourcePref)) {
      return [urls[1], urls[0], urls[2]].filter(Boolean);
    }
    return urls;
  }

  async function fetchOfficialImagesWithFallback(forceRefetch = false) {
    if ((!forceRefetch && officialCacheMap.size > 0) || typeof fetchApi !== 'function' || opts.disableRemoteFetch) {
      return false;
    }
    const urls = resolveOrderedOfficialUrls();
    for (const url of urls) {
      let timer = null;
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (ctrl) timer = setTimeout(() => ctrl.abort(), 8000);
        const resp = await fetchApi(url, { signal: ctrl?.signal, cache: 'default' });
        if (timer) clearTimeout(timer);
        if (!resp || !resp.ok) continue;
        const json = await resp.json();
        const prevCount = officialCacheMap.size;
        const added = ingestPortraitCatalogPayload(officialCacheMap, json);
        if (added > 0 || officialCacheMap.size > prevCount) {
          try {
            win?.localStorage?.setItem(
              DAOYUAN_IMAGES_CACHE_KEY,
              JSON.stringify({
                schemaVersion: json?.schemaVersion || 2,
                updatedAt: Date.now(),
                sourceUrl: url,
                data: json?.data || { entities: json?.characters || json?.images || json },
              })
            );
          } catch {
            // quota ignore
          }
          return true;
        }
      } catch {
        if (timer) clearTimeout(timer);
      }
    }
    return false;
  }

  /**
   * Resolves SillyTavern native avatar with STRICT World-Card Cover vs Player Persona separation:
   *  - Protagonist (`isUser === true`): ONLY reads Player Persona avatar (`user_avatar` / `#user_avatar_block` /
   *    `#chat .mes[is_user="true"] .avatar img`), NEVER reads `characters[characterId].avatar`!
   *  - NPC (`isUser === false`): NEVER returns `characters[characterId].avatar` on multi-character world cards
   *    like 《道渊 5.5》.
   */
  function resolveStNativeAvatar(isUser, targetName = '') {
    try {
      const ctx = getStContext();
      if (isUser) {
        const uAvatar = ctx?.user_avatar || win?.user_avatar || '';
        if (typeof uAvatar === 'string' && uAvatar.trim()) {
          const resolvedAvatar = /^(?:https?:\/\/|data:image\/|\/)/.test(uAvatar)
            ? uAvatar.trim()
            : `/User Avatars/${encodeURIComponent(uAvatar.trim())}`;
          if (!isStDefaultPlaceholderAvatar(resolvedAvatar) && !isGenericBannerOrCoverPortrait(resolvedAvatar)) {
            return resolvedAvatar;
          }
        }
        if (doc && typeof doc.querySelector === 'function') {
          const domPersonaImg =
            doc.querySelector('#user_avatar_block .avatar.selected img') ||
            doc.querySelector('#chat .mes[is_user="true"] .avatar img');
          const domSrc = domPersonaImg?.getAttribute?.('src') || domPersonaImg?.currentSrc || '';
          if (
            isValidPortraitSrc(domSrc) &&
            !isStDefaultPlaceholderAvatar(domSrc) &&
            !isGenericBannerOrCoverPortrait(domSrc)
          ) {
            return domSrc;
          }
        }
        return '';
      }

      if (!ctx) return '';
      const ch = Array.isArray(ctx.characters) ? ctx.characters[ctx.characterId] : null;
      const cardName = String(ch?.name || '').trim();
      const cAvatar = String(ch?.avatar || '').trim();
      if (!cAvatar) return '';

      if (/道渊|5\.5|世界|合集|模拟器|rpg/i.test(cardName) || isGenericBannerOrCoverPortrait(cAvatar, cardName)) {
        return '';
      }

      const normCard = normalizePortraitAssetKey(cardName);
      const normTarget = normalizePortraitAssetKey(targetName);
      if (!normTarget || !normCard || normCard !== normTarget) {
        return '';
      }

      if (/^(?:https?:\/\/|data:image\/|\/)/.test(cAvatar)) return cAvatar;
      return `/characters/${encodeURIComponent(cAvatar)}`;
    } catch {
      // ignore
    }
    return '';
  }

  function isCleanLibraryPickerEntry(item) {
    if (!item || !item.id) return false;
    const lbl = String(item.labelHint || item.normKey || item.key || '').trim();
    if (!lbl || /^(?:unknown|null|undefined|none|default)$/i.test(lbl)) return false;
    if (GENERIC_BANNER_OR_COVER_RE.test(lbl) && !CANONICAL_ID_BY_NAME.has(normalizePortraitAssetKey(lbl))) {
      return false;
    }
    const hasLazyIdb = item.sourceType === 'daoyuan-idb' && item.dbName && item.storeName && item.rawKey !== undefined;
    if (!hasLazyIdb) {
      if (!item.url || !isValidPortraitSrc(item.url) || deadUrlSet.has(item.url)) return false;
      if (isGenericBannerOrCoverPortrait(item.url, lbl)) return false;
    }
    return true;
  }

  function rebuildLocalLibraryIndex() {
    const seenIds = new Set();
    const seenKeyUrl = new Set();
    const next = [];

    const pushItem = (item) => {
      if (!isCleanLibraryPickerEntry(item) || seenIds.has(item.id)) return;
      const dedupeKey = item.url ? `${item.normKey}::${item.url}` : item.id;
      if (seenKeyUrl.has(dedupeKey)) return;
      seenIds.add(item.id);
      seenKeyUrl.add(dedupeKey);
      const ownerName = normalizePortraitAssetKey(item.ownerName || item.normKey || item.key || '') || item.normKey || item.key || '';
      const themeTag = String(item.themeTag || '').trim() || '默认';
      next.push({
        ...item,
        ownerName,
        themeTag,
      });
    };

    const pushMapWithThemes = (mapObj, sourcePrefix, sourceType) => {
      for (const [k, raw] of mapObj.entries()) {
        const normKey = normalizePortraitAssetKey(k) || k;
        // Skip duplicate raw numeric ID aliases when canonical name entry already exists in same map
        if (CANONICAL_NAME_BY_ID.has(k) && mapObj.has(normKey)) continue;
        const variants = extractPortraitVariants(raw);
        if (variants.length === 0) continue;
        const primaryUrl = pickBestVariantPortrait(raw, { name: normKey }, userPortraitPrefs) || variants[0].url;
        const primaryVariant = variants.find((v) => v.url === primaryUrl) || variants[0];
        const primaryTheme =
          primaryVariant?.theme && !/^(?:default|normal|base)$/i.test(primaryVariant.theme)
            ? primaryVariant.theme
            : '默认';
        if (primaryUrl && !deadUrlSet.has(primaryUrl)) {
          pushItem({
            id: `${sourcePrefix}:${normKey}`,
            key: k,
            normKey,
            ownerName: normKey,
            themeTag: primaryTheme,
            labelHint: primaryTheme !== '默认' ? `${normKey} · ${primaryTheme}` : normKey,
            sourceType,
            url: primaryUrl,
          });
        }
        // Expose up to 11 additional distinct theme/skin variants for character-scoped Lightbox browsing
        let extraAdded = 0;
        for (const v of variants) {
          if (extraAdded >= 11) break;
          if (!v.url || v.url === primaryUrl || deadUrlSet.has(v.url)) continue;
          const tName =
            v.theme && !/^(?:default|normal|base)$/i.test(v.theme)
              ? v.theme
              : v.label || `立绘${extraAdded + 2}`;
          pushItem({
            id: `${sourcePrefix}:${normKey}:v${extraAdded + 1}`,
            key: k,
            normKey,
            ownerName: normKey,
            themeTag: tName,
            labelHint: `${normKey} · ${tName}`,
            sourceType,
            url: v.url,
          });
          extraAdded += 1;
        }
      }
    };

    for (const [k, rec] of customMap.entries()) {
      if (!rec?.url || deadUrlSet.has(rec.url)) continue;
      const normKey = normalizePortraitAssetKey(k) || k;
      pushItem({
        id: `custom:${normKey}`,
        key: k,
        normKey,
        ownerName: normKey,
        themeTag: '自定义',
        labelHint: `${normKey} · 自定义`,
        sourceType: 'custom',
        url: rec.url,
      });
    }

    pushMapWithThemes(statusBarCustomMap, 'statusbar-custom', 'statusbar-custom');
    pushMapWithThemes(statusBarDbMap, 'statusbar-db', 'statusbar-db');
    pushMapWithThemes(nativeApiMap, 'native', 'native-api');

    for (const item of lazyIdbEntries) {
      pushItem({
        ...item,
        ownerName: normalizePortraitAssetKey(item.normKey || item.key || '') || item.normKey || item.key,
        themeTag: item.themeTag || '本地缓存',
      });
    }

    pushMapWithThemes(officialCacheMap, 'official', 'official-cache');
    pushMapWithThemes(siblingPoolMap, 'sibling', 'sibling-pool');

    for (const [k, u] of domSniffMap.entries()) {
      if (!u || deadUrlSet.has(u)) continue;
      const normKey = normalizePortraitAssetKey(k) || k;
      pushItem({
        id: `dom:${normKey}`,
        key: k,
        normKey,
        ownerName: normKey,
        themeTag: '楼层嗅探',
        labelHint: normKey,
        sourceType: 'dom-sniff',
        url: u,
      });
    }

    for (const [k, u] of seedFallbackMap.entries()) {
      if (!u || deadUrlSet.has(u)) continue;
      const normKey = normalizePortraitAssetKey(k) || k;
      pushItem({
        id: `seed:${normKey}`,
        key: k,
        normKey,
        ownerName: normKey,
        themeTag: '预置',
        labelHint: normKey,
        sourceType: 'seed',
        url: u,
      });
    }

    localLibIndex = next;
  }

  /**
   * Hydrates a zero-decode IDB library entry on demand (stored in 60-slot LRU).
   */
  async function hydrateLibraryEntry(entry) {
    if (!entry) return '';
    if (entry.url && !deadUrlSet.has(entry.url)) return entry.url;
    if (lruHydratedMap.has(entry.id)) {
      const cached = lruHydratedMap.get(entry.id);
      touchLru(entry.id, cached);
      return cached;
    }
    if (entry.dbName && entry.storeName && entry.rawKey !== undefined) {
      try {
        const db = await openExistingIdbReadonly(entry.dbName, idbApi);
        if (!db) return '';
        const val = await new Promise((resolve) => {
          const tx = db.transaction(entry.storeName, 'readonly');
          const req = tx.objectStore(entry.storeName).get(entry.rawKey);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        });
        try { db.close(); } catch {}
        let dataUrl = '';
        if (typeof val === 'string' && isValidPortraitSrc(val)) {
          dataUrl = val;
        } else if (val instanceof Blob) {
          const enc = await encodePortraitBlobLosslessAware(val, {
            nameHint: String(entry.rawKey || ''),
            skipCanvasResize: true,
          });
          dataUrl = enc.dataUrl;
        } else if (val && typeof val === 'object') {
          if (val.blob instanceof Blob) {
            const enc = await encodePortraitBlobLosslessAware(val.blob, {
              nameHint: String(entry.rawKey || ''),
              skipCanvasResize: true,
            });
            dataUrl = enc.dataUrl;
          } else if (isValidPortraitSrc(val.url || val.dataUrl || val.src)) {
            dataUrl = val.url || val.dataUrl || val.src;
          }
        }
        if (dataUrl) {
          touchLru(entry.id, dataUrl);
          return dataUrl;
        }
      } catch {
        return '';
      }
    }
    return '';
  }

  /**
   * Resolves the highest-priority valid portrait for a character or protagonist.
   * Priority Order (Local-first, missing falls back to Official Catalog -> Sibling -> Filtered DOM -> Persona -> Ink Seal):
   *   1. User Custom Portraits (`nyp_daoyuan_custom_portraits_db`)
   *   2. Original 《道渊 5.5》 StatusBar IndexedDB & Local Cache (`daoyuan_statusbar_portraits` / `daoyuan_portraits_cache`)
   *   3. Daoyuan Native APIs / Card Aliases / CacheStorage / Hydrated Zero-Decode IDB
   *   4. Official Daoyuan Portrait Library Cache (`YttriumCarbide/Daoyuan` `images.json`)
   *   5. Sibling StatusBar Memory Pools (cross-iframe)
   *   6. Triple-Gated `#chat` / StatusBar iframe / ShadowRoot DOM Sniff
   *   7. Seed Fallback (Sandbox presets)
   *   8. SillyTavern Persona Avatar (Protagonist ONLY; World-Card cover strictly blocked for NPCs)
   *   9. Built-in Ink-Seal SVG Crest Fallback
   */
  function resolvePortraitForTarget(charMeta = {}, heroContext = {}) {
    const rawName = String(charMeta.name || '').trim();
    const isUser = Boolean(charMeta.isUser || HERO_ALIAS_KEYS.includes(rawName));
    const normName = normalizePortraitAssetKey(rawName);
    const canonicalId = CANONICAL_ID_BY_NAME.get(normName) || CANONICAL_ID_BY_NAME.get(rawName) || '';
    const candidateKeys = [];
    const addKey = (k) => {
      if (k && !candidateKeys.includes(k)) candidateKeys.push(k);
    };
    if (isUser) {
      addKey('__user__');
      for (const alias of HERO_ALIAS_KEYS) addKey(alias);
      if (heroContext?.heroName) addKey(heroContext.heroName);
    }
    addKey(rawName);
    if (!isUser) {
      addKey(normName);
      if (canonicalId) addKey(canonicalId);
    }

    const fallbackUrl = buildXianxiaCrestSvgDataUri(rawName || (isUser ? '道' : '灵'), {
      isUser,
      isDaolv: Boolean(charMeta.isDaolv),
    });

    const knownNames = getAllKnownNames();

    const pickFromMap = (mapObj, sourceType, sourceLabel) => {
      for (const key of candidateKeys) {
        if (!mapObj.has(key)) continue;
        const raw = mapObj.get(key);
        const url = typeof raw === 'object' && raw?.url
          ? raw.url
          : pickBestVariantPortrait(raw, { ...charMeta, name: normName || rawName }, userPortraitPrefs);
        if (url && isValidPortraitSrc(url) && !deadUrlSet.has(url)) {
          if (sourceType !== 'custom') {
            if (isGenericBannerOrCoverPortrait(url, rawName)) continue;
            if (detectConflictingCharacterInAsset(url, rawName, knownNames).conflict) continue;
          }
          return { url, fallbackUrl, sourceType, sourceLabel, matchedKey: key };
        }
      }
      return null;
    };

    // Priority 1: User Custom Portraits (Manual Lightbox Upload / Custom URL Bind)
    const p1 = pickFromMap(customMap, 'custom', '本地自定义');
    if (p1) return p1;

    // Protagonist dedicated priority ladder:
    //   1. Manual Lightbox upload (`customMap` above)
    //   2. Custom Workshop/Settings Male/Female User image-host URL (if customized away from built-in default)
    //   3. Non-placeholder StatusBar / Native / Seed / SillyTavern Persona avatar
    //   4. Built-in Gendered User Default Image-Host URL + 3-CDN multi-source auto-failover
    //      (`cdn.jsdelivr.net` -> `testingcf.jsdelivr.net` -> `raw.githubusercontent.com`)
    //   5. Built-in Ink-Seal SVG Crest Fallback
    if (isUser) {
      const heroGender = String(
        heroContext?.heroGender ?? charMeta?.heroGender ?? charMeta?.gender ?? ''
      ).trim();
      const userChain = buildUserPortraitCandidateChain(heroGender, userDefaultPortraits);
      const genderTag = userChain.isFemale ? '女主默认图床' : '男主默认图床';

      if (
        userChain.isCustomPrimary &&
        userChain.configuredPrimary &&
        !deadUrlSet.has(userChain.configuredPrimary)
      ) {
        return {
          url: userChain.configuredPrimary,
          fallbackUrl,
          sourceType: 'user-default-custom',
          sourceLabel: userChain.isFemale ? '女主自定义图床' : '男主自定义图床',
          matchedKey: rawName || '主角',
          mirrorChain: userChain.candidates,
        };
      }

      const p2CustomUser = pickFromMap(statusBarCustomMap, 'statusbar-custom', '原卡状态栏自定义');
      if (p2CustomUser && !isStDefaultPlaceholderAvatar(p2CustomUser.url)) return p2CustomUser;

      const p2User = pickFromMap(statusBarDbMap, 'statusbar-db', '原卡状态栏库');
      if (p2User && !isStDefaultPlaceholderAvatar(p2User.url)) return p2User;

      const p3User = pickFromMap(nativeApiMap, 'native-api', '道渊原生库');
      if (p3User && !isStDefaultPlaceholderAvatar(p3User.url)) return p3User;

      const p7User = pickFromMap(seedFallbackMap, 'seed', '工坊预置立绘');
      if (p7User && !isStDefaultPlaceholderAvatar(p7User.url)) return p7User;

      const stUserAvatar = resolveStNativeAvatar(true, rawName);
      if (
        stUserAvatar &&
        isValidPortraitSrc(stUserAvatar) &&
        !isStDefaultPlaceholderAvatar(stUserAvatar) &&
        !deadUrlSet.has(stUserAvatar)
      ) {
        return {
          url: stUserAvatar,
          fallbackUrl,
          sourceType: 'st-avatar',
          sourceLabel: '酒馆人设头像',
          matchedKey: rawName || '主角',
        };
      }

      for (let i = 0; i < userChain.candidates.length; i += 1) {
        const candUrl = userChain.candidates[i];
        if (!candUrl || deadUrlSet.has(candUrl)) continue;
        return {
          url: candUrl,
          fallbackUrl,
          sourceType: 'user-default-host',
          sourceLabel: i === 0 ? genderTag : `${genderTag}·备源${i}`,
          matchedKey: rawName || '主角',
          mirrorChain: userChain.candidates,
        };
      }

      return {
        url: fallbackUrl,
        fallbackUrl,
        sourceType: 'fallback',
        sourceLabel: '墨印兜底',
        matchedKey: rawName || '主角',
      };
    }

    // Priority 1B: Original Card StatusBar Custom Portraits (Elevated above default StatusBar DB)
    const p1b = pickFromMap(statusBarCustomMap, 'statusbar-custom', '原卡状态栏自定义');
    if (p1b) return p1b;

    // Priority 2: Original Card StatusBar IndexedDB & Local Cache
    const p2 = pickFromMap(statusBarDbMap, 'statusbar-db', '原卡状态栏库');
    if (p2) return p2;

    // Priority 3A: Daoyuan Native APIs / Card Offline Aliases / CacheStorage
    const p3a = pickFromMap(nativeApiMap, 'native-api', '道渊原生库');
    if (p3a) return p3a;

    // Priority 3B: Hydrated Zero-Decode Original Card IDB Entry (`daoyuan_status_assets` etc.)
    for (const key of candidateKeys) {
      const idbEntry = lazyIdbEntries.find(
        (it) => it.normKey === key || it.key === key
      );
      if (idbEntry) {
        const hydrated = lruHydratedMap.get(idbEntry.id);
        if (hydrated && !deadUrlSet.has(hydrated)) {
          return { url: hydrated, fallbackUrl, sourceType: 'daoyuan-idb', sourceLabel: '原卡本地库', matchedKey: key };
        }
        void hydrateLibraryEntry(idbEntry).then((u) => {
          if (u && !destroyed) bumpRevision('idb-hydrate');
        });
      }
    }

    // Priority 4: Official Daoyuan Image Catalog Cache (`YttriumCarbide/Daoyuan`)
    const p4 = pickFromMap(officialCacheMap, 'official-cache', '道渊官图库');
    if (p4) return p4;

    // Priority 5: Sibling StatusBar Memory Pool
    const p5 = pickFromMap(siblingPoolMap, 'sibling-pool', '状态栏内存池');
    if (p5) return p5;

    // Priority 6: Triple-Gated `#chat` / iframe / ShadowRoot DOM Sniff
    const p6 = pickFromMap(domSniffMap, 'dom-sniff', '楼层立绘嗅探');
    if (p6) return p6;

    // Priority 7: Seed portraits (sandbox presets)
    const p7 = pickFromMap(seedFallbackMap, 'seed', '工坊预置立绘');
    if (p7) return p7;

    // Priority 8: SillyTavern Persona Avatar (Protagonist ONLY; World-Card cover blocked for NPCs)
    const stAvatar = resolveStNativeAvatar(false, rawName);
    if (stAvatar && isValidPortraitSrc(stAvatar) && !deadUrlSet.has(stAvatar)) {
      return {
        url: stAvatar,
        fallbackUrl,
        sourceType: 'st-avatar',
        sourceLabel: '单卡专属立绘',
        matchedKey: rawName,
      };
    }

    return {
      url: fallbackUrl,
      fallbackUrl,
      sourceType: 'fallback',
      sourceLabel: '墨印兜底',
      matchedKey: rawName,
    };
  }

  /**
   * Dead-link self-healer called when any `<img>` fires `error`.
   */
  function evictDeadLocalBlobAndHeal(failedUrl, charMeta = {}, heroContext = {}) {
    if (failedUrl && !isPlaceholderPortraitSrc(failedUrl)) {
      deadUrlSet.add(failedUrl);
      for (const [k, u] of domSniffMap.entries()) {
        if (u === failedUrl) domSniffMap.delete(k);
      }
      for (const [k, u] of lruHydratedMap.entries()) {
        if (u === failedUrl) lruHydratedMap.delete(k);
      }
      rebuildLocalLibraryIndex();
    }
    return resolvePortraitForTarget(charMeta, heroContext);
  }

  async function saveCustomPortraitFile(charKey, file) {
    if (!charKey || !file) throw new Error('Missing character key or image file');
    const encoded = await encodePortraitBlobLosslessAware(file, { nameHint: file.name || charKey });
    await persistCustomRecord(charKey, {
      url: encoded.dataUrl,
      sourceType: encoded.preservedLosslessWebp ? 'custom-webp-lossless' : 'custom-file',
      label: file.name || charKey,
      updatedAt: Date.now(),
    });
    return encoded;
  }

  async function bindCustomPortraitUrl(charKey, rawUrl) {
    const cleanUrl = String(rawUrl || '').trim();
    if (!isValidPortraitSrc(cleanUrl)) {
      throw new Error('请输入有效的 http(s)://、data:image/ 或站点相对图片路径');
    }
    await persistCustomRecord(charKey, {
      url: cleanUrl,
      sourceType: isWebpSource(null, cleanUrl) ? 'custom-url-webp' : 'custom-url',
      label: charKey,
      updatedAt: Date.now(),
    });
    return cleanUrl;
  }

  /**
   * Batch imports either a JSON portrait pack (`{ portraits: { name: url/dataUrl } }`)
   * or a multi-file `FileList` / `File[]` (matching by filename/canonical ID, with 100% lossless WebP passthrough).
   */
  async function importPortraitPack(packInput) {
    let importedCount = 0;
    let losslessWebpCount = 0;

    if (typeof packInput === 'string') {
      const parsed = JSON.parse(packInput);
      const mapObj = parsed?.portraits || parsed?.images || parsed;
      if (!mapObj || typeof mapObj !== 'object') {
        throw new Error('立绘包 JSON 格式无效');
      }
      for (const [k, v] of Object.entries(mapObj)) {
        const url = typeof v === 'string' ? v : v?.url || v?.dataUrl || '';
        if (!isValidPortraitSrc(url)) continue;
        const isWp = isWebpSource(null, url) || isWebpSource(null, k);
        await persistCustomRecord(k, {
          url,
          sourceType: isWp ? 'pack-webp-lossless' : 'pack-json',
          label: k,
          updatedAt: Date.now(),
        });
        importedCount += 1;
        if (isWp) losslessWebpCount += 1;
      }
      return { importedCount, losslessWebpCount };
    }

    const fileArr = Array.from(packInput || []);
    for (const file of fileArr) {
      if (!file) continue;
      if (/\.json$/i.test(file.name || '') || file.type === 'application/json') {
        const text = await file.text();
        const sub = await importPortraitPack(text);
        importedCount += sub.importedCount;
        losslessWebpCount += sub.losslessWebpCount;
        continue;
      }
      const normKey = normalizePortraitAssetKey(file.name || '');
      if (!normKey) continue;
      const encoded = await encodePortraitBlobLosslessAware(file, { nameHint: file.name || normKey });
      await persistCustomRecord(normKey, {
        url: encoded.dataUrl,
        sourceType: encoded.preservedLosslessWebp ? 'pack-webp-lossless' : 'pack-file',
        label: file.name || normKey,
        updatedAt: Date.now(),
      });
      importedCount += 1;
      if (encoded.preservedLosslessWebp) losslessWebpCount += 1;
    }

    return { importedCount, losslessWebpCount };
  }

  function exportPortraitPackJson() {
    const portraits = {};
    for (const [k, rec] of customMap.entries()) {
      if (rec?.url && isValidPortraitSrc(rec.url)) {
        portraits[k] = {
          url: rec.url,
          sourceType: rec.sourceType,
          label: rec.label || k,
        };
      }
    }
    return JSON.stringify(
      {
        format: 'daoyuan-mystic-eye-portrait-pack',
        version: '1.1.0',
        exportedAt: new Date().toISOString(),
        count: Object.keys(portraits).length,
        portraits,
      },
      null,
      2
    );
  }

  function matchesCharacterOwner(item, targetRaw, targetNorm, targetId) {
    if (!item) return false;
    const owner = String(item.ownerName || item.normKey || '').trim();
    const rawKey = String(item.key || '').trim();
    if (targetNorm && (owner === targetNorm || item.normKey === targetNorm)) return true;
    if (targetRaw && (owner === targetRaw || rawKey === targetRaw)) return true;
    if (targetId && (rawKey === targetId || CANONICAL_ID_BY_NAME.get(owner) === targetId)) return true;
    return false;
  }

  /**
   * @param {string} [query]
   * @param {number} [page]
   * @param {number} [pageSize]
   * @param {{ scope?: 'current' | 'inScene' | 'all' | string, targetName?: string, inSceneNames?: string[], themeTag?: string } | null} [filterOpts]
   */
  function queryLocalLibrary(query = '', page = 1, pageSize = 12, filterOpts = null) {
    const q = String(query || '').trim().toLowerCase();
    const optsObj = filterOpts && typeof filterOpts === 'object' ? filterOpts : {};
    const scope =
      optsObj.scope === 'current' || optsObj.scope === 'inScene' || optsObj.scope === 'all'
        ? optsObj.scope
        : 'all';
    const targetRaw = String(optsObj.targetName || '').trim();
    const targetNorm = targetRaw ? normalizePortraitAssetKey(targetRaw) : '';
    const targetId = CANONICAL_ID_BY_NAME.get(targetNorm) || CANONICAL_ID_BY_NAME.get(targetRaw) || '';
    const themeFilter = String(optsObj.themeTag || '').trim();

    const inSceneNormSet = new Set();
    if (Array.isArray(optsObj.inSceneNames)) {
      for (const n of optsObj.inSceneNames) {
        const clean = String(n || '').trim();
        if (!clean) continue;
        inSceneNormSet.add(clean);
        const nk = normalizePortraitAssetKey(clean);
        if (nk) inSceneNormSet.add(nk);
      }
    }

    const currentItems = targetRaw
      ? localLibIndex.filter((it) => matchesCharacterOwner(it, targetRaw, targetNorm, targetId))
      : [];
    const inSceneItems =
      inSceneNormSet.size > 0
        ? localLibIndex.filter((it) => inSceneNormSet.has(it.ownerName || it.normKey) || inSceneNormSet.has(it.key))
        : [];
    const allItems = localLibIndex;

    const scopedPool =
      scope === 'current' ? currentItems : scope === 'inScene' ? inSceneItems : allItems;

    const themeSet = new Set();
    for (const it of scopedPool) {
      if (it.themeTag) themeSet.add(it.themeTag);
    }
    const availableThemes = Array.from(themeSet);

    let filtered = scopedPool;
    if (themeFilter && themeFilter !== '全部') {
      filtered = filtered.filter((it) => it.themeTag === themeFilter);
    }
    if (q) {
      filtered = filtered.filter((it) => {
        const hay = `${it.labelHint || ''} ${it.ownerName || ''} ${it.themeTag || ''} ${it.key || ''} ${it.normKey || ''} ${CANONICAL_ID_BY_NAME.get(it.normKey) || ''}`.toLowerCase();
        return hay.includes(q);
      });
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
    const start = (safePage - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      page: safePage,
      totalPages,
      total,
      scope,
      scopeCounts: {
        current: currentItems.length,
        inScene: inSceneItems.length,
        all: allItems.length,
      },
      availableThemes,
    };
  }

  function countDistinctCanonicalKeys(mapObj) {
    const uniq = new Set();
    for (const k of mapObj.keys()) {
      uniq.add(normalizePortraitAssetKey(k) || k);
    }
    return uniq.size;
  }

  async function rescanAllPortraitSources(allowRemote = true) {
    const prevTotal = localLibIndex.length;
    await loadCustomPortraitsFromIdb();
    // Auto-evict dirty cross-character / world-cover bindings before rebuilding index
    const cleanRes = await cleanDirtyPortraitCaches({ evictSharedDuplicates: false });

    if (autoSniff) {
      await scanDaoyuanNativePortraitApis();
      scanSiblingStatusBarMemoryPortraits();
      await sniffFloorMvuStatusBarPortraits();
      if (allowRemote) {
        await fetchOfficialImagesWithFallback(officialCacheMap.size === 0);
      }
    }

    rebuildLocalLibraryIndex();
    bumpRevision('rescan');

    lastScanReport = {
      statusBarDbCount:
        countDistinctCanonicalKeys(statusBarCustomMap) +
        countDistinctCanonicalKeys(statusBarDbMap) +
        lazyIdbEntries.length,
      officialCatalogCount: countDistinctCanonicalKeys(officialCacheMap),
      siblingPoolCount: countDistinctCanonicalKeys(siblingPoolMap),
      domSniffCount: domSniffMap.size,
      customCount: countDistinctCanonicalKeys(customMap),
      evictedDirtyCount: cleanRes.evictedCount,
      newlyMatchedCount: Math.max(0, localLibIndex.length - prevTotal),
      totalIndexed: localLibIndex.length,
      portraitRev,
    };
    return { ...lastScanReport };
  }

  function handleExternalPortraitEvent() {
    if (destroyed) return;
    void rescanAllPortraitSources(false);
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    await rescanAllPortraitSources(false);
    // Non-blocking remote official catalog warm-up when local official cache is empty
    if (autoSniff && officialCacheMap.size === 0 && !opts.disableRemoteFetch) {
      void fetchOfficialImagesWithFallback(true).then((fetched) => {
        if (fetched && !destroyed) {
          rebuildLocalLibraryIndex();
          lastScanReport.officialCatalogCount = countDistinctCanonicalKeys(officialCacheMap);
          lastScanReport.totalIndexed = localLibIndex.length;
          bumpRevision('official-fetch');
        }
      });
    }
    try {
      win?.addEventListener?.('daoyuan_images_changed', handleExternalPortraitEvent);
      win?.addEventListener?.('daoyuan_portraits_changed', handleExternalPortraitEvent);
    } catch {
      // ignore
    }
  }

  function destroy() {
    destroyed = true;
    listeners.clear();
    try {
      win?.removeEventListener?.('daoyuan_images_changed', handleExternalPortraitEvent);
      win?.removeEventListener?.('daoyuan_portraits_changed', handleExternalPortraitEvent);
    } catch {
      // ignore
    }
  }

  return {
    init,
    destroy,
    getPortraitRevision: () => portraitRev,
    getLastScanReport: () => ({ ...lastScanReport }),
    setKnownCharacterNames,
    cleanDirtyPortraitCaches,
    onPortraitChange: (cb) => {
      if (typeof cb === 'function') listeners.add(cb);
      return () => listeners.delete(cb);
    },
    resolvePortraitForTarget,
    evictDeadLocalBlobAndHeal,
    saveCustomPortraitFile,
    bindCustomPortraitUrl,
    deleteCustomPortrait,
    importPortraitPack,
    exportPortraitPackJson,
    queryLocalLibrary,
    hydrateLibraryEntry,
    rescanAllPortraitSources,
    setSeedPortraits: (mapObj) => {
      seedFallbackMap.clear();
      if (mapObj && typeof mapObj === 'object') {
        for (const [k, v] of Object.entries(mapObj)) {
          if (typeof v === 'string' && isValidPortraitSrc(v)) {
            seedFallbackMap.set(k, v);
            const nk = normalizePortraitAssetKey(k);
            if (nk) seedFallbackMap.set(nk, v);
          }
        }
      }
      rebuildLocalLibraryIndex();
      bumpRevision('seed-update');
    },
    setUserDefaultPortraits: (partial) => {
      const next = normalizeUserDefaultPortraitsConfig({
        ...userDefaultPortraits,
        ...(partial && typeof partial === 'object' ? partial : {}),
      });
      if (next.male !== userDefaultPortraits.male || next.female !== userDefaultPortraits.female) {
        deadUrlSet.delete(next.male);
        deadUrlSet.delete(next.female);
        userDefaultPortraits = next;
        bumpRevision('user-default-portraits');
      }
      return { ...userDefaultPortraits };
    },
    getUserDefaultPortraits: () => ({ ...userDefaultPortraits }),
    resetUserDefaultPortraits: () => {
      userDefaultPortraits = {
        male: DEFAULT_USER_MALE_PORTRAIT_URL,
        female: DEFAULT_USER_FEMALE_PORTRAIT_URL,
      };
      for (const u of [...DEFAULT_USER_MALE_PORTRAIT_MIRRORS, ...DEFAULT_USER_FEMALE_PORTRAIT_MIRRORS]) {
        deadUrlSet.delete(u);
      }
      bumpRevision('user-default-portraits-reset');
      return { ...userDefaultPortraits };
    },
    getCustomCount: () => countDistinctCanonicalKeys(customMap),
  };
}
