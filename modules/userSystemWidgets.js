/**
 * 6 Neo-Oriental Artifact Master Templates for 67 `user_system` Fortunes inside User L2 `<details class="nyp-sys-cabin">` (《道渊 5.5》 v1.0.0).
 *
 * Strict Engineering Redlines:
 *  1. Embedded cleanly inside User L2 `.nyp-user-l2-scroll` (below `.nyp-qianyuan-cabin` / `.nyp-kunze-cabin`, above `.nyp-qy-filter-bar`).
 *  2. Collapsible `<details class="nyp-sys-cabin">` (`◈ 天机系统枢机 · 命格器物盘`) with persistent open/closed memory:
 *      - 0 items  -> returns `""` (zero footprint)
 *      - 1 item   -> renders `.nyp-sys-stage.is-solo` directly without single-tab switch bar
 *      - >=2 items -> renders single-row `.nyp-sys-tabs` + `.nyp-sys-stage` with pre-rendered `.nyp-sys-panel` nodes for 0ms switching.
 *  3. S0 / S2 protocol only: maps strictly real `stat_data` fields (`主角.*`, `世界.*`, `道侣`, `灵宠`, `人物`, `机遇`, `玉简`, `$器灵台词`)
 *     plus optional S2 `ext_panels[fortuneName]` dynamic payload.
 *  4. ZERO string-hash fake percentages, ZERO chat-input action buttons, narrow-safe `min-width: 0; max-width: 100%`, >=11.5px font floor.
 */

import {
  USER_SYSTEM_TEMPLATE_META,
  isQiyunItemSuppressed,
  resolveUserSystemSpec,
} from './fortuneUiRegistry.js';
import {
  computeRealHeroBonuses,
  extractRealFortuneClauses,
  parseRealBoundedPct,
} from '../core/s012Protocol.js';
import { resolveSupersededFortuneSets } from './l2WidgetRegistry.js';

function defaultEsc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toSupersededSet(val) {
  if (!val) return new Set();
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val.map((s) => String(s || '').trim()).filter(Boolean));
  return new Set();
}

/**
 * Extracts all `user_system` fortunes held in `stat_data.主角.气运`, preserving exact order,
 * excluding any fortune superseded by an unlocked external L2 widget,
 * and marking suppressed/sealed status (`[封印]` / `[受限]`).
 * @param {Record<string, any>} qiyunMap
 * @param {Record<string, any>} [extPanelsMap]
 * @param {{ supersededUserFortunes?: Set<string> | string[] }} [opts]
 */
export function extractUserSystemEntries(qiyunMap, extPanelsMap = {}, opts = {}) {
  if (!qiyunMap || typeof qiyunMap !== 'object') return [];
  const supersededSet = toSupersededSet(opts?.supersededUserFortunes);
  const entries = [];

  for (const [qName, qVal] of Object.entries(qiyunMap)) {
    if (!qName || qName.startsWith('$') || !qVal || typeof qVal !== 'object') continue;
    if (supersededSet.has(qName)) continue;
    const spec = resolveUserSystemSpec(qName, qVal.效果);
    if (!spec) continue;

    const suppressed = isQiyunItemSuppressed(qVal);
    const supRaw = String(qVal.压制状态 || '正常').trim();
    const useRaw = String(qVal.使用状态 || '常驻').trim();
    const sealBadgeText = suppressed
      ? /封印/.test(`${supRaw} ${useRaw}`)
        ? '[封印]'
        : '[受限]'
      : '';

    const s2Panel =
      extPanelsMap && typeof extPanelsMap === 'object' && extPanelsMap[qName]
        ? extPanelsMap[qName]
        : null;

    entries.push({
      name: qName,
      spec,
      raw: qVal,
      suppressed,
      supRaw,
      useRaw,
      typeRaw: String(qVal.类型 || '主动').trim(),
      effectRaw: String(qVal.效果 || '').trim(),
      sealBadgeText,
      s2Panel,
    });
  }

  return entries;
}

function renderS2DynamicSlip(s2Panel, esc, fallbackEmptyText) {
  const summary = String(s2Panel?.summary || '').trim();
  const rawItems = Array.isArray(s2Panel?.items)
    ? s2Panel.items.map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  if (!summary && rawItems.length === 0) {
    return fallbackEmptyText
      ? `<div class="nyp-sys-empty-note">${esc(fallbackEmptyText)}</div>`
      : '';
  }

  return `<div class="nyp-sys-s2-feed">
    ${summary ? `<div class="nyp-sys-s2-summary">${esc(summary)}</div>` : ''}
    ${
      rawItems.length > 0
        ? `<div class="nyp-sys-s2-list">${rawItems
            .slice(0, 4)
            .map(
              (line, idx) => `<div class="nyp-sys-s2-item">
                <span class="nyp-sys-s2-idx">${String(idx + 1).padStart(2, '0')}</span>
                <span class="nyp-sys-s2-txt">${esc(line)}</span>
              </div>`
            )
            .join('')}</div>`
        : ''
    }
  </div>`;
}

function renderRealClausesAndStamps(entry, esc) {
  const { clauses, explicitTags } = extractRealFortuneClauses(entry.effectRaw, entry.name);
  const metaItems = [
    entry.spec.ruleStamp || '本源枢机',
    `${entry.typeRaw} · ${entry.useRaw}`,
    entry.suppressed ? `状态：${entry.supRaw}` : '运转无碍',
    ...explicitTags,
  ].filter(Boolean);

  return `<div class="nyp-sys-law-block">
    <div class="nyp-sys-inline-meta">${metaItems
      .map((t) => `<span>${esc(t)}</span>`)
      .join('<span class="nyp-l2-head-sep">·</span>')}</div>
    <div class="nyp-sys-clauses">
      ${clauses
        .slice(0, 3)
        .map((c) => `<div class="nyp-sys-clause">${esc(c)}</div>`)
        .join('')}
    </div>
  </div>`;
}

/**
 * U1: 加点推演与挂机托管盘 (`真·深蓝加点` / `功法简化系统` / `挂机修仙` / `微信步数修仙` / `长生词条` / `扫地僧` 等)
 */
function renderU1PointIdle(entry, statData, esc) {
  const hero = statData?.主角 || {};
  const xiuwei = parseRealBoundedPct(hero.修为);
  const lingli = parseRealBoundedPct(hero.灵力);
  const gongfaObj = hero.功法 && typeof hero.功法 === 'object' ? hero.功法 : {};
  const gongfaEntries = Object.entries(gongfaObj)
    .filter(([k, v]) => k && !k.startsWith('$') && v && typeof v === 'object')
    .slice(0, 4);

  const bonuses = computeRealHeroBonuses(String(hero.境界 || ''), hero.气运 || {}, {}, statData);
  const hdNormal = bonuses.normalEffectiveDc ?? bonuses.effectiveDc;
  const hdMax = bonuses.maxCapEffectiveDc ?? hdNormal;

  const metricsHtml = `<div class="nyp-sub-metrics">
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">当前修为</span>
      <span class="nyp-sub-metric-v">${xiuwei !== null ? `${xiuwei}%` : '未知'}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">周天灵力</span>
      <span class="nyp-sub-metric-v">${lingli !== null ? `${lingli}%` : '未知'}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">天道常态 / 上限</span>
      <span class="nyp-sub-metric-v">DC ${hdNormal}${hdMax > hdNormal ? ` / ${hdMax}` : ''}</span>
    </div>
  </div>`;

  const gongfaHtml =
    gongfaEntries.length > 0
      ? `<div class="nyp-sys-subtable">
          <div class="nyp-sys-subhead">所修功法 · 真实熟练轨</div>
          ${gongfaEntries
            .map(([gName, gVal]) => {
              const prof = parseRealBoundedPct(gVal.熟练度);
              const gRealm = String(gVal.境界 || '未入门');
              const gType = String(gVal.类型 || '功法');
              return `<div class="nyp-sys-gongfa-row">
                <div class="nyp-sys-gongfa-top">
                  <span class="nyp-sys-row-name">${esc(gName)}</span>
                  <span class="nyp-sys-row-meta">${esc(gType)} · ${esc(gRealm)}${prof !== null ? ` · ${prof}%` : ''}</span>
                </div>
                ${
                  prof !== null
                    ? `<div class="nyp-sys-bar-track"><div class="nyp-sys-bar-fill" style="width:${prof}%"></div></div>`
                    : ''
                }
              </div>`;
            })
            .join('')}
        </div>`
      : `<div class="nyp-sys-empty-note">当前功法栏尚无收录条目，获得功法后自动映射真实熟练度。</div>`;

  return `${metricsHtml}${gongfaHtml}${renderRealClausesAndStamps(entry, esc)}`;
}

/**
 * U2: 时空模拟与因果回溯镜 (`真·人生模拟器` / `时间重置` / `时间回溯` / `真·Ctrl+Z法则` / `最强反套路` 等)
 */
function renderU2SimRewind(entry, statData, esc) {
  const world = statData?.世界 || {};
  const hero = statData?.主角 || {};
  const curTime = String(world.当前时间 || '未知时辰');
  const curLoc = String(world.当前地点 || '未知地域');
  const crisis = String(world.危机程度 || '无');
  const hp = parseRealBoundedPct(hero.生命);
  const daoxin = parseRealBoundedPct(hero.道心);

  const anchorHtml = `<div class="nyp-sys-subtable">
    <div class="nyp-sys-subhead">因果定锚 · ${esc(curTime)} · ${esc(curLoc)}</div>
    <div class="nyp-sys-inline-meta">
      <span>危兆：${esc(crisis)}</span>
      <span class="nyp-l2-head-sep">·</span>
      <span>生命：${hp !== null ? `${hp}%` : '未知'}</span>
      <span class="nyp-l2-head-sep">·</span>
      <span>道心：${daoxin !== null ? `${daoxin}%` : '未知'}</span>
      <span class="nyp-l2-head-sep">·</span>
      <span>状态：${esc(hero.状态 || '无异常')}</span>
    </div>
  </div>`;

  const worldTrends = world.动向 && typeof world.动向 === 'object' ? Object.entries(world.动向) : [];
  const localTrendFallback =
    worldTrends.length > 0
      ? `<div class="nyp-sys-subtable">
          <div class="nyp-sys-subhead">天地因果动向节点</div>
          ${worldTrends
            .slice(0, 3)
            .map(([tTitle, tVal]) => {
              const stage = String(tVal?.阶段 || '起');
              const loc = String(tVal?.地点 || '');
              const desc = String(tVal?.描述 || '');
              return `<div class="nyp-sys-s2-item">
                <span class="nyp-sys-s2-idx">${esc(stage)}</span>
                <span class="nyp-sys-s2-txt"><strong>${esc(tTitle)}</strong>${loc ? `（${esc(loc)}）` : ''}：${esc(desc)}</span>
              </div>`;
            })
            .join('')}
        </div>`
      : '';

  const s2Block =
    entry.spec.protocolTier === 'S2'
      ? renderS2DynamicSlip(
          entry.s2Panel,
          esc,
          worldTrends.length === 0 ? '待下一轮天机推演凝结模拟支线记录（无额外消耗时静默回退本地锚点）' : ''
        )
      : '';

  return `${anchorHtml}${s2Block}${localTrendFallback}${renderRealClausesAndStamps(entry, esc)}`;
}

/**
 * U3: 天道签印与抉择悬赏碑 (`真·每日签到系统` / `真·神级选择系统` / `任务狂魔` / `情绪值系统` / `NTR系统` 等)
 */
function renderU3SigninChoice(entry, statData, esc) {
  const world = statData?.世界 || {};
  const jiyuObj = statData?.机遇 && typeof statData.机遇 === 'object' ? statData.机遇 : {};
  const jiyuEntries = Object.entries(jiyuObj)
    .filter(([k, v]) => k && !k.startsWith('$') && v && typeof v === 'object')
    .slice(0, 3);

  const daolvCount = Object.keys(statData?.道侣 || {}).filter((k) => !k.startsWith('$')).length;
  const npcCount = Object.keys(statData?.人物 || {}).filter((k) => !k.startsWith('$')).length;

  const headerStrip = `<div class="nyp-sub-metrics">
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">道韵地标</span>
      <span class="nyp-sub-metric-v">${esc(world.当前地点 || '未知')}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">机缘碑刻</span>
      <span class="nyp-sub-metric-v">${jiyuEntries.length} 桩</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">因果名录</span>
      <span class="nyp-sub-metric-v">眷 ${daolvCount} · 众 ${npcCount}</span>
    </div>
  </div>`;

  const jiyuHtml =
    jiyuEntries.length > 0
      ? `<div class="nyp-sys-subtable">
          <div class="nyp-sys-subhead">当前天机悬赏与仙缘碑刻</div>
          ${jiyuEntries
            .map(([jName, jVal]) => {
              const diff = String(jVal.难度 || '未知');
              const goal = String(jVal.目标 || '');
              const reward = String(jVal.机缘 || '');
              return `<div class="nyp-sys-decree-item">
                <div class="nyp-sys-ledger-row">
                  <span class="nyp-sys-row-name">${esc(jName)}</span>
                  <span class="nyp-sys-row-meta">${esc(diff)}</span>
                </div>
                ${goal ? `<div class="nyp-sys-decree-sub">目标：${esc(goal)}</div>` : ''}
                ${reward ? `<div class="nyp-sys-decree-reward">机缘：${esc(reward)}</div>` : ''}
              </div>`;
            })
            .join('')}
        </div>`
      : '';

  const s2Block =
    entry.spec.protocolTier === 'S2'
      ? renderS2DynamicSlip(
          entry.s2Panel,
          esc,
          jiyuEntries.length === 0 ? '当前地标已就绪，推进剧情后自动映现天道签印或神选碑文。' : ''
        )
      : '';

  return `${headerStrip}${s2Block}${jiyuHtml}${renderRealClausesAndStamps(entry, esc)}`;
}

/**
 * U4: 诸天传讯与天幕映照台 (`真·诸天聊天群` / `真·直播修仙` / `双修直播` / `真·万界外卖员`)
 */
function renderU4ChatStream(entry, statData, esc) {
  const yujianObj = statData?.玉简 && typeof statData.玉简 === 'object' ? statData.玉简 : {};
  const spiritLines = Array.isArray(statData?.$器灵台词) ? statData.$器灵台词 : [];

  const recentMessages = [];
  for (const [friendName, fVal] of Object.entries(yujianObj)) {
    if (!friendName || friendName.startsWith('$') || !fVal || typeof fVal !== 'object') continue;
    const hist = fVal.历史记录 && typeof fVal.历史记录 === 'object' ? Object.values(fVal.历史记录) : [];
    const lastMsg = hist.length > 0 ? hist[hist.length - 1] : null;
    if (lastMsg && lastMsg.内容) {
      recentMessages.push({
        sender: String(lastMsg.发送者 || friendName),
        time: String(lastMsg.时间 || ''),
        text: String(lastMsg.内容 || ''),
      });
    }
  }

  const s2Block =
    entry.spec.protocolTier === 'S2' ? renderS2DynamicSlip(entry.s2Panel, esc, '') : '';

  const yujianHtml =
    recentMessages.length > 0
      ? `<div class="nyp-sys-subtable">
          <div class="nyp-sys-subhead">玉简灵讯与水镜留痕</div>
          ${recentMessages
            .slice(0, 3)
            .map(
              (m) => `<div class="nyp-sys-chat-slip">
                <span class="nyp-sys-chat-sender">${esc(m.sender)}${m.time ? ` · ${esc(m.time)}` : ''}</span>
                <span class="nyp-sys-chat-body">${esc(m.text)}</span>
              </div>`
            )
            .join('')}
        </div>`
      : spiritLines.length > 0
        ? `<div class="nyp-sys-subtable">
            <div class="nyp-sys-subhead">天幕器灵回响</div>
            <div class="nyp-sys-chat-slip">
              <span class="nyp-sys-chat-body">${esc(spiritLines[0])}</span>
            </div>
          </div>`
        : !s2Block
          ? `<div class="nyp-sys-empty-note">水镜澄澈待映，随剧情互动实时收录诸天群讯与玉简传音。</div>`
          : '';

  return `${s2Block}${yujianHtml}${renderRealClausesAndStamps(entry, esc)}`;
}

/**
 * U5: 万界商拍与宗族育兽司 (`真·氪金成仙` / `真·万界当铺` / `诸天拍卖会` / `授徒十倍返还` / `家族修仙` / `御兽合成术` 等)
 */
function renderU5TradeSectBeast(entry, statData, esc) {
  const hero = statData?.主角 || {};
  const bagObj = hero.储物袋 && typeof hero.储物袋 === 'object' ? hero.储物袋 : {};
  const bagItems = Object.entries(bagObj)
    .filter(([k, v]) => k && !k.startsWith('$') && v && Number(v.数量) > 0)
    .slice(0, 4);

  const qiwuItems = Object.entries(hero.器物 || {})
    .filter(([k, v]) => k && !k.startsWith('$') && v && typeof v === 'object')
    .slice(0, 3);

  const petItems = Object.entries(statData?.灵宠 || {})
    .filter(([k, v]) => k && !k.startsWith('$') && v && typeof v === 'object')
    .slice(0, 3);

  const daolvCount = Object.keys(statData?.道侣 || {}).filter((k) => !k.startsWith('$')).length;
  const contrib = typeof hero.宗门贡献 === 'number' && Number.isFinite(hero.宗门贡献) ? hero.宗门贡献 : 0;

  const summaryHtml = `<div class="nyp-sub-metrics">
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">所属宗门</span>
      <span class="nyp-sub-metric-v">${esc(hero.宗门 || '散修')}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">宗门贡献</span>
      <span class="nyp-sub-metric-v">${contrib}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">仙族/灵宠</span>
      <span class="nyp-sub-metric-v">眷 ${daolvCount} · 兽 ${petItems.length}</span>
    </div>
  </div>`;

  const isBeastFocused = /御兽|神蛋|钓鱼/.test(entry.name);
  const ledgerHtml =
    isBeastFocused && petItems.length > 0
      ? `<div class="nyp-sys-subtable">
          <div class="nyp-sys-subhead">灵兽血脉谱系槽</div>
          ${petItems
            .map(([pName, pVal]) => {
              const intimacy = parseRealBoundedPct(pVal.亲密度);
              return `<div class="nyp-sys-ledger-row">
                <span class="nyp-sys-row-name">${esc(pName)}</span>
                <span class="nyp-sys-row-meta">${esc(pVal.种族 || '灵兽')} · ${esc(pVal.境界 || '未知')}${intimacy !== null ? ` · 亲密度 ${intimacy}%` : ''}</span>
              </div>`;
            })
            .join('')}
        </div>`
      : bagItems.length > 0 || qiwuItems.length > 0
        ? `<div class="nyp-sys-subtable">
            <div class="nyp-sys-subhead">储物资粮与法宝契册</div>
            ${bagItems
              .map(
                ([iName, iVal]) => `<div class="nyp-sys-ledger-row">
                  <span class="nyp-sys-row-name">${esc(iName)}</span>
                  <span class="nyp-sys-row-meta">数量 ×${Number(iVal.数量) || 1}</span>
                </div>`
              )
              .join('')}
            ${qiwuItems
              .map(
                ([wName, wVal]) => `<div class="nyp-sys-ledger-row">
                  <span class="nyp-sys-row-name">${esc(wName)}</span>
                  <span class="nyp-sys-row-meta">${esc(wVal.等级 || '凡器')} · ${esc(wVal.状态 || '正常')}</span>
                </div>`
              )
              .join('')}
          </div>`
        : '';

  const s2Block =
    entry.spec.protocolTier === 'S2' ? renderS2DynamicSlip(entry.s2Panel, esc, '') : '';

  return `${summaryHtml}${s2Block}${ledgerHtml}${renderRealClausesAndStamps(entry, esc)}`;
}

/**
 * U6: 镇狱封禁与秘匣容器录 (`真·最强典狱长` / `真·随机封号` / `器官银行` / `羞辱史册` / `羞耻衣柜` / `肉体农场` / `精巢工厂` 等)
 */
function renderU6WardenVessel(entry, statData, esc) {
  const hero = statData?.主角 || {};
  const jingxue = parseRealBoundedPct(hero.精血);
  const shenshi = parseRealBoundedPct(hero.神识);

  const daolvNames = Object.keys(statData?.道侣 || {}).filter((k) => !k.startsWith('$'));
  const markedNpcs = Object.entries(statData?.人物 || {})
    .filter(([k, v]) => k && !k.startsWith('$') && v && typeof v === 'object')
    .slice(0, 3);

  const vesselStrip = `<div class="nyp-sub-metrics">
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">宿主灵根</span>
      <span class="nyp-sub-metric-v">${esc(hero.灵根 || '未知')}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">精血本源</span>
      <span class="nyp-sub-metric-v">${jingxue !== null ? `${jingxue}%` : '未知'}</span>
    </div>
    <div class="nyp-sub-metric">
      <span class="nyp-sub-metric-k">神识镇压</span>
      <span class="nyp-sub-metric-v">${shenshi !== null ? `${shenshi}%` : '未知'}</span>
    </div>
  </div>`;

  const attireLine =
    /衣柜/.test(entry.name) && hero.衣着
      ? `<div class="nyp-sys-attire">当前法衣形制：${esc(hero.衣着)}</div>`
      : '';

  const archiveRows = [
    ...daolvNames.slice(0, 2).map((n) => ({
      name: n,
      tag: `道侣契录 · ${String(statData.道侣[n]?.境界 || '未知')}`,
      state: String(statData.道侣[n]?.状态 || '正常'),
    })),
    ...markedNpcs.slice(0, 2).map(([n, v]) => ({
      name: n,
      tag: `${String(v.关系阶段 || '相识')} · ${String(v.境界 || '未知')}`,
      state: `好感 ${parseRealBoundedPct(v.好感) ?? 0}%`,
    })),
  ].slice(0, 3);

  const archiveHtml =
    archiveRows.length > 0
      ? `<div class="nyp-sys-subtable">
          <div class="nyp-sys-subhead">秘匣契录与镇封名册</div>
          ${archiveRows
            .map(
              (r) => `<div class="nyp-sys-ledger-row">
                <span class="nyp-sys-row-name">${esc(r.name)}</span>
                <span class="nyp-sys-row-meta">${esc(r.tag)} · ${esc(r.state)}</span>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  return `${vesselStrip}${attireLine}${archiveHtml}${renderRealClausesAndStamps(entry, esc)}`;
}

function renderSingleUserSystemArtifact(entry, statData, esc) {
  const tplMeta =
    USER_SYSTEM_TEMPLATE_META[entry.spec.templateId] || USER_SYSTEM_TEMPLATE_META.u1_point_idle;

  let bodyHtml = '';
  switch (entry.spec.templateId) {
    case 'u1_point_idle':
      bodyHtml = renderU1PointIdle(entry, statData, esc);
      break;
    case 'u2_sim_rewind':
      bodyHtml = renderU2SimRewind(entry, statData, esc);
      break;
    case 'u3_signin_choice':
      bodyHtml = renderU3SigninChoice(entry, statData, esc);
      break;
    case 'u4_chat_stream':
      bodyHtml = renderU4ChatStream(entry, statData, esc);
      break;
    case 'u5_trade_sect_beast':
      bodyHtml = renderU5TradeSectBeast(entry, statData, esc);
      break;
    case 'u6_warden_vessel':
      bodyHtml = renderU6WardenVessel(entry, statData, esc);
      break;
    default:
      bodyHtml = renderU1PointIdle(entry, statData, esc);
      break;
  }

  return `<div class="nyp-sys-card${entry.suppressed ? ' is-suppressed' : ''}" data-template="${esc(tplMeta.id)}" data-fortune="${esc(entry.name)}">
    <div class="nyp-sys-card-head">
      <span class="nyp-sub-emblem" aria-hidden="true">${esc(entry.spec.emblem || tplMeta.emblem)}</span>
      <div class="nyp-sys-title-group">
        <div class="nyp-sys-title-line">
          <strong class="nyp-sys-name">${esc(entry.name)}</strong>
          ${entry.suppressed ? `<span class="nyp-qianyuan-sup-tag">${esc(entry.sealBadgeText)}</span>` : ''}
        </div>
        <div class="nyp-sys-subtitle">${esc(entry.spec.subtitle || tplMeta.title)}</div>
      </div>
    </div>
    <div class="nyp-sys-card-body">
      ${bodyHtml}
    </div>
  </div>`;
}

/**
 * Renders User L2 `<details class="nyp-sys-cabin">` (`◈ 天机系统枢机 · 命格器物盘`):
 *  - 0 `user_system` items -> `""`
 *  - 1 `user_system` item  -> `.nyp-sys-stage.is-solo` (no single-tab switch bar)
 *  - >=2 items             -> `.nyp-sys-tabs` + `.nyp-sys-stage` with pre-rendered `.nyp-sys-panel` nodes
 *
 * @param {any} statData
 * @param {Record<string, any>} [extPanelsMap]
 * @param {string} [activeFortuneName]
 * @param {(v: unknown) => string} [escapeFn]
 * @param {{ cabinOpen?: boolean }} [opts]
 * @returns {{ html: string, entries: any[], activeName: string }}
 */
export function renderUserSystemPivotCabin(
  statData,
  extPanelsMap = {},
  activeFortuneName = '',
  escapeFn = defaultEsc,
  opts = {}
) {
  const esc = typeof escapeFn === 'function' ? escapeFn : defaultEsc;
  const qiyunMap = statData?.主角?.气运 || {};
  const supersededUserFortunes =
    opts && opts.supersededUserFortunes !== undefined
      ? opts.supersededUserFortunes
      : resolveSupersededFortuneSets(statData, opts).supersededUserFortunes;
  const entries = extractUserSystemEntries(qiyunMap, extPanelsMap, { supersededUserFortunes });

  if (entries.length === 0) {
    return { html: '', entries: [], activeName: '' };
  }

  const activeCount = entries.filter((e) => !e.suppressed).length;
  const selected =
    entries.find((e) => e.name === activeFortuneName) ||
    entries.find((e) => !e.suppressed) ||
    entries[0];

  const isOpen = opts?.cabinOpen !== false;

  const tabsHtml =
    entries.length >= 2
      ? `<div class="nyp-sys-tabs" role="tablist" aria-label="天机系统枢机切换">
          ${entries
            .map((e) => {
              const isAct = e.name === selected.name;
              return `<button type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" class="nyp-sys-tab${isAct ? ' is-active' : ''}${e.suppressed ? ' is-suppressed' : ''}" data-sys-fortune="${esc(e.name)}">
                <span>${esc(e.name)}</span>
                ${e.suppressed ? `<span class="nyp-qianyuan-sup-tag">${esc(e.sealBadgeText)}</span>` : ''}
              </button>`;
            })
            .join('')}
        </div>`
      : '';

  const panelsHtml = entries
    .map((e) => {
      const isAct = e.name === selected.name;
      return `<div class="nyp-sys-panel${isAct ? ' is-active' : ''}" data-sys-panel="${esc(e.name)}">
        ${renderSingleUserSystemArtifact(e, statData, esc)}
      </div>`;
    })
    .join('');

  const stageHtml = `<div class="nyp-sys-stage${entries.length === 1 ? ' is-solo' : ''}" data-sys-count="${entries.length}">
    ${panelsHtml}
  </div>`;

  const subMetaParts = entries
    .slice(0, 3)
    .map((e) => e.name)
    .join(' · ');

  const html = `<details class="nyp-sys-cabin" data-nyp-sys-cabin="1"${isOpen ? ' open' : ''}>
    <summary class="nyp-sys-sum">
      <div class="nyp-sys-sum-left">
        <span class="nyp-sys-title">◈ 天机系统枢机 · 命格器物盘</span>
        <span class="nyp-sys-submeta">${esc(subMetaParts)}${entries.length > 3 ? ` 等 ${entries.length} 项` : ''}</span>
      </div>
      <div class="nyp-sys-sum-right">
        <span class="nyp-sys-count">活跃 ${activeCount} / 共 ${entries.length} 项</span>
        <span class="nyp-qy-chev">▾</span>
      </div>
    </summary>
    <div class="nyp-sys-body">
      ${tabsHtml}
      ${stageHtml}
    </div>
  </details>`;

  return {
    html,
    entries,
    activeName: selected.name,
  };
}
