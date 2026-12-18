/**
 * Standardized Global Frontend JS API Bridge (`window.DaoyuanMysticEye`) for 《道渊 5.5》.
 *
 * Allows SillyTavern worldbook scripts, regex panels, or companion themes to inspect HUD state,
 * control drawer/character views, trigger portrait rescans, invoke independent extra-model parsing,
 * manage prompt stacks / SillyTavern preset linkage, and subscribe to live updates — while strictly
 * never exposing raw API keys, Vertex access tokens, or Service Account JSONs.
 */

import {
  normalizeExtraApiConfig,
  sanitizeExtraApiForPublic,
  validateExtraApiCredentials,
} from './extraApiEngine.js';
import {
  normalizePromptManagerConfig,
  sanitizePromptManagerForExport,
} from './promptManager.js';
import {
  getL2WidgetCrossRealmLink,
  getL2WidgetDebugForceUnlock,
  listL2Widgets,
  registerL2Widget,
  setL2WidgetCrossRealmLink,
  setL2WidgetDebugForceUnlock,
  setL2WidgetEnabled,
  unregisterL2Widget,
} from '../modules/l2WidgetRegistry.js';

export const DAOYUAN_API_VERSION = '1.4.0';

function safeCloneJson(val) {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return null;
  }
}

/**
 * Mounts `window.DaoyuanMysticEye` and returns `{ api, emit, destroy }`.
 * @param {{
 *   win?: Window & typeof globalThis,
 *   adapter: any,
 *   hud: any,
 * }} opts
 */
export function createPluginApiBridge({ win, adapter, hud }) {
  const targetWin = win || (typeof window !== 'undefined' ? window : globalThis);
  /** @type {Set<(event: { type: string, payload?: any, timestamp: number }) => void>} */
  const subscribers = new Set();

  function emit(type, payload) {
    const evt = { type, payload, timestamp: Date.now() };
    for (const fn of subscribers) {
      try {
        fn(evt);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  function getSafeSnapshot() {
    const snap = adapter?.getSnapshot?.() || {};
    const cloned = safeCloneJson({
      statData: snap.statData || {},
      sidecarData: snap.sidecarData || {},
      activeOnDaoyuan: Boolean(snap.activeOnDaoyuan),
      floorId: snap.floorId ?? 'latest',
      floorLabel: snap.floorLabel || '',
      isLatestFloor: true,
      portraitRev: snap.portraitRev || 0,
      extraApiStatus: adapter?.getExtraApiStatus?.() || { state: 'idle', message: '' },
      hudState: hud?.getStateForDebug?.() || null,
      settings: {
        ...(snap.settings || {}),
        extraApi: sanitizeExtraApiForPublic(snap.settings?.extraApi),
        promptManager: sanitizePromptManagerForExport(snap.settings?.promptManager),
      },
    });
    return cloned || {};
  }

  const api = {
    getVersion: () => DAOYUAN_API_VERSION,
    getSnapshot: () => getSafeSnapshot(),
    open: () => {
      hud?.openDrawer?.();
      emit('drawer', { open: true });
    },
    close: () => {
      hud?.closeDrawer?.();
      emit('drawer', { open: false });
    },
    toggle: () => {
      hud?.toggleMinimized?.();
      const open = Boolean(hud?.getStateForDebug?.()?.isDrawerOpen);
      emit('drawer', { open });
      return open;
    },
    openCharacter: (charName) => {
      hud?.openCharDetail?.(String(charName || '').trim());
    },
    openSystemPivot: (fortuneName) => {
      hud?.openUserSystemPivot?.(String(fortuneName || '').trim());
    },
    refresh: async (force = true) => {
      await hud?.refresh?.(Boolean(force));
      emit('snapshot', { reason: 'manual-refresh' });
    },
    rescanPortraits: async (allowRemote = false) => {
      const res = (await adapter?.triggerPortraitRescan?.(Boolean(allowRemote))) || null;
      hud?.handlePortraitUpdate?.();
      emit('portrait', { report: res });
      return res;
    },
    bindCharacterPortrait: async (charName, url) => {
      const cleanName = String(charName || '').trim();
      const cleanUrl = String(url || '').trim();
      if (!cleanName || !cleanUrl) {
        throw new Error('bindCharacterPortrait requires non-empty charName and url');
      }
      const pm = await adapter?.ensurePortraitManager?.();
      if (!pm) throw new Error('Portrait manager is unavailable');
      const bound = await pm.bindCustomPortraitUrl(cleanName, cleanUrl);
      hud?.handlePortraitUpdate?.();
      emit('portrait', { charName: cleanName, bound: true });
      return bound;
    },
    getUserDefaultPortraits: () => {
      if (typeof adapter?.getUserDefaultPortraits === 'function') {
        return adapter.getUserDefaultPortraits();
      }
      const pm = adapter?.getPortraitManager?.();
      if (typeof pm?.getUserDefaultPortraits === 'function') {
        return pm.getUserDefaultPortraits();
      }
      const s = adapter?.getSettings?.() || adapter?.getSnapshot?.()?.settings || {};
      return {
        male: s?.userDefaultPortraits?.male || '',
        female: s?.userDefaultPortraits?.female || '',
      };
    },
    setUserDefaultPortraits: (partial) => {
      if (!partial || typeof partial !== 'object') return api.getUserDefaultPortraits();
      let next = null;
      if (typeof adapter?.setUserDefaultPortraits === 'function') {
        next = adapter.setUserDefaultPortraits(partial);
      } else {
        const cur = api.getUserDefaultPortraits();
        next = {
          male: typeof partial.male === 'string' && partial.male.trim() ? partial.male.trim() : cur.male,
          female: typeof partial.female === 'string' && partial.female.trim() ? partial.female.trim() : cur.female,
        };
        adapter?.onUpdateSettings?.({ userDefaultPortraits: next });
        adapter?.getPortraitManager?.()?.setUserDefaultPortraits?.(next);
      }
      hud?.handlePortraitUpdate?.();
      emit('portrait', { userDefaultPortraits: next });
      emit('settings', { userDefaultPortraits: next });
      return next;
    },
    resetUserDefaultPortraits: () => {
      let next = null;
      if (typeof adapter?.resetUserDefaultPortraits === 'function') {
        next = adapter.resetUserDefaultPortraits();
      } else {
        next = adapter?.getPortraitManager?.()?.resetUserDefaultPortraits?.() || api.getUserDefaultPortraits();
        adapter?.onUpdateSettings?.({ userDefaultPortraits: next });
      }
      hud?.handlePortraitUpdate?.();
      emit('portrait', { userDefaultPortraits: next, reset: true });
      emit('settings', { userDefaultPortraits: next });
      return next;
    },
    runExtraAnalysis: async (runOpts = {}) => {
      if (typeof adapter?.runExtraSidecarAnalysis !== 'function') {
        return { ok: false, error: '当前宿主未挂载独立解析引擎' };
      }
      const res = await adapter.runExtraSidecarAnalysis({ force: true, ...(runOpts || {}) });
      await hud?.refresh?.(true);
      emit('extra-api', { ok: Boolean(res?.ok), inSceneCount: res?.inSceneCount || 0 });
      return res;
    },
    abortExtraRequest: (reason) => {
      if (typeof adapter?.abortExtraApiRequest !== 'function') {
        return { ok: false, aborted: false, message: '当前宿主未挂载中止接口' };
      }
      const res = adapter.abortExtraApiRequest(reason);
      emit('extra-api', { aborted: Boolean(res?.aborted), message: res?.message || '' });
      return res;
    },
    getApiConfig: () => {
      const settings = adapter?.getSettings?.() || adapter?.getSnapshot?.()?.settings || {};
      return sanitizeExtraApiForPublic(settings.extraApi);
    },
    getOutputMode: () => {
      if (typeof adapter?.getOutputMode === 'function') {
        return adapter.getOutputMode();
      }
      const settings = adapter?.getSettings?.() || adapter?.getSnapshot?.()?.settings || {};
      return Boolean(settings.extraApi?.enabled) ? 'extra-api' : 'main-chat';
    },
    setOutputMode: (mode, opts = {}) => {
      const targetMode = mode === 'extra-api' ? 'extra-api' : 'main-chat';
      let res = null;
      if (typeof adapter?.setOutputMode === 'function') {
        res = adapter.setOutputMode(targetMode, opts);
      } else {
        const cur = normalizeExtraApiConfig(
          adapter?.getSettings?.()?.extraApi || adapter?.getSnapshot?.()?.settings?.extraApi
        );
        const merged =
          opts?.draftExtraApi && typeof opts.draftExtraApi === 'object'
            ? normalizeExtraApiConfig({ ...cur, ...opts.draftExtraApi })
            : cur;
        if (targetMode === 'extra-api') {
          const check = validateExtraApiCredentials(merged);
          if (!check.ready) {
            if (!opts?.silent) adapter?.notifyHost?.('warning', check.reason);
            res = {
              ok: false,
              switched: false,
              mode: api.getOutputMode(),
              openConfigHub: true,
              triggeredAnalysis: false,
              missingFields: check.missingFields,
              reason: check.reason,
              message: check.reason,
            };
          } else {
            const next = normalizeExtraApiConfig({ ...merged, enabled: true, autoParseOnMissing: true });
            adapter?.onUpdateSettings?.({ extraApi: next });
            res = {
              ok: true,
              switched: true,
              mode: 'extra-api',
              openConfigHub: false,
              triggeredAnalysis: false,
              missingFields: [],
              extraApi: sanitizeExtraApiForPublic(next),
            };
          }
        } else {
          const next = normalizeExtraApiConfig({ ...merged, enabled: false });
          adapter?.onUpdateSettings?.({ extraApi: next });
          res = {
            ok: true,
            switched: true,
            mode: 'main-chat',
            openConfigHub: false,
            triggeredAnalysis: false,
            missingFields: [],
            extraApi: sanitizeExtraApiForPublic(next),
          };
        }
      }
      if (res?.openConfigHub && opts?.autoOpenHub !== false) {
        hud?.openDrawer?.();
        hud?.openApiPopover?.('api');
      }
      hud?.syncTopbarControls?.();
      emit('output-mode', {
        mode: api.getOutputMode(),
        switched: Boolean(res?.switched),
        openConfigHub: Boolean(res?.openConfigHub),
        triggeredAnalysis: Boolean(res?.triggeredAnalysis),
      });
      if (res?.switched) {
        emit('settings', {
          extraApi: api.getApiConfig(),
          outputMode: api.getOutputMode(),
        });
      }
      return res;
    },
    updateApiConfig: (partial) => {
      if (!partial || typeof partial !== 'object') return api.getApiConfig();
      const current = adapter?.getSettings?.()?.extraApi || adapter?.getSnapshot?.()?.settings?.extraApi || {};
      const next = { ...current, ...partial };
      adapter?.onUpdateSettings?.({ extraApi: next });
      hud?.syncTopbarControls?.();
      emit('settings', { extraApi: sanitizeExtraApiForPublic(next) });
      return api.getApiConfig();
    },
    getPromptConfig: () => {
      const settings = adapter?.getSettings?.() || adapter?.getSnapshot?.()?.settings || {};
      return sanitizePromptManagerForExport(settings.promptManager);
    },
    updatePromptConfig: (partial) => {
      if (!partial || typeof partial !== 'object') return api.getPromptConfig();
      const current = normalizePromptManagerConfig(
        adapter?.getSettings?.()?.promptManager || adapter?.getSnapshot?.()?.settings?.promptManager
      );
      const next = normalizePromptManagerConfig({ ...current, ...partial });
      adapter?.onUpdateSettings?.({ promptManager: next });
      emit('settings', { promptManager: sanitizePromptManagerForExport(next) });
      return api.getPromptConfig();
    },
    resetCorePrompts: () => {
      const res = adapter?.resetCorePrompts?.();
      const out = sanitizePromptManagerForExport(res || api.getPromptConfig());
      emit('settings', { promptManager: out });
      return out;
    },
    listTavernPresets: () => {
      return adapter?.listTavernPresets?.() || [];
    },
    importTavernPresetObject: (presetObj, name = '') => {
      const res = adapter?.importTavernPresetObject?.(presetObj, name);
      if (res?.ok) {
        emit('settings', { promptManager: api.getPromptConfig() });
      }
      return res || { ok: false, error: '当前宿主不支持导入预设对象' };
    },
    previewAssembledPrompts: (opts = {}) => {
      return adapter?.previewAssembledPrompts?.(opts) || null;
    },
    registerL2Widget: (widgetDef) => {
      const registered = registerL2Widget(widgetDef);
      emit('l2-widgets', { action: 'register', id: registered.id });
      void hud?.refresh?.(true);
      return {
        id: registered.id,
        version: registered.version,
        title: registered.title,
        side: registered.side,
        matchMode: registered.matchMode || 'any',
        hasCanShow: typeof registered.canShow === 'function',
        enabled: registered.enabled !== false,
        supersedeBuiltin: registered.supersedeBuiltin !== false,
      };
    },
    setL2WidgetEnabled: (widgetId, enabled) => {
      const updated =
        typeof adapter?.setWidgetEnabled === 'function'
          ? adapter.setWidgetEnabled(widgetId, enabled)
          : setL2WidgetEnabled(widgetId, enabled);
      if (updated) {
        emit('l2-widgets', { action: 'toggle', id: String(widgetId || '').trim(), enabled: Boolean(enabled) });
        void hud?.refresh?.(true);
      }
      return updated;
    },
    unregisterL2Widget: (widgetId) => {
      const removed = unregisterL2Widget(widgetId);
      if (removed) {
        emit('l2-widgets', { action: 'unregister', id: String(widgetId || '').trim() });
        void hud?.refresh?.(true);
      }
      return removed;
    },
    listL2Widgets: (opts = {}) => {
      return listL2Widgets({ ...(opts || {}), summaryOnly: true });
    },
    getDebugForceUnlock: () => {
      if (typeof adapter?.getDebugForceUnlock === 'function') {
        return Boolean(adapter.getDebugForceUnlock());
      }
      return Boolean(adapter?.getSettings?.()?.debugForceUnlock || getL2WidgetDebugForceUnlock());
    },
    setDebugForceUnlock: (enabled) => {
      const flag = Boolean(enabled);
      if (typeof adapter?.setDebugForceUnlock === 'function') {
        adapter.setDebugForceUnlock(flag);
      } else {
        setL2WidgetDebugForceUnlock(flag);
        adapter?.onUpdateSettings?.({ debugForceUnlock: flag });
      }
      emit('l2-widgets', { action: 'debug-force-unlock', enabled: flag });
      emit('settings', { debugForceUnlock: flag });
      void hud?.refresh?.(true);
      return flag;
    },
    getCrossRealmFortuneLink: () => {
      if (typeof adapter?.getCrossRealmFortuneLink === 'function') {
        return Boolean(adapter.getCrossRealmFortuneLink());
      }
      const s = adapter?.getSettings?.();
      if (s && 'crossRealmFortuneLink' in s) return Boolean(s.crossRealmFortuneLink);
      return Boolean(getL2WidgetCrossRealmLink());
    },
    setCrossRealmFortuneLink: (enabled) => {
      const flag = Boolean(enabled);
      if (typeof adapter?.setCrossRealmFortuneLink === 'function') {
        adapter.setCrossRealmFortuneLink(flag);
      } else {
        setL2WidgetCrossRealmLink(flag);
        adapter?.onUpdateSettings?.({ crossRealmFortuneLink: flag });
      }
      emit('l2-widgets', { action: 'cross-realm-fortune-link', enabled: flag });
      emit('settings', { crossRealmFortuneLink: flag });
      void hud?.refresh?.(true);
      return flag;
    },
    getEnableDarkLivestream: () => {
      if (typeof adapter?.getEnableDarkLivestream === 'function') {
        return Boolean(adapter.getEnableDarkLivestream());
      }
      const s = adapter?.getSettings?.();
      return s ? s.enableDarkLivestream !== false : true;
    },
    setEnableDarkLivestream: (enabled) => {
      const flag = Boolean(enabled);
      if (typeof adapter?.setEnableDarkLivestream === 'function') {
        adapter.setEnableDarkLivestream(flag);
      } else {
        adapter?.onUpdateSettings?.({ enableDarkLivestream: flag });
      }
      emit('settings', { enableDarkLivestream: flag });
      void hud?.refresh?.(true);
      return flag;
    },
    getDisabledWidgetIds: () => {
      if (typeof adapter?.getDisabledWidgetIds === 'function') {
        return adapter.getDisabledWidgetIds();
      }
      const s = adapter?.getSettings?.();
      return Array.isArray(s?.disabledWidgetIds) ? [...s.disabledWidgetIds] : [];
    },
    getReprocessFloorStatus: () => {
      if (typeof adapter?.getReprocessFloorStatus === 'function') {
        return adapter.getReprocessFloorStatus();
      }
      return {
        canReprocess: false,
        running: false,
        targetIdx: -1,
        prevFloorIdx: -1,
        swipeId: 0,
        reason: '当前宿主未挂载本层变量重算接口',
      };
    },
    reprocessVariables: async (opts = {}) => {
      if (typeof adapter?.reprocessLatestFloorVariables !== 'function') {
        return { ok: false, error: '当前宿主未挂载本层变量重算接口' };
      }
      const res = await adapter.reprocessLatestFloorVariables(opts || {});
      if (res?.ok) {
        hud?.refreshAllMountedL2Widgets?.();
        await hud?.refresh?.(true);
        emit('reprocess-variables', {
          ok: true,
          targetIdx: res.targetIdx,
          prevFloorIdx: res.prevFloorIdx,
          swipeId: res.swipeId,
        });
        emit('snapshot', api.getSnapshot());
      } else {
        emit('reprocess-variables', {
          ok: false,
          blocked: Boolean(res?.blocked),
          reason: res?.reason || res?.error || '',
        });
      }
      return res;
    },
    getFateState: () => {
      if (typeof adapter?.getFateState === 'function') {
        return adapter.getFateState();
      }
      return null;
    },
    upgradeDifficulty: (targetDifficulty) => {
      if (typeof adapter?.upgradeDifficulty !== 'function') {
        return { ok: false, reason: '当前宿主未挂载难度升阶接口' };
      }
      const res = adapter.upgradeDifficulty(targetDifficulty);
      if (res?.ok) {
        void hud?.refresh?.(true);
        emit('fate-updated', { action: 'difficulty-upgrade', difficulty: res.difficulty });
      }
      return res;
    },
    generateBreakthroughTriple: () => {
      if (typeof adapter?.generateBreakthroughTriple !== 'function') {
        return { ok: false, reason: '当前宿主未挂载破境三选一接口' };
      }
      const res = adapter.generateBreakthroughTriple();
      if (res?.ok) {
        void hud?.refresh?.(true);
        emit('fate-updated', { action: 'triple-offer', choices: res.choices });
      }
      return res;
    },
    executeBreakthroughDraw: async (opts = {}) => {
      if (typeof adapter?.executeBreakthroughDraw !== 'function') {
        return { ok: false, reason: '当前宿主未挂载破境抽取接口' };
      }
      const res = await adapter.executeBreakthroughDraw(opts || {});
      if (res?.ok) {
        hud?.refreshAllMountedL2Widgets?.();
        await hud?.refresh?.(true);
        emit('fate-updated', { action: 'breakthrough-draw', drawnFortune: res.drawnFortune });
        emit('snapshot', api.getSnapshot());
      }
      return res;
    },
    executeRegularStrengthen: async (opts = {}) => {
      if (typeof adapter?.executeRegularStrengthen !== 'function') {
        return { ok: false, reason: '当前宿主未挂载气运强化接口' };
      }
      const res = await adapter.executeRegularStrengthen(opts || {});
      if (res?.ok) {
        hud?.refreshAllMountedL2Widgets?.();
        await hud?.refresh?.(true);
        emit('fate-updated', { action: 'regular-strengthen', succeeded: res.succeeded, targetName: res.targetName });
        emit('snapshot', api.getSnapshot());
      }
      return res;
    },
    executeHeartSealAction: async (opts = {}) => {
      if (typeof adapter?.executeHeartSealAction !== 'function') {
        return { ok: false, reason: '当前宿主未挂载道侣心印接口' };
      }
      const res = await adapter.executeHeartSealAction(opts || {});
      if (res?.ok) {
        hud?.refreshAllMountedL2Widgets?.();
        await hud?.refresh?.(true);
        emit('fate-updated', { action: 'heart-seal', subAction: res.action, succeeded: res.succeeded });
        emit('snapshot', api.getSnapshot());
      }
      return res;
    },
    manualClaimCompanionSeal: (charName, realmStr = '') => {
      if (typeof adapter?.manualClaimCompanionSeal !== 'function') {
        return { ok: false, reason: '当前宿主未挂载手动补录心印接口' };
      }
      const res = adapter.manualClaimCompanionSeal(charName, realmStr);
      if (res?.ok) {
        void hud?.refresh?.(true);
        emit('fate-updated', { action: 'heart-seal-manual', charName });
      }
      return res;
    },
    subscribe: (listener) => {
      if (typeof listener !== 'function') return () => {};
      subscribers.add(listener);
      return () => {
        subscribers.delete(listener);
      };
    },
  };

  if (targetWin && typeof targetWin === 'object') {
    targetWin.DaoyuanMysticEye = api;
  }

  function destroy() {
    subscribers.clear();
    if (targetWin && targetWin.DaoyuanMysticEye === api) {
      try {
        delete targetWin.DaoyuanMysticEye;
      } catch {
        targetWin.DaoyuanMysticEye = undefined;
      }
    }
  }

  return { api, emit, destroy };
}
