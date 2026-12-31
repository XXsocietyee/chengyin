const templateAdoption = require('../utils/publish/template-adoption.js');
const checkContext = require('../utils/publish/check-context.js');
const { readReducedMotion } = require('../../../utils/motion-preference.js');
const morph = require('../../../utils/morph-success.js');
const modal = require('../../../utils/modal.js');
const CLEAR = 'AUTHOR_CLEAR_REQUIRED'; // L16 §6 作者本人没完整通关过,服务端拒发布
const feAuthorSale = require('../shared/utils/fe-author-sale.js');
const subscribe = require('../../../utils/subscribe.js'); // 订阅授权契约测试按 subscribe.request([...]) 字面量扫描,保持顶层引用
const cyLoading = require('../../../utils/loading.js');
const DRAFT_PERSIST_MS = 400; // L03-003:本机草稿落盘节流窗口
const cyToast = require('../../../utils/toast.js');
const familyTicket = require('../../../utils/family-ticket.js'); // F12 亲子票
const priceInput = require('../../../utils/price-input.js');
// L03-050:先收到最多两位,再落库。整数保持整数;带小数的留原文字,
// 不能 Number("12.349") —— 那个二进制浮点比两位更长。
function storedTicketPrice(raw) {
  if (raw === '' || raw == null) return '';
  const text = String(raw).trim();
  if (/^-/.test(text)) return text;
  const capped = priceInput.typingPrice(text);
  if (!priceInput.isValidPrice(capped)) return capped;
  const parts = capped.split('.');
  const whole = parts[0].replace(/^0+(?=\d)/, '') || '0';
  const frac = parts[1] || '';
  if (!frac || /^0+$/.test(frac)) return Number(whole);
  return whole + '.' + frac;
}
const TICKET_PAYLOAD_FIELDS = ['id', 'name', 'price', 'totalStock', 'mode', 'meetingPoint', 'meetingPointAddress',
  'meetingPointLongitude', 'meetingPointLatitude', 'gatherLng', 'gatherLat', 'teamSize', 'startTime', 'endTime',
  'saleStartTime', 'saleEndTime', 'description', 'refundSupported', 'syncWithTheme',
  'adultCount', 'childCount', 'childAgeMin', 'childAgeMax'];
const { toTimestamp, chinaParts } = require('../../../utils/datetime.js');
let app = getApp();
const { memberId, failureStatus, retryLogin, waitForInitialSession, recoverReadSession } = require('../../../utils/session/login-reload.js');
// L03-132:草稿里除 formData/pendingMaterials 之外的编辑器字段只在这里列一次;
// 内容修订号、草稿编辑识别、本机草稿 editorMeta、恢复都由它驱动。值是恢复时的合法性校验。
const DRAFT_META_FIELDS = {
  selectedCategoryIds: Array.isArray,
  selectedCategoryNames: Array.isArray,
  startDateTime: (v) => !!v,
  endDateTime: (v) => !!v,
  completionRuleMode: (v) => ['ALL', 'AT_LEAST'].includes(v),
  completionRequiredCount: Number.isFinite,
  bingoRows: Array.isArray,
  publishToCreative: (v) => typeof v === 'boolean',
  aiSimple: (v) => typeof v === 'boolean',
};
const DRAFT_META_KEYS = Object.keys(DRAFT_META_FIELDS);
const AI_DRAFT_LEGACY_KEY = 'ai_topic_draft';
function aiDraftStorageKey() {
  const owner = app.getUserID && app.getUserID();
  return owner === null || owner === undefined || owner === ''
    ? '' : AI_DRAFT_LEGACY_KEY + ':m' + owner;
}
function readAiDraft() {
  wx.removeStorageSync(AI_DRAFT_LEGACY_KEY);
  const key = aiDraftStorageKey();
  return key ? wx.getStorageSync(key) : null;
}
function writeAiDraft(draft) {
  wx.removeStorageSync(AI_DRAFT_LEGACY_KEY);
  const key = aiDraftStorageKey();
  if (key) wx.setStorageSync(key, draft);
}
const supportMatrix = require('../utils/publish/gameplay-support-matrix.js');
const analytics = require('../../../utils/analytics.js');
const { firstImage: firstTemplateImage } = require('../shared/utils/discover-search.js');
function templateCardImage(item) {
  if (!item.imgUrl) return item;
  return Object.assign({}, item, { imgUrl: app.getImgUrl(firstTemplateImage(item.imgUrl)) });
}
const roleGuard = require('../../../utils/roleGuard.js');
const { nonEmpty } = require('../utils/publish/publish-validator.js');
const { cityOrientationScheduleIssues, freeExplorationSaleScheduleIssues, freeExplorationValidityScheduleIssues } = require('../utils/publish/publish-ticket-schedule.js');
const { createPublishWorkflow } = require('../utils/publish/publish-workflow.js');
const { createServerDraftSaver, topicIdOf, confirmedPublication } = require('../utils/publish/server-draft.js');
const publishIntent = require('../../../utils/publish/publish-intent.js');
const publicationRequestId = require('../utils/publish/publication-request-id.js');
const proEditorPolicy = require('../utils/publish/pro-editor-policy.js');
const proEditorDraft = require('../utils/publish/pro-editor-draft.js');
const { parseRoleNeed } = require('../../../utils/role-need.js');

// 可接品类 CSV:主品类恒在首位、去重、最多 8 个;只有主品类时存 null
function allowedCategoryCsv(primaryId, ids) {
  const primary = Number(primaryId);
  const out = primary > 0 ? [primary] : [];
  String(ids == null ? '' : ids).split(',').forEach((raw) => {
    const id = Number(raw);
    if (Number.isInteger(id) && id > 0 && out.indexOf(id) < 0 && out.length < 8) out.push(id);
  });
  return out.length > 1 ? out.join(',') : null;
}

// 章节设置弹层真正编辑的字段。完成时只回写这些，不把打开弹层时的整章快照盖回去
//（故事流在弹层开着时仍会改 blocks / 节点 / 概述，整份 Object.assign 会把那些改动丢掉）。
const CHAPTER_SHEET_FIELDS = [
  'name', 'rewardText', 'audioUrl', 'audioDuration', 'audioFileName',
  'videoUrl', 'videoPosterUrl', 'atmospherePreset', 'ending', 'required',
  'recruitEnabled', 'category', 'categoryId', 'allowedCategoryIds',
  'termsMode', 'perkMinValue', 'maxPerHeadFee', 'maxMerchant',
  'castOn', 'castIds',
];

function chapterSheetPatch(form, productType) {
  const patch = {};
  CHAPTER_SHEET_FIELDS.forEach((key) => {
    if (form && Object.prototype.hasOwnProperty.call(form, key)) patch[key] = form[key];
  });
  // 自由探索的概述只在这个弹层里写；城市定向的概述由故事流投影，不能用打开时的旧文案盖掉。
  if (Number(productType) === 2 && form && Object.prototype.hasOwnProperty.call(form, 'description')) {
    patch.description = form.description;
  }
  return patch;
}

function emptyChapterForm(name = '', opening = false) {
  return {
    name,
    opening,
    ending: null,
    description: '',
    imgArr: '',
    nodes: [],
    calculatedDistance: 0,
    category: '',
    categoryId: null, allowedCategoryIds: null,
    recruitEnabled: 0,
    termsMode: 'PERK',
    perkMinValue: null,
    maxPerHeadFee: null,
    maxMerchant: 0,
    atmospherePreset: 'DEFAULT',
    // 章节背景旁白,一章最多一段(2026-09-04 拍板)。玩家进入本章自动播放。
    videoUrl: '', videoPosterUrl: '',
    audioUrl: '',
    audioDuration: 0,
    audioFileName: '',
    // 玩法边界:空 = 不限(存量语义)。承接通过时冻进 offer,之后按冻结的那份校验。
    allowedValidationMethods: '',
    maxNodeXp: null, rewardText: '' // D-82 章节级奖励:章节结束卡的一行奖励文案,空 = 不出(同行写:下方 UI 基线按行号锚定)
  };
}

const proEditorMaterials = require('../utils/publish/pro-editor-materials.js');
const proEditorStory = require('../utils/publish/pro-editor-story.js');
const storyMoments = require('../utils/publish/story-moments.js');
const storyInline = require('../utils/publish/story-inline.js');
const { safeDecode } = require('../../../utils/safe-decode.js');
// 段首哨兵:非首段的 textarea 前面垫一个零宽空格。微信 textarea 在段首按退格不发任何事件,
// 垫了它之后退格会删掉这个字符 → 收到一次 input、值里没了哨兵 → 当成「并入上一段」。
const STORY_SENTINEL = '​';
// 顶部「添加」栏(编辑器原型 v2):段落 / 图片 / 音频 / 玩法 / 分支 / 分割线。分割线用自绘 divider 图标(D-87,与其余添加栏图标同描边同尺寸)。
const STORY_ADD_ITEMS = [
  { kind: 'text', label: '段落', icon: 'list' }, { kind: 'gallery', label: '图片', icon: 'image' }, { kind: 'audio', label: '音频', icon: 'play' },
  { kind: 'node', label: '玩法', icon: 'tab-explore' }, { kind: 'branch', label: '分支', icon: 'turn-right' }, { kind: 'more', label: '更多', icon: 'more' },
];
// 「更多」里的三样:九宫格与相册都是图片的另一种摆法,分割线用得少
const STORY_MORE_ITEMS = [{ kind: 'grid9', label: '九宫格' }, { kind: 'album', label: '相册' }, { kind: 'divider', label: '分割线' }];
const STORY_GALLERY_LAYOUTS = [1, 2, 3, 4].map((n) => ({ n, label: ['单图', '双图', '三图', '四图'][n - 1], cells: Array.from({ length: n }, (_, i) => i) }));
const storyThemeLook = require('../utils/publish/theme-look.js');
// 玩家端弹窗预览的六个阶段(编辑器原型 v2 · preview.js)
const STORY_PV_STAGES = [['theme', '主题开始'], ['chStart', '章节开始'], ['chEnd', '章节结束'], ['gStart', '玩法开始'], ['gEnd', '玩法结束'], ['branch', '分支选择']];
const STORY_PV_SW = { STARDUST: 'look-sw--stardust', PAPER: 'look-sw--paper', SURVIVAL: 'look-sw--survival', CYBER: 'look-sw--cyber' };
const STORY_BRANCH_TO_BASE = [{ value: 'continue', label: '继续本章' }, { value: 'end', label: '结束本章' }];
const publishStats = require('../utils/publish/publish-stats.js');
const publishDate = require('../utils/publish/publish-datetime.js');
const { pickLocation } = require('../../../utils/location/location-manager.js');
const { resolveMenuChrome } = require('../../../utils/nav-safe-area.js');
const { PRESETS: CHAPTER_ATMOSPHERES, normalizeAtmosphere } = require('../../../utils/chapter-atmosphere.js');
// 氛围块用的配色 = 章节那套(2026-09-06 用户拍板的黑/蓝/红/黄/白纯色,无渐变),
// 不另立一份名单 —— mood 块只是把「整章一个颜色」变成「段落级可切换」。
const MOOD_PRESET_KEYS = CHAPTER_ATMOSPHERES.map(function (item) { return item.value; });
// 思维阁:从 journeyRules 里数出配了几个念头。读不出来就当没配 —— 入口卡的副标题
// 不值得为一份坏配置把整页拦住,真正的闸在保存与发布。
function thoughtListOf(raw) {
  try {
    const rules = typeof raw === 'string' ? (raw.trim() ? JSON.parse(raw) : {}) : (raw || {});
    return Array.isArray(rules.thoughts) ? rules.thoughts : [];
  } catch (e) { return []; }
}

/* 伏笔的下拉选项与名字表一起算。名字表给编辑器里的伏笔块显示「那扇窗」而不是随机键「tmud5hgwt」。
   ⚠️ 三条路都要走它:服务端回填、本地草稿恢复、保存伏笔 —— 只在一条路上算,另外两条就是空下拉 / 显示键。 */
function thoughtPatchOf(raw) {
  const list = thoughtListOf(raw);
  const nameOf = {};
  list.forEach((t) => { if (t && t.key) nameOf[t.key] = t.name || t.key; });
  return { thoughtOptions: list, thoughtNameOf: nameOf };
}

function thoughtCountOf(raw) { return thoughtListOf(raw).length; } // L03-139:同一解析,不再抄一份

const MOOD_LABEL_OF = CHAPTER_ATMOSPHERES.reduce(function (map, item) {
  map[item.value] = item.label;
  return map;
}, {});
const { isRecord, isRecordList } = require('../../../utils/response-shape.js');
const advancedGameConfig = require('../utils/publish/advanced-game-config.js');
const topicRouteGraph = require('../utils/publish/topic-route-graph.js');
const attributeBinding = require('../utils/publish/attribute-binding.js');
const storyInitialState = require('../utils/publish/story-initial-state.js');
const customInitialValues = attributes => (attributes || []).map((row, index) => Object.assign({ index }, row))
  .filter(row => /^counter\./.test(row.key || ''))
  .map(row => Object.assign(row, { invalidInitial: row.initial === '' || row.initial == null || !Number.isInteger(Number(row.initial)) || Number(row.initial) < Number(row.min) || Number(row.initial) > Number(row.max) }));
const templateBinding = require('../utils/publish/template-binding.js');
const publishIssueTarget = require('../utils/publish/publish-issue-target.js');
const storyEnding = require('../utils/publish/story-ending');
const routeMapView = require('../utils/publish/route-map-view.js');
const { drawPlayStateMarker } = require('../../../utils/play-marker-draw.js');
const { lightMapStyle } = require('../../../utils/map-style.js');
// 第九轮 m1:编辑器地图保持浅色。同一个 subkey,浅色样式序号(见 utils/map-style.js)
const EDITOR_MAP_STYLE = lightMapStyle();
const publisherIdentity = require('../../../utils/publisher-identity.js');
const { sendUiStateRequest } = require('../../../utils/ui-state-request.js');

// 时/分选项与 HH:mm 格式化的单一真源(补零口径全仓一致)
const timeOptions = require('../../../utils/time-picker-options.js');

// CU-C-160:发布前检查里每条缺项的「去填写」要落到字段真正所在的那一屏。
// 票务与档期(editorPage 2)与主题详情弹窗是两块各自渲染的容器,同一个锚点只在
// 所属那一屏里存在 —— 所以定位要先切屏/开层、再滚锚点,顺序反了就是一次空滚。
const ISSUE_PAGE2_ANCHORS = ['fieldDates', 'fieldRecruitDeadline', 'ticketSection'];
const ISSUE_SHEET_ANCHORS = ['fieldDescription', 'fieldVisual', 'fieldCategory', 'fieldCompletionRule'];
// 主题详情弹窗里的必填项(pro-editor-policy blockingIssues 的 key);入口卡「还有 N 项未填」只数这些
const TOPIC_DETAIL_ISSUE_KEYS = ['subtitle', 'description', 'imgUrl', 'categoryIds'];

// CU-C-87:章节标题 = 位置序号 + 用户填的名字;名字自带编号(「第1章 隔离书店站」)时
// 不再叠一层,否则编辑页与发布确认页都会出现「第1章 第1章 隔离书店站」。
// ⚠️ utils/wxs/chapter-title.wxs 是这份的第二份实现(章节卡在 wxml 里渲染,WXS 不能
// require 普通 JS 模块)。两份不许漂移,tests/unit/chapter-title-dedupe-contract.test.js 钉住。
const CHAPTER_ORDINAL = /^第.{1,3}章/;
function chapterCardTitle(index, name) {
  const raw = name === null || name === undefined ? '' : String(name);
  const seq = '第' + (index + 1) + '章';
  if (CHAPTER_ORDINAL.test(raw)) return raw;
  return raw ? seq + ' ' + raw : seq;
}
// P-9 剧情预览:「11月1日」这种短日期;解析不了就原样不出(不写 NaN)
function previewDay(value) {
  const m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(value || ''));
  return m ? Number(m[2]) + '月' + Number(m[3]) + '日' : '';
}
// P-9:挡住发布的一条问题在哪儿 —— 票务 / 第 N 章 / 主题设置。只做「去哪儿改」的提示,定位仍走 locatePublishIssue。
function previewIssueWhere(field) {
  const f = String(field || '');
  if (/^ticket|^tickets|^sale|^identity/.test(f)) return { where: '票务', chapter: -1, ticket: true };
  const idx = /^chapter[A-Za-z]*[:.\[](\d+)/.exec(f);
  if (idx) return { where: '第 ' + (Number(idx[1]) + 1) + ' 章', chapter: Number(idx[1]), ticket: false };
  if (/^chapter|^templat|^node|^runtime|^themeState/.test(f)) return { where: '剧情', chapter: -1, ticket: false };
  return { where: f ? '主题设置' : '', chapter: -1, ticket: false };
}
function ticketCoordinate(ticket, formField, storedField) {
  const current = ticket[formField];
  if (current !== null && current !== undefined && current !== '') return current;
  const stored = ticket[storedField];
  return stored === null || stored === undefined ? '' : stored;
}
function isEditingTopicPayload(detail) {
  if (!isRecord(detail) || !isRecord(detail.topic)) return false;
  if (detail.chapters != null && !isRecordList(detail.chapters)) return false;
  if (detail.tickets != null && !isRecordList(detail.tickets)) return false;
  if (detail.collaboratorIds != null && (!Array.isArray(detail.collaboratorIds)
      || !detail.collaboratorIds.every(function (id) {
        if (typeof id === 'number') return Number.isSafeInteger(id) && id > 0;
        return typeof id === 'string' && /^\d+$/.test(id)
          && Number.isSafeInteger(Number(id)) && Number(id) > 0;
      }))) return false;
  return (detail.chapters || []).every(function (chapter) {
    return chapter.cmsTopicNodeList == null || isRecordList(chapter.cmsTopicNodeList);
  });
}

// —— 路线地图(Strava 化)——
// 章节分段色(<map> 颜色只能在 JS 设)
// 路线色板 / 图钉 / 状态色只在 utils/publish/route-map-view.js 一处(L03-129)
// 节点照片裁剪比例:消费面是 topic 详情节点缩略图(common.wxss .item-pic image 234×160rpx ≈ 1.46),
// 微信 cropScale 里最贴近的横图档就是 4:3。两个上传入口(内联行 / 抽屉)必须同比例,
// 否则同一批节点图在详情页里高矮不一。
const NODE_PHOTO_RATIO = '4:3';
// BL-23:首屏占位与 route-map-view 同一份兜底坐标(last-location 固定坐标);有节点/上次定位后由 buildRouteMapView 覆盖
const MAP_DEFAULT_CENTER = routeMapView.MAP_DEFAULT_CENTER;
const UNDO_CAP = 20; // 撤销栈上限
const IMG_ARR_MAX = 9; // 横版封面张数上限(与门店相册一致)
// AI 频控超限文案前缀:后端运行时拼上限数字(`今日AI次数已用完(20/天)，明天再来吧`),只能前缀匹配
const AI_QUOTA_HINT = '今日AI次数已用完';
// AI 预检的输入(_buildPrecheckReq)里根本没有这些字段 ⇒ 模型的判断是凭空猜测,不能拿来阻断发布
const AI_BLIND_ISSUE_TYPES = ['missing_cover'];
// 只当提醒、模型标成 error 也不挡发布:营业/开放时间、人流(2026-11-01 走查里它把公共空间路线判成 error,官方模板都发不出去)
const AI_ADVISORY_ISSUE_TYPES = ['timeline_conflict'];
/* 结果面板终态的停留时长(cy-result-sheet 的 duration 默认也是 2000)。
   保存成功后要跳走,面板时长与跳转延时必须是同一个数 —— 分开写会漂成
   「面板还在播就被顶掉」或者「收完了还空等一截」。 */
const RESULT_SHEET_MS = 2000;
// 云端草稿自动保存:每次编辑先落本机,停手 2 秒后合并成一次云端保存(连续输入不逐键发请求)。
const CLOUD_AUTOSAVE_MS = 2000;
// 标题旁状态胶囊:本机、上云中、云端已确认、失败、结果待确认必须分开说,不能把本机写入说成已保存。
const SAVE_STATE_LABELS = { local: '已存本机', localFailed: '本机未存', saving: '保存中', saved: '已存云端', failed: '云端未存', unknown: '待确认' };

const runtimeEditor = require('./theme-runtime.js');
const routeNames = require('./theme-route-names.js'); // 文档二 L3
const structure = require('./theme-runtime-structure.js'); // structure
const survivalEditor = require('./theme-runtime-survival.js'); /* survival */
const lookEditor = require('./theme-look-editor.js'); /* 主题画面风格 */
const zeroHpEditor = require('./theme-runtime-zero-hp.js'); // R5 HP 归零面板(L03-194:方法与 data 只在这里展开一次)
const feVisitConfig = require('./theme-fe-visit.js'); // FE-STORY 7.10 地点到访方式
const ownership = require('./theme-ownership.js');
const d20Page = require('./theme-d20-page.js');
const keysItems = require('./theme-keys-items.js');
const linesTable = require('./theme-lines-table.js'); // L13 台词表
const diceRun = require('./theme-dice-run.js'); // 掷骰一局
const initialCarry = require('./theme-initial-carry.js'); // 文档二 L1;L2 线索与物品 · 物品一组;初始状态 · 开局带着
const themeMedia = require('./theme-media.js');
const imageUrl = require('../../../utils/image-url.js'); // L03-099:编辑器缩略图按槽位出图(img.wxs fit)
const { isCarol } = require('../../../utils/xmas-gate.js');
const themeCast = require('./theme-cast.js');
const themeCorridor = require('./theme-corridor.js');   // r17-L10 沿途语音
const storyCast = require('../utils/publish/story-cast.js'); // 角色(cast-contract-1119)
Page({
  ...themeMedia.methods, ...themeCast.methods, ...themeCorridor.methods,
  ...runtimeEditor.methods, ...routeNames.methods,
  ...structure.methods, // structure
  ...survivalEditor.methods, // survival
  ...zeroHpEditor.methods, /* R5 HP 归零 */ ...lookEditor.methods, /* 画面风格 */
  ...ownership.methods, ...feVisitConfig.methods, ...d20Page.methods, ...keysItems.methods, ...linesTable.methods, ...initialCarry.methods, ...diceRun.methods,
  _routeGraph: topicRouteGraph.emptyGraph(),
  _routeMappingSourceNodeId: '',
  _routeMappingReturnToNodeEditor: false,

  _nodeBindingSlots: [],
  _nodeBindingDraft: null,
  data: {
    creatorLoginRequired: false,
    ...runtimeEditor.data, ...routeNames.data, ...zeroHpEditor.data, /* R5 HP 归零 */ ...themeMedia.data, /* 章节视频/音频 */
    ...structure.data, // structure
    ...survivalEditor.data, /* survival */ ...lookEditor.data, /* 画面风格 */
    ...ownership.data, ...feVisitConfig.data, ...d20Page.data, ...keysItems.data, ...initialCarry.data, ...diceRun.data,
    ...themeCast.data, ...themeCorridor.data,
    // 氛围块的选择器:cy-dropdown 吃 {value,label} 数组(全仓禁原生 picker),块上回显要 key→中文的映射。
    storyWhenOptions: [], storyWhenLabelOf: {},
    voiceNames: ['规矩', '窗外', '心', '精密', '咔哒'],
    oddLevels: ['0 · 正常', '1 · 字偶尔闪', '2 · 褪色错位', '3 · 等宽字、声音改名'],
    // 思维阁的念头清单编辑态;count 给入口卡的副标题用。
    thoughtsEditor: { show: false, list: [], count: 0, error: '' },
    // 念头块的下拉选项(插入时按当前 journeyRules 取一次)
    thoughtOptions: [],
    thoughtNameOf: {},
    moodLabelOf: MOOD_LABEL_OF,
    // [B3b] 编辑既有主题:三个入口(项目列表草稿/未通过卡、模板「使用此模板」)都带 ?id= 跳进来。
    // 空 = 新建。非空时 onLoad 拉 /api/topic/edit-detail 回填,保存走 /api/topic/update 而不是 create
    // —— 原来页面压根不读 options.id,于是「编辑」= 在空表单上再建一条,草稿越编越多。
    editingTopicId: '',
    operationScope: '',
    // 后端下发的编辑窗口档位:FULL=全字段可改 / WHITELIST=已过审开卖,只能改文案与图
    editScope: 'FULL',
    fePricing: { show: false },
    fePublishing: false,
    // 正在编辑的是服务端草稿(is_draft=1):底栏给「保存草稿」,发布走「先存后发」publish-draft
    editIsDraft: false,
    draftSaving: false,
    themeSaveState: '',  // SAVE_STATE_LABELS 的键;空 = 不显示(已发布主题、空白新稿)
    themeSaveLabel: '',
    publicTempState: 'loading',
    // 能不能开商家池(只有俱乐部主理人可以)。初值 true = 「还没判出来」,与
    // _syncMerchantPoolEligibility 的「快照不可靠时不压值」同一口径:宁可多显示一个开关,
    // 也不要在判不出资格时把主理人的招商静默关掉。
    merchantPoolEditable: true,
    // 稿 E2(99:6181 / 99:6679):能不能设通关勋章(can_design_medal)。
    // 默认 true —— 拿不到权限快照时不擅自上锁,与上面招商资格同一条取舍。
    medalEditable: true,
    // 回填是否已到位。编辑态下没到位就不许保存 —— FULL 档保存会整体重建章节/票,
    // 拿一份空表单去重建 = 把原主题的路线和票删光
    editLoaded: false,
    editorPage: 1,          // 1 创作 / 2 票务。两页是固定的,不是向导 —— 页内不设门控
    modePickerShow: false,  // 主题模式选择器(城市定向 / 自由探索)
    modePickerMode: 1,      // 选择器里的暂选档;点「确定」才真的切
    viewMode: 'list',       // list | map —— 左下角药丸切换,只在第 1 页有意义
    openingIndex: -1,
    chapterNumbers: [],
    topicDetailShow: false, // 主题详情弹窗
    topicDetailSummary: '', // 入口卡上的摘要:还差几项
    topicDetailMissing: 0,  // P-4:主题详情还有几项必填没填(>0 时摘要标红)
    // P-4(V-25):票务页各分区还有几项必填没填;票务卡与分区标题右侧的红色「* 还有 N 项未填」都读它
    ticketMissing: { dates: 0, tickets: 0, identity: 0, total: 0 },
    chapterStates: [],      // 由 pro-editor-policy 算出的派生态,不进 formData(见 refreshPrimaryActionState)
    chapterActionLabels: [],
    creationAnchor: 'story',
    starterAction: null,
    pendingMaterials: [],
    pendingMaterialStates: {},
    // text 由各删除路径自带:故事流 ✕ 是真删,自由探索的删除是移到待编排区 ——
    // 语义不同,共用一句文案必然有一条在骗人。
    pendingUndo: { show: false, materialLocalId: '', text: '' },
    backGuardOn: false, // L03-018:页面返回守卫是否挂上,由 _overlayStack 派生(_syncBackGuard)
    storyEditor: { show: false, chapterIndex: -1, focusBlockKey: '', focusCursor: -1, selectedBlockKey: '', kb: 0 },
    // 拖拽:key = 被拿起的块;geo = 长按时量好的几何(JSON,挂在列表 data-geo 上给 WXS 读);
    // epoch 每次落下 +1,WXS 的 change:epoch 据此清掉临时 transform。逐帧位移全在渲染层(utils/wxs/story-drag.wxs)。
    storyDrag: { key: '', geo: '', epoch: 0, split: null },
    storyUndo: { show: false, text: '', canUndo: false },
    pageUndo: { show: false, text: '' },
    storyScrollTop: 0,
    // X Articles 式工具栏 / 封面 / 作者行(2026-11-10 r2-create)
    zw: STORY_SENTINEL,
    storySegs: {},
    storyListNo: [],
    storyCover: '',
    // 编辑器原型 v2(l-editor):顶部添加栏;章节开始 / 结束卡的话;图片组各格;分支任务弹窗
    storyAddItems: STORY_ADD_ITEMS,
    storyTools: [STORY_ADD_ITEMS[0], themeCast.STORY_LINE_ITEM, ...STORY_ADD_ITEMS.slice(1)],
    storyMoreItems: STORY_MORE_ITEMS,
    storyScene: '',
    storyArtwork: { main: {}, pv: {} },
    storyAbc: ['A', 'B', 'C'],
    storyCaps: { open: '', end: '', next: '' },
    storyGalleryCells: {},
    storyGalleryLayouts: STORY_GALLERY_LAYOUTS,
    storyBranch: { blockKey: '', content: '', options: [] },
    storyBranchTos: [],
    storyBranchToLabel: {},
    storyPreviewPop: { show: false },
    storySheet: '',
    storyLiveKey: '',
    /* 故事变量选择器(契约 §3.1):列出这个主题里可用的 {键}。keys 在打开时现算 ——
       它跟着各节点玩法模板走,节点玩法改了它就得跟着变,存一份快照迟早对不上。 */
    storyPendingMaterialLocalId: '',
    draftUuid: '',
    baseRevision: '',
    draftMemberId: '',
    publishToCreative: true,
    aiSimple: false,
    // 发布前检查弹层(M4·A):blocking=硬必填(阻断),advisory=软建议(不阻断)
    publishCheck: { show: false, blocking: [], advisory: [], summary: [], passed: [], preview: null },
    storyPop: { show: false, anchor: '' }, // P-9:预览里只有「看剧情」用弹窗
    // L03-111/112/228:章节设置、剧情弹窗、角色、画面风格四层的内容第一次打开才建,此后常驻(保留开合动画)
    mounted: { chapter: false, storyPop: false, cast: false, look: false },
    attributeRegistryHint: '', // L03-238:未保存草稿的普通提示
    imgCtx: null, // L03-099:onLoad 填入 imageUrl.wxsContext();为空时 img.fit 只升 https 不改写
    nodePhotosOpen: false, // 节点抽屉「照片」折叠(L03-217:从路线命名 mixin 挪回节点编辑)
    // RUN-52 发布者实名(P-4 起在票务页最后一个分区)。registered 只有真/假 —— 接口不下发姓名与证件号;
    // 三格齐不齐由 _identityReady() 现算(只在点「完成」时用,不进渲染);字段刻意不放 formData,免得混进主题提交 payload。
    identityRegistered: false,
    identityRequired: true,
    // 旧草稿没记录商家/个人入口、用户还没确认归属:页内横幅 + 发布确认里的「需要先处理」都看它
    identityRealName: '',
    identityIdCard: '',
    identityConsented: false,
    identityError: '',
    identityHint: publisherIdentity.CONSENT_TEXT,
    // 通用设置 Tab 渐进折叠(M4·B,'_' 非前缀但纯前端态,不参与提交):票务/合作者卡可折叠,默认展开
    statusBarHeight: getApp().globalData.statusBarHeight,
    navBarHeight: getApp().globalData.navBarHeight,
    chrome: { actionTop: 28, actionRight: 12, contentTop: 76, sheetTop: 69 },

    // 通用编辑弹框数据
    submitErrorWhy: false,   // 「为什么会这样」展开与否(稿 S15/S16)

    //章节参数
    popChapter: false, //显示添加章节弹框
    // 编辑章节弹窗是不是从故事流底栏「下一步」进来的 —— 决定它叠在故事流上还是单层,
    // 以及「完成」要不要连故事流一起收(用户 2026-09-05 定的两种呈现)
    chapterSettingsFromStory: false,
    popChapterAction: 0, //0添加 1编辑
    popChapterIndex: 0, //章节索引

    //节点参数
    popChapterNodes: false, //显示添加节点弹框
    nodeSheetView: 'detail', //节点抽屉视图 'detail' | 'games'
    popChapterNodesAction: 0, //0添加 1编辑
    editTargetNodeLid: '', //当前编辑目标节点 _localId

    selectedCategoryIds: [], // 选中的分类ID数组
    selectedCategoryNames: [], // 选中的分类名称数组
    categorySheetVisible: false,
    categorySheetIds: '',
    selectedCategoryNamesStr: '', // 选中的分类名称字符串，用于显示
    // 章节承接只认商家档案同口径的受控分类；与主题分类列表分开，避免互相污染选择态。
    merchantCategoryList: [],
    atmosphereOptions: CHAPTER_ATMOSPHERES,


    tempList: [], //我自己的模板
    tempListState: 'loading', // 我的模板读取:loading / ready / error —— 读失败不能看起来像「没有模板」
    publicTempList: [], //公共玩法库(平台精选/热门/最新)。只保留已打开的页,不在打开时把整库读进内存
    publicTempKeyword: '',
    publicTempHasMore: false,
    publicTempMoreState: '', // '' | loading | error。下一页失败留重试,不把已加载的库说成空的
    selectedTempId: null, // 当前选中的模板ID
    selectedTempSource: '', // 'public' = 公共库 id(须先采用成我的草稿);'mine' = 会员模板 id。两库 id 会重号,不能只凭 id 区分
    selectedTempInfo: null, // 选中的模板完整信息

    //章节数据
    chapterForm: emptyChapterForm(),
    // D-66:结局区的红字(沿用 cy-inline-error 的既有样式)。空串 = 没意见。
    chapterEndingError: '',

    //节点数据
    nodesForm: {
      description: '',
      name: '',
      subtitle: '',
      address: '',
      longitude: '',
      latitude: '',
      imgUrl: '',
      nodeTime: 0,
      showTemplate: false,
      templateId: 0,
      templateInfo: {},
      templateName: '',
      businessTime: '',
      sortID: 1,
      // 自由定向(mode2)选填叙事文案:留空后端回退用 description
      hookText: '',
      cardHookLong: '',
      fragmentText: ''
    },
    nodeBindingRows: [], nodeBindingError: '', nodeBindingErrorKey: '',
    nodeSharedSites: [], nodeCopyBusy: false, nodeCopyUncertain: false, nodeCopyError: '',
    initialStateEditor: { show: false, rules: null, error: '' },
    attributeRegistrySnapshot: null,
    attributeRegistryError: '',
    initialStateOptions: storyInitialState.OPTIONS,
    supportMatrix: null, supportMatrixLoading: false, supportMatrixLoadError: '', nodeSupportReason: '',
    publicSupportReasons: {}, mineSupportReasons: {},
    // 表单数据
    // 结局编辑器(2026-09-22 接线)。list 是 story-ending.parse 出来的界面形状,
    // 保存时由同一个 serialize 转回服务端形状 —— 校验口径与 JourneyStoryValidator 一致,不另写一套。
    // 结局章(2026-09-24):章节设置里的「设为结局」—— 什么时候播 + 选哪个伏笔 / 选项 / 站点
    chapterEndingKinds: [{ key: 'fallback', label: '默认（其它结局都不满足时）' }, { key: 'thought', label: '某个伏笔应验了' },
      { key: 'tag', label: '选过某个选项' }, { key: 'node', label: '到过某个节点' }],
    chapterEndingKindIndex: 0, chapterEndingPickIndex: -1,
    endingTagOptions: [],
    // 只列已经有服务端编号的站点:新建的站点只有 _localId,选了条件永远不成立且不报错。
    endingNodeOptions: [],
    formData: {
      audioUrl: '', audioDuration: 0,
      name: '',
      subtitle: '',
      description: '',
      startDate: '',
      endDate: '',
      imgUrl: '',
      // 横版封面:多张,存逗号分隔 CSV(与章节 imgArr、utils/wxs/img.wxs 同约定)。
      // step3 画廊渲染用的展开数组是 imgArrList,两者由 _setImgArr 统一写。
      imgArr: '',
      categoryIds: [],
      chapters: [],
      collaboratorIds: [],
      collaboratorList: [],
      tickets: [],
      openMerchantPool: false, // 是否允许路线进入商家池(默认关=自办;能不能开由 merchantPoolEditable 决定)
      openClubPool: true, // 开放范围·俱乐部承接(P0-4):开=俱乐部可在合作池申请承接。2026-09-15 裁决 12B:默认开,主办可手动关;自由探索无此池(上送归一为 0)
      // 自由定向必须经招商→锁价链路，截止日不能由前端静默兜底。
      recruitDeadline: '',
      clubId: '', // 归属俱乐部ID(经典定向必选,自由定向可选挂靠·2026-07-02拍板;一人多俱乐部时由发布者选定,D3/D12)
      // M2 自玩票(仅经典定向):是否开放 + 价格 + 票数配额
      selfPlay: false,
      selfPlayPrice: '',
      selfPlayQuota: '',
      teamMode: 0,
      teamMaxMembers: 4,
      // P0.5 勋章(两模式;XP 自动分配零配置)
      finishMedalName: '',
      finishMedalImg: '',
      completeRewardCouponId: 0,
      completeRuleJson: '',
      journeyRules: '',
      themeRuntimeConfig: '', look: '', /* 主题画面风格(theme-look.js);空 = 默认星尘 */
      journeyStory: '',
      castConfig: null, // 角色(story-cast.js 界面形状);null = 没开过,老主题原样

      // 主题级路线真源。旧数据/空值保持 LINEAR；BRANCH_GRAPH 才序列化 routeGraphJson。
      routeMode: 'LINEAR',
      routeGraphJson: '',
      configVersion: ''
    },
    teamMemberOptions: [2, 3, 4],

    // formData.imgArr 的展开数组,只服务 step3 画廊渲染(WXML 不能 split)
    imgArrList: [],
    imgArrMax: IMG_ARR_MAX, // 给 WXML 用,别在模板里再写一遍 9
    completionRewardCouponName: '',

    completionRuleMode: 'ALL',
    completionRequiredCount: 1,
    completionRuleError: '',

    // 节点内的轻量「模板结果 → 下一站」编辑态。技术起点/终点由故事流顺序派生，
    // 创作者只处理当前节点的结果对应关系。
    routeMappingShow: false,
    routeMappingSourceLabel: '',
    routeMappingTemplateLabel: '',
    routeMappingRows: [],
    routeMappingTargets: [], // L03-053:地点名单只留这一份
    routeMappingFallbackLabel: '继续故事流',
    routeNodeMappingSummary: {},

    audioPreviewPlaying: false,
    // 故事流音频块预听(与章节旁白共用同一个播放器,见 onPreviewStoryAudio)。
    // storyAudioKey = 正在播/暂停的那一块 key;'' 表示没有块音频在播。
    storyAudioPlaying: false,
    storyAudioKey: '',

    // 归属俱乐部选择(达人多俱乐部:/api/club/my 的 owned[])
    myClubs: [], // 我创建的俱乐部列表 [{id,name}]
    clubIndex: -1, // 当前选中俱乐部在 myClubs 的索引,-1=未选

    // 错误信息
    errors: {},
    editLoading: false,
    editLoadError: '',
    editLoadIsAccess: false,
    submitting: false,
    submitError: '',
    submitErrorRetry: '', // 'draft' = 存草稿失败,页内「重试」再存草稿;其余重试走发布
    submitErrorNeedsEdit: false,
    /* 动作结果面板(cy-result-sheet)。loading 不自愈,终态 2s 自收。
       duration=0 表示不自愈 —— 失败原因要留够读的时间。 */
    resultSheet: { show: false, kind: 'success', title: '', sub: '', why: '', duration: 2000 }, publishDone: false,

    // 统计信息
    // 宾果九宫格(主题级,存进 complete_rule_json)

    // 九格按 S 形依次呈现:第一行左→右,第二行右→左,第三行左→右。
    // rows 是给 wxml 用的视图序,pos 指回真正的格位。
    bingoRows: advancedGameConfig.BINGO_S_ORDER.map((pos, i) => ({
      pos, seq: i + 1, hint: advancedGameConfig.BINGO_DEFAULT_LABELS[pos],
      label: '', couponId: 0, couponName: '', feedbackText: ''
    })),
    bingoError: '',

    scrollIntoView: '',
    // 滚轮的选中条与上下渐隐罩。picker-view 的 indicator-style/mask-style 只吃内联字符串,
    // 读不到 WXSS 变量 —— 这是本页必须留一份颜色字面量的地方,不是漏改(同 route-map-view 的 ROUTE_COLORS)。
    // 2026-08-11:原值是给深色弹窗配的(白 8% 选中条 + #2C2C2E 渐隐),日期面板改浅色后
    // 变成浅底上盖深块,滚轮整个读不出来。换成浅端同构值。
    slopesPickerIndicator: 'height: 80rpx; background: rgba(17,17,17,0.06);',
    // ⚠️ 渐隐必须【中间收到全透明】。原写法两端 .95 → 另一端 .35,两层叠加后连正中间
    // 都压着 ~.58 的罩 —— 连选中那一行都被冲淡(深色版同样有这个毛病,只是深底上看不出来)。
    slopesPickerMask: 'background: linear-gradient(180deg, rgba(255,255,255,0.95), rgba(255,255,255,0) 35%), linear-gradient(0deg, rgba(255,255,255,0.95), rgba(255,255,255,0) 35%);',
    totalStats: { // 总统计信息
      totalDurationDisplay: '0min',
      totalDistance: '0km',
      totalNodes: 0,
      totalTemplates: 0
    },

    // —— 路线地图 Hero(Strava 化)——
    mapMarkers: [],        // 编号 marker(按章节分色)
    mapPolyline: [],       // 路线折线(每章一段)
    mapInclude: [MAP_DEFAULT_CENTER], // include-points 自动适配视野;空数组会让腾讯 SDK fitBounds 崩,兜底中心点
    mapCenter: MAP_DEFAULT_CENTER,
    mapScale: 12,
    // 第九轮 m1:编辑器地图用同一个 key 上的浅色样式(utils/map-style.js;key 未配置时是官方默认底图)
    mapSubkey: EDITOR_MAP_STYLE.subkey,
    mapLayerStyle: EDITOR_MAP_STYLE.layerStyle,
    selectedNodeLid: '',   // 列表↔地图双向高亮选中的节点 _localId
    rowHpx: 0,             // 节点卡片行高(px),movable-view y 用 px,onLoad 由 rpx 折算
    dragNodeLid: '',       // 当前被手柄按住进入拖拽的节点 _localId(门控,非空时其余行 disabled)
    dragNudge: 0,          // 松手后强制 movable-view 复位用的 1px 抖动(见 onNodeDragEnd)

    // 路线日期时间选择器数据
    startTimePicker: {
      show: false
    },
    startDateIndex: [0],
    startTimeIndex: [9, 0],

    endTimePicker: {
      show: false
    },
    endDateIndex: [0],
    endTimeIndex: [18, 0],

    // 时间选择相关
    dateList: [], // 日期列表（今天至30天内）
    hours: timeOptions.HOURS,     // '00'..'23'
    minutes: timeOptions.MINUTES, // '00'..'59'

    // 路线日期显示
    startDateTime: '开始时间',
    endDateTime: '结束时间',

    // 票种编辑器状态
    showTicketEditor: false,
    canSaveTicket: false,
    ticketPriceError: '',
    editingTicket: {
      editIndex: -1,
      name: '',
      price: 0,
      totalStock: 100,
      mode: 1,
      meetingPoint: '',
      meetingPointAddress: '',
      meetingPointLongitude: '',
      meetingPointLatitude: '',
      teamSize: 0,
      startTime: '',
      endTime: '',
      saleStartTime: '',
      saleEndTime: '',
      description: '',
      refundSupported: true,
      syncWithTheme: false
    },

    // 票种时间选择弹窗
    ticketTimePicker: {
      show: false,
      field: '',
      mode: 'date',
      title: '选择时间'
    },
    ticketDateIndex: [0],
    ticketTimeIndex: [9, 0],
  },

  goBack() {
    if (this.data.submitting) return;
    // L03-003:下面整包落盘已含合并中的编辑,取消待写的那一次
    if (this._draftPersistTimer) { clearTimeout(this._draftPersistTimer); this._draftPersistTimer = null; this._draftPersistDirty = false; }
    if (!this._draftAutosaveReady || this._persistDraftEnvelope()) {
      this._exitEditor();
      return;
    }
    modal.show({
      title: '草稿还没有保存',
      content: '本机存储空间可能不足，直接返回会丢失本次修改。',
      confirmText: '仍要返回',
      cancelText: '继续编辑',
      success: (res) => {
        if (res.confirm) this._exitEditor();
      }
    });
  },

  // L16 §6:先自己完整玩一遍 —— 出口直达这条路线的详情页开局
  _clearRequired(id) {
    modal.show({ content: '请先自己完整玩一遍这条路线再发布', confirmText: '去玩一遍', success: r => { if (r.confirm && id) wx.navigateTo({ url: '/pages/topic/index/index?id=' + id }); } });
  },

  // 唯一离场口:根栈直链进入时 navigateBack 会 fail,落回模板库而不是卡死。
  _exitEditor() {
    wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/template/index' }) });
  },

  _draftIdentity() {
    if (this.data.editingTopicId) return { topicId: this.data.editingTopicId };
    if (this.data.draftUuid) return { draftUuid: this.data.draftUuid };
    return null;
  },

  _draftContentRevision() {
    return JSON.stringify([this.data.formData, this.data.pendingMaterials]
      .concat(DRAFT_META_KEYS.map((key) => this.data[key]), [this._routeRuleDrafts || {}]));
  },

  _showUnstoredPublishedChanges(rejected) {
    this._draftAutosaveReady = true;
    this._resultSheetNext = '';
    const reason = '本次提交的结果已确认，但当前修改未能保存到本机。请勿退出，腾出存储空间后继续编辑以重试保存。';
    this.setData({ submitting: false, draftSaving: false, editIsDraft: false, submitError: reason, submitErrorNeedsEdit: publishIssueTarget.isContentRejection(reason),
      themeSaveState: 'localFailed', themeSaveLabel: SAVE_STATE_LABELS.localFailed,
      resultSheet: { show: true, kind: 'fail', title: rejected ? '审核未通过，修改尚未保存' : '后续修改尚未保存',
        sub: '请勿离开本页', meta: '当前修改尚未保存',
        why: reason, duration: RESULT_SHEET_MS } });
  },

  _installDraftAutosave() {
    if (this._draftSetDataInstalled) return;
    this._draftSetDataInstalled = true;
    const nativeSetData = this.setData;
    this.setData = (patch, callback) => {
      // 是否算一次草稿编辑按「发起 setData 的那一刻」判定:真机回调是异步的,回填/换上回读版本时
      // (_draftAutosaveReady=false)发起的 patch,回调可能在 ready 复位后才执行,不能再回写恢复稿、把草稿标脏。
      const draftEdit = this._draftAutosaveReady && !this._draftHydrationDepth && this._isDraftPatch(patch);
      // data 同步变更，视图回调可能晚于 onHide / onUnload。
      if (draftEdit && !this.data.storyCarol && (this.data.storyEditor?.show || this.data.popChapter)) this._draftPersistDirty = true;
      nativeSetData.call(this, patch, () => {
        const finish = () => {
          if (draftEdit && this._draftAutosaveReady) {
            this._throttleDraftPersist(); // L03-003/005/026:连续输入合并成一次整包落盘
          } else if (this._cloudAutosaveQueued && !this._cloudAutosaveTimer && !this._cloudDraftEditorOpen()) {
            // 弹窗关闭、在途保存结束后接力排队;排队条件不满足时 _queueCloudDraftAutosave 自己会放弃
            this._queueCloudDraftAutosave();
          }
          if (!this._syncingBackGuard) { this._syncingBackGuard = true; try { this._syncBackGuard(); } finally { this._syncingBackGuard = false; } }
          if (callback) callback();
        };
        finish();
      });
    };
  },

  // L03-003/005/026:本机草稿落盘节流 —— 一串编辑里第一下立即落盘(崩溃也不丢),之后 DRAFT_PERSIST_MS
  // 内的编辑合并成窗口结束时的一次;onHide/onUnload/goBack、保存与发布前、清稿前都会先冲刷或取消。
  _throttleDraftPersist() {
    if (this._draftPersistTimer) { this._draftPersistDirty = true; return; }
    this._onDraftEdited(this._persistDraftEnvelope());
    this._draftPersistDirty = false;
    this._draftPersistTimer = setTimeout(() => {
      this._draftPersistTimer = null;
      if (!this._draftPersistDirty) return;
      if (this._draftAutosaveReady && !this._unloaded) this._throttleDraftPersist();
      else this._draftPersistDirty = false;
    }, DRAFT_PERSIST_MS);
  },
  _cancelDraftPersist() {
    if (this._draftPersistTimer) clearTimeout(this._draftPersistTimer);
    this._draftPersistTimer = null;
    this._draftPersistDirty = false;
  },
  // 有合并中的编辑就立即落盘;返回本机是否已写进(没有待写的编辑也算已写)。
  // beforeSave:保存/发布马上要用当前内容上云,只补写本机信封,不再排一次云端自动保存
  _flushDraftPersist(beforeSave) {
    if (!beforeSave && this._draftAutosaveReady && !this.data.storyCarol && this.data.popChapter && this._chapterInitial) {
      const draft = this._chapterSheetDraft();
      const initial = JSON.parse(this._chapterInitial);
      if (draft.key === initial.key) {
        // 只恢复实际改过的字段，避免在下次打开齿轮时盖掉刚在正文里改的新章名。
        for (const field of Object.keys(draft.form)) {
          if (JSON.stringify(draft.form[field]) === JSON.stringify(initial.form[field])) delete draft.form[field];
        }
        for (const field of ['voice', 'lines', 'lost', 'rules', 'ration', 'costs', 'options']) {
          if (JSON.stringify(draft[field]) === JSON.stringify(initial[field])) delete draft[field];
        }
        const changed = Object.keys(draft.form).length || Object.keys(draft).length > 2;
        if (changed || this._chapterResume?.key === draft.key) {
          this._chapterResume = changed ? draft : null;
          this._draftPersistDirty = true;
        }
      }
    }
    const dirty = this._draftPersistDirty;
    this._cancelDraftPersist();
    if (!dirty || !this._draftAutosaveReady || this._unloaded) return true;
    const stored = this._persistDraftEnvelope();
    if (!beforeSave) this._onDraftEdited(stored);
    return stored;
  },

  _setSaveState(state) {
    if (this._unloaded || state === this.data.themeSaveState) return; // L03-127
    this.setData({ themeSaveState: state, themeSaveLabel: SAVE_STATE_LABELS[state] || '' });
  },

  // 每次草稿内容变化:本机已写入后才排云端保存;本机没写进去要如实标出来
  _onDraftEdited(stored) {
    if (this._unloaded) return;
    // 回读换版本、模板详情补全等不改变云端内容的回写,不把「已存云端」打回去
    if (this.data.themeSaveState === 'saved' && this._cloudSavedKey && this._cloudDraftKey() === this._cloudSavedKey) return;
    this._cloudAutosaveQueued = true;
    this._setSaveState(stored ? 'local' : 'localFailed');
    this._queueCloudDraftAutosave();
  },

  // 换上本机恢复稿后:与云端已确认的内容相同就标已存云端;不同才按一次编辑排队
  // (与其它编辑一样,定时器由 setData 包装在回调里接力,加载/重试读取本身不直接调用保存)
  _markRestoredDraft(stored) {
    if (this._unloaded) return;
    if (this._cloudSavedKey && this._cloudDraftKey() === this._cloudSavedKey) { this._setSaveState('saved'); return; }
    this._cloudAutosaveQueued = true;
    this._setSaveState(stored ? 'local' : 'localFailed');
  },

  // 云端要保存的那份内容(与「保存草稿」同一个 payload builder);组装不出来返回 ''
  _cloudDraftKey() {
    try {
      const payload = this._buildSubmitPayload({ draft: true, quiet: true });
      return payload ? JSON.stringify(payload) : '';
    } catch (error) { return ''; }
  },

  _cancelCloudDraftAutosave() {
    if (this._cloudAutosaveTimer) clearTimeout(this._cloudAutosaveTimer);
    this._cloudAutosaveTimer = null;
  },

  // 编辑弹窗里的内容还没提交;此时保存并换上回读版本会打断弹窗,等关掉再存
  _cloudDraftEditorOpen() {
    const d = this.data;
    return this._overlayStack().length > 0 || !!(d.showTicketEditor || d.categorySheetVisible);
  },

  // 自动保存只替当前账号、当前入口、仍是草稿(或尚未建题)且已命名的稿子工作;
  // 发布结果待确认、本机存储不可用、旧稿归属未确认、确定失败后都停下,等用户明确操作。
  _cloudAutosaveBlocked() {
    const owner = memberId(app);
    return !this._cloudAutosaveEnabled || this._hidden || this._unloaded || !this._draftAutosaveReady
      || this._draftStorageUnavailable || this._draftScopeUnconfirmed || this._cloudAutosavePaused
      || Object.keys(this._routeRuleDrafts || {}).length > 0
      || !!this._publishAttempt || !!this._serverDraftAttempt || this.data.creatorLoginRequired || !owner
      || String(this.data.draftMemberId || owner) !== owner
      || !!(this.data.editingTopicId && (!this.data.editLoaded || !this.data.editIsDraft))
      || !String((this.data.formData || {}).name || '').trim();
  },

  _queueCloudDraftAutosave() {
    this._cancelCloudDraftAutosave();
    if (!this._cloudAutosaveQueued || this._cloudAutosaveBlocked()) return;
    const owner = memberId(app);
    const scope = this.data.operationScope;
    // 连续输入合并为一次保存，避免每次按键重建章节、换号或触发接口限流。
    this._cloudAutosaveTimer = setTimeout(() => {
      this._cloudAutosaveTimer = null;
      if (owner !== memberId(app) || scope !== this.data.operationScope) {
        this._cloudAutosaveQueued = false;
        return;
      }
      // 在途保存/发布或弹窗未关:保留排队,结束或关闭时由 setData 接力
      if (this._serverDraftBusy() || this.data.submitting || this._cloudDraftEditorOpen()) return;
      this.saveServerDraft({ automatic: true });
    }, CLOUD_AUTOSAVE_MS);
  },

  _isDraftPatch(patch) {
    return Object.keys(patch || {}).some((key) => {
      return key === 'formData' || key.indexOf('formData.') === 0
        || key === 'pendingMaterials'
        || DRAFT_META_KEYS.includes(key);
    });
  },

  _persistDraftEnvelope() {
    const identity = this._draftIdentity();
    const owner = this.data.draftMemberId || app.getUserID();
    if (this._draftStorageUnavailable || this._draftScopeUnconfirmed || !identity || !owner || this._unloaded
        || String(owner) !== memberId(app)) return false;
    try {
      proEditorDraft.saveDraft(wx, {
        memberId: owner,
        operationScope: this.data.operationScope,
        topicId: identity.topicId,
        draftUuid: identity.draftUuid,
        baseRevision: this.data.baseRevision,
        publishAttempt: this._publishAttempt,
        serverDraftAttempt: this._serverDraftAttempt,
        formData: this.data.formData,
        pendingMaterials: this.data.pendingMaterials,
        editorMeta: DRAFT_META_KEYS.reduce((meta, key) => {
          meta[key] = this.data[key];
          return meta;
        }, { routeRuleDrafts: this._routeRuleDrafts || {},
          ...(this._chapterResume ? { chapterResume: this._chapterResume } : {}),
          selectedCategoryIds: this.data.selectedCategoryIds || [], selectedCategoryNames: this.data.selectedCategoryNames || [] }),
      });
      this._draftSaveWarned = false;
      return true;
    } catch (error) {
      if (!this._draftSaveWarned) {
        this._draftSaveWarned = true;
        cyToast('本地草稿保存失败，请检查存储空间');
      }
      return false;
    }
  },

  // 只包内部回填发起 patch 的同步片段，不跨原生回调等待，真实用户编辑仍按原路径计脏。
  _withDraftHydration(apply) {
    this._draftHydrationDepth = (this._draftHydrationDepth || 0) + 1;
    try { return apply(); }
    finally { this._draftHydrationDepth -= 1; }
  },

  _applyDraftEnvelope(envelope) {
    if (!envelope) return;
    this._invalidateCoverUpload('imgUrl');
    this._invalidateCoverUpload('imgArr');
    this._publishAttempt = envelope.publishAttempt || null;
    this._serverDraftAttempt = envelope.serverDraftAttempt || null;
    this._localDraftRestored = true;
    const formData = this._withEndingChapters(envelope.formData || Object.assign({}, this.data.formData, {
      chapters: envelope.chapters || [],
    }));
    const pendingMaterials = envelope.pendingMaterials || [];
    const meta = envelope.editorMeta || {};
    this._chapterResume = meta.chapterResume || null;
    this._routeRuleDrafts = Object.assign(Object.create(null), meta.routeRuleDrafts || {});
    this._routeGraph = topicRouteGraph.normalizeTopicRoute(formData).graph;
    const patch = Object.assign({
      formData,
      imgArrList: this._parseImgArr(formData.imgArr),
      pendingMaterials,
    }, thoughtPatchOf(formData.journeyRules));
    DRAFT_META_KEYS.forEach((key) => { if (DRAFT_META_FIELDS[key](meta[key])) patch[key] = meta[key]; });
    if (patch.selectedCategoryNames) patch.selectedCategoryNamesStr = patch.selectedCategoryNames.join('、');
    cyToast(pendingMaterials.length
        ? ('已恢复上次未编排完的 ' + pendingMaterials.length + ' 个素材')
        : '已恢复上次本地草稿');
    const restored = Object.assign({}, this.data, patch);
    this._withDraftHydration(() => this.setData({
      formData: restored.formData,
      imgArrList: restored.imgArrList,
      pendingMaterials: restored.pendingMaterials,
      thoughtOptions: restored.thoughtOptions,
      thoughtNameOf: restored.thoughtNameOf,
      selectedCategoryIds: restored.selectedCategoryIds,
      selectedCategoryNames: restored.selectedCategoryNames,
      selectedCategoryNamesStr: restored.selectedCategoryNamesStr,
      startDateTime: restored.startDateTime,
      endDateTime: restored.endDateTime,
      completionRuleMode: restored.completionRuleMode,
      completionRequiredCount: restored.completionRequiredCount,
      bingoRows: restored.bingoRows,
      publishToCreative: restored.publishToCreative,
      aiSimple: restored.aiSimple,
    }, () => this._withDraftHydration(() => {
      this._ensureLocalIds();
      this._materializeCityStoryChapters(true);
      this.updateAllStatistics();
    })));
  },

  _newDraftUuid(options, owner) {
    const explicit = options && options.draftUuid ? String(options.draftUuid) : '';
    if (explicit) return explicit;
    const forceNew = options && String(options.newDraft) === '1';
    const hasIncomingAiDraft = !!readAiDraft();
    if (!forceNew && !hasIncomingAiDraft && owner) {
      const active = proEditorDraft.readActiveNewDraft(wx, owner, this.data.operationScope);
      if (active) return active;
    }
    return proEditorDraft.createDraftUuid();
  },

  _bootstrapNewLocalDraft(options) {
    const owner = app.getUserID() || '';
    let draftUuid;
    try {
      draftUuid = this._newDraftUuid(options || {}, owner);
    } catch (error) {
      this._markDraftStorageUnavailable();
      return false;
    }
    this.setData({ draftUuid, draftMemberId: owner });
    if (!owner) return false;
    const restored = proEditorDraft.loadDraft(wx, { draftUuid }, { memberId: owner, operationScope: this.data.operationScope });
    if (restored.status === 'storage_unavailable') {
      this._markDraftStorageUnavailable();
      return false;
    }
    if (restored.status === 'member_mismatch' || restored.status === 'scope_mismatch') {
      draftUuid = proEditorDraft.createDraftUuid();
      this.setData({ draftUuid });
      cyToast('草稿属于其他账号，已新建草稿');
      return false;
    }
    if (restored.status !== 'ready') return false;
    const restoredForm = restored.envelope.formData || {};
    const modeMismatch = !options.draftUuid && options.mode != null
      && Number(restoredForm.productType) !== (Number(options.mode) === 2 ? 2 : 1);
    const clubMismatch = options.clubId != null && String(options.clubId)
      && String(restoredForm.clubId || '') !== String(options.clubId);
    if (modeMismatch || clubMismatch) {
      draftUuid = proEditorDraft.createDraftUuid();
      this.setData({ draftUuid });
      return false;
    }
    this._applyDraftEnvelope(restored.envelope);
    if (restored.scopeUnknown) this._persistDraftEnvelope(); // P-44:旧草稿静默归到当前入口,立即补记入口
    return true;
  },

  _finishEditingDraftBootstrap(detail) {
    const topic = (detail && detail.topic) || {};
    const owner = app.getUserID() || topic.memberId || '';
    const baseRevision = topic.updateTime || topic.createTime || '';
    const requestToken = this._editLoadToken;
    const isCurrent = () => !this._unloaded
      && String(owner) === memberId(app)
      && requestToken === this._editLoadToken;
    this.setData({ baseRevision, draftMemberId: owner });
    // 「保存草稿」回读:本机内容刚被服务端接收并回读确认(server-draft.readbackIssue),
    // 这时才清本机恢复稿(新建时的 draftUuid 那份 + 主题号那份),不再拿它跟服务端版本比冲突。
    const adopted = this._adoptServerDraft;
    if (adopted) {
      this._adoptServerDraft = null;
      [adopted.previous, { topicId: this.data.editingTopicId }].forEach((identity) => {
        if (!identity) return;
        this._cancelDraftPersist(); try { proEditorDraft.removeDraft(wx, identity, { memberId: adopted.memberId || owner, operationScope: this.data.operationScope }); } catch (error) {}
      });
      this._draftAutosaveReady = true;
      return;
    }
    if (!owner) {
      this._draftAutosaveReady = true;
      return;
    }
    const result = proEditorDraft.loadDraft(wx, { topicId: this.data.editingTopicId }, {
      memberId: owner,
      operationScope: this.data.operationScope,
      currentBaseRevision: baseRevision,
    });
    if (result.status === 'storage_unavailable') {
      this._markDraftStorageUnavailable();
      return;
    }
    if (result.envelope && result.envelope.publishAttempt) {
      this._publishAttempt = result.envelope.publishAttempt;
    }
    if (result.envelope && result.envelope.serverDraftAttempt) {
      this._serverDraftAttempt = result.envelope.serverDraftAttempt;
    }
    const finish = () => { if (isCurrent()) this._draftAutosaveReady = true; };
    // Equal (including second-resolution) revisions do not settle a lost write response.
    // Only an explicit adoption of this known topic's saved version can clear UNKNOWN.
    const unknownExistingWrite = result.envelope && result.envelope.publishAttempt
      && result.envelope.publishAttempt.status === 'UNKNOWN'
      && !!this.data.editingTopicId
      && String(result.envelope.publishAttempt.topicId || '') === String(this.data.editingTopicId);
    // 服务端草稿的未知发布/保存有原号回读核对，不能借冲突选择删除；普通更新没有回读核对，
    // 仍由下方弹窗让作者明确采用已保存版本后解锁。
    const serverDraftUnknown = unknownExistingWrite && result.envelope.publishAttempt.kind === 'SERVER_DRAFT';
    if (serverDraftUnknown || this._serverDraftAttempt) {
      // 使用旧云端版本不是原写入已失败的证据，不能借冲突选择删除未知请求。
      this._applyDraftEnvelope(result.envelope);
      finish();
      this._setSaveState('unknown');
      return;
    }
    // 换上本机恢复稿之前记下云端版本的内容,用来判断恢复稿是否真的需要再上云
    this._cloudLoadedKey = this._cloudDraftKey();
    if (result.status === 'ready' && !unknownExistingWrite) {
      this._applyDraftEnvelope(result.envelope);
      if (result.scopeUnknown) this._persistDraftEnvelope(); // P-44:旧草稿静默归到当前入口,立即补记入口
      finish();
      return;
    }
    if (result.status === 'revision_conflict' || unknownExistingWrite) {
      modal.show({
        title: unknownExistingWrite ? '上次发布结果待确认' : '另一端草稿已更新',
        content: unknownExistingWrite
          ? '是否保留本机草稿，或使用当前已保存版本？'
          : '其他设备上的草稿已更新，是否用本机草稿覆盖？',
        confirmText: '使用本地草稿',
        cancelText: '使用已保存版本',
        success: (res) => {
          if (!isCurrent()) return;
          if (res.confirm) this._applyDraftEnvelope(result.envelope);
          else {
            this._cancelDraftPersist(); proEditorDraft.removeDraft(wx, { topicId: this.data.editingTopicId }, { memberId: owner, operationScope: this.data.operationScope });
            this._publishAttempt = null;
            if (this._publishWorkflow) this._publishWorkflow.destroy();
            this._publishWorkflow = null;
            this._persistDraftEnvelope();
          }
          finish();
          if (res.confirm && isCurrent()) this._markRestoredDraft(true); // 用本机稿覆盖:按一次编辑排自动保存
        },
      });
      return;
    }
    finish();
  },

  // 2026-10-27 P-44(业主):没有记录入口的旧草稿默认归到当前入口、静默恢复 ——
  // 「确认旧草稿的发布入口」弹窗、「旧草稿还没恢复」横幅和发布确认里的归属阻断项都已删除。
  // 恢复后立刻按当前入口重存一次(_persistDraftEnvelope 写 operationScope),下次进来就是已知入口。

  _markDraftStorageUnavailable() {
    this._draftStorageUnavailable = true;
    this._draftAutosaveReady = true; // Keep the existing unsaved-exit warning active.
    this.setData({ submitting: false, submitError: '本机草稿读取失败，请重新进入' });
  },

  _clearDraftEnvelope() {
    this._cancelDraftPersist(); // 清稿后不让合并中的编辑把草稿写回来
    if (this._draftStorageUnavailable) return false;
    const identity = this._draftIdentity();
    const owner = this.data.draftMemberId || app.getUserID();
    if (!identity) return true;
    try {
      proEditorDraft.removeDraft(wx, identity, { memberId: owner, operationScope: this.data.operationScope });
      return true;
    } catch (error) { return false; }
  },

  clearLocalDraft() {
    if (this._publishAttempt || this._serverDraftAttempt || this.data.submitting || this.data.draftSaving) {
      // 只提示不改 submitError:那块「这次还没有保存 · 重试」是发布失败的出口,点重试会重新发布,不是这里要的动作
      cyToast('上次发布未确认，不能清空草稿');
      return;
    }
    if (this._draftStorageUnavailable) { this._markDraftStorageUnavailable(); return; }
    const owner = memberId(app);
    if (this._unloaded) return;
    if (!owner || String(this.data.draftMemberId || '') !== owner) {
      cyToast('请重新进入当前账号的草稿');
      return;
    }
    const topicId = this.data.editingTopicId;
    const draftUuid = this.data.draftUuid;
    modal.show({
      title: '清空本地草稿？',
      content: '当前未发布的章节和待编排素材都会从本机删除。',
      confirmText: '清空',
      success: (res) => {
        if (!res.confirm || this._unloaded || this._draftStorageUnavailable
            || this._publishAttempt || this._serverDraftAttempt || this.data.submitting || this.data.draftSaving
            || owner !== memberId(app)
            || owner !== String(this.data.draftMemberId || '')
            || topicId !== this.data.editingTopicId || draftUuid !== this.data.draftUuid) return;
        this._draftAutosaveReady = false;
        if (!this._clearDraftEnvelope()) {
          this._draftAutosaveReady = true;
          cyToast('本地草稿清空失败，请稍后重试');
          return;
        }
        const mode = Number(this.data.formData.productType) === 2 ? 2 : 1;
        const club = this.data.formData.clubId ? ('&clubId=' + encodeURIComponent(this.data.formData.clubId)) : '';
        const scope = this.data.operationScope === 'MERCHANT' ? '&scope=MERCHANT' : '';
        wx.redirectTo({ url: '/pages/publish/fabu/index?newDraft=1&mode=' + mode + club + scope });
      },
    });
  },


  onTapAddChapter() {
    this._createChapterDirect();
  },

  // 2026-08-20 用户拍板:添加章节不再走黑色弹窗,直接以默认名「第N章」落一章;
  // 改名/剧情/删除仍走章节卡上的「编辑章节」。复用 confirmChapter 的追加事务
  // (含 undo、城市定向自动进全屏故事流)。可选 assignPendingLocalId:同时把该
  // 待编排素材归入新章(createChapterForPending 用)。
  openTopicOpening() {
    const index = (this.data.formData.chapters || []).findIndex(chapter => chapter.opening === true);
    if (index >= 0) this.openStoryEditor({ currentTarget: { dataset: { index } } });
    else this._createChapterDirect('', true);
  },

  _createChapterDirect(assignPendingLocalId, opening = false) {
    const nextChapterNumber = (this.data.formData.chapters || []).filter(chapter => !chapter.opening).length + 1;
    this._assignPendingLocalId = assignPendingLocalId || '';
    this.setData({
      popChapterAction: 0,
      chapterForm: emptyChapterForm(opening ? '序章' : `第${nextChapterNumber}章`, opening)
    });
    this.confirmChapter();
  },

  _materializeCityStoryChapters(localDraft) {
    const city = Number(this.data.formData && this.data.formData.productType) === 1;
    // 旧本机草稿可能只移动了 nodes。云端回读仍按已保存的块流解析。
    const restoreOrder = localDraft && !city && this.data.editScope === 'FULL' && diceRun.runOf(this.data.formData.journeyRules);
    const chapters = JSON.parse(JSON.stringify((this.data.formData && this.data.formData.chapters) || []));
    chapters.forEach((chapter, index) => {
      if (!city && !Array.isArray(chapter.blocks)) return;
      try {
        chapters[index] = proEditorStory.materializeChapter(restoreOrder ? diceRun.orderChapter(chapter) : chapter, () => this._genLocalId());
      } catch (error) {
        // 单章坏数据不崩整页(onLoad / 草稿恢复 / 编辑回填三条路都走这):保留原章节,
        // 打开该章时 openStoryEditor 会再次拦截并 toast。
      }
    });
    this._setChapters(chapters);
  },

  // L03-190:商家档判断只认 'MERCHANT'(四处 URL 拼接原来按真值判断)
  _isMerchantScope() { return this.data.operationScope === 'MERCHANT'; },

  // L03-021/034/040:改一章/一个节点时只回传变了的那几章(formData.chapters[i]);章数变了才整表。
  // 同一个对象引用可能被原地改过,无法判断,照旧回传;只有新克隆且内容相同的章才省掉。
  _chaptersPatch(next) {
    const prev = (this.data.formData && this.data.formData.chapters) || [];
    if (!Array.isArray(next) || next === prev || prev.length !== next.length || !next.length) return { 'formData.chapters': next };
    const patch = {};
    next.forEach((chapter, i) => {
      if (chapter === prev[i] || JSON.stringify(chapter) !== JSON.stringify(prev[i])) patch['formData.chapters[' + i + ']'] = chapter;
    });
    return patch;
  },

  // index:只回传这一章;传下标数组(L03-133)则只回传这几章
  _setChapters(chapters, extra, callback, index) {
    let patch;
    if (Array.isArray(index)) { patch = {}; index.forEach((i) => { patch['formData.chapters[' + i + ']'] = chapters[i]; }); }
    else patch = Number.isInteger(index) ? { ['formData.chapters[' + index + ']']: chapters[index] } : this._chaptersPatch(chapters);
    this.setData(Object.assign(patch, extra || {}), callback);
  },

  _storyCommand(command, uiPatch) {
    const chapterIndex = Number(this.data.storyEditor.chapterIndex);
    // 性能(2026-11-21):每敲一个字都会走到这里。applyStoryCommand 自己会深拷贝入参,
    // 所以不再 JSON 往返整个章节数组,也不再整表回传 formData.chapters —— 只发当前这一章的路径。
    const chapter = ((this.data.formData && this.data.formData.chapters) || [])[chapterIndex];
    if (!chapter) throw new Error('未找到故事流章节');
    const result = proEditorStory.applyStoryCommand({
      chapter,
      pendingMaterials: this.data.pendingMaterials || [],
    }, command);
    // 撤销恢复的是整份表单。写入新文字后不能再用输入前的快照覆盖它。
    // 新插入的空图片组仍可整组撤销。已有图或编辑旧组时要保留新图注。
    const caption = command.type === 'editGalleryCaption' && (
      chapter.blocks.some(b => b.key === command.blockKey && b.images?.length)
      || this._undoStack?.[this._undoStack.length - 1]?.formData.chapters[chapterIndex]?.blocks?.some(b => b.key === command.blockKey)
    );
    if (caption || ['splitParagraphs', 'mergeParagraphUp', 'setChapterCap', 'updateLine', 'updateDreamLine',
      'updateAlbumTitle', 'updateBranch', 'updatePlainBlock'].includes(command.type)) {
      uiPatch = Object.assign({}, uiPatch, this._storyTypingPatch());
    }
    // L03-002:打字/改字这类只改某几块内容的命令,只回传变了的块、对应的分段缓存;素材不变就不回传素材
    const textOnly = this._storyTextOnlyPatch(chapterIndex, chapter, result.draft.chapter);
    const materialsChanged = JSON.stringify(result.draft.pendingMaterials || []) !== JSON.stringify(this.data.pendingMaterials || []);
    if (textOnly) {
      if (materialsChanged) textOnly.pendingMaterials = result.draft.pendingMaterials;
      this.setData(Object.assign(textOnly, uiPatch || {}));
      this.refreshPrimaryActionState(); // 结构没变:路线/地图/角色视图都不用重算
      return result;
    }
    this.setData(Object.assign({
      ['formData.chapters[' + chapterIndex + ']']: result.draft.chapter,
      pendingMaterials: result.draft.pendingMaterials,
    }, this._storyDerived(result.draft.chapter), uiPatch || {}));
    this.updateAllStatistics();
    return result;
  },

  // 块的个数、顺序、类型都没变,章节其它字段也没变,只有若干块内容变了 ⇒ 返回按块路径的最小 patch;否则 null
  _storyTextOnlyPatch(chapterIndex, before, after) {
    const a = (before && before.blocks) || [], b = (after && after.blocks) || [];
    if (a.length !== b.length) return null;
    const patch = {};
    for (const key of Object.keys(after || {})) {
      if (key === 'blocks' || JSON.stringify(after[key]) === JSON.stringify((before || {})[key])) continue;
      // description 是由正文块拼出来的派生摘要,随打字变化;开场白/结语(_capOpen/_capEnd)只影响 storyCaps 的一格(L03-033)
      if (key === 'description') patch['formData.chapters[' + chapterIndex + '].description'] = after.description;
      else if (key === '_capOpen' || key === '_capEnd') {
        patch['formData.chapters[' + chapterIndex + '].' + key] = after[key];
        patch['storyCaps.' + (key === '_capOpen' ? 'open' : 'end')] = String(after[key] || '');
      } else return null;
    }
    if (Object.keys(before || {}).some((key) => !(key in after))) return null;
    for (let i = 0; i < b.length; i += 1) {
      const x = a[i] || {}, y = b[i] || {};
      if (x.key !== y.key || x.type !== y.type) return null;
      if (JSON.stringify(x) === JSON.stringify(y)) continue;
      // 列表序号依赖段落样式;样式变了走整章派生
      if (JSON.stringify(x.style) !== JSON.stringify(y.style) || JSON.stringify(x.listType) !== JSON.stringify(y.listType)) return null;
      // 宫格只在图没变时走快路径(storyGalleryCells 由图派生);分支卡只改问题/选项文字时与路线无关
      if (y.type === 'gallery' && JSON.stringify(x.images) !== JSON.stringify(y.images)) return null;
      if (y.type === 'branch' && JSON.stringify((x.options || []).map((o) => o && o.to)) !== JSON.stringify((y.options || []).map((o) => o && o.to))) return null; // 去向/条数变了要重算路线
      patch['formData.chapters[' + chapterIndex + '].blocks[' + i + ']'] = y;
      if (y.type === 'text' && /^[A-Za-z0-9_-]+$/.test(String(y.key))) patch['storySegs.' + y.key] = storyInline.segments(y.content, y.marks);
      else if (y.type === 'text') return null;
    }
    return Object.keys(patch).some((key) => key.indexOf('.blocks[') > 0 || key.indexOf('storyCaps.') === 0) ? patch : null;
  },

  // 编辑器派生态:有格式的段切成小段、编号列表的序号、字数、封面。只在块变化时算一次。
  // 章节开始卡的画面 = 玩家走到这一章看到的背景:主题外观 + 这一章自己的子样式
  _storyBarStyle(chrome, menu) {
    if (!menu || !(menu.bottom > menu.top)) return '';
    const height = 44;
    const top = Math.max(0, (menu.top + menu.bottom - height) / 2);
    return 'box-sizing:content-box;height:' + height + 'px;padding-top:' + top + 'px;padding-right:' + chrome.actionRight + 'px';
  },
  _storySceneOf(chapter) {
    const look = storyThemeLook.normalizeLook(this.data.formData && this.data.formData.look);
    return look.style + '-' + String((chapter && chapter.atmospherePreset) || look.palette || 'DEFAULT').toUpperCase();
  },
  _storySceneView(styleRaw, palRaw, frame) {
    const style = String(styleRaw || storyThemeLook.DEFAULT_STYLE).toUpperCase();
    const pal = String(palRaw || 'DEFAULT').toUpperCase();
    if (style === 'CYBER') {
      const cityBg = this._storySceneMods && this._storySceneMods.cityBg;
      const img = cityBg ? cityBg.cityBgFor({ style: 'CYBER', palette: pal }, frame) : '';
      const credit = (cityBg && img) ? cityBg.CREDIT : '';
      return { style: 'cyber', pal: pal.toLowerCase(), img, credit, useCanvas: false };
    }
    return { style: style.toLowerCase(), pal: pal.toLowerCase(), img: '', credit: '', useCanvas: true };
  },
  _loadStorySceneMod(key) {
    if (!this._storySceneMods) this._storySceneMods = {};
    if (this._storySceneMods[key]) return Promise.resolve(this._storySceneMods[key]);
    if (typeof require !== 'function' || typeof require.async !== 'function') return Promise.resolve(null);
    const req = key === 'protoWorld' ? require.async('../../play/utils/proto-world.js')
      : key === 'cityBg' ? require.async('../../play/utils/city-bg.js')
      : key === 'weatherLive' ? require.async('../../playkit/utils/weather-live.js')
      : Promise.resolve(null);
    return Promise.resolve(req).then((mod) => {
      if (mod) this._storySceneMods[key] = mod;
      return mod || null;
    }).catch(() => null);
  },
  _cleanupStoryScene(target) {
    if (!this._storySceneTokens) this._storySceneTokens = { main: 0, pv: 0 };
    if (!this._storySceneWorlds) this._storySceneWorlds = {};
    const keys = target ? [target] : ['main', 'pv'];
    const protoWorld = this._storySceneMods && this._storySceneMods.protoWorld;
    keys.forEach((k) => {
      this._storySceneTokens[k] = (this._storySceneTokens[k] || 0) + 1;
      const w = this._storySceneWorlds[k];
      if (w && protoWorld && typeof protoWorld.free === 'function') protoWorld.free(w);
      this._storySceneWorlds[k] = null;
    });
  },
  _renderStoryScene(target) {
    const isPv = target === 'pv';
    const key = isPv ? 'pv' : 'main';
    if (!this._storySceneTokens) this._storySceneTokens = { main: 0, pv: 0 };
    if (!this._storySceneWorlds) this._storySceneWorlds = {};
    const token = (this._storySceneTokens[key] = (this._storySceneTokens[key] || 0) + 1);
    const alive = () => !this._unloaded && this._storySceneTokens[key] === token
      && (isPv ? !!(this.data.storyPreviewPop && this.data.storyPreviewPop.show && !this.data.storyPreviewPop.cover)
        : !!(this.data.storyEditor && this.data.storyEditor.show && !this.data.storyCover));
    if (!alive()) return;
    const raw = isPv ? this.data.storyPreviewPop.scene : this.data.storyScene;
    const parts = String(raw || '').split('-');
    const style = String(parts[0] || storyThemeLook.DEFAULT_STYLE).toUpperCase();
    const pal = String(parts[1] || 'DEFAULT').toUpperCase();
    const frame = Number(isPv ? (this.data.popChapter ? this.data.popChapterIndex : this.data.storyEditor.chapterIndex) : this.data.storyEditor.chapterIndex) || 0;
    if (style === 'CYBER') {
      const prev = this._storySceneWorlds[key];
      const pw = this._storySceneMods && this._storySceneMods.protoWorld;
      if (prev && pw && typeof pw.free === 'function') pw.free(prev);
      this._storySceneWorlds[key] = null;
      this._loadStorySceneMod('cityBg').then((cityBg) => {
        if (!cityBg || !alive()) return;
        const nextView = this._storySceneView(style, pal, frame);
        if (nextView.img) {
          if (isPv) this.setData({ 'storyPreviewPop.sceneView': nextView });
          else this.setData({ storySceneView: nextView });
        }
      });
      return;
    }
    if (!this.createSelectorQuery) return;
    // 原生画布会越过滚动裁剪和弹层。只在离屏绘制，展示层和自选封面一样用 image。
    const snapshot = !this.data.storyCarol;
    const sel = snapshot ? (isPv ? '.pvl--page' : '.ed-cap__cover') : (isPv ? '#storyScenePvCv' : '#storySceneCv');
    const chapter = isPv ? (this.data.popChapter ? this.data.chapterForm : this._storyChapter()) : this._storyChapter();
    const sky = this.data.storyCarol ? {} : storyThemeLook.chapterLook(this.data.formData.look, frame);
    const weather = String(sky.weather || (chapter && chapter.weather) || '').toLowerCase();
    this._loadStorySceneMod('protoWorld').then((protoWorld) => {
      if (!protoWorld || !alive()) return;
      this.createSelectorQuery().select(sel).fields({ node: !snapshot, size: true }).exec((res) => {
        if (!alive()) return;
        const item = res && res[0];
        if (!item || !item.width || !item.height) return;
        const W = Math.max(1, Math.round(item.width));
        const H = Math.max(1, Math.round(item.height));
        const dpr = Math.min(2, (wx.getSystemInfoSync && wx.getSystemInfoSync().pixelRatio) || 1);
        const size = { width: Math.round(W * dpr), height: Math.round(H * dpr) };
        const cv = snapshot ? wx.createOffscreenCanvas({ type: '2d', ...size }) : item.node;
        if (!cv) return;
        if (!snapshot) {
          cv.width = size.width;
          cv.height = size.height;
        }
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        else ctx.scale(dpr, dpr);
        const prev = this._storySceneWorlds[key];
        if (prev && typeof protoWorld.free === 'function') protoWorld.free(prev);
        const world = protoWorld.create({ style, palette: pal }, W, H, weather ? { weather } : undefined);
        this._storySceneWorlds[key] = world;
        protoWorld.backdrop(world, ctx);
        if (style === 'STARDUST' && typeof protoWorld.draw === 'function') protoWorld.draw(world, ctx, Date.now(), true);
        const display = () => {
          if (!snapshot || !alive()) return;
          const show = url => {
            if (url && alive()) this.setData({ ['storyArtwork.' + key]: { scene: raw, url } });
          };
          wx.canvasToTempFilePath({
            canvas: cv, fileType: 'png',
            success: result => show(result.tempFilePath),
            fail: () => { if (alive() && cv.toDataURL) show(cv.toDataURL('image/jpeg', 0.92)); },
            complete: () => { cv.width = cv.height = 0; },
          });
        };
        if (style === 'SURVIVAL' || weather) {
          this._loadStorySceneMod('weatherLive').then((weatherLive) => {
            if (!alive()) return;
            if (!weatherLive) return display();
            const wxKey = weather || (protoWorld.WEATHER_OF && protoWorld.WEATHER_OF[pal]) || 'storm';
            const off = wx.createOffscreenCanvas ? (w, h) => wx.createOffscreenCanvas({ type: '2d', width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }) : null;
            const live = weatherLive.create(wxKey, W, H, { sky: style === 'SURVIVAL', light: wxKey === 'rain' || wxKey === 'fog', lite: true, offscreen: off });
            weatherLive.step(live, Date.now(), { reduced: true });
            weatherLive.draw(live, ctx);
            display();
          });
        } else display();
      });
    });
  },
  _storyDerived(chapter, chapterIndexArg) {
    const blocks = (chapter && chapter.blocks) || [];
    const segs = {};
    const galleryCells = {};
    blocks.forEach((block) => {
      if (block && block.type === 'text') segs[block.key] = storyInline.segments(block.content, block.marks);
      if (block && block.type === 'gallery') {
        const layout = proEditorStory.galleryLayoutOf(block.layout);
        const urls = proEditorStory.normalizeGalleryImages(block.images, layout).map((img) => img.url);
        galleryCells[block.key] = Array.from({ length: layout }, (_, i) => urls[i] || '');
      }
    });
    const cover = String((chapter && chapter.imgArr) || '').split(/[,;]/)[0] || '';
    const chapters = (this.data.formData && this.data.formData.chapters) || [];
    const chapterIndex = Number.isInteger(chapterIndexArg) ? chapterIndexArg : Number(this.data.storyEditor.chapterIndex);
    const nextChapter = chapters[chapterIndex + 1];
    const scene = this._storySceneOf(chapter);
    const sceneParts = scene.split('-');
    return {
      storySegs: segs,
      storyListNo: storyInline.listNumbers(blocks),
      storyCover: cover,
      storyScene: scene,
      storySceneView: this._storySceneView(sceneParts[0], sceneParts[1], chapterIndex),
      // 章节开始 / 结束卡:开场白、结语挂在章节的 _capOpen / _capEnd 上;去向由章节顺序派生,不是一个可点的控件
      storyCaps: { open: String((chapter && chapter._capOpen) || ''), end: String((chapter && chapter._capEnd) || ''), next: nextChapter ? ('下一章 · ' + (nextChapter.name || ('第 ' + (chapterIndex + 2) + ' 章'))) : '结束主题' },
      storyGalleryCells: galleryCells,
      storyBranchToLabel: this._storyBranchTos(chapters).reduce((acc, item) => { acc[item.value] = item.label; return acc; }, {}),
    };
  },

  // 分支去向清单:继续本章 / 结束本章 / 跳到第 N 章(N 按主题里的章节数,不含当前章)
  _storyBranchTos(chaptersArg) {
    const chapters = chaptersArg || (this.data.formData && this.data.formData.chapters) || [];
    const current = Number(this.data.storyEditor.chapterIndex);
    const list = STORY_BRANCH_TO_BASE.slice();
    chapters.forEach((ch, i) => { if (i !== current) list.push({ value: 'chapter:' + (i + 1), label: '跳到第 ' + (i + 1) + ' 章' }); });
    return list;
  },

  _storyChapter() {
    return (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex] || null;
  },



  openStoryEditor(e) {
    this.destroyPreviewAudio(); // 换一章/重开编辑器:先停掉上一章里正在播的音频块
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const chapterIndex = Number(ds.index == null ? ds.chapterindex : ds.index);
    const chapters = JSON.parse(JSON.stringify((this.data.formData && this.data.formData.chapters) || []));
    if (!chapters[chapterIndex]) return;
    try {
      chapters[chapterIndex] = proEditorStory.materializeChapter(
        chapters[chapterIndex], () => this._genLocalId());
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '故事流内容不完整，请检查后重试'));
      return;
    }
    this._resetStoryCaret();
    if (!isCarol(this.data.editingTopicId)) this._storyScrollNow = 0;
    const when = this._storyWhenPatch();
    const rolePatch = this._storyRolePatch();
    const derived = this._storyDerived(chapters[chapterIndex], chapterIndex);
    this._pendingInsertAt = null;
    const storyPickupItems = isCarol(this.data.editingTopicId) || this.data.editScope !== 'FULL' ? [] : this._storyPickupItems();
    const storyPickupNames = Object.create(null);
    storyPickupItems.forEach(item => { storyPickupNames[item.id] = item.name; });
    this._setChapters(chapters, {
      storyCarol: isCarol(this.data.editingTopicId),
      storyPickupItems, storyPickupNames,
      storyWhenOptions: when.storyWhenOptions,
      storyWhenLabelOf: when.storyWhenLabelOf,
      storyEditor: { show: true, chapterIndex, focusBlockKey: '', focusCursor: -1, selectedBlockKey: '', kb: 0 },
      storyDrag: { key: '', geo: '', epoch: (this.data.storyDrag && this.data.storyDrag.epoch) || 0, split: null },
      storyUndo: { show: false, text: '', canUndo: false },
      storySheet: '',
      storyBranch: { blockKey: '', content: '', options: [] },
      storyBranchTos: [],
      storyPreviewPop: { show: false },
      storyLiveKey: '',
      storyScrollTop: 0,
      storySegs: derived.storySegs,
      storyListNo: derived.storyListNo,
      storyCover: derived.storyCover, storyScene: derived.storyScene, storySceneView: derived.storySceneView,
      storyCaps: derived.storyCaps,
      storyGalleryCells: derived.storyGalleryCells,
      storyBranchToLabel: derived.storyBranchToLabel,
      storyNodeRoles: rolePatch.storyNodeRoles,
      storyRoleOptions: rolePatch.storyRoleOptions,
      // ⚠️ 这里**不**探时长。探时长要 wx.createInnerAudioContext,而动作台账是按调用图
      //    判 actionClass 的 —— 一挂上来,openStoryEditor 连同 onTapAddChapter /
      //    confirmChapter / onMarkerTap 等 9 个控件会一起被判成 external(实测),
      //    "真实点击 vs 外部能力"的分母就废了。存量块只显示从地址派生的文件名;
      //    时长在**上传当下**探(见 insertStoryAudioAt),那条路本来就是 external。
    }, () => { this._reflowStoryTextareas(chapterIndex); this._renderStoryScene('main'); });
  },

  /**
   * 逼 <textarea auto-height> 重算一次高度。
   *
   * ⚠️ 这不是装饰:auto-height 的**首次渲染**用的是 textarea 组件自身的默认高,不是内容高。
   *    实测(2026-09-06)一行文字首帧量到 136px,第二次渲染才收敛到 56px ——
   *    表现就是「打开一个已有文字的章节,每段文字下面空一大截」。
   *    CSS 够不着(height:auto / min-height 都试过,无效),只能再渲染一次。
   *    这里把同一份 blocks 原样写回去:不新增任何 data 字段(那会变成零消费债务),
   *    只借 setData 触发一帧。
   */
  _reflowStoryTextareas(chapterIndex) {
    const chapter = (this.data.formData.chapters || [])[chapterIndex];
    if (!chapter) return;
    wx.nextTick(() => {
      // 章节开始 / 结束卡上的开场白、结语也是 auto-height textarea,同一帧一起再渲染一次
      // L03-020:只是让 textarea 重新量高度,内容没变 —— 走回填作用域,不算一次草稿编辑、不整包落盘
      this._withDraftHydration(() => this.setData({ [`formData.chapters[${chapterIndex}].blocks`]: this.data.formData.chapters[chapterIndex].blocks, storyCaps: this.data.storyCaps }));
    });
  },

  closeStoryEditor() {
    if (!this.data.storyCarol) this._storyArming = null;
    if (typeof this._cleanupStoryScene === 'function') this._cleanupStoryScene();
    if (this.data.storyLineRec) this._stopCastRecording(true);
    const current = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
    if ((current && current.blocks || []).some(b => b.type === 'dream' && b.title != null && !(b.images || []).length)) { // L03-137:缺 images 不抛错
      cyToast('相册至少添加 1 张照片');
      return;
    }
    this.destroyPreviewAudio(); // 关编辑器停掉故事流预听,不留一段在后台继续响
    this._resetStoryCaret();
    // 梦块卡上写着「一张都没有的梦不会保存,先加一张」,收编辑器就得真在本地草稿里丢掉 ——
    // 只在出 payload 那层过滤的话,回到章节卡再重进,那张 0/6 的空卡还在原地(CU-M-115)。
    const chapterIndex = Number(this.data.storyEditor.chapterIndex);
    const chapters = (this.data.formData && this.data.formData.chapters) || [];
    const discarded = chapterIndex >= 0 && proEditorStory.countEmptyDreamBlocks(chapters[chapterIndex]) > 0;
    if (discarded) {
      const next = JSON.parse(JSON.stringify(chapters));
      next[chapterIndex] = proEditorStory.discardEmptyDreamBlocks(next[chapterIndex]);
      this._setChapters(next);
      this.updateAllStatistics();
    }
    this._pendingInsertAt = null;
    this.setData({
      storyEditor: { show: false, chapterIndex: -1, focusBlockKey: '', focusCursor: -1, selectedBlockKey: '', kb: 0 },
      storyDrag: { key: '', geo: '', epoch: ((this.data.storyDrag && this.data.storyDrag.epoch) || 0) + 1, split: null },
      storyUndo: { show: false, text: '', canUndo: false },
      storyPreviewPop: { show: false },
      storySheet: '',
      storyPendingMaterialLocalId: '',
    });
  },

  // 物理返回守卫(见 wxml 尾部 page-container):按层级关最上层浮层,而不是退出编辑器
  // L03-018/136/240:本页所有浮层只在这一张表里登记,从上往下排;返回键、页面返回守卫、自动保存等待都读它。
  // selfGuarded:组件自带返回守卫且不收 back-guard 参数(d20 / 开局准备 / 可玩时段卡,属 publish 组件),
  //   它在最上层时页面守卫让位,由组件自己的 page-container 处理返回(一页同时只能挂一个)。
  _overlayStack() {
    const d = this.data;
    const on = (v) => !!(v && (v === true || v.show));
    const rows = [
      [on(d.carryPicker), () => this.closeCarryPicker()],
      [on(d.valueEditor), () => this.closeValueEditor()],
      [on(d.initialStateEditor), () => this.closeInitialState()],
      [on(d.thoughtsEditor), () => this.closeThoughts()],
      [on(d.structureEditor), () => this.closeStructure()],
      [on(d.runtimeZeroEditor), () => this.closeZeroHpEditor()],
      [on(d.survivalEditor), () => this.closeSurvivalEditor()],
      [on(d.runtimeEditor), () => this.closeRuntimeEditor()],
      [on(d.castRowMenu), () => this.closeCastRowMenu()],
      [on(d.castEdit), () => this.closeCastMember()],
      [!!d.castSheetShow, () => this.closeCastSheet()],
      [on(d.d20Sheet), () => this.closeD20Sheet(), true],
      [on(d.prepSheet), () => this.closePrepSheet(), true],
      [!!(d.diceSheetOpen || d.diceTryOpen), () => {}, true], // 组件自己处理返回:先关试玩,再关掷骰设定
      [on(d.playWindowSheet), () => this.closePlayWindow(), true],
      [on(d.startTimePicker), () => this.closeStartTimePicker()],
      [on(d.endTimePicker), () => this.closeEndTimePicker()],
      [on(d.ticketTimePicker), () => this.closeTicketTimePicker()],
      [!!d.routeMappingShow, () => this.closeNodeRouteMapping()],
      // 节点抽屉:玩法选择视图先退回详情,详情视图才关抽屉
      [!!d.popChapterNodes, () => { if (this.data.nodeSheetView === 'games') this.backToNodeDetail(); else this.cancelPopChapter(); }],
      [on(d.publishCheck), () => this.closePublishCheck()],
      [on(d.storyPreviewPop), () => this.closeStoryPreviewPop()],
      [!!d.popChapter, () => this.cancelChapter()],
      [!!d.modePickerShow, () => this.closeModePicker()],
      [!!d.lookSheetShow, () => this.closeLookEditor()],
      [!!d.topicDetailShow, () => this.closeTopicDetail()],
      [!!d.storySheet, () => this.closeStorySheet()],
      [on(d.storyEditor), () => this.closeStoryEditor()],
      // z22:票种编辑器是页内展开块,原来不在表里 ⇒ 物理返回直接离开编辑器,这张票填到一半的内容静默丢失
      [!!d.showTicketEditor, () => this._closeTicketEditorGuarded()],
    ];
    return rows.filter((row) => row[0]).map((row) => ({ close: row[1], selfGuarded: !!row[2] }));
  },
  _backGuardOn() {
    const top = this._overlayStack()[0];
    return !!top && !top.selfGuarded;
  },
  _syncBackGuard() {
    const on = this._backGuardOn();
    if (on !== !!this.data.backGuardOn) this.setData({ backGuardOn: on });
  },

  // 物理返回 / 侧滑:关最上层浮层;还有受护浮层就翻转一次让 page-container 重新挂上
  onNativeBackGuard() {
    const top = this._overlayStack()[0];
    if (top) top.close();
    if (this._backGuardOn()) {
      this.setData({ backGuardOff: true });
      if (this._backGuardTimer) clearTimeout(this._backGuardTimer);
      this._backGuardTimer = setTimeout(() => {
        this._backGuardTimer = null;
        if (!this._unloaded) this.setData({ backGuardOff: false });
      }, 50);
    }
  },

  _storyTypingPatch() {
    if (this.data.storyCarol) return {};
    const patch = this.data.pageUndo?.show ? { 'pageUndo.show': false } : {};
    if (this.data.storyUndo?.canUndo) {
      patch['storyUndo.show'] = false;
      patch['storyUndo.canUndo'] = false;
    }
    return patch;
  },
  onStoryChapterNameInput(e) {
    const chapterIndex = Number(this.data.storyEditor.chapterIndex);
    if (chapterIndex < 0) return;
    this.setData({ ['formData.chapters[' + chapterIndex + '].name']: e.detail.value, ...this._storyTypingPatch() });
  },


  insertStoryTextAt(e) {
    const index = Number(e.currentTarget.dataset.index);
    const blockKey = this._genLocalId();
    try {
      this._storyCommand({ type: 'insertTextAt', index, blockKey }, {
        'storyEditor.focusBlockKey': blockKey,
      });
      // 新建的 textarea 首帧同样是默认高,补一次渲染(见 _reflowStoryTextareas)
      this._reflowStoryTextareas(this.data.storyEditor.chapterIndex);
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '添加文字失败'));
    }
  },

  insertStoryNodeAt(e) {
    const index = Number(e.currentTarget.dataset.index);
    const chapterIndex = Number(this.data.storyEditor.chapterIndex);
    const chapter = (this.data.formData.chapters || [])[chapterIndex];
    if (!chapter) return;
    if (chapter.opening && e.currentTarget.dataset.kind !== 'game') {
      cyToast('开局请添加故事玩法');
      return;
    }
    const issue = proEditorPolicy.formalNodeCreationIssue(this.data.formData, chapterIndex);
    if (issue) {
      cyToast(issue.message || '请先添加并填写故事文字');
      return;
    }
    // 插地点前确认身份权限已加载，节点数量不限。
    if (e.currentTarget.dataset.kind !== 'game' && !this._canAddFormalNodes(() => this.insertStoryNodeAt(e))) return;
    const pendingLocalId = this.data.storyPendingMaterialLocalId;
    const material = (this.data.pendingMaterials || []).find(item => item._localId === pendingLocalId);
    this._nodeBindingSlots = [];
    this._nodeBindingDraft = null;
    this._inlineEdit = null; // L03-034:只作回调身份守卫,不渲染,不进 data
    this._editTargetChapterLid = chapter._localId;
    this._editingPendingLocalId = material ? material._localId : '';
    this._nodeDraftDestination = 'formal';
    this._pendingInsertAt = index;
    this.setData({
      popChapterNodes: true,
      popChapterNodesAction: 0,
      nodeSheetView: 'detail',
      editTargetNodeLid: '',
      nodesForm: e.currentTarget.dataset.kind === 'game'
        ? Object.assign(this._emptyNodesForm(), { _storyGame: true, showTemplate: true })
        : (material ? proEditorMaterials.nodeFromMaterial(material, 1) : this._emptyNodesForm()),
      nodeBindingRows: [], nodeBindingError: '', nodeBindingErrorKey: '',
      nodePlanEndingRows: [], nodePlanEndingError: '',
    });
  },

  // 图片 / 音频块走与节点实拍同一条上传通道(app.chooseImage / app.chooseDocument)。
  // ⚠️ 先上传、拿到 url 再落块 —— 反过来先插一个空壳块再回填,上传失败时会留下一个
  // 既点不开也说不清的空块,而这块已经算进「每章 200 块」的额度里了。
  insertStoryImageAt(e) {
    if (this._storyMediaUploadOperation && !this._storyMediaUploadOperation.isFinished() && !this._storyMediaUploadOperation.isAborted()) {
      cyToast('上一张还在上传，传完再加'); // 点了没反应会被当成坏了
      return;
    }
    const index = Number(e.currentTarget.dataset.index);
    const editor = this.data.storyEditor;
    const chapter = (this.data.formData.chapters || [])[editor.chapterIndex];
    if (!chapter) return;
    const chapterId = chapter._localId;
    const owner = memberId(app);
    const blocks = chapter.blocks || [];
    const beforeKey = blocks[index - 1] && blocks[index - 1].key;
    const afterKey = blocks[index] && blocks[index].key;
    this._storyMediaUploadOperation = app.chooseImage((res) => {
      const current = (this.data.formData.chapters || [])[editor.chapterIndex];
      if (this._unloaded || this.data.storyEditor !== editor || !editor.show
          || owner !== memberId(app) || !current || current._localId !== chapterId) return;
      const currentBlocks = current.blocks || [];
      if ((currentBlocks[index - 1] && currentBlocks[index - 1].key) !== beforeKey
          || (currentBlocks[index] && currentBlocks[index].key) !== afterKey) return;
      const url = res && res[0];
      if (!url) return;
      this._insertStoryMedia('image', index, { url });
    }, 1);
  },


  // 点空音频块 → 选文件 → 回填到这个块上。文件名当场就有;
  // 时长要等播放器能播才知道,所以先回填 url、再异步补(见 _fillStoryAudioMeta)。
  // L03-134:系统选择器(选图/选文件)回来时,编辑器可能已关、换了章节或换了账号;按章节 _localId 与账号核对后再写
  _storyPickerGuard() {
    const chapter = this._storyChapter();
    const chapterId = chapter && chapter._localId, owner = memberId(app);
    return () => {
      const current = this._storyChapter();
      return !this._unloaded && !!(this.data.storyEditor && this.data.storyEditor.show) && !!current
        && current._localId === chapterId && owner === memberId(app);
    };
  },

  uploadStoryAudio(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const current = this._storyPickerGuard();
    app.chooseDocument((res) => {
      const file = res && res[0];
      if (!file || !file.url || !current()) return;
      try {
        this._storyCommand({
          type: 'fillMedia',
          blockKey,
          url: file.url,
          name: file.filename || proEditorStory.fileNameOf(file.url),
        });
        this._fillStoryAudioMeta();
      } catch (error) {
        cyToast(app.getRequestErrorMessage(error, '音频保存失败'));
      }
    }, 1, ['mp3', 'm4a', 'aac']);
  },

  /**
   * 给故事流里还不知道时长的音频块补上时长。
   *
   * ⚠️ 只在**上传当下**调(insertStoryAudioAt)。时长没法从 url 派生,只能让播放器去读,
   *    而 createInnerAudioContext 会把调用方在动作台账里判成 external —— 挂到
   *    openStoryEditor 上会连累 9 个无关控件(实测),所以重开章节时那些块只显示文件名。
   *    这里对「有 url、没 _duration」的块各起一个一次性的 InnerAudioContext,
   *    onCanplay 拿到 duration 就写回并 destroy。
   * ⚠️ _duration 是本地字段(下划线开头):stripLocalFields 会剥掉,
   *    toPayloadChapter 也只重建 {type,url},所以它进不了 payload,不影响后端块形状。
   */
  _destroyStoryDurationProbes() {
    const cleanups = this._storyDurationProbeCleanups || [];
    this._storyDurationProbeCleanups = [];
    cleanups.forEach(done => done());
  },

  _fillStoryAudioMeta() {
    const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
    if (!chapter || !chapter._localId) return;
    const chapterId = chapter._localId;
    const owner = memberId(app);
    (chapter.blocks || []).forEach((block) => {
      if (!block || !block.key || block.type !== 'audio' || !block.url || block._duration) return;
      const blockKey = block.key;
      const url = block.url;
      const probe = wx.createInnerAudioContext();
      probe.src = url;
      probe.obeyMuteSwitch = false;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this._storyDurationProbeCleanups = (this._storyDurationProbeCleanups || []).filter(item => item !== done);
        try { probe.destroy(); } catch (err) {}
      };
      this._storyDurationProbeCleanups = (this._storyDurationProbeCleanups || []).concat(done);
      probe.onCanplay(() => {
        if (settled) return;
        const chapters = this.data.formData.chapters || [];
        const chapterIndex = chapters.findIndex(item => item && item._localId === chapterId);
        const currentChapter = chapters[chapterIndex];
        const blockIndex = currentChapter ? (currentChapter.blocks || []).findIndex(item => item && item.key === blockKey) : -1;
        const currentBlock = currentChapter && (currentChapter.blocks || [])[blockIndex];
        const seconds = Math.round(probe.duration || 0);
        if (!this._unloaded && owner === memberId(app)
            && currentBlock && currentBlock.type === 'audio' && currentBlock.url === url && seconds > 0) {
          this.setData({
            [`formData.chapters[${chapterIndex}].blocks[${blockIndex}]._duration`]: seconds,
          });
        }
        done();
      });
      probe.onError(done);
    });
  },

  _insertStoryMedia(mediaType, index, payload) {
    const blockKey = this._genLocalId();
    const caret = this._storyPendingCaret;
    this._storyPendingCaret = null;
    try {
      const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
      this._storyCommand(proEditorStory.caretInsertCommand(chapter, caret, Object.assign({
        type: 'insertMediaAt', mediaType, index, blockKey,
      }, payload), () => this._genLocalId()), {
        'storyEditor.selectedBlockKey': '',
      });
      return blockKey; // L03-152:返回新块的 key,调用方按 key 定位,不再比对前后块列表
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '添加失败'));
      return '';
    }
  },


  // cy-dropdown 回调:换这个块引用哪个念头
  onStoryThoughtChange(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const picked = (this.data.thoughtOptions || [])[Number(e.detail.value)];
    if (!picked) return;
    try {
      this._storyCommand({ type: 'updateThought', blockKey, thoughtKey: picked.key });
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '换伏笔失败'));
    }
  },

  /** 「谁能看到」下拉:所有人 / 选过某个选项(本主题玩法里挂了「记住这个选择」的)/ 某个伏笔应验了。 */
  _storyWhenPatch() {
    const options = [{ value: '', label: '所有人都看得到' }];
    storyInitialState.optionTagsOf(this.data.formData.chapters).forEach((t) => options.push({ value: t.tag, label: '选过「' + t.label + '」' }));
    thoughtPatchOf(this.data.formData.journeyRules).thoughtOptions.forEach((t) => options.push({ value: 'thought.' + t.key + '.done', label: '想通「' + t.name + '」' }));
    const labelOf = {};
    options.forEach((o) => { labelOf[o.value] = o.label; });
    return { storyWhenOptions: options, storyWhenLabelOf: labelOf };
  },
  onStoryWhenPick(e) {
    const picked = (this.data.storyWhenOptions || [])[Number(e.detail.value)];
    if (!picked) return;
    try { this._storyCommand({ type: 'setBlockWhen', blockKey: e.currentTarget.dataset.blockkey, value: picked.value }); } catch (error) { cyToast(app.getRequestErrorMessage(error, '修改失败')); }
  },

  onStoryPlainPick(e) {
    const d = e.currentTarget.dataset;
    const i = Number(e.detail.value);
    const patch = d.field === 'who' ? { who: this.data.voiceNames[i] } : { level: i };
    try { this._storyCommand({ type: 'updatePlainBlock', blockKey: d.blockkey, patch }); } catch (error) { cyToast(app.getRequestErrorMessage(error, '修改失败')); }
  },
  onStoryPlainInput(e) {
    const d = e.currentTarget.dataset;
    try { this._storyCommand({ type: 'updatePlainBlock', blockKey: d.blockkey, patch: { [d.field]: e.detail.value } }); } catch (error) { cyToast(app.getRequestErrorMessage(error, '修改失败')); }
  },


  // cy-dropdown 回调:拿到的是下标,换算成 key 再进块(存规范值,显示中文)。
  onStoryMoodChange(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const mood = MOOD_PRESET_KEYS[Number(e.detail.value)];
    if (!mood) return;
    try {
      this._storyCommand({ type: 'updateMood', blockKey, mood });
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '换氛围失败'));
    }
  },

  // 故事中的玩法选择：相册物化为展示块，其余模板继续走节点配置。
  insertStoryGameAt(e) {
    if (!this.data.storyCarol && this.data.popChapterNodes) return;
    this.insertStoryNodeAt({ currentTarget: { dataset: { index: e.currentTarget.dataset.index, kind: 'game' } } });
    if (this.data.storyCarol || this.data.popChapterNodes) this.showTemp();
  },
  _storyPickupItems() {
    const form = this.data.formData;
    let config;
    try { config = this._runtimeConfig(); }
    catch (_) { return []; } // 配置损坏时仍能进入正文，保存时不会把无效引用当物品。
    return storyMoments.catalog(config, diceRun.runOf(form.journeyRules));
  },
  onPickupParagraph(e) {
    const row = this.data.pickupParagraphs[Number(e.detail.value)];
    if (row) this.setData({ pickupParagraph: row });
  },
  onStoryPickupDelete(e) {
    if (this.data.storyCarol || this.data.editScope !== 'FULL' || !this.data.storyEditor.show) return;
    const { blockkey: key } = e.currentTarget.dataset;
    if (this._storyChapter().blocks.some(b => b.key === key && b.type === 'storyPickup')) this.removeStoryMedia(e);
  },
  onStoryPickupChange(e) {
    if (this.data.storyCarol || this.data.editScope !== 'FULL' || !this.data.storyEditor.show) return;
    const picked = this.data.storyPickupItems[Number(e.detail.value)];
    const item = picked && this._storyPickupItems().find(x => x.id === picked.id);
    if (!item) return cyToast('请重新选择物品');
    const { blockkey: blockKey } = e.currentTarget.dataset;
    const blocks = this._storyChapter().blocks;
    const current = blockKey && blocks.find(b => b.key === blockKey && b.type === 'storyPickup');
    if (current && current.itemId === item.id) return;
    if (storyMoments.usedItems(this.data.formData.chapters).has(item.id)) return cyToast('同一物品只能在故事中放一次');
    if (blockKey) {
      if (!current) return;
      this._pushUndo();
      this._storyCommand({ type: 'updatePlainBlock', blockKey, patch: { itemId: item.id } });
      this._storyUndoBar('已更换物品');
      return;
    }
    const row = this.data.pickupParagraph;
    if (this.data.storySheet !== 'more' || !row) return;
    const at = blocks.findIndex((b, i) => b.key === row.key && storyMoments.canInsert(blocks, i));
    if (at < 0) return cyToast('请先选择正文段落');
    this._storyPendingCaret = null;
    this._storyAddAt = null;
    this._pushUndo();
    if (this._insertStoryMedia('storyPickup', at + 1, { itemId: item.id })) {
      this.closeStorySheet();
      this._storyUndoBar('已添加物品');
    }
  },
  _insertAlbumTemplate(template) {
    const parsed = advancedGameConfig.parse(template.advancedConfigJson);
    if (parsed.error) { cyToast(parsed.error); return true; }
    if (!parsed.value.album || !parsed.value.album.enabled) return false;
    const error = advancedGameConfig.validate(parsed.value);
    if (error) { cyToast(error); return true; }
    if (!this.data.storyEditor.show || this._pendingInsertAt == null) {
      cyToast('请在故事流中添加相册');
      return true;
    }
    const inserted = this._insertStoryMedia('dream', this._pendingInsertAt, {
      title: template.title || '相册', images: parsed.value.album.images,
      ...(!this.data.storyCarol ? storyMoments.feedback(parsed.value.outcomeRules?.pass) : {}),
    });
    if (inserted) { this._pendingInsertAt = null; this.setData({ popChapterNodes: false, selectedTempId: null, selectedTempInfo: null }); }
    return true;
  },
  onAlbumTitleInput(e) {
    try { this._storyCommand({ type: 'updateAlbumTitle', blockKey: e.currentTarget.dataset.blockkey, title: e.detail.value }); }
    catch (error) { cyToast(app.getRequestErrorMessage(error, '修改相册名称失败')); }
  },




  // 加一张:先选图拿到 url 再进块(与 insertStoryImageAt 同一条规矩,不留空壳)。
  addStoryDreamImage(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const current = this._storyPickerGuard(); // L03-134
    app.chooseImage((res) => {
      const url = res && res[0];
      if (!url || !current()) return;
      try {
        this._storyCommand({ type: 'appendDreamImage', blockKey, url });
      } catch (error) {
        cyToast(app.getRequestErrorMessage(error, '添加失败'));
      }
    }, 1);
  },

  onStoryDreamLineInput(e) {
    try {
      this._storyCommand({
        type: 'updateDreamLine',
        blockKey: e.currentTarget.dataset.blockkey,
        index: Number(e.currentTarget.dataset.index),
        line: e.detail.value,
      });
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '保存失败'));
    }
  },

  removeStoryDreamImage(e) {
    try {
      this._storyCommand({
        type: 'removeDreamImage',
        blockKey: e.currentTarget.dataset.blockkey,
        index: Number(e.currentTarget.dataset.index),
      });
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '删除失败'));
    }
  },

  // 媒体块没有「内容为空自己消失」这条路(它要么有 url 要么不存在),所以 ✕ 是唯一删除入口。
  // 与文字块一致:长按选中后才出现 ✕。
  removeStoryMedia(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    // 删掉的正好是当前这一块时,先把播放器停掉再删,免得删完还在响。
    // ⚠️ 按 _previewSource(建播放器时就登记)判断,不能按 data.storyAudioKey ——
    //    后者要等 onPlay,网络缓冲期删块会匹配不到,destroy 不掉,缓冲完照样响(F14 P2)。
    const source = this._previewSource;
    if (blockKey && source && source.kind === 'story' && source.key === blockKey) this.destroyPreviewAudio();
    try {
      this._pushUndo();
      this._storyCommand({ type: 'removeMedia', blockKey }, { 'storyEditor.selectedBlockKey': '' });
      this._storyUndoBar('已删除');
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '删除失败'));
    }
  },

  // 非首段 textarea 的值 = 哨兵 + 正文。去掉哨兵、把光标换回正文坐标;
  // 哨兵整个不见了且正文没变 = 段首退格(微信 textarea 在段首退格本身不发事件,见 STORY_SENTINEL)。
  _storyUnwrapInput(e) {
    const raw = String(e.detail && e.detail.value != null ? e.detail.value : '');
    const rawCursor = Number(e.detail && e.detail.cursor);
    const blockKey = e.currentTarget.dataset.blockkey;
    const index = this._storyBlockIndex(blockKey);
    const guarded = index > 0;
    const at = raw.indexOf(STORY_SENTINEL);
    let content = raw;
    let cursor = rawCursor;
    let backspaceAtStart = false;
    if (guarded && at === 0) {
      content = raw.slice(1);
      if (Number.isInteger(rawCursor)) cursor = Math.max(0, rawCursor - 1);
    } else if (guarded && at > 0) {
      // 光标落在哨兵前面又打了字:把哨兵摘掉,照常收字
      content = raw.slice(0, at) + raw.slice(at + 1);
      if (Number.isInteger(rawCursor) && rawCursor > at) cursor = rawCursor - 1;
    } else if (guarded && at < 0) {
      const before = this._storyBlockText(blockKey);
      backspaceAtStart = before != null && raw === before;
    }
    return { blockKey, content, cursor, backspaceAtStart };
  },

  // L03-135:光标只记在 _storyCaret {blockKey, cursor, content} 一处(原 _storyTextCursor/_storySelection 只写不读,已删);
  // _storyPendingCaret 是「添加」栏取走的插入锚点,_storyFocusKey 是当前聚焦块。开/关编辑器统一由这里清
  _resetStoryCaret(caret) {
    this._storyCaret = caret ? { ...caret, content: this._storyBlockText(caret.blockKey) } : null;
    this._storyPendingCaret = null;
    this._storyFocusKey = caret ? caret.blockKey : '';
    this._storyBlurKey = '';
  },
  onStoryTextInput(e) {
    /* 光标只服务「插入变量」,记在实例上不进 data —— 每敲一个字都 setData 一次
       光标位置只为偶尔一次的插入,不值。 */
    const input = this._storyUnwrapInput(e);
    if (input.backspaceAtStart) { this._storyMergeUp(input.blockKey); return; }
    const cursor = input.cursor;
    const blockKey = input.blockKey;
    const content = input.content;
    try {
      // 文章式编辑:回车 / 粘贴多段 → 模型按行拆成相邻段落,光标跟到该落的那一段
      const keys = proEditorStory.paragraphParts(content, cursor).parts.slice(1).map(() => this._genLocalId());
      const result = this._storyCommand({
        type: 'splitParagraphs', blockKey, content, cursor: Number.isInteger(cursor) ? cursor : undefined, blockKeys: keys,
      });
      this._storyCaret = { blockKey: result.focusBlockKey, cursor: result.focusCursor, content: this._storyBlockText(result.focusBlockKey) };
      if (result.focusBlockKey !== blockKey) {
        this._storyBlurKey = blockKey;
        this._storyFocusKey = result.focusBlockKey;
        this.setData({
          'storyEditor.focusBlockKey': result.focusBlockKey,
          'storyEditor.focusCursor': result.focusCursor,
          'storyEditor.selectedBlockKey': '',
        });
        this._reflowStoryTextareas(this.data.storyEditor.chapterIndex);
      }
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '文字保存失败'));
    }
  },

  _storyMergeUp(blockKey) {
    try {
      const result = this._storyCommand({ type: 'mergeParagraphUp', blockKey });
      if (result.merged) {
        this._storyFocusKey = result.focusBlockKey;
        this._storyCaret = { blockKey: result.focusBlockKey, cursor: result.focusCursor, content: this._storyBlockText(result.focusBlockKey) };
        // 先清焦点再给,保证同一块也能重新拿到 focus + cursor
        this.setData({ 'storyEditor.focusBlockKey': '' }, () => this.setData({
          'storyEditor.focusBlockKey': result.focusBlockKey,
          'storyEditor.focusCursor': result.focusCursor,
          'storyEditor.selectedBlockKey': '',
        }));
        this._reflowStoryTextareas(this.data.storyEditor.chapterIndex);
      } else if (result.selectBlockKey) {
        this.setData({ 'storyEditor.focusBlockKey': '', 'storyEditor.selectedBlockKey': result.selectBlockKey });
      } else {
        // 什么都没变:把哨兵补回去(重设同一份 blocks 触发一次渲染)
        this._reflowStoryTextareas(this.data.storyEditor.chapterIndex);
      }
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '合并失败'));
    }
  },

  _storyBlockText(blockKey) {
    const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
    const block = chapter && (chapter.blocks || []).find((item) => item && item.key === blockKey);
    return block && block.type === 'text' ? String(block.content == null ? '' : block.content) : null;
  },

  _storyBlockIndex(blockKey) {
    const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
    return chapter && blockKey ? (chapter.blocks || []).findIndex((item) => item && item.key === blockKey) : -1;
  },

  onStoryTextFocus(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    if (this._storyFocusKey !== blockKey) this._storyBlurKey = this._storyFocusKey;
    this._storyFocusKey = blockKey;
    const content = this._storyBlockText(blockKey);
    if (!this._storyCaret || this._storyCaret.blockKey !== blockKey) {
      this._storyCaret = { blockKey, cursor: content == null ? 0 : content.length, content };
    }
    // 文章里正在写的那段不挂删除键(会压住正文);删整段 = 长按原地松手选中,或删空后自动收掉
    const height = Number(e.detail && e.detail.height) || 0;
    this.setData({ 'storyEditor.selectedBlockKey': '', 'storyEditor.kb': height > 0 ? height : this.data.storyEditor.kb },
      () => this._revealStoryInput(blockKey));
  },

  // 有格式的段平时按格式显示(textarea 画不出局部加粗);点它换成输入框,光标放到段末
  onStoryRichTap(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const content = this._storyBlockText(blockKey);
    if (content == null) return;
    this._storyFocusKey = blockKey;
    this.setData({ storyLiveKey: blockKey, 'storyEditor.focusBlockKey': blockKey, 'storyEditor.focusCursor': content.length, 'storyEditor.selectedBlockKey': '' });
  },



  // 底栏预览和提交共用章节投影，预览只传当前章。
  previewStoryChapter(e) {
    if (this.data.storyCarol) return this.openStoryPreviewPop(e);
    if (this._navigating) return;
    const { formData: form, popChapter, chapterForm } = this.data;
    const adding = popChapter && this.data.popChapterAction == 0;
    const i = adding ? form.chapters.length : Number(popChapter ? this.data.popChapterIndex : this.data.storyEditor.chapterIndex);
    const source = adding ? chapterForm : form.chapters[i];
    if (!source) return;
    const current = Object.assign({}, source, popChapter && chapterSheetPatch(chapterForm, form.productType));
    let chapter, nodes;
    try {
      const byStops = Number(form.productType) === 2 && this.data.editScope === 'FULL' && diceRun.runOf(form.journeyRules);
      chapter = this._storyPayloadChapter(byStops ? diceRun.orderChapter(current) : current, i);
      storyMoments.project(chapter, i, this._storyPickupItems(), null,
        storyMoments.usedItems(form.chapters.filter((_, at) => at !== i)));
      chapter.id = chapter.id || current._localId || this.data.draftUuid || this._genLocalId();
      const number = this.data.chapterNumbers[i] || (adding ? form.chapters.filter(c => !c.opening && !c.ending).length + 1 : 0);
      if (number && !chapter.opening && !chapter.ending) chapter.idxLabel = '第' + number + '章';
      const beats = popChapter && !adding ? this._corridorKept() : require('../utils/publish/story-corridor.js').parse(form.journeyStory).beats;
      chapter.corridorBeats = (beats || []).filter(b => this._corridorMine(b, i));
      nodes = chapter.nodes.map(n => this._storyPreviewNode(n, chapter.id));
    } catch (err) { cyToast(err.message || '请先补全本章内容'); return; }
    delete chapter.nodes;
    chapter.blocks.forEach(b => {
      if (Number.isInteger(b.nodeIndex) && nodes[b.nodeIndex]) b.nodeId = nodes[b.nodeIndex].nodeId;
    });
    const look = storyThemeLook.normalizeLook(form.look);
    Object.assign(look, storyThemeLook.chapterLook(look, i), { palette: chapter.atmospherePreset || look.palette });
    delete look.times;
    delete look.weathers;
    const data = {
      startStory: true, productType: form.productType, mode: form.productType,
      topicName: form.name, topicDesc: form.description, topicCover: form.imgUrl,
      look, diceRun: { enabled: !!this.data.diceOn }, chapters: [chapter], nodes,
      castConfig: chapter.castOn === false ? null : form.castConfig, thoughts: thoughtListOf(form.journeyRules),
    };
    this.destroyPreviewAudio();
    this._navigating = true;
    const owner = memberId(app), epoch = this._loginContinuationEpoch;
    const currentPreview = () => !this._unloaded && !this._hidden && epoch === this._loginContinuationEpoch && owner === memberId(app);
    require('../utils/publish/preview-pictures.js')(chapter.blocks, app, currentPreview, () => {
      if (!currentPreview()) { this._navigating = false; return; }
      this._openChapterPreview(data);
    });
  },

  _openChapterPreview(data) {
    wx.navigateTo({
      url: '/pages/play/index?preview=1',
      success: res => wx.nextTick(() => {
        if (this._unloaded) return;
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        const player = pages[pages.length - 1];
        // 仅向自己刚打开的隔离预览交付。页面还没就绪时走同次导航的事件通道。
        if (pages[pages.length - 2] !== this || player.route !== 'pages/play/index'
            || !player.data.isPreview || player._playDisposed || typeof player.applyPreviewData !== 'function') {
          res.eventChannel.emit('storyChapter', data);
          return;
        }
        if (data.castConfig && player._castSet && player._rememberCast) player._castSet(player._rememberCast('', data.castConfig));
        player.applyPreviewData(data);
      }),
      fail: () => cyToast('预览没有打开，请重试'),
      complete: () => { this._navigating = false; },
    });
  },

  // 只带题面与玩法类型，不把模板的完整配置、答案或比赛状态交给预览页。
  _storyPreviewNode(n, chapterId) {
    const t = Object.assign({}, n.templateInfo, (this._templateDetailsById || {})[n.templateId]);
    const parsed = advancedGameConfig.parse(t.advancedConfigJson);
    const kit = !parsed.error && require('../utils/publish/advanced-game-preview.js').buildPreviewKit(parsed.value, { title: t.title });
    return {
      nodeId: n.id || n.clientNodeKey, chapterId, name: n.name, address: n.address,
      description: n.description, imgUrl: n.imgUrl, audioUrl: n.audioUrl, hookText: n.hookText,
      gameTitle: t.title, validationMethod: t.validationMethod, hasGame: !!n.templateId,
      previewKit: kit || null, advancedConfigJson: kit ? JSON.stringify({ [kit.type]: { enabled: true } }) : '',
      question: t.questionName || t.question, questionImg: t.questionImg, questionAudio: t.questionAudio,
      options: t.options || { A: t.questionA, B: t.questionB, C: t.questionC, D: t.questionD },
      optionMedia: require('../utils/publish/option-media.js').fromJson(t.questionOptionMediaJson || t.optionMedia),
      storyText: t.storyText, storyImg: t.storyImg, duration: t.duration, hint1: t.hint1, hint2: t.hint2,
    };
  },

  // ── 玩家端弹窗预览(编辑器原型 v2 · 6):主题开始 / 章节开始 / 章节结束 / 玩法开始 / 玩法结束 / 分支选择。
  //    按主题的画面风格(formData.look)着色;底部切阶段 / 风格 / 配色只改预览自己的状态,不写回主题设置。
  //    内容只用作者已经写的东西(章节名、开场白、结语、模板名、分支),没有的就空着,不编数字。
  openStoryPreviewPop(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const look = storyThemeLook.normalizeLook(this.data.formData && this.data.formData.look);
    this._storyFocusKey = '';
    this._storyPv = { stage: STORY_PV_STAGES.some((s) => s[0] === ds.stage) ? ds.stage : 'theme', fail: false, style: look.style, palette: String((this.data.popChapter ? this.data.chapterForm : this._storyChapter() || {}).atmospherePreset || look.palette || 'DEFAULT').toUpperCase(), blockKey: ds.blockkey || '' };
    this.setData({ storyPreviewPop: this._storyPvView(), 'storyEditor.focusBlockKey': '', storySheet: '' }, () => this._renderStoryScene('pv'));
  },
  closeStoryPreviewPop() { this._cleanupStoryScene('pv'); this._storyPv = null; this.setData({ storyPreviewPop: { show: false } }); },
  onStoryPreviewStage(e) {
    if (!this._storyPv) return;
    const ds = e.currentTarget.dataset;
    this._storyPv.stage = STORY_PV_STAGES.some((s) => s[0] === ds.stage) ? ds.stage : this._storyPv.stage;
    this._storyPv.fail = !!ds.fail;
    this.setData({ storyPreviewPop: this._storyPvView() }, () => this._renderStoryScene('pv'));
  },
  onStoryPreviewLook(e) {
    if (!this._storyPv) return;
    const style = storyThemeLook.styleOf(String(e.currentTarget.dataset.style || ''));
    if (!style) return;
    this._storyPv.style = style.value;
    this.setData({ storyPreviewPop: this._storyPvView() }, () => this._renderStoryScene('pv'));
  },
  onStoryPreviewPalette(e) {
    if (!this._storyPv) return;
    const pal = String(e.currentTarget.dataset.pal || '');
    if (!storyThemeLook.PALETTES.some((p) => p[0] === pal)) return;
    this._storyPv.palette = pal;
    this.setData({ storyPreviewPop: this._storyPvView() }, () => this._renderStoryScene('pv'));
  },
  _storyPvView() {
    const pv = this._storyPv;
    const chapters = (this.data.formData && this.data.formData.chapters) || [];
    // 章节设置开着时,预览看的是正在改的这一份
    const chapterIndex = Number(this.data.popChapter ? this.data.popChapterIndex : this.data.storyEditor.chapterIndex);
    const chapter = Object.assign({}, chapters[chapterIndex], this.data.popChapter ? { name: this.data.chapterForm.name } : null);
    const blocks = chapter.blocks || [];
    const style = storyThemeLook.styleOf(pv.style) || storyThemeLook.styleOf(storyThemeLook.DEFAULT_STYLE);
    const palLabel = storyThemeLook.paletteLabel(style.value, pv.palette);   // theme-settings-1208:子类名按外观(纸名 / 天气 / 时段)
    const lookClass = this.data.storyCarol ? 'look--' + style.value.toLowerCase() + ' look-palette--' + String(pv.palette).toLowerCase()
      : storyThemeLook.lookClass({ ...storyThemeLook.normalizeLook(this.data.formData.look), style: style.value, palette: pv.palette })
        + (this.data.diceOn ? ' look-dice' : '');
    const caps = this.data.popChapter ? { open: chapter._capOpen, end: chapter._capEnd, next: chapters[chapterIndex + 1] ? '下一章 · ' + (chapters[chapterIndex + 1].name || '') : '结束主题' } : (this.data.storyCaps || { open: '', end: '', next: '结束主题' });
    const byKey = (type) => blocks.find((b) => b && b.type === type && b.key === pv.blockKey) || blocks.find((b) => b && b.type === type);
    let card = { kick: '', title: '', body: '', meta: '', cta: '', opts: [], mark: '' };
    if (pv.stage === 'theme') {
      card = { kick: '城瘾 · 城市剧情', title: String(this.data.formData.name || '').trim() || '未命名主题', body: String(this.data.formData.description || '').trim(), meta: chapters.length + ' 章 · ' + style.label, cta: '开始', opts: [], mark: '' };
    } else if (pv.stage === 'chStart') {
      card = { kick: '第 ' + (chapterIndex + 1) + ' 章', title: String(chapter.name || '').trim() || '未命名章节', body: String(caps.open || '').trim(), meta: '', cta: '进入本章', opts: [], mark: '' };
    } else if (pv.stage === 'chEnd') {
      card = { kick: '本章完成', title: String(chapter.name || '').trim() || '未命名章节', body: String(caps.end || '').trim(), meta: '', cta: caps.next || '下一章', opts: [], mark: '' };
    } else if (pv.stage === 'gStart' || pv.stage === 'gEnd') {
      const nodeBlock = byKey('node');
      const node = nodeBlock && (chapter.nodes || []).find((n) => n && n._localId === nodeBlock.nodeKey);
      const tpl = node && node.templateInfo && node.templateInfo.title ? String(node.templateInfo.title) : '';
      const name = tpl || (node && node.name ? String(node.name) : '') || '未选玩法模板';
      if (pv.stage === 'gStart') card = { kick: '玩法', title: name, body: node && node.address ? String(node.address) : '', meta: '', cta: '开始', opts: [], mark: '' };
      else card = { kick: pv.fail ? '失败' : '成功', title: pv.fail ? '再想想' : '完成', body: name === '未选玩法模板' ? '' : name, meta: '', cta: pv.fail ? '再试一次' : '继续', opts: [], mark: pv.fail ? 'close' : 'check' };
    } else {
      const branch = byKey('branch');
      const options = proEditorStory.normalizeBranchOptions(branch ? branch.options : []);
      card = { kick: '分支任务', title: String((branch && branch.content) || '').trim() || '写一个问题', body: '', meta: '', cta: '', opts: options.map((o, i) => String(o.text || '').trim() || ('选项 ' + 'ABC'[i])), mark: '' };
    }
    return {
      show: true, stage: pv.stage, fail: !!pv.fail, lookClass, styleLabel: style.label, palLabel,
      stageLabel: (STORY_PV_STAGES.find((s) => s[0] === pv.stage) || STORY_PV_STAGES[0])[1],
      cover: String(chapter.imgArr || '').split(/[,;]/).filter(Boolean)[0] || (pv.stage === 'theme' ? String(this.data.formData.imgUrl || '') : ''),
      scene: style.value + '-' + String(pv.palette || 'DEFAULT').toUpperCase(),
      sceneView: this._storySceneView(style.value, pv.palette, chapterIndex),
      card,
      stages: STORY_PV_STAGES.map((s) => ({ key: s[0], label: s[1], on: s[0] === pv.stage })),
      looks: storyThemeLook.STYLES.map((s) => ({ value: s.value, label: s.label, sw: STORY_PV_SW[s.value] || '', on: s.value === style.value })),
      palHead: lookEditor.PALETTE_HEADS[style.value],
      palettes: lookEditor.paletteRow(style.value).map((p) => ({ value: p.value, label: p.label, cls: 'look--' + style.value.toLowerCase() + ' look-palette--' + p.value.toLowerCase(), on: p.value === pv.palette })),
    };
  },

  closeStorySheet() { this.setData({ storySheet: '' }); },


  // 封面(5:2):写章节 imgArr 的第一张,其余原样保留
  pickStoryCover() {
    if (!this._storyChapter()) return;
    const guard = this._storyPickerGuard(); // L03-134:按章节 _localId、账号、编辑器仍开着核对
    app.chooseImage((res) => {
      const url = res && res[0];
      if (!url || !guard()) return;
      const chapterIndex = Number(this.data.storyEditor.chapterIndex);
      const current = (this.data.formData.chapters || [])[chapterIndex];
      const chapters = JSON.parse(JSON.stringify(this.data.formData.chapters));
      const rest = String(current.imgArr || '').split(/[,;]/).filter(Boolean).slice(1);
      chapters[chapterIndex].imgArr = [url].concat(rest).join(',');
      if (!this.data.storyCarol) this._cleanupStoryScene('main');
      this._setChapters(chapters, { storyCover: url });
    }, 1);
  },

  removeStoryCover() {
    const chapterIndex = Number(this.data.storyEditor.chapterIndex);
    const chapter = this._storyChapter();
    if (!chapter) return;
    this._pushUndo(); // L03-034:删封面和其它故事流编辑一样先留撤销快照
    const chapters = JSON.parse(JSON.stringify(this.data.formData.chapters));
    const rest = String(chapter.imgArr || '').split(/[,;]/).filter(Boolean).slice(1);
    chapters[chapterIndex].imgArr = rest.join(',');
    const nextCover = rest[0] || '';
    this._setChapters(chapters, { storyCover: nextCover }, nextCover ? undefined : () => this._renderStoryScene('main'));
  },

  // 键盘弹起时顶部插入栏贴到键盘上沿;收起后回到标题下方(textarea 关了 adjust-position,由这里接管)
  onStoryKeyboard(e) {
    const height = Math.max(0, Number(e.detail && e.detail.height) || 0);
    if (height !== this.data.storyEditor.kb) this.setData({ 'storyEditor.kb': height },
      () => this._revealStoryInput(this._storyFocusKey));
  },

  _revealStoryInput(key) {
    const kb = this.data.storyEditor.kb;
    if (this.data.storyCarol || !key || !kb || !wx.createSelectorQuery) return;
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const edge = win.windowHeight - kb - 8;
    if (!(edge > 0)) return;
    const top = this._storyScrollNow || 0;
    wx.createSelectorQuery().select('#sb-' + key).boundingClientRect().exec(res => {
      const box = res && res[0];
      if (!box || box.bottom <= edge || this._unloaded || this._hidden || this.data.storyDrag.key ||
          this._storyFocusKey !== key || this.data.storyEditor.kb !== kb || this._storyScrollNow !== top) return;
      // 超过一屏的段落不能拿段尾当光标，否则点段首会直接跳到末尾。
      if (box.height >= edge && box.top < edge) return;
      this.setData({ storyScrollTop: Math.ceil(top + box.bottom - edge) });
    });
  },

  _storyInsertAnchor() {
    const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
    const blocks = (chapter && chapter.blocks) || [];
    const caret = this._storyCaret;
    if (caret) {
      const at = this._storyBlockIndex(caret.blockKey);
      if (at >= 0) return { caret, index: at + 1 };
      if (Number.isInteger(caret.index)) return { caret: null, index: Math.max(0, Math.min(blocks.length, caret.index)) };
    }
    const selected = this._storyBlockIndex(this.data.storyEditor.selectedBlockKey);
    return { caret: null, index: selected >= 0 ? selected + 1 : blocks.length };
  },

  // 顶部「添加」栏(编辑器原型 v2):段落 / 图片(图片组)/ 音频 / 玩法 / 分支 / 分割线,都插到光标处
  // (光标在段中就把这段拆开),没有光标就插在选中块之后,再没有就插到文末。
  // 「玩法」= 插一个节点块并打开已通过的节点弹窗(名称 / 地点 / 玩法模板 / 到达与引导 / 照片);开局章只能放故事玩法。
  onStoryAdd(e) {
    if (!this.data.storyCarol && this.data.popChapterNodes) return;
    const kind = e.currentTarget.dataset.kind;
    const anchor = this._storyInsertAnchor();
    const dataset = { currentTarget: { dataset: { index: anchor.index } } };
    this._storyPendingCaret = anchor.caret;
    this._storyCaret = null;
    if (kind === 'text') {
      this._pushUndo();
      this.insertStoryTextAt(dataset);
      this._storyUndoBar('已添加段落');
    } else if (kind === 'divider' || kind === 'audio') {
      this._pushUndo();
      if (this._insertStoryMedia(kind, anchor.index, kind === 'audio' ? { url: '' } : {})) this._storyUndoBar(kind === 'audio' ? '已添加音频' : '已添加分割线');
    } else if (kind === 'line') {
      // 对白:先问「谁在说话」,选完才落块(旁白 = 普通段落)
      this._storyAddAt = anchor.index;
      this.chooseStorySpeaker();
    } else if (kind === 'gallery' || kind === 'more') {
      this._storyAddAt = anchor.index;
      if (kind === 'more' && !this.data.storyCarol && this.data.editScope === 'FULL') {
        const rows = [];
        this._storyChapter().blocks.forEach((b, i, blocks) => {
          if (storyMoments.canInsert(blocks, i)) rows.push({ key: b.key, index: i, number: rows.length + 1, label: (rows.length + 1) + ' · ' + b.content.trim().slice(0, 32) });
        });
        const row = rows.filter(r => r.index < anchor.index).pop() || rows[0];
        this.setData({ storySheet: kind, pickupParagraphs: rows, pickupParagraph: row || null });
      } else this.setData({ storySheet: kind });
    } else if (kind === 'branch') {
      this._pushUndo();
      const key = this._insertStoryMedia('branch', anchor.index, {});
      if (key) {
        const inserted = (((this._storyChapter() || {}).blocks) || []).some((b) => b && b.type === 'branch' && b.key === key);
        this._storyUndoBar('已添加分支任务');
        if (inserted) this.openStoryBranch({ currentTarget: { dataset: { blockkey: key } } });
      }
    } else if (kind === 'image') {
      this.insertStoryImageAt(dataset);
    } else if (kind === 'node' || kind === 'game') {
      const chapter = this._storyChapter();
      if (kind === 'game' || (chapter && chapter.opening) || (!this.data.storyCarol && !this.data.storyPendingMaterialLocalId)) {
        this.insertStoryGameAt(dataset);
      } else this.insertStoryNodeAt(dataset);
    }
  },

  // 图片组:选完版式落一组空格(光标 / 选中块之后),再逐格选图
  onStoryGalleryLayout(e) {
    const n = proEditorStory.galleryLayoutOf(e.currentTarget.dataset.n);
    const index = Number.isInteger(this._storyAddAt) ? this._storyAddAt : (((this._storyChapter() || {}).blocks) || []).length;
    this._storyAddAt = null;
    this.setData({ storySheet: '' });
    this._pushUndo();
    if (this._insertStoryMedia('gallery', index, { layout: n })) this._storyUndoBar('已添加图片');
  },
  chooseStorySpeaker(e) {
    if (e && this.data.storyEditor.preview) return;
    if (e && (this.data.storyCarol || (this.data.castOn && this._storyChapter().castOn !== false))) {
      return this.onStoryLineSpeakerTap(e);
    }
    this._openSpeakerSheet(e ? e.currentTarget.dataset.blockkey : '');
    if (!this.data.storyCarol && (!this.data.castOn || this._storyChapter().castOn === false)) {
      this.setData({ storySpeakers: storyCast.speakerOptions(null) });
    }
  },
  // 「更多」:九宫格 = 9 格图片组;相册 = 先选一张再落块(空相册存不进去);分割线直接落
  onStoryMorePick(e) {
    const kind = e.currentTarget.dataset.kind;
    if (kind === 'grid9') { this.onStoryGalleryLayout({ currentTarget: { dataset: { n: 9 } } }); return; }
    const index = Number.isInteger(this._storyAddAt) ? this._storyAddAt : (((this._storyChapter() || {}).blocks) || []).length;
    const current = this._storyPickerGuard();
    this._storyAddAt = null;
    this.setData({ storySheet: '' });
    if (kind === 'divider') {
      this._pushUndo();
      if (this._insertStoryMedia('divider', index, {})) this._storyUndoBar('已添加分割线');
      return;
    }
    app.chooseImage((res) => {
      const url = res && res[0];
      if (!url || !current()) return;
      this._pushUndo();
      if (this._insertStoryMedia('dream', index, { title: '相册', images: [{ url, line: '' }] })) this._storyUndoBar('已添加相册');
    }, 1);
  },
  fillStoryGalleryCell(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const index = Number(e.currentTarget.dataset.index);
    const chapter = this._storyChapter();
    if (!chapter) return;
    const chapterId = chapter._localId;
    app.chooseImage((res) => {
      const url = res && res[0];
      const current = this._storyChapter();
      if (!url || this._unloaded || !current || current._localId !== chapterId) return;
      try { this._storyCommand({ type: 'fillGalleryCell', blockKey, index, url }); }
      catch (error) { cyToast(app.getRequestErrorMessage(error, '选图失败')); }
    }, 1);
  },
  onStoryGalleryCaptionInput(e) {
    try { this._storyCommand({ type: 'editGalleryCaption', blockKey: e.currentTarget.dataset.blockkey, altText: e.detail.value }); }
    catch (error) { cyToast(app.getRequestErrorMessage(error, '修改说明失败')); }
  },

  // 章节开始 / 结束卡的话:开场白 / 结语
  onStoryCapInput(e) {
    try { this._storyCommand({ type: 'setChapterCap', cap: e.currentTarget.dataset.cap, content: e.detail.value }); }
    catch (error) { cyToast(app.getRequestErrorMessage(error, '保存失败')); }
  },

  // 分支任务弹窗:问题 / 2 到 3 条分支 / 去向
  openStoryBranch(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const block = (((this._storyChapter() || {}).blocks) || []).find((b) => b && b.key === blockKey && b.type === 'branch');
    if (!block) return;
    const options = proEditorStory.normalizeBranchOptions(block.options);
    this.setData({ storySheet: 'branch', storyBranchTos: this._storyBranchTos(), storyBranch: { blockKey, content: String(block.content || ''), options } });
    this._refreshBranchTrust(options);
  },
  _storyBranchCommand(patch) {
    const blockKey = this.data.storyBranch.blockKey;
    try {
      this._storyCommand(Object.assign({ type: 'updateBranch', blockKey }, patch));
      const block = (((this._storyChapter() || {}).blocks) || []).find((b) => b && b.key === blockKey);
      if (block) {
        const options = proEditorStory.normalizeBranchOptions(block.options);
        this.setData({ storyBranch: { blockKey, content: String(block.content || ''), options } });
        this._refreshBranchTrust(options);
      }
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '修改分支失败'));
    }
  },
  onStoryBranchQuestion(e) { this._storyBranchCommand({ content: e.detail.value }); },
  onStoryBranchOptionText(e) { this._storyBranchCommand({ option: { index: Number(e.currentTarget.dataset.i), text: e.detail.value } }); },
  onStoryBranchTo(e) { this._storyBranchCommand({ option: { index: Number(e.currentTarget.dataset.i), to: e.currentTarget.dataset.to } }); },
  addStoryBranchOption() { this._storyBranchCommand({ addOption: true }); },
  removeStoryBranchOption(e) { this._storyBranchCommand({ removeOption: Number(e.currentTarget.dataset.i) }); },

  // 点文末空白:最后一块是段落就把光标放到它末尾,否则在文末起一段新的
  onStoryTailTap() {
    const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
    const blocks = (chapter && chapter.blocks) || [];
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'text') {
      const len = String(last.content == null ? '' : last.content).length;
      this.setData({ 'storyEditor.focusBlockKey': '' }, () => this.setData({
        'storyEditor.focusBlockKey': last.key, 'storyEditor.focusCursor': len,
      }));
      return;
    }
    this.insertStoryTextAt({ currentTarget: { dataset: { index: blocks.length } } });
  },

  onStoryScroll(e) {
    this._storyScrollNow = Number(e.detail && e.detail.scrollTop) || 0;
  },

  // ── 拖拽排序(正文段除外:l-editor2 业主「正文不能拖」,段落只作落点 / 被拆开的宿主)。长按块或右侧把手 → 这里量一次几何、拿起(震一下);
  //    之后的跟手、让位、贴边滚动全在渲染层 utils/wxs/story-drag.wxs,不逐帧 setData;
  //    跨过一格回调 onStoryDragSlot(轻震),松手回调 onStoryDragDrop(改顺序,再震一下)。
  onStoryDragArm(e) {
    const ds = e.currentTarget.dataset;
    const blockKey = ds.blockkey;
    const from = Number(ds.index);
    if (!blockKey || this.data.storyDrag.key) return;
    // 正在写的那段不拿起:长按留给系统选字;没在写的段落和别的块一样,长按就能拖
    const armed = ((this._storyChapter() || {}).blocks || [])[from];
    if (!armed || armed.key !== blockKey || (this._storyArming && this._storyArming.key === blockKey) || (armed.type === 'text' && this._storyFocusKey === blockKey)) return;
    if (this._storyFocusKey && wx.hideKeyboard) wx.hideKeyboard({ fail() {} });
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || {};
    const startY = Number(touch.clientY != null ? touch.clientY : (e.detail && e.detail.y)) || 0;
    const startScroll = this._storyScrollNow || 0;
    const arming = { key: blockKey, released: false };
    this._storyArming = arming;
    wx.createSelectorQuery()
      .selectAll('.story-article .story-block').boundingClientRect()
      .select('.story-editor__scroll').boundingClientRect()
      .select('.story-editor__scroll').scrollOffset()
      .exec((res) => {
        if (this._storyArming !== arming) return;
        this._storyArming = null;
        if (this._unloaded) return; // L03-142:量尺寸是异步的,离开后不再拿起这块
        const rects = (res && res[0]) || [];
        const area = (res && res[1]) || { top: 0, bottom: 0, height: 0 };
        const offset = (res && res[2]) || {};
        if (!rects[from]) return;
        const scrollTop = Number.isFinite(offset.scrollTop) ? offset.scrollTop : startScroll;
        const max = Math.max(0, (Number(offset.scrollHeight) || 0) - (Number(area.height) || (area.bottom - area.top) || 0));
        // 拖进段落拆段(l-editor):每块是不是可以从中间拆开的正文段、字数、句子边界,一并交给渲染层
        const blocks = (this._storyChapter() || {}).blocks || [];
        const bounds = blocks.map((b) => (b && b.type === 'text' && proEditorStory.canSplitParagraphs(b) && b.key !== blockKey)
          ? proEditorStory.sentenceBoundaries(b.content) : []);
        const geo = {
          trackRelease: !this.data.storyCarol, key: blockKey, from, y: startY, st: scrollTop, vt: area.top, vb: area.bottom, max,
          top: rects.map((r) => Math.round(r.top)), h: rects.map((r) => Math.round(r.height)),
          kind: bounds.map((list) => (list.length ? 'p' : '')),
          len: blocks.map((b) => String((b && b.content) || '').length),
          bounds,
        };
        if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
        if (arming.released) { // 量完之前手已经松开:等于原地松手
          this.setData({ 'storyEditor.selectedBlockKey': blockKey });
          return;
        }
        this._storyDragSlotAt = 0;
        this.setData({
          storyDrag: { key: blockKey, geo: JSON.stringify(geo), epoch: this.data.storyDrag.epoch, split: null },
          'storyEditor.selectedBlockKey': '',
        });
      });
  },

  onStoryTouchRelease(arg) {
    if (arg && arg.cancelled && !this.data.storyCarol) {
      this._storyArming = null;
      const drag = this.data.storyDrag;
      if (drag && drag.key) this.setData({ storyDrag: { key: '', geo: '', epoch: drag.epoch + 1, split: null } });
      return;
    }
    if (this._storyArming) this._storyArming.released = true;
  },

  // 跨过一格:轻震(合并 60ms 内的连续跨格,快速甩过去不连震)
  onStoryDragSlot() {
    const now = Date.now();
    if (now - (this._storyDragSlotAt || 0) < 60) return;
    this._storyDragSlotAt = now;
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
  },

  // 拖到一段正文中间:渲染层算好「第几块 · 第几个字之后」,这里把那一段临时渲染成「上半 · 槽 · 下半」;
  // index:-1 = 手指离开了段落中间,复原。换一次落点才来一次,不逐帧。
  onStoryDragSplit(arg) {
    const split = arg || {};
    if (!this.data.storyDrag.key) return;
    const index = Number(split.index);
    const blocks = (this._storyChapter() || {}).blocks || [];
    const host = blocks[index];
    if (!(index >= 0) || !host || host.type !== 'text') {
      if (this.data.storyDrag.split) this.setData({ 'storyDrag.split': null });
      return;
    }
    const text = String(host.content == null ? '' : host.content);
    const at = Number(split.at);
    const current = this.data.storyDrag.split;
    if (current && current.key === host.key && current.at === at) return;
    this.setData({ 'storyDrag.split': { key: host.key, at, a: text.slice(0, at), b: text.slice(at), h: Math.max(0, Number(split.h) || 0) } });
    this.onStoryDragSlot();
  },

  // 贴边自动滚屏:渲染层每两帧报一次目标 scrollTop;和 data 里已有的值相同就不写
  onStoryDragScroll(arg) {
    if (arg && arg.key && arg.key !== this.data.storyDrag.key) return;
    const top = Math.max(0, Number(arg && arg.scrollTop) || 0);
    this._storyScrollNow = top;
    if (this.data.storyScrollTop === top) return;
    this.setData({ storyScrollTop: top });
  },

  onStoryDragDrop(arg) {
    const drag = arg || {};
    const key = this.data.storyDrag.key;
    if (!key || drag.key !== key) return;
    const reset = { key: '', geo: '', epoch: this.data.storyDrag.epoch + 1, split: null };
    if (Number.isFinite(Number(drag.scrollTop))) this._storyScrollNow = Number(drag.scrollTop);
    const scrollTop = this._storyScrollNow || 0;
    if (wx.vibrateShort) wx.vibrateShort({ type: 'medium' });
    const split = drag.split && Number.isInteger(Number(drag.split.index)) && Number(drag.split.index) >= 0 ? drag.split : null;
    if (!split && (drag.to === drag.from || !Number.isInteger(drag.to))) {
      // 原地松手 = 选中(显示删除键),与改版前「长按选中」一致
      this.setData({ storyDrag: reset, storyScrollTop: scrollTop, 'storyEditor.selectedBlockKey': key });
      return;
    }
    try {
      this._pushUndo();
      if (split) {
        // 拖进段落中间:在句子之间把那一段拆成两段,被拖的块落在中间
        const blocks = (this._storyChapter() || {}).blocks || [];
        const host = blocks[Number(split.index)];
        if (!host) throw new Error('未找到要插入的段落');
        const result = this._storyCommand({ type: 'moveBlockInto', blockKey: key, targetKey: host.key, at: Number(split.at), tailKey: this._genLocalId() },
          { storyDrag: reset, storyScrollTop: scrollTop, 'storyEditor.selectedBlockKey': key });
        this._storyUndoBar('已插到第 ' + (result.hostIndex + 1) + ' 段中间，段落拆成两段');
        return;
      }
      this._storyCommand({ type: 'moveBlock', blockKey: key, index: drag.to }, { storyDrag: reset, storyScrollTop: scrollTop, 'storyEditor.selectedBlockKey': key });
      this._storyUndoBar('已移到第 ' + (drag.to + 1) + ' 位');
    } catch (error) {
      this.setData({ storyDrag: reset, storyScrollTop: scrollTop });
      cyToast(app.getRequestErrorMessage(error, '移动失败'));
    }
  },

  // 底部「已移到… / 撤销」条(编辑器原型 v2):每次移动、插入、删除、拆段后出现 5 秒,点撤销回到上一步。
  // 撤销走页面共用的 _undoStack(上限 UNDO_CAP = 20 步),所以调用方先 _pushUndo 再改。
  _storyUndoBar(text, canUndo) {
    clearTimeout(this._storyUndoTimer);
    this.setData({ storyUndo: { show: true, text: String(text || ''), canUndo: canUndo !== false && !!(this._undoStack && this._undoStack.length) } });
    this._storyUndoTimer = setTimeout(() => { if (!this._unloaded) this.setData({ 'storyUndo.show': false }); }, 5000);
  },
  // L03-153:撤销回写(formData/统计)与故事流派生态合成一次 setData
  undoStoryStep() {
    if (!this.data.storyCarol && !(this.data.storyUndo.show && this.data.storyUndo.canUndo)) return;
    if (!this._undoStack || !this._undoStack.length) return;
    this._collectSetData(() => this._undoStoryStepBatched());
  },
  _undoStoryStepBatched() {
    let caret = this._undoStack[this._undoStack.length - 1].storyCaret;
    this.undo();
    if (!this.data.storyCarol) {
      if (caret && this._storyBlockIndex(caret.blockKey) < 0) caret = null;
      this._resetStoryCaret(caret);
    }
    const chapter = this._storyChapter() || {};
    const derived = this._storyDerived(chapter);
    this.setData({
      storyDrag: { key: '', geo: '', epoch: ((this.data.storyDrag && this.data.storyDrag.epoch) || 0) + 1, split: null },
      'storyEditor.focusBlockKey': caret ? caret.blockKey : '', 'storyEditor.selectedBlockKey': '',
      ...(caret ? { 'storyEditor.focusCursor': caret.cursor } : {}),
      storySegs: derived.storySegs, storyListNo: derived.storyListNo, storyCover: derived.storyCover, storyScene: derived.storyScene, storySceneView: derived.storySceneView,
      storyCaps: derived.storyCaps, storyGalleryCells: derived.storyGalleryCells, storyBranchToLabel: derived.storyBranchToLabel,
    }, () => this._renderStoryScene('main'));
    this._storyUndoBar('已撤销', false);
  },


  // 文字块删除:2026-08-10 用户定「直接手动键盘删除就行」,所以页面上不再挂红色
  // 「删除文字块」按钮 —— 一个块的内容全删光,它本身就该消失,再让人点一次按钮 +
  // 确认一次弹窗是三步做一件事。
  // ⚠️ 判空必须在 blur 而不是 input:input 里一路退格,退到最后一个字时块当场被移除,
  // 光标连同 textarea 一起消失,人还在按退格 —— 相当于输入中途把编辑器抽走。
  // ⚠️ 也不弹二次确认:内容已经是空的,没有什么可丢的。
  // 选中态:✕ 只在选中的块上出现(用户 2026-08-10 定「选中的时候再出现」)。
  // 2026-11-09 文章式编辑:长按 = 拿起拖动;长按后原地松手 = 选中(见 onStoryDragEnd)。
  // 单击节点块仍然是"打开节点弹窗",那是主路径,不能被选中抢走。

  // ✕ 删文字块。内容为空时 blur 会自己删掉(见 onStoryTextBlur),这里管的是
  // 「写了字但整段不要了」—— 有内容才值得二次确认。
  removeStoryText(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const remove = () => {
      try {
        this._pushUndo();
        this._storyCommand({ type: 'removeText', blockKey }, { 'storyEditor.selectedBlockKey': '' });
        this._storyUndoBar('已删除段落');
      } catch (error) {
        cyToast(app.getRequestErrorMessage(error, '删除失败'));
      }
    };
    if (!this.data.storyCarol) return remove();
    modal.show({
      title: '删除这段文字？',
      content: '前后的文字块会保持原样，不会自动合并。',
      success: (res) => { if (res.confirm) remove(); },
    });
  },

  onStoryTextBlur(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const blocks = ((this.data.formData.chapters[this.data.storyEditor.chapterIndex] || {}).blocks) || [];
    const block = blocks.filter((b) => b && b.key === blockKey)[0];
    if (this._storyFocusKey === blockKey) this._storyFocusKey = '';
    if (this.data.storyEditor.focusBlockKey === blockKey || this.data.storyLiveKey === blockKey) this.setData({ 'storyEditor.focusBlockKey': '', storyLiveKey: '' });
    if (!block || block.type !== 'text') return;
    // 点顶部插入栏会先让输入框失焦:这里记下光标,插入就落在它上面(块被删掉时退回它原来的位置)
    const blurRaw = String(e.detail && e.detail.value != null ? e.detail.value : '');
    const blurCursor = Number(e.detail && e.detail.cursor) - (blurRaw.charAt(0) === STORY_SENTINEL ? 1 : 0);
    // 只忽略切段时明确被替换的焦点，程序设置焦点并不代表新段已经收到 focus。
    const late = !this.data.storyCarol && this._storyBlurKey === blockKey && this._storyFocusKey !== blockKey;
    if (late) this._storyBlurKey = '';
    else this._storyCaret = {
      blockKey,
      cursor: Number.isInteger(blurCursor) ? blurCursor : String(block.content == null ? '' : block.content).length,
      content: String(block.content == null ? '' : block.content),
      index: blocks.indexOf(block),
    };
    if (String(block.content == null ? '' : block.content).trim() !== '') {
      if (this.data.storyEditor.selectedBlockKey === blockKey) {
        this.setData({ 'storyEditor.selectedBlockKey': '' });
      }
      return;
    }
    try {
      this._storyCommand({ type: 'removeText', blockKey }, { 'storyEditor.selectedBlockKey': '' });
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '删除失败'));
    }
  },

  editStoryNode(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const chapterIndex = Number(this.data.storyEditor.chapterIndex);
    const chapter = (this.data.formData.chapters || [])[chapterIndex];
    const block = chapter && (chapter.blocks || []).find(item => item.key === blockKey);
    const nodeIndex = chapter && (chapter.nodes || []).findIndex(item => item._localId === (block && block.nodeKey));
    if (!chapter || !block || nodeIndex < 0) return;
    this.showEditNodes({ currentTarget: { dataset: { chapterindex: chapterIndex, nodeindex: nodeIndex } } });
  },

  removeStoryNode(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    if (!this.data.storyCarol) return this._removeStoryNodeNow(blockKey);
    modal.show({
      title: '确认删除节点',
      content: '删除后 5 秒内可以撤销，过后不可恢复。',
      success: (res) => {
        if (res.confirm) this._removeStoryNodeNow(blockKey);
      },
    });
  },

  _appendPendingRemoval(removal) {
    // L03-148:快照只在内存里、唯一写入方就是这里,形状恒为 {removals, route};旧形状兼容分支已删
    const current = this._pendingUndoSnapshot;
    const removals = current && Array.isArray(current.removals) ? current.removals.slice() : [];
    this._pendingUndoSnapshot = {
      removals: removals.concat([removal]),
      route: removals.length && current.route ? current.route : {
        mode: this.data.formData.routeMode,
        json: this.data.formData.routeGraphJson,
        graph: JSON.parse(JSON.stringify(this._routeGraph)),
      },
    };
  },

  // L03-037:删一个故事节点 = 章节、绑定、规则引用、路线、撤销条,合成一次 setData;
  // try 放在合批里面,中途抛错时已写的部分照样送到渲染层
  _removeStoryNodeNow(blockKey) {
    this._collectSetData(() => this._removeStoryNodeBatched(blockKey));
  },
  _removeStoryNodeBatched(blockKey) {
    const previousRouteNodes = this._routeNodes();
    try {
      const result = this._storyCommand({ type: 'removeNode', blockKey }, {
        popChapterNodes: false,
        popChapterNodesAction: 0,
        'storyEditor.selectedBlockKey': '',
        pendingUndo: { show: true, materialLocalId: '', text: '节点已删除' },
      });
      const removed = result.removed;
      // ⚠️ 2026-08-11:removeNode 改真删后,removed 里【不再有 material】(不留影子副本)。
      // 这里原先还在读 removed.material._localId —— 上一轮改命令时漏改的调用方,
      // 结果是:_storyCommand 已经把节点删掉并落盘,下一行才抛 TypeError,被本函数外层
      // 那个 try 吞成一句英文报错 toast,而后面的 setTimeout 根本没跑 ⇒
      // 「节点已经删了、提示却说出错、撤销条永远挂在屏幕上」。
      // 撤销认的是 node._localId,materialLocalId 只是提示条上的标识,同源即可。
      const removalSnapshot = {
        chapterLid: result.draft.chapter._localId,
        blockIndex: removed.blockIndex,
        block: removed.block,
        node: removed.node,
        binding: this._removeNodeTemplateBinding(removed.node),
        ruleRefs: this._removeNodeRuleRefs(removed.node),
      };
      this._appendPendingRemoval(Object.assign({ kind: 'story' }, removalSnapshot));
      this._realignStoryRouteGraph(previousRouteNodes);
      this._pruneRouteGraphToCurrentNodes();
      this._commitNodeRouteEdit();
      this.setData({ 'pendingUndo.materialLocalId': removed.node._localId });
      if (this._pendingUndoTimer) clearTimeout(this._pendingUndoTimer);
      this._pendingUndoTimer = setTimeout(() => {
        this._pendingUndoTimer = null;
        this._pendingUndoSnapshot = null;
        this.setData({ pendingUndo: { show: false, materialLocalId: '', text: '' } });
      }, 5000);
      if (this._pendingUndoTimer && typeof this._pendingUndoTimer.unref === 'function') {
        this._pendingUndoTimer.unref();
      }
      cyToast(removalSnapshot.ruleRefs && removalSnapshot.ruleRefs.note ? '节点已删除，' + removalSnapshot.ruleRefs.note : '节点已删除');
    } catch (error) {
      cyToast(app.getRequestErrorMessage(error, '删除失败'));
    }
  },



  onTapPrimaryStarter() {
    const policy = proEditorPolicy.evaluateProfessionalDraft({
      formData: this.data.formData,
      clubId: this.data.formData && this.data.formData.clubId,
      pendingMaterials: this.data.pendingMaterials,
      categoryIds: this.data.selectedCategoryIds,
    });
    const action = this.data.starterAction || policy.starterAction;
    if (!action) return;
    // 2026-09-05 用户裁决:三条起点收敛成同一颗「创建章节」——
    // 原来的三个起手动作(写第一章 / 添加第一个地点 / 添加第一个探索节点)落点其实是同一个:
    // 都要先有章节。三句话只是把同一件事说了三遍,反而让人以为选错起点就走不通。
    //
    // ⚠️ 只统一「按钮文案与第一步」,后面那一步照旧按模式分 —— 建完章节把人带到能干活的地方:
    //   城市定向:confirmChapter 内部会打开故事流(cityStoryFlow 分支),这里不用再管;
    //   自由探索:没有故事流,沿用 2026-08-20 的拍板,直接把节点弹窗开在第 1 章上,
    //            否则建完章节人停在一张空章节卡前,不知道下一步点哪。
    // startClubPlaceCapture 没删:待编排区的「继续录入地点」还在用它。
    const hadChapters = (this.data.formData.chapters || []).length > 0;
    this._createChapterDirect();
    if (Number(this.data.formData.productType) !== 1 && !hadChapters) {
      this.showAddNode({ currentTarget: { dataset: { chapterIndex: 0 } } });
    }
  },

  _emptyNodesForm() {
    return {
      name: '', subtitle: '', description: '', address: '', longitude: '', latitude: '',
      imgUrl: '', nodeTime: 30, showTemplate: false, templateId: 0, templateInfo: {},
      templateName: '', businessTime: '', sortID: 1, hookText: '', cardHookLong: '',
      fragmentText: '',
    };
  },


  onNodeNameInput(e) {
    this.setData({ 'nodesForm.name': e.detail.value });
  },

  editPendingMaterial(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const localId = ds.localid || ds.localId;
    const material = (this.data.pendingMaterials || []).find(item => item._localId === localId);
    if (!material) {
      cyToast('未找到待编排素材');
      return;
    }
    const pendingNode = proEditorMaterials.nodeFromMaterial(material, 1);
    this._inlineEdit = null; // L03-034
    this._editTargetChapterLid = '';
    this._editingPendingLocalId = localId;
    this._nodeDraftDestination = 'pending';
    this.setData({
      popChapterNodes: true,
      popChapterNodesAction: 0,
      nodeSheetView: 'detail',
      editTargetNodeLid: '',
      nodesForm: pendingNode,
    });
    this._openNodeBinding(pendingNode);
  },

  _savePendingMaterial(material, message) {
    const pending = (this.data.pendingMaterials || []).slice();
    const index = pending.findIndex(item => item._localId === material._localId);
    if (index >= 0) pending[index] = material;
    else pending.push(material);
    this._nodeDraftDestination = 'formal';
    this._editingPendingLocalId = '';
    this.setData({
      pendingMaterials: pending,
      popChapterNodes: false,
      popChapterNodesAction: 0,
      nodeSheetView: 'detail',
      nodesForm: this._emptyNodesForm(),
    });
    this.updateAllStatistics();
    if (message) cyToast(message);
  },

  removePendingMaterial(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const localId = ds.localid || ds.localId;
    const material = (this.data.pendingMaterials || []).find(item => item._localId === localId);
    if (!material) return;
    modal.show({
      title: '删除这个素材？',
      content: '素材尚未进入正式章节，删除后无法恢复。',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({
          pendingMaterials: (this.data.pendingMaterials || []).filter(item => item._localId !== localId),
        });
        this.updateAllStatistics();
      },
    });
  },

  // retry:快照读回后自动把原动作再跑一次(L03-149);多次点按只留最后一次,读失败不重跑
  _canAddFormalNodes(retry) {
    if (!roleGuard.hasSnapshot()) {
      // 快照没拿到(比如部署重启窗口里 /api/role/info 回了 502)就顺手重拉一次 ——
      // 不重拉的话这句「稍候重试」是假的:重试多少次都一样,作者只能退出页面,弹层里配好的玩法白配。
      this._formalNodeRetry = typeof retry === 'function' ? retry : null;
      roleGuard.load(() => {
        const again = this._formalNodeRetry;
        this._formalNodeRetry = null;
        if (again && !this._unloaded && roleGuard.hasSnapshot()) again();
      });
      cyToast('权限加载中，请稍候重试');
      return false;
    }
    return true; // 节点数量不限；上面只确认身份权限已加载。
  },

  arrangePendingIntoChapter(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const localId = ds.localid || ds.localId;
    const chapterIndex = Number(e && e.detail && e.detail.value);
    const pending = (this.data.pendingMaterials || []).slice();
    const materialIndex = pending.findIndex(item => item._localId === localId);
    const chapters = JSON.parse(JSON.stringify((this.data.formData && this.data.formData.chapters) || []));
    const material = pending[materialIndex];
    const chapter = chapters[chapterIndex];
    if (!material || !chapter) {
      cyToast('未找到素材或章节');
      return;
    }
    if (!proEditorPolicy.hasUsableCoords(material)) {
      cyToast('请先补齐有效地点坐标');
      this.editPendingMaterial({ currentTarget: { dataset: { localid: localId } } });
      return;
    }
    if (Number(this.data.formData.productType) === 1) {
      this.setData({ storyPendingMaterialLocalId: localId });
      this.openStoryEditor({ currentTarget: { dataset: { index: chapterIndex } } });
      cyToast(proEditorPolicy.hasRealStory(chapter)
          ? '请点击目标缝插入节点' : '请先添加文字，再点击目标缝插入节点');
      return;
    }
    const issue = proEditorMaterials.arrangementIssue({
      productType: this.data.formData.productType,
      chapter,
      material,
    });
    if (issue) {
      cyToast(issue.message);
      if (issue.field === 'chapterStory') {
        this.showEditChapter({ currentTarget: { dataset: { index: chapterIndex } } });
      } else {
        this.editPendingMaterial({ currentTarget: { dataset: { localid: localId } } });
      }
      return;
    }
    if (!this._canAddFormalNodes(() => this.arrangePendingIntoChapter(e))) return;
    chapter.nodes = chapter.nodes || [];
    chapter.nodes.push(proEditorMaterials.nodeFromMaterial(material, chapter.nodes.length + 1));
    pending.splice(materialIndex, 1);
    this._pushUndo();
    this._setChapters(chapters, { pendingMaterials: pending });
    this.updateAllStatistics();
    cyToast.success('已放入' + (chapter.name || '章节'));
  },

  createChapterForPending(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const localId = ds.localid || ds.localId;
    const material = (this.data.pendingMaterials || []).find(item => item._localId === localId);
    if (!material) return;
    if (!proEditorPolicy.hasUsableCoords(material)) {
      cyToast('请先补齐有效地点坐标');
      this.editPendingMaterial({ currentTarget: { dataset: { localid: localId } } });
      return;
    }
    // 2026-08-20:归章同样不弹窗,直接落「第N章」并把素材归入
    this._createChapterDirect(localId);
  },

  _scheduleClubPoiContinuation(callback) {
    setTimeout(callback, 80);
  },

  startClubPlaceCapture() {
    if (this._unloaded || this._clubPlaceCaptureActive) return;
    this._clubPlaceCaptureActive = true;
    this._pickNextClubPlace();
  },

  _pickNextClubPlace() {
    if (!this._clubPlaceCaptureActive || this._unloaded) return;
    pickLocation({
      onPick: (poi) => {
        if (!this._clubPlaceCaptureActive || this._unloaded) return;
        const node = this._emptyNodesForm();
        node._localId = this._genLocalId();
        node.name = poi.name || '';
        node.address = poi.address || poi.name || '';
        node.longitude = poi.longitude;
        node.latitude = poi.latitude;
        const material = proEditorMaterials.materialFromNode(node, 'place');
        const pending = (this.data.pendingMaterials || []).concat([material]);
        this.setData({ pendingMaterials: pending });
        this.updateAllStatistics();
        cyToast('已录入地点，可继续添加');
        this._scheduleClubPoiContinuation(() => this._pickNextClubPlace());
      },
      onCancel: () => { this._clubPlaceCaptureActive = false; },
      onFail: (error) => {
        if (error && (error.code === 'POI_COORDS_MISSING' || error.code === 'POI_CITY_ONLY')) {
          this._scheduleClubPoiContinuation(() => this._pickNextClubPlace());
        } else {
          this._clubPlaceCaptureActive = false;
        }
      },
    });
  },


  _commitInlineNodeAt(chapterIndex, nodeIndex, updates) {
    const ci = Number(chapterIndex);
    const ni = Number(nodeIndex);
    if (isNaN(ci) || isNaN(ni)) return false;
    const chapters = JSON.parse(JSON.stringify(this.data.formData.chapters || []));
    const chapter = chapters[ci];
    if (!chapter || !Array.isArray(chapter.nodes) || !chapter.nodes[ni]) {
      cyToast('未找到节点，请重试');
      return false;
    }
    const node = chapter.nodes[ni];
    Object.assign(node, updates);
    if (!node.description) {
      node.description = node.name || node.address || '';
    }
    chapter.nodes[ni] = node;
    chapters[ci] = chapter;
    this._inlineEdit = { chapterIndex: ci, nodeIndex: ni }; // L03-034:只作回调身份守卫,不渲染,不进 data
    const extra = { selectedNodeLid: node._localId };
    // 抽屉开着且正编辑这个节点时才同步抽屉表单;行内改照片/定位不必整份回传 nodesForm
    if (this.data.popChapterNodes && this.data.editTargetNodeLid === node._localId) extra.nodesForm = Object.assign({}, node);
    this._setChapters(chapters, extra, undefined, ci);
    this.updateAllStatistics();
    return true;
  },

  pickNodePhoto(e) {
    const { chapterindex, nodeindex } = e.currentTarget.dataset;
    if (chapterindex == null || nodeindex == null) return;
    const that = this;
    const ch = (this.data.formData.chapters || [])[chapterindex];
    const node = ch && ch.nodes && ch.nodes[nodeindex];
    if (!ch || !node || !ch._localId || !node._localId) return;
    const chapterId = ch._localId;
    const nodeId = node._localId;
    const owner = memberId(app);
    const drawerForm = this.data.nodesForm;
    const inlineEdit = this._inlineEdit;
    const cur = (node && node.imgUrl) ? node.imgUrl.split(',').filter(Boolean) : [];
    const remain = 9 - cur.length;
    if (remain <= 0) { cyToast('每个节点最多9张'); return; }
    app.chooseImage(function (res) {
      if (that._unloaded || owner !== memberId(app)
          || drawerForm !== that.data.nodesForm || inlineEdit !== that._inlineEdit) return;
      const chapters = that.data.formData.chapters || [];
      const ci = chapters.findIndex(item => item && item._localId === chapterId);
      const chapter = chapters[ci];
      const ni = chapter ? (chapter.nodes || []).findIndex(item => item && item._localId === nodeId) : -1;
      const currentNode = chapter && (chapter.nodes || [])[ni];
      if (!currentNode) return;
      const current = String(currentNode.imgUrl || '').split(',').filter(Boolean);
      const next = current.concat(Array.isArray(res) ? res : []).slice(0, 9);
      that._commitInlineNodeAt(ci, ni, { imgUrl: next.join(',') });
    }, remain, { crop: true, cropScale: NODE_PHOTO_RATIO });
  },

  // 地点待办「替换地点」(r2-create b4-u02-03):只换这个节点的地址,沿用同一个选点器
  onLocationTodoReplace(e) {
    const nodeId = String((e && e.detail && e.detail.nodeId) || '');
    const chapters = this.data.formData.chapters || [];
    for (let c = 0; c < chapters.length; c += 1) {
      const nodes = (chapters[c] && chapters[c].nodes) || [];
      for (let n = 0; n < nodes.length; n += 1) {
        if (nodes[n] && String(nodes[n].id) === nodeId) {
          this.pickNodeLocation({ currentTarget: { dataset: { chapterindex: c, nodeindex: n } } });
          return;
        }
      }
    }
    cyToast('没有找到这个地点对应的节点');
  },

  pickNodeLocation(e) {
    const { chapterindex, nodeindex } = e.currentTarget.dataset;
    if (chapterindex == null || nodeindex == null) {
      cyToast('节点信息不完整，请检查后重试');
      return;
    }
    const that = this;
    // L03-035:回调时按 _localId 重新定位(选点期间节点可能被拖动/删除),并核对页面与账号仍是同一个
    const ch = (this.data.formData.chapters || [])[chapterindex];
    const node = ch && ch.nodes && ch.nodes[nodeindex];
    if (!ch || !node) return;
    const chapterId = ch._localId, nodeId = node._localId, owner = memberId(app);
    const at = pickedNodeAt(that, chapterindex, nodeindex);
    // pickLocation 已经保证:回调进来的 poi 一定带可用坐标(没坐标它自己 toast + 走 onFail),
    // 所以这里不再判空写空串 —— 那正是「地址显示得好好的、下一步却说没加地点」的成因。
    pickLocation({ latitude: at.latitude, longitude: at.longitude, // 第九轮 m1-9:选点器从原来的点打开
      onPick(poi) {
        if (that._unloaded || owner !== memberId(app)) return;
        const chapters = that.data.formData.chapters || [];
        const ci = chapterId ? chapters.findIndex(item => item && item._localId === chapterId) : Number(chapterindex);
        const nodes = (chapters[ci] && chapters[ci].nodes) || [];
        const ni = nodeId ? nodes.findIndex(item => item && item._localId === nodeId) : Number(nodeindex);
        if (ci < 0 || ni < 0 || !nodes[ni]) return;
        that._commitInlineNodeAt(ci, ni, {
          name: nodes[ni].name || poi.name || '',
          address: poi.address || poi.name || '',
          longitude: String(poi.longitude),
          latitude: String(poi.latitude)
        });
        that.setData({
          mapCenter: { longitude: poi.longitude, latitude: poi.latitude },
          mapScale: Math.max(that.data.mapScale || 12, 16)
        });
      }
    });
  },

  onTapAddNode(e) {
    const chapterIndex = e.currentTarget.dataset.chapterIndex;
    const chapter = (this.data.formData.chapters || [])[chapterIndex];
    if (!chapter) return;
    if (Number(this.data.formData.productType) === 1) {
      this.openStoryEditor({ currentTarget: { dataset: { index: chapterIndex } } });
      cyToast('请点击目标缝添加节点');
      return;
    }
    const issue = proEditorPolicy.formalNodeCreationIssue(this.data.formData, chapterIndex);
    if (issue) {
      cyToast(issue.message);
      this.showEditChapter({ currentTarget: { dataset: { index: chapterIndex } } });
      return;
    }
    this.showAddNode({ currentTarget: { dataset: { chapterIndex } } });
  },






  /**
   * 生命周期函数--监听页面加载
   */
  // 页内隐私弹窗:没有它 app.js 会回退到 navigateTo(/pages/privacy/index),
  // 把本页整个盖住 —— 审计里那批「route 回读为隐私页、节点数 0」就是这么来的。
  showPrivacyGate() {
    this.setData({ privacyGateShow: true });
  },
  onPrivacyGateSettled() {
    this.setData({ privacyGateShow: false });
  },

  onCreatorLogin() {
    return retryLogin(this, app, this._resumeCreatorLoad);
  },
  _resumeCreatorLoad() { if (this._creatorOwnerChanged()) return; this.onLoad(this._creatorEntryOptions || {}); },
  _creatorOwnerChanged() {
    if (!this._creatorOwner || this._creatorOwner === memberId(app)) return false;
    this._resetStructureAlts();
    this.setData({ creatorLoginRequired: true });
    wx.switchTab({ url: '/pages/template/index' });
    return true;
  },

  onLoad(options) {
    this._creatorEntryOptions = options || {};
    this.setData({ imgCtx: imageUrl.wxsContext() }); // L03-099
    if (!memberId(app)) {
      this.setData({ creatorLoginRequired: true });
      waitForInitialSession(this, app, this._resumeCreatorLoad);
      return;
    }
    this._creatorOwner = memberId(app);
    this._cloudAutosaveEnabled = true;
    this.setData({ creatorLoginRequired: false });
    options = options || {};
    this._loadSupportMatrix();
    this._routeGraph = topicRouteGraph.emptyGraph();
    this._routeMappingSourceNodeId = '';
    this._routeMappingReturnToNodeEditor = false;
    this._routeRuleDrafts = {};
    this._installDraftAutosave();
    this._draftAutosaveReady = false;
    const editingTopicId = options.id ? String(options.id) : '';
    const entryMode = Number(options.mode) === 2 ? 2 : 1;
    let windowInfo = null;
    let menuButtonInfo = null;
    try {
      windowInfo = (wx.getWindowInfo && wx.getWindowInfo()) || wx.getSystemInfoSync();
      const getMenuButtonInfo = wx.getMenuButtonBoundingClientRect || wx.getMenuButtonBoundingRect;
      menuButtonInfo = getMenuButtonInfo && getMenuButtonInfo.call(wx);
    } catch (e) {}
    // 2026-09-06 从 clubId 入口进来 = 归属俱乐部已锁死。它只喂 applyAiDraft 的回填判断,
    // 不上屏 —— 原来那句唯一的 WXML 用法(「愿意商家参与 / 开放给商家市场」按入口切文案)
    // 已按 0905 用户拍板删掉,再走 setData 就是白渲染一次。放实例属性。
    this._lockClub = !!options.clubId;
    const chrome = resolveMenuChrome(windowInfo, menuButtonInfo);
    this.setData({
      editingTopicId,
      editLoading: !!editingTopicId,
      editLoadError: '',
      operationScope: options.scope === 'MERCHANT' ? 'MERCHANT' : '',
      'formData.name': options.templateName ? safeDecode(options.templateName) : '',
      'formData.clubId': options.clubId || '',   // 从俱乐部入口发团:预选并锁定归属
      'editingTicket.mode': entryMode,
      chrome,
      storyBarStyle: this._storyBarStyle(chrome, menuButtonInfo),
    });

    // movable-view y 单位是 px,把行定高按屏宽折算成 px。
    // ⚠️ CARD_H_RPX 必须等于 index.wxss 里 .slopes-node-row 的 height(120) + margin-bottom(16)。
    //    两边对不上 → 松手后落点算偏,拖一行掉两行。
    const CARD_H_RPX = 136;
    const sys = wx.getSystemInfoSync();
    this.setData({ rowHpx: Math.round(CARD_H_RPX * sys.windowWidth / 750) });

    this._syncMerchantPoolEligibility();       // 先按现有快照算一次,首帧不闪
    const roleOwner = memberId(app);
    roleGuard.load(() => {                     // 预热权限缓存
      if (this._unloaded || roleOwner !== memberId(app)) return; // L03-154
      this._syncMerchantPoolEligibility();     // 快照刷新后重算
    });
    // 新建时先恢复本机草稿,没有才回填 AI 草稿(applyAiDraft 以 isBlankTopicDraft() 为门控)。
    // ⚠️ 编辑既有主题时两条都跳过:它们是「新建时灌初值」的路径,会跟异步回填抢同一批字段
    //    (谁后到谁赢),等于让草稿内容随网络快慢随机被覆盖。
    let restoredLocalDraft = false;
    if (!editingTopicId) {
      restoredLocalDraft = this._bootstrapNewLocalDraft(options);
    }
    if (!editingTopicId && !restoredLocalDraft) {
      this.applyAiDraft(); // L03-045:不再把页面 URL 参数当草稿(from=ai 无生产入口,字符串 chapters 会让 onLoad 抛错)
    }
    const restoredMode = Number(this.data.formData.productType) === 2 ? 2 : 1;
    this.applyEntryMode(restoredLocalDraft && options.mode == null ? restoredMode : entryMode);
    this.captureEntryTicketSnapshot();
    this.getUserData();
    this.loadMyClubs();
    this._ensureLocalIds();
    this._materializeCityStoryChapters(restoredLocalDraft);
    this._keepDiceRefs();
    this.setDefaultDates();
    // L03-027/065:我的模板与公共库只在第一次打开选玩法面板时读(showTemp),开编辑器不再先下全库

    // 生成日期列表
    this.generateDateList();

    // 初始化统计信息
    this.updateAllStatistics();

    if (!editingTopicId) {
      this._draftAutosaveReady = true;
      // AI 草稿在 onLoad 内会被消费；这里立刻把当前完整页面快照接力到专业草稿信封，
      // 避免用户尚未触发下一次输入就杀进程时丢失已消费内容。
      const storedLocally = this._persistDraftEnvelope();
      // 恢复出的本机稿可能还没上过云:按一次编辑处理(标本机状态并排自动保存);
      // 仅带入口参数打开、用户还没动过的新稿不自动建云端主题
      if (restoredLocalDraft) this._onDraftEdited(storedLocally);
      // L03-038 业主默认 A:俱乐部入口不再一进页就弹选地点;空白画布上点「录入地点」才打开(onUnload 停掉连续录入)
    }

    // 放在最后:回填是异步的,要盖掉上面所有「新建默认值」(setDefaultDates/applyEntryMode 等)
    if (editingTopicId) {
      this.loadEditingTopic(editingTopicId);
    }
    // 实名状态开页查一次:已登记的人不该在发布确认里再看到那三格(值也永不下发,只有真/假)
    const identityStatusEpoch = (this._identityStatusEpoch || 0) + 1;
    this._identityStatusEpoch = identityStatusEpoch;
    const identityMemberId = memberId(app);
    publisherIdentity.loadIdentityStatus((registered) => {
      if (!registered || identityStatusEpoch !== this._identityStatusEpoch
          || identityMemberId !== memberId(app)) return;
      this.setData({ identityRegistered: true }, () => {
        this.syncIdentityReady();
        if (this.data.publishCheck.show) {
          this.setData({ 'publishCheck.passed': this._buildPublishPassed(this._publishPrecheckOk) });
        }
      });
    });
  },

  /** [B3b] 带 ?id= 进来 → 拉本人主题全量详情回填表单。 */
  loadEditingTopic(id) {
    const that = this;
    this._resetStructureAlts();
    const owner = memberId(app);
    if (!owner) { this.setData({ creatorLoginRequired: true }); return; }
    const requestToken = (this._editLoadToken || 0) + 1;
    this._editLoadToken = requestToken;
    const alternativeContext = this._structureAltContext();
    const isLatest = () => !that._unloaded && owner === memberId(app) && requestToken === that._editLoadToken;
    const isCurrent = () => isLatest()
      && alternativeContext === that._structureAltContext();
    this.setData({ editLoading: true, editLoadError: '', editLoadIsAccess: false });
    const recover = (res, status) => isCurrent() && recoverReadSession(that, app, res,
      function (anonymous) { this._editLoadToken++; this.setData({ 'formData.chapters': [], 'formData.tickets': [], 'formData.name': '', 'formData.description': '', editLoading: false, editLoadError: anonymous ? '请登录后读取主题' : '请重新读取主题', creatorLoginRequired: anonymous, editLoadIsAccess: false }); },
      () => that.loadEditingTopic(id), status);
    app.sendRequest({
      url: '/api/topic/author-edit-detail',
      method: 'POST',
      hideLoading: true,
      silentError: true,
      data: { id, scope: this.data.operationScope },
      success(res) {
        if (!isCurrent()) return;
        if (res.code != '200' || !isEditingTopicPayload(res.data)) {
          that._showEditingTopicLoadError(res, '主题内容不完整，请重试');
          return;
        }
        // Keep the local envelope intact until the existing conflict decision is resolved.
        that._draftAutosaveReady = false;
        that.applyEditingTopic(res.data);
        that.setData({ editLoading: false, editLoadError: '' });
        // 刚读回的云端草稿且没有换上本机恢复稿:当前内容就是云端版本
        if (res.data.isDraft === true && !that._localDraftRestored) {
          that._cloudSavedKey = that._cloudDraftKey();
          that._setSaveState('saved');
        } else if (res.data.isDraft === true && that._cloudLoadedKey) {
          // 换上了本机恢复稿:与云端相同则自动保存时直接标已存云端,不同才上传
          that._cloudSavedKey = that._cloudLoadedKey;
          that._markRestoredDraft(true);
        }
      },
      fail(res, status) {
        if (recover(res, status)) return;
        if (!isCurrent()) return;
        that._showEditingTopicLoadError(res, '网络暂时不可用，主题未加载');
      },
      successStatusAbnormal(res, status) {
        if (recover(res, status)) return;
        if (!isCurrent()) return;
        that._showEditingTopicLoadError(res, '主题未加载', status);
      },
      complete() {
        if (isLatest() && that.data.editLoading) {
          that.setData({ editLoading: false, editLoadError: isCurrent() ? that.data.editLoadError : '请重新读取主题' });
        }
      }
    });
  },

  _showEditingTopicLoadError(res, fallback, statusCode) {
    const status = failureStatus(res, statusCode);
    this.setData({ editLoading: false, creatorLoginRequired: status === 401,
      editLoadIsAccess: [400, 403, 422].includes(status),
      editLoadError: app.getRequestErrorMessage ? app.getRequestErrorMessage(res, fallback) : res && res.msg || fallback });
  },

  retryLoadEditingTopic() {
    if (this.data.editingTopicId) this.loadEditingTopic(this.data.editingTopicId);
  },

  /**
   * 后端形状 → 编辑器 formData。
   *
   * ⚠️ 字段名两边不一致的地方都在这一层落差:
   *   merchantStatus → openMerchantPool、totalInventory → totalStock、radiusM → radius、
   *   chapter.cmsTopicNodeList → chapter.nodes。漏一个就是「编辑一次静默丢一批配置」。
   */
  applyEditingTopic(detail) {
    if (!isEditingTopicPayload(detail)) { this._resetStructureAlts(); return false; }
    const heldSide = this._adoptServerDraft && diceRun.unfinished(this.data.formData); // 刚存完换版本:没填完的支线,空着的栏要留住
    this._playSetupLoadedFor = ''; // L03-082:换上服务端版本(规则里已无可玩时段)后,下次打开主题详情重读游玩设置
    const topic = detail.topic || {};
    const productType = Number(topic.productType) === 2 ? 2 : 1;
    const rawChapters = (detail.chapters || []).map((chapter) => Object.assign({}, chapter, {
      opening: detail.openingChapterId != null && String(chapter.id) === String(detail.openingChapterId),
      atmospherePreset: normalizeAtmosphere(chapter.atmospherePreset),
      nodes: (chapter.cmsTopicNodeList || []).map((node) => Object.assign({}, node)),
      cmsTopicNodeList: undefined
    }));
    // 结局 = 结局章(2026-09-24):带 chapterId 的结局挂回那一章;老结局(没有 chapterId)转成新的结局章,
    // 下次保存就按章存 —— 作者不用手工搬。
    if ((!detail.editScope || detail.editScope === 'FULL') && !isCarol(topic.id || this.data.editingTopicId)) {
      storyMoments.restore(rawChapters, detail.journeyStory || topic.journeyStoryJson);
    }
    const attached = storyEnding.attachEndingsToChapters(rawChapters, detail.journeyStory || topic.journeyStoryJson);
    const chapters = attached.chapters.concat(attached.legacy.map((item) => this._endingChapterFrom(item)));
    this._hydrateStructureAlts(detail, chapters);
    const tickets = (detail.tickets || []).map((ticket) => Object.assign({}, ticket, {
      mode: productType,
      totalStock: ticket.totalInventory,
      meetingPointLongitude: ticketCoordinate(ticket, 'meetingPointLongitude', 'gatherLng'),
      meetingPointLatitude: ticketCoordinate(ticket, 'meetingPointLatitude', 'gatherLat')
    }));
    const categoryIds = topic.categoryIds ? String(topic.categoryIds).split(',').filter(Boolean) : [];
    const completionRule = advancedGameConfig.parseTopicCompletion(topic.completeRuleJson || '');
    const bingo = advancedGameConfig.parseTopicBingo(topic.completeRuleJson || '');
    const topicRoute = topicRouteGraph.normalizeTopicRoute(topic);
    this._loadedAttributeRules = detail.journeyRules || topic.journeyRulesJson || '';
    const thoughtPatch = thoughtPatchOf(detail.journeyRules || topic.journeyRulesJson);
    this._routeGraph = topicRoute.graph;

    // F10:已发布的自由探索主题在招募中 / 待定价时,编辑器顶部出「开售票价」区(位置全部承接后填价直接发布)
    this._loadFePricing(topic, tickets);
    this._corridorCount = require('../utils/publish/story-corridor.js').parse(detail.journeyStory || topic.journeyStoryJson || '').beats.length;   // r17-L10
    this.setData({
      editScope: detail.editScope || 'FULL',
      editIsDraft: detail.isDraft === true,
      editLoaded: true,

      bingoRows: advancedGameConfig.BINGO_S_ORDER.map((pos, i) => Object.assign(
        { pos, seq: i + 1, hint: advancedGameConfig.BINGO_DEFAULT_LABELS[pos], couponName: '' },
        bingo.cells[pos])),
      bingoError: bingo.error,
      selectedCategoryIds: categoryIds,
      publishToCreative: false, // 编辑不重复往创意广场发帖
      aiSimple: topic.publishMode === 'ai_simple',
      'formData.name': topic.name || '',
      'formData.subtitle': topic.subtitle || '',
      'formData.audioUrl': topic.audioUrl || '',
      'formData.audioDuration': topic.audioDuration || 0,
      'formData.description': topic.description || '',
      'formData.startDate': topic.startDate || '',
      'formData.endDate': topic.endDate || '',
      startDateTime: topic.startDate || '开始时间',
      endDateTime: topic.endDate || '结束时间',
      'formData.imgUrl': topic.imgUrl || '',
      'formData.imgArr': topic.imgArr || '',
      'formData.productType': productType,
      'formData.chapters': chapters,
      'formData.tickets': tickets,
      'formData.collaboratorIds': (detail.collaboratorIds || []).map(Number),
      'formData.openMerchantPool': Number(topic.merchantStatus) === 1,   // 存量可能是无资格者开的,回填后由 _syncMerchantPoolEligibility 复核
      'formData.openClubPool': Number(topic.openClubPool) === 1,
      'formData.recruitDeadline': topic.recruitDeadline || '',
      'formData.clubId': topic.clubId || '',
      'formData.selfPlay': Number(topic.selfPlay) === 1,
      'formData.selfPlayPrice': topic.selfPlayPrice || '',
      'formData.selfPlayQuota': topic.selfPlayQuota || '',
      'formData.teamMode': Number(topic.teamMode) || 0,
      'formData.teamMaxMembers': Number(topic.teamMaxMembers) || 4,
      'formData.finishMedalName': topic.finishMedalName || '',
      'formData.finishMedalImg': topic.finishMedalImg || '',
      'formData.completeRewardCouponId': topic.completeRewardCouponId || 0,

      'formData.completeRuleJson': topic.completeRuleJson || '',
      'formData.themeRuntimeConfig': detail.themeRuntimeConfig || topic.themeRuntimeConfigJson || '', 'formData.look': detail.look || '',
      'formData.journeyRules': detail.journeyRules || topic.journeyRulesJson || '',
      'formData.journeyStory': detail.journeyStory || topic.journeyStoryJson || '',
      'formData.castConfig': storyCast.parseCastConfig(detail.castConfig || topic.castConfig),
      // 思维阁入口卡的副标题要跟着回填 —— 不然编辑已有主题时明明配过念头,卡上却写「还没配」
      'thoughtsEditor.count': thoughtCountOf(detail.journeyRules || topic.journeyRulesJson),
      thoughtOptions: thoughtPatch.thoughtOptions, thoughtNameOf: thoughtPatch.thoughtNameOf,
      'formData.routeMode': topicRoute.routeMode,
      'formData.routeGraphJson': topic.routeGraphJson || '',
      'formData.configVersion': topicRoute.configVersion,
      'editingTicket.mode': productType,
      completionRuleMode: completionRule.mode,
      completionRequiredCount: completionRule.requiredCount,
      completionRuleError: completionRule.error
    });
    // imgArr(CSV)与 imgArrList(数组)必须走同一个写入口,单独 setData 其一会让 step3 画廊与提交值分家
    this._setImgArr(this._parseImgArr(topic.imgArr || ''));
    this._syncRuntimeStats();
    this._ensureLocalIds();
    this._materializeCityStoryChapters();
    this._captureDice(detail.chapters, heldSide);
    this.captureEntryTicketSnapshot();
    this._captureLockedSnapshot();
    this.updateAllStatistics();
    this.refreshRouteGraph(); reconcileClubPick(this);   // 第十二轮 k3(p3 N6):草稿回填的空 clubId 不能盖掉唯一俱乐部的默认选中
    this._syncMerchantPoolEligibility();   // 回填之后复核:存量主题可能是无资格者开的池
    // 章节卡要显示其余可接品类的名字,名字只在商家品类表里
    if (productType === 2 && chapters.some(chapter => String(chapter.allowedCategoryIds || '').indexOf(',') > 0)) this.loadMerchantCategories();
    this._finishEditingDraftBootstrap(detail);
    try {
      if (attributeBinding.parse(this._loadedAttributeRules).attributeBinding) this.loadAttributeRegistry();
    } catch (invalid) { this.setData({ attributeRegistryError: invalid.message }); }
    const boundIds = new Set();
    (this.data.formData.chapters || []).forEach(chapter => (chapter.nodes || []).forEach(node => {
      if (templateAdoption.id(node.templateId) && !(node.templateInfo && Object.prototype.hasOwnProperty.call(node.templateInfo, 'advancedConfigJson')))
        boundIds.add(templateAdoption.id(node.templateId));
    }));
    this._loadBoundTemplateDetails(Array.from(boundIds));
    return true;
  },

  /**
   * 招商资格(2026-08-11 拍板):**只有俱乐部主理人能开商家池**,纯玩家不招商。
   *
   * ⚠️ 快照拿不到时**按可编辑处理,不擅自压值** —— roleGuard 的 load() 失败会回落本地缓存,
   *    缓存为空时 isClubLeader() 返 false。若据此把 openMerchantPool 压成 0,一个主理人
   *    编辑正在招商的主题就会**静默关掉招商、孤立已报名商家**,而这正是后端
   *    resolveMerchantPoolFlag 的注释里明令拒绝的那件事。判不出资格就交后端裁决:
   *    它有权威身份数据,拒也会拒得有声。
   *
   * ⚠️ 确证无资格才清 formData —— 草稿复制/编辑回填带来的旧值必须清掉,否则开关已不露面,
   *    pro-editor-policy 仍按「要招商」校验(merchantRequired 直接读 formData),玩家卡死且看不到原因。
   */
  _syncMerchantPoolEligibility() {
    const editable = !roleGuard.hasSnapshot() || roleGuard.isClubLeader();
    /* 稿 E2 的锁态跟着同一份快照算:此前这张卡三端都能编,而「我的权益」页上写着
       「未解锁勋章设计」—— 写着不能用、点进来却能用,是假保证。
       ⚠️ 锁态**只读不清空**:formData.finishMedal* 一个字都不动 ——
          存量勋章可能是有资格的时候设的,清掉等于替用户删图。
       ⚠️ 真正的闸在后端(ApiTopicController 的 checkDesignMedal),前端这层只是不让人误填;
          只做前端就是又一个假保证。 */
    const patch = {
      merchantPoolEditable: editable,
      medalEditable: !roleGuard.hasSnapshot() || roleGuard.can('canDesignMedal'),
    };
    if (this.data.editScope !== 'WHITELIST' && !editable && this.data.formData && this.data.formData.openMerchantPool) {
      patch['formData.openMerchantPool'] = false;
    }
    this.setData(patch);
  },

  // WHITELIST 档三类锁定字段(日期 / 章节站点结构 / 票)的回填原样,用来判「用户到底改没改它们」
  _lockedFingerprint() {
    const f = this.data.formData || {};
    return JSON.stringify({
      startDate: f.startDate, endDate: f.endDate, chapters: f.chapters, tickets: f.tickets
    });
  },

  _captureLockedSnapshot() {
    this._lockedSnapshot = this._lockedFingerprint();
  },

  /**
   * 已开卖的主题改了锁定字段 → 当场说清楚,别让它变成「保存成功但没生效」。
   *
   * ⚠️ 这一条是本次改动的要害:后端在 WHITELIST 档是拒收这三类字段的,而前端为了让「只改文案」
   *    还能存得下去会把它们剔掉。若不在剔之前比一次,用户改了票价 → 被剔 → 后端只收到文案 →
   *    回来一句「已保存」而价格纹丝不动,零提示。静默忽略盖住的恰好是资损面。
   */
  _assertLockedFieldsUntouched() {
    if (this._lockedSnapshot === this._lockedFingerprint()) return true;
    modal.show({
      title: '这些改动存不下来',
      content: '主题已过审开卖，开始/结束日期、章节节点结构、票种与价格都不能再改了。'
        + '要改这些只能先下架 → 退款 → 重发。其余文案与图片的修改可以正常保存。',
      showCancel: false,
      confirmText: '知道了'
    });
    return false;
  },

  applyEntryMode(mode) {
    const nextMode = Number(mode) === 2 ? 2 : 1;
    const tickets = (this.data.formData && this.data.formData.tickets) ? this.data.formData.tickets.slice() : [];
    if (tickets.length) {
      // [P0-02] 全量覆盖,不能只改 tickets[0] —— 只改首张会把 [1..n] 留在旧 mode 上 = 混票。
      this.setData({
        'formData.tickets': tickets.map((t) => Object.assign({}, t, { mode: nextMode })),
        'formData.productType': nextMode,
        'editingTicket.mode': nextMode
      });
    } else {
      this.setData({
        'formData.tickets': [this.createDefaultTicket(nextMode)],
        'formData.productType': nextMode,
        'editingTicket.mode': nextMode
      });
    }
  },

  captureEntryTicketSnapshot() {
    this._entryTicketSnapshot = JSON.stringify((this.data.formData && this.data.formData.tickets) || []);
  },

  hasUserDraftConfig() {
    const formData = this.data.formData || {};
    const hasRouteContent = !!(formData.name || formData.subtitle || formData.description || formData.imgUrl || formData.imgArr)
      || (formData.chapters || []).some(chapter => chapter && (chapter.name || chapter.description || chapter.imgArr
        || (chapter.nodes || []).some(node => node && (node.name || node.description || node.address || node.imgUrl))));
    const tickets = JSON.stringify(formData.tickets || []);
    return hasRouteContent || (this.data.pendingMaterials || []).length > 0
      || tickets !== (this._entryTicketSnapshot || '[]');
  },

  _buildCopiedDraft(mode, aiSimple) {
    const nextMode = Number(mode) === 2 ? 2 : 1;
    const formData = JSON.parse(JSON.stringify(this.data.formData || {}));
    const pendingMaterials = JSON.parse(JSON.stringify(this.data.pendingMaterials || []));
    const nodeKeys = new Map();
    (formData.chapters || []).flatMap(ch => ch.nodes || []).concat(pendingMaterials).forEach(node => {
      node._localId = node._localId || this._genLocalId();
      node.clientNodeKey = node.clientNodeKey || node._localId;
      if (node.id) nodeKeys.set(String(node.id), 'client:' + node.clientNodeKey);
      delete node.id;
    });
    const reselect = [];
    if (formData.themeRuntimeConfig) {
      const runtime = templateBinding.parse(formData.themeRuntimeConfig);
      // 互斥组与额外站点(含共用额度关系)跟着站点走:编号换成新草稿的 client:<key>,首次保存由服务端换回真实编号。
      // 只有找不到对应站点的引用才要求重选,不整段丢掉。
      (runtime.chapters || []).forEach(ch => {
        const lost = [];
        if (ch.exclusiveGroups) {
          ch.exclusiveGroups = ch.exclusiveGroups.map(group => group.map(id => nodeKeys.get(String(id)))).filter(group => {
            const ok = group.length >= 2 && group.every(Boolean);
            if (!ok) lost.push('互斥选项');
            return ok;
          });
          if (!ch.exclusiveGroups.length) delete ch.exclusiveGroups;
        }
        if (ch.extraNodes) {
          ch.extraNodes = ch.extraNodes.map(item => Object.assign({}, item, { nodeId: nodeKeys.get(String(item.nodeId)) })).filter(item => {
            if (!item.nodeId) lost.push('额外节点');
            return !!item.nodeId;
          });
          if (!ch.extraNodes.length) delete ch.extraNodes;
        }
        if (lost.length) reselect.push('第' + (ch.index + 1) + '章' + Array.from(new Set(lost)).join('/'));
      });
      (runtime.scenes || []).forEach(scene => {
        if (!scene.nodeConfigs) return;
        const configs = {};
        Object.entries(scene.nodeConfigs).forEach(([key, value]) => {
          const target = /^\d+$/.test(key) ? nodeKeys.get(key) : key;
          if (target) configs[target] = value;
          else if (!reselect.includes('场景节点玩法')) reselect.push('场景节点玩法');
        });
        scene.nodeConfigs = configs;
      });
      structure.copyReferences(runtime, reselect); // structure
      const survival = runtime.gameplayRuntime && runtime.gameplayRuntime.survival;
      if (survival && (survival.zeroChallenge || survival.zeroHpPolicy === 'CHALLENGE')) {
        reselect.push('归零挑战需重新选择挑战节点');
        delete survival.zeroChallenge;
        if (survival.zeroHpPolicy === 'CHALLENGE') delete survival.zeroHpPolicy;
        if (!Object.keys(survival).length) delete runtime.gameplayRuntime.survival;
        if (!Object.keys(runtime.gameplayRuntime).length) delete runtime.gameplayRuntime;
      }
      if (runtime.templateBindings) {
        const bindings = {};
        Object.entries(runtime.templateBindings).forEach(([key, value]) => {
          const target = /^\d+$/.test(key) ? nodeKeys.get(key) : key;
          if (target) bindings[target] = value;
          else if (!reselect.includes('节点玩法资源绑定')) reselect.push('节点玩法资源绑定');
        });
        runtime.templateBindings = bindings;
      }
      survivalEditor.copyReferences(runtime, reselect); // survival
      ownership.copyReferences(runtime, reselect);
      formData.themeRuntimeConfig = JSON.stringify(runtime);
    }
    diceRun.settle(formData); // 掷骰记的站号、结局代码先按现在的先后换好
    formData.productType = nextMode;
    formData.tickets = (formData.tickets || []).map(ticket => Object.assign({}, ticket, { mode: nextMode }));
    return {
      formData,
      selectedCategoryIds: (this.data.selectedCategoryIds || []).slice(),
      selectedCategoryNames: (this.data.selectedCategoryNames || []).slice(),
      pendingMaterials,
      copyReferenceNotice: reselect.length ? '复制后需要重新选择：' + reselect.join('、') : '',
      aiSimple: !!aiSimple,
      productType: nextMode
    };
  },

  _openCopiedDraft(mode) {
    const nextMode = Number(mode) === 2 ? 2 : 1;
    writeAiDraft(this._buildCopiedDraft(nextMode, false));
    wx.navigateTo({
      url: '/pages/publish/fabu/index?mode=' + nextMode,
      // L03-151:打不开新页(页面栈满等)时收回刚写的复制稿,免得下次新建时被当成 AI 草稿灌进去
      fail: () => { writeAiDraft(null); cyToast('没能打开新草稿，请返回后再试'); },
    });
  },

  // 模式选择器。左卡原来是「点一下就对切」,两种模式的差别全靠创作者自己知道;
  // 切错了整条票务链路的必填项都跟着变(定向要集合时间地点、探索只要有效期)。
  // 拆成「先摊开讲、再让人选」,真正的切换动作仍然落回 requestModeSwitch,不复制一份逻辑。
  openModePicker() {
    if (this.data.operationScope === 'MERCHANT') return;   // 商家档模式已固定,见 wxml 注释
    this.setData({
      modePickerShow: true,
      modePickerMode: Number(this.data.formData.productType) === 2 ? 2 : 1,
    });
  },
  closeModePicker() { this.setData({ modePickerShow: false }); },

  // 点选项只【暂选】,不落地 —— 切模式会连带复制一份新草稿,那是不该被"手滑点中"触发的动作。
  onPickMode(e) {
    this.setData({ modePickerMode: Number(e.currentTarget.dataset.mode) === 2 ? 2 : 1 });
  },

  confirmModePicker() {
    const mode = this.data.modePickerMode;
    this.setData({ modePickerShow: false });
    if (Number(this.data.formData.productType) === mode) return;
    this.requestModeSwitch({ currentTarget: { dataset: { mode } } });
  },

  requestModeSwitch(e) {
    // ★ 这是模式的唯一写入口 —— 商家档的闸必须落在这里,而不是只挡 openModePicker。
    //   模式选择器是看得见的那条路,confirmModePicker 之外还有草稿恢复等路径也会走到这。
    if (this.data.operationScope === 'MERCHANT') return;
    const nextMode = Number(e.currentTarget.dataset.mode) === 2 ? 2 : 1;
    if (Number(this.data.formData.productType) === nextMode) return;
    if (!this.hasUserDraftConfig()) {
      this.applyEntryMode(nextMode);
      this.captureEntryTicketSnapshot();
      return;
    }
    modal.show({
      title: '复制为新草稿？',
      content: '当前草稿会保留不变；将复制一份并切换主题模式。',
      confirmText: '复制并切换',
      success: (res) => {
        if (res.confirm) this._openCopiedDraft(nextMode);
      }
    });
  },


  createDefaultTicket(mode) {
    const nextMode = Number(mode) === 2 ? 2 : 1;
    const now = new Date();
    const start = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const end = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
    const pad = n => String(n).padStart(2, '0');
    const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    return {
      name: nextMode === 2 ? '自由探索票' : '城市定向票',
      // L03-006(业主 2026-11-24 默认 A):兜底票不替作者定价 —— 空 = 没填(城市定向发布前必须补,
      // 自由探索 = 开售前定价),不再预置 0 元让付费票在作者没填 0 时以免费发出。
      price: '',
      totalStock: 100,
      mode: nextMode,
      meetingPoint: '',
      meetingPointAddress: '',
      meetingPointLongitude: '',
      meetingPointLatitude: '',
      teamSize: 0,
      startTime: nextMode === 2 ? fmt(start) : '',
      endTime: nextMode === 2 ? fmt(end) : '',
      saleStartTime: fmt(now),
      saleEndTime: fmt(start),
      description: nextMode === 2 ? '全点开放，玩家可在有效期内自由安排顺序。' : '集合出发，按路线完成现场节点互动。',
      refundSupported: true,
      syncWithTheme: true
    };
  },

  // 页面销毁:让在途发布回调失效,避免 setData / redirect after unload
  onHide() { this._loginContinuationEpoch = (this._loginContinuationEpoch || 0) + 1;
    if (typeof this._cleanupStoryScene === 'function') this._cleanupStoryScene();
    if (this._storyArming || this.data.storyDrag?.key) this.onStoryTouchRelease({ cancelled: true });
    this._flushDraftPersist(); // L03-003:切后台/系统弹层前把合并中的编辑落盘
    this._stopCastRecording(false); // L03-203:切后台收掉进行中的录音(已录的照常保存)
    if (this.data.structureSaving) {
      this._altEditorGeneration = (this._altEditorGeneration || 0) + 1;
      this.setData({ structureSaving: false });
    }
    this._hidden = true;
    this._precheckToken = (this._precheckToken || 0) + 1;
    // 保存/发布意图已在发请求前落盘。隐藏后只允许下一次显式核对，旧回包不结算新页面。
    if (this._serverDraftSaver) {
      this._serverDraftSaver.destroy();
      this._serverDraftSaver = null;
    }
    if (this._publishWorkflow) {
      this._publishWorkflow.destroy();
      this._publishWorkflow = null;
    }
    if (this.data.draftSaving || this.data.submitting) {
      cyLoading.hide();
      this.setData({ draftSaving: false, submitting: false,
        themeSaveState: 'unknown', themeSaveLabel: SAVE_STATE_LABELS.unknown });
    }
    // 每次编辑已先落本机;离开前不承诺一定存上云,只取消过时调度,回来(onShow)再接力
    this._cancelCloudDraftAutosave();
  },

  onUnload() { this._loginContinuationEpoch = (this._loginContinuationEpoch || 0) + 1;
    if (typeof this._cleanupStoryScene === 'function') this._cleanupStoryScene();
    this._flushDraftPersist();
    this._unloaded = true; morph.cancel(this);
    this._cloudAutosaveEnabled = false;
    this._cancelCloudDraftAutosave();
    this._destroyChapterDurationAudio();
    this._destroyStoryDurationProbes();
    this.destroyPreviewAudio();
    this._castCleanup();
    if (this._pendingUndoTimer) clearTimeout(this._pendingUndoTimer);
    this._pendingUndoTimer = null;
    this._pendingUndoSnapshot = null;
    // L03-142/185:卸载后不再让地图重绘、撤销条、滚动锚点、结束时间选择和返回守卫的定时器回来 setData
    this._resetPublicTempMore();
    [this._routeMapTimer, this._storyUndoTimer, this._pageUndoTimer, this._scrollSheetTimer, this._endPickerTimer, this._backGuardTimer].forEach(t => { if (t) clearTimeout(t); });
    this._routeMapTimer = this._storyUndoTimer = this._pageUndoTimer = this._scrollSheetTimer = this._endPickerTimer = this._backGuardTimer = null;
    this._clubPlaceCaptureActive = false;
    this._precheckToken = (this._precheckToken || 0) + 1; // 让在途预检回调失效
    this._identityStatusEpoch = (this._identityStatusEpoch || 0) + 1;
    this._identityRequestEpoch = (this._identityRequestEpoch || 0) + 1;
    if (this._identityRegistering) cyLoading.hide();
    this._identityRegistering = false;
    this._editLoadToken = (this._editLoadToken || 0) + 1;
    if (this._publishWorkflow) {
      this._publishWorkflow.destroy();
    }
    if (this._serverDraftSaver) {
      if (this._serverDraftSaver.isBusy()) cyLoading.hide();
      this._serverDraftSaver.destroy();
    }
  },

  // 表单里已有的起止日 → 当天 00:00。认不出或日历不存在(如 2 月 30 日)返回 null,不另造一天。
  _themeDateBound(value) {
    const normalized = publishDate.normalizeDateTime(value, '00:00:00');
    const match = normalized && /^(\d{4})-(\d{2})-(\d{2})/.exec(normalized);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return date;
  },

  // L04-022:把已有起止日交给 buildDateList。较早的那天做 start(早于今天时表从那天起),
  // 较晚的那天做 end(超出 31 天时表盖到那天)。没有日期就不传范围。
  _themeDateRange() {
    const form = this.data.formData || {};
    const bounds = [this._themeDateBound(form.startDate), this._themeDateBound(form.endDate)].filter(Boolean);
    if (!bounds.length) return undefined;
    return {
      start: bounds.reduce((earliest, bound) => (bound < earliest ? bound : earliest)),
      end: bounds.reduce((latest, bound) => (bound > latest ? bound : latest))
    };
  },

  _themeDateList() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return publishDate.buildDateList(today, this._themeDateRange());
  },

  // 生成日期列表。没有已存起止日时仍是今天起 31 天;有则把那两天包进表里。
  generateDateList() {
    this.setData({
      dateList: this._themeDateList()
    });
  },

  // 显示开始时间选择器
  showStartTimePicker() {
    this.showThemeTimePicker('start');
  },

  // 显示结束时间选择器
  showEndTimePicker() {
    this.showThemeTimePicker('end');
  },

  showThemeTimePicker(type) {
    const saved = publishDate.normalizeDateTime(
      this.data.formData[`${type}Date`], type === 'start' ? '09:00:00' : '18:00:00'
    );
    const match = saved && /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):/.exec(saved);
    // 表和滚轮下标一次写入。已存的那天必须在表里,确认才不会落到另一天。
    const dateList = this._themeDateList();
    const dateIndex = match ? dateList.findIndex(item => item.date === match[1]) : -1;
    const patch = { dateList };
    if (type === 'start') {
      patch['startTimePicker.show'] = true;
      if (dateIndex >= 0) {
        patch.startDateIndex = [dateIndex];
        patch.startTimeIndex = [Number(match[2]), Number(match[3])];
      }
    } else {
      patch['endTimePicker.show'] = true;
      if (dateIndex >= 0) {
        patch.endDateIndex = [dateIndex];
        patch.endTimeIndex = [Number(match[2]), Number(match[3])];
      }
    }
    this.setData(patch);
  },

  

  // 开始日期变化
  onStartDateChange(e) {
    const value = e.detail.value;
    this.setData({
      startDateIndex: value
    });
  },

  // 开始时间变化 - 路线日期选择器（重命名避免冲突）
  onStartTimePickerChange(e) {
    const value = e.detail.value;
    this.setData({
      startTimeIndex: value
    });
  },

  // 关闭开始时间选择器
  closeStartTimePicker() {
    this.setData({
      'startTimePicker.show': false
    });
  },

  // 确认开始时间
  confirmStartTime() {
    const {
      startDateIndex,
      startTimeIndex,
      dateList,
      hours,
      minutes
    } = this.data;

    const selectedDate = dateList[startDateIndex[0]];
    const hour = hours[startTimeIndex[0]];
    const minute = minutes[startTimeIndex[1]];

    // 格式化开始时间为 2025-11-19 09:00:00 格式
    const startDateTime = this.formatDateTimeForAPI(selectedDate.date, hour, minute);
    const displayText = `${selectedDate.display} ${timeOptions.formatHM(hour, minute)}`;


    // L03-150:新开始不早于现有结束时,把结束按原时长顺延(原时长无效按 7 天),不留下「开始晚于结束」
    const shifted = this._shiftEndAfterStart(startDateTime);
    // 更新显示
    this.setData({
      startDateTime: displayText,
      'formData.startDate': startDateTime,
      'startTimePicker.show': false,
      endDateTime: shifted ? shifted.display : this.data.endDateTime,
      'formData.endDate': shifted ? shifted.value : this.data.formData.endDate,
    }, () => this.refreshPrimaryActionState());
    this.updateTicketTimes(startDateTime, this.data.formData.endDate);

    // 显示结束时间选择器。离开页面要停掉,否则 300ms 后还会把选择器写回已卸载的页
    if (this._endPickerTimer) clearTimeout(this._endPickerTimer);
    this._endPickerTimer = setTimeout(() => {
      this._endPickerTimer = null;
      if (!this._unloaded) this.showEndTimePicker();
    }, 300);
  },

  // [P1-41] 日期时间归一为 'YYYY-MM-DD HH:mm:ss'。formData/票时间的写入点格式不一
  // (纯日期 / 'HH:mm' / 'HH:mm:ss' / ISO T…Z),原提交处无脑追加 ':00'/' 00:00:00' 会拼出
  // 非法串(如 '…09:00:00 00:00:00'),后端 Date 反序列化必败。格式不符传 null,由后端兜底。
  _normalizeDateTime(v, defaultTime) {
    return publishDate.normalizeDateTime(v, defaultTime);
  },

  // 工具方法：格式化日期时间为 API 需要的格式 (2025-11-19 09:00:00)
  formatDateTimeForAPI(dateStr, hour, minute) {
    return publishDate.formatDateTimeForAPI(dateStr, hour, minute);
  },

  // 结束日期变化
  onEndDateChange(e) {
    const value = e.detail.value;
    this.setData({
      endDateIndex: value
    });
  },

  // 结束时间变化 - 路线日期选择器（重命名避免冲突）
  onEndTimePickerChange(e) {
    const value = e.detail.value;
    this.setData({
      endTimeIndex: value
    });
  },

  // 关闭结束时间选择器
  closeEndTimePicker() {
    this.setData({
      'endTimePicker.show': false
    });
  },

  // 确认结束时间
  _shiftEndAfterStart(nextStart) {
    const start = toTimestamp(nextStart), end = toTimestamp(this.data.formData.endDate);
    if (!Number.isFinite(start) || (Number.isFinite(end) && end > start)) return null;
    const prevStart = toTimestamp(this.data.formData.startDate);
    const span = Number.isFinite(prevStart) && Number.isFinite(end) && end > prevStart ? end - prevStart : 7 * 86400000;
    // 时间串按中国时区解析(toTimestamp),拆字段也按中国时区
    const d = chinaParts(start + span), pad = (n) => String(n).padStart(2, '0');
    const date = d.year + '-' + pad(d.month) + '-' + pad(d.day);
    const listed = (this.data.dateList || []).find((item) => item && item.date === date);
    return { value: this.formatDateTimeForAPI(date, d.hours, d.minutes),
      display: (listed ? listed.display : date) + ' ' + timeOptions.formatHM(d.hours, d.minutes) };
  },

  confirmEndTime() {
    const {
      endDateIndex,
      endTimeIndex,
      dateList,
      hours,
      minutes,
      formData
    } = this.data;

    const selectedDate = dateList[endDateIndex[0]];
    const hour = hours[endTimeIndex[0]];
    const minute = minutes[endTimeIndex[1]];

    // 格式化结束时间为 2025-11-19 18:00:00 格式
    const endDateTime = this.formatDateTimeForAPI(selectedDate.date, hour, minute);
    const displayText = `${selectedDate.display} ${timeOptions.formatHM(hour, minute)}`;


    // 验证时间合理性
    const startTime = toTimestamp(formData.startDate);
    const endTime = toTimestamp(endDateTime);

    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
      cyToast('结束时间必须晚于开始时间');
      return;
    }

    // 更新显示
    this.setData({
      endDateTime: displayText,
      'formData.endDate': endDateTime,
      'endTimePicker.show': false
    }, () => this.refreshPrimaryActionState());
    this.updateTicketTimes(this.data.formData.startDate, endDateTime);

    cyToast.success('时间设置完成');
  },



  /** AI 创作助手回填:读 ai_topic_draft → 灌入 formData(幂等门控:blank 才灌,灌完即清)。
   *  参数只给测试直接注入草稿对象;onLoad 不传页面参数。 */
  applyAiDraft(options) {
    options = options || {};
    if (!this.isBlankTopicDraft()) return;
    const source = options.from === 'ai' ? options : null;
    const draft = source || readAiDraft();
    if (!draft) return;
    const sourceData = draft.formData || draft;
    const productType = Number(sourceData.productType) === 2 ? 2 : 1;
    const lockedClubId = this._lockClub ? (this.data.formData.clubId || options.clubId || '') : '';
    const chapters = (sourceData.chapters || []).map(ch => ({
      name: ch.name || '第1章',
      description: ch.description || '',
      audioUrl: ch.audioUrl || '', videoUrl: ch.videoUrl || '', videoPosterUrl: ch.videoPosterUrl || '',
      atmospherePreset: normalizeAtmosphere(ch.atmospherePreset),
      schemaVersion: ch.schemaVersion,
      blocks: ch.blocks,
      required: ch.required,
      imgArr: ch.imgArr || '',
      calculatedDistance: ch.calculatedDistance || 0,
      // 序章/结局章标记随复制保留,否则结局章被当普通章、与回填的 journeyStory 对不上
      opening: ch.opening,
      ending: ch.ending,
      nodes: (ch.nodes || []).map((n, i) => ({
        _localId: n._localId || '',
        clientNodeKey: n.clientNodeKey || n._localId || '',
        id: n.id,
        name: n.name || ('节点' + (i + 1)),
        subtitle: n.subtitle || '',
        description: n.description || n.address || '',
        address: n.address || '',
        longitude: String(n.longitude || ''),
        latitude: String(n.latitude || ''),
        imgUrl: n.imgUrl || '',
        nodeTime: parseInt(n.nodeTime) || 30,
        showTemplate: false,
        businessTime: n.businessTime || '',
        sortID: n.sortID || (i + 1),
        templateId: n.templateId || 0,
        templateName: n.templateName || '',
        hookText: n.hookText || '',
        cardHookLong: n.cardHookLong || '',
        fragmentText: n.fragmentText || ''
      }))
    }));
    if (!isCarol(sourceData.id) && !draft.formData) storyMoments.restore(chapters, sourceData.journeyStory);
    const pendingMaterials = Array.isArray(draft.pendingMaterials)
      ? JSON.parse(JSON.stringify(draft.pendingMaterials)) : [];
    chapters.forEach((chapter) => {
      const canFormalize = productType !== 1 || proEditorPolicy.hasRealStory(chapter);
      const formalNodes = [];
      (chapter.nodes || []).forEach((node) => {
        if (canFormalize && proEditorPolicy.hasUsableCoords(node)) {
          formalNodes.push(node);
        } else {
          pendingMaterials.push(proEditorMaterials.materialFromNode(
            node, lockedClubId ? 'place' : 'node'
          ));
        }
      });
      chapter.nodes = formalNodes;
    });
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const start = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const end = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
    const startDate = `${fmt(start)} 10:00`;
    const endDate = `${fmt(end)} 18:00`;
    const restoredStartDate = sourceData.startDate || startDate;
    const restoredEndDate = sourceData.endDate || endDate;

    this.setData({
      aiSimple: !!draft.aiSimple,
      selectedCategoryIds: (draft.selectedCategoryIds || []).slice(),
      selectedCategoryNames: (draft.selectedCategoryNames || []).slice(),
      selectedCategoryNamesStr: (draft.selectedCategoryNames || []).join('、'),
      startDateTime: restoredStartDate, endDateTime: restoredEndDate,
      'formData.name': sourceData.name || '',
      'formData.subtitle': sourceData.subtitle || '',
      'formData.audioUrl': sourceData.audioUrl || '',
      'formData.audioDuration': sourceData.audioDuration || 0,
      'formData.description': (sourceData.description || '') + (draft.aiTraceId ? '  [AI 辅助生成]' : ''),
      'formData.startDate': restoredStartDate,
      'formData.endDate': restoredEndDate,
      'formData.imgUrl': sourceData.imgUrl || '',
      'formData.imgArr': sourceData.imgArr || '',
      imgArrList: this._parseImgArr(sourceData.imgArr),
      'formData.categoryIds': sourceData.categoryIds || '',
      'formData.collaboratorIds': sourceData.collaboratorIds || [],
      'formData.collaboratorList': sourceData.collaboratorList || [],
      'formData.productType': productType,
      'formData.openMerchantPool': !!sourceData.openMerchantPool,
      'formData.openClubPool': !!sourceData.openClubPool,
      'formData.recruitDeadline': sourceData.recruitDeadline || '',
      'formData.clubId': lockedClubId || sourceData.clubId || '',
      'formData.selfPlay': !!sourceData.selfPlay,
      'formData.selfPlayPrice': sourceData.selfPlayPrice || '',
      'formData.selfPlayQuota': sourceData.selfPlayQuota || '',
      'formData.teamMode': Number(sourceData.teamMode) || 0,
      'formData.teamMaxMembers': Number(sourceData.teamMaxMembers) || 4,
      'formData.finishMedalName': sourceData.finishMedalName || '',
      'formData.finishMedalImg': sourceData.finishMedalImg || '',
      'formData.completeRewardCouponId': sourceData.completeRewardCouponId || 0,
      // 模式切换复制(_buildCopiedDraft)整份带着这些主题规则;漏回填 = 初始状态、背包、结局、完成规则静默清空(复核 A09)
      'formData.journeyRules': sourceData.journeyRules || '',
      'formData.themeRuntimeConfig': sourceData.themeRuntimeConfig || '', 'formData.look': sourceData.look || '',
      'formData.journeyStory': sourceData.journeyStory || '',
      'formData.castConfig': storyCast.parseCastConfig(sourceData.castConfig),
      'formData.completeRuleJson': sourceData.completeRuleJson || '',

      // L03-046:兜底票种按本稿模式走 createDefaultTicket(定向票不再被写成自由探索 mode 2)
      'formData.tickets': sourceData.tickets || [Object.assign(this.createDefaultTicket(productType), { description: 'AI 辅助生成的体验票' })],
      'formData.chapters': chapters,
      pendingMaterials
    });
    if (sourceData.diceRefs) this.setData({ 'formData.diceRefs': { stops: sourceData.diceRefs.stops, pets: sourceData.diceRefs.pets, todo: sourceData.diceRefs.todo || 0 } }); // 章在这里换了本机编号,结局按先后重记
    const aiDraftKey = aiDraftStorageKey();
    if (aiDraftKey) wx.removeStorageSync(aiDraftKey);
    this.updateAllStatistics();
    if (draft.copyReferenceNotice) modal.show({ title: '复制提醒', content: draft.copyReferenceNotice, showCancel: false, confirmText: '知道了' });
  },

  isBlankTopicDraft() {
    const formData = this.data.formData || {};
    const chapters = formData.chapters || [];
    const hasNamedChapter = chapters.some(chapter => {
      if (!chapter) return false;
      if (chapter.description || chapter.imgArr) return true;
      return (chapter.nodes || []).some(node => node && (node.name || node.description || node.address || node.imgUrl));
    });
    return !formData.name &&
      !formData.subtitle &&
      !formData.description &&
      !formData.imgUrl &&
      !formData.imgArr &&
      !(formData.tickets && formData.tickets.length) &&
      !hasNamedChapter;
  },


  // 分类选择弹窗化(2026-07-31):半屏 cy-category-sheet + 事件回传,不再跳转独立页面
  navigateToCategorySelect: function () {
    this.setData({
      categorySheetVisible: true,
      categorySheetIds: this.data.selectedCategoryIds.join(','),
      // CU-C-45:入口在主题详情面板内(topic-detail-sheet.wxml 的 id=fieldCategory),
      // 两个 sheet 同吃 --cy-z-sheet(800),而详情在 DOM 里更靠后 ⇒ 详情全屏遮罩+面板把
      // 分类弹层整个压住,点分类项/保存都落在详情遮罩上(顺手把详情关掉)。所以打开分类
      // 必须同时关掉详情 —— 与合作者选择器同一套互斥,不是靠遮罩顺带挡住。
      topicDetailShow: false,
      // 与合作者选择器互斥。两者都套 cy-sheet、同吃 --cy-z-sheet(800),谁盖谁只由 DOM 顺序决定。
      // 2026-08-01 automator 实测:同时 show 时 DOM 里能查到 2 个各自带 sh__mask 的 cy-sheet,
      // 两块 panel 几乎完全重叠(合作者 top=377/h=467、分类 top=387/h=457,都贴底 844),
      // 叠成两层全屏遮罩,下层面板被夹在遮罩之间发暗、顶部还露出约 10px。
      // 此前摸不到只是因为先开那个的全屏遮罩顺带挡住了另一个入口,不是代码级互斥 —— 这里把闸写进代码。
    });
  },

  onCategorySelect: function (e) {
    this.updateCategorySelection(e.detail.selectedIds, e.detail.selectedCategories);
  },

  onCategorySheetClose: function () {
    // CU-M-160:这一层是叠在「编辑主题」之上的,关掉最上层必须回到原编辑上下文。
    // 开分类时把详情关掉是为了躲同档遮罩互压(CU-C-45),不是要退出编辑主题 ——
    // 不补这一句,用户点完右上角 ✕ 直接落回主编辑器,填了一半的主题描述得重开一层才看得见。
    // 只有 topic-detail-sheet 的 id=fieldCategory 一处会打开这个弹层,所以「关分类 ⇒ 开详情」
    // 恒等于回到它上一层;两者仍是先后出现,不违反 dual-sheet-mutex 那条互斥。
    this.setData({ categorySheetVisible: false, topicDetailShow: true });
  },

  // 从分类选择弹窗回调更新选择 - 需要同时接收ID和名称
  updateCategorySelection: function (selectedIds, selectedCategories) {
    const that = this;

    const selectedCategoryIds = selectedIds || [];
    const selectedCategoryNames = selectedCategories ? selectedCategories.map(item => item.categoryName) : [];
    const selectedCategoryNamesStr = selectedCategoryNames.join('，');

    that.setData({
      selectedCategoryIds: selectedCategoryIds, // 正确更新 selectedCategoryIds
      'errors.categoryIds': '',
      selectedCategoryNames: selectedCategoryNames,
      selectedCategoryNamesStr: selectedCategoryNamesStr,
      'formData.categoryIds': selectedCategoryIds.join(',')
    }, () => that.refreshPrimaryActionState());


    // console.log('更新选中的分类数据:', {
//       ids: selectedCategoryIds,
//       names: selectedCategoryNames,
//       namesStr: selectedCategoryNamesStr,
//       list: selectedCategories
//     });
  },

  // 显示添加章节弹框
  showAddChapter(e) {
    this._syncRuntimeStats();
    const dataset = (e && e.currentTarget && e.currentTarget.dataset) || {};
    let chapterIndex = dataset.index;
    // 计算下一个章节的编号
    const currentChapterCount = this.data.formData.chapters.length;
    const nextChapterNumber = currentChapterCount + 1;
    const defaultChapterName = `第${nextChapterNumber}章`;
    this._openChapterRules(currentChapterCount);

    this._assignPendingLocalId = '';
    this.setData({
      storyCarol: isCarol(this.data.editingTopicId), chapterSlide: false,
      popChapterAction: 0,
      popChapter: true, chapterVideoError: '', 'mounted.chapter': true,
      popChapterIndex: chapterIndex,
      chapterForm: emptyChapterForm(defaultChapterName)
    });
    if (Number(this.data.formData.productType) === 2) this.loadMerchantCategories();
  },
  // 折叠/展开章节(_collapsed 为 '_' 前缀前端态,提交时由 _stripLocalFields 自动剥离)
  toggleChapterCollapse(e) {
    const ci = e.currentTarget.dataset.chapterindex;
    const chapters = this.data.formData.chapters;
    if (ci == null || !chapters[ci]) return;
    this.setData({ ['formData.chapters[' + ci + ']._collapsed']: !chapters[ci]._collapsed }); // L03-040:只翻这一章的折叠位
  },
  // ★ setData 回调里的 updateAllStatistics 不是"顺手刷一下",少了它就是一条死锁
  //   (2026-09-05 用户实测:「先添加了,再删除了,就没办法再添加了」)。
  //   starterAction 是派生态,只在 refreshPrimaryActionState 里算:加了一章并写进内容后
  //   它变成 null;删掉这章若不重算,它就一直是 null —— 而空态卡的 CTA 挂
  //   `wx:if="{{starterAction}}"`、「添加章节」行挂 `wx:if="{{chapters.length || pendingMaterials.length}}"`,
  //   删掉最后一章时两个条件同时不成立,页面上**再没有任何添加章节的入口**。
  //   顺带 chapterStats / totalStats / completeness / canPublish 也都会停在删除前的值,
  //   底栏「发布」还是亮的,要到发布时才被打回。
  deleteChapter(e) {
    const that = this;
    const popChapterIndex = Number(this.data.popChapterIndex); // L03-165:统一成数字,运行配置与章节过滤用同一个下标
    modal.show({
      title: '确认删除章节',
      // CU-C-158 的可见入口已补上:删完底部出 5 秒「已删除章节 · 撤销」条(_pageUndoBar),
      // 撤销走同一个 _undoStack 快照。分支去向按章号记,删章后顺带前移/改回「继续本章」。
      content: '删除后 5 秒内可以撤销。',
      success(r) {
        if (!r.confirm) return;
        that._pushUndo();
        that._removeRuntimeChapter(popChapterIndex);
        that.destroyPreviewAudio(); // R9-36:删除章节同样关闭弹层,预听一并停
        const remapped = proEditorStory.remapBranchTargetsAfterChapterRemoval(
          that.data.formData.chapters.filter((_, index) => index !== popChapterIndex), popChapterIndex);
        that._setChapters(remapped.chapters, {
          popChapter: false,
          chapterSettingsFromStory: false
        }, () => {
          that.updateAllStatistics();
          that._pageUndoBar(remapped.reset ? '已删除章节，' + remapped.reset + ' 条分支改回继续本章' : '已删除章节');
        });
      }
    });
  },
  // 未点完成的章节字段仅随本机草稿恢复，不把旧正文、节点或其他章的语音覆盖回来。
  _chapterSheetDraft() {
    const d = this.data;
    const chapter = d.formData.chapters[d.popChapterIndex];
    return {
      key: chapter._localId, form: chapterSheetPatch(d.chapterForm, d.formData.productType),
      voice: d.chapterVoiceOn, lines: (this._corridor || []).filter(b => this._corridorMine(b)),
      lost: this._chapterLostEdited ? d.chapterLostLines : null,
      rules: d.runtimeChapterRules, ration: d.runtimeChapterRation,
      costs: d.runtimeChapterCostRows, options: d.runtimeChapterCostOptions,
    };
  },
  _resumeChapterSheet() {
    const d = this.data;
    if (d.storyCarol || !d.popChapter) return;
    const initial = this._chapterSheetDraft();
    this._chapterInitial = initial.key ? JSON.stringify(initial) : '';
    const saved = this._chapterResume;
    if (!initial.key || saved?.key !== initial.key) return;
    const chapterForm = { ...d.chapterForm, ...chapterSheetPatch(saved.form, d.formData.productType) };
    if (Array.isArray(saved.lines)) this._corridor = this._corridor.filter(b => !this._corridorMine(b)).concat(saved.lines);
    if (saved.lost != null) this._chapterLostEdited = true;
    this.setData({ chapterForm, chapterVoiceOn: saved.voice ?? initial.voice,
      ...(saved.rules ? { runtimeChapterRules: { ...saved.rules, index: d.popChapterIndex } } : {}),
      ...(saved.ration ? { runtimeChapterRation: saved.ration } : {}),
      ...(saved.costs ? { runtimeChapterCostRows: saved.costs } : {}),
      ...(saved.options ? { runtimeChapterCostOptions: saved.options } : {}),
      ...(saved.lost != null ? { chapterLostLines: saved.lost } : {}) });
    this._refreshOverflowOptions();
    this._refreshChapterCast(chapterForm.castIds);
    this._corridorRender();
  },
  _clearChapterSheetDraft(cancelled) {
    this._chapterInitial = '';
    if (!this._chapterResume || this._chapterResume.key !== this.data.chapterForm._localId) return;
    this._chapterResume = null;
    if (cancelled && this._draftAutosaveReady) this._persistDraftEnvelope();
  },
  //显示编辑章节弹框
  showEditChapter(e) {
    this._syncRuntimeStats();
    var that = this
    let chapterIndex = e.currentTarget.dataset.index;
    this._openChapterRules(Number(chapterIndex));
    this._refreshLookView(); // 配色行跟着主题外观走
    let newChapters = that.data.formData.chapters[chapterIndex];
    let chapterForm = Object.assign({}, newChapters, {
      categoryId: newChapters.categoryId || null,
      allowedCategoryIds: allowedCategoryCsv(newChapters.categoryId, newChapters.allowedCategoryIds),
      _roleNeed: parseRoleNeed(newChapters.roleNeed),
      recruitEnabled: Number(newChapters.recruitEnabled) === 1 ? 1 : 0,
      termsMode: ['PERK', 'TRAFFIC', 'REVSHARE'].includes(newChapters.termsMode) ? newChapters.termsMode : 'PERK',
      perkMinValue: newChapters.perkMinValue == null ? null : String(newChapters.perkMinValue),
      maxPerHeadFee: newChapters.maxPerHeadFee == null ? null : String(newChapters.maxPerHeadFee),
      maxMerchant: Number.isInteger(Number(newChapters.maxMerchant)) ? Number(newChapters.maxMerchant) : 0,
      required: Number(newChapters.required) === 0 ? 0 : 1,
      atmospherePreset: normalizeAtmosphere(newChapters.atmospherePreset),
    });
    this._assignPendingLocalId = '';
    this._chapterLostEdited = false;
    const lostLines = diceRun.runOf(this.data.formData.journeyRules)?.lostLines;
    this.setData({
      storyCarol: isCarol(this.data.editingTopicId),
      chapterSlide: !!(this.data.chapterSettingsFromStory && this.data.chapterSlide),
      chapterForm: chapterForm,
      chapterLostLines: Array.isArray(lostLines) ? lostLines.join('\n') : '',
      popChapter: true, chapterVideoError: '', 'mounted.chapter': true,
      popChapterAction: 1,
      popChapterIndex: chapterIndex,
    }, () => { this._openChapterPeople(newChapters, Number(chapterIndex)); this._resumeChapterSheet(); this._syncChapterEndingOptions(this.data.chapterForm.ending); this._refreshChapterEndingError(); });
    this._refreshStructureSummary(); // structure
    if (Number(that.data.formData.productType) === 2) that.loadMerchantCategories();
  },
  
  onSubtitleChange(e) {
    this.setData({
      'formData.subtitle': e.detail.value
    });
  },
  // 举办方式：是否允许路线进入商家池
  onMerchantPoolChange(e) {
    if (this.data.editScope === 'WHITELIST') return;
    this.setData({
      'formData.openMerchantPool': e.detail.value
    });
  },

  // 开放范围·俱乐部承接(2026-09-15 裁决 12B:默认开,主办可手动关)
  onClubPoolChange(e) {
    if (this.data.editScope === 'WHITELIST') return;
    this.setData({
      'formData.openClubPool': e.detail.value
    });
  },

  onTeamSupportChange(e) {
    this.setData({ 'formData.teamMode': e.detail.value ? 1 : 0 })
  },

  onTeamModeSelect(e) {
    this.setData({ 'formData.teamMode': Number(e.currentTarget.dataset.mode) })
  },

  onTeamMaxMembersChange(e) {
    const options = this.data.teamMemberOptions
    this.setData({ 'formData.teamMaxMembers': options[Number(e.detail.value)] })
  },

  // 章节承接的品类与 mms_merchant.category_id 同口径；parentid 必须显式传字符串 "0"，
  // ApiCategoryController 会直接调用 parentid.equals("0")。
  loadMerchantCategories() {
    if (this._merchantCategoryLoading || this.data.merchantCategoryList.length) return;
    const that = this;
    that._merchantCategoryLoading = true;
    app.sendRequest({
      hideLoading: true,
      url: '/api/category/list',
      method: 'POST',
      data: { type: 'MERCHANT', parentid: '0' }, // M-16:章节招募品类 = 商家行业(type 1 + 6),不是主题类别
      success(res) {
        if (res.code == '200' && Array.isArray(res.data)) {
          that.setData({ merchantCategoryList: res.data });
        } else cyToast((res && res.msg) || '商家行业读取失败，请重试'); // L03-164:列表仍空,下次打开会重读
      },
      complete() {
        that._merchantCategoryLoading = false;
      }
    });
  },

  // 开放范围:是否开放给俱乐部承接(P0-4,俱乐部在合作池申请→商家发带条款邀约→接受成合作)

  // 加载我创建的俱乐部(达人多俱乐部:仅 owned[]),用于发布经典定向团时选归属
  loadMyClubs() {
    const that = this;
    const owner = memberId(app);
    app.sendRequest({
      hideLoading: true,
      url: '/api/club/my',
      method: 'POST',
      success(res) {
        if (that._unloaded || owner !== memberId(app)) return; // L03-154:卸载/换号后的迟到回包不写页面
        if (!res || res.code != '200' || !res.data) return;
        let owned = res.data.owned || [];
        if (owned && !Array.isArray(owned)) owned = [owned]; // 兼容单对象
        owned = owned.filter(c => c && (c.status === 1 || c.status === '1' || c.status == null));
        // 只取已通过(status=1)的俱乐部;单个则默认选中
        const patch = { myClubs: owned };
        const lockedId = that.data.formData.clubId;
        if (lockedId) {
          // 从俱乐部入口锁定:预选传入的归属俱乐部
          let lockedIdx = -1;
          for (let i = 0; i < owned.length; i++) {
            if (String(owned[i].id) === String(lockedId)) { lockedIdx = i; break; }
          }
          // L03-164:锁定的俱乐部不在「我的已通过俱乐部」里时不再沿用旧下标(否则选择器显示的是另一家)
          patch.clubIndex = lockedIdx;
        } else if (owned.length === 1) {
          patch.clubIndex = 0;
          patch['formData.clubId'] = owned[0].id;
        }
        that.setData(patch, () => that.refreshPrimaryActionState());
      }
    });
  },

  // 选择归属俱乐部
  onClubChange(e) {
    const idx = Number(e.detail.value);
    const club = this.data.myClubs[idx];
    if (!club) return;
    this.setData({ clubIndex: idx, 'formData.clubId': club.id }, () => this.refreshPrimaryActionState());
  },
  // 章节名称输入框变化处理
  onNameChange(e) {
    this.setData({
      'formData.name': String(e.detail.value == null ? '' : e.detail.value).replace(/[\r\n]+/g, ''),   // 标题是折行显示的多行框,回车不进名字
      'errors.name': ''
    }, () => this.refreshPrimaryActionState());
  },
  // 章节名称输入框变化处理
  onChapterNameInputChange(e) {
    this.setData({
      'chapterForm.name': e.detail.value
    });
  },
  // 章节剧情:弹窗内唯一编辑入口(2026-08-10 从章节卡的页面内 textarea 迁来)
  onChapterDescInput(e) {
    this.setData({ 'chapterForm.description': e.detail.value });
  },

  onChapterLostInput(e) {
    if (this.data.storyCarol || this.data.editScope !== 'FULL' || !this.data.diceOn) return;
    this._chapterLostEdited = true;
    this.setData({ chapterLostLines: e.detail.value });
  },

  onChapterAtmosphereSelect(e) {
    this.setData({ 'chapterForm.atmospherePreset': normalizeAtmosphere(e.currentTarget.dataset.value) });
  },

  onChapterRecruitToggleChange(e) {
    const enabled = !!(e.detail && e.detail.value);
    const form = this.data.chapterForm || {};
    this.setData({
      'chapterForm.recruitEnabled': enabled ? 1 : 0,
      'chapterForm.termsMode': ['PERK', 'TRAFFIC', 'REVSHARE'].includes(form.termsMode) ? form.termsMode : 'PERK',
      'chapterForm.maxMerchant': Number.isInteger(Number(form.maxMerchant)) ? Number(form.maxMerchant) : 0,
    });
    if (enabled) this.loadMerchantCategories();
  },

  onChapterMerchantCategoryChange(e) {
    const category = this.data.merchantCategoryList[Number(e.detail.value)];
    if (!category || category.id == null) return;
    // 换主品类:新主品类放首位,原主品类退出,其余已选保留
    this.setData({
      'chapterForm.categoryId': Number(category.id),
      'chapterForm.category': category.categoryName || '',
      'chapterForm.allowedCategoryIds': allowedCategoryCsv(category.id,
        String((this.data.chapterForm || {}).allowedCategoryIds || '').split(',').slice(1).join(',')),
    });
  },

  onChapterAllowedCategoryToggle(e) {
    const form = this.data.chapterForm || {};
    const id = Number(e.currentTarget.dataset.id);
    const primary = Number(form.categoryId);
    if (!(id > 0) || !(primary > 0) || id === primary) return;
    const ids = String(form.allowedCategoryIds || '').split(',').map(Number).filter(value => value > 0 && value !== primary);
    const at = ids.indexOf(id);
    if (at >= 0) ids.splice(at, 1);
    else if (ids.length >= 7) { cyToast('最多选择 8 个品类'); return; }
    else ids.push(id);
    this.setData({ 'chapterForm.allowedCategoryIds': allowedCategoryCsv(primary, ids.join(',')) });
  },

  onChapterMaxMerchantInput(e) {
    const raw = String((e.detail && e.detail.value) || '').replace(/[^\d]/g, '');
    this.setData({ 'chapterForm.maxMerchant': raw === '' ? 0 : Number(raw) });
  },

  onChapterTermsModeChange(e) {
    const termsMode = e.currentTarget.dataset.mode;
    if (termsMode !== 'PERK' && termsMode !== 'TRAFFIC' && termsMode !== 'REVSHARE') return;
    if (termsMode === 'REVSHARE' && (Number(this.data.formData.productType) !== 2 || !(Number(this.data.formData.clubId) > 0))) return;
    this.setData({
      'chapterForm.termsMode': termsMode,
      'chapterForm.perkMinValue': termsMode === 'PERK' ? this.data.chapterForm.perkMinValue : null,
      'chapterForm.maxPerHeadFee': termsMode === 'REVSHARE' ? this.data.chapterForm.maxPerHeadFee : null
    });
  },

  onChapterPerkMinValueInput(e) {
    const raw = priceInput.typingPrice(e.detail && e.detail.value); // L03-044:与计酬上限同一规则
    this.setData({ 'chapterForm.perkMinValue': raw === '' ? null : raw });
  },

  onChapterMaxPerHeadFeeInput(e) {
    const raw = priceInput.typingPrice(e.detail && e.detail.value);
    this.setData({ 'chapterForm.maxPerHeadFee': raw === '' ? null : raw });
  },

  normalizeChapterMerchantConfig(chapter) {
    chapter.required = Number(chapter.required) === 0 ? 0 : 1;
    chapter.recruitEnabled = Number(chapter.recruitEnabled) === 1 ? 1 : 0;
    if (Number(this.data.formData.productType) !== 2 || chapter.recruitEnabled !== 1) return true;
    if (!(Number(chapter.categoryId) > 0)) {
      cyToast('请选择适合商家的招募品类');
      return false;
    }
    chapter.allowedCategoryIds = allowedCategoryCsv(chapter.categoryId, chapter.allowedCategoryIds);
    if (chapter.termsMode !== 'PERK' && chapter.termsMode !== 'TRAFFIC' && chapter.termsMode !== 'REVSHARE') {
      cyToast('请选择平台条款档');
      return false;
    }
    const maxMerchant = Number(chapter.maxMerchant);
    if (!Number.isInteger(maxMerchant) || maxMerchant < 0 || maxMerchant > 127) {
      cyToast('商家名额填 0 到 127 的整数');
      return false;
    }
    chapter.maxMerchant = maxMerchant;
    if (chapter.termsMode === 'REVSHARE') {
      const fee = chapter.maxPerHeadFee == null ? '' : String(chapter.maxPerHeadFee).trim();
      if (!(Number(this.data.formData.clubId) > 0) || !priceInput.isValidPrice(fee) || Number(fee) <= 0) {
        cyToast('选俱乐部，填大于 0 的整数元');
        return false;
      }
      // L03-044(业主 2026-11-24 默认 A):提交前保持作者填的原样,不转浮点
      chapter.maxPerHeadFee = fee;
      chapter.perkMinValue = null;
      return true;
    }
    chapter.maxPerHeadFee = null;
    if (chapter.termsMode !== 'PERK') {
      chapter.perkMinValue = null;
      return true;
    }
    if (chapter.perkMinValue === '' || chapter.perkMinValue == null) {
      chapter.perkMinValue = null;
      return true;
    }
    // L03-044:权益门槛与计酬上限同一规则 —— 大于 0、最多两位小数,保持原样不转换
    const perkMinValue = String(chapter.perkMinValue).trim();
    if (!priceInput.isValidPrice(perkMinValue) || Number(perkMinValue) <= 0) {
      cyToast('权益门槛须为大于 0 的整数元');
      return false;
    }
    chapter.perkMinValue = perkMinValue;
    return true;
  },

  //章节弹框 完成 按钮
  confirmChapter(e) {
    var that = this
    let chapterAction = that.data.popChapterAction;
    if (!this.data.storyCarol && chapterAction == 1) {
      if (!this.data.popChapter && this._chapterDone) return;
      const name = String(this.data.chapterForm.name || '');
      if (!name.trim()) { cyToast('请填写章节名称'); return false; }
      if (name.length > 30) { cyToast('章节名称最多 30 字'); return false; }
      if (this.data.chapterForm.castOn && this.data.chapterForm.castIds?.length > 6) {
        cyToast('每章最多 6 人'); return false;
      }
    }
    let newChapter = {
      ...this.data.chapterForm
    };
    if (!newChapter.opening && !newChapter.ending) { newChapter.videoUrl = ''; newChapter.videoPosterUrl = ''; }
    newChapter.atmospherePreset = normalizeAtmosphere(newChapter.atmospherePreset);
    if (!this.normalizeChapterMerchantConfig(newChapter)) {
      return false;
    }
    const cityStoryFlow = Number(this.data.formData.productType) === 1 || newChapter.opening === true;

    if (chapterAction == 0) {
      // 如果用户没有修改名称，使用默认名称
      if (!newChapter.name || newChapter.name.trim() === '') {
        const currentChapterCount = this.data.formData.chapters.length;
        const nextChapterNumber = currentChapterCount + 1;
        newChapter.name = `第${nextChapterNumber}章`;
      }


      // 2026-08-10 删除「空剧情写暂无描述」:占位文案在库里和真实剧情长得一样,
      // 城市定向的剧情闸(没剧情不许建节点)会被它整个绕过。空值就保持空值。

      const pending = (this.data.pendingMaterials || []).slice();
      const pendingIndex = pending.findIndex(item => item._localId === this._assignPendingLocalId);
      if (this._assignPendingLocalId && pendingIndex < 0) {
        cyToast('待编排素材已不存在');
        return false;
      }
      if (pendingIndex >= 0 && !cityStoryFlow) {
        const issue = proEditorMaterials.arrangementIssue({
          productType: this.data.formData.productType,
          chapter: newChapter,
          material: pending[pendingIndex],
        });
        if (issue) {
          cyToast(issue.message);
          return false;
        }
        if (!this._canAddFormalNodes(() => this.confirmChapter(e))) return false;
        newChapter.nodes = newChapter.nodes || [];
        newChapter.nodes.push(proEditorMaterials.nodeFromMaterial(pending[pendingIndex], 1));
        pending.splice(pendingIndex, 1);
      }
      newChapter._localId = newChapter._localId || this._genLocalId();
      newChapter.nodes = newChapter.nodes || [];
      if (cityStoryFlow) {
        newChapter.required = 1;
        newChapter.schemaVersion = 1;
        newChapter.blocks = [];
        newChapter.description = '';
      }
      // L03-001:直接新建(_createChapterDirect)不打开章节规则,规则草稿是上一章/默认值;只在为本章打开过规则时才保存
      const rulesOpenForNew = !newChapter.opening && this._chapterRulesOpenFor === this.data.formData.chapters.length;
      if (rulesOpenForNew && !this._saveChapterRules()) return false;
      this._chapterRulesOpenFor = null;
      this._pushUndo();
      if (newChapter.opening) this._prependRuntimeChapter();
      let updatedChapters = newChapter.opening
        ? [newChapter, ...this.data.formData.chapters] : [...this.data.formData.chapters, newChapter];
      const pendingStoryMaterial = cityStoryFlow ? this._assignPendingLocalId : '';
      this.destroyPreviewAudio(); // R9-36:完成新增=弹层关闭,正在播的本章旁白一起收
      this._assignPendingLocalId = '';
      this._setChapters(updatedChapters, {
        pendingMaterials: pending,
        'popChapter': false,
        // 重置表单，但为下一个章节预填名称
        chapterForm: emptyChapterForm(`第${updatedChapters.filter(chapter => !chapter.opening).length + 1}章`)
      }, () => {
        if (!cityStoryFlow) return;
        this.setData({ storyPendingMaterialLocalId: pendingStoryMaterial || '' });
        this.openStoryEditor({ currentTarget: { dataset: { index: newChapter.opening ? 0 : updatedChapters.length - 1 } } });
      });
    } else {
      // 编辑现有章节的逻辑保持不变
      let chapterIndex = that.data.popChapterIndex;
      // 同上:不再用占位文案凑完成态
      // L03-041:不原地改 this.data。弹层开着时故事流可能已改了本章的块、节点和概述，
      // 只回写弹层自己的字段，避免用打开时的整章快照把那些改动盖掉。
      const chapters = that.data.formData.chapters.slice();
      let lostRun;
      if (this._chapterLostEdited && this.data.diceOn && !this.data.storyCarol && this.data.editScope === 'FULL') {
        const run = diceRun.runOf(this.data.formData.journeyRules);
        if (!run || !run.enabled) return false;
        const lines = this.data.chapterLostLines.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (lines.length > 5) { cyToast('掷输后续最多 5 行'); return false; }
        if (lines.join('\n').length > 600) { cyToast('掷输后续最多 600 字'); return false; }
        lostRun = { ...run };
        if (lines.length) lostRun.lostLines = lines;
        else delete lostRun.lostLines;
      }
      if (!this._chapterVoiceReady()) return false;
      if (!this._saveChapterRules()) return false;
      this._chapterRulesOpenFor = null;
      this._pushUndo();
      if (lostRun) {
        this.onDiceRunChange({ detail: { value: lostRun } });
        const saved = diceRun.runOf(this.data.formData.journeyRules);
        if (!saved || JSON.stringify(saved.lostLines) !== JSON.stringify(lostRun.lostLines)) return false;
      }
      this._saveChapterVoice();
      if (!this.data.storyCarol) {
        this._chapterDone = true;
        this._clearChapterSheetDraft();
      }
      chapters[chapterIndex] = Object.assign({}, chapters[chapterIndex], chapterSheetPatch(newChapter, this.data.formData.productType));
      this.destroyPreviewAudio(); // R9-36:完成编辑=弹层关闭,正在播的本章旁白一起收
      this._assignPendingLocalId = '';
      this._setChapters(chapters, {
        'popChapter': false,
        // 退场时保留原画面，下次打开由 showEditChapter 填入最新数据。
        chapterForm: this.data.chapterSlide ? this.data.chapterForm : emptyChapterForm()
      }, undefined, chapterIndex);
      // 从故事流进来的:完成只收章节设置,回到正在写的地方
      if (this.data.chapterSettingsFromStory) {
        const derived = this._storyDerived(chapters[chapterIndex], chapterIndex);
        this.setData({
          chapterSettingsFromStory: false,
          storySegs: derived.storySegs,
          storyListNo: derived.storyListNo,
          storyCover: derived.storyCover,
          storyScene: derived.storyScene,
          storySceneView: derived.storySceneView,
          storyCaps: derived.storyCaps,
          storyGalleryCells: derived.storyGalleryCells,
          storyBranchToLabel: derived.storyBranchToLabel,
        }, () => { if (!this.data.storyCarol) this._renderStoryScene('main'); });
      }
    }

    this.updateAllStatistics();
  },

  // 故事流底栏「下一步」→ 编辑章节。与章节卡上的「编辑章节」是同一个弹窗,
  // 区别只在**从哪进来**(用户 2026-09-05 定):从这里进来是叠层(故事流留在下层),
  // 完成后两层一起收;从章节卡进来是单层,完成只收弹窗。
  // 叠不叠层不需要额外的层级机制 —— pop-model z-index=333 本来就压在 story-editor(240)之上,
  // 这里只是**不关故事流**而已;下层压暗由 .story-editor.is-stacked 负责。
  openChapterSettingsFromStory(e) {
    if (!this.data.storyCarol && this.data.popChapter) return;
    this.setData({ chapterSettingsFromStory: true, chapterSlide: !this.data.storyCarol && !readReducedMotion() });
    this.showEditChapter(e);
  },

  addChapterCast() {
    if (!this.data.storyCarol && this.data.chapterCast.length >= 6) return;
    this.addCastMember();
  },
  selectChapterCast(e) {
    const id = e.currentTarget.dataset.id;
    const ids = this.data.chapterForm.castIds || [];
    if (!this.data.storyCarol && !ids.includes(id) && ids.length >= 6) return cyToast('每章最多 6 人');
    this.toggleChapterCast(e);
  },

  // 关闭章节弹框
  cancelChapter(e) {
    if (!this.data.storyCarol) this._clearChapterSheetDraft(true);
    // R9-36:弹层里预听的是本章旁白,取消后弹层与播放入口一起消失,
    // 不停就会留一段在后台响。与 closeStoryEditor/openStoryEditor 同口径。
    this.destroyPreviewAudio();
    this._destroyChapterDurationAudio(); // L03-048:关弹窗时探时长的音频一起收
    this._abortChapterVideoUpload(); // L03-089:取消章节编辑时中止在途的章节视频上传
    this._chapterRulesOpenFor = null;
    this._assignPendingLocalId = '';
    this.setData({
      popChapter: false,
      popChapterIndex: 0,
      chapterSettingsFromStory: false
    })
  },
  // 显示编辑节点弹框
  showEditNodes(e) {
    this._openNodeEditor(Number(e.currentTarget.dataset.chapterindex), Number(e.currentTarget.dataset.nodeindex));
  },
  onImgRenditionError(e) { imageUrl.onImgRenditionError.call(this, e); }, // L03-099:缩略图出错退回原图一次 + 会话熔断
  toggleNodePhotos() { this.setData({ nodePhotosOpen: !this.data.nodePhotosOpen }); },
  // L03-047:列表「编辑」与点地图 pin 共用一个开抽屉入口,整套抽屉状态一次重置,不会带着上一个节点的子页/绑定行打开
  _openNodeEditor(chapterIndex, nodeIndex, fromMap) {
    const chapter = (this.data.formData.chapters || [])[chapterIndex];
    const node = chapter && (chapter.nodes || [])[nodeIndex];
    if (!node) return;
    const nodesForm = Object.assign({}, node);
    if (this._templateDetailsById && this._templateDetailsById[node.templateId])
      nodesForm.templateInfo = this._templateDetailsById[node.templateId];
    // 玩法开关不入库,由 templateId 派生:绑过模板就是"开"。
    // 不派生的话,已配玩法的节点重开抽屉会显示成"关",看着像配置丢了。
    nodesForm.showTemplate = !!templateAdoption.id(node.templateId);
    // 抽屉里的「文字说明」要跳二级页,而二级页按 index 定位,所以开抽屉时一并记下(L03-034:实例字段,不进 data)
    this._inlineEdit = { chapterIndex, nodeIndex };
    this._editTargetChapterLid = chapter._localId;
    this._editingPendingLocalId = '';
    this._nodeDraftDestination = 'formal';
    this.setData({
      nodesForm,
      popChapterNodes: true,
      popChapterNodesAction: 1,
      nodeSheetView: 'detail',
      editTargetNodeLid: node._localId,
      nodeBindingRows: [], nodeBindingError: '', nodeBindingErrorKey: '',
      nodePlanEndingRows: [], nodePlanEndingError: '',
      selectedNodeLid: fromMap ? node._localId : this.data.selectedNodeLid, // 点 marker → 列表同步高亮
    });
    this._openNodeBinding(nodesForm);
    this._openFeVisitConfig(node);
    this._refreshStructureSummary(); // structure
    if (node.templateId && !(nodesForm.templateInfo && Object.prototype.hasOwnProperty.call(nodesForm.templateInfo, 'advancedConfigJson')))
      this._loadNodeTemplateDetail(node);
  },
  // 点地图 pin → 用 _markerMap 反查打开该节点编辑(复用 showEditNodes 效果)
  onMarkerTap(e) {
    const markerId = (e.detail && e.detail.markerId != null) ? e.detail.markerId : e.markerId;
    const m = this._markerMap && this._markerMap[markerId];
    if (!m) return;
    if (m.pendingLocalId) {
      this.editPendingMaterial({ currentTarget: { dataset: { localid: m.pendingLocalId } } });
      return;
    }
    const chapters = this.data.formData.chapters || [];
    const ci = chapters.findIndex(c => c._localId === m.chapterLid);
    if (ci < 0) return;
    const node = (chapters[ci].nodes || []).find(n => n._localId === m.nodeLid);
    if (!node) return;
    if (Number(this.data.formData.productType) === 1) {
      this.openStoryEditor({ currentTarget: { dataset: { index: ci } } });
      cyToast('已定位到故事流，请点节点卡编辑');
      return;
    }
    const ni = (chapters[ci].nodes || []).indexOf(node);
    this._openNodeEditor(ci, ni, true);
    this.buildRouteMap();
  },
  // 点列表序号圈 → 仅定位+高亮(不打开编辑抽屉),并把地图中心移到该节点
  selectNode(e) {
    const { chapterindex, nodeindex } = e.currentTarget.dataset;
    const chapters = (this.data.formData && this.data.formData.chapters) || [];
    const chapter = chapters[chapterindex];
    if (!chapter) return;
    const node = (chapter.nodes || [])[nodeindex];
    if (!node) return;
    const lat = Number(node.latitude);
    const lng = Number(node.longitude);
    const patch = { selectedNodeLid: node._localId };
    if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
      patch.mapCenter = { longitude: lng, latitude: lat };
      patch.mapScale = Math.max(this.data.mapScale, 16);
    }
    this.setData(patch);
    this.buildRouteMap();
  },
  //关闭节点编辑弹框
  cancelPopChapter(e) {
    this._nodeTemplateLoadToken = (this._nodeTemplateLoadToken || 0) + 1;
    this._loadingSelectedTemplate = 0;
    this._rollbackNodeRouteEdit();
    this._nodeBindingSlots = [];
    this._nodeBindingDraft = null;
    this._inlineEdit = null; // L03-047
    if (!this.data.storyCarol && this.data.storyEditor.show && this._pendingInsertAt != null) {
      this._storyCaret = this._storyPendingCaret;
      this._storyPendingCaret = null;
    }
    this._pendingInsertAt = null;
    this._nodeDraftDestination = 'formal';
    this._editingPendingLocalId = '';
    this._closeFeVisitConfig();
    this.setData({
      popChapterNodes: false,
      nodeSheetView: 'detail',
      nodeBindingRows: [], nodeBindingError: '', nodeBindingErrorKey: '',
      nodePlanEndingRows: [], nodePlanEndingError: '',
    })
  },
  // 显示添加节点弹框
  showAddNode(e) {
    let chapterIndex = e.currentTarget.dataset.chapterIndex;
    let chapter = this.data.formData.chapters[chapterIndex];
    if (!chapter) return;
    const issue = proEditorPolicy.formalNodeCreationIssue(this.data.formData, chapterIndex);
    if (issue) {
      cyToast(issue.message);
      return;
    }
    this._nodeBindingSlots = [];
    this._nodeBindingDraft = null;
    this._inlineEdit = null; // L03-034:只作回调身份守卫,不渲染,不进 data
    this._editTargetChapterLid = chapter._localId;
    this._editingPendingLocalId = '';
    this._nodeDraftDestination = 'formal';
    this.setData({
      popChapterNodes: true,
      popChapterNodesAction: 0,
      nodeSheetView: 'detail',
      editTargetNodeLid: '',
      nodesForm: this._emptyNodesForm(),
      nodeBindingRows: [], nodeBindingError: '', nodeBindingErrorKey: '',
      nodePlanEndingRows: [], nodePlanEndingError: '',
    })
  },
  // 节点描述输入框变化处理
  onNodesDescriptionInputChange(e) {
    this.setData({
      'nodesForm.description': e.detail.value
    });
  },

  // 删除节点
  deleteNode(e) {
    if (Number(this.data.formData.productType) === 1 && this.data.storyEditor.show) {
      const chapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
      const block = chapter && (chapter.blocks || []).find(item => {
        return item.type === 'node' && item.nodeKey === this.data.editTargetNodeLid;
      });
      if (block) {
        this.removeStoryNode({ currentTarget: { dataset: { blockkey: block.key } } });
        return;
      }
    }
    const chapters = JSON.parse(JSON.stringify(this.data.formData.chapters || []));
    const ci = chapters.findIndex(c => c._localId === this._editTargetChapterLid);
    if (ci < 0) {
      cyToast('未找到章节');
      return;
    }
    const nodes = chapters[ci].nodes || [];
    const ni = nodes.findIndex(n => n._localId === this.data.editTargetNodeLid);
    if (ni < 0) {
      cyToast('未找到节点');
      return;
    }
    modal.show({
      title: '确认删除',
      content: '节点会移到待编排区，5 秒内可以撤销。',
      success: (r) => {
        if (!r.confirm) return;
        const previousRouteNodes = this._routeNodes();
        const removed = nodes.splice(ni, 1)[0];
        const material = proEditorMaterials.materialFromNode(removed, 'node');
        const binding = this._removeNodeTemplateBinding(removed);
        const ruleRefs = this._removeNodeRuleRefs(removed);
        chapters[ci].nodes = nodes;
        const pending = (this.data.pendingMaterials || [])
          .filter(item => item._localId !== material._localId)
          .concat([material]);
        this._appendPendingRemoval({
          kind: 'material',
          chapterLid: chapters[ci]._localId,
          nodeIndex: ni,
          material,
          node: removed,
          binding,
          ruleRefs,
        });
        if (this._pendingUndoTimer) clearTimeout(this._pendingUndoTimer);
        this._setChapters(chapters, {
          pendingMaterials: pending,
          popChapterNodes: false,
          popChapterNodesAction: 0,
          pendingUndo: { show: true, materialLocalId: material._localId, text: '节点已移到待编排区' },
        });
        this._realignStoryRouteGraph(previousRouteNodes);
        this._pruneRouteGraphToCurrentNodes();
        this._commitNodeRouteEdit();
        this.updateAllStatistics();
        cyToast(ruleRefs && ruleRefs.note ? '已移到待编排区，' + ruleRefs.note : '已移到待编排区');
        this._pendingUndoTimer = setTimeout(() => {
          this._pendingUndoTimer = null;
          this._pendingUndoSnapshot = null;
          this.setData({ pendingUndo: { show: false, materialLocalId: '', text: '' } });
        }, 5000);
        if (this._pendingUndoTimer && typeof this._pendingUndoTimer.unref === 'function') {
          this._pendingUndoTimer.unref();
        }
      }
    });
  },

  undoPendingRemoval() {
    const snapshot = this._pendingUndoSnapshot;
    if (!snapshot) return;
    const removals = Array.isArray(snapshot.removals) ? snapshot.removals.slice() : [];
    if (removals.length) {
      const chapterIds = new Set((this.data.formData.chapters || []).map((item) => item._localId));
      const pendingIds = new Set((this.data.pendingMaterials || []).map((item) => item._localId));
      const canRestore = removals.every((removal) => chapterIds.has(removal.chapterLid)
        && (removal.kind !== 'material'
          || (removal.material && pendingIds.has(removal.material._localId))));
      if (!canRestore) return;
      try {
        const restoredChapters = JSON.parse(JSON.stringify(this.data.formData.chapters || []));
        let restoredPending = JSON.parse(JSON.stringify(this.data.pendingMaterials || []));
        const restoredRuntime = templateBinding.parse(this.data.formData.themeRuntimeConfig);
        let restoredBindings = false;
        for (let index = removals.length - 1; index >= 0; index -= 1) {
          const removal = removals[index];
          if (removal.binding) {
            restoredRuntime.templateBindings = restoredRuntime.templateBindings || {};
            restoredRuntime.templateBindings[templateBinding.nodeKey(removal.node)] = removal.binding;
            restoredBindings = true;
          }
          if (removal.ruleRefs) {
            // 撤销删除:把删站点时移出的互斥组 / 额外站点原样放回
            removal.ruleRefs.before.forEach((row) => {
              restoredRuntime.chapters = restoredRuntime.chapters || [];
              const target = restoredRuntime.chapters.find((item) => item.index === row.index);
              if (!target) return;
              ['exclusiveGroups', 'extraNodes'].forEach((field) => {
                if (row[field]) target[field] = row[field]; else delete target[field];
              });
            });
            if (removal.ruleRefs.gameBefore) restoredRuntime.gameplayRuntime = removal.ruleRefs.gameBefore;
            restoredBindings = true;
          }
          if (removal.kind === 'material') {
            const chapter = restoredChapters.find((item) => item._localId === removal.chapterLid);
            const pendingIndex = restoredPending
              .findIndex((item) => item._localId === removal.material._localId);
            const insertAt = Math.max(0, Math.min((chapter.nodes || []).length, removal.nodeIndex));
            chapter.nodes = chapter.nodes || [];
            const restoredNode = removal.node
              ? JSON.parse(JSON.stringify(removal.node))
              : proEditorMaterials.nodeFromMaterial(removal.material, insertAt + 1);
            chapter.nodes.splice(insertAt, 0, restoredNode);
            chapter.nodes.forEach((node, nodeIndex) => { node.sortID = nodeIndex + 1; });
            if (pendingIndex >= 0) restoredPending.splice(pendingIndex, 1); // L03-159:同一素材已被前一条撤销放回时不误删别的
          } else {
            const chapterIndex = restoredChapters
              .findIndex((item) => item._localId === removal.chapterLid);
            const result = proEditorStory.applyStoryCommand({
              chapter: restoredChapters[chapterIndex],
              pendingMaterials: restoredPending,
            }, {
              type: 'insertNodeAt',
              index: removal.blockIndex,
              blockKey: removal.block.key,
              node: removal.node,
            });
            restoredChapters[chapterIndex] = result.draft.chapter;
            restoredPending = result.draft.pendingMaterials;
          }
        }
        const restoredRoute = snapshot.route || {
          mode: this.data.formData.routeMode,
          json: this.data.formData.routeGraphJson,
          graph: this._routeGraph,
        };
        this._routeGraph = restoredRoute.graph;
        const open = this.data.storyEditor;
        const active = open && open.show && !this.data.storyCarol && restoredChapters[open.chapterIndex];
        this._setChapters(restoredChapters, {
          ...(active ? { storyListNo: storyInline.listNumbers(active.blocks) } : {}),
          pendingMaterials: restoredPending,
          pendingUndo: { show: false, materialLocalId: '' },
          'formData.routeMode': restoredRoute.mode,
          'formData.routeGraphJson': restoredRoute.json,
          'formData.themeRuntimeConfig': restoredBindings ? JSON.stringify(restoredRuntime) : this.data.formData.themeRuntimeConfig,
        }, () => this.refreshRouteGraph());
      } catch (error) {
        if (this._pendingUndoTimer) clearTimeout(this._pendingUndoTimer);
        this._pendingUndoTimer = null;
        cyToast(app.getRequestErrorMessage(error, '撤销失败'));
        return;
      }
      if (this._pendingUndoTimer) clearTimeout(this._pendingUndoTimer);
      this._pendingUndoTimer = null;
      this._pendingUndoSnapshot = null;
      this.updateAllStatistics();
      cyToast.success('已撤销');
      return;
    }
  },
  // —— 节点重排:上移/下移(可靠兜底)+ movable-view 拖拽 ——
  // 行高常量(rpx):.item-box1 min-height 186 + .li margin-bottom 60(fabu 覆盖)≈ 246
  // 用于 movable-view bindchange/bindtouchend 把实时 y 折算成目标 index。
  // 定位全靠 _localId,重排后 buildRouteMap 经 _markerMap 自然跟随,不引 index 依赖。
  _reorderNode(chapterLid, nodeLid, dir) {
    const chapter = this.data.formData.chapters.find(c => c._localId === chapterLid);
    if (!chapter) return;
    const index = (chapter.nodes || []).findIndex(n => n._localId === nodeLid);
    if (index >= 0) this._moveNodeToIndex(chapterLid, nodeLid, index + dir);
  },
  // —— movable-view 竖向拖拽重排(手柄门控,上下移按钮仍作兜底)——
  // 按住 .drag-handle 才进入拖拽态(dragNodeLid),其余行 disabled;松手折算 y→目标 index。
  onNodeDragStart(e) {
    if (this.data.editScope !== 'FULL') return;
    this.setData({ dragNodeLid: e.currentTarget.dataset.nodelid });
  },
  onNodeDragChange(e) {
    if (this.data.editScope !== 'FULL') return;
    if (e.detail.source === 'touch') this._dragY = e.detail.y; // 实例变量,拖拽中不 setData
  },
  onNodeDragEnd(e) {
    if (this.data.editScope !== 'FULL') {
      this._dragY = null;
      if (this.data.dragNodeLid) this.setData({ dragNodeLid: '' });
      return;
    }
    const ds = e.currentTarget.dataset;
    if (this._dragY == null) {
      if (!this.data.dragNodeLid) return; // L03-100:行内普通点按(照片/定位/⋯)不再触发三次 setData
      this.setData({ dragNodeLid: '', dragNudge: 1 }, () => this.setData({ dragNudge: 0 }));
      return;
    }
    const chapters = (this.data.formData && this.data.formData.chapters) || [];
    const chapter = chapters.find(c => c._localId === ds.chapterlid);
    const maxIdx = chapter ? (chapter.nodes || []).length - 1 : 0;
    const toIdx = Math.max(0, Math.min(maxIdx, Math.round(this._dragY / this.data.rowHpx)));
    this._dragY = null;
    this._moveNodeToIndex(ds.chapterlid, ds.nodelid, toIdx);
    this.setData({ dragNodeLid: '', dragNudge: 1 }, () => this.setData({ dragNudge: 0 })); // L03-162:合并为一次 + 回弹
  },

  // 把节点移动到指定 index(_localId 定位,clamp,撤销快照,重算 sortID,重画地图)
  _moveNodeToIndex(chapterLid, nodeLid, toIdx) {
    if (this.data.editScope !== 'FULL') return;
    let chapters = [...this.data.formData.chapters];
    let ci = chapters.findIndex(c => c._localId === chapterLid);
    if (ci < 0) return;
    let nodes = (chapters[ci].nodes || []).map((n) => Object.assign({}, n)); // L03-040:不原地改页面数据
    let fromIdx = nodes.findIndex(n => n._localId === nodeLid);
    if (fromIdx < 0) return;
    toIdx = Math.max(0, Math.min(nodes.length - 1, toIdx));
    if (toIdx === fromIdx) return;
    const previousRouteNodes = this._routeNodes();
    this._pushUndo();
    let moved = nodes.splice(fromIdx, 1)[0];
    nodes.splice(toIdx, 0, moved);
    nodes.forEach((n, idx) => { n.sortID = idx + 1; }); // 重算 sortID
    chapters[ci] = Number(this.data.formData.productType) === 2
      ? diceRun.orderChapter(chapters[ci], nodes) : Object.assign({}, chapters[ci], { nodes });
    this._setChapters(chapters, null, undefined, ci);
    this._realignStoryRouteGraph(previousRouteNodes);
    this.updateAllStatistics(); // 末尾重画地图;各行 y 经 nodeIndex*rowHpx 自然复位
  },
  // 添加节点
  confirmNode(e) {
    const nodesAction = this.data.popChapterNodesAction;
    const node = Object.assign({}, this.data.nodesForm);
    node.name = String(node.name || '').trim();
    if (!node.name) {
      cyToast('请填写节点名称');
      return;
    }
    const gameplayIssue = proEditorPolicy.storyGameIssue(node);
    if (gameplayIssue) { cyToast(gameplayIssue); return; }
    if (templateAdoption.id(node.templateId) && !(node.templateInfo
      && Object.prototype.hasOwnProperty.call(node.templateInfo, 'advancedConfigJson'))) {
      cyToast('玩法详情未加载，请稍后再完成节点');
      return;
    }
    node.nodeTime = Number(node.nodeTime || 30);

    const editingPending = this._editingPendingLocalId;
    const insertingStoryNode = Number(this.data.formData.productType) === 1
      && this.data.storyEditor.show
      && this._pendingInsertAt !== null;
    if ((this._nodeDraftDestination === 'pending' || editingPending) && !insertingStoryNode) {
      const existing = (this.data.pendingMaterials || []).find(item => item._localId === editingPending);
      const material = proEditorMaterials.materialFromNode(Object.assign({}, node, {
        _localId: editingPending || this._genLocalId(),
      }), existing && existing.kind === 'place' ? 'place' : 'node');
      this._savePendingMaterial(material, editingPending ? '素材已更新' : '已保存到待编排区');
      return;
    }

    const chapters = JSON.parse(JSON.stringify(this.data.formData.chapters || []));
    const chapterIndex = chapters.findIndex(chapter => chapter._localId === this._editTargetChapterLid);
    if (chapterIndex < 0) {
      cyToast('未找到章节');
      return;
    }
    const creationIssue = proEditorPolicy.formalNodeCreationIssue(this.data.formData, chapterIndex);
    if (creationIssue) {
      cyToast(creationIssue.message);
      return;
    }

    const currentNodes = chapters[chapterIndex].nodes || [];
    const nodeIndex = nodesAction === 1
      ? currentNodes.findIndex(item => item._localId === this.data.editTargetNodeLid) : -1;
    if (nodesAction === 1 && nodeIndex < 0) {
      cyToast('未找到节点');
      return;
    }
    node._localId = nodeIndex >= 0
      ? currentNodes[nodeIndex]._localId : (editingPending || this._genLocalId());

    // 故事玩法由模板完成；地点仍需真实坐标，否则留在待编排区。
    if (!node._storyGame && !proEditorPolicy.hasUsableCoords(node)) {
      if (Number(this.data.formData.productType) === 1
          && this.data.storyEditor.show && nodeIndex >= 0) {
        const storyBlock = (chapters[chapterIndex].blocks || []).find(item => {
          return item && item.type === 'node' && item.nodeKey === node._localId;
        });
        if (!storyBlock) {
          cyToast('未找到节点块');
          return;
        }
        try {
          this._pushUndo();
          // ⚠️ removeNode 2026-08-11 起是【真删】,不再自己往待编排区放一份。
          // 所以"移到待编排区"这件事必须在这里显式做完 —— 否则这段 toast 说的话
          // 和实际发生的事对不上,节点直接没了。
          const material = proEditorMaterials.materialFromNode(node, 'node');
          const pending = (this.data.pendingMaterials || [])
            .filter(item => item._localId !== material._localId)
            .concat([material]);
          this._storyCommand({
            type: 'removeNode',
            blockKey: storyBlock.key,
            node,
          }, {
            pendingMaterials: pending,
            popChapterNodes: false,
            popChapterNodesAction: 0,
            storyPendingMaterialLocalId: '',
            nodesForm: this._emptyNodesForm(),
          });
          this._pendingInsertAt = null;
          this._nodeDraftDestination = 'formal';
          this._editingPendingLocalId = '';
          this._removeNodeTemplateBinding(node);
          cyToast('地点待补，已移到待编排区');
        } catch (error) {
          cyToast(app.getRequestErrorMessage(error, '移动节点失败'));
        }
        return;
      }
      const material = proEditorMaterials.materialFromNode(node, 'node');
      const pending = (this.data.pendingMaterials || []).filter(item => item._localId !== material._localId);
      pending.push(material);
      if (nodeIndex >= 0) currentNodes.splice(nodeIndex, 1);
      chapters[chapterIndex].nodes = currentNodes;
      this._pendingInsertAt = null;
      this._nodeDraftDestination = 'formal';
      this._editingPendingLocalId = '';
      this._setChapters(chapters, {
        pendingMaterials: pending,
        popChapterNodes: false,
        popChapterNodesAction: 0,
        storyPendingMaterialLocalId: '',
        nodesForm: this._emptyNodesForm(),
      });
      if (nodeIndex >= 0) this._removeNodeTemplateBinding(node);
      this.updateAllStatistics();
      cyToast('地点待补，已移到待编排区');
      return;
    }

    if (nodesAction === 0) {
      // 新建与待编排转正必须共用同一配额闸，避免先堆 pending 再归章绕过 Lite 上限。
      // 故事玩法不算节点名额(2026-09-23 用户裁决)。
      if (!node._storyGame && !this._canAddFormalNodes(() => this.confirmNode(e))) return;
    }

    if (insertingStoryNode && nodesAction === 0) {
      try {
        this._pushUndo();
        const caret = this._storyPendingCaret;
        this._storyPendingCaret = null;
        const storyChapter = (this.data.formData.chapters || [])[this.data.storyEditor.chapterIndex];
        this._storyCommand(proEditorStory.caretInsertCommand(storyChapter, caret, {
          type: 'insertNodeAt',
          index: this._pendingInsertAt,
          blockKey: this._genLocalId(),
          node,
        }, () => this._genLocalId()), {
          popChapterNodes: false,
          popChapterNodesAction: 0,
          storyPendingMaterialLocalId: '',
          nodesForm: this._emptyNodesForm(),
          selectedNodeLid: node._localId,
        });
        this._pendingInsertAt = null;
        this._nodeDraftDestination = 'formal';
        this._editingPendingLocalId = '';
        this._commitNodeTemplateBinding(node);
        cyToast.success('已插入故事流');
      } catch (error) {
        cyToast(app.getRequestErrorMessage(error, '插入节点失败'));
      }
      return;
    }

    if (Number(this.data.formData.productType) === 1
        && this.data.storyEditor.show && nodeIndex >= 0) {
      try {
        this._pushUndo();
        this._storyCommand({ type: 'editNode', node }, {
          popChapterNodes: false,
          popChapterNodesAction: 0,
          nodesForm: this._emptyNodesForm(),
          selectedNodeLid: node._localId,
        });
        this._nodeDraftDestination = 'formal';
        this._editingPendingLocalId = '';
        this._commitNodeTemplateBinding(node);
        this._commitNodeRouteEdit();
        cyToast.success('节点已更新');
      } catch (error) {
        cyToast(app.getRequestErrorMessage(error, '更新节点失败'));
      }
      return;
    }

    this._pushUndo();
    if (nodeIndex >= 0) currentNodes[nodeIndex] = node;
    else currentNodes.push(Object.assign(node, { sortID: currentNodes.length + 1 }));
    chapters[chapterIndex].nodes = currentNodes;
    if (Number(this.data.formData.productType) === 1) {
      chapters[chapterIndex] = proEditorStory.materializeChapter(
        chapters[chapterIndex], () => this._genLocalId());
    }
    this._nodeDraftDestination = 'formal';
    this._editingPendingLocalId = '';
    this._setChapters(chapters, {
      popChapterNodes: false,
      popChapterNodesAction: 0,
      nodesForm: this._emptyNodesForm(),
      selectedNodeLid: node._localId,
    });
    this._commitNodeTemplateBinding(node);
    this._commitNodeRouteEdit();
    this.updateAllStatistics();
    cyToast.success(nodesAction === 0 ? '已添加到路线' : '节点已更新');
  },

  // —— 撤销栈 —— (栈放实例变量 this._undoStack,不进 data 避免渲染开销)
  // 结构性变更前调:formData 与待编排区必须进同一快照，否则“素材归章→撤销”会丢素材。
  _pushUndo() {
    // 整页撤销只对应当时的栈顶，不能让旧按钮取走下一次编辑的快照。
    if (!this.data.storyCarol && this.data.pageUndo?.show) this.setData({ 'pageUndo.show': false });
    if (!this._undoStack) this._undoStack = [];
    const caret = !this.data.storyCarol && this.data.storyEditor?.show && (this._storyCaret || this._storyPendingCaret);
    this._undoStack.push(JSON.parse(JSON.stringify({
      storyCaret: caret ? { blockKey: caret.blockKey, cursor: caret.cursor } : undefined,
      formData: this.data.formData,
      pendingMaterials: this.data.pendingMaterials || [],
      routeGraph: this._routeGraph,
    })));
    if (this._undoStack.length > UNDO_CAP) this._undoStack.shift(); // L03-158:canUndo 无渲染方,不再 setData
  },
  // 页面级「已删除… / 撤销」条:删章节、票种、角色后出现 5 秒,撤销回到删除前的快照(调用方先 _pushUndo)
  _pageUndoBar(text) {
    clearTimeout(this._pageUndoTimer);
    this.setData({ pageUndo: { show: true, text: String(text || '') } });
    this._pageUndoTimer = setTimeout(() => {
      this._pageUndoTimer = null;
      if (!this._unloaded) this.setData({ 'pageUndo.show': false });
    }, 5000);
    if (this._pageUndoTimer && typeof this._pageUndoTimer.unref === 'function') this._pageUndoTimer.unref();
  },
  undoPageStep() {
    if (!this.data.storyCarol && !this.data.pageUndo.show) return;
    clearTimeout(this._pageUndoTimer);
    this._pageUndoTimer = null;
    this.setData({ 'pageUndo.show': false });
    if (!this._undoStack || !this._undoStack.length) return;
    this.undo();
    this.refreshPrimaryActionState();
    cyToast('已撤销');
  },
  // 撤销:恢复完整编辑快照并重画地图与统计
  undo() {
    if (!this._undoStack || this._undoStack.length === 0) return;
    const snapshot = this._undoStack.pop();
    this._routeGraph = snapshot.routeGraph || topicRouteGraph.emptyGraph();
    this.setData({
      formData: snapshot.formData,
      pendingMaterials: snapshot.pendingMaterials || [],
      // 快照整体覆盖 formData,imgArrList 是它的派生视图,必须跟着回滚
      imgArrList: this._parseImgArr(snapshot.formData.imgArr)
    });
    this.updateAllStatistics();
  },

  // 生成前端态主键(仅前端用,提交时剥离)
  _genLocalId() { return 'lid' + (this._lidSeq = (this._lidSeq || 0) + 1); },

  // 为章节、节点与待编排素材补齐 _localId；先扫描已恢复 ID 推进序号，避免重开后复用 lid1。
  _ensureLocalIds() {
    const chapters = this.data.formData.chapters || [];
    const pendingMaterials = this.data.pendingMaterials || [];
    let maxSeq = this._lidSeq || 0;
    const scan = (item) => {
      const match = item && /^lid(\d+)$/.exec(String(item._localId || item.key || ''));
      if (match) maxSeq = Math.max(maxSeq, Number(match[1]));
    };
    chapters.forEach(chapter => {
      scan(chapter);
      (chapter.nodes || []).forEach(scan);
      (chapter.blocks || []).forEach(scan);
    });
    pendingMaterials.forEach(scan);
    this._lidSeq = maxSeq;
    // L03-133:只回传真的补了 id 的章节/待编排;都齐了就不 setData(恢复草稿时不再整表重发)
    const touched = [];
    chapters.forEach((chapter, i) => {
      let changed = false;
      if (!chapter._localId) { chapter._localId = this._genLocalId(); changed = true; }
      (chapter.nodes || []).forEach(node => {
        if (!node._localId) { node._localId = this._genLocalId(); changed = true; }
      });
      if (changed) touched.push(i);
    });
    let pendingChanged = false;
    pendingMaterials.forEach(material => {
      if (!material._localId) { material._localId = this._genLocalId(); pendingChanged = true; }
    });
    if (!touched.length && !pendingChanged) return;
    this._setChapters(chapters, pendingChanged ? { pendingMaterials } : null, undefined, touched);
  },

  // 返回去掉所有 '_' 开头键的浅拷贝(提交时剥离前端态字段)
  _stripLocalFields(obj) {
    let res = {};
    Object.keys(obj).forEach(key => {
      if (key.charAt(0) !== '_') res[key] = obj[key];
    });
    return res;
  },

  // 设置默认日期
  setDefaultDates() {
    if (this.data.formData.startDate && this.data.formData.endDate) {
      return;
    }

    let today = new Date();
    let tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let formatDate = (date) => {
      return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    };

    this.setData({
      'formData.startDate': formatDate(today),
      'formData.endDate': formatDate(tomorrow)
    });
  },

  // 路线介绍输入处理
  onIntroductionChange: function (e) {
    const value = e.detail.value;
    this.setData({
      'formData.description': value,
      'errors.description': ''
    }, () => this.refreshPrimaryActionState());
  },

  // 两页切换。两页都可直达 —— 没有「必须填完第 1 页」的门控,
  // 因为三种创作起点想先做的事不同,强加顺序总会别扭其中一种。
  // ===== F10(FE-G13/14)自由探索:位置全部承接后在编辑器填价直接发布 =====
  _loadFePricing(topic, tickets) {
    const topicId = topic && topic.id;
    const base = feAuthorSale.pricingPanel(topic, null, tickets);
    if (!topicId || !base.show) { this.setData({ fePricing: { show: false } }); return; }
    const seq = this._fePricingSeq = (this._fePricingSeq || 0) + 1;
    this._fePricingTopic = topic;
    feAuthorSale.loadReadiness(app, topicId).then(readiness => {
      if (this._fePricingSeq !== seq) return;
      this.setData({ fePricing: feAuthorSale.pricingPanel(topic, readiness, tickets) });
    }).catch(err => {
      if (this._fePricingSeq !== seq) return;
      // 读不到承接进度就按未就绪处理:票价区置灰,不放行发布
      this.setData({ fePricing: Object.assign(base, { disabled: true, hint: err.message || '承接进度加载失败' }) });
    });
  },

  onFePriceInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    if (!(index >= 0) || this.data.fePricing.disabled) return;
    // L03-050:开售票价与票种编辑器同一套输入规整,12.349 留成 "12.34",不转成浮点
    this.setData({ ['fePricing.rows[' + index + '].price']: priceInput.typingPrice(e.detail && e.detail.value) });
  },

  // 置灰的「发布」被点:把面板上那句「还有 N 个位置待承接 / 加载失败」再说一遍,不让一次点击石沉大海
  onFePublishDisabledTap() {
    const panel = this.data.fePricing;
    if (!panel || !panel.show || this.data.fePublishing) return;
    cyToast(panel.hint || '还有位置待承接');
  },

  onFePublish() {
    const panel = this.data.fePricing;
    if (!panel || !panel.show || panel.disabled || this.data.fePublishing) return;
    let body;
    try { body = feAuthorSale.publishBody(this.data.editingTopicId, panel.rows); }
    catch (err) { cyToast(err.message); return; }
    modal.show({
      title: '发布开售',
      content: '票价发布后锁定，玩家即可购票。确认发布？',
      confirmText: '发布',
      cancelText: '再看看',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ fePublishing: true });
        feAuthorSale.publishForSale(app, body.topicId, panel.rows).then(() => {
          this.setData({ fePublishing: false, 'fePricing.show': false });
          cyToast('已发布开售');
          this._exitEditor();
        }).catch(err => {
          this.setData({ fePublishing: false });
          if (!err.shown) cyToast(err.message || '发布失败，请重试');
          if (this._fePricingTopic) this._loadFePricing(this._fePricingTopic, this.data.formData.tickets);
        });
      }
    });
  },

  switchEditorPage(e) {
    const page = Number(e.currentTarget.dataset.page) === 2 ? 2 : 1;
    if (page === this.data.editorPage) return;
    this.setData({ editorPage: page }, () => this._scrollSheetTo('sheetTop'));
  },


  // 2026-09-05 用户裁决:删掉 previewTopic()。它跳的是玩家端主题详情页,读【服务端已保存
  // 那一版】—— 编辑器里刚写的改动不在里面;新建主题没有 editingTopicId 时更是点了不动,
  // 只弹一句 toast。底部药丸改成真正推进流程的「发布 →」(submitForm)。
  // ⚠️ 不要再把按钮接回 ?id= —— 那条路读的永远是服务端那一版。
  // L03-049 业主默认 B(2026-11-24):没有入口的本地草稿预览(previewDraft + topic-draft-preview.js
  // + 玩家页 previewData 监听)已删除;现有预览入口看的是已保存版本。

  // L03-166:打开主题详情前的五块视图刷新与开弹层合成一次 setData
  openTopicDetail() {
    this._collectSetData(() => { this._syncRuntimeStats(); this._syncD20Rows(); this._loadPlaySetup(); this._syncKeysItems(); this._refreshLookView(); this._syncDiceRun(); this.setData({ topicDetailShow: true }); });
  },
  closeTopicDetail() { this.setData({ topicDetailShow: false }); },

  // 列表 ↔ 地图 视图切换(左下角药丸)。
  // 地图挂在 wx:if 上,切走会连 markers/polyline 一起销毁,所以切回来必须重画一次,
  // 否则是一张没有路线的空地图。
  switchViewMode(e) {
    const mode = e.currentTarget.dataset.mode === 'map' ? 'map' : 'list';
    if (mode === this.data.viewMode) return;
    this.setData({ viewMode: mode }, () => {
      if (mode === 'map') this.buildRouteMap();
    });
  },

  // 节点坐标是否可用。三处口径原本各写各的(下一步闸 ≥1 / 完整度 ≥2 / validateForm 压根不查),
  // 收敛成这一个判据:没坐标的节点在地图上不存在、玩家走不到,发布前必须全部补齐。
  nodesMissingCoords(chapters) {
    const bad = [];
    (chapters || []).forEach((chapter, ci) => {
      (chapter.nodes || []).forEach((node, ni) => {
        const lng = node && node.longitude;
        const lat = node && node.latitude;
        if (!lng || !lat || lng === '0' || lat === '0') {
          bad.push({ chapterIndex: ci, nodeIndex: ni, chapterName: (chapter && chapter.name) || ('第' + (ci + 1) + '章') });
        }
      });
    });
    return bad;
  },

  _scrollSheetTo(anchorId) {
    // L03-161:只留一个定时器;连续定位时上一轮的清空不会抹掉这一轮的锚点
    if (this._scrollSheetTimer) clearTimeout(this._scrollSheetTimer);
    this._scrollSheetTimer = null;
    this.setData({ scrollIntoView: '' });
    if (!anchorId) return;
    this._scrollSheetTimer = setTimeout(() => {
      if (this._unloaded) return;
      this.setData({ scrollIntoView: anchorId });
      this._scrollSheetTimer = setTimeout(() => {
        this._scrollSheetTimer = null;
        if (!this._unloaded) this.setData({ scrollIntoView: '' });
      }, 500);
    }, 220);
  },

  _anchorForErrorKey(key) {
    // CU-C-160 负控:认不出来就返回空锚点。原来末尾一把 `return 'ticketSection'` 兜底,
    // 等于任何缺项(包括页面上根本没有的那一条)都能「切到票务 + 滚到档区」—— 屏幕动了、
    // 层也开了,看着像定位成功,实际那一格并不在那儿。空锚点是各处的「不动」信号。
    if (!key) return '';
    if (key.indexOf('ticket') === 0) return 'ticketSection';
    if (key === 'name') return 'fieldName';
    if (key === 'description') return 'fieldDescription';
    if (key === 'startDate' || key === 'endDate') return 'fieldDates';
    if (key === 'recruitDeadline') return 'fieldRecruitDeadline';
    // 通关规则(必达数)在主题详情弹窗里,不在票务页 —— 漏这一条会掉到末尾的 ticketSection,
    // 「去填写」把人带去档期/票单,而他要改的那一格在另一层。
    if (key === 'completionRule') return 'fieldCompletionRule';
    if (key === 'imgUrl') return 'fieldVisual';
    if (key === 'categoryIds') return 'fieldCategory';
    if (key === 'pendingMaterials') return 'pendingMaterialsSection';
    if (key === 'routeGraph') return 'routeSection';
    if (key.indexOf('chapterRecruit') === 0) return 'chapterRecruitSection';
    if (key.indexOf('chapter') === 0 || key === 'chapters') return 'routeSection';
    // CU-C-160 负控:认不出的字段返回空锚点,而不是兜到 ticketSection。
    // 兜底等于「页面上根本没有的缺项」也能切屏 + 滚档区 —— 看着像定位成功,那一格却不在那儿。
    // 空锚点是 focusValidationError / _scrollSheetTo 共用的「不动」信号。
    return '';
  },



  // 更新票务时间
  updateTicketTimes(startDate, endDate) {
    let tickets = this.data.formData.tickets.map(ticket => ticket.syncWithTheme ? ({
      ...ticket,
      startTime: startDate,
      endTime: endDate
    }) : ticket);

    this.setData({
      'formData.tickets': tickets
    });
  },

  // 上传节点照片(抽屉内,多张,存逗号分隔 CSV)
  uploadAddressPic() {
    let that = this;
    const owner = memberId(app);
    const nodeForm = that.data.nodesForm;
    const chapterLid = that._editTargetChapterLid;
    const nodeLid = that.data.editTargetNodeLid;
    const cur = that.data.nodesForm.imgUrl ? that.data.nodesForm.imgUrl.split(',').filter(Boolean) : [];
    const remain = 9 - cur.length;
    if (remain <= 0) { cyToast('每个节点最多9张'); return; }
    app.chooseImage(function (res) {
      if (that._unloaded || !that.data.popChapterNodes
          || owner !== memberId(app)
          || nodeForm !== that.data.nodesForm
          || chapterLid !== that._editTargetChapterLid || nodeLid !== that.data.editTargetNodeLid) return;
      const current = String(that.data.nodesForm.imgUrl || '').split(',').filter(Boolean);
      const next = current.concat(Array.isArray(res) ? res : []).slice(0, 9);
      that.setData({ 'nodesForm.imgUrl': next.join(',') });
    }, remain, { crop: true, cropScale: NODE_PHOTO_RATIO });
  },
  // 删除节点照片(抽屉内,按索引)
  removeNodePhoto(e) {
    const i = Number(e.currentTarget.dataset.imgindex);
    const arr = this.data.nodesForm.imgUrl ? this.data.nodesForm.imgUrl.split(',').filter(Boolean) : [];
    if (i < 0 || i >= arr.length) return;
    arr.splice(i, 1);
    this.setData({ 'nodesForm.imgUrl': arr.join(',') });
  },

  // 上传 step3「竖版封面」的必填封面(字段 imgUrl)
  // 主消费面是 topic 详情首屏 .slide1(height:100vh 全屏 hero),3:4 竖图在竖屏下最贴合。
  // ⚠️ imgUrl 是跨实体复用的字段名:template 首页的 .feat-media / .cml-pic 消费的是
  //    CmsTemplateLibrary(玩法模板,publish/temp 裁 16:9),与本字段无关,改比例时别顺手动它们。
  _coverUploadGuard(field) {
    const tokens = this._coverUploadTokens || (this._coverUploadTokens = {});
    const token = (tokens[field] || 0) + 1; tokens[field] = token;
    const context = () => JSON.stringify([memberId(app), this.data.operationScope,
      this.data.draftUuid, this.data.editingTopicId, this._editLoadToken,
      typeof app.getAuthorization === 'function' ? app.getAuthorization() : undefined]);
    const original = context();
    let settled = false;
    return () => {
      if (settled || this._unloaded || this._hidden || tokens[field] !== token || context() !== original) return false;
      settled = true; return true;
    };
  },
  _invalidateCoverUpload(field) {
    const tokens = this._coverUploadTokens || (this._coverUploadTokens = {});
    tokens[field] = (tokens[field] || 0) + 1;
  },
  uploadBanner() {
    const current = this._coverUploadGuard('imgUrl');
    app.chooseImage((res) => {
      if (!current() || !Array.isArray(res) || typeof res[0] !== 'string' || !res[0].trim()) return;
      this.setData({ 'formData.imgUrl': res[0], 'errors.imgUrl': '' }, () => this.refreshPrimaryActionState());
    }, 1, { crop: true, cropScale: '3:4' });
  },
  removeBanner() {
    this._invalidateCoverUpload('imgUrl');
    this.setData({ 'formData.imgUrl': '' }, () => this.refreshPrimaryActionState());
  },

  // 来源与URL都一致才复用：同址不同来源须换监听器，同来源替换文件也须重建。
  onPreviewChapterAudio() {
    var url = this.data.chapterForm.audioUrl;
    if (!url) return;
    var source = this._previewSource;
    if (this._previewAudio && source && source.kind === 'chapter' && this._previewAudio.src === url) {
      if (this.data.audioPreviewPlaying) {
        this._previewAudio.pause();
      } else {
        this._previewAudio.play();
      }
      return;
    }
    this._startPreviewAudio({ kind: 'chapter' }, url);
  },

  // 故事流音频块预听:与章节旁白共用同一个 InnerAudioContext(_previewAudio),
  // 所以两者天然互斥 —— 谁后起播谁把对方顶掉,不会两段一起响。
  // ⚠️ 空 url 的块不建播放器:那是还没选文件的占位,点它走上传(uploadStoryAudio),不是预听。
  onPreviewStoryAudio(e) {
    const blockKey = e.currentTarget.dataset.blockkey;
    const chapterIndex = this.data.storyEditor.chapterIndex;
    const chapter = (this.data.formData.chapters || [])[chapterIndex];
    const block = ((chapter && chapter.blocks) || []).filter((b) => b && b.type === 'audio' && b.key === blockKey)[0];
    const url = block && block.url;
    if (!url) return;
    // 同一块再点 = 暂停/继续,不另起播放器。按来源身份判,不只比 URL。
    const source = this._previewSource;
    if (this._previewAudio && source && source.kind === 'story' && source.key === blockKey && this._previewAudio.src === url) {
      if (this.data.storyAudioPlaying) this._previewAudio.pause();
      else this._previewAudio.play();
      return;
    }
    this._startPreviewAudio({ kind: 'story', key: blockKey }, url);
  },

  // L03-160:章节旁白与故事流音频块共用的预听播放器(同一个 _previewAudio,天然互斥)。
  // ★ 来源身份在建播放器时就登记(不等 onPlay):网络缓冲期删这块时 removeStoryMedia 要能匹配到并 destroy(F14 P2)。
  // 回调先认「还是当前这个播放器」:被换掉/销毁后迟到的回调必须弃权。
  _startPreviewAudio(source, url) {
    this.destroyPreviewAudio();
    const that = this;
    const story = source.kind === 'story';
    const audio = wx.createInnerAudioContext();
    audio.src = url;
    audio.obeyMuteSwitch = false;
    this._previewSource = source;
    this._previewAudio = audio;
    const stop = (ended) => {
      if (that._previewAudio !== audio) return false;
      if (!story) that.setData({ audioPreviewPlaying: false });
      else if (ended) that.setData({ storyAudioPlaying: false, storyAudioKey: '' });
      else that.setData({ storyAudioPlaying: false });
      return true;
    };
    audio.onPlay(function () {
      if (that._previewAudio !== audio) return;
      if (story) that.setData({ storyAudioPlaying: true, storyAudioKey: source.key });
      else that.setData({ audioPreviewPlaying: true });
    });
    audio.onPause(function () { stop(false); });
    audio.onStop(function () { stop(false); });
    audio.onEnded(function () { stop(true); });
    audio.onError(function (err) { if (stop(true)) cyToast(app.getRequestErrorMessage(err, '预听失败')); });
    audio.play();
  },

  destroyPreviewAudio() {
    if (this._previewAudio) {
      try { this._previewAudio.destroy(); } catch (e) {}
      this._previewAudio = null;
    }
    this._previewSource = null;
    if (this.data.audioPreviewPlaying || this.data.storyAudioPlaying || this.data.storyAudioKey) {
      this.setData({ audioPreviewPlaying: false, storyAudioPlaying: false, storyAudioKey: '' });
    }
  },

  // formData.imgArr(CSV)与 imgArrList(数组)的唯一写入口,别绕过它单独 setData 其中一个
  _setImgArr(list) {
    const arr = (list || []).filter(Boolean).slice(0, IMG_ARR_MAX);
    this.setData({ 'formData.imgArr': arr.join(','), imgArrList: arr });
  },

  // 读 CSV。逗号是本字段约定,但首页 feed 的 decorateImgs 历史上按 ';' 拆,
  // 故两种分隔符都吃,免得存量/别处写进来的串在这里被当成单个坏 URL
  _parseImgArr(csv) {
    return String(csv || '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
  },

  // 上传横版封面(step3「横版封面」画廊):多张 16:9,消费面是 topic/index 顶部轮播
  uploadImgArr() {
    const remain = IMG_ARR_MAX - this.data.imgArrList.length;
    if (remain <= 0) { cyToast('最多' + IMG_ARR_MAX + '张'); return; }
    const current = this._coverUploadGuard('imgArr');
    app.chooseImage((res) => {
      if (current() && Array.isArray(res)) {
        this._setImgArr(this.data.imgArrList.concat(res.filter(url => typeof url === 'string' && url.trim())));
      }
    }, remain, { crop: true, cropScale: '16:9' });
  },

  removeImgArr(e) {
    const raw = e && e.currentTarget && e.currentTarget.dataset.i;
    const i = Number(raw);
    if (raw == null || raw === '' || !Number.isInteger(i) || i < 0 || i >= this.data.imgArrList.length) return;
    this._invalidateCoverUpload('imgArr');
    const arr = this.data.imgArrList.slice();
    arr.splice(i, 1);
    this._setImgArr(arr);
  },

  getUserData: function () {
    let that = this;
    const owner = memberId(app);
    // L03-056:与回包同一条件 —— 编辑既有主题时不预填(回填到达前会把合作者先写成只有本人)
    if (app.getUserID() && !that._localDraftRestored && !that.data.editingTopicId) {
      that.setData({
        'formData.collaboratorList': [{
          name: app.getNickname(),
          nickname: app.getNickname(),
          avatar: app.getAvatar(),
          id: app.getUserID(),
          isOwner: 1
        }],
        'formData.collaboratorIds': [app.getUserID()]
      });
    }
    app.sendRequest({
      hideLoading: true,
      url: '/api/user/info',
      data: {
        member_id: app.getUserID()
      },
      method: "POST",
      success: function (res) {
        if (that._unloaded || owner !== memberId(app)) return;
        if (res && res.code == "200" && res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
          let userData = {
            name: res.data.nickname,
            nickname: res.data.nickname,
            avatar: res.data.avatar,
            id: res.data.id,
            isOwner: 1
          }

          let collaboratorList = [];
          let collaboratorIds = [];

          collaboratorList = [...collaboratorList, userData];
          collaboratorIds = [...collaboratorIds, userData.id];

          const patch = {
            draftMemberId: that.data.draftMemberId || userData.id
          };
          // 完整本地信封里可能有多位合作者；恢复后这里只刷新当前用户展示信息，
          // 不能把已恢复列表重置成 owner 一人并立刻覆盖保存。
          if (!that._localDraftRestored && !that.data.editingTopicId) {
            patch['formData.collaboratorList'] = collaboratorList;
            patch['formData.collaboratorIds'] = collaboratorIds;
          }
          that.setData(patch, () => {
            // 编辑既有主题时必须等 edit-detail 回填完并打开 autosave 闸，
            // 否则用户资料请求先返回会把空表单写成该 topic 的本地草稿。
            if (that._draftAutosaveReady) that._persistDraftEnvelope();
          })
          // L03-056:这是 hideLoading 的后台读,不收别处打开的加载层
        }
      },
      fail: function (res) {
      }
    })
  },


  // 添加票单
  // 打开票种编辑器（index=-1 表示新建）
  openTicketEditor(e) {
    const index = Number(e.currentTarget.dataset.index);
    if (index >= 0) {
      const ticket = this.data.formData.tickets[index];
      this.setData({
        showTicketEditor: true,
        editingTicket: {
          editIndex: index,
          id: ticket.id,
          name: ticket.name || '',
          // L03-006(业主 2026-11-24 默认 A):没填的票价保持为空,不再当 0 元。自由探索 = 开售前定价,
          // 城市定向由 _ticketBlockReason 拦「请填写票价」;真正填了 0 的仍是 0。
          price: ticket.price === '' || ticket.price == null ? '' : storedTicketPrice(ticket.price),
          totalStock: ticket.totalStock == null || ticket.totalStock === '' ? 100 : ticket.totalStock,
          mode: this.data.formData.productType || 1,
          meetingPoint: ticket.meetingPoint || '',
          meetingPointAddress: ticket.meetingPointAddress || '',
          meetingPointLongitude: ticketCoordinate(ticket, 'meetingPointLongitude', 'gatherLng'),
          meetingPointLatitude: ticketCoordinate(ticket, 'meetingPointLatitude', 'gatherLat'),
          teamSize: ticket.teamSize || 0,
          startTime: ticket.startTime || '',
          endTime: ticket.endTime || '',
          saleStartTime: ticket.saleStartTime || '',
          saleEndTime: ticket.saleEndTime || '',
          description: ticket.description || '',
          refundSupported: ticket.refundSupported !== false,
          syncWithTheme: ticket.syncWithTheme || false,
          // F12 亲子票人数构成
          childCount: Number(ticket.childCount) === 1 ? 1 : 0,
          childAgeMin: ticket.childAgeMin == null ? '' : ticket.childAgeMin,
          childAgeMax: ticket.childAgeMax == null ? '' : ticket.childAgeMax
        },
        ticketPriceError: ''
      }, () => { this._ticketEditorBase = JSON.stringify(this.data.editingTicket); this.refreshTicketSaveState(); this._revealTicketEditor(); });
    } else {
      this.setData({
        showTicketEditor: true,
        editingTicket: {
          editIndex: -1,
          name: '',
          price: '',
          totalStock: 100,
          // [P0-02] 新票跟主题走,不硬编码 1 —— 这是活的混票源:从自由定向入口进来再加一张票,
          // saveTicket 会把这张 mode=1 的票推进列表 ⇒ 混票主题当场产生。
          mode: this.data.formData.productType || 1,
          meetingPoint: '',
          meetingPointAddress: '',
          meetingPointLongitude: '',
          meetingPointLatitude: '',
          teamSize: 0,
          startTime: '',
          endTime: '',
          saleStartTime: '',
          saleEndTime: '',
          description: '',
          refundSupported: true,
          syncWithTheme: false,
          childCount: 0,
          childAgeMin: '',
          childAgeMax: ''
        },
        ticketPriceError: ''
      }, () => { this._ticketEditorBase = JSON.stringify(this.data.editingTicket); this.refreshTicketSaveState(); this._revealTicketEditor(); });
    }
  },

  // F12「亲子票」模板按钮:新建一张 1 大 1 小的票种,构成和常见年龄段(3–12 岁)预填好
  // L03-175:开新票编辑器与亲子票预填合成一次 setData
  openFamilyTicketEditor() {
    this._collectSetData(() => {
      this.openTicketEditor({ currentTarget: { dataset: { index: -1 } } });
      const draft = familyTicket.familyTicketDraft();
      this.setData({
        'editingTicket.name': draft.name,
        'editingTicket.childCount': draft.childCount,
        'editingTicket.childAgeMin': draft.childAgeMin,
        'editingTicket.childAgeMax': draft.childAgeMax
      }, () => this.refreshTicketSaveState());
    });
  },

  // x-fix5 A-3:编辑器在票种列表底部展开时,「添加票种 / 收起」这一行会落在底栏(返回/预览)下面够不着。
  // 展开后把它滚到视口上三分之一处。
  _revealTicketEditor() {
    if (typeof wx.pageScrollTo !== 'function' || typeof wx.createSelectorQuery !== 'function' || typeof wx.nextTick !== 'function') return;
    wx.nextTick(() => {
      wx.createSelectorQuery().select('.tk-editor').boundingClientRect().selectViewport().scrollOffset().exec((r) => {
        const rect = r && r[0], view = r && r[1];
        if (!rect || !view) return;
        let win = { windowHeight: 667 };
        try { win = wx.getWindowInfo(); } catch (e) { /* 取不到按默认高度 */ }
        const limit = (win.windowHeight || 667) * 0.45;
        if (rect.top <= limit) return;
        wx.pageScrollTo({ scrollTop: Math.max(0, view.scrollTop + rect.top - (win.windowHeight || 667) * 0.2), duration: 220 });
      });
    });
  },

  closeTicketEditor() {
    this.setData({ showTicketEditor: false, canSaveTicket: false }, () => this.syncIdentityReady());
  },
  // 返回键关票种编辑器:改过没保存先问,没改直接关
  _closeTicketEditorGuarded() {
    if (JSON.stringify(this.data.editingTicket) === this._ticketEditorBase) { this.closeTicketEditor(); return; }
    modal.show({ title: '这张票还没保存', content: '返回会丢掉这张票的修改。', confirmText: '放弃修改', cancelText: '继续编辑',
      success: (r) => { if (r.confirm) this.closeTicketEditor(); } });
  },

  refreshTicketSaveState() {
    const canSaveTicket = !this._ticketSaveBlockReason();
    if (canSaveTicket !== this.data.canSaveTicket) this.setData({ canSaveTicket });
  },

  // 一张票填没填全的唯一判据(保存票种的可用态、发布确认页的「已配置 N 种票单」都用它)。
  // CU-C-168:之前「已配置」只数数组长度,一张集合时间/地点全空的默认票既能以缺项身份
  // 出现在「还差什么」里,又能同时被算进「自动检查已通过」—— 同一张空票既红又绿。
  // z22:全部缺项按原顺序列出(名称 → 时间 → 集合地点 → 票价 → 亲子构成),第一条即原来的拦截原因
  _ticketBlockReasons(ticket) {
    const et = ticket || {};
    return [!(et.name || '').trim() && '请填写票种名称'].concat(cityOrientationScheduleIssues(et),
      freeExplorationValidityScheduleIssues(et), freeExplorationSaleScheduleIssues(et)).map((x) => (x && x.message) || x)
      .concat([Number(et.mode) === 1 && !nonEmpty(et.meetingPoint) && '请选择集合地点', this._ticketPriceReason(et),
        familyTicket.familyBlockReason(et)]).filter(Boolean);
  },
  _ticketBlockReason(ticket) { return this._ticketBlockReasons(ticket)[0] || ''; },

  // 票价这一栏的拦截原因('' = 没问题)。只有自由探索能开售前定价(留空);城市定向空价必须补上。
  // L03-050:填了的价与活动发布同一套检查(数字、最多两位小数、不超过 99999.99),'.' 不会变成 0。
  _ticketPriceReason(ticket) {
    const et = ticket || {};
    if (et.price === '' || et.price == null) return Number(et.mode) === 1 ? '请填写票价' : '';
    return priceInput.priceIssue(et.price);
  },

  // 票种保存的第一条拦截原因(与 refreshTicketSaveState 的可用态同一套判据)。
  _ticketSaveBlockReason() {
    const et = this.data.editingTicket || {};
    const stock = et.totalStock;
    // L03-171 业主默认 A:库存填了就至少 1 张,0 张的票不准存
    if (stock !== '' && stock != null && !(Number(stock) >= 1)) return '库存至少 1 张';
    return this._ticketBlockReason(et);
  },

  // 置灰的「保存票种」被点 → 报同一条原因,别静默按不动。
  // z22:列出全部缺项(名称 / 时间 / 集合地点 / 票价 / 亲子构成 / 库存),不再只报第一条
  onSaveTicketDisabledTap() {
    const reason = this._ticketSaveBlockReason();
    if (!reason) return;
    const et = this.data.editingTicket || {};
    const priceReason = this._ticketPriceReason(et);
    // 票价的问题报在票价栏内(与活动发布一致),其余照旧弹提示
    if (priceReason) this.setData({ ticketPriceError: priceReason });
    const all = this._ticketBlockReasons(et);
    cyToast('还差：' + (all.indexOf(reason) < 0 ? [reason].concat(all) : all).join('；'));
  },

  // 保存票种（新增 or 覆盖）
  saveTicket() {
    if (!this.data.canSaveTicket) return;
    const et = this.data.editingTicket;
    const blocked = this._ticketSaveBlockReason();
    if (blocked) {
      cyToast(blocked);
      return;
    }
    const stock = et.totalStock == null || et.totalStock === '' ? NaN : Number(et.totalStock);
    const ticketData = {
      name: et.name,
      // 到这里票价已过 _ticketBlockReason:空 = 自由探索开售前定价;非空先收到两位再落库
      price: storedTicketPrice(et.price),
      totalStock: Number.isFinite(stock) ? stock : 100,
      mode: this.data.formData.productType || 1,
      meetingPoint: et.meetingPoint,
      meetingPointAddress: et.meetingPointAddress,
      meetingPointLongitude: et.meetingPointLongitude,
      meetingPointLatitude: et.meetingPointLatitude,
      // 集合点经纬度落库:后端 OmsTicket 只有 gather_lng/gather_lat(无 meeting_point_longitude 列),
      // 故 meetingPointLongitude/Latitude 发出去会丢;这里以数字形式补 gatherLng/gatherLat(空则 null)。
      gatherLng: et.meetingPointLongitude !== '' && et.meetingPointLongitude != null ? Number(et.meetingPointLongitude) : null,
      gatherLat: et.meetingPointLatitude !== '' && et.meetingPointLatitude != null ? Number(et.meetingPointLatitude) : null,
      // 成团已下线(2026-07-15):不再派生 minPeople / signupDeadline / refundRule。
      // teamSize 只作「建议组队」人数:留空或填 0 都存 0 = 不限(L03-171 业主默认 A)。
      teamSize: Number(et.teamSize) || 0,
      startTime: et.syncWithTheme ? this.data.formData.startDate : et.startTime,
      endTime: et.syncWithTheme ? this.data.formData.endDate : et.endTime,
      saleStartTime: et.saleStartTime,
      saleEndTime: et.saleEndTime,
      description: et.description,
      refundSupported: et.refundSupported,
      syncWithTheme: et.syncWithTheme
    };
    Object.assign(ticketData, familyTicket.familyFields(et)); // F12 亲子票人数构成(普通票 1+0、不带年龄段)
    const savedTicketId = Number(et.id);
    if (Number.isSafeInteger(savedTicketId) && savedTicketId > 0) ticketData.id = savedTicketId;
    let tickets = [...this.data.formData.tickets];
    if (et.editIndex >= 0) {
      tickets[et.editIndex] = ticketData;
    } else {
      tickets.push(ticketData);
    }
    this.setData({ 'formData.tickets': tickets, showTicketEditor: false }, () => {
      this.refreshRouteGraph();
      this.refreshPrimaryActionState();
    });
  },

  // 删除票种
  deleteTicket(e) {
    const index = Number(e.currentTarget.dataset.index);
    const tickets = [...(this.data.formData.tickets || [])];
    if (!(index >= 0 && index < tickets.length)) return;
    this._pushUndo();
    const removed = tickets.splice(index, 1)[0] || {};
    this.setData({ 'formData.tickets': tickets, showTicketEditor: false, canSaveTicket: false }, () => {
      this.refreshRouteGraph();
      this.refreshPrimaryActionState();
      this._pageUndoBar('已删除「' + (removed.name || '未命名票种') + '」');
    });
  },

  // 编辑器内字段变更
  onEditTicketChange(e) {
    const field = e.currentTarget.dataset.field;
    let value = e.detail.value;
    if (field === 'price') {
      // L03-050:与活动发布同一个输入规整(只留数字、一个小数点、最多两位小数),保留字符串;
      // 数值化留到 saveTicket。改价即清掉栏内报错。
      value = priceInput.typingPrice(value);
      this.setData({ 'editingTicket.price': value, ticketPriceError: '' }, () => { this.refreshTicketSaveState(); this.syncIdentityReady(); });
      return;
    } else if (field === 'totalStock' || field === 'teamSize') {
      // L03-171 业主默认 A:输入中保留数字串(可删空,空库存保存时按占位 100);数值化留到 saveTicket
      value = String(value == null ? '' : value).replace(/\D/g, '');
    }
    this.setData({ [`editingTicket.${field}`]: value }, () => this.refreshTicketSaveState());
  },

  // 退款 toggle

  // 与路线日期同步 toggle
  onEditTicketSyncToggle() {
    const sync = !this.data.editingTicket.syncWithTheme;
    const update = { 'editingTicket.syncWithTheme': sync };
    if (sync) {
      update['editingTicket.startTime'] = this.data.formData.startDate || '';
      update['editingTicket.endTime'] = this.data.formData.endDate || '';
    }
    this.setData(update, () => this.refreshTicketSaveState());
  },

  // L03-057:已存的日期不在「今天起 31 天」里(过去或更远)时补进候选,别静默显示成今天
  _dateListWith(dateStr) {
    const list = this.data.dateList || [];
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m || list.some(item => item.date === dateStr)) return list;
    const item = publishDate.buildDateList(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])))[0];
    return list.concat(item).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  },

  // 打开票种时间选择弹窗
  showTicketTimePicker(e) {
    const { field, mode } = e.currentTarget.dataset;
    const currentVal = this.data.editingTicket[field] || '';
    const head = /^(\d{4}-\d{2}-\d{2})/.exec(currentVal);
    const dateList = this._dateListWith(head && head[1]);
    if (dateList !== this.data.dateList) this.setData({ dateList });
    const { hours, minutes } = this.data;
    let dateIdx = 0;
    let hourIdx = 9;
    let minuteIdx = 0;

    if (currentVal) {
      const m = currentVal.match(/^(\d{4}-\d{2}-\d{2})(?:\s(\d{1,2}):(\d{1,2}))?/);
      if (m) {
        const dIdx = dateList.findIndex(d => d.date === m[1]);
        if (dIdx >= 0) dateIdx = dIdx;
        if (m[2]) hourIdx = hours.indexOf(Number(m[2]));
        if (m[3]) minuteIdx = minutes.indexOf(Number(m[3]));
        if (hourIdx < 0) hourIdx = 9;
        if (minuteIdx < 0) minuteIdx = 0;
      }
    }

    const titleMap = {
      saleStartTime: '选择售票开始日期',
      saleEndTime: '选择售票结束日期',
      startTime: '选择开始时间',
      endTime: '选择结束时间'
    };

    this.setData({
      ticketTimePicker: {
        show: true,
        field,
        mode: mode || 'date',
        title: titleMap[field] || '选择时间'
      },
      ticketDateIndex: [dateIdx],
      ticketTimeIndex: [hourIdx, minuteIdx]
    });
  },

  // 关闭票种时间选择弹窗
  closeTicketTimePicker() {
    this.setData({ 'ticketTimePicker.show': false });
  },

  // 日期列变化
  onTicketPickerDateChange(e) {
    this.setData({ ticketDateIndex: e.detail.value });
  },

  // 时分列变化
  onTicketPickerTimeChange(e) {
    this.setData({ ticketTimeIndex: e.detail.value });
  },

  // 确认票种时间
  confirmTicketTime() {
    const { ticketTimePicker, ticketDateIndex, ticketTimeIndex, dateList, hours, minutes } = this.data;
    const selectedDate = dateList[ticketDateIndex[0]];
    if (!selectedDate) {
      this.setData({ 'ticketTimePicker.show': false });
      return;
    }
    let val = selectedDate.date;
    if (ticketTimePicker.mode === 'datetime') {
      const hour = hours[ticketTimeIndex[0]];
      const minute = minutes[ticketTimeIndex[1]];
      const hourStr = hour.toString().padStart(2, '0');
      const minuteStr = minute.toString().padStart(2, '0');
      val = `${val} ${hourStr}:${minuteStr}`;
    }
    this.setData({
      [`editingTicket.${ticketTimePicker.field}`]: val,
      'ticketTimePicker.show': false
    }, () => this.refreshTicketSaveState());
  },

  // 选择集合地点（腾讯地图）
  chooseTicketMeetingPoint() {
    const that = this;
    pickLocation({
      onPick(poi) {
        that.setData({
          'editingTicket.meetingPoint': poi.name || '',
          'editingTicket.meetingPointAddress': poi.address || '',
          'editingTicket.meetingPointLongitude': poi.longitude || '',
          'editingTicket.meetingPointLatitude': poi.latitude || ''
        }, () => that.refreshTicketSaveState());
      }
    });
  },



  // 同步发布到创意广场开关
  onPublishToCreativeChange(e) {
    this.setData({
      publishToCreative: e.detail.value
    });
  },

  // P0.5 勋章。途中彩蛋整条链路已于 2026-09-07 下线(前后端一起拆,见 feat/decommission-route-eggs-0907)。
  onFinishMedalNameInput(e) {
    this.setData({ 'formData.finishMedalName': e.detail.value });
  },
  /**
   * 通关勋章图。这条链路后端与玩家端早就通了 —— cms_topic.finish_medal_img 建了列、
   * TopicCreateDTO 收得下、play/index.wxml 的 pp-reward__img 也画了 ——
   * 唯独创作端没有入口,于是线上主题的通关勋章一律无图。这里把入口补上。
   * 形态与玩法模板页的勋章上传保持一致:1:1 裁剪、单张、可清除。
   */
  // L03-055:与封面同一套迟到/换号/换稿防护;不可设计勋章的身份不上传
  uploadFinishMedal() {
    if (!this.data.medalEditable) return;
    const current = this._coverUploadGuard('finishMedalImg');
    app.chooseImage((res) => {
      if (!current() || !this.data.medalEditable || !Array.isArray(res) || typeof res[0] !== 'string' || !res[0].trim()) return;
      this.setData({ 'formData.finishMedalImg': res[0] });
    }, 1, { crop: true, cropScale: '1:1' });
  },

  onCompletionRewardChange(e) {
    const detail = e.detail || {};
    const couponId = Number(detail.couponId || 0);
    this.setData({
      'formData.completeRewardCouponId': couponId,
      completionRewardCouponName: detail.couponName || '',

    });
  },
  onCompletionRuleToggle(e) {
    this.setData({
      completionRuleMode: e.detail.value ? 'AT_LEAST' : 'ALL',
      completionRuleError: '',
      'errors.completionRule': ''
    }, () => this.refreshPrimaryActionState());
  },
  onCompletionRequiredCountInput(e) {
    this.setData({ completionRequiredCount: Number(e.detail.value), completionRuleError: '', 'errors.completionRule': '' },
      () => this.refreshPrimaryActionState());
  },
  onRecruitDeadlineChange(e) {
    this.setData({ 'formData.recruitDeadline': e.detail.value || '' }, () => this.refreshPrimaryActionState());
  },

  // r2-join a5-v3-29:自玩票是平台官方玩家会员,发布者票务页不再出现自玩票开关/价格/票数,三个 handler 随之移除;
  // 已存草稿里的 formData.selfPlay* 原样保留,不在此改写。

  // ===== 主题级分支路线编辑器 =====
  _routeOutcomeContract(node) {
    const templateInfo = node.templateInfo && typeof node.templateInfo === 'object' ? node.templateInfo : null;
    const source = templateInfo || node;
    const hasContractSnapshot = Number(node.templateId || 0) <= 0
      || source.validationMethod !== undefined
      || source.preferenceJson !== undefined
      || source.advancedConfigJson !== undefined;
    return hasContractSnapshot
      ? require('../utils/publish/node-outcome-contract.js').extract(source)
      : { items: [], errors: [] };
  },

  _routeNodes() {
    return topicRouteGraph.flattenNodes((this.data.formData && this.data.formData.chapters) || []).map((node) => {
      const contract = this._routeOutcomeContract(node);
      return Object.assign({}, node, { outcomes: contract.items, outcomeErrors: contract.errors });
    });
  },

  _sequentialRouteGraph(nodes) {
    const list = nodes || this._routeNodes();
    const graph = topicRouteGraph.emptyGraph();
    if (!list.length) return graph;
    graph.startNodeId = list[0].id;
    graph.terminalNodeIds = [list[list.length - 1].id];
    graph.edges = list.slice(0, -1).map((node, index) => ({
      id: 'route_' + (index + 1), fromNodeId: node.id,
      trigger: { type: 'CHOICE', outcomeCode: 'COMPLETED' },
      conditions: [], effects: [], toNodeId: list[index + 1].id,
      priority: 0, weight: 1, once: true, maxVisits: 1, allowLoop: false
    }));
    return graph;
  },

  _nextStoryNodeId(sourceId, nodes) {
    const list = nodes || this._routeNodes();
    const index = list.findIndex((node) => node.id === String(sourceId || ''));
    return index >= 0 && index < list.length - 1 ? list[index + 1].id : '';
  },

  _realignStoryRouteGraph(previousNodes) {
    if (this.data.formData.routeMode !== 'BRANCH_GRAPH') return;
    const nextNodes = this._routeNodes();
    const graph = topicRouteGraph.normalizeGraph(this._routeGraph).graph;
    (previousNodes || []).forEach((source) => {
      const oldNextNodeId = this._nextStoryNodeId(source.id, previousNodes);
      const newNextNodeId = this._nextStoryNodeId(source.id, nextNodes);
      if (!oldNextNodeId || oldNextNodeId === newNextNodeId) return;
      const fallback = (graph.fallbacks || []).find((item) => item.fromNodeId === source.id);
      const followsStoryFlow = fallback && fallback.toNodeId === oldNextNodeId;
      if (followsStoryFlow) {
        if (newNextNodeId) fallback.toNodeId = newNextNodeId;
        else graph.fallbacks = graph.fallbacks.filter((item) => item !== fallback);
      }
      graph.edges = (graph.edges || []).filter((edge) => {
        const isStoryEdge = edge.fromNodeId === source.id
          && ((followsStoryFlow && edge.toNodeId === oldNextNodeId)
            || String(edge.id || '').indexOf('route_') === 0);
        if (!isStoryEdge) return true;
        if (!newNextNodeId) return false;
        edge.toNodeId = newNextNodeId;
        return true;
      });
    });
    graph.startNodeId = nextNodes.length ? nextNodes[0].id : '';
    this._routeGraph = graph;
  },

  _pruneRouteGraphToCurrentNodes() {
    if (this.data.formData.routeMode !== 'BRANCH_GRAPH') return;
    const nodes = this._routeNodes();
    const validIds = new Set(nodes.map((node) => node.id));
    const graph = topicRouteGraph.normalizeGraph(this._routeGraph).graph;
    graph.edges = (graph.edges || []).filter((edge) => {
      const endpointsRemain = validIds.has(edge.fromNodeId) && validIds.has(edge.toNodeId);
      const conditionsRemain = (edge.conditions || []).every((condition) => {
        if (condition.op !== 'NODE_COMPLETED') return true;
        return validIds.has(String(condition.nodeId || condition.nodeKey || ''));
      });
      return endpointsRemain && conditionsRemain;
    });
    graph.fallbacks = (graph.fallbacks || []).filter((item) => {
      return validIds.has(item.fromNodeId) && validIds.has(item.toNodeId);
    });
    graph.fallbacks.forEach((fallback, index) => {
      if (graph.edges.some((edge) => edge.fromNodeId === fallback.fromNodeId)) return;
      const source = nodes.find((node) => node.id === fallback.fromNodeId);
      const outcome = source && (source.outcomes || [])[0];
      graph.edges.push({
        id: 'route_repair_' + fallback.fromNodeId + '_' + (index + 1),
        fromNodeId: fallback.fromNodeId,
        trigger: {
          type: outcome ? outcome.triggerType : 'CHOICE',
          outcomeCode: outcome ? outcome.code : 'COMPLETED',
        },
        conditions: [], effects: [], toNodeId: fallback.toNodeId,
        priority: 0, weight: 1, once: true, maxVisits: 1, allowLoop: false,
      });
    });
    graph.nodeRequirements = (graph.nodeRequirements || [])
      .filter((item) => validIds.has(String(item.nodeId || '')));
    if (!validIds.has(graph.startNodeId)) graph.startNodeId = nodes.length ? nodes[0].id : '';
    const outgoingIds = new Set(graph.edges.map((edge) => edge.fromNodeId)
      .concat(graph.fallbacks.map((item) => item.fromNodeId)));
    graph.terminalNodeIds = nodes
      .filter((node) => !outgoingIds.has(node.id))
      .map((node) => node.id);
    this._routeGraph = graph;
    this.refreshRouteGraph();
  },

  _routeMappingSummary(nodes, graph) {
    const summary = {};
    nodes.forEach((node) => {
      const nextNodeId = this._nextStoryNodeId(node.id, nodes);
      const matching = (graph.edges || []).filter((edge) => edge.fromNodeId === node.id
        && (node.outcomes || []).some((outcome) => outcome.triggerType === edge.trigger.type
          && outcome.code === edge.trigger.outcomeCode));
      const hasChoice = (node.outcomes || []).length > 1;
      const hasChangedTarget = matching.some((edge) => edge.toNodeId !== nextNodeId);
      if (matching.length && (hasChoice || hasChangedTarget)) {
        const label = '下一站 ' + matching.length + ' 条';
        summary[node.id] = label;
        if (node.clientNodeKey) summary[node.clientNodeKey] = label;
      }
    });
    return summary;
  },

  _routeSavedTicketOptions() {
    return (this.data.formData.tickets || []).map((ticket) => ({
      id: Number(ticket.id), label: ticket.name || ticket.ticketName || ('票种 #' + ticket.id)
    })).filter((ticket) => Number.isSafeInteger(ticket.id) && ticket.id > 0);
  },

  _ensureRouteFallbacks(graph, nodes) {
    const fallbackSources = new Set((graph.fallbacks || []).map((item) => String(item.fromNodeId)));
    const edgesBySource = new Map();
    (graph.edges || []).forEach((edge) => {
      const sourceId = String(edge.fromNodeId || '');
      if (!sourceId) return;
      if (!edgesBySource.has(sourceId)) edgesBySource.set(sourceId, []);
      edgesBySource.get(sourceId).push(edge);
    });
    edgesBySource.forEach((edges, sourceId) => {
      const source = (nodes || []).find((node) => node.id === sourceId);
      const hasUnmatchedOutcome = !!source && (source.outcomes || []).some((outcome) => {
        return !edges.some((edge) => edge.trigger.type === outcome.triggerType
          && edge.trigger.outcomeCode === outcome.code);
      });
      const hasConditionalEdge = edges.some((edge) => (edge.conditions || []).length);
      if (fallbackSources.has(sourceId)
        || (edges.length < 2 && !hasUnmatchedOutcome && !hasConditionalEdge)) return;
      const storyNextNodeId = this._nextStoryNodeId(sourceId, nodes);
      if (storyNextNodeId) graph.fallbacks.push({ fromNodeId: sourceId, toNodeId: storyNextNodeId });
    });
    return graph;
  },

  refreshRouteGraph() {
    const nodes = this._routeNodes();
    const graph = this._ensureRouteFallbacks(topicRouteGraph.normalizeGraph(this._routeGraph).graph, nodes);
    this._routeGraph = graph;
    this.setData({
      routeNodeMappingSummary: this._routeMappingSummary(nodes, graph),
      'formData.routeGraphJson': this.data.formData.routeMode === 'BRANCH_GRAPH'
        ? topicRouteGraph.serialize(graph) : this.data.formData.routeGraphJson,
    });
  },

  // L03-051:完整预览只在校验时建;refreshRouteGraph 在每次编辑都跑,不再顺带建一份没人读的预览
  _routeGraphPreview() {
    const ticketOptions = this._routeSavedTicketOptions();
    return topicRouteGraph.buildPreview(this._routeGraph, this._routeNodes(), {}, {
      allowedTicketIds: ticketOptions.map((ticket) => ticket.id)
    });
  },

  openNodeRouteMapping(e) {
    if (Number(this.data.formData.productType) === 2) return;
    const dataset = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const requestedId = String(dataset.nodeid || this.data.editTargetNodeLid || '');
    const nodes = this._routeNodes();
    let source = nodes.find((node) => node.id === requestedId || node.clientNodeKey === requestedId);
    if (!source) {
      cyToast('请先保存节点');
      return;
    }
    const returnToNodeEditor = !!this.data.popChapterNodes;
    const editingSource = returnToNodeEditor
      && (source.id === String(this.data.editTargetNodeLid || '')
        || source.clientNodeKey === String(this.data.editTargetNodeLid || ''));
    if (editingSource) {
      const liveNode = Object.assign({}, source, this.data.nodesForm || {}, {
        id: source.id,
        clientNodeKey: source.clientNodeKey,
        label: (this.data.nodesForm && this.data.nodesForm.name) || source.label,
      });
      const liveContract = this._routeOutcomeContract(liveNode);
      source = Object.assign(liveNode, {
        outcomes: liveContract.items,
        outcomeErrors: liveContract.errors,
      });
      if (!this._nodeRouteGraphBeforeEdit) {
        this._nodeRouteGraphBeforeEdit = {
          routeMode: this.data.formData.routeMode,
          routeGraphJson: this.data.formData.routeGraphJson,
          routeGraph: JSON.parse(JSON.stringify(this._routeGraph)),
        };
      }
    }
    if (!(source.outcomes || []).length) {
      cyToast('请先重新选择玩法模板');
      return;
    }
    const sourceId = source.id;
    const graph = topicRouteGraph.normalizeGraph(this._routeGraph).graph;
    const nextNodeId = this._nextStoryNodeId(sourceId, nodes);
    const targetOptions = [{ id: '', label: '继续故事流' }].concat(nodes
      .filter((node) => node.id !== sourceId)
      .map((node) => ({ id: node.id, label: node.label })));
    const rows = (source.outcomes || []).reduce((all, outcome) => {
      const matches = (graph.edges || []).filter((item) => item.fromNodeId === sourceId
        && item.trigger.type === outcome.triggerType
        && item.trigger.outcomeCode === outcome.code);
      (matches.length ? matches : [null]).forEach((edge, branchIndex) => {
        // 具体玩法结果一旦已有 edge，就显示真实地点；只有未建立 edge 的结果才显示
        // “继续故事流”。否则目标恰好等于相邻节点时会被伪装成未配置，重进后看不出对应。
        const selectedId = edge ? edge.toNodeId : '';
        const selected = targetOptions.find((item) => item.id === selectedId) || targetOptions[0];
        // L03-053:地点名单不进每一行。规则单独克隆，改一行不会碰到另一行或原边。
        const rule = JSON.parse(JSON.stringify({ conditions: edge ? edge.conditions : [], effects: edge ? edge.effects : [] }));
        all.push({
          mappingKey: edge ? 'edge:' + edge.id : 'outcome:' + outcome.triggerType + ':' + outcome.code,
          edgeId: edge ? edge.id : '',
          ruleConfig: rule,
          code: outcome.code,
          triggerType: outcome.triggerType,
          label: outcome.label + (matches.length > 1 ? ' · 分支 ' + (branchIndex + 1) : ''),
          toNodeId: selected.id,
          targetLabel: selected.label,
        });
      });
      return all;
    }, []);
    this._routeRuleDrafts = Object.assign(Object.create(null), this._routeRuleDrafts || {});
    const pendingRules = this._routeRuleDrafts[sourceId] || {};
    this._routeRuleEpoch = (this._routeRuleEpoch || 0) + 1;
    rows.forEach(row => {
      row.formIdentity = sourceId + ':' + this._routeRuleEpoch + ':' + row.mappingKey;
      row.ruleBaseline = JSON.parse(JSON.stringify(row.ruleConfig));
      if (pendingRules[row.mappingKey]) row.ruleConfig = JSON.parse(JSON.stringify(pendingRules[row.mappingKey]));
    });
    this._routeRulesOwner = memberId(app);
    this._routeRulesScope = this.data.operationScope;
    this._routeMappingSourceNodeId = sourceId;
    this._routeMappingReturnToNodeEditor = returnToNodeEditor;
    this.setData({
      routeMappingShow: true,
      routeMappingSourceLabel: source.label,
      routeMappingTemplateLabel: (source.templateInfo && source.templateInfo.title)
        || source.templateName || '节点完成结果',
      routeMappingRows: rows,
      routeMappingTargets: targetOptions,
      routeRuleNodes: nodes.map(node => ({ id: node.id, label: node.label })),
      routeRuleVariables: this._routeRuleState(graph.variables || {}, nodes), // 文档二 L3：名单与展开状态在 theme-route-names.js
      routeMappingFallbackLabel: nextNodeId ? '继续故事流' : '故事流结束',
      popChapterNodes: false,
    });
  },

  onRouteRulesChange(e) {
    if (!this.data.routeMappingShow || this._unloaded || this._hidden
        || this._routeRulesOwner !== memberId(app)
        || this._routeRulesScope !== this.data.operationScope) return;
    const detail = e.detail || {};
    const rows = this.data.routeMappingRows || [];
    const index = rows.findIndex(row => row.formIdentity === detail.identity);
    const row = rows[index];
    if (index < 0 || !detail.value || !Array.isArray(detail.value.conditions) || !Array.isArray(detail.value.effects)) return;
    const rule = JSON.parse(JSON.stringify(detail.value));
    this._routeRuleDrafts = Object.assign(Object.create(null), this._routeRuleDrafts || {});
    const draft = this._routeRuleDrafts[this._routeMappingSourceNodeId] = this._routeRuleDrafts[this._routeMappingSourceNodeId] || {};
    if (detail.discard) {
      delete draft[row.mappingKey];
      if (!Object.keys(draft).length) delete this._routeRuleDrafts[this._routeMappingSourceNodeId];
    } else draft[row.mappingKey] = rule;
    this.setData({ ['routeMappingRows[' + index + '].ruleConfig']: rule });
    this._setSaveState(this._persistDraftEnvelope() ? 'local' : 'localFailed');
  },

  onRouteMappingTargetPick(e) {
    // L03-172:与 onRouteRulesChange 同一组归属/可见守卫
    if (!this.data.routeMappingShow || this._unloaded || this._hidden
        || this._routeRulesOwner !== memberId(app)
        || this._routeRulesScope !== this.data.operationScope) return;
    const rowIndex = Number(e.currentTarget.dataset.rowindex);
    const row = (this.data.routeMappingRows || [])[rowIndex];
    const selected = row && (this.data.routeMappingTargets || [])[Number(e.currentTarget.dataset.optionindex ?? (e.detail || {}).value)]; // 就地勾选传 optionindex
    if (!selected) return;
    this.setData({
      ['routeMappingRows[' + rowIndex + '].toNodeId']: selected.id,
      ['routeMappingRows[' + rowIndex + '].targetLabel']: selected.label,
      routeMappingDestOpen: false,
    });
  },

  closeNodeRouteMapping() {
    const returnToNodeEditor = this._routeMappingReturnToNodeEditor;
    this._routeMappingReturnToNodeEditor = false;
    this.setData({
      routeMappingShow: false, routeMappingOpen: '', routeMappingLayer: null,
      popChapterNodes: !!returnToNodeEditor,
    });
  },

  _rollbackNodeRouteEdit() {
    const snapshot = this._nodeRouteGraphBeforeEdit;
    this._nodeRouteGraphBeforeEdit = null;
    if (!snapshot) return;
    this._routeGraph = snapshot.routeGraph;
    this.setData({
      'formData.routeMode': snapshot.routeMode,
      'formData.routeGraphJson': snapshot.routeGraphJson,
    }, () => this.refreshRouteGraph());
  },

  _commitNodeRouteEdit() {
    this._nodeRouteGraphBeforeEdit = null;
  },

  finishNodeRouteMapping() {
    if (this._routeRulesOwner !== undefined && (this._unloaded || this._hidden
        || this._routeRulesOwner !== memberId(app)
        || this._routeRulesScope !== this.data.operationScope)) return;
    const sourceId = this._routeMappingSourceNodeId;
    const nodes = this._routeNodes();
    const source = nodes.find((node) => node.id === sourceId);
    if (!source) return this.closeNodeRouteMapping();
    const nextNodeId = this._nextStoryNodeId(sourceId, nodes);
    let graph = this.data.formData.routeMode === 'BRANCH_GRAPH'
      ? topicRouteGraph.normalizeGraph(this._routeGraph).graph
      : this._sequentialRouteGraph(nodes); this._declareRouteRuleVariables(graph); // 文档二 L3：用到的属性 / 进度钟补声明
    for (const row of this.data.routeMappingRows || []) {
      if (!row.ruleConfig) continue;
      const errors = require('../utils/publish/story-rule-form.js').errors(row.ruleConfig, nodes, graph.variables || {});
      if (errors.length) { cyToast(row.label + '：有一句还没选完'); return; }
      if (!row.toNodeId && !nextNodeId && (row.ruleConfig.conditions.length || row.ruleConfig.effects.length)) {
        cyToast(row.label + '：请先选择下一站，再保存条件与效果'); return;
      }
    }
    const preservedTerminalIds = new Set((graph.terminalNodeIds || []).map(String));
    const previous = graph.edges || [];
    graph.edges = previous.filter((edge) => edge.fromNodeId !== sourceId);
    (this.data.routeMappingRows || []).forEach((row, index) => {
      const targetId = row.toNodeId || nextNodeId;
      if (!targetId) return;
      const existing = previous.find((edge) => (!row.edgeId || edge.id === row.edgeId) && edge.fromNodeId === sourceId
        && edge.trigger.type === row.triggerType
        && edge.trigger.outcomeCode === row.code);
      const mappedEdge = Object.assign({
        id: 'mapping_' + sourceId + '_' + row.code,
        conditions: [], effects: [], priority: index, weight: 1,
        once: true, maxVisits: 1, allowLoop: false,
      }, existing || {}, {
        fromNodeId: sourceId,
        trigger: { type: row.triggerType, outcomeCode: row.code },
        toNodeId: targetId,
      }, row.ruleConfig ? JSON.parse(JSON.stringify(row.ruleConfig)) : {});
      if (existing && String(existing.id || '').indexOf('route_') === 0
          && row.toNodeId && targetId !== nextNodeId) {
        mappedEdge.id = 'mapping_' + sourceId + '_' + row.code;
      }
      graph.edges.push(mappedEdge);
    });
    graph.fallbacks = (graph.fallbacks || []).filter((item) => item.fromNodeId !== sourceId);
    if (nextNodeId) graph.fallbacks.push({ fromNodeId: sourceId, toNodeId: nextNodeId });
    if (graph.edges.some((edge) => edge.fromNodeId === sourceId)) preservedTerminalIds.delete(sourceId);

    // 没单独配置的节点仍按原故事流前进；起点和技术终点不暴露给创作者。
    nodes.slice(0, -1).forEach((node, index) => {
      if (preservedTerminalIds.has(node.id)
        || graph.edges.some((edge) => edge.fromNodeId === node.id)) return;
      graph.edges.push({
        id: 'route_' + (index + 1), fromNodeId: node.id,
        trigger: { type: 'CHOICE', outcomeCode: 'COMPLETED' },
        conditions: [], effects: [], toNodeId: nodes[index + 1].id,
        priority: 0, weight: 1, once: true, maxVisits: 1, allowLoop: false,
      });
    });
    graph.startNodeId = nodes.length ? nodes[0].id : '';
    const sources = new Set(graph.edges.map((edge) => edge.fromNodeId));
    graph.terminalNodeIds = nodes
      .filter((node) => preservedTerminalIds.has(node.id) || !sources.has(node.id))
      .map((node) => node.id);

    this._routeGraph = graph;
    if (this._routeRuleDrafts) delete this._routeRuleDrafts[sourceId];
    this.setData({ 'formData.routeMode': 'BRANCH_GRAPH' }, () => {
      this.refreshRouteGraph(); // L03-052:formData 写入已由 setData 包装落盘,不再额外整包写一次
      this.closeNodeRouteMapping();
    });
  },

  // L03-007:固定种子的 1000 次模拟结果只取决于图与节点;按二者序列化做键缓存,逐键输入不再每次重跑
  _routeSimulationReport() {
    const nodes = this._routeNodes();
    const key = JSON.stringify([this._routeGraph || null, nodes]);
    if (this._routeSimulationCache && this._routeSimulationCache.key === key) return this._routeSimulationCache.report;
    const report = topicRouteGraph.simulate(this._routeGraph, nodes, {
      runs: 1000,
      seed: 'release-check',
    });
    this._routeSimulationCache = { key, report };
    return report;
  },

  validateRouteGraph(options) {
    if (this.data.formData.routeMode !== 'BRANCH_GRAPH') return true;
    this.refreshRouteGraph();
    const preview = this._routeGraphPreview();
    if (options && options.draft) return true;
    if (!preview.valid) return false;
    return this._routeSimulationReport().releaseReady;
  },

  // 表单验证
  // 错误累积/顺序/首错文案走共享 publish-validator;字段集/文案/章节守卫/票务 price+mode 仍是本页口径。
  // errors 映射存字段内联短文案,toast 走"第N个票务"前缀文案(bag 第四参 toastMessage)。
  // 纯判定:产出 errorBag,不做 setData/toast/切Tab(供 validateForm + buildPublishCheck 共用,避免重复造规则)
  // 发布前校验 = 纯函数,见 utils/publish/publish-validation-bag.js。
  // 页面只负责把 data 切片和 4 个路线图私有方法的结果算好传进去。
  _buildValidationBag() {
    const branchGraph = !(Number(this.data.formData.productType) === 2)
      && this.data.formData.routeMode === 'BRANCH_GRAPH';
    return require('../utils/publish/publish-validation-bag.js').buildValidationBag({
      formData: this.data.formData,
      selectedCategoryIds: this.data.selectedCategoryIds,
      startDateTime: this.data.startDateTime,
      endDateTime: this.data.endDateTime,
      completionRuleMode: this.data.completionRuleMode,
      completionRequiredCount: this.data.completionRequiredCount,
      pendingMaterials: this.data.pendingMaterials,
      // 这四项只在分支图模式下才需要,非该模式不白算。
      routeGraph: branchGraph ? this._routeGraph : null,
      routeNodes: branchGraph ? this._routeNodes() : [],
      savedTicketOptions: branchGraph ? this._routeSavedTicketOptions() : [],
      // ⚠️ 传函数不传结果:模拟跑 1000 轮,原实现只在图校验通过后才跑。
      // 提前算好会让每次校验(输入时也触发)都白跑一遍。
      routeSimulationReport: () => this._routeSimulationReport(),
    });
  },

  // L03-175:实名就绪、摘要与主按钮三段 setData 合成一次
  refreshPrimaryActionState() {
    this._collectSetData(() => this._refreshPrimaryActionStateNow());
  },
  _professionalDraftInput() {
    const formData = (this.data && this.data.formData) || {};
    return {
      formData,
      clubId: formData.clubId,
      pendingMaterials: this.data.pendingMaterials,
      categoryIds: this.data.selectedCategoryIds,
    };
  },
  // L03-007:刷新主按钮时策略层只算一次。校验袋里还会再要同一份结果，输入没变就直接交回。
  _reuseProfessionalDraft(policy, run) {
    const input = this._professionalDraftInput();
    const original = proEditorPolicy.evaluateProfessionalDraft;
    proEditorPolicy.evaluateProfessionalDraft = (next) => {
      const formData = (next && next.formData) || {};
      if (next && formData === input.formData && next.clubId === input.clubId
          && next.pendingMaterials === input.pendingMaterials
          && next.categoryIds === input.categoryIds) return policy;
      return original(next);
    };
    try { return run(); }
    finally { proEditorPolicy.evaluateProfessionalDraft = original; }
  },
  _refreshPrimaryActionStateNow() {
    this.syncIdentityReady();
    const d = this.data;
    // 章节状态与「还差几项」由策略层统一算,页面不复制判据(见 pro-editor-policy 头注)
    const policy = proEditorPolicy.evaluateProfessionalDraft(this._professionalDraftInput());
    // 入口卡只数主题详情弹窗里那几项;章节缺剧情/缺节点由章节卡自己标,算进来会让人打开弹窗却找不到要填什么
    const missing = policy.blockingIssues.filter(issue => TOPIC_DETAIL_ISSUE_KEYS.indexOf(issue.key) !== -1).length;
    const openingIndex = (d.formData.chapters || []).findIndex(chapter => chapter.opening === true);
    let chapterNumber = 0;
    const summaryPatch = { openingIndex,
      // 序章与结局章都不占「第 N 章」的号:序章是开局,结局章不在路线里
      chapterNumbers: (d.formData.chapters || []).map(chapter => chapter.opening || chapter.ending ? 0 : ++chapterNumber) };
    // ⚠️ 派生态必须留在 formData 之外。曾试过挂 formData.chapters[i]._state,结果被
    // editScope=WHITELIST 的「锁定字段未改动」断言判成「章节被改过」,只改文案也保存不了。
    if (JSON.stringify(policy.chapterStates) !== JSON.stringify(d.chapterStates)) {
      summaryPatch.chapterStates = policy.chapterStates;
    }
    const chapterActionLabels = policy.chapterStates.map((state) => {
      return Number(d.formData.productType) === 1 && state.storyDone
        ? '把这段剧情落到地点' : '＋ 创建节点';
    });
    if (JSON.stringify(chapterActionLabels) !== JSON.stringify(d.chapterActionLabels)) {
      summaryPatch.chapterActionLabels = chapterActionLabels;
    }
    if (policy.defaultAnchor !== d.creationAnchor) summaryPatch.creationAnchor = policy.defaultAnchor;
    if (JSON.stringify(policy.starterAction) !== JSON.stringify(d.starterAction)) {
      summaryPatch.starterAction = policy.starterAction;
    }
    const pendingMaterialStates = {};
    (Array.isArray(d.pendingMaterials) ? d.pendingMaterials : []).forEach((material) => {
      pendingMaterialStates[material._localId] = proEditorPolicy.hasUsableCoords(material);
    });
    if (JSON.stringify(pendingMaterialStates) !== JSON.stringify(d.pendingMaterialStates)) {
      summaryPatch.pendingMaterialStates = pendingMaterialStates;
    }
    const summary = missing ? ('还有 ' + missing + ' 项未填') : '已填完';
    if (summary !== d.topicDetailSummary) summaryPatch.topicDetailSummary = summary;
    if (missing !== d.topicDetailMissing) summaryPatch.topicDetailMissing = missing;
    if (Object.keys(summaryPatch).length) this.setData(summaryPatch);

    const bag = this._reuseProfessionalDraft(policy, () => this._buildValidationBag());
    const needsClub = Number(d.formData.productType) === 1 && d.myClubs.length > 0;
    const canPublish = bag.isValid() && (!needsClub || !!d.formData.clubId)
      && !templateBinding.issues(d.formData.chapters, d.formData.themeRuntimeConfig,
        this._templateDetailsById, d.formData.journeyRules, this._templateDetailRequested).length
      && (!d.editingTopicId || d.editLoaded);
    const patch = {};
    this._canPublish = canPublish; // L03-024:没有渲染方,只留实例字段
    const ticketMissing = this._ticketMissing(bag);
    if (JSON.stringify(ticketMissing) !== JSON.stringify(d.ticketMissing)) patch.ticketMissing = ticketMissing;
    if (Object.keys(patch).length) this.setData(patch);
  },

  // P-4(V-25):票务页三个分区的缺项数 —— 档期 / 票务按校验袋的字段,实名按三格是否填了
  _ticketMissing(bag) {
    const errorKeys = Object.keys((bag || this._buildValidationBag()).errors || {});
    const id = this.identityForm();
    const missing = {
      dates: errorKeys.filter((key) => key === 'startDate' || key === 'endDate' || key === 'recruitDeadline').length,
      tickets: errorKeys.filter((key) => key.indexOf('ticket') === 0).length,
      identity: publisherIdentity.topicRequiresIdentity(this.data.formData) && !id.identityRegistered
        ? [!String(id.realName || '').trim(), !String(id.idCard || '').trim(), !id.consented].filter(Boolean).length : 0,
    };
    missing.total = missing.dates + missing.tickets + missing.identity;
    return missing;
  },

  validateForm() {
    let that = this
    const bag = that._buildValidationBag();

    that.setData({
      errors: bag.errors
    });

    // 九宫格开着但没排满就拦下来。不拦的话服务端会拒(TopicCompletionRulePolicy),
    // 商家看到的是一句从接口透出来的报错,而不是"第 3 格还没选站点"。
    const bingoError = advancedGameConfig.validateTopicBingo({
      enabled: that.data.bingoRows.some(row => !!(row.label.trim() || row.feedbackText || row.couponId)), cells: that._bingoCellsByPosition()
    });
    if (bingoError) {
      that.setData({ bingoError });
      cyToast(bingoError, { duration: 3000 });
      return false;
    }
    that.setData({ bingoError: '' });

    // 如果有错误，只显示第一个,避免信息过多
    if (!bag.isValid()) {
      that.focusValidationError(bag.errors);
      cyToast(bag.firstMessage(), { duration: 3000 });
    }

    return bag.isValid();
  },



  focusValidationError(errors) {
    const keys = Object.keys(errors || {});
    if (!keys.length) return;
    const key = keys[0];
    const anchor = this._anchorForErrorKey(key);
    // 平铺后所有区块都在同一屏,不用再跳步骤,滚到锚点即可
    const patch = {};
    if (key.indexOf('ticket') === 0 && !this.data.showTicketEditor) {
      // L03-054:与点票卡同一入口(openTicketEditor 的空价/坐标/人数规整),下标夹在现有票内
      const idx = key.match(/(\d+)/);
      const tickets = this.data.formData.tickets || [];
      const ticketIndex = Math.min(idx ? parseInt(idx[1], 10) : 0, tickets.length - 1);
      this.openTicketEditor({ currentTarget: { dataset: { index: tickets.length ? ticketIndex : -1 } } });
    }
    if (key.indexOf('ticketPrice') === 0) patch.ticketPriceError = errors[key]; // 票价问题报在栏内
    this.setData(patch, () => {
      this.refreshTicketSaveState();
      this._scrollSheetTo(anchor);
    });
  },

  // 发布前检查(M4·A):汇总 blocking(硬必填,阻断)+ advisory(软建议,不阻断),供发布弹层逐条定位
  // blocking 直接复用 validateForm 的判定(_buildValidationBag),按字段 key 映射到对应 Tab
  buildPublishCheck() {
    const bag = this._buildValidationBag();
    const errors = bag.errors || {};
    // 单字段错 → 所属 Tab:章节/节点类落「路线」Tab'0',其余落「基本信息」Tab'2'
    const tabOf = (key) => key.indexOf('chapterRecruit') === 0
      ? '2' : (key.indexOf('chapter') === 0 || key === 'chapters') ? '0' : '2';
    // CU-C-160:tab 是旧的粗分类(原三步向导),定位要靠字段名 —— 交给
    // locatePublishIssue → _anchorForErrorKey,别再按 tab 猜。
    const blocking = Object.keys(errors).map((key) => ({
      label: errors[key],
      field: key,
      tab: tabOf(key)
    }));
    templateBinding.issues(this.data.formData.chapters, this.data.formData.themeRuntimeConfig,
      this._templateDetailsById, this.data.formData.journeyRules, this._templateDetailRequested)
      .forEach(issue => blocking.push({ label: issue.label,
      field: 'templateBinding:' + issue.key, tab: '0' }));
    const runtime = publishIssueTarget.parse(this.data.formData.themeRuntimeConfig);
    (Array.isArray(runtime.chapters) ? runtime.chapters : []).forEach(row => {
      if (!Number.isInteger(row.index) || row.index < 0 || row.index >= (this.data.formData.chapters || []).length) return;
      const issue = this._chapterRuleIssue(row.index, row);
      const chapter = (this.data.formData.chapters || [])[row.index] || {};
      if (issue) blocking.push({ label: (chapter.name ? '「' + chapter.name + '」' : '第 ' + (row.index + 1) + ' 章') + '：' + issue,
        field: 'chapterRuntime:' + row.index, tab: '0' });
    });
    const structureIssue = this._structureIssue(); // structure
    if (structureIssue) blocking.push({ label: structureIssue.error, field: 'runtimeStructure:' + structureIssue.field, tab: '2' });
    blocking.push(...this._supportPublishIssues());
    const runtimeIssue = (structureIssue || {}).error || this._validateRuntimeConfig(); // structure  L03-169:复用上面那次结果
    if (/挑战站点|备选挑战|zeroChallenge|归零挑战|客观题备选/.test(runtimeIssue))
      blocking.push({ label: runtimeIssue, field: 'themeState', tab: '2' });
    blocking.push(...this._nodePlanEndingIssues());
    // 已编译的章节终局由结构校验处理；这里只沿用旧结局目录的兼容检查。
    const legacyPlans = (runtime.gameplayRuntime?.plans || []).filter(plan => !plan.storyEndingId);
    const planIssue = publishIssueTarget.planIssue({ ...runtime, gameplayRuntime: { ...runtime.gameplayRuntime, plans: legacyPlans } });
    if (planIssue) {
      const target = publishIssueTarget.fromMessage(planIssue, this.data.formData.chapters, this._templateDetailsById);
      blocking.push(target || { label: planIssue, field: 'chapters', tab: '0' });
    }
    (this.data.formData.chapters || []).forEach(chapter => (chapter.nodes || []).forEach(node => {
      const detail = (this._templateDetailsById || {})[node.templateId] || node.templateInfo;
      const config = publishIssueTarget.parse(detail && detail.advancedConfigJson);
      const issue = publishIssueTarget.costIssue(config);
      if (issue) blocking.push({ label: issue, field: 'templateTool:' + templateBinding.nodeKey(node) + ':cost', tab: '0' });
    }));

    // advisory = computeCompleteness().missing 里的软项(站点级缺地点/描述/时长)+ 未配游戏站点;均落 Tab'0'
    // 软项都是站点级事实,没有单一字段:按章节区定位('chapters' → routeSection)。
    const advisory = [];
    const softSet = ['部分节点缺地点', '部分节点缺描述', '部分节点缺时长'];
    const missing = (this.computeCompleteness().missing) || [];
    missing.forEach((m) => {
      if (softSet.indexOf(m) !== -1) advisory.push({ label: m, field: 'chapters', tab: '0' });
    });
    // 未配游戏的站点(无 templateId 视为未配)
    let noGame = 0;
    ((this.data.formData && this.data.formData.chapters) || []).forEach((chapter) => {
      (chapter.nodes || []).forEach((node) => {
        if (node && !node.templateId) noGame++;
      });
    });
    if (noGame > 0) advisory.push({ label: `${noGame} 个节点未配置玩法`, field: 'chapters', tab: '0' });

    return { blocking, advisory };
  },

  // 发布确认页的「自动检查已通过 · N 项」。
  // ⚠️ 它不能拿 blocking/advisory 取反来凑 —— 那样只要没报错就算"通过",
  //    一条从来没跑过的检查也会被算成绿的。这里每一项都自己判一次现值。
  _buildPublishPassed(precheckOk) {
    const fd = this.data.formData || {};
    const chapters = fd.chapters || [];
    const nodeCount = publishStats.listedNodeCount(chapters);
    // CU-C-168:只数**填全了**的票 —— 数组里躺一张空票不等于配好了一种票。
    const readyTickets = (fd.tickets || []).filter((t) => !this._ticketBlockReason(t));
    const items = [
      { label: '主题名称已填写', ok: !!(fd.name && fd.name.trim()) },
      { label: '主题封面已上传', ok: !!fd.imgUrl },
      { label: '主题简介已填写', ok: !!(fd.description && fd.description.trim()) },
      { label: `已编排 ${chapters.length} 个章节`, ok: chapters.length > 0 },
      { label: `已放置 ${nodeCount} 个节点`, ok: nodeCount > 0 },
      { label: `已配置 ${readyTickets.length} 种票单`, ok: readyTickets.length > 0 },
      // L03-168:按校验袋里真实的通关规则判定(completionRuleMode 默认 'ALL',恒真等于没检查)
      { label: '通关规则已确定', ok: !this._buildValidationBag().errors.completionRule },
      { label: '内容安全预检通过', ok: !!precheckOk },
      // RUN-52:已登记才进这份清单(未登记时它出现在「必填项」那一侧,不能两头都算)
      { label: '发布者实名已登记', ok: publisherIdentity.topicRequiresIdentity(fd) && !!this.data.identityRegistered },
    ];
    return items.filter((item) => item.ok);
  },

  // 发布确认页的「玩家看到的样子」。
  // ⚠️ 数据源必须是编辑器里的**当前草稿**,不是 ?id= 拉服务端 —— 服务端那版是上一次保存的,
  //    拿它当预览就是 2026-09-05 删掉的那个假预览重新长回来。
  // P-9:问题行带上「在哪里」,预览里对应的票务行 / 章节行据此标红
  _withIssueWhere(list) {
    return (list || []).map((item) => Object.assign({}, item, { where: previewIssueWhere(item.field).where }));
  },

  // P-9 预览里的两个开关改了以后:本地判定重算(开商家承接会多出品类等必填),AI / 后端那几条原样留着
  _refreshStoryPreview() {
    const kept = (this.data.publishCheck.blocking || []).filter((item) => !item.field);
    const blocking = this._withIssueWhere(kept.concat(this.buildPublishCheck().blocking));
    this.setData({ 'publishCheck.blocking': blocking, 'publishCheck.preview': this._buildPublishPreview(blocking) });
  },

  onPreviewClubPool(e) {
    if (this.data.editScope === 'WHITELIST') return;
    this.setData({ 'formData.openClubPool': !!(e.detail && e.detail.value) }, () => this._refreshStoryPreview());
  },

  // 商家承接:城市定向 = 主题级商家池;自由探索 = 每一章的「开放商家承接」一起开 / 关(条款与品类回章节里设)
  onPreviewMerchantRecruit(e) {
    if (this.data.editScope === 'WHITELIST') return;
    const on = !!(e.detail && e.detail.value);
    if (Number(this.data.formData.productType) !== 2) {
      this.setData({ 'formData.openMerchantPool': on }, () => this._refreshStoryPreview());
      return;
    }
    const chapters = (this.data.formData.chapters || []).map((chapter) => Object.assign({}, chapter, {
      recruitEnabled: on ? 1 : 0,
      termsMode: ['PERK', 'TRAFFIC', 'REVSHARE'].includes(chapter.termsMode) ? chapter.termsMode : 'PERK',
      maxMerchant: Number.isInteger(Number(chapter.maxMerchant)) && Number(chapter.maxMerchant) >= 0 ? Number(chapter.maxMerchant) : 0,
    }));
    this._setChapters(chapters, null, () => { this.updateAllStatistics(); this._refreshStoryPreview(); });
    if (on) this.loadMerchantCategories();
  },

  // 锁住的那一行:说明为什么(商家城市定向只能自己带,后端 D3)
  onPreviewLockedTap(e) {
    cyToast((e && e.currentTarget && e.currentTarget.dataset.reason) || '');
  },

  // 剧情弹窗:点某一章就从那一章开始读
  openStoryPop(e) {
    const index = Number(e && e.currentTarget && e.currentTarget.dataset.chapterindex) || 0;
    this.setData({ storyPop: { show: true, anchor: '' }, 'mounted.storyPop': true }, () => this.setData({ 'storyPop.anchor': 'spch' + index }));
  },

  closeStoryPop() {
    this.setData({ 'storyPop.show': false });
  },

  _buildPublishPreview(blocking) {
    const fd = this.data.formData || {};
    const freeExplore = Number(fd.productType) === 2;
    const merchantScope = this.data.operationScope === 'MERCHANT';
    const issues = (blocking || this.data.publishCheck.blocking || []).map((item) => Object.assign({ label: item.label, field: item.field }, previewIssueWhere(item.field)));
    const ticketIssue = issues.find((item) => item.ticket);
    const chapterIssue = (index) => issues.find((item) => item.chapter === index);
    // L03-059 业主默认 A:预览列出全部票种;票务问题按字段尾号(ticketPrice1 → 第 2 种)标到对应那一种,首种的行键不变
    const tickets = (fd.tickets || []).filter(Boolean);
    const issueAt = ticketIssue ? Number((/(\d+)$/.exec(ticketIssue.field || '') || [])[1]) || 0 : -1;
    const ticketAt = issueAt >= tickets.length ? 0 : issueAt;
    const moneyText = require('../../../utils/money-format.js').decimalText;
    const look = lookEditor.view(fd.look, fd.chapters, false, lookEditor.diceOn(fd)); // D-81:预览里的风格/配色条与草稿同源,不吃可能过期的 lookView
    const lookOn = (list) => ((list || []).find((x) => x.on) || {}).label || '';
    const recruitOn = (fd.chapters || []).some((c) => Number(c.recruitEnabled) === 1);
    const lockReason = '商家发的城市定向只能自己带，不能邀俱乐部和商家';
    // 发布后的合作:只放后端真有的开关,没有的不画(界面不骗人)
    const switches = [];
    if (!fd.clubId && !freeExplore) switches.push({ key: 'club', icon: 'tab-club', label: '俱乐部承接',
      on: !!fd.openClubPool, locked: merchantScope, reason: lockReason });
    if (freeExplore && (this.data.merchantPoolEditable || merchantScope)) switches.push({ key: 'merchant', icon: 'discover-shop', label: '商家承接',
      on: recruitOn, note: '每一站按档位邀商家（' + (fd.clubId ? '权益 / 计酬 / 引流' : '权益 / 引流') + '）' });
    else if (!freeExplore && merchantScope) switches.push({ key: 'merchant', icon: 'discover-shop', label: '商家承接', locked: true, reason: lockReason });
    else if (!freeExplore && this.data.merchantPoolEditable) switches.push({ key: 'merchant', icon: 'discover-shop', label: '商家承接', on: !!fd.openMerchantPool });
    if (this.data.editScope === 'WHITELIST') switches.forEach(row => {
      if (!row.fixed) { row.locked = true; row.reason = '主题已过审，合作设置不能在内容编辑器中修改'; }
    });
    // 直接重算,不读 this.data.totalStats:那个字段全页零渲染(U4 存量债务 A1),
    // 读它只会把一条死字段升级成「内部状态」,而算一次的成本本来就可以忽略。
    const stats = this.calculateTotalStats() || {};
    return {
      cover: fd.imgUrl || '',
      name: fd.name || '未命名主题',
      subtitle: fd.subtitle || '',
      description: fd.description || '',
      stats: [
        { k: '章节', v: String((fd.chapters || []).length) },
        { k: '节点', v: String(stats.totalNodes == null ? 0 : stats.totalNodes) },
        { k: '时长', v: stats.totalDurationDisplay || '—' },
        { k: '里程', v: stats.totalDistance || 0 },
      ],
      // P-4 剧情预览:玩家看到的样子 —— 模式、票价、每章剧情与节点照片 / 玩法、通关勋章
      mode: Number(fd.productType) === 2 ? '自由探索' : '城市定向',
      // 封面上的小标签只放有值的:没算出时长 / 里程(0)就不出那一枚,不写「0min」
      chips: [
        (fd.chapters || []).length + ' 章 · ' + (stats.totalNodes || 0) + ' 个节点',
        /[1-9]/.test(String(stats.totalDurationDisplay || '')) ? '约 ' + stats.totalDurationDisplay : '',
        Number(parseFloat(stats.totalDistance)) > 0 ? stats.totalDistance : '',
      ].filter(Boolean),
      // 票务:票种、档期、售票三行。自由探索的开卖要经招商与锁价(后端恒走招募链),售票写「招商结束后开售」。
      // 自由探索的票价可以留空 = 开售前定价(锁价时写回这张票);城市定向没填就写「—」并由问题行标红,不当成免费。
      ticketRows: tickets.reduce((rows, ticket, i) => {
        const priced = ticket.price !== '' && ticket.price != null;
        const stock = Number(ticket.totalStock) > 0 ? ' · ' + Number(ticket.totalStock) + ' 张' : '';
        const n = i ? String(i) : '';
        return rows.concat([
          { key: 'name' + n, k: ticket.name || '未命名票种',
            v: (priced ? (Number(ticket.price) > 0 ? '¥' + moneyText(ticket.price) : '免费') : (freeExplore ? '开售前定价' : '—')) + stock },
          { key: 'validity' + n, k: '档期', v: [previewDay(ticket.startTime), previewDay(ticket.endTime)].filter(Boolean).join(' — ') || '—' },
          { key: 'sale' + n, k: '售票', v: freeExplore ? '招商结束后开售' : (previewDay(ticket.saleStartTime) ? previewDay(ticket.saleStartTime) + '起' : '—') },
        ]);
      }, []),
      ticketFlag: ticketIssue ? '* ' + ticketIssue.label : '',
      // 标红落到对应票种的对应那一行:售票时间 → 售票,档期起止 → 档期,其余(名称 / 价格 / 实名)→ 票种行
      ticketFlagRow: !ticketIssue ? '' : (/sale/i.test(ticketIssue.field || '') ? 'sale' : (/ticket(Start|End)/.test(ticketIssue.field || '') ? 'validity' : 'name')) + (ticketAt ? String(ticketAt) : ''),
      settings: [
        { icon: 'flag', k: '模式', target: 'detail', v: freeExplore ? '自由探索' : '城市定向' },
        { icon: 'check', k: '通关规则', target: 'detail', v: this.data.completionRuleMode === 'AT_LEAST'
          ? '完成任意 ' + (Number(this.data.completionRequiredCount) || 0) + ' 个节点' : '完成全部节点' },
        { icon: 'tab-club', k: '组队', target: 'team', v: Number(fd.teamMode) > 0 ? '支持 · 最多 ' + (Number(fd.teamMaxMembers) || 0) + ' 人' : '不支持' },
      ],
      switches,
      look: look.look || null,
      lookStyles: look.styles, lookPalettes: look.palettes, lookStyleKey: look.styleKey, lookPalHead: look.palHead,
      lookSample: { kick: fd.name || '', title: ((fd.chapters || [])[0] || {}).name || '',
        story: ((fd.chapters || [])[0] || {}).description || '', opt: '' },
      lookRows: [
        { k: '风格', v: lookOn(look.styles) },
        { k: look.palHead, v: lookOn(look.palettes) },
        (look.times || []).length ? { k: '每章时间', v: look.times.map((t) => t.name + ' ' + (lookOn(t.options) || '—')).join(' · ') } : null,
        { k: '字体', v: lookOn(look.fonts) },
        { k: '文字动效', v: lookOn(look.textFxs) },
      ].filter((row) => row && row.v),
      medal: fd.finishMedalName || (fd.name || '主题名') + ' · 通关',
      chapters: (fd.chapters || []).map((chapter, index) => ({
        index,
        // CU-C-87:与章节卡同一把尺子 —— 名字自带「第N章」时不再叠一次序号,
        // 否则确认页会出现「第1章 第1章 隔离书店站」。
        name: chapterCardTitle(index, chapter && chapter.name),
        story: (chapter && chapter.description) || '',
        meta: ((chapter && chapter.nodes) || []).length + ' 站',
        flag: chapterIssue(index) ? '* ' + chapterIssue(index).label : '',
        nodes: (((chapter && chapter.nodes) || []).map((node, nodeIndex) => ({
          index: nodeIndex,
          name: (node && node.name) || '未命名节点',
          address: node && node._storyGame ? '无需到达地点' : ((node && node.address) || '未选地点'),
          img: String((node && node.imgUrl) || '').split(',').filter(Boolean)[0] || '',
          play: (node && node.templateName) || '',
          say: (node && node.description) || '',
        }))),
      })),
    };
  },

  _buildPublishSummary() {
    const formData = this.data.formData || {};
    const chapters = formData.chapters || [];
    const nodeCount = publishStats.listedNodeCount(chapters);
    // CU-C-168:同一张「发布前检查」里不能既说票没填完、又说配了 N 种 —— 没填全的不计数,
    // 但也不能不吭声,差额如实报出来。
    const allTickets = formData.tickets || [];
    const ticketCount = allTickets.filter((t) => !this._ticketBlockReason(t)).length;
    const unfinished = allTickets.length - ticketCount;
    const modeLabel = Number(formData.productType) === 2 ? '自由探索' : '城市定向';
    const completionLabel = this.data.completionRuleMode === 'AT_LEAST'
      ? `完成任意 ${Number(this.data.completionRequiredCount) || 0} 个节点即通关`
      : '完成全部节点后通关';
    return [
      `「${formData.name || '未命名主题'}」将按${modeLabel}发布，共 ${chapters.length} 个章节、${nodeCount} 个节点。`,
      `${completionLabel}；当前配置 ${ticketCount} 种票单${unfinished > 0 ? `，另有 ${unfinished} 种没填完` : ''}。`
    ].concat(d20Page.publishSummaryLine(formData.journeyRules) || []);
  },

  // 组装安全预检请求体(AiSafetyPrecheckReq):路线级文案 + 摊平后的全部节点
  // 节点上只有 name/description;task/hint1/hint2 的真源是所配玩法(node.templateInfo,来自 /api/template/my-list 整行,
  // 含 rule_instructions/question_name/hint1/hint2)。未配玩法的节点没有 task 可言,退化用节点自己的文字说明,
  // 这样至少内容安全那一半始终有料可检(硬传空 = 预检形同虚设)。
  _buildPrecheckReq() {
    const fd = this.data.formData || {};
    const nodes = [];
    (fd.chapters || []).forEach((chapter) => {
      ((chapter && chapter.nodes) || []).forEach((node) => {
        if (!node) return;
        const ti = node.templateInfo || {};
        const parsed = advancedGameConfig.parse(ti.advancedConfigJson);
        const gameplay = parsed.error ? [] : advancedGameConfig.enabledSections(parsed.value)
          .map(key => JSON.stringify({ [key]: parsed.value[key] }));
        nodes.push({
          name: node.name || '',
          task: [ti.ruleInstructions || ti.questionName || ti.description || node.description || '',
            ...gameplay].filter(Boolean).join('\n'),
          hint1: ti.hint1 || '',
          hint2: ti.hint2 || ''
        });
      });
    });
    return {
      title: fd.name || '',
      subtitle: fd.subtitle || '',
      description: fd.description || '',
      nodes
    };
  },

  // 预检不可用时的兜底文案(AI 不是发布的硬依赖,只降级成一条建议项)
  _precheckSkipLabel(msg) {
    if (String(msg || '').indexOf(AI_QUOTA_HINT) >= 0) {
      return 'AI 次数已用完，本次跳过安全预检(不影响发布)';
    }
    return '安全预检暂不可用，本次跳过(不影响发布)';
  },

  // 预检结果 → 并进 buildPublishCheck() 的本地判定,复用同一个弹层
  // level=error 才阻断;但 parse_error 是「AI 自己炸了」,不是用户内容有问题,降级为建议,否则 AI 一炸就没人能发布
  _showPublishCheck(aiIssues, skipLabel, localCheck) {
    if (!localCheck) this.syncIdentityReady();
    const local = localCheck || this.buildPublishCheck();
    const blocking = local.blocking.slice();
    const advisory = local.advisory.slice();
    // AI 预检只收到文案(_buildPrecheckReq 里没有封面字段),模型永远看不到封面 ⇒ 它报的
    // missing_cover 是必然误报,而 level=error 会把「确认发布」禁用,专业编辑器从此没人能发布。
    // 封面有无归 buildPublishCheck() 本地判定,这类「AI 看不见的字段」整条丢掉。
    const ai = this._classifyAiIssues(aiIssues);
    const issues = ai.issues;
    issues.forEach((issue) => {
      const item = { label: issue.message, tab: '2' };
      if (ai.blocking.indexOf(issue) >= 0) blocking.push(item); else advisory.push(item);
    });
    if (skipLabel) advisory.push({ label: skipLabel, tab: '2' });

    const summary = this._buildPublishSummary();
    // 预检通过 = 没有 AI 报的问题、也没有降级跳过。跳过时它是一条 advisory,不能算通过。
    const precheckOk = !skipLabel && !issues.length;
    this._publishPrecheckOk = precheckOk;
    const passed = this._buildPublishPassed(precheckOk);
    this.setData({ reducedMotion: readReducedMotion(), // qx-u1:侧滑返回在减动效下直接关、不播滑出
      publishCheck: {
        show: true, blocking: this._withIssueWhere(blocking), advisory, summary, passed, preview: this._buildPublishPreview(blocking),
      },
      storyPop: { show: false, anchor: '' },
    });
  },

  // 2026-10-30 业主 V-24「删除发布确认」:预检刚跑完、没有必填缺项、实名也已登记(或不需要)时直接发布,
  // 不再弹发布确认;只有还缺东西(必填项 / 实名)时才出发布弹层,让人在原地补齐。
  // 只在预检回包里调:点灰钮那条没跑过预检,不能借这里绕过去。
  // L03-167:AI 结果分类只在这一处(盲区类型丢掉;error 且非 parse_error、非建议类型才阻断)
  _classifyAiIssues(aiIssues) {
    const issues = (aiIssues || []).filter((issue) => issue && issue.message && AI_BLIND_ISSUE_TYPES.indexOf(issue.type) < 0);
    const blocking = issues.filter((issue) => issue.level === 'error' && issue.type !== 'parse_error'
      && AI_ADVISORY_ISSUE_TYPES.indexOf(issue.type) < 0);
    return { issues, blocking, advisory: issues.filter((issue) => blocking.indexOf(issue) < 0) };
  },

  _afterPrecheck(aiIssues, skipLabel) {
    this.syncIdentityReady();
    const ai = this._classifyAiIssues(aiIssues);
    const blockingAi = ai.blocking.length > 0;
    const local = this.buildPublishCheck(); // L03-007:本地判定只算一次,弹层直接复用
    if (!blockingAi && !local.blocking.length
        && (!this.data.identityRequired || this.data.identityRegistered)) {
      this._publishPrecheckOk = !skipLabel && !ai.issues.length; // 与弹层同一口径:盲区类型不算未通过
      this._publishAfterIdentity();
      return;
    }
    this._showPublishCheck(aiIssues, skipLabel, local);
  },

  _showBackendPublishIssue(issue) {
    const check = this.buildPublishCheck();
    const blocking = [issue].concat(check.blocking);
    this.setData({ reducedMotion: readReducedMotion(), publishCheck: { show: true, blocking: this._withIssueWhere(blocking),
      advisory: check.advisory, summary: this._buildPublishSummary(),
      passed: this._buildPublishPassed(false), preview: this._buildPublishPreview(blocking) },
      storyPop: { show: false, anchor: '' } });
  },

  // 发布前 AI 安全预检(入口A):submitForm 的前置闸门
  // silentError:code!=200 由本方法接管(request-client 会自动弹一次 toast,不关掉就是双弹)
  runPublishPrecheck() {
    if (this._prechecking) return; // 防连点重复烧 AI 次数(频控 20/天 是全端点共用一池)
    this._prechecking = true;
    const token = (this._precheckToken || 0) + 1;
    this._precheckToken = token;
    cyLoading.show('安全预检中');
    app.sendRequest({
      url: '/api/ai/safety/precheck',
      method: 'POST',
      silentError: true,
      data: JSON.stringify(this._buildPrecheckReq()),
      header: { 'Content-Type': 'application/json' },
      // ★ 重置放在 complete:它在 success / fail / 会话切换等每条路上都会跑(L03-170:request-client 现在对
      // HTTP 非 200 会退回 fail,但静默重登等路径仍可能两者都不调)。若把重置写在 success/fail 里,一次漏调就会让
      // _prechecking 永为 true + 带 mask 的 loading 永不消失 → 之后每次点发布都被
      // runPublishPrecheck 首行的 `if (this._prechecking) return` 挡掉 = 发布按钮永久变哑巴。
      // 这条路正是本仓库部署流程里明写会出现的「200→502→200」窗口。
      complete: () => {
        this._prechecking = false;
        cyLoading.hide(); // loading 是 app 全局的,不随页面跳转消失,漏 hide 会冻住用户落到的任何页
      },
      success: (res) => {
        if (token !== this._precheckToken) return; // 已被新一次提交取代 / 页面已销毁
        if ((res.code == '200' || res.code == 200) && res.data) {
          this._afterPrecheck(res.data.issues, '');
        } else {
          // 频控/身份门禁/AI 异常:降级放行(可用性红线,AI 挂了不能堵死发布路)
          this._afterPrecheck([], this._precheckSkipLabel(res && res.msg));
        }
      },
      fail: () => {
        if (token !== this._precheckToken) return;
        this._afterPrecheck([], this._precheckSkipLabel(''));
      }
    });
  },

  // 发布弹层「继续发布」:仅在无 blocking 时出现,置一次性放行标记后重走 submitForm
  confirmPublishCheck() {
    if (app.ensureLoginFor && !app.ensureLoginFor('publish', () => this.confirmPublishCheck(), { owner: this, target: () => [this.data.editingTopicId, this.data.draftUuid, this.data.operationScope, this.data.formData.clubId, this.data.formData.productType] })) return; // 2026-10-24 游客写前登录
    if (this._identityRegistering) return;
    this.syncIdentityReady();
    if (this.data.publishCheck.blocking.length) return;
    // 发布者会收到招募状态与承接意向通知。订阅授权只能在点击里同步弹:「完成」这一下就请求;
    // 后面的实名登记与内容预检都是异步回调,到那时已经弹不出来。
    subscribe.request(['recruit', 'clubInterest']).then((result) => {
      this._publishSubscribeStatus = result.status;
    });
    // P-4:实名三格在票务页最后一个分区,预览里没有 —— 没填齐就送回那里
    if (!this._identityReady()) { this._backToIdentity(''); return; }
    if (!this.data.identityRequired || this.data.identityRegistered) { this._submitFromPreview(); return; }
    // 先落实名、再落主题:后端两道闸就是这个顺序(/api/publisher/identity 先于 /api/topic/create
    // 的实名校验),并发两发会被拦成「请先登记实名信息」。
    const requestEpoch = (this._identityRequestEpoch || 0) + 1;
    this._identityRequestEpoch = requestEpoch;
    const owner = memberId(app);
    const precheckToken = this._precheckToken;
    const scope = this.data.operationScope;
    this._identityRegistering = true;
    this.setData({ identityError: '' });
    cyLoading.show('登记实名信息');
    publisherIdentity.registerIdentity(this.identityForm(), (r) => {
      if (requestEpoch !== this._identityRequestEpoch) return;
      this._identityRegistering = false;
      cyLoading.hide();
      if (owner !== memberId(app)
          || precheckToken !== this._precheckToken || scope !== this.data.operationScope
          || !this.data.publishCheck.show) return;
      if (!r.ok) {
        // 字段在票务页:回到那里显示报错(软红整块,不给输入框描红边),改完再预览一次
        this._backToIdentity(r.message);
        return;
      }
      this.setData({ identityRegistered: true, identityError: '' });
      if (this.data.publishCheck.blocking.length) return;
      this._submitFromPreview();
    });
  },

  // P-4:剧情预览右上「完成」= 发布。内容安全预检在这一步才跑(内容到这一刻才定);
  // 预检没问题直接发布,有问题重新打开这一层、红行列在最上面(_afterPrecheck → _showPublishCheck)。
  _submitFromPreview() {
    this.setData({ 'publishCheck.show': false });
    this.submitForm();
  },

  _backToIdentity(message) {
    this.closePublishCheck();
    this.setData({ editorPage: 2, identityError: message || '' }, () => this._scrollSheetTo('fieldIdentity'));
    if (!message) {
      const check = publisherIdentity.checkIdentityForm(this.identityForm());
      cyToast(check.ok ? '发布者实名还没登记' : check.message);
    }
  },

  // P-4(V-25):票务页底部「预览」—— 票务页还有没填的,滚到第一项并报还差几项;
  // 都填完就打开剧情预览(原发布确认那一层)。这一步不烧 AI 预检次数,预检在「完成」时跑。
  // r16 B23:「预览」只是看成品 —— 草稿没填日期 / 发布者实名也能预览;缺项照样进预览的阻断清单,
  // 「完成」置灰并说出缺什么,实名没填齐时「完成」把人送回实名分区(confirmPublishCheck)。闸只在发布上。
  openStoryPreview() {
    this.syncIdentityReady();
    this.setData({ ticketMissing: this._ticketMissing(this._buildValidationBag()) });
    // CU-C-168:这一步没跑内容安全预检,第二个参数照实说(预检在「完成」时才跑)
    this._showPublishCheck([], '内容安全预检还没跑');
  },

  // 票务页分区标题右侧红色「* 还有 N 项未填」:滚到这一区的第一项
  onReqLeftTap(e) {
    const anchor = (e && e.currentTarget && e.currentTarget.dataset.anchor) || '';
    if (anchor === 'ticketSection') {
      const errors = this._buildValidationBag().errors || {};
      const key = Object.keys(errors).find((k) => k.indexOf('ticket') === 0);
      if (key) { this.focusValidationError({ [key]: errors[key] }); return; }
    }
    this._scrollSheetTo(anchor);
  },

  // 剧情预览每一块右上的笔:回到配置里对应的位置(章节 → 章节设置,节点 → 节点编辑,票价 → 票务页)
  // D-81(业主 2026-11-11「同步写回主题设置」):预览里切风格 / 配色 = 编辑器同一条写回路径(formData.look → 草稿自动保存 → 保存时随 payload.look 上送,
  // 后端 ThemeLook 校验与归属校验不变),随后重算预览。
  onPreviewLookStyle(e) { this.onLookStyle(e); this._refreshStoryPreview(); },
  onPreviewLookPalette(e) { this.onLookPalette(e); this._refreshStoryPreview(); },

  onPreviewEdit(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    this.closePublishCheck();
    if (ds.target === 'ticket') { this.setData({ editorPage: 2 }, () => this._scrollSheetTo('ticketSection')); return; }
    // P-9:主题设置 / 画面风格那几行回到各自所在的那一屏
    if (ds.target === 'team') { this.setData({ editorPage: 2 }, () => this._scrollSheetTo('fieldTeam')); return; }
    if (ds.target === 'detail') { this.setData({ editorPage: 1 }, () => this.openTopicDetail()); return; }
    if (ds.target === 'look') { this.setData({ editorPage: 1 }, () => { this.openTopicDetail(); this.openLookEditor(); }); return; }
    this.setData({ editorPage: 1 });
    const chapterindex = Number(ds.chapterindex);
    if (!(this.data.formData.chapters || [])[chapterindex]) return;
    if (ds.nodeindex !== undefined && ds.nodeindex !== '') {
      this.showEditNodes({ currentTarget: { dataset: { chapterindex, nodeindex: Number(ds.nodeindex) } } });
      return;
    }
    this.showEditChapter({ currentTarget: { dataset: { index: chapterindex } } });
  },

  _publishAfterIdentity() {
    this._precheckAcked = true;
    this.setData({ 'publishCheck.show': false });
    this.submitForm();
  },

  // 发布弹层的「确认发布」被置灰时点它 —— 报第一条真缺项,不打空炮。
  onPublishCheckDisabledTap() {
    if (!this._identityReady()) {
      const check = publisherIdentity.checkIdentityForm(this.identityForm());
      cyToast(check.ok ? '发布者实名还没登记' : check.message);
      return;
    }
    const first = this.data.publishCheck.blocking[0];
    if (first) cyToast(first.label);
  },

  // ===== RUN-52 发布者实名(发布确认弹层内联) =====
  identityForm() {
    const d = this.data;
    return {
      realName: d.identityRealName,
      idCard: d.identityIdCard,
      consented: d.identityConsented,
      identityRegistered: d.identityRegistered,
      source: publisherIdentity.SOURCE_TOPIC_PUBLISH,
    };
  },

  // 要不要实名驱动票务页那一区显不显示;规则仍然只有 utils/publisher-identity.js 一份
  syncIdentityReady() {
    // z25:票种编辑器开着时按「保存后」的票单判断显隐,不让未保存的空价默认票把 ¥0 也显示成要实名
    const fd = this.data.formData, et = this.data.showTicketEditor && this.data.editingTicket;
    const tickets = et ? (fd.tickets || []).slice() : null;
    if (et) { if (et.editIndex >= 0) tickets[et.editIndex] = et; else tickets.push(et); }
    const required = publisherIdentity.topicRequiresIdentity(et ? Object.assign({}, fd, { tickets }) : fd);
    if (required !== this.data.identityRequired) this.setData({ identityRequired: required });
  },

  // 三格齐不齐(或根本不需要实名):只在点「完成」/ 完成置灰时现算
  _identityReady() {
    return !publisherIdentity.topicRequiresIdentity(this.data.formData)
      || publisherIdentity.identitySatisfied(this.identityForm());
  },

  onIdentityFieldInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [field]: e.detail.value, identityError: '' }, () => this.syncIdentityReady());
  },

  onIdentityConsent(e) {
    this.setData({
      identityConsented: !!(e.detail && e.detail.checked),
      identityError: '',
    }, () => this.syncIdentityReady());
  },

  // 发布弹层「去完善」:仅关闭
  closePublishCheck() {
    this._identityRequestEpoch = (this._identityRequestEpoch || 0) + 1;
    if (this._identityRegistering) cyLoading.hide();
    this._identityRegistering = false;
    this.setData({ 'publishCheck.show': false });
  },



  // 一键定位:把这一项送到它字段真正所在的那一屏(切页 / 开主题详情弹窗 / 展开票务并打开对应票单),
  // 再滚到锚点。
  // ⚠️ CU-C-160:这里原先只关层 + 页面滚顶,七条必填共用同一个动作 —— 写「去填写」却把人
  //   放回创作总览,主题详情压根没打开、editorPage 也停在 1。那种"看起来响应了"的落点比不响应更糟。
  //   没有 field 的行(AI 预检建议)不猜位置,退回原来的关层行为。
  locatePublishIssue(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const field = ds.field || '';
    this.setData({ 'publishCheck.show': false });
    if (field.indexOf('runtimeStructure:') === 0) { // structure
      this._locateStructureIssue(field.split(':')[1]);
      return;
    }
    if (field.indexOf('chapterRuntime:') === 0) {
      const index = Number(field.slice('chapterRuntime:'.length));
      if ((this.data.formData.chapters || [])[index]) {
        this.setData({ editorPage: 1 });
        this.showEditChapter({ currentTarget: { dataset: { index } } });
      }
      return;
    }
    if (field === 'themeState') {
      this._syncRuntimeStats();
      this.setData({ editorPage: 1, topicDetailShow: true, runtimeEditingStat: 'hp' },
        () => this._scrollSheetTo('fieldRuntimeState'));
      return;
    }
    if (field.indexOf('templateTool:') === 0 || field.indexOf('templateBinding:') === 0) {
      const tool = field.indexOf('templateTool:') === 0;
      const parts = field.slice((tool ? 'templateTool:' : 'templateBinding:').length).split(':');
      const key = parts[0] === 'client' ? parts.splice(0, 2).join(':') : parts.shift();
      const target = parts.shift() || '';
      (this.data.formData.chapters || []).some((chapter, chapterindex) =>
        (chapter.nodes || []).some((node, nodeindex) => {
          if (templateBinding.nodeKey(node) !== key) return false;
          this.setData({ editorPage: 1 });
          this.showEditNodes({ currentTarget: { dataset: { chapterindex, nodeindex } } });
          if (tool && target === 'vote' && (this.data.nodePlanEndingRows || []).length)
            this.setData({ nodePlanEndingError: ds.label || '请选择表决结果的结局章' });
          else if (tool) this.onEditBoundTemplate({ tool: target, planKey: parts.join(':'), message: ds.label });
          else if (target) this.setData({ nodeBindingErrorKey: (this.data.nodeBindingRows || []).some(row => row.key === target) ? target : '',
            nodeBindingError: ds.label || '资源未绑定' });
          return true;
        }));
      return;
    }
    if (!field) {
      setTimeout(() => {
        wx.pageScrollTo({ scrollTop: 0, duration: 250 });
      }, 60);
      return;
    }
    const anchor = this._anchorForErrorKey(field);
    // CU-C-160 负控:空锚点 = 这一条缺项在本页认不出对应字段(旧数据、AI 建议行、
    // 或字段改了名而这里没跟上)。此时什么都不切 —— 切屏 + 开层 + 滚一个猜出来的锚点
    // 就是「假装定位成功」,比不动更糟。确认层照关,页面照回顶部。
    if (!anchor) {
      setTimeout(() => {
        wx.pageScrollTo({ scrollTop: 0, duration: 250 });
      }, 60);
      return;
    }
    this.setData({
      editorPage: ISSUE_PAGE2_ANCHORS.indexOf(anchor) >= 0 ? 2 : 1,
      topicDetailShow: ISSUE_SHEET_ANCHORS.indexOf(anchor) >= 0 ? true : this.data.topicDetailShow
    }, () => {
      // 复用提交时那条定位路:票务项要展开折叠卡并打开对应票单编辑器。
      // 主题详情弹窗的锚点在弹窗自己的容器里,页面 scroll-view 滚不动它(空滚),
      // 但弹窗已经开在字段所在的那一层 —— 剩下的距离由用户自己滑,不再骗他说"到了"。
      this.focusValidationError({ [field]: '' });
    });
  },

  // ===== 思维阁:念头清单(2026-09-22 与初始状态并排的第二个入口) =====
  // 念头的定义住在 journeyRules.thoughts,正文里的 thought 块只放引用 —— 同一条数据不要两个真源。
  // 配置只编辑文字和步数，存量的得到/应验条件原样保留。
  openThoughts() {
    try {
      const rules = storyInitialState.parse(this.data.formData.journeyRules);
      const list = Array.isArray(rules.thoughts) ? rules.thoughts.map((t) => Object.assign({}, t, {
        need: t.need == null ? '' : t.need,
        desc: t.desc || (t.name !== '伏笔' ? t.name : '') || '',
      })) : [];
      this.setData({ thoughtsEditor: { show: true, list, count: list.length, error: '' } });
      if (!list.length) this.addThought();
    } catch (error) { cyToast(error.message); }
  },
  closeThoughts() { this.setData({ 'thoughtsEditor.show': false }); },
  addThought() {
    const list = (this.data.thoughtsEditor.list || []).slice();
    if (list.length >= 1) return;
    // key 只做内部标识,作者不填 —— 填错了正文里的引用就对不上,不如自动给。
    // 旧协议需要 name，使用固定标签，不让作者再填写一个名称。
    list.push({ key: 't' + Date.now().toString(36), name: '伏笔', desc: '', need: 120 });
    this.setData({ 'thoughtsEditor.list': list, 'thoughtsEditor.error': '' });
  },
  onThoughtInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    const field = e.currentTarget.dataset.field;
    if (!['desc', 'need'].includes(field)) return;
    const list = (this.data.thoughtsEditor.list || []).slice();
    if (!list[index]) return;
    list[index] = Object.assign({}, list[index], { [field]: e.detail.value });
    this.setData({ 'thoughtsEditor.list': list, 'thoughtsEditor.error': '' });
  },
  removeThought(e) {
    const index = Number(e.currentTarget.dataset.index);
    const list = (this.data.thoughtsEditor.list || []).slice();
    const target = list[index];
    if (!target) return;
    try {
      const rules = storyInitialState.parse(this.data.formData.journeyRules);
      const references = Object.assign({}, this.data.formData, {
        journeyRules: Object.assign({}, rules, { thoughts: list.filter((row, i) => i !== index) })
      });
      const referenced = (value) => {
        if (typeof value === 'string') {
          if (value === target.key) return true;
          // L03-173:只有像 JSON 对象/数组的串才解析(正文、描述、URL 不再逐个 try JSON.parse)
          const head = value.trimStart().charAt(0);
          if (head !== '{' && head !== '[') return false;
          try { const parsed = JSON.parse(value); if (parsed && typeof parsed === 'object') return referenced(parsed); } catch (ignore) {}
          return false;
        }
        if (Array.isArray(value)) return value.some(referenced);
        return !!value && typeof value === 'object' && Object.values(value).some(referenced);
      };
      if (target.key && referenced(references)) {
        this.setData({ 'thoughtsEditor.error': '正文或结局仍引用这条伏笔，请先移除对应引用再删除' });
        return;
      }
      list.splice(index, 1);
      this.setData({ 'thoughtsEditor.list': list, 'thoughtsEditor.count': list.length, 'thoughtsEditor.error': '' });
    } catch (error) { this.setData({ 'thoughtsEditor.error': error.message }); }
  },

  saveThoughts() {
    try {
      const rules = storyInitialState.parse(this.data.formData.journeyRules);
      const list = (this.data.thoughtsEditor.list || []).map((t) => {
        const desc = String(t.desc || '').trim();
        if (!desc) throw new Error('请输入伏笔文字');
        if (t.need == null || String(t.need).trim() === '') throw new Error('请输入步数');
        const row = { key: t.key, name: t.name || '伏笔', desc, need: t.need,
          when: t.when, doneWhen: t.doneWhen };
        return row;
      });
      // 走同一个 serialize:校验口径与服务端 JourneyRulesValidator 一致,不另写一套
      const raw = storyInitialState.serializeChanges(this.data.formData.journeyRules, Object.assign({}, rules, { thoughts: list }));
      // ⚠️ thoughtOptions 必须跟着走:它只在页面回填时取过一次,不在这里同步的话,
      //    作者在同一次编辑里配完念头、再去配结局或插念头块,下拉是空的 —— 得退出重进才有。
      const patch = thoughtPatchOf(raw);
      this.setData({ 'formData.journeyRules': raw, 'thoughtsEditor.show': false, 'thoughtsEditor.error': '',
        'thoughtsEditor.count': list.length, thoughtOptions: patch.thoughtOptions, thoughtNameOf: patch.thoughtNameOf });
    } catch (error) { this.setData({ 'thoughtsEditor.error': error.message }); }
  },

  // ===== 结局(journeyStory.ending.endings)=====
  /** 结局章的站点下拉:已保存过的站点(有 id)才能被「到过某站」引用 */
  _endingNodeOptions() {
    const out = [];
    (this.data.formData.chapters || []).forEach((chapter) => {
      (chapter.nodes || []).forEach((node) => {
        if (node && node.id) out.push({ id: node.id, name: node.name || ('节点 ' + node.id) });
      });
    });
    return out;
  },
  /** 本地 / 服务端草稿恢复时:还没有结局章、剧情里却有老结局清单 ⇒ 转成结局章(不然新编辑器里看不到,保存时还会被当空清单去掉) */
  _withEndingChapters(formData) {
    const chapters = (formData && formData.chapters) || [];
    if (chapters.some((c) => c && c.ending)) return formData;
    const attached = storyEnding.attachEndingsToChapters(chapters, formData.journeyStory);
    if (!attached.legacy.length && !attached.chapters.some((c) => c.ending)) return formData;
    return Object.assign({}, formData, {
      chapters: attached.chapters.concat(attached.legacy.map((item) => this._endingChapterFrom(item))),
    });
  },
  /** 老结局(没有 chapterId)→ 一章新的结局章:章名 = 标题,正文 = 那一句话 */
  _endingChapterFrom(item) {
    return {
      _localId: this._genLocalId(), name: item.title || '结局', description: '',
      blocks: item.summary ? [{ key: this._genLocalId(), type: 'text', content: item.summary }] : [],
      nodes: [], required: 1, schemaVersion: 1, recruitEnabled: 0,
      atmospherePreset: normalizeAtmosphere(''), ending: item.ending,
    };
  },
  /** 章节设置里的结局下拉:清单现取,下标按这一章已选的值算 */
  /** D-66:把「当前这一章的结局设置」也算进整本书的结局检查,给结局区一行红字。
   *  与提交前的 endingChaptersIssue 同一口径(最多 6 个、恰好一个默认结局)。 */
  _chapterEndingIssueWithForm() {
    const form = this.data.chapterForm || {};
    const list = (this.data.formData.chapters || []).map((chapter, index) => {
      if (this.data.popChapterAction == 1 && index === this.data.popChapterIndex) {
        return Object.assign({}, chapter, { ending: form.ending || null });
      }
      return chapter;
    });
    if (this.data.popChapterAction != 1) list.push({ ending: form.ending || null });
    return storyEnding.endingChaptersIssue(list);
  },

  _refreshChapterEndingError(done) {
    this.setData({ chapterEndingError: this._chapterEndingIssueWithForm() }, done);
  },

  _syncChapterEndingOptions(ending) {
    const patch = thoughtPatchOf(this.data.formData.journeyRules);
    const tags = storyInitialState.optionTagsOf(this.data.formData.chapters);
    const nodes = this._endingNodeOptions();
    const kinds = this.data.chapterEndingKinds;
    const kind = ending ? (ending.fallback ? 'fallback' : ending.kind) : 'fallback';
    let pick = -1;
    if (ending && ending.kind === 'thought') pick = patch.thoughtOptions.findIndex((t) => t.key === ending.thoughtKey);
    if (ending && ending.kind === 'tag') pick = tags.findIndex((t) => t.tag === ending.tag);
    if (ending && ending.kind === 'node') pick = nodes.findIndex((n) => String(n.id) === String(ending.nodeId));
    // 回显名字:老结局转过来的只有键 / id,名字按清单补上(不然下拉那一行写「请选择」,作者以为没配)
    let named = ending || null;
    if (ending && pick >= 0) {
      if (ending.kind === 'thought') named = Object.assign({}, ending, { thoughtName: patch.thoughtOptions[pick].name });
      if (ending.kind === 'tag') named = Object.assign({}, ending, { tagLabel: tags[pick].label });
      if (ending.kind === 'node') named = Object.assign({}, ending, { nodeName: nodes[pick].name });
    }
    this.setData({
      thoughtOptions: patch.thoughtOptions, thoughtNameOf: patch.thoughtNameOf,
      endingTagOptions: tags, endingNodeOptions: nodes, 'chapterForm.ending': named,
      chapterEndingKindIndex: Math.max(0, kinds.findIndex((k) => k.key === kind)), chapterEndingPickIndex: pick,
    });
    this._syncChapterEndingCast(named);
  },

  onChapterEndingToggle(e) {
    const on = !!e.detail.value;
    const form = this.data.chapterForm || {};
    if (on && (form.nodes || []).length) {
      // 红字就在开关下面(chapterEndingError),不再弹一句会消失的 toast
      this.setData({ 'chapterForm.ending': null, chapterEndingError: '结局章里不能放节点或玩法，先把本章的节点移走' });
      return;
    }
    // 还没有兜底结局章时,第一章结局默认就是兜底;已有兜底就默认按伏笔
    const hasFallback = (this.data.formData.chapters || []).some((c, i) =>
      c && c.ending && c.ending.fallback && !(this.data.popChapterAction == 1 && i === this.data.popChapterIndex));
    const ending = !on ? null : (hasFallback
      ? { fallback: false, kind: 'thought', thoughtKey: '', thoughtName: '', tag: '', tagLabel: '', nodeId: null, nodeName: '' }
      : { fallback: true, kind: 'fallback' });
    this.setData({ 'chapterForm.ending': ending },
      () => { this._syncChapterEndingOptions(ending); this._refreshChapterEndingError(); });
  },
  onChapterEndingKind(e) {
    const picked = (this.data.chapterEndingKinds || [])[Number(e.detail.value)];
    if (!picked) return;
    // 换触发方式就把另一种的选择清掉 —— 留着会让提交拿到一个对不上 kind 的值
    const ending = picked.key === 'fallback' ? { fallback: true, kind: 'fallback' }
      : { fallback: false, kind: picked.key, thoughtKey: '', thoughtName: '', tag: '', tagLabel: '', nodeId: null, nodeName: '' };
    this.setData({ 'chapterForm.ending': ending, chapterEndingKindIndex: Number(e.detail.value), chapterEndingPickIndex: -1 },
      () => this._refreshChapterEndingError());
  },
  onChapterEndingPick(e) {
    const index = Number(e.detail.value);
    const ending = Object.assign({}, (this.data.chapterForm || {}).ending);
    if (ending.kind === 'thought') {
      const t = (this.data.thoughtOptions || [])[index];
      if (!t) return;
      Object.assign(ending, { thoughtKey: t.key, thoughtName: t.name });
    } else if (ending.kind === 'tag') {
      const t = (this.data.endingTagOptions || [])[index];
      if (!t) return;
      Object.assign(ending, { tag: t.tag, tagLabel: t.label });
    } else if (ending.kind === 'node') {
      const n = (this.data.endingNodeOptions || [])[index];
      if (!n) return;
      Object.assign(ending, { nodeId: n.id, nodeName: n.name });
    } else return;
    this.setData({ 'chapterForm.ending': ending, chapterEndingPickIndex: index },
      () => this._refreshChapterEndingError());
  },

  // 同一主题锁内读取注册版本与完整定义；读取不会自动确认差异或写回规则。
  // L03-174:注册属性快照按 (topicId, scope, 账号, configVersion, 登录态) 缓存;打开初始状态时命中缓存不再 GET,
  // 编辑器里的「刷新」(bind:refresh 传事件对象)与上下文变化时才重读。读取器只有这一个调用方,已内联。
  loadAttributeRegistry(e) {
    const context = { topicId: String(this.data.editingTopicId || ''), scope: this.data.operationScope,
      memberId: memberId(app), configVersion: String(this.data.formData.configVersion || ''),
      authorization: typeof app.getAuthorization === 'function' ? app.getAuthorization() : undefined };
    const cached = this._attributeRegistryContext;
    if (e === 'cached' && cached && this._attributeRegistryWriteReady && this.data.attributeRegistrySnapshot
        && ['topicId', 'scope', 'memberId', 'configVersion', 'authorization'].every((key) => cached[key] === context[key])) {
      this._carryRegistrySettled();
      return;
    }
    this._attributeRegistryContext = context;
    this._attributeRegistryWriteReady = false;
    this.setData({ attributeRegistrySnapshot: null, attributeRegistryError: '', attributeRegistryHint: '' });
    if (!context.topicId || !context.memberId) {
      // L03-238 业主默认 A:新草稿还没保存不是出错,用普通提示,不用红色错误
      this.setData({ attributeRegistryHint: '请先保存主题草稿，再读取注册属性' }); this._carryRegistrySettled(); return;
    }
    let settled = false;
    const done = (ok, snapshotOrMsg) => {
      if (settled || !this._attributeRegistryCurrent(context)) return;
      settled = true;
      try {
        if (!ok) throw Error(snapshotOrMsg || '注册定义读取失败，请重试');
        const snapshot = attributeBinding.snapshot(snapshotOrMsg, context.topicId);
        this._attributeRegistryWriteReady = true; // 读成功即可写(服务端绑定接口原子)
        this.setData({ attributeRegistrySnapshot: snapshot, attributeRegistryError: '' });
      } catch (error) { this.setData({ attributeRegistryError: error.message }); }
      this._carryRegistrySettled(); // L03-093:读取中打开的「添加」层随结果刷新
    };
    try {
      app.sendRequest({
        url: '/api/topic/attribute-binding', hideLoading: true,
        method: 'GET', data: { topicId: context.topicId, scope: context.scope },
        success: res => {
          if (res && Number(res.code) === 200 && res.data && String(res.data.configVersion) === context.configVersion) done(true, res.data);
          else done(false, res && Number(res.code) === 200
            ? '主题配置版本已变化，请重新读取主题后确认' : res && res.msg || '注册定义读取失败');
        },
        fail: () => done(false, '注册定义读取失败，请重试')
      });
    } catch (error) { done(false, '注册定义读取失败，请重试'); }
  },
  _attributeRegistryCurrent(context) {
    return context && context === this._attributeRegistryContext && !this._hidden && !this._unloaded
      && context.topicId === String(this.data.editingTopicId || '') && context.scope === this.data.operationScope
      && context.memberId === memberId(app)
      && context.configVersion === String(this.data.formData.configVersion || '')
      && context.authorization === (typeof app.getAuthorization === 'function' ? app.getAuthorization() : undefined);
  },
  onAttributeBindingConfirm(e) {
    if (this.data.editScope === 'WHITELIST' || !this.data.initialStateEditor.show
        || !this._attributeRegistryCurrent(this._attributeRegistryContext)) return;
    try {
      const detail = e.detail || {};
      const raw = this.data.formData.journeyRules || '';
      const session = attributeBinding.session(raw, this.data.attributeRegistrySnapshot,
        { topicId: this.data.editingTopicId, configVersion: this.data.formData.configVersion });
      if (detail.fingerprint !== session.fingerprint || detail.sourceRules !== raw
          || detail.configVersion !== session.context.configVersion
          || detail.registryVersion !== session.registry.registryVersion) throw Error('配置或注册版本已变化，请重新查看并确认差异');
      const confirmed = attributeBinding.confirm(session, detail.enabledKeys, detail.acceptedKeys);
      const rules = JSON.parse(confirmed.rules);
      const editing = Object.assign({}, this.data.initialStateEditor.rules, { attributeBinding: rules.attributeBinding });
      editing.attributes = rules.attributes; delete editing.attributeDefinition; delete editing.attributeSnapshot;
      this.setData({ 'formData.journeyRules': confirmed.rules,
        'initialStateEditor.rules': editing, 'initialStateEditor.values': customInitialValues(editing.attributes), 'initialStateEditor.carry': this._carryRowsOf(editing.attributes), 'initialStateEditor.error': '' });
      this._onDraftEdited(this._persistDraftEnvelope()); // 确认绑定可能发生在自动保存包装就绪前(回填中),这里保留显式落盘
    } catch (error) { this.setData({ 'initialStateEditor.error': error.message }); }
  },
  manageAttributeDefinitions() { this.closeInitialState(); this.openTopicDetail(); },

  openInitialState() {
    try {
      this._syncRuntimeStats();
      const rules = storyInitialState.parse(this.data.formData.journeyRules);
      const values = customInitialValues(rules.attributes);
      this.setData({ initialStateEditor: { show: true, rules, values, carry: this._carryRowsOf(rules.attributes), error: '' } });
      this.loadAttributeRegistry('cached');
    } catch (error) { cyToast(error.message); }
  },
  closeInitialState() { this.setData({ 'initialStateEditor.show': false }); },
  onInitialStateField(e) {
    if (this.data.editScope === 'WHITELIST') return;
    const field = e.currentTarget.dataset.field;
    if (field === 'attribute.initial') {
      const index = Number(e.currentTarget.dataset.index);
      const rules = this.data.initialStateEditor.rules;
      if (rules.attributeBinding) { this.setData({ 'initialStateEditor.error': '初值由注册定义管理，请到主题配置调整' }); return; }
      if (!rules.attributes || !rules.attributes[index] || !/^counter\./.test(rules.attributes[index].key || '')) return;
      const attributes = rules.attributes.slice();
      attributes[index] = Object.assign({}, attributes[index], { initial: e.detail.value });
      this.setData({ 'initialStateEditor.rules.attributes': attributes,
        'initialStateEditor.values': customInitialValues(attributes),
        'initialStateEditor.error': '' });
      return;
    }
    // 上限归主题数值域设置；首章初始状态只改开局值
    if (!['hp.enabled', 'hp.init', 'luck.enabled', 'luck.init'].includes(field)) return;
    const type = field.split('.')[0];
    if (field.endsWith('.enabled') && !e.detail.value) {
      const saved = storyInitialState.parse(this.data.formData.journeyRules);
      this.setData({ ['initialStateEditor.rules.' + type]: Object.assign({}, saved[type], { enabled: false }), 'initialStateEditor.error': '' });
      return;
    }
    this.setData({ ['initialStateEditor.rules.' + field]: e.detail.value, 'initialStateEditor.error': '' });
  },
  addInitialState(e) {
    if (this.data.editScope === 'WHITELIST') return;
    const type = e.currentTarget.dataset.type;
    if (type !== 'hp' && type !== 'luck') return;
    this.setData({ ['initialStateEditor.rules.' + type + '.enabled']: true,
      'initialStateEditor.rules.stateEnabled': true, 'initialStateEditor.error': '' });
  },
  saveInitialState() {
    if (this.data.editScope === 'WHITELIST') { this.closeInitialState(); return; }
    try {
      const rules = this.data.initialStateEditor.rules;
      const enabled = rules.attributeBinding ? attributeBinding.binding(rules.attributeBinding).enabledKeys.length > 0
        : Array.isArray(rules.attributes) && rules.attributes.length > 0;
      let raw;
      if (rules.attributeBinding) {
        const local = Object.assign({}, rules, { stateEnabled: rules.hp.enabled || rules.luck.enabled || enabled });
        delete local.attributes; delete local.statLinks;
        const normalized = JSON.parse(storyInitialState.serialize(local, this._runtimeConfig()));
        if (rules.statLinks) normalized.statLinks = rules.statLinks;
        normalized.attributes = rules.attributes;
        raw = attributeBinding.requestRules(JSON.stringify(normalized), this._loadedAttributeRules || '', this.data.attributeRegistrySnapshot);
      } else raw = storyInitialState.serializeChanges(this.data.formData.journeyRules,
        Object.assign({}, rules, { stateEnabled: rules.hp.enabled || rules.luck.enabled || enabled }), this._runtimeConfig());
      this.setData({ 'formData.journeyRules': raw, 'initialStateEditor.show': false });
    } catch (error) { this.setData({ 'initialStateEditor.error': error.message }); }
  },

  // 提交表单
  submitForm() {
    if (app.ensureLoginFor && !app.ensureLoginFor('publish', () => this.submitForm(), { owner: this, target: () => [this.data.editingTopicId, this.data.draftUuid, this.data.operationScope, this.data.formData.clubId, this.data.formData.productType] })) return; // 2026-10-24 游客写前登录
    this._flushDraftPersist(true); // L03-003:发布前先把合并中的编辑落盘(登录闸之后)
    // 一次性消费放行标记:必须在任何 early return 之前取走并清掉,
    // 否则「确认发布 → 下面某条校验拦下」会把 true 留到下一次点击,让那一版内容静默绕过预检。
    const precheckAcked = this._precheckAcked;
    this._precheckAcked = false;
    if (this.data.submitErrorRetry === 'draft') this.setData({ submitErrorRetry: '' });

    if (this.data.submitting) return;
    if (this._serverDraftBusy()) { cyToast('正在保存草稿，保存完成后再发布'); return; }
    // 编辑态回填没到位就保存 = 拿空表单去重建,原主题的章节与票会被删光
    if (this.data.editingTopicId && !this.data.editLoaded) {
      cyToast('主题还在加载，稍等一下');
      return;
    }
    // L03-186:上次保存结果不明时,先只读核对那一次保存(不跑 AI 预检),核对完提示作者再点发布
    if (this._serverDraftAttempt) {
      this._recheckBeforePublish = true;
      this._runServerDraft(null, false, false);
      return;
    }
    if (!this.validateForm()) {
      return;
    }

    // 经典定向团(含 mode==1 票种)且拥有俱乐部时,必须选归属俱乐部(D3/D12 一人多俱乐部)
    const isCityOrienteering = Number(this.data.formData.productType) === 1; reconcileClubPick(this);
    if (isCityOrienteering && this.data.myClubs.length > 0 && !this.data.formData.clubId) {
      this.openTopicDetail(); // L03-067:俱乐部选择在主题详情里(没有 fieldClub 锚点),像封面缺失一样直接打开它
      cyToast('请选择路线归属的俱乐部');
      return;
    }

    // 招募状态与承接意向通知的订阅授权在剧情预览「完成」那一下请求(confirmPublishCheck),这里是异步链路,不再弹。

    // 发布前 AI 安全预检:每次提交跑一次(内容可能已改),用户在弹层点「继续发布」后一次性放行
    if (!precheckAcked) {
      this.runPublishPrecheck();
      return;
    }
    this._doSubmit();
  },

  // 真正组装 payload 并提交(与 submitForm 拆开:预检弹层确认后要能直接走到这)
  _storyPayloadChapter(chapter, chapterIndex) {
    const prepared = JSON.parse(JSON.stringify(chapter || {}));
    let sequence = 0;
    const temporaryKey = () => '_payload_' + chapterIndex + '_' + (++sequence);
    prepared._localId = prepared._localId || temporaryKey();
    prepared.nodes = Array.isArray(prepared.nodes) ? prepared.nodes : [];
    prepared.nodes.forEach((node) => {
      if (!node._localId) node._localId = temporaryKey();
      if (!node.clientNodeKey) node.clientNodeKey = node._localId;
    });
    return proEditorStory.toPayloadChapter(
      proEditorStory.materializeChapter(prepared, temporaryKey));
  },


  _buildSubmitChapters(productType) {
    const endingIssue = storyEnding.endingChaptersIssue(this.data.formData.chapters);
    if (endingIssue) throw new Error(endingIssue);
    // L03-069:productType 只有 1/2(_buildSubmitPayload 已收敛),两种都走故事流投影
    const byStops = productType === 2 && this.data.editScope === 'FULL' && diceRun.runOf(this.data.formData.journeyRules);
    return this.data.formData.chapters.map((chapter, chapterIndex) => {
      const sourceChapter = this._storyPayloadChapter(byStops ? diceRun.orderChapter(chapter) : chapter, chapterIndex);
      const nodes = (sourceChapter.nodes || []).map(node => this._stripLocalFields({
        ...node,
        // 首次创建尚无数据库 id；服务端用该稳定键把 routeGraphJson 重映射到新节点。
        clientNodeKey: node.clientNodeKey || node._localId || '',
        nodeTime: parseInt(node.nodeTime || 0, 10) // 转为数字，默认0
      }));
      const outgoing = this._stripLocalFields({
        ...sourceChapter,
        nodes
      });
      delete outgoing.roleNeed; // 模板位置指引只读展示,不回传
      return outgoing;
    });
  },

  // 组装主题 payload:发布与「保存草稿」共用这一份(两条路存进去的必须是同一个东西);组装不出来返回 null
  // options.draft:存草稿不过「章节与到达关系」闸 —— 删改站点后那道闸本身就要求先存草稿拿到新编号再重设,
  // 拦住存草稿会成死结;发布仍过这道闸,后端校验照旧。
  _buildSubmitPayload(options) {
    if (Object.keys(this._routeRuleDrafts || {}).length) {
      if (!(options && options.quiet)) cyToast('有条件与效果未完成，请先补全');
      return null;
    }
    const draft = !!(options && options.draft);
    const productType = Number(this.data.formData.productType) === 2 ? 2 : 1;
    let chapters, journeyRules, journeyStory, castConfig;
    try {
      const currentRules = this.data.editScope !== 'FULL' ? this.data.formData.journeyRules || ''
        : diceRun.rulesForSave(this.data.formData, this._routeGraph);
      if (this.data.editScope !== 'WHITELIST' && attributeBinding.parse(currentRules).attributeBinding && !this._attributeRegistryWriteReady) {
        throw new Error('请在顶部设置的初始状态中重新读取并确认属性；当前内容已保留在本机');
      }
      // L03-082:可玩时段 / 开局准备只存游玩设置,不随主题写进规则(白名单编辑原样回送,不动锁定字段)
      journeyRules = this.data.editScope === 'WHITELIST' ? currentRules
        : require('./theme-d20.js').withoutPlaySetup(attributeBinding.requestRules(currentRules, this._loadedAttributeRules || '', this.data.attributeRegistrySnapshot));
      chapters = this._buildSubmitChapters(productType);
      journeyStory = storyEnding.withoutEndingList(this.data.formData.journeyStory);
      if (this.data.editScope === 'FULL' && !isCarol(this.data.editingTopicId)) {
        journeyStory = storyMoments.pack(chapters, journeyStory, this._storyPickupItems());
      }
      castConfig = themeCast.payloadOf(this, draft || !!(options && options.quiet));
    } catch (error) {
      // 组装章节 payload 抛错(节点引用失效等)时点「确认发布」原来是静默无反应 —— 兜住给提示。
      // quiet:自动保存不弹提示(未完成的输入每 2 秒弹一次是骚扰),等用户明确保存/发布时再说
      if (!(options && options.quiet)) cyToast(app.getRequestErrorMessage(error, '故事流内容不完整，请检查后重试'));
      return null;
    }

    // L03-060(业主 2026-11-24 默认 A):改过和没改过的票按同一份字段清单上送(_ticketPayload),
    // 不再把编辑回填带来的 totalInventory 等服务端字段原样透传;服务端库存只读 totalStock。
    // z22:草稿不要求票种填完。从没存过云端(无 id)、城市定向又没定价的票不随草稿上送 ——
    // 后端票价 @NotNull 会让整份草稿 400;已存过的票(有 id)照常上送,避免更新时被当成删除。
    const draftTickets = draft && productType === 1
      ? this.data.formData.tickets.filter(t => t.id || !(t.price === '' || t.price == null)) : this.data.formData.tickets;
    const formattedTickets = draftTickets.map(ticket => ({
      ...this._ticketPayload(ticket),
      mode: productType,
      // 开售前定价:空价上送 null,后端只对自由探索放行,锁价时把终价写回这张票。
      // L03-193:合法金额统一成两位小数字符串(纯字符串补零,不四舍五入);不合法的原样交服务端拒。
      price: ticket.price === '' || ticket.price == null ? null : priceInput.submitPrice(ticket.price),
      // [P1-41] 归一化:sync 同步来的值可能已带时间/ISO 串,原样追加会拼出非法时间
      startTime: this._normalizeDateTime(ticket.syncWithTheme ? this.data.formData.startDate : ticket.startTime, '00:00:00'),
      endTime: this._normalizeDateTime(ticket.syncWithTheme ? this.data.formData.endDate : ticket.endTime, '23:59:59'),
      // [2-26] 售票时间是 date 选择器给的纯日期串,后端 DTO 的 @JsonFormat 只吃
      // "YYYY-MM-DD HH:mm:ss";不归一化会 400,归一化口径同 startTime/endTime。
      saleStartTime: this._normalizeDateTime(ticket.saleStartTime, '00:00:00'),
      saleEndTime: this._normalizeDateTime(ticket.saleEndTime, '23:59:59')
    }));

    // 准备API数据
    const runtimeIssue = draft ? '' : (this._structureIssue() || {}).error || this._validateRuntimeConfig() || diceRun.publishIssue(this.data.formData, this._routeGraph); // structure
    if (runtimeIssue) { cyToast(runtimeIssue); return null; }
    let apiData = {
      name: this.data.formData.name,
      subtitle: this.data.formData.subtitle,
      description: this.data.formData.description,
      audioUrl: this.data.formData.audioUrl || '',
      audioDuration: this.data.formData.audioDuration || 0,
      // [P1-41] 写入点格式不一('HH:mm'/'HH:mm:ss'/纯日期),原 +':00' 对后两种拼出非法串
      startDate: this._normalizeDateTime(this.data.formData.startDate, '00:00:00'),
      endDate: this._normalizeDateTime(this.data.formData.endDate, '23:59:59'),
      imgUrl: this.data.formData.imgUrl,
      imgArr: this.data.formData.imgArr,
      categoryIds: this.data.selectedCategoryIds.filter(id => String(id) !== '0').join(','), // 0 = 存量「未选」占位
      chapters: chapters,
      collaboratorIds: this.data.formData.collaboratorIds,
      // [P0-02] 产品真源:主题级模式显式上送(= 入口的 entryMode)。后端据此覆盖每张票的 mode,
      // 票里的 mode 自此不再是真源。不传则后端从票 mode 推断,混票会被拒。
      productType,
      tickets: formattedTickets, // 使用格式化后的票价数据
      // 1=进商家池 0=自办。资格归一放在 _syncMerchantPoolEligibility(确证无资格即清 formData),
      // 这里不再二次判断 —— 否则 pro-editor-policy 读到的 formData 与上送值会分家。
      openMerchantPool: this.data.formData.openMerchantPool ? 1 : 0,
      // P0-4 开放范围:1=开放给俱乐部承接 0=自办。
      // spec §2.1「邀请俱乐部带队」只属于城市定向(spec §2.1:自由探索没有俱乐部带队)。
      // 2026-09-15 裁决 12B:专业版与简易版统一默认开(默认值在 formData 初值),主办可手动关。
      // 2026-09-15 补充裁决:归属俱乐部的主题(俱乐部自办团/自动挂靠)不开放公开承接池 ——
      // 开关不露面,存量回填的 1 也在这里归 0;服务端 resolveOpenClubPool/编辑落值同样压 0,两层一致。
      // 归一放在**上送这一处**而不是各个入口:模式切换(applyEntryMode)、草稿复制
      // (_buildCopiedDraft)、编辑回填三条路都可能把 formData 带到自由探索上,
      // 而自由探索上送 1 会撞服务端 assertClubLeadOnlyForCityOrienteering 直接抛。
      openClubPool: (productType === 1 && !this.data.formData.clubId && this.data.operationScope !== 'MERCHANT' && this.data.formData.openClubPool) ? 1 : 0,
      recruitDeadline: Number(this.data.formData.productType) === 2 || this.data.formData.openMerchantPool
        ? this._normalizeDateTime(this.data.formData.recruitDeadline, '23:59:59') : null,
      publishToCreative: this.data.publishToCreative ? 1 : 0, // 1=同步到创意广场 0=否(后端 ApiTopicController.createTopic 已处理:开关开则插 dataType=2 创意广场帖)
      clubId: this.data.formData.clubId || '', // 归属俱乐部(任何 mode 传了即挂靠;经典定向未传后端自动兜底)
      // M2 自玩票:仅「经典定向」生效。f-money3:自由探索带收费自玩票后端会拒(没有结算出口),
      // 编辑器已无自玩票栏位(a5-v3-29),草稿里残留的值只在经典定向上送,不让作者被看不见的字段卡住。
      selfPlay: productType === 1 && this.data.formData.selfPlay ? 1 : 0,
      selfPlayPrice: productType === 1 && this.data.formData.selfPlay ? priceInput.submitPrice(this.data.formData.selfPlayPrice) : 0,
      selfPlayQuota: this.data.formData.selfPlayQuota || 0,
      teamMode: Number(this.data.formData.teamMode) || 0,
      teamMaxMembers: Number(this.data.formData.teamMaxMembers) || 4,
      // P0.5 通关勋章(XP 自动分配无需上送)
      finishMedalName: this.data.formData.finishMedalName || '',
      finishMedalImg: this.data.formData.finishMedalImg || '',
      completeRewardCouponId: this.data.formData.completeRewardCouponId || 0,
      completeRuleJson: advancedGameConfig.mergeTopicBingo(
        advancedGameConfig.mergeTopicCompletion(
          this.data.formData.completeRuleJson,
          productType === 1 ? this.data.completionRuleMode : 'ALL',
          this.data.completionRequiredCount),
        { enabled: this.data.bingoRows.some(row => !!(row.label.trim() || row.feedbackText || row.couponId)), cells: this._bingoCellsByPosition() }),
      journeyRules: journeyRules || null,
      themeRuntimeConfig: this._runtimePayload(), look: this._lookPayload(),
      // 结局都在章节上(结局章):剧情里的结局清单交给服务端按章重建
      journeyStory: journeyStory || null,
      // 角色(cast-contract-1119):没开过就不带这个键,老主题的请求一字不变
      ...(castConfig ? { castConfig } : {}),
      publishMode: this.data.aiSimple ? 'ai_simple' : 'pro',
      routeMode: productType === 1 && this.data.formData.routeMode === 'BRANCH_GRAPH'
        ? 'BRANCH_GRAPH' : 'LINEAR',
      routeGraphJson: productType === 1 && this.data.formData.routeMode === 'BRANCH_GRAPH'
        ? (this.data.editingTopicId
          ? topicRouteGraph.serialize(this._routeGraph)
          : topicRouteGraph.serializeWithNodeKeys(this._routeGraph)) : '',
      configVersion: this.data.formData.configVersion || '',
      scope: this.data.operationScope
    };

    // 已过审开卖的主题只许改文案与图:日期 / 章节站点结构 / 票价后端一律拒收(方案 §6 口径)。
    // 这里主动剔掉,而不是指望后端忽略 —— 整包上送会当场被拒,用户看到的是「保存失败」而不是「保存成功但没变」。
    if (this.data.editingTopicId && this.data.editScope === 'WHITELIST') {
      if (!this._assertLockedFieldsUntouched()) return null;
      apiData = {
        name: apiData.name,
        subtitle: apiData.subtitle,
        description: apiData.description,
        imgUrl: apiData.imgUrl,
        imgArr: apiData.imgArr,
        categoryIds: apiData.categoryIds,
        scope: this.data.operationScope
      };
    }

    return apiData;
  },

  // L03-060:一张票上送的字段清单(与 saveTicket 写出的字段同一份 + 票号)。服务端按 totalStock 落库存。
  _ticketPayload(ticket) {
    const t = ticket || {};
    const out = {};
    // 每张票都带齐清单里的每个键(缺的给 null,与不带同义),字段集合不再取决于作者有没有点开过这张票
    TICKET_PAYLOAD_FIELDS.forEach((key) => { out[key] = t[key] === undefined ? null : t[key]; });
    if (out.totalStock == null && t.totalInventory != null) out.totalStock = t.totalInventory;
    return out;
  },

  _doSubmit() {
    // 预检弹层期间可能刚起了一次自动保存:三者串行,不并发写同一份草稿
    if (this.data.submitting) return;
    if (this._serverDraftBusy()) { cyToast('正在保存草稿，保存完成后再发布'); return; }
    this._cancelCloudDraftAutosave();
    const apiData = this._buildSubmitPayload();
    if (!apiData) return;
    // 服务端草稿:先把最新内容存回这份草稿并回读确认,再发布它;存失败就不发(不会发出旧版本)
    // L03-010 业主默认 B:首次发布(还没有主题号)也走这条「先存服务端草稿(带建稿意图键)→ 回读 → 发布」,
    // 断网后能按意图键找回,不再卡在没有键可查的 create 结果未知里。已发布主题的修改仍走原接口。
    // 升级前旧版首发 create 丢回包留下的未知记录(无主题号、非服务端草稿)仍交 sendData 按「结果待确认」挡住,不再建第二份。
    const legacyCreateUnknown = !this.data.editingTopicId && this._publishAttempt && this._publishAttempt.kind !== 'SERVER_DRAFT';
    if ((!this.data.editingTopicId && !legacyCreateUnknown) || this.data.editIsDraft) {
      this._publishServerDraft(apiData);
      return;
    }
    this.sendData(apiData);
  },
  // 主题写接口:专业版故事流走 v2,其余走旧接口;有主题号就 update,否则 create
  _topicEndpoint(payload, editingId) {
    // 白名单请求不带章节，协议仍按已回填的章流元数据选择，不能退回会拒收章流的旧入口。
    const metadata = editingId && this.data.editScope === 'WHITELIST'
      ? { chapters: this.data.formData.chapters, productType: this.data.formData.productType,
        publishMode: this.data.aiSimple ? 'ai_simple' : 'pro' } : payload;
    const hasChapterBlocks = (metadata.chapters || []).some(chapter =>
      Array.isArray(chapter.blocks) && chapter.blocks.length > 0);
    const professionalStory = (metadata.publishMode === 'pro'
      && (Number(metadata.productType) === 1 || (metadata.chapters || []).some(chapter => chapter.opening
        || chapter.ending || (Array.isArray(chapter.blocks) && chapter.blocks.length > 0))))
      || (Number(metadata.productType) === 2 && hasChapterBlocks);
    return professionalStory
      ? (editingId ? '/api/topic/v2/update' : '/api/topic/v2/create')
      : (editingId ? '/api/topic/update' : '/api/topic/create');
  },

  // 发布提交状态机(防重/失败回退/销毁守卫走共享 publish-workflow;url/analytics/toast/跳转保持本页)
  getPublishWorkflow() {
    if (!this._publishWorkflow) {
      this._publishWorkflow = createPublishWorkflow({
        networkFailureState: 'unknown',
        request: (payload, cb) => {
          // 编辑既有主题走 update(带 id),新建才走 create。
          // 在 request 里读而不是建 workflow 时读:workflow 是懒建且只建一次,建它那一刻回填可能还没到。
          const editingId = this.data.editingTopicId;
          const endpoint = this._topicEndpoint(payload, editingId);
          const owner = memberId(app);
          const draftMemberId = this.data.draftMemberId;
          const draftUuid = this.data.draftUuid;
          const editLoadToken = this._editLoadToken;
          const baseRevision = this.data.baseRevision;
          const scope = this.data.operationScope;
          const isCurrent = () => !this._unloaded
            && owner === memberId(app)
            && draftMemberId === this.data.draftMemberId
            && editingId === this.data.editingTopicId
            && draftUuid === this.data.draftUuid
            && editLoadToken === this._editLoadToken
            && baseRevision === this.data.baseRevision
            && scope === this.data.operationScope;
          sendUiStateRequest(app, endpoint, {
            data: JSON.stringify(editingId ? Object.assign({}, payload, { id: editingId }) : payload),
            method: "POST",
            header: {
              'Content-Type': 'application/json'
            },
            success: (res) => {
              // L03-187 业主默认 A:回包时草稿版本/身份已变(页面还在)→ 不再丢掉回调让按钮一直转圈,按「结果未知」结算
              if (!isCurrent()) { if (!this._unloaded) cb({ ok: false, networkError: true, stale: true }); return; }
              if (res && res.code == "200") {
                const id = topicIdOf(res.data);
                const sameTopic = id > 0 && (!editingId || id === Number(editingId));
                const confirmed = sameTopic && (typeof res.data !== 'object'
                  || confirmedPublication(res.data, id));
                cb(confirmed ? { ok: true, data: res.data } : { ok: false, networkError: true });
              }
              else if (res && res.data && res.data.code === CLEAR) cb({ ok: false, msg: res.msg, errorCode: CLEAR });
              else if (res && /^4\d\d$/.test(String(res.code))) cb({ ok: false, msg: res.msg, errorCode: res.errorCode || res.data && res.data.errorCode });
              else cb({ ok: false, networkError: true });
            },
            fail: () => { if (!this._unloaded) cb(isCurrent() ? { ok: false, networkError: true } : { ok: false, networkError: true, stale: true }); } // L03-187
          });
        }
      });
    }
    return this._publishWorkflow;
  },

  // 发送数据到API
  sendData(data) {
    let that = this;
    if (this._unloaded) return;
    if (this._draftScopeUnconfirmed) { this._explainBlockedSave(false, 'scope'); return; }
    if (this._draftStorageUnavailable) {
      this._markDraftStorageUnavailable();
      return;
    }
    const owner = memberId(app);
    if (!owner || (this.data.draftMemberId && String(this.data.draftMemberId) !== owner)) { this._explainBlockedSave(false, 'member'); return; }
    const workflow = that.getPublishWorkflow();
    if (workflow.getState() === 'submitting' || workflow.getState() === 'done') return;
    if (this._publishAttempt || workflow.getState() === 'unknown') {
      this._showPublishUnknown();
      return;
    }
    this._publishAttempt = { status: 'UNKNOWN', topicId: String(this.data.editingTopicId || '') };
    if (!this._persistDraftEnvelope()) {
      this._publishAttempt = null;
      if (!this._draftStorageUnavailable) this._explainBlockedSave(false, 'local');
      return;
    }
    const draftRevision = this._draftContentRevision();
    const started = workflow.submit(data, {
      onSuccess: (resData) => {
        const tid = resData && typeof resData === 'object' ? resData.topicId : resData;
        const pendingReview = !!(resData && (resData.commercialAwaitingReview || !resData.published && ['PENDING', 'ESCALATED'].includes(resData.reviewState)));
        const reviewNextStep = resData && resData.commercialNextStep || '主题与引用的玩法将一起审核。';
        const localChanges = draftRevision !== that._draftContentRevision();
        that._publishAttempt = null;
        that._draftAutosaveReady = localChanges;
        if (localChanges && !that._persistDraftEnvelope()) {
          that._showUnstoredPublishedChanges(false);
          return;
        }
        if (!localChanges) that._clearDraftEnvelope();
        // 改已有主题走这条:不进发布成功那套全屏弹层(它的「去招商家 / 预览玩家视角」
        // 对已存在的主题没意义)。这里只报结果、然后回项目主页,没有导航分叉,
        // 正是 result-sheet 的形状。
        if (that.data.editingTopicId) {
          // ⚠️ 文案只说「已发布」:这条链路的 CTA 从头到尾是「检查并发布」,
          // 产品里没有「保存」这个概念(2026-09-05 用户当面纠正),别再写回「已保存」。
          // ⚠️ 不用 master 新引入的 cyToast:用户 2026-09-05/09-06 两次裁决要的是结果面板
          // (徽章 + 动效 + 自愈后跳转),toast 正是被它替代的那一档,不是并列选项。
          // 跳转挂在面板 close 上(落点写进 _resultSheetNext),不再另起 setTimeout ——
          // 面板自愈与硬等两个时长各算各的迟早会漂。
          that._resultSheetNext = '/pages/topic/merchantinfo/merchantinfo?topicId='
            + that.data.editingTopicId + (that._isMerchantScope() ? '&scope=MERCHANT' : '');
          morph.settle(that, 'publishDone', () => that.setData({ resultSheet: Object.assign({}, that.data.resultSheet, { show: true }) }), { with: {
            submitting: false, submitError: '', // qx-u3 morph:结果立即写入(面板先不弹),「发布」收成勾停一拍后再弹面板
            resultSheet: { show: false, kind: 'success', title: pendingReview ? '已提交审核' : '已发布',
              sub: localChanges ? '已发布提交时的版本；后续修改仍在本机，请继续编辑后另行保存。'
                : pendingReview ? reviewNextStep : '这份主题的改动已经发布。',
              meta: localChanges ? '草稿仍在本机' : '', why: '', duration: RESULT_SHEET_MS }
          } });
          return;
        }
        analytics.track('topic_publish_success', {
          bizType: 'topic',
          bizId: tid || null,
          properties: {
            name: data.name
          }
        });
        // qx-u3 morph:submitting 收尾、结果与按钮亮勾在下方 morph.settle 里同一次写入,面板停一拍再弹
        // 发完落到项目主页(主办视图),不是玩家买票页 —— 那页是给买票的人看的,
        // 发布者要的是「谁来接、谁来带团、卖了多少」。招商家和招俱乐部两个入口都在那儿。
        const scopeSuffix = that._isMerchantScope() ? '&scope=MERCHANT' : '';
        const projectListUrl = '/subpackageA/pages/myproject/index'
          + (that._isMerchantScope() ? '?scope=MERCHANT' : '');
        const projectUrl = tid ? ('/pages/topic/merchantinfo/merchantinfo?topicId=' + tid + scopeSuffix)
                               : projectListUrl;
        /* 2026-09-06 用户裁决「统一」:发布成功也不再放按钮,报一下就自己收、直接落到
           项目主页。原来两颗按钮是「去项目主页 / 预览玩家看到的」—— 两个都只是选去哪一页,
           不是「留在原地」那种真分叉。
           「预览玩家看到的」这条出口一度随之断掉:goTopicDetail 只在**承接视图**
           (project-join 的「我承接的」卡)上冒泡,而发完落到的是**主办视图**,那边没有入口。
           已在 project-host 标题下补了「预览玩家看到的」,路径接回来了。补在项目主页
           而不是把按钮加回本弹层 —— 发完就落到那一页,下一眼就能点到。
           ⚠️ 这一条推翻了旧交接稿 §4「S28 保留两颗按钮不自愈」。§4 的理由是「有导航分叉」,
           用户这次的裁决就是不要这个分叉。 */
        const chapterCount = (data.chapters || []).length;
        that._resultSheetNext = projectUrl;
        morph.settle(that, 'publishDone', () => that.setData({ resultSheet: Object.assign({}, that.data.resultSheet, { show: true }) }), { with: {
          submitting: false, submitError: '', resultSheet: {
            show: false, kind: 'success', title: pendingReview ? '已提交审核' : that._publishedCopy().title,
            sub: localChanges ? '已发布提交时的版本；后续修改仍在本机，请继续编辑后另行保存。'
              : pendingReview ? reviewNextStep : tid ? that._publishedCopy().next : '路线已进入你的项目列表。',
            meta: localChanges ? '草稿仍在本机' : chapterCount ? (chapterCount + ' 个章节') : '',
            why: '', duration: RESULT_SHEET_MS,
          }
        } });
      },
      onFail: (res) => {
        // L03-187:回包属于已被替换的草稿/账号/范围 —— 只把按钮与遮罩收回(工作流已记为结果未知),
        // 不动当前草稿、不提示、不跳转;发布意图仍在,下一次点「发布」先走结果未知的核对
        if (res && res.stale) {
          cyLoading.hide();
          that.setData({ submitting: false });
          return;
        }
        if (res && res.networkError) {
          that._showPublishUnknown();
          return;
        }
        if (res && res.errorCode === CLEAR) that._clearRequired(that.data.editingTopicId);
        that._publishAttempt = null;
        const persisted = that._persistDraftEnvelope();
        const message = (res && res.msg) || '发布失败，当前内容已保留，请重试';
        const reason = message + (persisted ? '' : '；本机存储暂时不可用，请检查后重试');
        const issue = publishIssueTarget.fromMessage(message,
          that.data.formData.chapters, that._templateDetailsById);
        if (issue) {
          that.setData({ submitting: false, submitError: reason, submitErrorNeedsEdit: publishIssueTarget.isContentRejection(reason) });
          that._showBackendPublishIssue(issue);
          return;
        }
        that.setData({
          submitting: false,
          submitError: reason, submitErrorNeedsEdit: publishIssueTarget.isContentRejection(reason),
          // 面板只负责「说清楚发生了什么」,它自愈;重试出口是页内那条 cy-inline-error,
          // 它跟着 submitError 一直留在页上 —— 把恢复动作放进会自己消失的面板里是丢出口。
          // meta 带「草稿仍在本机」(稿 D):失败这一刻用户最想知道的是"我白写了吗",
          // 这句直接回答它,而且是真的 —— 本地草稿信封没被清(见 _clearDraftEnvelope
          // 只在成功路径调用)。
          resultSheet: { show: true, kind: 'fail', title: '这次还没有发布出去',
            sub: '修改后重试', meta: '草稿仍在本机',
            why: reason, duration: RESULT_SHEET_MS }
        });
      }
    });
    // submit 在途会返回 false(防重),仅真正发起时点亮 loading
    if (started && workflow.isBusy()) {
      that.setData({ submitting: true, submitError: '' });
    }
  },

  _serverDraftBusy() {
    return !!(this.data.draftSaving || (this._serverDraftSaver && this._serverDraftSaver.isBusy()));
  },

  // 云端草稿:保存(create/update 带 saveDraft=1)→ edit-detail 回读确认 →(发布时)publish-draft
  getServerDraftSaver() {
    const owner = String(this.data.draftMemberId || app.getUserID() || '');
    const scope = this.data.operationScope;
    // L03-008(业主 2026-11-24 默认 A):是否同一人只看账号 + 操作身份,不看登录凭证本身 ——
    // 登录静默续期换了 token 不是换人,旧比较会丢掉回包、遮罩和「正在保存草稿」一直不消失。
    // 换账号 / 换操作身份照旧判为过期(owner / scope 不等),服务端仍按归属校验。
    const current = () => !this._unloaded && !this._hidden && owner === memberId(app)
      && scope === this.data.operationScope;
    const context = JSON.stringify([owner, scope, this._draftIdentity(), this.data.draftUuid,
      this.data.baseRevision, this._editLoadToken]);
    if (this._serverDraftSaver && this._serverDraftContext !== context) {
      this._serverDraftSaver.destroy();
      this._serverDraftSaver = null;
    }
    if (!this._serverDraftSaver) {
      this._serverDraftContext = context;
      let publicationVersions = {};
      const reply = (cb, check) => ({
        success: (res) => {
          if (res && res.code == '200' && (!check || check(res.data))) cb({ ok: true, data: res.data });
          else if (res && res.data && res.data.code === CLEAR) cb({ ok: false, msg: res.msg, errorCode: CLEAR });
          else if (res && /^4\d\d$/.test(String(res.code)) && Number(res.code) !== 408) cb({ ok: false, msg: res.msg, errorCode: res.errorCode || res.data && res.data.errorCode });
          else cb({ ok: false, networkError: true, msg: res && res.msg });
        },
        fail: (res, status) => cb(/^4\d\d$/.test(String(status)) && Number(status) !== 408
          ? { ok: false, msg: res && res.msg, errorCode: res && (res.errorCode || res.data && res.data.errorCode) } : { ok: false, networkError: true })
      });
      this._serverDraftSaver = createServerDraftSaver({ publishCheck: (topicId, cb) => this._topicPublishCheck(topicId, cb), // BL-185
        isCurrent: current,
        pendingPublication: () => this._publishAttempt,
        pendingPublish: () => this._publishAttempt && this._publishAttempt.kind === 'SERVER_DRAFT'
          ? this._publishAttempt.topicId : 0,
        beforePublish: (topicId) => {
          if (!current()) return false;
          this._serverDraftAttempt = null; // 保存内容与版本已经正向回读。
          // U03-01:发布号随发布意图一起先落盘;同一主题上一次结果未知时沿用原号,永不为未知结果另生新号。
          const prior = this._publishAttempt;
          const publishRequestId = prior && prior.kind === 'SERVER_DRAFT' && String(prior.topicId) === String(topicId)
            && publicationRequestId.valid(prior.publishRequestId) ? prior.publishRequestId : publicationRequestId.create();
          this._publishAttempt = Object.assign({ status: 'UNKNOWN', kind: 'SERVER_DRAFT', topicId: String(topicId) },
            publicationVersions, { publishRequestId });
          return this._persistDraftEnvelope();
        },
        save: (payload, cb) => {
          const editingId = this.data.editingTopicId;
          const handlers = reply(cb);
          // 首次建草稿带稳定意图键(按本机草稿,不随内容变):丢回包后的重试由服务端认出已建的那份,不再新建
          const body = editingId ? Object.assign({}, payload, { id: editingId })
            : Object.assign({}, payload, { requestId: payload.requestId || this._draftCreateIntentKey() });
          sendUiStateRequest(app, this._topicEndpoint(payload, editingId), {
            data: JSON.stringify(body),
            method: 'POST',
            header: { 'Content-Type': 'application/json' },
            success: handlers.success,
            fail: handlers.fail
          });
        },
        readback: (topicId, cb) => {
          const handlers = reply((result) => {
            publicationVersions = {};
            if (result.ok) {
              try {
                const topic = result.data.topic;
                if (topic.configVersion != null) publicationVersions.configVersion = attributeBinding.version(topic.configVersion);
                const rules = attributeBinding.parse(result.data.journeyRules || topic.journeyRulesJson);
                if (rules.attributeBinding) {
                  publicationVersions = { configVersion: attributeBinding.version(topic.configVersion),
                    registryVersion: attributeBinding.binding(rules.attributeBinding).registryVersion };
                }
              } catch (invalid) { cb({ ok: false, msg: invalid.message }); return; }
            }
            if (result.ok && this._diceFollow) this._diceFollow(result.data); // 章号换了,核对前跟上
            cb(result);
          }, isEditingTopicPayload);
          app.sendRequest({ url: '/api/topic/author-saved-detail', hideLoading: true,
            method: 'POST',
            data: { id: topicId, scope: this.data.operationScope },
            success: handlers.success,
            fail: handlers.fail
          });
        },
        publish: (topicId, cb) => {
          const handlers = reply(cb);
          // 重放时 publicationVersions 可能已随页面重建清空:原意图里落过盘的版本号与发布号才是原请求。
          const attempt = this._publishAttempt && String(this._publishAttempt.topicId) === String(topicId) ? this._publishAttempt : null;
          sendUiStateRequest(app, '/api/topic/publish-draft', {
            method: 'POST',
            data: Object.assign({ id: topicId, scope: this.data.operationScope }, publicationVersions,
              attempt ? publicationRequestId.wireFields(attempt) : {}),
            success: handlers.success,
            fail: handlers.fail
          });
        }
      });
    }
    return this._serverDraftSaver;
  },

  // 复用广场发布的意图键(utils/publish/publish-intent):按「账号 + 本机草稿」隔离,payload 固定为草稿号,
  // 所以内容改了也沿用同一个键 —— 同一份本机草稿只对应一份服务端草稿;拿到主题号即结算。
  _draftCreateIntentScope() { return 'topic_draft_create:' + (this.data.draftUuid || 'none'); },
  _draftCreateIntentKey() {
    const owner = this.data.draftMemberId || app.getUserID();
    return publishIntent.begin(wx, { scope: this._draftCreateIntentScope(), memberId: owner, payload: [this.data.draftUuid || ''] }).key;
  },

  // 「保存草稿」:存进服务端但不发布、不送审、不占在架额度;存好并回读确认后留在编辑页
  // options.automatic:两秒防抖触发的自动保存 —— 不弹提示、不盖加载层、不弹结果面板,只更新标题旁状态
  saveServerDraft(options) {
    this._flushDraftPersist(true); // L03-003:保存前先把合并中的编辑落盘
    const automatic = !!(options && options.automatic === true); // bindtap 传进来的是事件对象
    if (this.data.submitting || this._serverDraftBusy()) return;
    // 已发布的主题不走草稿(编辑窗口与下架规则不变);回填没到位也不存,免得拿空表单覆盖
    if (this.data.editingTopicId && (!this.data.editLoaded || !this.data.editIsDraft)) {
      if (!automatic) cyToast(this.data.editLoaded ? '已发布的主题不存草稿，改完直接发布' : '主题还在加载，稍等一下'); // L03-068
      return;
    }
    // 原保存的恢复只使用冻结输入；后来未填完的标题/配置不能阻止查询。
    if (this._serverDraftAttempt && !automatic) {
      this._runServerDraft(null, false, false);
      return;
    }
    if (!String(this.data.formData.name || '').trim()) {
      // 名字框就在第一屏:红字落在框下并滚过去,不只弹一句会消失的 toast
      if (!automatic) this.setData({ 'errors.name': '先给主题起个名字，再保存草稿' }, () => this._scrollSheetTo('fieldName'));
      return;
    }
    if (draftCoverMissing(this, automatic) || (automatic && this._cloudAutosaveBlocked())) return;
    this._cancelCloudDraftAutosave();
    if (!automatic) this._cloudAutosavePaused = false; // 用户明确保存 = 重新放行自动保存
    const apiData = this._buildSubmitPayload(automatic ? { draft: true, quiet: true } : { draft: true });
    if (!apiData) return;
    if (automatic && this._cloudSavedKey && JSON.stringify(apiData) === this._cloudSavedKey) {
      this._cloudAutosaveQueued = false;
      this._setSaveState('saved');
      return;
    }
    this._runServerDraft(apiData, false, automatic);
  },

  _publishServerDraft(apiData) {
    this._runServerDraft(apiData, true);
  },

  // L03-062:自动保存不碰页内错误条(手动保存/发布的失败原因要留给作者看);手动清时整组一起清
  _submitErrorAfterRun(automatic) {
    const d = this.data;
    if (automatic) return { submitError: d.submitError, submitErrorRetry: d.submitErrorRetry, submitErrorNeedsEdit: d.submitErrorNeedsEdit };
    this._submitErrorStation = null;
    return { submitError: '', submitErrorRetry: '', submitErrorNeedsEdit: false };
  },

  // L03-068:显式的保存/发布被前置条件拦下时说明原因(自动保存仍静默)
  _explainBlockedSave(automatic, reason) {
    if (automatic || this._unloaded) return;
    cyToast(reason === 'scope' ? '先处理草稿恢复提示，再保存或发布'
      : reason === 'member' ? '登录账号已变化，请重新进入编辑器' : '本机草稿没有存上，请稍后再试');
  },

  _runServerDraft(apiData, publish, automatic) {
    const recheck = this._recheckBeforePublish; // L03-186:由「发布」触发的核对(只此一次)
    this._recheckBeforePublish = false;
    if (this._draftStorageUnavailable) return;
    if (this._draftScopeUnconfirmed) { this._explainBlockedSave(automatic, 'scope'); return; }
    if (this._unloaded || !app.getUserID() || (this.data.draftMemberId
        && String(this.data.draftMemberId) !== String(app.getUserID()))) { this._explainBlockedSave(automatic, 'member'); return; }
    const recoveringSave = !!this._serverDraftAttempt;
    if (recoveringSave) {
      if (!isRecord(this._serverDraftAttempt.payload)) {
        this._onServerDraftFailed({ stage: 'save', unknown: true, msg: '原保存输入无法读取，已保留待确认记录' },
          publish, this.data.draftMemberId || app.getUserID(), automatic);
        return;
      }
      apiData = JSON.parse(JSON.stringify(this._serverDraftAttempt.payload));
      publish = false; // 先确认原保存；后续发布需用已确认版本另行发起。
    } else if (!this._publishAttempt) {
      const frozen = JSON.parse(JSON.stringify(apiData));
      try { if (!this.data.editingTopicId) frozen.requestId = this._draftCreateIntentKey(); }
      catch (error) { this._markDraftStorageUnavailable(); return; }
      this._serverDraftAttempt = { status: 'UNKNOWN', topicId: String(this.data.editingTopicId || ''), payload: frozen };
      if (!this._persistDraftEnvelope()) {
        this._serverDraftAttempt = null;
        if (!this._draftStorageUnavailable) this._explainBlockedSave(automatic, 'local');
        return;
      }
      apiData = frozen;
    }
    const previous = this._draftIdentity();
    const owner = this.data.draftMemberId || app.getUserID();
    const scope = this.data.operationScope;
    const draftUuid = this.data.draftUuid;
    const baseRevision = this.data.baseRevision;
    const editLoadToken = this._editLoadToken;
    const draftRevision = this._draftContentRevision();
    let activeTopicId = String(this.data.editingTopicId || '');
    const current = () => !this._unloaded && String(owner) === memberId(app)
      && String(owner) === String(this.data.draftMemberId || app.getUserID() || '')
      && scope === this.data.operationScope && draftUuid === this.data.draftUuid
      && baseRevision === this.data.baseRevision && editLoadToken === this._editLoadToken
      && activeTopicId === String(this.data.editingTopicId || '');
    const authoredPayload = Object.assign({}, apiData);
    delete authoredPayload.requestId;
    const submittedKey = JSON.stringify(authoredPayload);
    const saver = this.getServerDraftSaver();
    this._cancelCloudDraftAutosave();
    this._cloudAutosaveQueued = false; // 这次请求已带上排队中的修改;之后的编辑会重新排队
    const err = this._submitErrorAfterRun(automatic);
    this.setData({ draftSaving: !publish, submitting: publish,
      submitError: err.submitError, submitErrorRetry: err.submitErrorRetry, submitErrorNeedsEdit: err.submitErrorNeedsEdit,
      themeSaveState: 'saving', themeSaveLabel: SAVE_STATE_LABELS.saving });
    if (!automatic) cyLoading.show(publish ? '正在保存并发布' : '正在保存草稿');
    const handlers = {
      isCurrent: current,
      recoverSave: recoveringSave,
      recoveryTopicId: recoveringSave && this._serverDraftAttempt.topicId,
      // 只用于保存草稿:回读确认时本机内容已和提交的不一样,就不换上回读版本
      hasChanges: publish ? undefined : () => this._cloudDraftKey() !== submittedKey
        || Object.keys(this._routeRuleDrafts || {}).length > 0,
      onSaved: (topicId) => {
        activeTopicId = String(topicId);
        if (this._serverDraftAttempt) this._serverDraftAttempt.topicId = activeTopicId;
        if (String(this.data.editingTopicId) === activeTopicId) return;
        const intent = publishIntent.pending(wx, this._draftCreateIntentScope(), owner);
        if (intent) publishIntent.settle(wx, this._draftCreateIntentScope(), owner, intent.key, 'success');
        // 服务端已经建好这份草稿:之后的保存都 update 同一个主题 —— 回读失败后重试也不会再建一份
        this.setData({ editingTopicId: String(topicId), editIsDraft: true, editLoaded: true });
        this._persistDraftEnvelope();
        this._savePlaySetupAfterCreate();
      },
      onSuccess: (result) => {
        this._serverDraftAttempt = null;
        if (!automatic) cyLoading.hide();
        // 发布,或上次发布结果不确定、这次查到其实已发布:都按已发布收口
        if (publish || result.published) {
          this._onServerDraftPublished(Object.assign({}, result, {
            localChanges: result.localChanges || draftRevision !== this._draftContentRevision()
          }), previous, owner);
          return;
        }
        // 用回读到的版本替换编辑器:章节、站点拿到真实编号,章节规则才能引用它们
        this._adoptServerDraft = { previous, memberId: owner };
        this._draftAutosaveReady = false;
        this.applyEditingTopic(result.detail);
        // 「已存云端」只在语义回读通过、且换上回读版本后才标;记下此刻内容,之后没改就不再重复上传
        this._cloudSavedKey = this._cloudDraftKey();
        const err = this._submitErrorAfterRun(automatic);
        this.setData({ draftSaving: false,
          submitError: err.submitError, submitErrorRetry: err.submitErrorRetry, submitErrorNeedsEdit: err.submitErrorNeedsEdit,
          themeSaveState: 'saved', themeSaveLabel: SAVE_STATE_LABELS.saved });
        if (automatic) return;
        this._resultSheetNext = '';
        this.setData({
          resultSheet: { show: true, kind: 'success', title: recheck ? '已核对上次保存，请再点发布' : '草稿已保存到云端',
            sub: '已存草稿，可在「我的项目」继续编辑', meta: '',
            why: '', duration: RESULT_SHEET_MS }
        });
      },
      onFail: (res) => {
        if (!automatic) cyLoading.hide();
        if (res && (res.localChanges || res.stage === 'publish' && res.detail
            || res.stage === 'save' && !res.unknown && !res.networkError)) {
          this._serverDraftAttempt = null;
          this._persistDraftEnvelope();
        } else if (this._serverDraftAttempt && res && res.stage === 'readback') {
          res = Object.assign({}, res, { unknown: true });
        }
        if (res && res.localChanges) {
          this._onServerDraftSuperseded(res, previous, automatic);
          return;
        }
        this._onServerDraftFailed(Object.assign({}, res, {
          localChanges: draftRevision !== this._draftContentRevision()
        }), publish, owner, automatic);
      }
    };
    apiData = Object.assign({}, apiData);
    if (!saver.isBusy()) this._diceFollow = diceRun.follower(apiData);
    const started = publish ? saver.saveAndPublish(apiData, handlers) : saver.save(apiData, handlers);
    if (!started) {
      if (!automatic) cyLoading.hide();
      this.setData({ draftSaving: false, submitting: false });
      this._setSaveState('local');
    }
  },

  // 保存在途时又改了内容:云端已确认的是上一版。不换回读版本(保住新编辑、弹窗内容与模板绑定),
  // 只接上服务端为这次写入推进的版本号,下一次自动保存才不会被自己的上一版当成 CAS 冲突。
  _onServerDraftSuperseded(res, previous, automatic) {
    const topic = (res.detail && res.detail.topic) || {};
    const err = this._submitErrorAfterRun(automatic);
    this.setData({ draftSaving: false, submitting: false,
      submitError: err.submitError, submitErrorRetry: err.submitErrorRetry, submitErrorNeedsEdit: err.submitErrorNeedsEdit,
      'formData.configVersion': topicRouteGraph.normalizeTopicRoute(topic).configVersion || this.data.formData.configVersion,
      baseRevision: topic.updateTime || topic.createTime || this.data.baseRevision });
    // 新内容已按主题号落本机后,首建时那份按 draftUuid 存的旧恢复稿才可以清
    if (this._persistDraftEnvelope() && previous && previous.draftUuid && this.data.editingTopicId) {
      try { proEditorDraft.removeDraft(wx, previous, { memberId: this.data.draftMemberId || app.getUserID(), operationScope: this.data.operationScope }); } catch (error) {}
    }
    if (!automatic) cyToast('已存上一版，后续修改会自动保存');
    this._cloudAutosaveQueued = true;
    this._setSaveState('local');
    this._queueCloudDraftAutosave();
  },

  _onServerDraftFailed(res, publish, owner, automatic) {
    if (res.errorCode === CLEAR) this._clearRequired(res.topicId || this.data.editingTopicId);
    if (res.errorCode && /^(ATTRIBUTE_|STATE_KEY_)/.test(res.errorCode)) {
      this._attributeRegistryWriteReady = false;
      this.setData({ attributeRegistrySnapshot: null,
        attributeRegistryError: res.msg || '属性定义已变化，请重新读取并确认差异' });
    }
    const creating = !this.data.editingTopicId;
    const reason = res.unknown
      ? (res.stage === 'publish'
        ? (res.msg ? res.msg + '；回读时仍是草稿，改好后重试会先查询真实状态' : '网络中断，暂时确认不了是否已发布；稍后重试会先查询真实状态') // 服务端说了拒绝原因就先给原因,别说成网络中断
        : creating ? (res.msg ? res.msg + '；' : '网络中断，') + '暂时确认不了是否已保存；已保留原请求和内容，请勿另建草稿'
          : (res.msg ? res.msg + '；' : '') + '暂时确认不了原保存结果；重试只核对原主题，当前修改仍在本机')
      : res.networkError ? '网络暂时不可用，当前内容仍在本机，请重试'
        : (res.msg || '保存失败，当前内容已保留，请重试');
    // 存进去了、只是发布这一步没成:先换上回读到的版本(拿到真实编号),本机恢复稿此时才可以清
    if (res.stage === 'publish' && res.detail && res.unknown === false) {
      this._publishAttempt = null;
      if (res.localChanges) {
        // 发布被拒不撤销之前已成功的保存；只接上版本，不能换掉在途新编辑。
        const topic = res.detail.topic || {};
        this.setData({
          'formData.configVersion': topicRouteGraph.normalizeTopicRoute(topic).configVersion || this.data.formData.configVersion,
          baseRevision: topic.updateTime || topic.createTime || this.data.baseRevision
        });
        this._persistDraftEnvelope();
      } else {
        this._adoptServerDraft = { previous: null, memberId: owner };
        this._draftAutosaveReady = false;
        this.applyEditingTopic(res.detail);
      }
    }
    // 发布阶段失败但草稿已确认存入(上面换上了回读版本)才算已存云端;结果不明确时标待确认
    const savedToCloud = res.stage === 'publish' && res.detail && res.unknown === false && !res.localChanges;
    const saveState = savedToCloud ? 'saved'
      : (res.unknown || res.stage === 'readback' && res.networkError) ? 'unknown' : 'failed';
    if (savedToCloud) this._cloudSavedKey = this._cloudDraftKey();
    if (automatic) {
      // 自动保存失败不弹面板、不占用「重试=发布」的页内错误条。确定失败(校验 / CAS / 回读不一致)
      // 暂停自动保存并只提示一次,等用户明确保存;网络失败或结果不明在下次编辑后用同一身份再存。
      this.setData({ draftSaving: false, submitting: false });
      this._setSaveState(saveState);
      if (!res.unknown && !res.networkError) {
        this._cloudAutosavePaused = true;
        cyToast('自动保存未成功：' + reason);
      }
      return;
    }
    const issue = res.stage === 'save' && !res.networkError && publishIssueTarget.fromMessage(reason,
      this.data.formData.chapters, this._templateDetailsById);
    // 服务端点了某一站(「豆浆摊」：…)就给「去修改」直达这一站
    const station = res.stage === 'publish' && !res.unknown ? this._stationFromReason(reason) : null;
    this._submitErrorStation = station;
    // 页内「重试」重做失败的那一步:保存草稿失败就再存草稿,不能变成发布
    this.setData({ draftSaving: false, submitting: false, submitError: reason, submitErrorRetry: publish ? 'publish' : 'draft', submitErrorNeedsEdit: !!station || publishIssueTarget.isContentRejection(reason),
      themeSaveState: saveState, themeSaveLabel: SAVE_STATE_LABELS[saveState] });
    if (issue) {
      this._showBackendPublishIssue(issue);
      return;
    }
    const sheet = res.stage === 'publish'
      ? (res.unknown
        ? { title: '发布结果待确认', sub: '重试沿用原发布请求，不会重复发布', meta: '本机内容已保留' }
        : res.localChanges
          ? { title: '本次发布未成功', sub: '提交后的修改仍在本机，请保存后重试', meta: '草稿仍在本机' }
          : { title: '草稿已保存，但还没有发布', sub: '草稿已保存，可重试', meta: '' })
      : res.stage === 'readback'
        ? { title: '保存结果待确认', sub: '原保存输入和当前修改均已保留，请再次核对', meta: '草稿仍在本机' }
        : res.unknown
          ? { title: '保存结果待确认', sub: '草稿已存本机，可重试', meta: '草稿仍在本机' }
          : publish
            ? { title: '这次还没有发布出去', sub: '草稿已存本机，可重试', meta: '草稿仍在本机' }
            : { title: '草稿还没有保存到云端', sub: '修改后重试', meta: '草稿仍在本机' };
    this.setData({
      resultSheet: Object.assign({ show: true, kind: 'fail', why: reason, duration: RESULT_SHEET_MS }, sheet)
    });
  },

  _onServerDraftPublished(result, previous, owner) {
    this._publishAttempt = null;
    const pub = (result && result.published) || {};
    // 回读的拒审终态不能冒充待审，也不能自动重发发布。
    const rejected = pub.recovered && Number(pub.status) === 2;
    const pendingReview = pub.recovered ? Number(pub.status) === 0
      : !!(pub.commercialAwaitingReview || !pub.published && ['PENDING', 'ESCALATED'].includes(pub.reviewState));
    const reviewNextStep = pub.commercialNextStep || '主题与引用的玩法将一起审核。';
    const rejectionReason = rejected && result.detail && result.detail.topic.reason || '';
    const topicId = result.topicId;
    // 只清已确认的那版；在途新编辑或拒审后待修改的内容继续留在本机。
    const keepDraft = !!(result.localChanges || rejected);
    this._draftAutosaveReady = keepDraft;
    if (keepDraft && !this._persistDraftEnvelope()) {
      this._showUnstoredPublishedChanges(rejected);
      return;
    }
    if (!keepDraft) [previous, { topicId }].forEach((identity) => {
      if (!identity) return;
      this._cancelDraftPersist(); try { proEditorDraft.removeDraft(wx, identity, { memberId: owner, operationScope: this.data.operationScope }); } catch (error) {}
    });
    if (!rejected) analytics.track('topic_publish_success', {
      bizType: 'topic',
      bizId: topicId || null,
      properties: { name: this.data.formData.name }
    });
    this._resultSheetNext = rejected ? '' : '/pages/topic/merchantinfo/merchantinfo?topicId=' + topicId
      + (this._isMerchantScope() ? '&scope=MERCHANT' : '');
    if (!keepDraft) this._cloudSavedKey = '';
    this.setData({
      submitting: false, submitError: '', editIsDraft: false,
      themeSaveState: keepDraft ? 'local' : '', themeSaveLabel: keepDraft ? SAVE_STATE_LABELS.local : '',
      resultSheet: { show: true, kind: rejected ? 'fail' : 'success',
        title: rejected ? '审核未通过' : pendingReview ? '已提交审核' : this._publishedCopy().title,
        sub: rejected ? '内容仍保留，可以修改后重新提交。'
          : result.localChanges ? '上次保存的版本已发布；后续修改仍在本机，请继续编辑后另行保存。'
            : pendingReview ? reviewNextStep : this._publishedCopy().next,
        meta: keepDraft ? '草稿仍在本机' : publicationRequestId.revisionLabel(pub),
        why: rejectionReason, duration: RESULT_SHEET_MS }
    });
  },

  // 发布成功的标题与下一步按模式说:自由探索没有俱乐部带队,商家发布也不去招俱乐部
  _publishedCopy() {
    if (Number(this.data.formData.productType) === 2) return { title: '自由探索已发布', next: '路线已进入你的项目列表。' };
    if (this.data.operationScope === 'MERCHANT') return { title: '城市路线已发布', next: '路线已进入你的项目列表。' };
    return { title: '城市路线已发布', next: '接下来去招商家承接节点、找俱乐部带团。' };
  },

  _showPublishUnknown() {
    const reason = this.data.editingTopicId
      ? '发布结果暂时无法确认，请到项目列表确认原主题。采用已保存版本前不会再次发布，本地草稿已保留。'
      : '发布结果暂时无法确认，请到项目列表确认。为避免重复创建，当前草稿不会再次发布，内容仍在本机。';
    this.setData({ submitting: false, submitError: reason, submitErrorNeedsEdit: publishIssueTarget.isContentRejection(reason),
      resultSheet: { show: true, kind: 'fail', title: '发布结果待确认',
        sub: '请先确认项目列表', meta: '草稿仍在本机', why: reason, duration: RESULT_SHEET_MS } });
  },

  /* 面板收掉才跳走 —— 落点由各成功路径事先写进 _resultSheetNext。
     只有一处跳转、只有一个时长(面板的 duration),不再有「setTimeout 和面板各算各的」。
     失败与 loading 不设落点,收掉就只是关面板。 */
  closeResultSheet() {
    const next = this._resultSheetNext;
    this._resultSheetNext = '';
    this.setData({ 'resultSheet.show': false });
    if (next) wx.redirectTo({ url: next });
  },

  // 稿 S15/S16 的「为什么会这样」:出错时除了那一句结果,还得能展开看到人能照做的下一步。
  editRejectedContent() {
    this.closePublishCheck();
    const station = this._submitErrorStation;
    this._submitErrorStation = null;
    this.setData({ submitError: '', submitErrorNeedsEdit: false });
    if (station) this.showEditNodes({ currentTarget: { dataset: { chapterindex: station.chapterIndex, nodeindex: station.nodeIndex } } });
  },

  /* 服务端发布被拒的原因以「站名」开头时,找到这一站(同名取第一个) */
  _stationFromReason(reason) {
    const hit = /^「([^」]{1,40})」/.exec(String(reason || ''));
    if (!hit) return null;
    const chapters = this.data.formData.chapters || [];
    for (let chapterIndex = 0; chapterIndex < chapters.length; chapterIndex++) {
      const nodeIndex = ((chapters[chapterIndex] && chapters[chapterIndex].nodes) || []).findIndex(node => node && node.name === hit[1]);
      if (nodeIndex >= 0) return { chapterIndex, nodeIndex };
    }
    return null;
  },

  retrySubmitError() {
    if (this.data.submitErrorRetry === 'draft') { this.saveServerDraft(); return; }
    this.submitForm();
  },

  toggleSubmitErrorWhy() { this.setData({ submitErrorWhy: !this.data.submitErrorWhy }); },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    this._hidden = false;
    this._cancelCloudDraftAutosave();
    if (this._readSessionChanged && this.data.editingTopicId) { this._readSessionChanged = false; this.loadEditingTopic(this.data.editingTopicId); return; }
    if (this._creatorOwnerChanged()) return;
    if (this.data.creatorLoginRequired) {
      // L03-029:冷启动等会话时页面被隐藏,waitForInitialSession 不会再补跑;回到前台时会话已就绪就接着加载
      if (this._initialSessionWait && !this._creatorOwner && memberId(app) && !this._loginPending) this._resumeCreatorLoad();
      return;
    }
    if (!this.data.storyCarol && this.data.storyEditor.show && !this.data.storyCover) this._renderStoryScene('main');
    if (!this.data.storyCarol && this.data.storyPreviewPop.show && !this.data.storyPreviewPop.cover) this._renderStoryScene('pv');
    this.syncNodeGameSwitchWithTemplate();
    if (this._editingBoundTemplateId && this.data.popChapterNodes) this._loadNodeTemplateDetail(this.data.nodesForm);
    this._editingBoundTemplateId = 0; // L03-071:回到本页就消费掉,不留给之后无关的 onShow
    // L03-031/061:选图/选点/子页等系统层也会触发 onHide,把进行中的草稿保存标成「待确认」并挡住之后的自动保存;
    // 回来时(没有待结算的发布)自动只读核对一次那次冻结的保存,核对通过后自动保存照常继续
    if (this._serverDraftAttempt && !this._publishAttempt && !this.data.submitting && !this._serverDraftBusy()) {
      this._runServerDraft(null, false, true);
      return;
    }
    this._queueCloudDraftAutosave();
  },

  /**
   * CU-C-164:「配置模板」开关的唯一真源是 nodesForm.templateId(开关态不入库,见 onToggleNodeGame)。
   * 从玩法编辑器点「放弃未保存的玩法」返回时没人回传 ⇒ 回来的那一刻 templateId 还是 0,
   * 而 showTemplate 停在 true:开关绿着、下面只给「选择或创建玩法模板」,是个点了必落空的假已配置。
   * 返回本页时按同一判据重派生一次(只在节点抽屉开着时,别顺手改到没在看的表单项)。
   */
  syncNodeGameSwitchWithTemplate() {
    if (!this.data.popChapterNodes) return;
    const nodesForm = this.data.nodesForm || {};
    const on = !!Number(nodesForm.templateId);
    if (on !== !!nodesForm.showTemplate) this.setData({ 'nodesForm.showTemplate': on });
  },

  /** 视图是 S 形序,存回去要按格位序 —— 存错序等于九格的奖全对错了格子 */
  _bingoCellsByPosition() {
    const cells = advancedGameConfig.BINGO_S_ORDER.map(() => ({ label: '', couponId: 0, feedbackText: '' }));
    (this.data.bingoRows || []).forEach((row) => {
      cells[row.pos] = { label: row.label, couponId: row.couponId, feedbackText: row.feedbackText };
    });
    return cells;
  },
  _setBingoRow(index, patch) {
    const rows = this.data.bingoRows.map((row, i) => (i === index ? Object.assign({}, row, patch) : row));
    this.setData({ bingoRows: rows, bingoError: '' });
  },
  onBingoLabelInput(e) {
    this._setBingoRow(Number(e.currentTarget.dataset.index), { label: e.detail.value });
  },
  onBingoCouponChange(e) {
    const detail = e.detail || {};
    this._setBingoRow(Number(e.currentTarget.dataset.index), {
      couponId: Number(detail.couponId || 0), couponName: detail.couponName || ''
    });
  },
  onBingoFeedbackInput(e) {
    this._setBingoRow(Number(e.currentTarget.dataset.index), { feedbackText: e.detail.value });
  },



  retrySupportMatrix() { return this._loadSupportMatrix(true); },
  _loadSupportMatrix(retry = false) {
    if (this.data.supportMatrixLoading || (this._supportMatrixRequested && !retry)) return;
    this._supportMatrixRequested = true;
    this.setData({ supportMatrixLoading: true, supportMatrixLoadError: '' });
    const owner = memberId(app);
    return supportMatrix.load(app, retry).then(matrix => {
      if (this._unloaded || owner !== memberId(app)) return; // L03-184
      this.setData({ supportMatrix: matrix, supportMatrixLoading: false,
        supportMatrixLoadError: matrix ? '' : '玩法支持信息未加载，请重试' });
      this._refreshSupportMatrix(); this._syncRuntimeStats();
    }).catch(() => {
      if (this._unloaded) return;
      this._supportMatrixRequested = false; // 下次可重试
      this.setData({ supportMatrixLoading: false, supportMatrixLoadError: '玩法支持信息未加载，请重试' });
    });
  },
  _nodeSupportContext() { return supportMatrix.context(this.data.formData.themeRuntimeConfig, this.data.nodesForm); },
  _templateSupportReason(template) {
    if (!template || !Object.prototype.hasOwnProperty.call(template, 'advancedConfigJson')) return '';
    return supportMatrix.validate(this.data.supportMatrix, template, this._nodeSupportContext());
  },
  _refreshSupportMatrix() {
    const matrix = this.data.supportMatrix, ctx = this._nodeSupportContext();
    // L03-188:矩阵、两张列表、节点上下文、当前模板都没变就不重算(每次开选择器都会走到这里)
    const memo = [matrix, this.data.publicTempList, this.data.tempList, JSON.stringify(ctx), (this.data.nodesForm || {}).templateInfo];
    if (this._supportMemo && memo.every((part, i) => part === this._supportMemo[i])) return;
    this._supportMemo = memo;
    const reasons = list => {
      const out = {};
      (list || []).forEach(item => {
        if (!Object.prototype.hasOwnProperty.call(item, 'advancedConfigJson')) return;
        out[item.id] = supportMatrix.validate(matrix, item, ctx);
      });
      return out;
    };
    this.setData({ publicSupportReasons: reasons(this.data.publicTempList), mineSupportReasons: reasons(this.data.tempList), nodeSupportReason: this._templateSupportReason(this.data.nodesForm.templateInfo) });
  },
  _supportPublishIssues() {
    const out = [];
    (this.data.formData.chapters || []).forEach(ch => (ch.nodes || []).forEach(node => {
      const template = (this._templateDetailsById || {})[node.templateId] || node.templateInfo;
      if (!template || !Object.prototype.hasOwnProperty.call(template, 'advancedConfigJson')) return;
      const reason = supportMatrix.validate(this.data.supportMatrix, template,
        supportMatrix.context(this.data.formData.themeRuntimeConfig, node));
      if (reason) out.push({ label: '节点 ' + (node.id || node._localId) + '（' + (node.name || '') + '）：' + reason,
        field: 'templateTool:' + templateBinding.nodeKey(node) + ':', tab: '0' });
    }));
    return out;
  },
  // 选择模板事件
  // L03-188:点选与「完成」共用同一道闸:我的模板须已发布且审核通过,再看玩法支持矩阵
  _templateStatusIssue(item, source) {
    if (source !== 'public' && Number(item.draftStatus) === 0 && Number(item.status) === 0) return '';
    if (source !== 'public' && Number(item.draftStatus) === 1 && Number(item.status) === 0) return '审核通过后才能选用';
    if (source !== 'public' && (item.draftStatus != null && Number(item.draftStatus) !== 1
        || item.status != null && Number(item.status) !== 1)) return '请先选择一个模板';
    return '';
  },
  selectTemp: function (e) {
    // L03-065:行上只带 id 与来源,按 id 回查列表(不再把整行连同 advancedConfigJson 序列化进 dataset)
    const ds = e.currentTarget.dataset;
    const list = ds.source === 'public' ? this.data.publicTempList : this.data.tempList;
    const item = ds.item || (list || []).find((row) => row && String(row.id) === String(ds.id));
    if (!isRecord(item) || !item.id) return;
    const issue = this._templateStatusIssue(item, e.currentTarget.dataset.source);
    if (issue) { cyToast(issue); return; }
    this._nodeTemplateLoadToken = (this._nodeTemplateLoadToken || 0) + 1;
    const reason = this._templateSupportReason(item);
    if (reason) { cyToast(reason); return; }
    const tempId = item.id;
    const source = e.currentTarget.dataset.source === 'public' ? 'public' : 'mine';

    if (this.data.selectedTempId === tempId && this.data.selectedTempSource === source) {
      this.setData({
        selectedTempId: null,
        selectedTempSource: '',
        selectedTempInfo: null
      });
    } else {
      this.setData({
        selectedTempId: tempId,
        selectedTempSource: source,
        selectedTempInfo: item
      });
    }
  },

  // 完成按钮事件
  confirmTemp: function () {
    if (!this.data.selectedTempInfo) {
      cyToast('请先选择一个模板');
      return;
    }
    const selectedTemplate = this.data.selectedTempInfo;
    const issue = this._templateStatusIssue(selectedTemplate, this.data.selectedTempSource) || this._templateSupportReason(selectedTemplate);
    if (issue) { cyToast(issue); return; }
    if (this._insertAlbumTemplate(selectedTemplate)) return;
    if (this.data.selectedTempSource === 'public') {
      this._adoptPublicTemplate(selectedTemplate);
      return;
    }
    this._bindNodeTemplate(selectedTemplate);
  },
  /**
   * 公共库 id ≠ 会员模板 id(复核 A11):直接写进节点,后端归属校验会拒,或两库 id 碰巧重号时绑到别人的模板。
   * 先走既有 /api/template/adopt-draft 采用成「我的草稿」,拿到会员模板 id 再绑。
   * 结果不确定(超时/断网)时不自动重发,避免重复建草稿;请作者去「我的玩法」查回。
   */
  // 复用原节点对象/身份与选择代次；编辑器导航可正常返回，换节点/主题/账号不能接旧结果。
  _nodeTemplateTargetCurrent() {
    const node = this.data.nodesForm, key = templateBinding.nodeKey(node);
    const owner = memberId(app), scope = this.data.operationScope, topicId = this.data.editingTopicId;
    const token = this._nodeTemplateLoadToken;
    const draftUuid = this.data.draftUuid, editToken = this._editLoadToken;
    // L03-072(与 L03-008 同一规则,业主 2026-11-24 默认 A):同一人只看账号 + 操作身份。
    // 静默续期、以及为打开选图/浮层而 onHide(页面藏起、登录代次加一),都不是换人,不能丢掉刚选的模板。
    // 页面已卸载、换账号、换操作身份、换节点/主题/草稿仍丢弃。
    return () => !this._unloaded
      && owner === memberId(app) && scope === this.data.operationScope
      && draftUuid === this.data.draftUuid && editToken === this._editLoadToken
      && topicId === this.data.editingTopicId && token === this._nodeTemplateLoadToken
      && node === this.data.nodesForm && key === templateBinding.nodeKey(this.data.nodesForm);
  },
  _adoptPublicTemplate(libraryTemplate) {
    if (this._adoptingPublicTemplate) return;
    const owner = memberId(app);
    const scope = this.data.operationScope || '';
    const sourceId = templateAdoption.id(libraryTemplate.id);
    const error = message => { this.setData({ templateAdoptionError: message }); cyToast(message); };
    if (!owner || !sourceId) { error('模板编号无法精确处理，尚未发起采用'); return; }
    const context = () => JSON.stringify([memberId(app), this.data.operationScope || '',
      this.data.draftUuid, this.data.editingTopicId, this._editLoadToken,
      this.data.nodesForm, this.data.selectedTempSource, this.data.selectedTempId]);
    const originalContext = context(), targetCurrent = this._nodeTemplateTargetCurrent();
    const current = () => targetCurrent() && context() === originalContext;
    let record;
    try { record = templateAdoption.read(wx, owner, scope, sourceId); }
    catch (invalid) { error(invalid.message); return; }
    if (record) {
      if (record.requestId) { this._recoverTemplateAdoption(record, current); return; }
      if (record.draftId) { this._readAdoptedTemplate(record, current); return; }
      error('旧采用结果待确认，原请求没有可查询的编号；请查看我的玩法，勿重复创建'); return;
    }
    this._adoptingPublicTemplate = true;
    app.sendRequest({ url: '/api/template/adoption-source', method: 'GET',
      data: { originalTemplateId: sourceId, scope },
      success: res => {
        this._adoptingPublicTemplate = false;
        if (!current()) { this._templateResultDropped(); return; }
        const source = res && res.code == 200 && res.data;
        if (!source || source.originalTemplateId !== sourceId || !/^[a-f0-9]{64}$/.test(source.sourceVersion || '')) {
          error('来源版本未确认，尚未发起采用'); return;
        }
        const requestId = publicationRequestId.create(); // L03-189:与发布号同一生成器(后端只认 [A-Za-z0-9_-]{16,96})
        record = { schemaVersion: 1, status: 'UNKNOWN', owner, scope, requestId,
          target: { draftUuid: this.data.draftUuid, topicId: this.data.editingTopicId,
            node: JSON.parse(JSON.stringify(this.data.nodesForm || {})) },
          sourceVersion: source.sourceVersion,
          payload: { originalTemplateId: sourceId, requestId, sourceVersion: source.sourceVersion, scope } };
        try { templateAdoption.write(wx, record); }
        catch (_) { error('本地恢复记录保存失败，尚未发起采用'); return; }
        this._submitTemplateAdoption(record, current);
      },
      fail: () => { this._adoptingPublicTemplate = false; if (current()) error('来源版本读取失败，尚未发起采用'); else this._templateResultDropped(); }
    });
  },
  _submitTemplateAdoption(record, current) {
    if (this._adoptingPublicTemplate || !current()) return;
    this._adoptingPublicTemplate = true;
    this.setData({ templateAdoptionError: '' });
    app.sendRequest({ url: '/api/template/adopt-draft', method: 'POST',
      header: { 'Content-Type': 'application/json' }, data: JSON.stringify(record.payload),
      success: res => {
        this._adoptingPublicTemplate = false;
        if (current()) this._acceptTemplateAdoptionReceipt(record, res, current);
        else this._templateResultDropped();
      },
      fail: () => {
        this._adoptingPublicTemplate = false;
        if (current()) this.setData({ templateAdoptionError: '采用结果待确认；再次选择此玩法将查询原请求，不会另建请求' });
        else this._templateResultDropped();
      }
    });
  },
  _recoverTemplateAdoption(record, current) {
    if (this._adoptingPublicTemplate || !current()) return;
    this._adoptingPublicTemplate = true;
    app.sendRequest({ url: '/api/template/adoption-receipt', method: 'GET',
      data: { requestId: record.requestId, scope: record.scope },
      success: res => {
        this._adoptingPublicTemplate = false;
        if (!current()) { this._templateResultDropped(); return; }
        const facts = res && res.code == 200 && res.data;
        if (facts && facts.requestId === record.requestId && ['UNKNOWN', 'PENDING'].includes(facts.status)) {
          // Explicit retry resumes the SAME durable command. A negative query never creates a new intent.
          this._submitTemplateAdoption(record, current); return;
        }
        this._acceptTemplateAdoptionReceipt(record, res, current);
      },
      fail: () => { this._adoptingPublicTemplate = false;
        if (current()) this.setData({ templateAdoptionError: '原请求查询失败，恢复记录保留' }); else this._templateResultDropped(); }
    });
  },
  _acceptTemplateAdoptionReceipt(record, res, current) {
    const facts = res && res.code == 200 && res.data;
    if (!facts || facts.requestId !== record.requestId || facts.sourceVersion !== record.sourceVersion
        || facts.originalTemplateId !== String(record.payload.originalTemplateId)) {
      this.setData({ templateAdoptionError: '原请求结果未确认，原稿及恢复记录保留' }); return;
    }
    if (facts.status === 'REJECTED') {
      try { templateAdoption.clear(wx, record); } catch (_) { /* Re-read the same rejection. */ }
      this.setData({ templateAdoptionError: '原采用已拒绝：' + (facts.reason === 'SOURCE_VERSION_CONFLICT' ? '来源已改变或下架' : '来源内容、玩法能力或资产资格未通过校验') + '。再次选择会重新确认来源版本' }); return;
    }
    const draftId = templateAdoption.id(facts.draftId);
    if (facts.status !== 'COMPLETED' || !draftId) {
      this.setData({ templateAdoptionError: '采用尚未确认完成，恢复记录保留' }); return;
    }
    record.draftId = draftId;
    try { templateAdoption.write(wx, record); }
    catch (_) { this.setData({ templateAdoptionError: '结果未能保存，请保留页面后按原请求重查' }); return; }
    this._readAdoptedTemplate(record, current);
  },
  _readAdoptedTemplate(record, current) {
    if (this._adoptingPublicTemplate) return;
    this._adoptingPublicTemplate = true;
    const failed = message => this.setData({ templateAdoptionError: message });
    const handlers = { hideLoading: true,
      success: detail => {
        this._adoptingPublicTemplate = false;
        if (!current()) { this._templateResultDropped(); return; }
        if (!detail || detail.code != '200' || !isRecord(detail.data)
            || templateAdoption.id(detail.data.id) !== record.draftId
            || !Object.prototype.hasOwnProperty.call(detail.data, 'advancedConfigJson')) {
          failed('草稿详情未确认，原稿未改变；再次选择此公共玩法只回读原草稿'); return;
        }
        const reason = this._templateSupportReason(detail.data);
        if (reason) { failed('已存为草稿；' + reason); return; }
        if (this._bindNodeTemplate(detail.data) === 'bound') {
          try { templateAdoption.clear(wx, record); } catch (_) { /* Retrying reads the same known draft. */ }
          this.setData({ templateAdoptionError: '' });
          cyToast('已存为我的玩法草稿并绑定');
        }
      },
      fail: () => {
        this._adoptingPublicTemplate = false;
        if (current()) failed('草稿详情读取失败，原稿未改变；再次选择此公共玩法只回读原草稿');
        else this._templateResultDropped();
      }
    };
    if (record.requestId) app.sendRequest({ ...handlers, url: '/api/template/adoption-detail', method: 'GET',
      data: { requestId: record.requestId, scope: record.scope } });
    else app.sendRequest({ ...handlers, url: '/api/template/author-myinfo', method: 'POST',
      data: { id: record.draftId, scope: record.scope } });
  },
  // L03-072:模板结果因换节点 / 换账号 / 换操作身份被丢弃时,页面还在前台就提示重新选择,不再点了没反应
  _templateResultDropped() {
    if (!this._unloaded && !this._hidden) cyToast('请重新选择');
  },
  inspectAdoptedTemplates() {
    this.setData({ nodeSheetView: 'games' });
  },
  _pickingStoryGame() {
    return !this.data.storyCarol && this.data.storyEditor.show && this.data.popChapterNodes
      && this.data.nodeSheetView === 'games' && this._pendingInsertAt != null
      && this.data.popChapterNodesAction === 0 && this.data.nodesForm._storyGame;
  },
  // L03-183:返回 'bound' | 'pending'(详情还在读,读回后再绑,绑上时调 onBound)| 'rejected'
  _bindNodeTemplate(selectedTemplate, onBound) {
    if (!Object.prototype.hasOwnProperty.call(selectedTemplate, 'advancedConfigJson')) {
      if (this._loadingSelectedTemplate === templateAdoption.id(selectedTemplate.id)
          && this._loadingSelectedTemplateCurrent && this._loadingSelectedTemplateCurrent()) return 'pending';
      this._loadingSelectedTemplate = templateAdoption.id(selectedTemplate.id);
      const token = (this._nodeTemplateLoadToken || 0) + 1;
      this._nodeTemplateLoadToken = token;
      const current = this._nodeTemplateTargetCurrent(); // L03-072:续期或藏页开浮层都不算换人
      this._loadingSelectedTemplateCurrent = current;
      const that = this;
      app.sendRequest({ url: '/api/template/author-myinfo', method: 'POST', hideLoading: true, silentError: true,
        data: { id: selectedTemplate.id, scope: this.data.operationScope },
        success(res) {
          if (token === that._nodeTemplateLoadToken) that._loadingSelectedTemplate = 0;
          if (!current()) { that._templateResultDropped(); return; }
          if (res && res.code == '200' && isRecord(res.data) && templateAdoption.id(res.data.id) === templateAdoption.id(selectedTemplate.id)
              && Object.prototype.hasOwnProperty.call(res.data, 'advancedConfigJson'))
            { if (that._bindNodeTemplate(res.data) === 'bound' && onBound) onBound(); }
          else cyToast('玩法详情未加载，请重新选择');
        },
        fail() { if (token === that._nodeTemplateLoadToken) that._loadingSelectedTemplate = 0;
          if (current()) cyToast('玩法详情未加载，请重新选择'); else that._templateResultDropped(); },
      });
      return 'pending';
    }
    const reason = this._templateSupportReason(selectedTemplate);
    if (reason) { cyToast(reason); return 'rejected'; }
    let slots;
    try { slots = templateBinding.slotsOf(selectedTemplate); }
    catch (error) { cyToast('玩法资源声明无法读取'); return 'rejected'; }
    const saved = (templateBinding.parse(this.data.formData.themeRuntimeConfig).templateBindings || {})[
      templateBinding.nodeKey(this.data.nodesForm)];
    const previous = this._nodeBindingDraft || saved;
    const previousSlots = (this._nodeBindingSlots || []).length ? this._nodeBindingSlots
      : previous ? Object.keys(previous.values || {}).map(key => ({ key, kind: 'VALUE' }))
        .concat(Object.keys(previous.items || {}).map(key => ({ key, kind: 'ITEM' }))) : [];
    const binding = slots.length ? templateBinding.reconcile(slots, selectedTemplate.id, previous, previousSlots,
      this.data.formData.journeyRules, this.data.formData.themeRuntimeConfig, selectedTemplate) : null;
    const insert = this._pickingStoryGame();
    // 扫码和 GPS 必须到站，留在节点表单选地点，完成时仍走正式节点校验。
    const place = insert && Number(this.data.formData.productType) === 1 && !this._storyChapter().opening
      && [4, 5].includes(Number(selectedTemplate.validationMethod));
    const currentNode = Object.assign({}, this.data.nodesForm, { templateId: selectedTemplate.id });
    this._nodeBindingSlots = slots;
    this._nodeBindingDraft = binding;
    this.setData({
      nodeSheetView: 'detail', nodeSupportReason: '',
      ...(place ? { 'nodesForm._storyGame': false } : {}),
      'nodesForm.templateId': selectedTemplate.id,
      'nodesForm.templateInfo': selectedTemplate,
      'nodesForm.showTemplate': true,
      nodeBindingRows: slots.length ? templateBinding.rows(slots, binding,
        this.data.formData.journeyRules, this.data.formData.themeRuntimeConfig, selectedTemplate) : [],
      nodeBindingError: '', nodeBindingErrorKey: '',
      nodeSharedSites: templateBinding.sharedSites(this.data.formData.chapters, selectedTemplate.id, currentNode),
      nodeCopyUncertain: false, nodeCopyError: '',
      // 还没起名就用玩法名(2026-09-23 走查:选回草稿后名字为空,点「确定」被拦);作者起过的不覆盖
      'nodesForm.name': String(this.data.nodesForm.name || '').trim() || selectedTemplate.title || '',
    });
    this._openNodePlanEndings(selectedTemplate, previous);
    // 作者已确定模板；需要绑定资源或结局时，仍由原表单收齐再确认。
    if (insert && !place && !slots.length && !this.data.nodePlanEndingRows.length) this.confirmNode();
    return 'bound';
  },
  _openNodeBinding(node) {
    this.setData({ nodeSupportReason: supportMatrix.validate(this.data.supportMatrix, node.templateInfo || {},
      supportMatrix.context(this.data.formData.themeRuntimeConfig, node)) });
    let slots = [];
    try { slots = templateBinding.slotsOf(node.templateInfo); } catch (_) { /* 服务端详情稍后回读 */ }
    const runtime = templateBinding.parse(this.data.formData.themeRuntimeConfig);
    const old = (runtime.templateBindings || {})[templateBinding.nodeKey(node)];
    const binding = slots.length ? templateBinding.reconcile(slots, node.templateId, old, slots,
      this.data.formData.journeyRules, this.data.formData.themeRuntimeConfig, node.templateInfo) : null;
    this._nodeBindingSlots = slots;
    this._nodeBindingDraft = binding;
    this.setData({ nodeSharedSites: templateBinding.sharedSites(this.data.formData.chapters, node.templateId, node),
      nodeBindingRows: slots.length ? templateBinding.rows(slots, binding,
        this.data.formData.journeyRules, this.data.formData.themeRuntimeConfig, node.templateInfo) : [],
      nodeBindingError: '', nodeBindingErrorKey: '' });
    this._openNodePlanEndings(node.templateInfo || {}, old);
  },
  onEditBoundTemplate(focus) {
    const id = templateAdoption.id(this.data.nodesForm.templateId);
    if (!id || this._navigating) return; // L03-071:连点不叠两层玩法编辑页
    this._editingBoundTemplateId = id;
    this._navigating = true;
    const focusQuery = focus && focus.tool ? '&focusTool=' + encodeURIComponent(focus.tool)
      + '&focusPlan=' + encodeURIComponent(focus.planKey || '')
      + '&focusMessage=' + encodeURIComponent(focus.message || '') : '';
    wx.navigateTo({ url: '/pages/publish/temp/index?from=fabu&id=' + id
      + (this.data.operationScope === 'MERCHANT' ? '&scope=MERCHANT&templateScope=my' : '&scope=my')
      + '&runtimeEndings=' + encodeURIComponent(JSON.stringify((this._runtimeConfig().endings || []).map(row => ({ id: row.id, title: row.title })))) + checkContext.query(this.data.formData.journeyRules)
      + (this.data.supportMatrix ? '&supportContext=' + encodeURIComponent(JSON.stringify(this._nodeSupportContext())) : '') + focusQuery
      + storyCast.castQuery(this.data.formData.castConfig),
      events: {
        templateCreated: tpl => {
          if (!this._unloaded && tpl && templateAdoption.id(tpl.id) === id) this._tempListStale = true;
        },
      },
      complete: () => { this._navigating = false; } });
  },
  onCopyBoundTemplate() {
    const node = this.data.nodesForm;
    const sourceId = templateAdoption.id(node && node.templateId);
    if (this._copyingBoundTemplate || this.data.nodeCopyUncertain || !sourceId
      || (this.data.nodeSharedSites || []).length < 2) return;
    this._copyingBoundTemplate = true;
    this.setData({ nodeCopyBusy: true, nodeCopyError: '' });
    const nodeKey = templateBinding.nodeKey(node);
    const that = this;
    app.sendRequest({ url: '/api/template/author-myinfo', method: 'POST', hideLoading: true, silentError: true,
      data: { id: sourceId, scope: this.data.operationScope },
      success(detail) {
        const source = detail && detail.code == '200' && isRecord(detail.data)
          && templateAdoption.id(detail.data.id) === sourceId && typeof detail.data.title === 'string'
          && Object.prototype.hasOwnProperty.call(detail.data, 'advancedConfigJson') ? detail.data : null;
        if (!source) {
          that._copyingBoundTemplate = false;
          that.setData({ nodeCopyBusy: false, nodeCopyError: '玩法详情未加载，请重试' });
          return;
        }
        if (that.data.nodesForm !== node || templateAdoption.id(that.data.nodesForm.templateId) !== sourceId) {
          that._copyingBoundTemplate = false;
          that.setData({ nodeCopyBusy: false });
          return;
        }
        const reason = that._templateSupportReason(source);
        if (reason) {
          that._copyingBoundTemplate = false;
          that.setData({ nodeCopyBusy: false, nodeCopyError: reason });
          return;
        }
        const payload = require('../utils/publish/template-author-fields.js').copyPayload(source, that.data.operationScope);
        app.sendRequest({ url: '/api/template/draft', method: 'POST', hideLoading: true, silentError: true,
          header: { 'Content-Type': 'application/json' }, data: JSON.stringify(payload),
          success(saved) {
            that._copyingBoundTemplate = false;
            const newId = saved && saved.code == '200' ? Number(saved.data) : 0;
            if (!Number.isSafeInteger(newId) || newId <= 0) {
              that.setData({ nodeCopyBusy: false,
                nodeCopyError: saved && saved.code == '200' ? '保存结果未确认，请到我的玩法确认' : app.getRequestErrorMessage(saved, '另存副本失败'),
                nodeCopyUncertain: !!(saved && saved.code == '200') });
              return;
            }
            if (that.data.nodesForm !== node || templateAdoption.id(that.data.nodesForm.templateId) !== sourceId
              || templateBinding.nodeKey(that.data.nodesForm) !== nodeKey) {
              that.setData({ nodeCopyBusy: false, nodeCopyUncertain: true,
                nodeCopyError: '副本已保存，请到我的玩法确认后重新绑定' });
              return;
            }
            const copy = Object.assign({}, source, { id: newId, status: 0 });
            that._templateDetailsById = Object.assign({}, that._templateDetailsById, { [newId]: copy });
            if (that._bindNodeTemplate(copy) === 'rejected') {
              that.setData({ nodeCopyBusy: false, nodeCopyUncertain: true, nodeCopyError: '副本已保存，请到我的玩法确认；' + that._templateSupportReason(copy) });
            } else that.setData({ nodeCopyBusy: false });
          },
          fail() {
            that._copyingBoundTemplate = false;
            that.setData({ nodeCopyBusy: false, nodeCopyUncertain: true,
              nodeCopyError: '保存结果未确认，请先到我的玩法确认，避免重复创建' });
          }
        });
      },
      fail() {
        that._copyingBoundTemplate = false;
        that.setData({ nodeCopyBusy: false, nodeCopyError: '玩法详情未加载，请重试' });
      }
    });
  },
  onNodeBindingPick(e) {
    const slot = (this._nodeBindingSlots || [])[Number(e.currentTarget.dataset.index)];
    const option = slot && templateBinding.optionsFor(slot.kind, this.data.formData.journeyRules,
      this.data.formData.themeRuntimeConfig, this.data.nodesForm.templateInfo, slot.key)[Number(e.detail.value)];
    if (!option) return;
    try {
      const binding = templateBinding.bind(this._nodeBindingDraft, this._nodeBindingSlots, slot.key,
        option.value, this.data.formData.journeyRules, this.data.formData.themeRuntimeConfig,
        this.data.nodesForm.templateInfo);
      this._nodeBindingDraft = binding;
      this.setData({ nodeBindingRows: templateBinding.rows(this._nodeBindingSlots,
        binding, this.data.formData.journeyRules, this.data.formData.themeRuntimeConfig,
        this.data.nodesForm.templateInfo), nodeBindingError: '', nodeBindingErrorKey: '' });
    } catch (error) { this.setData({ nodeBindingError: error.message, nodeBindingErrorKey: slot.key }); }
  },
  _commitNodeTemplateBinding(node) {
    const runtime = this._runtimeConfig();
    const key = templateBinding.nodeKey(node);
    if (!key) return;
    const hasPlanEndings = Object.keys(this._nodeBindingDraft?.planEndings || {}).length > 0;
    if (!this._nodeBindingSlots.length && !hasPlanEndings && !(runtime.templateBindings && runtime.templateBindings[key])) return;
    const bindings = Object.assign({}, runtime.templateBindings || {});
    if ((this._nodeBindingSlots.length || hasPlanEndings) && this._nodeBindingDraft && templateAdoption.id(node.templateId))
      bindings[key] = this._nodeBindingDraft;
    else delete bindings[key];
    if (Object.keys(bindings).length) runtime.templateBindings = bindings;
    else delete runtime.templateBindings;
    this.setData({ 'formData.themeRuntimeConfig': JSON.stringify(runtime) });
  },
  /* 删除站点时把它从章节规则(互斥组 / 额外站点)里明确移出:不留悬空编号让保存被拒,也不改指别的站点。
     返回被改动章节的原值供撤销恢复;同时给出一句「从哪些规则里移除了」的说明。 */
  _removeNodeRuleRefs(node) {
    const key = templateBinding.nodeKey(node);
    if (!key || !this.data.formData.themeRuntimeConfig) return null;
    const runtime = templateBinding.parse(this.data.formData.themeRuntimeConfig);
    const same = ref => String(ref) === key || (Number(ref) > 0 && String(Number(ref)) === key);
    const before = [], notes = [];
    (runtime.chapters || []).forEach(ch => {
      const groups = ch.exclusiveGroups || [], extras = ch.extraNodes || [];
      const inGroup = groups.some(group => group.some(same)), inExtra = extras.some(item => same(item.nodeId));
      if (!inGroup && !inExtra) return;
      before.push({ index: ch.index, exclusiveGroups: ch.exclusiveGroups, extraNodes: ch.extraNodes });
      if (inGroup) {
        ch.exclusiveGroups = groups.map(group => group.filter(ref => !same(ref))).filter(group => group.length >= 2);
        if (!ch.exclusiveGroups.length) delete ch.exclusiveGroups;
        notes.push('第' + (ch.index + 1) + '章互斥选项');
      }
      if (inExtra) {
        ch.extraNodes = extras.filter(item => !same(item.nodeId));
        if (!ch.extraNodes.length) delete ch.extraNodes;
        notes.push('第' + (ch.index + 1) + '章额外节点');
      }
    });
    // 运行结构里属于这一站的东西一并移出:任务(含幕的任务列表与前置引用)、玩法工具为它生成的设施与方案、
    // 以这一站为操作点的设施。否则保存时服务端会因引用已删站点拒收;撤销时整段运行结构原样放回。
    const game = runtime.gameplayRuntime;
    let gameBefore = null;
    if (game) {
      const nodeId = Number(node && node.id);
      const facilityHit = f => f.facilityKey === 'tpl_node_' + nodeId || same(f.operationNodeId);
      const toolRow = ((game.templateTools || {}).nodes || []).find(row => same(row.nodeId));
      if ((game.quests || []).some(q => same(q.nodeId)) || (game.facilities || []).some(facilityHit) || toolRow) {
        gameBefore = JSON.parse(JSON.stringify(game));
        const gone = new Set((game.quests || []).filter(q => same(q.nodeId)).map(q => q.questKey));
        const goneFacilities = new Set((game.facilities || []).filter(facilityHit).map(f => f.facilityKey));
        game.quests = (game.quests || []).filter(q => !gone.has(q.questKey)).map(q => {
          const next = q.prerequisites ? Object.assign({}, q, { prerequisites: q.prerequisites.filter(k => !gone.has(k)) }) : Object.assign({}, q);
          if (goneFacilities.has(next.facilityKey)) delete next.facilityKey;
          return next;
        });
        game.acts = (game.acts || []).map(act => Object.assign({}, act, { questKeys: (act.questKeys || []).filter(k => !gone.has(k)) }));
        if (game.facilities) game.facilities = game.facilities.filter(f => !goneFacilities.has(f.facilityKey));
        if (toolRow) {
          const plans = new Set(toolRow.planKeys || []);
          if (game.plans) game.plans = game.plans.filter(row => !plans.has(row.endingKey));
          game.templateTools.nodes = game.templateTools.nodes.filter(row => row !== toolRow);
          if (plans.size) notes.push('该节点玩法生成的表决方案');
        }
        if (goneFacilities.size) notes.push('该节点的设施');
      }
    }
    if (!before.length && !gameBefore) return null;
    this.setData({ 'formData.themeRuntimeConfig': JSON.stringify(runtime) });
    return { before, gameBefore, note: notes.length ? '已从' + notes.join('、') + '中移除这个节点' : '' };
  },
  _removeNodeTemplateBinding(node) {
    const runtime = templateBinding.parse(this.data.formData.themeRuntimeConfig);
    const key = templateBinding.nodeKey(node);
    if (!key || !runtime.templateBindings || !runtime.templateBindings[key]) return null;
    const binding = runtime.templateBindings[key];
    delete runtime.templateBindings[key];
    if (!Object.keys(runtime.templateBindings).length) delete runtime.templateBindings;
    this.setData({ 'formData.themeRuntimeConfig': JSON.stringify(runtime) });
    return binding;
  },
  // L03-036/066:回填时绑定的玩法详情最多 3 个并发;全部回来后只做一次统计与主按钮重算;换主题/换号/离开后的回包弃权
  _loadBoundTemplateDetails(ids) {
    const queue = ids.slice();
    let running = 0;
    const token = this._editLoadToken, owner = memberId(app), scope = this.data.operationScope;
    const batch = {
      current: () => !this._unloaded && token === this._editLoadToken && owner === memberId(app) && scope === this.data.operationScope,
      settle: () => {
        running -= 1;
        if (!batch.current()) return;
        if (queue.length) next();
        else if (!running) { if (this.data.supportMatrix) this._syncRuntimeStats(); this.refreshPrimaryActionState(); }
      },
    };
    const next = () => { running += 1; this._loadNodeTemplateDetail({ templateId: queue.shift() }, batch); };
    while (running < 3 && queue.length) next();
  },
  _loadNodeTemplateDetail(node, batch) {
    const id = templateAdoption.id(node.templateId);
    if (!id) { if (batch) batch.settle(); return; }
    this._templateDetailRequested = Object.assign({}, this._templateDetailRequested, { [id]: true });
    const that = this;
    const owner = memberId(app), scope = this.data.operationScope;
    // 编辑返回会重读同一模板，较早的详情不能覆盖新题面或报错。
    const reads = isCarol(this.data.editingTopicId) ? null : (this._templateReads || (this._templateReads = new Map()));
    const ticket = {};
    if (reads) reads.set(id, ticket);
    const current = () => (!reads || reads.get(id) === ticket) && (batch ? batch.current()
      : !that._unloaded && owner === memberId(app) && scope === that.data.operationScope);
    app.sendRequest({ url: '/api/template/author-myinfo', method: 'POST', hideLoading: true, silentError: true,
      data: { id, scope: this.data.operationScope },
      success(res) {
        if (!current() || !(res && res.code == '200' && isRecord(res.data) && templateAdoption.id(res.data.id) === id)) { if (batch) batch.settle(); return; }
        that._templateDetailsById = Object.assign({}, that._templateDetailsById, { [id]: res.data });
        const open = that.data.nodesForm;
        if (open && templateAdoption.id(open.templateId) === id && (!node.id && !node._localId
          || templateBinding.nodeKey(open) === templateBinding.nodeKey(node))) {
          that.setData({ 'nodesForm.templateInfo': res.data });
          that._openNodeBinding(Object.assign({}, open, { templateInfo: res.data }));
        }
        if (batch) { batch.settle(); return; }
        if (that.data.supportMatrix) that._syncRuntimeStats();
        that.refreshPrimaryActionState();
      },
      fail() {
        if (current() && that.data.popChapterNodes && templateAdoption.id(that.data.nodesForm.templateId) === id) that.setData({ nodeBindingError: '玩法详情未加载，请重新打开节点' });
        if (batch) batch.settle();
      },
    });
  },
  /**
   * 本站玩法开关。关 = 纯到达打卡(走到即完成)。
   * 开关态不入库(NodeDTO 没有 showTemplate),开抽屉时由 templateId 派生,
   * 因此关掉时必须把 templateId/templateInfo/templateName 一并清空 ——
   * 否则重开抽屉会被派生回"开",看着像开关没保存。
   */
  onToggleNodeGame: function (e) {
    if (this.data.nodesForm._storyGame) return;
    const on = !!(e && e.detail && e.detail.value);
    if (on) {
      this.setData({ 'nodesForm.showTemplate': true });
      // 2026-10-12 用户定(推翻 2026-08-20 那条「直接进模板编辑器」):开「配置模板」打开本弹层里的
      // 玩法库视图 —— 底部横滑卡片选已保存的模板(公共库 / 我的草稿 / 我的模板),要新建再从那里进编辑器。
      if (!templateAdoption.id(this.data.nodesForm.templateId)) this.showTemp();
      return;
    }
    this._nodeBindingSlots = [];
    this._nodeBindingDraft = null;
    this.setData({
      'nodesForm.showTemplate': false,
      'nodesForm.templateId': 0,
      'nodesForm.templateInfo': {},
      'nodesForm.templateName': '',
      nodeBindingRows: [], nodeBindingError: '', nodeBindingErrorKey: '',
      nodePlanEndingRows: [], nodePlanEndingError: '',
      nodeSharedSites: [], nodeCopyBusy: false, nodeCopyUncertain: false, nodeCopyError: ''
    });
  },
  // 半屏 sheet 打开时吃掉背景滚动(catchtouchmove 需要一个真实存在的 handler)
  noop() {},
  // 切换到游戏选择视图
  showTemp: function () {
    this._refreshSupportMatrix();
    const owner = memberId(app);
    const scope = this.data.operationScope;
    const switched = !!this._publicTempListToken && (this._publicTempOwner !== owner || this._publicTempScope !== scope);
    if (switched) {
      this._publicTempKeyword = '';
      this._publicTempKeywordDraft = '';
    }
    if (!this._publicTempListToken || switched || this.data.publicTempState === 'error'
      || (this.data.publicTempState === 'loading' && !this._publicTempListLive)) this.getPublicTempList();
    if (!this._tempListReadEpoch || this._tempListStale || this.data.tempListState === 'error') this.getTempList();
    const info = this.data.nodesForm && this.data.nodesForm.templateInfo;
    const that = this;
    this.setData({
      nodeSheetView: 'games',
      selectedTempId: this.data.nodesForm && this.data.nodesForm.templateId ? this.data.nodesForm.templateId : null,
      selectedTempSource: this.data.nodesForm && this.data.nodesForm.templateId ? 'mine' : '',
      selectedTempInfo: info && info.title ? info : null
    }, function () {
      if (that.data.publicTempHasMore && !that.data.publicTempMoreState) that._armPublicTempMore();
    });
  },
  // 返回按钮：回到节点详情视图
  backToNodeDetail: function () {
    if (this._pickingStoryGame() && !this.data.nodesForm.templateId) return this.cancelPopChapter();
    this._nodeTemplateLoadToken = (this._nodeTemplateLoadToken || 0) + 1;
    this._loadingSelectedTemplate = 0;
    // 开关开了却没选模板就退回来:开关跟着关(开关态按 templateId 派生),别留「开着但没挂玩法」的假已配置
    this.setData({
      'nodesForm.showTemplate': !!Number((this.data.nodesForm || {}).templateId),
      nodeSheetView: 'detail',
      selectedTempId: null,
      selectedTempInfo: null
    });
  },
  // 新建玩法：跳转 temp 编辑器，回来经 EventChannel 绑定到当前节点
  onCreateGame: function (e) {
    const dataset = e && e.currentTarget && e.currentTarget.dataset || {};
    const game = require('../utils/publish/node-game-catalog.js').findGame(dataset.key);
    const ctx = this._nodeSupportContext();
    const reason = game && supportMatrix.choice(this.data.supportMatrix, game.key, {}, ctx);
    if (reason && !dataset.preview) { cyToast(reason); return; }
    if (this._navigating) return;
    this._nodeTemplateLoadToken = (this._nodeTemplateLoadToken || 0) + 1;
    const that = this;
    const targetCurrent = this._nodeTemplateTargetCurrent();
    const themeName = this.data.formData.name;
    const nodeName = this.data.nodesForm.name || ''; // 没起名就留空让作者在玩法页起,别把内部编号 lid3 当名字带过去
    this._navigating = true; wx.navigateTo({ // 跳转中不响应连点,免得叠两层玩法编辑页
      url: '/pages/publish/temp/index?from=fabu&themeName=' + encodeURIComponent(themeName || '')
        + '&nodeName=' + encodeURIComponent(nodeName || '') + checkContext.query(this.data.formData.journeyRules)
        + (this.data.supportMatrix ? '&supportContext=' + encodeURIComponent(JSON.stringify(ctx)) : '')
        + (game ? '&game=' + encodeURIComponent(game.key) + (dataset.preview ? '&sample=1' : '') : '')
        + (this._isMerchantScope() ? '&scope=MERCHANT' : '') + storyCast.castQuery(this.data.formData.castConfig),
      events: {
        templateCreated(tpl) {
          if (!targetCurrent() || !tpl || !templateAdoption.id(tpl.id)) return;
          // 「保存并绑定」发生在首次读库之后。下次打开再读本人列表，沿用服务端的草稿和审核状态。
          that._tempListStale = true;
          if (that._insertAlbumTemplate(tpl)) return;
          const templateInfo = Object.assign({}, tpl, {
            title: tpl.title || '',
            imgUrl: tpl.imgUrl || '',
            players: tpl.players,
            duration: tpl.duration
          });
          const bound = () => cyToast.success('已绑定新玩法');
          if (that._bindNodeTemplate(templateInfo, bound) === 'bound') bound();
        }
      }, complete: () => { this._navigating = false; }
    });
  },

  // L03-065:打开玩法选择只读公共库第一页。下一页只在人滚近列表末尾时读；搜索另起第一页,不把命中的整库拉完。
  // 某一页失败给重试,不把失败说成库是空的。换账号或换经营范围从第一页重来。
  // category_id 可省略，homeData 只是推荐切片，不能替代库。
  // ⚠️ 拉不到就留空并在界面上直说,不塞占位假模板:选中一个不存在的 templateId
  // 会让玩家端到了点位打不开玩法,而创作者这边显示"已配置"。
  // 公共玩法库三态分开:加载中 / 已加载(可能为空) / 请求失败(给重试),别把「库里没有」说成「拉不到」
  getPublicTempList: function () {
    // L03-004:公共库是只读列表,不随 onHide 的登录续接纪元失效(owner/scope 已覆盖换号);在途标记让 showTemp 能补拉被丢弃的请求
    const owner = memberId(app), scope = this.data.operationScope;
    const token = this._publicTempListToken = (this._publicTempListToken || 0) + 1;
    this._publicTempListLive = token;
    this._publicTempOwner = owner;
    this._publicTempScope = scope;
    this._publicTempSeen = new Set();
    this._publicTempReceived = 0;
    this._publicTempPage = 0;
    this._publicTempMoreBusy = false;
    this._publicTempKeyword = String(this._publicTempKeyword || '').trim();
    this._resetPublicTempMore();
    this.setData({
      publicTempList: [],
      publicTempState: 'loading',
      publicTempMoreState: '',
      publicTempHasMore: false,
      publicTempKeyword: this._publicTempKeyword,
    });
    this._requestPublicTempPage(1);
  },
  _requestPublicTempPage: function (pageNum) {
    const that = this;
    const append = pageNum > 1;
    if (append) {
      if (this._publicTempMoreBusy) return;
      this._publicTempMoreBusy = true;
      this._resetPublicTempMore();
      this.setData({ publicTempMoreState: 'loading' });
    }
    const pageSize = 100;
    const keyword = String(this._publicTempKeyword || '').trim();
    const owner = this._publicTempOwner, scope = this._publicTempScope;
    const token = this._publicTempListToken;
    const seen = this._publicTempSeen;
    const receivedBefore = this._publicTempReceived;
    const settle = () => {
      if (that._publicTempListLive === token) that._publicTempListLive = 0;
      if (token === that._publicTempListToken) that._publicTempMoreBusy = false;
    };
    const current = () => !that._unloaded && token === that._publicTempListToken
      && owner === memberId(app) && scope === that.data.operationScope;
    const data = { pageNum: pageNum, pageSize: pageSize };
    if (keyword) data.keyword = keyword;
    app.sendRequest({
      hideLoading: true,
      url: '/api/template/list',
      method: 'POST',
      data: data,
      success: function (res) {
        if (!current()) { settle(); return; }
        const body = res && res.data, total = Number(body && body.total), rows = body && body.rows;
        if (!(res && res.code == '200' && isRecord(body) && isRecordList(rows)
          && Number.isSafeInteger(total) && total >= 0)) { that._failPublicTempPage(append, current, settle); return; }
        // 重复页/坏ID/总数前提前空页不能冒充完整库；失败只重读，不产生采用写入。
        if (new Set(rows.map(item => String(item.id))).size !== rows.length
          || rows.some(item => !templateAdoption.id(item.id) || seen.has(String(item.id)))
          || (!rows.length && receivedBefore < total)) { that._failPublicTempPage(append, current, settle); return; }
        rows.forEach(item => seen.add(String(item.id)));
        const mapped = rows.map(templateCardImage);
        that._publicTempReceived = receivedBefore + rows.length;
        that._publicTempPage = pageNum;
        const hasMore = that._publicTempReceived < total;
        const list = append ? (that.data.publicTempList || []).concat(mapped) : mapped;
        settle();
        that.setData({
          publicTempList: list,
          publicTempState: 'ready',
          publicTempHasMore: hasMore,
          publicTempMoreState: '',
        }, function () {
          that._refreshSupportMatrix();
          if (current() && hasMore) that._armPublicTempMore();
          else that._resetPublicTempMore();
        });
      },
      fail: function () { that._failPublicTempPage(append, current, settle); },
    });
  },
  _failPublicTempPage: function (append, current, settle) {
    settle();
    if (!current()) return;
    this._resetPublicTempMore();
    if (append && this.data.publicTempList.length) {
      this.setData({ publicTempMoreState: 'error', publicTempHasMore: true });
      return;
    }
    this.setData({ publicTempList: [], publicTempState: 'error', publicTempMoreState: '', publicTempHasMore: false });
  },
  onPublicTempNearEnd: function () {
    if (this._publicTempListToken && (this._publicTempOwner !== memberId(app) || this._publicTempScope !== this.data.operationScope)) {
      this._publicTempKeyword = '';
      this._publicTempKeywordDraft = '';
      this.getPublicTempList();
      return;
    }
    if (this._publicTempMoreBusy || this.data.publicTempState !== 'ready' || !this.data.publicTempHasMore) return;
    if (this.data.publicTempMoreState === 'error' || this.data.publicTempMoreState === 'loading') return;
    this._requestPublicTempPage((this._publicTempPage || 1) + 1);
  },
  retryPublicTempMore: function () {
    if (this._publicTempOwner !== memberId(app) || this._publicTempScope !== this.data.operationScope) {
      this._publicTempKeyword = '';
      this._publicTempKeywordDraft = '';
      this.getPublicTempList();
      return;
    }
    if (this.data.publicTempState === 'error' || !this.data.publicTempList.length) { this.getPublicTempList(); return; }
    this._publicTempMoreBusy = false;
    this.setData({ publicTempMoreState: '' });
    this._requestPublicTempPage((this._publicTempPage || 1) + 1);
  },
  onPublicTempKeywordInput: function (e) {
    this._publicTempKeywordDraft = String(e && e.detail && e.detail.value || '');
    this.setData({ publicTempKeyword: this._publicTempKeywordDraft });
  },
  onPublicTempSearch: function (e) {
    const raw = e && e.detail && e.detail.value != null ? e.detail.value : this._publicTempKeywordDraft;
    const keyword = String(raw || '').trim();
    if (keyword === String(this._publicTempKeyword || '') && this.data.publicTempState === 'ready' && this.data.publicTempMoreState !== 'error') return;
    this._publicTempKeyword = keyword;
    this._publicTempKeywordDraft = keyword;
    this.getPublicTempList();
  },
  _resetPublicTempMore: function () {
    if (!this._publicTempMoreIo) return;
    try { this._publicTempMoreIo.disconnect(); } catch (e) {}
    this._publicTempMoreIo = null;
  },
  // 列表末尾靠近屏幕时再读下一页。观察器挂上时的那一次不算滚动;必须先看到末尾在画面外,再进入画面。
  _armPublicTempMore: function () {
    this._resetPublicTempMore();
    if (this._unloaded || this.data.publicTempState !== 'ready' || !this.data.publicTempHasMore) return;
    if (this.data.publicTempMoreState || typeof this.createIntersectionObserver !== 'function') return;
    const token = this._publicTempListToken;
    let seenHidden = false;
    const that = this;
    const io = this.createIntersectionObserver({ thresholds: [0] });
    this._publicTempMoreIo = io;
    try {
      io.relativeToViewport({ bottom: 160 }).observe('#public-temp-more', function (res) {
        if (token !== that._publicTempListToken || that._unloaded) return;
        const visible = !!(res && res.intersectionRatio > 0);
        if (!visible) { seenHidden = true; return; }
        if (!seenHidden) return;
        seenHidden = false;
        that.onPublicTempNearEnd();
      });
    } catch (e) { this._publicTempMoreIo = null; }
  },

  getTempList: function () {
    var that = this;
    const owner = memberId(app);
    const scope = this.data.operationScope;
    const epoch = (this._tempListReadEpoch || 0) + 1;
    this._tempListReadEpoch = epoch;
    this._tempListStale = false;
    const isCurrent = () => !that._unloaded
      && epoch === that._tempListReadEpoch
      && owner === memberId(app) && scope === that.data.operationScope;
    this.setData({ tempList: [], tempListState: 'loading' });
    app.sendRequest({
      hideLoading: true,
      url: '/api/template/my-list',
      method: "POST",
      // 2026-12-09 业主:玩法广场「应用」存下的私有草稿也能直接用在主题里(随主题一起审核,后端 bundledDraft),
      // 所以不再带 is_quote(它让后端只回已发布且已通过),在这里按状态挑
      data: {
        scope: that.data.operationScope,
      },
      success: function (res) {
        if (!isCurrent()) return;
        if (res && res.code == "200" && res.data && isRecordList(res.data.rows)) { // L03-191
          const draft = item => Number(item.draftStatus) === 0 && Number(item.status) === 0;
          that.setData({
            // 2026-11-22 业主拍板 C:审核中的模板也列出来(标「审核中」),通过后才能选用;私有草稿排最前,标「草稿」
            tempList: res.data.rows.filter(draft).concat(res.data.rows.filter(item => Number(item.draftStatus) === 1 && (Number(item.status) === 1 || Number(item.status) === 0)))
              .map(item => Object.assign({}, templateCardImage(item), draft(item) ? { _draft: true } : { _reviewing: Number(item.status) === 0 })),
            tempListState: 'ready',
          });
          that._refreshSupportMatrix();
        } else {
          // 无真实模板时显示空,避免把 mock 假模板插入节点;读失败要给重试,不冒充「没有模板」
          that.setData({ tempList: [], tempListState: 'error' })
        }
      },
      fail: function (res) {
        if (isCurrent()) that.setData({ tempList: [], tempListState: 'error' });
      },
      complete: function () {

      }
    })
  },

  // 为节点选择地点
  choosePoiForNode() {
    const that = this;
    // wx.chooseLocation(经 pickLocation)返回坐标系为 gcj02,与 <map> 一致,无需转换
    pickLocation({ latitude: (that.data.nodesForm || {}).latitude, longitude: (that.data.nodesForm || {}).longitude, // 第九轮 m1-9:选点器从原来的点打开
      onPick(poi) {
        // 更新节点表单数据(保留 nodesForm 其它字段)
        that.setData({ // L03-192:只改这四个字段,不整份重发 nodesForm
          'nodesForm.name': that.data.nodesForm.name || poi.name,
          'nodesForm.address': poi.address,
          'nodesForm.longitude': poi.longitude,
          'nodesForm.latitude': poi.latitude,
          mapCenter: { longitude: poi.longitude, latitude: poi.latitude },
          mapScale: Math.max(that.data.mapScale, 16)
        }, function () {
          that.buildRouteMap();
          cyToast('地点已定位到地图');
        });
      }
    });
  },
  // 2026-09-05 用户裁决:删掉「合作者」选择器。它只是署名,没有任何协作权限
  // (编辑/删除的归属校验只认 cms_topic.member_id,cms_collaborators 从不参与鉴权),
  // 而且选择器拉的是全平台用户、搜索框还没接过滤 —— 名字叫「合作者」却做不了协作。
  // ⚠️ 保留 formData.collaboratorIds:它被 getUserData 自动种上当前用户(isOwner=1),
  // 玩家端主题页的「发起人」署名和后端「整体替换」防误清空闸都依赖它;清空会连署名一起没。
  // 显示编辑弹框
  // 编辑输入框变化
  // 取消编辑
  // 确认编辑
  // 计算所有章节的总统计信息
  calculateTotalStats() {
    return publishStats.totalStats(this.data.formData.chapters || [], this.calculateTotalDistance());
  },

  // 计算总里程（优化版：增加经纬度有效性校验）
  calculateTotalDistance() {
    return publishStats.totalDistanceKm(this.data.formData.chapters || []);
  },
  // 更新所有统计信息
  updateAllStatistics() {
    this._refreshCastViews();
    // L03-064:chapterStats / completeness 无人渲染,不再每次编辑重算下发;totalStats 供通关规则行与发布预览
    this.setData({ totalStats: this.calculateTotalStats() }, () => this.refreshPrimaryActionState());

    // 路线变更 → 合并重绘地图 Hero(debounce,批量变更只重绘一次)
    this._scheduleRouteMap();
    if (this.data.formData.routeMode === 'BRANCH_GRAPH') this.refreshRouteGraph();
  },

  // setData 限频:仅 updateAllStatistics 路径走此 ~120ms debounce,
  // 连续/批量路线变更合并成一次 buildRouteMap 重绘;
  // selectNode / onMarkerTap 的即时高亮仍直调 buildRouteMap,不走这里。
  _scheduleRouteMap() {
    if (this._routeMapTimer) clearTimeout(this._routeMapTimer);
    this._routeMapTimer = setTimeout(() => {
      this._routeMapTimer = null;
      this.buildRouteMap();
    }, 120);
  },

  // —— 路线地图 Hero(Strava 化)——
  // 将 chapters[].nodes[] 按章节顺序展平,产出 markers / polyline / includePoints
  // 路线地图视图 = 纯函数,见 utils/publish/route-map-view.js。
  // 这里只做三件页面才能做的事:取 data 切片、存 markerMap 反查表、setData。
  // 配色/简化阈值/折线规则那 178 行搬去模块后有了单测覆盖 —— 埋在页面里时一行都没有。
  // P-45:离屏画玩家地图同款圆点图钉(utils/play-marker-draw.js),只画一次;画完重绘一遍地图。
  // 画失败就留空,route-map-view 回落旧图钉,不影响编辑。
  _ensureRouteIcons() {
    if (this._routeIcons || this._routeIconsPending || !wx.canvasToTempFilePath || !this.createSelectorQuery) return;
    this._routeIconsPending = true;
    const done = (icons) => {
      this._routeIconsPending = false;
      this._routeIcons = icons;
      if (!this._unloaded && icons.actionable) this.buildRouteMap();
    };
    this.createSelectorQuery().select('#routeIconCv').fields({ node: true }).exec((res) => {
      const cv = res && res[0] && res[0].node;
      // 地图层还没渲染出来(画布跟着地图 wx:if):不记结果,下次重绘地图再试
      if (!cv) { this._routeIconsPending = false; return; }
      const S = 108; cv.width = S; cv.height = S;
      const g = cv.getContext('2d'), icons = {};
      const keys = ['actionable', 'candidate', 'target'];
      const next = (i) => {
        if (i >= keys.length) { done(icons); return; }
        drawPlayStateMarker(g, S, keys[i]);
        wx.canvasToTempFilePath({ canvas: cv, fileType: 'png',
          success: (r) => { icons[keys[i]] = r.tempFilePath; next(i + 1); },
          fail: () => done({}) });
      };
      next(0);
    });
  },

  buildRouteMap() {
    this._ensureRouteIcons();
    const view = routeMapView.buildRouteMapView({
      icons: this._routeIcons,
      chapters: (this.data.formData && this.data.formData.chapters) || [],
      selectedNodeLid: this.data.selectedNodeLid,
      pendingMaterials: this.data.pendingMaterials,
      popChapterNodes: this.data.popChapterNodes,
      nodesForm: this.data.nodesForm,
      popChapterNodesAction: this.data.popChapterNodesAction,
    });
    this._markerMap = view.markerMap; // markerId → {chapterLid, nodeLid} 反查表(供 M1.2 bindmarkertap)
    delete view.patch.hasRoute; // L03-024:本页不渲染 hasRoute(route-map-view 给其它页用)
    this.setData(view.patch);
  },

  // 路线完整度评分:口径对齐 validateForm(每个节点都必须有可用坐标)
  // 返回 {percent, missing:[...]};在 updateAllStatistics 末尾调用
  computeCompleteness() {
    return publishStats.computeCompleteness(this.data.formData || {}, {
      startDateTime: this.data.startDateTime,
      endDateTime: this.data.endDateTime,
      selectedCategoryIds: this.data.selectedCategoryIds,
    });
  },

  // BL-185:存好并回读确认后、publish-draft 之前,对已存的这一版跑一次只读试检查。
  // error 不发布；warning 等作者确认，HTTP complete不代表作者已选择。
  _topicPublishCheck(topicId, cb) {
    let settled = false;
    let awaitingDecision = false;
    const owner = memberId(app);
    const scope = this.data.operationScope;
    const epoch = this._precheckToken || 0;
    const current = () => !this._hidden && !this._unloaded && epoch === (this._precheckToken || 0)
      && owner === memberId(app) && scope === this.data.operationScope;
    const done = (result) => { if (!settled && current()) { settled = true; cb(result); } };
    const unavailable = () => done({ ok: false, msg: '发布检查暂未完成，草稿已保存，请重试' });
    app.sendRequest({
      url: '/api/topic/publish-check',
      method: 'GET',
      hideLoading: true,
      data: { topicId, scope: this.data.operationScope },
      success: (res) => {
        if (!current() || settled || awaitingDecision) return;
        if (!res || res.code != '200' || !Array.isArray(res.data)
            || res.data.some(issue => !issue || typeof issue.message !== 'string' || !issue.message
              || !['error', 'warn'].includes(issue.level))) { unavailable(); return; }
        const issues = res.data;
        const errors = issues.filter((issue) => issue.level === 'error');
        const warns = issues.filter((issue) => issue.level !== 'error');
        if (errors.length) {
          done({ ok: false, msg: '发布前检查未通过：' + errors.map((issue) => issue.message).join('；') });
          return;
        }
        if (!warns.length) { done({ ok: true }); return; }
        awaitingDecision = true;
        cyLoading.hide();
        modal.show({
          title: '发布前提示',
          content: warns.map((issue) => issue.message).join('\n'),
          confirmText: '继续发布',
          cancelText: '再改改',
          success: (r) => {
            if (!current() || settled) return;
            if (r && r.confirm) cyLoading.show('正在保存并发布');
            done(r && r.confirm ? { ok: true } : { ok: false, msg: '已暂停发布，草稿已保存' });
          },
          fail: () => done({ ok: false, msg: '已暂停发布，草稿已保存' })
        });
      },
      fail: unavailable,
      complete: () => { if (!awaitingDecision) unavailable(); }
    });
  },
  // D-82 章节级奖励输入(放 Page 尾:上方 UI 基线按行号锚定,不挪既有行)
  onChapterRewardInput(e) { this.setData({ 'chapterForm.rewardText': e.detail.value }); },
});

// 第九轮 m1-9:行内节点已选的点(放文件尾:上方 UI 基线按行号锚定,不挪既有行)
function pickedNodeAt(page, chapterIndex, nodeIndex) {
  const chapter = ((page.data.formData && page.data.formData.chapters) || [])[chapterIndex] || {};
  return (chapter.nodes || [])[nodeIndex] || {};
}

/**
 * 第十二轮 k3(p3 N6):归属俱乐部的「看上去选中」(clubIndex)与「提交值」(formData.clubId)必须是同一件事。
 * 模板复制出的草稿没有 clubId,草稿回填晚于 loadMyClubs 时把默认选中的值清空,而行上仍显示该俱乐部,
 * 点完成却被要求「请选择路线归属的俱乐部」。按两者现状对齐:有 id 就定位下标;没 id 但只有一个俱乐部就选它;
 * 否则显示未选。(放文件尾:上方 UI 基线按行号锚定,不挪既有行)
 */
function reconcileClubPick(page) {
  const clubs = page.data.myClubs || [];
  const id = page.data.formData && page.data.formData.clubId;
  if (id) {
    let idx = -1;
    for (let i = 0; i < clubs.length; i++) if (String(clubs[i].id) === String(id)) { idx = i; break; }
    if (idx >= 0 && idx !== page.data.clubIndex) page.setData({ clubIndex: idx });
    return;
  }
  if (clubs.length === 1) {
    page.setData({ clubIndex: 0, 'formData.clubId': clubs[0].id }, () => page.refreshPrimaryActionState());
  } else if (page.data.clubIndex !== -1) {
    page.setData({ clubIndex: -1 });
  }
}

// D-78(2026-11-11 业主「没有封面不能保存」):没有封面的主题不能存云端草稿。手动保存:封面字段下红字 + 打开详情弹窗 + 提示;
// 自动保存静默跳过(本机自动保存不受影响)。后端 /create、/update 同样拒绝。
function draftCoverMissing(page, automatic) {
  if (String(page.data.formData.imgUrl || '').trim()) return false;
  if (!automatic) {
    page.setData({ 'errors.imgUrl': '请上传主题封面' });
    page.openTopicDetail();
    cyToast('请上传主题封面');
  }
  return true;
}
