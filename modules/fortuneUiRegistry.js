/**
 * 137-Item Exact-Name Neo-Oriental Artifact UI Registry for 《道渊 5.5》 v1.0.0.
 *
 * Covers 100% of all non-passive fortunes while keeping the 750/749 mount baseline frozen at 70 / 67 / 613:
 *  - 67 `user_system` fortunes -> 6 User System Artifact Master Templates (u1..u6)
 *  - 70 `char_hud` fortunes    -> Top `star_orbit` (1: 好感度显示) + 6 Char Vision Artifact Master Templates (c1..c6, 69)
 *
 * Design invariants:
 *  - S0/S1/S2 protocol tiers only; ZERO string-hash fake percentages or synthetic progress numbers.
 *  - Zero chat input action-injection buttons.
 *  - Enforces 2x2 Yin-Yang quadrant prose + 100% silent erotic/humiliation pruning on Straight Male NPCs & Spirit Pets.
 */

export const USER_SYSTEM_TEMPLATE_META = {
  u1_point_idle: {
    id: 'u1_point_idle',
    title: '加点推演与挂机托管盘',
    shortTag: '推演托管',
    emblem: '演',
    accentTone: 'gold',
  },
  u2_sim_rewind: {
    id: 'u2_sim_rewind',
    title: '时空模拟与因果回溯镜',
    shortTag: '时空回溯',
    emblem: '溯',
    accentTone: 'jade',
  },
  u3_signin_choice: {
    id: 'u3_signin_choice',
    title: '天道签印与抉择悬赏碑',
    shortTag: '签印抉择',
    emblem: '诏',
    accentTone: 'gold',
  },
  u4_chat_stream: {
    id: 'u4_chat_stream',
    title: '诸天传讯与天幕映照台',
    shortTag: '天幕传讯',
    emblem: '幕',
    accentTone: 'jade',
  },
  u5_trade_sect_beast: {
    id: 'u5_trade_sect_beast',
    title: '万界商拍与宗族育兽司',
    shortTag: '商拍宗司',
    emblem: '司',
    accentTone: 'gold',
  },
  u6_warden_vessel: {
    id: 'u6_warden_vessel',
    title: '镇狱封禁与秘匣容器录',
    shortTag: '镇狱秘录',
    emblem: '敕',
    accentTone: 'crimson',
  },
};

export const CHAR_VISION_TEMPLATE_META = {
  star_orbit: {
    id: 'star_orbit',
    title: '灵犀星轨总览罗盘',
    emblem: '轨',
  },
  c1_ocular_acupoint: {
    id: 'c1_ocular_acupoint',
    title: '灵眸破妄与罩门锁穴仪',
    emblem: '瞳',
  },
  c2_mind_canopy: {
    id: 'c2_mind_canopy',
    title: '心渊真视与天幕回响镜',
    emblem: '镜',
  },
  c3_origin_scale: {
    id: 'c3_origin_scale',
    title: '本源天平与灵脉鉴宝签',
    emblem: '鉴',
  },
  c4_fate_spoiler: {
    id: 'c4_fate_spoiler',
    title: '天机命轨与气运截胡盘',
    emblem: '命',
  },
  c5_artifact_edict: {
    id: 'c5_artifact_edict',
    title: '法器枢机与天道敕令印',
    emblem: '印',
  },
  c6_yinyang_resonance: {
    id: 'c6_yinyang_resonance',
    title: '乾坤交泰与灵纹共鸣谱',
    emblem: '契',
  },
};

export const CHAR_VISION_DOMAIN_ORDER = [
  'acupoint',
  'seethrough',
  'obsession',
  'appraisal',
  'spoiler',
  'domination',
  'resonance',
];

export const CHAR_VISION_DOMAIN_LABELS = {
  acupoint: '锁穴破妄',
  seethrough: '洞悉心念',
  obsession: '真视心渊',
  appraisal: '本源品鉴',
  spoiler: '天机命轨',
  domination: '灵印敕令',
  resonance: '阴阳共鸣',
};

/**
 * Helper to create a User System Registry Entry
 */
function uEntry(templateId, emblem, subtitle, tier, ruleStamp, s2Hint = '') {
  return {
    side: 'user_system',
    templateId,
    emblem,
    subtitle,
    protocolTier: tier,
    ruleStamp,
    s2Hint,
  };
}

/**
 * Helper to create a Char Vision Registry Entry
 */
function cEntry(templateId, domains, emblem, subtitle, targetGate, widgetVariant = 'standard') {
  return {
    side: 'char_hud',
    templateId,
    domains,
    emblem,
    subtitle,
    targetGate, // 'universal' | 'universal_no_pet_ero' | 'female_target_only' | 'kunze_ero_no_pet'
    widgetVariant,
    protocolTier: templateId === 'star_orbit' ? 'S0_S1' : 'S1',
  };
}

/**
 * Complete 137-Item Exact-Name Registry (`67 user_system` + `70 char_hud` = `137`).
 */
export const FORTUNE_UI_REGISTRY = {
  // ======================== U1: 加点推演与挂机托管盘 (11 items) ========================
  '真·深蓝加点': uEntry('u1_point_idle', '蓝', '大道源质直灌 · 破境无视瓶颈', 'S0', '源力灌注 · 瞬息圆满'),
  '深蓝加点': uEntry('u1_point_idle', '点', '灵蕴转化推演 · 功法熟练跃迁', 'S0', '熟练突破 · 消耗灵蕴'),
  '真·功法简化系统': uEntry('u1_point_idle', '简', '万法归宗至简 · 日常吐纳即修神通', 'S0', '化繁为简 · 呼吸涨功'),
  '功法简化系统': uEntry('u1_point_idle', '化', '晦涩仙诀拆解 · 基础动作映射修行', 'S0', '招式简化 · 参悟加速'),
  '真·挂机修仙': uEntry('u1_point_idle', '托管', '周天星辰全自动运转 · 无暇闭关亦进境', 'S0', '全时托管 · 自动破障'),
  '挂机修仙': uEntry('u1_point_idle', '挂', '灵脉后台吐纳 · 静置持续累积修为', 'S0', '后台周天 · 稳定增益'),
  '真·按键精灵': uEntry('u1_point_idle', '连', '神通连发宏律 · 炼丹炼器零失误复刻', 'S0', '定式复刻 · 零差循环'),
  '真·微信步数修仙': uEntry('u1_point_idle', '行', '丈量山河化道韵 · 游历移步折算修为', 'S0', '行路成道 · 步步生莲'),
  '真·长生词条': uEntry('u1_point_idle', '寿', '岁月不败真仙骨 · 纪元更迭坐看风云', 'S0', '寿元无尽 · 岁月加点'),
  '长生词条': uEntry('u1_point_idle', '椿', '龟息绵长固本源 · 寿元悠远稳健修行', 'S0', '绵长寿元 · 稳固根基'),
  '真·扫地僧': uEntry('u1_point_idle', '隐', '藏锋宗门角落 · 敛息默修十倍道韵沉淀', 'S0', '大巧不工 · 敛息沉淀'),

  // ======================== U2: 时空模拟与因果回溯镜 (9 items) ========================
  '真·人生模拟器': uEntry(
    'u2_sim_rewind',
    '模',
    '因果支线穷举推演 · 择取最优仙途词条留存',
    'S2',
    '时空推演 · 奖励固化',
    '2~3条近期人生模拟推演节点与可选保留收获'
  ),
  '人生模拟器': uEntry(
    'u2_sim_rewind',
    '演',
    '未来片段沙盘预演 · 提前规避死劫暗算',
    'S2',
    '命途预演 · 趋吉避凶',
    '2条近期未来推演分支简报'
  ),
  '时间重置': uEntry('u2_sim_rewind', '朔', '战前定锚时辰快照 · 避祸择路重归原点（不介入实战免死）', 'S0', '战前锚点 · 非致死重择'),
  '时间回溯': uEntry('u2_sim_rewind', '回', '非致命节点局部光阴倒流 · 抹平战外失误与轻伤', 'S0', '瞬息倒流 · 因果重择'),
  '真·Ctrl+Z法则': uEntry('u2_sim_rewind', '撤', '天道级撤销权柄 · 撤销不利非致死因果或斗法归入主动槽', 'S0', '法则撤销 · 主动槽适配'),
  '真·一键还原': uEntry('u2_sim_rewind', '归', '本源巅峰备份 · 战外涤荡万般诅咒伤损（非死后复活）', 'S0', '战外备份 · 万邪归零'),
  '真·最强反套路': uEntry('u2_sim_rewind', '逆', '勘破天命陈腐剧本 · 反其道行之触发暴击机缘', 'S0', '逆向破局 · 反套路增益'),
  '最强反套路': uEntry('u2_sim_rewind', '破', '不按常理出牌 · 令敌方算计落空反噬', 'S0', '出奇制胜 · 算计落空'),
  '真·极限作死系统': uEntry('u2_sim_rewind', '劫', '游走生死危机锋刃 · 劫波越盛反哺越丰', 'S0', '向死而生 · 险境反哺'),

  // ======================== U3: 天道签印与抉择悬赏碑 (9 items) ========================
  '真·每日签到系统': uEntry(
    'u3_signin_choice',
    '签',
    '诸天道韵地标打卡 · 每日敕赐无上仙珍气运',
    'S2',
    '地标打卡 · 仙珍敕赐',
    '当前地点签到状态与本轮可领地标机缘'
  ),
  '每日签到系统': uEntry('u3_signin_choice', '印', '晨昏叩问天机签印 · 稳定赐下修行资粮', 'S0', '日常签印 · 资粮稳产'),
  '真·神级选择系统': uEntry(
    'u3_signin_choice',
    '择',
    '关键节点凝结三才神选 · 抉择立获天道酬勤',
    'S2',
    '三才神选 · 立判吉凶',
    '针对当前局势的2~3项神级抉择分支与对应天道赐予'
  ),
  '神级选择系统': uEntry(
    'u3_signin_choice',
    '选',
    '分岔命途浮现抉择碑 · 明示利弊悬赏',
    'S2',
    '命途抉择 · 悬赏明示',
    '当前局势2项抉择分支与奖励简述'
  ),
  '真·天道打卡机': uEntry('u3_signin_choice', '卡', '洞天秘境足迹铭刻 · 越凶险古地奖励越逆天', 'S0', '秘境铭刻 · 越阶赐宝'),
  '真·任务狂魔': uEntry('u3_signin_choice', '诏', '万物事端皆化天道悬赏 · 连环达成叠加神赐', 'S0', '连环悬赏 · 倍率叠乘'),
  '任务狂魔': uEntry('u3_signin_choice', '榜', '自动捕捉周边机缘委托 · 完成即结清修为灵物', 'S0', '委托捕捉 · 即时结算'),
  '真·情绪值系统': uEntry('u3_signin_choice', '念', '汲取众生震惊倾慕敬畏 · 凝炼纯粹源点兑宝', 'S0', '众生心念 · 情绪兑宝'),
  'NTR系统': uEntry('u3_signin_choice', '夺', '锁定天骄道侣情丝羁绊 · 瓦解旧契掠夺双倍气运', 'S0', '情丝易主 · 因果截夺'),

  // ======================== U4: 诸天传讯与天幕映照台 (6 items) ========================
  '真·诸天聊天群': uEntry(
    'u4_chat_stream',
    '群',
    '横跨诸天纪元仙神玉简群 · 红包悟道跨界互助',
    'S2',
    '诸天同频 · 跨界奉宝',
    '2~3条诸天群友针对当前局面的传讯互动或红包动态'
  ),
  '诸天聊天群': uEntry(
    'u4_chat_stream',
    '讯',
    '连通异界修士传音枢纽 · 交换秘闻丹方情报',
    'S2',
    '异界传讯 · 秘闻互通',
    '2条群聊修士传音简讯'
  ),
  '真·直播修仙': uEntry(
    'u4_chat_stream',
    '幕',
    '万界仙神天幕实时映照 · 打赏仙珍破除万难',
    'S2',
    '天幕映照 · 仙神打赏',
    '2~3条天幕看客弹幕反响与打赏提示'
  ),
  '直播修仙': uEntry(
    'u4_chat_stream',
    '映',
    '水镜映照修行奇景 · 聚拢人气转化灵石资粮',
    'S2',
    '水镜直播 · 人气生财',
    '2条水镜弹幕与打赏动向'
  ),
  '双修直播': uEntry(
    'u4_chat_stream',
    '欢',
    '秘境春色映入合欢暗幕 · 欲念共鸣反哺阴阳修为',
    'S2',
    '暗幕共鸣 · 欲念反哺',
    '2条暗幕观众共鸣反馈与反哺加成'
  ),
  '真·万界外卖员': uEntry('u4_chat_stream', '驿', '无视界壁仙阵精准投递 · 诸天奇珍使命必达获厚赏', 'S0', '穿界急送 · 万界厚赏'),

  // ======================== U5: 万界商拍与宗族育兽司 (20 items) ========================
  '真·氪金成仙': uEntry('u5_trade_sect_beast', '氪', '灵石奇珍直接燃化大道法则 · 财力所至境界自开', 'S0', '燃财化道 · 破境如饮水'),
  '氪金成仙': uEntry('u5_trade_sect_beast', '金', '消耗储物资粮加速苦修 · 以财补拙稳步精进', 'S0', '资粮折算 · 修行提速'),
  '真·万界当铺': uEntry(
    'u5_trade_sect_beast',
    '当',
    '寿元气运灵根皆可入当 · 不等值天平置换逆天造化',
    'S2',
    '万物入典 · 等价天平',
    '2项当前可典当或赎买的万界奇珍契书'
  ),
  '真·诸天拍卖会': uEntry(
    'u5_trade_sect_beast',
    '拍',
    '执掌诸天压轴宝阙槌音 · 凡物包装竞拍百倍溢价',
    'S2',
    '诸天竞价 · 百倍溢返',
    '2件当前拍品估价与竞拍动向'
  ),
  '真·神豪大撒币': uEntry('u5_trade_sect_beast', '豪', '赐予女修天骄灵石奇珍 · 触发神豪返利与倾心折服', 'S0', '千金散尽 · 暴击返还'),
  '真·天道税务官': uEntry('u5_trade_sect_beast', '税', '代天巡狩核定灵脉所得 · 合法征收天地气运什一税', 'S0', '奉天征税 · 气运抽成'),
  '真·强买强卖的祝福': uEntry('u5_trade_sect_beast', '契', '单向拟定天道公允契约 · 强制完成因果等价交割', 'S0', '强制交割 · 契成无悔'),
  '借贷修仙': uEntry('u5_trade_sect_beast', '贷', '预支未来高阶境界神通 · 先享巅峰战力分期偿道果', 'S0', '预支道果 · 先成后偿'),
  '尊严拍卖': uEntry('u5_trade_sect_beast', '折', '将强敌傲骨矜持折价挂牌 · 随竞拍落槌寸寸瓦解心防', 'S0', '傲骨挂牌 · 落槌折心'),
  '人格拍卖': uEntry('u5_trade_sect_beast', '魂', '剥离或重塑神魂性格切片 · 以契约宝槌改易性情归属', 'S0', '性情切片 · 契槌易主'),
  '真·授徒十倍返还': uEntry('u5_trade_sect_beast', '师', '指点或赐宝门下道侣弟子 · 稳定触发十倍暴击仙珍返还', 'S0', '传道赐宝 · 十倍高阶返还'),
  '授徒万倍返还': uEntry('u5_trade_sect_beast', '尊', '倾囊授徒缔结师徒因果 · 概率触发最高万倍品阶跃迁返还', 'S0', '师恩因果 · 最高万倍跃迁'),
  '真·家族修仙': uEntry('u5_trade_sect_beast', '族', '开枝散叶绵延仙族气运 · 道侣子嗣修为总和反哺族长', 'S0', '仙族昌隆 · 血脉总和反哺'),
  '家族修仙': uEntry('u5_trade_sect_beast', '祠', '缔结道侣壮大家族灵脉 · 共享香火庇佑与气运加成', 'S0', '灵脉共荣 · 香火庇佑'),
  '真·宗门基建狂魔': uEntry('u5_trade_sect_beast', '宗', '聚灵仙阵洞天楼阁一键落成 · 宗门气象反哺全属性检定', 'S0', '洞天营建 · 护山大阵加持'),
  '真·超级投资大鳄': uEntry('u5_trade_sect_beast', '投', '精准洞悉潜龙仙苗气运评级 · 早期结善缘享长线百倍分红', 'S0', '仙苗评级 · 破境长线分红'),
  '真·诸天万界钓鱼': uEntry('u5_trade_sect_beast', '钓', '垂竿虚空岁月长河 · 无需诱饵亦可钓起古仙遗宝灵兽', 'S0', '虚空垂纶 · 诸天遗珍上钩'),
  '真·御兽合成术': uEntry('u5_trade_sect_beast', '兽', '推演万灵返祖血脉谱系 · 提纯合成太古神兽真灵', 'S0', '血脉返祖 · 神通融汇'),
  '真·神蛋孵化者': uEntry('u5_trade_sect_beast', '卵', '洞悉神秘灵卵本源生机 · 灵力温养大幅缩短破壳周期', 'S0', '灵胎温养 · 先天满亲密破壳'),
  '真·杀敌掉宝狂魔': uEntry('u5_trade_sect_beast', '爆', '斩灭强敌邪祟必凝天道战利光团 · 额外剥离功法秘宝词条', 'S0', '斩敌凝宝 · 词条满额掉落'),

  // ======================== U6: 镇狱封禁与秘匣容器录 (12 items) ========================
  '真·最强典狱长': uEntry('u6_warden_vessel', '狱', '执掌镇仙玄狱黑铁法典 · 镇压收容强敌汲取本源供奉', 'S0', '玄狱镇封 · 本源日夜供奉'),
  '真·随机封号': uEntry('u6_warden_vessel', '封', '天道禁言封禁法则 · 剥夺目标本命神通或修为运转权柄', 'S0', '权柄封禁 · 神通强制静默'),
  '真·一键清空回收站': uEntry('u6_warden_vessel', '净', '因果尘埃彻底抹除 · 斩草除根不留残魂天机追索', 'S0', '因果净空 · 绝迹无痕'),
  '真·杀戮通缉榜一': uEntry('u6_warden_vessel', '煞', '凶名赫赫悬于诸天血榜 · 恶名威压震慑四方宵小胆寒', 'S0', '血榜魁首 · 凶威慑魂'),
  '真·防沉迷系统': uEntry('u6_warden_vessel', '律', '强制中断敌方蓄力走火与贪恋 · 勒令其神通即刻熄火下线', 'S0', '蓄力熔断 · 强制止戈'),
  '真·天道VIP通道': uEntry('u6_warden_vessel', '尊', '诸天禁制秘境天劫尊享豁免 · 免排队免核验直入核心宝库', 'S0', '禁制豁免 · 天道紫绶通行'),
  '器官银行': uEntry('u6_warden_vessel', '匣', '玄玉秘匣存取生灵灵根仙骨道胎 · 无损移植借贷生息', 'S0', '仙骨秘藏 · 本源活体存贷'),
  '羞辱史册': uEntry('u6_warden_vessel', '册', '暗金卷宗铭刻天骄失态屈服瞬间 · 翻阅复现即削减道心抗性', 'S0', '屈服铭卷 · 翻阅破防'),
  '羞耻衣柜': uEntry('u6_warden_vessel', '裳', '霓裳秘匣收纳禁忌法衣战损罗裙 · 换装锁定附加魅意羞赧法则', 'S0', '法衣锁定 · 羞赧魅意常驻'),
  '淫乱史书': uEntry('u6_warden_vessel', '录', '绛紫秘典编纂红尘欢好宿命 · 改写笔墨引动春思记忆共鸣', 'S0', '风月秘纂 · 宿命欢痕共鸣'),
  '肉体农场': uEntry('u6_warden_vessel', '圃', '灵泉秘圃温养炉鼎体质 · 周期采撷太阴元露与精纯灵液', 'S0', '灵圃温养 · 元露周期凝结'),
  '精巢工厂': uEntry('u6_warden_vessel', '鼎', '九阳丹炉周天百倍生精 · 源源不断炼化至纯乾阳本源真液', 'S0', '百倍生阳 · 纯阳真液不竭'),

  // ======================== CHAR HUD: 顶部灵犀星轨总览头 (1 item) ========================
  '好感度显示': cEntry('star_orbit', [], '轨', '目光接触显化双环星轨好感与情潮灵樽', 'universal', 'star_orbit'),

  // ======================== C1: 灵眸破妄与罩门锁穴仪 (7 items) ========================
  '重瞳者': cEntry('c1_ocular_acupoint', ['acupoint', 'seethrough'], '眸', '天生重瞳圣威 · 锁定周身气机滞涩节点', 'universal', 'double_pupil'),
  '真·重瞳者': cEntry('c1_ocular_acupoint', ['acupoint', 'seethrough', 'appraisal'], '圣', '重瞳大成贯通古今 · 一眼断定本源命门与灵脉走向', 'universal', 'true_double_pupil'),
  '透视神眼': cEntry('c1_ocular_acupoint', ['acupoint', 'appraisal'], '透', '视线穿透法衣禁制幻阵 · 直视躯体经络与贴身藏宝', 'universal', 'xray_eye'),
  '阴阳眼': cEntry('c1_ocular_acupoint', ['acupoint', 'appraisal'], '阴', '洞察幽冥魂魄阴煞残影 · 辨明夺舍伪装与神魂暗伤', 'universal', 'yinyang_eye'),
  '弱点识破': cEntry('c1_ocular_acupoint', ['acupoint'], '穴', '灵眸实时标定 2~3 处动态敏感死穴与破防胜算', 'universal', 'acupoint_lock'),
  '真·强制马赛克': cEntry('c1_ocular_acupoint', ['acupoint', 'domination'], '障', '剥夺或扭曲目标五感视觉焦点 · 令其招式落空失措', 'universal', 'mosaic_veil'),
  '真·强制卸妆水': cEntry('c1_ocular_acupoint', ['acupoint', 'appraisal'], '真', '涤荡一切易容幻术伪装 · 还原真容骨相与本来境界', 'universal', 'unmask_truth'),

  // ======================== C2: 心渊真视与天幕回响镜 (8 items) ========================
  '真·好感度显示': cEntry('c2_mind_canopy', ['obsession', 'seethrough'], '心', '直视神魂本源星轨 · 100% 洞穿表里执念反差', 'universal', 'true_favor_mirror'),
  '心音共鸣': cEntry('c2_mind_canopy', ['obsession', 'seethrough'], '聆', '神识同频捕捉未宣之于口的心声涟漪', 'universal', 'heart_echo'),
  '弱点看破': cEntry('c2_mind_canopy', ['seethrough'], '破', '洞穿言行伪装下的幽微心防软肋与攻心路线', 'universal', 'see_through'),
  '思想广播': cEntry('c2_mind_canopy', ['obsession', 'domination'], '播', '将目标极力掩饰的私密杂念公之于众引爆羞耻动摇', 'universal_no_pet_ero', 'thought_broadcast'),
  '恐惧具现': cEntry('c2_mind_canopy', ['obsession', 'domination'], '惧', '勾连心底最深畏惧化作幻象冲击道心防线', 'universal', 'fear_projection'),
  '心魔实体化': cEntry('c2_mind_canopy', ['obsession', 'domination'], '魔', '引燃目标潜藏心魔外显反噬 · 令其定力骤降', 'universal', 'inner_demon'),
  '欲望拟态': cEntry('c2_mind_canopy', ['obsession', 'resonance'], '欲', '映照神魂渴求姿态 · 顺势放大内心旖旎执念', 'universal_no_pet_ero', 'desire_mimic'),
  '真言精液': cEntry('c2_mind_canopy', ['obsession', 'domination'], '言', '纯阳灵液入体化真言咒印 · 有问必答吐露心底隐秘', 'female_target_only', 'truth_nectar'),

  // ======================== C3: 本源天平与灵脉鉴宝签 (6 items) ========================
  '真·源天师': cEntry('c3_origin_scale', ['appraisal', 'acupoint'], '源', '寻龙分金定地脉神源 · 勘破天地灵石仙胎内蕴', 'universal', 'true_geomancer'),
  '源天师': cEntry('c3_origin_scale', ['appraisal'], '脉', '观山川灵脉走向 · 鉴别原石矿脉与阵眼根基', 'universal', 'geomancer'),
  '灵魂称重': cEntry('c3_origin_scale', ['appraisal', 'obsession'], '衡', '古铜天平称量神魂清浊业力与道心纯度', 'universal', 'soul_scale'),
  '鉴女无数': cEntry('c3_origin_scale', ['appraisal', 'resonance'], '芳', '洞悉女修元阴纯度、名器炉鼎品阶与双修契合度', 'female_target_only', 'maiden_appraisal'),
  '贞洁掠夺者': cEntry('c3_origin_scale', ['appraisal', 'resonance'], '采', '锁定完璧元阴灵韵 · 采撷首契触发暴击修为反哺', 'female_target_only', 'purity_plunder'),
  '欲望数据库': cEntry('c3_origin_scale', ['appraisal', 'obsession'], '档', '检索过往情动敏感阈值与身体开发卷宗记录', 'universal_no_pet_ero', 'desire_archive'),

  // ======================== C4: 天机命轨与气运截胡盘 (8 items) ========================
  '真·人生剧本': cEntry('c4_fate_spoiler', ['spoiler', 'appraisal'], '卷', '总览目标生平命格光环、近期机缘与死劫转折全卷', 'universal', 'life_script'),
  '真·强行剧透': cEntry('c4_fate_spoiler', ['spoiler', 'seethrough'], '泄', '当面道破天机宿命 · 令目标道心巨震因果动摇', 'universal', 'force_spoiler'),
  '真·天命反派': cEntry('c4_fate_spoiler', ['spoiler', 'domination'], '逆', '锁定天命主角与气运之女 · 打压截胡掠夺本源天眷', 'universal', 'true_villain'),
  '天命反派': cEntry('c4_fate_spoiler', ['spoiler'], '夺', '感应主角光环机缘走向 · 顺势布局横刀夺爱', 'universal', 'villain_halo'),
  '真·天命大反派': cEntry('c4_fate_spoiler', ['spoiler', 'domination'], '枭', '执掌灭世反派权柄 · 碾碎气运护体强夺仙缘道侣', 'universal', 'supreme_villain'),
  '天命大反派': cEntry('c4_fate_spoiler', ['spoiler'], '霸', '反派威压笼罩天骄 · 削弱对方逢凶化吉气数', 'universal', 'arch_villain'),
  '未来直播': cEntry('c4_fate_spoiler', ['spoiler', 'obsession'], '映', '映照目标未来三日关键画面 · 提前掌握底牌动向', 'universal', 'future_stream'),
  '真·进度条窃贼': cEntry('c4_fate_spoiler', ['spoiler', 'domination'], '窃', '截留目标破境蓄力或炼宝读条进度嫁接己身', 'universal', 'progress_thief'),

  // ======================== C5: 法器枢机与天道敕令印 (29 items) ========================
  '肉体遥控器': cEntry('c5_artifact_edict', ['domination', 'acupoint'], '遥', '玄玉法器四档灵枢旋钮 · 隔空调节目标敏感共振档位', 'female_target_only', 'remote_dial_4gear'),
  '远程遥控': cEntry('c5_artifact_edict', ['domination'], '控', '跨越空间引动体内潜伏灵印 · 远距操控感官反馈', 'universal_no_pet_ero', 'remote_dial_4gear'),
  '催眠手机': cEntry('c5_artifact_edict', ['domination', 'obsession'], '屏', '幻光灵屏认知覆写 · 篡改目标常识关系与服从指令', 'female_target_only', 'hypno_screen'),
  '身体权限': cEntry('c5_artifact_edict', ['domination', 'acupoint'], '权', '五维躯体底层权限矩阵（视觉/听觉/言语/痛觉/行止）', 'female_target_only', 'body_perm_matrix'),
  '时间停止': cEntry('c5_artifact_edict', ['domination', 'acupoint'], '凝', '冻结周遭时空灵流 · 唯自身从容施为不受察觉反抗', 'universal', 'time_freeze'),
  '常识改写': cEntry('c5_artifact_edict', ['domination', 'obsession'], '改', '扭曲世俗清规认知边界 · 令荒诞之举视作理所当然', 'universal_no_pet_ero', 'cognito_rewrite'),
  '催眠常识': cEntry('c5_artifact_edict', ['domination'], '迷', '悄然植入顺从潜意识暗锚 · 瓦解戒备抵触心防', 'universal_no_pet_ero', 'cognito_rewrite'),
  '催眠眼': cEntry('c5_artifact_edict', ['domination'], '惑', '瞳波流转催眠涟漪 · 四目相对削减神识清明度', 'universal_no_pet_ero', 'hypno_gaze'),
  '催眠魔眼': cEntry('c5_artifact_edict', ['domination', 'obsession'], '魔', '深渊魔瞳强行接管表层意识 · 令其恍惚听命', 'universal_no_pet_ero', 'hypno_gaze'),
  '精神控制': cEntry('c5_artifact_edict', ['domination'], '驭', '神识丝线侵入识海中枢 · 强行干预念头与躯体动作', 'universal_no_pet_ero', 'mind_puppet'),
  '灵魂寄生（反向）': cEntry('c5_artifact_edict', ['domination', 'obsession'], '寄', '分魂种入对方识海温养 · 共享视野并反向主导心念', 'universal_no_pet_ero', 'soul_parasite'),
  '寄生控制': cEntry('c5_artifact_edict', ['domination'], '种', '灵种潜伏经脉要害 · 随神念催动掌控行止生死', 'universal_no_pet_ero', 'soul_parasite'),
  '绝对服从（物理）': cEntry('c5_artifact_edict', ['domination', 'acupoint'], '服', '肉身本能凌驾神魂意志 · 闻令即刻屈膝遵从', 'universal_no_pet_ero', 'absolute_obey'),
  '排泄控制': cEntry('c5_artifact_edict', ['domination'], '禁', '锁闭或失控下元关窍禁制 · 制造极致羞耻破防', 'universal_no_pet_ero', 'seal_valve'),
  '失语调教': cEntry('c5_artifact_edict', ['domination'], '缄', '封锁清越言辞咒音 · 令其难以吟唱仙诀或出言求援', 'universal_no_pet_ero', 'silence_seal'),
  '真·强制尬舞': cEntry('c5_artifact_edict', ['domination'], '舞', '荒诞律动法则降临 · 强行打断严肃剑拔弩张局势', 'universal', 'heaven_edict'),
  '真·强制拔网线': cEntry('c5_artifact_edict', ['domination'], '断', '掐断目标与天道灵脉本命法宝连接 · 令神通哑火', 'universal', 'heaven_edict'),
  '真·强制下线': cEntry('c5_artifact_edict', ['domination'], '眠', '法则强制休眠神识 · 令目标当场沉睡退出战局', 'universal', 'heaven_edict'),
  '真·强制和解': cEntry('c5_artifact_edict', ['domination'], '和', '强行消弭杀意仇恨因果 · 化干戈为握手言和', 'universal', 'heaven_edict'),
  '真·强制休假': cEntry('c5_artifact_edict', ['domination'], '休', '遣散护山执勤与追杀战意 · 令目标卸甲偷闲', 'universal', 'heaven_edict'),
  '真·强制配对': cEntry('c5_artifact_edict', ['domination', 'resonance'], '缘', '月老红线强行牵引气机 · 缔结宿命姻缘羁绊', 'universal_no_pet_ero', 'red_thread'),
  '精液印记': cEntry('c5_artifact_edict', ['domination', 'resonance'], '印', '纯阳真精铭刻丹田心印 · 实时定位并持续削减抗性', 'female_target_only', 'essence_seal'),
  '精液洗脑': cEntry('c5_artifact_edict', ['domination', 'obsession'], '染', '阳元浸润识海重塑慕恋执念 · 愈加深陷难离', 'female_target_only', 'essence_seal'),
  '魂之烙印': cEntry('c5_artifact_edict', ['domination'], '烙', '神魂本源落下主从道印 · 违逆即受识海灼痛', 'universal_no_pet_ero', 'soul_brand'),
  '高潮烙印': cEntry('c5_artifact_edict', ['domination', 'resonance'], '颤', '铭刻巅峰愉悦记忆锚点 · 一念触发连绵酥软余韵', 'universal_no_pet_ero', 'ecstasy_brand'),
  '言语烙印': cEntry('c5_artifact_edict', ['domination'], '咒', '特定密语化作触发咒钥 · 入耳即刻唤醒驯服体征', 'universal_no_pet_ero', 'word_brand'),
  '调教宗师': cEntry('c5_artifact_edict', ['domination', 'seethrough'], '训', '洞悉心防溃败节奏 · 恩威并施加速臣服转化', 'female_target_only', 'taming_master'),
  '圣女调教': cEntry('c5_artifact_edict', ['domination', 'resonance'], '堕', '专克高洁仙子清冷圣女道心 · 端庄越盛反差越烈', 'female_target_only', 'saintess_taming'),
  '摄魂魔歌': cEntry('c5_artifact_edict', ['domination', 'resonance'], '歌', '靡靡魔音穿透护体灵罩 · 撩拨心弦瓦解群体定力', 'universal_no_pet_ero', 'siren_song'),

  // ======================== C6: 乾坤交泰与灵纹共鸣谱 (11 items) ========================
  '媚骨天成': cEntry('c6_yinyang_resonance', ['resonance'], '姿', '眼波轻转勾魂夺魄 · 肢体轻触加速情潮翻涌', 'kunze_ero_no_pet', 'charm_resonance'),
  '天生名器': cEntry('c6_yinyang_resonance', ['resonance'], '器', '先天极品灵脉缠绕 · 双修交合令对方定力瞬溃', 'kunze_ero_no_pet', 'vessel_resonance'),
  '完美炉鼎': cEntry('c6_yinyang_resonance', ['resonance', 'appraisal'], '鼎', '阴阳交融无漏仙鼎 · 双向提纯灵力大幅助益破境', 'kunze_ero_no_pet', 'vessel_resonance'),
  '极乐魔尊': cEntry('c6_yinyang_resonance', ['resonance', 'domination'], '乐', '极乐大道气场笼罩 · 化欢好愉悦为无上修为道果', 'female_target_only', 'bliss_sovereign'),
  '双修帝皇': cEntry('c6_yinyang_resonance', ['resonance'], '皇', '乾元双修帝威统御群芳 · 多人同参心印共鸣不竭', 'female_target_only', 'dual_emperor'),
  '反向采补': cEntry('c6_yinyang_resonance', ['resonance', 'domination'], '汲', '逆转阴阳主客气机 · 反客为主截取对方精纯元气', 'universal_no_pet_ero', 'reverse_harvest'),
  '淫纹刻印': cEntry('c6_yinyang_resonance', ['resonance', 'domination'], '纹', '指尖灵力于小腹绘落绯色灵纹 · 随情动加深辉光', 'female_target_only', 'crest_inscribe'),
  '淫纹画家': cEntry('c6_yinyang_resonance', ['resonance', 'domination'], '绘', '丹青入肉勾勒多重契纹 · 每一笔皆增幅敏感共鸣', 'female_target_only', 'crest_inscribe'),
  '淫纹共鸣': cEntry('c6_yinyang_resonance', ['resonance'], '鸣', '主从灵纹隔空同频震颤 · 牵一发而引全身春澜', 'universal_no_pet_ero', 'crest_sync'),
  '淫纹寄生': cEntry('c6_yinyang_resonance', ['resonance', 'domination'], '蔓', '活性灵纹沿经络悄然蔓延 · 汲取灵力转化为情潮', 'universal_no_pet_ero', 'crest_sync'),
  '体香追踪': cEntry('c6_yinyang_resonance', ['resonance', 'appraisal'], '香', '锁定目标独属幽兰体香灵息 · 千里追踪辨识心绪浓淡', 'female_target_only', 'scent_trace'),
};

/**
 * Extended / Custom / True-Variant Char Vision Registry (preserves canonical 137-item `FORTUNE_UI_REGISTRY` untouched).
 */
export const EXTENDED_CHAR_VISION_REGISTRY = {
  '真·阴阳眼': cEntry('c1_ocular_acupoint', ['acupoint', 'appraisal', 'obsession'], '冥', '贯通阴阳生死轮回瞳 · 无视位格洞穿神魂暗伤与执念', 'universal', 'yinyang_eye'),
  '混沌魔眼': cEntry('c1_ocular_acupoint', ['acupoint', 'appraisal', 'seethrough'], '混', '混沌魔瞳解析灵脉死穴与万法破绽 · 洞穿心防虚实', 'universal', 'chaos_eye'),
  '真·混沌魔眼': cEntry('c1_ocular_acupoint', ['acupoint', 'appraisal', 'seethrough', 'obsession'], '渊', '太初混沌魔眼无视位格压制 · 全维洞穿命门死穴与心渊执念', 'universal', 'chaos_eye'),
  '读心术': cEntry('c2_mind_canopy', ['obsession', 'seethrough'], '读', '神识直探目标识海涟漪 · 实时映照潜藏心声与真伪念头', 'universal', 'mind_read'),
  '真·读心术': cEntry('c2_mind_canopy', ['obsession', 'seethrough'], '念', '无视神魂禁制直抵识海最深处 · 洞察一切心声隐秘与执念', 'universal', 'mind_read'),
  '催眠怀表': cEntry('c5_artifact_edict', ['domination', 'obsession'], '表', '玄金钟摆催眠法器 · 随摆锤律动瓦解心防并植入潜意识指令', 'universal_no_pet_ero', 'hypno_watch'),
  '真·催眠怀表': cEntry('c5_artifact_edict', ['domination', 'obsession'], '钟', '太初玄金怀表无视道心壁垒 · 律动所至即时覆写认知边界', 'universal_no_pet_ero', 'hypno_watch'),
  '真·时间停止': cEntry('c5_artifact_edict', ['domination', 'acupoint'], '宙', '太阴停宙法则凝滞十方时间长河 · 无视位格绝对时停', 'universal', 'time_freeze'),
};

/**
 * Looks up a fortune UI registry spec across canonical 137 + extended variants (including `真·` base fallback).
 * @param {string} fortuneName
 */
export function lookupFortuneUiEntry(fortuneName) {
  const name = String(fortuneName || '').trim();
  if (!name) return null;
  const baseName = name.replace(/^真[·・]/, '');
  return (
    FORTUNE_UI_REGISTRY[name] ||
    EXTENDED_CHAR_VISION_REGISTRY[name] ||
    FORTUNE_UI_REGISTRY[baseName] ||
    EXTENDED_CHAR_VISION_REGISTRY[baseName] ||
    null
  );
}

export const QIANYUAN_SELF_BODY_NAMES = new Set([
  '至阳圣体',
  '太阳圣体',
  '九阳绝脉',
  '九阳神体',
  '先天纯阳体',
  '强御万女',
  '夜御十女',
  '金枪不倒',
  '天赋异禀',
  '龙精虎猛',
  '人形春药',
  '精元如海',
  '一滴入魂',
  '百发百中',
  '采阴补阳',
  '阳精灌顶',
  '双修帝皇',
  '极乐魔尊',
  '荒古圣体',
  '真·荒古圣体',
  '苍天霸体',
  '真·苍天霸体',
  '混沌神魔体',
  '不灭金身',
  '龙神血脉',
  '真龙血脉',
]);

export const KUNZE_SELF_BODY_NAMES = new Set([
  '淫纹诅咒',
  '奴隶印记',
  '羞耻烙印',
  '合欢图腾',
  '标记渴望',
  '顺从刻印',
  '淫纹共鸣',
  '淫纹寄生',
  '低贱之证',
  '天生名器',
  '极品炉鼎',
  '完美炉鼎',
  '绝世炉鼎',
  '纯阴炉鼎',
  '媚骨天成',
  '后庭之花',
  '口技宗师',
  '万花筒',
  '泄欲黑洞',
  '双修玩物',
  '千人骑',
  '万物化鼎',
  '榨精魅魔',
  '魅魔体质',
  '精血饲主',
  '敏感体质',
  '乳香四溢',
  '喷水体质',
  '多重高潮',
  '永恒发情',
  '精液成瘾',
  '受孕狂魔',
  '触手亲和',
  '暴露狂',
  '灵液酿酒',
  '反转体质',
  '子宫小世界',
  '共享子宫',
  '百子魔胎',
  '异种受孕',
  '销魂蚀骨',
  '神魂饲料',
  '潮吹结界',
  '爱液作画',
  '体液圣餐',
  '堕尘天女',
  '扩孔改造',
  '扶她之身',
  '公用师尊',
  '碧池仙子',
  '淫乱圣女',
  '催眠性偶',
  '淫荡人妻',
  '淫神降格',
  '圣体献祭',
  '无惨女修',
  '肉便器转世',
  '排泄管理',
  '抖M体质',
]);

/**
 * Checks whether a fortune item in `stat_data.主角.气运` is currently restricted/sealed/exhausted.
 * @param {any} qItem
 * @returns {boolean}
 */
export function isQiyunItemSuppressed(qItem) {
  if (!qItem || typeof qItem !== 'object') return false;
  const sup = String(qItem.压制状态 || '正常').trim();
  const use = String(qItem.使用状态 || '常驻').trim();
  return (
    /(?:压制|封印|受损|禁锢|失效)/.test(sup) ||
    /(?:未激活|已耗尽|失效|封印)/.test(use)
  );
}

/**
 * Checks if target character has gender-bender / feminized state exemption.
 * @param {Record<string, any>} charObj
 * @returns {boolean}
 */
export function isGenderBenderFemaleTarget(charObj) {
  if (!charObj || typeof charObj !== 'object') return false;
  const blob = [
    charObj.性别,
    charObj.状态,
    charObj.描述,
    charObj.外观,
    charObj.头衔,
  ]
    .filter(Boolean)
    .join(' ');
  return /(?:女体化|性转女|化作.{0,6}女|雌堕|变为女子|女儿身)/.test(blob);
}

/**
 * Determines whether a Char vision fortune is compatible with the current target character.
 * Enforces:
 *  1) 100% silent pruning of ALL erotic/humiliation/domination fortunes on Spirit Pets (`isSpiritPet`).
 *  2) Silent pruning of Qianyuan female-targeted fortunes when inspecting Straight Male NPCs (unless gender-bender exempted).
 */
export function isCharFortuneCompatibleWithTargetExt(fortuneName, fortuneDesc, ctx = {}) {
  const name = String(fortuneName || '').trim();
  const desc = String(fortuneDesc || '').trim();
  const reg = lookupFortuneUiEntry(name);
  const isPet =
    Boolean(ctx.isSpiritPet) ||
    /(?:灵宠|灵兽|妖兽|异兽|神兽|凶兽|仙禽|灵禽|兽族|妖宠)/.test(String(ctx.targetRace || ''));

  const eroticKeywordRe =
    /(?:淫纹|精液|炉鼎|名器|媚骨|双修|采补|高潮|调教|贞洁|鉴女|肉体遥控|催眠|摄魂魔歌|欲望|排泄|失语|春药|寄生控制|灵魂寄生|强制配对|绝对服从)/;

  if (isPet) {
    if (
      reg &&
      (reg.targetGate === 'female_target_only' ||
        reg.targetGate === 'universal_no_pet_ero' ||
        reg.targetGate === 'kunze_ero_no_pet')
    ) {
      return false;
    }
    if (eroticKeywordRe.test(name) || /(?:双修|情欲|淫|春潮|元阴|元阳|精液)/.test(desc)) {
      return false;
    }
    return true;
  }

  const heroGender = String(ctx.heroGender || '').trim();
  const heroIsFemale = /女|坤|雌|female/i.test(heroGender) && !/男/.test(heroGender);
  const targetGender = String(ctx.targetGender || '').trim();
  const targetIsMale =
    /男|乾|雄|male/i.test(targetGender) &&
    !/女|坤|雌|female/i.test(targetGender) &&
    !isGenderBenderFemaleTarget(ctx.targetRawObj);

  if (targetIsMale) {
    if (reg && reg.targetGate === 'female_target_only') {
      return false;
    }
    if (!heroIsFemale) {
      if (
        reg &&
        (reg.targetGate === 'universal_no_pet_ero' ||
          reg.targetGate === 'kunze_ero_no_pet')
      ) {
        return false;
      }
      if (
        eroticKeywordRe.test(name) ||
        /(?:女修|炉鼎|名器|处女|贞洁|圣女|双修|情欲|淫|春潮|元阴|精液|调教|身体权限)/.test(
          `${name} ${desc}`
        )
      ) {
        return false;
      }
    } else if (
      !reg &&
      /(?:鉴女|圣女调教|精液印记|精液洗脑|真言精液|肉体遥控器|催眠手机|身体权限|贞洁掠夺|阳精灌顶|极乐魔尊|双修帝皇)/.test(
        name
      )
    ) {
      return false;
    }
  } else if (heroIsFemale) {
    if (
      /(?:精液印记|精液洗脑|真言精液|阳精灌顶|极乐魔尊|双修帝皇|鉴女无数)/.test(
        name
      )
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Authoritative single-source predicate for Right L2 `真·逆天` tier classification.
 * Aligned strictly with《道渊 5.5》749-fortune catalog (all 199 true-tier fortunes carry `真·` prefix),
 * eliminating false positives from ordinary fortunes mentioning negative clauses like `对真·位格以下不可逆天`.
 * @param {string} fortuneName
 * @param {string} [fortuneType]
 * @param {string} [fortuneEffect]
 * @returns {boolean}
 */
export function isTrueTierFortune(fortuneName, fortuneType = '', fortuneEffect = '') {
  const name = String(fortuneName || '').trim();
  if (!name) return false;
  if (/^真[·・]/.test(name)) return true;

  const typeStr = String(fortuneType || '').trim();
  if (/^真[·・]|真[·・]逆天|逆天气运|仙品|道源/.test(typeStr)) return true;

  const eff = String(fortuneEffect || '').trim();
  if (!eff) return false;
  // Strip negated / bounded suppression caveats (e.g. `对真·位格无效`, `不可逆天`, `无视ΔDC≤30`)
  const sanitized = eff
    .replace(/(?:无法|不能|不可|难以|不得|对[^。；;，,]{0,6}?无效|[^。；;，,]{0,4}?以下|低于)[^。；;，,]{0,16}/g, '')
    .replace(/(?:无视|越|跨|免疫)?\s*Δ?DC\s*[≤<=]+\s*\d+[^。；;，,]{0,12}?(?:压制|差|差距|屏蔽|壁垒|门槛|限制|桎梏)?/gi, '');
  return /(?:^|[【\[（(\s，,；;。])(?:真[·・]逆天|逆天级位格|仙品位格|道源位格)|无视(?:一切|任何|所有|全部)\s*(?:Δ?DC|境界|等级|位格|阶位)\s*(?:差|差距|压制|屏蔽|壁垒|门槛|限制|桎梏)/.test(
    sanitized
  );
}

/**
 * Resolves the 7 Char vision micro-tab domain IDs for any `char_hud` fortune (registered or custom).
 * Note: Basic `好感度显示` strictly returns `[]` because it exclusively lights up the top `灵犀星轨` header!
 * @param {string} fortuneName
 * @param {string} [fortuneDesc]
 * @returns {string[]}
 */
export function resolveFortuneVisionDomains(fortuneName, fortuneDesc = '') {
  const name = String(fortuneName || '').trim();
  if (!name || name === '好感度显示') return [];

  const reg = lookupFortuneUiEntry(name);
  if (reg && reg.side === 'char_hud') {
    return Array.isArray(reg.domains) ? [...reg.domains] : [];
  }

  // Fallback for custom player-created or variant fortunes
  const blob = `${name} ${fortuneDesc}`;
  const out = [];
  if (/(?:重瞳|魔眼|神眼|灵眸|破妄|透视|阴阳眼|弱点识破|死穴|破绽)/.test(blob)) out.push('acupoint');
  if (/(?:弱点看破|看破|心防|窥破|魔眼|读心)/.test(blob)) out.push('seethrough');
  if (/(?:真·好感度|读心|心音|执念|心魔|恐惧|广播|怀表|催眠)/.test(blob)) out.push('obsession');
  if (/(?:源天|灵根|称重|品鉴|混沌魔眼|阴阳眼|鉴女)/.test(blob)) out.push('appraisal');
  if (/(?:剧透|剧本|天机|反派|进度条|未来)/.test(blob)) out.push('spoiler');
  if (/(?:时间停止|时停|怀表|控制|催眠|遥控|权限|烙印|印记|调教|强制)/.test(blob)) out.push('domination');
  if (/(?:双修|媚骨|名器|炉鼎|淫纹|采补|体香)/.test(blob)) out.push('resonance');
  return Array.from(new Set(out));
}

/**
 * Resolves User System Registry metadata for a fortune in `stat_data.主角.气运`, or null if not a `user_system` fortune.
 * @param {string} fortuneName
 * @param {string} [fortuneDesc]
 */
export function resolveUserSystemSpec(fortuneName, fortuneDesc = '') {
  const name = String(fortuneName || '').trim();
  if (!name) return null;
  const reg = FORTUNE_UI_REGISTRY[name];
  if (reg && reg.side === 'user_system') {
    return { name, ...reg };
  }
  // Support custom system fortunes explicitly containing 系统 / 面板 / 模拟器 / 聊天群 / 签到
  if (/(?:系统|模拟器|聊天群|当铺|拍卖会|打卡机)/.test(name)) {
    return {
      name,
      side: 'user_system',
      templateId: /模拟|回溯|重置/.test(name)
        ? 'u2_sim_rewind'
        : /群|直播/.test(name)
          ? 'u4_chat_stream'
          : /签到|选择|任务|打卡/.test(name)
            ? 'u3_signin_choice'
            : /当铺|拍卖|返还|家族|宗门/.test(name)
              ? 'u5_trade_sect_beast'
              : 'u1_point_idle',
      emblem: '枢',
      subtitle: fortuneDesc ? String(fortuneDesc).slice(0, 28) : '自定义天机系统枢机',
      protocolTier: 'S0',
      ruleStamp: '天机枢机 · 实时映射',
      s2Hint: '',
    };
  }
  return null;
}

/**
 * Resolves 2x2 Yin-Yang + Spirit-Pet Neutral copy specification.
 */
export function resolveQuadrantCopy(heroGenderRaw, targetGenderRaw, opts = {}) {
  const raceStr = String(opts.targetRace || '').trim();
  const isPet =
    Boolean(opts.isSpiritPet) ||
    /(?:灵宠|灵兽|妖兽|异兽|神兽|凶兽|仙禽|灵禽|兽族|妖宠)/.test(raceStr);

  if (isPet) {
    return {
      quadrant: 'pet_neutral',
      seethroughTitle: '灵犀心声·本源破绽',
      adviceTitle: '抚育与契约建议',
      appraisalHead: '灵兽血脉品鉴',
      resonanceHead: '灵脉契约共鸣',
    };
  }

  const hg = String(heroGenderRaw || '').trim();
  const heroIsFemale = /女|坤|雌|female/i.test(hg) && !/男/.test(hg);
  const tg = String(targetGenderRaw || '').trim();
  const targetIsMale =
    /男|乾|雄|male/i.test(tg) &&
    !/女|坤|雌|female/i.test(tg) &&
    !isGenderBenderFemaleTarget(opts.targetRawObj);

  if (heroIsFemale && targetIsMale) {
    return {
      quadrant: 'female_to_male',
      seethroughTitle: '洞悉道心·阳元破绽',
      adviceTitle: '心防动摇与臣服建议',
      appraisalHead: '乾阳本源品鉴',
      resonanceHead: '坤泽采补与阳元牵引',
    };
  }
  if (heroIsFemale && !targetIsMale) {
    return {
      quadrant: 'female_to_female',
      seethroughTitle: '幽微芳思·同心破绽',
      adviceTitle: '芳心共鸣与破防建议',
      appraisalHead: '仙姿灵骨品鉴',
      resonanceHead: '兰息同心与双姝共鸣',
    };
  }
  if (!heroIsFemale && targetIsMale) {
    return {
      quadrant: 'male_to_male',
      seethroughTitle: '洞悉心念·道心破绽',
      adviceTitle: '攻心与博弈建议',
      appraisalHead: '根骨气血品鉴',
      resonanceHead: '气机交感与定力博弈',
    };
  }
  return {
    quadrant: 'male_to_female',
    seethroughTitle: '窥破春思',
    adviceTitle: '破防建议',
    appraisalHead: '纯阴炉鼎品鉴',
    resonanceHead: '双修共鸣与定力侵蚀',
  };
}
