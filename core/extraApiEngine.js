/**
 * Independent Sidecar Model Analysis Engine (`extraApiEngine.js`) for 《道渊 5.5》.
 *
 * Capabilities & Safety Redlines:
 *  - Four channels:
 *    1) 'st-native' (TavernHelper.generateRaw `{ ordered_prompts, should_stream: false }` / Mode 3 `TavernHelper.generate`)
 *    2) 'openai' (OpenAI-compatible `/v1/chat/completions`)
 *    3) 'gemini' (Gemini REST `generateContent`)
 *    4) 'vertex' (Google Vertex AI Native `generateContent` — ZERO OpenAI conversion!
 *       Supports Express Mode API Key + Standard GCP Project Mode with `global` strictly routed to
 *       `aiplatform.googleapis.com` (NEVER `global-aiplatform.googleapis.com`), regional endpoints,
 *       custom native Vertex reverse proxy, Access Token, AND zero-dependency Web Crypto RS256
 *       Service Account JWT -> OAuth2 Bearer Token exchange with in-memory expiry cache!)
 *  - Gemini 3.6+ / Gemini 4 Thinking Model Anti-400 Guard:
 *    - Normalizes systemInstruction + strict user/model alternation via `normalizeMessagesForGeminiOrVertex`.
 *    - Filters `part.thought === true` while preserving non-thought text parts (including `thoughtSignature` parts).
 *    - If user manually enabled a trailing `assistant`/`model` prefill and Vertex/Gemini returns HTTP 400,
 *      strips the trailing `model` turn and retries ONCE (never loops on ordinary 400s).
 *  - Decoupled Live Connectivity Probe (`testConnection()`): sends a tiny plain-text probe
 *    (`请仅回复：灵枢连通正常`) across ALL 4 providers and treats any non-empty text reply as success
 *    (never runs `parseExtraModelSidecarOutput` on probe output!).
 *  - Default timeout is 180 seconds (`timeoutSec = 180`).
 *  - All secrets (`apiKey`, `vertexAccessToken`, `vertexServiceAccountJson`) are strictly kept in local
 *    extension storage, never logged, and scrubbed on export/public read.
 *  - Zero npm/Node dependencies (100% isomorphic browser + Node unit test runtime).
 */

import {
  assembleExtraModelMessages,
  buildImmediateL2ActionMessages,
  buildMode3NativeGeneratePayload,
  normalizeMessagesForGeminiOrVertex,
  normalizePromptManagerConfig,
} from './promptManager.js';
import {
  normalizeParsedSidecarPayload,
  parseMysticEyeSidecarFromText,
  repairLooseJsonString,
  safeVal,
} from './s012Protocol.js';

export const DEFAULT_EXTRA_API_TIMEOUT_SEC = 180;
export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
export const DEFAULT_VERTEX_GLOBAL_HOST = 'https://aiplatform.googleapis.com';
export const DEFAULT_VERTEX_MODEL = 'gemini-2.5-flash';
export const CURATED_VERTEX_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-3-flash-preview',
  'gemini-3-pro-preview',
];

const VERTEX_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
let extraAnalysisReqSeq = 0;
const VERTEX_OAUTH_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';

const VALID_PROVIDERS = ['st-native', 'openai', 'gemini', 'vertex'];

export const DEFAULT_EXTRA_API_CONFIG = {
  enabled: false,
  provider: 'st-native', // 'st-native' | 'openai' | 'gemini' | 'vertex'
  baseUrl: '',
  apiKey: '',
  model: '',
  autoParseOnMissing: false,
  timeoutSec: DEFAULT_EXTRA_API_TIMEOUT_SEC,
  // Vertex AI Native fields
  vertexAuthMode: 'express', // 'express' | 'gcp'
  vertexMode: 'express', // alias for UI parity
  vertexProjectId: '',
  vertexLocation: 'global',
  vertexAuthType: 'service-account', // 'service-account' | 'access-token'
  vertexServiceAccountJson: '',
  vertexAccessToken: '',
};

const VERTEX_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'OFF' },
  { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'OFF' },
];

const GEMINI_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'BLOCK_NONE' },
];

/**
 * Normalizes and validates persisted `extraApi` config with safe bounds.
 * @param {any} raw
 */
export function normalizeExtraApiConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawProv = String(src.provider || '').trim();
  const provider = VALID_PROVIDERS.includes(rawProv) ? rawProv : 'st-native';
  const parsedTimeout = Number(src.timeoutSec);
  const timeoutSec = Number.isFinite(parsedTimeout)
    ? Math.max(15, Math.min(600, Math.round(parsedTimeout)))
    : DEFAULT_EXTRA_API_TIMEOUT_SEC;
  const rawVxMode = String(src.vertexMode || src.vertexAuthMode || '').trim();
  const vertexAuthMode = rawVxMode === 'gcp' ? 'gcp' : 'express';
  const vertexAuthType =
    src.vertexAuthType === 'access-token' ? 'access-token' : 'service-account';
  const vertexLocation =
    typeof src.vertexLocation === 'string' && src.vertexLocation.trim()
      ? src.vertexLocation.trim()
      : 'global';

  return {
    enabled: Boolean(src.enabled),
    provider,
    baseUrl: typeof src.baseUrl === 'string' ? src.baseUrl.trim() : '',
    apiKey: typeof src.apiKey === 'string' ? src.apiKey.trim() : '',
    model: typeof src.model === 'string' ? src.model.trim() : '',
    autoParseOnMissing: Boolean(src.autoParseOnMissing),
    timeoutSec,
    vertexAuthMode,
    vertexMode: vertexAuthMode,
    vertexProjectId:
      typeof src.vertexProjectId === 'string' ? src.vertexProjectId.trim() : '',
    vertexLocation,
    vertexAuthType,
    vertexServiceAccountJson:
      typeof src.vertexServiceAccountJson === 'string'
        ? src.vertexServiceAccountJson.trim()
        : '',
    vertexAccessToken:
      typeof src.vertexAccessToken === 'string' ? src.vertexAccessToken.trim() : '',
  };
}

/**
 * Returns an export/public-safe copy of `extraApi` config with ALL secrets scrubbed.
 * @param {any} raw
 */
export function sanitizeExtraApiForPublic(raw) {
  const norm = normalizeExtraApiConfig(raw);
  const hasSa = norm.vertexServiceAccountJson.length > 0;
  return {
    enabled: norm.enabled,
    provider: norm.provider,
    baseUrl: norm.baseUrl,
    hasApiKey: norm.apiKey.length > 0,
    apiKey: '',
    model: norm.model,
    autoParseOnMissing: norm.autoParseOnMissing,
    timeoutSec: norm.timeoutSec,
    vertexAuthMode: norm.vertexAuthMode,
    vertexMode: norm.vertexAuthMode,
    vertexProjectId: norm.vertexProjectId,
    vertexLocation: norm.vertexLocation,
    vertexAuthType: norm.vertexAuthType,
    hasServiceAccount: hasSa,
    hasVertexServiceAccount: hasSa,
    vertexServiceAccountJson: '',
    hasVertexAccessToken: norm.vertexAccessToken.length > 0,
    vertexAccessToken: '',
  };
}

/**
 * Returns a concise human-readable channel label for tooltips and status banners.
 * @param {string} provider
 */
export function getExtraApiProviderLabel(provider) {
  switch (String(provider || '').trim()) {
    case 'openai':
      return 'OpenAI 兼容 (openai)';
    case 'gemini':
      return 'Gemini 原生 (gemini)';
    case 'vertex':
      return 'Vertex AI 原生 (vertex)';
    case 'st-native':
    default:
      return '酒馆原生 (st-native)';
  }
}

/**
 * Validates whether an `extraApi` config satisfies the minimum real dispatch requirements
 * of its chosen provider without blocking legitimate keyless local/proxy setups:
 *  - `st-native`: always ready
 *  - `openai`: requires non-empty `baseUrl` and `model` (keyless local Ollama/LM Studio/proxy allowed)
 *  - `gemini`: requires non-empty `apiKey` when using default official endpoint (custom proxy `baseUrl` allows empty key)
 *  - `vertex`:
 *      * `express`: requires non-empty `apiKey` unless a custom proxy `baseUrl` is configured
 *      * `gcp`: requires `projectId` (or `project_id` embedded inside `vertexServiceAccountJson`)
 *               plus valid auth credential (`vertexServiceAccountJson` or `vertexAccessToken`/`apiKey`)
 *
 * @param {any} rawCfg
 * @returns {{ ready: boolean, provider: string, missingFields: string[], reason: string }}
 */
export function validateExtraApiCredentials(rawCfg) {
  const cfg = normalizeExtraApiConfig(rawCfg);
  const missingFields = [];

  if (cfg.provider === 'st-native') {
    return { ready: true, provider: 'st-native', missingFields: [], reason: '' };
  }

  if (cfg.provider === 'openai') {
    if (!cfg.baseUrl) missingFields.push('接口地址 Base URL');
    if (!cfg.model) missingFields.push('模型名称');
    if (missingFields.length > 0) {
      return {
        ready: false,
        provider: 'openai',
        missingFields,
        reason: `OpenAI 兼容通道缺少必填项：${missingFields.join('、')}，已保持「随 AI 直出」，请先在「⚙ 枢机」完成配置`,
      };
    }
    return { ready: true, provider: 'openai', missingFields: [], reason: '' };
  }

  if (cfg.provider === 'gemini') {
    if (!cfg.apiKey && !cfg.baseUrl) {
      missingFields.push('Gemini API Key（或自定义反代 Base URL）');
      return {
        ready: false,
        provider: 'gemini',
        missingFields,
        reason: 'Gemini 原生通道缺少 API Key（官方地址必填；如使用免密反代请填写 Base URL），已保持「随 AI 直出」',
      };
    }
    return { ready: true, provider: 'gemini', missingFields: [], reason: '' };
  }

  if (cfg.provider === 'vertex') {
    if (cfg.vertexAuthMode === 'express') {
      if (!cfg.apiKey && !cfg.baseUrl) {
        missingFields.push('Vertex Express API Key（或自定义原生反代 Base URL）');
        return {
          ready: false,
          provider: 'vertex',
          missingFields,
          reason: 'Vertex AI Express 模式缺少 API Key（如使用免密原生反代请填写 Base URL），已保持「随 AI 直出」',
        };
      }
      return { ready: true, provider: 'vertex', missingFields: [], reason: '' };
    }

    // Standard GCP Project Mode
    let effectiveProjectId = cfg.vertexProjectId;
    if (cfg.vertexAuthType === 'service-account') {
      if (!cfg.vertexServiceAccountJson) {
        missingFields.push('Service Account JSON');
      } else {
        try {
          const parsedSa = parseVertexServiceAccountJson(cfg.vertexServiceAccountJson);
          if (!effectiveProjectId && parsedSa.projectId) {
            effectiveProjectId = parsedSa.projectId;
          }
        } catch (err) {
          missingFields.push(err?.message || '合法的 Service Account JSON');
        }
      }
    } else {
      const tok = cfg.vertexAccessToken || cfg.apiKey;
      if (!tok) {
        missingFields.push('OAuth2 Access Token');
      }
    }
    if (!effectiveProjectId) {
      missingFields.push('GCP Project ID');
    }
    if (missingFields.length > 0) {
      return {
        ready: false,
        provider: 'vertex',
        missingFields,
        reason: `Vertex AI 标准 GCP 模式缺少必填项：${missingFields.join('、')}，已保持「随 AI 直出」`,
      };
    }
    return { ready: true, provider: 'vertex', missingFields: [], reason: '' };
  }

  return { ready: true, provider: cfg.provider, missingFields: [], reason: '' };
}

function normalizeVertexHostOrigin(rawBaseUrl, vertexAuthMode, vertexLocation) {
  const trimmed = String(rawBaseUrl || '').trim();
  if (trimmed) {
    let host = trimmed.replace(/\/+$/, '');
    // Strip accidental Vertex path segments if user pasted a full endpoint URL
    host = host.replace(/\/v1(?:beta1)?\/(?:projects\/[^?#]+|publishers\/[^?#]+)(?:\?.*)?$/i, '');
    host = host.replace(/\/v1(?:beta1)?$/i, '');
    host = host.replace(/\/+$/, '');
    return host;
  }
  if (vertexAuthMode === 'gcp') {
    const loc = String(vertexLocation || 'global').trim().toLowerCase() || 'global';
    // CRITICAL: `global` MUST route strictly to `https://aiplatform.googleapis.com` (NEVER `global-aiplatform.googleapis.com`)
    if (loc === 'global') return DEFAULT_VERTEX_GLOBAL_HOST;
    return `https://${loc}-aiplatform.googleapis.com`;
  }
  return DEFAULT_VERTEX_GLOBAL_HOST;
}

/**
 * Smartly normalizes user-entered `baseUrl` for OpenAI, Gemini, or Vertex AI native APIs,
 * preventing duplicate `/v1/v1/` or `/v1beta/v1beta/` 404 paths.
 *
 * @param {'openai' | 'gemini' | 'vertex' | 'st-native'} provider
 * @param {string} rawBaseUrl
 * @param {{ vertexAuthMode?: 'express' | 'gcp', vertexLocation?: string }} [vertexOpts]
 * @returns {string}
 */
export function normalizeApiBaseUrl(provider, rawBaseUrl, vertexOpts = {}) {
  const trimmed = String(rawBaseUrl || '').trim();
  if (provider === 'st-native') return '';

  if (provider === 'vertex') {
    const mode =
      (vertexOpts?.vertexMode || vertexOpts?.vertexAuthMode) === 'gcp' ? 'gcp' : 'express';
    return normalizeVertexHostOrigin(trimmed, mode, vertexOpts?.vertexLocation || 'global');
  }

  if (provider === 'gemini') {
    let base = trimmed || DEFAULT_GEMINI_BASE_URL;
    base = base.replace(/\/+$/, '');
    base = base.replace(/\/models(?:\/[^/?#]+(?::[a-zA-Z]+)?)?(?:\?.*)?$/i, '');
    base = base.replace(/\/+$/, '');
    base = base.replace(/(\/v1beta)(\/v1beta)+$/i, '$1');
    base = base.replace(/(\/v1)(\/v1)+$/i, '$1');
    if (!/\/v1(?:beta)?$/i.test(base)) {
      base = `${base}/v1beta`;
    }
    return base;
  }

  // OpenAI-compatible endpoint normalization
  if (!trimmed) return '';
  let base = trimmed.replace(/\/+$/, '');
  base = base.replace(/\/(?:chat\/completions|completions|models)(?:\?.*)?$/i, '');
  base = base.replace(/\/+$/, '');
  base = base.replace(/(\/v1)(\/v1)+$/i, '$1');
  if (!/\/v1$/i.test(base)) {
    base = `${base}/v1`;
  }
  return base;
}

/**
 * Derives exact chat & models URLs from provider + rawBaseUrl + model name (+ Vertex options).
 * @param {'openai' | 'gemini' | 'vertex' | 'st-native'} provider
 * @param {string} rawBaseUrl
 * @param {string} [modelName]
 * @param {{ vertexMode?: 'express' | 'gcp', vertexAuthMode?: 'express' | 'gcp', vertexProjectId?: string, vertexLocation?: string }} [vertexOpts]
 */
export function buildProviderEndpoints(provider, rawBaseUrl, modelName = '', vertexOpts = {}) {
  const normalizedBase = normalizeApiBaseUrl(provider, rawBaseUrl, vertexOpts);
  if (provider === 'st-native') {
    return { normalizedBase: '', chatUrl: '', modelsUrl: '' };
  }

  if (provider === 'vertex') {
    const authMode =
      (vertexOpts?.vertexMode || vertexOpts?.vertexAuthMode) === 'gcp' ? 'gcp' : 'express';
    const cleanModel = String(modelName || DEFAULT_VERTEX_MODEL)
      .trim()
      .replace(/^(?:publishers\/google\/)?models\//i, '');
    if (authMode === 'gcp') {
      const projectId = String(vertexOpts?.vertexProjectId || '').trim();
      const location = String(vertexOpts?.vertexLocation || 'global').trim() || 'global';
      if (!projectId) {
        return { normalizedBase, chatUrl: '', modelsUrl: '' };
      }
      const prefix = `${normalizedBase}/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models`;
      return {
        normalizedBase,
        chatUrl: `${prefix}/${encodeURIComponent(cleanModel)}:generateContent`,
        modelsUrl: prefix,
      };
    }
    // Express Mode
    const prefix = `${normalizedBase}/v1/publishers/google/models`;
    return {
      normalizedBase,
      chatUrl: `${prefix}/${encodeURIComponent(cleanModel)}:generateContent`,
      modelsUrl: prefix,
    };
  }

  if (provider === 'gemini') {
    const cleanModel = String(modelName || 'gemini-2.5-flash')
      .trim()
      .replace(/^models\//i, '');
    return {
      normalizedBase,
      chatUrl: `${normalizedBase}/models/${encodeURIComponent(cleanModel)}:generateContent`,
      modelsUrl: `${normalizedBase}/models`,
    };
  }

  if (!normalizedBase) {
    return { normalizedBase: '', chatUrl: '', modelsUrl: '' };
  }
  return {
    normalizedBase,
    chatUrl: `${normalizedBase}/chat/completions`,
    modelsUrl: `${normalizedBase}/models`,
  };
}

// ================= Zero-Dependency Web Crypto RS256 Service Account JWT Signer =================

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function stringToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  return bytesToBase64Url(bytes);
}

function pemPrivateKeyToArrayBuffer(pem) {
  const clean = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  if (!clean) throw new Error('Service Account JSON 缺少合法的 private_key');
  const binStr =
    typeof atob === 'function'
      ? atob(clean)
      : Buffer.from(clean, 'base64').toString('binary');
  const out = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    out[i] = binStr.charCodeAt(i);
  }
  return out.buffer;
}

/**
 * Parses and validates a GCP Service Account JSON string.
 */
export function parseVertexServiceAccountJson(rawJson) {
  let obj = null;
  try {
    obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  } catch {
    throw new Error('Service Account JSON 格式无效，请粘贴完整的 GCP 密钥文件内容');
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('Service Account JSON 必须是对象');
  }
  const clientEmail = String(obj.client_email || '').trim();
  const privateKey = String(obj.private_key || '').trim();
  const projectId = String(obj.project_id || '').trim();
  const tokenUri = String(obj.token_uri || VERTEX_OAUTH_TOKEN_URL).trim() || VERTEX_OAUTH_TOKEN_URL;
  if (!clientEmail || !privateKey) {
    throw new Error('Service Account JSON 缺少 client_email 或 private_key 字段');
  }
  return { clientEmail, privateKey, projectId, tokenUri };
}

/**
 * Mints a signed RS256 JWT assertion for GCP OAuth2 exchange using native Web Crypto `crypto.subtle`
 * (zero npm dependencies; works identically in browsers & Node 18+).
 */
export async function mintVertexJwtFromServiceAccount(saInput, nowSec = Math.floor(Date.now() / 1000)) {
  const sa =
    saInput && typeof saInput === 'object' && saInput.clientEmail && saInput.privateKey
      ? saInput
      : parseVertexServiceAccountJson(saInput);
  const subtle = globalThis?.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前环境缺少 Web Crypto (crypto.subtle)，无法签发 Service Account JWT');
  }

  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: sa.clientEmail,
    sub: sa.clientEmail,
    scope: VERTEX_OAUTH_SCOPE,
    aud: sa.tokenUri || VERTEX_OAUTH_TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600,
  };

  const signingInput = `${stringToBase64Url(JSON.stringify(header))}.${stringToBase64Url(JSON.stringify(payload))}`;
  const keyBuf = pemPrivateKeyToArrayBuffer(sa.privateKey);
  const cryptoKey = await subtle.importKey(
    'pkcs8',
    keyBuf,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;
}

const standaloneVertexOAuthCache = new Map();

/**
 * Exchanges a GCP Service Account JSON for an OAuth2 Bearer access token using native Web Crypto RS256,
 * caching the token in memory until 2 minutes prior to expiry.
 */
export async function mintVertexOAuthAccessTokenFromServiceAccount(
  saInput,
  fetchFn = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
  timeoutMs = 20_000
) {
  const sa =
    saInput && typeof saInput === 'object' && saInput.clientEmail && saInput.privateKey
      ? saInput
      : parseVertexServiceAccountJson(saInput);
  const cacheKey = `${sa.clientEmail}::${sa.tokenUri}`;
  const nowMs = Date.now();
  const cached = standaloneVertexOAuthCache.get(cacheKey);
  if (cached && cached.accessToken && cached.expiresAtMs - nowMs > 120_000) {
    return cached.accessToken;
  }
  if (!fetchFn) {
    throw new Error('当前运行环境不支持 fetch，无法换取 Vertex OAuth2 令牌');
  }
  const assertion = await mintVertexJwtFromServiceAccount(sa);
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  }).toString();

  const res = await fetchWithTimeout(
    fetchFn,
    sa.tokenUri || VERTEX_OAUTH_TOKEN_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    },
    timeoutMs
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Vertex OAuth2 换取令牌失败 (HTTP ${res.status}): ${errText.slice(0, 160)}`);
  }
  const json = await res.json();
  const accessToken = String(json?.access_token || '').trim();
  if (!accessToken) {
    throw new Error('Vertex OAuth2 返回缺少 access_token');
  }
  const expiresInSec = Math.max(60, Number(json?.expires_in) || 3600);
  standaloneVertexOAuthCache.set(cacheKey, {
    accessToken,
    expiresAtMs: nowMs + expiresInSec * 1000,
  });
  return accessToken;
}

function hasValidSidecarPayload(parsed) {
  if (!parsed || typeof parsed !== 'object') return false;
  return (
    Object.keys(parsed.在场 || {}).length > 0 ||
    Object.keys(parsed.气运补全 || {}).length > 0 ||
    Object.keys(parsed.ext_panels || {}).length > 0 ||
    Object.keys(parsed.l2Widgets || {}).length > 0 ||
    Object.keys(parsed.userSystems || {}).length > 0
  );
}

function tryParseBareWidgetJson(text) {
  if (!text || typeof text !== 'string') return null;
  const candidates = [text];
  const repaired = repairLooseJsonString(text);
  if (repaired && repaired !== text) candidates.push(repaired);
  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed) ? parsed.length > 0 : Object.keys(parsed).length > 0) {
          return parsed;
        }
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * Strips `<think>...</think>`, `<thought>...</thought>`, and markdown code fences,
 * then parses and validates `<MysticEyeData>` OR bare JSON object/array sidecar payloads safely
 * (supporting `在场`, `气运补全`, `ext_panels`, `l2Widgets`, `userSystems`, and JSON Patch arrays).
 * When `opts.targetWidgetId` is provided (single-widget `{ immediate: true }` call) and the model
 * omitted the outer `l2Widgets` wrapper to return a bare business JSON object or array
 * (e.g. `{"replies":[...]}`, `{"daoqu-yudie":{...}}`, or `[{"char::苏晚晴":{...}}]`),
 * unwraps/normalizes cleanly WITHOUT ever double-wrapping `l2Widgets[id][id]`.
 * @param {string} rawText
 * @param {{ targetWidgetId?: string }} [opts]
 */
export function parseExtraModelSidecarOutput(rawText, opts = {}) {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/<thought\b[^>]*>[\s\S]*?<\/thought>/gi, '')
    .replace(/<think\b[^>]*>[\s\S]*$/gi, '')
    .replace(/```(?:json|xml|html)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();

  if (!cleaned) return null;

  const targetWidgetId = String(opts?.targetWidgetId || '').trim();
  const parseOpts = targetWidgetId ? { targetWidgetId } : {};

  const wrapped =
    cleaned.includes('<MysticEyeData') ||
    cleaned.includes('<UpdateVariable') ||
    cleaned.includes('<json_patch')
      ? cleaned
      : `<MysticEyeData>${cleaned}</MysticEyeData>`;
  const parsed = parseMysticEyeSidecarFromText(wrapped, parseOpts);
  if (hasValidSidecarPayload(parsed)) {
    return parsed;
  }

  const startBrace = cleaned.indexOf('{');
  const endBrace = cleaned.lastIndexOf('}');
  const startBracket = cleaned.indexOf('[');
  const endBracket = cleaned.lastIndexOf(']');
  let slice = '';
  if (startBracket >= 0 && endBracket > startBracket && (startBrace < 0 || startBracket < startBrace)) {
    slice = cleaned.slice(startBracket, endBracket + 1);
  } else if (startBrace >= 0 && endBrace > startBrace) {
    slice = cleaned.slice(startBrace, endBrace + 1);
  }
  if (slice) {
    const secondTry = parseMysticEyeSidecarFromText(`<MysticEyeData>${slice}</MysticEyeData>`, parseOpts);
    if (hasValidSidecarPayload(secondTry)) {
      return secondTry;
    }
  }

  // Single-widget immediate fallback: bare business JSON object or array without outer `l2Widgets` envelope
  // Strictly prevents `l2Widgets[id][id]` double-wrapping if `bareJson.l2Widgets` or `bareJson[targetWidgetId]` already exists.
  if (targetWidgetId) {
    const bareJson = tryParseBareWidgetJson(cleaned) || (slice ? tryParseBareWidgetJson(slice) : null);
    if (bareJson) {
      if (Array.isArray(bareJson)) {
        const normalizedArr = normalizeParsedSidecarPayload(bareJson, { targetWidgetId });
        if (hasValidSidecarPayload(normalizedArr)) {
          return normalizedArr;
        }
        const merged = {};
        for (const item of bareJson) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          if (item[targetWidgetId] && typeof item[targetWidgetId] === 'object' && !Array.isArray(item[targetWidgetId])) {
            Object.assign(merged, item[targetWidgetId]);
          } else {
            Object.assign(merged, item);
          }
        }
        if (Object.keys(merged).length > 0) {
          return {
            在场: {},
            气运补全: {},
            ext_panels: {},
            l2Widgets: { [targetWidgetId]: merged },
            userSystems: {},
          };
        }
        return null;
      }

      if (bareJson.l2Widgets && typeof bareJson.l2Widgets === 'object' && !Array.isArray(bareJson.l2Widgets)) {
        return {
          在场: bareJson.在场 && typeof bareJson.在场 === 'object' && !Array.isArray(bareJson.在场) ? bareJson.在场 : {},
          气运补全: bareJson.气运补全 && typeof bareJson.气运补全 === 'object' ? bareJson.气运补全 : {},
          ext_panels: bareJson.ext_panels && typeof bareJson.ext_panels === 'object' ? bareJson.ext_panels : {},
          l2Widgets: bareJson.l2Widgets,
          userSystems: bareJson.userSystems && typeof bareJson.userSystems === 'object' ? bareJson.userSystems : {},
        };
      }
      const unwrappedTargetPayload =
        bareJson[targetWidgetId] &&
        typeof bareJson[targetWidgetId] === 'object' &&
        !Array.isArray(bareJson[targetWidgetId])
          ? bareJson[targetWidgetId]
          : bareJson;
      return {
        在场: {},
        气运补全: {},
        ext_panels: {},
        l2Widgets: { [targetWidgetId]: unwrappedTargetPayload },
        userSystems: {},
      };
    }
  }
  return null;
}

/**
 * Invokes SillyTavern's silent generation channel WITHOUT ever touching the main chat composer DOM,
 * invoking `/trigger`, calling `generate('normal')`, or pushing a new chat floor.
 * Priority: `TavernHelper.generateRaw` -> `SillyTavern.getContext().generateQuietPrompt` -> `stContext.generateRaw`.
 * @param {{ messages?: Array<{ role: string, content: string }>, tavernHelper?: any, stContext?: any, timeoutMs?: number, signal?: AbortSignal | null }} [opts]
 */
export async function invokeSilentStGeneration({
  messages = [],
  tavernHelper = null,
  stContext = null,
  timeoutMs = 120_000,
  signal = null,
} = {}) {
  const win = typeof window !== 'undefined' ? window : globalThis;
  const th = tavernHelper || win?.TavernHelper || null;
  const ctx = stContext || win?.SillyTavern?.getContext?.() || null;

  const withTimeout = async (promise) => {
    let timer = null;
    let onAbort = null;
    try {
      if (signal?.aborted) {
        const abortErr = new Error('已手动中止当前请求');
        abortErr.name = 'ManualAbortError';
        abortErr.isManualAbort = true;
        throw abortErr;
      }
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`静默推演请求超时 (${Math.max(1, Math.round(timeoutMs / 1000))}s)`)),
            timeoutMs
          );
          if (signal) {
            onAbort = () => {
              const abortErr = new Error('已手动中止当前请求');
              abortErr.name = 'ManualAbortError';
              abortErr.isManualAbort = true;
              reject(abortErr);
            };
            signal.addEventListener?.('abort', onAbort, { once: true });
          }
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
      if (signal && onAbort) {
        signal.removeEventListener?.('abort', onAbort);
      }
    }
  };

  // Priority 1: TavernHelper.generateRaw({ ordered_prompts, should_stream: false })
  if (typeof th?.generateRaw === 'function') {
    const res = await withTimeout(
      th.generateRaw({
        ordered_prompts: messages,
        should_stream: false,
      })
    );
    return { text: String(res ?? '').trim(), channel: 'TavernHelper.generateRaw' };
  }

  // Priority 2: SillyTavern.getContext().generateQuietPrompt
  if (typeof ctx?.generateQuietPrompt === 'function') {
    const flat = flattenMessagesToSystemAndUser(messages);
    const quietPrompt = [flat.systemPrompt, flat.prompt].filter(Boolean).join('\n\n');
    let res;
    if (ctx.generateQuietPrompt.length >= 2) {
      res = await withTimeout(ctx.generateQuietPrompt(quietPrompt, false, false));
    } else {
      try {
        res = await withTimeout(
          ctx.generateQuietPrompt({
            quietPrompt,
            quietToLoud: false,
            skipWIAN: false,
          })
        );
      } catch (err) {
        if (err instanceof TypeError) {
          res = await withTimeout(ctx.generateQuietPrompt(quietPrompt, false, false));
        } else {
          throw err;
        }
      }
    }
    return { text: String(res ?? '').trim(), channel: 'stContext.generateQuietPrompt' };
  }

  // Priority 3: SillyTavern.getContext().generateRaw({ systemPrompt, prompt })
  if (typeof ctx?.generateRaw === 'function') {
    const flat = flattenMessagesToSystemAndUser(messages);
    const res = await withTimeout(
      ctx.generateRaw({
        systemPrompt: flat.systemPrompt,
        prompt: flat.prompt,
      })
    );
    return { text: String(res ?? '').trim(), channel: 'stContext.generateRaw' };
  }

  throw new Error('未检测到 TavernHelper.generateRaw 或 SillyTavern.generateQuietPrompt，无法发起免推楼层静默推演');
}

/**
 * Builds a compact, token-efficient system + user prompt for independent sidecar inference
 * (retained for backward compatibility & fallback).
 * @param {Record<string, any>} statData
 * @param {string} latestNarrativeText
 */
export function buildCompactSidecarAnalysisPrompt(statData, latestNarrativeText = '') {
  const hero = statData?.主角 || {};
  const heroName = String(safeVal(hero.姓名) || '道友').trim();
  const heroGender = String(safeVal(hero.性别) || '男').trim();
  const heroRealm = String(safeVal(hero.境界) || '凡人（DC:0）').trim();

  const qiyunNames = Object.entries(hero.气运 || {})
    .filter(([k, v]) => k && !k.startsWith('$') && v !== null && v !== undefined)
    .map(([k]) => k)
    .slice(0, 24);

  const charEntries = [];
  for (const [k, v] of Object.entries(statData?.道侣 || {})) {
    if (!k.startsWith('$') && v) charEntries.push(`${k}(道侣/${safeVal(v.境界) || '未知'}/亲密:${safeVal(v.亲密) ?? '?'})`);
  }
  for (const [k, v] of Object.entries(statData?.人物 || {})) {
    if (!k.startsWith('$') && v) charEntries.push(`${k}(人物/${safeVal(v.境界) || '未知'}/好感:${safeVal(v.好感) ?? '?'})`);
  }
  for (const [k, v] of Object.entries(statData?.灵宠 || {})) {
    if (!k.startsWith('$') && v) charEntries.push(`${k}(灵宠/${safeVal(v.境界) || '未知'}/亲密度:${safeVal(v.亲密度) ?? '?'})`);
  }

  const systemPrompt = [
    '你是《道渊 5.5》魔眼万象气运侧车推演引擎。',
    '请仅输出一段严格合法的 JSON 对象（不要包含 Markdown 代码块或额外解释），格式如下：',
    '{"在场":{"角色名":{"模式":"情缘","唤醒":0,"弱点":[{"名":"...","效":"..."}],"天机洞察":["..."],"攻略建议":"...","心声":"..."}},"气运补全":{},"ext_panels":{}}',
    '规则：1. 严禁虚构不存在的角色；2. 对灵宠与男主视角的男性NPC严禁输出情色/炉鼎/春思类描述（模式填"交涉"，唤醒为0）；3. 内容精炼、贴合修真古风与最新剧情。',
  ].join('\n');

  const trimmedNarrative = String(latestNarrativeText || '')
    .replace(/<MysticEyeData[\s\S]*?<\/MysticEyeData>/gi, '')
    .replace(/<UpdateVariable[\s\S]*?<\/UpdateVariable>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(-1800);

  const userPrompt = [
    `【主角】${heroName}｜${heroGender}｜${heroRealm}`,
    `【生效气运】${qiyunNames.join('、') || '无'}`,
    `【名录人物】${charEntries.slice(0, 14).join('；') || '暂无'}`,
    `【最新回合剧情摘录】\n${trimmedNarrative || '（当前回合暂无剧情文本，请基于名录人物状态给出常规洞察）'}`,
    '请直接输出上述 JSON：',
  ].join('\n');

  return { systemPrompt, userPrompt };
}

async function fetchWithTimeout(fetchImpl, url, init, timeoutMs, externalSignal = null) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  let externallyAborted = false;

  const onExternalAbort = () => {
    externallyAborted = true;
    try {
      controller?.abort('manual-abort');
    } catch {
      // ignore
    }
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      const err = new Error('已手动中止当前请求');
      err.name = 'ManualAbortError';
      err.isManualAbort = true;
      throw err;
    }
    externalSignal.addEventListener?.('abort', onExternalAbort, { once: true });
  }

  const timer = controller
    ? setTimeout(() => {
        timedOut = true;
        try {
          controller.abort('timeout');
        } catch {
          // ignore
        }
      }, timeoutMs)
    : null;

  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller ? controller.signal : undefined,
    });
  } catch (err) {
    if (externallyAborted || externalSignal?.aborted) {
      const abortErr = new Error('已手动中止当前请求');
      abortErr.name = 'ManualAbortError';
      abortErr.isManualAbort = true;
      throw abortErr;
    }
    if (timedOut && err && !err.isTimeout) {
      err.isTimeout = true;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener?.('abort', onExternalAbort);
    }
  }
}

/**
 * Extracts visible text payload from OpenAI, Gemini, or Vertex AI JSON response cleanly.
 * For Gemini & Vertex AI: strictly skips `part.thought === true` reasoning chunks while keeping
 * non-thought text parts (including parts carrying `thoughtSignature`).
 */
export function extractTextFromProviderJson(provider, json) {
  if (!json || typeof json !== 'object') return '';
  if (provider === 'gemini' || provider === 'vertex') {
    const parts = json?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return parts
        .filter((p) => p && p.thought !== true && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();
    }
    return '';
  }
  const choice = json?.choices?.[0];
  if (!choice) return '';
  const content = choice?.message?.content ?? choice?.text ?? '';
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === 'object' ? String(part.text || '') : String(part || '')))
      .join('\n')
      .trim();
  }
  return String(content || '').trim();
}

export function extractGeminiVertexCandidateText(json) {
  return extractTextFromProviderJson('vertex', json);
}

function flattenMessagesToSystemAndUser(messages = []) {
  const sysParts = [];
  const otherParts = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || !String(m.content || '').trim()) continue;
    if (m.role === 'system') sysParts.push(String(m.content).trim());
    else otherParts.push(String(m.content).trim());
  }
  return {
    systemPrompt: sysParts.join('\n\n'),
    prompt: otherParts.join('\n\n'),
  };
}

/**
 * Creates the independent sidecar API runner controller.
 */
export function createExtraApiEngine(opts) {
  const {
    getSettings,
    getSnapshot,
    getStContext,
    getTavernHelper,
    getWindow,
    getLatestNarrativeText,
    getL2WidgetsPromptAddon,
    getWidgetHostDeps,
    onSidecarParsed,
    onStatusChange,
    isSandbox = false,
    fetchImpl = typeof fetch === 'function' ? (...args) => globalThis.fetch(...args) : null,
  } = opts || {};

  let isRunning = false;
  let isImmediateRunning = false;
  let activeController = null;
  let immediateController = null;
  let activePhase = '';
  let status = {
    state: 'idle', // 'idle' | 'running' | 'ok' | 'error'
    phase: '',
    message: '待命',
    lastRunAt: 0,
    lastModel: '',
  };

  // In-memory OAuth2 access token cache keyed by Service Account email
  let cachedVertexOAuth = { cacheKey: '', accessToken: '', expiresAtMs: 0 };

  function emitStatus(next) {
    status = { ...status, ...next };
    try {
      onStatusChange?.({ ...status });
    } catch {
      // ignore
    }
  }

  function beginAbortableScope(phase) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeController = controller;
    activePhase = phase || 'request';
    return controller;
  }

  function endAbortableScope(controller) {
    if (activeController === controller) {
      activeController = null;
      activePhase = '';
    }
  }

  function isManualAbortError(err, controller) {
    return Boolean(
      err?.isManualAbort ||
        err?.name === 'ManualAbortError' ||
        (controller && controller.signal?.aborted)
    );
  }

  function abortCurrentRequest(reason = '已手动中止当前请求') {
    const hadActive = Boolean(activeController || immediateController || isRunning || isImmediateRunning);
    const ctrl = activeController;
    const immCtrl = immediateController;
    activeController = null;
    immediateController = null;
    activePhase = '';
    if (ctrl) {
      try {
        ctrl.abort(reason);
      } catch {
        // ignore
      }
    }
    if (immCtrl) {
      try {
        immCtrl.abort(reason);
      } catch {
        // ignore
      }
    }
    if (hadActive) {
      isRunning = false;
      isImmediateRunning = false;
      emitStatus({ state: 'aborted', phase: '', message: reason });
    }
    return { ok: hadActive, aborted: hadActive, message: hadActive ? reason : '当前无进行中的请求' };
  }

  function resolveConfig(overrideConfig) {
    const baseCfg = normalizeExtraApiConfig(getSettings?.()?.extraApi);
    if (!overrideConfig || typeof overrideConfig !== 'object') return baseCfg;
    return normalizeExtraApiConfig({ ...baseCfg, ...overrideConfig });
  }

  function resolvePromptConfig(overridePromptConfig) {
    const basePrompt = normalizePromptManagerConfig(getSettings?.()?.promptManager);
    if (!overridePromptConfig || typeof overridePromptConfig !== 'object') return basePrompt;
    return normalizePromptManagerConfig({ ...basePrompt, ...overridePromptConfig });
  }

  async function resolveVertexRequestHeaders(cfg, timeoutMs = 20_000, signal = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.vertexAuthMode === 'express') {
      if (cfg.apiKey) headers['x-goog-api-key'] = cfg.apiKey;
      return headers;
    }

    // Standard GCP Project Mode
    if (cfg.vertexAuthType === 'access-token') {
      const tok = cfg.vertexAccessToken || cfg.apiKey;
      if (!tok) {
        throw new Error('Vertex AI GCP 模式缺少 Access Token 或反代密钥');
      }
      if (/^ya29\.|^Bearer\s+/i.test(tok) || cfg.vertexAccessToken) {
        headers.Authorization = /^Bearer\s+/i.test(tok) ? tok : `Bearer ${tok}`;
      } else {
        headers['x-goog-api-key'] = tok;
      }
      return headers;
    }

    // Service Account JSON -> RS256 JWT -> OAuth2 Bearer Token (cached in memory)
    if (!cfg.vertexServiceAccountJson) {
      throw new Error('请粘贴 GCP Service Account JSON，或切换为 Access Token / Express 模式');
    }
    const sa = parseVertexServiceAccountJson(cfg.vertexServiceAccountJson);
    const cacheKey = `${sa.clientEmail}::${sa.tokenUri}`;
    const nowMs = Date.now();
    if (
      cachedVertexOAuth.cacheKey === cacheKey &&
      cachedVertexOAuth.accessToken &&
      cachedVertexOAuth.expiresAtMs - nowMs > 120_000
    ) {
      headers.Authorization = `Bearer ${cachedVertexOAuth.accessToken}`;
      return headers;
    }

    if (!fetchImpl) throw new Error('当前运行环境不支持 fetch，无法换取 Vertex OAuth2 令牌');
    const assertion = await mintVertexJwtFromServiceAccount(sa);
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString();

    const tokenRes = await fetchWithTimeout(
      fetchImpl,
      sa.tokenUri || VERTEX_OAUTH_TOKEN_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
      Math.min(25_000, timeoutMs),
      signal || activeController?.signal || null
    );
    if (!tokenRes.ok) {
      const errTxt = await tokenRes.text().catch(() => '');
      throw new Error(
        `Vertex OAuth2 换取令牌失败 (HTTP ${tokenRes.status})${errTxt ? `：${errTxt.slice(0, 120)}` : ''}`
      );
    }
    const tokenJson = await tokenRes.json();
    const accessToken = String(tokenJson?.access_token || '').trim();
    if (!accessToken) {
      throw new Error('Vertex OAuth2 响应未包含 access_token');
    }
    const expiresInSec = Math.max(300, Number(tokenJson?.expires_in) || 3600);
    cachedVertexOAuth = {
      cacheKey,
      accessToken,
      expiresAtMs: nowMs + expiresInSec * 1000,
    };
    headers.Authorization = `Bearer ${accessToken}`;
    return headers;
  }

  /**
   * Sends a native `generateContent` request to Gemini or Vertex AI with:
   *  - Strict role-alternation normalization (`systemInstruction` + `contents`)
   *  - `safetySettings` OFF / BLOCK_NONE
   *  - Single 400 retry stripping trailing `model` turn ONLY when `endedWithModelTurn === true`
   */
  async function sendGeminiOrVertexGenerateContent({
    provider,
    cfg,
    messages,
    temperature = 0.35,
    topP = null,
    maxOutputTokens = null,
    timeoutMs = 180_000,
    signal = null,
  }) {
    if (!fetchImpl) throw new Error('当前环境不支持 fetch 请求');

    const effectiveVertexOpts = {
      vertexAuthMode: cfg.vertexAuthMode,
      vertexProjectId: cfg.vertexProjectId,
      vertexLocation: cfg.vertexLocation,
    };
    // Auto-fill project_id from Service Account JSON when user left vertexProjectId empty
    if (
      provider === 'vertex' &&
      effectiveVertexOpts.vertexAuthMode === 'gcp' &&
      !effectiveVertexOpts.vertexProjectId &&
      cfg.vertexServiceAccountJson
    ) {
      try {
        const parsedSa = parseVertexServiceAccountJson(cfg.vertexServiceAccountJson);
        if (parsedSa.projectId) effectiveVertexOpts.vertexProjectId = parsedSa.projectId;
      } catch {
        // validation will report clear error below
      }
    }

    const endpoints = buildProviderEndpoints(
      provider,
      cfg.baseUrl,
      cfg.model || DEFAULT_VERTEX_MODEL,
      effectiveVertexOpts
    );
    if (!endpoints.chatUrl) {
      if (provider === 'vertex' && effectiveVertexOpts.vertexAuthMode === 'gcp') {
        throw new Error('Vertex AI 标准 GCP 模式请先填写 Project ID（或在 Service Account JSON 中包含 project_id）');
      }
      throw new Error('接口地址 Base URL 未配置');
    }

    const extSignal = signal || activeController?.signal || null;
    const headers =
      provider === 'vertex'
        ? await resolveVertexRequestHeaders(cfg, timeoutMs, extSignal)
        : {
            'Content-Type': 'application/json',
            ...(cfg.apiKey ? { 'x-goog-api-key': cfg.apiKey } : {}),
          };

    const normalized = normalizeMessagesForGeminiOrVertex(messages);
    const generationConfig = { temperature };
    if (topP !== null && topP !== undefined && Number.isFinite(Number(topP))) {
      generationConfig.topP = Number(topP);
    }
    if (maxOutputTokens !== null && Number.isFinite(Number(maxOutputTokens))) {
      generationConfig.maxOutputTokens = Number(maxOutputTokens);
    }

    const buildBody = (contentsArr) => {
      const payload = {
        contents: contentsArr,
        generationConfig,
        safetySettings: provider === 'vertex' ? VERTEX_SAFETY_SETTINGS : GEMINI_SAFETY_SETTINGS,
      };
      if (normalized.systemInstruction) {
        if (provider === 'vertex') {
          payload.systemInstruction = normalized.systemInstruction;
        } else {
          payload.system_instruction = normalized.systemInstruction;
        }
      }
      return JSON.stringify(payload);
    };

    let res = await fetchWithTimeout(
      fetchImpl,
      endpoints.chatUrl,
      { method: 'POST', headers, body: buildBody(normalized.contents) },
      timeoutMs,
      extSignal
    );

    // Single fallback retry ONLY if HTTP 400 AND request actually ended with a manual `model` prefill turn!
    if (res.status === 400 && normalized.endedWithModelTurn && !extSignal?.aborted) {
      const strippedContents = normalized.contents.slice(0, -1);
      if (strippedContents.length > 0) {
        res = await fetchWithTimeout(
          fetchImpl,
          endpoints.chatUrl,
          { method: 'POST', headers, body: buildBody(strippedContents) },
          timeoutMs,
          extSignal
        );
      }
    }

    if (!res.ok) {
      let detail = '';
      try {
        const errText = await res.text();
        detail = errText.slice(0, 180);
      } catch {
        // ignore
      }
      const label = provider === 'vertex' ? 'Vertex AI 原生接口' : 'Gemini 接口';
      throw new Error(`${label}返回 HTTP ${res.status}${detail ? `：${detail}` : ''}`);
    }

    const json = await res.json();
    return {
      text: extractTextFromProviderJson(provider, json),
      chatUrl: endpoints.chatUrl,
      normalizedBase: endpoints.normalizedBase,
    };
  }

  /**
   * Invokes `st-native` via `TavernHelper.generateRaw({ ordered_prompts, should_stream: false })`
   * (or Mode 3 `TavernHelper.generate` when `isInUse`), falling back to `stContext.generateRaw` only if TH is absent.
   */
  async function sendStNativeRequest({
    messages,
    mode3Payload = null,
    timeoutMs = 180_000,
    isProbe = false,
    signal = null,
  }) {
    const win = typeof window !== 'undefined' ? window : globalThis;
    const ctx = getStContext?.() || win?.SillyTavern?.getContext?.() || null;

    const extSignal = signal || activeController?.signal || null;
    const withTimeout = async (promise) => {
      let timer = null;
      let onAbort = null;
      try {
        if (extSignal?.aborted) {
          const abortErr = new Error('已手动中止当前请求');
          abortErr.name = 'ManualAbortError';
          abortErr.isManualAbort = true;
          throw abortErr;
        }
        return await Promise.race([
          promise,
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`酒馆原生通道请求超时 (${Math.round(timeoutMs / 1000)}s)`)),
              timeoutMs
            );
            if (extSignal) {
              onAbort = () => {
                const abortErr = new Error('已手动中止当前请求');
                abortErr.name = 'ManualAbortError';
                abortErr.isManualAbort = true;
                reject(abortErr);
              };
              extSignal.addEventListener?.('abort', onAbort, { once: true });
            }
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
        if (extSignal && onAbort) {
          extSignal.removeEventListener?.('abort', onAbort);
        }
      }
    };

    const th =
      (typeof getTavernHelper === 'function' ? getTavernHelper() : null) ||
      win?.TavernHelper ||
      null;

    // Mode 3 (`st-preset-native-pipeline`): strictly `TavernHelper.generate` ONLY for `in_use` & non-probe
    if (
      !isProbe &&
      mode3Payload &&
      mode3Payload.isInUse &&
      typeof th?.generate === 'function'
    ) {
      const res = await withTimeout(th.generate(mode3Payload.generateConfig));
      return String(res ?? '').trim();
    }

    const orderedPrompts =
      !isProbe && mode3Payload && !mode3Payload.isInUse
        ? mode3Payload.orderedPromptsFallback
        : messages;

    // Preferred: TavernHelper.generateRaw / stContext.generateQuietPrompt / stContext.generateRaw
    if (
      typeof th?.generateRaw === 'function' ||
      typeof ctx?.generateQuietPrompt === 'function' ||
      typeof ctx?.generateRaw === 'function'
    ) {
      const silentRes = await invokeSilentStGeneration({
        messages: orderedPrompts,
        tavernHelper: th,
        stContext: ctx,
        timeoutMs,
        signal: extSignal,
      });
      return silentRes.text;
    }

    if (isSandbox) {
      await new Promise((r) => setTimeout(r, 120));
      if (isProbe) return '灵枢连通正常（工坊沙盒演练）';
      const snap = getSnapshot?.() || {};
      const chars = [
        ...Object.keys(snap.statData?.道侣 || {}),
        ...Object.keys(snap.statData?.人物 || {}),
      ]
        .filter((n) => n && !n.startsWith('$'))
        .slice(0, 3);
      const simInScene = {};
      for (const cName of chars) {
        simInScene[cName] = {
          模式: '情缘',
          唤醒: 24,
          弱点: [{ 名: '灵台微澜', 效: '独立枢机推演：气机牵引有效检定 +12%' }],
          天机洞察: ['枢机解析｜独立模型已补全当层气机与心绪侧车洞察（沙盒演练）'],
          攻略建议: '顺势以灵识温和探询，可稳步推进亲近契机。',
          心声: '「方才那一瞬的气机波动，竟令我心湖微颤……」',
        };
      }
      return JSON.stringify({ 在场: simInScene, 气运补全: {}, ext_panels: {}, l2Widgets: {} });
    }

    throw new Error('未检测到 TavernHelper.generateRaw 或 SillyTavern.generateQuietPrompt，请切换 OpenAI / Gemini / Vertex AI 接口');
  }

  async function fetchAvailableModels(overrideConfig) {
    const cfg = resolveConfig(overrideConfig);
    if (cfg.provider === 'st-native') {
      return {
        ok: true,
        models: ['(复用酒馆当前模型连接)'],
        message: '酒馆原生通道自动复用当前连接，无需拉取外部模型列表',
      };
    }

    if (cfg.provider === 'vertex') {
      const endpoints = buildProviderEndpoints('vertex', cfg.baseUrl, cfg.model, {
        vertexAuthMode: cfg.vertexAuthMode,
        vertexProjectId: cfg.vertexProjectId,
        vertexLocation: cfg.vertexLocation,
      });
      if (!fetchImpl || !endpoints.modelsUrl) {
        return {
          ok: true,
          models: [...CURATED_VERTEX_MODELS],
          message: `已加载 ${CURATED_VERTEX_MODELS.length} 个 Vertex AI 常用 Gemini 模型（支持手填任意模型名）`,
        };
      }
      try {
        const headers = await resolveVertexRequestHeaders(cfg, 15_000);
        const res = await fetchWithTimeout(fetchImpl, endpoints.modelsUrl, { method: 'GET', headers }, 15_000);
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data?.models) ? data.models : Array.isArray(data?.publisherModels) ? data.publisherModels : [];
          const names = list
            .map((m) => String(m?.name || m?.id || '').replace(/^.*\/models\//i, '').trim())
            .filter(Boolean);
          if (names.length > 0) {
            const merged = Array.from(new Set([...names, ...CURATED_VERTEX_MODELS]));
            return {
              ok: true,
              models: merged,
              message: `成功拉取 ${merged.length} 个 Vertex AI 模型`,
            };
          }
        }
      } catch {
        // Vertex publisher model listing often requires elevated IAM permissions; fall back gracefully to curated list
      }
      return {
        ok: true,
        models: [...CURATED_VERTEX_MODELS],
        message: `已载入 ${CURATED_VERTEX_MODELS.length} 个 Vertex AI 推荐模型（Endpoint：${endpoints.normalizedBase}，支持直接手填新版模型 ID）`,
      };
    }

    const { modelsUrl } = buildProviderEndpoints(cfg.provider, cfg.baseUrl, cfg.model);
    if (!modelsUrl) {
      return { ok: false, models: [], error: '请先填写自定义接口地址 Base URL' };
    }

    if (isSandbox && !cfg.apiKey && cfg.baseUrl.includes('example')) {
      return {
        ok: true,
        models:
          cfg.provider === 'gemini'
            ? ['gemini-2.5-flash', 'gemini-2.5-pro']
            : ['gpt-4.1-mini', 'deepseek-chat', 'claude-3-7-sonnet'],
        message: '工坊沙盒示例模型列表已加载',
      };
    }

    if (!fetchImpl) {
      return { ok: false, models: [], error: '当前运行环境不支持 fetch 请求' };
    }

    const controller = beginAbortableScope('fetch-models');
    try {
      const headers = { Accept: 'application/json' };
      if (cfg.provider === 'openai' && cfg.apiKey) {
        headers.Authorization = `Bearer ${cfg.apiKey}`;
      } else if (cfg.provider === 'gemini' && cfg.apiKey) {
        headers['x-goog-api-key'] = cfg.apiKey;
      }

      const res = await fetchWithTimeout(fetchImpl, modelsUrl, { method: 'GET', headers }, 20_000, controller?.signal || null);
      if (!res.ok) {
        return { ok: false, models: [], error: `拉取模型列表失败 (HTTP ${res.status})` };
      }
      const data = await res.json();
      let models = [];
      if (cfg.provider === 'gemini' && Array.isArray(data?.models)) {
        models = data.models
          .map((m) => String(m?.name || '').replace(/^models\//i, '').trim())
          .filter(Boolean);
      } else if (Array.isArray(data?.data)) {
        models = data.data.map((m) => String(m?.id || '').trim()).filter(Boolean);
      } else if (Array.isArray(data?.models)) {
        models = data.models.map((m) => String(m?.id || m?.name || m || '').trim()).filter(Boolean);
      }
      models = Array.from(new Set(models)).sort((a, b) => a.localeCompare(b));
      return {
        ok: true,
        models,
        message:
          models.length > 0
            ? `成功拉取 ${models.length} 个可用模型`
            : '接口已连通，但未返回模型列表（可手动填写模型名）',
      };
    } catch (err) {
      if (isManualAbortError(err, controller)) {
        return { ok: false, aborted: true, models: [], error: '已手动中止拉取模型列表' };
      }
      return {
        ok: false,
        models: [],
        error: err?.name === 'AbortError' ? '拉取模型列表超时' : `连接异常：${err?.message || '请求失败'}`,
      };
    } finally {
      endAbortableScope(controller);
    }
  }

  /**
   * Decoupled Live Connectivity Probe across ALL 4 providers (`st-native`, `openai`, `gemini`, `vertex`).
   * Sends a minimal live text prompt (`请仅回复：灵枢连通正常`), accepts ANY non-empty text reply as success,
   * and NEVER passes probe output through `parseExtraModelSidecarOutput`!
   */
  async function testConnection(overrideConfig) {
    const cfg = resolveConfig(overrideConfig);
    const t0 = Date.now();
    const probeMessages = [{ role: 'user', content: '请仅回复：灵枢连通正常' }];
    const probeTimeoutMs = Math.min(45_000, cfg.timeoutSec * 1000);

    const controller = beginAbortableScope('test');
    emitStatus({ state: 'running', phase: 'test', message: '正在测试连通性…' });
    try {
      if (cfg.provider === 'st-native') {
        const reply = await sendStNativeRequest({
          messages: probeMessages,
          timeoutMs: probeTimeoutMs,
          isProbe: true,
        });
        const latencyMs = Date.now() - t0;
        const snippet = String(reply || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!snippet) {
          emitStatus({ state: 'error', phase: '', message: '酒馆原生通道返回空文本' });
          return {
            ok: false,
            latencyMs,
            message: '酒馆原生通道返回空文本，请检查主界面模型连接是否已就绪',
          };
        }
        emitStatus({ state: 'ok', phase: '', message: `连通正常 (${latencyMs}ms)` });
        return {
          ok: true,
          latencyMs,
          replySnippet: snippet,
          message: `酒馆原生通道实测连通 (${latencyMs}ms) · 回执：「${snippet}」`,
        };
      }

      if (cfg.provider === 'vertex' || cfg.provider === 'gemini') {
        const res = await sendGeminiOrVertexGenerateContent({
          provider: cfg.provider,
          cfg,
          messages: probeMessages,
          temperature: 0.1,
          maxOutputTokens: 64,
          timeoutMs: probeTimeoutMs,
        });
        const latencyMs = Date.now() - t0;
        const snippet = String(res.text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!snippet) {
          emitStatus({ state: 'error', phase: '', message: '原生接口返回空文本' });
          return {
            ok: false,
            latencyMs,
            message: `${cfg.provider === 'vertex' ? 'Vertex AI' : 'Gemini'} 接口返回空文本（端点：${res.chatUrl}）`,
          };
        }
        emitStatus({ state: 'ok', phase: '', message: `连通正常 (${latencyMs}ms)` });
        return {
          ok: true,
          latencyMs,
          replySnippet: snippet,
          endpoint: res.chatUrl,
          message: `${cfg.provider === 'vertex' ? 'Vertex AI 原生' : 'Gemini 原生'}连通成功 (${latencyMs}ms) · 回执：「${snippet}」`,
        };
      }

      // OpenAI-compatible live probe
      if (!fetchImpl) {
        emitStatus({ state: 'error', phase: '', message: '当前运行环境不支持 fetch 请求' });
        return { ok: false, latencyMs: 0, message: '当前运行环境不支持 fetch 请求' };
      }
      const endpoints = buildProviderEndpoints('openai', cfg.baseUrl, cfg.model);
      if (!endpoints.chatUrl) {
        emitStatus({ state: 'error', phase: '', message: '请先填写接口地址 Base URL' });
        return { ok: false, latencyMs: 0, message: '请先填写接口地址 Base URL' };
      }
      if (!cfg.model) {
        // If user hasn't picked a model yet, fall back to listing models to help populate
        const modelRes = await fetchAvailableModels(cfg);
        const latencyMs = Date.now() - t0;
        emitStatus({ state: modelRes.ok ? 'ok' : 'error', phase: '', message: modelRes.ok ? '接口连通' : (modelRes.error || '请填写模型名称') });
        return {
          ok: modelRes.ok,
          latencyMs,
          models: modelRes.models,
          message: modelRes.ok
            ? `接口连通 (${latencyMs}ms) · ${modelRes.message}（请选择模型后再测实发回执）`
            : `${modelRes.error || '请先填写模型名称'}`,
        };
      }

      const headers = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
      const res = await fetchWithTimeout(
        fetchImpl,
        endpoints.chatUrl,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: cfg.model,
            temperature: 0.1,
            max_tokens: 64,
            messages: probeMessages,
          }),
        },
        probeTimeoutMs,
        controller?.signal || null
      );
      const latencyMs = Date.now() - t0;
      if (!res.ok) {
        emitStatus({ state: 'error', phase: '', message: `连通失败 HTTP ${res.status}` });
        return {
          ok: false,
          latencyMs,
          message: `OpenAI 兼容接口测试失败 (HTTP ${res.status} · 归一化地址：${endpoints.normalizedBase})`,
        };
      }
      const json = await res.json();
      const snippet = extractTextFromProviderJson('openai', json).replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!snippet) {
        emitStatus({ state: 'error', phase: '', message: 'OpenAI 兼容接口返回空回执' });
        return { ok: false, latencyMs, message: 'OpenAI 兼容接口返回空回执' };
      }
      emitStatus({ state: 'ok', phase: '', message: `连通正常 (${latencyMs}ms)` });
      return {
        ok: true,
        latencyMs,
        replySnippet: snippet,
        message: `OpenAI 兼容接口连通成功 (${latencyMs}ms) · 回执：「${snippet}」`,
      };
    } catch (err) {
      const latencyMs = Date.now() - t0;
      if (isManualAbortError(err, controller)) {
        emitStatus({ state: 'aborted', phase: '', message: '已手动中止连通性测试' });
        return { ok: false, aborted: true, latencyMs, message: '已手动中止连通性测试' };
      }
      const errMsg =
        err?.name === 'AbortError'
          ? `连通性测试超时 (${Math.round(probeTimeoutMs / 1000)}s)`
          : err?.message || '连通性测试失败';
      emitStatus({ state: 'error', phase: '', message: errMsg });
      return {
        ok: false,
        latencyMs,
        message: errMsg,
      };
    } finally {
      endAbortableScope(controller);
    }
  }

  async function runSidecarAnalysis(runOpts = {}) {
    if (isRunning) {
      return { ok: false, skipped: true, reason: '正在推演中，请勿重复提交' };
    }
    const cfg = resolveConfig(runOpts.overrideConfig);
    const promptCfg = resolvePromptConfig(runOpts.overridePromptConfig);
    const snap = getSnapshot?.() || {};
    if (!snap.activeOnDaoyuan && !isSandbox) {
      return { ok: false, skipped: true, reason: '非《道渊》角色卡作用域' };
    }

    const force = Boolean(runOpts.force);
    if (!force) {
      if (!cfg.enabled || !cfg.autoParseOnMissing) {
        return { ok: false, skipped: true, reason: '未开启自动独立解析' };
      }
      const hasCurrentFloorSidecar =
        typeof snap.hasCurrentFloorSidecar === 'boolean'
          ? snap.hasCurrentFloorSidecar
          : Object.keys(snap.sidecarData?.在场 || {}).length > 0;
      if (hasCurrentFloorSidecar) {
        return { ok: false, skipped: true, reason: '当前楼层已存在侧车洞察' };
      }
    }

    isRunning = true;
    const controller = beginAbortableScope('analyze');
    const providerLabel =
      cfg.provider === 'st-native'
        ? '酒馆原生通道'
        : cfg.provider === 'vertex'
          ? `Vertex AI (${cfg.model || DEFAULT_VERTEX_MODEL})`
          : cfg.model || cfg.provider;
    emitStatus({
      state: 'running',
      phase: 'analyze',
      message: `正在通过 ${providerLabel} 推演当层天机洞察…`,
    });

    try {
      const baseWin = getWindow?.() || (typeof window !== 'undefined' ? window : globalThis);
      const th = getTavernHelper?.() || baseWin?.TavernHelper || null;
      const win = th && baseWin?.TavernHelper !== th ? { ...baseWin, TavernHelper: th } : baseWin;
      const stCtx = getStContext?.() || baseWin?.SillyTavern?.getContext?.() || null;
      const narrative =
        typeof runOpts.narrativeText === 'string'
          ? runOpts.narrativeText
          : typeof getLatestNarrativeText === 'function'
            ? getLatestNarrativeText()
            : '';

      const explicitL2Addon =
        typeof runOpts.l2WidgetsPromptAddon === 'string'
          ? runOpts.l2WidgetsPromptAddon
          : '';
      const hostDeps = typeof getWidgetHostDeps === 'function' ? getWidgetHostDeps() : {};

      const promptCtx = {
        statData: snap.statData || {},
        sidecarData: snap.sidecarData || {},
        latestNarrativeText: narrative,
        focusedSystemFortune: runOpts.focusedSystemFortune || '',
        l2WidgetsPromptAddon: explicitL2Addon,
        hostDeps,
        debugForceUnlock: Boolean(runOpts.debugForceUnlock),
        win,
        tavernHelper: th,
        stContext: stCtx,
      };

      const assembled = assembleExtraModelMessages(promptCfg, promptCtx);
      const mode3Payload =
        cfg.provider === 'st-native' && promptCfg.mode === 'st-preset-native-pipeline'
          ? buildMode3NativeGeneratePayload(promptCfg, promptCtx)
          : null;

      const timeoutMs = cfg.timeoutSec * 1000;
      let rawOutput = '';

      if (cfg.provider === 'st-native') {
        rawOutput = await sendStNativeRequest({
          messages: assembled.messages,
          mode3Payload,
          timeoutMs,
          isProbe: false,
        });
      } else if (cfg.provider === 'vertex' || cfg.provider === 'gemini') {
        const res = await sendGeminiOrVertexGenerateContent({
          provider: cfg.provider,
          cfg,
          messages: assembled.messages,
          temperature: assembled.temperature,
          topP: assembled.topP,
          timeoutMs,
        });
        rawOutput = res.text;
      } else if (cfg.provider === 'openai') {
        if (!fetchImpl) throw new Error('当前环境不支持 fetch 请求');
        const endpoints = buildProviderEndpoints('openai', cfg.baseUrl, cfg.model);
        if (!endpoints.chatUrl) throw new Error('接口地址 Base URL 未配置');
        if (!cfg.model) throw new Error('请先选择或填写模型名称');

        const headers = { 'Content-Type': 'application/json' };
        if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
        const bodyObj = {
          model: cfg.model,
          temperature: assembled.temperature,
          messages: assembled.messages,
        };
        if (assembled.topP !== null && assembled.topP !== undefined) {
          bodyObj.top_p = assembled.topP;
        }
        const res = await fetchWithTimeout(
          fetchImpl,
          endpoints.chatUrl,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyObj),
          },
          timeoutMs,
          controller?.signal || null
        );
        if (!res.ok) throw new Error(`OpenAI 兼容接口返回 HTTP ${res.status}`);
        const json = await res.json();
        rawOutput = extractTextFromProviderJson('openai', json);
      }

      if (controller?.signal?.aborted) {
        const abortErr = new Error('已手动中止当前请求');
        abortErr.name = 'ManualAbortError';
        abortErr.isManualAbort = true;
        throw abortErr;
      }

      const parsed = parseExtraModelSidecarOutput(String(rawOutput || ''));
      if (!parsed) {
        throw new Error('模型返回未能解析出有效侧车 JSON 结构');
      }

      const modelLabel =
        cfg.provider === 'st-native'
          ? 'st-native'
          : cfg.model || (cfg.provider === 'vertex' ? DEFAULT_VERTEX_MODEL : cfg.provider);
      const analysisRequestId =
        String(runOpts.requestId || '').trim() ||
        `extra_${force ? 'force' : 'auto'}_${Date.now()}_${++extraAnalysisReqSeq}`;
      onSidecarParsed?.(parsed, {
        floorId: snap.floorId ?? 'latest',
        model: modelLabel,
        provider: cfg.provider,
        requestId: analysisRequestId,
      });

      const count = Object.keys(parsed.在场 || {}).length;
      const l2Count = Object.keys(parsed.l2Widgets || {}).length;
      emitStatus({
        state: 'ok',
        phase: '',
        lastRunAt: Date.now(),
        lastModel: modelLabel,
        message:
          count > 0 || l2Count === 0
            ? `推演完成：已热回填 ${count} 名在场角色洞察${l2Count > 0 ? ` · ${l2Count} 项扩展数据` : ''}`
            : `推演完成：已热回填 ${l2Count} 项扩展组件数据`,
      });
      return { ok: true, parsed, inSceneCount: count, l2WidgetCount: l2Count };
    } catch (err) {
      if (isManualAbortError(err, controller)) {
        emitStatus({ state: 'aborted', phase: '', message: '已手动中止当前请求' });
        return { ok: false, aborted: true, error: '已手动中止当前请求', message: '已手动中止当前请求' };
      }
      const msg =
        err?.name === 'AbortError'
          ? `推演超时（已达 ${cfg.timeoutSec} 秒上限）`
          : err?.message || '独立模型解析失败';
      emitStatus({ state: 'error', phase: '', message: msg });
      return { ok: false, error: msg };
    } finally {
      endAbortableScope(controller);
      isRunning = false;
    }
  }

  /**
   * Lightweight, floorless immediate L2 widget settlement through the configured Extra API channel.
   * Requests ONLY `<MysticEyeData>{"l2Widgets":{...}}</MysticEyeData>` for pending L2 widgets,
   * never skips when `在场` already exists, and accepts both tagged and bare JSON outputs.
   */
  async function runImmediateWidgetAnalysis(runOpts = {}) {
    if (isImmediateRunning) {
      return { ok: false, busy: true, error: '正在等待上一条即时推演回包，请稍候再试' };
    }
    const cfg = resolveConfig(runOpts.overrideConfig);
    const snap = getSnapshot?.() || {};
    if (!snap.activeOnDaoyuan && !isSandbox) {
      return { ok: false, error: '非《道渊》角色卡作用域' };
    }

    isImmediateRunning = true;
    const immCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    immediateController = immCtrl;
    const immSignal = immCtrl?.signal || null;
    const widgetId = String(runOpts.widgetId || '').trim();
    const requestId = String(runOpts.requestId || `imm_${Date.now()}`).trim();
    const timeoutMs = Math.min(180_000, Math.max(15_000, (Number(cfg.timeoutSec) || 120) * 1000));

    try {
      const baseWin = getWindow?.() || (typeof window !== 'undefined' ? window : globalThis);
      const th = getTavernHelper?.() || baseWin?.TavernHelper || null;
      const win = th && baseWin?.TavernHelper !== th ? { ...baseWin, TavernHelper: th } : baseWin;
      const stCtx = getStContext?.() || baseWin?.SillyTavern?.getContext?.() || null;
      const narrative =
        typeof runOpts.narrativeText === 'string'
          ? runOpts.narrativeText
          : typeof getLatestNarrativeText === 'function'
            ? getLatestNarrativeText()
            : '';
      const promptCfg = resolvePromptConfig(runOpts.overridePromptConfig);
      const hostDeps = typeof getWidgetHostDeps === 'function' ? getWidgetHostDeps() : {};
      const explicitImmediateAddon =
        typeof runOpts.l2WidgetsPromptAddon === 'string' ? runOpts.l2WidgetsPromptAddon : '';

      const messages = buildImmediateL2ActionMessages({
        promptManager: promptCfg,
        statData: snap.statData || {},
        sidecarData: snap.sidecarData || {},
        latestNarrativeText: narrative,
        l2WidgetsPromptAddon: explicitImmediateAddon,
        hostDeps,
        debugForceUnlock: Boolean(runOpts.debugForceUnlock),
        widgetId,
        win,
        tavernHelper: th,
        stContext: stCtx,
      });

      let rawOutput = '';
      if (cfg.provider === 'st-native') {
        rawOutput = await sendStNativeRequest({
          messages,
          mode3Payload: null,
          timeoutMs,
          isProbe: false,
          signal: immSignal,
        });
      } else if (cfg.provider === 'vertex' || cfg.provider === 'gemini') {
        const res = await sendGeminiOrVertexGenerateContent({
          provider: cfg.provider,
          cfg,
          messages,
          temperature: 0.45,
          topP: null,
          timeoutMs,
          signal: immSignal,
        });
        rawOutput = res.text;
      } else if (cfg.provider === 'openai') {
        if (!fetchImpl) throw new Error('当前环境不支持 fetch 请求');
        const endpoints = buildProviderEndpoints('openai', cfg.baseUrl, cfg.model);
        if (!endpoints.chatUrl) throw new Error('接口地址 Base URL 未配置');
        if (!cfg.model) throw new Error('请先选择或填写模型名称');

        const headers = { 'Content-Type': 'application/json' };
        if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
        const res = await fetchWithTimeout(
          fetchImpl,
          endpoints.chatUrl,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: cfg.model,
              temperature: 0.45,
              messages,
            }),
          },
          timeoutMs,
          immSignal
        );
        if (!res.ok) throw new Error(`OpenAI 兼容接口返回 HTTP ${res.status}`);
        const json = await res.json();
        rawOutput = extractTextFromProviderJson('openai', json);
      }

      if (immCtrl?.signal?.aborted) {
        const abortErr = new Error('已手动中止即时推演');
        abortErr.name = 'ManualAbortError';
        abortErr.isManualAbort = true;
        throw abortErr;
      }

      const parsed = parseExtraModelSidecarOutput(String(rawOutput || ''), {
        targetWidgetId: widgetId,
      });
      if (!parsed) {
        throw new Error('即时推演返回未能解析出有效侧车 JSON 结构');
      }

      const modelLabel =
        cfg.provider === 'st-native'
          ? 'st-native'
          : cfg.model || (cfg.provider === 'vertex' ? DEFAULT_VERTEX_MODEL : cfg.provider);
      onSidecarParsed?.(parsed, {
        floorId: snap.floorId ?? 'latest',
        model: modelLabel,
        provider: cfg.provider,
        source: 'immediate-extra-api',
        requestId,
        widgetId,
      });

      return {
        ok: true,
        parsed,
        channel: `extra-api:${cfg.provider}`,
        requestId,
        l2WidgetCount: Object.keys(parsed.l2Widgets || {}).length,
      };
    } catch (err) {
      if (isManualAbortError(err, immCtrl)) {
        return {
          ok: false,
          aborted: true,
          error: '已手动中止即时推演',
          message: '已手动中止即时推演',
          channel: `extra-api:${cfg.provider}`,
        };
      }
      const msg =
        err?.name === 'AbortError' || err?.isTimeout
          ? `即时推演超时（已达 ${Math.round(timeoutMs / 1000)} 秒上限）`
          : err?.message || '独立模型即时推演失败';
      return { ok: false, error: msg, channel: `extra-api:${cfg.provider}` };
    } finally {
      if (immediateController === immCtrl) {
        immediateController = null;
      }
      isImmediateRunning = false;
    }
  }

  return {
    isRunning: () => isRunning || Boolean(activeController),
    getStatus: () => ({
      ...status,
      activePhase,
      running: isRunning || isImmediateRunning || Boolean(activeController) || Boolean(immediateController),
    }),
    abortCurrentRequest,
    fetchAvailableModels,
    testConnection,
    runSidecarAnalysis,
    runImmediateWidgetAnalysis,
  };
}
