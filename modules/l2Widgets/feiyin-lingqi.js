/**
 * 《道渊 5.5》淫纹全系气运二级菜单插件：绯印灵契（Char + User 双端标准单文件 ES Module）
 *
 * 特性：
 *  - 零外部依赖，纯浏览器原生 ES6+ `export default { ... }`，兼容 daoyuan-mystic-eye v1.3.0 与工坊热挂载
 *  - 8 项原卡标准气运全量门控（兼容 `真·` 前缀并自动排除被压制项）：
 *      淫纹刻印 / 淫纹画家 / 强制着装 / 淫纹诅咒 / 淫纹共鸣 / 血脉污染 / 精液印记 / 爱液作画
 *  - 收录图鉴全部 32 枚常规淫纹 + 第 33 枚天命专属「淫纹诅咒」，每枚配精绘内联 SVG 矢量符印
 *  - 常规达成条件后严格单枚永久不可逆；女主自身持「淫纹刻印/淫纹画家」可无门槛自铭1枚永久淫纹；
 *    男主「强制着装」可无门槛添加/覆写单枚；「精液印记（满10枚）」与「爱液作画（连续高潮3次）」支持无上限破限叠加、替换与消除常规淫纹
 *  - 女主「淫纹共鸣」自动聚合本插件已刻与 stat_data 野生持纹女修，支持快感共享与隔空交合
 *  - 「血脉污染」保留原效果，展示并同步已受污染的作用对象名录
 *  - SillyTavern 实机零演示污染短路 + `floorNum >= Number(meta.messageId)` 级联楼层回滚
 *  - 全面继承 `--nyp-*` 四套深浅主题令牌，显式双端类、零裸 `@media`、全字号 >= 12px、移动端零 backdrop-filter
 */
export default {
  id: 'feiyin-lingqi',
  version: '1.0.2',
  title: '绯印灵契',
  icon: '纹',
  side: 'both',
  matchMode: 'any',
  matchFortunes: [
    '淫纹刻印',
    '淫纹画家',
    '强制着装',
    '淫纹诅咒',
    '淫纹共鸣',
    '血脉污染',
    '精液印记',
    '爱液作画',
  ],
  supersedeBuiltin: false,
  foldUserHeaderBlocks: true,

  canShow(ctx) {
    const unwrap = (v) =>
      Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
    const isFemale = (rawGender, rawObj, isDaoLv = false) => {
      const g = String(unwrap(rawGender) || unwrap(rawObj?.性别) || '').trim();
      if (g) {
        if (g.includes('女') || g.includes('雌') || g.includes('坤')) return true;
        if (g.includes('男') || g.includes('雄') || g.includes('乾')) return false;
      }
      const desc = `${String(unwrap(rawObj?.状态) || '')} ${String(unwrap(rawObj?.外观) || '')} ${String(unwrap(rawObj?.描述) || '')}`;
      if (/性转女|女体|化女/.test(desc)) return true;
      if (isDaoLv && (!g || g === '未知')) return true;
      return false;
    };

    const side = String(ctx?.side || 'prompt');
    const heroIsFemale = isFemale(ctx?.heroGender, ctx?.statData?.主角, false);
    const activeFn = typeof ctx?.isFortuneActive === 'function' ? ctx.isFortuneActive : () => false;
    const debugForce = Boolean(ctx?.debugForceUnlock);

    const hasKeyin = activeFn('淫纹刻印');
    const hasPainter = activeFn('淫纹画家');
    const hasForcedGarment = activeFn('强制着装');
    const hasCurse = activeFn('淫纹诅咒');
    const hasResonance = activeFn('淫纹共鸣');
    const hasBloodline = activeFn('血脉污染');
    const hasSemenMark = activeFn('精液印记');
    const hasLoveJuice = activeFn('爱液作画');

    if (side === 'char') {
      if (ctx?.isSpiritPet) return false;
      const daoLvBucket = unwrap(ctx?.statData?.道侣);
      const isDaoLvChar = Boolean(
        ctx?.charName &&
          daoLvBucket &&
          typeof daoLvBucket === 'object' &&
          Object.prototype.hasOwnProperty.call(daoLvBucket, ctx.charName)
      );
      if (ctx?.charData || ctx?.charName || ctx?.charGender) {
        const targetIsFemale = isFemale(ctx?.charGender, ctx?.charData, isDaoLvChar);
        if (!targetIsFemale) {
          // 目标为男修时，仅当主角显式激活 淫纹画家 才开放绘刻（即便 debugForceUnlock 也不对男修放行）
          return hasPainter;
        }
        return (
          debugForce ||
          hasKeyin ||
          hasPainter ||
          hasSemenMark ||
          hasLoveJuice ||
          (!heroIsFemale && hasForcedGarment)
        );
      }
      return (
        debugForce ||
        hasKeyin ||
        hasPainter ||
        hasSemenMark ||
        hasLoveJuice ||
        (!heroIsFemale && hasForcedGarment)
      );
    }

    if (side === 'user') {
      if (heroIsFemale) {
        return (
          debugForce ||
          hasCurse ||
          hasResonance ||
          hasBloodline ||
          hasKeyin ||
          hasPainter ||
          hasLoveJuice
        );
      }
      // 主角为男性时，仅在显式持有有效 血脉污染 时于右栏展示作用对象名录
      return hasBloodline;
    }

    // side === 'prompt'
    return (
      debugForce ||
      hasKeyin ||
      hasPainter ||
      hasForcedGarment ||
      hasCurse ||
      hasResonance ||
      hasBloodline ||
      hasSemenMark ||
      hasLoveJuice
    );
  },

  css: `
    .dyw-fylq,
    .dyw-fylq *,
    .dyw-fylq-modal,
    .dyw-fylq-modal * {
      box-sizing: border-box;
      min-width: 0;
      max-width: 100%;
    }

    /* 桌面端图鉴弹窗尺寸（显式双端类，零裸 @media） */
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"] .nyp-widget-submodal-card,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"] .nyp-widget-submodal-card,
    .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"][data-fylq-mode="desktop"] .nyp-widget-submodal-card {
      width: min(96%, 880px);
      max-width: 880px;
      height: min(90%, 660px);
      max-height: 90%;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"] .nyp-widget-submodal-body,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"] .nyp-widget-submodal-body,
    .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"][data-fylq-mode="desktop"] .nyp-widget-submodal-body {
      padding: 12px 14px 14px;
      overflow-y: auto;
      overflow-x: hidden;
    }

    /* 移动端全层级禁用 backdrop-filter，保证流畅滚动与 6/6 护栏合规 */
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"],
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"],
    .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"][data-fylq-mode="mobile"] {
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      background: rgba(10, 8, 12, 0.88);
    }
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"] .nyp-widget-submodal-card,
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"] .nyp-widget-submodal-card,
    .nyp-widget-submodal-mask[data-widget-submodal="feiyin-lingqi"][data-fylq-mode="mobile"] .nyp-widget-submodal-card {
      width: min(95%, 520px);
      max-height: 92%;
    }

    /* 主容器：继承宿主 --nyp-* 四套深浅主题令牌 */
    .dyw-fylq {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border-radius: 10px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.34));
      background: linear-gradient(168deg, var(--nyp-bg1, #15121a) 0%, var(--nyp-bg2, #1d1722) 100%);
      color: var(--nyp-ivory, #f0eae6);
      font-size: 12.5px;
      line-height: 1.55;
      overflow-x: hidden;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    .dyw-fylq-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.22));
    }
    .dyw-fylq-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      flex: 1 1 140px;
    }
    .dyw-fylq-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 15px;
      font-weight: 700;
      color: var(--nyp-gold, #e5c389);
      letter-spacing: 0.04em;
    }
    .dyw-fylq-meta {
      font-size: 12px;
      color: var(--nyp-muted, #a9a29a);
      font-variant-numeric: tabular-nums;
    }
    .dyw-fylq-head-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    /* 单层区块（杜绝卡片套卡片与厚左色条） */
    .dyw-fylq-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(255, 255, 255, 0.03));
    }
    .dyw-fylq-section-curse {
      border-color: rgba(201, 59, 59, 0.52);
      background: rgba(201, 59, 59, 0.08);
    }
    .dyw-fylq-section-forced {
      border-color: rgba(200, 164, 100, 0.48);
      background: rgba(200, 164, 100, 0.07);
    }
    .dyw-fylq-section-essence {
      border-color: rgba(217, 72, 107, 0.42);
      background: rgba(217, 72, 107, 0.06);
    }

    .dyw-fylq-sec-hd {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .dyw-fylq-sec-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 13.5px;
      font-weight: 700;
      color: var(--nyp-ivory, #f0eae6);
    }
    .dyw-fylq-sec-sub {
      font-size: 12px;
      color: var(--nyp-muted, #a9a29a);
      font-variant-numeric: tabular-nums;
    }

    /* 语义文字强调（零静态胶囊） */
    .dyw-fylq-tone-crimson {
      color: #e35d7f;
      font-weight: 600;
    }
    .dyw-fylq-tone-jade {
      color: #2da88a;
      font-weight: 600;
    }
    .dyw-fylq-tone-gold {
      color: var(--nyp-gold, #d8b26a);
      font-weight: 600;
    }
    .dyw-fylq-tone-danger {
      color: #dc5656;
      font-weight: 600;
    }

    /* 按钮系统：全触控热区 >= 40px，窄栏安全自动换行 */
    .dyw-fylq-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 40px;
      padding: 7px 12px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.34));
      background: var(--nyp-card, rgba(255, 255, 255, 0.05));
      color: var(--nyp-ivory, #f0eae6);
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.35;
      cursor: pointer;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
      text-align: center;
      transition: opacity 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .dyw-fylq-btn:hover:not(:disabled) {
      opacity: 0.9;
    }
    .dyw-fylq-btn:active:not(:disabled) {
      transform: scale(0.98);
    }
    .dyw-fylq-btn:disabled {
      opacity: 0.48;
      cursor: not-allowed;
    }
    .dyw-fylq-btn-primary {
      border-color: rgba(217, 72, 107, 0.68);
      background: linear-gradient(135deg, rgba(188, 45, 86, 0.88) 0%, rgba(140, 28, 66, 0.92) 100%);
      color: #fff6f8;
    }
    .dyw-fylq-btn-gold {
      border-color: rgba(200, 164, 100, 0.65);
      background: rgba(200, 164, 100, 0.16);
      color: var(--nyp-gold, #f0d49b);
    }
    .dyw-fylq-btn-jade {
      border-color: rgba(45, 168, 138, 0.56);
      background: rgba(45, 168, 138, 0.15);
      color: #7ee3c7;
    }
    .dyw-fylq-btn-danger {
      border-color: rgba(201, 59, 59, 0.55);
      background: rgba(201, 59, 59, 0.14);
      color: #f39393;
    }
    .dyw-fylq-btn-full {
      width: 100%;
    }
    .dyw-fylq-btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      width: 100%;
    }
    .dyw-fylq-btn-row > .dyw-fylq-btn {
      flex: 1 1 104px;
      max-width: 100%;
    }

    /* 待办提示横幅（main-chat 模式） */
    .dyw-fylq-pending-bar {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 9px 10px;
      border-radius: 8px;
      border: 1px solid rgba(45, 168, 138, 0.45);
      background: rgba(45, 168, 138, 0.09);
      font-size: 12px;
    }
    .dyw-fylq-pending-text {
      color: var(--nyp-ivory, #eef5f2);
      line-height: 1.45;
    }

    /* 已刻淫纹铭牌（窄栏弹性防横向溢出） */
    .dyw-fylq-crest-row {
      display: flex;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 8px 10px;
      padding: 8px 0;
      border-top: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.16));
      width: 100%;
    }
    .dyw-fylq-crest-row:first-of-type {
      border-top: none;
      padding-top: 2px;
    }
    .dyw-fylq-sigil-box {
      flex: 0 0 56px;
      width: 56px;
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      border: 1px solid rgba(217, 72, 107, 0.34);
      background: rgba(18, 10, 18, 0.56);
      overflow: hidden;
    }
    .dyw-fylq-sigil-box svg {
      width: 48px;
      height: 40px;
      display: block;
    }
    .dyw-fylq-crest-info {
      flex: 1 1 130px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .dyw-fylq-crest-name {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 14px;
      font-weight: 700;
      color: #f38ba8;
    }
    .dyw-fylq-crest-desc {
      font-size: 12px;
      color: var(--nyp-ivory, #e6dfd9);
      line-height: 1.5;
    }
    .dyw-fylq-crest-kv {
      font-size: 12px;
      color: var(--nyp-muted, #b2a8a0);
      font-variant-numeric: tabular-nums;
    }

    /* 进度条 */
    .dyw-fylq-bar-track {
      width: 100%;
      height: 8px;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.1);
      overflow: hidden;
    }
    .dyw-fylq-bar-fill {
      height: 100%;
      border-radius: 4px;
      background: linear-gradient(90deg, #c93b6b 0%, #f07ea2 100%);
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
      transform-origin: left center;
    }
    .dyw-fylq-bar-fill-gold {
      background: linear-gradient(90deg, #b68a3e 0%, #ebd08f 100%);
    }

    /* 输入控件（窄槽省略截断防 scrollWidth 溢出） */
    .dyw-fylq-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
      min-width: 0;
    }
    .dyw-fylq-label {
      font-size: 12px;
      color: var(--nyp-muted, #b5aba2);
      font-weight: 600;
    }
    .dyw-fylq-input,
    .dyw-fylq-select {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      min-height: 40px;
      padding: 7px 10px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.34));
      background: var(--nyp-bg1, rgba(14, 12, 18, 0.72));
      color: var(--nyp-ivory, #f0eae6);
      font-size: 12.5px;
      line-height: 1.4;
      outline: none;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dyw-fylq-input:focus,
    .dyw-fylq-select:focus {
      border-color: #d9486b;
    }

    /* 分段交互筛选栏 */
    .dyw-fylq-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      width: 100%;
      max-width: 100%;
    }
    .dyw-fylq-tab {
      min-height: 36px;
      max-width: 100%;
      padding: 5px 10px;
      border-radius: 6px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.28));
      background: transparent;
      color: var(--nyp-muted, #b0a7a0);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
      text-align: left;
    }
    .dyw-fylq-tab.is-active {
      border-color: rgba(217, 72, 107, 0.65);
      background: rgba(217, 72, 107, 0.18);
      color: var(--nyp-ivory, #fff4f6);
    }

    /* 共鸣节点与血脉行 */
    .dyw-fylq-list-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 9px 0;
      border-top: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.16));
    }
    .dyw-fylq-list-item:first-of-type {
      border-top: none;
      padding-top: 2px;
    }

    /* 图鉴子模态框 */
    .dyw-fylq-modal {
      display: flex;
      flex-direction: column;
      gap: 10px;
      color: var(--nyp-ivory, #f0eae6);
      font-size: 12.5px;
      line-height: 1.5;
      overflow-x: hidden;
    }
    .dyw-fylq-modal-controls {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.2));
    }
    .dyw-fylq-codex-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      width: 100%;
    }
    .is-mobile-mode .dyw-fylq-codex-grid,
    .dyw-fylq-modal.is-mobile-mode .dyw-fylq-codex-grid {
      grid-template-columns: minmax(0, 1fr);
    }
    .dyw-fylq-codex-card {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      width: 100%;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(255, 255, 255, 0.03));
      color: inherit;
      text-align: left;
      cursor: pointer;
      transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1), opacity 150ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .dyw-fylq-codex-card:hover:not(:disabled) {
      border-color: rgba(217, 72, 107, 0.62);
    }
    .dyw-fylq-codex-card.is-selected {
      border-color: #e35d7f;
      background: rgba(217, 72, 107, 0.14);
    }
    .dyw-fylq-codex-card.is-locked-curse {
      opacity: 0.72;
      cursor: not-allowed;
      border-color: rgba(201, 59, 59, 0.42);
      background: rgba(201, 59, 59, 0.07);
    }
    .dyw-fylq-modal-footer {
      position: sticky;
      bottom: -14px;
      z-index: 4;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 0 6px;
      margin-top: 4px;
      background: var(--nyp-bg1, #16121c);
      border-top: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
    .is-mobile-mode .dyw-fylq-modal-footer,
    .dyw-fylq-modal.is-mobile-mode .dyw-fylq-modal-footer {
      gap: 6px;
      padding: 8px 0 4px;
    }
    .dyw-fylq-slot-remove-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: 100%;
    }
    .dyw-fylq-slot-option {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      width: 100%;
      min-height: 44px;
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.28));
      background: var(--nyp-card, rgba(255, 255, 255, 0.03));
      color: inherit;
      text-align: left;
      cursor: pointer;
    }
    .dyw-fylq-slot-option.is-selected {
      border-color: #dc5656;
      background: rgba(201, 59, 59, 0.14);
    }

    /* 空状态 */
    .dyw-fylq-empty {
      padding: 10px 8px;
      font-size: 12.5px;
      color: var(--nyp-muted, #a9a29a);
      line-height: 1.55;
    }

    /* 桌面端小幅增强 */
    .is-desktop-mode .dyw-fylq {
      padding: 12px 14px;
    }
    .is-mobile-mode .dyw-fylq {
      padding: 10px;
    }
  `,

  getBadge(bridge, meta) {
    const unwrap = (v) =>
      Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
    const isSuppressed = (item) => {
      if (!item || typeof item !== 'object') return false;
      const sup = String(unwrap(item?.压制状态) || '').trim();
      if (sup && sup !== '正常' && /压制|封印|受损|禁锢|失效|禁用/.test(sup)) return true;
      const use = String(unwrap(item?.使用状态) || unwrap(item?.状态) || '').trim();
      if (use && /未激活|已耗尽|失效|封印|禁用/.test(use)) return true;
      return false;
    };
    const isFemale = (rawGender, rawObj, isDaoLv = false) => {
      const g = String(unwrap(rawGender) || unwrap(rawObj?.性别) || '').trim();
      if (g) {
        if (g.includes('女') || g.includes('雌') || g.includes('坤')) return true;
        if (g.includes('男') || g.includes('雄') || g.includes('乾')) return false;
      }
      const desc = `${String(unwrap(rawObj?.状态) || '')} ${String(unwrap(rawObj?.外观) || '')} ${String(unwrap(rawObj?.描述) || '')}`;
      if (/性转女|女体|化女/.test(desc)) return true;
      if (isDaoLv && (!g || g === '未知')) return true;
      return false;
    };
    const hasFortune = (stat, name) => {
      const qy = unwrap(stat?.主角?.气运);
      if (!qy || typeof qy !== 'object') return false;
      for (const [k, v] of Object.entries(qy)) {
        if (!k || k.startsWith('$')) continue;
        const clean = k.replace(/^真[·・.\-\s]*/, '').trim();
        if (clean === name && !isSuppressed(unwrap(v))) return true;
      }
      return false;
    };

    const stat = typeof bridge?.getStatData === 'function' ? bridge.getStatData() : {};
    const state = typeof bridge?.getWidgetState === 'function' ? bridge.getWidgetState() : {};
    const contracts = state?.contracts && typeof state.contracts === 'object' ? state.contracts : {};
    const resolvedSide = meta?.side || bridge?.side || '';

    if (resolvedSide === 'char') {
      const charName = String(meta?.charName || bridge?.targetCharName || '').trim();
      if (!charName) return null;
      const key = `char::${charName}`;
      const rec = contracts[key] || contracts[charName] || null;
      const daoLv = unwrap(stat?.道侣)?.[charName];
      const npc = unwrap(stat?.人物)?.[charName];
      const charBlob = JSON.stringify(daoLv || npc || {});
      if (/淫纹诅咒/.test(charBlob) || rec?.hasCurse) return '咒';
      const count = Array.isArray(rec?.crests) ? rec.crests.length : 0;
      if (count > 1) return `契${count}`;
      if (count === 1) return '契';
      return null;
    }

    if (resolvedSide === 'user') {
      if (hasFortune(stat, '淫纹诅咒')) return '咒';
      const heroCrests = Array.isArray(state?.heroState?.crests) ? state.heroState.crests.length : 0;
      if (heroCrests > 0) return heroCrests > 1 ? `契${heroCrests}` : '契';
      if (hasFortune(stat, '淫纹共鸣')) {
        const heroName = String(unwrap(stat?.主角?.姓名) || '').trim();
        const names = new Set();
        for (const [k, rec] of Object.entries(contracts)) {
          if (!rec || !Array.isArray(rec.crests) || rec.crests.length === 0) continue;
          const n = String(rec.targetName || k.replace(/^char::/, '')).trim();
          if (n && n !== heroName) names.add(n);
        }
        for (const bucketKey of ['道侣', '人物']) {
          const bucket = unwrap(stat?.[bucketKey]);
          if (!bucket || typeof bucket !== 'object') continue;
          for (const [n, rawVal] of Object.entries(bucket)) {
            if (!n || n.startsWith('$') || n === heroName || names.has(n)) continue;
            const entry = unwrap(rawVal);
            if (!entry || typeof entry !== 'object') continue;
            if (!isFemale(entry?.性别, entry, bucketKey === '道侣')) continue;
            const probeText = [
              unwrap(entry.印记),
              unwrap(entry.状态),
              unwrap(entry.外观),
              unwrap(entry.描述),
              unwrap(entry.气运),
              unwrap(entry.心声),
            ]
              .map((x) => (typeof x === 'string' ? x : JSON.stringify(x || '')))
              .join(' ');
            if (/(淫纹|淫纹诅咒|契纹|绯印|子宫纹)/.test(probeText)) {
              names.add(n);
            }
          }
        }
        if (names.size > 0) return String(names.size);
      }
      return null;
    }

    const total = Object.values(contracts).filter(
      (c) => Array.isArray(c?.crests) && c.crests.length > 0
    ).length;
    return total > 0 ? String(total) : null;
  },

  promptSpec: {
    role: 'system',
    triggerMode: 'when_unlocked',
    injectMode: 'protocol_merge',
    scope: 'both',
    depth: 1,
    schemaHint:
      '{"contracts":{"角色名":{"crests":[{"crestId":"qingyu","crestName":"情欲","bodyPart":"小腹丹田"}],"semenMarks":0,"semenMarksDelta":0,"consecutiveOrgasms":0,"currentPartner":"无或交合对象名","pleasurePercent":0,"pleasureState":"平静","sexCount":0,"orgasmCount":0}},"heroState":{"crests":[{"crestId":"qingyu","crestName":"情欲","bodyPart":"小腹丹田"}],"consecutiveOrgasms":0,"consecutiveOrgasmsDelta":0,"curseIrrigatedToday":false,"sexCount":0,"orgasmCount":0},"bloodlineTargets":[{"targetName":"受染男修名","realmOrRole":"境界或身份","note":"血脉烙印简述"}]}',
    buildContext(bridge) {
      const unwrap = (v) =>
        Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
      const isSuppressed = (item) => {
        if (!item || typeof item !== 'object') return false;
        const sup = String(unwrap(item?.压制状态) || '').trim();
        if (sup && sup !== '正常' && /压制|封印|受损|禁锢|失效|禁用/.test(sup)) return true;
        const use = String(unwrap(item?.使用状态) || unwrap(item?.状态) || '').trim();
        if (use && /未激活|已耗尽|失效|封印|禁用/.test(use)) return true;
        return false;
      };
      const formatCrestList = (list, countersObj) => {
        if (!Array.isArray(list) || list.length === 0) return '未刻纹';
        return list
          .map((sl) => {
            const p = sl.customParams || {};
            const tags = [];
            if (p.phrase1 || p.phrase2) {
              tags.push(`短句:好色「${p.phrase1 || '-'}」|服从「${p.phrase2 || '-'}」`);
            }
            if (p.task) tags.push(`24h任务:${p.task}`);
            if (p.command) tags.push(`敕令:${p.command}`);
            if (sl.crestId === 'shuju_tongji' || sl.crestName === '数据统计') {
              tags.push(
                `体表计数:交合${Number(countersObj?.sexCount || 0)}次/高潮${Number(countersObj?.orgasmCount || 0)}次`
              );
            }
            const extra = tags.length > 0 ? `[${tags.join(';')}]` : '';
            return `${sl.crestName}(${sl.bodyPart || '小腹丹田'}${extra})`;
          })
          .join('+');
      };

      const stat = typeof bridge?.getStatData === 'function' ? bridge.getStatData() : {};
      const st = typeof bridge?.getWidgetState === 'function' ? bridge.getWidgetState() : {};
      const heroName = String(unwrap(stat?.主角?.姓名) || '主角').trim();
      const qy = unwrap(stat?.主角?.气运) || {};
      const activeNames = Object.entries(qy)
        .filter(([k, v]) => k && !k.startsWith('$') && !isSuppressed(unwrap(v)))
        .map(([k]) => k.replace(/^真[·・.\-\s]*/, '').trim());
      const relevant = [
        '淫纹刻印',
        '淫纹画家',
        '强制着装',
        '淫纹诅咒',
        '淫纹共鸣',
        '血脉污染',
        '精液印记',
        '爱液作画',
      ].filter((n) => activeNames.includes(n));

      const lines = [];
      lines.push(`已激活相关气运：${relevant.length ? relevant.join('、') : '无'}`);
      const contracts = st?.contracts && typeof st.contracts === 'object' ? st.contracts : {};
      const activeContracts = Object.values(contracts).filter(
        (c) =>
          c &&
          ((Array.isArray(c.crests) && c.crests.length > 0) ||
            Number(c.semenMarks || 0) > 0 ||
            c.currentPartner)
      );
      const heroCrests = Array.isArray(st?.heroState?.crests) ? st.heroState.crests : [];

      if (heroCrests.length > 0) {
        lines.push(
          `主角自身已铭刻永久淫纹（${heroName} · 共${heroCrests.length}枚）：${formatCrestList(heroCrests, st?.heroState)}`
        );
      }

      if (activeContracts.length > 0) {
        const summary = activeContracts
          .slice(0, 10)
          .map((c) => {
            const crestTxt = formatCrestList(c.crests, c);
            const extras = [];
            if (Number(c.semenMarks || 0) > 0) extras.push(`精印${c.semenMarks}/10`);
            if (c.currentPartner) extras.push(`交合对象:${c.currentPartner}`);
            if (Number(c.pleasurePercent || 0) > 0) extras.push(`快感${c.pleasurePercent}%`);
            return `${c.targetName}:${crestTxt}${extras.length ? `(${extras.join(',')})` : ''}`;
          })
          .join('；');
        lines.push(`当前持纹与灵液契约：${summary}`);
      } else if (heroCrests.length === 0) {
        lines.push('当前尚无已刻淫纹契约。');
      }

      if (relevant.includes('爱液作画')) {
        lines.push(`主角连潮爱液灵墨：${Number(st?.heroState?.consecutiveOrgasms || 0)}/3`);
      }
      if (relevant.includes('淫纹诅咒')) {
        lines.push(
          `主角淫纹诅咒：今日阳精灌溉=${st?.heroState?.curseIrrigatedToday ? '已灌溉' : '未灌溉'}`
        );
      }
      if (relevant.includes('血脉污染')) {
        const bl = Array.isArray(st?.bloodlineTargets) ? st.bloodlineTargets : [];
        lines.push(
          `血脉污染作用对象：${bl.length ? bl.map((b) => b.targetName).join('、') : '暂无记录'}`
        );
      }
      return lines.join('\n');
    },
    template: [
      '【{{widget_title}}（{{widget_id}}）规则与同步协议】',
      '{{widget_context}}',
      '本轮待结算玩家指令：{{widget_pending}}',
      '核心铁律：',
      '1. 已烙印的常规淫纹（含女主对自身铭刻的永久淫纹）一旦刻成即永久不可常规更改或祛除，正文必须如实兑现其身心规则；仅男主「强制着装」可无门槛添纹/覆写单枚，或消耗10枚「精液印记」/连续高潮3次「爱液作画」方可无上限叠加、替换或消除常规淫纹；「淫纹诅咒」不可手选添加。',
      '2. 若「本轮待结算玩家指令」为空，且本轮正文未发生新刻纹、灵纹触发、精液印记/连潮爱液变动、共鸣快感/交合对象变化或血脉污染新增，严禁输出 l2Widgets["{{widget_id}}"] 字段（保持 0 输出 Token）。',
      '3. 仅当本轮有指令或状态变动时，在侧车 l2Widgets["{{widget_id}}"] 中按精简 JSON 回传变动字段（主角自身契纹与计数请归入 heroState）：{{widget_schema}}',
    ].join('\n'),
  },

  sidecarSpec: {
    onIngestSidecar(payload, meta, bridge) {
      if (!payload || typeof payload !== 'object') return;
      const stat = typeof bridge?.getStatData === 'function' ? bridge.getStatData() : {};
      const chatId = String(meta?.chatId || 'default');
      const floorNum = Number.isFinite(Number(meta?.messageId)) ? Number(meta.messageId) : 0;

      const CREST_PAIRS = [
        ['nuli', '奴隶'],
        ['xinzhi_ronghua', '心智融化'],
        ['rongqi', '容器'],
        ['siwei_xinxi', '思维信息'],
        ['xiyin', '吸引'],
        ['qingyu', '情欲'],
        ['zigong_gaochao', '子宫高潮'],
        ['feiluomeng', '费洛蒙'],
        ['zibei', '自卑'],
        ['shuju_tongji', '数据统计'],
        ['beinue', '被虐'],
        ['jiaoyan', '娇艳'],
        ['shouku', '受苦'],
        ['faguang', '发光'],
        ['qiliang', '凄凉'],
        ['gaixie', '改写'],
        ['chufa', '触发'],
        ['jiefang', '解放'],
        ['renwu', '任务'],
        ['huimie', '毁灭'],
        ['ningshi', '凝视'],
        ['hunsuo', '魂锁'],
        ['shendu_zhuanzhu', '深度专注'],
        ['yinghe', '迎合'],
        ['mingan', '敏感'],
        ['jiqu', '汲取'],
        ['jingyin', '精瘾'],
        ['shouhua', '兽化'],
        ['mangcong', '盲从'],
        ['shengzhi_gaochao', '生殖高潮'],
        ['miru', '泌乳'],
        ['mingling', '命令'],
      ];
      const ID_TO_NAME = new Map(CREST_PAIRS);
      const NAME_TO_ID = new Map(CREST_PAIRS.map(([id, name]) => [name, id]));

      const unwrap = (v) =>
        Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
      const normalizeVariant = (str) =>
        String(str || '')
          .trim()
          .replace(/婠/g, '绾')
          .replace(/琬/g, '婉')
          .replace(/琦/g, '琪')
          .replace(/（[^）]*）|\([^)]*\)|【[^】]*】|\[[^\]]*\]/g, '')
          .replace(/^[^·•・\s]{1,8}[·•・]/, '')
          .trim();

      const roster = [];
      for (const bucketKey of ['道侣', '人物']) {
        const bucket = unwrap(stat?.[bucketKey]);
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [k, v] of Object.entries(bucket)) {
          if (!k || k.startsWith('$') || !v || typeof v !== 'object') continue;
          roster.push({ name: k, norm: normalizeVariant(k), bucket: bucketKey });
        }
      }

      const resolveCanonicalName = (rawKey) => {
        const clean = String(rawKey || '')
          .replace(/^char::/i, '')
          .replace(/^user::/i, '')
          .trim();
        if (!clean) return '';
        const exact = roster.find((r) => r.name === clean);
        if (exact) return exact.name;
        const norm = normalizeVariant(clean);
        const normHit = roster.find((r) => r.norm === norm);
        if (normHit) return normHit.name;
        const inclHit = roster.find(
          (r) => norm.length >= 2 && (r.norm.includes(norm) || norm.includes(r.norm))
        );
        return inclHit ? inclHit.name : clean;
      };

      const mergeNormalizedCrests = (existingList, rawPatchObj) => {
        const current = Array.isArray(existingList) ? existingList : [];
        let incomingRaw = null;
        if (Array.isArray(rawPatchObj?.crests)) {
          if (rawPatchObj.crests.length === 0 && current.length > 0) {
            return current;
          }
          incomingRaw = rawPatchObj.crests;
        } else if (rawPatchObj?.crestId || rawPatchObj?.crestName) {
          incomingRaw = [
            {
              slotId: rawPatchObj.slotId,
              crestId: rawPatchObj.crestId,
              crestName: rawPatchObj.crestName,
              bodyPart: rawPatchObj.bodyPart,
              sourceFortune: rawPatchObj.sourceFortune,
              isForcedGarment: rawPatchObj.isForcedGarment,
              customParams: rawPatchObj.customParams,
              engravedAt: rawPatchObj.engravedAt,
            },
          ];
        }
        if (!incomingRaw) return current;

        const filtered = incomingRaw.filter((s) => {
          if (!s || typeof s !== 'object') return false;
          const rid = String(s.crestId || '').trim();
          const rname = String(s.crestName || '').trim();
          if (!rid && !rname) return false;
          if (rid === 'yinwen_zuzhou' || rname === '淫纹诅咒') return false;
          return true;
        });

        if (filtered.length === 0 && current.length > 0) {
          return current;
        }

        const usedExistingIndices = new Set();
        return filtered.map((s, idx) => {
          const rawId = String(s.crestId || '').trim();
          const rawName = String(s.crestName || '').trim();
          const resolvedId = rawId || NAME_TO_ID.get(rawName) || '';
          const resolvedName = rawName || ID_TO_NAME.get(resolvedId) || resolvedId;

          const matchIdx = current.findIndex((ex, ei) => {
            if (usedExistingIndices.has(ei) || !ex) return false;
            if (s.slotId && ex.slotId === s.slotId) return true;
            if (resolvedId && ex.crestId && ex.crestId === resolvedId) return true;
            if (resolvedName && ex.crestName && ex.crestName === resolvedName) return true;
            return false;
          });
          const matched = matchIdx >= 0 ? current[matchIdx] : null;
          if (matchIdx >= 0) usedExistingIndices.add(matchIdx);

          const mergedParams = {
            ...(matched?.customParams && typeof matched.customParams === 'object' ? matched.customParams : {}),
          };
          if (s.customParams && typeof s.customParams === 'object') {
            for (const [pk, pv] of Object.entries(s.customParams)) {
              if (pv != null && String(pv).trim() !== '') {
                mergedParams[pk] = typeof pv === 'string' ? pv.trim() : pv;
              }
            }
          }

          return {
            slotId: String(s.slotId || matched?.slotId || `slot_${Date.now()}_${idx}`),
            crestId: resolvedId || String(matched?.crestId || ''),
            crestName: resolvedName || String(matched?.crestName || ''),
            bodyPart: String(s.bodyPart || matched?.bodyPart || '小腹丹田').trim(),
            sourceFortune: String(s.sourceFortune || matched?.sourceFortune || '侧车同步').trim(),
            isForcedGarment:
              typeof s.isForcedGarment === 'boolean'
                ? s.isForcedGarment
                : Boolean(matched?.isForcedGarment),
            customParams: mergedParams,
            engravedAt:
              String(s.engravedAt || matched?.engravedAt || new Date().toISOString().slice(0, 16)),
          };
        });
      };

      // 解包对象、顶层裸角色键、数组与 RFC 6902 JSON Patch
      const extractedContracts = {};
      let extractedHero = null;
      const extractedBloodline = [];

      const CONTRACT_SIGNAL_KEYS = [
        'crests',
        'crestId',
        'crestName',
        'semenMarks',
        'semenMarksDelta',
        'consecutiveOrgasms',
        'currentPartner',
        'pleasurePercent',
        'pleasureState',
        'sexCount',
        'orgasmCount',
      ];
      const RESERVED_TOP_KEYS = new Set([
        'contracts',
        'updates',
        'resonance',
        'heroState',
        'bloodlineTargets',
        '$meta',
        'targetName',
        'name',
        'curseIrrigatedToday',
        'consecutiveOrgasmsDelta',
        ...CONTRACT_SIGNAL_KEYS,
      ]);

      const looksLikeContractPatch = (obj) =>
        Boolean(
          obj &&
            typeof obj === 'object' &&
            !Array.isArray(obj) &&
            CONTRACT_SIGNAL_KEYS.some((k) => obj[k] !== undefined)
        );

      const heroRawName = String(unwrap(stat?.主角?.姓名) || '').trim();
      const heroNormName = normalizeVariant(heroRawName);
      const isHeroTargetKey = (rawKey) => {
        const raw = String(rawKey || '').trim();
        if (!raw) return false;
        if (/^user::/i.test(raw)) return true;
        const clean = raw.replace(/^char::/i, '').replace(/^user::/i, '').trim();
        if (!clean) return false;
        if (clean === '主角' || clean.toLowerCase() === 'hero' || clean.toLowerCase() === 'user') {
          return true;
        }
        if (heroRawName && clean === heroRawName) return true;
        if (heroNormName && normalizeVariant(clean) === heroNormName) return true;
        return false;
      };

      const mergeIntoExtractedHero = (patch) => {
        if (!patch || typeof patch !== 'object') return;
        extractedHero = {
          ...(extractedHero || {}),
          ...patch,
        };
      };

      const ingestContractEntry = (rawName, val) => {
        if (!val || typeof val !== 'object') return;
        if (isHeroTargetKey(rawName) || isHeroTargetKey(val.targetName)) {
          mergeIntoExtractedHero(val);
          return;
        }
        const targetName = resolveCanonicalName(val.targetName || rawName);
        if (!targetName) return;
        if (isHeroTargetKey(targetName)) {
          mergeIntoExtractedHero(val);
          return;
        }
        extractedContracts[targetName] = {
          ...(extractedContracts[targetName] || {}),
          ...val,
          targetName,
        };
      };

      const unwrapItems = (node) => {
        if (!node) return;
        if (Array.isArray(node)) {
          for (const el of node) {
            if (!el || typeof el !== 'object') continue;
            if (typeof el.op === 'string' && typeof el.path === 'string') {
              const segs = el.path.split('/').filter(Boolean);
              const lastSeg = decodeURIComponent(segs[segs.length - 1] || '');
              if (el.path.includes('bloodline')) {
                if (Array.isArray(el.value)) {
                  for (const b of el.value) extractedBloodline.push(b);
                } else if (el.value && typeof el.value === 'object') {
                  extractedBloodline.push(el.value);
                }
              } else if (el.path.includes('heroState') && el.value && typeof el.value === 'object') {
                extractedHero = { ...(extractedHero || {}), ...el.value };
              } else if (el.value && typeof el.value === 'object') {
                ingestContractEntry(el.value.targetName || lastSeg, el.value);
              }
              continue;
            }
            if (el.targetName || looksLikeContractPatch(el)) {
              ingestContractEntry(el.targetName || el.name || '', el);
              continue;
            }
            const keys = Object.keys(el);
            if (keys.length === 1 && el[keys[0]] && typeof el[keys[0]] === 'object') {
              ingestContractEntry(keys[0], el[keys[0]]);
            }
          }
          return;
        }
        if (typeof node === 'object') {
          if (node.contracts || node.updates || node.resonance) {
            const cSrc = node.contracts || node.updates || node.resonance;
            if (Array.isArray(cSrc)) {
              unwrapItems(cSrc);
            } else if (cSrc && typeof cSrc === 'object') {
              for (const [k, v] of Object.entries(cSrc)) {
                ingestContractEntry(k, v);
              }
            }
          }
          if (node.heroState && typeof node.heroState === 'object') {
            extractedHero = { ...(extractedHero || {}), ...node.heroState };
          }
          if (Array.isArray(node.bloodlineTargets)) {
            for (const b of node.bloodlineTargets) extractedBloodline.push(b);
          }
          if (node.targetName && looksLikeContractPatch(node)) {
            ingestContractEntry(node.targetName, node);
          }
          // 兼容省略 contracts 包裹的顶层角色键：{"白薇": {"pleasurePercent": 80}}
          for (const [k, v] of Object.entries(node)) {
            if (!k || k.startsWith('$') || RESERVED_TOP_KEYS.has(k)) continue;
            if (looksLikeContractPatch(v)) {
              ingestContractEntry(k, v);
            }
          }
        }
      };

      unwrapItems(payload);

      const hasChanges =
        Object.keys(extractedContracts).length > 0 ||
        Boolean(extractedHero) ||
        extractedBloodline.length > 0;
      if (!hasChanges) return;

      bridge.setWidgetState((prev) => {
        const cur = prev && typeof prev === 'object' ? prev : {};
        const floorSnapshots =
          cur.floorSnapshots && typeof cur.floorSnapshots === 'object'
            ? { ...cur.floorSnapshots }
            : {};
        const snapKey = `${chatId}::${floorNum}`;
        if (!floorSnapshots[snapKey]) {
          floorSnapshots[snapKey] = {
            chatId,
            floorNum,
            prevState: {
              contracts: JSON.parse(JSON.stringify(cur.contracts || {})),
              heroState: JSON.parse(JSON.stringify(cur.heroState || {})),
              bloodlineTargets: JSON.parse(JSON.stringify(cur.bloodlineTargets || [])),
            },
          };
          const keys = Object.keys(floorSnapshots);
          if (keys.length > 24) {
            delete floorSnapshots[keys[0]];
          }
        }

        const nextContracts = JSON.parse(JSON.stringify(cur.contracts || {}));
        for (const [name, patch] of Object.entries(extractedContracts)) {
          const key = `char::${name}`;
          const existing = nextContracts[key] || {
            targetName: name,
            crests: [],
            semenMarks: 0,
            consecutiveOrgasms: 0,
            currentPartner: '',
            pleasurePercent: 0,
            pleasureState: '平静',
            sexCount: 0,
            orgasmCount: 0,
          };
          const nextRec = { ...existing, targetName: name };
          if (Array.isArray(patch.crests) || patch.crestId || patch.crestName) {
            nextRec.crests = mergeNormalizedCrests(existing.crests, patch);
          }
          if (patch.semenMarks != null && Number.isFinite(Number(patch.semenMarks))) {
            nextRec.semenMarks = Math.max(0, Math.round(Number(patch.semenMarks)));
          } else if (patch.semenMarksDelta != null && Number.isFinite(Number(patch.semenMarksDelta))) {
            nextRec.semenMarks = Math.max(0, Number(nextRec.semenMarks || 0) + Math.round(Number(patch.semenMarksDelta)));
          }
          if (patch.consecutiveOrgasms != null && Number.isFinite(Number(patch.consecutiveOrgasms))) {
            nextRec.consecutiveOrgasms = Math.max(0, Math.round(Number(patch.consecutiveOrgasms)));
          }
          if (typeof patch.currentPartner === 'string') {
            nextRec.currentPartner = patch.currentPartner.trim();
          }
          if (patch.pleasurePercent != null && Number.isFinite(Number(patch.pleasurePercent))) {
            nextRec.pleasurePercent = Math.max(0, Math.min(100, Math.round(Number(patch.pleasurePercent))));
          }
          if (typeof patch.pleasureState === 'string' && patch.pleasureState.trim()) {
            nextRec.pleasureState = patch.pleasureState.trim();
          }
          if (patch.sexCount != null && Number.isFinite(Number(patch.sexCount))) {
            nextRec.sexCount = Math.max(0, Math.round(Number(patch.sexCount)));
          }
          if (patch.orgasmCount != null && Number.isFinite(Number(patch.orgasmCount))) {
            nextRec.orgasmCount = Math.max(0, Math.round(Number(patch.orgasmCount)));
          }
          nextContracts[key] = nextRec;
        }

        const nextHero = {
          crests: [],
          consecutiveOrgasms: 0,
          curseIrrigatedToday: false,
          sexCount: 0,
          orgasmCount: 0,
          ...(cur.heroState || {}),
        };
        if (extractedHero) {
          if (extractedHero.consecutiveOrgasms != null && Number.isFinite(Number(extractedHero.consecutiveOrgasms))) {
            nextHero.consecutiveOrgasms = Math.max(0, Math.round(Number(extractedHero.consecutiveOrgasms)));
          } else if (
            extractedHero.consecutiveOrgasmsDelta != null &&
            Number.isFinite(Number(extractedHero.consecutiveOrgasmsDelta))
          ) {
            nextHero.consecutiveOrgasms = Math.max(
              0,
              Number(nextHero.consecutiveOrgasms || 0) + Math.round(Number(extractedHero.consecutiveOrgasmsDelta))
            );
          }
          if (typeof extractedHero.curseIrrigatedToday === 'boolean') {
            nextHero.curseIrrigatedToday = extractedHero.curseIrrigatedToday;
          }
          if (extractedHero.sexCount != null && Number.isFinite(Number(extractedHero.sexCount))) {
            nextHero.sexCount = Math.max(0, Math.round(Number(extractedHero.sexCount)));
          }
          if (extractedHero.orgasmCount != null && Number.isFinite(Number(extractedHero.orgasmCount))) {
            nextHero.orgasmCount = Math.max(0, Math.round(Number(extractedHero.orgasmCount)));
          }
          if (Array.isArray(extractedHero.crests) || extractedHero.crestId || extractedHero.crestName) {
            nextHero.crests = mergeNormalizedCrests(nextHero.crests, extractedHero);
          }
        }

        const nextBloodline = Array.isArray(cur.bloodlineTargets)
          ? JSON.parse(JSON.stringify(cur.bloodlineTargets))
          : [];
        for (const item of extractedBloodline) {
          if (!item) continue;
          const bName =
            typeof item === 'string'
              ? item.trim()
              : String(item.targetName || item.name || '').trim();
          if (!bName) continue;
          const idx = nextBloodline.findIndex((x) => x.targetName === bName);
          const entry = {
            targetName: bName,
            realmOrRole: typeof item === 'object' ? String(item.realmOrRole || item.realm || '受染男修').trim() : '受染男修',
            note: typeof item === 'object' ? String(item.note || '血脉已染淫纹烙印，后裔世世臣服').trim() : '血脉已染淫纹烙印',
            updatedAt: new Date().toISOString().slice(0, 16),
          };
          if (idx >= 0) nextBloodline[idx] = entry;
          else nextBloodline.push(entry);
        }

        return {
          ...cur,
          seededVersion: cur.seededVersion || 'v1',
          lastKnownChatId: chatId,
          lastKnownFloor: floorNum,
          contracts: nextContracts,
          heroState: nextHero,
          bloodlineTargets: nextBloodline,
          floorSnapshots,
          lastUpdatedAt: Date.now(),
        };
      });
    },

    onRollbackFloor(meta, bridge) {
      const targetFloor = Number(meta?.messageId);
      if (!Number.isFinite(targetFloor)) return;
      const chatId = String(meta?.chatId || 'default');
      const isSandboxDefaultAlias = (a, b) =>
        (a === 'default' && b === 'studio-sandbox') || (a === 'studio-sandbox' && b === 'default');
      bridge.setWidgetState((prev) => {
        const cur = prev && typeof prev === 'object' ? prev : {};
        const snaps =
          cur.floorSnapshots && typeof cur.floorSnapshots === 'object'
            ? { ...cur.floorSnapshots }
            : {};

        // 扫描同一 chatId 下所有 floorNum >= targetFloor 的快照，取最早一层基线回退并清空后续快照
        const matched = [];
        for (const [k, v] of Object.entries(snaps)) {
          if (!v || typeof v !== 'object') continue;
          const entryChat = String(v.chatId || 'default');
          const entryFloor = Number(v.floorNum);
          const chatMatched = entryChat === chatId || isSandboxDefaultAlias(entryChat, chatId);
          if (chatMatched && Number.isFinite(entryFloor) && entryFloor >= targetFloor) {
            matched.push({ key: k, floorNum: entryFloor, prevState: v.prevState });
          }
        }
        if (matched.length === 0) return cur;

        matched.sort((a, b) => a.floorNum - b.floorNum);
        const baseline = matched[0].prevState || {};
        for (const m of matched) {
          delete snaps[m.key];
        }

        return {
          ...cur,
          contracts: JSON.parse(JSON.stringify(baseline.contracts || {})),
          heroState: {
            crests: [],
            consecutiveOrgasms: 0,
            curseIrrigatedToday: false,
            sexCount: 0,
            orgasmCount: 0,
            ...JSON.parse(JSON.stringify(baseline.heroState || {})),
          },
          bloodlineTargets: JSON.parse(JSON.stringify(baseline.bloodlineTargets || [])),
          floorSnapshots: snaps,
          lastRollbackFloor: targetFloor,
        };
      });
    },
  },

  mount(rootEl, bridge, ctx) {
    let liveCtx = ctx && typeof ctx === 'object' ? ctx : {};

    const getSide = () => String(liveCtx?.side || bridge?.side || 'char');
    const getTargetCharName = () =>
      String(liveCtx?.charName || liveCtx?.targetCharName || bridge?.targetCharName || '').trim();
    const getIsMobile = () => Boolean(liveCtx?.isMobileMode ?? bridge?.isMobile);
    const getDebugForceUnlock = () => Boolean(liveCtx?.debugForceUnlock);

    // ===== 1. 32 常规淫纹 + 第 33 枚专属「淫纹诅咒」完整图鉴与精绘内联 SVG =====
    const BODY_PARTS = ['小腹丹田', '后腰命门', '锁骨心口', '大腿内侧'];
    const CATEGORIES = ['全部', '心神支配', '情欲改造', '外显诱引', '精元异变', '天命诅咒'];

    const CREST_CATALOG = [
      {
        id: 'nuli',
        name: '奴隶',
        category: '心神支配',
        desc: '违抗命令时会感到痛苦与难受。',
        paramType: null,
        svg: '<path d="M40 54 C30 42 14 34 8 18 C16 20 26 24 40 32 C54 24 64 20 72 18 C66 34 50 42 40 54 Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M22 24 C28 16 36 18 40 26 C44 18 52 16 58 24 M40 32 L40 50 M16 14 L24 20 M64 14 L56 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      },
      {
        id: 'xinzhi_ronghua',
        name: '心智融化',
        category: '心神支配',
        desc: '每次高潮都会失去一段记忆。每次高潮都会带来更加强烈的欲望。',
        paramType: null,
        svg: '<path d="M40 54 C22 40 12 28 18 16 C24 8 34 12 40 22 C46 12 56 8 62 16 C68 28 58 40 40 54 Z" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M40 42 C31 35 28 27 32 22 C35 18 39 21 40 26 C41 21 45 18 48 22 C52 27 49 35 40 42 Z" fill="currentColor" opacity="0.72"/>',
      },
      {
        id: 'rongqi',
        name: '容器',
        category: '精元异变',
        desc: '时常感到疲倦与虚弱，除非体内有新鲜的精液。',
        paramType: null,
        svg: '<path d="M40 10 C32 18 30 28 40 38 C50 28 48 18 40 10 Z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M26 32 C16 38 18 52 30 50 M54 32 C64 38 62 52 50 50 M32 42 C36 48 44 48 48 42" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="40" cy="24" r="3.5" fill="currentColor"/>',
      },
      {
        id: 'siwei_xinxi',
        name: '思维信息',
        category: '外显诱引',
        desc: '下流的想法会显示在皮肤上，使其成为行走的性爱广告牌。',
        paramType: null,
        svg: '<path d="M12 22 C22 14 34 20 40 28 C46 20 58 14 68 22 C60 36 48 42 40 48 C32 42 20 36 12 22 Z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M26 28 Q40 18 54 28 Q40 38 26 28 Z" fill="currentColor" opacity="0.55"/><circle cx="40" cy="28" r="3" fill="#fff"/>',
      },
      {
        id: 'xiyin',
        name: '吸引',
        category: '外显诱引',
        desc: '当附近有男性时，如果距离对方超过1米就会感到难受。',
        paramType: null,
        svg: '<path d="M10 18 C22 12 32 16 40 26 C48 16 58 12 70 18 C64 30 52 34 40 52 C28 34 16 30 10 18 Z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M28 24 C34 20 46 20 52 24 M34 34 L40 44 L46 34" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      },
      {
        id: 'qingyu',
        name: '情欲',
        category: '情欲改造',
        desc: '欲望高涨到完全无法自已。毕生都将在不断自慰，或是乞求男性与其交合之中渡过。',
        paramType: null,
        svg: '<path d="M40 48 C28 38 24 26 30 20 C35 16 39 20 40 25 C41 20 45 16 50 20 C56 26 52 38 40 48 Z" fill="none" stroke="currentColor" stroke-width="2.8"/><path d="M24 24 L8 18 L18 28 L10 34 L24 32 M56 24 L72 18 L62 28 L70 34 L56 32" fill="currentColor" opacity="0.82"/>',
      },
      {
        id: 'zigong_gaochao',
        name: '子宫高潮',
        category: '精元异变',
        desc: '只有精液穿过子宫口时才能高潮，子宫里没有精液就会不断发情。',
        paramType: null,
        svg: '<path d="M40 50 C28 40 24 28 28 20 C34 16 46 16 52 20 C56 28 52 40 40 50 Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M26 22 C16 14 10 22 16 30 M54 22 C64 14 70 22 64 30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="40" cy="31" r="6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="40" cy="31" r="2.5" fill="currentColor"/>',
      },
      {
        id: 'feiluomeng',
        name: '费洛蒙',
        category: '外显诱引',
        desc: '附近30米内的任何男性都将被吸引并对其产生性趣。距离越近效果越强。',
        paramType: null,
        svg: '<path d="M40 52 C26 42 20 26 24 14 C32 14 38 20 40 26 C42 20 48 14 56 14 C60 26 54 42 40 52 Z" fill="currentColor" opacity="0.48" stroke="currentColor" stroke-width="2"/><path d="M20 20 C12 12 8 18 14 26 M60 20 C68 12 72 18 66 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      },
      {
        id: 'zibei',
        name: '自卑',
        category: '心神支配',
        desc: '当与男性交合时会贬低自身，甚至对对方产生崇拜之情。',
        paramType: null,
        svg: '<path d="M40 16 L40 56 M22 22 C28 14 36 22 40 30 C44 22 52 14 58 22 M28 32 L52 32 M32 42 L48 42" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="18" cy="20" r="3" fill="currentColor"/><circle cx="62" cy="20" r="3" fill="currentColor"/>',
      },
      {
        id: 'shuju_tongji',
        name: '数据统计',
        category: '外显诱引',
        desc: '做爱与高潮的次数将显示在身体上。',
        paramType: 'bodyCounters',
        svg: '<path d="M40 52 L28 24 C32 14 48 14 52 24 Z" fill="currentColor" opacity="0.45" stroke="currentColor" stroke-width="2.2"/><path d="M26 26 C18 24 14 28 16 32 C18 36 24 34 28 30 M54 26 C62 24 66 28 64 32 C62 36 56 34 52 30" fill="none" stroke="currentColor" stroke-width="2"/>',
      },
      {
        id: 'beinue',
        name: '被虐',
        category: '情欲改造',
        desc: '被男性虐待时会感到兴奋，并不可救药地爱上对方。并不会减少或转化痛苦。',
        paramType: null,
        svg: '<path d="M40 10 L46 28 L64 20 L50 38 L58 50 L40 44 L22 50 L30 38 L16 20 L34 28 Z" fill="currentColor" opacity="0.45" stroke="currentColor" stroke-width="2"/><circle cx="40" cy="34" r="5" fill="currentColor"/>',
      },
      {
        id: 'jiaoyan',
        name: '娇艳',
        category: '情欲改造',
        desc: '身体会随着欲望的增加而变化，使胸部、臀部和嘴唇变得愈加丰满。',
        paramType: null,
        svg: '<path d="M40 52 C28 42 18 36 12 20 C22 14 34 20 40 30 C46 20 58 14 68 20 C62 36 52 42 40 52 Z" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M26 36 C32 42 48 42 54 36 M32 22 C36 28 44 28 48 22" fill="none" stroke="currentColor" stroke-width="1.8"/>',
      },
      {
        id: 'shouku',
        name: '受苦',
        category: '情欲改造',
        desc: '痛苦变为快感，温柔和友善变为恶心。强暴变为情欲，爱情则变为麻木。',
        paramType: null,
        svg: '<path d="M10 18 C22 24 32 26 40 20 C48 26 58 24 70 18 M16 28 C28 38 34 44 40 54 C46 44 52 38 64 28 M24 14 L32 34 M56 14 L48 34" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
      },
      {
        id: 'faguang',
        name: '发光',
        category: '外显诱引',
        desc: '淫纹会发光。可穿透20cm厚的布料，或3cm厚的物体，使淫纹无法隐藏。',
        paramType: null,
        svg: '<path d="M40 12 L46 28 L72 24 L52 36 L62 48 L40 40 L18 48 L28 36 L8 24 L34 28 Z" fill="currentColor" opacity="0.55" stroke="currentColor" stroke-width="2"/><circle cx="40" cy="30" r="4" fill="#fff"/>',
      },
      {
        id: 'qiliang',
        name: '凄凉',
        category: '心神支配',
        desc: '失落、害怕与恐惧会产生最强烈的情欲。',
        paramType: null,
        svg: '<path d="M40 54 C30 42 14 36 14 22 C14 14 24 12 32 18 C36 21 39 26 40 30 C41 26 44 21 48 18 C56 12 66 14 66 22 C66 36 50 42 40 54 Z" fill="currentColor" opacity="0.65" stroke="currentColor" stroke-width="2.4"/><circle cx="26" cy="24" r="4" fill="#15121a"/><circle cx="54" cy="24" r="4" fill="#15121a"/>',
      },
      {
        id: 'gaixie',
        name: '改写',
        category: '心神支配',
        desc: '可命令其改写自身的性格与思维等方面，睡过一觉之后就会产生变化。暂时性效果。',
        paramType: 'singleCommand',
        svg: '<path d="M10 18 L30 24 L40 16 L50 24 L70 18 L54 34 L40 52 L26 34 Z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M28 28 L40 38 L52 28" fill="none" stroke="currentColor" stroke-width="2.2"/>',
      },
      {
        id: 'chufa',
        name: '触发',
        category: '心神支配',
        desc: '刻上淫纹时，可使其对两个不同的短句产生反应。每当听到第一个短句时都会略微变得更加好色。听到第二个短句时则会略微变得更加服从。',
        paramType: 'triggerPhrases',
        svg: '<path d="M8 20 C22 14 32 18 40 30 C48 18 58 14 72 20 C58 32 48 36 40 52 C32 36 22 32 8 20 Z" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M24 26 L40 38 L56 26" fill="none" stroke="currentColor" stroke-width="1.8"/>',
      },
      {
        id: 'jiefang',
        name: '解放',
        category: '外显诱引',
        desc: '无法在公众场合完全遮蔽自己的身体，只能穿着不会妨碍交合的衣物。款式可任意变化，通常包含使自己无法抗拒被侵犯的自我绑缚。',
        paramType: null,
        svg: '<path d="M40 12 L40 56 M24 22 C16 28 18 40 30 36 C36 34 38 28 40 24 C42 28 44 34 50 36 C62 40 64 28 56 22" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><path d="M30 46 L40 56 L50 46" fill="none" stroke="currentColor" stroke-width="2"/>',
      },
      {
        id: 'renwu',
        name: '任务',
        category: '心神支配',
        desc: '必须在24小时内完成指定的任务，完成之前无法回家或睡觉。如果未指定任务，则需要被陌生人爱抚五分钟。每周最多可指定五个任务。',
        paramType: 'timedTask',
        svg: '<path d="M20 22 C28 38 34 46 40 54 C46 46 52 38 60 22 M28 16 C34 26 46 26 52 16 M34 32 L40 42 L46 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
      },
      {
        id: 'huimie',
        name: '毁灭',
        category: '精元异变',
        desc: '如果在怀孕时被中出，胚胎将死亡并在10天内液化。在此期间产生的高潮强烈程度与持续时间都是以往的三倍。可能会对此上瘾。',
        paramType: null,
        svg: '<path d="M16 18 C28 12 36 18 40 28 C44 18 52 12 64 18 C58 32 48 38 40 54 C32 38 22 32 16 18 Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M32 28 L48 28 M40 20 L40 46" stroke="currentColor" stroke-width="2"/>',
      },
      {
        id: 'ningshi',
        name: '凝视',
        category: '外显诱引',
        desc: '每当被好色的目光盯着时，都会产生一种体内的震动棒被打开的感觉。第一次持续1分钟，随后当天每次触发都增加10秒。',
        paramType: null,
        svg: '<path d="M40 50 C26 38 22 24 30 18 C35 15 39 19 40 24 C41 19 45 15 50 18 C58 24 54 38 40 50 Z" fill="none" stroke="currentColor" stroke-width="2.4"/><ellipse cx="40" cy="31" rx="8" ry="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="40" cy="31" r="2.6" fill="currentColor"/>',
      },
      {
        id: 'hunsuo',
        name: '魂锁',
        category: '心神支配',
        desc: '无论是否合意，只要被男性亲吻就会无法入眠，直到被对方中出或被要求离开为止。效果也会在三个晚上后消失。',
        paramType: null,
        svg: '<path d="M40 50 C26 42 14 34 16 18 C26 14 34 22 40 30 C46 22 54 14 64 18 C66 34 54 42 40 50 Z" fill="currentColor" opacity="0.45" stroke="currentColor" stroke-width="2.2"/><path d="M22 28 L34 32 M58 28 L46 32 M26 38 L36 38 M54 38 L44 38" stroke="currentColor" stroke-width="1.8"/>',
      },
      {
        id: 'shendu_zhuanzhu',
        name: '深度专注',
        category: '情欲改造',
        desc: '可以细致地感受到性器内发生的一切，从阴唇开始到卵巢为止。脑海中可以显现出精液射入时的景象。受精会带来足以引起精神崩溃的高潮。',
        paramType: null,
        svg: '<path d="M40 16 L40 54 M20 22 C28 14 36 18 40 28 C44 18 52 14 60 22" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="20" cy="24" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="60" cy="24" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M32 36 C36 44 44 44 48 36" fill="none" stroke="currentColor" stroke-width="2"/>',
      },
      {
        id: 'yinghe',
        name: '迎合',
        category: '心神支配',
        desc: '可感觉到10米内的男性对自身的意淫，并产生让对方的幻想变为现实的冲动。',
        paramType: null,
        svg: '<path d="M12 24 C24 16 32 22 40 30 C48 22 56 16 68 24 C56 32 48 36 40 46 C32 36 24 32 12 24 Z" fill="currentColor" opacity="0.52" stroke="currentColor" stroke-width="2"/><circle cx="40" cy="30" r="4" fill="#fff"/>',
      },
      {
        id: 'mingan',
        name: '敏感',
        category: '情欲改造',
        desc: '原本性感带的敏感度增加三倍，且胸口往下直到大腿的部分都变得和原性感带一样敏感。',
        paramType: null,
        svg: '<path d="M40 56 C30 40 22 30 24 18 C26 11 36 11 40 20 C44 11 54 11 56 18 C58 30 50 40 40 56 Z" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M40 42 C34 34 32 26 35 22 C37 19 39 21 40 25 C41 21 43 19 45 22 C48 26 46 34 40 42 Z" fill="currentColor" opacity="0.65"/>',
      },
      {
        id: 'jiqu',
        name: '汲取',
        category: '精元异变',
        desc: '如果男性在触摸自身的同时高潮，会使对方整天感到精力充沛，并使自身精神萎靡不振。效果可累加。',
        paramType: null,
        svg: '<path d="M18 16 C28 14 36 20 40 28 C44 20 52 14 62 16 C64 26 52 34 48 44 C46 52 34 52 32 44 C28 34 16 26 18 16 Z" fill="currentColor" opacity="0.6" stroke="currentColor" stroke-width="2.2"/><circle cx="40" cy="34" r="5" fill="#15121a"/>',
      },
      {
        id: 'jingyin',
        name: '精瘾',
        category: '精元异变',
        desc: '下次尝到精液时会对之上瘾。24小时未摄入精液会出现严重戒断反应。精液也可通过阴部和肛门摄入。',
        paramType: null,
        svg: '<path d="M40 52 C24 38 18 24 26 16 C32 11 38 16 40 22 C42 16 48 11 54 16 C62 24 56 38 40 52 Z" fill="none" stroke="currentColor" stroke-width="2.8"/><path d="M40 26 C36 32 36 38 40 42 C44 38 44 32 40 26 Z" fill="currentColor"/>',
      },
      {
        id: 'shouhua',
        name: '兽化',
        category: '情欲改造',
        desc: '性奋时会发出与自身最相似的动物般的叫声。在与男性亲热时则会发出他认为最贴切的动物叫声。',
        paramType: null,
        svg: '<path d="M14 20 C22 12 34 18 40 28 C46 18 58 12 66 20 C62 34 50 40 40 50 C30 40 18 34 14 20 Z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M26 24 L32 16 L36 26 M54 24 L48 16 L44 26 M34 38 L40 44 L46 38" fill="none" stroke="currentColor" stroke-width="2"/>',
      },
      {
        id: 'mangcong',
        name: '盲从',
        category: '心神支配',
        desc: '会相信男性说的任何话。信念受此影响而改变得越大，就会变得越温顺。变化的过程很慢，但效果永久。',
        paramType: null,
        svg: '<path d="M12 24 C22 18 34 22 40 34 C46 22 58 18 68 24 M26 30 C32 42 48 42 54 30 M40 34 L40 54" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><circle cx="24" cy="24" r="2.5" fill="currentColor"/><circle cx="56" cy="24" r="2.5" fill="currentColor"/>',
      },
      {
        id: 'shengzhi_gaochao',
        name: '生殖高潮',
        category: '精元异变',
        desc: '被中出时会变为拟似怀孕的状态，并在两小时后会产下胚胎大小的蛋。出产时会获得与痛楚同等程度的高潮。蛋被打破会使自身在一小时内变温顺。',
        paramType: null,
        svg: '<path d="M14 20 C24 12 34 18 40 28 C46 18 56 12 66 20 C58 34 48 42 40 52 C32 42 22 34 14 20 Z" fill="none" stroke="currentColor" stroke-width="2.2"/><ellipse cx="40" cy="34" rx="6" ry="9" fill="currentColor" opacity="0.6"/>',
      },
      {
        id: 'miru',
        name: '泌乳',
        category: '情欲改造',
        desc: '胸部变大并开始分泌乳汁。被榨得越多快感越强烈。可能会对此上瘾。',
        paramType: null,
        svg: '<path d="M16 26 C18 16 32 16 40 28 C48 16 62 16 64 26 C62 38 48 42 40 50 C32 42 18 38 16 26 Z" fill="currentColor" opacity="0.55" stroke="currentColor" stroke-width="2.2"/><circle cx="28" cy="28" r="3" fill="#fff"/><circle cx="52" cy="28" r="3" fill="#fff"/>',
      },
      {
        id: 'mingling',
        name: '命令',
        category: '心神支配',
        desc: '被下命令时必须服从。只能同时下1个命令。未指定时命令持续1小时。',
        paramType: 'singleCommand',
        svg: '<path d="M40 12 L40 54 M20 20 C28 14 36 20 40 28 C44 20 52 14 60 20 M24 36 C32 46 48 46 56 36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="40" cy="28" r="4" fill="currentColor"/>',
      },
      {
        id: 'yinwen_zuzhou',
        name: '淫纹诅咒',
        category: '天命诅咒',
        exclusiveCurse: true,
        desc: '小腹上刻有无法消除的淫纹，每当情欲高涨时便会发光发热。需每日接受阳精灌溉，否则淫纹会带来钻心蚀骨的瘙痒，让人当众出丑。',
        paramType: null,
        svg: '<path d="M12 16 C24 10 34 18 40 28 C46 18 56 10 68 16 C64 34 50 44 40 56 C30 44 16 34 12 16 Z" fill="currentColor" opacity="0.58" stroke="currentColor" stroke-width="2.4"/><path d="M28 24 L52 40 M52 24 L28 40" stroke="#fff0f2" stroke-width="2" stroke-linecap="round"/>',
      },
    ];

    const CREST_BY_ID = new Map(CREST_CATALOG.map((c) => [c.id, c]));
    const CREST_BY_NAME = new Map(CREST_CATALOG.map((c) => [c.name, c]));

    const esc = (str) =>
      String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const unwrap = (v) =>
      Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;

    const isSuppressedFortune = (item) => {
      if (!item || typeof item !== 'object') return false;
      const sup = String(unwrap(item?.压制状态) || '').trim();
      if (sup && sup !== '正常' && /压制|封印|受损|禁锢|失效|禁用/.test(sup)) return true;
      const use = String(unwrap(item?.使用状态) || unwrap(item?.状态) || '').trim();
      if (use && /未激活|已耗尽|失效|封印|禁用/.test(use)) return true;
      return false;
    };

    const isRealSillyTavernHost = () => {
      try {
        return Boolean(
          (typeof globalThis !== 'undefined' && globalThis?.SillyTavern?.getContext) ||
            (typeof globalThis !== 'undefined' && globalThis?.parent?.SillyTavern?.getContext)
        );
      } catch (err) {
        console.warn('[feiyin-lingqi] host detection fallback:', err);
        return false;
      }
    };

    const isFemaleEntity = (rawGender, rawObj, isDaoLv = false) => {
      const g = String(unwrap(rawGender) || unwrap(rawObj?.性别) || '').trim();
      if (g) {
        if (g.includes('女') || g.includes('雌') || g.includes('坤')) return true;
        if (g.includes('男') || g.includes('雄') || g.includes('乾')) return false;
      }
      const desc = `${String(unwrap(rawObj?.状态) || '')} ${String(unwrap(rawObj?.外观) || '')} ${String(unwrap(rawObj?.描述) || '')}`;
      if (/性转女|女体|化女/.test(desc)) return true;
      if (isDaoLv && (!g || g === '未知')) return true;
      return false;
    };

    const getActiveFortunesMap = (stat) => {
      const qy = unwrap(stat?.主角?.气运) || {};
      const activeSet = new Set();
      if (qy && typeof qy === 'object') {
        for (const [k, v] of Object.entries(qy)) {
          if (!k || k.startsWith('$')) continue;
          const entry = unwrap(v);
          if (!isSuppressedFortune(entry)) {
            activeSet.add(k.replace(/^真[·・.\-\s]*/, '').trim());
          }
        }
      }
      return {
        has: (name) => activeSet.has(name),
        hasKeyin: activeSet.has('淫纹刻印'),
        hasPainter: activeSet.has('淫纹画家'),
        hasForcedGarment: activeSet.has('强制着装'),
        hasCurse: activeSet.has('淫纹诅咒'),
        hasResonance: activeSet.has('淫纹共鸣'),
        hasBloodline: activeSet.has('血脉污染'),
        hasSemenMark: activeSet.has('精液印记'),
        hasLoveJuice: activeSet.has('爱液作画'),
      };
    };

    const getOutputMode = () => {
      try {
        const m = typeof bridge?.getOutputMode === 'function' ? bridge.getOutputMode() : 'main-chat';
        return m === 'extra-api' ? 'extra-api' : 'main-chat';
      } catch (err) {
        console.warn('[feiyin-lingqi] getOutputMode fallback:', err);
        return 'main-chat';
      }
    };

    const renderSigilSvg = (crest, colorHex = '#e35d7f') => {
      const c = crest || CREST_BY_ID.get('qingyu');
      return `<svg class="dyw-fylq-sigil-svg" viewBox="0 0 80 64" width="56" height="46" aria-hidden="true" style="color:${colorHex};">${c.svg}</svg>`;
    };

    // 仅工坊沙盒初始化预览态；酒馆实机环境强制返回纯净空态，严禁预置假淫纹
    const normalizeHeroState = (hs) =>
      hs && typeof hs === 'object'
        ? {
            crests: Array.isArray(hs.crests) ? hs.crests : [],
            consecutiveOrgasms: Number(hs.consecutiveOrgasms || 0),
            curseIrrigatedToday: Boolean(hs.curseIrrigatedToday),
            sexCount: Number(hs.sexCount || 0),
            orgasmCount: Number(hs.orgasmCount || 0),
          }
        : {
            crests: [],
            consecutiveOrgasms: 0,
            curseIrrigatedToday: false,
            sexCount: 0,
            orgasmCount: 0,
          };

    const ensureWidgetState = (stat) => {
      const raw = bridge.getWidgetState() || {};
      if (isRealSillyTavernHost()) {
        return {
          contracts: raw.contracts && typeof raw.contracts === 'object' ? raw.contracts : {},
          heroState: normalizeHeroState(raw.heroState),
          bloodlineTargets: Array.isArray(raw.bloodlineTargets) ? raw.bloodlineTargets : [],
          floorSnapshots: raw.floorSnapshots && typeof raw.floorSnapshots === 'object' ? raw.floorSnapshots : {},
          lastKnownChatId: raw.lastKnownChatId,
          lastKnownFloor: raw.lastKnownFloor,
        };
      }

      if (raw.seededVersion === 'v1' || raw.contracts) {
        return {
          contracts: raw.contracts && typeof raw.contracts === 'object' ? raw.contracts : {},
          heroState: normalizeHeroState(raw.heroState),
          bloodlineTargets: Array.isArray(raw.bloodlineTargets) ? raw.bloodlineTargets : [],
          floorSnapshots: raw.floorSnapshots && typeof raw.floorSnapshots === 'object' ? raw.floorSnapshots : {},
          lastKnownChatId: raw.lastKnownChatId,
          lastKnownFloor: raw.lastKnownFloor,
        };
      }

      const daoLv = unwrap(stat?.道侣) || {};
      const isWorkshopPreset = Boolean(daoLv && daoLv['瑶汐'] && daoLv['白薇']);
      if (!isWorkshopPreset) {
        return {
          contracts: {},
          heroState: normalizeHeroState(null),
          bloodlineTargets: [],
          floorSnapshots: {},
        };
      }

      const seeded = {
        seededVersion: 'v1',
        contracts: {
          'char::瑶汐': {
            targetName: '瑶汐',
            crests: [
              {
                slotId: 'seed_yaoxi_1',
                crestId: 'qingyu',
                crestName: '情欲',
                bodyPart: '小腹丹田',
                sourceFortune: '淫纹刻印',
                customParams: {},
                engravedAt: '工坊预置示例',
              },
            ],
            semenMarks: 6,
            consecutiveOrgasms: 1,
            currentPartner: '青云宗外门执事',
            pleasurePercent: 74,
            pleasureState: '绯纹微烫 · 春潮渐涌',
            sexCount: 12,
            orgasmCount: 19,
          },
        },
        heroState: {
          crests: [],
          consecutiveOrgasms: 2,
          curseIrrigatedToday: false,
          sexCount: 0,
          orgasmCount: 0,
        },
        bloodlineTargets: [
          {
            targetName: '赵无极',
            realmOrRole: '金丹后期 · 丹霞阁长老',
            note: '血脉已染灵纹印记，其后裔皆带世袭烙印',
            updatedAt: '工坊预置示例',
          },
        ],
        floorSnapshots: {},
      };
      bridge.setWidgetState(seeded);
      return seeded;
    };

    const resolveTargetEntry = (stat, targetName) => {
      const clean = String(targetName || '').trim();
      if (!clean) return null;
      const daoLv = unwrap(stat?.道侣);
      if (daoLv && typeof daoLv === 'object' && daoLv[clean]) {
        const obj = unwrap(daoLv[clean]);
        return {
          name: clean,
          bucket: '道侣',
          data: obj,
          isFemale: isFemaleEntity(obj?.性别, obj, true),
          bond: Number(unwrap(obj?.亲密) ?? 0),
          bondLabel: '亲密',
          daoHeart: Number(unwrap(obj?.道心) ?? 50),
          realm: String(unwrap(obj?.境界) || '未知境界'),
          status: String(unwrap(obj?.状态) || '正常'),
        };
      }
      const npcs = unwrap(stat?.人物);
      if (npcs && typeof npcs === 'object' && npcs[clean]) {
        const obj = unwrap(npcs[clean]);
        return {
          name: clean,
          bucket: '人物',
          data: obj,
          isFemale: isFemaleEntity(obj?.性别, obj, false),
          bond: Number(unwrap(obj?.好感) ?? 0),
          bondLabel: '好感',
          daoHeart: Number(unwrap(obj?.道心) ?? 50),
          realm: String(unwrap(obj?.境界) || '未知境界'),
          status: String(unwrap(obj?.关系阶段) || unwrap(obj?.状态) || '正常'),
        };
      }
      return null;
    };

    const evaluateRegularEligibility = (target) => {
      if (!target) {
        return { ok: false, reason: '未检测到在场目标数据' };
      }
      if (Number.isFinite(target.bond) && target.bond >= 60) {
        return { ok: true, reason: `${target.bondLabel}达标（${target.bond} ≥ 60）` };
      }
      if (Number.isFinite(target.daoHeart) && target.daoHeart <= 35) {
        return { ok: true, reason: `道心失守（${target.daoHeart} ≤ 35）` };
      }
      const statusBlob = `${target.status} ${String(unwrap(target.data?.描述) || '')} ${String(unwrap(target.data?.心声) || '')}`;
      if (/(双修|动情|调教|臣服|战败|俘虏|禁锢|束缚|催眠|发情|沉沦|屈服)/.test(statusBlob)) {
        return { ok: true, reason: '目标处于双修/调教/战败臣服态' };
      }
      return {
        ok: false,
        reason: `尚未达标（需${target.bondLabel} ≥ 60、道心 ≤ 35，或处于双修/调教/战败俘虏态；当前${target.bondLabel} ${target.bond} · 道心 ${target.daoHeart}）`,
      };
    };

    const collectResonanceNodes = (stat, state) => {
      const heroName = String(unwrap(stat?.主角?.姓名) || '').trim();
      const contracts = state.contracts || {};
      const nodeMap = new Map();

      // 1. 本插件已刻纹女修
      for (const [k, rec] of Object.entries(contracts)) {
        if (!rec || !Array.isArray(rec.crests) || rec.crests.length === 0) continue;
        const name = String(rec.targetName || k.replace(/^char::/, '')).trim();
        if (!name || name === heroName) continue;
        const target = resolveTargetEntry(stat, name);
        if (target && !target.isFemale) continue;
        nodeMap.set(name, {
          targetName: name,
          realm: target?.realm || '未知境界',
          crestNames: rec.crests.map((s) => s.crestName),
          currentPartner: String(rec.currentPartner || '').trim(),
          pleasurePercent: Math.max(0, Math.min(100, Number(rec.pleasurePercent || 0))),
          pleasureState: String(rec.pleasureState || '平静温养'),
          isWild: false,
        });
      }

      // 2. 自动扫描 stat_data 中带有淫纹/淫纹诅咒/契纹特征的野生持纹女修
      for (const bucketKey of ['道侣', '人物']) {
        const bucket = unwrap(stat?.[bucketKey]);
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [name, rawVal] of Object.entries(bucket)) {
          if (!name || name.startsWith('$') || name === heroName || nodeMap.has(name)) continue;
          const entry = unwrap(rawVal);
          if (!entry || typeof entry !== 'object') continue;
          if (!isFemaleEntity(entry?.性别, entry, bucketKey === '道侣')) continue;
          const probeText = [
            unwrap(entry.印记),
            unwrap(entry.状态),
            unwrap(entry.外观),
            unwrap(entry.描述),
            unwrap(entry.气运),
            unwrap(entry.心声),
          ]
            .map((x) => (typeof x === 'string' ? x : JSON.stringify(x || '')))
            .join(' ');
          if (/(淫纹|淫纹诅咒|契纹|绯印|子宫纹)/.test(probeText)) {
            const existing = contracts[`char::${name}`] || {};
            const wildLabel = /淫纹诅咒/.test(probeText) ? '淫纹诅咒（野生）' : '野生淫纹';
            nodeMap.set(name, {
              targetName: name,
              realm: String(unwrap(entry.境界) || '未知境界'),
              crestNames: [wildLabel],
              currentPartner: String(existing.currentPartner || '').trim(),
              pleasurePercent: Math.max(0, Math.min(100, Number(existing.pleasurePercent || 35))),
              pleasureState: String(existing.pleasureState || '感应到野生灵纹同频微震'),
              isWild: true,
            });
          }
        }
      }

      return Array.from(nodeMap.values());
    };

    const resolveLiveChatAndFloor = (curState) => {
      try {
        const stHost =
          typeof globalThis !== 'undefined' && globalThis?.SillyTavern?.getContext
            ? globalThis.SillyTavern
            : typeof globalThis !== 'undefined' && globalThis?.parent?.SillyTavern?.getContext
              ? globalThis.parent.SillyTavern
              : null;
        if (stHost && typeof stHost.getContext === 'function') {
          const stCtx = stHost.getContext();
          if (stCtx && typeof stCtx === 'object') {
            const chatId = String(stCtx.chatId || stCtx.characterId || curState?.lastKnownChatId || 'default');
            const floorNum =
              Array.isArray(stCtx.chat) && stCtx.chat.length > 0
                ? stCtx.chat.length - 1
                : Number.isFinite(Number(curState?.lastKnownFloor))
                  ? Number(curState.lastKnownFloor)
                  : 0;
            return { chatId, floorNum };
          }
        }
      } catch (err) {
        console.warn('[feiyin-lingqi] resolveLiveChatAndFloor fallback:', err);
      }
      const fallbackChat = String(liveCtx?.chatId || curState?.lastKnownChatId || 'default');
      const fallbackFloor = Number.isFinite(Number(liveCtx?.floorId))
        ? Number(liveCtx.floorId)
        : Number.isFinite(Number(curState?.lastKnownFloor))
          ? Number(curState.lastKnownFloor)
          : 12;
      return { chatId: fallbackChat, floorNum: fallbackFloor };
    };

    const saveWithRollbackSnapshot = (mutator) => {
      bridge.setWidgetState((prev) => {
        const cur = prev && typeof prev === 'object' ? prev : {};
        const { chatId, floorNum } = resolveLiveChatAndFloor(cur);
        const snaps =
          cur.floorSnapshots && typeof cur.floorSnapshots === 'object'
            ? { ...cur.floorSnapshots }
            : {};
        const snapKey = `${chatId}::${floorNum}`;
        const hasExistingSnap = Boolean(snaps[snapKey]);
        const preSnapshot = {
          chatId,
          floorNum,
          prevState: {
            contracts: JSON.parse(JSON.stringify(cur.contracts || {})),
            heroState: JSON.parse(JSON.stringify(cur.heroState || {})),
            bloodlineTargets: JSON.parse(JSON.stringify(cur.bloodlineTargets || [])),
          },
        };
        const draft = {
          ...cur,
          seededVersion: 'v1',
          lastKnownChatId: chatId,
          lastKnownFloor: floorNum,
          contracts: JSON.parse(JSON.stringify(cur.contracts || {})),
          heroState: JSON.parse(
            JSON.stringify(
              normalizeHeroState(cur.heroState)
            )
          ),
          bloodlineTargets: JSON.parse(JSON.stringify(cur.bloodlineTargets || [])),
          floorSnapshots: snaps,
        };
        const next = mutator(draft);
        if (!next || next === cur) return cur;
        if (!hasExistingSnap) {
          next.floorSnapshots = { ...(next.floorSnapshots || snaps), [snapKey]: preSnapshot };
          const keys = Object.keys(next.floorSnapshots);
          if (keys.length > 24) {
            delete next.floorSnapshots[keys[0]];
          }
        }
        return next;
      });
    };

    const dispatchAction = async (record, forceImmediate = false) => {
      const mode = getOutputMode();
      const immediate = forceImmediate || mode === 'extra-api';
      const res = await bridge.enqueueAction(record, { immediate });
      if (!immediate) {
        bridge.notify('info', `已挂入下轮主对话：${record.summary || record.text}`);
      } else {
        bridge.notify('success', `已触发即时推演：${record.summary || record.text}`);
      }
      render();
      return res;
    };

    // ===== 2. 图鉴子模态框（同时兼容 render / mount 回调与多槽位精准选槽替换） =====
    const openCrestCodexModal = (opts) => {
      const {
        mode, // 'engrave' | 'forced_garment' | 'semen_stack' | 'semen_replace' | 'love_stack' | 'love_replace'
        targetScope, // 'char' | 'user'
        targetName,
        slotIndex = 0,
        sourceFortune,
        costLabel = '',
      } = opts;

      const modalTitleMap = {
        engrave:
          targetScope === 'user'
            ? `挑选并永久自铭淫纹 · ${targetName}`
            : `挑选并烙印淫纹 · ${targetName}`,
        forced_garment: `强制着装破限绘纹 · ${targetName}`,
        semen_stack: `消耗10枚精液印记 · 叠加新纹（${targetName}）`,
        semen_replace: `消耗10枚精液印记 · 替换淫纹（${targetName}）`,
        love_stack: `耗3连潮爱液 · 叠加新纹（${targetName}）`,
        love_replace: `耗3连潮爱液 · 替换淫纹（${targetName}）`,
      };

      const isReplaceMode =
        mode === 'forced_garment' || mode === 'semen_replace' || mode === 'love_replace';
      const curState = ensureWidgetState(bridge.getStatData() || {});
      const existingCrests =
        targetScope === 'user'
          ? Array.isArray(curState.heroState?.crests)
            ? curState.heroState.crests
            : []
          : Array.isArray(curState.contracts?.[`char::${targetName}`]?.crests)
            ? curState.contracts[`char::${targetName}`].crests
            : [];

      const isMobileModal = getIsMobile();
      let activeCategory = '全部';
      let searchKeyword = '';
      let selectedSlotIndex = Math.max(
        0,
        Math.min(Number(slotIndex) || 0, Math.max(0, existingCrests.length - 1))
      );
      let selectedCrestId = 'qingyu';
      let selectedBodyPart =
        (isReplaceMode && existingCrests[selectedSlotIndex]?.bodyPart) || BODY_PARTS[0];
      let paramPhrase1 = '';
      let paramPhrase2 = '';
      let paramTask = '';
      let paramCommand = '';
      let isImeComposing = false;

      const renderModalBody = (modalBodyEl, modalApi) => {
        const closeModal = () => {
          if (typeof modalApi?.close === 'function') {
            modalApi.close();
          } else {
            bridge.closeSubModal?.();
          }
        };

        const maskEl = modalBodyEl.closest('.nyp-widget-submodal-mask');
        if (maskEl) {
          maskEl.setAttribute('data-fylq-mode', isMobileModal ? 'mobile' : 'desktop');
        }

        const docRef = modalBodyEl.ownerDocument || document;
        const wrap = docRef.createElement('div');
        wrap.className = `dyw-fylq-modal ${isMobileModal ? 'is-mobile-mode' : 'is-desktop-mode'}`;
        modalBodyEl.appendChild(wrap);

        // SillyTavern 输入隔离：composedPath + stopPropagation + IME 保护
        const guardKeys = (ev) => {
          const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
          const inInput = path.some(
            (n) =>
              n &&
              n.tagName &&
              (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT')
          );
          if (inInput) {
            if (ev.isComposing || ev.keyCode === 229 || isImeComposing) {
              ev.stopPropagation();
              return;
            }
            if (ev.key !== 'Escape') {
              ev.stopPropagation();
            }
          }
        };
        wrap.addEventListener('keydown', guardKeys);
        wrap.addEventListener('keyup', guardKeys);
        wrap.addEventListener('keypress', guardKeys);
        wrap.addEventListener('compositionstart', () => {
          isImeComposing = true;
        });
        wrap.addEventListener('compositionend', () => {
          isImeComposing = false;
        });

        const renderModal = () => {
          const activeEl =
            (wrap.getRootNode && wrap.getRootNode().activeElement) || document.activeElement;
          const focusedRole = activeEl?.getAttribute?.('data-fylq-input') || '';
          const selStart = typeof activeEl?.selectionStart === 'number' ? activeEl.selectionStart : null;

          const kw = searchKeyword.trim().toLowerCase();
          const filtered = CREST_CATALOG.filter((c) => {
            if (activeCategory !== '全部' && c.category !== activeCategory) return false;
            if (!kw) return true;
            return (
              c.name.toLowerCase().includes(kw) ||
              c.desc.toLowerCase().includes(kw) ||
              c.category.toLowerCase().includes(kw)
            );
          });

          const picked = CREST_BY_ID.get(selectedCrestId) || CREST_CATALOG[0];

          const slotSelectorHtml =
            isReplaceMode && existingCrests.length >= 2
              ? `
                <div class="dyw-fylq-field">
                  <label class="dyw-fylq-label">目标替换槽位（共 ${existingCrests.length} 枚，请指定欲覆写的槽位）</label>
                  <div class="dyw-fylq-tabs">
                    ${existingCrests
                      .map(
                        (sl, i) => `
                        <button type="button" class="dyw-fylq-tab ${selectedSlotIndex === i ? 'is-active' : ''}" data-fylq-target-slot="${i}">
                          槽位 #${i + 1}：${esc(sl.crestName || '常规淫纹')}（${esc(sl.bodyPart || '小腹丹田')}）
                        </button>
                      `
                      )
                      .join('')}
                  </div>
                </div>
              `
              : '';

          let extraParamHtml = '';
          if (picked.paramType === 'triggerPhrases') {
            extraParamHtml = `
              <div class="dyw-fylq-field">
                <label class="dyw-fylq-label">触发短句一（听到后略微变得更加好色）</label>
                <input class="dyw-fylq-input" data-fylq-input="phrase1" type="text" value="${esc(paramPhrase1)}" placeholder="例：春风拂槛" />
              </div>
              <div class="dyw-fylq-field">
                <label class="dyw-fylq-label">触发短句二（听到后略微变得更加服从）</label>
                <input class="dyw-fylq-input" data-fylq-input="phrase2" type="text" value="${esc(paramPhrase2)}" placeholder="例：跪听法旨" />
              </div>
            `;
          } else if (picked.paramType === 'timedTask') {
            extraParamHtml = `
              <div class="dyw-fylq-field">
                <label class="dyw-fylq-label">24小时指定任务（留空则按原图触发陌生人爱抚五分钟惩罚）</label>
                <input class="dyw-fylq-input" data-fylq-input="task" type="text" value="${esc(paramTask)}" placeholder="例：子时前独自前往洞府奉茶" />
              </div>
            `;
          } else if (picked.paramType === 'singleCommand') {
            extraParamHtml = `
              <div class="dyw-fylq-field">
                <label class="dyw-fylq-label">${picked.id === 'gaixie' ? '改写敕令（睡醒后生效的性格/思维改写）' : '初始命令（同时仅限1条，留空默认持续1小时）'}</label>
                <input class="dyw-fylq-input" data-fylq-input="command" type="text" value="${esc(paramCommand)}" placeholder="输入具体敕令内容" />
              </div>
            `;
          }

          wrap.innerHTML = `
            <div class="dyw-fylq-modal-controls">
              <div class="dyw-fylq-meta">
                目标：${esc(targetName)} · 来源气运：${esc(sourceFortune)}${costLabel ? ` · 消耗：${esc(costLabel)}` : ' · 常规烙印刻成后永久不可改祛'}
              </div>
              <div class="dyw-fylq-field">
                <input class="dyw-fylq-input" data-fylq-input="search" type="text" value="${esc(searchKeyword)}" placeholder="检索 32 枚图鉴淫纹名称或效果关键词..." />
              </div>
              <div class="dyw-fylq-tabs" role="tablist">
                ${CATEGORIES.map(
                  (cat) => `
                  <button type="button" class="dyw-fylq-tab ${activeCategory === cat ? 'is-active' : ''}" data-fylq-cat="${esc(cat)}">${esc(cat)}</button>
                `
                ).join('')}
              </div>
            </div>

            <div class="dyw-fylq-codex-grid">
              ${filtered
                .map((c) => {
                  const isCurse = Boolean(c.exclusiveCurse);
                  const isSelected = !isCurse && c.id === selectedCrestId;
                  return `
                    <button
                      type="button"
                      class="dyw-fylq-codex-card ${isSelected ? 'is-selected' : ''} ${isCurse ? 'is-locked-curse' : ''}"
                      data-fylq-pick="${esc(c.id)}"
                      ${isCurse ? 'disabled aria-disabled="true"' : ''}
                    >
                      <div class="dyw-fylq-sigil-box">${renderSigilSvg(c, isCurse ? '#dc5656' : '#e35d7f')}</div>
                      <div class="dyw-fylq-crest-info">
                        <div class="dyw-fylq-crest-name">${esc(c.name)}</div>
                        <div class="dyw-fylq-crest-kv">${esc(c.category)}${isCurse ? ' · 天命专属不可手选' : ''}</div>
                        <div class="dyw-fylq-crest-desc">${esc(c.desc)}</div>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <div class="dyw-fylq-modal-footer">
              ${slotSelectorHtml}
              <div class="dyw-fylq-field">
                <label class="dyw-fylq-label">烙印部位</label>
                <div class="dyw-fylq-tabs">
                  ${BODY_PARTS.map(
                    (bp) => `
                    <button type="button" class="dyw-fylq-tab ${selectedBodyPart === bp ? 'is-active' : ''}" data-fylq-part="${esc(bp)}">${esc(bp)}</button>
                  `
                  ).join('')}
                </div>
              </div>
              ${extraParamHtml}
              <div class="dyw-fylq-meta">
                当前选定：<span class="dyw-fylq-tone-crimson">${esc(picked.name)}</span> · 部位：${esc(selectedBodyPart)}${
                  isReplaceMode && existingCrests.length >= 2
                    ? ` · 替换槽位 #${selectedSlotIndex + 1}（${esc(existingCrests[selectedSlotIndex]?.crestName || '')}）`
                    : ''
                }
              </div>
              <div class="dyw-fylq-btn-row">
                <button type="button" class="dyw-fylq-btn" data-fylq-modal-cancel="1">取消</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary" data-fylq-modal-confirm="1">
                  ${mode === 'engrave' ? `确认永久烙印「${esc(picked.name)}」` : `确认执行「${esc(picked.name)}」`}
                </button>
              </div>
            </div>
          `;

          const searchEl = wrap.querySelector('[data-fylq-input="search"]');
          if (searchEl) {
            searchEl.addEventListener('input', (e) => {
              searchKeyword = e.target.value;
              renderModal();
            });
          }
          const p1El = wrap.querySelector('[data-fylq-input="phrase1"]');
          if (p1El) p1El.addEventListener('input', (e) => { paramPhrase1 = e.target.value; });
          const p2El = wrap.querySelector('[data-fylq-input="phrase2"]');
          if (p2El) p2El.addEventListener('input', (e) => { paramPhrase2 = e.target.value; });
          const taskEl = wrap.querySelector('[data-fylq-input="task"]');
          if (taskEl) taskEl.addEventListener('input', (e) => { paramTask = e.target.value; });
          const cmdEl = wrap.querySelector('[data-fylq-input="command"]');
          if (cmdEl) cmdEl.addEventListener('input', (e) => { paramCommand = e.target.value; });

          if (focusedRole) {
            const restored = wrap.querySelector(`[data-fylq-input="${focusedRole}"]`);
            if (restored) {
              restored.focus();
              if (selStart != null && typeof restored.setSelectionRange === 'function') {
                try {
                  restored.setSelectionRange(selStart, selStart);
                } catch (err) {
                  console.warn('[feiyin-lingqi] restore selection failed:', err);
                }
              }
            }
          }
        };

        wrap.addEventListener('click', async (ev) => {
          const catBtn = ev.target.closest('[data-fylq-cat]');
          if (catBtn) {
            activeCategory = catBtn.getAttribute('data-fylq-cat') || '全部';
            renderModal();
            return;
          }
          const slotBtn = ev.target.closest('[data-fylq-target-slot]');
          if (slotBtn) {
            const nextIdx = Number(slotBtn.getAttribute('data-fylq-target-slot'));
            if (Number.isFinite(nextIdx) && nextIdx >= 0 && nextIdx < existingCrests.length) {
              selectedSlotIndex = nextIdx;
              if (existingCrests[nextIdx]?.bodyPart && BODY_PARTS.includes(existingCrests[nextIdx].bodyPart)) {
                selectedBodyPart = existingCrests[nextIdx].bodyPart;
              }
              renderModal();
            }
            return;
          }
          const pickBtn = ev.target.closest('[data-fylq-pick]');
          if (pickBtn && !pickBtn.disabled) {
            const cid = pickBtn.getAttribute('data-fylq-pick');
            const c = CREST_BY_ID.get(cid);
            if (c && !c.exclusiveCurse) {
              selectedCrestId = c.id;
              renderModal();
            }
            return;
          }
          const partBtn = ev.target.closest('[data-fylq-part]');
          if (partBtn) {
            selectedBodyPart = partBtn.getAttribute('data-fylq-part') || BODY_PARTS[0];
            renderModal();
            return;
          }
          if (ev.target.closest('[data-fylq-modal-cancel]')) {
            closeModal();
            return;
          }
          if (ev.target.closest('[data-fylq-modal-confirm]')) {
            const picked = CREST_BY_ID.get(selectedCrestId);
            if (!picked || picked.exclusiveCurse) {
              bridge.notify('warning', '淫纹诅咒为天命专属，不可手动选择');
              return;
            }
            const customParams = {};
            if (picked.paramType === 'triggerPhrases') {
              if (paramPhrase1.trim()) customParams.phrase1 = paramPhrase1.trim();
              if (paramPhrase2.trim()) customParams.phrase2 = paramPhrase2.trim();
            } else if (picked.paramType === 'timedTask' && paramTask.trim()) {
              customParams.task = paramTask.trim();
            } else if (picked.paramType === 'singleCommand' && paramCommand.trim()) {
              customParams.command = paramCommand.trim();
            }

            const newSlot = {
              slotId: `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              crestId: picked.id,
              crestName: picked.name,
              bodyPart: selectedBodyPart,
              sourceFortune,
              isForcedGarment: mode === 'forced_garment',
              customParams,
              engravedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
            };

            let applied = false;
            let failReason = '';
            let replacedOldName = '';
            saveWithRollbackSnapshot((draft) => {
              if (targetScope === 'user') {
                const hs = draft.heroState;
                if (mode === 'engrave') {
                  if (hs.crests.length >= 1) {
                    failReason = '自身已永久铭刻常规淫纹，常规手段不可更改';
                    return null;
                  }
                  hs.crests = [newSlot];
                } else if (mode === 'love_stack' || mode === 'love_replace') {
                  if (Number(hs.consecutiveOrgasms || 0) < 3) {
                    failReason = '连续高潮爱液不足 3 次';
                    return null;
                  }
                  hs.consecutiveOrgasms = Math.max(0, Number(hs.consecutiveOrgasms) - 3);
                  if (mode === 'love_stack') {
                    hs.crests.push(newSlot);
                  } else if (hs.crests.length > 0) {
                    const idx = Math.max(0, Math.min(selectedSlotIndex, hs.crests.length - 1));
                    replacedOldName = hs.crests[idx]?.crestName || '';
                    hs.crests[idx] = newSlot;
                  } else {
                    hs.crests = [newSlot];
                  }
                } else {
                  hs.crests = [newSlot];
                }
                applied = true;
                return draft;
              }

              const key = `char::${targetName}`;
              const rec = draft.contracts[key] || {
                targetName,
                crests: [],
                semenMarks: 0,
                consecutiveOrgasms: 0,
                currentPartner: '',
                pleasurePercent: 0,
                pleasureState: '平静',
                sexCount: 0,
                orgasmCount: 0,
              };

              if (mode === 'engrave') {
                if (rec.crests.length >= 1) {
                  failReason = '该角色已永久烙印淫纹，常规手段不可更改';
                  return null;
                }
                rec.crests = [newSlot];
              } else if (mode === 'forced_garment') {
                if (rec.crests.length === 0) {
                  rec.crests = [newSlot];
                } else {
                  const idx = Math.max(0, Math.min(selectedSlotIndex, rec.crests.length - 1));
                  replacedOldName = rec.crests[idx]?.crestName || '';
                  rec.crests[idx] = newSlot;
                }
              } else if (mode === 'semen_stack' || mode === 'semen_replace') {
                if (Number(rec.semenMarks || 0) < 10) {
                  failReason = '该目标体内精液印记不足 10 枚';
                  return null;
                }
                rec.semenMarks = Math.max(0, Number(rec.semenMarks) - 10);
                if (mode === 'semen_stack') {
                  rec.crests.push(newSlot);
                } else if (rec.crests.length > 0) {
                  const idx = Math.max(0, Math.min(selectedSlotIndex, rec.crests.length - 1));
                  replacedOldName = rec.crests[idx]?.crestName || '';
                  rec.crests[idx] = newSlot;
                } else {
                  rec.crests = [newSlot];
                }
              } else if (mode === 'love_stack' || mode === 'love_replace') {
                if (Number(draft.heroState.consecutiveOrgasms || 0) < 3) {
                  failReason = '连续高潮爱液不足 3 次';
                  return null;
                }
                draft.heroState.consecutiveOrgasms = Math.max(
                  0,
                  Number(draft.heroState.consecutiveOrgasms) - 3
                );
                if (mode === 'love_stack') {
                  rec.crests.push(newSlot);
                } else if (rec.crests.length > 0) {
                  const idx = Math.max(0, Math.min(selectedSlotIndex, rec.crests.length - 1));
                  replacedOldName = rec.crests[idx]?.crestName || '';
                  rec.crests[idx] = newSlot;
                } else {
                  rec.crests = [newSlot];
                }
              }

              draft.contracts[key] = rec;
              applied = true;
              return draft;
            });

            if (!applied) {
              bridge.notify('warning', failReason || '执行条件未满足');
              return;
            }

            closeModal();

            const verbMap = {
              engrave: targetScope === 'user' ? '永久自铭' : '永久烙印',
              forced_garment: '发动强制着装添改',
              semen_stack: '消耗10枚精液印记叠加',
              semen_replace: '消耗10枚精液印记替换',
              love_stack: '消耗连续3次高潮爱液叠加',
              love_replace: '消耗连续3次高潮爱液替换',
            };
            const replaceSuffix = replacedOldName ? `（覆盖原「${replacedOldName}」）` : '';
            const extraTxt =
              customParams.phrase1 || customParams.phrase2
                ? `（触发短句：好色「${customParams.phrase1 || '未设'}」/ 服从「${customParams.phrase2 || '未设'}」）`
                : customParams.task
                  ? `（24h任务：${customParams.task}）`
                  : customParams.command
                    ? `（敕令：${customParams.command}）`
                    : '';

            const summaryText =
              targetScope === 'user'
                ? `${targetName}在自身${verbMap[mode] || '自铭'}「${picked.name}」${replaceSuffix}`
                : `对${targetName}${verbMap[mode] || '烙印'}「${picked.name}」${replaceSuffix}`;
            const detailText =
              targetScope === 'user'
                ? `女主「${targetName}」催动「${sourceFortune}」，于自身${selectedBodyPart}${verbMap[mode] || '自铭'}淫纹【${picked.name}】${replaceSuffix}${extraTxt}。规则：${picked.desc}`
                : `通过「${sourceFortune}」对「${targetName}」的${selectedBodyPart}${verbMap[mode] || '烙印'}淫纹【${picked.name}】${replaceSuffix}${extraTxt}。规则：${picked.desc}`;

            await dispatchAction({
              kind: targetScope === 'user' && mode === 'engrave' ? 'user_engrave' : mode,
              targetName,
              crestId: picked.id,
              crestName: picked.name,
              bodyPart: selectedBodyPart,
              sourceFortune,
              summary: summaryText,
              text: detailText,
            });
          }
        });

        renderModal();
      };

      bridge.openSubModal({
        title: modalTitleMap[mode] || `绯印灵契图鉴 · ${targetName}`,
        render: renderModalBody,
        mount: renderModalBody,
      });
    };

    // ===== 2b. 多槽位指定消除确认子弹窗（持有 2~4 枚常规淫纹时精确挑选抹除槽位） =====
    const openSlotRemoveModal = (opts) => {
      const { act, targetScope, targetName, crests } = opts;
      const costText = act === 'semen_remove' ? '消耗 10 枚精液印记' : '消耗连续高潮 3 次爱液';
      const isMobileModal = getIsMobile();
      let selectedIdx = 0;

      const renderRemoveBody = (modalBodyEl, modalApi) => {
        const closeModal = () => {
          if (typeof modalApi?.close === 'function') {
            modalApi.close();
          } else {
            bridge.closeSubModal?.();
          }
        };

        const maskEl = modalBodyEl.closest('.nyp-widget-submodal-mask');
        if (maskEl) {
          maskEl.setAttribute('data-fylq-mode', isMobileModal ? 'mobile' : 'desktop');
        }

        const docRef = modalBodyEl.ownerDocument || document;
        const wrap = docRef.createElement('div');
        wrap.className = `dyw-fylq-modal ${isMobileModal ? 'is-mobile-mode' : 'is-desktop-mode'}`;
        modalBodyEl.appendChild(wrap);

        const renderRemoveView = () => {
          const pickedSlot = crests[selectedIdx] || crests[0];
          wrap.innerHTML = `
            <div class="dyw-fylq-meta">
              目标：${esc(targetName)} · ${esc(costText)} · 请指定要洗去的 1 枚常规淫纹（共 ${crests.length} 枚）
            </div>
            <div class="dyw-fylq-slot-remove-list">
              ${crests
                .map((sl, i) => {
                  const c = CREST_BY_ID.get(sl.crestId) || CREST_BY_NAME.get(sl.crestName) || CREST_CATALOG[0];
                  return `
                    <button
                      type="button"
                      class="dyw-fylq-slot-option ${selectedIdx === i ? 'is-selected' : ''}"
                      data-fylq-rem-idx="${i}"
                    >
                      <div class="dyw-fylq-sigil-box">${renderSigilSvg(c, '#dc5656')}</div>
                      <div class="dyw-fylq-crest-info">
                        <div class="dyw-fylq-crest-name">槽位 #${i + 1} · ${esc(sl.crestName || c.name)}</div>
                        <div class="dyw-fylq-crest-kv">${esc(sl.bodyPart || '小腹丹田')} · ${esc(sl.sourceFortune || '淫纹刻印')}</div>
                        <div class="dyw-fylq-crest-desc">${esc(c.desc)}</div>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>
            <div class="dyw-fylq-modal-footer">
              <div class="dyw-fylq-meta">
                将消除：<span class="dyw-fylq-tone-danger">槽位 #${selectedIdx + 1}「${esc(pickedSlot?.crestName || '常规淫纹')}」</span>（${esc(costText)}）
              </div>
              <div class="dyw-fylq-btn-row">
                <button type="button" class="dyw-fylq-btn" data-fylq-rem-cancel="1">取消</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-danger" data-fylq-rem-confirm="1">
                  确认消除「${esc(pickedSlot?.crestName || '常规淫纹')}」
                </button>
              </div>
            </div>
          `;
        };

        wrap.addEventListener('click', async (ev) => {
          const optBtn = ev.target.closest('[data-fylq-rem-idx]');
          if (optBtn) {
            const idx = Number(optBtn.getAttribute('data-fylq-rem-idx'));
            if (Number.isFinite(idx) && idx >= 0 && idx < crests.length) {
              selectedIdx = idx;
              renderRemoveView();
            }
            return;
          }
          if (ev.target.closest('[data-fylq-rem-cancel]')) {
            closeModal();
            return;
          }
          if (ev.target.closest('[data-fylq-rem-confirm]')) {
            const ok = await executeRemoveCrestSlot(act, targetScope, targetName, selectedIdx);
            if (ok) closeModal();
          }
        });

        renderRemoveView();
      };

      bridge.openSubModal({
        title: `指定消除常规淫纹 · ${targetName}`,
        render: renderRemoveBody,
        mount: renderRemoveBody,
      });
    };

    const executeRemoveCrestSlot = async (act, targetScope, targetLabel, slotIdx) => {
      let removedName = '';
      let failReason = '';
      saveWithRollbackSnapshot((draft) => {
        if (targetScope === 'user' || act === 'user_love_remove') {
          if (Number(draft.heroState.consecutiveOrgasms || 0) < 3) {
            failReason = '连续高潮爱液不足 3 次';
            return null;
          }
          if (!draft.heroState.crests.length) {
            failReason = '当前没有可消除的常规淫纹';
            return null;
          }
          const idx = Math.max(0, Math.min(Number(slotIdx) || 0, draft.heroState.crests.length - 1));
          const [removed] = draft.heroState.crests.splice(idx, 1);
          removedName = removed?.crestName || '常规淫纹';
          draft.heroState.consecutiveOrgasms = Math.max(0, Number(draft.heroState.consecutiveOrgasms) - 3);
          return draft;
        }
        const key = `char::${targetLabel}`;
        const rec = draft.contracts[key];
        if (!rec || !Array.isArray(rec.crests) || rec.crests.length === 0) {
          failReason = '该目标当前无常规淫纹可消除';
          return null;
        }
        if (act === 'semen_remove') {
          if (Number(rec.semenMarks || 0) < 10) {
            failReason = '精液印记不足 10 枚';
            return null;
          }
          rec.semenMarks = Math.max(0, Number(rec.semenMarks) - 10);
        } else {
          if (Number(draft.heroState.consecutiveOrgasms || 0) < 3) {
            failReason = '连续高潮爱液不足 3 次';
            return null;
          }
          draft.heroState.consecutiveOrgasms = Math.max(0, Number(draft.heroState.consecutiveOrgasms) - 3);
        }
        const idx = Math.max(0, Math.min(Number(slotIdx) || 0, rec.crests.length - 1));
        const [removed] = rec.crests.splice(idx, 1);
        removedName = removed?.crestName || '常规淫纹';
        return draft;
      });

      if (failReason) {
        bridge.notify('warning', failReason);
        return false;
      }
      const costText = act === 'semen_remove' ? '消耗10枚精液印记' : '消耗连续高潮3次爱液';
      await dispatchAction({
        kind: act,
        targetName: targetLabel,
        summary: `${costText}消除${targetLabel}的「${removedName}」`,
        text: `${costText}，彻底洗去并消除了「${targetLabel}」身上的常规淫纹【${removedName}】。`,
      });
      return true;
    };

    // ===== 3. 主面板渲染函数（严格区分 char / user 双端） =====
    let rootWrap = null;
    let isRootComposing = false;
    let bloodlineDraftName = '';
    let bloodlineDraftRole = '';
    let orderDraftBySlot = {};
    let heroOrderDraftBySlot = {};

    const render = () => {
      // SillyTavern 焦点防抖保护：用户正在本组件内输入时不重绘覆盖光标
      const rootNode = rootEl.getRootNode ? rootEl.getRootNode() : document;
      const activeEl = rootNode?.activeElement || document.activeElement;
      if (
        activeEl &&
        rootEl.contains(activeEl) &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      ) {
        return;
      }

      const stat = bridge.getStatData() || {};
      const state = ensureWidgetState(stat);
      const fortunes = getActiveFortunesMap(stat);
      const hero = unwrap(stat?.主角) || {};
      const heroName = String(unwrap(hero?.姓名) || '主角').trim();
      const heroIsFemale = isFemaleEntity(hero?.性别, hero, false);
      const isMobile = getIsMobile();
      const side = getSide();
      const debugForce = getDebugForceUnlock();
      const outputMode = getOutputMode();
      const pending = typeof bridge.getPendingActions === 'function' ? bridge.getPendingActions() : [];

      if (!rootWrap) {
        rootWrap = document.createElement('div');
        rootEl.innerHTML = '';
        rootEl.appendChild(rootWrap);

        const guardRootKeys = (ev) => {
          const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
          const inInput = path.some(
            (n) =>
              n &&
              n.tagName &&
              (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT')
          );
          if (inInput) {
            if (ev.isComposing || ev.keyCode === 229 || isRootComposing) {
              ev.stopPropagation();
              return;
            }
            if (ev.key !== 'Escape') {
              ev.stopPropagation();
            }
          }
        };
        rootWrap.addEventListener('keydown', guardRootKeys);
        rootWrap.addEventListener('keyup', guardRootKeys);
        rootWrap.addEventListener('keypress', guardRootKeys);
        rootWrap.addEventListener('compositionstart', () => {
          isRootComposing = true;
        });
        rootWrap.addEventListener('compositionend', () => {
          isRootComposing = false;
        });
      }

      rootWrap.className = `dyw-fylq ${isMobile ? 'is-mobile-mode' : 'is-desktop-mode'}`;

      const pendingBannerHtml =
        pending.length > 0
          ? `
          <div class="dyw-fylq-pending-bar">
            <div class="dyw-fylq-pending-text">
              <span class="dyw-fylq-tone-jade">✦ 已挂入下轮主对话（${pending.length}条）</span>：${esc(
                pending[pending.length - 1]?.summary || pending[pending.length - 1]?.text || '待结算灵纹动作'
              )}
            </div>
            <div class="dyw-fylq-btn-row">
              <button type="button" class="dyw-fylq-btn dyw-fylq-btn-jade" data-fylq-act="sync_pending_now">⚡ 改为静默即时同步</button>
              <button type="button" class="dyw-fylq-btn" data-fylq-act="clear_pending">✕ 撤回待办</button>
            </div>
          </div>
        `
          : '';

      if (side === 'char') {
        const charName = getTargetCharName();
        const target = resolveTargetEntry(stat, charName);
        const key = `char::${charName}`;
        const rec = state.contracts[key] || {
          targetName: charName,
          crests: [],
          semenMarks: 0,
          consecutiveOrgasms: 0,
          currentPartner: '',
          pleasurePercent: 0,
          pleasureState: '平静',
          sexCount: 0,
          orgasmCount: 0,
        };
        const crests = Array.isArray(rec.crests) ? rec.crests : [];
        const elig = evaluateRegularEligibility(target);
        const targetBlob = JSON.stringify(target?.data || {});
        const targetHasCurse = /淫纹诅咒/.test(targetBlob);
        const canRegularEngrave =
          (fortunes.hasKeyin && (target ? target.isFemale : true)) ||
          fortunes.hasPainter ||
          (debugForce &&
            (target ? target.isFemale : true) &&
            !fortunes.hasForcedGarment &&
            !fortunes.hasSemenMark &&
            !fortunes.hasLoveJuice);
        const primaryFortuneLabel = fortunes.hasPainter
          ? '淫纹画家'
          : fortunes.hasKeyin
            ? '淫纹刻印'
            : !heroIsFemale && fortunes.hasForcedGarment
              ? '强制着装'
              : fortunes.hasSemenMark
                ? '精液印记'
                : fortunes.hasLoveJuice
                  ? '爱液作画'
                  : '淫纹刻印';

        const semenMarks = Number(rec.semenMarks || 0);
        const loveOrgasms = Number(state.heroState?.consecutiveOrgasms || 0);
        const showForcedGarment = !heroIsFemale && fortunes.hasForcedGarment && (target ? target.isFemale : true);
        const showSemenPanel = fortunes.hasSemenMark && (target ? target.isFemale : true);
        const showLovePanel = fortunes.hasLoveJuice;

        const curseRowHtml = targetHasCurse
          ? (() => {
              const curseCrest = CREST_BY_ID.get('yinwen_zuzhou');
              return `
                <div class="dyw-fylq-section dyw-fylq-section-curse">
                  <div class="dyw-fylq-sec-hd">
                    <span class="dyw-fylq-sec-title dyw-fylq-tone-danger">天命专属 · 淫纹诅咒</span>
                    <span class="dyw-fylq-sec-sub">气运伴生 · 不可手选/不可祛除</span>
                  </div>
                  <div class="dyw-fylq-crest-row">
                    <div class="dyw-fylq-sigil-box">${renderSigilSvg(curseCrest, '#dc5656')}</div>
                    <div class="dyw-fylq-crest-info">
                      <div class="dyw-fylq-crest-name">${esc(curseCrest.name)}</div>
                      <div class="dyw-fylq-crest-desc">${esc(curseCrest.desc)}</div>
                    </div>
                  </div>
                </div>
              `;
            })()
          : '';

        const crestsListHtml =
          crests.length === 0
            ? `
            <div class="dyw-fylq-empty">
              当前尚未烙印常规淫纹。${
                elig.ok
                  ? `<span class="dyw-fylq-tone-jade">已满足烙印条件（${esc(elig.reason)}）</span>，刻成后常规手段不可更改、不可祛除。`
                  : `<span class="dyw-fylq-tone-gold">${esc(elig.reason)}</span>`
              }
            </div>
            ${
              canRegularEngrave
                ? `<button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary dyw-fylq-btn-full" data-fylq-act="open_engrave" ${
                    elig.ok ? '' : 'disabled'
                  }>✦ 挑选并永久烙印淫纹（32图鉴）</button>`
                : ''
            }
          `
            : `
            <div class="dyw-fylq-meta">
              契约状态：<span class="dyw-fylq-tone-crimson">已入髓固化（${crests.length}枚）</span> · 常规手段不可更改或祛除
            </div>
            ${crests
              .map((sl, idx) => {
                const c = CREST_BY_ID.get(sl.crestId) || CREST_BY_NAME.get(sl.crestName) || CREST_CATALOG[0];
                const p = sl.customParams || {};
                const paramSummary =
                  c.paramType === 'triggerPhrases'
                    ? `好色短句：${p.phrase1 || '未设'} · 服从短句：${p.phrase2 || '未设'}`
                    : c.paramType === 'timedTask'
                      ? `24h任务：${p.task || '未指定（触发陌生人爱抚惩罚）'}`
                      : c.paramType === 'singleCommand'
                        ? `当前敕令：${p.command || '待下达'}`
                        : c.paramType === 'bodyCounters'
                          ? `体表显化计数：交合 ${Number(rec.sexCount || 0)} 次 · 高潮 ${Number(rec.orgasmCount || 0)} 次`
                          : '';

                const orderControlHtml =
                  c.paramType === 'timedTask' || c.paramType === 'singleCommand'
                    ? `
                    <div class="dyw-fylq-field">
                      <input class="dyw-fylq-input" data-fylq-order-input="${idx}" type="text" value="${esc(orderDraftBySlot[idx] || '')}" placeholder="${
                        c.paramType === 'timedTask' ? '下达新的24小时任务...' : '下达新的单一命令/改写指令...'
                      }" />
                      <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="issue_order" data-slot-idx="${idx}">
                        下达「${esc(c.name)}」敕令
                      </button>
                    </div>
                  `
                    : c.paramType === 'triggerPhrases'
                      ? `
                    <div class="dyw-fylq-btn-row">
                      <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="fire_trigger" data-slot-idx="${idx}" data-phrase-num="1">念出好色短句</button>
                      <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="fire_trigger" data-slot-idx="${idx}" data-phrase-num="2">念出服从短句</button>
                    </div>
                  `
                      : '';

                return `
                  <div class="dyw-fylq-crest-row">
                    <div class="dyw-fylq-sigil-box">${renderSigilSvg(c, '#e35d7f')}</div>
                    <div class="dyw-fylq-crest-info">
                      <div class="dyw-fylq-crest-name">${esc(c.name)}</div>
                      <div class="dyw-fylq-crest-kv">${esc(sl.bodyPart || '小腹丹田')} · ${esc(sl.sourceFortune || '淫纹刻印')}${sl.isForcedGarment ? ' · 血肉衣装覆写' : ''}</div>
                      <div class="dyw-fylq-crest-desc">${esc(c.desc)}</div>
                      ${paramSummary ? `<div class="dyw-fylq-crest-kv dyw-fylq-tone-gold">${esc(paramSummary)}</div>` : ''}
                      ${orderControlHtml}
                    </div>
                  </div>
                `;
              })
              .join('')}
          `;

        const forcedGarmentHtml = showForcedGarment
          ? `
            <div class="dyw-fylq-section dyw-fylq-section-forced">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title dyw-fylq-tone-gold">强制着装 · 血肉衣装破限</span>
                <span class="dyw-fylq-sec-sub">无视常规门槛 · 可添加或覆盖替换</span>
              </div>
              <div class="dyw-fylq-meta">
                男主发动「强制着装」为女修披上血肉衣装时，可直接刻画 1 枚淫纹或覆盖替换其当前淫纹。
              </div>
              <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold dyw-fylq-btn-full" data-fylq-act="open_forced_garment">
                ${crests.length === 0 ? '✦ 发动强制着装 · 无门槛添加淫纹' : '✦ 发动强制着装 · 覆盖替换当前淫纹'}
              </button>
            </div>
          `
          : '';

        const semenPanelHtml = showSemenPanel
          ? `
            <div class="dyw-fylq-section dyw-fylq-section-essence">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title">精液印记 · 定量破限绘改</span>
                <span class="dyw-fylq-sec-sub dyw-fylq-tone-gold">${semenMarks} / 10 枚</span>
              </div>
              <div class="dyw-fylq-bar-track">
                <div class="dyw-fylq-bar-fill dyw-fylq-bar-fill-gold" style="transform:scaleX(${Math.min(1, semenMarks / 10).toFixed(3)})"></div>
              </div>
              <div class="dyw-fylq-meta">
                消耗 10 枚精液印记可破限无限叠加新纹、替换或消除常规淫纹。
              </div>
              <div class="dyw-fylq-btn-row">
                <button type="button" class="dyw-fylq-btn" data-fylq-act="add_semen_mark">+1 凝结精印</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary" data-fylq-act="semen_stack" ${semenMarks >= 10 ? '' : 'disabled'}>耗10印·叠加新纹</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="semen_replace" ${semenMarks >= 10 && crests.length > 0 ? '' : 'disabled'}>耗10印·替换淫纹</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-danger" data-fylq-act="semen_remove" ${semenMarks >= 10 && crests.length > 0 ? '' : 'disabled'}>耗10印·消除淫纹</button>
              </div>
            </div>
          `
          : '';

        const loveJuicePanelHtml = showLovePanel
          ? `
            <div class="dyw-fylq-section dyw-fylq-section-essence">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title">爱液作画 · 连潮灵墨破限</span>
                <span class="dyw-fylq-sec-sub dyw-fylq-tone-crimson">连续高潮 ${loveOrgasms} / 3 次</span>
              </div>
              <div class="dyw-fylq-bar-track">
                <div class="dyw-fylq-bar-fill" style="transform:scaleX(${Math.min(1, loveOrgasms / 3).toFixed(3)})"></div>
              </div>
              <div class="dyw-fylq-meta">
                集满并消耗连续高潮 3 次的爱液，可破限无限叠加新纹、替换或消除该目标的常规淫纹。
              </div>
              <div class="dyw-fylq-btn-row">
                <button type="button" class="dyw-fylq-btn" data-fylq-act="add_love_orgasm">+1 采撷高潮爱液</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary" data-fylq-act="love_stack" ${loveOrgasms >= 3 ? '' : 'disabled'}>耗3潮爱液·叠加</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="love_replace" ${loveOrgasms >= 3 && crests.length > 0 ? '' : 'disabled'}>耗3潮爱液·替换</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-danger" data-fylq-act="love_remove" ${loveOrgasms >= 3 && crests.length > 0 ? '' : 'disabled'}>耗3潮爱液·消除</button>
              </div>
            </div>
          `
          : '';

        rootWrap.innerHTML = `
          <div class="dyw-fylq-head">
            <div class="dyw-fylq-title-wrap">
              <div class="dyw-fylq-title">绯印灵契 · ${esc(charName || '未选目标')}</div>
              <div class="dyw-fylq-meta">
                ${target ? `${esc(target.realm)} · ${esc(target.bondLabel)} ${target.bond} · 道心 ${target.daoHeart}` : '待识别在场目标'} · ${outputMode === 'extra-api' ? '⚡ 额外API即时' : '✦ 随AI直出'}
              </div>
            </div>
          </div>
          ${pendingBannerHtml}
          ${curseRowHtml}
          <div class="dyw-fylq-section">
            <div class="dyw-fylq-sec-hd">
              <span class="dyw-fylq-sec-title">灵纹契约档案</span>
              <span class="dyw-fylq-sec-sub">${esc(primaryFortuneLabel)}</span>
            </div>
            ${crestsListHtml}
          </div>
          ${forcedGarmentHtml}
          ${semenPanelHtml}
          ${loveJuicePanelHtml}
        `;
      } else {
        // ===== User 右栏视图：女主总枢（淫纹诅咒 + 自身契纹/爱液作画 + 淫纹共鸣 + 血脉污染）/ 男主仅血脉污染 =====
        const heroCrests = Array.isArray(state.heroState?.crests) ? state.heroState.crests : [];
        const loveOrgasms = Number(state.heroState?.consecutiveOrgasms || 0);
        const resonanceNodes = collectResonanceNodes(stat, state);
        const bloodlineList = Array.isArray(state.bloodlineTargets) ? state.bloodlineTargets : [];
        const curseCrest = CREST_BY_ID.get('yinwen_zuzhou');

        const heroCurseHtml =
          heroIsFemale && fortunes.hasCurse
            ? `
            <div class="dyw-fylq-section dyw-fylq-section-curse">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title dyw-fylq-tone-danger">天命专属 · 淫纹诅咒</span>
                <span class="dyw-fylq-sec-sub">${state.heroState?.curseIrrigatedToday ? '今日已承阳精温养' : '待阳精灌溉 · 情动发热'}</span>
              </div>
              <div class="dyw-fylq-crest-row">
                <div class="dyw-fylq-sigil-box">${renderSigilSvg(curseCrest, '#dc5656')}</div>
                <div class="dyw-fylq-crest-info">
                  <div class="dyw-fylq-crest-name">${esc(curseCrest.name)}</div>
                  <div class="dyw-fylq-crest-kv">小腹丹田 · 气运自带 · 不可手选添加亦不可常规消除</div>
                  <div class="dyw-fylq-crest-desc">${esc(curseCrest.desc)}</div>
                </div>
              </div>
              <button type="button" class="dyw-fylq-btn dyw-fylq-btn-danger dyw-fylq-btn-full" data-fylq-act="toggle_curse_irrigation">
                ${state.heroState?.curseIrrigatedToday ? '标记为待灌溉状态' : '记入今日已受阳精灌溉'}
              </button>
            </div>
          `
            : '';

        const canHeroRegularEngrave =
          heroIsFemale &&
          (fortunes.hasKeyin ||
            fortunes.hasPainter ||
            (debugForce && !fortunes.hasLoveJuice && !fortunes.hasCurse && !fortunes.hasResonance && !fortunes.hasBloodline));
        const heroPrimaryFortuneLabel = fortunes.hasPainter
          ? '淫纹画家'
          : fortunes.hasKeyin
            ? '淫纹刻印'
            : fortunes.hasLoveJuice
              ? '爱液作画'
              : '自身契纹';

        const heroSelfCrestHtml =
          heroIsFemale &&
          (canHeroRegularEngrave || fortunes.hasLoveJuice || heroCrests.length > 0)
            ? `
            <div class="dyw-fylq-section">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title">自身灵纹契约档案</span>
                <span class="dyw-fylq-sec-sub">${esc(heroPrimaryFortuneLabel)}</span>
              </div>
              ${
                heroCrests.length === 0
                  ? `
                  <div class="dyw-fylq-empty">
                    ${
                      canHeroRegularEngrave
                        ? '当前自身尚未铭刻常规淫纹。<span class="dyw-fylq-tone-jade">女修自铭无门槛，随时可刻</span>；刻成后常规手段不可更改、不可祛除。'
                        : '当前自身尚未铭刻常规淫纹，可通过下方「爱液作画」消耗连续高潮 3 次爱液为自身绘刻。'
                    }
                  </div>
                  ${
                    canHeroRegularEngrave
                      ? `<button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary dyw-fylq-btn-full" data-fylq-act="open_user_engrave">✦ 挑选并永久自铭淫纹（32图鉴）</button>`
                      : ''
                  }
                `
                  : `
                  <div class="dyw-fylq-meta">
                    自身契约：<span class="dyw-fylq-tone-crimson">已入髓固化（${heroCrests.length}枚）</span> · 常规手段不可更改或祛除
                  </div>
                  ${heroCrests
                    .map((sl, idx) => {
                      const c = CREST_BY_ID.get(sl.crestId) || CREST_BY_NAME.get(sl.crestName) || CREST_CATALOG[0];
                      const p = sl.customParams || {};
                      const paramSummary =
                        c.paramType === 'triggerPhrases'
                          ? `好色短句：${p.phrase1 || '未设'} · 服从短句：${p.phrase2 || '未设'}`
                          : c.paramType === 'timedTask'
                            ? `24h任务：${p.task || '未指定（触发陌生人爱抚惩罚）'}`
                            : c.paramType === 'singleCommand'
                              ? `当前敕令：${p.command || '待下达'}`
                              : c.paramType === 'bodyCounters'
                                ? `体表显化计数：交合 ${Number(state.heroState?.sexCount || 0)} 次 · 高潮 ${Number(state.heroState?.orgasmCount || 0)} 次`
                                : '';

                      const heroOrderControlHtml =
                        c.paramType === 'timedTask' || c.paramType === 'singleCommand'
                          ? `
                          <div class="dyw-fylq-field">
                            <input class="dyw-fylq-input" data-fylq-hero-order-input="${idx}" type="text" value="${esc(heroOrderDraftBySlot[idx] || '')}" placeholder="${
                              c.paramType === 'timedTask' ? '设定自身24小时任务...' : '设定自身单一命令/改写...'
                            }" />
                            <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="user_issue_order" data-slot-idx="${idx}">
                              设定自身「${esc(c.name)}」敕令
                            </button>
                          </div>
                        `
                          : c.paramType === 'triggerPhrases'
                            ? `
                          <div class="dyw-fylq-btn-row">
                            <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="user_fire_trigger" data-slot-idx="${idx}" data-phrase-num="1">触发好色短句</button>
                            <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="user_fire_trigger" data-slot-idx="${idx}" data-phrase-num="2">触发服从短句</button>
                          </div>
                        `
                            : '';

                      return `
                        <div class="dyw-fylq-crest-row">
                          <div class="dyw-fylq-sigil-box">${renderSigilSvg(c, '#e35d7f')}</div>
                          <div class="dyw-fylq-crest-info">
                            <div class="dyw-fylq-crest-name">${esc(c.name)}</div>
                            <div class="dyw-fylq-crest-kv">${esc(sl.bodyPart || '小腹丹田')} · ${esc(sl.sourceFortune || '淫纹刻印')}</div>
                            <div class="dyw-fylq-crest-desc">${esc(c.desc)}</div>
                            ${paramSummary ? `<div class="dyw-fylq-crest-kv dyw-fylq-tone-gold">${esc(paramSummary)}</div>` : ''}
                            ${heroOrderControlHtml}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                `
              }
            </div>
          `
            : '';

        const heroLoveJuiceHtml =
          heroIsFemale && fortunes.hasLoveJuice
            ? `
            <div class="dyw-fylq-section dyw-fylq-section-essence">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title">爱液作画 · 连潮灵墨破限</span>
                <span class="dyw-fylq-sec-sub dyw-fylq-tone-crimson">连潮高潮 ${loveOrgasms} / 3 次</span>
              </div>
              <div class="dyw-fylq-bar-track">
                <div class="dyw-fylq-bar-fill" style="transform:scaleX(${Math.min(1, loveOrgasms / 3).toFixed(3)})"></div>
              </div>
              <div class="dyw-fylq-meta">
                集满并消耗连续高潮 3 次的爱液，可破限无限叠加新纹、替换或消除自身常规淫纹。
              </div>
              <div class="dyw-fylq-btn-row">
                <button type="button" class="dyw-fylq-btn" data-fylq-act="add_love_orgasm">+1 采撷高潮爱液</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary" data-fylq-act="user_love_stack" ${loveOrgasms >= 3 ? '' : 'disabled'}>耗3潮·自绘叠加</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="user_love_replace" ${loveOrgasms >= 3 && heroCrests.length > 0 ? '' : 'disabled'}>耗3潮·自绘替换</button>
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-danger" data-fylq-act="user_love_remove" ${loveOrgasms >= 3 && heroCrests.length > 0 ? '' : 'disabled'}>耗3潮·自绘消除</button>
              </div>
            </div>
          `
            : '';

        const resonanceHtml =
          heroIsFemale && fortunes.hasResonance
            ? `
            <div class="dyw-fylq-section">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title dyw-fylq-tone-crimson">淫纹共鸣 · 跨界灵网</span>
                <span class="dyw-fylq-sec-sub">已感应 ${resonanceNodes.length} 名持纹女修</span>
              </div>
              <button type="button" class="dyw-fylq-btn dyw-fylq-btn-jade dyw-fylq-btn-full" data-fylq-act="sync_resonance">
                ⟳ 感应共鸣灵网（同步众女交合对象与快感）
              </button>
              ${
                resonanceNodes.length === 0
                  ? '<div class="dyw-fylq-empty">当前暂未感应到其他身怀淫纹或淫纹诅咒的女修。可在左栏刻纹，或点击上方按钮扫描同频野生持纹者。</div>'
                  : resonanceNodes
                      .map(
                        (node) => `
                        <div class="dyw-fylq-list-item">
                          <div class="dyw-fylq-sec-hd">
                            <span class="dyw-fylq-crest-name">${esc(node.targetName)}</span>
                            <span class="dyw-fylq-sec-sub">${esc(node.realm)} · ${esc(node.crestNames.join('+'))}</span>
                          </div>
                          <div class="dyw-fylq-meta">
                            当前交合对象：<span class="dyw-fylq-tone-gold">${esc(node.currentPartner || '暂独处温养（无交合对象）')}</span>
                          </div>
                          <div class="dyw-fylq-meta">
                            性爱快感：<span class="dyw-fylq-tone-crimson">${node.pleasurePercent}%</span> · ${esc(node.pleasureState)}
                          </div>
                          <div class="dyw-fylq-bar-track">
                            <div class="dyw-fylq-bar-fill" style="transform:scaleX(${(node.pleasurePercent / 100).toFixed(3)})"></div>
                          </div>
                          <div class="dyw-fylq-btn-row">
                            <button type="button" class="dyw-fylq-btn dyw-fylq-btn-primary" data-fylq-act="share_pleasure" data-res-target="${esc(node.targetName)}">共享快感</button>
                            <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold" data-fylq-act="remote_union" data-res-target="${esc(node.targetName)}" data-res-partner="${esc(node.currentPartner || '')}">
                              ${node.currentPartner ? `与「${esc(node.currentPartner)}」隔空交合` : '发起共鸣隔空交合'}
                            </button>
                          </div>
                        </div>
                      `
                      )
                      .join('')
              }
            </div>
          `
            : '';

        const bloodlineHtml = fortunes.hasBloodline
          ? `
            <div class="dyw-fylq-section">
              <div class="dyw-fylq-sec-hd">
                <span class="dyw-fylq-sec-title">血脉污染 · 作用对象名录</span>
                <span class="dyw-fylq-sec-sub">${bloodlineList.length} 名</span>
              </div>
              <div class="dyw-fylq-meta">
                维持原气运效果：体液污染男修血脉，使其后代世世代代带上你的淫纹烙印并沦为性奴家族。
              </div>
              ${
                bloodlineList.length === 0
                  ? '<div class="dyw-fylq-empty">当前暂无已记录的血脉污染作用对象。</div>'
                  : bloodlineList
                      .map(
                        (b, idx) => `
                        <div class="dyw-fylq-list-item">
                          <div class="dyw-fylq-sec-hd">
                            <span class="dyw-fylq-sec-title">${esc(b.targetName)}</span>
                            <span class="dyw-fylq-sec-sub">${esc(b.realmOrRole || '受染男修')}</span>
                          </div>
                          <div class="dyw-fylq-meta">${esc(b.note || '血脉已染淫纹烙印')}</div>
                          <button type="button" class="dyw-fylq-btn" data-fylq-act="remove_bloodline" data-bl-idx="${idx}">移除记录</button>
                        </div>
                      `
                      )
                      .join('')
              }
              <div class="dyw-fylq-field">
                <input class="dyw-fylq-input" data-fylq-bl="name" type="text" value="${esc(bloodlineDraftName)}" placeholder="补录受污染男修姓名..." />
                <input class="dyw-fylq-input" data-fylq-bl="role" type="text" value="${esc(bloodlineDraftRole)}" placeholder="境界或宗门身份（可选）" />
                <button type="button" class="dyw-fylq-btn dyw-fylq-btn-gold dyw-fylq-btn-full" data-fylq-act="add_bloodline">登记血脉污染对象</button>
              </div>
            </div>
          `
          : '';

        const fallbackUserHint =
          !heroCurseHtml && !heroSelfCrestHtml && !heroLoveJuiceHtml && !resonanceHtml && !bloodlineHtml
            ? '<div class="dyw-fylq-section"><div class="dyw-fylq-empty">请在左栏选择在场角色进行灵纹烙印，或激活「淫纹刻印 / 淫纹画家 / 淫纹诅咒 / 淫纹共鸣 / 爱液作画 / 血脉污染」以开启右栏总枢功能。</div></div>'
            : '';

        rootWrap.innerHTML = `
          <div class="dyw-fylq-head">
            <div class="dyw-fylq-title-wrap">
              <div class="dyw-fylq-title">绯印灵契 · ${esc(heroName)}总枢</div>
              <div class="dyw-fylq-meta">
                ${heroIsFemale ? '坤泽道躯视界' : '血脉污染名录'} · ${outputMode === 'extra-api' ? '⚡ 额外API即时' : '✦ 随AI直出'}
              </div>
            </div>
          </div>
          ${pendingBannerHtml}
          ${heroCurseHtml}
          ${heroSelfCrestHtml}
          ${heroLoveJuiceHtml}
          ${resonanceHtml}
          ${bloodlineHtml}
          ${fallbackUserHint}
        `;
      }

      // 绑定输入框草稿同步
      rootWrap.querySelectorAll('[data-fylq-order-input]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const idx = el.getAttribute('data-fylq-order-input');
          orderDraftBySlot[idx] = e.target.value;
        });
      });
      rootWrap.querySelectorAll('[data-fylq-hero-order-input]').forEach((el) => {
        el.addEventListener('input', (e) => {
          const idx = el.getAttribute('data-fylq-hero-order-input');
          heroOrderDraftBySlot[idx] = e.target.value;
        });
      });
      const blNameEl = rootWrap.querySelector('[data-fylq-bl="name"]');
      if (blNameEl) blNameEl.addEventListener('input', (e) => { bloodlineDraftName = e.target.value; });
      const blRoleEl = rootWrap.querySelector('[data-fylq-bl="role"]');
      if (blRoleEl) blRoleEl.addEventListener('input', (e) => { bloodlineDraftRole = e.target.value; });
    };

    // ===== 4. 统一委托点击事件处理 =====
    const onRootClick = async (ev) => {
      const btn = ev.target.closest('[data-fylq-act]');
      if (!btn || btn.disabled) return;
      const act = btn.getAttribute('data-fylq-act');
      const stat = bridge.getStatData() || {};
      const state = ensureWidgetState(stat);
      const fortunes = getActiveFortunesMap(stat);
      const charName = getTargetCharName();
      const heroName = String(unwrap(stat?.主角?.姓名) || '主角').trim();

      if (act === 'clear_pending') {
        bridge.clearPendingActions();
        bridge.notify('info', '已撤回本轮挂起的灵纹待办');
        render();
        return;
      }

      if (act === 'sync_pending_now') {
        const list = bridge.getPendingActions();
        const latest = list[list.length - 1];
        if (!latest) return;
        const combinedText = list
          .map((item, idx) => `${list.length > 1 ? `${idx + 1}. ` : ''}${item.text || item.summary || ''}`)
          .filter(Boolean)
          .join('\n');
        const combinedSummary =
          list.length > 1 ? `静默即时同步 ${list.length} 项灵纹待办` : latest.summary || '静默即时同步';
        bridge.clearPendingActions();
        await dispatchAction(
          {
            kind: latest.kind || 'sync_now',
            targetName: latest.targetName || charName,
            summary: combinedSummary,
            text: combinedText || latest.summary || '立即同步当前灵纹状态',
          },
          true
        );
        return;
      }

      if (act === 'open_engrave') {
        const src = fortunes.hasPainter ? '淫纹画家' : '淫纹刻印';
        openCrestCodexModal({
          mode: 'engrave',
          targetScope: 'char',
          targetName: charName,
          sourceFortune: src,
        });
        return;
      }

      if (act === 'open_user_engrave') {
        const hero = unwrap(stat?.主角) || {};
        if (!isFemaleEntity(hero?.性别, hero, false)) {
          bridge.notify('warning', '仅女修主角支持对自身铭刻常规淫纹');
          return;
        }
        const src = fortunes.hasPainter ? '淫纹画家' : '淫纹刻印';
        openCrestCodexModal({
          mode: 'engrave',
          targetScope: 'user',
          targetName: heroName,
          sourceFortune: src,
        });
        return;
      }

      if (act === 'open_forced_garment') {
        openCrestCodexModal({
          mode: 'forced_garment',
          targetScope: 'char',
          targetName: charName,
          slotIndex: Number(btn.getAttribute('data-slot-idx') || 0),
          sourceFortune: '强制着装',
          costLabel: '发动强制着装（无视常规门槛）',
        });
        return;
      }

      if (act === 'add_semen_mark') {
        saveWithRollbackSnapshot((draft) => {
          const key = `char::${charName}`;
          const rec = draft.contracts[key] || {
            targetName: charName,
            crests: [],
            semenMarks: 0,
            consecutiveOrgasms: 0,
            currentPartner: '',
            pleasurePercent: 0,
            pleasureState: '平静',
            sexCount: 0,
            orgasmCount: 0,
          };
          rec.semenMarks = Number(rec.semenMarks || 0) + 1;
          draft.contracts[key] = rec;
          return draft;
        });
        bridge.notify('success', `${charName} 体内精液印记 +1`);
        render();
        return;
      }

      if (act === 'add_love_orgasm') {
        saveWithRollbackSnapshot((draft) => {
          draft.heroState.consecutiveOrgasms = Number(draft.heroState.consecutiveOrgasms || 0) + 1;
          return draft;
        });
        bridge.notify('success', '采撷连续高潮爱液 +1');
        render();
        return;
      }

      if (act === 'semen_stack' || act === 'semen_replace') {
        openCrestCodexModal({
          mode: act,
          targetScope: 'char',
          targetName: charName,
          slotIndex: Number(btn.getAttribute('data-slot-idx') || 0),
          sourceFortune: '精液印记',
          costLabel: '10 枚精液印记',
        });
        return;
      }

      if (act === 'love_stack' || act === 'love_replace') {
        openCrestCodexModal({
          mode: act,
          targetScope: 'char',
          targetName: charName,
          slotIndex: Number(btn.getAttribute('data-slot-idx') || 0),
          sourceFortune: '爱液作画',
          costLabel: '连续高潮 3 次爱液',
        });
        return;
      }

      if (act === 'user_love_stack' || act === 'user_love_replace') {
        openCrestCodexModal({
          mode: act === 'user_love_stack' ? 'love_stack' : 'love_replace',
          targetScope: 'user',
          targetName: heroName,
          slotIndex: Number(btn.getAttribute('data-slot-idx') || 0),
          sourceFortune: '爱液作画',
          costLabel: '连续高潮 3 次爱液',
        });
        return;
      }

      if (act === 'semen_remove' || act === 'love_remove' || act === 'user_love_remove') {
        const targetScope = act === 'user_love_remove' ? 'user' : 'char';
        const targetLabel = targetScope === 'user' ? heroName : charName;
        const currentCrests =
          targetScope === 'user'
            ? Array.isArray(state.heroState?.crests)
              ? state.heroState.crests
              : []
            : Array.isArray(state.contracts?.[`char::${charName}`]?.crests)
              ? state.contracts[`char::${charName}`].crests
              : [];
        if (currentCrests.length === 0) {
          bridge.notify('warning', '当前没有可消除的常规淫纹');
          return;
        }
        const explicitIdxAttr = btn.getAttribute('data-slot-idx');
        if (currentCrests.length >= 2 && explicitIdxAttr == null) {
          openSlotRemoveModal({
            act,
            targetScope,
            targetName: targetLabel,
            crests: currentCrests,
          });
          return;
        }
        const targetIdx = explicitIdxAttr != null ? Number(explicitIdxAttr) : 0;
        await executeRemoveCrestSlot(act, targetScope, targetLabel, targetIdx);
        return;
      }

      if (act === 'issue_order') {
        const idx = Number(btn.getAttribute('data-slot-idx') || 0);
        const text = String(orderDraftBySlot[idx] || '').trim();
        if (!text) {
          bridge.notify('warning', '请先输入具体任务或敕令内容');
          return;
        }
        let crestTitle = '命令';
        saveWithRollbackSnapshot((draft) => {
          const rec = draft.contracts[`char::${charName}`];
          if (rec && rec.crests && rec.crests[idx]) {
            crestTitle = rec.crests[idx].crestName || '命令';
            const c = CREST_BY_ID.get(rec.crests[idx].crestId);
            rec.crests[idx].customParams = {
              ...(rec.crests[idx].customParams || {}),
              ...(c?.paramType === 'timedTask' ? { task: text } : { command: text }),
            };
          }
          return draft;
        });
        orderDraftBySlot[idx] = '';
        await dispatchAction({
          kind: 'issue_order',
          targetName: charName,
          summary: `对${charName}下达「${crestTitle}」敕令`,
          text: `催动「${charName}」身上的【${crestTitle}】淫纹下达敕令：「${text}」。对方受淫纹绝对法则支配，必须严格遵从执行。`,
        });
        return;
      }

      if (act === 'fire_trigger') {
        const idx = Number(btn.getAttribute('data-slot-idx') || 0);
        const num = btn.getAttribute('data-phrase-num') === '2' ? 2 : 1;
        const rec = state.contracts[`char::${charName}`];
        const sl = rec?.crests?.[idx];
        const phrase = num === 1 ? sl?.customParams?.phrase1 || '第一短句' : sl?.customParams?.phrase2 || '第二短句';
        const effectDesc = num === 1 ? '略微变得更加好色' : '略微变得更加服从';
        await dispatchAction({
          kind: 'fire_trigger',
          targetName: charName,
          summary: `对${charName}念出触发短句「${phrase}」`,
          text: `向「${charName}」轻声念出【触发】淫纹绑定的短句「${phrase}」，引动灵纹微震，使其${effectDesc}。`,
        });
        return;
      }

      if (act === 'user_issue_order') {
        const idx = Number(btn.getAttribute('data-slot-idx') || 0);
        const text = String(heroOrderDraftBySlot[idx] || '').trim();
        if (!text) {
          bridge.notify('warning', '请先输入自身任务或敕令内容');
          return;
        }
        let crestTitle = '命令';
        saveWithRollbackSnapshot((draft) => {
          const hs = draft.heroState;
          if (hs && Array.isArray(hs.crests) && hs.crests[idx]) {
            crestTitle = hs.crests[idx].crestName || '命令';
            const c = CREST_BY_ID.get(hs.crests[idx].crestId);
            hs.crests[idx].customParams = {
              ...(hs.crests[idx].customParams || {}),
              ...(c?.paramType === 'timedTask' ? { task: text } : { command: text }),
            };
          }
          return draft;
        });
        heroOrderDraftBySlot[idx] = '';
        await dispatchAction({
          kind: 'user_issue_order',
          targetName: heroName,
          summary: `${heroName}为自身设定「${crestTitle}」敕令`,
          text: `女主「${heroName}」催动自身铭刻的【${crestTitle}】淫纹并立下敕令：「${text}」。受灵纹绝对法则反制，自身身心必须严格遵从执行。`,
        });
        return;
      }

      if (act === 'user_fire_trigger') {
        const idx = Number(btn.getAttribute('data-slot-idx') || 0);
        const num = btn.getAttribute('data-phrase-num') === '2' ? 2 : 1;
        const sl = state.heroState?.crests?.[idx];
        const phrase = num === 1 ? sl?.customParams?.phrase1 || '第一短句' : sl?.customParams?.phrase2 || '第二短句';
        const effectDesc = num === 1 ? '略微变得更加好色' : '略微变得更加服从';
        await dispatchAction({
          kind: 'user_fire_trigger',
          targetName: heroName,
          summary: `触发${heroName}自身短句「${phrase}」`,
          text: `女主「${heroName}」听闻或低念自身【触发】淫纹绑定的短句「${phrase}」，自身绯纹骤然发烫微震，心神与道躯不由自主地${effectDesc}。`,
        });
        return;
      }

      if (act === 'toggle_curse_irrigation') {
        saveWithRollbackSnapshot((draft) => {
          draft.heroState.curseIrrigatedToday = !draft.heroState.curseIrrigatedToday;
          return draft;
        });
        bridge.notify('info', '已更新淫纹诅咒今日阳精灌溉状态');
        render();
        return;
      }

      if (act === 'sync_resonance') {
        await dispatchAction({
          kind: 'sync_resonance',
          targetName: heroName,
          summary: '感应淫纹共鸣灵网（同步持纹女修状态）',
          text: '催动「淫纹共鸣」感应当前所有身怀淫纹或淫纹诅咒的女修，在侧车回传她们最新的交合对象（currentPartner）、性爱快感百分比（pleasurePercent）与状态简评（pleasureState）。',
        });
        return;
      }

      if (act === 'share_pleasure') {
        const resTarget = String(btn.getAttribute('data-res-target') || '').trim();
        await dispatchAction({
          kind: 'share_pleasure',
          targetName: resTarget,
          summary: `与${resTarget}共享性爱快感`,
          text: `女主催动「淫纹共鸣」与持纹女修「${resTarget}」建立感官同频，实时共享对方此刻交合与高潮时的全部快感与春潮震颤。`,
        });
        return;
      }

      if (act === 'remote_union') {
        const resTarget = String(btn.getAttribute('data-res-target') || '').trim();
        const partner = String(btn.getAttribute('data-res-partner') || '').trim();
        await dispatchAction({
          kind: 'remote_union',
          targetName: resTarget,
          partner,
          summary: partner
            ? `借${resTarget}灵纹与「${partner}」隔空交合`
            : `向${resTarget}发起淫纹共鸣隔空交合`,
          text: partner
            ? `女主催动「淫纹共鸣」，借由持纹女修「${resTarget}」小腹灵纹的跨空间通道，直接与「${resTarget}」当前的交合对象「${partner}」展开隔空交合，同步承接阳精与快感冲击。`
            : `女主催动「淫纹共鸣」连结持纹女修「${resTarget}」，以灵纹远程感应并展开隔空交合共鸣。`,
        });
        return;
      }

      if (act === 'add_bloodline') {
        const name = bloodlineDraftName.trim();
        if (!name) {
          bridge.notify('warning', '请填写受血脉污染的男修姓名');
          return;
        }
        const role = bloodlineDraftRole.trim() || '受染男修';
        saveWithRollbackSnapshot((draft) => {
          const exists = draft.bloodlineTargets.findIndex((b) => b.targetName === name);
          const item = {
            targetName: name,
            realmOrRole: role,
            note: '血脉已染淫纹烙印，后裔世世臣服',
            updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          };
          if (exists >= 0) draft.bloodlineTargets[exists] = item;
          else draft.bloodlineTargets.push(item);
          return draft;
        });
        bloodlineDraftName = '';
        bloodlineDraftRole = '';
        bridge.notify('success', `已登记血脉污染作用对象：${name}`);
        render();
        return;
      }

      if (act === 'remove_bloodline') {
        const idx = Number(btn.getAttribute('data-bl-idx'));
        saveWithRollbackSnapshot((draft) => {
          if (Number.isFinite(idx) && idx >= 0 && idx < draft.bloodlineTargets.length) {
            draft.bloodlineTargets.splice(idx, 1);
          }
          return draft;
        });
        render();
      }
    };

    rootEl.addEventListener('click', onRootClick);
    render();
    rootEl.__fylqRender = render;
    rootEl.__fylqUpdate = (nextBridge, nextCtx) => {
      if (nextBridge) bridge = nextBridge;
      if (nextCtx && typeof nextCtx === 'object') liveCtx = nextCtx;
      render();
    };

    return () => {
      rootEl.removeEventListener('click', onRootClick);
      delete rootEl.__fylqUpdate;
      delete rootEl.__fylqRender;
    };
  },

  update(rootEl, nextBridge, nextCtx) {
    if (typeof rootEl?.__fylqUpdate === 'function') {
      rootEl.__fylqUpdate(nextBridge, nextCtx);
    } else if (typeof rootEl?.__fylqRender === 'function') {
      rootEl.__fylqRender();
    }
  },
};
