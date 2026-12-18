/**
 * 《道渊 5.5》复合气运二级菜单插件：道躯玉牒（Char + 女修 User 双端标准单文件 ES Module）
 *
 * 特性：
 *  - 零外部 npm/TS 依赖，纯浏览器原生 ES6+ `export default { ... }`，可直接拖入 daoyuan-qiyun 挂载仓
 *  - 严格门控：
 *      1. 复合气运 AND 门控（兼容 `真·` 进阶气运且排除被压制）：好感度显示 + 弱点看破 + 弱点识破
 *      2. 主角为男性时额外要求激活 调教宗师；右栏 User 端永不挂载（仅左栏在场女修可见，严格排除男性角色与灵宠）
 *      3. 主角为女性时无需 调教宗师，左栏在场女修与右栏女修主角双端同开，且右栏女修主角额外呈现「怀孕次数 / 孕育状态」
 *      4. 显式声明 supersedeBuiltin: false，100% 保留原卡内置「好感度显示」星轨与「灵眸锁穴」面板
 *      5. 区分 UI 侧 (char/user) 与提示词编译全局侧 (prompt)：男主集齐 4 气运且有可析女修时 prompt 侧正常解锁
 *  - 视觉全面继承宿主 `--nyp-*` 四套深浅主题令牌（含浅色宣纸与深色松烟/曜石/青玉/合欢），移动端全层级禁用 backdrop-filter
 *  - 窄栏采用「总览铭牌 + 4 子标签（部位开发 / 秘戏法器 / 调教经历 / 解锁玩法）」，大屏通过 bridge.openSubModal 双栏全览
 *  - 仅对工坊沙盒预设角色展示示例档案，新角色一律呈现干净空态待扫描；私有隔离存储零污染 stat_data，支持幂等楼层回滚
 */
export default {
  id: 'daoqu-yudie',
  version: '1.0.5',
  title: '道躯玉牒',
  icon: '玉',
  side: 'both',
  matchMode: 'all',
  matchFortunes: ['好感度显示', '弱点看破', '弱点识破'],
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
    const hasAnyEligibleFemale = (stat) => {
      if (isFemale(stat?.主角?.性别, stat?.主角, false)) return true;
      for (const bucketKey of ['道侣', '人物']) {
        const bucket = unwrap(stat?.[bucketKey]);
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [k, v] of Object.entries(bucket)) {
          if (!k || k.startsWith('$') || !v || typeof v !== 'object') continue;
          const entry = unwrap(v);
          if (isFemale(entry?.性别, entry, bucketKey === '道侣')) return true;
        }
      }
      return false;
    };

    const side = String(ctx?.side || 'prompt');
    const heroIsFemale = isFemale(ctx?.heroGender, ctx?.statData?.主角, false);

    // 1. 性别与目标硬过滤（即便开启沙盒强制解锁预览，男主右栏 / 男性NPC / 灵宠依然严禁显示）
    if (side === 'user') {
      if (!heroIsFemale) return false;
    } else if (side === 'char') {
      if (ctx?.isSpiritPet) return false;
      if (ctx?.charData || ctx?.charName || ctx?.charGender) {
        const daoLvBucket = unwrap(ctx?.statData?.道侣);
        const isDaoLvChar = Boolean(
          ctx?.charName &&
            daoLvBucket &&
            typeof daoLvBucket === 'object' &&
            Object.prototype.hasOwnProperty.call(daoLvBucket, ctx.charName)
        );
        if (!isFemale(ctx?.charGender, ctx?.charData, isDaoLvChar)) return false;
      } else if (!hasAnyEligibleFemale(ctx?.statData)) {
        return false;
      }
    } else {
      // side === 'prompt'：提示词编译、即时扫描与独立提示词面板解锁态检查
      if (!hasAnyEligibleFemale(ctx?.statData)) return false;
    }

    // 2. 复合气运条件（沙盒开启 debugForceUnlock 时跳过气运数量校验）
    if (ctx?.debugForceUnlock) return true;
    const activeFn = typeof ctx?.isFortuneActive === 'function' ? ctx.isFortuneActive : () => false;
    const baseOk =
      activeFn('好感度显示') && activeFn('弱点看破') && activeFn('弱点识破');
    if (!baseOk) return false;

    // 主角为男性时必须额外激活 调教宗师（兼容 真·调教宗师）；主角为女性时仅需上述三项
    if (!heroIsFemale && !activeFn('调教宗师')) {
      return false;
    }
    return true;
  },

  css: `
    .dyw-dqyd,
    .dyw-dqyd *,
    .dyw-dqyd-modal,
    .dyw-dqyd-modal * {
      box-sizing: border-box;
      min-width: 0;
      max-width: 100%;
    }

    /* 桌面端宽幅玉牒子模态框尺寸（显式双端类，零裸 @media） */
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"] .nyp-widget-submodal-card,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"] .nyp-widget-submodal-card,
    .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"][data-dqyd-mode="desktop"] .nyp-widget-submodal-card {
      width: min(96%, 900px);
      max-width: 900px;
      height: min(90%, 660px);
      max-height: 90%;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"] .nyp-widget-submodal-body,
    .is-desktop-mode .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"] .nyp-widget-submodal-body,
    .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"][data-dqyd-mode="desktop"] .nyp-widget-submodal-body {
      padding: 12px 14px 14px;
      overflow-y: auto;
      overflow-x: hidden;
    }

    /* 移动端全层级禁用 backdrop-filter，保证流畅滚动与 6/6 护栏合规 */
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"],
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"],
    .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"][data-dqyd-mode="mobile"] {
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      background: rgba(6, 12, 11, 0.86);
    }
    .nyp-wrap.is-mobile-mode ~ .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"] .nyp-widget-submodal-card,
    .is-mobile-mode .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"] .nyp-widget-submodal-card,
    .nyp-widget-submodal-mask[data-widget-submodal="daoqu-yudie"][data-dqyd-mode="mobile"] .nyp-widget-submodal-card {
      width: min(94%, 520px);
      max-height: 92%;
    }

    /* 主容器：全面继承宿主 --nyp-* 四套深浅主题令牌，零横向溢出 */
    .dyw-dqyd {
      width: 100%;
      max-width: 100%;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px;
      border-radius: 10px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.34));
      background: linear-gradient(168deg, var(--nyp-bg1, #12211e) 0%, var(--nyp-bg2, #192c28) 100%);
      color: var(--nyp-ivory, #eef2ec);
      font-size: 12.5px;
      line-height: 1.55;
      overflow-x: hidden;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd.is-modal-host {
      padding: 0;
      border: none;
      background: transparent;
      gap: 12px;
    }

    /* 顶部玉牒标题行与众女快切栏 */
    .dyw-dqyd-head {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.22));
    }
    .dyw-dqyd-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      flex: 1 1 140px;
      min-width: 0;
    }
    .dyw-dqyd-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 15px;
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
      letter-spacing: 0.04em;
      line-height: 1.3;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-subtitle {
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      font-variant-numeric: tabular-nums;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-head-ops {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      max-width: 100%;
    }

    /* 按钮统一自适应折行、高可读与触控热区 */
    .dyw-dqyd-btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 32px;
      padding: 4px 10px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.34));
      background: var(--nyp-card, rgba(15, 29, 26, 0.76));
      color: var(--nyp-ivory, #eef2ec);
      font-size: 12px;
      font-weight: 600;
      line-height: 1.25;
      white-space: normal;
      text-align: center;
      word-break: break-word;
      overflow-wrap: anywhere;
      flex: 0 1 auto;
      touch-action: manipulation;
      transition: border-color 160ms ease-out, color 160ms ease-out, background 160ms ease-out;
    }
    .dyw-dqyd-btn:hover:not([disabled]) {
      border-color: var(--nyp-gold, #e6cb94);
      color: var(--nyp-gold, #e6cb94);
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.14));
    }
    .dyw-dqyd-btn.is-primary {
      border-color: var(--nyp-gold, #e6cb94);
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.16));
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-btn.is-jade {
      border-color: var(--nyp-jade, #5ad2ba);
      color: var(--nyp-jade, #5ad2ba);
    }
    .dyw-dqyd-btn[disabled] {
      opacity: 0.48;
      cursor: default;
    }
    .is-mobile-mode .dyw-dqyd-btn {
      min-height: 40px;
      padding: 6px 12px;
    }

    /* 在场众女快切条（可交互按钮组，自适应折行零横向溢出） */
    .dyw-dqyd-roster {
      width: 100%;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      overflow-x: hidden;
      padding-bottom: 2px;
    }
    .dyw-dqyd-roster-btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 30px;
      padding: 4px 10px;
      border-radius: 7px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(15, 29, 26, 0.64));
      color: var(--nyp-muted, #9eb5b0);
      font-size: 12px;
      font-weight: 600;
      white-space: normal;
      text-align: center;
      word-break: break-word;
      overflow-wrap: anywhere;
      flex: 0 1 auto;
      touch-action: manipulation;
      transition: border-color 150ms ease-out, color 150ms ease-out, background 150ms ease-out;
    }
    .dyw-dqyd-roster-btn:hover {
      color: var(--nyp-ivory, #eef2ec);
      border-color: var(--nyp-border, rgba(198, 174, 126, 0.48));
    }
    .dyw-dqyd-roster-btn.is-active {
      border-color: var(--nyp-gold, #e6cb94);
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.16));
      color: var(--nyp-gold, #e6cb94);
    }
    .is-mobile-mode .dyw-dqyd-roster-btn {
      min-height: 38px;
      padding: 6px 11px;
    }

    /* 扫描指令栏（输入框满宽独立成行，彻底消除窄栏溢出） */
    .dyw-dqyd-scanbar {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      overflow-x: hidden;
    }
    .dyw-dqyd-focus-inp {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      flex: 1 1 100%;
      min-height: 34px;
      padding: 5px 10px;
      border-radius: 7px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.28));
      background: var(--nyp-card, rgba(10, 20, 18, 0.72));
      color: var(--nyp-ivory, #eef2ec);
      font-size: 12px;
      font-family: inherit;
      outline: none;
    }
    .dyw-dqyd-focus-inp::placeholder {
      color: var(--nyp-muted, #9eb5b0);
      opacity: 0.78;
    }
    .dyw-dqyd-focus-inp:focus {
      border-color: var(--nyp-gold, #e6cb94);
    }
    .is-mobile-mode .dyw-dqyd-focus-inp {
      min-height: 40px;
    }

    /* 总览铭牌：单层平面结构 + 细描边（无厚左边框、无卡片套娃） */
    .dyw-dqyd-plaque {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 9px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.3));
      background: var(--nyp-card, rgba(14, 27, 25, 0.72));
      overflow-x: hidden;
    }
    .dyw-dqyd-plaque-top {
      width: 100%;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px 8px;
      flex-wrap: wrap;
    }
    .dyw-dqyd-target-name {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 15px;
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-tier-text {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--nyp-lust, #f28da8);
      font-variant-numeric: tabular-nums;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-meta-line {
      width: 100%;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 6px;
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      line-height: 1.45;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-meta-line strong {
      color: var(--nyp-ivory, #eef2ec);
      font-weight: 600;
    }
    .dyw-dqyd-sep {
      opacity: 0.45;
    }

    /* 核心四维数值网格（自适应弹性列数 + 等宽数字对齐） */
    .dyw-dqyd-kpi-grid {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 108px), 1fr));
      gap: 8px;
      padding-top: 6px;
      border-top: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.18));
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask .dyw-dqyd.is-modal-host .dyw-dqyd-kpi-grid,
    .is-desktop-mode .dyw-dqyd.is-modal-host .dyw-dqyd-kpi-grid,
    .dyw-dqyd.is-modal-host.is-desktop-mode .dyw-dqyd-kpi-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .dyw-dqyd-kpi {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 8px;
      border-radius: 6px;
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.08));
      overflow-x: hidden;
    }
    .dyw-dqyd-kpi-lbl {
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
    }
    .dyw-dqyd-kpi-val {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--nyp-ivory, #eef2ec);
      font-variant-numeric: tabular-nums;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-kpi-val.is-gold {
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-kpi-val.is-lust {
      color: var(--nyp-lust, #f28da8);
    }
    .dyw-dqyd-kpi-val.is-jade {
      color: var(--nyp-jade, #5ad2ba);
    }
    .dyw-dqyd-kpi-val.is-violet {
      color: var(--nyp-violet, #b29df2);
    }

    /* 女修主角专属怀孕次数横栏 */
    .dyw-dqyd-preg-bar {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px 8px;
      flex-wrap: wrap;
      padding: 7px 10px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(242, 141, 168, 0.36));
      background: var(--nyp-topbar-bg, rgba(242, 141, 168, 0.1));
      font-size: 12.5px;
    }
    .dyw-dqyd-preg-title {
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-preg-val {
      font-weight: 700;
      color: var(--nyp-lust, #f28da8);
      font-variant-numeric: tabular-nums;
    }

    /* 窄栏 4 子标签分段控制器（弹性网格防极窄栏溢出，宽屏模态下展开为 4 列） */
    .dyw-dqyd-tabs {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 84px), 1fr));
      gap: 4px;
      padding: 4px;
      border-radius: 8px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(10, 20, 18, 0.65));
      overflow-x: hidden;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask .dyw-dqyd.is-modal-host .dyw-dqyd-tabs,
    .is-desktop-mode .dyw-dqyd.is-modal-host .dyw-dqyd-tabs,
    .dyw-dqyd.is-modal-host.is-desktop-mode .dyw-dqyd-tabs {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .dyw-dqyd-tab {
      cursor: pointer;
      min-width: 0;
      min-height: 32px;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--nyp-muted, #9eb5b0);
      font-size: 12px;
      font-weight: 600;
      line-height: 1.25;
      white-space: normal;
      text-align: center;
      word-break: break-word;
      overflow-wrap: anywhere;
      touch-action: manipulation;
      transition: background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out;
    }
    .dyw-dqyd-tab:hover {
      color: var(--nyp-ivory, #eef2ec);
    }
    .dyw-dqyd-tab.is-active {
      border-color: var(--nyp-gold, #e6cb94);
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.16));
      color: var(--nyp-gold, #e6cb94);
    }
    .is-mobile-mode .dyw-dqyd-tab {
      min-height: 40px;
    }

    /* 三大灵枢特写（描金几何纹章 SVG） */
    .dyw-dqyd-highlights {
      width: 100%;
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask .dyw-dqyd.is-modal-host .dyw-dqyd-highlights,
    .is-desktop-mode .dyw-dqyd.is-modal-host .dyw-dqyd-highlights,
    .dyw-dqyd.is-modal-host.is-desktop-mode .dyw-dqyd-highlights {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .dyw-dqyd-hl-card {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(14, 27, 25, 0.68));
      overflow-x: hidden;
    }
    .dyw-dqyd-hl-emblem {
      flex: 0 0 38px;
      width: 38px;
      height: 38px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.3));
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.08));
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-hl-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .dyw-dqyd-hl-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 13px;
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
      line-height: 1.3;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-hl-cap {
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      line-height: 1.4;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    /* 部位筛选栏 */
    .dyw-dqyd-filter-row {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .dyw-dqyd-filter-btn {
      cursor: pointer;
      min-height: 28px;
      padding: 3px 9px;
      border-radius: 6px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      background: transparent;
      color: var(--nyp-muted, #9eb5b0);
      font-size: 12px;
      font-weight: 600;
      white-space: normal;
      text-align: center;
      word-break: break-word;
      overflow-wrap: anywhere;
      touch-action: manipulation;
    }
    .dyw-dqyd-filter-btn.is-active {
      border-color: var(--nyp-jade, #5ad2ba);
      background: var(--nyp-topbar-bg, rgba(90, 210, 186, 0.12));
      color: var(--nyp-jade, #5ad2ba);
    }
    .is-mobile-mode .dyw-dqyd-filter-btn {
      min-height: 36px;
    }

    /* 九大细分部位列表 */
    .dyw-dqyd-part-list {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 0;
      border-radius: 9px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(14, 27, 25, 0.68));
      overflow: hidden;
    }
    .dyw-dqyd-part-row {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 9px 11px;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.14));
      overflow-x: hidden;
    }
    .dyw-dqyd-part-row:last-child {
      border-bottom: none;
    }
    .dyw-dqyd-part-head {
      width: 100%;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 8px;
      flex-wrap: wrap;
    }
    .dyw-dqyd-part-name {
      font-size: 13px;
      font-weight: 700;
      color: var(--nyp-ivory, #eef2ec);
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-part-metrics {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 6px;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      white-space: normal;
    }
    .dyw-dqyd-part-lv {
      color: var(--nyp-gold, #e6cb94);
      font-weight: 700;
    }
    .dyw-dqyd-part-pct {
      color: var(--nyp-ivory, #eef2ec);
      font-weight: 700;
    }
    .dyw-dqyd-part-state {
      font-weight: 600;
      color: var(--nyp-jade, #5ad2ba);
    }
    .dyw-dqyd-part-state.is-high {
      color: var(--nyp-lust, #f28da8);
    }
    .dyw-dqyd-part-state.is-mid {
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-bar-track {
      width: 100%;
      height: 5px;
      border-radius: 999px;
      background: var(--nyp-topbar-bg, rgba(198, 174, 126, 0.16));
      overflow: hidden;
    }
    .dyw-dqyd-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, var(--nyp-jade, #5ad2ba) 0%, var(--nyp-gold, #e6cb94) 65%, var(--nyp-lust, #f28da8) 100%);
    }
    .dyw-dqyd-part-comment {
      font-size: 12.5px;
      color: var(--nyp-muted, #9eb5b0);
      line-height: 1.5;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    /* 通用区块容器（法器 / 经历 / 玩法） */
    .dyw-dqyd-section {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 9px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.24));
      background: var(--nyp-card, rgba(14, 27, 25, 0.68));
      overflow-x: hidden;
    }
    .dyw-dqyd-sec-head {
      width: 100%;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px 8px;
      flex-wrap: wrap;
      padding-bottom: 5px;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.16));
    }
    .dyw-dqyd-sec-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 13.5px;
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-sec-count {
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      font-variant-numeric: tabular-nums;
    }

    /* 法器与玩法条目列表 */
    .dyw-dqyd-item-list {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .dyw-dqyd-item-row {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.12));
    }
    .dyw-dqyd-item-row:last-child {
      padding-bottom: 0;
      border-bottom: none;
    }
    .dyw-dqyd-item-top {
      width: 100%;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 8px;
      flex-wrap: wrap;
    }
    .dyw-dqyd-item-name {
      font-size: 13px;
      font-weight: 700;
      color: var(--nyp-ivory, #eef2ec);
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-item-meta {
      font-size: 12px;
      color: var(--nyp-gold, #e6cb94);
      font-weight: 600;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-item-desc {
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      line-height: 1.5;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    /* 分类经验计数账本（自适应等宽对齐，拒绝杂乱文本墙与横向溢出） */
    .dyw-dqyd-exp-group {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .dyw-dqyd-exp-gtitle {
      font-size: 12px;
      font-weight: 700;
      color: var(--nyp-jade, #5ad2ba);
      margin-top: 2px;
    }
    .dyw-dqyd-exp-grid {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 112px), 1fr));
      gap: 4px 12px;
    }
    .dyw-dqyd-exp-cell {
      width: 100%;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 2px 6px;
      padding: 3px 0;
      border-bottom: 1px dotted var(--nyp-topbar-border, rgba(198, 174, 126, 0.18));
      font-size: 12px;
    }
    .dyw-dqyd-exp-k {
      color: var(--nyp-muted, #9eb5b0);
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-exp-v {
      color: var(--nyp-ivory, #eef2ec);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    /* 大屏玉牒双栏网格 */
    .dyw-dqyd-modal-cols {
      width: 100%;
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
      align-items: start;
    }
    .nyp-wrap.is-desktop-mode ~ .nyp-widget-submodal-mask .dyw-dqyd-modal-cols,
    .is-desktop-mode .dyw-dqyd-modal-cols,
    .dyw-dqyd.is-modal-host.is-desktop-mode .dyw-dqyd-modal-cols {
      grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    }
    .dyw-dqyd-modal-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }

    /* 空状态（未扫描新角色） */
    .dyw-dqyd-empty {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 20px 14px;
      border-radius: 9px;
      border: 1px dashed var(--nyp-border, rgba(198, 174, 126, 0.34));
      background: var(--nyp-card, rgba(14, 27, 25, 0.56));
      text-align: center;
      overflow-x: hidden;
    }
    .dyw-dqyd-empty-title {
      font-family: "Noto Serif SC", "Songti SC", serif;
      font-size: 14px;
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-empty-desc {
      font-size: 12.5px;
      color: var(--nyp-muted, #9eb5b0);
      max-width: 36ch;
      line-height: 1.55;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    /* 宿主通道状态条与下轮待办挂起提示 */
    .dyw-dqyd-mode-bar {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      padding: 6px 9px;
      border-radius: 7px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.28));
      background: var(--nyp-card, rgba(14, 27, 25, 0.64));
      overflow-x: hidden;
    }
    .dyw-dqyd-mode-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.35;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--nyp-border, rgba(198, 174, 126, 0.34));
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-mode-badge.is-main {
      color: var(--nyp-jade, #78d2ad);
      background: rgba(94, 194, 152, 0.14);
      border-color: rgba(120, 210, 173, 0.45);
    }
    .dyw-dqyd-mode-badge.is-extra {
      color: var(--nyp-gold, #e6cb94);
      background: rgba(212, 176, 106, 0.16);
      border-color: rgba(212, 176, 106, 0.5);
    }
    .dyw-dqyd-mode-note {
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-tier-group {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      max-width: 100%;
    }
    .dyw-dqyd-tier-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--nyp-muted, #9eb5b0);
    }
    .dyw-dqyd-tier-btn {
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 26px;
      padding: 2px 8px;
      border-radius: 6px;
      border: 1px solid var(--nyp-topbar-border, rgba(198, 174, 126, 0.28));
      background: var(--nyp-card, rgba(10, 20, 18, 0.6));
      color: var(--nyp-muted, #9eb5b0);
      font-size: 12px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.25;
      white-space: normal;
      word-break: break-word;
      overflow-wrap: anywhere;
      touch-action: manipulation;
      transition: border-color 150ms ease-out, color 150ms ease-out, background 150ms ease-out;
    }
    .dyw-dqyd-tier-btn:hover {
      color: var(--nyp-ivory, #eef2ec);
      border-color: var(--nyp-gold, #e6cb94);
    }
    .dyw-dqyd-tier-btn.is-active {
      border-color: var(--nyp-jade, #78d2ad);
      background: rgba(94, 194, 152, 0.18);
      color: var(--nyp-jade, #78d2ad);
    }
    .is-mobile-mode .dyw-dqyd-tier-btn {
      min-height: 36px;
      padding: 4px 10px;
    }
    .dyw-dqyd-pending-bar {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding: 7px 10px;
      border-radius: 7px;
      border: 1px solid rgba(120, 210, 173, 0.48);
      background: rgba(94, 194, 152, 0.12);
      overflow-x: hidden;
    }
    .dyw-dqyd-pending-text {
      flex: 1 1 180px;
      min-width: 0;
      font-size: 12px;
      font-weight: 600;
      color: var(--nyp-jade, #78d2ad);
      line-height: 1.45;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-btn-row {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    /* MVU 实时动态态势条（与原秘戏法器穿戴独立并存） */
    .dyw-dqyd-live-strip {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px 9px;
      border-radius: 7px;
      border: 1px solid rgba(120, 210, 173, 0.3);
      background: rgba(94, 194, 152, 0.08);
      overflow-x: hidden;
    }
    .dyw-dqyd-live-row {
      width: 100%;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 6px;
      font-size: 12px;
      line-height: 1.45;
      color: var(--nyp-muted, #9eb5b0);
      font-variant-numeric: tabular-nums;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-live-row strong {
      color: var(--nyp-ivory, #eef2ec);
      font-weight: 600;
    }
    .dyw-dqyd-live-kicker {
      font-size: 12px;
      font-weight: 700;
      color: var(--nyp-jade, #78d2ad);
    }

    /* 分批微队列实时进度条与停止按钮 */
    .dyw-dqyd-batch-bar {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding: 7px 10px;
      border-radius: 7px;
      border: 1px solid rgba(230, 203, 148, 0.5);
      background: rgba(212, 176, 106, 0.14);
      overflow-x: hidden;
    }
    .dyw-dqyd-batch-text {
      flex: 1 1 180px;
      min-width: 0;
      font-size: 12px;
      font-weight: 700;
      color: var(--nyp-gold, #e6cb94);
      font-variant-numeric: tabular-nums;
      line-height: 1.45;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .dyw-dqyd-btn.is-danger {
      border-color: rgba(235, 110, 110, 0.58);
      background: rgba(208, 72, 72, 0.22);
      color: #ffd0d0;
    }
    .dyw-dqyd-btn.is-danger:hover:not(:disabled) {
      border-color: rgba(245, 130, 130, 0.85);
      background: rgba(208, 72, 72, 0.34);
    }

    /* 底部提示条 */
    .dyw-dqyd-foot-note {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      font-size: 12px;
      color: var(--nyp-muted, #9eb5b0);
      padding-top: 4px;
    }
  `,

  promptSpec: {
    role: 'system',
    triggerMode: 'when_unlocked',
    injectMode: 'protocol_merge',
    scope: 'both',
    depth: 1,
    template: [
      '【道躯玉牒 · 玄牝灵枢系统解析法则（紧凑元组省流与防截断规范）】',
      '你当前正在为《道渊 5.5》维护「{{widget_title}}（{{widget_id}}）」系统玉牒。',
      '请严格遵守以下触发、省流与防截断铁律（0 废话、绝不挤占主对话字数）：',
      '1. 【点名扫描必出紧凑全卷】若下方「本轮待结算扫描指令」非空，仅输出本轮被点名角色（随AI直出按档位 1/3/6 人，额外API 每批最多 2 人）的完整 9 部位紧凑元组（`parts` 键：throat/chest/armpit/navel/clitoris/vagina/womb/limbs/anus，值为 `[开发度0-100, "<=25字简评"]`），严禁越界输出未点名角色。',
      '2. 【无点名时仅亲密变动增量输出】若本轮无点名扫描指令，**仅当本轮最新剧情实际发生了亲密接触、双修、调教、秘戏法器穿戴或孕育状态变化时**，才增量输出所涉女修的 `reports` 更新。',
      '3. 【日常剧情严格 0 输出省流】若本轮仅为日常跑图、宗门议事、炼丹战斗、清谈等无亲密变动剧情，且无点名扫描指令，**严禁输出 `daoqu-yudie` 字段（保持 0 输出 Token 消耗，绝不挤占主对话字数）**！',
      '4. 【紧凑元组压缩与空项省略】全通道统一使用紧凑元组 `"parts":{"throat":[开发度,"<=25字简评"],...}`（省略固定 label/group/level/stateTag，前端自动无损推算）；对尚无亲密经历的角色可直接省略全为 0 或空的 `toys / experienceCounters / trainingLogs / unlockedPlays / cravings / servicePrefs`，绝不编造虚假经历；当解析对象为女修主角本人（side === user）时，须如实填报 `pregnancyCount` 与 `pregnancyStatus`。',
      '5. 当前宿主输出通道与最新 MVU 动态变量快照：{{widget_context}}',
      '6. 本轮待结算扫描指令：{{widget_pending}}',
      '7. 回传紧凑 JSON 规范：{{widget_schema}}',
    ].join('\n'),
    schemaHint:
      '{"reports":{"char::名或user::名":{"targetName":"名","side":"char","tierLevel":2,"tierTitle":"二阶·初融","sensitivityScore":55,"arousalCurrent":360,"erosionScore":42,"chastityMark":"完好","bodyFigure":"纤柔","equippedSummary":"无","pregnancyCount":0,"pregnancyStatus":"未孕","parts":{"throat":[45,"<=25字简评"],"chest":[50,"..."],"armpit":[20,"..."],"navel":[30,"..."],"clitoris":[55,"..."],"vagina":[48,"..."],"womb":[35,"..."],"limbs":[40,"..."],"anus":[10,"..."]},"toys":{"equipped":[],"history":[]},"experienceCounters":{},"trainingLogs":[],"unlockedPlays":[]}}}',
    buildContext(bridge) {
      const stat = bridge?.getStatData?.() || {};
      const state = bridge?.getWidgetState?.() || {};
      const uiSettings = bridge?.getUiSettings?.() || {};
      const rawBatch = Number(uiSettings?.mainChatBatchSize ?? state?.mainChatBatchSize);
      const mainBatchSize = rawBatch === 1 || rawBatch === 6 ? rawBatch : 3;
      const outputMode = bridge?.getOutputMode?.() === 'extra-api' ? 'extra-api' : 'main-chat';
      const channelLabel =
        outputMode === 'extra-api'
          ? '⚡ 额外API（独立侧车分批自动解析 · 紧凑元组）'
          : `✦ 随AI直出（主对话正文破限随出 · 每轮最多${mainBatchSize}人 · 紧凑元组）`;
      const unwrap = (v) =>
        Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
      const cleanStr = (v, maxLen = 48) => {
        const s = String(unwrap(v) ?? '').trim();
        if (!s || s === '未知' || s === '无') return '';
        return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
      };
      const isFemale = (g, obj, isDaoLv = false) => {
        const s = String(unwrap(g) || unwrap(obj?.性别) || '').trim();
        if (s) {
          if (s.includes('女') || s.includes('雌') || s.includes('坤')) return true;
          if (s.includes('男') || s.includes('雄') || s.includes('乾')) return false;
        }
        if (
          /性转女|女体|化女/.test(
            `${String(unwrap(obj?.状态) || '')} ${String(unwrap(obj?.外观) || '')} ${String(unwrap(obj?.描述) || '')}`
          )
        ) {
          return true;
        }
        if (isDaoLv && (!s || s === '未知')) return true;
        return false;
      };
      const summarizeRecordKeys = (rawMap, limit = 6, withQty = false) => {
        const obj = unwrap(rawMap);
        if (!obj || typeof obj !== 'object') return '';
        const items = [];
        for (const [k, v] of Object.entries(obj)) {
          if (!k || k.startsWith('$') || !v || typeof v !== 'object') continue;
          const entry = unwrap(v);
          if (withQty) {
            const qty = unwrap(entry?.数量);
            items.push(qty !== undefined ? `${k}×${qty}` : k);
          } else {
            const st = cleanStr(entry?.状态, 12);
            items.push(st && st !== '正常' ? `${k}(${st})` : k);
          }
          if (items.length >= limit) break;
        }
        return items.join('、');
      };

      const hero = unwrap(stat?.主角) || {};
      const heroName = String(unwrap(hero?.姓名) || '主角').trim();
      const heroGender = String(unwrap(hero?.性别) || '未知').trim();
      const heroRealm = String(unwrap(hero?.境界) || '未知').trim();
      const reports = state?.reports && typeof state.reports === 'object' ? state.reports : {};
      const queuedList = Array.isArray(state?.queuedMainTargets) ? state.queuedMainTargets : [];

      const targets = [];
      if (isFemale(heroGender, hero, false)) {
        const tKey = `user::${heroName}`;
        const rep = reports[tKey];
        const heroParts = [
          `境界:${heroRealm}`,
          `状态:${String(unwrap(hero?.状态) || '无异常').trim()}`,
          `衣着:${String(unwrap(hero?.衣着) || '未知').trim()}`,
        ];
        const appear = [cleanStr(hero?.容貌, 24), cleanStr(hero?.身形, 24)].filter(Boolean).join('/');
        if (appear) heroParts.push(`容貌身形:${appear}`);
        const vital = unwrap(hero?.精血);
        const sense = unwrap(hero?.神识);
        const heart = unwrap(hero?.道心);
        if (vital !== undefined) heroParts.push(`精血:${vital}`);
        if (sense !== undefined) heroParts.push(`神识:${sense}`);
        if (heart !== undefined) heroParts.push(`道心:${heart}`);
        const artifacts = summarizeRecordKeys(hero?.器物, 5, false);
        if (artifacts) heroParts.push(`器物:${artifacts}`);
        const bag = summarizeRecordKeys(hero?.储物袋, 6, true);
        if (bag) heroParts.push(`储物袋:${bag}`);
        heroParts.push(
          `已有档案:${
            rep
              ? `LV${rep.tierLevel ?? 0} 敏感${rep.sensitivityScore ?? 0}/100 怀孕${rep.pregnancyCount ?? 0}次`
              : '未扫描'
          }`
        );
        targets.push(`[女修主角 ${tKey}] ${heroParts.join(' | ')}`);
      }

      for (const bucketKey of ['道侣', '人物']) {
        const bucket = unwrap(stat?.[bucketKey]);
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [name, raw] of Object.entries(bucket)) {
          if (!name || name.startsWith('$') || !raw || typeof raw !== 'object') continue;
          const obj = unwrap(raw);
          if (!isFemale(obj?.性别, obj, bucketKey === '道侣')) continue;
          const tKey = `char::${name}`;
          const bondLabel = bucketKey === '道侣' ? '亲密' : '好感';
          const bond = bucketKey === '道侣' ? unwrap(obj?.亲密) : unwrap(obj?.好感);
          const rep = reports[tKey];
          const fields = [
            `境界:${String(unwrap(obj?.境界) || '未知').trim()}`,
            `${bondLabel}:${bond ?? '—'}`,
          ];
          const relStage = cleanStr(obj?.关系阶段, 18);
          if (relStage) fields.push(`关系阶段:${relStage}`);
          fields.push(`状态:${String(unwrap(obj?.状态) || '正常').trim()}`);
          const attire = cleanStr(obj?.衣着, 36);
          if (attire) fields.push(`衣着:${attire}`);
          const appearance = cleanStr(obj?.外观 || obj?.容貌 || obj?.描述, 48);
          if (appearance) fields.push(`外观描述:${appearance}`);
          const height = cleanStr(obj?.身高, 14);
          if (height) fields.push(`身高:${height}`);
          const personality = cleanStr(obj?.性格, 28);
          if (personality) fields.push(`性格:${personality}`);
          const innerVoice = cleanStr(obj?.心声, 44);
          if (innerVoice) fields.push(`心声:${innerVoice}`);
          const imprint = cleanStr(obj?.印记, 36);
          if (imprint) fields.push(`印记:${imprint}`);
          const ability = cleanStr(obj?.神通, 28);
          if (ability) fields.push(`神通:${ability}`);
          fields.push(
            `已有档案:${rep ? `LV${rep.tierLevel ?? 0} 敏感${rep.sensitivityScore ?? 0}/100` : '未扫描'}`
          );
          targets.push(`[${bucketKey} ${tKey}] ${fields.join(' | ')}`);
        }
      }

      const activeBatchNames = queuedList
        .slice(0, mainBatchSize)
        .map((q) => q?.name)
        .filter(Boolean)
        .join('、');
      const queueLine =
        outputMode !== 'extra-api' && queuedList.length > 0
          ? `\n随正文队列：剩余 ${queuedList.length} 人（当前每轮档位 ${mainBatchSize} 人，本轮仅解析「${activeBatchNames}」，其余顺延下轮）`
          : '';
      if (targets.length === 0) {
        return `当前通道：${channelLabel}\n主角：${heroName}（${heroGender} · ${heroRealm}）；当前在场暂无可解析女性目标。`;
      }
      return `当前通道：${channelLabel}${queueLine}\n主角：${heroName}（${heroGender} · ${heroRealm}）\n可解析目标最新 MVU 快照（${targets.length}人）：\n- ${targets.join('\n- ')}`;
    },
  },

  sidecarSpec: {
    buildPromptHint(bridge) {
      const pending = bridge?.getPendingActions?.() || [];
      if (!pending.length) return '';
      const last = pending[pending.length - 1];
      return `【道躯玉牒】请针对「${last?.targetName || '本批目标'}」输出精简 9 大细分部位开发度、情趣法器、调教经历与解锁玩法报告。`;
    },

    onIngestSidecar(payload, meta, bridge) {
      if (!payload || typeof payload !== 'object') return;
      const floorKey = `${meta?.chatId || 'default'}::${meta?.messageId ?? 'latest'}`;
      const stat = bridge.getStatData() || {};
      const curSnapshot = bridge.getWidgetState?.() || {};
      const pendingSnapshot = bridge.getPendingActions?.() || [];
      const uiSettings = bridge.getUiSettings?.() || {};
      const rawBatchSize = Number(uiSettings?.mainChatBatchSize ?? curSnapshot?.mainChatBatchSize);
      const mainBatchSize = rawBatchSize === 1 || rawBatchSize === 6 ? rawBatchSize : 3;
      const unwrap = (v) =>
        Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
      const heroObj = unwrap(stat?.主角) || {};
      const heroName = String(unwrap(heroObj?.姓名) || '主角').trim();

      const isFemaleTarget = (rawGender, rawObj, isDaoLv = false) => {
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

      const CJK_VARIANT_MAP = {
        绾: '婠',
        瑤: '瑶',
        嫣: '妍',
        琉: '璃',
        昔: '汐',
        暄: '萱',
        轩: '萱',
        宛: '婉',
        微: '薇',
        熙: '曦',
        云: '芸',
        兰: '岚',
        盈: '莹',
        琦: '绮',
        媚: '魅',
      };
      const normalizeCjkVariants = (s) =>
        String(s || '').replace(/[绾瑤嫣琉昔暄轩宛微熙云兰盈琦媚]/g, (ch) => CJK_VARIANT_MAP[ch] || ch);
      const stripNameDecorations = (raw) => {
        const noPrefix = String(raw || '')
          .trim()
          .replace(/^(?:char|user)::/, '')
          .replace(/[（(【\[「『][^）)】\]」』]*[）)】\]」』]/g, '')
          .replace(/\s+/g, '');
        const segs = noPrefix.split(/[·・•\-—:：之]/).filter(Boolean);
        return {
          full: noPrefix,
          tail: segs.length > 0 ? segs[segs.length - 1] : noPrefix,
        };
      };

      // Build current on-scene eligible female roster for smart key alignment
      const eligibleRoster = [];
      for (const bucketKey of ['道侣', '人物']) {
        const bucket = unwrap(stat?.[bucketKey]);
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [name, raw] of Object.entries(bucket)) {
          if (!name || name.startsWith('$') || !raw || typeof raw !== 'object') continue;
          const obj = unwrap(raw);
          if (!isFemaleTarget(obj?.性别, obj, bucketKey === '道侣')) continue;
          const stripped = stripNameDecorations(name);
          eligibleRoster.push({
            key: `char::${name}`,
            name,
            side: 'char',
            normFull: normalizeCjkVariants(stripped.full),
            normTail: normalizeCjkVariants(stripped.tail),
          });
        }
      }
      if (isFemaleTarget(heroObj?.性别, heroObj, false)) {
        const stripped = stripNameDecorations(heroName);
        eligibleRoster.push({
          key: `user::${heroName}`,
          name: heroName,
          side: 'user',
          normFull: normalizeCjkVariants(stripped.full),
          normTail: normalizeCjkVariants(stripped.tail),
        });
      }

      const looksLikeReportObj = (v) =>
        Boolean(
          v &&
            typeof v === 'object' &&
            !Array.isArray(v) &&
            (v.parts !== undefined ||
              v.sensitivityScore !== undefined ||
              v.tierLevel !== undefined ||
              v.arousalCurrent !== undefined ||
              v.chastityMark !== undefined ||
              v.bodyFigure !== undefined ||
              v.toys !== undefined ||
              v.highlights !== undefined ||
              v.experienceCounters !== undefined ||
              v.experienceCounts !== undefined ||
              v.unlockedPlays !== undefined ||
              v.trainingLogs !== undefined)
        );

      const isJsonPatchItem = (v) =>
        Boolean(
          v &&
            typeof v === 'object' &&
            !Array.isArray(v) &&
            typeof v.op === 'string' &&
            typeof v.path === 'string' &&
            v.value !== undefined
        );

      const PATCH_SKIP_SEGMENTS = new Set([
        '',
        'l2Widgets',
        'daoqu-yudie',
        'reports',
        'report',
        'stat_data',
        '道侣',
        '人物',
        '主角',
        'parts',
        'toys',
        'experienceCounters',
        'experienceCounts',
        'trainingLogs',
        'unlockedPlays',
        'highlights',
        'sensitivityScore',
        'tierLevel',
        'tierTitle',
        'arousalCurrent',
        'arousalMax',
        'erosionScore',
      ]);

      const extractPatchPathHint = (pathStr) => {
        const rawSegs = String(pathStr || '')
          .split('/')
          .map((seg) => seg.replace(/~1/g, '/').replace(/~0/g, '~').trim())
          .filter(Boolean);
        for (let idx = rawSegs.length - 1; idx >= 0; idx -= 1) {
          const seg = rawSegs[idx];
          if (!PATCH_SKIP_SEGMENTS.has(seg) && !/^\d+$/.test(seg) && !seg.startsWith('$')) {
            return seg;
          }
        }
        return '';
      };

      const inferPendingSingleTargetKey = () => {
        for (let idx = pendingSnapshot.length - 1; idx >= 0; idx -= 1) {
          const act = pendingSnapshot[idx];
          if (act?.targetKey) return String(act.targetKey).trim();
          if (act?.kind === 'scan_single' && act?.targetName) {
            const s = act?.targetSide === 'user' || act?.side === 'user' ? 'user' : 'char';
            return `${s}::${String(act.targetName).trim()}`;
          }
          if (Array.isArray(act?.targets) && act.targets.length === 1 && act.targets[0]?.key) {
            return String(act.targets[0].key).trim();
          }
        }
        return '';
      };

      const inferFallbackTargetKey = () => {
        const pendingSingle = inferPendingSingleTargetKey();
        if (pendingSingle) return pendingSingle;
        const lastReq = curSnapshot?.lastRequestedTarget;
        if (lastReq?.key || lastReq?.targetKey) {
          return String(lastReq.key || lastReq.targetKey).trim();
        }
        if (lastReq?.name || lastReq?.targetName) {
          const s = lastReq.side === 'user' || lastReq.targetSide === 'user' ? 'user' : 'char';
          return `${s}::${String(lastReq.name || lastReq.targetName).trim()}`;
        }
        if (curSnapshot?.activeTargetKey) {
          return String(curSnapshot.activeTargetKey).trim();
        }
        if (eligibleRoster.length === 1) return eligibleRoster[0].key;
        return '';
      };

      const incomingMap = {};
      const pushIncomingRecord = (rawKey, rec) => {
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return;
        const explicitKey = String(rawKey || rec.targetKey || rec.key || rec.targetName || rec.name || '').trim();
        const resolvedKey = explicitKey || inferFallbackTargetKey();
        if (!resolvedKey) return;
        incomingMap[resolvedKey] = rec;
      };

      const META_SKIP_KEYS = new Set([
        'reports',
        'report',
        'status',
        'updatedAt',
        'message',
        'note',
        '$meta',
        'l2Widgets',
        '在场',
        'op',
        'path',
        'from',
      ]);

      const extractIncomingRecords = (node, hintKey = '', depth = 0) => {
        if (!node || typeof node !== 'object' || depth > 6) return;
        if (Array.isArray(node)) {
          for (const item of node) {
            if (!item || typeof item !== 'object') continue;
            if (isJsonPatchItem(item)) {
              if (String(item.op || '').toLowerCase() === 'remove') continue;
              const patchHint = extractPatchPathHint(item.path) || hintKey;
              if (looksLikeReportObj(item.value)) {
                const explicit = String(
                  item.value.targetKey || item.value.targetName || patchHint || ''
                ).trim();
                pushIncomingRecord(explicit, item.value);
              } else {
                extractIncomingRecords(item.value, patchHint, depth + 1);
              }
            } else if (looksLikeReportObj(item)) {
              pushIncomingRecord(hintKey, item);
            } else {
              extractIncomingRecords(item, hintKey, depth + 1);
            }
          }
          return;
        }

        if (isJsonPatchItem(node)) {
          if (String(node.op || '').toLowerCase() === 'remove') return;
          const patchHint = extractPatchPathHint(node.path) || hintKey;
          if (looksLikeReportObj(node.value)) {
            const explicit = String(
              node.value.targetKey || node.value.targetName || patchHint || ''
            ).trim();
            pushIncomingRecord(explicit, node.value);
          } else {
            extractIncomingRecords(node.value, patchHint, depth + 1);
          }
          return;
        }

        if (Array.isArray(node.reports)) {
          extractIncomingRecords(node.reports, hintKey, depth + 1);
          return;
        }
        if (node.reports && typeof node.reports === 'object') {
          for (const [k, v] of Object.entries(node.reports)) {
            if (looksLikeReportObj(v)) {
              pushIncomingRecord(k, v);
            } else {
              extractIncomingRecords(v, k, depth + 1);
            }
          }
          return;
        }
        if (node.report && typeof node.report === 'object') {
          const k = String(
            node.targetKey ||
              node.targetName ||
              node.report.targetKey ||
              node.report.targetName ||
              hintKey ||
              ''
          ).trim();
          if (looksLikeReportObj(node.report)) {
            pushIncomingRecord(k, node.report);
          } else {
            extractIncomingRecords(node.report, k, depth + 1);
          }
          return;
        }
        if (looksLikeReportObj(node)) {
          const k = String(node.targetKey || node.targetName || hintKey || '').trim();
          pushIncomingRecord(k, node);
          return;
        }
        for (const [k, v] of Object.entries(node)) {
          if (!k || META_SKIP_KEYS.has(k) || k.startsWith('$')) continue;
          if (looksLikeReportObj(v)) {
            pushIncomingRecord(k, v);
          } else if (v && typeof v === 'object') {
            extractIncomingRecords(v, k, depth + 1);
          }
        }
      };

      extractIncomingRecords(payload, '', 0);

      const entries = Object.entries(incomingMap);
      if (entries.length === 0) return;

      const GENERIC_PLACEHOLDER_NAMES = new Set([
        '',
        '未知',
        '目标',
        '女修',
        '道侣',
        '角色',
        '师姐',
        '师妹',
        '仙子',
        '圣女',
        '宫主',
        'target',
        'unknown',
        'report',
        'default',
      ]);

      const resolveCanonicalKey = (rawKey, rec, isSingleEntry) => {
        const s = String(rawKey || '').trim();
        const rawStripped = stripNameDecorations(s || rec?.targetName || '');
        const recStripped = stripNameDecorations(rec?.targetName || '');
        const candidateNames = [rawStripped.full, recStripped.full].filter(Boolean);

        // Tier 1: Exact match against current on-scene eligible female roster
        for (const cand of eligibleRoster) {
          if (s === cand.key) return cand.key;
          if (candidateNames.includes(cand.name)) return cand.key;
        }

        // Tier 2: CJK homophone/variant normalization + title/bracket stripping containment match
        const normTargets = [
          normalizeCjkVariants(rawStripped.full),
          normalizeCjkVariants(rawStripped.tail),
          normalizeCjkVariants(recStripped.full),
          normalizeCjkVariants(recStripped.tail),
        ].filter(Boolean);

        for (const cand of eligibleRoster) {
          if (
            normTargets.includes(cand.normFull) ||
            (cand.normTail && normTargets.includes(cand.normTail))
          ) {
            return cand.key;
          }
        }

        let bestContain = null;
        for (const cand of eligibleRoster) {
          if (!cand.normFull || cand.normFull.length < 2) continue;
          for (const nt of normTargets) {
            if (!nt || nt.length < 2) continue;
            if (nt.includes(cand.normFull) || cand.normFull.includes(nt)) {
              const score = Math.min(nt.length, cand.normFull.length);
              if (!bestContain || score > bestContain.score) {
                bestContain = { key: cand.key, score };
              }
            }
          }
        }
        if (bestContain) return bestContain.key;

        // Tier 3: Single-report miss fallback (pending single scan / generic placeholder / partial char overlap)
        if (isSingleEntry) {
          const pendingSingleKey = inferPendingSingleTargetKey();
          if (pendingSingleKey) return pendingSingleKey;
          const fallbackKey = inferFallbackTargetKey();
          if (fallbackKey) {
            const fbName = fallbackKey.replace(/^(?:char|user)::/, '');
            const normFb = normalizeCjkVariants(stripNameDecorations(fbName).full);
            const normRaw = normalizeCjkVariants(rawStripped.full);
            const sharesChar =
              normFb &&
              normRaw &&
              Array.from(normRaw).some((ch) => ch.length > 0 && normFb.includes(ch));
            if (
              !rawStripped.full ||
              GENERIC_PLACEHOLDER_NAMES.has(rawStripped.full.toLowerCase()) ||
              sharesChar
            ) {
              return fallbackKey;
            }
          }
        }

        if (s.startsWith('char::') || s.startsWith('user::')) return s;
        const side = rec?.side === 'user' || s === heroName ? 'user' : 'char';
        const name = String(rec?.targetName || s || heroName).trim();
        return `${side}::${name}`;
      };

      const clampPct = (n) => {
        const num = Number(n);
        if (!Number.isFinite(num)) return 0;
        return Math.max(0, Math.min(100, Math.round(num)));
      };
      const clampLv = (n, pct) => {
        const num = Number(n);
        if (Number.isFinite(num)) return Math.max(0, Math.min(5, Math.round(num)));
        if (pct >= 90) return 5;
        if (pct >= 72) return 4;
        if (pct >= 50) return 3;
        if (pct >= 28) return 2;
        if (pct >= 10) return 1;
        return 0;
      };
      const stateTagFromPct = (pct) => {
        if (pct >= 90) return '极乐';
        if (pct >= 75) return '过敏';
        if (pct >= 58) return '敏锐';
        if (pct >= 36) return '已开发';
        if (pct >= 12) return '微澜';
        return '未启';
      };
      const defaultPartsOrder = [
        { key: 'throat', label: '咽喉 / 唇舌', group: 'upper' },
        { key: 'chest', label: '酥胸 / 乳首', group: 'upper' },
        { key: 'armpit', label: '香肩 / 腋窝', group: 'upper' },
        { key: 'navel', label: '纤腰 / 肚脐', group: 'core' },
        { key: 'clitoris', label: '阴蒂 / 灵核', group: 'core' },
        { key: 'vagina', label: '蜜穴 / 前穴', group: 'core' },
        { key: 'womb', label: '子宫 / 宫口', group: 'core' },
        { key: 'limbs', label: '纤手 / 玉足', group: 'limbs' },
        { key: 'anus', label: '后庭 / 雪臀', group: 'limbs' },
      ];
      const DEFAULT_EXP_COUNTERS = {
        intimacy: { 接吻经验: 0, 爱抚经验: 0, 自渎经验: 0, 唇舌侍奉: 0, 足尖素股: 0 },
        union: {
          前穴交合: 0,
          后庭交合: 0,
          元阳内灌: 0,
          檀口吞精: 0,
          琼浆沐浴: 0,
          巅峰高潮: 0,
          连续绝顶峰值: 0,
          单次最高快感: 0,
        },
        discipline: {
          神识催眠: 0,
          合欢秘药: 0,
          人前显露: 0,
          束缚禁锢: 0,
          战败屈从: 0,
          灵触异种: 0,
        },
        pregnancy: { 怀孕次数: 0, 孕育历时: '0日' },
      };

      const normalizeExpGroup = (rawGroup) => {
        if (!rawGroup || typeof rawGroup !== 'object') return {};
        if (Array.isArray(rawGroup)) {
          const out = {};
          for (const item of rawGroup) {
            if (item && typeof item === 'object' && item.label) {
              out[String(item.label).trim()] = item.count ?? item.value ?? 0;
            }
          }
          return out;
        }
        return rawGroup;
      };

      const normalizeReport = (key, raw, prev) => {
        const side = key.startsWith('user::') ? 'user' : 'char';
        const canonicalName = key.replace(/^(?:char|user)::/, '');
        const rosterMatch = eligibleRoster.find((c) => c.key === key);
        const targetName = String(rosterMatch?.name || canonicalName || raw?.targetName || '').trim();
        const rawPartsByKey = new Map();
        if (Array.isArray(raw?.parts)) {
          for (const p of raw.parts) {
            if (p && typeof p === 'object' && p.key) {
              rawPartsByKey.set(String(p.key).trim(), p);
            }
          }
        } else if (raw?.parts && typeof raw.parts === 'object') {
          // Support compact tuple `parts: { throat: [74, "25字内评语", optionalStateTag?, optionalLevel?] }`,
          // numeric shorthand `parts: { throat: 74 }`, and standard object-map `parts: { throat: { devPercent, ... } }`
          for (const [pk, pv] of Object.entries(raw.parts)) {
            const cleanPk = String(pk || '').trim();
            if (!cleanPk) continue;
            if (Array.isArray(pv)) {
              const devNum = Number(pv[0]);
              const tupleObj = {
                key: cleanPk,
                devPercent: Number.isFinite(devNum) ? devNum : 0,
                comment: pv[1] !== undefined && pv[1] !== null ? String(pv[1]) : '',
              };
              if (pv[2] !== undefined && pv[2] !== null && String(pv[2]).trim()) {
                tupleObj.stateTag = String(pv[2]).trim();
              }
              if (pv[3] !== undefined && Number.isFinite(Number(pv[3]))) {
                tupleObj.level = Number(pv[3]);
              }
              rawPartsByKey.set(cleanPk, tupleObj);
            } else if (typeof pv === 'number' && Number.isFinite(pv)) {
              rawPartsByKey.set(cleanPk, { key: cleanPk, devPercent: pv });
            } else if (pv && typeof pv === 'object') {
              rawPartsByKey.set(cleanPk, { key: cleanPk, ...pv });
            }
          }
        }
        const prevPartsByKey = new Map();
        if (Array.isArray(prev?.parts)) {
          for (const p of prev.parts) {
            if (p && p.key) prevPartsByKey.set(String(p.key).trim(), p);
          }
        }
        const parts = defaultPartsOrder.map((metaPart) => {
          const src = rawPartsByKey.get(metaPart.key) || prevPartsByKey.get(metaPart.key) || {};
          const devPercent = clampPct(src.devPercent ?? src.percent ?? 0);
          const level = clampLv(src.level, devPercent);
          return {
            key: metaPart.key,
            label: String(src.label || metaPart.label),
            group: metaPart.group,
            devPercent,
            level,
            stateTag: String(src.stateTag || stateTagFromPct(devPercent)),
            comment: String(src.comment || src.evaluation || '灵脉澄明，尚待进一步细察。').trim(),
          };
        });
        const avgPct = Math.round(parts.reduce((acc, p) => acc + p.devPercent, 0) / parts.length);
        const sensitivityScore = clampPct(raw?.sensitivityScore ?? prev?.sensitivityScore ?? avgPct);
        const tierLevel = clampLv(raw?.tierLevel ?? prev?.tierLevel, sensitivityScore);
        const tierNames = [
          '零阶·冰清玉洁',
          '一阶·情窦微澜',
          '二阶·春水初融',
          '三阶·熟稔承欢',
          '四阶·靡音蚀骨',
          '五阶·道躯极乐',
        ];
        const tierTitle = String(raw?.tierTitle || prev?.tierTitle || tierNames[tierLevel] || tierNames[0]);
        const equipped = Array.isArray(raw?.toys?.equipped)
          ? raw.toys.equipped
          : Array.isArray(prev?.toys?.equipped)
            ? prev.toys.equipped
            : [];
        const history = Array.isArray(raw?.toys?.history)
          ? raw.toys.history
          : Array.isArray(prev?.toys?.history)
            ? prev.toys.history
            : [];
        const highlights =
          Array.isArray(raw?.highlights) && raw.highlights.length > 0
            ? raw.highlights.slice(0, 3)
            : Array.isArray(prev?.highlights) && prev.highlights.length > 0
              ? prev.highlights.slice(0, 3)
              : [
                  { zone: 'upper', badgeTitle: `${parts[1].label}·${parts[1].stateTag}`, caption: parts[1].comment.slice(0, 28) },
                  { zone: 'core', badgeTitle: `${parts[5].label}·${parts[5].stateTag}`, caption: parts[5].comment.slice(0, 28) },
                  { zone: 'limbs', badgeTitle: `${parts[7].label}·${parts[7].stateTag}`, caption: parts[7].comment.slice(0, 28) },
                ];
        const prevExp = prev?.experienceCounters || {};
        const rawExp = raw?.experienceCounters || raw?.experienceCounts || {};
        const experienceCounters = {
          intimacy: { ...DEFAULT_EXP_COUNTERS.intimacy, ...(prevExp.intimacy || {}), ...normalizeExpGroup(rawExp.intimacy) },
          union: { ...DEFAULT_EXP_COUNTERS.union, ...(prevExp.union || {}), ...normalizeExpGroup(rawExp.union) },
          discipline: { ...DEFAULT_EXP_COUNTERS.discipline, ...(prevExp.discipline || {}), ...normalizeExpGroup(rawExp.discipline) },
          pregnancy: { ...DEFAULT_EXP_COUNTERS.pregnancy, ...(prevExp.pregnancy || {}), ...normalizeExpGroup(rawExp.pregnancy) },
        };
        const pregCountNum = Number(
          raw?.pregnancyCount ??
            experienceCounters?.pregnancy?.怀孕次数 ??
            prev?.pregnancyCount ??
            0
        );
        const pregnancyCount = Number.isFinite(pregCountNum) ? Math.max(0, Math.round(pregCountNum)) : 0;
        const pregnancyStatus = String(
          raw?.pregnancyStatus ||
            (experienceCounters?.pregnancy?.孕育历时 && experienceCounters.pregnancy.孕育历时 !== '0日'
              ? experienceCounters.pregnancy.孕育历时
              : '') ||
            prev?.pregnancyStatus ||
            (pregnancyCount > 0 ? `累计孕育 ${pregnancyCount} 次` : '未孕 · 丹田澄明')
        );

        const normLogs = Array.isArray(raw?.trainingLogs)
          ? raw.trainingLogs.slice(0, 20).map((lg) => ({
              when: String(lg?.when || lg?.date || '近日'),
              title: String(lg?.title || '经历记录'),
              detail: String(lg?.detail || lg?.summary || ''),
            }))
          : prev?.trainingLogs || [];

        return {
          targetKey: key,
          targetName,
          side,
          tierLevel,
          tierTitle,
          sensitivityScore,
          arousalCurrent: Number.isFinite(Number(raw?.arousalCurrent))
            ? Math.max(0, Math.round(Number(raw.arousalCurrent)))
            : prev?.arousalCurrent ?? Math.round(sensitivityScore * 8),
          arousalMax: Number.isFinite(Number(raw?.arousalMax))
            ? Math.max(100, Math.round(Number(raw.arousalMax)))
            : prev?.arousalMax ?? 1000,
          erosionScore: clampPct(raw?.erosionScore ?? prev?.erosionScore ?? Math.round(sensitivityScore * 0.82)),
          chastityMark: String(raw?.chastityMark || prev?.chastityMark || '元阴澄明'),
          bodyFigure: String(raw?.bodyFigure || prev?.bodyFigure || '亭亭玉立 · 冰肌玉骨'),
          equippedSummary: String(
            raw?.equippedSummary ||
              (equipped.length > 0 ? equipped.map((t) => t.name).filter(Boolean).join('、') : '未穿戴秘戏法器')
          ),
          cravings: Array.isArray(raw?.cravings) ? raw.cravings.slice(0, 6) : prev?.cravings || [],
          servicePrefs: Array.isArray(raw?.servicePrefs) ? raw.servicePrefs.slice(0, 6) : prev?.servicePrefs || [],
          pregnancyCount,
          pregnancyStatus,
          highlights,
          parts,
          toys: { equipped, history },
          experienceCounters,
          trainingLogs: normLogs,
          unlockedPlays: Array.isArray(raw?.unlockedPlays)
            ? raw.unlockedPlays.slice(0, 24)
            : prev?.unlockedPlays || [],
          updatedAt: String(raw?.updatedAt || `楼层 #${meta?.messageId ?? '实时'} 拓印`),
          isSandboxSeed: false,
        };
      };

      const updatedNames = [];
      const updatedKeys = new Set();
      let nextBatchQueuedTargets = [];
      let remainingQueueLength = 0;
      const isSingleEntry = entries.length === 1;

      bridge.setWidgetState((prev) => {
        const cur = prev && typeof prev === 'object' ? prev : {};
        const prevReports = cur.reports && typeof cur.reports === 'object' ? { ...cur.reports } : {};
        const prevSnapshots =
          cur.floorSnapshots && typeof cur.floorSnapshots === 'object' ? { ...cur.floorSnapshots } : {};

        // 仅在首次写入该楼层时记录回滚前快照，保证 onRollbackFloor 幂等退回
        if (!prevSnapshots[floorKey]) {
          prevSnapshots[floorKey] = {
            reports: JSON.parse(JSON.stringify(prevReports)),
            savedAt: Date.now(),
          };
          const snapKeys = Object.keys(prevSnapshots);
          if (snapKeys.length > 16) {
            delete prevSnapshots[snapKeys[0]];
          }
        }

        const nextReports = { ...prevReports };
        const nextCleared = cur.clearedKeys && typeof cur.clearedKeys === 'object' ? { ...cur.clearedKeys } : {};
        for (const [rawKey, rawRec] of entries) {
          const canonicalKey = resolveCanonicalKey(rawKey, rawRec, isSingleEntry);
          nextReports[canonicalKey] = normalizeReport(canonicalKey, rawRec, prevReports[canonicalKey]);
          delete nextCleared[canonicalKey];
          updatedKeys.add(canonicalKey);
          updatedNames.push(nextReports[canonicalKey].targetName);
        }

        const prevQueue = Array.isArray(cur.queuedMainTargets) ? cur.queuedMainTargets : [];
        const remainingQueue = prevQueue.filter((q) => q && q.key && !updatedKeys.has(q.key));
        remainingQueueLength = remainingQueue.length;
        if (remainingQueue.length > 0) {
          nextBatchQueuedTargets = remainingQueue.slice(0, mainBatchSize);
        }
        const nextHead = nextBatchQueuedTargets[0] || null;

        return {
          ...cur,
          reports: nextReports,
          clearedKeys: nextCleared,
          floorSnapshots: prevSnapshots,
          queuedMainTargets: remainingQueue,
          lastRequestedTarget: nextHead
            ? {
                key: nextHead.key,
                name: nextHead.name,
                side: nextHead.side || 'char',
              }
            : cur.lastRequestedTarget,
          scanning: false,
          lastScanStatus: `已更新 ${updatedNames.join('、')} 的道躯玉牒档案`,
        };
      });

      bridge.notify('success', `道躯玉牒已拓印更新：${updatedNames.join('、')}`);

      // 若随正文队列仍有剩余角色，按当前每轮人数档位 (1/3/6) 自动递补下一批进待办缓冲区
      if (nextBatchQueuedTargets.length > 0) {
        try {
          bridge.clearPendingActions?.();
          const first = nextBatchQueuedTargets[0];
          const focusNote = first?.focusNote || '';
          const focusSuffix = focusNote ? ` · 侧重：${focusNote}` : '';
          const nextPayload =
            nextBatchQueuedTargets.length === 1
              ? {
                  kind: 'scan_single',
                  text: `扫描解析「${first.name}」道躯全维度报告（紧凑元组）${focusSuffix}`,
                  targetKey: first.key,
                  targetName: first.name,
                  targetSide: first.side || 'char',
                  focusNote,
                }
              : {
                  kind: 'scan_batch',
                  text: `本轮随正文解析 ${nextBatchQueuedTargets.length} 人（${nextBatchQueuedTargets
                    .map((t) => t.name)
                    .join('、')}；每轮档位 ${mainBatchSize} 人，队列余 ${remainingQueueLength} 人，紧凑元组）${focusSuffix}`,
                  targetName: nextBatchQueuedTargets.map((t) => t.name).join('、'),
                  targets: nextBatchQueuedTargets.map((t) => ({
                    key: t.key,
                    name: t.name,
                    side: t.side || 'char',
                  })),
                  maxTargets: mainBatchSize,
                  focusNote,
                };
          void bridge.enqueueAction?.(nextPayload, { immediate: false });
          return { keepPending: true };
        } catch (err) {
          console.warn('[daoqu-yudie] Failed to stage next main-chat queue batch:', err);
        }
      }
      return undefined;
    },

    onRollbackFloor(meta, bridge) {
      const targetChatId = String(meta?.chatId || 'default');
      const rawMsgId = meta?.messageId;
      const targetFloorNum =
        rawMsgId !== undefined && rawMsgId !== null && rawMsgId !== '' ? Number(rawMsgId) : NaN;
      const hasNumericFloor = Number.isFinite(targetFloorNum);
      const exactKey = `${targetChatId}::${rawMsgId ?? 'latest'}`;
      let rolledBack = false;
      let restoredCount = 0;

      bridge.setWidgetState((prev) => {
        const cur = prev && typeof prev === 'object' ? prev : {};
        const snaps =
          cur.floorSnapshots && typeof cur.floorSnapshots === 'object' ? { ...cur.floorSnapshots } : {};

        if (hasNumericFloor) {
          const matching = [];
          for (const [snapKey, snapVal] of Object.entries(snaps)) {
            if (!snapVal || typeof snapVal !== 'object' || snapVal.rolledBack) continue;
            const sepIdx = snapKey.lastIndexOf('::');
            const snapChatId = sepIdx >= 0 ? snapKey.slice(0, sepIdx) : 'default';
            const snapFloorRaw = sepIdx >= 0 ? snapKey.slice(sepIdx + 2) : snapKey;
            if (snapChatId !== targetChatId) continue;
            const snapFloorNum = Number(snapFloorRaw);
            if (Number.isFinite(snapFloorNum) && snapFloorNum >= targetFloorNum) {
              matching.push({ key: snapKey, floorNum: snapFloorNum, snap: snapVal });
            }
          }
          if (matching.length === 0) {
            return { ...cur, scanning: false };
          }
          matching.sort((a, b) => a.floorNum - b.floorNum);
          const earliest = matching[0];
          const restoredReports =
            earliest.snap.reports && typeof earliest.snap.reports === 'object'
              ? JSON.parse(JSON.stringify(earliest.snap.reports))
              : {};
          for (const item of matching) {
            delete snaps[item.key];
          }
          rolledBack = true;
          restoredCount = matching.length;
          return {
            ...cur,
            reports: restoredReports,
            floorSnapshots: snaps,
            scanning: false,
            lastScanStatus: `已随楼层 #${targetFloorNum} 级联回滚 ${matching.length} 层道躯玉牒快照`,
          };
        }

        const snap = snaps[exactKey];
        if (!snap || snap.rolledBack) {
          return { ...cur, scanning: false };
        }
        rolledBack = true;
        restoredCount = 1;
        const restoredReports =
          snap.reports && typeof snap.reports === 'object'
            ? JSON.parse(JSON.stringify(snap.reports))
            : {};
        delete snaps[exactKey];
        return {
          ...cur,
          reports: restoredReports,
          floorSnapshots: snaps,
          scanning: false,
          lastScanStatus: `已随楼层 #${rawMsgId ?? ''} 回滚恢复道躯玉牒快照`,
        };
      });
      if (rolledBack) {
        bridge.notify(
          'info',
          restoredCount > 1
            ? `道躯玉牒已级联回滚至楼层 #${rawMsgId ?? ''} 之前状态（清理 ${restoredCount} 层快照）`
            : `道躯玉牒已无损回滚至楼层 #${rawMsgId ?? ''} 之前状态`
        );
      }
    },
  },

  getBadge(bridge, meta) {
    try {
      const state = bridge?.getWidgetState?.() || {};
      const reports = state?.reports && typeof state.reports === 'object' ? state.reports : {};
      const side = String(meta?.side || bridge?.side || '').trim();
      const charName = String(
        meta?.charName || meta?.targetCharName || bridge?.targetCharName || ''
      ).trim();

      if (side === 'char') {
        if (!charName) return null;
        const rep = reports[`char::${charName}`];
        if (rep && Number.isFinite(Number(rep.sensitivityScore))) {
          return `${rep.sensitivityScore}`;
        }
        return null;
      }

      if (side === 'user') {
        const stat = bridge?.getStatData?.() || {};
        const unwrap = (v) =>
          Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
        const heroName = String(unwrap(stat?.主角?.姓名) || '主角').trim();
        const rep = reports[`user::${heroName}`];
        if (rep && Number.isFinite(Number(rep.sensitivityScore))) {
          return `${rep.sensitivityScore}`;
        }
        return null;
      }

      const count = Object.keys(reports).length;
      return count > 0 ? count : null;
    } catch (err) {
      console.warn('[daoqu-yudie] getBadge error:', err);
      return null;
    }
  },

  mount(rootEl, bridge, ctx) {
    const unwrap = (v) =>
      Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? v[0] : v;
    const esc = (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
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

    // 仅给工坊沙盒预设角色提供演示档案；真实 SillyTavern 宿主环境一律短路返回 null，实机新角色严格留空待扫
    const buildSandboxDemoReport = (target) => {
      if (Boolean(globalThis?.SillyTavern?.getContext)) return null;
      if (!target) return null;
      const isSandboxPreset =
        (target.side === 'char' &&
          target.name === '白薇' &&
          String(target.bgOrRole || '').includes('太虚剑宗')) ||
        (target.side === 'char' &&
          target.name === '瑶汐' &&
          String(target.bgOrRole || '').includes('蓬莱')) ||
        (target.side === 'char' &&
          target.name === '苏清雪' &&
          String(target.bgOrRole || '').includes('剑宗圣女')) ||
        (target.side === 'user' &&
          target.name === '沈清川' &&
          String(target.bgOrRole || '').includes('太虚剑宗'));
      if (!isSandboxPreset) return null;

      if (target.name === '白薇') {
        return {
          targetKey: target.key,
          targetName: '白薇',
          side: 'char',
          tierLevel: 3,
          tierTitle: '三阶·熟稔承欢',
          sensitivityScore: 84,
          arousalCurrent: 680,
          arousalMax: 1000,
          erosionScore: 76,
          chastityMark: '心印契合 · 唯系师弟',
          bodyFigure: '168cm · 凝脂素腰 · 柔韧丰盈',
          equippedSummary: '寒玉温灵珠（贴身蕴养）',
          cravings: ['耳畔低唤道号', '双修灵息交融', '轻抚锁骨与腰窝'],
          servicePrefs: ['温润唇舌轻侍', '十指缠绵引导'],
          pregnancyCount: 0,
          pregnancyStatus: '未孕',
          highlights: [
            {
              zone: 'upper',
              badgeTitle: '凝脂双峰·粉晕微澜',
              caption: '肤白胜雪，轻揉乳尖即生酥麻颤意，主动贴近承接灵息。',
            },
            {
              zone: 'core',
              badgeTitle: '素心幽谷·春水初盈',
              caption: '经双修温养已极敏锐，触及灵核便泛起细密温热秘露。',
            },
            {
              zone: 'limbs',
              badgeTitle: '纤手玉足·温婉依恋',
              caption: '十指素净灵巧，足弓受抚时会克制蜷起却不肯抽离。',
            },
          ],
          parts: [
            { key: 'throat', label: '咽喉 / 唇舌', group: 'upper', devPercent: 74, level: 3, stateTag: '已开发', comment: '唇舌温软湿润，极依恋熟悉气息，深吻时气息凌乱仍乖顺回应。' },
            { key: 'chest', label: '酥胸 / 乳首', group: 'upper', devPercent: 86, level: 4, stateTag: '过敏', comment: '曲线温润饱满，乳首呈淡樱色，轻捻把玩时脊背微弓、低吟难抑。' },
            { key: 'armpit', label: '香肩 / 腋窝', group: 'upper', devPercent: 48, level: 2, stateTag: '已开发', comment: '肌肤莹洁细腻，被轻吻肩颈与腋侧时会泛起羞怯绯红与细颤。' },
            { key: 'navel', label: '纤腰 / 肚脐', group: 'core', devPercent: 56, level: 3, stateTag: '已开发', comment: '腰肢软韧纤细，指腹划过小腹与脐眼时灵力微微散乱。' },
            { key: 'clitoris', label: '阴蒂 / 灵核', group: 'core', devPercent: 88, level: 4, stateTag: '过敏', comment: '灵核娇嫩敏锐，隔衣微震即可令春水渗出、双腿发软。' },
            { key: 'vagina', label: '蜜穴 / 前穴', group: 'core', devPercent: 84, level: 4, stateTag: '过敏', comment: '幽谷紧致温热，已铭记道侣脉动节奏，极易在双修中攀至余韵。' },
            { key: 'womb', label: '子宫 / 宫口', group: 'core', devPercent: 68, level: 3, stateTag: '敏锐', comment: '常受精纯元阳温养，宫口微软，承接满灌时生出深沉安心感。' },
            { key: 'limbs', label: '纤手 / 玉足', group: 'limbs', devPercent: 62, level: 3, stateTag: '敏锐', comment: '素手擅丹道亦精轻抚侍奉，足踝纤巧，被握于掌心时微红轻颤。' },
            { key: 'anus', label: '后庭 / 雪臀', group: 'limbs', devPercent: 26, level: 1, stateTag: '微澜', comment: '雪臀圆润弹性颇佳，后庭尚属初启阶段，仅允许轻柔安抚试探。' },
          ],
          toys: {
            equipped: [
              { name: '寒玉温灵珠', part: '蜜穴 / 灵核', effect: '低频温养 · 静息聚灵', reaction: '静坐烹茶时暗自生暖，眸底波光流转却端持不露。' },
            ],
            history: [
              { name: '素丝捆仙绫', part: '双腕 / 腰际', uses: 3, note: '柔丝微缚而不伤肌肤，略添羞赧顺从感。' },
              { name: '青莲玉势', part: '前穴温养', uses: 5, note: '闭关思念期间用于疏导双修余韵，适应度极佳。' },
            ],
          },
          experienceCounters: {
            intimacy: { 接吻经验: 46, 爱抚经验: 62, 自渎经验: 8, 唇舌侍奉: 19, 足尖素股: 7 },
            union: { 前穴交合: 24, 后庭交合: 1, 元阳内灌: 18, 檀口吞精: 11, 琼浆沐浴: 5, 巅峰高潮: 39, 连续绝顶峰值: 3, 单次最高快感: 1240 },
            discipline: { 神识催眠: 0, 合欢秘药: 2, 人前显露: 3, 束缚禁锢: 3, 战败屈从: 0, 灵触异种: 0 },
            pregnancy: { 怀孕次数: 0, 孕育历时: '0日' },
          },
          trainingLogs: [
            { when: '玄天历 372年 · 寒露', title: '丹房夜话 · 温灵珠初佩', detail: '于静室烹茶对坐间应允佩戴寒玉温灵珠，以灵识微调频率，初尝端庄表象下的隐秘暗潮。' },
            { when: '玄天历 372年 · 白露', title: '太虚静室 · 双修灵脉共鸣', detail: '素心凝露诀与太上引气诀周天互融，胸腹与灵核敏感度显著跃升。' },
          ],
          unlockedPlays: [
            { name: '雅阁端坐暗藏玉珠', stage: '沉迷', desc: '外示温婉端庄，暗中承受低频温震，越是克制越易动情。' },
            { name: '双修周天灵息共鸣', stage: '主动索求', desc: '主动引动本命灵力交缠，双倍放大身魂快感与道心契合。' },
            { name: '素丝轻缚腕间侍奉', stage: '顺从', desc: '轻微束缚带来毫无保留的托付感，呼息柔糯顺从。' },
          ],
          updatedAt: '沙盒预设演示卷（实机新角色默认留空）',
          isSandboxSeed: true,
        };
      }

      if (target.name === '瑶汐') {
        return {
          targetKey: target.key,
          targetName: '瑶汐',
          side: 'char',
          tierLevel: 3,
          tierTitle: '三阶·潮音缠绵',
          sensitivityScore: 79,
          arousalCurrent: 610,
          arousalMax: 1000,
          erosionScore: 68,
          chastityMark: '沧海明珠 · 娇俏独占',
          bodyFigure: '164cm · 鲛绡纤腰 · 娇巧玲珑',
          equippedSummary: '潮汐鸣玉铃（脚踝）',
          cravings: ['故意逗弄挑衅', '腰间轻掐', '玉足把玩'],
          servicePrefs: ['足尖撩拨', '耳语缠吻'],
          pregnancyCount: 0,
          pregnancyStatus: '未孕',
          highlights: [
            { zone: 'upper', badgeTitle: '鲛绡锁骨·娇嗔敏锐', caption: '笑意盈盈却怕痒，轻舔耳垂与锁骨便立刻软成一团。' },
            { zone: 'core', badgeTitle: '潮音灵谷·暗涌频生', caption: '潮汐功法令体液充沛温滑，一旦动情便难以自持。' },
            { zone: 'limbs', badgeTitle: '明珠玉足·灵巧撩人', caption: '极擅以足尖轻点试探，反被握紧脚踝时羞得眼尾泛红。' },
          ],
          parts: [
            { key: 'throat', label: '咽喉 / 唇舌', group: 'upper', devPercent: 68, level: 3, stateTag: '敏锐', comment: '口齿伶俐，激吻时却很快气息紊乱，喉间溢出细碎娇哼。' },
            { key: 'chest', label: '酥胸 / 乳首', group: 'upper', devPercent: 72, level: 3, stateTag: '已开发', comment: '娇挺匀称，轻纱拂过即可挺立，嘴上拌嘴身体却愈发诚实。' },
            { key: 'armpit', label: '香肩 / 腋窝', group: 'upper', devPercent: 54, level: 2, stateTag: '已开发', comment: '极为怕痒敏感，被贴近轻嗅便笑闹求饶，浑身发软。' },
            { key: 'navel', label: '纤腰 / 肚脐', group: 'core', devPercent: 66, level: 3, stateTag: '敏锐', comment: '纤腰盈盈一握，脐下灵纹在动情时泛出淡淡海蓝微光。' },
            { key: 'clitoris', label: '阴蒂 / 灵核', group: 'core', devPercent: 82, level: 4, stateTag: '过敏', comment: '敏感度颇高，稍加挑逗便春潮暗涌，双眸水光潋滟。' },
            { key: 'vagina', label: '蜜穴 / 前穴', group: 'core', devPercent: 78, level: 4, stateTag: '过敏', comment: '紧致湿润且富有韵律，如潮汐起伏般紧紧裹吸。' },
            { key: 'womb', label: '子宫 / 宫口', group: 'core', devPercent: 58, level: 3, stateTag: '敏锐', comment: '灵韵充盈，承受冲击时小腹轻颤，贪恋温热余韵。' },
            { key: 'limbs', label: '纤手 / 玉足', group: 'limbs', devPercent: 85, level: 4, stateTag: '过敏', comment: '玉足莹白如贝，足心与脚趾敏感异常，把玩时极易触发羞耻战栗。' },
            { key: 'anus', label: '后庭 / 雪臀', group: 'limbs', devPercent: 34, level: 2, stateTag: '微澜', comment: '轻拍雪臀会娇嗔回瞪，却暗自享受酥麻微痛。' },
          ],
          toys: {
            equipped: [{ name: '潮汐鸣玉铃', part: '双踝', effect: '步履清音 · 灵力牵引', reaction: '每步微响皆提醒彼此约定，增幅足部与腰腹感知。' }],
            history: [{ name: '幻海鲛绡眼罩', part: '双眸', uses: 4, note: '遮蔽视觉后听觉与触觉倍增，娇喘声格外清甜。' }],
          },
          experienceCounters: {
            intimacy: { 接吻经验: 38, 爱抚经验: 51, 自渎经验: 6, 唇舌侍奉: 14, 足尖素股: 21 },
            union: { 前穴交合: 19, 后庭交合: 2, 元阳内灌: 14, 檀口吞精: 8, 琼浆沐浴: 4, 巅峰高潮: 31, 连续绝顶峰值: 3, 单次最高快感: 1080 },
            discipline: { 神识催眠: 1, 合欢秘药: 1, 人前显露: 5, 束缚禁锢: 2, 战败屈从: 0, 灵触异种: 0 },
            pregnancy: { 怀孕次数: 0, 孕育历时: '0日' },
          },
          trainingLogs: [
            { when: '玄天历 372年 · 霜降', title: '蓬莱水榭 · 鸣玉铃之约', detail: '于水榭输掉灵棋赌约，甘愿系上潮汐鸣玉铃，任由掌心细细摩挲足弓。' },
          ],
          unlockedPlays: [
            { name: '明珠玉足轻撩侍奉', stage: '主动索求', desc: '以娇巧玉足试探嬉闹，反客为主亦享受被牢牢掌控。' },
            { name: '鲛绡遮目听音辨触', stage: '沉迷', desc: '视觉受限下敏感度倍增，轻触腰窝即轻颤求饶。' },
          ],
          updatedAt: '沙盒预设演示卷（实机新角色默认留空）',
          isSandboxSeed: true,
        };
      }

      if (target.name === '苏清雪') {
        return {
          targetKey: target.key,
          targetName: '苏清雪',
          side: 'char',
          tierLevel: 1,
          tierTitle: '一阶·霜雪初融',
          sensitivityScore: 28,
          arousalCurrent: 160,
          arousalMax: 1000,
          erosionScore: 18,
          chastityMark: '元阴完好 · 霜雪剑心',
          bodyFigure: '171cm · 清冷修长 · 剑骨玉肌',
          equippedSummary: '未穿戴秘戏法器',
          cravings: ['剑意切磋后的默契靠近'],
          servicePrefs: ['尚在戒备与试探之中'],
          pregnancyCount: 0,
          pregnancyStatus: '未孕',
          highlights: [
            { zone: 'upper', badgeTitle: '冰肌玉骨·清冷未染', caption: '霜华剑意护体，耳尖受近身气息撩拨时偶现极浅淡红。' },
            { zone: 'core', badgeTitle: '冰心玉壶·元阴完固', caption: '从未受人触碰，灵脉纯净敏锐，防御戒备极强。' },
            { zone: 'limbs', badgeTitle: '执剑素手·修长微凉', caption: '常年握剑微带薄茧，指尖相触时本能收紧却未立刻躲开。' },
          ],
          parts: [
            { key: 'throat', label: '咽喉 / 唇舌', group: 'upper', devPercent: 16, level: 1, stateTag: '微澜', comment: '言辞清冷克制，尚未历经深吻，仅在贴近耳语时呼吸微滞。' },
            { key: 'chest', label: '酥胸 / 乳首', group: 'upper', devPercent: 14, level: 1, stateTag: '微澜', comment: '雪色剑袍严密遮掩，灵气护持下未曾示人，潜在敏感度颇高。' },
            { key: 'armpit', label: '香肩 / 腋窝', group: 'upper', devPercent: 10, level: 0, stateTag: '未启', comment: '冰清玉洁，毫无开发痕迹。' },
            { key: 'navel', label: '纤腰 / 肚脐', group: 'core', devPercent: 18, level: 1, stateTag: '微澜', comment: '习剑锻造出极佳腰腹线条，被虚扶腰际时剑意骤紧。' },
            { key: 'clitoris', label: '阴蒂 / 灵核', group: 'core', devPercent: 12, level: 1, stateTag: '微澜', comment: '纯阴剑体天生敏锐，然从未开启，尚如未化初雪。' },
            { key: 'vagina', label: '蜜穴 / 前穴', group: 'core', devPercent: 5, level: 0, stateTag: '未启', comment: '元阴完好无损，守身如玉。' },
            { key: 'womb', label: '子宫 / 宫口', group: 'core', devPercent: 4, level: 0, stateTag: '未启', comment: '纯净澄明，蕴藏浓郁先天剑元。' },
            { key: 'limbs', label: '纤手 / 玉足', group: 'limbs', devPercent: 24, level: 1, stateTag: '微澜', comment: '曾于疗伤时被握住腕脉，事后耳根泛红久久未褪。' },
            { key: 'anus', label: '后庭 / 雪臀', group: 'limbs', devPercent: 4, level: 0, stateTag: '未启', comment: '完全未启，不可轻犯。' },
          ],
          toys: { equipped: [], history: [] },
          experienceCounters: {
            intimacy: { 接吻经验: 0, 爱抚经验: 2, 自渎经验: 0, 唇舌侍奉: 0, 足尖素股: 0 },
            union: { 前穴交合: 0, 后庭交合: 0, 元阳内灌: 0, 檀口吞精: 0, 琼浆沐浴: 0, 巅峰高潮: 0, 连续绝顶峰值: 0, 单次最高快感: 95 },
            discipline: { 神识催眠: 0, 合欢秘药: 0, 人前显露: 0, 束缚禁锢: 0, 战败屈从: 0, 灵触异种: 0 },
            pregnancy: { 怀孕次数: 0, 孕育历时: '0日' },
          },
          trainingLogs: [
            { when: '玄天历 372年 · 寒露', title: '论剑亭 · 腕脉渡灵', detail: '剑气反噬时短暂借脉疏导，虽神色如霜，心防已裂开一线微隙。' },
          ],
          unlockedPlays: [
            { name: '渡灵疗伤 · 执腕相触', stage: '初尝', desc: '仅允许以正道疗伤或论剑为名的克制触碰。' },
          ],
          updatedAt: '沙盒预设演示卷（实机新角色默认留空）',
          isSandboxSeed: true,
        };
      }

      // 女修主角（沙盒切为女性时演示右栏 User 端玉牒 + 怀孕次数指标）
      return {
        targetKey: target.key,
        targetName: target.name,
        side: 'user',
        tierLevel: 2,
        tierTitle: '二阶·道心自察',
        sensitivityScore: 54,
        arousalCurrent: 340,
        arousalMax: 1000,
        erosionScore: 32,
        chastityMark: '青莲剑骨 · 自察灵脉',
        bodyFigure: '修长匀停 · 剑骨生香',
        equippedSummary: '未穿戴秘戏法器',
        cravings: ['道侣双修温养', '灵脉共鸣淬体'],
        servicePrefs: ['内视调息', '清雅双修'],
        pregnancyCount: 1,
        pregnancyStatus: '历孕 1 次 · 当前未孕（道基圆融）',
        highlights: [
          { zone: 'upper', badgeTitle: '玉颈灵枢·剑息流转', caption: '吐纳行气间锁骨微暖，对亲近道侣的吐息极为敏锐。' },
          { zone: 'core', badgeTitle: '丹田玄牝·春潮蓄势', caption: '青莲剑元与阴柔灵气交融，孕育印记令道躯感知更显细腻。' },
          { zone: 'limbs', badgeTitle: '剑指莲足·灵巧柔韧', caption: '经流云步淬炼，足踝柔韧纤细，经脉传导敏锐。' },
        ],
        parts: [
          { key: 'throat', label: '咽喉 / 唇舌', group: 'upper', devPercent: 48, level: 2, stateTag: '已开发', comment: '气息清冽温润，动情时呼吸微促，喉间轻颤。' },
          { key: 'chest', label: '酥胸 / 乳首', group: 'upper', devPercent: 58, level: 3, stateTag: '敏锐', comment: '因曾历孕育滋养，酥峰更为敏感柔润，轻触即生温热酥意。' },
          { key: 'armpit', label: '香肩 / 腋窝', group: 'upper', devPercent: 32, level: 2, stateTag: '微澜', comment: '肌肤莹润，偶受轻抚会起细微战栗。' },
          { key: 'navel', label: '纤腰 / 肚脐', group: 'core', devPercent: 52, level: 2, stateTag: '已开发', comment: '丹田气海所在，小腹温热敏感，对灵力灌注反应强烈。' },
          { key: 'clitoris', label: '阴蒂 / 灵核', group: 'core', devPercent: 64, level: 3, stateTag: '敏锐', comment: '灵脉汇聚之枢，微受灵息刺激便春水微生。' },
          { key: 'vagina', label: '蜜穴 / 前穴', group: 'core', devPercent: 62, level: 3, stateTag: '敏锐', comment: '温润紧致，经双修调和后气血通畅、回馈迅捷。' },
          { key: 'womb', label: '子宫 / 宫口', group: 'core', devPercent: 66, level: 3, stateTag: '敏锐', comment: '曾孕育灵胎一次，宫壁灵韵丰沛，对精纯灵气颇为眷恋。' },
          { key: 'limbs', label: '纤手 / 玉足', group: 'limbs', devPercent: 44, level: 2, stateTag: '已开发', comment: '指节修长、足弓清秀，触觉反馈敏锐。' },
          { key: 'anus', label: '后庭 / 雪臀', group: 'limbs', devPercent: 18, level: 1, stateTag: '微澜', comment: '初通微澜，尚以护持本源为主。' },
        ],
        toys: {
          equipped: [],
          history: [{ name: '温玉聚灵佩', part: '丹田 / 脐下', uses: 6, note: '平日静坐温养玄牝经脉所用。' }],
        },
        experienceCounters: {
          intimacy: { 接吻经验: 22, 爱抚经验: 30, 自渎经验: 5, 唇舌侍奉: 8, 足尖素股: 4 },
          union: { 前穴交合: 14, 后庭交合: 0, 元阳内灌: 10, 檀口吞精: 4, 琼浆沐浴: 2, 巅峰高潮: 19, 连续绝顶峰值: 2, 单次最高快感: 890 },
          discipline: { 神识催眠: 0, 合欢秘药: 1, 人前显露: 1, 束缚禁锢: 1, 战败屈从: 0, 灵触异种: 0 },
          pregnancy: { 怀孕次数: 1, 孕育历时: '十月圆满' },
        },
        trainingLogs: [
          { when: '玄天历 371年 · 冬至', title: '道躯自察 · 灵胎孕育纪要', detail: '历经一次完整孕育蜕变，玄牝经脉与丹田感知全面苏醒。' },
        ],
        unlockedPlays: [
          { name: '玄牝内视 · 自察灵脉', stage: '顺从', desc: '可随时以内视神念审视自身九大部位灵敏度与孕育印记。' },
        ],
        updatedAt: '沙盒女修主角演示卷（实机默认随剧情拓印）',
        isSandboxSeed: true,
      };
    };

    const collectEligibleTargets = (statData) => {
      const list = [];
      const cleanLive = (v, maxLen = 40) => {
        const s = String(unwrap(v) ?? '').trim();
        if (!s || s === '未知' || s === '无') return '';
        return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
      };
      const summarizeMap = (rawMap, limit = 4, withQty = false) => {
        const obj = unwrap(rawMap);
        if (!obj || typeof obj !== 'object') return '';
        const arr = [];
        for (const [k, v] of Object.entries(obj)) {
          if (!k || k.startsWith('$') || !v || typeof v !== 'object') continue;
          const entry = unwrap(v);
          if (withQty) {
            const q = unwrap(entry?.数量);
            arr.push(q !== undefined ? `${k}×${q}` : k);
          } else {
            arr.push(k);
          }
          if (arr.length >= limit) break;
        }
        return arr.join('、');
      };

      const hero = unwrap(statData?.主角) || {};
      const heroName = String(unwrap(hero?.姓名) || '主角').trim();
      const heroGender = String(unwrap(hero?.性别) || '').trim();
      const heroRealm = String(unwrap(hero?.境界) || '未知').trim();
      const heroSect = String(unwrap(hero?.宗门) || '').trim();

      for (const bucketKey of ['道侣', '人物']) {
        const bucket = unwrap(statData?.[bucketKey]);
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [name, raw] of Object.entries(bucket)) {
          if (!name || name.startsWith('$') || !raw || typeof raw !== 'object') continue;
          const obj = unwrap(raw);
          if (!isFemale(obj?.性别, obj, bucketKey === '道侣')) continue;
          const realm = String(unwrap(obj?.境界) || '未知').trim();
          const role =
            bucketKey === '道侣'
              ? String(unwrap(obj?.背景) || '道侣').trim()
              : String(unwrap(obj?.头衔) || '女修').trim();
          const bond = bucketKey === '道侣' ? unwrap(obj?.亲密) : unwrap(obj?.好感);
          list.push({
            key: `char::${name}`,
            side: 'char',
            name,
            bucket: bucketKey,
            realm,
            bgOrRole: role,
            bondLabel: bucketKey === '道侣' ? '亲密' : '好感',
            bondVal: bond ?? '—',
            relationStage: cleanLive(obj?.关系阶段, 18),
            liveStatus: String(unwrap(obj?.状态) || '正常').trim(),
            liveAttire: cleanLive(obj?.衣着, 36),
            liveAppearance: cleanLive(obj?.外观 || obj?.容貌 || obj?.描述, 46),
            height: cleanLive(obj?.身高, 14),
            personality: cleanLive(obj?.性格, 28),
            innerVoice: cleanLive(obj?.心声, 44),
            imprint: cleanLive(obj?.印记, 32),
            abilities: cleanLive(obj?.神通, 28),
          });
        }
      }

      if (isFemale(heroGender, hero, false)) {
        const heroAppear = [cleanLive(hero?.容貌, 22), cleanLive(hero?.身形, 22)]
          .filter(Boolean)
          .join(' · ');
        list.push({
          key: `user::${heroName}`,
          side: 'user',
          name: heroName,
          bucket: '主角',
          realm: heroRealm,
          bgOrRole: heroSect || '女修主角',
          bondLabel: '自察',
          bondVal: '本尊',
          relationStage: '',
          liveStatus: String(unwrap(hero?.状态) || '无异常').trim(),
          liveAttire: cleanLive(hero?.衣着, 36),
          liveAppearance: heroAppear,
          height: '',
          personality: '',
          innerVoice: '',
          imprint: '',
          abilities: '',
          vitalEssence: unwrap(hero?.精血),
          divineSense: unwrap(hero?.神识),
          daoHeart: unwrap(hero?.道心),
          artifactsSummary: summarizeMap(hero?.器物, 4, false),
          bagSummary: summarizeMap(hero?.储物袋, 4, true),
        });
      }
      return list;
    };

    const renderEmblemSvg = (zone) => {
      if (zone === 'upper') {
        return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4c3 3.5 6 5.8 6 9.5a6 6 0 1 1-12 0C6 9.8 9 7.5 12 4Z"/><path d="M9 14c1.2 1.2 4.8 1.2 6 0"/><circle cx="12" cy="10.5" r="1.2"/></svg>`;
      }
      if (zone === 'core') {
        return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l6.5 9L12 21 5.5 12 12 3Z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 7v2.2M12 14.8V17"/></svg>`;
      }
      return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 18c4-1 7-4.5 8.5-10.5C15.5 10 17 13 19 15.5c-2.5 2-6.5 3.5-14 2.5Z"/><path d="M9 15.5c2.2-.8 4.2-2.4 5.5-4.8"/></svg>`;
    };

    let currentCtx = ctx || {};
    const initialStat = bridge.getStatData() || {};
    const initialHeroName = String(unwrap(initialStat?.主角?.姓名) || '主角').trim();
    const initialHostChar =
      currentCtx?.side === 'char'
        ? String(currentCtx?.charName || currentCtx?.targetCharName || '').trim()
        : '';
    const defaultTargetKey =
      currentCtx?.side === 'user'
        ? `user::${initialHeroName}`
        : initialHostChar
          ? `char::${initialHostChar}`
          : '';

    const localUi = {
      activeTargetKey: defaultTargetKey,
      lastHostCharName: initialHostChar,
      activeTab: 'parts', // 'parts' | 'toys' | 'logs' | 'plays'
      partGroup: 'all', // 'all' | 'upper' | 'core' | 'limbs'
      scanFocusNote: '',
      scanning: false,
      batch: {
        running: false,
        stopRequested: false,
        completed: 0,
        total: 0,
        batchIndex: 0,
        totalBatches: 0,
        currentNames: [],
      },
      modalBodyEl: null,
      modalActiveKey: defaultTargetKey,
    };

    const getEffectiveReport = (target, state) => {
      if (!target) return null;
      const reports = state?.reports && typeof state.reports === 'object' ? state.reports : {};
      if (reports[target.key]) return reports[target.key];
      const dismissed = state?.clearedKeys && typeof state.clearedKeys === 'object' ? state.clearedKeys : {};
      if (dismissed[target.key]) return null;
      return buildSandboxDemoReport(target);
    };

    const renderPartRowsHtml = (parts, groupFilter) => {
      const partArr = Array.isArray(parts) ? parts : [];
      const filtered =
        groupFilter === 'all' ? partArr : partArr.filter((p) => p && p.group === groupFilter);
      return `<div class="dyw-dqyd-part-list">${filtered
        .map((p) => {
          const pct = Math.max(0, Math.min(100, Number(p.devPercent) || 0));
          const toneCls = pct >= 75 ? ' is-high' : pct >= 45 ? ' is-mid' : '';
          return `<div class="dyw-dqyd-part-row" data-part-key="${esc(p.key)}">
            <div class="dyw-dqyd-part-head">
              <span class="dyw-dqyd-part-name">${esc(p.label)}</span>
              <span class="dyw-dqyd-part-metrics">
                <span class="dyw-dqyd-part-lv">LV.${esc(p.level ?? 0)}/5</span>
                <span class="dyw-dqyd-sep">·</span>
                <span class="dyw-dqyd-part-pct">${pct}%</span>
                <span class="dyw-dqyd-sep">·</span>
                <span class="dyw-dqyd-part-state${toneCls}">[${esc(p.stateTag || '未启')}]</span>
              </span>
            </div>
            <div class="dyw-dqyd-bar-track" aria-hidden="true"><div class="dyw-dqyd-bar-fill" style="width:${pct}%"></div></div>
            <div class="dyw-dqyd-part-comment">${esc(p.comment || '尚无评语')}</div>
          </div>`;
        })
        .join('')}</div>`;
    };

    const renderToysHtml = (report) => {
      const equipped = Array.isArray(report?.toys?.equipped) ? report.toys.equipped : [];
      const history = Array.isArray(report?.toys?.history) ? report.toys.history : [];
      return `
        <div class="dyw-dqyd-section">
          <div class="dyw-dqyd-sec-head">
            <span class="dyw-dqyd-sec-title">当前贴身穿戴</span>
            <span class="dyw-dqyd-sec-count">${equipped.length} 件</span>
          </div>
          ${
            equipped.length === 0
              ? '<div class="dyw-dqyd-item-desc">当前未穿戴任何情趣秘戏法器，道躯状态澄明。</div>'
              : `<div class="dyw-dqyd-item-list">${equipped
                  .map(
                    (it) => `<div class="dyw-dqyd-item-row">
                      <div class="dyw-dqyd-item-top">
                        <span class="dyw-dqyd-item-name">${esc(it.name || '未知法器')}</span>
                        <span class="dyw-dqyd-item-meta">${esc(it.part || '随身')} · ${esc(it.effect || '灵韵蕴养')}</span>
                      </div>
                      <div class="dyw-dqyd-item-desc">${esc(it.reaction || '静息贴合。')}</div>
                    </div>`
                  )
                  .join('')}</div>`
          }
        </div>
        <div class="dyw-dqyd-section">
          <div class="dyw-dqyd-sec-head">
            <span class="dyw-dqyd-sec-title">曾用秘戏法器名录</span>
            <span class="dyw-dqyd-sec-count">${history.length} 项</span>
          </div>
          ${
            history.length === 0
              ? '<div class="dyw-dqyd-item-desc">尚无过往秘戏法器施用记录。</div>'
              : `<div class="dyw-dqyd-item-list">${history
                  .map(
                    (it) => `<div class="dyw-dqyd-item-row">
                      <div class="dyw-dqyd-item-top">
                        <span class="dyw-dqyd-item-name">${esc(it.name || '秘戏法器')}</span>
                        <span class="dyw-dqyd-item-meta">${esc(it.part || '全身')}${it.uses !== undefined ? ` · 累计 ${esc(it.uses)} 次` : ''}</span>
                      </div>
                      <div class="dyw-dqyd-item-desc">${esc(it.note || '已留存躯体记忆。')}</div>
                    </div>`
                  )
                  .join('')}</div>`
          }
        </div>`;
    };

    const renderLogsAndExpHtml = (report, isFemaleUserTarget) => {
      const exp = report?.experienceCounters || {};
      const groups = [
        { title: '亲昵侍奉经验', data: exp.intimacy || {} },
        { title: '灵肉交合与绝顶计数', data: exp.union || {} },
        { title: '调教境遇与心防印记', data: exp.discipline || {} },
        ...(isFemaleUserTarget
          ? [
              {
                title: '女修主角孕育记录',
                data: {
                  怀孕次数: report?.pregnancyCount ?? exp.pregnancy?.怀孕次数 ?? 0,
                  孕育历时: report?.pregnancyStatus || exp.pregnancy?.孕育历时 || '未孕',
                },
              },
            ]
          : []),
      ];
      const logs = Array.isArray(report?.trainingLogs) ? report.trainingLogs : [];
      return `
        <div class="dyw-dqyd-section">
          <div class="dyw-dqyd-sec-head">
            <span class="dyw-dqyd-sec-title">细分经验账目</span>
            <span class="dyw-dqyd-sec-count">等宽实录</span>
          </div>
          ${groups
            .map((g) => {
              const entries = Object.entries(g.data || {});
              if (entries.length === 0) return '';
              return `<div class="dyw-dqyd-exp-group">
                <div class="dyw-dqyd-exp-gtitle">${esc(g.title)}</div>
                <div class="dyw-dqyd-exp-grid">${entries
                  .map(
                    ([k, v]) => `<div class="dyw-dqyd-exp-cell">
                      <span class="dyw-dqyd-exp-k">${esc(k)}</span>
                      <span class="dyw-dqyd-exp-v">${esc(v)}</span>
                    </div>`
                  )
                  .join('')}</div>
              </div>`;
            })
            .join('')}
        </div>
        <div class="dyw-dqyd-section">
          <div class="dyw-dqyd-sec-head">
            <span class="dyw-dqyd-sec-title">被调教经历与蜕变档案</span>
            <span class="dyw-dqyd-sec-count">${logs.length} 条</span>
          </div>
          ${
            logs.length === 0
              ? '<div class="dyw-dqyd-item-desc">尚未收录特殊调教事件，随剧情推进或扫描后自动记入。</div>'
              : `<div class="dyw-dqyd-item-list">${logs
                  .map(
                    (lg) => `<div class="dyw-dqyd-item-row">
                      <div class="dyw-dqyd-item-top">
                        <span class="dyw-dqyd-item-name">${esc(lg.title || '经历记录')}</span>
                        <span class="dyw-dqyd-item-meta">${esc(lg.when || '近日')}</span>
                      </div>
                      <div class="dyw-dqyd-item-desc">${esc(lg.detail || '')}</div>
                    </div>`
                  )
                  .join('')}</div>`
          }
        </div>`;
    };

    const renderPlaysHtml = (report) => {
      const plays = Array.isArray(report?.unlockedPlays) ? report.unlockedPlays : [];
      return `
        <div class="dyw-dqyd-section">
          <div class="dyw-dqyd-sec-head">
            <span class="dyw-dqyd-sec-title">已解锁玩法词条</span>
            <span class="dyw-dqyd-sec-count">${plays.length} 项</span>
          </div>
          ${
            plays.length === 0
              ? '<div class="dyw-dqyd-item-desc">当前尚未解锁特殊玩法词条，可随亲密互动或调教逐步开启。</div>'
              : `<div class="dyw-dqyd-item-list">${plays
                  .map(
                    (pl) => `<div class="dyw-dqyd-item-row">
                      <div class="dyw-dqyd-item-top">
                        <span class="dyw-dqyd-item-name">${esc(pl.name || '玩法词条')}</span>
                        <span class="dyw-dqyd-item-meta">${esc(pl.stage || '初尝')}</span>
                      </div>
                      <div class="dyw-dqyd-item-desc">${esc(pl.desc || '')}</div>
                    </div>`
                  )
                  .join('')}</div>`
          }
        </div>`;
    };

    const renderLiveMvuStripHtml = (target, isFemaleUserTarget) => {
      if (!target) return '';
      const row1Parts = [
        `<span class="dyw-dqyd-live-kicker">MVU实时</span>`,
        `<span>境界：<strong>${esc(target.realm || '未知')}</strong></span>`,
      ];
      if (isFemaleUserTarget) {
        if (target.vitalEssence !== undefined) {
          row1Parts.push(`<span>精血：<strong>${esc(target.vitalEssence)}</strong></span>`);
        }
        if (target.divineSense !== undefined) {
          row1Parts.push(`<span>神识：<strong>${esc(target.divineSense)}</strong></span>`);
        }
      } else {
        const relSuffix = target.relationStage ? `（${esc(target.relationStage)}）` : '';
        row1Parts.push(
          `<span>${esc(target.bondLabel)}：<strong>${esc(target.bondVal)}</strong>${relSuffix}</span>`
        );
      }
      row1Parts.push(`<span>状态：<strong>${esc(target.liveStatus || '正常')}</strong></span>`);
      if (target.liveAttire) {
        row1Parts.push(`<span>外衣：<strong>${esc(target.liveAttire)}</strong></span>`);
      }

      const row2Parts = [];
      if (target.imprint) {
        row2Parts.push(`<span>印记：<strong>${esc(target.imprint)}</strong></span>`);
      }
      if (target.innerVoice) {
        row2Parts.push(`<span>心声：「${esc(target.innerVoice)}」</span>`);
      } else if (target.liveAppearance) {
        row2Parts.push(`<span>外貌：${esc(target.liveAppearance)}</span>`);
      }
      if (isFemaleUserTarget && target.artifactsSummary) {
        row2Parts.push(`<span>器物：${esc(target.artifactsSummary)}</span>`);
      }

      return `<div class="dyw-dqyd-live-strip" data-dqyd-live-mvu="1">
        <div class="dyw-dqyd-live-row">${row1Parts.join('<span class="dyw-dqyd-sep">·</span>')}</div>
        ${
          row2Parts.length > 0
            ? `<div class="dyw-dqyd-live-row">${row2Parts.join('<span class="dyw-dqyd-sep">·</span>')}</div>`
            : ''
        }
      </div>`;
    };

    const renderPlaqueHtml = (target, report, isFemaleUserTarget) => {
      const cravingsText =
        Array.isArray(report.cravings) && report.cravings.length > 0
          ? report.cravings.join(' · ')
          : '尚未显露隐秘渴求';
      return `<div class="dyw-dqyd-plaque">
        <div class="dyw-dqyd-plaque-top">
          <span class="dyw-dqyd-target-name">${esc(target.name)} · ${esc(target.bgOrRole)}</span>
          <span class="dyw-dqyd-tier-text">LV.${esc(report.tierLevel ?? 0)} ${esc(report.tierTitle || '未启')}</span>
        </div>
        ${renderLiveMvuStripHtml(target, isFemaleUserTarget)}
        <div class="dyw-dqyd-meta-line">
          <span>元阴：<strong>${esc(report.chastityMark || '元阴澄明')}</strong></span>
          <span class="dyw-dqyd-sep">·</span>
          <span>当前穿戴：<strong>${esc(report.equippedSummary || '未穿戴')}</strong></span>
        </div>
        <div class="dyw-dqyd-meta-line">
          <span>体态：${esc(report.bodyFigure || '亭亭玉立')}</span>
          <span class="dyw-dqyd-sep">·</span>
          <span>隐秘渴求：${esc(cravingsText)}</span>
        </div>
        <div class="dyw-dqyd-kpi-grid">
          <div class="dyw-dqyd-kpi">
            <span class="dyw-dqyd-kpi-lbl">敏感总评</span>
            <span class="dyw-dqyd-kpi-val is-gold">${esc(report.sensitivityScore ?? 0)} / 100</span>
          </div>
          <div class="dyw-dqyd-kpi">
            <span class="dyw-dqyd-kpi-lbl">情潮灵压</span>
            <span class="dyw-dqyd-kpi-val is-lust">${esc(report.arousalCurrent ?? 0)} / ${esc(report.arousalMax ?? 1000)}</span>
          </div>
          <div class="dyw-dqyd-kpi">
            <span class="dyw-dqyd-kpi-lbl">神魂沉沦度</span>
            <span class="dyw-dqyd-kpi-val is-violet">${esc(report.erosionScore ?? 0)} / 100</span>
          </div>
          <div class="dyw-dqyd-kpi">
            <span class="dyw-dqyd-kpi-lbl">已解锁玩法</span>
            <span class="dyw-dqyd-kpi-val is-jade">${esc((report.unlockedPlays || []).length)} 项</span>
          </div>
        </div>
        ${
          isFemaleUserTarget
            ? `<div class="dyw-dqyd-preg-bar" data-dqyd-pregnancy-bar="1">
                <span class="dyw-dqyd-preg-title">女修主角专属 · 怀孕次数</span>
                <span class="dyw-dqyd-preg-val">${esc(report.pregnancyCount ?? 0)} 次 · ${esc(report.pregnancyStatus || '未孕')}</span>
              </div>`
            : ''
        }
      </div>`;
    };

    const renderHighlightsHtml = (report) => {
      const items = Array.isArray(report?.highlights) ? report.highlights.slice(0, 3) : [];
      if (items.length === 0) return '';
      return `<div class="dyw-dqyd-highlights">${items
        .map(
          (hl) => `<div class="dyw-dqyd-hl-card">
            <span class="dyw-dqyd-hl-emblem">${renderEmblemSvg(hl.zone)}</span>
            <div class="dyw-dqyd-hl-body">
              <span class="dyw-dqyd-hl-title">${esc(hl.badgeTitle || '灵枢特写')}</span>
              <span class="dyw-dqyd-hl-cap">${esc(hl.caption || '')}</span>
            </div>
          </div>`
        )
        .join('')}</div>`;
    };

    const getOutputMode = () => {
      const m = bridge?.getOutputMode?.() || currentCtx?.outputMode || 'main-chat';
      return m === 'extra-api' ? 'extra-api' : 'main-chat';
    };

    const normalizeMainBatchSize = (val) => {
      const n = Number(val);
      return n === 1 || n === 6 ? n : 3;
    };

    const getMainChatBatchSize = (stateOverride) => {
      const uiCfg = bridge?.getUiSettings?.() || {};
      const st = stateOverride || bridge?.getWidgetState?.() || {};
      return normalizeMainBatchSize(uiCfg?.mainChatBatchSize ?? st?.mainChatBatchSize);
    };

    const getPendingScanList = () => {
      const list = bridge?.getPendingActions?.() || [];
      return Array.isArray(list) ? list : [];
    };

    const orderTargetsUnscannedFirst = (allTargets, state) => {
      const reports = state?.reports && typeof state.reports === 'object' ? state.reports : {};
      const unscanned = [];
      const scanned = [];
      for (const t of allTargets || []) {
        if (!reports[t.key]) unscanned.push(t);
        else scanned.push(t);
      }
      return [...unscanned, ...scanned];
    };

    const buildSingleTargetPayload = (target, focusNoteOverride) => {
      const focusNote = String(
        focusNoteOverride !== undefined ? focusNoteOverride : localUi.scanFocusNote || ''
      ).trim();
      return {
        kind: 'scan_single',
        text: `扫描解析「${target?.name || '目标'}」道躯全维度报告（紧凑元组）${focusNote ? ` · 侧重：${focusNote}` : ''}`,
        targetKey: target?.key || '',
        targetName: target?.name || '',
        targetSide: target?.side || 'char',
        focusNote,
      };
    };

    const buildMainChatQueuePayload = (sliceTargets, totalRemaining, batchSize) => {
      if (!Array.isArray(sliceTargets) || sliceTargets.length === 0) return null;
      const first = sliceTargets[0];
      const focusNote = String(
        first?.focusNote !== undefined ? first.focusNote : localUi.scanFocusNote || ''
      ).trim();
      if (sliceTargets.length === 1) {
        return buildSingleTargetPayload(first, focusNote);
      }
      const names = sliceTargets.map((t) => t.name).join('、');
      return {
        kind: 'scan_batch',
        text: `本轮随正文解析 ${sliceTargets.length} 人（${names}；每轮档位 ${batchSize} 人，队列余 ${totalRemaining} 人，紧凑元组）${focusNote ? ` · 侧重：${focusNote}` : ''}`,
        targetName: names,
        targets: sliceTargets.map((t) => ({ key: t.key, name: t.name, side: t.side || 'char' })),
        maxTargets: batchSize,
        focusNote,
      };
    };

    const buildChunkBatchPayload = (chunkTargets, batchIdx, totalBatches) => {
      const focusNote = String(localUi.scanFocusNote || '').trim();
      if (chunkTargets.length === 1) {
        return buildSingleTargetPayload(chunkTargets[0], focusNote);
      }
      const names = chunkTargets.map((t) => t.name).join('、');
      return {
        kind: 'scan_batch',
        text: `分批解析第 ${batchIdx}/${totalBatches} 批（仅限本批 ${chunkTargets.length} 人：${names}，紧凑元组）${focusNote ? ` · 侧重：${focusNote}` : ''}`,
        targetName: names,
        targets: chunkTargets.map((t) => ({ key: t.key, name: t.name, side: t.side })),
        batchIndex: batchIdx,
        totalBatches,
        maxTargets: 2,
        focusNote,
      };
    };

    const setMainChatBatchSize = async (rawSize) => {
      const nextSize = normalizeMainBatchSize(rawSize);
      try {
        bridge.setUiSettings?.({ mainChatBatchSize: nextSize });
        bridge.setWidgetState?.((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          mainChatBatchSize: nextSize,
        }));

        const state = bridge.getWidgetState?.() || {};
        const queuedList = Array.isArray(state?.queuedMainTargets) ? state.queuedMainTargets : [];
        if (getOutputMode() !== 'extra-api' && queuedList.length > 0) {
          const nextSlice = queuedList.slice(0, nextSize);
          const nextPayload = buildMainChatQueuePayload(nextSlice, queuedList.length, nextSize);
          bridge.clearPendingActions?.();
          if (nextPayload) {
            await bridge.enqueueAction(nextPayload, { immediate: false });
          }
          bridge.notify?.(
            'info',
            `每轮档位已切换为 ${nextSize} 人，本轮待办已同步刷新为：${nextSlice
              .map((t) => t.name)
              .join('、')}`
          );
        } else {
          bridge.notify?.('info', `随正文每轮解析档位已切换为 ${nextSize} 人（紧凑元组省流）`);
        }
      } catch (err) {
        bridge.notify?.('error', `切换每轮人数档位失败：${err?.message || '未知错误'}`);
      } finally {
        renderNarrow();
        renderWideModal();
      }
    };

    const queueScan = async (mode, target, allTargets) => {
      const state = bridge.getWidgetState?.() || {};
      const focusNote = String(localUi.scanFocusNote || '').trim();
      const batchSize = getMainChatBatchSize(state);
      let orderedQueue = [];

      if (mode === 'batch') {
        orderedQueue = orderTargetsUnscannedFirst(allTargets, state).map((t) => ({
          key: t.key,
          name: t.name,
          side: t.side,
          focusNote,
        }));
      } else if (target) {
        const prevQueue = Array.isArray(state?.queuedMainTargets) ? state.queuedMainTargets : [];
        orderedQueue = [
          { key: target.key, name: target.name, side: target.side, focusNote },
          ...prevQueue.filter((item) => item && item.key && item.key !== target.key),
        ];
      }
      if (orderedQueue.length === 0) return;

      const slice =
        mode === 'batch'
          ? orderedQueue.slice(0, batchSize)
          : orderedQueue.slice(0, Math.min(batchSize, orderedQueue.length));
      const head = slice[0];
      const headPayload = buildMainChatQueuePayload(slice, orderedQueue.length, batchSize);
      if (!headPayload) return;

      try {
        bridge.setWidgetState?.((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          queuedMainTargets: orderedQueue,
          mainChatBatchSize: batchSize,
          lastRequestedTarget: { key: head.key, name: head.name, side: head.side },
          activeTargetKey: head.key,
        }));
        bridge.clearPendingActions?.();
        await bridge.enqueueAction(headPayload, { immediate: false });
        const sliceNames = slice.map((t) => t.name).join('、');
        bridge.notify?.(
          'success',
          mode === 'batch' && orderedQueue.length > 1
            ? `已按未扫优先排入 ${orderedQueue.length} 人队列，本轮按 ${batchSize} 人/轮解析「${sliceNames}」`
            : `已将「${sliceNames}」挂入下轮待办，发送消息即随正文破限直出`
        );
      } catch (err) {
        bridge.notify?.('error', `道躯玉牒挂入待办失败：${err?.message || '未知错误'}`);
      } finally {
        renderNarrow();
        renderWideModal();
      }
    };

    const cancelPendingScans = () => {
      try {
        bridge.clearPendingActions?.();
        bridge.setWidgetState?.((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          queuedMainTargets: [],
        }));
        bridge.notify?.('info', '已取消挂入下轮的道躯玉牒待办队列');
      } catch (err) {
        bridge.notify?.('error', `取消待办失败：${err?.message || '未知错误'}`);
      }
      renderNarrow();
      renderWideModal();
    };

    const stopBatchScan = () => {
      if (!localUi.batch.running) return;
      localUi.batch.stopRequested = true;
      try {
        bridge.abortExtraApiRequest?.('用户手动停止道躯玉牒批量拓印');
      } catch (err) {
        console.warn('[daoqu-yudie] abortExtraApiRequest error:', err);
      }
      bridge.notify?.(
        'info',
        `已请求停止批量拓印，已完成的前 ${localUi.batch.completed}/${localUi.batch.total} 人档案将完整保留`
      );
      renderNarrow();
      renderWideModal();
    };

    const triggerScan = async (mode, target, allTargets) => {
      if (localUi.scanning || localUi.batch.running) return;

      if (mode !== 'batch') {
        if (!target) return;
        localUi.scanning = true;
        bridge.setWidgetState?.((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          lastRequestedTarget: { key: target.key, name: target.name, side: target.side },
          activeTargetKey: target.key,
        }));
        renderNarrow();
        renderWideModal();

        const actionPayload = buildSingleTargetPayload(target);
        try {
          bridge.clearPendingActions?.();
          await bridge.enqueueAction(actionPayload, { immediate: true });
        } catch (err) {
          bridge.notify?.('error', `道躯玉牒扫描触发异常：${err?.message || '未知错误'}`);
        } finally {
          localUi.scanning = false;
          renderNarrow();
          renderWideModal();
        }
        return;
      }

      // 严禁单次打包超过 2 人！全员解析自动切分为每批最多 2 人的顺序微队列
      const state = bridge.getWidgetState?.() || {};
      const ordered = orderTargetsUnscannedFirst(allTargets || [], state);
      if (ordered.length === 0) return;

      const MAX_BATCH_SIZE = 2;
      const chunks = [];
      for (let idx = 0; idx < ordered.length; idx += MAX_BATCH_SIZE) {
        chunks.push(ordered.slice(idx, idx + MAX_BATCH_SIZE));
      }

      localUi.scanning = true;
      localUi.batch = {
        running: true,
        stopRequested: false,
        completed: 0,
        total: ordered.length,
        batchIndex: 0,
        totalBatches: chunks.length,
        currentNames: [],
      };
      renderNarrow();
      renderWideModal();

      let failedBatches = 0;
      let stoppedEarly = false;

      try {
        for (let bIdx = 0; bIdx < chunks.length; bIdx += 1) {
          if (localUi.batch.stopRequested) {
            stoppedEarly = true;
            break;
          }
          const chunk = chunks[bIdx];
          localUi.batch.batchIndex = bIdx + 1;
          localUi.batch.currentNames = chunk.map((t) => t.name);
          bridge.setWidgetState?.((prev) => ({
            ...(prev && typeof prev === 'object' ? prev : {}),
            lastRequestedTarget: { key: chunk[0].key, name: chunk[0].name, side: chunk[0].side },
          }));
          renderNarrow();
          renderWideModal();

          const chunkPayload = buildChunkBatchPayload(chunk, bIdx + 1, chunks.length);
          bridge.clearPendingActions?.();
          const res = await bridge.enqueueAction(chunkPayload, { immediate: true });
          const triggerRes = res?.triggerRes;

          if (localUi.batch.stopRequested || triggerRes?.aborted || res?.aborted) {
            stoppedEarly = true;
            break;
          }
          if (res?.ok === false || (triggerRes && triggerRes.ok === false)) {
            failedBatches += 1;
            bridge.notify?.(
              'warning',
              `第 ${bIdx + 1}/${chunks.length} 批（${chunk.map((t) => t.name).join('、')}）解析未完成，已保留前序 ${localUi.batch.completed} 人档案`
            );
            if (failedBatches >= 2) {
              stoppedEarly = true;
              break;
            }
          } else {
            localUi.batch.completed = Math.min(ordered.length, localUi.batch.completed + chunk.length);
          }
          renderNarrow();
          renderWideModal();
        }
      } catch (err) {
        bridge.notify?.(
          'error',
          `分批拓印异常中断（已保留 ${localUi.batch.completed}/${ordered.length} 人档案）：${err?.message || '未知错误'}`
        );
      } finally {
        const doneCount = localUi.batch.completed;
        const totalCount = ordered.length;
        localUi.scanning = false;
        localUi.batch = {
          running: false,
          stopRequested: false,
          completed: 0,
          total: 0,
          batchIndex: 0,
          totalBatches: 0,
          currentNames: [],
        };
        if (stoppedEarly) {
          bridge.notify?.('info', `批量拓印已停止，已安全保留 ${doneCount}/${totalCount} 人道躯玉牒`);
        } else if (doneCount > 0 && chunks.length > 1) {
          bridge.notify?.('success', `全员分批拓印完成（共 ${doneCount}/${totalCount} 人，分 ${chunks.length} 批）`);
        }
        renderNarrow();
        renderWideModal();
      }
    };

    const renderChannelStatusHtml = (outputMode, pendingList, state, isModal) => {
      const isExtra = outputMode === 'extra-api';
      const batchSize = getMainChatBatchSize(state);
      const badgeText = isExtra ? '⚡ 当前跟随：额外API' : '✦ 当前跟随：随AI直出';
      const noteText = isExtra
        ? '每批最多 2 人分批拓印，紧凑元组省流'
        : '紧凑元组省流，日常剧情 0 输出';
      const cancelAct = isModal ? 'cancel-pending-modal' : 'cancel-pending';
      const stopAct = isModal ? 'stop-batch-modal' : 'stop-batch';
      const queuedList = Array.isArray(state?.queuedMainTargets) ? state.queuedMainTargets : [];

      const tierSelectorHtml = !isExtra
        ? `<div class="dyw-dqyd-tier-group" role="group" aria-label="随正文每轮人数档位" data-dqyd-tier-group="1">
            <span class="dyw-dqyd-tier-label">每轮:</span>
            ${[1, 3, 6]
              .map(
                (sz) =>
                  `<button type="button" class="dyw-dqyd-tier-btn${batchSize === sz ? ' is-active' : ''}" data-dqyd-batch-size="${sz}" aria-pressed="${batchSize === sz}">${sz}人</button>`
              )
              .join('')}
          </div>`
        : '';

      const batchProgressHtml = localUi.batch.running
        ? `<div class="dyw-dqyd-batch-bar" data-dqyd-batch-progress="1">
            <span class="dyw-dqyd-batch-text">正在分批拓印 (${localUi.batch.completed}/${localUi.batch.total} · 第 ${localUi.batch.batchIndex}/${localUi.batch.totalBatches} 批：${esc(localUi.batch.currentNames.join('、'))})…</span>
            <button type="button" class="dyw-dqyd-btn is-danger" data-dqyd-act="${stopAct}"${localUi.batch.stopRequested ? ' disabled' : ''}>${localUi.batch.stopRequested ? '正在停止…' : '⏹ 停止批量'}</button>
          </div>`
        : '';

      const hasMainPending = !isExtra && (pendingList.length > 0 || queuedList.length > 0);
      const activeSlice = queuedList.slice(0, batchSize);
      const sliceNames = activeSlice.map((t) => t?.name).filter(Boolean).join('、');
      const pendingBannerText =
        queuedList.length > activeSlice.length
          ? `✦ 已挂入下轮待办队列（本轮 ${activeSlice.length} 人：${esc(sliceNames)} · 总余 ${queuedList.length} 人 · 档位 ${batchSize} 人/轮）`
          : activeSlice.length > 1
            ? `✦ 已挂入下轮待办（本轮 ${activeSlice.length} 人：${esc(sliceNames)} · 档位 ${batchSize} 人/轮）· 发消息随正文破限直出`
            : `✦ 已挂入下轮待办（${sliceNames ? `目标：${esc(sliceNames)}` : `${pendingList.length} 项`}）· 发消息随正文破限直出`;

      const pendingHtml = hasMainPending
        ? `<div class="dyw-dqyd-pending-bar" data-dqyd-pending-banner="1">
            <span class="dyw-dqyd-pending-text">${pendingBannerText}</span>
            <button type="button" class="dyw-dqyd-btn" data-dqyd-act="${cancelAct}">取消待办</button>
          </div>`
        : '';

      return `
        <div class="dyw-dqyd-mode-bar" data-dqyd-output-mode="${outputMode}" data-dqyd-batch-tier="${batchSize}">
          <span class="dyw-dqyd-mode-badge ${isExtra ? 'is-extra' : 'is-main'}">${badgeText}</span>
          ${tierSelectorHtml}
          <span class="dyw-dqyd-mode-note">${noteText}</span>
        </div>
        ${batchProgressHtml}
        ${pendingHtml}
      `;
    };

    const renderWideModal = (forceInitial = false) => {
      const bodyEl = localUi.modalBodyEl;
      if (!bodyEl || (!forceInitial && !bodyEl.isConnected)) return;
      const maskEl = bodyEl.closest?.('.nyp-widget-submodal-mask');
      const isMob = Boolean(currentCtx?.isMobileMode ?? bridge?.isMobile);
      const modeCls = isMob ? 'is-mobile-mode' : 'is-desktop-mode';
      if (maskEl) {
        maskEl.setAttribute('data-dqyd-mode', isMob ? 'mobile' : 'desktop');
      }
      const stat = bridge.getStatData() || {};
      const state = bridge.getWidgetState() || {};
      const outputMode = getOutputMode();
      const isExtraMode = outputMode === 'extra-api';
      const pendingList = getPendingScanList();
      const targets = collectEligibleTargets(stat);
      if (targets.length === 0) {
        bodyEl.innerHTML = `<div class="dyw-dqyd dyw-dqyd-modal is-modal-host ${modeCls}"><div class="dyw-dqyd-empty"><span class="dyw-dqyd-empty-title">暂无可析道躯目标</span><span class="dyw-dqyd-empty-desc">当前在场暂无符合条件的女性角色。</span></div></div>`;
        return;
      }
      const activeTarget =
        targets.find((t) => t.key === localUi.modalActiveKey) ||
        targets.find((t) => t.key === localUi.activeTargetKey) ||
        targets[0];
      localUi.modalActiveKey = activeTarget.key;
      const report = getEffectiveReport(activeTarget, state);
      const isFemaleUserTarget = activeTarget.side === 'user';
      const busy = localUi.scanning || localUi.batch.running;

      const rosterHtml = `<div class="dyw-dqyd-roster" role="tablist" aria-label="在场可解析众女切换">${targets
        .map(
          (t) =>
            `<button type="button" class="dyw-dqyd-roster-btn${t.key === activeTarget.key ? ' is-active' : ''}" data-dqyd-modal-target="${esc(t.key)}">${esc(t.name)}${t.side === 'user' ? '（本尊）' : ''}</button>`
        )
        .join('')}</div>`;

      const modalHeadOpsHtml = isExtraMode
        ? `<button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="scan-single-modal"${busy ? ' disabled' : ''}>${busy ? '灵枢扫描中…' : '⚡ 额外API即时扫'}</button>
           <button type="button" class="dyw-dqyd-btn is-jade" data-dqyd-act="scan-batch-modal"${busy ? ' disabled' : ''}>${localUi.batch.running ? `分批中 (${localUi.batch.completed}/${localUi.batch.total})` : `⚡ 全员额外API解析 (${targets.length})`}</button>`
        : `<button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="queue-single-modal">✦ 纳入下轮随正文</button>
           <button type="button" class="dyw-dqyd-btn is-jade" data-dqyd-act="scan-single-modal"${busy ? ' disabled' : ''}>${busy ? '静默扫描中…' : '⚡ 当场静默扫'}</button>
           <button type="button" class="dyw-dqyd-btn" data-dqyd-act="queue-batch-modal">✦ 众女纳入下轮 (${targets.length})</button>
           <button type="button" class="dyw-dqyd-btn" data-dqyd-act="scan-batch-modal"${busy ? ' disabled' : ''}>${localUi.batch.running ? `分批中 (${localUi.batch.completed}/${localUi.batch.total})` : '⚡ 众女静默扫'}</button>`;

      const modalEmptyOpsHtml = isExtraMode
        ? `<div class="dyw-dqyd-btn-row">
            <button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="scan-single-modal"${busy ? ' disabled' : ''}>${busy ? '灵枢扫描中…' : '⚡ 额外API即时扫'}</button>
           </div>`
        : `<div class="dyw-dqyd-btn-row">
            <button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="queue-single-modal">✦ 纳入下轮随正文</button>
            <button type="button" class="dyw-dqyd-btn is-jade" data-dqyd-act="scan-single-modal"${busy ? ' disabled' : ''}>${busy ? '静默扫描中…' : '⚡ 当场静默扫'}</button>
           </div>`;

      bodyEl.innerHTML = `<div class="dyw-dqyd dyw-dqyd-modal is-modal-host ${modeCls}" data-dqyd-modal-active="${esc(activeTarget.key)}" data-dqyd-output-mode="${outputMode}">
        <div class="dyw-dqyd-head">
          <div class="dyw-dqyd-title-wrap">
            <span class="dyw-dqyd-title">道躯玉牒 · 玄牝灵枢详尽全览</span>
            <span class="dyw-dqyd-subtitle">实时监测 · ${targets.length} 位可析道躯${report?.updatedAt ? ` · ${report.updatedAt}` : ''}</span>
          </div>
          <div class="dyw-dqyd-head-ops">
            ${modalHeadOpsHtml}
          </div>
        </div>
        ${renderChannelStatusHtml(outputMode, pendingList, state, true)}
        ${rosterHtml}
        ${
          !report
            ? `${renderLiveMvuStripHtml(activeTarget, isFemaleUserTarget)}
               <div class="dyw-dqyd-empty">
                <span class="dyw-dqyd-empty-title">尚未拓印「${esc(activeTarget.name)}」的道躯灵脉</span>
                <span class="dyw-dqyd-empty-desc">${
                  isExtraMode
                    ? '上方已同步最新 MVU 态势，9 大部位默认留空待扫。点击下方按钮即可走额外 API 立即解析 9 大部位开发度、秘戏法器、调教经历与玩法报告。'
                    : '上方已同步最新 MVU 态势，9 大部位默认留空待扫。可点击「✦ 纳入下轮随正文」在下次发消息时随主对话破限直出，或点击「⚡ 当场静默扫」立即解析。'
                }</span>
                ${modalEmptyOpsHtml}
              </div>`
            : `${renderPlaqueHtml(activeTarget, report, isFemaleUserTarget)}
               ${renderHighlightsHtml(report)}
               <div class="dyw-dqyd-modal-cols">
                 <div class="dyw-dqyd-modal-col">
                   <div class="dyw-dqyd-sec-head">
                     <span class="dyw-dqyd-sec-title">九大细分部位开发详评</span>
                     <span class="dyw-dqyd-sec-count">9 / 9 部位</span>
                   </div>
                   ${renderPartRowsHtml(report.parts || [], 'all')}
                 </div>
                 <div class="dyw-dqyd-modal-col">
                   ${renderToysHtml(report)}
                   ${renderPlaysHtml(report)}
                   ${renderLogsAndExpHtml(report, isFemaleUserTarget)}
                 </div>
               </div>`
        }
      </div>`;
    };

    const openWideJadeRegister = () => {
      localUi.modalActiveKey = localUi.activeTargetKey;
      let boundBodyEl = null;
      let boundClickHandler = null;
      bridge.openSubModal({
        title: '道躯玉牒 · 玄牝灵枢鉴',
        render(bodyEl) {
          localUi.modalBodyEl = bodyEl;
          boundBodyEl = bodyEl;
          const onModalClick = (ev) => {
            const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
            const hit = path.find((n) => n && n.nodeType === 1 && n.getAttribute);
            if (!hit) return;
            const tierBtn = hit.closest?.('[data-dqyd-batch-size]');
            if (tierBtn) {
              const sz = Number(tierBtn.getAttribute('data-dqyd-batch-size'));
              void setMainChatBatchSize(sz);
              return;
            }
            const targetBtn = hit.closest?.('[data-dqyd-modal-target]');
            if (targetBtn) {
              const nextKey = targetBtn.getAttribute('data-dqyd-modal-target') || '';
              localUi.modalActiveKey = nextKey;
              localUi.activeTargetKey = nextKey;
              bridge.setWidgetState?.((prev) => ({
                ...(prev && typeof prev === 'object' ? prev : {}),
                activeTargetKey: nextKey,
              }));
              renderWideModal();
              renderNarrow();
              return;
            }
            const actBtn = hit.closest?.('[data-dqyd-act]');
            if (!actBtn) return;
            const act = actBtn.getAttribute('data-dqyd-act');
            const stat = bridge.getStatData() || {};
            const targets = collectEligibleTargets(stat);
            const curT = targets.find((t) => t.key === localUi.modalActiveKey) || targets[0];
            if (act === 'scan-single-modal' && curT) {
              void triggerScan('single', curT, targets);
            } else if (act === 'scan-batch-modal' && targets.length > 0) {
              void triggerScan('batch', curT, targets);
            } else if (act === 'stop-batch-modal') {
              stopBatchScan();
            } else if (act === 'queue-single-modal' && curT) {
              void queueScan('single', curT, targets);
            } else if (act === 'queue-batch-modal' && targets.length > 0) {
              void queueScan('batch', curT, targets);
            } else if (act === 'cancel-pending-modal') {
              cancelPendingScans();
            }
          };
          boundClickHandler = onModalClick;
          bodyEl.addEventListener('click', onModalClick);
          renderWideModal(true);
        },
        onClose() {
          if (boundBodyEl && boundClickHandler) {
            boundBodyEl.removeEventListener('click', boundClickHandler);
          }
          if (boundBodyEl && localUi.modalBodyEl === boundBodyEl) {
            localUi.modalBodyEl = null;
          }
          boundBodyEl = null;
          boundClickHandler = null;
        },
      });
    };

    const renderNarrow = () => {
      const stat = bridge.getStatData() || {};
      const state = bridge.getWidgetState() || {};
      const outputMode = getOutputMode();
      const isExtraMode = outputMode === 'extra-api';
      const pendingList = getPendingScanList();
      const targets = collectEligibleTargets(stat);

      if (targets.length === 0) {
        rootEl.innerHTML = `<div class="dyw-dqyd" data-dqyd-output-mode="${outputMode}"><div class="dyw-dqyd-empty"><span class="dyw-dqyd-empty-title">暂无可解析女性道躯</span><span class="dyw-dqyd-empty-desc">当前场景内尚无符合条件的女性角色。</span></div></div>`;
        return;
      }

      const activeTarget =
        targets.find((t) => t.key === localUi.activeTargetKey) || targets[0];
      localUi.activeTargetKey = activeTarget.key;
      const report = getEffectiveReport(activeTarget, state);
      const isFemaleUserTarget = activeTarget.side === 'user';
      const busy = localUi.scanning || localUi.batch.running;

      const rosterHtml =
        targets.length > 1
          ? `<div class="dyw-dqyd-roster" role="tablist" aria-label="在场可解析众女快切">${targets
              .map(
                (t) =>
                  `<button type="button" class="dyw-dqyd-roster-btn${t.key === activeTarget.key ? ' is-active' : ''}" data-dqyd-target="${esc(t.key)}">${esc(t.name)}${t.side === 'user' ? '（本尊）' : ''}</button>`
              )
              .join('')}</div>`
          : '';

      const narrowScanBtnsHtml = isExtraMode
        ? `<button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="scan-single"${busy ? ' disabled' : ''}>${busy ? '扫描中…' : '⚡ 额外API即时扫'}</button>
           <button type="button" class="dyw-dqyd-btn is-jade" data-dqyd-act="scan-batch"${busy ? ' disabled' : ''}>${localUi.batch.running ? `分批中 (${localUi.batch.completed}/${localUi.batch.total})` : '⚡ 全员额外API解析'}</button>`
        : `<button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="queue-single">✦ 纳入下轮随正文</button>
           <button type="button" class="dyw-dqyd-btn is-jade" data-dqyd-act="scan-single"${busy ? ' disabled' : ''}>${busy ? '静默扫描中…' : '⚡ 当场静默扫'}</button>
           <button type="button" class="dyw-dqyd-btn" data-dqyd-act="queue-batch">✦ 众女纳入下轮</button>
           <button type="button" class="dyw-dqyd-btn" data-dqyd-act="scan-batch"${busy ? ' disabled' : ''}>${localUi.batch.running ? `分批中 (${localUi.batch.completed}/${localUi.batch.total})` : '⚡ 众女静默扫'}</button>`;

      const emptyActionBtnsHtml = isExtraMode
        ? `<div class="dyw-dqyd-btn-row">
            <button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="scan-single"${busy ? ' disabled' : ''}>${busy ? '灵枢扫描中…' : '⚡ 额外API即时扫'}</button>
          </div>`
        : `<div class="dyw-dqyd-btn-row">
            <button type="button" class="dyw-dqyd-btn is-primary" data-dqyd-act="queue-single">✦ 纳入下轮随正文</button>
            <button type="button" class="dyw-dqyd-btn is-jade" data-dqyd-act="scan-single"${busy ? ' disabled' : ''}>${busy ? '静默扫描中…' : '⚡ 当场静默扫'}</button>
          </div>`;

      let subViewHtml = '';
      if (!report) {
        subViewHtml = `
          ${renderLiveMvuStripHtml(activeTarget, isFemaleUserTarget)}
          <div class="dyw-dqyd-empty" data-dqyd-empty="1">
            <span class="dyw-dqyd-empty-title">尚未拓印「${esc(activeTarget.name)}」的道躯灵脉</span>
            <span class="dyw-dqyd-empty-desc">${
              isExtraMode
                ? '上方已同步最新 MVU 态势，9 大部位初始留空。点击下方「⚡ 额外API即时扫」即可由独立 API 静默解析全维度报告。'
                : '上方已同步最新 MVU 态势，9 大部位初始留空。可点击「✦ 纳入下轮随正文」随下轮主对话破限直出，或点击「⚡ 当场静默扫」立即解析。'
            }</span>
            ${emptyActionBtnsHtml}
          </div>`;
      } else {
        let tabBody = '';
        if (localUi.activeTab === 'parts') {
          const filters = [
            { id: 'all', label: '全部 (9)' },
            { id: 'upper', label: '上躯 (3)' },
            { id: 'core', label: '核心 (4)' },
            { id: 'limbs', label: '肢体后庭 (2)' },
          ];
          tabBody = `
            ${renderHighlightsHtml(report)}
            <div class="dyw-dqyd-filter-row" role="group" aria-label="部位分组筛选">
              ${filters
                .map(
                  (f) =>
                    `<button type="button" class="dyw-dqyd-filter-btn${localUi.partGroup === f.id ? ' is-active' : ''}" data-dqyd-part-group="${f.id}">${f.label}</button>`
                )
                .join('')}
            </div>
            ${renderPartRowsHtml(report.parts || [], localUi.partGroup)}
          `;
        } else if (localUi.activeTab === 'toys') {
          tabBody = renderToysHtml(report);
        } else if (localUi.activeTab === 'logs') {
          tabBody = renderLogsAndExpHtml(report, isFemaleUserTarget);
        } else {
          tabBody = renderPlaysHtml(report);
        }

        subViewHtml = `
          ${renderPlaqueHtml(activeTarget, report, isFemaleUserTarget)}
          <div class="dyw-dqyd-tabs" role="tablist" aria-label="道躯玉牒子视图">
            <button type="button" class="dyw-dqyd-tab${localUi.activeTab === 'parts' ? ' is-active' : ''}" data-dqyd-tab="parts" role="tab" aria-selected="${localUi.activeTab === 'parts'}">部位开发</button>
            <button type="button" class="dyw-dqyd-tab${localUi.activeTab === 'toys' ? ' is-active' : ''}" data-dqyd-tab="toys" role="tab" aria-selected="${localUi.activeTab === 'toys'}">秘戏法器</button>
            <button type="button" class="dyw-dqyd-tab${localUi.activeTab === 'logs' ? ' is-active' : ''}" data-dqyd-tab="logs" role="tab" aria-selected="${localUi.activeTab === 'logs'}">调教经历</button>
            <button type="button" class="dyw-dqyd-tab${localUi.activeTab === 'plays' ? ' is-active' : ''}" data-dqyd-tab="plays" role="tab" aria-selected="${localUi.activeTab === 'plays'}">解锁玩法</button>
          </div>
          ${tabBody}
        `;
      }

      rootEl.innerHTML = `<div class="dyw-dqyd" data-dqyd-active-target="${esc(activeTarget.key)}" data-dqyd-output-mode="${outputMode}">
        <div class="dyw-dqyd-head">
          <div class="dyw-dqyd-title-wrap">
            <span class="dyw-dqyd-title">道躯玉牒 · 玄牝灵枢鉴</span>
            <span class="dyw-dqyd-subtitle">在场可析 ${targets.length} 人 · 私有玉牒隔离存储</span>
          </div>
          <div class="dyw-dqyd-head-ops">
            <button type="button" class="dyw-dqyd-btn" data-dqyd-act="open-wide" title="在大屏双栏玉牒中纵览全部指标">⤢ 展开详尽玉牒</button>
          </div>
        </div>
        ${renderChannelStatusHtml(outputMode, pendingList, state, false)}
        ${rosterHtml}
        <div class="dyw-dqyd-scanbar">
          <input type="text" class="dyw-dqyd-focus-inp" data-dqyd-focus-input="1" value="${esc(localUi.scanFocusNote)}" placeholder="选填扫描侧重（如：核查新穿戴法器/神魂沉沦）…" aria-label="补充扫描解析侧重" />
          ${narrowScanBtnsHtml}
        </div>
        ${subViewHtml}
        <div class="dyw-dqyd-foot-note">
          <span>${esc(report?.updatedAt || '尚未拓印，等待首次扫描')}</span>
          ${
            report
              ? `<button type="button" class="dyw-dqyd-btn" data-dqyd-act="clear-current" title="清空当前角色玉牒以测试空态或重新拓印">重置当前卷</button>`
              : ''
          }
        </div>
      </div>`;
    };

    const onClick = (ev) => {
      const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
      const hit = path.find((n) => n && n.nodeType === 1 && n.getAttribute);
      if (!hit) return;

      const tierBtn = hit.closest?.('[data-dqyd-batch-size]');
      if (tierBtn) {
        const sz = Number(tierBtn.getAttribute('data-dqyd-batch-size'));
        void setMainChatBatchSize(sz);
        return;
      }

      const targetBtn = hit.closest?.('[data-dqyd-target]');
      if (targetBtn) {
        const nextKey = targetBtn.getAttribute('data-dqyd-target') || '';
        localUi.activeTargetKey = nextKey;
        bridge.setWidgetState?.((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          activeTargetKey: nextKey,
        }));
        renderNarrow();
        return;
      }

      const tabBtn = hit.closest?.('[data-dqyd-tab]');
      if (tabBtn) {
        localUi.activeTab = tabBtn.getAttribute('data-dqyd-tab') || 'parts';
        renderNarrow();
        return;
      }

      const grpBtn = hit.closest?.('[data-dqyd-part-group]');
      if (grpBtn) {
        localUi.partGroup = grpBtn.getAttribute('data-dqyd-part-group') || 'all';
        renderNarrow();
        return;
      }

      const actBtn = hit.closest?.('[data-dqyd-act]');
      if (!actBtn) return;
      const act = actBtn.getAttribute('data-dqyd-act');
      const stat = bridge.getStatData() || {};
      const targets = collectEligibleTargets(stat);
      const curT = targets.find((t) => t.key === localUi.activeTargetKey) || targets[0];

      if (act === 'open-wide') {
        openWideJadeRegister();
      } else if (act === 'queue-single' && curT) {
        void queueScan('single', curT, targets);
      } else if (act === 'queue-batch' && targets.length > 0) {
        void queueScan('batch', curT, targets);
      } else if (act === 'cancel-pending') {
        cancelPendingScans();
      } else if (act === 'stop-batch') {
        stopBatchScan();
      } else if (act === 'scan-single' && curT) {
        void triggerScan('single', curT, targets);
      } else if (act === 'scan-batch' && targets.length > 0) {
        void triggerScan('batch', curT, targets);
      } else if (act === 'clear-current' && curT) {
        bridge.setWidgetState((prev) => {
          const cur = prev && typeof prev === 'object' ? prev : {};
          const nextReports = { ...(cur.reports || {}) };
          delete nextReports[curT.key];
          const nextCleared = { ...(cur.clearedKeys || {}), [curT.key]: true };
          return { ...cur, reports: nextReports, clearedKeys: nextCleared };
        });
        renderNarrow();
      }
    };

    const onInput = (ev) => {
      const origin = typeof ev.composedPath === 'function' ? ev.composedPath()[0] : ev.target;
      if (origin && origin.getAttribute?.('data-dqyd-focus-input') === '1') {
        localUi.scanFocusNote = String(origin.value || '');
      }
    };

    // 酒馆实机防抢键隔离：拦截输入框按键冒泡（显式放行 Escape 给四层关闭栈），并做好中文 IME 组合态防护
    const onKeyDown = (ev) => {
      const origin = typeof ev.composedPath === 'function' ? ev.composedPath()[0] : ev.target;
      const tag = String(origin?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (ev.key !== 'Escape') {
          ev.stopPropagation();
        }
        if (ev.key === 'Enter' && origin?.getAttribute?.('data-dqyd-focus-input') === '1') {
          if (ev.isComposing || ev.keyCode === 229) return;
          ev.preventDefault();
          const stat = bridge.getStatData() || {};
          const targets = collectEligibleTargets(stat);
          const curT = targets.find((t) => t.key === localUi.activeTargetKey) || targets[0];
          if (curT) {
            if (getOutputMode() === 'extra-api') {
              void triggerScan('single', curT, targets);
            } else {
              void queueScan('single', curT, targets);
            }
          }
        }
      }
    };
    const onKeyStop = (ev) => {
      const origin = typeof ev.composedPath === 'function' ? ev.composedPath()[0] : ev.target;
      const tag = String(origin?.tagName || '').toUpperCase();
      if ((tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') && ev.key !== 'Escape') {
        ev.stopPropagation();
      }
    };

    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('input', onInput);
    rootEl.addEventListener('keydown', onKeyDown);
    rootEl.addEventListener('keyup', onKeyStop);
    rootEl.addEventListener('keypress', onKeyStop);

    rootEl.__dqydRender = (nextCtx, nextBridge) => {
      if (nextBridge && typeof nextBridge === 'object') {
        bridge = nextBridge;
      }
      if (nextCtx && typeof nextCtx === 'object') {
        currentCtx = nextCtx;
      }
      // update() 焦点保护：玩家正在输入框打字或中文拼字时，跳过整节点重绘避免焦点丢失
      const rootNode = typeof rootEl.getRootNode === 'function' ? rootEl.getRootNode() : document;
      const activeEl = rootNode && 'activeElement' in rootNode ? rootNode.activeElement : null;
      if (
        activeEl &&
        rootEl.contains(activeEl) &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(String(activeEl.tagName || '').toUpperCase())
      ) {
        return;
      }
      if (currentCtx?.side === 'user') {
        const s = bridge.getStatData() || {};
        const hName = String(unwrap(s?.主角?.姓名) || '主角').trim();
        if (!localUi.activeTargetKey || localUi.activeTargetKey.startsWith('user::')) {
          localUi.activeTargetKey = `user::${hName}`;
        }
      } else if (currentCtx?.side === 'char') {
        const hostChar = String(currentCtx?.charName || currentCtx?.targetCharName || '').trim();
        if (
          hostChar &&
          (currentCtx?.charActivated === true ||
            hostChar !== localUi.lastHostCharName ||
            !localUi.activeTargetKey)
        ) {
          localUi.lastHostCharName = hostChar;
          localUi.activeTargetKey = `char::${hostChar}`;
          localUi.modalActiveKey = `char::${hostChar}`;
        }
      }
      renderNarrow();
      renderWideModal();
    };

    renderNarrow();

    return () => {
      rootEl.removeEventListener('click', onClick);
      rootEl.removeEventListener('input', onInput);
      rootEl.removeEventListener('keydown', onKeyDown);
      rootEl.removeEventListener('keyup', onKeyStop);
      rootEl.removeEventListener('keypress', onKeyStop);
      delete rootEl.__dqydRender;
    };
  },

  update(rootEl, nextBridge, ctx) {
    if (typeof rootEl?.__dqydRender === 'function') {
      rootEl.__dqydRender(ctx, nextBridge);
    }
  },
};
