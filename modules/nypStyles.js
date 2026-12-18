/**
 * Verbatim v0.28 `.nyp-*` ShadowDOM Stylesheet & 4-Theme Palettes + Narrow-Safe L2 Sub-Widget Styles (《道渊 5.5》 v1.3.0).
 *
 * Strict ShadowDOM Boundary (Redlines 1, 2, 3, 5):
 *  - 100% of `.nyp-*` dual-pane scroll & L2 sub-instrument styles are injected inline inside the Mystic Eye ShadowRoot `<style>`.
 *  - Host document `<style id="nyp-mvu-floating-host-style">` ONLY styles `#nyp-mvu-floating-orb`, `#nyp-mvu-floating-backdrop`,
 *    `#nyp-mvu-floating-drawer`, and `#nyp-global-lightbox` — zero host ST tag pollution.
 *  - Every font-size is strictly `>= 11.5px`; mobile L2 (~255px-275px) enforces `min-width: 0; max-width: 100%; box-sizing: border-box`.
 *  - Zero chat-input action button styles.
 */

export const NYP_THEME_PALETTES = {
  'pine-gold': {
    label: '青黛鎏金（道渊松烟）',
    bgStart: '#12211e',
    bgEnd: '#192c28',
    borderMain: 'rgba(198,174,126,0.38)',
    topbarBg: 'rgba(198,174,126,0.09)',
    topbarBorder: 'rgba(198,174,126,0.24)',
    goldText: '#e6cb94',
    accentGold: '#d4b574',
    accentFav: '#7fd1c7',
    accentLust: '#f28da8',
    accentWeak: '#c395f5',
  },
  'obsidian-gold': {
    label: '玄墨暗金（NyPigment 原版）',
    bgStart: '#13141d',
    bgEnd: '#1c1a28',
    borderMain: 'rgba(229,195,137,0.34)',
    topbarBg: 'rgba(229,195,137,0.09)',
    topbarBorder: 'rgba(229,195,137,0.22)',
    goldText: '#edd09d',
    accentGold: '#e5c389',
    accentFav: '#7fd1c7',
    accentLust: '#f28da8',
    accentWeak: '#c395f5',
  },
  'jade-celestial': {
    label: '瑶池青玉（清冷仙道）',
    bgStart: '#10181d',
    bgEnd: '#152229',
    borderMain: 'rgba(127,209,199,0.34)',
    topbarBg: 'rgba(127,209,199,0.09)',
    topbarBorder: 'rgba(127,209,199,0.22)',
    goldText: '#b8efe7',
    accentGold: '#7fd1c7',
    accentFav: '#8be8dc',
    accentLust: '#f29cb8',
    accentWeak: '#b5a6f8',
  },
  'crimson-lotus': {
    label: '合欢绛紫（魅影春思）',
    bgStart: '#1a121c',
    bgEnd: '#251729',
    borderMain: 'rgba(242,141,168,0.34)',
    topbarBg: 'rgba(242,141,168,0.09)',
    topbarBorder: 'rgba(242,141,168,0.22)',
    goldText: '#f7c6d4',
    accentGold: '#f28da8',
    accentFav: '#7fd1c7',
    accentLust: '#ff85a6',
    accentWeak: '#d4a5ff',
  },
};

export function resolveNypThemePalette(themeKey) {
  return NYP_THEME_PALETTES[themeKey] || NYP_THEME_PALETTES['pine-gold'];
}

export function hexToRgbTriplet(rawColor, fallback = '14, 28, 26') {
  const s = String(rawColor || '').trim();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }
  const rgb = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `${rgb[1]}, ${rgb[2]}, ${rgb[3]}`;
  return fallback;
}

/**
 * Host document CSS strictly scoped to `#nyp-mvu-floating-*` & `#nyp-global-lightbox`.
 */
export function buildHostFloatingShellCss(themeKey) {
  const palette = resolveNypThemePalette(themeKey);
  return `
    #chat .mes_text mysticeyedata,
    #chat .mes_text mystic_eye_data,
    #chat .mes_text daoyuan_qiyun,
    #chat .mes_text daoyuan_mysticeye_rule {
      display: none !important;
    }
    #nyp-mvu-floating-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483640;
      background: rgba(4, 10, 9, 0.36);
      opacity: 0;
      pointer-events: none;
      visibility: hidden;
      transition: opacity 0.2s ease;
    }
    #nyp-mvu-floating-backdrop.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: none;
    }
    #nyp-mvu-floating-backdrop.is-open.is-clickable {
      pointer-events: auto;
    }
    #nyp-mvu-floating-orb {
      position: fixed;
      left: 0;
      top: 0;
      z-index: 2147483641;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      cursor: grab;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: ${palette.goldText};
      font-family: "Noto Serif SC", "PingFang SC", sans-serif;
      transition: opacity 0.2s ease 0.12s, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, box-shadow 0.16s ease, visibility 0s linear 0.12s;
    }
    #nyp-mvu-floating-orb > * { pointer-events: none; }
    #nyp-mvu-floating-orb.is-mobile-mode {
      width: 42px;
      height: 42px;
      padding: 0;
      border-radius: 50%;
      font-size: 17px;
      font-weight: 700;
      background: radial-gradient(circle at 32% 28%, rgba(28, 50, 45, 0.96), rgba(10, 20, 18, 0.98));
      border: 1.5px solid rgba(230, 203, 148, 0.68);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(246, 223, 181, 0.22);
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }
    #nyp-mvu-floating-orb.is-mobile-mode .nyp-orb-glyph { line-height: 1; }
    #nyp-mvu-floating-orb.is-mobile-mode .nyp-orb-badge {
      position: absolute;
      right: -3px;
      bottom: -3px;
      min-width: 18px;
      height: 18px;
      padding: 0 3px;
      border-radius: 999px;
      background: #12211e;
      border: 1px solid rgba(230, 203, 148, 0.65);
      color: #f3dfb6;
      font-size: 11.5px;
      line-height: 16px;
      text-align: center;
      font-family: sans-serif;
      font-weight: 700;
    }
    #nyp-mvu-floating-orb.is-mobile-mode.is-crisis .nyp-orb-badge {
      background: #e06b88;
      color: #fff6f8;
    }
    #nyp-mvu-floating-orb.is-desktop-mode {
      min-height: 36px;
      padding: 6px 15px;
      border-radius: 999px;
      font-size: 13.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      white-space: nowrap;
      background: linear-gradient(145deg, rgba(25, 44, 40, 0.94), rgba(14, 27, 24, 0.96));
      border: 1px solid rgba(230, 203, 148, 0.5);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(246, 223, 181, 0.18);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }
    #nyp-mvu-floating-orb.is-crisis {
      border-color: rgba(242, 141, 168, 0.82);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.72), 0 0 14px rgba(242, 141, 168, 0.34);
    }
    #nyp-mvu-floating-orb.is-dragging {
      cursor: grabbing;
      transition: none !important;
      will-change: transform;
    }
    #nyp-mvu-floating-orb.is-hidden-for-drawer {
      opacity: 0 !important;
      pointer-events: none !important;
      visibility: hidden;
      transition: opacity 0.12s ease 0s, visibility 0s linear 0.12s;
    }
    #nyp-mvu-floating-drawer {
      position: fixed;
      z-index: 2147483639;
      display: flex;
      flex-direction: column;
      border-radius: 28px;
      overflow: hidden;
      background: linear-gradient(168deg, ${palette.bgStart} 0%, ${palette.bgEnd} 100%);
      border: 1px solid ${palette.borderMain};
      box-shadow: 0 18px 46px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(246, 223, 181, 0.14);
      transform-origin: var(--nyp-origin-x, 50%) var(--nyp-origin-y, 50%);
      opacity: 0;
      transform: scale(0.08);
      pointer-events: none;
      visibility: hidden;
      will-change: transform, opacity;
      transition: transform 0.26s cubic-bezier(0.32, 0, 0.20, 1), opacity 0.22s cubic-bezier(0.32, 0, 0.20, 1), border-radius 0.26s cubic-bezier(0.32, 0, 0.20, 1), visibility 0s linear 0.26s;
    }
    #nyp-mvu-floating-backdrop.is-sandbox-scoped,
    #nyp-mvu-floating-orb.is-sandbox-scoped,
    #nyp-mvu-floating-drawer.is-sandbox-scoped {
      position: absolute;
    }
    #nyp-mvu-floating-backdrop.is-sandbox-scoped {
      z-index: 40;
    }
    #nyp-mvu-floating-orb.is-sandbox-scoped {
      z-index: 41;
    }
    #nyp-mvu-floating-drawer.is-sandbox-scoped {
      z-index: 39;
    }
    #nyp-mvu-floating-drawer.is-mobile-mode {
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
    #nyp-mvu-floating-drawer.is-desktop-mode {
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }
    #nyp-mvu-floating-drawer.is-opening-prep {
      transition: none !important;
      opacity: 0 !important;
      transform: scale(0.08) !important;
      border-radius: 28px !important;
      visibility: visible !important;
    }
    #nyp-mvu-floating-drawer.is-open {
      z-index: 2147483642;
      opacity: 1;
      transform: scale(1);
      border-radius: 12px;
      pointer-events: auto;
      visibility: visible;
      transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.32s cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0s;
    }
    #nyp-mvu-floating-drawer.is-sandbox-scoped.is-open {
      z-index: 42;
    }
    #nyp-mvu-floating-drawer.is-dragging {
      transition: none !important;
      will-change: left, top;
    }

    /* Host-scoped Lightbox & Portrait Manager (clean form reset without !important bloat, >= 11.5px floor) */
    #nyp-global-lightbox,
    #nyp-global-lightbox * {
      box-sizing: border-box;
    }
    #nyp-global-lightbox {
      position: fixed;
      inset: 0;
      z-index: 2147483646;
      background: rgba(5, 10, 9, 0.84);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 12px;
      font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      line-height: 1.5;
      color: #EEF2EC;
    }
    #nyp-global-lightbox button,
    #nyp-global-lightbox input {
      appearance: none;
      -webkit-appearance: none;
      margin: 0;
      font-family: inherit;
      line-height: 1.35;
      box-sizing: border-box;
    }
    #nyp-global-lightbox .nyp-lb-card {
      width: min(94vw, 540px);
      max-width: 100%;
      max-height: 88dvh;
      overflow-y: auto;
      overflow-x: hidden;
      background: linear-gradient(165deg, ${palette.bgStart} 0%, ${palette.bgEnd} 100%);
      border: 1px solid ${palette.borderMain};
      border-radius: 12px;
      padding: 12px;
      color: #EEF2EC;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.86);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    #nyp-global-lightbox .nyp-lb-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }
    #nyp-global-lightbox .nyp-lb-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1;
    }
    #nyp-global-lightbox .nyp-lb-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    #nyp-global-lightbox .nyp-lb-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 15.5px;
      font-weight: 700;
      color: ${palette.goldText};
    }
    #nyp-global-lightbox .nyp-lb-src-tag {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      color: #5AD2BA;
      background: rgba(90, 210, 186, 0.14);
      border: 1px solid rgba(90, 210, 186, 0.36);
    }
    #nyp-global-lightbox .nyp-lb-sub {
      font-size: 12px;
      color: #9EB5B0;
      overflow-wrap: anywhere;
    }
    #nyp-global-lightbox .nyp-lb-img-wrap {
      width: 100%;
      max-height: 44dvh;
      min-height: 140px;
      flex-shrink: 0;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid rgba(226, 194, 133, 0.28);
      background: radial-gradient(circle at 50% 35%, rgba(226, 194, 133, 0.08), rgba(6, 12, 11, 0.85));
      display: flex;
      align-items: center;
      justify-content: center;
      transition: max-height 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #nyp-global-lightbox .nyp-lb-img {
      width: 100%;
      max-height: 44dvh;
      object-fit: contain;
      object-position: center top;
      display: block;
      transition: max-height 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #nyp-global-lightbox .nyp-lb-card[data-picker-open="1"] .nyp-lb-img-wrap,
    #nyp-global-lightbox .nyp-lb-card[data-picker-open="1"] .nyp-lb-img {
      max-height: 22dvh;
      min-height: 108px;
    }
    #nyp-global-lightbox .nyp-lb-lore {
      font-size: 12px;
      line-height: 1.5;
      color: #d6e2de;
      background: rgba(9, 18, 16, 0.62);
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid rgba(226, 194, 133, 0.16);
      max-height: 76px;
      overflow-y: auto;
    }
    #nyp-global-lightbox .nyp-lb-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      padding-top: 8px;
      border-top: 1px solid rgba(226, 194, 133, 0.16);
    }
    #nyp-global-lightbox .nyp-lb-btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 36px;
      padding: 6px 11px;
      border-radius: 7px;
      border: 1px solid rgba(226, 194, 133, 0.36);
      background: rgba(15, 29, 26, 0.88);
      color: #EEF2EC;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      touch-action: manipulation;
      transition: border-color 0.16s ease, color 0.16s ease, background 0.16s ease;
    }
    #nyp-global-lightbox .nyp-lb-btn:hover {
      border-color: ${palette.goldText};
      color: ${palette.goldText};
      background: rgba(226, 194, 133, 0.14);
    }
    #nyp-global-lightbox .nyp-lb-btn.is-active {
      border-color: #5AD2BA;
      color: #5AD2BA;
      background: rgba(90, 210, 186, 0.14);
    }
    #nyp-global-lightbox .nyp-lb-status {
      font-size: 12px;
      color: #9be0d7;
      min-height: 18px;
      overflow-wrap: anywhere;
    }
    #nyp-global-lightbox .nyp-lb-url-bar,
    #nyp-global-lightbox .nyp-lb-pack-bar {
      display: none;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      padding: 8px;
      border-radius: 8px;
      background: rgba(9, 18, 16, 0.64);
      border: 1px dashed rgba(226, 194, 133, 0.28);
    }
    #nyp-global-lightbox .nyp-lb-url-bar[data-open="1"],
    #nyp-global-lightbox .nyp-lb-pack-bar[data-open="1"] {
      display: flex;
    }
    #nyp-global-lightbox .nyp-lb-inp {
      flex: 1 1 160px;
      min-width: 0;
      min-height: 36px;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid rgba(226, 194, 133, 0.34);
      background: rgba(7, 15, 14, 0.82);
      color: #EEF2EC;
      font-size: 12.5px;
      outline: none;
    }
    #nyp-global-lightbox .nyp-lb-inp:focus {
      border-color: ${palette.goldText};
    }
    #nyp-global-lightbox .nyp-glb-picker {
      display: none;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
      border-top: 1px dashed rgba(226, 194, 133, 0.28);
      min-width: 0;
    }
    #nyp-global-lightbox .nyp-glb-picker[data-open="1"] {
      display: flex;
    }
    #nyp-global-lightbox .nyp-glb-scope-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      align-items: center;
    }
    #nyp-global-lightbox .nyp-glb-scope-btn {
      cursor: pointer;
      min-height: 30px;
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid rgba(226, 194, 133, 0.26);
      background: rgba(11, 22, 20, 0.78);
      color: #a8beb9;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
    }
    #nyp-global-lightbox .nyp-glb-scope-btn:hover {
      border-color: rgba(226, 194, 133, 0.62);
      color: #EEF2EC;
    }
    #nyp-global-lightbox .nyp-glb-scope-btn.is-active {
      border-color: ${palette.goldText};
      background: rgba(226, 194, 133, 0.18);
      color: ${palette.goldText};
    }
    #nyp-global-lightbox .nyp-glb-theme-pills {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      gap: 4px;
      scrollbar-width: none;
    }
    #nyp-global-lightbox .nyp-glb-theme-pills::-webkit-scrollbar {
      display: none;
    }
    #nyp-global-lightbox .nyp-glb-theme-pill {
      cursor: pointer;
      min-height: 24px;
      padding: 1px 8px;
      border-radius: 999px;
      border: 1px solid rgba(90, 210, 186, 0.24);
      background: rgba(9, 19, 17, 0.72);
      color: #9EB5B0;
      font-size: 11.5px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    #nyp-global-lightbox .nyp-glb-theme-pill.is-active {
      border-color: #5AD2BA;
      background: rgba(90, 210, 186, 0.16);
      color: #5AD2BA;
      font-weight: 600;
    }
    #nyp-global-lightbox .nyp-glb-empty {
      grid-column: 1 / -1;
      padding: 16px 10px;
      border-radius: 8px;
      border: 1px dashed rgba(226, 194, 133, 0.26);
      background: rgba(9, 18, 16, 0.56);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      color: #9EB5B0;
      font-size: 12px;
    }
    #nyp-global-lightbox .nyp-glb-pk-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      min-width: 0;
    }
    #nyp-global-lightbox .nyp-glb-pk-page {
      font-size: 12px;
      color: ${palette.goldText};
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    #nyp-global-lightbox .nyp-glb-pk-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 7px;
      min-width: 0;
      max-height: 36dvh;
      overflow-y: auto;
      padding-right: 2px;
      scrollbar-width: thin;
      scrollbar-color: rgba(226, 194, 133, 0.34) transparent;
    }
    #nyp-global-lightbox .nyp-glb-pk-seal {
      width: 100%;
      aspect-ratio: 3 / 4;
      border-radius: 5px;
      background: linear-gradient(160deg, rgba(22, 42, 39, 0.9), rgba(10, 20, 18, 0.95));
      border: 1px dashed rgba(226, 194, 133, 0.32);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: "Noto Serif SC", serif;
      font-size: 20px;
      font-weight: 700;
      color: rgba(226, 194, 133, 0.78);
    }
    @media (max-width: 440px) {
      #nyp-global-lightbox .nyp-glb-pk-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      #nyp-global-lightbox .nyp-lb-btn {
        padding: 6px 9px;
        font-size: 11.5px;
      }
    }
    #nyp-global-lightbox .nyp-glb-pk-cell {
      cursor: pointer;
      border-radius: 8px;
      border: 1px solid rgba(226, 194, 133, 0.2);
      background: rgba(8, 16, 14, 0.68);
      padding: 4px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      align-items: center;
      min-width: 0;
      overflow: hidden;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    #nyp-global-lightbox .nyp-glb-pk-cell:hover {
      transform: translateY(-2px);
      border-color: ${palette.goldText};
    }
    #nyp-global-lightbox .nyp-glb-pk-thumb {
      width: 100%;
      aspect-ratio: 3 / 4;
      object-fit: cover;
      object-position: center top;
      border-radius: 5px;
      background: rgba(0, 0, 0, 0.45);
      display: block;
    }
    #nyp-global-lightbox .nyp-glb-pk-lbl {
      font-size: 11.5px;
      color: #d8e2de;
      width: 100%;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    @media (max-width: 640px), (pointer: coarse) {
      #nyp-global-lightbox {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        background: rgba(5, 10, 9, 0.92);
      }
    }
  `;
}

/**
 * Full ShadowRoot CSS combining verbatim v0.28 `.nyp-*` HUD rules + narrow-safe L2 sub-widget rules.
 */
export function buildNypShadowCss(themeKey, opts = {}) {
  const palette = resolveNypThemePalette(themeKey);
  const isLatestFloor = opts.isLatestFloor !== false;
  const headBg = palette.bgEnd || '#0E1C1A';
  const cardBg = palette.bgStart || '#11211F';
  const scrimRgb = hexToRgbTriplet(headBg, '14, 28, 26');
  const cardRgb = hexToRgbTriplet(cardBg, '17, 33, 31');
  const accentGoldRgb = hexToRgbTriplet(palette.accentGold || palette.goldText, '229, 195, 137');
  const accentFavRgb = hexToRgbTriplet(palette.accentFav || '#F28DA8', '242, 141, 168');
  const accentJadeRgb = hexToRgbTriplet(palette.accentJade || '#7FD1C7', '127, 209, 199');

  return `
  @keyframes nypCharSwitch { from { opacity: 0.22; } to { opacity: 1; } }
  @keyframes nypSubModalPop {
    from { opacity: 0; transform: translateY(6px) scale(0.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  /* v1.9: FLIP 飞行态坚持纯 GPU 零动态高斯模糊（侧轨切人保留独立柔焦定焦） */
  @keyframes nypRailAvatarFocus {
    0% { opacity: 0.38; filter: blur(3.5px) brightness(1.03); transform: scale(1.03); }
    100% { opacity: 1; filter: blur(0px) brightness(1); transform: scale(1); }
  }
  @keyframes nypRailHeadArtFocus {
    0% { opacity: 0.28; filter: blur(3.5px) brightness(1.04) contrast(1.02); transform: scale(1.03); }
    100% { opacity: 0.62; filter: blur(0px) brightness(1.04) contrast(1.02); transform: scale(1); }
  }
  @keyframes nypTabFade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes nypApiPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(90,210,186,0.34); } 50% { box-shadow: 0 0 0 4px rgba(90,210,186,0.08); } }
  *, *::before, *::after { box-sizing: border-box; }
  :host { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; position: relative; }
  :host(:not(.is-open)), :host(:not(.is-open)) * { pointer-events: none !important; }

  /* HUD 顶栏、独立 API 枢机配置浮层与内嵌预览外壳 */
  .nyp-hud-shell { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; background: linear-gradient(168deg, ${palette.bgStart} 0%, ${palette.bgEnd} 100%); border-radius: inherit; overflow: hidden; box-shadow: inset 0 1px 0 rgba(${accentGoldRgb}, 0.16); }
  .nyp-hud-shell.is-embedded-preview { border: 1px solid ${palette.borderMain}; border-radius: 12px; box-shadow: 0 16px 40px rgba(0,0,0,0.62), inset 0 1px 0 rgba(238,214,162,0.18); }
  .nyp-hud-bar { background: linear-gradient(90deg, rgba(230,203,148,0.13) 0%, ${palette.topbarBg} 46%, rgba(8,16,14,0.68) 100%); border-bottom: 1px solid ${palette.topbarBorder}; box-shadow: inset 0 1px 0 rgba(${accentGoldRgb}, 0.14); user-select: none; color: ${palette.goldText}; flex-shrink: 0; }
  .nyp-hud-bar.is-desktop-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 12px; cursor: grab; font-size: 13px; }
  .nyp-hud-bar.is-desktop-bar.is-dragging { cursor: grabbing; }
  .nyp-hud-bar.is-mobile-bar { display: flex; flex-direction: column; gap: 4px; padding: 7px 9px 6px; cursor: default; font-size: 13px; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
  .nyp-hud-bar.is-mobile-bar .nyp-hud-ops { gap: 4px; flex-wrap: nowrap; }
  .nyp-hud-bar.is-mobile-bar .nyp-hud-btn { padding: 2px 6px; font-size: 11.5px; white-space: nowrap; flex-shrink: 0; }
  .nyp-hud-bar.is-mobile-bar .nyp-hud-floor-tag { padding: 1px 6px; font-size: 11.5px; }
  .nyp-hud-bar.is-mobile-bar .nyp-hud-floor-tag.is-row2-floor { padding: 0 5px; line-height: 1.3; flex-shrink: 0; border-radius: 4px; }
  .nyp-hud-row1 { display: flex; justify-content: space-between; align-items: center; gap: 6px; min-width: 0; flex-wrap: nowrap; overflow: hidden; }
  .nyp-hud-row2 { width: 100%; display: flex; align-items: center; gap: 4px; font-family: "PingFang SC", sans-serif; font-size: 11.5px; line-height: 1.25; color: #cfe0db; white-space: nowrap; overflow: hidden; letter-spacing: 0.01em; min-width: 0; }
  .nyp-hud-title { font-family: "Noto Serif SC", "Songti SC", serif; font-weight: 700; letter-spacing: 0.04em; white-space: nowrap; overflow: hidden; min-width: 0; flex: 1 1 auto; display: flex; align-items: center; }
  .nyp-hud-title-brand { flex-shrink: 0; white-space: nowrap; display: inline-flex; align-items: center; gap: 5px; }
  .nyp-hud-crest-svg { width: 16px; height: 16px; flex-shrink: 0; display: inline-block; filter: drop-shadow(0 0 4px rgba(${accentGoldRgb}, 0.45)); }
  .nyp-hud-meta { font-family: "PingFang SC", sans-serif; color: #cfe0db; font-weight: 400; margin-left: 8px; font-size: 11.5px; letter-spacing: 0; min-width: 0; flex: 1 1 auto; display: inline-flex; align-items: center; gap: 4px; overflow: hidden; }
  .nyp-meta-loc { flex: 0 2 auto; min-width: 3.6em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-meta-sep { flex-shrink: 0; opacity: 0.56; }
  .nyp-meta-time { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #d8e6e2; }
  .nyp-meta-crisis { flex: 0 0 auto; flex-shrink: 0; max-width: 14em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #E2C285; }
  .nyp-meta-crisis.is-alert { color: #E88378; font-weight: 600; }
  .nyp-hud-bar.is-mobile-bar .nyp-meta-loc { flex: 0 1 auto; min-width: 2.5em; max-width: 34%; }
  .nyp-hud-bar.is-mobile-bar .nyp-meta-time { flex: 1 1 auto; min-width: 3.5em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-hud-bar.is-mobile-mode .nyp-meta-crisis,
  .nyp-hud-bar.is-mobile-bar .nyp-meta-crisis { flex: 0 0 auto; flex-shrink: 0; max-width: none; white-space: nowrap; }
  .nyp-hud-ops { display: inline-flex; gap: 5px; align-items: center; flex-shrink: 0; }
  .nyp-hud-btn { position: relative; cursor: pointer; min-height: 26px; min-width: 26px; padding: 2px 8px; border-radius: 5px; border: 1px solid rgba(230,203,148,0.28); background: rgba(10,20,18,0.52); color: #ebe6dd; font-size: 11.5px; line-height: 1.3; white-space: nowrap; flex-shrink: 0; touch-action: manipulation; transition: border-color 0.16s ease, color 0.16s ease, background 0.16s ease, transform 0.12s ease; }
  .nyp-hud-btn::after { content: ""; position: absolute; inset: -6px -3px; }
  .nyp-hud-btn:hover:not([disabled]) { border-color: ${palette.goldText}; color: ${palette.goldText}; background: rgba(230,203,148,0.16); }
  .nyp-hud-btn:active:not([disabled]) { transform: scale(0.95); }
  .nyp-hud-btn[disabled] { opacity: 0.36; cursor: default; }
  .nyp-output-mode-btn { font-weight: 600; border-color: rgba(226,194,133,0.38); background: rgba(226,194,133,0.08); color: #f3e4c3; }
  .nyp-hud-btn.is-api-active { border-color: rgba(90,210,186,0.58); color: #5AD2BA; background: rgba(90,210,186,0.12); }
  .nyp-hud-btn.is-api-running { border-color: #5AD2BA; color: #5AD2BA; animation: nypApiPulse 1.4s ease-in-out infinite; }
  .nyp-hud-btn.is-abort { border-color: rgba(232,131,120,0.68); color: #f6b1a9; background: rgba(120,30,28,0.42); font-weight: 600; }
  .nyp-hud-btn.is-abort:hover:not([disabled]) { border-color: #E88378; color: #fff; background: rgba(168,42,38,0.62); }
  .nyp-hud-floor-tag { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(90,210,186,0.34); background: rgba(90,210,186,0.1); color: ${isLatestFloor ? '#5AD2BA' : '#f6dfb5'}; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nyp-hud-scroll { flex: 1 1 0%; min-height: 0; overflow: hidden; display: flex; flex-direction: column; position: relative; }

  /* 面板内置双页签枢机弹层（三段式吸顶吸底布局：顶栏与页签固定，中区独立滚动，底栏操作与状态条常驻可见） */
  .nyp-api-popover-mask { position: absolute; inset: 0; z-index: 58; background: rgba(4, 10, 9, 0.58); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); display: flex; align-items: flex-start; justify-content: flex-end; padding: 8px; }
  .nyp-api-popover { width: min(100%, 510px); max-height: 100%; height: auto; overflow: hidden; border-radius: 10px; border: 1px solid rgba(226,194,133,0.44); background: linear-gradient(168deg, ${palette.bgStart} 0%, #0b1614 100%); box-shadow: 0 18px 42px rgba(0,0,0,0.8); display: flex; flex-direction: column; color: #EEF2EC; font-size: 12px; }
  .nyp-api-pop-top { flex-shrink: 0; padding: 10px 12px 8px; display: flex; flex-direction: column; gap: 8px; border-bottom: 1px solid rgba(226,194,133,0.18); background: rgba(9, 18, 16, 0.92); }
  .nyp-api-pop-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .nyp-api-pop-title { font-family: "Noto Serif SC", serif; font-size: 13.5px; font-weight: 700; color: ${palette.goldText}; }
  .nyp-api-maint-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 9px; border-radius: 8px; border: 1px solid rgba(90,210,186,0.28); background: rgba(7, 16, 15, 0.84); }
  .nyp-api-maint-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 auto; }
  .nyp-api-maint-title { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: #d8ece7; line-height: 1.3; font-variant-numeric: tabular-nums; }
  .nyp-api-maint-sub { font-size: 12px; color: #9EB5B0; line-height: 1.32; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-reprocess-btn { flex-shrink: 0; min-height: 32px; padding: 4px 10px; font-size: 12px; font-weight: 600; border-color: rgba(90,210,186,0.52); background: rgba(90,210,186,0.12); color: #7ce4cf; font-variant-numeric: tabular-nums; }
  .nyp-reprocess-btn:hover:not([disabled]) { border-color: #5AD2BA; background: rgba(90,210,186,0.22); color: #eefaf7; }
  .nyp-reprocess-btn.is-running { border-color: #5AD2BA; color: #5AD2BA; animation: nypApiPulse 1.4s ease-in-out infinite; }
  .nyp-api-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 3px; border-radius: 8px; background: rgba(7,15,14,0.72); border: 1px solid rgba(226,194,133,0.22); }
  .nyp-api-tab { cursor: pointer; min-height: 30px; padding: 4px 10px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #9EB5B0; font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 600; transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease; touch-action: manipulation; }
  .nyp-api-tab:hover { color: #EEF2EC; background: rgba(226,194,133,0.08); }
  .nyp-api-tab.is-active { background: rgba(226,194,133,0.18); border-color: rgba(226,194,133,0.52); color: ${palette.goldText}; }
  .nyp-api-pop-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; scrollbar-width: thin; scrollbar-color: rgba(226,194,133,0.32) transparent; }
  .nyp-api-pop-foot { flex-shrink: 0; padding: 8px 12px 10px; border-top: 1px solid rgba(226,194,133,0.22); background: rgba(8, 16, 15, 0.96); display: flex; flex-direction: column; gap: 6px; }
  .nyp-api-tab-panel { display: none; flex-direction: column; gap: 8px; }
  .nyp-api-tab-panel.is-active { display: flex; }
  .nyp-output-mode-row { display: flex; flex-direction: column; gap: 5px; padding: 7px 8px; border-radius: 8px; background: rgba(8,16,15,0.68); border: 1px solid rgba(226,194,133,0.22); }
  .nyp-output-mode-seg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; padding: 3px; border-radius: 7px; background: rgba(6,13,12,0.78); border: 1px solid rgba(226,194,133,0.18); }
  .nyp-output-mode-seg-btn { cursor: pointer; min-height: 32px; padding: 4px 8px; border-radius: 5px; border: 1px solid transparent; background: transparent; color: #9EB5B0; font-family: "Noto Serif SC", "PingFang SC", sans-serif; font-size: 12px; font-weight: 600; white-space: nowrap; transition: background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out; touch-action: manipulation; }
  .nyp-output-mode-seg-btn:hover { color: #EEF2EC; background: rgba(226,194,133,0.08); }
  .nyp-output-mode-seg-btn.is-active { background: rgba(226,194,133,0.18); border-color: rgba(226,194,133,0.52); color: ${palette.goldText}; }
  .nyp-output-mode-seg-btn.is-active.is-extra { background: rgba(90,210,186,0.16); border-color: rgba(90,210,186,0.58); color: #5AD2BA; }
  .nyp-api-pop-row { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .nyp-api-pop-row.is-inline { flex-direction: row; align-items: center; justify-content: space-between; gap: 8px; }
  .nyp-api-pop-grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .nyp-api-widget-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 6px 8px; padding: 6px 8px; border-radius: 7px; border: 1px solid rgba(226,194,133,0.22); background: rgba(7,16,15,0.5); }
  .nyp-api-pop-lbl { font-size: 11.5px; color: #9EB5B0; display: flex; align-items: center; gap: 6px; }
  .nyp-api-pop-inp, .nyp-api-pop-sel, .nyp-api-pop-ta { width: 100%; min-height: 32px; padding: 5px 8px; border-radius: 6px; border: 1px solid rgba(226,194,133,0.3); background: rgba(7,15,14,0.82); color: #EEF2EC; font-size: 12px; outline: none; font-family: inherit; }
  .nyp-api-pop-ta { min-height: 76px; resize: vertical; line-height: 1.48; }
  .nyp-api-pop-inp:focus, .nyp-api-pop-sel:focus, .nyp-api-pop-ta:focus { border-color: ${palette.goldText}; }
  .nyp-api-pop-combo { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .nyp-api-pop-combo .nyp-api-pop-inp, .nyp-api-pop-combo .nyp-api-pop-sel { flex: 1 1 140px; min-width: 0; }
  .nyp-api-pop-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .nyp-api-chip { cursor: pointer; padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(226,194,133,0.28); background: rgba(14,28,25,0.78); color: #cfe0db; font-size: 11.5px; transition: border-color 0.14s ease, color 0.14s ease, background 0.14s ease; touch-action: manipulation; }
  .nyp-api-chip:hover { border-color: ${palette.goldText}; color: ${palette.goldText}; background: rgba(226,194,133,0.14); }
  .nyp-api-chip.is-active { border-color: #5AD2BA; color: #5AD2BA; background: rgba(90,210,186,0.14); font-weight: 600; }
  .nyp-api-pop-ops { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .nyp-api-pop-status { font-size: 11.5px; line-height: 1.42; padding: 5px 8px; border-radius: 6px; background: rgba(9,18,16,0.74); border: 1px solid rgba(90,210,186,0.24); color: #9be0d7; overflow-wrap: anywhere; }
  .nyp-api-pop-status[data-tone="error"] { border-color: rgba(232,131,120,0.42); color: #f2a299; }
  .nyp-api-pop-note { font-size: 11.5px; color: #9EB5B0; line-height: 1.45; }
  .nyp-vertex-box { display: flex; flex-direction: column; gap: 7px; padding: 8px; border-radius: 8px; background: rgba(10,22,20,0.72); border: 1px solid rgba(90,210,186,0.28); }
  .nyp-vertex-box-head { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: #5AD2BA; display: flex; align-items: center; justify-content: space-between; gap: 6px; }

  /* 提示词与预设管理器组件样式（无套娃短框，两行舒展条目卡） */
  .nyp-pm-modes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; }
  .nyp-pm-mode-btn { cursor: pointer; text-align: left; padding: 6px 7px; border-radius: 7px; border: 1px solid rgba(226,194,133,0.22); background: rgba(9,18,16,0.72); color: #b8cac5; display: flex; flex-direction: column; gap: 2px; transition: border-color 0.15s ease, background 0.15s ease; touch-action: manipulation; }
  .nyp-pm-mode-btn:hover { border-color: rgba(226,194,133,0.52); color: #EEF2EC; }
  .nyp-pm-mode-btn.is-active { border-color: ${palette.goldText}; background: rgba(226,194,133,0.14); color: #EEF2EC; }
  .nyp-pm-mode-title { font-family: "Noto Serif SC", serif; font-size: 11.5px; font-weight: 700; color: ${palette.goldText}; }
  .nyp-pm-mode-sub { font-size: 11.5px; color: #9EB5B0; line-height: 1.28; }
  .nyp-pm-section { display: flex; flex-direction: column; gap: 7px; padding: 9px; border-radius: 8px; background: rgba(8,16,15,0.68); border: 1px solid rgba(226,194,133,0.2); }
  .nyp-pm-sec-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .nyp-pm-sec-title { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: ${palette.goldText}; }
  .nyp-pm-entry-list { display: flex; flex-direction: column; gap: 6px; }
  .nyp-pm-entry { display: flex; flex-direction: column; gap: 4px; padding: 7px 9px; border-radius: 7px; background: rgba(14,27,25,0.82); border: 1px solid rgba(226,194,133,0.22); transition: border-color 0.15s ease; }
  .nyp-pm-entry:hover { border-color: rgba(226,194,133,0.44); }
  .nyp-pm-entry.is-disabled { opacity: 0.56; border-style: dashed; }
  .nyp-pm-entry-row1 { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .nyp-pm-entry-left { display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1 1 auto; }
  .nyp-pm-entry-name { font-size: 12.5px; font-weight: 700; color: #EEF2EC; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-pm-entry-row2 { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-left: 21px; font-size: 11.5px; color: #9EB5B0; line-height: 1.3; }
  .nyp-pm-meta-dot { opacity: 0.45; }
  .nyp-pm-meta-tag { color: #b8cdc8; }
  .nyp-pm-meta-tag.is-jade { color: #5AD2BA; }
  .nyp-pm-meta-tag.is-gold { color: #E2C285; }
  .nyp-pm-meta-tag.is-warn { color: #E88378; }
  .nyp-pm-badge { display: inline-flex; align-items: center; padding: 1px 5px; border-radius: 999px; font-size: 11.5px; border: 1px solid rgba(226,194,133,0.34); color: #E2C285; background: rgba(226,194,133,0.1); white-space: nowrap; }
  .nyp-pm-badge.is-jade { border-color: rgba(90,210,186,0.4); color: #5AD2BA; background: rgba(90,210,186,0.12); }
  .nyp-pm-badge.is-muted { border-color: rgba(158,181,176,0.3); color: #9EB5B0; background: rgba(158,181,176,0.08); }
  .nyp-pm-badge.is-warn { border-color: rgba(232,131,120,0.42); color: #E88378; background: rgba(232,131,120,0.12); }
  .nyp-pm-entry-ops { display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0; }
  .nyp-pm-mini-btn { cursor: pointer; min-width: 24px; min-height: 24px; padding: 1px 6px; border-radius: 5px; border: 1px solid rgba(226,194,133,0.28); background: rgba(8,16,14,0.72); color: #d8e2de; font-size: 11.5px; touch-action: manipulation; }
  .nyp-pm-mini-btn:hover:not([disabled]) { border-color: ${palette.goldText}; color: ${palette.goldText}; }
  .nyp-pm-mini-btn[disabled] { opacity: 0.34; cursor: default; }
  .nyp-pm-editor { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 7px; background: rgba(10,20,18,0.92); border: 1px solid rgba(90,210,186,0.38); }
  .nyp-pm-checklist { display: flex; flex-direction: column; gap: 4px; max-height: 220px; overflow-y: auto; padding: 4px; border-radius: 6px; background: rgba(6,13,12,0.72); border: 1px solid rgba(226,194,133,0.16); }
  .nyp-pm-check-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 6px; border-radius: 5px; background: rgba(14,27,25,0.68); font-size: 11.5px; }
  .nyp-pm-check-row label { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1; cursor: pointer; }
  .nyp-pm-check-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #EEF2EC; }
  .nyp-pm-preview-box { max-height: 240px; overflow: auto; padding: 8px; border-radius: 7px; background: rgba(5,11,10,0.9); border: 1px solid rgba(90,210,186,0.34); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; line-height: 1.46; color: #d3e7e2; white-space: pre-wrap; word-break: break-word; }

  /* ==================== 插件独立提示词管理子视图 (严格 >=12px · 复用四套主题色板) ==================== */
  .nyp-pm-subtabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 4px; border-radius: 9px; background: rgba(${scrimRgb}, 0.78); border: 1px solid ${palette.topbarBorder}; }
  .nyp-pm-subtab { cursor: pointer; min-height: 34px; padding: 0 10px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #b8cac5; font-family: "Noto Serif SC", "PingFang SC", sans-serif; font-size: 12.5px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: background 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out; touch-action: manipulation; }
  .nyp-pm-subtab:hover { color: #EEF2EC; background: rgba(255,255,255,0.04); }
  .nyp-pm-subtab.is-active { border-color: ${palette.accentGold}; background: linear-gradient(135deg, rgba(226,194,133,0.18), rgba(90,210,186,0.12)); color: ${palette.goldText}; }
  .nyp-pm-wlist { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .nyp-pm-wcard { display: flex; flex-direction: column; gap: 7px; padding: 10px 11px; border-radius: 8px; background: rgba(${cardRgb}, 0.86); border: 1px solid ${palette.topbarBorder}; transition: border-color 150ms ease-out; min-width: 0; box-sizing: border-box; }
  .nyp-pm-wcard:hover { border-color: ${palette.borderMain}; }
  .nyp-pm-wcard.is-disabled { opacity: 0.62; border-style: dashed; }
  .nyp-pm-wcard.is-editing { border-color: rgba(90,210,186,0.62); box-shadow: 0 0 0 1px rgba(90,210,186,0.18) inset; }
  .nyp-pm-whead { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; min-width: 0; }
  .nyp-pm-whead-left { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 180px; }
  .nyp-pm-wtitle { font-family: "Noto Serif SC", "PingFang SC", sans-serif; font-size: 13px; font-weight: 700; color: #EEF2EC; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-pm-wid { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #8da6a0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-pm-wops { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; max-width: 100%; min-width: 0; }
  .nyp-pm-wbtn { cursor: pointer; min-height: 28px; padding: 0 9px; border-radius: 6px; border: 1px solid ${palette.topbarBorder}; background: rgba(${scrimRgb}, 0.72); color: #dce7e3; font-size: 12px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; display: inline-flex; align-items: center; justify-content: center; gap: 4px; transition: border-color 150ms ease-out, color 150ms ease-out, background 150ms ease-out; touch-action: manipulation; }
  .nyp-pm-wbtn:hover:not([disabled]) { border-color: ${palette.goldText}; color: ${palette.goldText}; background: rgba(226,194,133,0.1); }
  .nyp-pm-wbtn.is-active { border-color: rgba(90,210,186,0.62); color: #5AD2BA; background: rgba(90,210,186,0.12); }
  .nyp-pm-wbtn.is-primary { border-color: ${palette.accentGold}; color: ${palette.goldText}; background: rgba(226,194,133,0.16); }
  .nyp-pm-wbtn[disabled] { opacity: 0.38; cursor: default; }
  .nyp-pm-wmeta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-left: 22px; font-size: 12px; line-height: 1.45; color: #9EB5B0; font-variant-numeric: tabular-nums; }
  .nyp-pm-wmeta-sep { opacity: 0.42; }
  .nyp-pm-wmeta-txt { color: #c4d6d1; }
  .nyp-pm-wmeta-txt.is-jade { color: #5AD2BA; font-weight: 600; }
  .nyp-pm-wmeta-txt.is-gold { color: ${palette.goldText}; font-weight: 600; }
  .nyp-pm-wmeta-txt.is-warn { color: #E88378; font-weight: 600; }
  .nyp-pm-wmeta-txt.is-muted { color: #8da6a0; }
  .nyp-pm-weditor { display: flex; flex-direction: column; gap: 8px; margin-top: 2px; padding: 10px; border-radius: 7px; background: rgba(${scrimRgb}, 0.86); border: 1px solid rgba(90,210,186,0.36); font-size: 12px; min-width: 0; box-sizing: border-box; }
  .nyp-pm-weditor-lbl { font-size: 12px; font-weight: 600; color: #c7d9d4; }
  .nyp-pm-weditor-note { font-size: 12px; line-height: 1.5; color: #9EB5B0; padding: 6px 8px; border-radius: 6px; background: rgba(${cardRgb}, 0.65); border-left: 2px solid ${palette.accentGold}; }
  .nyp-pm-weditor-ta { width: 100%; min-height: 112px; resize: vertical; box-sizing: border-box; padding: 8px 9px; border-radius: 6px; border: 1px solid ${palette.topbarBorder}; background: rgba(5,11,10,0.88); color: #EEF2EC; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; line-height: 1.5; }
  .nyp-pm-weditor-ta:focus { outline: none; border-color: rgba(90,210,186,0.68); }
  .nyp-pm-wmacro-bar { display: flex; flex-wrap: wrap; gap: 5px; }
  .nyp-pm-wmacro-btn { cursor: pointer; min-height: 26px; padding: 0 8px; border-radius: 5px; border: 1px solid rgba(90,210,186,0.32); background: rgba(90,210,186,0.08); color: #9fe7d8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; white-space: nowrap; transition: background 150ms ease-out, border-color 150ms ease-out; touch-action: manipulation; }
  .nyp-pm-wmacro-btn:hover { background: rgba(90,210,186,0.2); border-color: rgba(90,210,186,0.68); color: #EEF2EC; }
  .nyp-pm-wmacro-btn.is-global { border-color: rgba(226,194,133,0.3); background: rgba(226,194,133,0.08); color: ${palette.goldText}; }
  .nyp-pm-wmacro-btn.is-global:hover { background: rgba(226,194,133,0.2); border-color: ${palette.goldText}; }
  .nyp-pm-wpreview { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; padding: 9px 10px; border-radius: 7px; background: rgba(${scrimRgb}, 0.9); border: 1px solid ${palette.borderMain}; min-width: 0; box-sizing: border-box; }
  .nyp-pm-wpreview-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; font-size: 12px; color: ${palette.goldText}; font-weight: 700; min-width: 0; }
  .nyp-pm-wpreview-meta { font-size: 12px; color: #9EB5B0; line-height: 1.45; font-variant-numeric: tabular-nums; }
  .nyp-pm-wpreview-pre { margin: 0; max-height: 220px; overflow: auto; padding: 8px 9px; border-radius: 6px; background: rgba(4,9,8,0.92); border: 1px solid rgba(90,210,186,0.26); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.48; color: #d5eae4; white-space: pre-wrap; word-break: break-word; }
  .nyp-pm-wempty { padding: 18px 14px; border-radius: 8px; border: 1px dashed ${palette.topbarBorder}; background: rgba(${scrimRgb}, 0.56); color: #b4c8c3; font-size: 12.5px; line-height: 1.6; text-align: center; }
  .nyp-pm-worp { display: flex; flex-direction: column; gap: 6px; padding: 9px 10px; border-radius: 8px; background: rgba(${scrimRgb}, 0.62); border: 1px dashed rgba(226,194,133,0.28); font-size: 12px; color: #a8bdb8; min-width: 0; }
  .nyp-pm-worp-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 5px 7px; border-radius: 6px; background: rgba(${cardRgb}, 0.55); font-size: 12px; }
  .nyp-wrap.is-mobile-mode .nyp-pm-subtabs,
  .nyp-hud-scroll.is-mobile-mode .nyp-pm-subtabs { grid-template-columns: 1fr; }
  .nyp-wrap.is-mobile-mode .nyp-pm-wops,
  .nyp-hud-scroll.is-mobile-mode .nyp-pm-wops { width: 100%; }
  .nyp-wrap.is-mobile-mode .nyp-pm-wbtn,
  .nyp-hud-scroll.is-mobile-mode .nyp-pm-wbtn { min-height: 36px; padding: 0 9px; }
  .nyp-wrap.is-mobile-mode .nyp-pm-wmeta,
  .nyp-hud-scroll.is-mobile-mode .nyp-pm-wmeta { padding-left: 0; }
  .nyp-spin-once { animation: nypSpinOnce 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
  @keyframes nypSpinOnce { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @media (max-width: 520px) {
    .nyp-pm-modes { grid-template-columns: 1fr; }
    .nyp-pm-subtabs { grid-template-columns: 1fr; }
    .nyp-api-pop-grid2 { grid-template-columns: 1fr; }
  }

  /* 内嵌工坊预览最小化悬浮球模拟态 */
  .nyp-preview-orb-stage { width: 100%; height: 100%; min-height: 260px; position: relative; display: flex; align-items: center; justify-content: flex-end; padding: 18px; }
  .nyp-preview-orb-btn { cursor: pointer; touch-action: manipulation; border: 1.5px solid rgba(230,203,148,0.68); color: ${palette.goldText}; font-family: "Noto Serif SC", "PingFang SC", sans-serif; box-shadow: 0 8px 24px rgba(0,0,0,0.68), inset 0 1px 0 rgba(246,223,181,0.2); transition: transform 0.18s ease, border-color 0.18s ease; }
  .nyp-preview-orb-btn:hover { transform: scale(1.04); border-color: #E2C285; }
  .nyp-preview-orb-btn.is-mobile-orb { width: 42px; height: 42px; padding: 0; border-radius: 50%; font-size: 17px; font-weight: 700; background: radial-gradient(circle at 32% 28%, rgba(28,50,45,0.96), rgba(10,20,18,0.98)); position: relative; display: inline-flex; align-items: center; justify-content: center; }
  .nyp-preview-orb-btn.is-mobile-orb .nyp-orb-badge { position: absolute; right: -3px; bottom: -3px; min-width: 18px; height: 18px; padding: 0 3px; border-radius: 999px; background: #12211e; border: 1px solid rgba(230,203,148,0.65); color: #f3dfb6; font-size: 11.5px; line-height: 16px; text-align: center; font-family: sans-serif; font-weight: 700; }
  .nyp-preview-orb-btn.is-desktop-orb { min-height: 36px; padding: 6px 15px; border-radius: 999px; font-size: 13.5px; font-weight: 600; background: linear-gradient(145deg, rgba(25,44,40,0.94), rgba(14,27,24,0.96)); display: inline-flex; align-items: center; gap: 6px; }

  /* ================= v0.28 原版双栏对称画卷样式 (100% 逐字符提取 + v1.2 动效与卡片重构) ================= */
  .nyp-wrap { width: 100%; max-width: 100%; height: 100%; margin: 0; background: transparent; border: none; border-radius: 0; box-shadow: none; position: relative; color: #EEF2EC; font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; font-size: 14px; line-height: 1.56; overflow: hidden; -webkit-font-smoothing: antialiased; display: flex; flex-direction: column; flex: 1 1 0%; min-height: 0; --nyp-top-h: 96px; --nyp-avatar-sz: 56px; --nyp-head-bg: ${headBg}; --nyp-head-scrim-rgb: ${scrimRgb}; --nyp-card: ${cardBg}; --nyp-ivory: #EEF2EC; --nyp-gold: #E2C285; --nyp-accent: #E2C285; --nyp-jade: #5AD2BA; --nyp-fav: #5AD2BA; --nyp-coral: #E88378; --nyp-lust: #E88378; --nyp-violet: #B29DF2; --nyp-muted: #9EB5B0; --nyp-bg1: ${palette.bgStart}; --nyp-bg2: ${palette.bgEnd}; --nyp-border: ${palette.borderMain}; }
  .nyp-wrap.is-hud-mode { display: flex; flex-direction: column; flex: 1 1 0%; min-height: 0; height: 100%; }
  .nyp-body { display: flex; flex-direction: column; flex: 1 1 0%; min-height: 0; height: 100%; position: relative; }

  /* v1.3 无感原位层叠转场（彻底移除突兀浮空代理框，纯 compositor 透明度+微景深呼吸） */
  .nyp-stage { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr); flex: 1 1 0%; min-height: 0; height: 100%; overflow: hidden; contain: layout paint style; background: linear-gradient(165deg, ${palette.bgStart} 0%, ${palette.bgEnd} 100%); }
  .nyp-split-divider { position: relative; z-index: 8; width: 1px; background: linear-gradient(180deg, rgba(226,194,133,0.12) 0%, rgba(226,194,133,0.58) 18%, rgba(226,194,133,0.58) 82%, rgba(226,194,133,0.12) 100%); pointer-events: none; }
  .nyp-split-divider::after { content: ""; position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; transform: translate(-50%, -50%) rotate(45deg); background: ${palette.goldText}; border: 1px solid rgba(10, 20, 18, 0.85); box-shadow: 0 0 8px rgba(${accentGoldRgb}, 0.55); opacity: 0.78; }
  .nyp-drawer-backdrop { display: none; position: absolute; inset: 0; z-index: 20; background: rgba(6, 12, 11, 0.56); opacity: 0; pointer-events: none; visibility: hidden; transition: opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1); cursor: pointer; touch-action: manipulation; }
  .nyp-drawer-backdrop.is-active { opacity: 1; pointer-events: auto; visibility: visible; }

  .nyp-hud-bleed-layer { position: absolute; inset: 0; pointer-events: none; z-index: 1; overflow: hidden; }
  .nyp-hud-bleed-img { position: absolute; top: 0; right: 0; width: 60%; height: 100%; object-fit: cover; object-position: var(--nyp-art-focus, center top); opacity: 0.22; filter: saturate(0.84) brightness(0.76); -webkit-mask-image: linear-gradient(270deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.46) 44%, rgba(0,0,0,0.10) 74%, rgba(0,0,0,0) 94%); mask-image: linear-gradient(270deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.46) 44%, rgba(0,0,0,0.10) 74%, rgba(0,0,0,0) 94%); transition: opacity 0.28s ease; }
  .nyp-hud-bleed-scrim { position: absolute; inset: 0; background: linear-gradient(90deg, ${palette.bgStart} 0%, ${palette.bgStart} 40%, rgba(var(--nyp-head-scrim-rgb), 0.84) 49%, rgba(var(--nyp-head-scrim-rgb), 0.16) 64%, rgba(var(--nyp-head-scrim-rgb), 0.05) 100%); }

  .nyp-pane { position: relative; z-index: 2; min-width: 0; min-height: 0; height: 100%; overflow: hidden; }
  .nyp-pane-left { display: flex; flex-direction: row; }
  .nyp-pane-right { display: flex; flex-direction: column; }

  .nyp-layer-l1 { position: relative; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden; opacity: 0; pointer-events: none; transition: opacity 0.15s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-layer-l1.is-active { opacity: 1; pointer-events: auto; visibility: visible; transition: opacity 0.15s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-layer-l1.is-left-l1 { display: flex; flex-direction: row; }
  .nyp-layer-l1.is-right-l1 { display: flex; flex-direction: column; }

  .nyp-layer-l2 { position: absolute; inset: 0; z-index: 10; display: flex; flex-direction: column; overflow: hidden; background: linear-gradient(165deg, ${palette.bgStart} 0%, ${palette.bgEnd} 100%); opacity: 0; pointer-events: none; visibility: hidden; transition: opacity 0.15s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-layer-l2.is-active { opacity: 1; pointer-events: auto; visibility: visible; transition: opacity 0.15s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-layer-l1.is-entering, .nyp-layer-l2.is-entering { visibility: visible; opacity: 0; transition: none !important; }
  .nyp-layer-l1.is-leaving, .nyp-layer-l2.is-leaving { pointer-events: none; }
  .nyp-layer-l2.is-animating, .nyp-layer-l1.is-animating { will-change: opacity; }
  .nyp-l2-tpl { display: none; }

  .nyp-vrail { position: relative; z-index: 12; flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: space-between; user-select: none; touch-action: none; transition: opacity 0.2s ease; }
  .nyp-vrail.is-idle { opacity: 0.18; }
  .nyp-vrail.is-idle:hover { opacity: 0.56; }
  .nyp-vrail-left { width: 16px; height: 80%; align-self: center; margin-left: 3px; }
  .nyp-vrail-left.is-rail-hidden { display: none; }
  .nyp-vrail-right { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 16px; height: 60%; }
  .nyp-vrail-btn { position: relative; cursor: pointer; width: 16px; height: 18px; padding: 0; border: none; background: transparent; color: rgba(226,194,133,0.72); font-size: 11.5px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; touch-action: manipulation; transition: color 0.15s ease, transform 0.15s ease; }
  .nyp-vrail-btn::after { content: ""; position: absolute; inset: -11px -12px; }
  .nyp-vrail-btn:hover { color: #E2C285; transform: scale(1.12); }
  .nyp-vrail-btn:active { transform: scale(0.95); }
  .nyp-vrail-track { position: relative; flex: 1; width: 100%; margin: 3px 0; cursor: pointer; display: flex; justify-content: center; }
  .nyp-vrail-track::before { content: ""; position: absolute; top: 0; bottom: 0; width: 4px; border-radius: 999px; background: rgba(226,194,133,0.16); border: 1px solid rgba(226,194,133,0.16); }
  .nyp-vrail-thumb { position: absolute; top: 0; width: 6px; min-height: 26px; border-radius: 999px; background: linear-gradient(180deg, #E2C285 0%, #c8a25e 100%); box-shadow: 0 0 8px rgba(226,194,133,0.38); cursor: grab; transition: width 0.14s ease, background 0.14s ease; }
  .nyp-vrail-thumb:active, .nyp-vrail.is-dragging .nyp-vrail-thumb { cursor: grabbing; width: 8px; }

  .nyp-left-l1-wrap { flex: 1; min-width: 0; height: 100%; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; contain: layout paint style; padding: 10px 10px 10px 6px; display: flex; flex-direction: column; gap: 9px; scrollbar-width: none; }
  .nyp-left-l1-wrap.is-rail-hidden { padding-left: 10px; }
  .nyp-left-l1-wrap::-webkit-scrollbar { display: none; }

  /* 左栏 L1 轻量在场/远游筛选栏 */
  .nyp-l1-filter-bar { display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; flex-shrink: 0; padding: 1px 0 2px; }
  .nyp-l1-filter-bar::-webkit-scrollbar { display: none; }
  .nyp-l1-filter-btn { cursor: pointer; height: 24px; padding: 0 9px; border-radius: 999px; border: 1px solid rgba(226,194,133,0.22); background: rgba(14,27,25,0.72); color: #9EB5B0; font-size: 11.5px; font-weight: 500; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; touch-action: manipulation; transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease; }
  .nyp-l1-filter-btn:hover { border-color: rgba(226,194,133,0.48); color: #EEF2EC; }
  .nyp-l1-filter-btn.is-active { border-color: #E2C285; background: rgba(226,194,133,0.18); color: #E2C285; font-weight: 700; }

  .nyp-char-row { position: relative; flex: 1 0 auto; min-height: 112px; border-radius: 10px; border: 1px solid rgba(198,174,126,0.34); background: linear-gradient(135deg, ${palette.bgStart} 0%, ${palette.bgEnd} 100%); box-shadow: inset 0 1px 0 rgba(246,226,184,0.10), 0 4px 12px rgba(0,0,0,0.24); overflow: hidden; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; padding: 8px 11px 7px; text-align: left; outline: none; touch-action: manipulation; transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.18s ease, box-shadow 0.18s ease; }
  .nyp-char-row.is-presence-hidden { display: none; }
  .nyp-char-row:hover { transform: translateY(-1px) scale(1.006); border-color: rgba(230,203,148,0.74); box-shadow: 0 10px 24px rgba(0,0,0,0.46), inset 0 1px 0 rgba(246,226,184,0.18), 0 0 0 1px rgba(230,203,148,0.22); }
  .nyp-char-row:focus-visible { border-color: #E2C285; box-shadow: 0 0 0 2px rgba(226,194,133,0.42); }
  .nyp-char-row:active { transform: scale(0.99); }
  .nyp-char-art-box { position: absolute; top: 0; right: 0; bottom: 0; width: 62%; pointer-events: none; overflow: hidden; background: none; }
  .nyp-char-art-img { width: 100%; height: 100%; object-fit: cover; object-position: var(--nyp-art-focus, center top); display: block; transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease; }
  .nyp-char-row:hover .nyp-char-art-img { transform: scale(1.028); }
  .nyp-char-art-mask { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, rgba(var(--nyp-head-scrim-rgb), 0.94) 0%, rgba(var(--nyp-head-scrim-rgb), 0.58) 26%, rgba(var(--nyp-head-scrim-rgb), 0.14) 56%, rgba(var(--nyp-head-scrim-rgb), 0) 86%), linear-gradient(180deg, rgba(var(--nyp-head-scrim-rgb), 0.10) 0%, transparent 28%, transparent 70%, rgba(var(--nyp-head-scrim-rgb), 0.56) 100%); }
  .nyp-char-row.is-no-art .nyp-char-art-box { width: 42%; display: flex; align-items: center; justify-content: flex-end; padding-right: 16px; background: radial-gradient(circle at 82% 48%, rgba(198,174,126,0.12) 0%, transparent 72%); -webkit-mask-image: none; mask-image: none; }
  .nyp-no-art-ornament { width: 52px; height: 52px; border-radius: 50%; border: 1px dashed rgba(198,174,126,0.22); box-shadow: inset 0 0 0 6px rgba(198,174,126,0.05); position: relative; pointer-events: none; user-select: none; }
  .nyp-no-art-ornament::after { content: ""; position: absolute; inset: 14px; border-radius: 50%; border: 1px solid rgba(90,210,186,0.16); }

  .nyp-char-row-top { position: relative; z-index: 2; max-width: 68%; display: flex; flex-direction: column; gap: 4px; }
  .nyp-char-id-line { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .nyp-seal { width: 28px; height: 28px; flex-shrink: 0; border-radius: 6px; border: 1px solid rgba(212,181,116,0.62); box-shadow: inset 0 0 0 2px rgba(18,33,30,0.92), inset 0 0 0 3px rgba(212,181,116,0.32), 0 2px 6px rgba(0,0,0,0.35); background: linear-gradient(145deg, rgba(24,42,38,0.92), rgba(11,22,20,0.94)); color: ${palette.goldText}; font-family: "Noto Serif SC", "Songti SC", serif; font-size: 15px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; line-height: 1; }
  .nyp-char-row-name { font-family: "Noto Serif SC", "Songti SC", "STSong", serif; font-size: 14.5px; font-weight: 700; color: #EEF2EC; letter-spacing: 0.03em; line-height: 1.24; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; text-shadow: 0 1px 4px rgba(5,11,10,0.86); }
  .nyp-char-name-group { min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; overflow: hidden; }
  .nyp-name { font-family: "Noto Serif SC", "Songti SC", "STSong", serif; font-size: 16.5px; font-weight: 700; color: #EEF2EC; letter-spacing: 0.04em; line-height: 1.24; white-space: nowrap; }
  .nyp-char-role { font-size: 12px; color: #b9ccc7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex-shrink: 0; }
  .nyp-c-quote { font-family: "Noto Serif SC", "Songti SC", serif; font-size: 12.5px; font-weight: 600; color: ${palette.goldText}; line-height: 1.38; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; }
  .nyp-fav-box { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 5px; border: 1px solid rgba(198,174,126,0.3); background: rgba(11,22,20,0.72); font-size: 11.5px; color: #c7d6d2; font-variant-numeric: tabular-nums; white-space: nowrap; flex-shrink: 0; }
  .nyp-fav-box strong { color: ${palette.goldText}; font-weight: 700; }
  .nyp-fav-box.is-neg { border-color: rgba(232,131,120,0.45); }
  .nyp-fav-box.is-neg strong { color: #E88378; }
  .nyp-delta-badge { display: inline-flex; align-items: center; padding: 0 5px; border-radius: 999px; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nyp-delta-badge.is-up { background: rgba(90,210,186,0.18); color: #5AD2BA; border: 1px solid rgba(90,210,186,0.42); }
  .nyp-delta-badge.is-down { background: rgba(232,131,120,0.18); color: #E88378; border: 1px solid rgba(232,131,120,0.42); }

  .nyp-char-row-foot { position: relative; z-index: 2; margin-top: 5px; padding-top: 5px; border-top: 1px solid rgba(198,174,126,0.2); display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11.5px; color: #b7c8c3; min-width: 0; flex-shrink: 0; }
  .nyp-char-foot-left { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; overflow: hidden; }
  .nyp-char-foot-meta { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-char-foot-cta { color: #e8e2d5; font-weight: 600; white-space: nowrap; flex-shrink: 0; letter-spacing: 0.02em; transition: transform 0.16s ease, color 0.16s ease; }
  .nyp-char-row:hover .nyp-char-foot-cta { color: ${palette.goldText}; transform: translateX(2px); }

  .nyp-left-l2-head-stack { position: relative; height: var(--nyp-top-h); width: 100%; flex-shrink: 0; border-bottom: 1px solid rgba(226,194,133,0.24); background: var(--nyp-head-bg, #0E1C1A); overflow: hidden; }
  .nyp-left-l2-head-stack::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 0; background: radial-gradient(ellipse 58% 98% at 28% 40%, rgba(90,210,186,0.35) 0%, rgba(226,194,133,0.20) 42%, rgba(var(--nyp-head-scrim-rgb), 0) 76%); }
  .nyp-char-l2-head { position: relative; z-index: 1; display: none; width: 100%; height: 100%; padding: 0 12px; align-items: center; justify-content: space-between; gap: 10px; overflow: hidden; }
  .nyp-char-l2-head.is-active { display: flex; }
  .nyp-char-l2-head.is-switching { animation: nypCharSwitch 0.15s cubic-bezier(0.22, 1, 0.36, 1) both; }

  .nyp-head-art-layer { position: absolute; top: 0; bottom: 0; width: 70%; pointer-events: none; z-index: 1; overflow: hidden; }
  .nyp-head-art-layer.is-left { left: 0; }
  .nyp-head-art-layer.is-right { right: 0; }
  .nyp-head-art-img { width: 100%; height: 100%; object-fit: cover; object-position: var(--nyp-art-focus, center top); opacity: 0.62; filter: brightness(1.04) contrast(1.02); display: block; transition: opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1); }
  .nyp-head-art-scrim { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(var(--nyp-head-scrim-rgb), 0.14) 0%, rgba(var(--nyp-head-scrim-rgb), 0.42) 100%); }

  .nyp-char-l2-meta { position: relative; z-index: 3; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 4px; text-align: right; text-shadow: 0 1px 6px rgba(5,11,10,0.95), 0 0 2px rgba(5,11,10,0.98); }
  .nyp-char-l2-row1 { display: flex; align-items: center; justify-content: flex-end; gap: 6px; max-width: 100%; overflow: hidden; }
  .nyp-char-l2-row2 { display: flex; align-items: center; justify-content: flex-end; gap: 5px; max-width: 100%; font-size: 12px; color: #c8dcd7; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; }
  .nyp-char-l2-role { min-width: 0; flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-head-fav-pill { display: inline-flex; align-items: center; gap: 3px; padding: 1px 7px; border-radius: 999px; background: rgba(14,28,26,0.76); border: 1px solid rgba(226,194,133,0.48); color: #E2C285; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; flex-shrink: 0; text-shadow: none; }
  .nyp-head-fav-pill.is-neg { background: rgba(34,16,16,0.78); border-color: rgba(232,131,120,0.52); color: #E88378; }
  .nyp-char-l2-realm { flex-shrink: 0; font-size: 12px; font-weight: 500; color: #E2C285; white-space: nowrap; }
  .nyp-l2-head-sep { color: rgba(226,194,133,0.48); flex-shrink: 0; }

  .nyp-circle-avatar-btn { position: relative; z-index: 3; width: var(--nyp-avatar-sz); height: var(--nyp-avatar-sz); border-radius: 50%; padding: 0; flex-shrink: 0; border: 1.5px solid rgba(226,194,133,0.78); background: #0b1614; overflow: hidden; cursor: zoom-in; touch-action: manipulation; box-shadow: 0 0 0 3.5px #0b1614, 0 4px 14px rgba(0,0,0,0.58); transition: transform 0.2s cubic-bezier(0.22,1,0.36,1), border-color 0.18s ease; }
  .nyp-circle-avatar-btn:hover { transform: scale(1.05); border-color: #E2C285; }
  .nyp-circle-avatar-btn:active { transform: scale(0.95); }
  .nyp-circle-avatar-img { width: 100%; height: 100%; object-fit: cover; object-position: var(--nyp-art-focus, center top); display: block; }
  .nyp-avatar-zoom { position: absolute; right: 2px; bottom: 2px; z-index: 2; width: 16px; height: 16px; border-radius: 50%; background: rgba(8,15,14,0.84); border: 1px solid rgba(226,194,133,0.46); color: #E2C285; font-size: 11.5px; line-height: 14px; text-align: center; pointer-events: none; }

  .nyp-l2-back-btn { position: relative; z-index: 4; cursor: pointer; padding: 3px 9px; min-height: 28px; border-radius: 999px; border: 1px solid rgba(226,194,133,0.42); background: rgba(8,15,14,0.74); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); color: #EEF2EC; font-size: 11.5px; font-weight: 500; white-space: nowrap; flex-shrink: 0; touch-action: manipulation; transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.12s ease; }
  .nyp-l2-back-btn::after { content: ""; position: absolute; inset: -7px -6px; }
  .nyp-l2-back-btn:hover { background: rgba(226,194,133,0.22); border-color: #E2C285; color: #E2C285; }
  .nyp-l2-back-btn:active { transform: scale(0.95); }

  .nyp-left-l2-lower { position: relative; flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: row; overflow: hidden; }
  .nyp-char-rail-wrap { position: relative; width: 86px; flex-shrink: 0; height: 100%; background: rgba(8,16,14,0.62); border-right: 1px solid rgba(226,194,133,0.16); overflow: hidden; }
  .nyp-char-rail { width: 100%; height: 100%; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; contain: layout paint style; padding: 8px 5px 20px; display: flex; flex-direction: column; align-items: center; gap: 8px; scrollbar-width: none; }
  .nyp-char-rail::-webkit-scrollbar { display: none; }
  .nyp-scroll-fade-bot { position: absolute; left: 0; right: 0; bottom: 0; height: 16px; pointer-events: none; z-index: 6; background: linear-gradient(to bottom, transparent, var(--nyp-card, #11211F)); }
  .nyp-rail-item { position: relative; cursor: pointer; width: 76px; height: 94px; padding: 0; border-radius: 8px; border: 1px solid rgba(226,194,133,0.24); background: radial-gradient(ellipse 76% 78% at 50% 34%, rgba(90,210,186,0.18) 0%, rgba(226,194,133,0.08) 46%, transparent 78%), linear-gradient(160deg, #162926 0%, #0e1c1a 100%); overflow: hidden; flex-shrink: 0; display: flex; align-items: center; justify-content: center; touch-action: manipulation; transition: transform 0.16s cubic-bezier(0.22,1,0.36,1), border-color 0.16s ease, box-shadow 0.16s ease; }
  .nyp-rail-item:hover { transform: translateY(-1px); border-color: rgba(226,194,133,0.62); }
  .nyp-rail-item:active { transform: scale(0.95); }
  .nyp-rail-item.is-active { border-color: #E2C285; box-shadow: 0 0 12px rgba(226,194,133,0.32), inset 0 0 0 1px rgba(226,194,133,0.28); }
  .nyp-rail-card-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: var(--nyp-art-focus, center top); display: block; -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 58%, rgba(0,0,0,0.72) 78%, rgba(0,0,0,0.16) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 58%, rgba(0,0,0,0.72) 78%, rgba(0,0,0,0.16) 100%); }
  .nyp-rail-card-seal { font-family: "Noto Serif SC", "Songti SC", serif; font-size: 22px; font-weight: 700; color: rgba(226,194,133,0.72); margin-bottom: 18px; line-height: 1; user-select: none; }
  .nyp-rail-card-foot { position: absolute; left: 0; right: 0; bottom: 2px; z-index: 2; padding: 14px 4px 3px; background: linear-gradient(180deg, rgba(11,22,20,0) 0%, rgba(11,22,20,0.84) 55%, rgba(9,18,16,0.96) 100%); display: flex; align-items: baseline; justify-content: space-between; gap: 2px; }
  .nyp-rail-name { font-size: 11.5px; font-weight: 600; color: #EEF2EC; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; text-shadow: 0 1px 2px rgba(0,0,0,0.85); }
  .nyp-rail-fav { font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; color: #E2C285; flex-shrink: 0; text-shadow: 0 1px 2px rgba(0,0,0,0.85); }
  .nyp-rail-fav.is-neg { color: #E88378; }
  .nyp-rail-tone-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; z-index: 3; }
  .nyp-rail-glow { position: absolute; top: 4px; right: 4px; z-index: 4; width: 6px; height: 6px; border-radius: 50%; }
  .nyp-rail-glow.is-in-scene { background: #5AD2BA; box-shadow: 0 0 6px rgba(90,210,186,0.9); }
  .nyp-rail-glow.is-mark { background: #E88378; box-shadow: 0 0 7px rgba(232,131,120,0.95); }

  @media (min-width: 820px) {
    .nyp-wrap.is-hud-mode .nyp-qy-chip.is-wide-only { display: inline-flex; }
  }

  .nyp-left-l2-main { position: relative; flex: 1 1 0%; min-width: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
  .nyp-char-detail-view { display: none; flex-direction: column; flex: 1 1 0%; width: 100%; height: 100%; min-height: 0; min-width: 0; }
  .nyp-char-detail-view.is-active { display: flex; }
  .nyp-char-detail-view.is-switching { animation: nypCharSwitch 0.15s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .nyp-char-l2-body { flex: 1 1 0%; min-height: 0; min-width: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; contain: layout paint style; padding: 9px 10px 18px; scrollbar-width: thin; scrollbar-color: rgba(226,194,133,0.32) transparent; }

  .nyp-user-l1 { position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; overflow: hidden; cursor: pointer; outline: none; touch-action: manipulation; transition: box-shadow 0.2s ease; }
  .nyp-user-l1:focus-visible { box-shadow: inset 0 0 0 1.5px #E2C285; }
  .nyp-user-l1-art-wrap { position: absolute; left: 0; right: 0; top: 0; height: 82%; overflow: hidden; pointer-events: none; -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 58%, rgba(0,0,0,0.84) 74%, rgba(0,0,0,0.40) 88%, transparent 100%); mask-image: linear-gradient(180deg, #000 0%, #000 58%, rgba(0,0,0,0.84) 74%, rgba(0,0,0,0.40) 88%, transparent 100%); }
  .nyp-user-l1-img { width: 100%; height: 100%; object-fit: cover; object-position: var(--nyp-art-focus, center top); display: block; -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.52) 0%, #000 10%, #000 100%); mask-image: linear-gradient(90deg, rgba(0,0,0,0.52) 0%, #000 10%, #000 100%); transition: transform 0.34s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease; }
  .nyp-user-l1:hover .nyp-user-l1-img { transform: scale(1.02); }
  .nyp-user-l1-fade { position: absolute; left: 0; right: 0; top: 0; height: 82%; pointer-events: none; z-index: 2; background: linear-gradient(180deg, transparent 0%, transparent 50%, rgba(var(--nyp-head-scrim-rgb), 0.40) 75%, ${palette.bgEnd} 96%, ${palette.bgEnd} 100%), linear-gradient(90deg, rgba(var(--nyp-head-scrim-rgb), 0.24) 0%, transparent 14%, transparent 100%); }
  .nyp-user-l1-badge-top { position: absolute; top: 10px; right: 12px; z-index: 3; display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 6px; background: rgba(12,23,21,0.78); border: 1px solid rgba(198,174,126,0.34); font-size: 11.5px; color: ${palette.goldText}; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
  img[src*="nyp-crest-svg"] { object-position: center center !important; }

  .nyp-user-l1-summary { position: relative; z-index: 4; height: 22%; min-height: 98px; padding: 9px 14px; background: radial-gradient(ellipse 80% 90% at 15% 0%, rgba(${accentGoldRgb}, 0.08) 0%, transparent 65%), linear-gradient(180deg, ${palette.bgEnd} 0%, ${palette.bgStart} 100%); border-top: 1px solid rgba(198,174,126,0.32); box-shadow: inset 0 1px 0 rgba(246,226,184,0.12); display: flex; flex-direction: column; justify-content: center; gap: 4px; }
  .nyp-user-sum-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 2px 8px; }
  .nyp-user-sum-title { font-family: "Noto Serif SC", "Songti SC", serif; font-size: 13.5px; font-weight: 700; color: ${palette.goldText}; letter-spacing: 0.04em; white-space: nowrap; flex-shrink: 0; }
  .nyp-user-sum-dc { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 0 5px; font-size: 12px; font-weight: 700; color: #8be0d5; font-variant-numeric: tabular-nums; max-width: 100%; }
  .nyp-dc-chunk { white-space: nowrap; display: inline-block; }
  .nyp-dc-chunk.is-normal { color: #5AD2BA; }
  .nyp-dc-chunk.is-sep { color: rgba(226,194,133,0.52); font-weight: 400; }
  .nyp-dc-chunk.is-max { color: #E2C285; }
  .nyp-user-sum-metrics { display: flex; flex-wrap: wrap; gap: 2px 8px; font-size: 12px; color: #cfe0db; font-variant-numeric: tabular-nums; line-height: 1.42; }
  .nyp-metric-item { white-space: nowrap; display: inline-flex; align-items: center; }
  .nyp-metric-item + .nyp-metric-item::before { content: "·"; color: rgba(226,194,133,0.45); margin-right: 6px; }

  .nyp-user-l2-head { position: relative; z-index: 2; height: var(--nyp-top-h); flex-shrink: 0; padding: 0 10px; display: flex; align-items: center; justify-content: space-between; gap: 7px; border-bottom: 1px solid rgba(226,194,133,0.24); background: var(--nyp-head-bg, #0E1C1A); overflow: hidden; }
  .nyp-user-l2-head::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 0; background: radial-gradient(ellipse 58% 98% at 72% 40%, rgba(90,210,186,0.35) 0%, rgba(226,194,133,0.20) 42%, rgba(var(--nyp-head-scrim-rgb), 0) 76%); }
  .nyp-user-ring-box { position: relative; z-index: 3; width: calc(var(--nyp-avatar-sz) + 18px); height: calc(var(--nyp-avatar-sz) + 18px); flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(11,22,20,0.82); }
  .nyp-user-rings-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; }
  .nyp-user-l2-meta { position: relative; z-index: 3; flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 4px; text-shadow: 0 1px 6px rgba(5,11,10,0.95), 0 0 2px rgba(5,11,10,0.98); }
  .nyp-user-l2-row1 { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
  .nyp-user-l2-row2 { display: flex; align-items: center; gap: 2px 8px; flex-wrap: wrap; font-size: 11.5px; color: #c8dcd7; font-variant-numeric: tabular-nums; line-height: 1.28; overflow: visible; }
  .nyp-user-l2-row2 .nyp-char-l2-realm { flex-shrink: 0; font-size: 11.5px; }
  .nyp-user-l2-ring-item { display: inline-flex; align-items: center; white-space: nowrap; flex-shrink: 0; }
  .nyp-ring-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; vertical-align: middle; margin-right: 4px; }
  .nyp-ring-dot.is-gold { background: #E2C285; }
  .nyp-ring-dot.is-jade { background: #5AD2BA; }

  .nyp-user-l2-body-wrap { position: relative; z-index: 2; flex: 1; min-height: 0; min-width: 0; display: flex; overflow: hidden; }
  .nyp-user-l2-scroll { flex: 1; min-width: 0; height: 100%; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; contain: layout paint style; padding: 9px 26px 18px 10px; scrollbar-width: none; }
  .nyp-user-l2-scroll::-webkit-scrollbar { display: none; }

  .nyp-mark-plaque { display: flex; align-items: flex-start; gap: 7px; margin-bottom: 8px; padding: 6px 9px; border-radius: 8px; background: rgba(232,131,120,0.09); border: 1px solid rgba(232,131,120,0.34); font-size: 12px; line-height: 1.42; color: #EEF2EC; min-width: 0; max-width: 100%; }
  .nyp-mark-plaque.is-unmarked { align-items: center; background: rgba(17,33,31,0.58); border-style: dashed; border-color: rgba(158,181,176,0.3); color: #9EB5B0; }
  .nyp-mark-stamp { width: 22px; height: 22px; flex-shrink: 0; border-radius: 4px; border: 1px solid rgba(232,131,120,0.72); background: rgba(232,131,120,0.18); color: #E88378; font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; line-height: 1; margin-top: 1px; }
  .nyp-mark-stamp.is-empty { border-color: rgba(158,181,176,0.42); background: rgba(158,181,176,0.1); color: #9EB5B0; margin-top: 0; }
  .nyp-mark-text { flex: 1; min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .nyp-mark-title { font-family: "Noto Serif SC", serif; font-weight: 700; color: #EEF2EC; }
  .nyp-mark-plaque.is-unmarked .nyp-mark-title { color: #9EB5B0; font-weight: 500; }
  .nyp-mark-desc { color: #d9c8c6; font-size: 11.5px; }
  .nyp-mark-pills { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; flex-shrink: 0; max-width: 48%; }
  .nyp-mark-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nyp-mark-pill.is-coral { background: rgba(232,131,120,0.2); border: 1px solid rgba(232,131,120,0.48); color: #E88378; }
  .nyp-mark-pill.is-gold { background: rgba(226,194,133,0.18); border: 1px solid rgba(226,194,133,0.48); color: #E2C285; }
  .nyp-mark-pill.is-jade { background: rgba(90,210,186,0.16); border: 1px solid rgba(90,210,186,0.44); color: #5AD2BA; }
  .nyp-mark-pill.is-muted { background: rgba(158,181,176,0.12); border: 1px solid rgba(158,181,176,0.3); color: #9EB5B0; }

  .nyp-star-orbit { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; padding: 8px 9px; border-radius: 10px; background: var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.22); min-width: 0; max-width: 100%; }
  .nyp-star-orbit.is-suppressed { flex-direction: column; align-items: stretch; gap: 6px; background: rgba(232,131,120,0.08); border-color: rgba(232,131,120,0.34); }
  .nyp-orbit-sup-row { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #E88378; font-weight: 600; }
  .nyp-orbit-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .nyp-orbit-dial { position: relative; width: 74px; height: 74px; min-width: 74px; min-height: 74px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
  .nyp-orbit-svg { position: absolute; inset: 0; width: 74px; height: 74px; display: block; }
  .nyp-orbit-center { position: relative; z-index: 2; display: flex; align-items: center; justify-content: center; margin-top: -4px; pointer-events: none; }
  .nyp-orbit-num { font-size: 19px; font-weight: 700; color: #EEF2EC; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; line-height: 1; }
  .nyp-orbit-num.is-neg { color: #E88378; }
  .nyp-orbit-cap { position: absolute; bottom: 1px; left: 50%; transform: translateX(-50%); font-size: 11.5px; color: #9EB5B0; line-height: 1; white-space: nowrap; pointer-events: none; }
  .nyp-orbit-cap.is-neg { color: #E88378; }
  .nyp-orbit-side { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .nyp-orbit-top-row { display: flex; align-items: baseline; justify-content: space-between; gap: 5px; flex-wrap: wrap; }
  .nyp-orbit-stage-title { font-family: "Noto Serif SC", serif; font-size: 13.5px; font-weight: 700; color: #EEF2EC; white-space: nowrap; }
  .nyp-orbit-lust-read { font-size: 11.5px; color: #E88378; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nyp-orbit-lust-read strong { font-weight: 700; }
  .nyp-orbit-tiers { display: flex; align-items: center; gap: 2px; flex-wrap: nowrap; overflow: hidden; }
  .nyp-orbit-tier { padding: 1px 3px; border-radius: 4px; font-size: 11.5px; line-height: 1.2; color: #9EB5B0; background: rgba(255,255,255,0.03); border: 1px solid rgba(158,181,176,0.18); white-space: nowrap; flex-shrink: 0; }
  .nyp-orbit-tier.is-passed { color: #c7d6d2; border-color: rgba(226,194,133,0.28); }
  .nyp-orbit-tier.is-current { background: rgba(226,194,133,0.22); border-color: #E2C285; color: #E2C285; font-weight: 700; }
  .nyp-orbit-quote { border-left: 2px solid rgba(226,194,133,0.42); padding-left: 7px; font-size: 11.5px; color: #9EB5B0; line-height: 1.44; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; cursor: pointer; touch-action: manipulation; }
  .nyp-orbit-quote.is-expanded { display: block; -webkit-line-clamp: unset; overflow: visible; color: #d5e0dc; }
  .nyp-orbit-quote-only { margin-bottom: 9px; border-left: 2px solid rgba(226,194,133,0.36); padding: 2px 2px 2px 8px; font-size: 12px; color: #9EB5B0; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; cursor: pointer; touch-action: manipulation; }
  .nyp-orbit-quote-only.is-expanded { display: block; -webkit-line-clamp: unset; overflow: visible; color: #EEF2EC; }

  .nyp-vision-tabs-shell { position: relative; display: flex; align-items: center; gap: 3px; width: 100%; min-width: 0; max-width: 100%; margin-bottom: 8px; padding: 3px; border-radius: 8px; background: rgba(9,18,16,0.72); border: 1px solid rgba(226,194,133,0.22); box-shadow: inset 0 1px 0 rgba(246,226,184,0.06); }
  .nyp-vtab-step { display: inline-flex; cursor: pointer; width: 0; min-width: 0; height: 26px; padding: 0; border-radius: 5px; border: 0 solid rgba(226,194,133,0.46); background: rgba(226,194,133,0.14); color: #F5DEB0; font-size: 14px; font-weight: 700; line-height: 1; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; opacity: 0; pointer-events: none; touch-action: manipulation; transition: width 0.14s ease, opacity 0.14s ease, background 0.14s ease, border-color 0.14s ease, color 0.14s ease; }
  .nyp-vision-tabs-shell.is-overflowing .nyp-vtab-step { width: 22px; min-width: 22px; border-width: 1px; opacity: 1; pointer-events: auto; }
  .nyp-vtab-step:hover:not(:disabled) { background: rgba(226,194,133,0.28); border-color: #E2C285; color: #fff6e0; }
  .nyp-vtab-step:disabled { background: transparent; border-color: rgba(158,181,176,0.12); color: rgba(158,181,176,0.24); opacity: 0.55; cursor: default; }
  .nyp-vision-tabs { display: flex; align-items: center; flex-wrap: nowrap; gap: 4px; flex: 1 1 auto; height: 28px; min-height: 28px; max-height: 30px; min-width: 0; max-width: 100%; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .nyp-vision-tabs::-webkit-scrollbar { display: none; }
  .nyp-vision-tab { cursor: pointer; height: 26px; padding: 0 9px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #9EB5B0; font-size: 12px; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; flex: 0 0 auto; touch-action: manipulation; transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.12s ease; }
  .nyp-vision-tab:hover:not(:disabled) { color: #EEF2EC; background: rgba(226,194,133,0.08); }
  .nyp-vision-tab:active:not(:disabled) { transform: scale(0.96); }
  .nyp-vision-tab.is-active { background: linear-gradient(135deg, rgba(226,194,133,0.20), rgba(90,210,186,0.12)); border-color: rgba(226,194,133,0.52); color: #E2C285; font-weight: 700; box-shadow: inset 0 1px 0 rgba(246,226,184,0.16); }
  .nyp-vision-stage { display: flex; flex-direction: column; min-width: 0; max-width: 100%; }
  .nyp-vision-panel { display: none; flex-direction: column; gap: 7px; min-width: 0; max-width: 100%; }
  .nyp-vision-panel.is-active { display: flex; animation: nypTabFade 0.16s ease-out both; }
  .nyp-vision-driver { font-size: 11.5px; color: #9EB5B0; line-height: 1.42; margin-bottom: 1px; letter-spacing: 0.01em; overflow-wrap: anywhere; }

  .nyp-tags { display: flex; flex-direction: column; gap: 7px; min-width: 0; max-width: 100%; }
  .nyp-tag, .nyp-ins-tag, .nyp-tactic-card { display: flex; flex-direction: column; gap: 6px; padding: 8px 9px; border-radius: 9px; background: var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.22); color: #EEF2EC; min-width: 0; max-width: 100%; transition: border-color 0.16s ease, background 0.16s ease; }
  .nyp-tag:hover, .nyp-ins-tag:hover, .nyp-tactic-card:hover { border-color: rgba(226,194,133,0.56); background: rgba(22,42,39,0.92); }
  .nyp-ins-tag { border-color: rgba(90,210,186,0.24); }
  .nyp-ins-tag:hover { border-color: rgba(90,210,186,0.58); }
  .nyp-tag-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .nyp-tag-k, .nyp-ins-k { font-family: "Noto Serif SC", serif; font-size: 13px; font-weight: 700; color: #EEF2EC; line-height: 1.3; min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-ins-k { color: #E2C285; }
  .nyp-card-lower { display: flex; align-items: center; gap: 9px; min-width: 0; max-width: 100%; }
  .nyp-card-lower-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .nyp-dc-ring { position: relative; width: 52px; height: 52px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
  .nyp-dc-ring-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .nyp-dc-ring-txt { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.05; text-align: center; font-variant-numeric: tabular-nums; pointer-events: none; }
  .nyp-dc-ring-pct { font-size: 12px; font-weight: 700; }
  .nyp-dc-ring-sub { font-size: 11.5px; color: #9EB5B0; transform: scale(0.92); transform-origin: center; }
  .nyp-metric-pills { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
  .nyp-mpill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .nyp-mpill.is-violet { background: rgba(178,157,242,0.16); border: 1px solid rgba(178,157,242,0.42); color: #B29DF2; }
  .nyp-mpill.is-gold { background: rgba(226,194,133,0.16); border: 1px solid rgba(226,194,133,0.42); color: #E2C285; }
  .nyp-mpill.is-jade { background: rgba(90,210,186,0.15); border: 1px solid rgba(90,210,186,0.42); color: #5AD2BA; }
  .nyp-mpill.is-coral { background: rgba(232,131,120,0.16); border: 1px solid rgba(232,131,120,0.44); color: #E88378; }
  .nyp-tag-body { font-size: 12px; color: #9EB5B0; line-height: 1.48; overflow-wrap: anywhere; }

  .nyp-mod-box { padding: 8px 10px; border-radius: 9px; font-size: 12px; line-height: 1.54; border: 1px solid rgba(226,194,133,0.22); background: var(--nyp-card, #11211F); color: #EEF2EC; min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
  .nyp-mod-gold, .nyp-mod-obsession, .nyp-mod-system { border-color: rgba(226,194,133,0.3); }
  .nyp-mod-cyan, .nyp-mod-spoiler { border-color: rgba(90,210,186,0.28); }
  .nyp-mod-pink { border-color: rgba(232,131,120,0.3); }
  .nyp-mod-violet, .nyp-mod-soul { border-color: rgba(178,157,242,0.3); }
  .nyp-mod-kicker { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: #E2C285; margin-bottom: 4px; display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; flex-wrap: wrap; }
  .nyp-mod-kicker.is-jade { color: #5AD2BA; }
  .nyp-mod-kicker.is-violet { color: #B29DF2; }
  .nyp-mod-kicker.is-coral { color: #E88378; }
  .nyp-heart-voice { margin-bottom: 6px; padding-bottom: 6px; border-bottom: 1px dashed rgba(232,131,120,0.26); color: #f3c4c0; font-size: 12px; overflow-wrap: anywhere; }
  .nyp-tip { display: flex; flex-direction: column; gap: 6px; padding: 8px 9px; border-radius: 9px; background: var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.34); min-width: 0; max-width: 100%; }
  .nyp-tip-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .nyp-tip-title { font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; color: #E2C285; }
  .nyp-tip-body { font-size: 12px; color: #EEF2EC; line-height: 1.5; overflow-wrap: anywhere; }
  .nyp-pure-status-row { display: flex; flex-wrap: wrap; gap: 5px 9px; padding: 8px 10px; border-radius: 8px; background: var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.18); font-size: 12px; color: #9EB5B0; font-variant-numeric: tabular-nums; margin-bottom: 8px; min-width: 0; max-width: 100%; }
  .nyp-desc { font-size: 12px; color: #9EB5B0; margin: 6px 0 2px; background: rgba(17,33,31,0.52); padding: 6px 9px; border-radius: 7px; border: 1px solid rgba(226,194,133,0.14); line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; cursor: pointer; touch-action: manipulation; }
  .nyp-desc.is-expanded { display: block; -webkit-line-clamp: unset; overflow: visible; color: #EEF2EC; }
  .nyp-num-hl { color: #E2C285; font-weight: 600; font-variant-numeric: tabular-nums; }
  .nyp-empty-hint { font-size: 12px; color: #9EB5B0; font-style: italic; }
  .nyp-lbl-hostile { color: #E88378; font-weight: 600; white-space: nowrap; }
  .nyp-delta-up { font-size: 11.5px; color: #5AD2BA; margin-left: 3px; font-weight: 700; }
  .nyp-delta-down { font-size: 11.5px; color: #E88378; margin-left: 3px; font-weight: 700; }

  .nyp-astrolabe-cabin { position: relative; display: flex; flex-direction: column; gap: 7px; margin-bottom: 8px; padding: 10px 11px; border-radius: 10px; background: radial-gradient(circle at 82% 24%, rgba(90,210,186,0.10) 0%, transparent 56%), radial-gradient(circle at 16% 85%, rgba(226,194,133,0.09) 0%, transparent 52%), var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.28); box-shadow: inset 0 1px 0 rgba(246,226,184,0.10), 0 4px 14px rgba(0,0,0,0.22); min-width: 0; max-width: 100%; overflow: hidden; }
  .nyp-astro-corner { position: absolute; width: 10px; height: 10px; pointer-events: none; border-color: rgba(226,194,133,0.52); border-style: solid; opacity: 0.72; }
  .nyp-astro-corner.is-tl { top: 4px; left: 4px; border-width: 1.5px 0 0 1.5px; border-top-left-radius: 3px; }
  .nyp-astro-corner.is-br { right: 4px; bottom: 4px; border-width: 0 1.5px 1.5px 0; border-bottom-right-radius: 3px; }
  .nyp-astro-top-row { display: flex; flex-direction: column; align-items: stretch; gap: 7px; min-width: 0; width: 100%; }
  .nyp-astro-dc-stack { flex: 0 0 auto; width: 100%; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .nyp-astro-dual-track { display: grid; grid-template-columns: 1fr; gap: 5px; font-variant-numeric: tabular-nums; }
  .nyp-astro-track-cell { display: flex; flex-direction: row; align-items: baseline; justify-content: space-between; gap: 8px; padding: 6px 9px; border-radius: 7px; border: 1px solid rgba(226,194,133,0.28); background: rgba(9,18,16,0.68); box-shadow: inset 0 1px 0 rgba(255,255,255,0.05); min-width: 0; }
  .nyp-astro-track-cell.is-normal { border-color: rgba(90,210,186,0.44); background: linear-gradient(90deg, rgba(90,210,186,0.16) 0%, rgba(11,24,22,0.74) 100%); }
  .nyp-astro-track-cell.is-max { border-color: rgba(226,194,133,0.56); background: linear-gradient(90deg, rgba(226,194,133,0.22) 0%, rgba(16,24,20,0.76) 100%); }
  .nyp-astro-track-lbl { font-size: 12px; font-weight: 600; color: #9EB5B0; white-space: nowrap; }
  .nyp-astro-track-cell.is-normal .nyp-astro-track-lbl { color: #7EE2CE; }
  .nyp-astro-track-cell.is-max .nyp-astro-track-lbl { color: #E2C285; }
  .nyp-astro-track-num { font-size: 17px; font-weight: 700; color: #EEF2EC; line-height: 1.1; font-variant-numeric: tabular-nums; flex-shrink: 0; }
  .nyp-astro-formula-line { width: 100%; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 6px; padding: 6px 9px; border-radius: 7px; background: rgba(9,18,16,0.62); border: 1px solid rgba(226,194,133,0.18); font-variant-numeric: tabular-nums; }
  .nyp-hd-fpart { display: inline-flex; align-items: baseline; gap: 3px; white-space: nowrap; padding: 1px 4px; border-radius: 4px; background: rgba(255,255,255,0.025); }
  .nyp-hd-fpart em { font-style: normal; font-size: 12px; color: #9EB5B0; }
  .nyp-hd-fpart b { font-size: 12px; font-weight: 700; color: #EEF2EC; }
  .nyp-hd-fpart.is-slot b { color: #E2C285; }
  .nyp-hd-fop { font-size: 12px; font-weight: 700; color: rgba(226,194,133,0.68); }
  .nyp-astrolabe-svg-wrap { flex: 0 0 auto; width: 100%; min-width: 0; min-height: 102px; display: flex; align-items: center; justify-content: center; }
  .nyp-astrolabe-svg { width: 100%; max-width: 240px; height: 112px; min-height: 100px; display: block; overflow: visible; }
  .nyp-astro-rule-bar { display: flex; flex-direction: column; gap: 2px; padding-top: 6px; border-top: 1px solid rgba(226,194,133,0.16); font-size: 11.5px; line-height: 1.42; font-variant-numeric: tabular-nums; }
  .nyp-astro-rule-ladder { color: #d6e4df; overflow-wrap: anywhere; }
  .nyp-astro-rule-burst { color: #E2C285; opacity: 0.92; overflow-wrap: anywhere; }

  .nyp-qianyuan-cabin { margin-bottom: 8px; border-radius: 9px; background: rgba(20,25,21,0.62); border: 1px solid rgba(226,194,133,0.32); overflow: hidden; font-variant-numeric: tabular-nums; min-width: 0; max-width: 100%; }
  .nyp-qianyuan-sum { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 7px 9px; user-select: none; touch-action: manipulation; }
  .nyp-qianyuan-sum::-webkit-details-marker { display: none; }
  .nyp-qianyuan-sum-left { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .nyp-qianyuan-title { font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; color: #F3DFB6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-qianyuan-submeta { font-size: 11.5px; color: #B9B29E; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-qianyuan-sum-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .nyp-qianyuan-count { font-size: 11.5px; font-weight: 600; color: #E2C285; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .nyp-qianyuan-cabin[open] > .nyp-qianyuan-sum .nyp-qy-chev { transform: rotate(180deg); color: #E2C285; }
  .nyp-qianyuan-body { padding: 6px 9px 8px; border-top: 1px solid rgba(226,194,133,0.16); display: flex; flex-direction: column; gap: 6px; background: rgba(10,16,14,0.46); min-width: 0; }
  .nyp-qianyuan-item { padding: 6px 8px; border-radius: 7px; background: rgba(20,31,27,0.64); border: 1px solid rgba(226,194,133,0.2); display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .nyp-qianyuan-item.is-suppressed { background: rgba(24,20,19,0.48); border-style: dashed; border-color: rgba(232,131,120,0.36); opacity: 0.86; }
  .nyp-qianyuan-item-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
  .nyp-qianyuan-item-name { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: #EEF2EC; }
  .nyp-qianyuan-item.is-suppressed .nyp-qianyuan-item-name { color: #BFB8A8; }
  .nyp-qianyuan-item-meta { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: #B9B29E; white-space: nowrap; }
  .nyp-qianyuan-sup-tag { font-size: 11.5px; font-weight: 700; color: #E88378; margin-left: 2px; }
  .nyp-qianyuan-clause { font-size: 11.5px; line-height: 1.45; color: #E2E6DF; display: flex; align-items: baseline; gap: 6px; min-width: 0; overflow-wrap: anywhere; }
  .nyp-qianyuan-item.is-suppressed .nyp-qianyuan-clause { color: #ADA99E; }
  .nyp-qianyuan-lbl { font-size: 11.5px; font-weight: 600; color: #E2C285; flex-shrink: 0; white-space: nowrap; }
  .nyp-qianyuan-item.is-suppressed .nyp-qianyuan-lbl { color: #E88378; }

  .nyp-kunze-cabin { margin-bottom: 8px; border-radius: 9px; background: rgba(24,16,22,0.58); border: 1px solid rgba(242,141,168,0.28); overflow: hidden; font-variant-numeric: tabular-nums; min-width: 0; max-width: 100%; }
  .nyp-kunze-sum { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 7px 9px; user-select: none; touch-action: manipulation; }
  .nyp-kunze-sum::-webkit-details-marker { display: none; }
  .nyp-kunze-sum-left { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .nyp-kunze-title { font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; color: #F4C6D7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-kunze-submeta { font-size: 11.5px; color: #C2A8B4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-kunze-sum-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .nyp-kunze-count { font-size: 11.5px; font-weight: 600; color: #E2C285; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .nyp-kunze-cabin[open] > .nyp-kunze-sum .nyp-qy-chev { transform: rotate(180deg); color: #F4C6D7; }
  .nyp-kunze-body { padding: 6px 9px 8px; border-top: 1px solid rgba(242,141,168,0.16); display: flex; flex-direction: column; gap: 6px; background: rgba(12,9,13,0.44); min-width: 0; }
  .nyp-kunze-item { padding: 6px 8px; border-radius: 7px; background: rgba(28,19,25,0.62); border: 1px solid rgba(242,141,168,0.18); display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .nyp-kunze-item.is-suppressed { background: rgba(24,18,20,0.48); border-style: dashed; border-color: rgba(232,131,120,0.34); opacity: 0.86; }
  .nyp-kunze-item-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
  .nyp-kunze-item-name { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: #EEF2EC; }
  .nyp-kunze-item.is-suppressed .nyp-kunze-item-name { color: #C2A8B4; }
  .nyp-kunze-item-meta { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: #C2A8B4; white-space: nowrap; }
  .nyp-kunze-sup-tag { font-size: 11.5px; font-weight: 700; color: #E88378; margin-left: 2px; }
  .nyp-kunze-clause { font-size: 11.5px; line-height: 1.45; color: #E6DCE2; display: flex; align-items: baseline; gap: 6px; min-width: 0; overflow-wrap: anywhere; }
  .nyp-kunze-item.is-suppressed .nyp-kunze-clause { color: #B4A3AA; }
  .nyp-kunze-lbl { font-size: 11.5px; font-weight: 600; color: #F28DA8; flex-shrink: 0; white-space: nowrap; }
  .nyp-kunze-item.is-suppressed .nyp-kunze-lbl { color: #E88378; }

  /* ================= v1.0 二级菜单内嵌器物子盘样式（User 天机系统枢机 + Char 79 项专属子盘，窄宽安全 >=11.5px） ================= */
  .nyp-sys-cabin { margin-bottom: 8px; border-radius: 9px; background: rgba(16,28,26,0.72); border: 1px solid rgba(226,194,133,0.34); overflow: hidden; font-variant-numeric: tabular-nums; min-width: 0; max-width: 100%; }
  .nyp-sys-sum { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 7px 9px; user-select: none; touch-action: manipulation; }
  .nyp-sys-sum::-webkit-details-marker { display: none; }
  .nyp-sys-sum-left { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .nyp-sys-title { font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; color: #E2C285; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-sys-submeta { font-size: 11.5px; color: #9EB5B0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-sys-sum-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .nyp-sys-count { font-size: 11.5px; font-weight: 600; color: #5AD2BA; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .nyp-sys-cabin[open] > .nyp-sys-sum .nyp-qy-chev { transform: rotate(180deg); color: #E2C285; }
  .nyp-sys-body { padding: 7px 8px 8px; border-top: 1px solid rgba(226,194,133,0.16); display: flex; flex-direction: column; gap: 7px; background: rgba(9,17,15,0.52); min-width: 0; max-width: 100%; }
  .nyp-sys-tabs { display: flex; align-items: center; flex-wrap: nowrap; gap: 4px; min-width: 0; max-width: 100%; width: 100%; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; padding: 2px; border-radius: 7px; background: rgba(8,15,14,0.68); border: 1px solid rgba(226,194,133,0.18); }
  .nyp-sys-tabs::-webkit-scrollbar { display: none; }
  .nyp-sys-tab { cursor: pointer; min-height: 26px; padding: 2px 8px; border-radius: 5px; border: 1px solid transparent; background: transparent; color: #9EB5B0; font-size: 11.5px; font-weight: 500; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; flex: 0 0 auto; touch-action: manipulation; }
  .nyp-sys-tab:hover { color: #EEF2EC; background: rgba(226,194,133,0.08); }
  .nyp-sys-tab.is-active { background: rgba(226,194,133,0.18); border-color: rgba(226,194,133,0.48); color: #E2C285; font-weight: 700; }
  .nyp-sys-stage { display: flex; flex-direction: column; min-width: 0; max-width: 100%; }
  .nyp-sys-panel { display: none; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }
  .nyp-sys-panel.is-active { display: flex; animation: nypTabFade 0.16s ease-out both; }
  .nyp-sys-card { padding: 8px 9px; border-radius: 8px; background: var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.28); display: flex; flex-direction: column; gap: 7px; min-width: 0; max-width: 100%; }
  .nyp-sys-card.is-suppressed { border-style: dashed; border-color: rgba(232,131,120,0.4); opacity: 0.88; }
  .nyp-sys-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
  .nyp-sys-title-group { display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; }
  .nyp-sys-title-line { display: flex; flex-direction: column; min-width: 0; }
  .nyp-sys-name { font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; color: #EEF2EC; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-sys-subtitle { font-size: 11.5px; color: #9EB5B0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-sys-card-body { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }
  .nyp-sys-subtable { display: flex; flex-direction: column; gap: 5px; padding: 6px 8px; border-radius: 7px; background: rgba(9,18,16,0.58); border: 1px solid rgba(226,194,133,0.16); min-width: 0; max-width: 100%; }
  .nyp-sys-subhead { font-family: "Noto Serif SC", serif; font-size: 11.5px; font-weight: 700; color: #E2C285; }
  .nyp-sys-gongfa-row, .nyp-sys-ledger-row, .nyp-sys-decree-item, .nyp-sys-chat-slip { display: flex; flex-direction: column; gap: 3px; padding: 4px 0; border-top: 1px dashed rgba(226,194,133,0.12); min-width: 0; }
  .nyp-sys-gongfa-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
  .nyp-sys-ledger-row { flex-direction: row; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .nyp-sys-row-name { font-size: 12px; font-weight: 600; color: #EEF2EC; min-width: 0; overflow-wrap: anywhere; }
  .nyp-sys-row-meta, .nyp-sys-decree-sub, .nyp-sys-decree-reward { font-size: 11.5px; color: #9EB5B0; overflow-wrap: anywhere; }
  .nyp-sys-decree-reward { color: #5AD2BA; }
  .nyp-sys-bar-track { width: 100%; height: 5px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
  .nyp-sys-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #5AD2BA 0%, #E2C285 100%); }
  .nyp-sys-attire, .nyp-sys-empty-note { font-size: 11.5px; color: #9EB5B0; line-height: 1.45; overflow-wrap: anywhere; }
  .nyp-sys-chat-sender { font-size: 11.5px; font-weight: 700; color: #5AD2BA; }
  .nyp-sys-chat-body { font-size: 11.5px; color: #EEF2EC; line-height: 1.45; overflow-wrap: anywhere; }
  .nyp-sys-s2-feed { display: flex; flex-direction: column; gap: 4px; padding: 6px 8px; border-radius: 7px; background: rgba(90,210,186,0.07); border: 1px solid rgba(90,210,186,0.24); min-width: 0; }
  .nyp-sys-s2-summary { font-size: 11.5px; color: #E2C285; font-weight: 600; overflow-wrap: anywhere; }
  .nyp-sys-s2-list { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .nyp-sys-s2-item { display: flex; align-items: baseline; gap: 5px; font-size: 11.5px; color: #EEF2EC; min-width: 0; }
  .nyp-sys-s2-idx { color: #5AD2BA; font-weight: 700; font-variant-numeric: tabular-nums; flex-shrink: 0; }
  .nyp-sys-s2-txt { min-width: 0; overflow-wrap: anywhere; }
  .nyp-sys-law-block { display: flex; flex-direction: column; gap: 4px; padding-top: 5px; border-top: 1px dashed rgba(226,194,133,0.16); min-width: 0; }
  .nyp-sys-inline-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 5px; font-size: 11.5px; color: #9EB5B0; min-width: 0; }
  .nyp-sys-clauses { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .nyp-sys-clause { font-size: 11.5px; color: #d8e3df; line-height: 1.45; overflow-wrap: anywhere; }

  /* Char 79 项专属器物子盘通用原子组件（强制 min-width: 0 窄宽自适应） */
  .nyp-sub-emblem { width: 24px; height: 24px; flex-shrink: 0; border-radius: 5px; border: 1px solid rgba(226,194,133,0.46); background: rgba(14,28,26,0.82); color: #E2C285; font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; line-height: 1; }
  .nyp-sub-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); gap: 5px; min-width: 0; max-width: 100%; }
  .nyp-sub-metric { padding: 5px 6px; border-radius: 6px; background: rgba(9,18,16,0.62); border: 1px solid rgba(226,194,133,0.18); display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .nyp-sub-metric-k { font-size: 11.5px; color: #9EB5B0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-sub-metric-v { font-size: 12px; font-weight: 700; color: #EEF2EC; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nyp-sub-seg { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; min-width: 0; max-width: 100%; }
  .nyp-sub-seg-head { font-family: "Noto Serif SC", serif; font-size: 11.5px; font-weight: 700; color: #E2C285; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .nyp-sub-seg-list { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }
  .nyp-sub-inst { padding: 7px 8px; border-radius: 8px; background: rgba(14,27,25,0.78); border: 1px solid rgba(226,194,133,0.22); display: flex; flex-direction: column; gap: 5px; min-width: 0; max-width: 100%; }
  .nyp-sub-inst-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
  .nyp-sub-name { font-family: "Noto Serif SC", serif; font-size: 12px; font-weight: 700; color: #EEF2EC; min-width: 0; overflow-wrap: anywhere; }
  .nyp-sub-meta, .nyp-sub-inline-meta { font-size: 11.5px; color: #9EB5B0; display: inline-flex; flex-wrap: wrap; align-items: center; gap: 3px 5px; min-width: 0; }
  .nyp-sub-prose, .nyp-sub-inst-read { font-size: 11.5px; color: #d8e3df; line-height: 1.46; overflow-wrap: anywhere; }
  .nyp-sub-edict, .nyp-sub-hypno, .nyp-sub-seal { padding: 5px 7px; border-radius: 6px; background: rgba(178,157,242,0.09); border: 1px solid rgba(178,157,242,0.28); font-size: 11.5px; color: #e8e2f8; overflow-wrap: anywhere; }
  .nyp-sub-seal { background: rgba(232,131,120,0.09); border-color: rgba(232,131,120,0.3); color: #f5d8d5; }
  .nyp-sub-mirror { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .nyp-sub-mirror-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 6px; padding: 4px 6px; border-radius: 6px; background: rgba(9,18,16,0.56); font-size: 11.5px; min-width: 0; }
  .nyp-sub-mirror-lbl { font-weight: 700; color: #E2C285; flex-shrink: 0; }
  .nyp-sub-mirror-val { color: #EEF2EC; min-width: 0; overflow-wrap: anywhere; }
  .nyp-remote-gears { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); gap: 4px; min-width: 0; max-width: 100%; }
  .nyp-gear-step { padding: 4px 5px; border-radius: 5px; background: rgba(9,18,16,0.62); border: 1px solid rgba(232,131,120,0.24); display: flex; flex-direction: column; align-items: center; gap: 1px; font-size: 11.5px; min-width: 0; }
  .nyp-gear-step.is-lit { background: rgba(232,131,120,0.18); border-color: #E88378; color: #EEF2EC; font-weight: 700; }
  .nyp-gear-num { font-size: 11.5px; color: #E2C285; }
  .nyp-gear-name { font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .nyp-perm-matrix { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 4px; min-width: 0; max-width: 100%; }
  .nyp-perm-cell { padding: 4px 6px; border-radius: 5px; background: rgba(9,18,16,0.62); border: 1px solid rgba(178,157,242,0.24); display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .nyp-perm-axis { font-size: 11.5px; color: #B29DF2; font-weight: 600; }
  .nyp-perm-state { font-size: 11.5px; color: #EEF2EC; overflow-wrap: anywhere; }
  .nyp-sub-fold { border-radius: 7px; border: 1px dashed rgba(226,194,133,0.24); background: rgba(9,18,16,0.48); overflow: hidden; min-width: 0; max-width: 100%; }
  .nyp-sub-fold-sum { list-style: none; cursor: pointer; padding: 5px 8px; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11.5px; color: #E2C285; user-select: none; }
  .nyp-sub-fold-sum::-webkit-details-marker { display: none; }
  .nyp-sub-fold-body { padding: 6px 8px; border-top: 1px dashed rgba(226,194,133,0.16); display: flex; flex-direction: column; gap: 6px; min-width: 0; }

  /* 气运快速筛选栏与 36px 玉符折叠铭牌（无 ⚡ 按钮） */
  .nyp-qy-filter-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 28px; margin-bottom: 7px; flex-wrap: wrap; min-width: 0; max-width: 100%; }
  .nyp-qy-filter-group { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .nyp-qy-filter-btn { cursor: pointer; height: 24px; padding: 0 8px; border-radius: 999px; border: 1px solid rgba(226,194,133,0.22); background: rgba(17,33,31,0.72); color: #9EB5B0; font-size: 11.5px; font-weight: 500; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; touch-action: manipulation; transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.12s ease; }
  .nyp-qy-filter-btn:hover { color: #EEF2EC; border-color: rgba(226,194,133,0.48); }
  .nyp-qy-filter-btn:active { transform: scale(0.95); }
  .nyp-qy-filter-btn.is-active { background: rgba(226,194,133,0.2); border-color: #E2C285; color: #E2C285; font-weight: 700; }
  .nyp-qy-filter-right { display: inline-flex; align-items: center; gap: 5px; flex-wrap: nowrap; flex-shrink: 0; }
  .nyp-qy-collapse-btn { cursor: pointer; height: 22px; padding: 0 7px; border-radius: 999px; border: 1px solid rgba(226,194,133,0.34); background: rgba(17,33,31,0.82); color: #E2C285; font-size: 11.5px; font-weight: 600; white-space: nowrap; flex-shrink: 0; touch-action: manipulation; transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease; }
  .nyp-qy-collapse-btn:hover { background: rgba(226,194,133,0.16); border-color: #E2C285; }
  .nyp-qy-collapse-btn:active { transform: scale(0.95); }
  .nyp-qy-sup-badge { display: inline-flex; align-items: center; height: 22px; padding: 0 7px; border-radius: 999px; background: rgba(90,210,186,0.16); border: 1px solid rgba(90,210,186,0.44); color: #5AD2BA; font-size: 11.5px; font-weight: 600; white-space: nowrap; flex-shrink: 0; }
  .nyp-qy-sup-badge.is-muted { background: rgba(158,181,176,0.12); border-color: rgba(158,181,176,0.3); color: #9EB5B0; }

  .nyp-qy-list { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }
  .nyp-qy-acc { position: relative; border-radius: 8px; background: var(--nyp-card, #11211F); border: 1px solid rgba(226,194,133,0.24); box-shadow: inset 2px 0 0 rgba(${accentGoldRgb}, 0.24), 0 2px 8px rgba(0,0,0,0.18); overflow: hidden; transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease; min-width: 0; max-width: 100%; }
  .nyp-qy-acc::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #5AD2BA; }
  .nyp-qy-acc.is-true-tier::before { background: linear-gradient(180deg, #F6E2B3 0%, #C89B4C 100%); }
  .nyp-qy-acc.is-filtered-out { display: none; }
  .nyp-qy-acc:hover, .nyp-qy-acc[open] { border-color: rgba(226,194,133,0.54); background: rgba(21,40,37,0.96); box-shadow: inset 2px 0 0 rgba(${accentGoldRgb}, 0.42), 0 5px 14px rgba(0,0,0,0.28); }
  .nyp-qy-sum { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 36px; padding: 5px 8px 5px 11px; cursor: pointer; user-select: none; touch-action: manipulation; }
  .nyp-qy-sum::-webkit-details-marker { display: none; }
  .nyp-qy-sum-left { display: flex; align-items: center; gap: 5px; min-width: 0; flex: 1; overflow: hidden; }
  .nyp-qy-name { font-family: "Noto Serif SC", serif; font-size: 12.5px; font-weight: 700; color: #EEF2EC; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex-shrink: 1; min-width: 72px; }
  .nyp-qy-chips { display: inline-flex; align-items: center; gap: 3px; flex-shrink: 1; min-width: 0; overflow: hidden; }
  .nyp-qy-chip { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; background: rgba(90,210,186,0.13); border: 1px solid rgba(90,210,186,0.34); color: #5AD2BA; font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .nyp-qy-chip.is-gold { background: rgba(226,194,133,0.14); border-color: rgba(226,194,133,0.38); color: #E2C285; }
  .nyp-qy-chip.is-violet { background: rgba(178,157,242,0.15); border-color: rgba(178,157,242,0.38); color: #B29DF2; }
  .nyp-qy-chip.is-wide-only { display: none; }
  .nyp-qy-sum-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .nyp-qy-acc.has-jump .nyp-qy-name { min-width: 64px; }
  .nyp-qy-acc.has-jump .nyp-qy-chips { flex-shrink: 0; overflow: visible; }
  .nyp-qy-jump-btn { cursor: pointer; display: inline-flex; align-items: center; justify-content: center; min-height: 24px; padding: 0 7px; border-radius: 5px; border: 1px solid rgba(226,194,133,0.42); background: rgba(226,194,133,0.10); color: #E2C285; font-size: 11.5px; font-weight: 600; line-height: 1; white-space: nowrap; flex-shrink: 0; touch-action: manipulation; transition: background 0.16s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.16s cubic-bezier(0.16, 1, 0.3, 1), color 0.16s ease, transform 0.12s ease; }
  .nyp-qy-jump-btn:hover { background: rgba(226,194,133,0.22); border-color: #E2C285; color: #F5E6C4; }
  .nyp-qy-jump-btn:active { transform: scale(0.96); }
  .nyp-qy-jump-btn:focus-visible { outline: 1.5px solid #5AD2BA; outline-offset: 1px; }
  .nyp-qy-chev { font-size: 11.5px; color: rgba(226,194,133,0.72); transition: transform 0.18s ease, color 0.18s ease; display: inline-block; flex-shrink: 0; }
  .nyp-qy-acc[open] .nyp-qy-chev { transform: rotate(180deg); color: #E2C285; }
  .nyp-qy-drawer { padding: 6px 9px 8px 11px; border-top: 1px dashed rgba(226,194,133,0.16); background: rgba(8,16,14,0.48); display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .nyp-qy-clause { font-size: 12px; color: #EEF2EC; line-height: 1.48; display: flex; gap: 6px; align-items: baseline; min-width: 0; overflow-wrap: anywhere; }
  .nyp-qy-clause-lbl { font-weight: 700; font-size: 11.5px; flex-shrink: 0; white-space: nowrap; }
  .nyp-qy-clause-lbl.is-mech { color: #E2C285; }
  .nyp-qy-clause-lbl.is-val { color: #5AD2BA; }
  .nyp-qy-clause-lbl.is-rule { color: #B29DF2; }
  .nyp-qy-card-off { background: rgba(17,33,31,0.54); border-radius: 7px; border: 1px dashed rgba(226,194,133,0.18); padding: 6px 8px; opacity: 0.82; min-width: 0; }
  .nyp-qy-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
  .nyp-qy-name-off { font-size: 12px; font-weight: 600; color: #9EB5B0; }
  .nyp-qy-st-off { font-size: 11.5px; color: #E88378; }
  .nyp-qy-eff-off { font-size: 12px; color: #9EB5B0; margin-top: 3px; overflow-wrap: anywhere; }
  .nyp-l2-subfold { margin-top: 8px; border-top: 1px solid rgba(226,194,133,0.16); min-width: 0; max-width: 100%; }
  .nyp-l2-subfold > summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; padding: 7px 2px; font-size: 12px; color: #9EB5B0; user-select: none; touch-action: manipulation; }
  .nyp-l2-subfold > summary::-webkit-details-marker { display: none; }
  .nyp-l2-subfold > summary:hover { color: #E2C285; }
  .nyp-l2-subfold[open] > summary .nyp-qy-chev { transform: rotate(180deg); color: #E2C285; }
  .nyp-equip-cabin { margin-top: 8px; margin-bottom: 8px; border-radius: 10px; border: 1px solid rgba(226,194,133,0.26); background: linear-gradient(180deg, rgba(16,32,29,0.72) 0%, rgba(9,19,17,0.82) 100%); box-shadow: inset 0 1px 0 rgba(246,226,184,0.08); overflow: hidden; }
  .nyp-equip-cabin > summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; font-size: 12px; color: #DCE6E2; user-select: none; touch-action: manipulation; background: linear-gradient(90deg, rgba(226,194,133,0.08) 0%, transparent 68%); border-bottom: 1px solid transparent; transition: color 0.15s ease, background 0.15s ease; }
  .nyp-equip-cabin[open] > summary { border-bottom-color: rgba(226,194,133,0.16); color: #F4E6C8; }
  .nyp-equip-cabin > summary::-webkit-details-marker { display: none; }
  .nyp-equip-cabin > summary:hover { color: #E2C285; background: linear-gradient(90deg, rgba(226,194,133,0.13) 0%, transparent 72%); }
  .nyp-equip-cabin > summary b { color: #5AD2BA; font-weight: 700; }
  .nyp-equip-sum-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
  .nyp-equip-sum-ico { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 20px; height: 20px; border-radius: 5px; background: rgba(226,194,133,0.12); border: 1px solid rgba(226,194,133,0.32); }
  .nyp-equip-body { display: flex; flex-direction: column; gap: 8px; padding: 8px 9px 10px; min-width: 0; }
  .nyp-equip-rule-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; padding: 6px 9px; border-radius: 7px; background: rgba(12,26,24,0.78); border: 1px solid rgba(226,194,133,0.2); font-size: 11.5px; color: #9EB5B0; }
  .nyp-equip-rule-bar b { color: #E2C285; }
  .nyp-equip-group { position: relative; display: flex; flex-direction: column; gap: 6px; padding: 7px 9px; border-radius: 8px; background: rgba(10,21,19,0.68); border: 1px solid rgba(226,194,133,0.18); border-left-width: 3px; min-width: 0; }
  .nyp-equip-group.is-zone-main { border-left-color: rgba(226,194,133,0.68); background: linear-gradient(135deg, rgba(226,194,133,0.06) 0%, rgba(10,21,19,0.72) 55%); }
  .nyp-equip-group.is-zone-armor { border-left-color: rgba(90,210,186,0.68); background: linear-gradient(135deg, rgba(90,210,186,0.06) 0%, rgba(10,21,19,0.72) 55%); }
  .nyp-equip-group.is-zone-accessory { border-left-color: rgba(178,157,242,0.65); background: linear-gradient(135deg, rgba(178,157,242,0.06) 0%, rgba(10,21,19,0.72) 55%); }
  .nyp-equip-group.is-zone-trump { border-left-color: rgba(242,154,104,0.72); background: linear-gradient(135deg, rgba(242,154,104,0.07) 0%, rgba(10,21,19,0.72) 55%); }
  .nyp-equip-group-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .nyp-equip-group-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #E2C285; }
  .nyp-equip-zone-ico { width: 20px; height: 20px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center; background: rgba(12,24,22,0.85); border: 1px solid rgba(226,194,133,0.26); flex-shrink: 0; }
  .nyp-equip-group-rule { font-size: 11.5px; color: #9EB5B0; }
  .nyp-equip-group-list { display: flex; flex-direction: column; gap: 6px; }
  .nyp-wrap.is-desktop-mode .nyp-equip-group-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 6px; }
  .nyp-wrap.is-desktop-mode .nyp-equip-group.is-zone-armor .nyp-equip-group-list { grid-template-columns: 1fr; }
  .nyp-equip-row { display: flex; flex-direction: column; gap: 4px; padding: 7px 9px; border-radius: 8px; background: rgba(17,33,31,0.78); border: 1px solid rgba(226,194,133,0.2); box-shadow: inset 0 1px 0 rgba(255,255,255,0.04); min-width: 0; transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.14s ease; }
  .nyp-equip-row.is-primary { border-color: rgba(90,210,186,0.44); background: linear-gradient(140deg, rgba(20,45,41,0.90) 0%, rgba(11,25,23,0.94) 100%); box-shadow: inset 0 1px 0 rgba(90,210,186,0.12), 0 3px 10px rgba(0,0,0,0.24); }
  .nyp-equip-row.is-primary:hover { border-color: rgba(226,194,133,0.62); box-shadow: inset 0 1px 0 rgba(246,226,184,0.16), 0 6px 16px rgba(0,0,0,0.34); }
  .nyp-equip-row.is-off { opacity: 0.78; border-style: dashed; }
  .nyp-equip-row-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .nyp-equip-row-title { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; min-width: 0; }
  .nyp-equip-name { font-family: "Noto Serif SC", serif; font-size: 13px; font-weight: 700; color: #F2EFE6; }
  .nyp-equip-grade-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 4px; font-size: 11.5px; font-weight: 700; border: 1px solid rgba(226,194,133,0.36); background: rgba(226,194,133,0.14); color: #E2C285; }
  .nyp-equip-grade-pill.is-top { border-color: rgba(242,186,134,0.66); background: linear-gradient(180deg, rgba(170,42,32,0.64) 0%, rgba(112,22,18,0.56) 100%); color: #FDE9C9; box-shadow: 0 0 8px rgba(232,131,120,0.22); }
  .nyp-equip-grade-pill.is-high { border-color: rgba(178,157,242,0.56); background: rgba(178,157,242,0.18); color: #D8CCFC; }
  .nyp-equip-grade-pill.is-mid { border-color: rgba(90,210,186,0.5); background: rgba(90,210,186,0.15); color: #8AECE0; }
  .nyp-equip-grade-pill.is-low { border-color: rgba(158,181,176,0.36); background: rgba(158,181,176,0.12); color: #C2D2CE; }
  .nyp-equip-warn-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 4px; font-size: 11.5px; font-weight: 600; border: 1px solid rgba(232,131,120,0.52); background: rgba(232,131,120,0.14); color: #F4A39A; }
  .nyp-equip-row-ops { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .nyp-equip-dc-pill { display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 4px; font-size: 11.5px; font-weight: 600; border: 1px solid rgba(158,181,176,0.3); color: #9EB5B0; background: rgba(10,20,18,0.62); font-variant-numeric: tabular-nums; }
  .nyp-equip-dc-pill.is-active { border-color: rgba(90,210,186,0.56); color: #5AD2BA; background: rgba(90,210,186,0.15); }
  .nyp-equip-dc-pill.is-reserve { border-color: rgba(226,194,133,0.38); color: #E2C285; }
  .nyp-equip-dc-pill.is-broken { border-color: rgba(232,131,120,0.5); color: #E88378; }
  .nyp-equip-toggle-btn { min-height: 26px; padding: 2px 9px; border-radius: 5px; border: 1px solid rgba(90,210,186,0.5); background: rgba(90,210,186,0.15); color: #A6F4E7; font-size: 11.5px; font-weight: 600; cursor: pointer; touch-action: manipulation; transition: background 0.15s ease, border-color 0.15s ease; }
  .nyp-equip-toggle-btn:hover:not(:disabled) { background: rgba(90,210,186,0.28); border-color: #5AD2BA; }
  .nyp-equip-toggle-btn.is-equipped { border-color: rgba(226,194,133,0.44); background: rgba(226,194,133,0.14); color: #E2C285; }
  .nyp-equip-toggle-btn.is-equipped:hover:not(:disabled) { background: rgba(226,194,133,0.26); border-color: #E2C285; }
  .nyp-equip-toggle-btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .nyp-equip-row-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 11.5px; color: #9EB5B0; }
  .nyp-equip-row-desc { font-size: 11.5px; color: #CBD6D3; line-height: 1.42; overflow-wrap: anywhere; }
  .nyp-equip-cat-tag { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 4px; font-size: 11.5px; font-weight: 600; background: rgba(90,210,186,0.12); border: 1px solid rgba(90,210,186,0.3); color: #8AECE0; }
  .nyp-equip-meta-chip { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 4px; font-size: 11.5px; background: rgba(255,255,255,0.045); border: 1px solid rgba(226,194,133,0.18); color: #B9C7C3; }
  .nyp-equip-state-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 4px; font-size: 11.5px; font-weight: 600; border: 1px solid rgba(90,210,186,0.32); color: #7EE3D1; background: rgba(90,210,186,0.11); }
  .nyp-equip-state-pill.is-damaged { border-color: rgba(232,131,120,0.48); color: #F4A39A; background: rgba(232,131,120,0.13); }
  .nyp-equip-state-pill.is-sealed { border-color: rgba(178,157,242,0.48); color: #D5C8FA; background: rgba(178,157,242,0.13); }
  .nyp-equip-state-pill.is-brand-warn { border-color: rgba(242,186,134,0.64); color: #FBD39C; background: rgba(180,68,36,0.3); }
  .nyp-equip-dc-pill.is-trump { border-color: rgba(242,186,134,0.52); color: #F8D89A; background: rgba(180,90,32,0.24); }
  .nyp-equip-dura-bar { width: 100%; height: 4px; border-radius: 999px; background: rgba(255,255,255,0.09); overflow: hidden; margin-top: 2px; }
  .nyp-equip-dura-fill { display: block; height: 100%; border-radius: 999px; box-shadow: 0 0 6px currentColor; transition: width 0.2s ease; }
  .nyp-equip-quirk { font-size: 11.5px; color: #E2C285; line-height: 1.42; opacity: 0.94; overflow-wrap: anywhere; margin-top: 1px; }
  .nyp-equip-slot-empty { display: flex; align-items: center; min-height: 36px; padding: 6px 9px; border-radius: 7px; border: 1px dashed rgba(226,194,133,0.24); background: rgba(8,18,16,0.46); font-size: 11.5px; color: #849B95; line-height: 1.4; }
  .nyp-equip-trigger-btn { min-height: 26px; padding: 2px 9px; border-radius: 5px; border: 1px solid rgba(242,186,134,0.64); background: linear-gradient(180deg, rgba(168,52,32,0.58) 0%, rgba(114,24,18,0.52) 100%); color: #FDE9C9; font-size: 11.5px; font-weight: 700; cursor: pointer; touch-action: manipulation; transition: filter 0.15s ease; }
  .nyp-equip-trigger-btn:hover:not(:disabled) { filter: brightness(1.14); }
  .nyp-equip-reserve { display: flex; flex-direction: column; gap: 6px; padding: 7px 9px; border-radius: 8px; background: rgba(8,18,16,0.58); border: 1px dashed rgba(226,194,133,0.24); min-width: 0; }
  .nyp-equip-empty { padding: 8px 10px; border-radius: 7px; border: 1px dashed rgba(226,194,133,0.22); color: #9EB5B0; font-size: 12px; text-align: center; }
  .nyp-empty-pane { padding: 18px 14px; text-align: center; color: #9EB5B0; font-size: 12.5px; }

  /* 电脑端专属物理隔离样式 (.nyp-wrap.is-desktop-mode) */
  .nyp-wrap.is-desktop-mode .nyp-layer-l1 { transform: none; transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-leaving { transition: opacity 0.14s ease-out 0.05s; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l2 { transform: none; transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving { transition: opacity 0.17s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-active,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-active { transform: none; }
  /* L2 顶栏氛围横幅延后绽放（150ms 后柔和浮现，彻底消除双立绘分身；退场 80ms 速隐） */
  .nyp-wrap.is-desktop-mode .nyp-layer-l2 .nyp-head-art-layer { opacity: 1; transition: opacity 0.16s ease-out 0.15s; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-head-art-layer { opacity: 0; transition: none !important; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-head-art-layer { opacity: 0; transition: opacity 0.08s ease-out 0s; }
  /* L1/L2 非共享文字错峰显隐：退场层 0~85ms 速隐；进场层下半区与返回文字 95ms 后微升 5px 柔和浮现 */
  .nyp-wrap.is-desktop-mode .nyp-left-l2-lower,
  .nyp-wrap.is-desktop-mode .nyp-user-l2-tabs,
  .nyp-wrap.is-desktop-mode .nyp-user-l2-body-wrap,
  .nyp-wrap.is-desktop-mode .nyp-char-l2-meta,
  .nyp-wrap.is-desktop-mode .nyp-user-l2-meta { opacity: 1; transform: translate3d(0, 0, 0); transition: opacity 0.17s cubic-bezier(0.22, 1, 0.36, 1) 0.095s, transform 0.19s cubic-bezier(0.16, 1, 0.3, 1) 0.095s; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-left-l2-lower,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-user-l2-tabs,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-user-l2-body-wrap,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-char-l2-meta,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-user-l2-meta { opacity: 0; transform: translate3d(0, 5px, 0); transition: none !important; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-left-l2-lower,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-user-l2-tabs,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-user-l2-body-wrap,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-char-l2-meta,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-user-l2-meta { opacity: 0; transform: translate3d(0, 0, 0); transition: opacity 0.085s ease-out 0s; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l1 .nyp-char-row-top,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1 .nyp-char-row-foot,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1 .nyp-l1-filter-bar,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1 .nyp-user-l1-summary,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1 .nyp-user-l1-badge-top { opacity: 1; transform: translate3d(0, 0, 0); transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1) 0.095s, transform 0.18s cubic-bezier(0.16, 1, 0.3, 1) 0.095s; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-entering .nyp-char-row-top,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-entering .nyp-char-row-foot,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-entering .nyp-l1-filter-bar,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-entering .nyp-user-l1-summary,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-entering .nyp-user-l1-badge-top { opacity: 0; transform: translate3d(0, 5px, 0); transition: none !important; }
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-leaving .nyp-char-row-top,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-leaving .nyp-char-row-foot,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-leaving .nyp-l1-filter-bar,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-leaving .nyp-user-l1-summary,
  .nyp-wrap.is-desktop-mode .nyp-layer-l1.is-leaving .nyp-user-l1-badge-top { opacity: 0; transform: translate3d(0, 0, 0); transition: opacity 0.085s ease-out 0s; }
  /* 桌面端 L1 纯 Alpha 方向性羽化（与 FLIP 代理底层 100% 像素级同构，280ms 交接零二次变暗） */
  .nyp-wrap.is-desktop-mode .nyp-char-row::after { display: none; }
  .nyp-wrap.is-desktop-mode .nyp-char-art-box { width: 64%; background: none; -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 12%, rgba(0,0,0,0.34) 28%, rgba(0,0,0,0.78) 54%, rgba(0,0,0,0.96) 78%, #000 100%); mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 12%, rgba(0,0,0,0.34) 28%, rgba(0,0,0,0.78) 54%, rgba(0,0,0,0.96) 78%, #000 100%); }
  .nyp-wrap.is-desktop-mode .nyp-char-art-img { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 68%, rgba(0,0,0,0.82) 82%, rgba(0,0,0,0.44) 93%, rgba(0,0,0,0.16) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 68%, rgba(0,0,0,0.82) 82%, rgba(0,0,0,0.44) 93%, rgba(0,0,0,0.16) 100%); }
  .nyp-wrap.is-desktop-mode .nyp-char-row.is-no-art .nyp-char-art-box,
  .nyp-wrap.is-desktop-mode .nyp-char-row.is-no-art .nyp-char-art-img { -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-desktop-mode .nyp-char-art-mask { display: none; }
  /* 桌面端左栏 L1 自适应三阶构图（严守主舞台 1fr 1px 1fr 左右 1/2 对称）：1人全幅海报对称（底部羽化与右栏对齐）/ 2~3人左下聚拢+右侧清透高光立绘 / 多人触底112px锁高转滚动 */
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row { flex: 1 1 0%; min-height: 220px; justify-content: flex-end; padding: 14px 14px 12px; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-art-box { inset: 0; left: 0; right: 0; top: 0; bottom: 0; width: 100%; height: 100%; -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-art-img { object-position: var(--nyp-art-focus, center top); -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-art-mask { display: block; background: linear-gradient(180deg, transparent 0%, transparent 48%, rgba(var(--nyp-head-scrim-rgb), 0.54) 70%, rgba(var(--nyp-head-scrim-rgb), 0.88) 88%, rgba(var(--nyp-head-scrim-rgb), 0.96) 100%); }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row-top { max-width: 100%; gap: 5px; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row-name { font-size: 16.5px; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-c-quote { -webkit-line-clamp: 2; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row.is-no-art .nyp-char-art-box { inset: 0 0 32% 0; width: 100%; height: auto; display: flex; align-items: center; justify-content: center; padding-right: 0; background: radial-gradient(circle at 50% 48%, rgba(198,174,126,0.16) 0%, rgba(90,210,186,0.06) 38%, transparent 72%); -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row.is-no-art .nyp-no-art-ornament { width: 78px; height: 78px; border-color: rgba(226,194,133,0.34); box-shadow: inset 0 0 0 9px rgba(198,174,126,0.06), 0 0 28px rgba(90,210,186,0.10); }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-row,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-row { flex: 1 0 auto; min-height: 112px; justify-content: flex-end; gap: 5px; padding: 10px 13px 9px; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-art-box,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-art-box { width: 72%; -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 10%, rgba(0,0,0,0.42) 24%, rgba(0,0,0,0.92) 42%, #000 54%, #000 100%); mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 10%, rgba(0,0,0,0.42) 24%, rgba(0,0,0,0.92) 42%, #000 54%, #000 100%); }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-art-img,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-art-img { object-position: var(--nyp-art-focus, 62% top); -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 76%, rgba(0,0,0,0.88) 88%, rgba(0,0,0,0.56) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 76%, rgba(0,0,0,0.88) 88%, rgba(0,0,0,0.56) 100%); }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-art-mask,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-art-mask { display: block; background: radial-gradient(ellipse 68% 66% at 0% 100%, rgba(var(--nyp-head-scrim-rgb), 0.90) 0%, rgba(var(--nyp-head-scrim-rgb), 0.62) 48%, transparent 82%), linear-gradient(90deg, rgba(var(--nyp-head-scrim-rgb), 0.88) 0%, rgba(var(--nyp-head-scrim-rgb), 0.42) 22%, transparent 44%); }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-row-top,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-row-top { max-width: 56%; gap: 5px; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-row-foot,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-row-foot { margin-top: 2px; padding-top: 4px; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-c-quote { -webkit-line-clamp: 3; line-height: 1.44; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-c-quote { -webkit-line-clamp: 2; line-height: 1.38; }
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-row.is-no-art .nyp-char-art-box,
  .nyp-wrap.is-desktop-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-row.is-no-art .nyp-char-art-box { width: 44%; }
  .nyp-wrap.is-desktop-mode .nyp-user-l1-art-wrap { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); }
  .nyp-wrap.is-desktop-mode .nyp-user-l1-img { -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.40) 0%, #000 14%, #000 100%); mask-image: linear-gradient(90deg, rgba(0,0,0,0.40) 0%, #000 14%, #000 100%); }
  .nyp-wrap.is-desktop-mode .nyp-user-l1-fade { display: none; }
  .nyp-wrap.is-desktop-mode .nyp-user-l1:hover { box-shadow: inset 0 0 0 1px rgba(226,194,133,0.34); }
  .nyp-wrap.is-desktop-mode .nyp-head-art-layer.is-left { left: 0; width: 72%; -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.88) 44%, rgba(0,0,0,0.42) 72%, rgba(0,0,0,0.10) 88%, transparent 100%); mask-image: linear-gradient(90deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.88) 44%, rgba(0,0,0,0.42) 72%, rgba(0,0,0,0.10) 88%, transparent 100%); }
  .nyp-wrap.is-desktop-mode .nyp-head-art-layer.is-right { right: 0; width: 72%; -webkit-mask-image: linear-gradient(270deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.88) 44%, rgba(0,0,0,0.42) 72%, rgba(0,0,0,0.10) 88%, transparent 100%); mask-image: linear-gradient(270deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.88) 44%, rgba(0,0,0,0.42) 72%, rgba(0,0,0,0.10) 88%, transparent 100%); }
  .nyp-wrap.is-desktop-mode .nyp-head-art-img { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 62%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.18) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 62%, rgba(0,0,0,0.72) 82%, rgba(0,0,0,0.18) 100%); }
  .nyp-wrap.is-desktop-mode .nyp-head-art-layer.is-left .nyp-head-art-scrim { background: linear-gradient(90deg, rgba(var(--nyp-head-scrim-rgb), 0.12) 0%, rgba(var(--nyp-head-scrim-rgb), 0.24) 42%, rgba(var(--nyp-head-scrim-rgb), 0.64) 84%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(var(--nyp-head-scrim-rgb), 0.28) 100%); }
  .nyp-wrap.is-desktop-mode .nyp-head-art-layer.is-right .nyp-head-art-scrim { background: linear-gradient(270deg, rgba(var(--nyp-head-scrim-rgb), 0.12) 0%, rgba(var(--nyp-head-scrim-rgb), 0.24) 42%, rgba(var(--nyp-head-scrim-rgb), 0.64) 84%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(var(--nyp-head-scrim-rgb), 0.28) 100%); }
  /* v1.9 桌面端双向共享元素立绘 FLIP 满帧零闪烁管线（先行圆角收敛 + 后半程收口凝实 + 零延迟展开羽化 + 零动态模糊） */
  .nyp-flip-hidden { opacity: 0 !important; transition: none !important; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph { position: absolute; left: 0; top: 0; z-index: 26; pointer-events: none; overflow: hidden; contain: strict; border: none; box-shadow: none; background: transparent; transform-origin: 0 0; will-change: transform, width, height, border-radius, opacity; backface-visibility: hidden; -webkit-backface-visibility: hidden; transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1), height 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.05s ease-out; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-dir="l1-to-l2"] { transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1), height 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.21s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.05s ease-out; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph.is-no-transition,
  .nyp-wrap.is-desktop-mode .nyp-flip-morph.is-no-transition * { transition: none !important; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph.is-settling { opacity: 0; transition: none !important; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph-stage { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; filter: none; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph.is-gliding .nyp-flip-morph-stage { animation: none; filter: none; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph.is-settling .nyp-flip-morph-stage { animation: none; filter: none; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph-feathered { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-side="left"] .nyp-flip-morph-feathered { -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 12%, rgba(0,0,0,0.34) 28%, rgba(0,0,0,0.78) 54%, rgba(0,0,0,0.96) 78%, #000 100%); mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 12%, rgba(0,0,0,0.34) 28%, rgba(0,0,0,0.78) 54%, rgba(0,0,0,0.96) 78%, #000 100%); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-side="left"] .nyp-flip-morph-img-feathered { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 68%, rgba(0,0,0,0.82) 82%, rgba(0,0,0,0.44) 93%, rgba(0,0,0,0.16) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 68%, rgba(0,0,0,0.82) 82%, rgba(0,0,0,0.44) 93%, rgba(0,0,0,0.16) 100%); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-side="left"][data-flip-full="1"] .nyp-flip-morph-feathered { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-side="left"][data-flip-full="1"] .nyp-flip-morph-img-feathered { -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-side="right"] .nyp-flip-morph-feathered { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); mask-image: linear-gradient(180deg, #000 0%, #000 50%, rgba(0,0,0,0.82) 64%, rgba(0,0,0,0.50) 76%, rgba(0,0,0,0.12) 90%, transparent 100%); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-side="right"] .nyp-flip-morph-img-feathered { -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.40) 0%, #000 14%, #000 100%); mask-image: linear-gradient(90deg, rgba(0,0,0,0.40) 0%, #000 14%, #000 100%); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; user-select: none; transition: object-position 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-dir="l1-to-l2"] .nyp-flip-morph-unmasked { transition: opacity 0.14s ease-in 0.12s, object-position 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph[data-flip-dir="l2-to-l1"] .nyp-flip-morph-unmasked { transition: opacity 0.10s ease-out 0s, object-position 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph-ring { position: absolute; left: 0; top: 0; z-index: 27; pointer-events: none; border-radius: 50%; border: 1.5px solid rgba(226,194,133,0.78); box-shadow: 0 0 0 3.5px #0b1614, 0 4px 14px rgba(0,0,0,0.52); opacity: 0; transform: scale(1.06); will-change: opacity, transform; transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1) 0.12s, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1) 0.06s; }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph-ring.is-visible { opacity: 1; transform: scale(1); }
  .nyp-wrap.is-desktop-mode .nyp-flip-morph-ring.is-leaving { opacity: 0; transform: scale(1.06); transition: opacity 0.08s ease-out, transform 0.08s ease-out; }
  /* 边界守卫：起止共享锚点、未点击 L1 立绘与 L2 顶栏横幅进出全程零散景模糊 */
  .nyp-wrap.is-desktop-mode .nyp-flip-hidden,
  .nyp-wrap.is-desktop-mode .nyp-flip-hidden *,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-circle-avatar-btn,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-circle-avatar-btn,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-entering .nyp-circle-avatar-img,
  .nyp-wrap.is-desktop-mode .nyp-layer-l2.is-leaving .nyp-circle-avatar-img { filter: none !important; }
  /* 边界守卫：左栏 L2 侧轨切人柔焦定焦（3.5px -> 0px）+ 圆头像内部图元 1.03x 防暗圈补偿 */
  .nyp-wrap.is-desktop-mode .nyp-char-l2-head.is-switching .nyp-circle-avatar-img { animation: nypRailAvatarFocus 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; will-change: filter, transform, opacity; }
  .nyp-wrap.is-desktop-mode .nyp-char-l2-head.is-switching .nyp-head-art-img { animation: nypRailHeadArtFocus 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; will-change: filter, transform, opacity; }
  .nyp-wrap.is-mobile-mode .nyp-flip-morph,
  .nyp-wrap.is-mobile-mode .nyp-flip-morph-ring { display: none !important; }
  /* 桌面端右栏 User L2 天道有效 DC 星盘舱：上排左双 DC 磁贴 + 右四维星盘并排，中排 100% 全宽公式通栏 */
  .nyp-wrap.is-desktop-mode .nyp-astro-top-row { display: grid; grid-template-columns: minmax(126px, 148px) minmax(0, 1fr); align-items: center; gap: 8px; }
  .nyp-wrap.is-desktop-mode .nyp-astro-dc-stack { width: 100%; justify-content: center; gap: 6px; }
  .nyp-wrap.is-desktop-mode .nyp-astro-dual-track { display: flex; flex-direction: column; gap: 6px; width: 100%; }
  .nyp-wrap.is-desktop-mode .nyp-astro-track-cell { width: 100%; padding: 5px 8px; gap: 4px; }
  .nyp-wrap.is-desktop-mode .nyp-astrolabe-svg-wrap { width: 100%; height: 108px; min-height: 102px; }
  .nyp-wrap.is-desktop-mode .nyp-astrolabe-svg { height: 108px; min-height: 102px; max-width: 236px; }
  .nyp-wrap.is-desktop-mode .nyp-astro-formula-line { width: 100%; justify-content: space-between; padding: 6px 10px; gap: 4px 6px; }
  .nyp-wrap.is-desktop-mode .nyp-user-l2-scroll { padding: 10px 24px 16px 10px; }
  @media (max-width: 740px) {
    .nyp-wrap.is-desktop-mode .nyp-orbit-tiers { display: none; }
  }

  /* 手机端专属物理隔离样式 (.nyp-wrap.is-mobile-mode，~260px L2 极限防溢出保护) */
  .nyp-wrap.is-mobile-mode { font-size: 13.5px; --nyp-top-h: 84px; --nyp-avatar-sz: 46px; }
  .nyp-wrap.is-mobile-mode .nyp-stage { grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr); flex: 1 1 0%; min-height: 0; height: 100%; }
  .nyp-wrap.is-mobile-mode .nyp-drawer-backdrop { display: block; }
  .nyp-wrap.is-mobile-mode .nyp-pane { position: static; z-index: auto; overflow: visible; }
  .nyp-wrap.is-mobile-mode .nyp-pane-left { display: block; }
  .nyp-wrap.is-mobile-mode .nyp-pane-right { display: block; }
  .nyp-wrap.is-mobile-mode .nyp-layer-l1 { z-index: 2; opacity: 1 !important; transform: none !important; visibility: visible !important; pointer-events: auto !important; transition: none !important; }
  .nyp-wrap.is-mobile-mode .nyp-stage.has-left-open .nyp-layer-l1,
  .nyp-wrap.is-mobile-mode .nyp-stage.has-right-open .nyp-layer-l1 { pointer-events: none !important; }
  .nyp-wrap.is-mobile-mode .nyp-layer-l2 { top: 0; bottom: 0; width: calc(100% - 54px); height: 100%; z-index: 30; opacity: 1; transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1); }
  .nyp-wrap.is-mobile-mode .nyp-layer-l2.is-entering { opacity: 1; }
  .nyp-wrap.is-mobile-mode .nyp-layer-l2.is-animating { will-change: transform; }
  .nyp-wrap.is-mobile-mode .nyp-layer-l2.is-left-l2 { left: 0; right: auto; transform: translate3d(-100%, 0, 0); border-right: 1px solid rgba(226,194,133,0.42); box-shadow: 10px 0 28px rgba(0,0,0,0.68); }
  .nyp-wrap.is-mobile-mode .nyp-layer-l2.is-right-l2 { right: 0; left: auto; transform: translate3d(100%, 0, 0); border-left: 1px solid rgba(226,194,133,0.42); box-shadow: -10px 0 28px rgba(0,0,0,0.68); }
  .nyp-wrap.is-mobile-mode .nyp-layer-l2.is-left-l2.is-active,
  .nyp-wrap.is-mobile-mode .nyp-layer-l2.is-right-l2.is-active { transform: translate3d(0, 0, 0); opacity: 1; }

  .nyp-wrap.is-mobile-mode .nyp-l2-back-btn,
  .nyp-wrap.is-mobile-mode .nyp-user-l1-badge-top { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; background: linear-gradient(180deg, rgba(16,33,31,0.94), rgba(9,19,18,0.98)) !important; }
  .nyp-wrap.is-mobile-mode .nyp-head-art-img,
  .nyp-wrap.is-mobile-mode .nyp-hud-bleed-img,
  .nyp-wrap.is-mobile-mode .nyp-char-art-img,
  .nyp-wrap.is-mobile-mode .nyp-user-l1-img,
  .nyp-wrap.is-mobile-mode .nyp-circle-avatar-img,
  .nyp-wrap.is-mobile-mode .nyp-orbit-svg { filter: none !important; }
  .nyp-wrap.is-mobile-mode .nyp-char-l2-head.is-switching .nyp-circle-avatar-img,
  .nyp-wrap.is-mobile-mode .nyp-char-l2-head.is-switching .nyp-head-art-img { animation: none !important; filter: none !important; }

  .nyp-wrap.is-mobile-mode .nyp-c-quote,
  .nyp-wrap.is-mobile-mode .nyp-char-foot-meta,
  .nyp-wrap.is-mobile-mode .nyp-char-foot-cta,
  .nyp-wrap.is-mobile-mode .nyp-mob-hide { display: none; }
  .nyp-wrap.is-mobile-mode .nyp-char-row { flex: 1 0 auto; min-height: 86px; padding: 8px 9px; justify-content: space-between; }
  .nyp-wrap.is-mobile-mode .nyp-char-row-top { max-width: 92%; gap: 4px; }
  .nyp-wrap.is-mobile-mode .nyp-char-id-line { gap: 5px; flex-wrap: nowrap; overflow: hidden; }
  .nyp-wrap.is-mobile-mode .nyp-seal { width: 26px; height: 26px; font-size: 13.5px; }
  .nyp-wrap.is-mobile-mode .nyp-char-row-name { font-size: 13px; font-weight: 700; color: #EEF2EC; }
  .nyp-wrap.is-mobile-mode .nyp-char-role { font-size: 11.5px; color: #c4d7d2; font-weight: 600; flex-shrink: 0; }
  .nyp-wrap.is-mobile-mode .nyp-char-row-foot { margin-top: 5px; padding-top: 4px; border-top-color: rgba(198,174,126,0.16); }
  .nyp-wrap.is-mobile-mode .nyp-name { font-size: 14.5px; }
  .nyp-wrap.is-mobile-mode .nyp-fav-box { padding: 1px 6px; gap: 3px; font-size: 11.5px; white-space: nowrap; flex-shrink: 0; }
  .nyp-wrap.is-mobile-mode .nyp-char-art-box { inset: 0; left: 0; right: 0; width: 100%; height: 100%; background: none; -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.22) 28%, rgba(0,0,0,0.44) 45%, rgba(0,0,0,0.86) 68%, #000 84%, #000 100%); mask-image: linear-gradient(90deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.22) 28%, rgba(0,0,0,0.44) 45%, rgba(0,0,0,0.86) 68%, #000 84%, #000 100%); }
  .nyp-wrap.is-mobile-mode .nyp-char-art-img { -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 66%, rgba(0,0,0,0.88) 80%, rgba(0,0,0,0.48) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 66%, rgba(0,0,0,0.88) 80%, rgba(0,0,0,0.48) 100%); }
  .nyp-wrap.is-mobile-mode .nyp-char-row.is-no-art .nyp-char-art-box,
  .nyp-wrap.is-mobile-mode .nyp-char-row.is-no-art .nyp-char-art-img { width: 42%; left: auto; -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-mobile-mode .nyp-char-art-mask { display: block; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(var(--nyp-head-scrim-rgb), 0.72) 0%, rgba(var(--nyp-head-scrim-rgb), 0.34) 44%, transparent 76%); }
  .nyp-wrap.is-mobile-mode .nyp-char-art-img,
  .nyp-wrap.is-mobile-mode .nyp-user-l1-img,
  .nyp-wrap.is-mobile-mode .nyp-circle-avatar-img,
  .nyp-wrap.is-mobile-mode .nyp-rail-card-img { object-fit: cover; object-position: center top; }
  /* 手机端左栏 L1 自适应三阶构图：1人全幅海报对称（含无立绘居中徽记）/ 2人1/2均分 / 多人触底86px锁高转滚动 */
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row { flex: 1 1 0%; min-height: 200px; justify-content: flex-end; padding: 10px 9px 9px; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-art-box { inset: 0; left: 0; right: 0; width: 100%; height: 100%; -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-art-img { object-position: center top; -webkit-mask-image: none; mask-image: none; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-art-mask { background: linear-gradient(180deg, transparent 0%, transparent 50%, rgba(var(--nyp-head-scrim-rgb), 0.56) 72%, rgba(var(--nyp-head-scrim-rgb), 0.92) 89%, rgba(var(--nyp-head-scrim-rgb), 0.98) 100%); }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row-top { max-width: 100%; margin-bottom: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row-foot { margin-top: 2px; padding-top: 4px; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-foot-left { justify-content: space-between; width: 100%; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-foot-meta { display: inline-block; flex: 1 1 auto; min-width: 0; font-size: 11.5px; color: #c4d7d2; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row.is-no-art .nyp-char-art-box { inset: 0 0 30% 0; left: 0; width: 100%; height: auto; display: flex; align-items: center; justify-content: center; padding-right: 0; background: radial-gradient(circle at 50% 48%, rgba(198,174,126,0.16) 0%, rgba(90,210,186,0.06) 38%, transparent 72%); }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="1"] .nyp-char-row.is-no-art .nyp-no-art-ornament { width: 68px; height: 68px; border-color: rgba(226,194,133,0.34); }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-row,
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-row { flex: 1 0 auto; min-height: 86px; padding: 9px; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="2"] .nyp-char-art-box,
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap[data-visible-chars="3"] .nyp-char-art-box { -webkit-mask-image: linear-gradient(90deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.42) 34%, rgba(0,0,0,0.88) 64%, #000 84%, #000 100%); mask-image: linear-gradient(90deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.42) 34%, rgba(0,0,0,0.88) 64%, #000 84%, #000 100%); }
  .nyp-wrap.is-mobile-mode .nyp-user-l1:active,
  .nyp-wrap.is-mobile-mode .nyp-pane-right.is-right-open .nyp-user-l1 { box-shadow: inset 0 0 0 1.5px rgba(226,194,133,0.68); }

  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap { padding: 8px 6px 8px 18px; gap: 7px; }
  .nyp-wrap.is-mobile-mode .nyp-left-l1-wrap.is-rail-hidden { padding-left: 6px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-left { position: absolute; left: 0; top: 50%; transform: translateY(-50%); width: 24px; margin-left: 0; align-items: flex-start; padding-left: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-left.is-rail-hidden { display: none; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-left .nyp-vrail-track { justify-content: flex-start; padding-left: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-left .nyp-vrail-btn { width: 16px; height: 22px; font-size: 11.5px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-right { right: 0; width: 24px; align-items: flex-end; padding-right: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-right .nyp-vrail-track { justify-content: flex-end; padding-right: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-right .nyp-vrail-btn { width: 16px; height: 22px; font-size: 11.5px; }
  .nyp-wrap.is-mobile-mode .nyp-vrail-track::before { width: 4px; background: rgba(226,194,133,0.22); }
  .nyp-wrap.is-mobile-mode .nyp-vrail-thumb { width: 6px; }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-scroll { padding: 8px 24px 16px 8px; }

  .nyp-wrap.is-mobile-mode .nyp-char-rail-wrap { width: 54px; }
  .nyp-wrap.is-mobile-mode .nyp-char-rail { padding: 6px 3px 18px; gap: 6px; }
  .nyp-wrap.is-mobile-mode .nyp-rail-item { width: 48px; height: 68px; }
  .nyp-wrap.is-mobile-mode .nyp-rail-card-seal { font-size: 16px; margin-bottom: 14px; }
  .nyp-wrap.is-mobile-mode .nyp-rail-card-foot { padding: 10px 2px 2px; flex-direction: column; align-items: center; gap: 0; }
  .nyp-wrap.is-mobile-mode .nyp-rail-name { font-size: 11.5px; max-width: 44px; text-align: center; }
  .nyp-wrap.is-mobile-mode .nyp-rail-fav { font-size: 11.5px; }

  .nyp-wrap.is-mobile-mode .nyp-head-art-layer.is-left { inset: 0; left: 0; right: 0; width: 100%; height: 100%; -webkit-mask-image: linear-gradient(90deg, #000 0%, rgba(0,0,0,0.82) 38%, rgba(0,0,0,0.38) 72%, rgba(0,0,0,0.16) 100%); mask-image: linear-gradient(90deg, #000 0%, rgba(0,0,0,0.82) 38%, rgba(0,0,0,0.38) 72%, rgba(0,0,0,0.16) 100%); }
  .nyp-wrap.is-mobile-mode .nyp-head-art-layer.is-right { inset: 0; left: 0; right: 0; width: 100%; height: 100%; -webkit-mask-image: linear-gradient(270deg, #000 0%, rgba(0,0,0,0.82) 38%, rgba(0,0,0,0.38) 72%, rgba(0,0,0,0.16) 100%); mask-image: linear-gradient(270deg, #000 0%, rgba(0,0,0,0.82) 38%, rgba(0,0,0,0.38) 72%, rgba(0,0,0,0.16) 100%); }
  .nyp-wrap.is-mobile-mode .nyp-head-art-img { object-fit: cover; object-position: center top; opacity: 0.72; -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 58%, rgba(0,0,0,0.68) 80%, rgba(0,0,0,0.14) 100%); mask-image: linear-gradient(180deg, #000 0%, #000 58%, rgba(0,0,0,0.68) 80%, rgba(0,0,0,0.14) 100%); }
  .nyp-wrap.is-mobile-mode .nyp-head-art-layer .nyp-head-art-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, transparent 0%, rgba(var(--nyp-head-scrim-rgb), 0.34) 58%, rgba(var(--nyp-head-scrim-rgb), 0.78) 100%); }
  .nyp-wrap.is-mobile-mode .nyp-char-l2-head { padding: 0 10px; gap: 8px; }
  .nyp-wrap.is-mobile-mode .nyp-char-l2-head .nyp-l2-back-btn { position: absolute; top: 6px; left: 6px; padding: 2px 8px; min-height: 24px; }
  .nyp-wrap.is-mobile-mode .nyp-char-l2-meta { align-items: flex-end; gap: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-char-l2-row1 { padding-left: 58px; }
  .nyp-wrap.is-mobile-mode .nyp-char-l2-row2 { padding-left: 0; max-width: 100%; }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-head { padding: 0 10px; gap: 8px; }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-head .nyp-l2-back-btn { position: absolute; top: 6px; right: 6px; padding: 2px 8px; min-height: 24px; }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-row1 { padding-right: 58px; }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-row2 { padding-right: 0; max-width: 100%; flex-wrap: wrap; white-space: normal; overflow: visible; text-overflow: clip; line-height: 1.24; gap: 2px 8px; }
  .nyp-wrap.is-mobile-mode .nyp-user-ring-box { width: calc(var(--nyp-avatar-sz) + 6px); height: calc(var(--nyp-avatar-sz) + 6px); }

  .nyp-wrap.is-mobile-mode .nyp-char-l2-body { padding: 7px 7px 16px; }
  .nyp-wrap.is-mobile-mode .nyp-mark-plaque { flex-wrap: wrap; gap: 4px 6px; padding: 6px 7px; }
  .nyp-wrap.is-mobile-mode .nyp-mark-pills { max-width: 100%; justify-content: flex-start; padding-left: 28px; }
  .nyp-wrap.is-mobile-mode .nyp-orbit-tiers { display: none; }
  .nyp-wrap.is-mobile-mode .nyp-star-orbit { padding: 7px 7px; gap: 7px; }
  .nyp-wrap.is-mobile-mode .nyp-orbit-dial { width: 62px; height: 62px; }
  .nyp-wrap.is-mobile-mode .nyp-orbit-num { font-size: 17px; }
  .nyp-wrap.is-mobile-mode .nyp-orbit-top-row { flex-direction: column; align-items: flex-start; gap: 1px; }
  .nyp-wrap.is-mobile-mode .nyp-vision-tabs { min-width: 0; max-width: 100%; width: 100%; flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; gap: 3px; padding: 2px; }
  .nyp-wrap.is-mobile-mode .nyp-vision-tabs::-webkit-scrollbar { display: none; }
  .nyp-wrap.is-mobile-mode .nyp-vision-tab { font-size: 11.5px; padding: 0 7px; height: 26px; flex: 0 0 auto; }
  .nyp-wrap.is-mobile-mode .nyp-card-lower { flex-wrap: wrap; gap: 6px; }
  .nyp-wrap.is-mobile-mode .nyp-sub-metrics { grid-template-columns: 1fr; }
  .nyp-wrap.is-mobile-mode .nyp-perm-matrix { grid-template-columns: 1fr; }
  .nyp-wrap.is-mobile-mode .nyp-remote-gears { grid-template-columns: repeat(2, minmax(0, 1fr)); }

  .nyp-wrap.is-mobile-mode .nyp-astrolabe-cabin { flex-direction: column; align-items: stretch; gap: 6px; padding: 8px; }
  .nyp-wrap.is-mobile-mode .nyp-astro-top-row { display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
  .nyp-wrap.is-mobile-mode .nyp-astro-dc-stack { width: 100%; flex: 0 0 auto; gap: 5px; }
  .nyp-wrap.is-mobile-mode .nyp-astro-dual-track { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .nyp-wrap.is-mobile-mode .nyp-astro-track-cell { flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: 5px 8px; min-width: 0; }
  .nyp-wrap.is-mobile-mode .nyp-astro-track-lbl { font-size: 11.5px; }
  .nyp-wrap.is-mobile-mode .nyp-astro-track-num { font-size: 17px; }
  .nyp-wrap.is-mobile-mode .nyp-astro-formula-line { width: 100%; padding: 5px 7px; gap: 3px 5px; }
  .nyp-wrap.is-mobile-mode .nyp-astrolabe-svg-wrap { flex: 0 0 auto; width: 100%; min-width: 0; min-height: 90px; }
  .nyp-wrap.is-mobile-mode .nyp-astrolabe-svg { height: 92px; min-height: 88px; }
  .nyp-wrap.is-mobile-mode .nyp-qianyuan-sum,
  .nyp-wrap.is-mobile-mode .nyp-kunze-sum,
  .nyp-wrap.is-mobile-mode .nyp-sys-sum { flex-wrap: wrap; align-items: flex-start; gap: 2px 6px; padding: 6px 8px; }
  .nyp-wrap.is-mobile-mode .nyp-qianyuan-sum-left,
  .nyp-wrap.is-mobile-mode .nyp-kunze-sum-left,
  .nyp-wrap.is-mobile-mode .nyp-sys-sum-left { width: 100%; }
  .nyp-wrap.is-mobile-mode .nyp-qianyuan-sum-right,
  .nyp-wrap.is-mobile-mode .nyp-kunze-sum-right,
  .nyp-wrap.is-mobile-mode .nyp-sys-sum-right { margin-left: auto; }
  .nyp-wrap.is-mobile-mode .nyp-qianyuan-body,
  .nyp-wrap.is-mobile-mode .nyp-kunze-body,
  .nyp-wrap.is-mobile-mode .nyp-sys-body { padding: 5px 7px 7px; gap: 5px; }
  .nyp-wrap.is-mobile-mode .nyp-qy-filter-bar { flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; gap: 4px; padding-bottom: 1px; -webkit-overflow-scrolling: touch; }
  .nyp-wrap.is-mobile-mode .nyp-qy-filter-bar::-webkit-scrollbar { display: none; }
  .nyp-wrap.is-mobile-mode .nyp-qy-filter-group { flex-wrap: nowrap; flex-shrink: 0; gap: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-qy-filter-btn { padding: 0 6px; }
  .nyp-wrap.is-mobile-mode .nyp-qy-sup-badge { padding: 0 6px; }
  .nyp-wrap.is-mobile-mode .nyp-qy-sum { flex-wrap: nowrap; padding: 5px 6px 5px 9px; }
  .nyp-wrap.is-mobile-mode .nyp-qy-chips .nyp-qy-chip:nth-child(n+2) { display: none; }

  .nyp-wrap.is-mobile-mode .nyp-user-l1-art-wrap,
  .nyp-wrap.is-mobile-mode .nyp-user-l1-fade { height: 86%; }
  .nyp-wrap.is-mobile-mode .nyp-user-l1-badge-top { top: 6px; left: 6px; right: auto; width: auto; max-width: calc(100% - 12px); justify-content: center; padding: 2px 8px; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nyp-wrap.is-mobile-mode .nyp-user-l1-summary { padding: 6px 6px 7px; min-height: 80px; height: auto; max-height: none; flex-shrink: 0; gap: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-user-sum-head { flex-direction: column; align-items: flex-start; gap: 2px; }
  .nyp-wrap.is-mobile-mode .nyp-user-sum-title { font-size: 12.5px; }
  .nyp-wrap.is-mobile-mode .nyp-user-sum-dc { display: flex; flex-wrap: wrap; gap: 1px 5px; font-size: 11.5px; white-space: normal; line-height: 1.28; }
  .nyp-wrap.is-mobile-mode .nyp-user-sum-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px; font-size: 11.5px; line-height: 1.22; }
  .nyp-wrap.is-mobile-mode .nyp-metric-item { justify-content: center; text-align: center; padding: 1px 2px; border-radius: 6px; border: 1px solid rgba(226,194,133,0.22); background: rgba(14,28,25,0.78); color: #d6e6e1; font-size: 11.5px; letter-spacing: -0.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .nyp-wrap.is-mobile-mode .nyp-metric-item + .nyp-metric-item::before { content: none; margin-right: 0; }

  /* ==================== L2Widget Dynamic Slot Bar, Keep-Alive Stage & Sub-Modal ==================== */
  .nyp-user-l2-tabs {
    flex: 0 0 34px;
    height: 34px;
    min-height: 34px;
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: 4px;
    padding: 0 10px;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    background: rgba(8, 16, 15, 0.72);
    border-bottom: 1px solid rgba(226, 194, 133, 0.16);
    position: relative;
    z-index: 4;
  }
  .nyp-user-l2-tabs::-webkit-scrollbar { display: none; }
  .nyp-user-l2-tab {
    flex: 0 0 auto;
    height: 25px;
    padding: 0 9px;
    border-radius: 6px;
    border: 1px solid rgba(226, 194, 133, 0.18);
    background: rgba(16, 30, 27, 0.62);
    color: var(--nyp-text-muted, #9EB5B0);
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    cursor: pointer;
    transition: background 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out;
  }
  .nyp-user-l2-tab:hover {
    border-color: rgba(226, 194, 133, 0.44);
    color: var(--nyp-text-main, #EEF2EC);
  }
  .nyp-user-l2-tab.is-active {
    background: linear-gradient(135deg, rgba(226, 194, 133, 0.22), rgba(90, 210, 186, 0.16));
    border-color: rgba(226, 194, 133, 0.62);
    color: #F6E6C2;
    box-shadow: 0 0 0 1px rgba(226, 194, 133, 0.14) inset;
  }
  .nyp-l2-tab-ico {
    font-size: 12px;
    line-height: 1;
    opacity: 0.92;
  }
  .nyp-l2-badge-dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: #E88378;
    box-shadow: 0 0 6px rgba(232, 131, 120, 0.72);
    flex-shrink: 0;
  }
  .nyp-l2-badge-count {
    min-width: 15px;
    height: 15px;
    padding: 0 4px;
    border-radius: 999px;
    background: rgba(232, 131, 120, 0.22);
    border: 1px solid rgba(232, 131, 120, 0.56);
    color: #FFD5CE;
    font-size: 11.5px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    flex-shrink: 0;
  }

  .nyp-user-l2-qiyun-wrap {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .nyp-user-l2-qiyun-wrap.is-folded {
    display: none;
  }
  .nyp-user-l2-widget-stage {
    display: none;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .nyp-user-l2-widget-stage.has-active-widget {
    display: flex;
  }
  .nyp-user-l2-widget-slot {
    display: none;
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }
  .nyp-user-l2-widget-slot.is-active {
    display: block;
  }
  .nyp-char-widget-mount {
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }
  .nyp-widget-err-card {
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid rgba(232, 131, 120, 0.42);
    background: rgba(58, 22, 22, 0.45);
    color: #F6C5BE;
    font-size: 12px;
    line-height: 1.5;
  }

  /* Shadow DOM L3.5 Widget Sub-Modal & 2-Level Stack (strictly theme-aware, %-sized, below L4 Lightbox) */
  .nyp-widget-submodal-mask {
    position: absolute;
    inset: 0;
    z-index: 68;
    background: rgba(${scrimRgb}, 0.72);
    backdrop-filter: blur(5px);
    -webkit-backdrop-filter: blur(5px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    box-sizing: border-box;
  }
  .nyp-widget-submodal-mask.is-stacked {
    z-index: 74;
    background: rgba(${scrimRgb}, 0.78);
    padding: 16px;
  }
  .nyp-widget-submodal-card {
    width: min(92%, 520px);
    max-height: 82%;
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    border: 1px solid ${palette.borderMain};
    background: linear-gradient(165deg, rgba(${cardRgb}, 0.97), rgba(${scrimRgb}, 0.98));
    box-shadow: 0 20px 54px rgba(0, 0, 0, 0.56), 0 0 0 1px ${palette.topbarBorder} inset;
    overflow: hidden;
    color: var(--nyp-text-main, #EEF2EC);
    animation: nypSubModalPop 165ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .nyp-widget-submodal-mask.is-stacked .nyp-widget-submodal-card {
    width: min(86%, 440px);
    max-height: 76%;
    border-color: ${palette.accentGold};
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.66), 0 0 0 1px ${palette.borderMain} inset;
  }
  .nyp-widget-submodal-head {
    flex: 0 0 auto;
    min-height: 42px;
    padding: 6px 10px 6px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    border-bottom: 1px solid ${palette.topbarBorder};
    background: ${palette.topbarBg};
  }
  .nyp-widget-submodal-title {
    font-size: 13.5px;
    font-weight: 700;
    color: ${palette.goldText};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nyp-widget-submodal-close {
    min-width: 40px;
    min-height: 36px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid ${palette.topbarBorder};
    background: rgba(255, 255, 255, 0.04);
    color: #D7E2DC;
    font-size: 12.5px;
    white-space: nowrap;
    flex-shrink: 0;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: background 150ms ease-out, border-color 150ms ease-out;
  }
  .nyp-widget-submodal-close:hover {
    background: rgba(232, 131, 120, 0.18);
    border-color: rgba(232, 131, 120, 0.52);
    color: #FFE4E0;
  }
  .nyp-widget-submodal-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 12px 14px 14px;
    font-size: 12.5px;
    line-height: 1.55;
  }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-tabs { padding: 0 8px; gap: 3px; }
  .nyp-wrap.is-mobile-mode .nyp-user-l2-tab { font-size: 11.5px; padding: 0 8px; }
  .nyp-hud-scroll.is-mobile-mode .nyp-widget-submodal-mask,
  .nyp-hud-scroll.is-mobile-mode .nyp-widget-submodal-mask.is-stacked,
  .nyp-wrap.is-mobile-mode .nyp-widget-submodal-mask,
  .nyp-wrap.is-mobile-mode .nyp-widget-submodal-mask.is-stacked,
  .nyp-widget-submodal-mask.is-mobile-mode,
  .nyp-widget-submodal-mask.is-mobile-mode.is-stacked,
  .nyp-hud-scroll.is-mobile-mode .nyp-api-popover-mask,
  .nyp-wrap.is-mobile-mode ~ .nyp-api-popover-mask,
  .is-mobile-mode .nyp-api-popover-mask {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    background: rgba(${scrimRgb}, 0.86);
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-widget-submodal-mask.is-stacked,
  .nyp-widget-submodal-mask.is-mobile-mode.is-stacked {
    background: rgba(${scrimRgb}, 0.9);
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-widget-submodal-card,
  .nyp-wrap.is-mobile-mode .nyp-widget-submodal-card,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-widget-submodal-card {
    width: 94%;
    max-width: 520px;
    max-height: 84%;
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-widget-submodal-mask.is-stacked .nyp-widget-submodal-card,
  .nyp-widget-submodal-mask.is-mobile-mode.is-stacked .nyp-widget-submodal-card {
    width: 88%;
    max-width: 440px;
    max-height: 78%;
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-widget-submodal-close,
  .nyp-wrap.is-mobile-mode .nyp-widget-submodal-close,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-widget-submodal-close {
    min-width: 40px;
    min-height: 40px;
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-api-maint-bar,
  .nyp-wrap.is-mobile-mode ~ .nyp-api-popover-mask .nyp-api-maint-bar,
  .is-mobile-mode .nyp-api-maint-bar {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-api-maint-sub,
  .nyp-wrap.is-mobile-mode ~ .nyp-api-popover-mask .nyp-api-maint-sub,
  .is-mobile-mode .nyp-api-maint-sub {
    white-space: normal;
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-reprocess-btn,
  .nyp-wrap.is-mobile-mode ~ .nyp-api-popover-mask .nyp-reprocess-btn,
  .is-mobile-mode .nyp-reprocess-btn {
    width: 100%;
    min-height: 38px;
    justify-content: center;
  }

  /* ── 天命造化台（原卡难度 / 破境抽卡 / 气运强化 / 红鸾心印）── */
  .nyp-fate-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 8px 10px;
    margin-bottom: 8px;
    border-radius: 6px;
    border: 1px solid rgba(${accentGoldRgb}, 0.28);
    background: linear-gradient(180deg, rgba(${accentGoldRgb}, 0.09), rgba(0, 0, 0, 0.24));
  }
  .nyp-fate-strip-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
    font-size: 12px;
    line-height: 1.45;
    color: var(--nyp-ink-2);
    font-variant-numeric: tabular-nums;
  }
  .nyp-fate-strip-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border-radius: 4px;
    font-size: 12px;
    line-height: 1.35;
    border: 1px solid rgba(${accentGoldRgb}, 0.34);
    background: rgba(${accentGoldRgb}, 0.12);
    color: var(--nyp-gold);
    font-variant-numeric: tabular-nums;
  }
  .nyp-fate-strip-badge.is-seal {
    border-color: rgba(${accentFavRgb}, 0.38);
    background: rgba(${accentFavRgb}, 0.12);
    color: var(--nyp-fav);
  }
  .nyp-fate-strip-ops {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .nyp-fate-open-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 5px 11px;
    min-height: 30px;
    border-radius: 5px;
    border: 1px solid rgba(${accentGoldRgb}, 0.45);
    background: rgba(${accentGoldRgb}, 0.16);
    color: var(--nyp-ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 160ms ease-out, border-color 160ms ease-out;
  }
  .nyp-fate-open-btn:hover {
    background: rgba(${accentGoldRgb}, 0.28);
    border-color: rgba(${accentGoldRgb}, 0.72);
  }
  .nyp-fate-open-btn.is-seal {
    border-color: rgba(${accentFavRgb}, 0.48);
    background: rgba(${accentFavRgb}, 0.16);
  }
  .nyp-fate-open-btn.is-seal:hover {
    background: rgba(${accentFavRgb}, 0.28);
    border-color: rgba(${accentFavRgb}, 0.75);
  }
  .nyp-fate-modal-wrap {
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: var(--nyp-ink);
    font-size: 12.5px;
    line-height: 1.55;
  }
  .nyp-fate-diff-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 9px 11px;
    border-radius: 6px;
    border: 1px solid rgba(${accentGoldRgb}, 0.26);
    background: rgba(0, 0, 0, 0.26);
  }
  .nyp-fate-diff-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .nyp-fate-diff-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--nyp-gold);
  }
  .nyp-fate-diff-sub {
    font-size: 12px;
    color: var(--nyp-ink-2);
    font-variant-numeric: tabular-nums;
  }
  .nyp-fate-diff-seg {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(0, 0, 0, 0.34);
  }
  .nyp-fate-diff-btn {
    padding: 4px 11px;
    min-height: 30px;
    border-radius: 4px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--nyp-ink-2);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out;
  }
  .nyp-fate-diff-btn:hover:not(:disabled) {
    background: rgba(${accentGoldRgb}, 0.16);
    color: var(--nyp-ink);
  }
  .nyp-fate-diff-btn.is-active {
    background: rgba(${accentGoldRgb}, 0.24);
    border-color: rgba(${accentGoldRgb}, 0.56);
    color: var(--nyp-gold);
  }
  .nyp-fate-diff-btn:disabled {
    opacity: 0.44;
    cursor: not-allowed;
  }
  .nyp-fate-confirm-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 6px;
    border: 1px solid rgba(${accentGoldRgb}, 0.5);
    background: rgba(${accentGoldRgb}, 0.12);
    font-size: 12.5px;
  }
  .nyp-fate-confirm-box.is-danger {
    border-color: rgba(232, 131, 120, 0.52);
    background: rgba(232, 131, 120, 0.12);
  }
  .nyp-fate-confirm-ops {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .nyp-fate-tabs {
    display: flex;
    align-items: center;
    gap: 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    padding-bottom: 6px;
    flex-wrap: wrap;
  }
  .nyp-fate-tab {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 12px;
    min-height: 34px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.04);
    color: var(--nyp-ink-2);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
    transition: background 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out;
  }
  .nyp-fate-tab:hover {
    background: rgba(255, 255, 255, 0.09);
    color: var(--nyp-ink);
  }
  .nyp-fate-tab.is-active {
    background: rgba(${accentGoldRgb}, 0.2);
    border-color: rgba(${accentGoldRgb}, 0.55);
    color: var(--nyp-gold);
  }
  .nyp-fate-card {
    padding: 10px 12px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(0, 0, 0, 0.22);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .nyp-fate-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .nyp-fate-card-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--nyp-ink);
  }
  .nyp-fate-stat-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 12px;
    color: var(--nyp-ink-2);
    font-variant-numeric: tabular-nums;
  }
  .nyp-fate-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 6px 13px;
    min-height: 34px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.06);
    color: var(--nyp-ink);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background 150ms ease-out, border-color 150ms ease-out;
  }
  .nyp-fate-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.12);
    border-color: rgba(255, 255, 255, 0.3);
  }
  .nyp-fate-btn.is-primary {
    border-color: rgba(${accentGoldRgb}, 0.56);
    background: rgba(${accentGoldRgb}, 0.22);
    color: var(--nyp-gold);
  }
  .nyp-fate-btn.is-primary:hover:not(:disabled) {
    background: rgba(${accentGoldRgb}, 0.32);
  }
  .nyp-fate-btn.is-seal {
    border-color: rgba(${accentFavRgb}, 0.56);
    background: rgba(${accentFavRgb}, 0.2);
    color: var(--nyp-fav);
  }
  .nyp-fate-btn.is-seal:hover:not(:disabled) {
    background: rgba(${accentFavRgb}, 0.3);
  }
  .nyp-fate-btn.is-danger {
    border-color: rgba(232, 131, 120, 0.56);
    background: rgba(232, 131, 120, 0.18);
    color: #FFE4E0;
  }
  .nyp-fate-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }
  .nyp-fate-choice-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .nyp-fate-choice-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
    padding: 10px;
    border-radius: 6px;
    border: 1px solid rgba(${accentGoldRgb}, 0.3);
    background: rgba(0, 0, 0, 0.32);
    text-align: left;
  }
  .nyp-fate-choice-card.is-true {
    border-color: rgba(${accentGoldRgb}, 0.68);
    background: linear-gradient(180deg, rgba(${accentGoldRgb}, 0.16), rgba(0, 0, 0, 0.36));
  }
  .nyp-fate-choice-name {
    font-size: 13px;
    font-weight: 700;
    color: var(--nyp-ink);
  }
  .nyp-fate-choice-card.is-true .nyp-fate-choice-name {
    color: var(--nyp-gold);
  }
  .nyp-fate-choice-eff {
    font-size: 12px;
    line-height: 1.5;
    color: var(--nyp-ink-2);
    word-break: break-word;
  }
  .nyp-fate-grid2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .nyp-fate-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 240px;
    overflow-y: auto;
    padding-right: 2px;
  }
  .nyp-fate-target-item,
  .nyp-fate-fodder-item {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 10px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
    color: var(--nyp-ink);
    font-size: 12px;
    text-align: left;
    cursor: pointer;
    transition: border-color 150ms ease-out, background 150ms ease-out;
  }
  .nyp-fate-target-item:hover:not(:disabled),
  .nyp-fate-fodder-item:hover {
    border-color: rgba(${accentGoldRgb}, 0.44);
    background: rgba(${accentGoldRgb}, 0.08);
  }
  .nyp-fate-target-item.is-selected,
  .nyp-fate-fodder-item.is-selected {
    border-color: rgba(${accentGoldRgb}, 0.72);
    background: rgba(${accentGoldRgb}, 0.16);
  }
  .nyp-fate-target-item.is-locked {
    opacity: 0.62;
    cursor: not-allowed;
    border-style: dashed;
  }
  .nyp-fate-fodder-item.is-plugin-locked {
    border-color: rgba(${accentJadeRgb}, 0.36);
  }
  .nyp-fate-item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 600;
  }
  .nyp-fate-item-sub {
    font-size: 12px;
    color: var(--nyp-ink-2);
    line-height: 1.4;
  }
  .nyp-fate-tag {
    display: inline-flex;
    align-items: center;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: var(--nyp-ink-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .nyp-fate-tag.is-gold {
    border-color: rgba(${accentGoldRgb}, 0.48);
    background: rgba(${accentGoldRgb}, 0.14);
    color: var(--nyp-gold);
  }
  .nyp-fate-tag.is-jade {
    border-color: rgba(${accentJadeRgb}, 0.48);
    background: rgba(${accentJadeRgb}, 0.14);
    color: var(--nyp-jade);
  }
  .nyp-fate-tag.is-seal {
    border-color: rgba(${accentFavRgb}, 0.48);
    background: rgba(${accentFavRgb}, 0.14);
    color: var(--nyp-fav);
  }
  .nyp-fate-mutex-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .nyp-fate-mutex-opt {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 9px 10px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(0, 0, 0, 0.28);
    color: var(--nyp-ink);
    text-align: left;
    cursor: pointer;
    font-size: 12px;
  }
  .nyp-fate-mutex-opt.is-selected {
    border-color: rgba(${accentFavRgb}, 0.72);
    background: rgba(${accentFavRgb}, 0.16);
  }
  .nyp-fate-mutex-opt:disabled {
    opacity: 0.46;
    cursor: not-allowed;
  }
  .nyp-fate-result-banner {
    padding: 9px 11px;
    border-radius: 6px;
    border: 1px solid rgba(${accentJadeRgb}, 0.42);
    background: rgba(${accentJadeRgb}, 0.12);
    color: var(--nyp-ink);
    font-size: 12.5px;
    line-height: 1.5;
  }
  .nyp-fate-result-banner.is-warn {
    border-color: rgba(${accentGoldRgb}, 0.46);
    background: rgba(${accentGoldRgb}, 0.12);
  }
  .nyp-fate-result-banner.is-error {
    border-color: rgba(232, 131, 120, 0.5);
    background: rgba(232, 131, 120, 0.14);
  }
  .nyp-fate-input-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .nyp-fate-inp,
  .nyp-fate-sel {
    flex: 1 1 130px;
    min-height: 34px;
    padding: 5px 9px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(0, 0, 0, 0.36);
    color: var(--nyp-ink);
    font-size: 12.5px;
  }
  .nyp-fate-empty {
    padding: 12px;
    border-radius: 6px;
    border: 1px dashed rgba(255, 255, 255, 0.14);
    text-align: center;
    font-size: 12px;
    color: var(--nyp-ink-2);
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-fate-choice-grid,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-fate-choice-grid,
  .nyp-hud-scroll.is-mobile-mode .nyp-fate-grid2,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-fate-grid2,
  .nyp-hud-scroll.is-mobile-mode .nyp-fate-mutex-grid,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-fate-mutex-grid {
    grid-template-columns: 1fr;
  }
  .nyp-hud-scroll.is-mobile-mode .nyp-fate-btn,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-fate-btn,
  .nyp-hud-scroll.is-mobile-mode .nyp-fate-diff-btn,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-fate-diff-btn,
  .nyp-hud-scroll.is-mobile-mode .nyp-fate-tab,
  .nyp-widget-submodal-mask.is-mobile-mode .nyp-fate-tab,
  .nyp-wrap.is-mobile-mode .nyp-fate-open-btn {
    min-height: 40px;
  }
  .nyp-wrap.is-mobile-mode .nyp-fate-strip {
    flex-direction: column;
    align-items: stretch;
  }
  .nyp-wrap.is-mobile-mode .nyp-fate-strip-ops {
    width: 100%;
  }
  .nyp-wrap.is-mobile-mode .nyp-fate-open-btn {
    flex: 1 1 auto;
  }

  /* ==================== iPad / 平板触控大屏专属适配 (.is-tablet-mode) ==================== */
  .nyp-wrap.is-tablet-mode { --nyp-top-h: 102px; --nyp-avatar-sz: 60px; font-size: 14.5px; }
  .nyp-hud-bar.is-tablet-mode { padding: 9px 14px; }
  .nyp-hud-bar.is-tablet-mode .nyp-hud-btn,
  .nyp-wrap.is-tablet-mode .nyp-l1-filter-btn,
  .nyp-wrap.is-tablet-mode .nyp-vision-tab,
  .nyp-wrap.is-tablet-mode .nyp-user-l2-tab,
  .nyp-wrap.is-tablet-mode .nyp-equip-toggle-btn,
  .nyp-wrap.is-tablet-mode .nyp-equip-trigger-btn,
  .nyp-wrap.is-tablet-mode .nyp-qy-jump-btn,
  .nyp-wrap.is-tablet-mode .nyp-l2-back-btn {
    min-height: 34px;
    padding-left: 11px;
    padding-right: 11px;
  }
  .nyp-wrap.is-tablet-mode .nyp-user-l2-tabs { height: 40px; min-height: 40px; gap: 6px; padding: 0 12px; }
  .nyp-wrap.is-tablet-mode .nyp-vision-tabs { height: 36px; min-height: 36px; max-height: 38px; }
  .nyp-wrap.is-tablet-mode .nyp-char-row { min-height: 118px; padding: 10px 12px 9px; }
  .nyp-wrap.is-tablet-mode .nyp-left-l1-wrap,
  .nyp-wrap.is-tablet-mode .nyp-user-l2-scroll,
  .nyp-wrap.is-tablet-mode .nyp-char-l2-body { padding: 11px 12px 18px; }
  .nyp-widget-submodal-mask.is-tablet-mode .nyp-widget-submodal-card { width: min(94%, 640px); max-height: 88%; }
  @media (min-width: 641px) and (max-width: 900px) {
    .nyp-wrap.is-desktop-mode .nyp-equip-group-list { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); }
    .nyp-wrap.is-desktop-mode .nyp-astro-top-row { grid-template-columns: minmax(112px, 134px) minmax(0, 1fr); gap: 6px; }
  }

  @media (max-width: 320px) {
    .nyp-wrap.is-mobile-mode { font-size: 13px; --nyp-top-h: 78px; --nyp-avatar-sz: 42px; }
    .nyp-wrap.is-mobile-mode .nyp-char-rail-wrap { width: 46px; }
    .nyp-wrap.is-mobile-mode .nyp-rail-item { width: 40px; height: 60px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .nyp-char-row, .nyp-char-row-top, .nyp-char-row-foot, .nyp-l1-filter-bar, .nyp-user-l1-summary, .nyp-user-l1-badge-top, .nyp-layer-l1, .nyp-layer-l2, .nyp-left-l2-lower, .nyp-user-l2-tabs, .nyp-user-l2-body-wrap, .nyp-char-l2-meta, .nyp-user-l2-meta, .nyp-head-art-layer, .nyp-drawer-backdrop, .nyp-char-art-img, .nyp-user-l1-img, .nyp-head-art-img, .nyp-circle-avatar-btn, .nyp-circle-avatar-img, .nyp-char-detail-view, .nyp-char-l2-head, .nyp-vision-panel, .nyp-sys-panel, .nyp-flip-morph-stage, .nyp-flip-morph-img, .nyp-flip-morph-unmasked, .nyp-flip-morph, .nyp-flip-morph-ring, .nyp-widget-submodal-card, .nyp-equip-row, .nyp-equip-toggle-btn, .nyp-equip-trigger-btn, .nyp-equip-dura-fill { transition: none !important; animation: none !important; }
    .nyp-char-art-img, .nyp-user-l1-img, .nyp-circle-avatar-img, .nyp-flip-morph-stage, .nyp-flip-morph-img { filter: none !important; }
  }
  `;
}
