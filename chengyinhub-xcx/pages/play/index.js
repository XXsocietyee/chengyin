// 城瘾 · 游玩页(深色地图沉浸版)
// 视觉真值:设计原型工具「城瘾游玩页.dc.html」;对接说明见 docs/游玩页-深色地图沉浸版-对接说明.md
// 数据:GET /api/play/nodes(现网) — 缺坐标/章节/模板呈现字段时做降级;扫码 /checkin、答题 /answer、到达 /arrive。
const imageUrl = require('./utils/story-image-url.js'), { stillScale } = require('../../utils/canvas-scale.js');
const routeOfflineCache = require('./utils/route-offline-cache.js');   // r17-L21(c5 P1-6)
const { listPatch } = require('./utils/list-patch.js');   // r17-L21(c5 P2-2)
const stagePops = require('./utils/play-stage-pops.js');   /* V3-10/53/11/15 入口卡整屏 + 延伸任务半屏;l-play 玩法开始弹窗 / 延伸任务翻页卡 / 完成屏奖励 */
const { stationLabel, playerTitle } = stagePops; const { storyEndReady, guardFlowDeadEnd, nextGo } = require('./utils/story-tap.js');
const cyModal = require('../../utils/modal.js');
const storyPrint = require('./utils/story-print.js'); const { keepNumerals, keepMeasure } = require('./utils/keep-numerals.js');
const cyLoading = require('../../utils/loading.js');
const { safeDecode } = require('../../utils/safe-decode.js');
const stationImage = require('./utils/station-image.js');
const kitAim = require('./utils/kit-aim.js');   // 对准玩法卡后等入场走完再对准一次,卡片不压在顶栏下
const verdictHold = require('./utils/verdict-hold.js');   // 判对后故事自动接走前,判定至少留多久
const cyToast = require('../../utils/toast.js');
const motion = require('../../utils/motion.js');
const { ms: msScaled } = require('../../utils/motion-scale.js');
const chapterDissolve = require('./utils/chapter-dissolve.js');   // 章末溶解:进下一章前字散成本外观的粒子
/* motion-pop:从游玩工具里打开的下一张卡(见 _wrapToolsSwitch) */
const TOOLS_SWITCH = ['openCastBill', 'openEvidenceCards', 'openJourneyRewards', 'openCharOverlay', 'openThemeGameplay', 'openHelpFromTools', 'openStackOrChaptersFromTools', 'openThemeHistory', 'openClueDrawer', 'openPSheet'];
const { releaseNativeBackGuards } = require('../../utils/native-back-guard.js');
const playShake = require('../../utils/play-shake.js');
const reading = require('../../utils/play-reading.js');
const nodesFailure = require('./utils/nodes-failure.js'); const app = getApp();
const discoverNav = require('../../utils/discover-nav.js');
const bgTracker = require('../../utils/location/bg-tracker.js');
const ROUTE_COPY_RETRY_MS = 30000;
const diceEntry = require('./utils/dice-question-entry.js');
const direct = require('./utils/direct-question.js');
const diceRun = require('./utils/dice-run.js'); const diceCover = require('./utils/dice-cover.js'); const startWait = require('./utils/start-wait.js'); const dicePlain = require('./utils/dice-plain.js'); const tap = require('./utils/tap.js'); const playOrder = require('./utils/play-order.js'); const playQuiz = require('./utils/play-quiz.js'); const anyPass = require('./utils/any-pass.js'); let playNetOk = null;   // r17-L21 自检 8:本页挂的「服务端回了话」回调(req 任一次不是 netFail 就叫它,清离线副本态)
let playLocationOwnerSequence = 0; // 每次实际持有使用独立key，旧页面不能释放新会话。
const analytics = require('../../utils/analytics.js'); const actionReady = require('./utils/action-ready.js'); const netStamp = () => JSON.stringify([app.getUserID && app.getUserID(), app._loginEpoch || 0]), lane = require('./utils/net-lane.js').createLane(netStamp, analytics), ready = actionReady.createReady(netStamp), askContext = q => req('/api/play/action-context', 'GET', q, undefined, true);   // 谁先发、动作的上下文先备好
const { activityShareFromEvent } = require('../../utils/activity-share.js');
const { playMenuShare } = require('./utils/play-menu-share.js'); const referral = require('../../utils/commerce/referral.js');   /* c1-P1-8 分享带 ref */
const { bundledMerchantGameAudioPath, legacyMerchantGameImageUrl } = require('./utils/merchant-game-assets.js');
const { stripOperatorNotes } = require('../../utils/rule-steps.js');
const geo = require('../../utils/geo.js'); // 纯地理/时间工具(haversine/营业窗判定),可单测
const recommend = require('./utils/play-recommend.js'); // P0 推荐评分(纯函数,已单测)
const { buildPlayRoute, createSessionClock, formatRunElapsed: formatElapsed } = require('../../utils/play-ui-contract.js');
const { readPausedRun, writePausedRun, clearRunSession, saveServerPausedRun, clearServerRunSession, readServerPausedRun, newerPausedRun } = require('./utils/play-run-session.js');
const { resolveLeadMemberTicket } = require('./utils/lead-ticket-scan.js');
const { seatTarget, seatKey, seatRecovery, seatChoice, captureLogin, loginCurrent } = require('../../utils/registration-seat.js');
const { classifyVerificationOutcome, createVerificationWorkflow } = require('../../utils/merchant-verification.js');
const { routeColorForKey, ROUTE_BORDER_COLOR } = require('../../utils/play-visual-tokens.js');
const { getPlayMapState, getPlayRouteNodeState } = require('../../utils/play-state-contract.js');
const gameSessionClient = require('../../utils/game-session-client.js');
const arrivalGuardView = require('./utils/arrival-guard-view.js');
const NO_GUARD = Object.freeze({ nodeId: '', fallbacks: [] });   // 无到达守卫:fallbacks 恒为数组(Skyline wx:for 数据源不许 undefined,真机 z33 for-undefined arrivalGuard.fallbacks);nodeId 空,站卡比对不中
const arrivalReading = require('./utils/arrival-reading.js');
const playHelpPanel = require('./utils/play-help-panel.js');
const guardAppeal = require('./utils/guard-appeal.js');
const playBoardView = require('./utils/play-board-view.js');
const diceLead = require('./utils/dice-lead.js');
const { id: precisePlayId } = require('./utils/orient-score-view.js');
const journeyCheckRecovery = require('./utils/journey-check-recovery.js');
const { meetView } = require('./utils/team-social.js');
const playHistory = require('./utils/play-history.js');
const { reportBlocksParseFailure } = require('./utils/chapter-blocks-health.js');   // P1-021 块流回落埋点
const bgmFade = require('./utils/bgm-fade.js');
const audioSession = require('./utils/audio-session.js');       // 音频打断/恢复 + 长音频不熄屏
const storyNarration = require('./utils/story-narration.js'); const tiltKit = require('./utils/tilt.js'); const storySky = require('./utils/story-sky.js'); const perfFlags = require('./utils/perf-flags.js');   // AUDIT-PLAY 2.3/5.2 陀螺仪   // 章节配音(归「旁白」):读到带 voice 的正文段 / 章节卡就念那一段
const walkingSync = require('./utils/walking-sync.js');     // Wave2: 步行同步走廊叙事 + 静音键穿透 + 闪避压低
const { cooldownSecondsFor, answerGate } = require('./utils/mistake-cooldown.js'); // Wave2: 错答分级微冷却
const { refusalState, applyAdvancedRefusal } = require('./utils/business-refusal.js'); // F4 P0-1: 业务拒绝走整屏状态,不画答错
const { unknownCopy } = require('./utils/play-unknown-copy.js'); const runBgGap = require('./utils/run-background-gap.js'); // r17 L23 c7-P2-1: 结果确认中的统一文案
// 配乐音量:平时 / 旁白在讲时(压低一档,旁白听得清,音乐不断)
const BGM_VOLUME = { theme: 0.25, station: 0.35 };
// 旁白压低照原型 walk.js:.55→.3,0.4s
const BGM_DUCKED = { theme: 0.136, station: 0.191 };
const BGM_DUCK_MS = 400;
// 章节配乐片段(chapter.audioUrl,与站点语音讲解共用 _audio):平时 / 旁白在念时(压低,不暂停)
const CLIP_VOLUME = { normal: 1, ducked: 0.3 };
/* 2026-11-25 业主:声音只两个开关,偏好按账号存本机(见 utils/sound-prefs.js)。
   旁白 narrationOn = 所有人声(章节配音 + 站点语音讲解);背景音乐 themeBgmOn = 所有音乐(主题配乐 + 章节配乐片段 + 站点配乐)。 */
const soundPrefs = require('../../utils/sound-prefs.js');
/* settings-etc 1210:两个声音开关恒在(全局偏好,不按本局有没有人声 / 配乐压暗或藏),原 hasVoice / hasMusic 与 narrationAvailable / musicAvailable 一并退场。 */
const { createPoller } = require('./utils/poller.js');           // 带领场进度:退避轮询
const { createPlayTrail } = require('./utils/play-trail.js');
const teamTrailKit = require('./utils/team-trail.js');
let routeCard, routeCardMap; const rcKit = () => { try { return Promise.all([require.async('../playkit/utils/route-card.js'), require.async('../playkit/utils/route-card-map.js')]).then(([a, b]) => { routeCard = a; routeCardMap = b; }); } catch (e) { return Promise.reject(e); } };   // 结算分享卡:playkit 分包,结算时才取(取不回走原失败兜底)
const playAccuracy = require('./utils/play-accuracy.js');       // 到达定位精度阈值(80m)与提示
const arrivalPolicy = require('./utils/arrival-radius.js'); const { ARRIVAL_RADIUS_METERS, ARRIVAL_START_RADIUS_TEXT } = arrivalPolicy; // 到达判定 v2 合同(开局 300m,精度放宽至多 200m);50m 只点亮「我已到达」,不自动到达
const START_ACCURACY_LOW_TEXT = '定位不准，再试一次';
const {
  normalizePlayerProjection,
  buildPlayerChoiceInput,
  buildPlayerSubmissionInput,
  buildPlayerRoleConfirmInput,
  buildPlayerHintInput,
  buildPlayerRevealInput,
  mergeConfirmedReceipt,
  completedRouteSegment,
  normalizePlayerPendingWrite,
  normalizePlayerPendingReceiptIndex,
} = require('./utils/player-game-module.js');
const { readReducedMotion, writeReducedMotion } = require('../../utils/motion-preference.js');
const { readReadingBig } = require('./utils/reading-big.js');
const { chinaParts, formatDayDots, toTimestamp } = require('../../utils/datetime.js');
const npcFigure = require('./utils/npc-figure.js');   // 低模人形:几何代码里生成,不依赖模型资产
const { pickPlayKit, pickJourneyCheck, serverAction, serverPayload, dailySignRevealState, applyStoryVars, photoSubmitAction, retryableKitSubmit } = require('./utils/playkit-view.js'); // v5.1 新玩法:会话视图→可渲染 kit
const { canContinue, feedbackWritable, submitAlbum } = require('./utils/playkit-r5-segments.js');

const THOUGHT_SYNC_WAIT_MS = 8000;   // 伏笔/步数同步最长等待,超时不拦玩家动作
/** L01-052:走基础意图存储的路线动作(与 req() 里的基础写 URL 一一对应,URL 那份须保持字面量,见 UI-GATE U1)。 */
const BASIC_ROUTE_KINDS = Object.freeze(['answer', 'arrive', 'checkin', 'photo', 'puzzleReveal', 'sensor', 'preference']);
const RUN_HOLD_MS = 3000;   // 主键长按结束:与漫游页 END_HOLD_MS 同一口径
const COMMUNITY_FLAGS_TTL_MS = 5 * 60000;   // L01-009:社区开关在本页的复用时长
const PLAY_RELOAD_AFTER_HIDE_MS = 60000;
const STEP_POLL_SYNC_MIN_MS = 120000;
const PLAY_TRAIL_TTL_MS = 24 * 3600 * 1000;
const RUN_SERVER_SAVE_MIN_MS = 30000;   // L01-011:onHide 写服务端暂停快照的最短间隔(暂停态变了照写)   // L01-020:本机轨迹副本最长保留   // L01-003:轮询触发的步数上传最短间隔   // L01-002:不离开本页的切后台超过这么久,回前台才整页重读

const { buildMilestone } = require('./utils/play-milestone.js'); // C 分享卡里程碑轴(纯函数,已单测)
const { fromHttpStatusAbnormal } = require('../../utils/transport/failure-envelope.js');
const { getScene } = require('../../utils/scene-registry.js');
const { openScene: openPageScene } = require('../../utils/scene-entry.js');
const { resolveOpenState } = require('./utils/play-open-state.js');
const { pushScene, popScene, currentScene, exitDecision } = require('../../utils/scene-stack.js');
const finishRouteRecommendation = require('./finish-route-recommendation.js');
const finishResult = require('./utils/finish-result.js');
const endCountdown = require('./utils/end-countdown.js');
const { buildPlayRecap } = require('./recap.js'); const { buildFinishMedals, themeMedals, posterFacts } = require('./utils/finish-medals.js'); // 2026-10-22 完成页勋章堆
const { summarizePuzzleScores } = require('./utils/play-puzzle-summary.js'); const chapterFlip = require('./utils/chapter-flip-data.js'); // 2026-10-28 章节翻转过场
const { normalizeAtmosphere, atmosphereClass, PRESETS: CHAPTER_ATMOSPHERES } = require('../../utils/chapter-atmosphere.js');
const CHAPTER_ATMOSPHERE_VALUES = CHAPTER_ATMOSPHERES.map((item) => item.value);
const {
  normalizeRouteState,
  applyRouteStateToNodes,
  resolveNextRouteNode,
  orderedJourneyNodes,
  buildVisibleRoutePath,
  createRouteActionStore,
  scopedRouteActionStore,
  isRouteConflict,
} = require('./utils/play-route-state.js');
// 顶部浮层的纵向起点:必须由微信胶囊的真实位置算出。原来 .play-header-wrap 写死 top:104rpx,
// 实拍就是压在胶囊底下、「更多」被吃掉半个字(2026-08-04)。漫游页早就用这套,这里对齐。
const { resolveMenuChrome } = require('../../utils/nav-safe-area.js');
const { kitHeadChrome } = require('./utils/kit-head.js');
const { isRecord, isRecordList } = require('../../utils/response-shape.js');

// mode2 开卡包的四拍时长(ms)。这套数是在动效台上逐档试出来的定稿,别单独改一个:
// 蓄力太短就没有「憋住」的张力,发牌间隔一小就退回「一起掉」。
const PACK_CHARGE = 1000;   // ② 蓄力:摇 + 四周压暗
const PACK_TEAR = 640;      // ③ 横撕:封口条向右扯走 + 撕口自左向右露出 + 爆炸
const DEAL_STAGGER = 440;   // ④ 每张卡的发牌间隔。D16:原 240ms 时同时有六七张在半空互相叠;拉到 440ms(约单张飞行 1600ms 的 27%),同一时刻最多 4 张在飞且错开不同进度
const DEAL_FLIGHT = 1600;   // ④ 单张飞行总时长(动效台 800ms × 0.5×;弧顶在 52%,见 index.wxss)
const DEAL_ARC = 0.52;      // 弧顶所处的进度,WXSS 两段 transition 的分界必须与之一致
// 弧顶态的缩放,必须与 index.wxss 的 .fx-tile.is-flying 一致:决定夹取时按多大的卡片留边。
// (待机态的 scale 不需要在这里出现 —— 量尺寸时用 .is-measuring 把 transform 整个关掉,
//  比从变换后的框反推可靠得多:那个框同时吃了 scale 和 rotate,反推必然带误差。)
const DEAL_MID_SCALE = 0.78;
// 扇形半跨:4 家和 6 家都用同一个角。原来 4 家 36°/6 家 54° 摊得太开,
// 收到 ±14° 之后是「从包口窄窄地喷出来」,不是「甩出去一个扇面」。
const DEAL_SPREAD = 14;
// ⑤ 点卡 → hero 展开(2026-09-05,参考 cibby · shelf):卡片从格子原位放大飞到屏幕上部,
//   背景换成这家的模糊图,文字在卡片落定后依次上滑。WXSS .fx-hero__card 的 transform 过渡
//   时长必须与此同步(play-seat-hero-contract 锁)。
const HERO_DUR = 420;
// ③′ 拖拽撕开(2026-08-20):横撕从「点一下自动播」升级为「手指跟随」。
// tap 四拍原样保留 —— 拖拽是并行入口,不动 PACK_* 那组定稿。
const TEAR_MAX_PX = 170;    // 撕满需要的水平拖距(px)≈ 卡包宽的 80%
const TEAR_DONE_PCT = 60;   // 松手时撕过这个进度就算撕开,不足弹回
const TEAR_SNAP = 180;      // 松手后补完/弹回的过渡时长(ms),与 WXSS .is-snap 同步
// 爆炸强度(动效台 180):光条数和碎片飞行距离都按它缩放。
const BLAST_POWER = 1.8;
const BLAST_SHARDS = 60;
// 爆炸的镭射色谱:碎片/光条都从这条色谱取色,不是随机彩虹 ——
// 同一条色谱才读作「包装膜炸碎了」,随机彩虹读作「撒了彩纸」。
const HOLO = ['#BFE8E0', '#C9D8EE', '#D8C8E8', '#F5D6C8', '#F2E3B8'];

// Canvas 不能读取 WXSS 变量；逐字同步 index.wxss「.finsheet」作用域里的深色 play-story 色板(2026-10-28 完成页整屏深色定稿)。
// 完赛路线缩略图(finishSnap,路线卡快照失败时的兜底图)与保存卡都贴在这张深色完成页上,不能再是浅底白卡。
// 对应:page/surface/text/muted = story-page/surface/text/muted;line = accent-soft(同 .finish-milestone__rail);ring = cta-fg(accent 上的字)。
const PLAY_STORY_CARD = Object.freeze({
  page: '#000000',
  surface: '#1C1C1E',
  text: '#FFFFFF',
  muted: 'rgba(235,235,245,.6)',
  line: 'rgba(255,255,255,.16)',
  accent: '#FFFFFF',
  fade: 'rgba(235,235,245,.6)',
  ring: '#000000',
  footer: 'rgba(235,235,245,.6)',
});

// 营业态是「状态」,即便在沉浸页也必须服从系统(迁移矩阵 §2.3)。
// utils/play-open-state.js 只给状态记号 openState(open/soon/off),颜色在 index.wxss 的 .od--* 类里(L02-085)。

// S9 暗色底图配置已抽到 utils/map-style.js(roam 页共用同一份,避免只改一页导致半暗半亮)。
// 接入文档见 components/cy/free-map/DARK_MAP.md。
const { playerMapStyle, configured: mapStyleConfigured } = require('../../utils/map-style.js');
const MAP_DARK = playerMapStyle();
const kitCard = require('./utils/story-kit-card.js'); const { alignRows } = require('./utils/story-rows.js');   // Skyline 列表按需渲染:行几何按 id 对回下标
const storyScene = require('./utils/story-scene.js'); const themeLook = require('./utils/theme-look.js'); const protoWorld = require('./utils/proto-world.js'); /* 主题画面风格:风格层粒子 + 转场 + 故事字体 */
const lifeArchive = require('./utils/life-archive.js');
const playBoot = require('./utils/play-boot.js');   // 1.06 分批渲染 / 分包等待 / 体验版自报(integ/r17:主包源码棘轮满了,挪回本包 utils)
const PARA_STEP = playBoot.PARA_STEP;
const storyResume = require('./utils/story-resume.js'); const xmasPlay = require('./utils/xmas-play.js'); /* 圣诞寻树收尾(花环 → 圣诞卡 → 完成面板),挂钩见 openFinish / _saveReadingPos */ const runProgress = require('./utils/run-progress.js'); /* review-1221 P1-2 票夹「进行中」/ 重进「从第N站继续」 */
const { rightMoment, RIGHT_AUTO_MS } = require('./utils/answer-right-moment');
const { leadHoldsChapter, releaseCue, sameLeadSnapshot } = require('./utils/lead-chapter-hold'); const chapterTrail = require('./utils/chapter-trail.js');   /* P-29:换章前先读完本章收尾 */
const { puzzleHintLabel, plainHintLabel, hintCostLabel } = require('./utils/puzzle-hint-label');
const { hangmanStationText } = require('./utils/playkit-questo.js');
const finishShown = require('./utils/finish-shown.js');
const albumSave = require('./utils/album-save.js');
const packSkip = require('./utils/pack-skip.js');
const { ticketWalletUrl } = require('./utils/ticket-wallet-url.js');
/* 内心声音(原型 VOICES 表原值);第 3 档异常时两个声音改名(越往后越像机器)。 */
const STORY_VOICE_COLORS = { 规矩: '#B9A7FF', 窗外: '#5CD6C8', 心: '#FF9F80', 精密: '#7EB6FF', 咔哒: '#FF6B6B' };   /* ds-ok 原型 VOICES */
const STORY_VOICE_ALT = { 规矩: '进程', 窗外: '传感器' };
/** 初始状态页的几行:作者开了的精力 / 幸运 + 可见属性,取回执里的当前值 */
function startStateRows(routeState, vitalsOn) {
  const rows = [];
  const on = vitalsOn || {};
  if (on.hp && routeState && routeState.hp != null) rows.push({ label: '精力', value: routeState.hp });
  if (on.luck && routeState && routeState.luck != null) rows.push({ label: '幸运', value: routeState.luck });
  ((routeState && routeState.attributes) || []).forEach((a) => rows.push({ label: a.label, value: a.value }));
  return rows;
}

/** 开场页那一句副标:主题简介的第一句(40 字内),没有就不放 */
function introLine(desc) {
  // 只取第一行:换行是作者分的段,压成空格会把下一行的半句拼进来,
  // 40 字一刀切在「｜」上,看着像没删干净的光标(2026-10-27 南京路开场页实测)。
  const lines = String(desc || '').split(/\n/).map((x) => x.trim()).filter(Boolean);
  const text = (lines[0] || '').replace(/\s+/g, ' ');
  const m = text.match(/^[^。！？!?]+[。！？!?]?/);
  if (!m) return '';
  const tail = /[\s｜|·、，,：:；;—-]+$/;
  const done = /[。！？!?）」』)】》]$/;
  const raw = m[0].slice(0, 40);
  const cut = raw.replace(tail, '');
  // 只要后面还有内容被舍掉(超 40 字 / 后面还有段落),又不是停在句号上,一律补省略号,与长短无关
  const dropped = m[0].length > 40 || (!done.test(m[0]) && (lines.length > 1 || text.length > m[0].length));
  return dropped && cut === raw && !done.test(cut) ? cut + '…' : cut;   // 刚好切在分隔符上(已去掉)照旧不补
}

/** 咔哒改写记录 → 故事流里那几句内心声音(会话视图与 /nodes 回包共用一份写法) */
/** L01-114:回看描线与分享卡连线共用一条排序规则——分支局按决策记录,自由探索按完成先后,城市定向按站序。 */
function orderRouteNodes(src, branch, free, routeState) {
  if (branch) return orderedJourneyNodes(src, routeState);
  return free
    ? src.slice().sort((a, b) => (a.doneAt || 9e15) - (b.doneAt || 9e15))
    : src.slice().sort((a, b) => (a.sortId || 0) - (b.sortId || 0));
}

function kacchaLines(hits) {
  return (hits || []).map((h) => ({
    who: '咔哒', color: STORY_VOICE_COLORS['咔哒'],
    text: String(h.voice || '这一栏已经填好了。')
      .replace(/\{picked\}/g, String(h.picked || '')).replace(/\{assigned\}/g, String(h.assigned || '')),
  }));
}
// 地点卡的兜底说明;故事玩法入口卡不借用它(那是「走到某处」的话,玩法不需要走)。
/* 入口卡按玩法类型换图标和动作词(2026-09-23 用户:拍照类要是相机)。 */
const GAME_KINDS = {
  photo: { icon: 'camera', label: '在现场 · 拍一张', go: '打开相机' },
  note: { icon: 'edit', label: '留一句话', go: '去写' },
  walk: { icon: 'walk', label: '走一走', go: '开始' },
  play: { icon: 'play', label: '故事玩法', go: '进入' },
};
/** 玩法配置 → 入口卡类型。配置读不出来就按普通玩法。 */
function gameKindOf(vm, cfg, previewType) {
  const on = (k) => !!(cfg && cfg[k] && cfg[k].enabled);
  if (vm === 2 || on('photoCheck') || previewType === 'photocheck' || (on('qa') && cfg.qa.mode === 'shot')) return 'photo';
  if (on('note') || previewType === 'note') return 'note';
  if (on('steps') || previewType === 'steps') return 'walk';
  return 'play';
}
/** 故事流里的玩法入口卡(原型 fsEntry;2026-09-24 用户:居中,不写「故事玩法」)。 */
function storyGameEntry(n, mood) {
  const k = GAME_KINDS[n.gameKind || gameKindOf(0, null, n.previewKit && n.previewKit.type)] || GAME_KINDS.play;
  return { kind: 'game', nodeId: n.nodeId, text: n.name || '开始玩法',
    sub: n.hookText || n.description || '',
    cover: String(n.imgUrl || '').split(',')[0], mood: mood, icon: k.icon, go: k.go };
}

/** 这一站玩法的呈现方式:真实游玩读服务端投影进节点配置的 present;试玩读草稿预览 kit 上按编辑器默认表算好的那一份 */
function presentOf(n) {
  return (n && n.advancedConfig && n.advancedConfig.present) || (n && n.previewKit && n.previewKit.present) || '';
}
/** Skyline:内嵌改整屏(列表项里的玩法不重画,z35) */
function skyPresent(present, sky) {
  return sky && present === 'inline' ? 'fullscreen' : present;
}
function skyKit(k, sky) {
  return k && skyPresent(k.present, sky) !== k.present ? Object.assign({}, k, { present: 'fullscreen' }) : k;
}
/** 卡片转到什么角度才该露出侧脊。
 *  正面/背面朝前时侧脊在几何上是零宽,但实测 ry=0 仍会在卡片两侧漏出两条竖条,
 *  所以按角度显式收掉 —— 别指望 3D 变换刚好把它压没。 */
function turnedAt(ry) {
  const a = ((Number(ry) || 0) % 180 + 180) % 180;
  return a > 8 && a < 172;
}

// 服务端 UUID_PATTERN 只收 v4 UUID —— 自造的 'shop-xxx' 会被入参校验直接判 INVALID_REQUEST
function uuid4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : ((r & 0x3) | 0x8)).toString(16);
  });
}

// 照片模型处理单独同意已问过的那一局(账号|主题|路线局),见 SUBMIT_PHOTO_CHECK
const PHOTO_CONSENT_SCOPE_KEY = 'cy_photo_consent_run_v1';

// 自有域名(OSS / 主站)的签名链接历史上存成 http://;同一签名走 https 可取。与 utils/wxs/img.wxs 的 OWN_HTTP 同口径。routes16 z23:后端签不出名时原样回 media-asset:N(AppMediaOutputConfiguration.visible),那不是地址 → 当没配(''),不交给播放器 / 图片
function secureOwnMedia(url) {
  return String(url || '').replace(/^media-asset:.*/, '').replace(/^http:\/\/(chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com|www\.chengyinhub\.com)\//i, 'https://$1/');
}

/** later:后台的读,等画面稳了、没有动作在路上再发(utils/net-lane.js) */ function req(url, method, data, header, silentError, later) {
  const basic = method === 'POST' && (['/api/play/answer', '/api/play/checkin', '/api/play/arrive', '/api/play/photo', '/api/play/puzzle/reveal', '/api/play/sensor-result'].includes(url) || /^\/api\/play\/preference\/[1-9][0-9]*\/submit$/.test(url));
  if (basic && data && typeof data._intentCurrent === 'function' && !data._intentCurrent()) return Promise.resolve({ obsolete: true });
  if (basic && data && data._intentOwner != null && data._intentOwner !== String((app.getUserID && app.getUserID()) || '')) return Promise.resolve({ obsolete: true });
  if (basic && data && data.receiptOnly) {
    const receiptQuery = { topicId: data.topicId, nodeId: data.nodeId, routeActionId: data.routeActionId };
    if (data.activityId != null) receiptQuery.activityId = data.activityId;
    return req('/api/play/action-receipt', 'GET', receiptQuery, undefined, true).then(response => {
      return response.intentTerminal ? response : Object.assign({}, response, { code: 520, intentUnknown: true, httpFail: true });
    });
  }
  if (basic && data && data.routeSessionId == null) {
    const owner = data._intentOwner; let early = false, prepared = ready.take({ owner, activityId: data.activityId, topicId: data.topicId, nodeId: data.nodeId, session: data._expectedSessionId, version: data.expectedRouteVersion });
    const contextQuery = { topicId: data.topicId, nodeId: data.nodeId }, ask = () => askContext(contextQuery);
    if (data.activityId != null) contextQuery.activityId = data.activityId;   // 备好的用上了、服务器却说过期(没有执行):settle 已解绑,同一个动作号照旧先问再交
    const post = () => (prepared ? prepared.then(hit => { early = !!hit; return hit || ask(); }) : ask()).then(response => {
      if (typeof data._intentCurrent === 'function' && !data._intentCurrent()) return { obsolete: true };
      if (owner != null && owner !== String((app.getUserID && app.getUserID()) || '')) return { obsolete: true };
      if (!(response.code == 200 || response.code == '200') || !response.data) return response;
      const context = response.data;
      if (data._expectedSessionId && String(context.routeSessionId) !== data._expectedSessionId) return { code: 409, intentNotExecuted: true, msg: '原游玩局已变化，请确认后重新操作' };
      // L01-053:上下文没给局号就不再递归(否则会无限重读 /action-context)
      if (context.routeSessionId == null) return { code: 520, httpFail: true, msg: '原命令身份未保存，请重新进入确认结果' };
      const fields = Object.assign({}, context, { expectedRouteVersion: data.expectedRouteVersion == null ? context.expectedRouteVersion : data.expectedRouteVersion });
      if (typeof data._bindRouteContext !== 'function') return { code: 520, httpFail: true, msg: '原命令身份未保存，请重新进入确认结果' };
      try { data._bindRouteContext(fields); } catch (error) { return { code: 520, httpFail: true, msg: error.message }; }
      if (url === '/api/play/answer') return req('/api/play/answer', 'POST', data, header, silentError);
      if (url === '/api/play/checkin') return req('/api/play/checkin', 'POST', data, header, silentError);
      if (url === '/api/play/arrive') return req('/api/play/arrive', 'POST', data, header, silentError);
      if (url === '/api/play/photo') return req('/api/play/photo', 'POST', data, header, silentError);
      if (url === '/api/play/puzzle/reveal') return req('/api/play/puzzle/reveal', 'POST', data, header, silentError);
      if (url === '/api/play/sensor-result') return req('/api/play/sensor-result', 'POST', data, header, silentError);
      return req('/api/play/preference/' + data.nodeId + '/submit', 'POST', data, header, silentError);
    }); return post().then(result => { if (!early || !actionReady.stale(result)) return result; prepared = null; early = false; return post(); });
  }
  const key = lane.key(url, method, data), twin = key && lane.join(key, later); if (twin) return twin; const job = lane.open({ url, method, key, later }), stopWait = basic ? playFeedback.watchVerdict(url, data) : null;   // r17-L22 判定 30s / 120s 无回包记 verdict_wait
  return job.keep(new Promise((resolve) => {
    const settle = response => {
      if (stopWait) stopWait(); job.done(response);   // 回来了:后台的、埋点才发
      if (basic && !response.intentTerminal && !response.intentNotExecuted && !response.obsolete) {
        response = Object.assign({}, response, { code: 520, httpFail: true, intentUnknown: true,
          msg: response.msg || '结果还没确认，请稍后再查看' });
      }
      if (basic && data && typeof data._markIntentUnknown === 'function' && !response.intentNotExecuted
          && (response.netFail || response.httpFail || Number(response.code) === 520)) {
        try { data._markIntentUnknown(); } catch (error) { response.msg = error.message + '；原结果仍待确认'; }
      }
      // L01-022:证明没送达就不沿用这次绑定的局号。原动作号留下,下一次先重读原局再发。
      if (basic && response.intentNotExecuted && data && typeof data._bindRouteContext === 'function') {
        try { data._bindRouteContext({ routeSessionId: null }); }
        catch (error) { /* 解绑失败仍留原动作号,不把没送达改成待确认 */ }
      }
      if (playNetOk && response && !response.netFail && !response.obsolete) playNetOk(); diceRun.heard(response); if (method === 'POST' && url.indexOf('/check/run/') < 0) diceRun.ping(url, response); if (basic && response.intentTerminal && Number(response.code) !== 200) ready.again();   // 服务端回了话 = 网是通的
      resolve(response);   // 上一行 again:没过、还在这一站,下一次的先备好
    };
    job.drop = () => resolve({ obsolete: true }); job.fire = () => app.sendRequest({
      timeout: dicePlain.patient(url), url, method, data, header, hideLoading: true, silentError: !!silentError,
      success: (res) => settle(basic && res && Number(res.code) === 520 ? Object.assign({}, res, { httpFail: true, intentUnknown: true }) : res || {}),
      // request-client 对 HTTP 非 200 只调 successStatusAbnormal；必须结束 Promise，
      // 否则首屏加载与节点提交的恢复逻辑会永久等待。
      // HTTP 已返回并不等于请求没送达；尤其 POST 可能已经执行，不能开放盲重试。
      // 强制覆盖 body.code，避免网关错误体里的 200/402 被误当成业务成功/购票态。
      successStatusAbnormal: (res, status) => settle(nodesFailure.failed(url, fromHttpStatusAbnormal(res), res, status)),
      // netFail 让调用方能区分「请求没送到」与「服务端说不行」—— 二者都走 code!=200,
      // 光看 code 分不出来(submitGame 曾因此把断网当成答错)。
      fail: (failData, status) => { playFeedback.netFail(url); settle(nodesFailure.failed(url, connectionFailure(failData, status), failData, status)); }   // E-B1:证明没送达才可重试;r17-L22 带路线 / 站上下文上报
    }); job.send();
  }));
}

function isScanCancelled(error) {
  const message = (error && error.errMsg) || '';
  return /cancel/i.test(message);
}

function parseGameCompletedAt(value) {
  const parsed = toTimestamp(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function matchingPlayerTerminalReceipt(result, pending, expectedOutcome) {
  const command = pending && pending.command;
  const receipt = result && result.receipt;
  const activityId = command ? command.activityId : (pending && pending.activityId);
  if (!pending || !receipt) return null;
  const receiptId = Number(receipt.receiptId);
  const revision = Number(receipt.revision);
  if (!Number.isSafeInteger(receiptId) || receiptId <= 0
    || activityId == null || receipt.activityId == null
    || String(receipt.activityId) !== String(activityId)
    || !pending.requestId || (command && command.requestId !== pending.requestId)
    || receipt.requestId !== pending.requestId
    || !pending.action || (command && command.action !== pending.action)
    || receipt.action !== pending.action
    || String(receipt.outcome || '').toUpperCase() !== expectedOutcome
    || receipt.revision == null || receipt.revision === ''
    || !Number.isSafeInteger(revision) || revision < 0) return null;
  if (result.requestId != null && result.requestId !== pending.requestId) return null;
  return receipt;
}

function normalizePlayerRevealText(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return text && text.length <= 200 ? text : '';
}

// 2026-09-18 UI-20 返修:发布端历史默认章节名是英文占位「Chapter N」,原样上屏就是玩家看到的
// 「Chapter 1」。占位名一律显示成「第 N 章」(N 取占位里的数字,没有就用章节序号);
// 真实章节名原样保留;空名回落到调用方给的兜底文案。
const CHAPTER_PLACEHOLDER_NAME = /^chapter\s*(\d+)?$/i;
function displayChapterName(raw, index, fallback) {
  const name = String(raw == null ? '' : raw).trim();
  const matched = CHAPTER_PLACEHOLDER_NAME.exec(name);
  if (matched) return '第 ' + (matched[1] ? Number(matched[1]) : index + 1) + ' 章';
  return name || fallback || '';
}

function isChapterPlaceholderName(raw) {
  return CHAPTER_PLACEHOLDER_NAME.test(String(raw == null ? '' : raw).trim());
}

const themeBackpack = require('./utils/theme-backpack.js'); const coopHelp = require('./utils/coop-help-methods.js');
const r5PlayerRuntime = require('./utils/r5-player-runtime.js');
const themeRecords = require('../../utils/theme-records.js');
const themeTrade = require('./utils/theme-trade.js');
const themePlans = require('./utils/theme-plans.js');
const playerOps = require('./utils/theme-player-ops.js');
const { loadStoryFont, handPara } = require('./utils/story-font.js'); const { storyFontUrl: STORY_FONT_URL } = require('../../utils/config.js');
const flowWalk = require('./utils/flow-walk.js'); /* xfer FLOW:边走边听 / 罗盘针 / 地图这一段 / 出发前读数 */ const playOverlays = require('./utils/play-hud-overlays.js'); const playTopbar = require('./utils/play-topbar.js'); const locOnce = require('./utils/play-location-once.js'); const { locHealth } = require('./utils/play-lazy.js'); /* r17 L23 c7-P2-3 定位中途失效 */ const { connectionFailure, unknownText, UNKNOWN_GAME_TEXT, UNKNOWN_ARRIVE_TEXT } = require('./utils/play-net-fail.js'); const playLook = require('./utils/play-look.js'); const playFly = require('./utils/play-fly.js'); const motionAsk = require('./utils/motion-ask.js'); /* parity2 出发前 + 开场路线飞越 */ const RM = require('./utils/reading-motion.js'); const motionK = () => { let k = 1; try { k = Number(getApp().globalData.motionScale); } catch (e) {} return k > 0 && k <= 50 ? k : 1; };   /* 慢放钩子(MOTION-POP 车道),线上恒为 1 */ const stageEvents = require('./utils/stage-events.js'); const { chapterEvents, feedbackTrack } = require('./utils/play-lazy.js'); /* r17-L04 章节层埋点 */ const playFeedback = require('./utils/play-feedback.js'); /* r17-L22 遇到问题 / 局后满意度 / 卡住与异常上报 */ const { perkOnlyOf } = require('./utils/perk-only.js'); const runStartMode = require('./utils/run-start-mode.js'); const evidenceKit = require('./utils/evidence-cards.js'); const streetKit = require('./utils/street-conditions.js'); /* r17-L33 弱网 / 断网 / 低电量 */ /* 故事流顶栏:罗盘⇄地图、背包、案件册、各站奖励 */
const feStoryGate = require('./utils/fe-story-gate.js'); const feVisit = require('./utils/fe-story-visit.js'); // 自由探索:只读已到访地点的章节
const { recordPressOrigin } = require('../../components/proto-pop/origin.js'); const chapterVideo = require('./chapter-video.js'); const packDetail = require('./utils/pack-detail.js'); const packTearSky = require('./utils/pack-tear-sky.js'); const menuOpen = require('./utils/menu-open.js'); const castPlay = require('./utils/cast-play.js'); const castMoments = require('./utils/cast-moments.js'); /* r17-L10 角色时刻 + 沿途语音 */ const storyContinuous = require('./utils/story-continuous.js'); /* STORY-FLOW 1211 连续故事 */ /* 角色 Cast v1:页边名字 / 起名 / 人物表 / 角色卡 / 行内选项 */
Page({
  ...chapterVideo.methods, ...storyContinuous.methods, ...kitCard.methods(), ...stagePops.methods(), ...castPlay.methods(req), ...castMoments.methods(req),
  enqueueDialogueToast(item, opts) {
    if (this.data.carol || (opts && (opts.isCarol || opts.carol)) || !this.data.cast || !this.data.cast.on) return null;
    if (this._castToastTimer) { clearTimeout(this._castToastTimer); this._castToastTimer = null; }
    let state = this.data.cast.toast;
    if (state && state.active && item && String(item.id || '') !== String(state.active.id || '')) {
      state = castPlay.advanceDialogueToast(state);
    }
    const next = castPlay.enqueueDialogueToast(state, item, opts);
    this.setData({ 'cast.toast': next });
    if (next && next.active) {
      this._castToastTimer = setTimeout(() => {
        this._castToastTimer = null;
        this.advanceDialogueToast();
      }, castPlay.DIALOGUE_TOAST_MS);
    }
    return next;
  },
  advanceDialogueToast() {
    if (this._castToastTimer) { clearTimeout(this._castToastTimer); this._castToastTimer = null; }
    if (this.data.carol || !this.data.cast || !this.data.cast.on) return null;
    const next = castPlay.advanceDialogueToast(this.data.cast.toast);
    this.setData({ 'cast.toast': next });
    if (next && next.active) {
      this._castToastTimer = setTimeout(() => {
        this._castToastTimer = null;
        this.advanceDialogueToast();
      }, castPlay.DIALOGUE_TOAST_MS);
    }
    return next;
  },
  ...journeyCheckRecovery.methods(req), ...actionReady.methods((d) => ready.warm(d, askContext)),
  onImgRenditionError(e) {
    imageUrl.onImgRenditionError.call(this, e);
    const ds = e?.currentTarget?.dataset;
    if (ds?.coverI == null || this._playDisposed) return;
    const row = this.data.chapterParas[ds.coverI];
    if (row?.pic && row.url === ds.raw && row.pic.src === ds.hero) this._picFailed('chapterParas[' + ds.coverI + ']', row);
  },
  ...r5PlayerRuntime.methods(),
  closeR5Verdict() {
    const ending = this._afterR5Verdict; this._afterR5Verdict = null;
    // 实玩评审 P0(《毕业清仓》第 6→7 站):判定屏收起后还要再点一下才回故事,看着像卡住。
    // 故事里的这一站已经玩完(readyForBase)时,点掉判定屏这一下就接着回故事 —— 通过到下一步只需一次点击。
    this.setData({ 'r5Verdict.show': false }, () => {
      if (ending) { ending(); return; }
      if (this.data.chapterFull && this.data.advancedPlay.show && this.data.playKit.readyForBase) this.continueStoryGame();
    });
  },
  ...themeBackpack.methods(req), ...coopHelp.methods(req),
  // UG-05..09 提示阶梯:非基础写入,走普通请求;JSON 体由服务端 @RequestBody 读取。
  ...playHelpPanel.methods((url, method, data) => {
    const json = { 'content-type': 'application/json' };
    switch (url) {
      case '/api/play/help': return req('/api/play/help', 'GET', data, undefined, true, 'act');
      case '/api/play/help/receipt': return req('/api/play/help/receipt', 'GET', data, undefined, true);
      case '/api/play/help/use': return req('/api/play/help/use', 'POST', data, json, true);
      case '/api/play/help/skip': return req('/api/play/help/skip', 'POST', data, json, true);
    }
    throw new Error('Unknown play help endpoint');
  }),
  /** UG-08:跳过已由服务端结算(0 分 + 辅助完成)。不放庆祝、不走 onComplete,收起任务页后重读服务端进度。 */
  _helpSkipped(nodeId, data) {
    this._stageEvent('stage_skip', nodeId); this._stageEvent('assisted_complete', nodeId, { via: 'skip' });   // CG-01-P2-9
    if (String((this.data.game || {}).nodeId) !== String(nodeId)) return this._helpSkipDone(nodeId, data);   // routes16 P1:玩法站跳过成功 = 与过关同一条收尾
    this.setData({ screen: '', 'helpPanel.show': false });
    this.loadData();
  },
  ...themeRecords.methods(req, true),
  openThemeRecordCard(e) { return this.openThemeResultCard({ currentTarget: { dataset: e.detail } }); },
  ...themeTrade.methods(req),
  ...themePlans.methods(req),
  ...playerOps.methods(req),
  ...playOverlays.methods(req, uuid4), ...playTopbar.methods(req), ...flowWalk.methods(), ...tiltKit.methods, ...storySky.methods, ...packTearSky.methods({ maxPx: TEAR_MAX_PX, donePct: TEAR_DONE_PCT, snap: TEAR_SNAP }), ...playLook.methods(), ...diceCover.methods(req), ...startWait.methods, ...diceRun.methods(req, { toast: cyToast }), ...dicePlain.methods(req, { toast: cyToast }), ...playOrder.methods, ...playQuiz.methods(req), ...anyPass.methods(req), ...motionAsk.methods(), ...playFly.methods(), ...stageEvents.methods(), ...chapterEvents.methods(), ...playFeedback.methods(), ...feedbackTrack.methods(), ...runStartMode.methods(), ...evidenceKit.methods(), ...locOnce.methods(), ...streetKit.methods, ...locHealth.methods(), ...feStoryGate.methods(req), ...xmasPlay.methods(),
  _routeState: normalizeRouteState(null),

  data: {
    mapBusy: false, badgeNextHeld: false,
    ...castPlay.data, ...castMoments.data, ...evidenceKit.data, ...stageEvents.data, ...playFeedback.data, ...runStartMode.data, ...playTopbar.data, ...flowWalk.data, ...tiltKit.data, ...storySky.data, ...perfFlags.data, ...playFly.data, ...playHelpPanel.data, ...diceRun.data, ...playOrder.data, ...playQuiz.data, ...kitCard.data, ...locOnce.data, ...stagePops.data,
    arrivalGuard: NO_GUARD,
    guardAppealView: null,
    communityPostWrite: false,
    ...r5PlayerRuntime.data,
    ...themeBackpack.data, ...coopHelp.data,
    ...themeRecords.data,
    ...playerOps.data,
    ...playOverlays.data,
    tagSheetShow: false,
    tagSheetItems: [],
    privacyGateShow: false,
    loading: true,
    reducedMotion: false,
    liteDevice: false,
    chrome: { actionTop: 54, actionRight: 12, contentTop: 100, sheetTop: 99, kitTop: 48, backMid: 70 },
    emptyTip: '', emptyKind: '',    // 空态:'' 无 / missing 缺场次参数(重试无效) / error 加载失败 / signup 未报名 / empty 无打卡点
    timeBanner: '',                 // 非阻断横幅:活动未开始/已结束(仍可看足迹)
    isPreview: false,           // 预览态:fabu 创作器经 EventChannel 喂数据,屏蔽所有写接口/GPS
    isMock: false,              // 本机演示态:用假数据看玩家 UI,不显示创作器控件
    activityId: '',
    topicId: '',
    mode: 1, modeLabel: '城市定向',
    routeNotice: '', routeRefreshing: false, journeyAttributes: [],
    screen: '',                 // '' | intro | gameLaunch | gamePlay
    gpsOk: false, gpsLowAcc: false, gpsHint: '开始后可开启定位，也可扫码到达', nearNodeId: null,
    // 底部运行栈三态(Figma 3957:12602 / 3962:14212 / 3962:14341)。
    // idle = 进了地图但还没按「开始」;running / paused 跟着 _sessionClock 走,不另存一份真值。
    runState: 'idle',
    runHoldLeft: 0,         // 长按结束时还没完成的站数(>0 才在按住时提示)
    runHoldPct: 0,          // 主键长按结束的进度环 0–100
    chapterCount: 0,   // 本主题章节数(开始前读数)
    snapActive: false,   // L01-132 离屏画布 #snapcv 只在绘制队列有活时挂载
    searchPlaces: [],   // 顶部输入地址的候选,见 _searchPlaces
    // 自由探索选章弹窗:切换章节=先选章(cur=当前章下标),选完地点卡只出该章的点
    chapterPick: { show: false, cur: 0, states: [], acts: [] },
    // 章节内容全屏态(Figma 3963:14970):一次一段、居中,滚动时按距屏心远近算 scale/opacity/blur
    kitReady: false, kitGrace: false, routeCopy: false, routeCopyAt: '', bootHold: true, paraLimit: PARA_STEP, chapterFull: false, chapterParas: [], chapterPrior: [], narrKey: '', readSkip: false, chEnter: '', chShift: 0, chRide: false, routeInFlow: false, heroBox: { show: false, on: false, url: '', cap: '' }, leavePop: { show: false, keep: false, acts: [{ text: '留在故事里', value: 0, ghost: true }, { text: '回到主题', value: 1 }] },
    paperCurlB: '0.000', paperCurlBs: '0.350', paperCurlT: '0.000', paperCurlTs: '0.350', paperLift: '0.000',
    // 相册(2026-09-24 用户):故事流里一条一直滚动的圆角照片带,点开是白底全屏(3D 弯折卡 + 彩光 + 倒影)
    album: { show: false, cur: 0, title: '', images: [] },
    // 开场页(原型 game-intro,2026-09-24):故事主题开局先看这一页,这一局只看一次
    storyIntro: { show: false },
    // 初始状态页(原型 statsIntro):建档交上去之后,「带着这些,开始这一生」
    startState: { show: false, rows: [] },
    // 故事流左上角罗盘上的距离读数(到下一站),复用 _distText。
    storyDistText: '',
    // 当前生效的氛围(mood 块给的);'' = 这一段没被标记过,沿用章节自己的配色。
    // 思维阁:玩家已经得到的念头与进度(右上角菜单里那一行)
    storyThoughts: [],
    chapterGameAnchor: '',
    kitFitId: '', kitFitPx: 0,   // 故事流里卡高过「顶栏下沿 → 底部渐隐」时,卡中段压到多高(utils/kit-aim.js liftAction)
    storyMap: false,     // 故事流左上角罗盘点开的小地图(2026-09-23 裁决:罗盘 = 地图切换)
    storyMapCenter: null,
    storyChat: false,    // 终章反转:读到反转块后整章翻成对话框(正文 = 「我」发出去的消息)        // 越往后越不正常:此刻正闪的那一段(chapterParas 的 i)
    chapterGate: { show: false, number: 1, total: 1, title: '', subtitle: '', faces: [], endInfo: null, info: {} },
    // 导航态顶部条的第二行。⚠️ 全部是「预计」:没有导航 SDK,只能按直线距离 + 步行速度估。
    navMeta: { km: '0.0', dur: '—', eta: '—' },
    chapter: { idxLabel: '第一章', name: '', description: '', cover: '', mileage: '', timeText: '', atmospherePreset: 'DEFAULT', atmosphereClass: 'atmosphere--default' },
    previewEnding: { show: false, list: [], idx: 0 },
    bootStage: '',   // 开局「开机」动画的阶段(on/line/open/fade),空 = 不显示   // W-15 试玩末尾的结局卡(只在预览出现)
    chapterCards: [], /* 横滑章节卡(buildChapterCards) */ lookClass: themeLook.lookClass(null), lookTransition: themeLook.resolveTransition(null), /* 主题画面风格(/api/play/nodes 的 look) */
    // mode2(自由探索)首屏:卡包 → 六宫格。动画标志位只驱动 WXSS class,不参与业务判定。
    // 四拍:② 蓄力(摇+压暗) → ③ 横撕(封口条扯走+爆炸) → ④ 发牌(逐张飞出) → 空袋下沉。
    // 奖励掉落卡:带服务端稳定 ID(badgeCode),可跳到徽章墙回读,不是一闪而过的 toast
    rewardDrop: { show: false, text: '', badges: [] },
    ringSegs: [],                 // 已核销环:等分间断条,一家一条,核销一家亮一条(见 _ringSegs)
    topicName: '', topicAiGenerated: false, // 卡包印刷用:一章一商家后 chapter.name 只是第一章,不能拿它当主题名
    themeBgmOn: true,             // 「音频」:旁白 + 主题配乐 + 章节配乐片段 + 站点配乐
    chapterVideoMuted: true,      // F06 章节视频静音自动播放;玩家点「开声音」才出声
    stationRole: null,            // F05 站点卡角色卡:{ nodeId, view } —— view 原样是 encounter 的 roleView
    topicCover: '',               // 卡包首屏底图:主题长图,虚化后铺底(没有就退回 chapter.cover)
    topicDesc: '',                // 通行证首屏那段简介:同理,chapters[0].description 讲的是第一家店的事;开头的【★★ 电影剧情 · …】营销标签在两处 setData 里剥掉(routes16 二轮)
    seatTiles: [], storyGate: false, storyUnlocked: 0, storyTotal: 0, feText: feVisit.viewText(), storyOffline: false, storyExpired: false, visitBusyId: null, packOpen: false, dealFly: 0, dealLand: 0, packShake: false, packBurst: false,
    // 点卡 hero 层:show 挂节点,open 驱动过渡(先 show 再下一帧 open,过渡才有起点)
    hero: { show: false, open: false, node: { gameMeta: [] }, style: '', bodyTop: 0, ry: 0, spun: false, turned: false, sx: 0, ss: '1', faded: false, collapsed: false },
    // 店铺分身对话(自由探索卡片详情 → 点店铺卡)。started 一旦为真,居中的大字问候让位给消息流。
    shopNpc: { show: false, open: false, name: '', greeting: '', started: false, msgs: [], input: '', thinking: false, thinkPhase: 0, nodeId: 0, ry: 0, recording: false, voiceId: 0 },
    // 章节剧情全屏故事流(自由探索卡片详情 → 点大卡片)。lines 逐行显形,不是整段一次淡入。
    chapStory: { show: false, open: false, title: '', lines: [], audio: '', audioDur: '', playing: false, barAway: false },
    // 升级2/3:俱乐部角色卡(首入弹一次) + 同行者榜 sheet
    myRole: null,
    roleCard: { show: false, code: '', name: '', iconName: 'star', desc: '', skill: '', confirmed: false },
    gameModule: {
      enabled: false, loading: false, error: '', sheetShow: false,
      sessionId: 0, activityId: 0, status: '', revision: 0, snapshotAt: '',
      stale: false,
      canSubmitTask: false,
      role: { code: '', name: '' }, nodes: [], teamActions: [], story: { visibleVariables: [], ending: null },
      write: { status: 'idle', requestId: '', message: '', canRetry: false },
    },
    board: { show: false, loading: false, list: [], me: null },
    packDim: false, packTear: false, packSink: false, headIn: false,
    // 拖拽撕开:tearPct 是撕口进度(0-100),两个 style 串由 _applyTear 统一算,
    // 只在拖拽路径非空 —— tap 路径全程为 '',不会跟 fxRip/fxMouth 动画打架。
    tearPct: 0, packGrab: false, packSnap: false, packTorn: false,
    tearSealStyle: '', tearMouthStyle: '',
    // 爆炸的粒子/光条是数据驱动的(WXML 不能生成元素),开包那一刻才建,收场即清空。
    blastRays: [], blastShards: [], measuring: false,
    tileH: 0,                     // 瓦片行高:按剩余高度等分,4 家竖版大卡 / 6 家近方卡
    nodes: [], total: 0, merchantCount: 0, merchantDoneCount: 0, perkOnlyTopic: false, doneCount: 0, allDone: false, topicCompleted: false,
    remainingGameCount: 0, canContinueGames: false,
    fmNodes: [], fmPolyline: [], fmTrail: [], fmTeamPins: [], teamRail: [], teamFollowKey: '', teamConsent: { show: false, share: false }, routeCard: { on: false, ready: false }, routeMap: { points: [], lines: [], subkey: '', layerStyle: 1, tone: '', palette: '' }, fmPlayer: null, fmCenter: { lat: 31.2304, lng: 121.4737 },
    fmSubkey: MAP_DARK.subkey, fmLayerStyle: MAP_DARK.layerStyle, /* 2026-11-14 owner:左上雷达与另两张图一样跟主题外观 */ fmTone: '', fmPalette: '', fmStyleReady: !mapStyleConfigured(), // S9 暗色底图预留,见上方 MAP_DARK 注释

    nextNode: null,
    sheet: { show: false, node: null, continueText: '前往下一站' }, sheetShown: null, /* 细节打磨 G4:距离 / 步行分钟滚上去用的显示值 */
    advancedPlay: { show: false, node: null },
    // 节点任务
    game: {}, answerInput: '', answerSel: '',
    preference: {
      loading: false, error: '', steps: [], stepIndex: 0, choices: {}, inheritedTags: [],
      answerHere: false, submitting: false, result: null, pendingTag: null,
      tagDisclosure: null, progress: null, availableTagValues: []
    },
    newLifeOS: {
      loading: false, show: false, tags: [], resultCards: [], mapAnchors: [], mapNodes: [],
      actions7Days: [], actions30Days: []
    },
    scanning: false, photoTaken: false, gRight: null, gWrong: false, gNetErr: '', gNetRetryable: false, gRetryType: '', gWriteUnknown: false, shownHints: [],
    canHint: false, canReveal: false, hintLabel: '1/2', revealed: false, wrongCount: 0, hintUnlocking: false,
    puzzleScoreCap: 100,
    // v5.1/v5.2 新玩法(Figma 组件库 v5.1 node 45:248):kit 由服务端在节点上下发,没下发就整块不存在
    playKit: { show: false, kit: null },
    // R14 旅程检定(入口在 encounter.allowedActions,不在 playKit):题面 + 回执 + 请求态
    journeyCheck: {
      show: false, loading: false, error: '', nodeId: 0,
      checkId: '', skill: '', tier: '', mods: [], advantage: false, disadvantage: false,
      receipt: null,
    },
    // 反馈
    flyScore: false, flyText: '',
    medal: { show: false }, couponToast: false, couponText: '', couponBurst: [],
    // 前往中陪伴态(mode2 专属):方向箭头 + 底部陪伴条 + 50%/90% 路程各一句途中 NPC 气泡
    nav: { active: false, targetNodeId: null, targetName: '', remainM: 0, totalM: 0, hit50: false, hit90: false },
    navBubble: { show: false, text: '' },
    // P1 俱乐部带领(club 场次:集合屏→队长发车→章节放行;3~5s 轮询 team-progress)
    lead: { exists: false, status: 0, isLeader: false, freeEntry: false, arrived: 0, total: 0, meArrived: false, chapterName: '', broadcast: '', members: [] },
    leadLoadError: false,
    // 手记
    /* 半屏进场用的开关(原型 .sheet 的 @keyframes up 在这儿是 transition)。 */
    sceneIn: false,
    showJournal: false, journalMulti: false, journalCards: [], sessionToolsOpen: false,
    /* 自由探索有两种看法(2026-09-10 用户裁决):这一页默认是卡包,
       点「N 家商户」旁边那枚地图钮换成地图模式(原型 x-run)。同一批商户,两种排布。 */
    // 2026-09-22 地图模式已删,本字段恒 false;它还留着只因为 .fx / .pbar 的 wx:if 仍引用,
    // 那两行归城市定向那条线收口(见 PR 说明),不在本次删除范围内。
    sceneStack: [], sceneCurrent: null, sceneConfirm: { show: false, action: null, pending: null },
    // 剧情两段式的第二段(全屏叙事页)。内容由 openStory 从既有节点数据取,不新增接口。
    story: { show: false, title: '', step: '', cover: '', text: '' },
    // P0 碎片翻卡(mode2 完成节点即翻出该节点碎片)
    frag: { show: false, text: '', step: '' },
    // M2 夜间提示(自玩 22:00–06:00):后端回执带 nightWarning 时在完成结果时刻出一句
    nightHint: false,
    // Wave2: 走廊叙事字幕 / 半高线索抽屉 / 错答微冷却 / 30 秒扣放仪式
    corridorCue: { show: false, speaker: '', text: '' },
    clueDrawer: { show: false },
    mistakeCooldown: { left: 0, pct: 0 },
    faceDown: { show: false, active: false, done: false, left: 30, total: 30, title: '', hint: '', fallbackMode: false },
    // 通关
    showFinish: false, celebrationEvent: '', finishScore: 0, finishPuzzleScore: 0, finishPuzzleCount: 0, finishPuzzleBest: 0,
    finishMedals: 0, finishMedalList: [], finishAchievements: [], finishDateLabel: '', medalScreen: { show: false, items: [], title: '', sub: '', stats: [], record: null }, finishSnap: '', finishSnapError: false, finishPhotos: [], canReplayJournal: false,
    branchPath: [],
    finishRouteRecommendation: null, finishLoop: null,
    finishPassOffer: null,
    finishResult: null, finishRecap: [],
    voucher: { show: false },
    ticket: { show: false, url: '', code: '', loading: false, expiresAt: 0 },
    // B 通关轨迹回顾层(2D):只连已完成节点、按真实走法排序,渐进描线 + 成就气泡。
    reviewElapsed: '', reviewDistance: '',
    // C 结束分享:主视觉徽章 + 里程碑轴。两者都可能为 null,对应「没拿到徽章」「累计数取不到」,
    // 此时各自整块不渲染 —— 不摆假数据(任务书硬要求)。
    milestone: null, stageEnd: null,
    // 终章结局信(mode2)
    ending: { show: false, opener: '', fragments: [] }, endingError: false,
    // 音频播放
    audioPlaying: false, audioLoading: false, audioError: '', audioNodeId: null,
    // FE-19 入场码(玩家出动态码,商家/俱乐部扫核销);regId 由票夹带入,无则不显 fab
    regId: ''
  },

  // 隐私授权闸:app.js 优先调这里(真弹窗),没有这个方法的页面才回退到 /pages/privacy 路由页。
  showPrivacyGate() {
    this.setData({ privacyGateShow: true });
  },
  onPrivacyGateSettled() {
    this.setData({ privacyGateShow: false });
  },

  onReady() {
    if (this._restartRejected) return;
    // 首屏画完预取背包、面板和宠物游戏。预取失败时由点击入口重试。
    if (require.async && !this.data.carol) require.async('../../subpackagePass/play/utils/theme-backpack-ops.js').catch(() => {});
  },
  onLoad(options) {
    app._playRenderer = this.renderer || '未读到';
    switch (this.renderer) {
      case 'webview': console.info('[play-renderer] webview'); break;
      case 'skyline': console.info('[play-renderer] skyline'); break;
      default: console.info('[play-renderer] unknown');
    }
    if (options?.playRecovery || app._playRestart) {
      this._restartRun = require('./utils/play-restart.js').enter(app, wx, options || {});
      if (!this._restartRun) { this._restartRejected = true; return; }
      options = this._restartRun.options;
    }
    playBoot.boot(this); this._skyBoot(); if (this._enterNote()) this._enterStart(); /* 从票夹演着进来:先盖上交接那张图,再做别的 */ this._packSkyInit(); if (require.async) require.async('../playkit/utils/play-memory.js').then((m) => m.install(), () => {}); /* BUG-17 内存告警(playkit 分包,不占本包) */ this._offNet = getApp().networkStatus && getApp().networkStatus.subscribe((off) => { this._netTypeOff = !!off;
      if (off && typeof this._clearDiceReview === 'function') this._clearDiceReview();
      if (off) diceLead.revoke(this);
      if (!!off !== !!this.data.netOff) this.setData({ netOff: !!off }); if (!off) { this._routeCopyBack(true); diceEntry.flush(this, req); } this._netBack(off); }); this._netOk = () => this._routeCopyBack(); playNetOk = this._netOk;   // routes16 N4:本页不挂 cy-nav-bar,离线条自己订(play-topbar.wxml)
    walkingSync.ensureAudioPlaysInSilentMode(wx); try { require('./utils/play-storage-budget.js').evict(wx, { activityId: options && options.activityId, topicId: options && options.topicId }); } catch (e) {}   // r17 L23 c7-I-1 本机缓存超预算先清别的局
    this._armSystemUiCover(); // L01-011:相机 / 扫码 / 预览等短系统界面之后的 onHide 不再写服务端暂停快照
    loadStoryFont(STORY_FONT_URL); /* P-60:故事流手写体(未配置 / 失败时 .cy-story-hand 回落系统字体) */ this._initTopbar(); /* 左上角上次选的显示(罗盘 / 地图) */
    this._playOwner = this._playMember();
    this._playLoginContext = this._capturePlayLoginContext();
    this._playDisposed = false;
    this._wrapToolsSwitch();
    options = options || {};
    this._byTicket = options.entry === 'ticket';
    this._entryTopicName = options.topicName ? safeDecode(options.topicName) : '';
    this._routeState = normalizeRouteState(null);
    const win = (wx.getWindowInfo && wx.getWindowInfo()) || wx.getSystemInfoSync();
    const menu = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    this._entryLayer = options.layer === 'scoring' ? String(options.sessionId || '*') : ''; // 我的申诉点一行:落到本局成绩全屏层
    // M2 自玩:onLoad 收 topicId||activityId(自玩会话走 topicId,场次会话走 activityId)
    this._soundMember = this._playMember(); const sound = soundPrefs.read(this._soundMember);   // 背景音乐 / 旁白:按账号的本机偏好
    if (options.entry === 'ticket' && xmasPlay.isCarol(options.topicId) && sound.voiceOn && typeof getCurrentPages === 'function') {
      // navigateTo 的 success 可能晚于新页 onReady，首章同步取上一页的开场状态。
      const stack = getCurrentPages(), wallet = stack[stack.length - 2];
      this._carolLead = !!(wallet && wallet._playedIntro && wallet._walletOwner === this._soundMember);
    }
    // L01-055:首帧前的三次 setData 合成一次
    this.setData({
      introSteps: flowWalk.introStepsUnseen(),   // c1-IMPROVE-2
      imgCtx: Object.assign(imageUrl.wxsContext(), { dpr: stillScale() }),   // 站点/章节/剧情/完成页配图按槽位出缩略图(img.wxs fit);按屏幕真实倍数,低内存的手机 ≤2 倍
      chrome: kitHeadChrome(resolveMenuChrome(win, menu), win, menu),
      activityId: options.activityId || '',
      topicId: options.topicId || '',
      regId: options.registrationId || options.regId || '',
      reducedMotion: readReducedMotion(),
      readingBig: readReadingBig(),   // 大字号:本机偏好,首帧就带上(原型 #ph.big 常驻)
      liteDevice: playLook.readLiteDevice(),
      // 背景音乐 / 旁白是按账号的本机偏好,跨局记住(旧 play.narrationOn / play.bgmOn 首次播种音乐开关)
      themeBgmOn: sound.musicOn,
      gridSize: (win.windowWidth || 375) * (750 - 2 * 58 - 2 * 4) / 2250, // 正文两侧各 58rpx，两条 4rpx 缝
    });
    if (this._carolLead) this._narration().reveal([this._leadClip(options.topicId)]);
    if (options.mock && app.isDevEnv && app.isDevEnv()) {
      this.setData({
        isMock: true,
        isPreview: false,
      });
      // L01-066:演示数据只在开发版 mock 入口用,单独成文件按需 require,生产页面体不再夹着 60 行假站点
      this.applyPreviewData(require('./dev/mock-play-data.js').buildMockPlayData(options.mock));
      return;
    }
    // 隔离预览态(?preview=1):不走后端拉数、屏蔽写接口与 GPS,由调用方 applyPreviewData 喂数据(截图脚本用)。
    // L03-049 业主默认 B:编辑器的未保存草稿预览已删,这里不再监听 EventChannel 的 previewData。
    if (options.preview) {
      this.setData({
        isPreview: true,
        isMock: false,
        loading: false, emptyTip: '暂无预览数据', emptyKind: 'preview',
      });
      // 章节预览先于玩家页入栈时，由本次导航的通道补交一次。
      const channel = this.getOpenerEventChannel && this.getOpenerEventChannel();
      if (channel && channel.once) {
        const receive = d => {
          this._offChapterPreview = null;
          if (this._playDisposed || !this.data.isPreview || !d || !d.startStory) return;
          if (d.castConfig) this._castSet(this._rememberCast('', d.castConfig));
          this.applyPreviewData(d);
        };
        this._offChapterPreview = () => { channel.off('storyChapter', receive); this._offChapterPreview = null; };
        channel.once('storyChapter', receive);
      }
      return;
    }
    this._pendingInviteCode = String((options.inviteCode) || '').trim();
    if (this._pendingInviteCode) this._consumeInviteCode().then((current) => { if (current) this.loadData(true); });
    else this.loadData(true);
  },

  _consumeInviteCode() {
    if (!this._isPlayAccountCurrent()) return Promise.resolve(false);
    const code = this._pendingInviteCode;
    if (!code) return Promise.resolve(false);
    this._pendingInviteCode = '';
    const that = this;
    const activityId = String(this.data.activityId || '');
    const topicId = String(this.data.topicId || '');
    const sequence = this._inviteJoinSequence = (this._inviteJoinSequence || 0) + 1;
    return new Promise((resolve) => {
      let settled = false;
      const isCurrent = () => !settled && that._isPlayAccountCurrent()
        && sequence === that._inviteJoinSequence
        && activityId === String(that.data.activityId || '')
        && topicId === String(that.data.topicId || '');
      const finish = () => { const current = isCurrent(); settled = true; resolve(current); };
      app.sendRequest({
        hideLoading: true,
        url: '/api/circle-theme/session/join',
        method: 'POST',
        data: JSON.stringify({ inviteCode: code }),
        header: { 'Content-Type': 'application/json' },
        success(res) {
          if (!isCurrent()) { finish(); return; }
          if (res && (res.code == 200 || res.code == '200')) {
            const sessionId = res.data && res.data.id;
            if (sessionId && topicId) {
              const memberId = that._boundPlayOwner();
              const key = memberId === null || memberId === undefined || memberId === ''
                ? '' : 'circle_session_m' + memberId + '_t' + topicId;
              try {
                wx.removeStorageSync('circle_session_' + topicId);
                if (key) wx.setStorageSync(key, sessionId);
              } catch (e) {}
            }
          } else {
            cyToast((res && res.msg) || '无法加入同行探索');
          }
          finish();
        },
        successStatusAbnormal(res) { if (isCurrent()) cyToast((res && res.msg) || '无法加入同行探索'); finish(); },
        fail() { if (isCurrent()) cyToast('无法加入同行探索'); finish(); },
      });
    });
  },
  _playMember() { return String((app.getUserID && app.getUserID()) || ''); },
  _capturePlayLoginContext() {
    // 只认登录代次(登出/换号才前进):灰度开关重拉、401 静默续期换 token 仍是同一账号,
    // 拿它们当换号会让在途回包全被丢弃,首屏永远停在 loading(真机票夹进游戏黑屏)。
    return { generation: String(app._loginEpoch || 0) };
  },
  /** 高级玩法组件句柄;页面未挂 selectComponent(预渲染/桩)时按「无组件」处理。 */
  _advancedGameComponent() {
    return typeof this.selectComponent === 'function' ? this.selectComponent('#advancedGame') : null;
  },
  /** r17-L07(c5 P0-2):到站成功 / 玩法行进入一屏内时预发本站 /advanced/start(组件 prefetch 自己判计时玩法、待确认原请求、账号)。
   *  原来要等「滑停 → 量位置 → 外观过场 → 请求」串行走完,玩法卡约 5s 才出来。 */
  _prefetchKit(nodeId) {
    if (this.data.isPreview || this.data.isMock || this._playDisposed || !this._isPlayAccountCurrent()) return;
    const node = this._nodeById(Number(nodeId));
    if (!node || !node.hasAdvanced || node.done) return;
    const active = this.data.advancedPlay || {};
    if (active.show && active.node && String(active.node.nodeId) === String(node.nodeId)) return;
    this._quizPics(node);   // 照片题：看得见这一站的卡，图先取好
    const game = this._advancedGameComponent();
    if (game && typeof game.prefetch === 'function') game.prefetch(node);
  },
  /** 本页归属账号:首次使用时绑定(onLoad 已绑;直接调用方法的场景在捕获上下文前补绑)。
   *  L01-014:访客进页时记成 ''。在本页登录后,下一次取归属必须接上新用户,不能停在空账号。 */
  _boundPlayOwner() {
    if (this._playOwner === undefined) this._playOwner = this._playMember();
    if (!this._playLoginContext) this._playLoginContext = this._capturePlayLoginContext();
    if (this._adoptFirstLogin() && !this._themeHidden) this._reloadAfterGuestLogin();
    return this._playOwner;
  },
  _reloadAfterGuestLogin() {
    this._guestLoginNeedsReload = false;
    if (this._guestLoginReloading || this._playDisposed || !this.data || this.data.isPreview || this.data.isMock) return;
    if (typeof this.reloadPlay !== 'function') return;
    this._guestLoginReloading = true;
    try { this.reloadPlay(); } finally { this._guestLoginReloading = false; }
  },
  /** L01-011:相机、扫码、选图、预览、地图、设置、授权都会盖住本页并触发 onHide。盖着的时候不算离开。 */
  _armSystemUiCover() {
    if (this._systemUiRestore || typeof wx === 'undefined' || !wx) return;
    const page = this;
    const names = ['scanCode', 'chooseImage', 'chooseMedia', 'previewImage', 'previewMedia', 'openLocation', 'openSetting', 'authorize', 'showModal', 'showActionSheet'];
    const restore = [];
    names.forEach((name) => {
      const original = wx[name];
      if (typeof original !== 'function') return;
      const wrapped = function (options) {
        page._systemUiEpoch = (page._systemUiEpoch || 0) + 1;
        page._systemUiCover = (page._systemUiCover || 0) + 1;
        let ended = false;
        const end = () => {
          if (ended) return;
          ended = true;
          page._systemUiCover = Math.max(0, (page._systemUiCover || 1) - 1);
        };
        let opts = options;
        if (options && typeof options === 'object') {
          const userComplete = options.complete;
          opts = Object.assign({}, options, {
            complete(res) {
              try {
                if (typeof userComplete === 'function') return userComplete.call(this, res);
              } finally { end(); }
            },
          });
        }
        try {
          const result = original.call(wx, opts);
          if (result && typeof result.then === 'function') result.then(end, end);
          else if (!options || typeof options !== 'object') end();
          return result;
        } catch (error) {
          end();
          throw error;
        }
      };
      try {
        wx[name] = wrapped;
        restore.push(() => { if (wx[name] === wrapped) wx[name] = original; });
      } catch (e) {}
    });
    this._systemUiRestore = restore;
  },
  /** L01-014(业主 2026-11-24 默认 A):访客(进页时没有账号)在本页第一次登录 = 同一个人首次绑定,不当换号。
   *  访客没有会话可清,登录不推进登录代次;代次变了说明中间登出 / 换过号,照旧按换号处理。返回 true 表示刚绑定,调用方整页重读。 */
  _adoptFirstLogin() {
    if (this._playOwner !== '' || this._playDisposed) return false;
    const member = this._playMember();
    if (!member || !this._playLoginContext) return false;
    if (this._playLoginContext.generation !== this._capturePlayLoginContext().generation) return false;
    this._playOwner = member;
    this._guestLoginNeedsReload = true;
    return true;
  },
  /** 页面未卸载(_playDisposed 为唯一卸载标记)且仍是进页时的账号。 */
  _isPlayAccountCurrent() {
    const owner = this._boundPlayOwner(), current = this._capturePlayLoginContext();
    return !this._playDisposed && owner === this._playMember()
      && this._playLoginContext.generation === current.generation;
  },
  onShow() {
    if (this._restartRejected) return;
    if (typeof this._checkDiceReview === 'function') this._checkDiceReview();
    if (this.data.chapterFull) this._tiltStart(); if (this._imgSleep) this._imgSleep(false); this._readBattery();   // AUDIT-PLAY 2.3:回前台接着听陀螺仪
    this._systemUiCover = 0; // 短系统界面已经关掉,下一回 onHide 按当时是否还盖着判断
    this._fbPlayShow();   // r17-L22 在屏计时 + 网络失败上下文
    if (this.data.navMap) this._startHeading(); /* 地图档回到前台继续跟朝向 */
    // L01-014:访客在本页(或从本页去的登录页)第一次登录,先认作首次绑定,下面整页重读。
    // 登录若发生在隐藏期间,归属已经接上,回来仍要重读一次。
    const firstLogin = this._adoptFirstLogin() || !!this._guestLoginNeedsReload;
    this._guestLoginNeedsReload = false;
    // 只看账号是否已切换(卸载态由各回调自己的 _isPlayAccountCurrent 挡)
    if (this._playOwner !== undefined && this._playOwner !== this._playMember()) {
      this._stopLeadPoll(); this._stopTracking(); audioSession.pauseAll(); audioSession.releaseAwake();
      wx.reLaunch({ url: '/pages/index/index' });
      return;
    }
    diceEntry.flush(this, req);
    // 回前台(锁屏回来、拍照 / 扫码 / 裁剪页回来、看完一段别处的内容):把 onHide 时正在响的那几路原样续上 ——
    // 站点配乐、主题配乐、讲到一半的旁白。原来只硬拉主题配乐:站点配乐那时不出声,主题配乐反而顶上来。
    audioSession.resumeAll(); if (this._storyNarration) this._storyNarration.sync();   // 2026-12-14 业主:旁白在后台播放器上,先对一遍悬浮窗 / 锁屏上的暂停、继续、关闭
    /* D-68:被动进后台时并没有停表(见 onHide);只有「用户自己按过暂停」或「恢复态待确认」才保持停表。 */
    if (this._runStarted && this._sessionClock && this._sessionClock.isPaused()
      && !this._userPaused && !this._restoredRun) this._sessionClock.resume();
    this.restoreGuardAppeal();
    this._syncCommunityEntry();
    this._themeHidden = false;
    if (this._quizNow?.up && !this._quizNow.fold && !this._quizNow.done) this._quizWatch?.(this._quizNow);
    this._resumeStoryMoments(); diceEntry.panel(this, req); this._startThemePoll(); if (this.data.lead && this.data.lead.exists && !this.data.lead.ended) this._startLeadPoll();   // AU-B1:锁屏回来把带领场轮询续上,「等待放行」才会走
    if (this.data.gpsOk && !this.data.allDone && this.data.runState !== 'paused') this.watchLocation();
    else if (this._locAsked && !this.data.gpsOk && !this.data.isPreview && !this.data.isMock) this._recheckLocationSetting();   // E-C5 回前台:系统里已开启就静默定位
    if (this._teamTrail && this._watching) this._teamTrail.start();
    if (this._teamPatchPending) { this._teamPatchPending = false; this._applyTeams(this._teams); }
    this._flushTrail(true);
    this._startZeroHpTimer(); if (this._resumeFaceDownRitual) this._resumeFaceDownRitual();   // AU-B2
    if (this.data.chapterFull && !this.data.chapterGate.show) { this.measureChapter(); if (this._resumeFlow) this._resumeFlow(); }
    else if (this.data.chapStory.show) this._startStoryDust();
    if (this.data.chapterFull) audioSession.keepAwake('chapterFull', true);
    if (this.data.chapStory.show) audioSession.keepAwake('chapStory', true); if (this.data.nav && this.data.nav.active) this._lvAwake(true);
    if (this.data.shopNpc && this.data.shopNpc.show && this.data.shopNpc.open) this._startNpcFigure();   // L01-079 回前台续上分身呼吸
    this._resetPackFx();   // onHide 清掉定时器后,四拍/拖拽的中间态标志必须归零,否则包把自己挡死
    // L01-002:扫码 / 拍照 / 预览 / 锁屏这类不离开本页的短暂切后台,回来不再整页重读(写操作自己会按回执刷新);
    // 离开过本页、隐藏够久、切走时正有一轮加载被打断、或有商家页交回的待开玩法,才整页重读。
    const hidden = this._playReloadOnShow; this._playReloadOnShow = null;
    if (hidden && !hidden.leftPage && this._carolCinema && this._carolCinema.current() && this._storyNarration) this._storyNarration.resumeHidden();
    if (hidden && !hidden.leftPage && Date.now() - hidden.at < PLAY_RELOAD_AFTER_HIDE_MS
      && this.data.chapterFull && !this.data.chapterGate.show && !this._chfullCovered()
      && this._storyNarration && typeof this._storyNarration.resume === 'function') {
      this._storyNarration.resumeHidden();   // 只续切后台时停下的(拿不到后台播放器时);悬浮窗 / 边走边听里按的暂停不顶回来
    }
    // r17-L21 自检 8:隐藏期间(相机 / 扫码)网回来了,订阅里的重读被 _themeHidden 挡掉 —— 还在看离线副本、网络又不是 none,回来就重读
    const routeCopyStale = !!this._routeOfflineCopy && !this._netTypeOff;
    const reloadDue = routeCopyStale || (hidden ? (this.data.loading || hidden.leftPage || hidden.interrupted || !!this._pendingStartNode
      || Date.now() - hidden.at >= PLAY_RELOAD_AFTER_HIDE_MS) : !this.data.loading);
    if (firstLogin && !this.data.isPreview && !this.data.isMock) this.reloadPlay();
    else if (!this.data.isPreview && !this.data.isMock && (this.data.activityId || this.data.topicId) && reloadDue) this.loadData(false);
    else this._consumePendingStart();
  },
  /** 商家页交回来的玩法:等本页重读落定再开(见 merchant/index.js _handoffToPlayHost)。null 撤销排队。 */
  queueStartGame(node) { this._pendingStartNode = node || null; },
  _consumePendingStart() {
    const pending = this._pendingStartNode;
    if (!pending) return;
    this._pendingStartNode = null;
    const fresh = this._nodeById(pending.nodeId);
    // 商家页只在已进店时交接;重读回来的节点若还没带上进店事实,以交接时的为准
    this.startGame(Object.assign({}, pending, fresh || {}, { arrived: true }));
  },

  // M2 会话参数:活动会话带 activityId,自玩会话带 topicId(后端二选一,活动优先)
  _sessionParams() { return this.data.activityId ? { activityId: this.data.activityId } : { topicId: this.data.topicId }; },
  /** 会话归属比较键:id 统一按字符串比,/nodes 回包把 '31' 写回成 31 不算换了场次。 */
  _sessionKey(params) {
    const p = params || this._sessionParams();
    return p.activityId ? 'a:' + String(p.activityId) : 't:' + String(p.topicId == null ? '' : p.topicId);
  },
  _ensureRouteActionStore() {
    const owner = this._boundPlayOwner();
    const scope = [owner, this._sessionKey(), String((this._routeState || {}).sessionId || '')];
    const scopeKey = JSON.stringify(scope);
    if (this._routeActionsScope !== scopeKey) {
      this._routeActionsScope = scopeKey;
      // 非登录预渲染没有持久账号身份；真实写仍由服务端拒绝。
      this._routeActions = owner ? scopedRouteActionStore(scope, wx) : createRouteActionStore();
    }
    return this._routeActions;
  },
  _routeWritePayload(kind, nodeId, payload) {
    const owner = this._boundPlayOwner();
    this._ensureRouteActionStore();
    const basic = BASIC_ROUTE_KINDS.includes(kind);
    if (!basic && !this._otherRouteActions) this._otherRouteActions = createRouteActionStore();
    const store = basic ? this._routeActions : this._otherRouteActions;
    const body = store.payload(kind, nodeId, this._routeState, Object.assign({}, this._sessionParams(), { nodeId }, payload || {}));
    // L01-001:记下这条基础意图落在哪个作用域的存储里;局号从 '' 变成 N 后,回读与结清仍找原存储,不在新作用域里凭空造意图。
    if (basic) (this._basicIntentHomes || (this._basicIntentHomes = {}))[kind + ':' + String(nodeId)] = { store, owner, sessionKey: this._sessionKey() };
    const sessionKey = this._sessionKey(), runtime = String((this._routeState || {}).sessionId || '');
    Object.defineProperty(body, '_intentOwner', { value: owner });
    Object.defineProperty(body, '_intentCurrent', { value: () => this._isPlayAccountCurrent()
      && sessionKey === this._sessionKey() && runtime === String((this._routeState || {}).sessionId || '') });
    Object.defineProperty(body, '_expectedSessionId', { value: String((this._routeState || {}).sessionId || '') });
    return body;
  },
  _withThoughtSync(rawWrite, isCurrent) {
    const current = () => typeof isCurrent !== 'function' || isCurrent();
    if (!current()) return Promise.resolve({ obsolete: true });
    // r17 L23 c7-P2-7:建请求体时同步写存储,存储满会同步抛错;原来异常逃出 arrive(),.finally 没挂上,
    // _arrivalWriteInFlight 永远是 true,「我已到达」点了没反应。这里接住:请求根本没发,提示原因,按作废收尾。
    const write = () => {
      try { return write.raw(); } catch (error) {
        cyToast((error && /存储/.test(error.message || '')) ? error.message : '手机存储空间不足，请清理后再试');
        return Promise.resolve({ obsolete: true, storageFull: true });
      }
    };
    write.raw = rawWrite;
    if (this.data.isPreview || this.data.isMock
        || (!this._thoughtSyncPending && !(this._routeState && this._routeState.thoughtCount > 0) && !(this.data.themeBag || {}).stepEggs)) return write();
    const pendingClaim = this._thoughtSyncPending || Promise.resolve(true), steps = !pendingClaim.only || this._routeState.thoughtCount > 0 || !!(this.data.themeBag || {}).stepEggs;   // 只有「读过、演过」在路上:等它回来就提交,不为它读步数
    const synced = pendingClaim.then(ok => current() && ok && (!steps || this._syncThoughts([], isCurrent))).catch(() => false);
    // F-R2S-01:微信运动授权/登录/读数回调可能迟迟不回,步数同步最多等这么久,之后照常提交玩家动作。
    let timer = null;
    const bounded = new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), THOUGHT_SYNC_WAIT_MS);
      synced.then(resolve, () => resolve(false));
    });
    return bounded.then(ok => {
      clearTimeout(timer);
      if (!current()) return { obsolete: true };
      if (!ok && steps) cyToast('步数暂未同步，仍可继续游玩');
      return write();
    });
  },
  /** 这条基础意图写下时所在的存储;账号或场次已换则不认。只读,从不新建。 */
  _basicIntentHome(kind, nodeId) {
    const home = (this._basicIntentHomes || {})[kind + ':' + String(nodeId)];
    if (!home || home.owner !== this._boundPlayOwner() || home.sessionKey !== this._sessionKey()) return null;
    return home.store;
  },
  _resolveRouteAction(kind, nodeId) {
    const basic = BASIC_ROUTE_KINDS.includes(kind);
    const store = basic ? (this._basicIntentHome(kind, nodeId) || this._routeActions) : this._otherRouteActions;
    if (basic && this._basicIntentHomes) delete this._basicIntentHomes[kind + ':' + String(nodeId)];
    if (store) store.resolve(kind, nodeId);
  },
  _sendBasicRouteIntent(url, payload) {
    if (!this._isPlayAccountCurrent()) return Promise.resolve({ obsolete: true });
    if (url === '/api/play/answer') return req('/api/play/answer', 'POST', payload);
    if (url === '/api/play/checkin') return req('/api/play/checkin', 'POST', payload);
    if (url === '/api/play/arrive') return req('/api/play/arrive', 'POST', payload);
    if (url === '/api/play/photo') return req('/api/play/photo', 'POST', payload);
    if (url === '/api/play/puzzle/reveal') return req('/api/play/puzzle/reveal', 'POST', payload);
    if (url === '/api/play/sensor-result') return req('/api/play/sensor-result', 'POST', payload);
    if (/^\/api\/play\/preference\/[1-9][0-9]*\/submit$/.test(url)) return req('/api/play/preference/' + payload.nodeId + '/submit', 'POST', payload, { 'content-type': 'application/json' });
    return Promise.resolve({ code: 500, msg: '无法确认本次操作，请重新进入' });
  },
  _readBasicRouteIntent(kind, nodeId) {
    if (!this._isPlayAccountCurrent()) return Promise.resolve({ obsolete: true });
    // L01-001:回读是读。只在原意图所在的存储里取身份;本页没有这条待确认意图就如实说「没查到」,不新建、不落盘。
    const home = this._basicIntentHome(kind, nodeId);
    if (!home) return Promise.resolve({ code: 520, intentTerminal: false, intentUnknown: true, notFound: true, msg: '没有待确认的操作' });
    const body = home.payload(kind, nodeId, this._routeState, Object.assign({}, this._sessionParams(), { nodeId }));
    return req('/api/play/action-receipt', 'GET', { activityId: body.activityId, topicId: body.topicId, nodeId: body.nodeId, routeActionId: body.routeActionId }, undefined, true);
  },
  _routeNoticeForState(routeState) {
    const state = normalizeRouteState(routeState);
    const status = state.status;
    const last = state.decisionLog[state.decisionLog.length - 1] || {};
    if (state.routeMode === 'BRANCH_GRAPH' && !Object.keys(state.nodeStates).length) return '路线状态暂未同步，请稍后重试';
    if (status === 'UNAVAILABLE' || status === 'WITHDRAWN' || status === 'CONFIG_WITHDRAWN') return '路线配置已调整，当前行程暂不可继续';
    if (status === 'ENDED' || status === 'CANCELLED' || status === 'EXPIRED') return '本次路线已结束';
    if (status === 'FALLBACK' || /FALLBACK/i.test(String(last.reason || ''))) return '原地点暂不可用，已切换到备用路线';
    return '';
  },
  _routeInteractionBlocked() {
    const routeState = normalizeRouteState(this._routeState);
    return routeState.routeMode === 'BRANCH_GRAPH'
      && (this.data.routeRefreshing || routeState.status !== 'ACTIVE'
        || !(this.data.nodes || []).some((node) => node && !node.done && node.playable === true));
  },
  _failClosedRouteState(message, refreshing) {
    if (this._routeState.routeMode !== 'BRANCH_GRAPH') {
      this.setData({ routeRefreshing: !!refreshing, routeNotice: message || '' });
      return;
    }
    const nodes = (this.data.nodes || []).map((node) => {
      if (node.done || node.routeNodeState === 'COMPLETED') return node;
      return Object.assign({}, node, {
        playable: false,
        locked: true,
        routeNodeState: 'DISCOVERED_LOCKED',
        lockReason: message || '路线状态暂未同步',
      });
    });
    this.setData({
      routeRefreshing: !!refreshing,
      routeNotice: message || '路线状态暂未同步，请稍后重试',
      nodes,
      nextNode: null,
      'sheet.show': false,
    });
  },
  _mergeRouteCatalogCurrent() {
    const current = {};
    (this.data.nodes || []).forEach((node) => { if (node && node.nodeId != null) current[String(node.nodeId)] = node; });
    const source = this._routeNodeCatalog || this.data.nodes || [];
    return source.map((node) => {
      const shown = current[String(node.nodeId)];
      const merged = Object.assign({}, node, shown);
      // 页面摘要不能还原已撤回的凭据，也不能覆盖题壳持有的原引用。
      for (const key of ['diceReview', 'diceAttempts']) {
        if (node[key] != null && this._routeNodeCatalog && (!shown || String(shown.chapterId) === String(node.chapterId))) merged[key] = node[key];
        else delete merged[key];
      }
      return merged;
    });
  },
  _dropOldDiceFacts(catalog, route, known, input) {
    const pin = this._historyConfigPin;
    if (diceLead.active(this.data) && (!known || route.sessionId !== this._routeState.sessionId || route.version !== this._routeState.version
      || !diceLead.cardReviewState(input && input.status) || pin && isRecord(input) && 'configVersion' in input && input.configVersion !== pin.version)) {
      diceLead.revoke(this);
      catalog.forEach(n => { delete n.diceReview; delete n.diceAttempts; });
    }
  },
  _routeStateVersionKnown(input) {
    let source = input;
    if (typeof source === 'string') {
      try { source = JSON.parse(source); } catch (e) { source = null; }
    }
    const value = source && typeof source === 'object' && !Array.isArray(source) ? source.version : null;
    return (typeof value === 'number' || typeof value === 'string' && value.trim() !== '')
      && Number.isFinite(Number(value));
  },
  _acceptRouteStateProjection(input) {
    const next = normalizeRouteState(input), previous = this._routeState || {};
    const previousKnown = Number.isFinite(previous.version)
      && (previous.version > 0 || this._versionedRouteState === previous);
    return !(next.sessionId && next.sessionId === previous.sessionId && previousKnown
      && (!this._routeStateVersionKnown(input) || next.version < previous.version));
  },
  _nodesForRoute(catalog, routeState) {
    const nodes = applyRouteStateToNodes(catalog, routeState);
    const projected = routeState.routeMode !== 'LINEAR' || !this._hasGenericProofFlow() ? nodes : nodes.map(node => {
      const state = routeState.nodeStates[String(node.nodeId)];
      return state ? Object.assign({}, node, { done: state === 'COMPLETED', playable: state === 'PLAYABLE', locked: state === 'DISCOVERED_LOCKED', routeNodeState: state }) : node;
    });
    return projected.map((node) => this._nodeForSetData(node));
  },
  /** 完成事实或已揭示才把答案留在页面数据里。未解出、未揭示的站不带答案正文。 */
  _answerEarned(n) {
    if (!n || typeof n !== 'object') return false;
    if (!!n.done || !!n.gameDone || n.revealed === true) return true;
    if (String(n.routeNodeState || '').toUpperCase() === 'COMPLETED') return true;
    const mode = String(n.completionMode || '').toUpperCase();
    return mode === 'SOLVED' || mode === 'REVEALED' || mode === 'SKIPPED';
  },
  _answerTextForSetData(n) {
    if (!n || !this._answerEarned(n)) return '';
    if (n.answerReveal != null && n.answerReveal !== '') return n.answerReveal;
    return n.reveal || n._heldAnswer || '';
  },
  /** 作者完成句。优先原文 feedbackText，其次页外暂存，最后才是已经揭晓的 passText。 */
  _rawPassSentence(n) {
    if (!n || typeof n !== 'object') return '';
    const feedback = String(n.feedbackText || '').trim();
    if (feedback) return feedback;
    const held = String(n._heldPass || '').trim();
    if (held) return held;
    return String(n.passText || '').trim();
  },
  /** 完成句先搁在实例上，不进 setData。空值不覆盖已经记下的那句。 */
  _rememberPassText(n) {
    if (!n || n.nodeId == null) return '';
    const raw = this._rawPassSentence(n);
    if (!raw) return this._heldPassLookup(n.nodeId);
    if (!this._heldPassText) this._heldPassText = {};
    this._heldPassText[String(n.nodeId)] = raw;
    return raw;
  },
  _heldPassLookup(nodeId) {
    if (nodeId == null || !this._heldPassText) return '';
    return String(this._heldPassText[String(nodeId)] || '').trim();
  },
  /** 完成事实或已揭示才把完成句留在页面数据里。未解出的站不带这句。 */
  _passTextForSetData(n) {
    if (!n || !this._answerEarned(n)) return '';
    return this._rawPassSentence(n) || this._heldPassLookup(n.nodeId);
  },
  _nodeForSetData(n) {
    if (!n || typeof n !== 'object') return n;
    // 完整快照只给题壳，页面节点和卡片仅携带可见的结果。
    if (n.diceReview) {
      const { kind, resultText } = n.diceReview;
      n = Object.assign({}, n, { diceReview: { kind, resultText } });
    }
    this._rememberPassText(n);
    const reveal = this._answerTextForSetData(n);
    const passText = this._passTextForSetData(n);
    const leaked = Object.prototype.hasOwnProperty.call(n, 'answerReveal') || !!n._heldAnswer
      || Object.prototype.hasOwnProperty.call(n, 'feedbackText') || !!n._heldPass
      || (!this._answerEarned(n) && !!String(n.passText || '').trim());
    if ((n.reveal || '') === reveal && String(n.passText || '') === passText && !leaked) return n;
    const next = Object.assign({}, n, { reveal, passText });
    delete next.answerReveal;
    delete next._heldAnswer;
    delete next.feedbackText;
    delete next._heldPass;
    delete n._heldAnswer;
    delete n._heldPass;
    return next;
  },
  /** 只在玩法已经解开时，把页外的完成句补进给展示函数看的那一份，不写回页面节点。 */
  _solvedPassNode(node, solved) {
    if (!solved || !node) return node;
    const passText = String(node.passText || '').trim() || this._heldPassLookup(node.nodeId);
    if (!passText || passText === String(node.passText || '').trim()) return node;
    return Object.assign({}, node, { passText });
  },
  _applyRouteState(routeStateInput, callback) {
    if (!this._acceptRouteStateProjection(routeStateInput)) {
      if (callback) callback(false);
      return false;
    }
    const routeState = normalizeRouteState(routeStateInput);
    const versionKnown = this._routeStateVersionKnown(routeStateInput);
    if (this._routeState.routeMode === 'BRANCH_GRAPH' && routeState.routeMode !== 'BRANCH_GRAPH') {
      this._showRouteRetry('路线状态暂未同步，请稍后重试');
      if (callback) callback(false);
      return false;
    }
    const previousNodes = this.data.nodes || [];
    const catalog = this._mergeRouteCatalogCurrent();
    this._dropOldDiceFacts(catalog, routeState, versionKnown, routeStateInput);
    this._routeNodeCatalog = catalog;
    let nodes = this._nodesForRoute(catalog, routeState);
    if (routeState.routeMode === 'BRANCH_GRAPH' && routeState.status !== 'ACTIVE') {
      const message = this._routeNoticeForState(routeState) || '路线状态异常，当前不可继续';
      nodes = nodes.map((node) => node.done || node.routeNodeState === 'COMPLETED' ? node : Object.assign({}, node, {
        playable: false, locked: true, routeNodeState: 'DISCOVERED_LOCKED', lockReason: message,
      }));
    }
    const newlyDone = nodes.some(node => node.done
      && previousNodes.some(previous => String(previous.nodeId) === String(node.nodeId) && !previous.done));
    const activeNode = this.data.advancedPlay && this.data.advancedPlay.node;
    const activeDone = activeNode && nodes.some(node => String(node.nodeId) === String(activeNode.nodeId) && node.done);
    if (activeDone && !direct.holding(this)) {
      this._advancedReadyIntent = null;
      this._playKitNodeId = null;
      this.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null }, 'journeyCheck.show': false });
    }
    this._routeState = routeState;
    this._versionedRouteState = versionKnown ? routeState : null; this._rewarmAction();
    if (typeof this._checkDiceReview === 'function') this._checkDiceReview();
    this.setData({
      nodes, routeSessionId: routeState.sessionId,
      total: nodes.length,
      doneCount: nodes.filter((node) => node.done).length,
      routeNotice: this._routeNoticeForState(routeState),
      journeyAttributes: routeState.attributes,
      routeRefreshing: false,
    }, () => {
      this.rebuild();
      this.refreshThemeBackpack();
      // 任务结算只回路线状态；新正文与结局仍须重读原 nodes 投影。
      if (newlyDone && !this.data.isPreview && !this.data.isMock) this.loadData(false);
      if (callback) callback(true);
    });
    return true;
  },
  refreshRouteState() {
    if (!this._isPlayAccountCurrent() || this._themeHidden || this.data.isPreview || this.data.isMock) return Promise.resolve(false);
    const params = this._sessionParams();
    const sessionKey = this._sessionKey(params);
    const loadEpoch = this._playLoadEpoch;
    const sequence = this._routeReadSequence = (this._routeReadSequence || 0) + 1;
    // 开骰时换对象，同局重绘只改子字段。关骰再开、开骰再关都不能沿用原请求。
    const activeDice = () => this.data.dice && this.data.dice.on === true && !this.data.carol ? this.data.dice : null;
    const dice = activeDice();
    const turn = this._bagTurn, diceRead = this._diceReadN;
    const runId = () => String((this._routeState || {}).sessionId || this._serverRunKey ||
      (this._inventory && this._inventory.early && this._inventory.session) || '');
    const started = dice && runId();
    // 同页重载可能先发后回。发出后换了局，旧读取不能切回去，也不能覆盖新局提示。
    const sameRun = (route) => {
      if (turn !== this._bagTurn || dice !== activeDice()) return false;
      // 首读背包前还没有切换记录。分包失败后回到普通版，期间读过掷骰状态。
      if (!dice) return !!this.data.carol || diceRead === this._diceReadN;
      const now = runId();
      return started === now || (!started && route && normalizeRouteState(route).sessionId === now);
    };
    const isCurrent = (route) => this._isPlayAccountCurrent() && !this._themeHidden
      && sequence === this._routeReadSequence && loadEpoch === this._playLoadEpoch
      && sessionKey === this._sessionKey() && sameRun(route);
    // L01-013:回包前不锁站点、不换成「正在同步路线…」。上一份路线一直留着,新的到了再换。
    return req('/api/play/route-state', 'GET', params).then((response) => {
      if (response.code == 200 || response.code == '200') {
        const data = response.data && response.data.routeState ? response.data.routeState : response.data;
        return !!isCurrent(data) && (reading.hold(this, normalizeRouteState(data), () => this.loadData(false)) || !!this._applyRouteState(data || {}));
      }
      if (!isCurrent()) return false;
      this._showRouteRetry(response.msg || '路线状态暂未同步，请稍后重试');
      return false;
    }).catch(() => {
      if (!isCurrent()) return false;
      this._showRouteRetry('路线状态暂未同步，请稍后重试');
      return false;
    });
  },
  /** 路线没同步上:留下正在看的那一份,只换一条可重试的提示,不锁成空图。 */
  _showRouteRetry(message) {
    const text = String(message || '').trim();
    this.setData({
      routeRefreshing: false,
      routeNotice: text.indexOf('重试') >= 0 ? text : ((text || '路线状态暂未同步') + '，请稍后重试'),
    });
  },
  retryRouteState() {
    const notice = String(this.data.routeNotice || '');
    if (this.data.routeRefreshing || notice.indexOf('重试') < 0) return;
    this.refreshRouteState();
  },
  _handleRouteConflict(response, kind, nodeId) {
    if (response && (response.intentUnknown || Number(response.code) === 520)) return false;
    if (!isRouteConflict(response)) return false;
    const store = this._routeActions, sessionKey = this._sessionKey(), runtime = String((this._routeState || {}).sessionId || '');
    // 只有服务端确认原意图未执行，且用户确认后，才释放身份供下一次点击创建新意图。
    if (response.intentNotExecuted) cyModal.show({
      title: '原操作未执行', content: '路线状态已更新。确认结束原意图，再检查当前状态后重新操作？', confirmText: '确认',
      success: result => { if (result.confirm && this._isPlayAccountCurrent() && store === this._routeActions
        && sessionKey === this._sessionKey() && runtime === String((this._routeState || {}).sessionId || '')) this._resolveRouteAction(kind, nodeId); },
    });
    if (!(this.data.dice || {}).on) this.setData({ routeNotice: '路线状态有更新，正在同步…' });   // 开了掷骰的不出这条：自己就同步好了，没同步上才说
    this.refreshRouteState();
    return true;
  },

  // M2 有效期"M/D"格式化(容错)
  _fmtMD(t) {
    if (!t) return '';
    try {
      const n = Number(t);
      if (Number.isFinite(n) && n > 0) {
        const p = chinaParts(n);   // L01-056:时间戳按北京时间取月日,设备时区不同也不错一天
        return p ? p.month + '/' + p.day : '';
      }
      const s = String(t).replace('T', ' ');
      const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
      return m ? (Number(m[2]) + '/' + Number(m[3])) : '';
    } catch (e) { return ''; }
  },
  /** 本次行程的定位标识:一个主题一次行程 */
  _trackKey() { return 'play:' + (this.data && this.data.topicId != null ? this.data.topicId : 'cur'); },

  /** 行程结束的唯一收尾口(通关/退出/离开页面都走它),幂等 */
  _stopTracking() {
    this._playLocationEpoch = (this._playLocationEpoch || 0) + 1;
    if (this._locationRequesting && this._locPrimerEpoch != null && this.data && this.data.gpsHint === '正在请求定位…') this.setData({ gpsHint: '开始后可开启定位，也可扫码到达' });   // r17 L23 c7-P2-6:提示别停在「正在请求定位…」;弹窗的回答回前台后照样算(z53 _lateLocAnswer)
    this._locationRequesting = false;
    this._watching = false;
    if (this._playLocationHandler) {
      try { wx.offLocationChange(this._playLocationHandler); } catch (e) {}
      this._playLocationHandler = null;
    }
    if (typeof this._stopLocationHealth === 'function') this._stopLocationHealth();
    const release = this._releasePlayTracking;
    this._releasePlayTracking = null;
    this._playTrackingKey = null;
    if (release) release();
  },

  /** L01-060:切后台与卸载共用的那一份收尾(定位、轮询、粒子、计时器、在途回包的世代)。
   *  只属于卸载的(销毁音频与时钟、作废主题记录、离页强制落盘)留在 onUnload。 */
  _suspendForeground() {
    this._stopViewCheck?.();
    if (this._trail) this._trail.persist();
    if (this._teamTrail) this._teamTrail.pause();
    this._stopTopbar(); if (this._stopFlow) this._stopFlow();
    this._leadArrivalEpoch = (this._leadArrivalEpoch || 0) + 1; this._leadArriving = false;
    this._playLoadEpoch = (this._playLoadEpoch || 0) + 1;
    this._runRestoreEpoch = (this._runRestoreEpoch || 0) + 1;   // 在途的服务端恢复不再回写
    this._themeHidden = true; this._stopThemePoll();
    this._stopTracking();
    this._stopZeroHpTimer();
    this._stopStoryDust();
    this._stopNpcFigure();   // L01-079 后台不跑分身逐帧投影
    if (this._chMeasureTimer) clearTimeout(this._chMeasureTimer);
    if (this._barT) { clearTimeout(this._barT); this._barT = 0; } if (this._settleTimer) { clearTimeout(this._settleTimer); this._settleTimer = 0; }
    // 开卡包的三个 timeout 都会在销毁后写 UI,必须跟着清掉(「有才清」:未开过包时数组不存在)。
    this._clearPackTimers();
    this._stopFaceDownRitual();
    if (typeof this._stopHintCharge === 'function') this._stopHintCharge();
    audioSession.releaseAwake(); this._stopLeadPoll();
  },
  onRail(e) { require('../../utils/rail-snap.js').on(this, e); },
  onUnload() {
    if (this._restartRejected) return;
    if (this._offChapterPreview) this._offChapterPreview();
    diceEntry.hide(this);
    if (typeof this._clearDiceReview === 'function') this._clearDiceReview();
    playBoot.left(this); this._diceFree(); this._quizFree();
    if (this._skipQT) { clearTimeout(this._skipQT); this._skipQT = null; }
    if (this._meetT) { clearTimeout(this._meetT); this._meetT = null; }
    if (this._coverT) { clearTimeout(this._coverT); this._coverT = null; }
    if (this._spotT) { clearTimeout(this._spotT); this._spotT = null; }
    if (this._chEnterSafe) { clearTimeout(this._chEnterSafe); this._chEnterSafe = null; }
    if (this._landT) { clearTimeout(this._landT); this._landT = null; }
    if (this._airT) { clearTimeout(this._airT); this._airT = null; }
    if (this._treesT) { clearTimeout(this._treesT); this._treesT = null; } if (this._pp) this._pp.detach(this); if (this._offNet) { this._offNet(); this._offNet = null; }
    if (this._systemUiRestore) {
      this._systemUiRestore.forEach((restore) => { try { restore(); } catch (e) {} });
      this._systemUiRestore = null;
    }
    audioSession.pauseAll(false); this._castStopVoice();
    if (this._castToastTimer) { clearTimeout(this._castToastTimer); this._castToastTimer = null; }
    if (this._storyNarration) { this._storyNarration.destroy(); this._storyNarration = null; }
    if (this._endCdT) { clearInterval(this._endCdT); this._endCdT = 0; }
    if (playNetOk === this._netOk) playNetOk = null;   // r17-L21 自检 8:摘掉「服务端回了话」回调
    this.finishChapterVideo(null, false);
    if (this._answerRightTimer) { clearTimeout(this._answerRightTimer); this._answerRightTimer = null; }
    this._answerRightPending = null;
    if (this._narrT) clearTimeout(this._narrT);
    this._tiltStop();
    this._stopStationBgm();
    if (this._bgmSoonT) clearTimeout(this._bgmSoonT);
    this._stopThemeBgm();
    if (this._paperTimer) { clearTimeout(this._paperTimer); this._paperTimer = null; }
    this._paperRun = false;
    this._playDisposed = true;
    this._endStoryMoments();
    if (this._flyFree) this._flyFree(); this._flatImgObj = null;   // routes16 perf 第六轮
    if (this._leadVerificationWorkflow) { this._leadVerificationWorkflow.destroy(); this._leadVerificationWorkflow = null; }
    this._themeRecordsDisposed = true;
    this._themeRecordsEpoch = (this._themeRecordsEpoch || 0) + 1;
    this._cancelShopRecording();
    this._themeEpoch = (this._themeEpoch || 0) + 1;
    (this._fxTimers || []).forEach(clearTimeout);
    this.destroyAudio(); lane.clear(); ready.drop();   // 还排着的后台读不发了
    this._stopShopNpcVoice();
    this._suspendForeground();
    // R9-21:先落盘再销毁时钟 —— 暂停/返回页面不算主动离场,未结束的会话要能回来。
    this._persistRunSession(false, true);   // 离页那一份必须到服务端(不受 L01-011 节流)
    this._destroySessionClock();
    this._clearTransientUiTimers();
    if (this._routeDrawStop) this._routeDrawStop();
    // 玩法音频归页面持有(见 _togglePlayKitAudio),页面走了就得销毁,否则背景里一直在放
    if (this._kitAudio) { audioSession.unregister(this._kitAudio); this._kitAudio.destroy(); this._kitAudio = null; }
    // 章节旁白音频与故事流 timer 也归页面持有:若卸载时故事流还开着(没走 closeChapStory),
    // 旁白会留在后台继续放、timer 会在卸载后 setData。跟 _kitAudio 一样就地销毁。
    if (this._chapAudio) { audioSession.unregister(this._chapAudio); try { this._chapAudio.stop(); this._chapAudio.destroy(); } catch (e) {} this._chapAudio = null; this._duckBgm('chap', false); }
    if (this._storyTimer) { clearTimeout(this._storyTimer); this._storyTimer = 0; }
    // 长按结束的进度定时只有 touchend 会清;卸载若正好压在按住那一拍上,不清就是卸载后还 setData。
    this._cancelRunHold();
    this._clearPlayCooldown();
    this._clearCorridorCueTimer();
    this._stopFaceDownRitual();
    if (typeof this._stopHintCharge === 'function') this._stopHintCharge();
    if (typeof this._skyUnwatch === 'function') this._skyUnwatch();   // Skyline 在屏行观察器(story-sky.js)
  },
  // 游玩定位只在前台持有；回前台沿用本页同意，暂停或通关后不恢复。
  onHide() {
    if (this._restartRejected) return;
    if (typeof this._clearDiceReview === 'function') this._clearDiceReview();
    diceLead.revoke(this);
    this._tiltStop();
    this._cancelRunHold();
    if (this._themeBgm && this._themeBgm._cyRetryTimer) { clearTimeout(this._themeBgm._cyRetryTimer); this._themeBgm._cyRetryTimer = null; }
    if (this._stationBgm && this._stationBgm._cyRetryTimer) { clearTimeout(this._stationBgm._cyRetryTimer); this._stationBgm._cyRetryTimer = null; }
    this.finishChapterVideo();
    this._flushAnswerRight();
    this.setData({ arrivalGuard: NO_GUARD });
    const loadInterrupted = this._playLoadStarted != null && this._playLoadStarted !== this._playLoadSettled;
    this._suspendForeground();
    if (this._storyNarration) this._storyNarration.hide(); audioSession.pauseOne(this._themeBgm); audioSession.pauseOne(this._stationBgm);   // 2026-12-14 业主:章节配音走微信后台音频,切后台 / 锁屏接着念(悬浮窗、锁屏可停);音乐没有悬浮窗,切后台停、回前台续
    this._storyAt = null;
    if (typeof this._settleDecode === 'function') this._settleDecode();   // r17-L07:切后台不再每 36ms 写乱码
    const stack = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    const leaving = stack.length && stack[stack.length - 1] !== this; if (leaving && this._imgSleep) this._imgSleep(true);   // routes16 perf 第六轮:离开本页先卸正文图
    this._playReloadOnShow = { at: Date.now(), leftPage: !!leaving, interrupted: loadInterrupted };
    /* D-68/D-77(业主 2026-11-11):切后台不暂停、不静音 —— 计时继续走墙钟,局内音频继续放。
       只有「没开局 / 已卸载 / 真的离开本页 / 预览 / Mock」才停音频并停表;
       回到前台由 onShow 恢复(时钟一直在走就不需要恢复)。 */
    const keepsRunningInBackground = this._runStarted && !this._playDisposed && !leaving && !this.data.isPreview && !this.data.isMock;
    if (!keepsRunningInBackground) { this.pauseAudio(); this._stopShopNpcVoice(); }
    if (!keepsRunningInBackground) this._pauseSessionClock();
    // L01-011:相机 / 扫码 / 预览等短系统界面盖住本页时不 POST 暂停快照。真正离开(栈顶已不是本页)和卸载仍写。
    this._holdRunServerSave = !leaving && (this._systemUiCover || 0) > 0;
    try { this._persistRunSession(keepsRunningInBackground); }
    finally { this._holdRunServerSave = false; }
    if (typeof this._skyUnwatch === 'function') this._skyUnwatch();   // r17-L21(c5 P1-5 余项):在屏行观察器切后台就断开,回前台 measureChapter 重挂
    this._fbPlayHide();   // r17-L22 c6 C7 play_hide
  },

  /** 「之前的故事」段落:为连续历史渲染器准备,按需从最近一次历史读数算出。 */
  _precedingHistoryParas() {
    const input = this._precedingHistoryInput;
    return input ? playHistory.preceding(input.history, input.chapterId, input.cards) : [];
  },
  _clearTransientUiTimers() {
    // L01-028/082/106:回看动画、英雄卡开合、场景进场、夜间提示、内嵌锚点这几个 timer 卸载后还会 setData,一并收
    ['_navBubbleTimer', '_burstTimer', '_couponTimer',
     '_npcTimer', '_thinkTimer', '_spinTimer', '_heroTimer', '_reviewTimer',
     '_sceneInTimer', '_nightHintTimer', '_kitAnchorTimer', '_sheetOutTimer', '_toolsOutTimer'].forEach((key) => {
      if (this[key] == null) return;
      clearTimeout(this[key]);
      this[key] = null;
    });
  },

  /** 这一局的用时:页内时钟只从本次进页算起,中途退出重进就只剩最后几十秒(实走 B15 显示 0:00:30,实际约 20 分钟)。
   *  取它与「首站完成 → 末站完成」跨度中较大的一个。 */
  _runElapsedSeconds() {
    if (this._reportElapsed > 0 && this._reportElapsedKey === this._finishKey()) return this._reportElapsed;   // E-C3:战报的 startedAt→endedAt 优先
    const clock = this._sessionClock ? this._sessionClock.elapsedSeconds() : 0;
    const stamps = (this.data.nodes || []).map((n) => Number(n.doneAt) || 0).filter((t) => t > 0);
    const span = stamps.length > 1 ? Math.round((Math.max.apply(null, stamps) - Math.min.apply(null, stamps)) / 1000) : 0;
    return Math.max(clock, span);
  },
  _ensureSessionClock() {
    if (!this._sessionClock) {
      this._sessionClock = createSessionClock();
      this._sessionClock.start();
      this._userPaused = false;
    }
  },
  _pauseSessionClock() {
    if (!this._sessionClock || this._sessionClock.isPaused()) return;
    this._sessionClock.pause();
  },
  _destroySessionClock() {
    this._sessionClock = null;
  },
  // ===== R9-21 暂停会话恢复 =====
  /** 快照作用域:先按账号隔离，再按 activityId/topicId 隔离；身份未确定时不碰个人快照。 */
  _runSessionScope() {
    // L01-072(业主 2026-11-24 默认 A):账号不是进页时那个(换号 / 登录代次前进)就给空账号 = 不读写本局记录,明确判断而不是靠空 key 碰巧兜住。
    // 只看账号不看卸载标记:onUnload 先置 _playDisposed 后仍要落一次盘。
    const owner = this._boundPlayOwner();
    const bound = this._playLoginContext, now = this._capturePlayLoginContext();
    const sameAccount = owner === this._playMember() && (!bound || !now || bound.generation === now.generation);
    return { memberId: sameAccount ? owner : '', activityId: this.data.activityId, topicId: this.data.topicId,
      routeSessionId: precisePlayId((this._routeState || {}).sessionId) || this._serverRunKey || '' };
  },
  /** 暂停/离页时落盘。只记「已开始未结束」的行程;结束(通关/退出/服务端判结束)会 clear,
   *  所以重进读到的快照一定是可继续的暂停态,不是一个幽灵计时。 */
  /** @param {boolean} [keepRunning] 切后台时的快照:写盘但**不停表**,回来时计时仍是墙钟连续的一整段。 */
  _persistRunSession(keepRunning, force) {
    // 卸载时也要落盘(onUnload 先置 _playDisposed):这里只核账号归属,不看卸载标记。
    if (this._boundPlayOwner() !== this._playMember() || !this._runStarted || this.data.isPreview || this.data.isMock) return false;
    if (!keepRunning && this._sessionClock && !this._sessionClock.isPaused()) this._sessionClock.pause();
    const elapsed = this._sessionClock ? this._sessionClock.elapsedSeconds() : 0;
    const now = Date.now();
    const scope = this._runSessionScope();
    // 第二轮拍板 22:同一份再写服务端,换手机登录同账号能续。写失败本机那份仍在,不影响本机恢复。
    // L01-011:短系统界面不写服务端。其余切后台仍按 30 秒节流(暂停态变了、离页 force、结束后照写);本机快照照写。
    const paused = !!(this._sessionClock && this._sessionClock.isPaused());
    const scopeKey = JSON.stringify(scope), last = this._lastRunServerSave;
    if (force || (!this._holdRunServerSave && (!last || last.scope !== scopeKey || last.paused !== paused || now - last.at >= RUN_SERVER_SAVE_MIN_MS))) {
      this._lastRunServerSave = { scope: scopeKey, paused, at: now };
      this._queueRunSync(() => saveServerPausedRun(req, scope, elapsed, now, wx));
    }
    const written = writePausedRun(wx, scope, elapsed, now);
    if (written) { const saved = readPausedRun(wx, scope); runBgGap.mark(wx, scope, saved && saved.savedAt, keepRunning && !paused); }   // r17 L23 c7-I-2
    return written;
  },
  /** 本机快照作废 + 服务端留结束墓碑:只清本机的话,换台设备又会把已结束的一局恢复回来。
   *  同时作废在途的服务端恢复读 —— 迟到的旧会话不能把刚结束的局拉回暂停态。 */
  _clearRunSessionEverywhere() {
    if (!this._isPlayAccountCurrent()) return false;
    const scope = this._runSessionScope();
    const now = Date.now();
    this._lastRunServerSave = null;   // 结束后再存是新的一局,不受节流
    this._runRestoreEpoch = (this._runRestoreEpoch || 0) + 1;
    this._queueRunSync(() => clearServerRunSession(req, scope, now));
    return clearRunSession(wx, scope);
  },
  /** 同一页的服务端 save/clear 串行发出:先暂停再结束时,迟到的 save 不能把已结束的会话写回。 */
  _queueRunSync(send) {
    const member = this._playOwner;
    this._runSyncChain = (this._runSyncChain || Promise.resolve()).then(() => {
      if (member !== this._playMember()) return false;
      return send();
    });
    return this._runSyncChain;
  },
  /** 服务端权威态说这场已经不能继续(时间窗关闭 / 路线终态)时不恢复。 */
  _serverRunSessionEnded(d, routeState) {
    if (d && d.playable === false) return true;
    const status = String((routeState && routeState.status) || '').toUpperCase();
    // R1:COMPLETED/FINISHED 是 BRANCH_GRAPH 通关真实返回的终态(与 rebuild 的 branchFinished 同口径)。
    // 漏了它们,支线终局(还有没走的支线,本地 allDone 不成立)重进就会被当成暂停恢复。
    return ['COMPLETED', 'FINISHED', 'ENDED', 'CANCELLED', 'EXPIRED', 'UNAVAILABLE', 'WITHDRAWN', 'CONFIG_WITHDRAWN'].indexOf(status) >= 0;
  },
  /** 重进页面:读暂停快照,投影回 paused(不重开、不偷跑)。服务端说结束就不恢复并清快照。
   *  第二轮拍板 22:本机快照先同步恢复;再读服务端那份,本机没有(换了手机)或服务端更新时改用服务端的。 */
  _restoreRunSession(d, routeState, nodes) {
    if (!this._isPlayAccountCurrent() || this._runStarted || this.data.isPreview || this.data.isMock) return false;
    const scope = this._runSessionScope();
    const sessionKey = this._sessionKey();
    const openingPending = routeState && routeState.opening && !routeState.opening.complete;
    const allDone = !openingPending && (nodes || []).length > 0 && nodes.every((n) => n && n.done);
    if (allDone || this._serverRunSessionEnded(d, routeState)) {
      // L01-010:已结束的局每次进页 / 回前台都发一次 clear 写。同一作用域本页只清一次;本机还留着快照时照清。
      const clearKey = JSON.stringify(scope);
      if (this._runClearedKey !== clearKey || readPausedRun(wx, scope)) {
        this._runClearedKey = clearKey;
        this._clearRunSessionEverywhere();
      }
      return false;
    }
    const stored = runBgGap.adjust(wx, scope, readPausedRun(wx, scope), Date.now());   // r17 L23 c7-I-2:被回收前的后台时长补回
    const restored = stored ? this._applyRestoredRun(stored) : false;
    const epoch = this._runRestoreEpoch = (this._runRestoreEpoch || 0) + 1;
    readServerPausedRun(req, scope).then((result) => {
      if (!this._isPlayAccountCurrent() || epoch !== this._runRestoreEpoch || !result.ok
          || sessionKey !== this._sessionKey()) return;
      // 等服务端期间玩家已经自己开了新局 / 点了继续:那一局归玩家,服务端这份不再覆盖或撤销它。
      const untouched = !this._runStarted || (this._restoredRun && this._sessionClock && this._sessionClock.isPaused());
      if (!untouched) return;
      // 另一台设备已经结束了这一局,且结束晚于本机快照:本机快照作废,不能还魂。
      if (stored && result.endedAt && result.endedAt >= stored.savedAt) {
        this._applyServerRunSessionEnd();
        return;
      }
      const next = newerPausedRun(stored, result.record);
      if (!next || next === stored) return;
      writePausedRun(wx, scope, next.elapsedSeconds, next.savedAt);
      this._applyRestoredRun(next, !!stored);
    });
    return restored;
  },
  _applyRestoredRun(record, fromOtherDevice) {
    this._runStarted = true; this._runClearedKey = null;
    this._restoredRun = true;
    this._ensureSessionClock();
    if (this._sessionClock) this._sessionClock.restorePaused(record.elapsedSeconds);
    this._syncRunState();
    cyToast((fromOtherDevice ? '已同步另一台设备上的进度 · 用时 ' : '已恢复上次暂停的行程 · 用时 ') + formatElapsed(record.elapsedSeconds));
    return true;
  },
  /** 服务端会话已经结束(通关/取消)时,本地兜底的暂停快照作废;只撤「恢复出来的」那一局,
   *  不碰玩家自己按开始的新局。 */
  _applyServerRunSessionEnd() {
    this._clearRunSessionEverywhere();
    if (!this._restoredRun) return false;
    this._restoredRun = false;
    this._runStarted = false;
    this._pauseSessionClock();
    this._syncRunState();
    return true;
  },
  /** 一局结束的唯一收尾(长按结束 / 通关):停表 + 作废暂停快照 + 运行栈归 idle。
   *  R1:通关有多条入口(末站完成 / 勋章层关闭 / 继续),只清快照不够 —— 不清 _runStarted 的话,
   *  onHide/onUnload 的落盘又会把已结束的行程写回去,重进时被当成暂停恢复。 */
  _endRunSession() {
    audioSession.pauseAll(false);
    this._stopTracking();
    this._pauseSessionClock();
    this._runStarted = false;
    this._restoredRun = false;
    this._clearRunSessionEverywhere();
    this._syncRunState();
  },
  onPlayHudToggle() {
    if (!this._sessionClock) return;
    if (this._sessionClock.isPaused()) {
      this._sessionClock.resume();
      this._userPaused = false;
      // 玩家主动继续:这局不再是「服务端判结束就撤」的恢复态,归玩家自己了。
      this._restoredRun = false;
      if (!this.data.isPreview && !this.data.isMock && this.data.gpsOk) this.watchLocation();
    } else {
      this._sessionClock.pause();
      this._userPaused = true;   // D-68:只有显式暂停才从墙钟里扣掉
      this._stopTracking();
    }
    if (this._sessionClock.isPaused()) this._persistRunSession();
  },

  // ===== 底部运行栈(Figma 3957:12602 / 3962:14212 / 3962:14341)=====
  /** runState 是 _sessionClock 的投影,不是第二份真值:时钟没起来 = idle,
   *  起来了再看 isPaused()。所有改动时钟的地方调一次这个即可,不必各自 setData。 */
  _syncRunState() {
    let runState = 'idle';
    if (this._runStarted && this._sessionClock) {
      runState = this._sessionClock.isPaused() ? 'paused' : 'running';
    }
    if (runState !== this.data.runState) this.setData({ runState });
  },
  /** 开始前的章节数。
   *  第三格「路程」随底部读数卡一起删了(2026-09-22),这里不再算 mileageText。 */
  _syncIdleStats(chapters) {
    const chapterCount = Array.isArray(chapters) ? chapters.length : 0;
    if (chapterCount !== this.data.chapterCount) this.setData({ chapterCount });   // L01-071
  },
  /** 中键:未开始→开始(起时钟),进行中→暂停,已暂停→继续。三态一个键;定位等到点「我已到达」/ 首站开局时才问。 */
  onRunToggle() {
    // 长按满 3 秒已经走了结束链路,松手时还会补一记 tap —— 不吞掉它，结束完会紧接着又开始一局
    if (this._runHoldTriggered) { this._runHoldTriggered = false; return; }
    if (this.data.runState === 'idle') {
      if (this._teamConsentGate(() => this.onRunToggle())) return;
      this._runStarted = true; this._runClearedKey = null;
      this._restoredRun = false;
      // 新起一局必须作废旧暂停快照:否则「开了新的、还没落盘就杀进程」会把上一局的用时还魂。
      this._clearRunSessionEverywhere();
      this._ensureSessionClock();
      // 时钟在数据加载时就建好了,若不重置,「开始」那一刻的用时已经跑了十几秒
      if (this._sessionClock) this._sessionClock.start();
      // N3(2026-11-21):开始计时不问定位 ——
      // 定位只在点「我已到达」(onArriveTap)/ 首站开局闸(_startGate)那一刻经 _locateThen 问
      this._syncRunState();
      return;
    }
    this.onPlayHudToggle();
    this._syncRunState();
  },
  /** 长按主键 3 秒 = 结束本次(9-09 裁决)。3 秒有意为之的按住本身就是确认,
   *  所以这里不再叠一层确认弹窗 —— 原来那枚方形「结束」键连同它的弹窗一起删了。
   *  还没开始(idle)时没有可结束的东西,不起计时。 */
  onRunHoldStart() {
    if (this.data.runState === 'idle') return;
    this._cancelRunHold();
    this._runHoldDelay = setTimeout(() => {
      this._runHoldDelay = null;
      // L01-012:进度由 .drow__hold--run 的 CSS 动画走满;这里只挂一次,到点一个 timeout 结束。
      this.setData({ runHoldPct: 1, runHoldLeft: (this.data.nodes || []).filter((n) => !n.done).length });
      this._runHoldTimer = setTimeout(() => {
        this._runHoldTimer = null;
        this._runHoldTriggered = true;
        this._cancelRunHold();
        motion.haptic({ type: 'heavy', reducedMotion: this.data.reducedMotion });
        this._finishRun();
      }, RUN_HOLD_MS);
    }, 180);   // 180ms 之前算点击,不算长按
  },
  onRunHoldEnd() { this._cancelRunHold(); },
  _cancelRunHold() {
    if (this._runHoldDelay) { clearTimeout(this._runHoldDelay); this._runHoldDelay = null; }
    if (this._runHoldTimer) { clearTimeout(this._runHoldTimer); this._runHoldTimer = null; }
    if (this.data.runHoldPct || this.data.runHoldLeft) this.setData({ runHoldPct: 0, runHoldLeft: 0 });
  },
  /** 结束:交给既有通关/结算路径,不在这里另写一套收尾 */
  _finishRun() {
    // R9-21:结束是主动收尾,暂停快照必须作废 —— 重进不能再拉回一局已经结束的计时。
    this._endRunSession();
    this.openFinish();
  },
  /** 左键「切换章节」(mode2):先弹章节选择;选完地点卡只出该章的商家/地点(用户裁决)。
   *  多章数据齐(chapterCards>1)才弹选择;单章直接进地点卡层。mode1 仍只给当前站。 */
  openStackOrChapters() {
    if (this.data.chapterCards.length > 1) {
      const idx = this.data.chapterCards.findIndex(c => String(c.id) === String(this.data.chapter.id));
      /* 原型切换章节:弹窗(z130)盖在故事上(.chfull z106),取消 / ✕ 回到原章;真选了章由 onPickChapter 自己关了再开 */
      const d = this.data.dice;
      if (!this._playDisposed && d && d.on && !d.calm) { this.setData({ 'dice.calm': true }); if (this._skyClock && !this._playLeft) this._skyClock.value = Number(this._skyClock.value) || 0; }
      const states = this._chapterPickStates(); this.setData({ 'chapterPick.show': true, 'chapterPick.cur': Math.max(0, idx), 'chapterPick.states': states, 'chapterPick.acts': this._chapterPickActs(states, Math.max(0, idx)) }); return;
    }
    // 地点卡层已删:唯一的选点面就是卡包(用户裁决「完整地点列表=卡包」),别让入口点了没反应。
    this.setData({ packOpen: true });
  },
  /** 开卡包的定时器全挂在 _packTimers 上:onUnload 和 onHide 都要清干净 ——
   *  离开页面后它们会继续 vibrateShort、继续往已经不可见的页面 setData。 */
  _clearPackTimers() {
    if (this._packTimers) { this._packTimers.forEach(clearTimeout); this._packTimers = null; }
    if (this._heroTimer) { clearTimeout(this._heroTimer); this._heroTimer = null; }
  },
  /** onHide 清定时器后,四拍/拖拽会停在半路:packShake/packTear/packSnap/tearPct 这些
   *  中间态标志恰是 openPack / onPackTouchStart 的重入 guard ⇒ 不归零,回前台后
   *  点、拖全被自己挡死(与 tabBar「在途守卫 flag 卡死」同款,守卫必须 onShow 归零)。
   *  包已开完(packOpen)是终态,六宫格不动;否则一律回到待机重来。 */
  _resetPackFx() {
    const d = this.data;
    if (d.packOpen) return;
    if (!(d.packShake || d.packDim || d.packTear || d.packBurst || d.packSink
          || d.packGrab || d.packSnap || d.packTorn || d.tearPct > 0 || d.headIn)) return;
    this.setData({
      packShake: false, packDim: false, packTear: false, packBurst: false,
      packSink: false, packGrab: false, packSnap: false, packTorn: false, headIn: false,
      tearPct: 0, tearSealStyle: '', tearMouthStyle: '', tearTeethStyle: '',
      blastRays: [], blastShards: [], dealFly: 0, dealLand: 0,
    });
    this._tearActive = false;
    this._dragMoved = false;
    this._tearRawPct = 0;
    this._packSkyReset();
  },
  /** mode2 开卡包,四拍:
   *    ② 蓄力 1000ms —— 摇 + 四周压暗(没有这层压暗,后面的闪光炸不出反差)
   *    ③ 横撕  640ms —— 顶部封口条整条向右扯走、撕口自左向右露出,同时爆炸
   *    ④ 发牌        —— 每张间隔 180ms 从卡包正中飞出,空袋下沉
   *  没有「开包」按钮是刻意的:一个居中的、明显是包装的东西,没人会不点。
   *  reducedMotion 直接落定不播 —— 动画永远不能是必须看完的。 */
  openPack() {
    if (this._dragMoved) return;   // 刚做完一次拖拽,吞掉紧跟着的 tap
    if (packSkip.isPackPlaying(this.data)) {   // D-26:播放中再点 = 直接落定
      if (packSkip.canSkipPack(this.data, this._packStartedAt, Date.now())) {
        if (this._packTimers) { this._packTimers.forEach(clearTimeout); this._packTimers = []; }
        this.setData({ packOpen: true, headIn: true, packShake: false, packDim: false, packTear: false, packBurst: false,
          packSink: false, blastRays: [], blastShards: [] });
        if (!this.data.isPreview) storyResume.patch(this._runSessionScope(), { packOpened: true });
      }
      return;
    }
    if (this.data.packOpen || this.data.packShake || this.data.packTear || this.data.tearPct > 0) return;   // 播放中再点不重入
    this._startThemeBgm();
    if (this.data.reducedMotion) { this.setData({ packOpen: true, headIn: true }); if (!this.data.isPreview) storyResume.patch(this._runSessionScope(), { packOpened: true }); return; }
    this._packTimers = this._packTimers || []; packDetail.squash(this); /* 细节打磨 S4:点按挤压 */
    this._packStartedAt = Date.now();

    this.setData({ packShake: true, packDim: true });
    motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });

    this._packTimers.push(setTimeout(() => {
      this.setData({ packShake: false, packDim: false, packTear: true });
      this._finishTearAndDeal(PACK_TEAR);
    }, PACK_CHARGE));
  },

  /** 撕开完成后的爆炸+发牌收场,tap/拖拽两条路径共用。
   *  delay = 从爆炸到发牌的间隔:tap 路径等横撕动画播完(PACK_TEAR),
   *  拖拽路径撕口已被手指撕到位,只留一个短促的呼吸(90ms)。 */
  _finishTearAndDeal(delay) {
    this._packTimers = this._packTimers || [];
    this.setData({ packBurst: true });
    motion.haptic({ type: 'heavy', reducedMotion: this.data.reducedMotion });
    this._fireBlast();

    this._packTimers.push(setTimeout(() => {
      this._dealTiles();
      // 通行证头跟第一张卡一起出来;爆完立刻自由落体坠出画面,把屏幕正中让给卡片(z25 两次 setData 合一)
      this.setData({ headIn: true, packSink: true });
      // 最后一张落地之后才置 packOpen:它同时是「包已移除」和「兜底 is-dealt」,
      // 早置会把还在飞的卡强行拍到落点。
      const n = this.data.seatTiles.length || 1;
      const done = (n - 1) * DEAL_STAGGER + DEAL_FLIGHT;
      this._packTimers.push(setTimeout(() => { this.setData({ packOpen: true }); if (!this.data.isPreview) storyResume.patch(this._runSessionScope(), { packOpened: true }); }, done + 60));
      this._packTimers.push(setTimeout(
        () => this.setData({ packBurst: false, blastRays: [], blastShards: [] }), done + 400));
    }, delay));
  },

  /** ③′ 拖拽撕开:手指横拖,撕口实时跟随;过 TEAR_DONE_PCT 松手补完并接爆炸发牌,
   *  不足弹回待机。reducedMotion 不接管 —— tap 路径的「直接落定」已经覆盖。 */
  onPackTouchStart(e) {
    if (this._sky || this._tearBlocked()) return;   // Skyline 走 pan-gesture-handler(pack-tear-sky.js),这里只管 WebView
    this._tearStartX = e.touches[0].clientX;
    this._tearActive = true;
    this._tearLastTs = 0;
    this._tearRawPct = 0;
  },
  /** 拖拽路径不走 packTear,所以 torn/snap/tearPct 必须自己挡:撕开完成到 packOpen
   *  之间有 ~2.4s 发牌窗,不挡的话第二根手指会再排一次爆炸+发牌(双开)。WebView / Skyline 两条拖拽入口共用。 */
  _tearBlocked() {
    const d = this.data;
    return !!(d.packOpen || d.packTear || d.packShake || d.packTorn || d.packSnap || d.tearPct > 0 || d.reducedMotion);
  },
  onPackTouchMove(e) {
    if (!this._tearActive) return;
    const dx = e.touches[0].clientX - this._tearStartX;
    const pct = Math.max(0, Math.min(100, (dx / TEAR_MAX_PX) * 100));
    this._tearRawPct = pct;   // 节流前先记原始值:松手判阈值用它,不然快划的最后一帧被节流吃掉会误判弹回
    const now = Date.now();
    if (now - this._tearLastTs < 33 && pct < 100) return;   // ~30fps 节流,撕满那帧不丢
    this._tearLastTs = now;
    if (pct > 4 && !this.data.packGrab) {
      this.setData({ packGrab: true });
      motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });    // 咬住封口的那一下
    }
    this._applyTear(pct);
  },
  onPackTouchEnd(e) {
    if (!this._tearActive) return;
    this._tearActive = false;
    const cancelled = !!(e && e.type === 'touchcancel');   // 系统打断(来电/弹窗)≠松手,一律弹回
    const pct = this._tearRawPct || 0;
    if (pct <= 0) {
      // 没拖出撕口 ⇒ 当没发生,交回给 tap;但 4% 抓握反馈可能已经亮了,得撤
      if (this.data.packGrab) this.setData({ packGrab: false });
      return;
    }
    this._dragMoved = true;                  // 同一根手指抬起会再触发 bindtap,吞掉它
    this._packTimers = this._packTimers || [];
    this._packTimers.push(setTimeout(() => { this._dragMoved = false; }, 350));
    if (!cancelled && pct >= TEAR_DONE_PCT) {
      this.setData({ packSnap: true, packTorn: true });   // is-snap 给补完过渡,is-torn 让袋口片翻出
      this._applyTear(100);
      this._packTimers.push(setTimeout(() => this._finishTearAndDeal(90), TEAR_SNAP));
    } else {
      this.setData({ packSnap: true, packGrab: false, tearSealStyle: '', tearMouthStyle: '', tearTeethStyle: '' });
      this._packTimers.push(setTimeout(() => this.setData({ packSnap: false, tearPct: 0 }), TEAR_SNAP + 60));
    }
  },
  /** 撕口进度 → 两个内联 style。封口条的位移/旋转终点(500rpx,-18rpx,5deg)与 fxRip 的
   *  100% 帧一致 —— 拖到底和 tap 播到底必须停在同一个画面。 */
  _applyTear(pct) {
    const p = Math.round(pct * 10) / 10;
    const fade = p < 30 ? 1 : 1 - (p - 30) / 70;   // 前 30% 只位移不褪,和 fxRip 的节奏对齐
    this.setData({
      tearPct: p,
      tearMouthStyle: 'transform:translateX(' + (p - 100) * 4.24 + 'rpx)', tearTeethStyle: 'transform:translateX(' + (100 - p) * 4.24 + 'rpx)',   // r17-L20 P2-3:只动 transform;用 rpx 不用 %(自检:Skyline 上 translate 百分比未验证)
      tearSealStyle: 'transform:translate(' + (p * 5) + 'rpx,' + (p * -0.18) + 'rpx) rotate(' + (p * 0.05) + 'deg);opacity:' + fade.toFixed(2),
    });
  },

  /** 逐张发牌:每张两段 —— fly(弹到扇形弧顶) → land(落格)。
   *  分两段是因为一条 transition 画不出弧;弧顶时刻必须与 WXSS 的 DEAL_ARC 一致。
   *  返回真实排期(ms):节奏靠它断言 —— 靠 sleep 去采样「此刻飞了几张」会被
   *  自动化工具的往返延迟带偏,测出来的是延迟不是节奏。 */
  _dealTiles() {
    this._packTimers = this._packTimers || [];
    const arc = Math.round(DEAL_FLIGHT * DEAL_ARC);
    const schedule = this.data.seatTiles.map((_, i) => ({ i, fly: i * DEAL_STAGGER, land: i * DEAL_STAGGER + arc }));
    schedule.forEach(({ i, fly, land }) => {
      this._packTimers.push(setTimeout(() => this._markTile(i, 'fly'), fly));
      this._packTimers.push(setTimeout(() => {
        this._markTile(i, 'land');
        motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });    // 每张落地一次轻震 = 逐张的那个点
      }, land));
    });
    return schedule;
  },

  /** 发牌是按下标顺序逐张的 ⇒ 第 i 张起飞/落地 = 计数推进到 i+1。
   *  z25(官方 setData 性能指引「只传发生变化的数据」):原来每拍整表重建 seatTiles(6 张 × 2 拍 = 12 次整表),
   *  现在每拍只传一个数字;WXML 用 index < dealFly / dealLand 判类名。 */
  _markTile(i, flag) {
    if (flag === 'fly') { if (i + 1 > this.data.dealFly) this.setData({ dealFly: i + 1 }); }
    else if (i + 1 > this.data.dealLand) this.setData({ dealLand: i + 1 });
  },

  /** 已核销环:等分**间断条**,一家一条,核销一家亮一条。
   *  不用 conic-gradient —— 小程序渲染层不认,会渲成实心灰盘(2026-08-12 实拍);
   *  也不再用「两个半圆各转一半」画连续弧:那读起来是百分比进度,
   *  而这里要表达的是「四家里点亮了几家」,离散的条才对得上。
   *  按 doneCount 点亮前 N 条(不是按 seatTiles 各自的 done):环是计数展示,
   *  连续点亮才读得出进度;这几家本来也没有顺序。 */
  _ringSegs(done, total) {
    const n = Number(total) || 0;
    if (n <= 0) return [];   // 零家商户就零条 —— 抬成 1 会画出一根「0/0」的幽灵条
    const step = 360 / n;
    return Array.from({ length: n }, (_, i) => ({
      key: 'sg' + i,
      deg: (i * step).toFixed(2),
      on: i < done,
    }));
  },

  /** 爆炸六层里的两层需要真实元素:放射光条 + 碎片。WXML 生成不了,只能落成数据。
   *  另外四层(压暗/白闪/彩色光晕/冲击波)是固定节点,由 packBurst 开关。 */
  _fireBlast() {
    const rays = [];
    // 圆形光晕收成核心之后,「四射」全靠光条:条数和长度都得撑得住场面
    const RAYS = Math.round(16 * BLAST_POWER);
    for (let j = 0; j < RAYS; j++) {
      // ⚠️ 起步长度必须大于卡包的半对角线(424×741rpx ⇒ 约 222pt),否则光条整根
      //    埋在包后面(z-index 33 < 包 40),看不到「射出来」这件事。
      const len = 250 + Math.random() * 280;   // 长短拉开差距,齐刷刷等长会读成一个圆
      rays.push({
        id: 'r' + j,
        a: (j / RAYS * 360).toFixed(1),        // 爆心在包正中 ⇒ 全向等分,不偏上半圈
        c: HOLO[j % HOLO.length],
        len: Math.round(len),
        w: (3 + Math.random() * 5).toFixed(1),
        dur: Math.round((430 + Math.random() * 260) * 2),
      });
    }
    const shards = [];
    for (let i = 0; i < BLAST_SHARDS; i++) {
      const ang = (-90 + (Math.random() * 230 - 115)) * Math.PI / 180;
      const d = (90 + Math.random() * 210) * (0.6 + 0.6 * BLAST_POWER);
      const big = Math.random() < 0.3;        // 三成大块碎膜,七成细屑 —— 尺寸一致就读成彩纸
      shards.push({
        id: 's' + i,
        dx: Math.round(Math.cos(ang) * d),
        dy: Math.round(Math.sin(ang) * d + 55),
        rot: Math.round(Math.random() * 900 - 450),
        w: (big ? 7 + Math.random() * 9 : 2 + Math.random() * 4).toFixed(1),
        h: (big ? 11 + Math.random() * 18 : 4 + Math.random() * 8).toFixed(1),
        c: HOLO[i % HOLO.length],
        dur: Math.round((620 + Math.random() * 620) * 2),
      });
    }
    this.setData({ blastRays: rays, blastShards: shards });
  },

  /** 量两件事,两趟(第一趟改行高会挪动瓦片,必须落定后再量瓦片):
   *    ① 行高:瓦片按剩余高度等分 —— 写死 268rpx 时 4 家底下空一大块
   *    ② 飞行几何:每张卡从卡包正中弹出、经扇形弧顶、落格
   *  量不到就整个跳过:seatTiles 里 tx0/ty0 留空串,WXSS 的 var() 兜底 0px,
   *  卡片原地淡入 —— 降级成没有弧,不会消失。 */
  _measureDeal() {
    if (this.data.mode !== 2 || !this.data.seatTiles.length || this.data.packOpen) return;
    // 播放中不量:measuring 会给瓦片挂 transform:none,套在正在飞的卡上就是当场瞬移。
    // 只挡 packOpen 不够 —— 它是全程最后一步才置的。
    if (this.data.packShake || this.data.packTear || this.data.measuring) return;
    const that = this;
    const n = this.data.seatTiles.length;
    let rpx = 0.5;
    try { rpx = (wx.getWindowInfo().windowWidth || 375) / 750; } catch (e) {}
    const GAP = 22 * rpx;

    wx.createSelectorQuery()
      .select('.fx').boundingClientRect()
      .select('.fx-grid').boundingClientRect()
      .exec((r1) => {
        const sv = r1 && r1[0], gr = r1 && r1[1];
        if (!sv || !gr) return;
        // 卡片尺寸恒定:高 = 宽 × 1.38(4 章那一版量出来的比例,用户看过的就是它)。
        // ⚠️ 不要再按剩余屏高等分 —— 那样章数一变卡片就变形,同一个主题换个章数换一套观感。
        //    张数多了让它往下滚:.fx 本来就是 scroll-view。
        const PAD_X = 32 * rpx;
        const tileW = Math.max(80 * rpx, (gr.width - PAD_X * 2 - GAP) / 2);
        const tileH = Math.round(tileW * 1.38);
        // measuring 会给瓦片挂 transform:none(见 index.wxss),量到的就是**布局框**本身。
        // 比从变换后的框反推可靠:那个框同时吃了 scale 和 rotate,反推必然带误差。
        that.setData({ tileH: Math.round(tileH), measuring: true }, () => {
          wx.createSelectorQuery()
            .select('.fx-pack').boundingClientRect()
            .selectAll('.fx-tile').boundingClientRect()
            .select('.fx').boundingClientRect()
            .exec((r2) => {
              const pk = r2 && r2[0], tiles = r2 && r2[1], box = r2 && r2[2];
              if (!pk || !box || !tiles || tiles.length !== n) { that.setData({ measuring: false }); return; }
              const px = pk.left + pk.width / 2, py = pk.top + pk.height / 2;
              // 抛出半径对所有卡取同一个常数 —— 按各自落点距离算会让扇形左右不对称
              const R = pk.height * 0.55;
              const spread = DEAL_SPREAD;
              const geom = [];
              tiles.forEach((t, i) => {
                const lw = t.width, lh = t.height;                 // measuring 态 = 真实布局框
                const cx = t.left + t.width / 2, cy = t.top + t.height / 2;
                const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
                const ang = k * spread;
                const rad = (ang - 90) * Math.PI / 180;
                // 弧顶必须夹在画面内。不夹的话扇形一大、卡片一高,弧顶顶出上边框,
                // 看到的是「卡片从画面外掉进来」。夹坐标比整体下移好 —— 下移会把
                // 「卡片撑满屏幕、底下不留空档」又打回去。
                // 弧顶那一刻卡片是**转着**的(rotate(--rot * .4)),旋转后的外接框比原框大 ——
                // 按未旋转的尺寸留边,4 家会差 11px、6 家差 16px,卡角照样探出上边框。
                const rot2 = Math.abs(ang * 0.6 * 0.4) * Math.PI / 180;
                const ca = Math.abs(Math.cos(rot2)), sa = Math.abs(Math.sin(rot2));
                const w2 = lw * DEAL_MID_SCALE, h2 = lh * DEAL_MID_SCALE;
                const hw = (w2 * ca + h2 * sa) / 2, hh = (w2 * sa + h2 * ca) / 2, PAD = 6;
                let mx = px + Math.cos(rad) * R, my = py + Math.sin(rad) * R;
                mx = Math.min(Math.max(mx, box.left + hw + PAD), box.right - hw - PAD);
                my = Math.min(Math.max(my, box.top + hh + PAD), box.bottom - hh - PAD);
                geom[i] = {
                  tx0: Math.round(px - cx) + 'px', ty0: Math.round(py - cy) + 'px',
                  tx1: Math.round(mx - cx) + 'px', ty1: Math.round(my - cy) + 'px',
                  rot: (ang * 0.6).toFixed(1) + 'deg',
                };
              });
              // 同上:整表重建,不用动态 setData 键
              const nextTiles = that.data.seatTiles.map((t, i) => Object.assign({}, t, geom[i]));
              that.setData({ seatTiles: nextTiles, measuring: false });
            });
        });
      });
  },
  /** 点瓦片 = 进这家商家的**独立页**,不是半屏。
   *  这几家地理上离得很远、跨天逐个去,「打开某一家」是一次独立浏览:
   *  权益条款 / 到店体验 / 营业信息一屏塞不下,半屏也没法单独回跳。
   *  商家页零新增接口 —— 它从本页 nodes 里按 nodeId 取数据。 */
  onSeatTap(e) {
    const id = e.currentTarget.dataset.id;
    if (id == null) return;
    const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(id));
    if (this._lockedTip(node)) return;
    this._openHero(node, Number(e.currentTarget.dataset.idx));
  },
  /** 点大卡片 → 全屏故事流(这一章的剧情),不是进游戏 —— 游戏在底部那个按钮。
   *  自由探索的章节走的是「章节概述」那条路(不是城市定向的块化故事流),所以正文就是
   *  chapter.description 一个文本域:多了按空行分段、少了就一句,不硬凑。 */
  openChapStory() {
    const v = this.data.hero.node || {};
    if (v.storyLocked === true) return;   // 未到访的章不打开(服务端也不下发正文)
    if (this.data.perkOnlyTopic) return;  // FE-G9:整个主题都没有玩法(纯权益探店)时不开故事流
    const chapter = (this.data.chapterCards || []).find((c) => c.id != null && String(c.id) === String(v.chapterId));
    const thoughtKeys = [];
    for (const b of ((chapter && chapter.blocks) || [])) {
      if (!b) continue;
      if (b.type === 'node') {
        const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(b.nodeId));
        if (!node || !node.done) break;
      } else if (b.type === 'thought' && b.thoughtKey && thoughtKeys.indexOf(String(b.thoughtKey)) < 0) {
        thoughtKeys.push(String(b.thoughtKey));
      }
    }
    const text = String(v.chapDesc || '').trim();
    if (!text && !thoughtKeys.length) { cyToast('这一章还没写剧情'); return; }
    const paras = text.split(/\n\s*\n|\r?\n/).map((x) => x.trim()).filter(Boolean).map(handPara).filter(Boolean);   // 段首「[手写]」= 信件 / 便条等特殊文字,单段用手写体
    // 图片块插在第一段之后(只有一段就排在它后面),和文字共用 .st-line ——
    // 用户 09-06 原话:「章节里有图片,也要和文字一样的样式」,所以入场动效必须是同一套。
    const at = paras.length > 1 ? 1 : paras.length;
    const lines = [];
    // 顶部那一大段留白里先立标题:样机靠 40% 的上内边距把第一段推到屏幕中段,
    // 空着不写东西就只是一片黑。标题也吃同一套显形动效。
    if (v.chapName) lines.push({ id: 'ttl', title: v.chapName, meta: v.chapNo || '', in: false, dir: 'up', d: 0 });
    paras.forEach((t, i) => {
      if (i === at && v.chapCover) lines.push({ id: 'img', img: v.chapCover, in: false, dir: 'up', d: 0 });
      lines.push({ id: 'p' + i, text: t.text, hand: t.hand, in: false, dir: 'up', d: 0 });
    });
    if (at >= paras.length && v.chapCover) lines.push({ id: 'img', img: v.chapCover, in: false, dir: 'up', d: 0 });
    this._storyTop = 0;
    audioSession.keepAwake('chapStory', true);
    this.setData({ chapStory: { show: true, open: false, title: v.chapName || '', lines, thoughtKeys,
      audio: v.audio || '', audioDur: v.audioDur || '', playing: false, barAway: false } }, () => {
      this._storyTimer = setTimeout(() => {
        this.setData({ 'chapStory.open': true });
        this._settleStory();          // 首屏那几行不用等滚动,直接显形
        this._startStoryDust();
      }, 30);
    });
    this._refreshChapStoryThoughts();
    this._claimThoughts(thoughtKeys);
  },

  _refreshChapStoryThoughts() {
    if (!this.data.chapStory.show) return;
    const known = this.data.isPreview ? (this._previewThoughts || []) : ((this._routeState && this._routeState.thoughts) || []);
    const lines = this.data.chapStory.lines.filter((line) => !line.thoughtKey);
    (this.data.chapStory.thoughtKeys || []).forEach((key) => {
      const t = known.find((thought) => thought && String(thought.key) === key);
      if (!t) return;
      lines.push({ id: 'thought-' + key, thoughtKey: key, title: String(t.name || ''),
        meta: t.done ? '伏笔 · 已应验' : '伏笔 · 已获得', in: false, dir: 'up', d: 0 });
      if (t.desc) lines.push({ id: 'thought-desc-' + key, thoughtKey: key, text: String(t.desc), in: false, dir: 'up', d: 0 });
    });
    this.setData({ 'chapStory.lines': lines }, () => this._settleStory());
  },

  closeChapStory() {
    if (!this.data.chapStory.show) return;
    if (this._storyTimer) { clearTimeout(this._storyTimer); this._storyTimer = 0; }
    if (this._settleTimer) { clearTimeout(this._settleTimer); this._settleTimer = 0; }
    this._stopStoryDust();
    this._stopChapAudio();
    audioSession.keepAwake('chapStory', false);
    this.setData({ 'chapStory.open': false });
    this._storyTimer = setTimeout(() => this.setData({ 'chapStory.show': false, 'chapStory.lines': [] }), 260);
  },

  onStoryNativeBack() { if (this.data.shopNpc && this.data.shopNpc.show) return; this.closeChapStory(); },

  /** 这一章的音频:常驻在故事流右侧,点一下播、再点暂停。
   *  只有作者真配了 audioUrl 才渲染这颗按钮 —— 没有音频就不留一个点了没反应的壳。 */
  toggleChapAudio() {
    const st = this.data.chapStory;
    if (!st.audio) return;
    if (st.playing) { this._stopChapAudio(); return; }
    if (!this._chapAudio) {
      const ctx = audioSession.register(wx.createInnerAudioContext(), { kind: 'chapter' });
      ctx.src = secureOwnMedia(st.audio);
      // 三个终态都要把按钮态收回去,否则暂停图标会一直亮着
      ctx.onPlay(() => { audioSession.keepAwake('chapAudio', true); this._duckBgm('chap', true); });
      ctx.onPause(() => { audioSession.keepAwake('chapAudio', false); this._duckBgm('chap', false); });
      const idle = () => { audioSession.keepAwake('chapAudio', false); this._duckBgm('chap', false); this.setData({ 'chapStory.playing': false }); };
      ctx.onEnded(idle);
      ctx.onStop(idle);
      ctx.onError(idle);   // z23 静默
      this._chapAudio = ctx;
    }
    this._chapAudio.play();
    this.setData({ 'chapStory.playing': true });
  },

  _stopChapAudio() {
    if (this._chapAudio) { audioSession.unregister(this._chapAudio); try { this._chapAudio.stop(); this._chapAudio.destroy(); } catch (e) {} this._chapAudio = null; this._duckBgm('chap', false); }
    audioSession.keepAwake('chapAudio', false);
    if (this.data.chapStory.playing) this.setData({ 'chapStory.playing': false });
  },

  /** 滚动中不显形 —— tesseract 的手感就是「滑得快时屏幕上没有字」。
   *  只记方向和位移喂给粒子,显形一律等停下来那一刻(70ms 内没有新的滚动事件)。 */
  onStoryScroll(e) {
    if (!this.data.chapStory.show && !this.data.chapterFull) return;
    playBoot.onScroll(this, e);
    this._paperNote(e);
    if (this.data.chapterGameAnchor) this.setData({ chapterGameAnchor: '' });
    const now = Date.now();
    const top = e.detail.scrollTop || 0; if (e.detail.scrollHeight) this._storyScrollH = e.detail.scrollHeight;   // parity-20261207 原型 World.set(p):读到本章几成
    if (this._storyAt != null && top === this._storyTop) return;
    const dt = Math.max(8, now - (this._storyAt || now));
    this._storyVel = Math.abs(top - (this._storyTop || 0)) / dt * 16;
    this._storyDir = top >= (this._storyTop || 0) ? 'up' : 'down';
    this._storyTop = top;
    this._storyAt = now; this._resumeReveal(); if (this._narrHand) this._narrHand();
    if (!this.data.chapterFull || !this.data.dice?.on || this.data.carol) {
      if (this._barT) clearTimeout(this._barT);
      if (!this.data.chapStory.barAway) this.setData({ 'chapStory.barAway': true });
      this._barT = this.data.chapterFull ? setTimeout(() => { this._barT = 0; if (!this._playDisposed && this.data.chapStory.barAway) this.setData({ 'chapStory.barAway': false }); }, 64) : 0;
    }
    if (this._settleTimer) clearTimeout(this._settleTimer);
    this._settleTimer = setTimeout(() => this._settleStory(), 24);
  },

  /** 停下来这一刻,量所有行相对视口的位置:在屏内且还没显形的,让它上浮一行、由虚到实。
   *  出了屏的复位 —— 再滚回来要能重演一次,而不是「向下滚完再向上就没效果了」。 */
  _settleStory() {
    if (this._dicePageLate || (!this.data.chapStory.show && !this.data.chapterFull)) return;
    if (this._dicePet?.avoid) this._dicePet.avoid();
    this._revealAt = Date.now();   // 显形开始:这之后一小会儿内的点击只落定文字(skipReveal)
    if (this.data.chapStory.barAway && !this.data.chapterFull) this.setData({ 'chapStory.barAway': false });   // 停下来,底栏弹回来(故事页没有这条底栏,停稳 64 毫秒才写,滑动里不来回写)
    const that = this;
    const chapterFull = this.data.chapterFull;
    const lines = this.data.chapterFull ? this.data.chapterParas : this.data.chapStory.lines;
    const dir = this._storyDir === 'down' ? 'down' : 'up';
    const skyIds = this._skyLineIds(lines, chapterFull);   // Skyline:列表项按需渲染,只量在屏的行(story-sky.js);WebView = null
    let sq = wx.createSelectorQuery().in(this).select('.st-scroll').boundingClientRect();
    if (skyIds) skyIds.forEach((id) => { sq = sq.select('#' + id).boundingClientRect(); }); else sq = sq.selectAll('.st-line').boundingClientRect();
    playBoot.measure(this, sq, (r) => {
        const box = r && r[0], list = alignRows(lines, skyIds ? (r || []).slice(1).filter(Boolean) : (r && r[1]) || [], chapterFull);
        if (!box || !list.length) return;
        if (chapterFull !== that.data.chapterFull
          || lines !== (chapterFull ? that.data.chapterParas : that.data.chapStory.lines)
          || (!chapterFull && !that.data.chapStory.show)) return;
        if (chapterFull && !that.data.carol) that._readStoryMoments(box, list);
        // 氛围跟着正文流走:取视口里最靠上那一行的基调。空值不切 —— 作者只在要换的地方
        // 插标记,没标记的段落沿用上一个基调(与原型 n.dataset.cos 的取法一致)。
        if (chapterFull) {
          const nextGame = lines.find((line, i) => line.kind === 'game' && line.auto && !line.done
            && list[i] && list[i].top < box.top + box.height * .7 && list[i].bottom > box.top + 80);
          if (nextGame && !that.data.chapterGate.show && !that.data.sessionToolsOpen) that._autoInline(nextGame.nodeId);
          // r17-L07:玩法行进入下方一屏内就预发开局(还没到 70% 线、没自动展开之前)
          const soonGame = lines.find((line, i) => line.kind === 'game' && !line.done && list[i] && list[i].top < box.bottom + box.height && list[i].bottom > box.top);
          if (soonGame) that._prefetchKit(soonGame.nodeId);
          for (let i = 0; i < lines.length; i += 1) {
            const it = list[i];
            if (!it || it.bottom <= box.top || it.top >= box.bottom) continue;
            that._saveReadingPos(lines[i]);
            that._syncStoryScene();
            break;
          }
          // 章节配音:带 narrationVoice 的段进了视口 = 读到这一段(章节卡还盖着 / 别的整屏层盖着时不算;与台词播音按钮 item.voice 分离)
          const narrWait = (that._narrAt || 0) - Date.now();   // AUDIT-PLAY 3.9:开章 4.2 秒后才开始念(原型 walk.js:113)
          if (narrWait > 0) { if (!that._narrT) that._narrT = setTimeout(() => { that._narrT = 0; that.measureChapter(); }, narrWait); }
          else if (!that.data.chapterGate.show && !that._chfullCovered()) {
            that._narration().reveal(...that._narrPick(lines, list, box));   // 2026-12-14 业主:视口里带配音的段;刚点了「边走边听」= 从屏上这一段念到本章末(flow-walk.js _narrPick)
            // (原来的第二行并进了 _narrPick;这一行留着,下面各行的行号不动)
          }
        }
        // 终章反转:反转块一进视口,整章翻成对话框(只翻一次;重开本章复位)
        if (chapterFull && !that.data.storyChat && lines.some((ln, i) => ln.kind === 'reveal' && list[i]
          && list[i].top < box.bottom - 40 && list[i].bottom > box.top + 80)) {
          that.setData({ storyChat: true }, () => that.measureChapter());
          motion.haptic({ type: 'light', reducedMotion: that.data.reducedMotion });
        }
        // 宇宙故事流:上下拖动时，进视口的行按滑动方向(from-top/下方)错开由虚到实浮入；出视口复位以便反向拖回重演
        let order = 0;
        const next = lines.map((ln, i) => {
          const it = list[i];
          if (!it) return ln;
          const cy = it.top + it.height / 2 - box.top;
          const inView = that.data.reducedMotion || (it.bottom > box.top + 80 && it.top < box.bottom - 40);
          if (ln.in && !inView && !chapterFull) return { ...ln, in: false, dir: cy < 0 ? 'down' : 'up', d: 0 };   // STORY-FLOW 1211 业主:故事流显形只在第一次读到时播,回滚不重演
          if (chapterFull && !ln.in && inView && that._penBusy && that._penBusy(ln, i, list, box)) return ln; if (!ln.in && inView) { const d = (order++) * playLook.READ_STAGGER_S; if (chapterFull && ln.fx === 'decode') that._decodeLine(i); if (chapterFull && ln.typedKey) that._markTyped(ln.typedKey); return { ...ln, in: true, dir, d }; }
          return ln;
        });
        // 只发显形状态中真正改变的路径,不把文字、图片与玩法配置整表重传。
        const patch = {};
        const key = chapterFull ? 'chapterParas' : 'chapStory.lines';
        next.forEach((ln, i) => {
          if (ln.in === lines[i].in) return;
          ['in', 'dir', 'd'].forEach(field => {
            if (ln[field] !== lines[i][field]) patch[key + '[' + i + '].' + field] = ln[field];
          });
        });
        if (!Object.keys(patch).length || chapterFull !== that.data.chapterFull
          || lines !== (chapterFull ? that.data.chapterParas : that.data.chapStory.lines)) return;
        that.setData(patch);
      });
  },

  /** 分层漂浮粒子。近景那层画在文字上方(第二张 canvas),会遮住字 —— 这是刻意的景深。
   *  视差幅度大于手指位移:k>1 的层跟手跑得比手快,近的才「近」。 */
  /** 与 index.wxml .chfull 的 is-covered 同一条件:故事流还挂着但被别的整屏层盖住。 */
  _chfullCovered() {
    const d = this.data;
    if (!d.chapterFull || (d.chapStory && d.chapStory.show)) return false;
    const playKit = d.playKit || {}, advancedPlay = d.advancedPlay || {}, journeyCheck = d.journeyCheck || {};
    return d.screen === 'gamePlay' || !!(d.album && d.album.show) || !!(playKit.show && !playKit.pop && !playKit.quiz)
      || !!(advancedPlay.show && !playKit.kit && !(journeyCheck.show && journeyCheck.present === 'inline') && !(d.dice && d.dice.on));
  },
  /** L01-037:把上一次闪过的那一段落回不闪(只动那一段;段落已被重铺掉就不写)。 */
  _clearFlick() {
    const k = this._flickIdx;
    this._flickIdx = -1;
    if (k == null || k < 0) return;
    const paras = this.data.chapterParas || [];
    // 闪的 90ms 里若有段落被移走重排(如旅程打卡块挪成整屏),那一段换了下标:按 flick 找回,否则会永远停在 .2 透明度
    const at = paras[k] && paras[k].flick ? k : paras.findIndex((p) => p && p.flick);
    if (at >= 0) this.setData({ ['chapterParas[' + at + '].flick']: false });
  },
  _startStoryDust() {
    this._stopStoryDust(true);   // L01-077 只重启粒子:状态栏在关故事流的路径上才复位,重量不再白→黑→白闪一下
    this._storyStatusBar(true); /* 浅底主题:故事流在屏上时状态栏黑字 */
    if (this.data.reducedMotion) return;      // 降低动态:静止的星点即可,不跑 rAF
    // 越往后越不正常 · 第 1 档起「字偶尔闪」:隔几秒挑一段带档位的闪 90ms(不占 keyframes 额度)
    if (this.data.carol || (this.data.chapterParas || []).some(p => p.odd >= 1)) this._oddTimer = setInterval(() => {
      if (this._chfullCovered() || this._themeHidden || this._playDisposed) return;
      const odd = (this.data.chapterParas || []).filter((p) => p.odd >= 1 && p.in);
      if (!odd.length) return;
      // L01-037(业主 2026-11-24 默认 A):闪烁只更新被挑中的那一段(路径更新),不再改一个全局量让整章逐段重比
      this._clearFlick();
      const pick = odd[Math.floor(Math.random() * odd.length)];
      const k = (this.data.chapterParas || []).indexOf(pick);
      if (k < 0) return;
      this._flickIdx = k;
      this.setData({ ['chapterParas[' + k + '].flick']: true });
      this._oddOffTimer = setTimeout(() => { this._oddOffTimer = null; this._clearFlick(); }, 90);   // L01-059 收在 _stopStoryDust
    }, 4200);
    if (this._look && !this._look.legacy) { this._wxSyncAt = 0; this._syncChapterWx(Date.now()); }   // 1.06 去掉画布循环后,本章雨雪在开页 / 换章时同步
  },

  /** 存档:读到的段落(同一段不重复写)。预览 / 缺身份时 scope 取不到 key,自然不存。 */
  _saveReadingPos(line) {
    if (!line || this._chapterReadCursor || this.data.isPreview || this.data.isMock) return;
    const chapterId = String((this.data.chapter || {}).id || '');
    const mark = chapterId + ':' + line.i;
    if (!chapterId || this._lastReadingMark === mark) return;
    this._lastReadingMark = mark;
    storyResume.patch(this._runSessionScope(), { pos: { chapterId, i: line.i, nodeId: line.nodeId ? String(line.nodeId) : '' } }); storyContinuous.noteRead(this._runSessionScope(), chapterId, line.i); this._xmasNote(line);
  },
  /**
   * 中途退出重进(每次进页面只做一次):退出时开着玩法 → 直接重开它;否则滚回上次读到的那一段。
   * 那一段已经不在(作者改过、或本章还没解锁到那)就留在章首,不乱跳。
   */
  _resumeStory() {
    if (this._chapterReadCursor || !this._isPlayAccountCurrent() || this._resumeTried || this.data.isPreview || this.data.isMock) return;
    this._resumeTried = true; if (this.data.doneCount > 0 && !this.data.allDone && !(this.data.modern && !this.data.carol)) cyToast('从第' + (this.data.doneCount + 1) + '站继续'); // review-1221 P1-2:重进先说从哪一站接着走
    const saved = storyResume.read(this._runSessionScope()); if (this._diceTop(saved)) return;
    const paras = this.data.chapterParas || [];
    const openId = String(saved.openNodeId || '');
    const open = openId && (this.data.nodes || []).find((n) => String(n.nodeId) === openId && !n.done);
    if (open && paras.some((p) => p.kind === 'game' && String(p.nodeId) === openId)) {
      this.startStoryGame({ currentTarget: { dataset: { nodeid: openId } } });
      return;
    }
    const pos = saved.pos;
    if (!pos || String(pos.chapterId) !== String((this.data.chapter || {}).id)) { this._landCurrent(); return; }
    const hit = pos.nodeId ? paras.find((p) => String(p.nodeId) === pos.nodeId) : paras.find((p) => p.i === Number(pos.i));
    if (!hit || hit.i === 0) { this._landCurrent(); return; }
    const anchor = hit.nodeId ? 'chapter-game-' + hit.nodeId : 'chapter-block-' + hit.i;
    const sessionKey = this._sessionKey();
    const chapterId = String((this.data.chapter || {}).id || '');
    const epoch = this._runRestoreEpoch;
    this.setData({ chapterGameAnchor: '' }, () => {
      if (!this._isPlayAccountCurrent() || epoch !== this._runRestoreEpoch
          || sessionKey !== this._sessionKey()
          || chapterId !== String((this.data.chapter || {}).id || '')) return;
      this._landAt(anchor);   // STORY-FLOW 1211:落点让出顶栏 / 罗盘(chrome.contentTop),不压在 HUD 下
    });
  },

  /** @param {boolean} [keepBar] 只停粒子(重量 / 重启),不把状态栏当成故事流已收起 */
  _stopStoryDust(keepBar) {
    clearInterval(this._oddTimer); if (!keepBar) this._storyStatusBar(false);
    this._oddTimer = 0;
    if (this._oddOffTimer) { clearTimeout(this._oddOffTimer); this._oddOffTimer = null; if (!this._playDisposed) this._clearFlick(); }
    ['stBack', 'stFront'].forEach((id) => {
      if (this['_dustWait' + id]) { clearTimeout(this['_dustWait' + id]); this['_dustWait' + id] = 0; }
    });
    this._dust = null;
    Object.keys(this._dustCanvases || {}).forEach(id => {
      const cv = this._dustCanvases[id];
      if (this['_raf' + id]) cv.cancelAnimationFrame(this['_raf' + id]);
      this['_raf' + id] = 0;
    });
    this._dustCanvases = null;
  },

  /** 店铺卡 → 店铺分身对话。开场是一句居中大字问候,商家自己写了 greeting 就用他的,
   *  没写才回落到按时段拼的那句 —— 不要用模板顶掉作者写过的话。 */
  openShopNpc() {
    const v = this.data.hero.node || {};
    if (!v.nodeId) { cyToast('这家店还没有可对话的分身'); return; }
    if (!v.npcName) { cyToast('这家还没有店铺分身'); return; }
    const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(v.nodeId)) || {};
    const h = new Date().getHours();
    const hi = (h < 6 ? '凌晨好' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好');
    const authored = node.npc && node.npc.greeting ? String(node.npc.greeting).trim() : '';
    this.setData({
      shopNpc: {
        show: true, open: false, name: v.npcName,
        greeting: authored || (hi + '，我是' + v.npcName + '，欢迎来到' + (v.name || '我们店铺')),
        started: false, msgs: [], input: '', thinking: false, thinkPhase: 0, nodeId: v.nodeId, recording: false, voiceId: 0,
      },
    }, () => {
      this._npcRy = 0;
      // L01-150:开场这一拍若已经卸载,不再 setData;已经进后台也不把 L01-079 停掉的呼吸重新拉起来
      this._npcTimer = setTimeout(() => {
        this._npcTimer = 0;
        if (this._playDisposed || !this.data.shopNpc || !this.data.shopNpc.show) return;
        this.setData({ 'shopNpc.open': true });
        if (!this._themeHidden) this._startNpcFigure();
      }, 30);
    });
  },

  /** 画那个人形。几何由 utils/npc-figure 生成(纯函数,可单测),这里只负责上色与绘制 ——
   *  色值必须留在本文件:玩家端整页单色有契约扫描,扫的是这几个文件。 */
  _startNpcFigure() {
    const that = this;
    wx.createSelectorQuery().in(this).select('#npcFig').fields({ node: true, size: true }).exec((res) => {
      // L01-150:查询回来时人已经离开,这一帧不再开呼吸(前台仍照常画)
      if (that._playDisposed || that._themeHidden || !that.data.shopNpc || !that.data.shopNpc.show) return;
      const item = res && res[0];
      if (!item || !item.node) return;
      const cv = item.node, ctx = cv.getContext('2d');
      let dpr = 2; try { dpr = wx.getWindowInfo().pixelRatio || 2; } catch (e) {}
      cv.width = item.width * dpr; cv.height = item.height * dpr; ctx.scale(dpr, dpr);
      const W = item.width, H = item.height;
      const model = npcFigure.buildFigure();
      const draw = (ry, bob) => {
        ctx.clearRect(0, 0, W, H);
        ctx.save(); ctx.translate(0, bob);
        const proj = npcFigure.project(model.verts, ry, W, H);
        const faces = npcFigure.shadeFaces(model.verts, model.faces, ry, proj);
        for (const f of faces) {
          const t = model.faces[f.idx];
          const a = proj.p[t[0]], b = proj.p[t[1]], c = proj.p[t[2]];
          // ⚠️ 必须用**不透明**灰阶。半透明填充下,补缝用的重叠区会把 alpha 叠一倍 ——
          //    实拍两轮都栽在这:先是描边描出线框人,再是微膨胀涨出亮网格。
          //    不透明之后重叠只是同色重画,缝彻底看不见了。整体轻重交给画布的 opacity。
          const g = Math.round(28 + f.shade * 86);   // 28..114:再暗就比下面的名字还弱,形象反而成了背景
          ctx.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';  /* ds-ok 人形的体积明暗,中性灰阶不是色板色 */
          // 沿质心把三角微微涨 0.4px,盖住抗锯齿留下的发丝缝
          const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3;
          ctx.beginPath();
          for (const q of [a, b, c]) {
            const dx = q[0] - mx, dy = q[1] - my, L = Math.sqrt(dx * dx + dy * dy) || 1;
            const px = q[0] + dx / L * 0.4, py = q[1] + dy / L * 0.4;
            if (q === a) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      };
      that._drawNpcFig = draw;
      that._npcCanvas = cv;          // 收起时要拿它 cancelAnimationFrame,不能只把句柄置 0
      if (that.data.reducedMotion) { draw(that._npcRy || 0, 0); return; }   // 降低动态:不跑循环,转身由 onNpcTouchMove 直接重画
      const t0 = Date.now();
      const loop = () => {
        if (!that.data.shopNpc.show || that._themeHidden || that._playDisposed) return;
        draw(that._npcRy || 0, Math.sin((Date.now() - t0) / 1400) * 5);   // 呼吸式浮动
        that._rafNpcFig = cv.requestAnimationFrame(loop);
      };
      loop();
    });
  },

  /** 真取消,不是只把句柄置 0:loop 里那句 `if (!show) return` 只在**下一帧**才生效,
   *  置 0 期间画布仍在跑一帧。canvas 的 rAF 要用同一个 canvas 节点去 cancel。 */
  _stopNpcFigure() {
    if (this._npcCanvas && this._rafNpcFig) {
      try { this._npcCanvas.cancelAnimationFrame(this._rafNpcFig); } catch (e) {}
    }
    if (this._npcCanvas && this._playDisposed) this._npcCanvas.width = this._npcCanvas.height = 0;   // 只在离开时缩,收起还要淡出
    this._drawNpcFig = null; this._rafNpcFig = 0; this._npcCanvas = null;
  },

  /** 形象跟手左右转。几何是真的绕 Y 轴转,不是把一张平面剪影压扁 ——
   *  ±38° 是样机定的幅度,再大就看见后脑勺,分身「在跟你说话」的感觉就没了。 */
  onNpcTouchStart(e) { this._npcX = e.touches[0].pageX; this._npcRy0 = this._npcRy || 0; },
  /** L01-078/087 + H6:转角只存在实例上(模板从不读它),拖动不再 setData;
   *  有呼吸循环时下一帧就会读到,降低动态没有循环,就地重画一次。 */
  onNpcTouchMove(e) {
    if (this._npcX == null) return;
    const dx = e.touches[0].pageX - this._npcX;
    const ry = Math.max(-38, Math.min(38, (this._npcRy0 || 0) + dx * 0.35));
    if (Math.abs(ry - (this._npcRy || 0)) < 1) return;
    this._npcRy = Math.round(ry);
    if (!this._rafNpcFig && typeof this._drawNpcFig === 'function') this._drawNpcFig(this._npcRy, 0);
  },
  onNpcTouchEnd() { this._npcX = null; },

  closeShopNpc() {
    this._cancelShopRecording();
    if (!this.data.shopNpc.show) return;
    this._shopNpcConversationEpoch = (this._shopNpcConversationEpoch || 0) + 1;
    if (this._npcTimer) { clearTimeout(this._npcTimer); this._npcTimer = 0; }
    this._stopThinkBeat();
    this._stopShopNpcVoice();
    this._stopNpcFigure();
    this.setData({ 'shopNpc.open': false });
    this._npcTimer = setTimeout(() => this.setData({ 'shopNpc.show': false }), 260);
  },

  /** 点输入框问候语就让位 —— 和样机一致:大字只在还没开口时占着中间那块地方。 */
  onShopNpcFocus() { if (!this.data.shopNpc.started) this.setData({ 'shopNpc.started': true }); },
  onShopNpcInput(e) { this.setData({ 'shopNpc.input': e.detail.value }); },

  /** 按住说话。松开就上传转写,转写出来的文字**走和打字完全相同**的那条链路 ——
   *  所以「点了语音就回不了打字」在结构上不成立:输入框一直在,语音只是它旁边的另一个入口。 */
  _isShopRecordingCurrent(intent) {
    const conversation = this.data.shopNpc;
    return !!intent && this._shopRecordingIntent === intent && !intent.cancelled
      && this._isPlayAccountCurrent() && intent.owner === this._playOwner
      && intent.sessionKey === this._sessionKey()
      && intent.epoch === this._shopNpcConversationEpoch && conversation === intent.conversation
      && conversation.show && conversation.open !== false && conversation.nodeId === intent.nodeId;
  },
  _releaseShopRecording(intent) {
    if (intent.rec) {
      try { if (intent.rec.offStop) intent.rec.offStop(intent.onStop); } catch (e) {}
      try { if (intent.rec.offError) intent.rec.offError(intent.onError); } catch (e) {}
    }
    if (this._shopRecordingIntent === intent) this._shopRecordingIntent = null;
  },
  _cancelShopRecording() {
    const intent = this._shopRecordingIntent;
    if (!intent) return;
    const current = this._isShopRecordingCurrent(intent);
    intent.cancelled = true;
    if (current) this.setData({ 'shopNpc.recording': false });
    if (!intent.rec) { this._releaseShopRecording(intent); return; }
    // Keep its terminal listener until stop settles; a new press must not consume this stop event.
    if (intent.stopping) return;
    intent.stopping = true;
    try { intent.rec.stop(); } catch (e) { this._releaseShopRecording(intent); }
  },
  onVoiceStart() {
    const s = this.data.shopNpc;
    if (!this._isPlayAccountCurrent() || !s.show || s.open === false || s.thinking || this._shopRecordingIntent) return;
    const intent = { owner: this._boundPlayOwner(), conversation: s, nodeId: s.nodeId,
      epoch: this._shopNpcConversationEpoch, sessionKey: this._sessionKey() };
    this._shopRecordingIntent = intent;
    wx.authorize({ scope: 'scope.record' })
      .then(() => {
        if (this._isShopRecordingCurrent(intent)) this._beginRecord(intent);
        else this._releaseShopRecording(intent);
      })
      .catch(() => {
        const current = this._isShopRecordingCurrent(intent);
        this._releaseShopRecording(intent);
        if (current) cyToast('没有录音权限，先在设置里打开');
      });
  },

  _beginRecord(intent) {
    if (!this._isShopRecordingCurrent(intent)) return;
    const rec = wx.getRecorderManager();
    intent.rec = rec;
    intent.onStop = (res) => {
      const current = this._isShopRecordingCurrent(intent);
      this._releaseShopRecording(intent);
      if (!current) return;
      this.setData({ 'shopNpc.recording': false });
      if (!res || !res.tempFilePath || (res.duration || 0) < 500) return;
      this._sendVoice(res.tempFilePath);
    };
    intent.onError = () => {
      const current = this._isShopRecordingCurrent(intent);
      this._releaseShopRecording(intent);
      if (!current) return;
      this.setData({ 'shopNpc.recording': false }); cyToast('录音出错了');
    };
    rec.onStop(intent.onStop); rec.onError(intent.onError);
    try {
      rec.start({ duration: 60000, format: 'mp3', sampleRate: 16000, numberOfChannels: 1 });
      this.setData({ 'shopNpc.recording': true, 'shopNpc.started': true });
    } catch (e) { intent.onError(); }
  },

  onVoiceEnd() {
    const intent = this._shopRecordingIntent;
    if (!intent) return;
    if (!intent.rec) { intent.cancelled = true; this._releaseShopRecording(intent); return; }
    if (intent.stopping) return;
    intent.stopping = true;
    try { intent.rec.stop(); } catch (e) { intent.onError(); }
  },

  onVoiceCancel() { this._cancelShopRecording(); },

  /** 语音走**统一上传通道的 uploadOne**,不裸调 wx.uploadFile ——
   *  裸调会漏掉认证头构造,而这条链路是要花钱的写操作。
   *  这里用 uploadOne 而不是 uploadAll:后者强制结果里带文件地址,而语音刻意不落盘,
   *  返回的是分身的回答。 */
  _shopNpcRequestContext() {
    const conversation = this.data.shopNpc;
    if (!this._isPlayAccountCurrent() || !conversation || !conversation.show || conversation.open === false) return null;
    const sequence = this._shopNpcRequestSequence = (this._shopNpcRequestSequence || 0) + 1;
    return { conversation, nodeId: conversation.nodeId, sequence, epoch: this._shopNpcConversationEpoch,
      sessionKey: this._sessionKey(), settled: false };
  },

  _isShopNpcRequestCurrent(context) {
    const conversation = this.data.shopNpc;
    return !!context && !context.settled && this._isPlayAccountCurrent()
      && context.sequence === this._shopNpcRequestSequence && context.epoch === this._shopNpcConversationEpoch
      && context.sessionKey === this._sessionKey() && conversation === context.conversation
      && conversation.show && conversation.open !== false && conversation.nodeId === context.nodeId;
  },

  _sendVoice(filePath) {
    const context = this._shopNpcRequestContext();
    if (!context) return;
    const s = context.conversation;
    const that = this;
    this.setData({ 'shopNpc.thinking': true });
    this._startThinkBeat();
    app.getUploadClient().uploadOne(filePath, {
      path: '/api/ai/npc/voice-chat',
      formData: { nodeId: s.nodeId, requestId: uuid4() },
      onDone(r) {
        if (!that._isShopNpcRequestCurrent(context)) return;
        context.settled = true;
        if (!r.ok) { that._pushShopNpcReply(r.msg || '没听清，再说一次'); return; }
        const d = r.data;
        // 先把识别出的原话作为我方消息补上 —— 玩家要能看见自己被听成了什么
        const asr = d.asr || '（语音）';
        const msgs = that.data.shopNpc.msgs.concat([{ id: that.data.shopNpc.msgs.length + 1, role: 'me', text: asr }]);
        that.setData({ 'shopNpc.msgs': msgs });
        const reply = (d.data && (d.data.safeText || d.data.text)) || '';
        that._pushShopNpcReply(reply || '这个我说不好，你到店里当面问我一次。', undefined,
          d.data && d.data.audioUrl);
      },
    });
  },

  /** 物理返回:对话层是页内层,不能让返回键直接退出整页。 */
  onShopNpcNativeBack() { this.closeShopNpc(); },

  /** 问一句。requestId 由本端生成,后端按 (user, requestId) 幂等 ——
   *  网络抖动重发不会二次调用模型、不会二次计费。 */
  sendShopNpc() {
    const s = this.data.shopNpc;
    const text = String(s.input || '').trim();
    if (!text || s.thinking) return;
    const msgs = s.msgs.concat([{ id: s.msgs.length + 1, role: 'me', text }]);
    this.setData({ 'shopNpc.msgs': msgs, 'shopNpc.input': '', 'shopNpc.thinking': true, 'shopNpc.started': true });
    this._startThinkBeat();
    if (this._askShopNpc(text) === false) this._releaseNpcThinking();
  },
  /** L01-081:发不出去(账号已换 / 对话正在关)时把「正在输入…」收回来,输入框不卡住。 */
  _releaseNpcThinking() {
    this._stopThinkBeat();
    if (!this._playDisposed && this.data.shopNpc && this.data.shopNpc.thinking) this.setData({ 'shopNpc.thinking': false, 'shopNpc.thinkPhase': 0 });
  },

  /** 真正发问那一段。打字与「重答」共用 —— 兜底文案的口径只能有一份。
   *  @param replaceIdx 传了就改写这一条(重答),不传则追加一条(正常问答)。 */
  _askShopNpc(text, replaceIdx) {
    const context = this._shopNpcRequestContext();
    if (!context) return false;
    const that = this;
    const requestId = uuid4();
    req('/api/ai/npc/shop-chat', 'POST', { requestId, nodeId: context.nodeId, message: text }, { 'content-type': 'application/json' }).then((r) => {
      if (!that._isShopNpcRequestCurrent(context)) return;
      context.settled = true;
      const d = (r && r.data) || {};
      // safeText 是后端在拒绝/失败时给的安全兜底文案;正常回答也走同一个字段。
      const reply = d.safeText || d.text || '';
      // ⚠️ 重答失败时**不能覆盖**原来那条:玩家点「重答」是想要个更好的答案,
      //    结果把已经拿到的好答案换成一句「网络异常」,等于为了再问一次把答案弄丢了。
      //    失败就保住原文,错误走轻提示。(2026-09-08 实拍抓到)
      if (!reply && replaceIdx != null) {
        that._stopThinkBeat();
        that.setData({ 'shopNpc.thinking': false, 'shopNpc.thinkPhase': 0 });
        cyToast(r && r.msg ? String(r.msg) : '没问成，原来那条还在');
        return;
      }
      // ⚠️ 接口被闸掉(店铺分身对话默认关)或没配人设时,不要编一句「我有点忙」——
      //    那是假话,玩家会一直重试。把服务端说的原话端出来。
      that._pushShopNpcReply(reply || (r && r.msg ? String(r.msg) : '这个我说不好，你到店里当面问我一次。'),
        replaceIdx, d.audioUrl);
    });
  },

  /** @param replaceIdx 传了就改写这一条(重答),不传则追加。
   *  F06:语音回复不再自动播放 —— 音频地址记在这条消息上,气泡下出「播放」,玩家点了才出声。 */
  _pushShopNpcReply(text, replaceIdx, audioUrl) {
    this._stopThinkBeat();
    if (!this.data.shopNpc.show) return;   // 已经收起来了就别再往里塞
    const old = this.data.shopNpc.msgs;
    const target = old[replaceIdx];
    const voice = typeof audioUrl === 'string' ? audioUrl : '';
    // 重答换掉的那条正在播:旧语音已经不是这段话了,停掉
    if (target && target.role === 'ai' && this.data.shopNpc.voiceId === target.id) this._stopShopNpcVoice();
    const msgs = target && target.role === 'ai'
      // id 保持不变:换了 id 会让 wx:key 判成新节点,整条重新入场闪一下
      ? old.map((m, i) => (i === replaceIdx ? { ...m, text, audioUrl: voice } : m))
      : old.concat([{ id: old.length + 1, role: 'ai', text, audioUrl: voice }]);
    this.setData({ 'shopNpc.msgs': msgs, 'shopNpc.thinking': false, 'shopNpc.thinkPhase': 0 });
  },

  /** 回复气泡上的「播放 / 停止」:点哪条播哪条,再点同一条停。 */
  toggleNpcVoice(e) {
    const msg = (this.data.shopNpc.msgs || [])[Number(e && e.currentTarget && e.currentTarget.dataset.idx)];
    if (!msg || msg.role !== 'ai' || !msg.audioUrl) return;
    if (this.data.shopNpc.voiceId === msg.id) { this._stopShopNpcVoice(); return; }
    this._playShopNpcVoice(msg.audioUrl, msg.id);
  },

  _playShopNpcVoice(audioUrl, msgId) {
    if (!audioUrl) return;
    this._stopShopNpcVoice();
    const audio = audioSession.register(wx.createInnerAudioContext(), { kind: 'npc' });
    this._shopNpcVoiceAudio = audio;
    audio.src = secureOwnMedia(audioUrl);
    audio.onEnded(() => { if (this._shopNpcVoiceAudio === audio) this._stopShopNpcVoice(); });
    audio.onError(() => { if (this._shopNpcVoiceAudio === audio) { this._stopShopNpcVoice(); cyToast('这段语音放不出来'); } });
    this.setData({ 'shopNpc.voiceId': msgId || 0 });
    audio.play();
  },

  _stopShopNpcVoice() {
    if (this.data.shopNpc && this.data.shopNpc.voiceId) this.setData({ 'shopNpc.voiceId': 0 });
    if (!this._shopNpcVoiceAudio) return;
    audioSession.unregister(this._shopNpcVoiceAudio);
    try { this._shopNpcVoiceAudio.stop(); this._shopNpcVoiceAudio.destroy(); } catch (e) {}
    this._shopNpcVoiceAudio = null;
  },

  /** 等待名条的第二拍:「{名} 正在输入…」→「正在回答」。
   *  一句话不动地挂着,超过一秒就像卡住了;换一拍是在说「还在,只是慢」。 */
  _startThinkBeat() {
    this._stopThinkBeat();
    this.setData({ 'shopNpc.thinkPhase': 0 });
    this._thinkTimer = setTimeout(() => {
      if (this.data.shopNpc.thinking) this.setData({ 'shopNpc.thinkPhase': 1 });
    }, 1200);
  },

  _stopThinkBeat() {
    if (this._thinkTimer) { clearTimeout(this._thinkTimer); this._thinkTimer = 0; }
  },

  /** 复制这一条回答。分身说的话经常是地址、年份、暗号 —— 记不住就得能带走。 */
  copyNpcMsg(e) {
    const text = String(e.currentTarget.dataset.text || '');
    if (!text) return;
    wx.setClipboardData({ data: text });
  },

  /** 重答:把这条回答**之前**最近的那句我方提问原样再问一次,新答案**改写原来那一条**。
   *  两条都不做:不写回输入框(会覆盖玩家正在打的字)、不追加一条新回答
   *  (同一个问题挂两个答案,读起来像分身自言自语说了两遍)。 */
  retryNpcMsg(e) {
    const s = this.data.shopNpc;
    if (s.thinking) return;
    const idx = Number(e.currentTarget.dataset.idx);
    let ask = '';
    for (let i = idx - 1; i >= 0; i--) {
      if (s.msgs[i] && s.msgs[i].role === 'me') { ask = s.msgs[i].text; break; }
    }
    if (!ask) return;
    this.setData({ 'shopNpc.thinking': true });
    this._startThinkBeat();
    if (this._askShopNpc(ask, idx) === false) this._releaseNpcThinking();
  },

  /** 卡片飞到位之后自转一整圈:一圈之内正面、右脊、背面、左脊各露一次,
   *  「这张卡是有厚度的、背面写着章节」这件事不用文案说,转一圈就看见了。
   *  ⚠️ 用定时器逐帧推 --ry 而不是 CSS animation:转完要**停在 0°**并接上呼吸浮动,
   *  animation 结束回到初值会闪一下,而且中途被手指接管时没法平滑接续。 */
  _spinHeroCard() {
    if (this.data.reducedMotion) { this.setData({ 'hero.spun': true }); return; }
    const that = this;
    if (this._spinTimer) clearTimeout(this._spinTimer);
    this._spinTimer = setTimeout(() => {
      const t0 = Date.now(), DUR = 1100;
      const step = () => {
        if (!that.data.hero.show) return;
        if (that._cardDrag) { that.setData({ 'hero.spun': true }); return; }   // 手指接管:角度交给拖动
        const p = Math.min(1, (Date.now() - t0) / DUR);
        // easeInOutCubic:起步慢、中段快、收尾稳,跟样机同一条
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        const ry = Math.round(360 * e) % 360;
        that.setData({ 'hero.ry': ry, 'hero.turned': turnedAt(ry) });
        if (p < 1) { that._spinTimer = setTimeout(step, 16); }   // 复用同一个句柄:延时与逐帧不会同时在跑,收起时才真能取消
        else { that.setData({ 'hero.ry': 0, 'hero.spun': true, 'hero.turned': false }); }   // 收在正面,再交给呼吸浮动
      };
      step();
    }, 350);
  },

  /** 跟手左右转、竖向代滚都在渲染层(heroMotion)。逻辑层只收三下:开始停自转、竖向 scrollTo、松手把吸附角写回。 */
  onHeroDragBegan() {
    this._cardDrag = true;
    if (this._spinTimer) { clearTimeout(this._spinTimer); this._spinTimer = 0; }
    if (this.data.hero.show && !this.data.hero.spun) this.setData({ 'hero.spun': true });
  },
  onHeroDragScroll(e) {
    if (this._playDisposed || !this.data.hero.show) return;
    const top = Math.max(0, Math.round((e && e.top) || 0));
    this._heroScrollTop = top;
    const node = this._heroScrollNode;
    if (node && node.scrollTo) { node.scrollTo({ top: top, animated: false }); return; }
    if (this._heroScrollQuery) return;
    this._heroScrollQuery = true;
    wx.createSelectorQuery().in(this).select('.fx-hero__body').node().exec((res) => {
      this._heroScrollQuery = false;
      if (this._playDisposed || !this.data.hero.show) return;
      const next = res && res[0] && res[0].node;
      if (!next || !next.scrollTo) return;
      this._heroScrollNode = next;
      next.scrollTo({ top: this._heroScrollTop || 0, animated: false });
    });
  },
  onHeroDragEnded(e) {
    this._cardDrag = false;
    if (!e || e.ry == null || this._playDisposed || !this.data.hero.show) return;
    const snap = e.ry;
    this.setData({ 'hero.ry': snap, 'hero.spun': true, 'hero.turned': turnedAt(snap) });
  },

  /** 导航行:整卡是进分身对话,这一行单独接管,catchtap 在 wxml 那侧靠独立 view 分开。
   *  没有坐标就不假装能导航 —— 提示一句比打开一张空白地图诚实。 */
  openHeroNav() { if (this._navHaptic) this._navHaptic();   // proto-1208 原型 openInMaps vibrate(10)
    const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(this.data.hero.node.nodeId));
    const lng = node && Number(node.lng), lat = node && Number(node.lat);
    if (!lng || !lat) { cyToast('这家还没标位置'); return; }
    wx.openLocation({ longitude: lng, latitude: lat, name: node.name || '', address: node.address || '', scale: 18 });
  },

  _canContinueMerchantGames() {
    return Number(this.data.mode) === 2 && this._playable === true
      && (this.data.nodes || []).some((node) => Number(node.merchantId) > 0
        && node.arrived && node.hasGame && node.hasTemplate && !node.gameDone);
  },
  _heroEntryDisabled(node) {
    // 自由探索核销是服务开始，已到店的未完成玩法仍走原游戏入口。
    return !!node.done && !(Number(this.data.mode) === 2 && Number(node.merchantId) > 0
      && node.arrived && node.hasGame && node.hasTemplate && !node.gameDone);
  },
  /** 卡片详情的正文投影。三件事分明:章节是章节的、店铺是店铺的、游戏是游戏的 ——
   *  混着写玩家分不清「这段讲的是这一章」还是「这段讲的是这个玩法」。
   *  ⚠️ 只读已下发字段,不在这里补默认文案:没有的段直接不渲染,比编一句占位诚实。 */
  _heroView(node) {
    const chap = ((this.data.chapterCards || []).filter((c) => c.id != null
      && String(c.id) === String(node.chapterId))[0]) || null;
    // 「怎么玩」= 商家/主办方写的规则说明,按换行拆条;拆不出多条就当一段正文。
    const howto = String(node.rule || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const perk = node.perk || null;
    const meta = [];
    if (node.duration) meta.push({ icon: 'clock', text: node.duration });
    if (node.players) meta.push({ icon: 'mtab-customers', text: node.players });
    if (perk && perk.name) meta.push({ icon: 'gift', text: perk.name });
    return {
      nodeId: node.nodeId,
      chapterId: node.chapterId, isMerchant: Number(node.merchantId) > 0,
      // FE-G1:没有玩法的店(heroEnter 直进权益页)主按钮写「我已到店 / 查看权益」,不写「到店打卡 / 继续互动」
      perkOnly: Number(this.data.mode) === 2 && Number(node.merchantId) > 0 && !node.hasGame && !node.hasAdvanced,
      name: node.name, imgUrl: String(node.imgUrl || '').split(',')[0], imgHidden: !!node.imgHidden, photo: node.photo || '', done: !!node.done,
      entryDisabled: this._heroEntryDisabled(node),
      // ① 章节
      chapMeta: chap ? ('本章 · ' + (chap.meta || '')) : '',
      chapNo: chap ? (chap.meta || '') : '',      // 卡面眉标用的是不带「本章」前缀的那一版
      chapName: chap ? (chap.title || '') : '',
      chapDesc: chap ? (chap.description || chap.sub || '') : '',
      audio: node.audio || '', audioDur: node.audioDur || '',
      chapCover: (chap && chap.cover) || String(node.imgUrl || '').split(',')[0] || '',
      playName: node.gameTitle || '',
      // ⚠️ 这里**不再**把整章正文分段下发到详情:章节正文只出现在故事流里。
      // 详情重复念一遍会让「点进故事流」失去理由(用户 9-07 口径:「章节详情里不写章节内容」)。
      // 卡片背面只承载开头那一段(卡面装不下整章,长章节会溢出去)
      ...(this.data.storyGate && node.storyLocked === true ? feVisit.tileView(node, this._loc ? this._distText(node) : '') : {}),
      chapLead: (chap ? String(chap.description || chap.sub || '') : '')
        .split(/\n\s*\n|\r?\n/).map((x) => x.trim()).filter(Boolean)[0] || '',
      hook: node.hookText || '',
      // ② 店铺
      address: node.address || '', businessTime: node.businessTime || '',
      npcName: node.npc && node.npc.name ? node.npc.name : '',
      // ③ 游戏
      gameKind: node.vm === 2 ? '拍照任务' : (node.vm === 3 || node.vm === 1 ? '答题' : (node.vm === 4 ? '现场打卡' : '')),
      gameTitle: node.gameTitle || '', gameMeta: meta,
      howto, materials: node.materials || '',
      // ⑤ 本店权益
      perkName: perk ? (perk.name || '') : '',
      perkRule: perk ? (perk.redeemRule || '到店出示核销') : '',
      perkValid: (function () {
        const t = perk && perk.validEnd ? chinaParts(perk.validEnd) : null;
        return t ? ('有效期至 ' + t.month + '/' + t.day) : '';
      })(),
    };
  },

  /** 点卡 → hero:量到被点瓦片的视口矩形,克隆一张放在原位,下一帧过渡到目标位。
   *  目标位 = 页边距内居中、顶在 contentTop 之下、等比放大(非等比会把封面拉变形),
   *  高度不超过半屏,给下面的正文留地方。量不到矩形(布局没稳)就退回直接跳商家页 —— 动效永远不能挡住办事。 */
  _openHero(node, idx) {
    if (!node || this.data.hero.show) return;
    const tile = (this.data.seatTiles || [])[idx];
    // 发牌播放中不开:此刻量到的是半空中的矩形
    if (tile && idx < this.data.dealFly && !(idx < this.data.dealLand) && !this.data.packOpen) return;
    const that = this;
    wx.createSelectorQuery().selectAll('.fx-tile').boundingClientRect().exec((r) => {
      const from = r && r[0] && r[0][idx];
      if (!from || !from.width) { that.heroEnter({ currentTarget: { dataset: { id: node.nodeId } } }); return; }
      let win = { windowWidth: 375, windowHeight: 812 };
      try { win = wx.getWindowInfo(); } catch (e2) {}
      const rpx = (win.windowWidth || 375) / 750;
      const top0 = that.data.chrome.contentTop + 12 * rpx;
      const s = Math.min((win.windowWidth - 64 * rpx) / from.width, (win.windowHeight * 0.46) / from.height);
      const tw = from.width * s, th = from.height * s;
      const hx = Math.round((win.windowWidth - tw) / 2 - from.left), hy = Math.round(top0 - from.top);
      const style = 'left:' + Math.round(from.left) + 'px;top:' + Math.round(from.top) + 'px;'
        + 'width:' + Math.round(from.width) + 'px;height:' + Math.round(from.height) + 'px;'
        + '--hx:' + hx + 'px;--hy:' + hy + 'px;--hs:' + s.toFixed(4);
      const view = Object.assign({}, tile || {}, that._heroView(node));
      that.setData({ hero: { show: true, open: false, node: view, style, bodyTop: Math.round(top0 + th + 28 * rpx), ry: 0, spun: false, turned: false, sx: 0, ss: '1', faded: false, collapsed: false } }, () => {
        // 起点那一帧必须先画出来,否则没有过渡直接出现在终点
        that._heroTimer = setTimeout(() => { that.setData({ 'hero.open': true }); that._spinHeroCard(); }, 30);
      });
    });
  },
  closeHero() {
    if (!this.data.hero.show) return;
    this._cardDrag = false;
    this._heroScrollNode = null;
    if (this._heroTimer) clearTimeout(this._heroTimer);
    this.setData({ 'hero.open': false });
    const wait = this.data.reducedMotion ? 0 : HERO_DUR + 40;
    if (this._spinTimer) { clearTimeout(this._spinTimer); this._spinTimer = 0; }
    this._heroTimer = setTimeout(() => this.setData({ hero: { show: false, open: false, node: { gameMeta: [] }, style: '', bodyTop: 0, ry: 0, spun: false, turned: false, sx: 0, ss: '1', faded: false, collapsed: false } }), wait);
  },
  /** 「进店」:hero 是看,商家页是办(扫码/凭证/核销)。跳之前直接收掉 hero,
   *  回来看到的是格子 —— 商家页里状态可能已变,留一张陈旧的 hero 比没有更糟。 */
  heroEnter(e) {
    // 故事流底栏的「开始」也走这里:进游戏前把故事流关掉(顺带停旁白音频),
    // 否则游戏全程叠着章节旁白,退出游戏后故事流还带着旧内容重弹。
    // 必须放在下面两个 early-return 之前:hero.node 为 null(id 取不到)时按钮不能死着不动,
    // 至少把故事流收掉回到卡片层(closeChapStory 自带 show 守卫,没开时是空操作)
    this.closeChapStory();
    const id = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id != null)
      ? e.currentTarget.dataset.id : (this.data.hero.node && this.data.hero.node.nodeId);
    if (id == null) return;
    const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(id));
    if (node && this._heroEntryDisabled(node)) return;
    if (node && this.data.storyGate && node.storyLocked === true) return;   // 锁卡的主按钮是「我已到达 / 扫码解锁」,不进玩法
    if (this.data.storyExpired) return;   // 票过期的只读集章册:只读章节,不进玩法、不到店
    if (this._heroTimer) clearTimeout(this._heroTimer);
    this._heroScrollNode = null;
    this.setData({ hero: { show: false, open: false, node: { gameMeta: [] }, style: '', bodyTop: 0, ry: 0, spun: false, turned: false, sx: 0, ss: '1', faded: false, collapsed: false } });
    // F08 / FE-GAPS G1:没有玩法的店不进 startGame —— 直接到这家的权益与核销码(商家页「我已到店」→「出示核销码」)
    if (node && Number(this.data.mode) === 2 && Number(node.merchantId) > 0 && !node.hasGame && !node.hasAdvanced) {
      wx.navigateTo({ url: '/pages/play/merchant/index?nodeId=' + id + '&verify=1' });
      return;
    }
    // 「开始互动 获得奖励!」直接进玩法面板,不再经商家页中转 ——
    // 中间那一页除了再点一次「开始」之外没有别的事可做(用户 2026-09-08 定)。
    if (node) { this.startGame(node); return; }
    wx.navigateTo({ url: '/pages/play/merchant/index?nodeId=' + id });   // 拿不到节点时的兜底
  },
  /** 物理返回 / iOS 侧滑被 page-container 守卫吃掉后落到这里:关的是 hero,不是 play 页。
   *  按钮关闭时 hero.show 已先置 false,守卫随之 leave 再进来一次 —— closeHero 的 guard 让它成为空操作。 */
  /** 上层故事流或分身打开时,这一层 page-container 被卸掉也会 afterleave,那一次不能把 hero 关掉。 */
  onHeroNativeBack() {
    if (this.data.chapStory.show || (this.data.shopNpc && this.data.shopNpc.show)) return;
    this.closeHero();
  },
  closeChapterPick() { this.setData({ 'chapterPick.show': false }); },
  onPickChapterAct(e) { return this.onPickChapter({ currentTarget: { dataset: { idx: e && e.detail ? e.detail.value : null } } }); },   /* proto/pop-1208:选章改用原型居中弹窗(proto-pop list),按钮下标交回原判据 */
  onPickChapter(e) {
    const value = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.idx;
    if (value == null || value === '' || !this._isPlayAccountCurrent()) return false;
    const idx = Number(value);
    const card = Number.isInteger(idx) && (this.data.chapterCards || [])[idx];
    if (!card) return false;
    if (card && this.data.storyGate && card.chapterLocked) { this._openChapterLockedCard(card); return true; }   // 自由探索:锁定的章打开锁卡
    if (this._scrollToChapter(card)) return true; const history = this._currentCompletedHistory();   // STORY-FLOW 1211:已铺在流里的章直接滚过去
    const frozen = card && history && history.chapters.find(chapter => chapter.id === String(card.id));
    const contradicted = frozen && frozen.blocks.some(block => block.type === 'node'
      && this.data.nodes.some(node => String(node.nodeId) === block.nodeId && node.done !== true));
    const state = frozen && !contradicted ? 'completed' : chapterTrail.chapterReadState(card, this.data.nodes, this._historyNodes);
    if (state === 'completed' && this._historyReadAttempted && !frozen) return false;
    if (state === 'locked' || this._leadHolds(card.id)) return false;
    const liveId = this._chapterReadCursor ? this._chapterReadCursor.liveId : this.data.chapter.id;
    this.finishChapterVideo(null, false);
    this.closeChapterFull();
    if (state === 'completed') this._chapterReadCursor = { id: card.id, liveId, key: this._sessionKey(), sessionId: String((this._routeState || {}).sessionId || ''),
      historyKey: history && playHistory.key(history), configVersion: history && history.configVersion };
    else this._chapterReadCursor = null;
    this.setData({ 'chapterPick.show': false, 'chapterPick.cur': idx, chapter: this._chapterFromCard(card),
      chapterGameAnchor: '', packOpen: true }, () => this.openChapterFull());
    return true;
  },
  /** 顶部输入地址选中一条 = 把地图挪过去并打开它的详情半屏。不跳页。 */
  onSearchPick(e) {
    const p = e.detail || {};
    const lat = Number(p.lat); const lng = Number(p.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    this.setData({ fmCenter: { lat, lng } });
    const node = this._nodeById(p.nodeId);
    if (node) this.openSheet(node);
  },

  /** 节点级前置解锁:locked 只提示不放行。服务端四个完成入口另有硬闸,这里是 UX 层(文案与服务端一致:说「先完成什么」,不说「不可用」)。 */
  _lockedTip(node) {
    if (node && node.paused) {
      cyToast('本站已暂停，请改去其他节点');
      return true;
    }
    if (!node || !node.locked) return false;
    if (this._routeState.routeMode === 'BRANCH_GRAPH') {
      cyToast(node.lockReason || '前路未知 · 完成当前路线后解锁');
      return true;
    }
    const prev = (this.data.nodes || []).find((n) => String(n.nodeId) === String(node.unlockAfterNodeId));
    // locked 是进页那一刻的快照:前置站刚在本页完成时它还没刷新,不能再拿「先完成刚完成的那站」挡人。
    // 服务端完成入口另有硬闸,这里放行只影响提示层。
    if (prev && prev.done) {
      const idx = (this.data.nodes || []).indexOf(node);
      if (idx >= 0) this.setData({ ['nodes[' + idx + '].locked']: false });
      return false;
    }
    cyToast(prev ? ('先完成「' + prev.name + '」才会解锁') : '前路未知 · 先完成前置关卡');
    return true;
  },

  _playerProjectionContext() {
    const module = this.data.gameModule || {};
    return { sessionKey: this._sessionKey(), activityId: module.activityId,
      sessionId: module.sessionId, revision: module.revision };
  },

  _isPlayerProjectionContextCurrent(context) {
    const module = this.data.gameModule || {};
    return !!context && this._isPlayAccountCurrent() && module.enabled === true
      && context.sessionKey === this._sessionKey()
      && context.activityId === module.activityId && context.sessionId === module.sessionId
      && context.revision === module.revision;
  },

  /** 角色卡只展示服务端投影；客户端不再按 roleCode 自带角色秘密或技能正文。 */
  _maybeShowRoleCard(myRole) {
    const game = this.data.gameModule || {};
    if (!game.enabled || !myRole || !myRole.roleCode || !game.role || game.role.code !== myRole.roleCode) return;
    // 角色图标只是展示层映射,不含线索/技能正文;desc/skill 仍只取服务端投影。
    const meta = {
      NAVIGATOR:  { iconName: 'tab-explore' },
      OBSERVER:   { iconName: 'search' },
      RECORDER:   { iconName: 'camera' },
      NEGOTIATOR: { iconName: 'tab-feed' },
      DECODER:    { iconName: 'scan' }
    }[myRole.roleCode] || { iconName: 'star' };
    const roleScope = this.data.activityId || this.data.topicId || '';
    const key = this._roleSeenKey(roleScope);
    let seen = false; try { seen = key ? !!wx.getStorageSync(key) : false; } catch (e) {}
    this._dropLegacyKey('role_seen_' + roleScope);
    if (seen && myRole.confirmed !== false) return;
    this._roleCardContext = Object.assign(this._playerProjectionContext(), { roleCode: myRole.roleCode });
    this.setData({ roleCard: {
      show: true,
      code: myRole.roleCode,
      name: myRole.roleName || '',
      iconName: meta.iconName,
      desc: myRole.summary || '这是你今晚的身份。留意角色线索，和队友一起推进本局。',
      skill: myRole.skill || '',
      confirmed: myRole.confirmed === true,
    } });
    if (myRole.confirmed === true) {
      try { if (key) wx.setStorageSync(key, 1); } catch (e) {}
    }
  },
  closeRoleCard() { this._roleCardContext = null; this.setData({ 'roleCard.show': false }); },

  confirmPlayerRole() {
    if (!this._isPlayAccountCurrent()) return;
    if (this.data.roleCard.confirmed) { this.closeRoleCard(); return; }
    if (this.data.gameModule.write.status === 'unknown') { this.reconcilePlayerChoice(); return; }
    if (this.data.gameModule.write.status === 'submitting') return;
    const gameModule = this.data.gameModule || {};
    if (!this._isPlayerProjectionContextCurrent(this._roleCardContext)
        || !gameModule.role || this._roleCardContext.roleCode !== gameModule.role.code) {
      cyToast('身份状态暂未同步');
      return;
    }
    const requestId = 'pg-role-' + gameModule.activityId + '-' + Date.now();
    let input;
    try {
      input = buildPlayerRoleConfirmInput(gameModule, requestId);
    } catch (error) {
      cyToast('身份状态暂未同步');
      return;
    }
    return this._sendPlayerWrite(input, requestId, { submitting: '正在确认身份…', rejected: '身份确认未被接受', unknown: '身份确认中，请勿重复提交', closeRole: true }, () => {
      try {
        this._clearPlayerPending();
        const key = this._roleSeenKey(gameModule.activityId);
        if (key) wx.setStorageSync(key, 1);
      } catch (error) {}
      cyToast.success('身份已确认');
      return '身份已确认';
    });
  },

  _roleSeenKey(scope) {
    if (!this._isPlayAccountCurrent()) return '';
    const memberId = this._playOwner;
    return memberId === null || memberId === undefined || memberId === '' || !scope
      ? '' : 'role_seen_m' + memberId + '_s' + scope;
  },

  _playerPendingKey() {
    if (!this._isPlayAccountCurrent()) return '';
    const memberId = this._playOwner;
    return memberId === null || memberId === undefined || memberId === '' || !this.data.activityId
      ? '' : 'game_player_pending_m' + memberId + '_a' + this.data.activityId;
  },

  _playerPendingContext() {
    const module = this.data.gameModule || {};
    return { pending: this._playerPendingWrite, activityId: Number(this.data.activityId),
      moduleActivityId: module.activityId, sessionId: module.sessionId };
  },

  _isPlayerPendingContextCurrent(context) {
    const module = this.data.gameModule || {};
    return this._isPlayAccountCurrent() && !!context.pending
      && Number(this.data.activityId) === context.activityId
      && module.activityId === context.moduleActivityId && module.sessionId === context.sessionId
      && this._playerPendingWrite === context.pending
      && module.write && module.write.requestId === context.pending.requestId;
  },

  _savePlayerPending(input, preserveMemoryCommand) {
    const pending = normalizePlayerPendingWrite({
      requestId: input && input.requestId,
      action: input && input.action,
      command: input,
    }, this.data.activityId);
    if (!pending) return false;
    const receiptIndex = normalizePlayerPendingReceiptIndex({
      activityId: pending.command.activityId,
      nodeId: pending.command.nodeId,
      requestId: pending.command.requestId,
      expectedRevision: pending.command.expectedRevision,
      action: pending.command.action,
    }, this.data.activityId);
    if (!receiptIndex) return false;
    const key = this._playerPendingKey();
    if (!key) return false;
    try {
      wx.setStorageSync(key, receiptIndex);
    } catch (error) {
      return false;
    }
    if (!preserveMemoryCommand) this._playerPendingWrite = pending;
    return true;
  },

  _failPlayerPendingSave(requestId, keepUnknown) {
    if (!keepUnknown) this._playerPendingWrite = null;
    const message = keepUnknown
      ? '无法保存重试状态，上次操作仍待确认'
      : '无法安全保存本次操作，请检查小程序存储后重试';
    this.setData({ 'gameModule.write': {
      status: keepUnknown ? 'unknown' : 'error',
      requestId: keepUnknown ? requestId : '',
      message,
      canRetry: keepUnknown,
    } });
    cyToast(keepUnknown ? '无法安全保存，未发送重试' : '无法安全保存，请稍后重试');
    return false;
  },

  _clearPlayerPending() {
    if (!this._isPlayAccountCurrent()) return;
    this._playerPendingWrite = null;
    try {
      const key = this._playerPendingKey();
      if (key) wx.removeStorageSync(key);
    } catch (error) {}
    this._dropLegacyKey('game_player_pending_' + (this.data.activityId || ''));
  },
  /** L01-076:旧版本(不分账号)的本地键只需清一次;同一页同一个键不再每次轮询都同步读写存储。 */
  _dropLegacyKey(key) {
    const done = this._legacyKeysDropped || (this._legacyKeysDropped = {});
    if (done[key]) return;
    done[key] = true;
    try { if (wx.getStorageSync(key)) wx.removeStorageSync(key); } catch (e) { /* 清不掉不影响新键 */ }
  },

  _rememberPlayerReveal(receipt, pending) {
    const command = pending && (pending.command || pending);
    const revealText = normalizePlayerRevealText(receipt && receipt.result && receipt.result.revealText);
    if (!command || pending.action !== 'PLAYER_REVEAL' || receipt.action !== 'PLAYER_REVEAL' || !revealText) return '';
    const nodeId = Number(command.nodeId);
    if (!Number.isSafeInteger(nodeId) || nodeId <= 0) return '';
    const nodes = ((this.data.gameModule && this.data.gameModule.nodes) || []).map((node) => (
      node && node.nodeId === nodeId ? Object.assign({}, node, { revealedAnswer: revealText }) : node
    ));
    this.setData({ 'gameModule.nodes': nodes });
    try {
      cyModal.show({
        title: '答案已揭示',
        content: revealText,
        showCancel: false,
        confirmText: '我知道了',
      });
    } catch (error) {}
    return revealText;
  },

  _loadPlayerGameModule() {
    const activityId = Number(this.data.activityId) || 0;
    if (this._playDisposed || !activityId || this.data.isPreview || this.data.isMock) return;
    const requestEpoch = (this._playerProjectionEpoch || 0) + 1;
    this._playerProjectionEpoch = requestEpoch;
    const memberId = app.getUserID && app.getUserID();
    const sessionId = (this.data.gameModule || {}).sessionId;
    const currentRequest = () => !this._playDisposed
      && requestEpoch === this._playerProjectionEpoch && activityId === Number(this.data.activityId)
      && memberId === (app.getUserID && app.getUserID())
      && (this.data.gameModule || {}).sessionId === sessionId;
    this.setData({ 'gameModule.loading': true, 'gameModule.error': '' });
    return gameSessionClient.loadProjection('player', activityId).then((result) => {
      if (!currentRequest()) return;
      if (!result || result.status !== 'ready') {
        const absent = result && ['GAME_SESSION_NOT_FOUND', 'GAME_SESSION_NOT_PREPARED', 'GAME_MODULE_DISABLED'].includes(result.reasonCode);
        const current = this.data.gameModule || {};
        const retainedSnapshot = !absent && current.enabled === true
          && typeof current.snapshotAt === 'string' && !!current.snapshotAt;
        this.setData({
          'gameModule.loading': false,
          'gameModule.enabled': retainedSnapshot ? true : false,
          'gameModule.stale': retainedSnapshot,
          'gameModule.error': absent ? '' : ((result && result.message) || '本局状态暂未同步'),
        });
        return;
      }
      if (Number(result.data && result.data.activityId) !== activityId
          || (sessionId && Number(result.data && result.data.sessionId) !== Number(sessionId))) return;
      if (result.data && result.data.player && result.data.player.playMode === 'ROUTE') {
        if (['FINISHED', 'CANCELLED'].includes(result.data.status)) this._applyServerRunSessionEnd();
        if (result.data.player.scope === 'TEAM') this._applyThemeTeamView(result.data.player, result.data);
        this.setData({ 'gameModule.loading': false, 'gameModule.enabled': false,
          'gameModule.stale': false, 'gameModule.error': '' });
        return;
      }
      const projection = normalizePlayerProjection(result.data);
      const previous = this.data.gameModule || {};
      if (previous.sessionId === projection.sessionId && Number(previous.revision) > Number(projection.revision)) {
        this.setData({ 'gameModule.loading': false });
        return;
      }
      if (!projection.enabled) {
        this.setData({
          'gameModule.loading': false, 'gameModule.enabled': false,
          'gameModule.stale': false, 'gameModule.error': '',
        });
        return;
      }
      const current = this.data.gameModule || {};
      // R9-21:服务端会话已经结束(通关/取消)时,本地兜底的暂停快照不能把玩家拉回一局已结束的计时。
      if (projection.status === 'FINISHED' || projection.status === 'CANCELLED') {
        this._applyServerRunSessionEnd();
      }
      const taskEvidenceByNode = {};
      const previousRuntimeByNode = {};
      ((this.data.gameModule && this.data.gameModule.nodes) || []).forEach((node) => {
        if (!node || !node.nodeId) return;
        previousRuntimeByNode[String(node.nodeId)] = node;
        if (node.taskEvidence && node.playerTask) taskEvidenceByNode[String(node.nodeId)] = {
          task: this._playerTaskSignature(node.playerTask), evidence: node.taskEvidence,
        };
      });
      projection.nodes = projection.nodes.map((node) => Object.assign({}, node, {
        taskEvidence: node.playerTask && taskEvidenceByNode[String(node.nodeId)]
          && taskEvidenceByNode[String(node.nodeId)].task === this._playerTaskSignature(node.playerTask)
          ? taskEvidenceByNode[String(node.nodeId)].evidence : {
          type: node.playerTask ? node.playerTask.inputType : '',
          ready: false,
          text: '',
          evidenceUrls: [],
          statusText: '',
        },
        revealedAnswer: node.status === 'FALLBACK_COMPLETED' && node.completionSource === 'PLAYER_REVEAL'
          ? normalizePlayerRevealText(previousRuntimeByNode[String(node.nodeId)]
            && previousRuntimeByNode[String(node.nodeId)].revealedAnswer)
          : '',
      }));
      let savedPending = null;
      try {
        this._dropLegacyKey('game_player_pending_' + activityId);
        const pendingKey = this._playerPendingKey();
        savedPending = pendingKey ? (wx.getStorageSync(pendingKey) || null) : null;
      } catch (e) { savedPending = null; }
      const restoredPending = normalizePlayerPendingReceiptIndex(savedPending, activityId);
      const memory = this._playerPendingWrite;
      const memoryIndex = memory && normalizePlayerPendingReceiptIndex(memory.command || memory, activityId);
      // Same receipt identity keeps its original command in memory; storage stays a redacted index.
      const pending = restoredPending && memoryIndex
        && ['activityId', 'nodeId', 'requestId', 'expectedRevision', 'action']
          .every(key => restoredPending[key] === memoryIndex[key]) ? memory : restoredPending;
      this._playerPendingWrite = pending;
      if (savedPending && !pending) this._clearPlayerPending();
      if (pending) {
        projection.write = pending === memory && current.write
          && current.write.requestId === pending.requestId && current.write.status === 'submitting'
          ? current.write : {
          status: 'unknown', requestId: pending.requestId,
          message: pending.command ? '正在确认上次操作' : '正在确认上次操作；不会自动重发现场内容',
          canRetry: !!pending.command,
        };
      }
      const projectedByNode = {};
      projection.nodes.forEach((node) => { projectedByNode[String(node.nodeId)] = node; });
      const newlyCompleted = projection.nodes.find((node) => {
        const before = previousRuntimeByNode[String(node.nodeId)];
        return before && before.status !== 'COMPLETED' && node.status === 'COMPLETED'
          && parseGameCompletedAt(node.completedAt) > 0;
      });
      const nodes = (this.data.nodes || []).map((node) => {
        const projected = projectedByNode[String(node.nodeId)];
        if (!projected) return node;
        const paused = projected.status === 'PAUSED' || projected.stationStatus === 'PAUSED';
        const completed = projected.status === 'COMPLETED' || projected.status === 'FALLBACK_COMPLETED';
        const completedAt = parseGameCompletedAt(projected.completedAt);
        return Object.assign({}, node, {
          paused,
          runtimeStatus: projected.status,
          done: completed,
          doneAt: completedAt || (completed ? Number(node.doneAt) || 0 : 0),
          locked: paused || projected.status === 'LOCKED',
        });
      });
      const myRole = projection.role.code ? {
        roleCode: projection.role.code,
        roleName: projection.role.name,
        summary: projection.role.publicBrief,
        confirmed: projection.role.confirmed,
      } : null;
      this.setData({
        gameModule: Object.assign({}, projection, {
          loading: false, error: '', stale: false, sheetShow: this.data.gameModule.sheetShow,
          write: previous.write && previous.write.status === 'error' ? previous.write : projection.write,
        }),
        nodes,
        myRole,
      }, () => {
        this.rebuild();
        if (newlyCompleted) this._animateCompletedSegment(this.data.nodes, newlyCompleted.nodeId);
        if (myRole) this._maybeShowRoleCard(myRole);
        if (pending) this.reconcilePlayerChoice();
      });
    }).catch(() => {
      if (!currentRequest()) return;
      const current = this.data.gameModule || {};
      const retainedSnapshot = current.enabled === true
        && typeof current.snapshotAt === 'string' && !!current.snapshotAt;
      this.setData({
        'gameModule.loading': false,
        'gameModule.enabled': retainedSnapshot ? true : false,
        'gameModule.stale': retainedSnapshot,
        'gameModule.error': '本局状态暂未同步',
      });
    });
  },

  openGameModule() {
    this.setData({ 'gameModule.sheetShow': true, gmodOut: false });
  },
  // Round5 #9:本局线索原来没有入口。从「更多」打开(ROUTE 会话的投影在 _loadPlayerGameModule 里已置 enabled=false,
  // 所以 gameModule.enabled 即剧情/俱乐部 STORY 会话)。
  /* proto/sheetsB:原型 listSheet / recapSheet / shareCard(pages/playkit/components/proto-sheets);工具卡先收,卡再长出 */
  openPSheet(e) { const k = e && e.currentTarget ? ((e.detail && e.detail.k) || e.currentTarget.dataset.k) : e; if (this.data.sessionToolsOpen) this._toolsClose(); this.setData({ pSheet: k }); },
  closePSheet() { this.setData({ pSheet: '' }); if (this.data.journeyRewards.show) this.closeJourneyRewards(); },
  openGameModuleFromTools() { this.setData({ sessionToolsOpen: false }); this.openGameModule(); },
  closeGameModule() { this._outThen('gmod'); },
  retryGameModule() { this._loadPlayerGameModule(); },

  submitPlayerChoice(e) {
    const gameModule = this._playerWriteModule(); if (!gameModule) return;
    const nodeId = Number(e.currentTarget.dataset.node) || 0;
    const choiceId = String(e.currentTarget.dataset.choice || '');
    const requestId = 'pg-' + gameModule.activityId + '-' + nodeId + '-' + Date.now();
    let input;
    try {
      input = buildPlayerChoiceInput({ activityId: gameModule.activityId, nodeId, revision: gameModule.revision, authorityEpoch: gameModule.authorityEpoch }, choiceId, requestId);
    } catch (error) {
      cyToast('这个选择暂时不能提交');
      return;
    }
    return this._sendPlayerWrite(input, requestId, { submitting: '正在记录选择…', rejected: '选择未被接受', unknown: '结果待确认，请勿重复提交' }, () => {
      this._clearPlayerPending();
      cyToast.success('选择已记录');
      return '选择已记录';
    });
  },

  submitPlayerTask(e) {
    const gameModule = this._playerWriteModule(); if (!gameModule) return;
    if (!(gameModule.availableActions || []).includes('PLAYER_SUBMIT')) return;
    const nodeId = Number(e.currentTarget.dataset.node) || 0;
    const taskCode = String(e.currentTarget.dataset.task || '');
    const node = (gameModule.nodes || []).find((item) => item.nodeId === nodeId);
    if (!node || !node.playerTask || node.playerTask.taskCode !== taskCode
      || (node.submission && node.submission.status !== 'REJECTED')) return;
    const evidence = node.taskEvidence || {};
    if (!evidence.ready || !Array.isArray(evidence.evidenceUrls) || !evidence.evidenceUrls.length) {
      cyToast('请先完成本站任务凭证');
      return;
    }
    const requestId = 'pg-submit-' + gameModule.activityId + '-' + nodeId + '-' + Date.now();
    let input;
    try {
      input = buildPlayerSubmissionInput(
        { activityId: gameModule.activityId, nodeId, revision: gameModule.revision, authorityEpoch: gameModule.authorityEpoch },
        taskCode,
        requestId,
        evidence.evidenceUrls
      );
    } catch (error) {
      cyToast('本站任务暂时不能提交');
      return;
    }
    return this._sendPlayerWrite(input, requestId, { submitting: '正在提交本站任务…', rejected: '任务未被接受', unknown: '提交结果待确认，请勿重复提交' }, () => {
      this._clearPlayerPending();
      this._setPlayerTaskEvidence(nodeId, {
        type: node.playerTask.inputType, ready: false, text: '', evidenceUrls: [], statusText: '',
      });
      const evidenceOnly = node.playerTask.inputType === 'PHOTO'
        && node.playerTask.completionPolicy === 'EVIDENCE_ONLY';
      cyToast(evidenceOnly ? '证据已记录' : '任务已提交', { icon: evidenceOnly ? 'none' : 'success' });
      return evidenceOnly ? '证据已记录' : '任务已记录';
    });
  },

  _submitPlayerAssist(input, labels) {
    if (!this._isPlayAccountCurrent()) return;
    const gameModule = this.data.gameModule || {};
    if (!gameModule.enabled || !gameModule.write || gameModule.write.status === 'submitting'
        || gameModule.write.status === 'unknown' || input.activityId !== gameModule.activityId
        || input.expectedRevision !== gameModule.revision
        || !(gameModule.availableActions || []).includes(input.action)) return false;
    const requestId = input.requestId;
    return this._sendPlayerWrite(input, requestId, labels, (result, pending) => {
      this._rememberPlayerReveal(result.receipt, pending);
      this._clearPlayerPending();
      cyToast(labels.success);
      return labels.confirmed;
    });
  },

  /** 能不能再发一次玩家写入:账号没换、模块开着、上一次不在提交中 / 待确认。能就给出模块,不能给 null */
  _playerWriteModule() {
    if (!this._isPlayAccountCurrent()) return null;
    const gameModule = this.data.gameModule || {};
    return !gameModule.enabled || gameModule.write.status === 'submitting' || gameModule.write.status === 'unknown' ? null : gameModule;
  },

  /** 身份 / 选择 / 任务 / 提示与揭晓共用的提交:先存待确认凭据再发,按回执分 已生效 / 未被接受 / 结果未定。
   *  words = { submitting, rejected, unknown, closeRole };applied(result, pending) 做各自「已生效」那几步,返回那句文案。 */
  _sendPlayerWrite(input, requestId, words, applied) {
    this.setData({ 'gameModule.write': { status: 'submitting', requestId, message: words.submitting } });
    if (!this._savePlayerPending(input)) {
      this._failPlayerPendingSave(requestId, false);
      return false;
    }
    const context = this._playerPendingContext();
    gameSessionClient.submitAction('player', input).then((result) => {
      if (!this._isPlayerPendingContextCurrent(context)) return;
      if (this._handlePlayerAuthorityConflict(result)) return;
      const conflictReload = result && result.reasonCode === 'GAME_STATE_CONFLICT';   // L01-075:成功 / 失败分支自己会重读
      const pending = context.pending;
      if (result && result.status === 'success' && matchingPlayerTerminalReceipt(result, pending, 'APPLIED')) {
        const write = { status: 'confirmed', requestId, message: applied(result, pending) }, reload = () => this._loadPlayerGameModule();
        if (words.closeRole) this.setData({ 'roleCard.show': false, 'gameModule.write': write }, reload);
        else this.setData({ 'gameModule.write': write }, reload);
        return;
      }
      if (result && result.status === 'business-error' && matchingPlayerTerminalReceipt(result, pending, 'FAILED')) {
        this._loadPlayerGameModule();
        this._clearPlayerPending();
        this.setData({ 'gameModule.write': { status: 'error', requestId, message: result.message || words.rejected } });
        return;
      }
      if (conflictReload) this._loadPlayerGameModule();   // L01-075 冲突后只在仍未定时重读一次
      this.setData({ 'gameModule.write': { status: 'unknown', requestId, message: (result && result.message) || words.unknown, canRetry: true } });
    }).catch(() => {
      if (!this._isPlayerPendingContextCurrent(context)) return;
      this.setData({ 'gameModule.write': { status: 'unknown', requestId, message: words.unknown, canRetry: true } });
    });
  },

  requestPlayerHint(e) {
    const gameModule = this._playerWriteModule(); if (!gameModule) return;
    if (!(gameModule.availableActions || []).includes('PLAYER_HINT')) return;
    const nodeId = Number(e.currentTarget && e.currentTarget.dataset.node) || 0;
    const level = Number(e.currentTarget && e.currentTarget.dataset.level);
    const node = (gameModule.nodes || []).find((item) => item.nodeId === nodeId);
    const hint = node && node.hint;
    if (!hint || level !== hint.nextLevel || (level !== 1 && level !== 2) || !hint.nextImpactLabel) return;
    const context = this._playerProjectionContext();
    const hintState = JSON.stringify(hint);
    const nodeStatus = node.status;
    cyModal.show({
      title: '查看第 ' + level + ' 级提示',
      content: hint.nextImpactLabel,
      confirmText: '查看提示',
      cancelText: '继续想想',
      success: (modal) => {
        if (!modal.confirm || !this._isPlayerProjectionContextCurrent(context)) return;
        const current = this.data.gameModule;
        const currentNode = (current.nodes || []).find(item => item.nodeId === nodeId);
        if (!currentNode || currentNode.status !== nodeStatus || JSON.stringify(currentNode.hint) !== hintState
            || !current.write || current.write.status === 'submitting' || current.write.status === 'unknown'
            || !(current.availableActions || []).includes('PLAYER_HINT')) return;
        const requestId = 'pg-hint-' + gameModule.activityId + '-' + nodeId + '-' + level + '-' + Date.now();
        let input;
        try {
          input = buildPlayerHintInput(
            { activityId: gameModule.activityId, nodeId, revision: gameModule.revision, authorityEpoch: gameModule.authorityEpoch },
            level,
            requestId
          );
        } catch (error) {
          cyToast('提示状态暂未同步');
          return;
        }
        this._submitPlayerAssist(input, {
          submitting: '正在获取提示…',
          success: '提示已揭示',
          confirmed: '提示已确认揭示',
          rejected: '提示暂时不可用',
          unknown: '提示结果待确认，请勿重复请求',
        });
      },
    });
  },

  requestPlayerReveal(e) {
    const gameModule = this._playerWriteModule(); if (!gameModule) return;
    if (!(gameModule.availableActions || []).includes('PLAYER_REVEAL')) return;
    const nodeId = Number(e.currentTarget && e.currentTarget.dataset.node) || 0;
    const node = (gameModule.nodes || []).find((item) => item.nodeId === nodeId);
    const hint = node && node.hint;
    if (!hint || hint.revealAvailable !== true || !hint.revealImpactLabel) return;
    const context = this._playerProjectionContext();
    const hintState = JSON.stringify(hint);
    const nodeStatus = node.status;
    cyModal.show({
      title: '揭示答案',
      content: hint.revealImpactLabel,
      confirmText: '查看答案',
      cancelText: '继续想想',
      success: (modal) => {
        if (!modal.confirm || !this._isPlayerProjectionContextCurrent(context)) return;
        const current = this.data.gameModule;
        const currentNode = (current.nodes || []).find(item => item.nodeId === nodeId);
        if (!currentNode || currentNode.status !== nodeStatus || JSON.stringify(currentNode.hint) !== hintState
            || !current.write || current.write.status === 'submitting' || current.write.status === 'unknown'
            || !(current.availableActions || []).includes('PLAYER_REVEAL')) return;
        const requestId = 'pg-reveal-' + gameModule.activityId + '-' + nodeId + '-' + Date.now();
        let input;
        try {
          input = buildPlayerRevealInput(
            { activityId: gameModule.activityId, nodeId, revision: gameModule.revision, authorityEpoch: gameModule.authorityEpoch },
            requestId
          );
        } catch (error) {
          cyToast('答案状态暂未同步');
          return;
        }
        this._submitPlayerAssist(input, {
          submitting: '正在揭示答案…',
          success: '已按保底完成',
          confirmed: '答案已揭示，记为保底完成',
          rejected: '暂时不能揭示答案',
          unknown: '揭示结果待确认，请勿重复请求',
        });
      },
    });
  },

  _playerTaskSignature(task) {
    return task ? JSON.stringify([task.taskCode, task.inputType, task.prompt,
      task.verificationRequired === true, task.completionPolicy || '']) : '';
  },

  _playerTaskEvidenceContext(node) {
    const module = this.data.gameModule || {};
    const requests = this._playerEvidenceRequests = this._playerEvidenceRequests || Object.create(null);
    const sequence = requests[node.nodeId] = (requests[node.nodeId] || 0) + 1;
    return { nodeId: node.nodeId, sequence, sessionKey: this._sessionKey(),
      sessionId: module.sessionId, activityId: module.activityId, status: node.status,
      task: this._playerTaskSignature(node.playerTask),
      submission: JSON.stringify(node.submission || null) };
  },

  _isPlayerTaskEvidenceCurrent(context) {
    if (!this._isPlayAccountCurrent()) return false;
    const module = this.data.gameModule || {};
    const node = (module.nodes || []).find(item => item.nodeId === context.nodeId);
    return module.enabled === true && module.activityId === context.activityId
      && module.sessionId === context.sessionId
      && context.sessionKey === this._sessionKey()
      && this._playerEvidenceRequests[context.nodeId] === context.sequence
      && !!node && node.status === context.status
      && this._playerTaskSignature(node.playerTask) === context.task
      && JSON.stringify(node.submission || null) === context.submission;
  },

  _setPlayerTaskEvidence(nodeId, evidence) {
    const nodes = ((this.data.gameModule && this.data.gameModule.nodes) || []).map((node) => (
      node && node.nodeId === nodeId ? Object.assign({}, node, { taskEvidence: evidence }) : node
    ));
    this.setData({ 'gameModule.nodes': nodes });
  },

  onPlayerTaskTextInput(e) {
    const nodeId = Number(e.currentTarget && e.currentTarget.dataset.node) || 0;
    const nodes = (this.data.gameModule && this.data.gameModule.nodes) || [];
    const idx = nodes.findIndex((item) => item && item.nodeId === nodeId);
    const node = idx >= 0 ? nodes[idx] : null;
    if (!node || !node.playerTask || node.playerTask.inputType !== 'TEXT') return;
    const text = String((e.detail && e.detail.value) || '').slice(0, 300);
    const trimmed = text.trim();
    // L01-019:打字只写这一节点的 taskEvidence,不把整份 gameModule.nodes 交给 setData。
    this.setData({ ['gameModule.nodes[' + idx + '].taskEvidence']: {
      type: 'TEXT',
      ready: !!trimmed,
      text,
      evidenceUrls: trimmed ? ['text:' + encodeURIComponent(trimmed)] : [],
      statusText: trimmed ? '文字凭证已填写' : '',
    } });
  },

  scanPlayerTaskEvidence(e) {
    const nodeId = Number(e.currentTarget && e.currentTarget.dataset.node) || 0;
    const node = ((this.data.gameModule && this.data.gameModule.nodes) || []).find((item) => item.nodeId === nodeId);
    if (!node || !node.playerTask || node.playerTask.inputType !== 'SCAN') return;
    const context = this._playerTaskEvidenceContext(node);
    wx.scanCode({
      onlyFromCamera: true,
      success: (result) => {
        if (!this._isPlayerTaskEvidenceCurrent(context)) return;
        const value = String((result && result.result) || '').trim().slice(0, 400);
        if (!value) {
          cyToast('没有识别到任务码');
          return;
        }
        this._setPlayerTaskEvidence(nodeId, {
          type: 'SCAN', ready: true, text: '',
          evidenceUrls: ['scan:' + encodeURIComponent(value)],
          statusText: '已识别本站任务码',
        });
      },
      fail: (error) => {
        if (!this._isPlayerTaskEvidenceCurrent(context)) return;
        if (!isScanCancelled(error)) cyToast('未能扫码，请检查相机权限后重试');
      },
    });
  },

  photoPlayerTaskEvidence(e) {
    const nodeId = Number(e.currentTarget && e.currentTarget.dataset.node) || 0;
    const node = ((this.data.gameModule && this.data.gameModule.nodes) || []).find((item) => item.nodeId === nodeId);
    if (!node || !node.playerTask || node.playerTask.inputType !== 'PHOTO') return;
    const context = this._playerTaskEvidenceContext(node);
    this._openShotPick(node.name, (urls) => {
      if (!this._isPlayerTaskEvidenceCurrent(context)) return;
      const evidenceUrls = (Array.isArray(urls) ? urls : [])
        .map((url) => String(url || '').trim())
        .filter((url) => url.toLowerCase().startsWith('https://'))
        .slice(0, 3);
      if (!evidenceUrls.length) return;
      this._setPlayerTaskEvidence(nodeId, {
        type: 'PHOTO', ready: true, text: '', evidenceUrls,
        statusText: '已上传 ' + evidenceUrls.length + ' 张现场照片',
      });
    });
  },

  reconcilePlayerChoice() {
    if (!this._isPlayAccountCurrent()) return;
    const gameModule = this.data.gameModule || {};
    const requestId = gameModule.write && gameModule.write.requestId;
    const pendingWrite = this._playerPendingWrite;
    if (!requestId || !pendingWrite || pendingWrite.requestId !== requestId
        || gameModule.write.status !== 'unknown') return;
    const context = this._playerPendingContext();
    const isCurrent = () => this._isPlayerPendingContextCurrent(context)
      && this.data.gameModule.write.status === 'unknown';
    this.setData({ 'gameModule.write.message': '正在确认操作结果…' });
    gameSessionClient.readReceipt(gameModule.activityId, requestId).then((result) => {
      if (!isCurrent()) return;
      const applied = result && result.status === 'matched'
        && matchingPlayerTerminalReceipt(result, pendingWrite, 'APPLIED');
      const failed = result && result.status === 'business-error'
        && matchingPlayerTerminalReceipt(result, pendingWrite, 'FAILED');
      if (applied) {
        const current = this.data.gameModule;
        const merged = mergeConfirmedReceipt(current, result.receipt);
        if (merged !== current) {
          try {
            this._rememberPlayerReveal(result.receipt, pendingWrite);
            this._clearPlayerPending();
            if (result.receipt.action === 'CONFIRM_ROLE') {
              const key = this._roleSeenKey(gameModule.activityId);
              if (key) wx.setStorageSync(key, 1);
            }
          } catch (error) {}
          this.setData({
            gameModule: Object.assign({}, merged, { nodes: this.data.gameModule.nodes, sheetShow: current.sheetShow, loading: false, error: '' }),
            'roleCard.show': result.receipt.action === 'CONFIRM_ROLE' ? false : this.data.roleCard.show,
          }, () => this._loadPlayerGameModule());
          return;
        }
      }
      if (failed) {
        this._loadPlayerGameModule();
        this._clearPlayerPending();
        this.setData({ 'gameModule.write': {
          status: 'error', requestId: pendingWrite.requestId,
          message: result.message || '原操作未被接受',
        } });
        return;
      }
      const pending = result && result.status === 'pending';
      const restored = !pendingWrite.command;
      this.setData({ 'gameModule.write.message': pending
        ? (restored ? '结果仍在确认；不会自动重发现场内容' : '结果仍在确认，请稍后再试')
        : (restored ? '暂时无法确认；不会自动重发现场内容' : '暂时无法确认，请保留本页稍后重试') });
    }).catch(() => {
      if (!isCurrent()) return;
      this.setData({ 'gameModule.write.message': pendingWrite && !pendingWrite.command
        ? '暂时无法确认；不会自动重发现场内容'
        : '暂时无法确认，请保留本页稍后重试' });
    });
  },

  _handlePlayerAuthorityConflict(result) {
    if (!result || result.status !== 'business-error' || result.reasonCode !== 'GAME_AUTHORITY_CONFLICT') return false;
    // 服务端在创建回执之前拒绝旧纪元；只重新读取，不换纪元重发。
    this._clearPlayerPending();
    this.setData({ 'gameModule.write': { status: 'error', requestId: result.requestId || '', message: result.message } });
    cyToast(result.message || '本局权威版本已更新，请刷新');
    this._loadPlayerGameModule();
    return true;
  },

  retryPlayerUnknownWrite() {
    if (!this._isPlayAccountCurrent()) return;
    const gameModule = this.data.gameModule || {};
    const pending = this._playerPendingWrite;
    if (!pending || !pending.command || !gameModule.write || gameModule.write.status !== 'unknown') return false;
    if (!this._savePlayerPending(pending.command, true)) {
      return this._failPlayerPendingSave(pending.requestId, true);
    }
    this.setData({ 'gameModule.write': {
      status: 'submitting', requestId: pending.requestId, message: '正在重试…',
    } });
    const context = this._playerPendingContext();
    gameSessionClient.submitAction('player', pending.command).then((result) => {
      if (!this._isPlayerPendingContextCurrent(context)) return;
      if (this._handlePlayerAuthorityConflict(result)) return;
      const conflictReload = result && result.reasonCode === 'GAME_STATE_CONFLICT';   // L01-075:成功 / 失败分支自己会重读
      const applied = result && result.status === 'success'
        && matchingPlayerTerminalReceipt(result, pending, 'APPLIED');
      const failed = result && result.status === 'business-error'
        && matchingPlayerTerminalReceipt(result, pending, 'FAILED');
      if (applied) {
        this._rememberPlayerReveal(result.receipt, pending);
        this._clearPlayerPending();
        if (pending.action === 'CONFIRM_ROLE') {
          try {
            const key = this._roleSeenKey(gameModule.activityId);
            if (key) wx.setStorageSync(key, 1);
          } catch (error) {}
        }
        cyToast.success('结果已确认');
        this.setData({
          'roleCard.show': pending.action === 'CONFIRM_ROLE' ? false : this.data.roleCard.show,
          'gameModule.write': { status: 'confirmed', requestId: pending.requestId, message: '操作已确认' },
        }, () => this._loadPlayerGameModule());
        return;
      }
      if (failed) {
        this._loadPlayerGameModule();
        this._clearPlayerPending();
        this.setData({ 'gameModule.write': {
          status: 'error', requestId: pending.requestId, message: result.message || '原操作未被接受',
        } });
        return;
      }
      if (conflictReload) this._loadPlayerGameModule();   // L01-075 冲突后只在仍未定时重读一次
      this.setData({ 'gameModule.write': {
        status: 'unknown', requestId: pending.requestId, message: '重试结果仍待确认，请勿另起请求', canRetry: true,
      } });
    }).catch(() => {
      if (!this._isPlayerPendingContextCurrent(context)) return;
      this.setData({ 'gameModule.write': {
        status: 'unknown', requestId: pending.requestId, message: '重试结果仍待确认，请勿另起请求', canRetry: true,
      } });
    });
    return true;
  },

  /** 升级3:同行者榜(GET /api/play/leaderboard,score=完成关数)。入口在通关 sheet。 */
  openBoard() {
    if (!this._isPlayAccountCurrent()) return;
    const owner = this._boundPlayOwner(), params = this._sessionParams(), sessionKey = this._sessionKey(params);
    const sequence = this._boardReadSequence = (this._boardReadSequence || 0) + 1;
    const current = () => this._isPlayAccountCurrent() && owner === this._playOwner
      && sequence === this._boardReadSequence && this.data.board.show
      && sessionKey === this._sessionKey()
      && originalSessionId === precisePlayId((this._routeState || {}).sessionId);
    this.setData({ board: { show: true, loading: true, list: [], me: null, error: '' }, boardOut: false });
    const originalSessionId = precisePlayId((this._routeState || {}).sessionId);
    const orientBoard = this.data.mode === 1 && !!originalSessionId && !playOverlays.scoringOff(owner, originalSessionId);
    let usingOrientBoard = orientBoard;
    const loadBoard = orientBoard
      ? req('/api/orient/scoring/session/' + originalSessionId + '/leaderboard', 'GET', {}, undefined, true).then(res => {
        // Only an explicit feature/applicability refusal allows the legacy board. Network/permission failures do not.
        if (playOverlays.scoringOff(owner, originalSessionId, res) && current()) {
          usingOrientBoard = false;
          return req('/api/play/leaderboard', 'GET', params);
        }
        return res;
      }) : req('/api/play/leaderboard', 'GET', params);
    loadBoard.then((res) => {
      if (!current()) return;
      if (res.code == 200 || res.code == '200') {
        const d = res.data || {};
        const view = playBoardView.project(d);
        if (!view || usingOrientBoard && (!['SCORE', 'ROUTE'].includes(d.mode) || precisePlayId(d.sessionId) !== originalSessionId)) {
          this.setData({ 'board.loading': false, 'board.error': '榜单结果不完整，请重新读取本局榜单' }); return;
        }
        this.setData({ board: { show: true, loading: false, ...view, error: '' } });
      } else {
        // 失败 ≠ 空:不落 error 的话,WXML 会拿空 list 显示「还没人上榜」——把网络失败说成事实。
        this.setData({ 'board.loading': false, 'board.error': (res && res.msg) || '榜单加载失败' });
      }
    }).catch(() => {
      if (!current()) return;
      this.setData({ 'board.loading': false, 'board.error': '网络不太好，榜单没拉到' });
    });
  },
  closeBoard() {
    this._boardReadSequence = (this._boardReadSequence || 0) + 1;
    this._outThen('board');
  },
  /** 核销入场:动态码收进场景栈(#572 单宿主收口),票面+放大码都在 scene-qr-ticket 组件里 */
  openEntryQr() {
    // proto/pop-r7:工具卡里「我的权益 · 入场码」恒在(原型 walk.js),试玩里点了要有回应,不能没反应
    if (this.data.isPreview || this.data.isMock) { cyToast('试玩里没有入场码'); return; }
    const regId = this.data.regId;
    if (!regId) { this._explainMissingEntryQr(); return; }
    this.openScene('qr-ticket', { registrationId: regId, title: this.data.topicName || '', until: this._passExpiresAt || '' });
  },
  /**
   * 从帖文/俱乐部等入口进来时页面只有 activityId/topicId,没有票夹带的 registrationId,
   * 入场码注定出不来。原来只弹一句「从票夹进入才能出示入场码」就完了 —— 用户被晾在原地,
   * 不知道票夹在哪、怎么去。这里给一条真实出路:直接把他送到票夹(那里才是带 regId 的入口)。
   */
  _explainMissingEntryQr() {
    cyModal.show({
      title: '从票夹进入才能出示入场码',
      content: '入场码要绑定你那张票，所以只有从票夹点进来才带得到。现在去票夹？',
      confirmText: '去票夹',
      cancelText: '先不去',
      // D-25:navigateTo 不清页栈,玩家还能返回游戏;页栈满了才退回 reLaunch
      success: (r) => {
        if (!r.confirm) return;
        const url = ticketWalletUrl(this.data.topicId);
        wx.navigateTo({ url, fail: () => wx.reLaunch({ url }) });
      },
    });
  },
  noop() {}, onAdvancedStartError(e) { if (this._quizSeatNow) this._quizSeatNow(); if (this.data.advancedPlay.inline) this.setData({ 'advancedPlay.err': e.detail.error || '玩法没打开' }); }, retryAdvancedStart() { this.setData({ 'advancedPlay.err': '' }); const g = this.selectComponent('#advancedGame'); if (g) g.start(); }, /* P1-9:就地开局失败 → 停骨架,给「重试 / 收起」 */ _finSeen() { return !this.data.carol && !xmasPlay.isXmas(this._look) && !!storyResume.read(this._runSessionScope()).finSeen; }, _markFinSeen() { if (this.data.allDone) storyResume.patch(this._runSessionScope(), { finSeen: 1 }); }, // P1-6:本局结局 / 纪念卡 / 勋章页已放过(本机按账号 + 局号记);圣诞路线回看照放,礼物页只在那里
  /* 原型 sheet(inner, closeTo) 的 closeTo:能返回上一层就返回,否则整个收掉
     (脏态确认仍归 requestSceneClose)。漫游页同名同逻辑。 */
  onProtoSheetClose() {
    const cur = this.data.sceneCurrent;
    if (cur && cur.canBack) this.backScene();
    else this.requestSceneClose();
  },
  /** 券页显示层:券数据取「被点开的那个节点」(_voucherNode),不锁死 nextNode ——
   *  mode2 点非下一站的带券节点,票面商家名/地址必须是所点那家(review 抓出)。 */
  _syncVoucherView() {
    const node = this._voucherNode || this.data.nextNode || {};
    const reward = this._themeReward || {};
    const c = node.coupon || reward.finishCoupon || null;
    if (!c) return;   // 券页只在有券时打开(openTicket 已挡),不再造「入场」假票面
    const amt = c.amount != null ? String(c.amount).replace(/\.0+$/, '') : '';
    // 「满X可用」门槛已拍板删除展示(2026-09-17):线下到店券平台校验不了金额,只留券名。
    // 有效期展示只到日(全站统一 'YYYY.MM.DD');服务端判定仍用完整时间。
    const endDay = formatDayDots(c.endTime);
    this.setData({
      voucherView: {
        big: amt ? (amt + '元') : '优惠',
        small: c.name || '优惠券',
        expires: endDay ? ('截止日期：' + endDay) : '有效期见券包',
        merchantName: node.name || '合作商家',
        merchantAddress: node.address || '地址待补充',
      },
    });
  },
  /** 章节内容:正文按段拆开,一次只让一段处在「近焦」。
   *  文本来源是当前章节描述 + 已解锁节点的 story,与旅程手记同源,不另编内容。 */
  /* ===== 伏笔(2026-09-22 用户裁决) =====
     ① 微信运动授权在开局时弹(这局配了伏笔才弹,一局只问一次;拒了不再追问)。
     ② 读到正文里的伏笔块就认领 —— 不依赖微信运动:没授权也照样得到,只是步数不涨。
     ③ 到站同步一次步数。步数只交密文,解密在服务端。 */
  _askWeRunOnce() {
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock || this._weRunAsked) return;
    const owner = this._boundPlayOwner(), sessionKey = this._sessionKey();
    const routeSessionId = String((this._routeState || {}).sessionId || '');
    const current = () => this._isPlayAccountCurrent() && owner === this._playOwner
      && !this.data.isPreview && !this.data.isMock && sessionKey === this._sessionKey()
      && routeSessionId === String((this._routeState || {}).sessionId || '');
    this._weRunAsked = true;
    let settled = false;   // 原生回调可能重复回来(longrun-own-c01-35),只认第一次
    wx.getSetting({
      success: (res) => {
        if (settled) return;
        settled = true;
        if (!current()) return;
        const granted = res && res.authSetting ? res.authSetting['scope.werun'] : undefined;
        this.setData({ weRunDenied: granted === false });
        if (granted !== undefined) return;
        wx.authorize({ scope: 'scope.werun', success: () => { if (current()) this.setData({ weRunDenied: false }); }, fail: () => { if (current()) this.setData({ weRunDenied: true }); } });   // L01-083 授权回来先核本局;拒了 = 伏笔只靠选项与剧情,不影响游玩
      },
    });
  },
  openWeRunSettings() {
    wx.openSetting({ success: (res) => {
      this.setData({ weRunDenied: !(res && res.authSetting && res.authSetting['scope.werun']) });
      if (!this.data.weRunDenied) { this._stepSyncAt = 0; this._syncThoughts([]); }
    } });
  },
  _weRunCipher(isCurrent) {
    const current = () => typeof isCurrent !== 'function' || isCurrent();
    return new Promise((resolve) => {
      wx.getSetting({
        success: (res) => {
          if (!current()) { resolve(false); return; }
          if (!(res && res.authSetting && res.authSetting['scope.werun'])) { resolve(null); return; }
          // 必须先 wx.login 再 getWeRunData(session_key 要新鲜,否则服务端解不开)
          wx.login({
            success: (login) => {
              if (!current()) { resolve(false); return; }
              wx.getWeRunData({
              success: (run) => resolve(current() && login && login.code ? { code: login.code, encryptedData: run.encryptedData, iv: run.iv } : false),
              fail: () => resolve(false),
            });
            },
            fail: () => resolve(false),
          });
        },
        fail: () => resolve(false),
      });
    });
  },
  _claimThoughts(keys) {
    if (this.data.isPreview || this.data.isMock) return;
    if (!this._isPlayAccountCurrent()) return;
    const scope = JSON.stringify([this._boundPlayOwner(), this._sessionKey(), (this._routeState || {}).sessionId || '']);
    if (scope !== this._thoughtClaimScope) { this._thoughtClaimScope = scope; this._thoughtClaimed = {}; }
    const fresh = keys.filter((k) => !this._thoughtClaimed[k]);
    if (!fresh.length) return;
    fresh.forEach((k) => { this._thoughtClaimed[k] = true; });
    this._syncThoughts(fresh);
  },
  _syncThoughts(claim, isCurrent, only) {   // only:掷骰那边只来报读过、演过的(playrun/story/voice.js),不读步数;'now' 是离开页面前,不排队
    if (this.data.isPreview || this.data.isMock) return Promise.resolve(true);
    const owner = this._boundPlayOwner(), params = Object.assign({}, this._sessionParams());
    const topicId = this.data.topicId, sessionKey = this._sessionKey(params);
    const routeSessionId = String((this._routeState || {}).sessionId || '');
    const claimed = this._thoughtClaimed;
    const current = () => this._isPlayAccountCurrent() && owner === this._playOwner
      && sessionKey === this._sessionKey()
      && routeSessionId === String((this._routeState || {}).sessionId || '')
      && (typeof isCurrent !== 'function' || isCurrent());
    const releaseClaims = () => { if (current()) claim.forEach((k) => { if (claimed && this._thoughtClaimed === claimed) delete claimed[k]; }); };
    // L01-003:主题轮询每 10–30 秒就来一次空认领的步数同步,每次都 wx.login + 读运动 + POST + 整章重排。
    // 轮询来的(不带 isCurrent)两分钟内最多传一次;提交动作前(_withThoughtSync)和有认领时照常同步。
    if (!claim.length && !only && typeof isCurrent !== 'function' && this._stepSyncAt
      && Date.now() - this._stepSyncAt < STEP_POLL_SYNC_MIN_MS) return Promise.resolve(true);
    const sync = () => {
      if (!current()) return Promise.resolve(false);
      if (!claim.length && !only) this._stepSyncAt = Date.now();
      const send = (cipher) => { if (!current()) return false;
      if (cipher === false && !(claim.length && this.data.dice.on)) { releaseClaims(); return false; }
      if (!claim.length && !cipher && !only) return true;       // 未授权运动:继续正常游玩,使用未应验结局
      const marks = this._voiceMarks && (only || !this.data.allDone) ? this._voiceMarks() : null; if (only && !marks) return true;   // 走完的局带着步数会被整条拒掉,那时只单独报
      const post = req('/api/play/journey/thought/sync', 'POST', Object.assign({ topicId },
        params, { claim }, cipher || {}, marks && marks.body), { 'content-type': 'application/json' }); if (marks) marks.sent(post); return post.then((res) => {
        if (!current()) return false;
        if ((res.code == 200 || res.code == '200') && res.data) {
          const thoughtsNow = () => JSON.stringify((this._routeState && this._routeState.thoughts) || [], (k, v) => (k === 'told' ? undefined : v)), thoughtsBefore = thoughtsNow();   // told 只是记账,不为它重排
          this._applyRouteState(res.data, () => {
            if (!current()) return;
            // 伏笔没变就不重排整章(重排会把整段故事流再 setData 一遍并重启粒子)
            if (this.data.chapterFull && thoughtsNow() !== thoughtsBefore) this.openChapterFull();
            if (this.data.chapStory.show) this._refreshChapStoryThoughts();
          });
          return true;
        }
        // 失败:放开这几个的认领标记,下次读到再认领;不弹错 —— 伏笔晚一点出现不影响游玩
        releaseClaims();
        return false;
      }); };
      return (only ? Promise.resolve(send(null)) : this._weRunCipher(current).then(send)).catch(() => { releaseClaims(); return false; });
    }; if (only === 'now') return sync();
    // 认领与到站同步串行:先拿到伏笔,再同步步数,最后才提交可能结束本局的动作。
    const before = this._thoughtSyncPending, pending = (before || Promise.resolve(true)).then((ok) => (only ? sync().then(() => ok) : sync()));   // 报读过的没发成,不算前面的认领没成
    this._thoughtSyncPending = pending; if (only && (!before || before.only)) pending.only = true;
    pending.then(() => { if (this._thoughtSyncPending === pending) this._thoughtSyncPending = null; });
    return pending;
  },
  _syncStoryScene() {
    const chapter = this.data.chapter || {};
    this._sceneTarget = storyScene.sceneFor(chapter.atmosphereClass || chapter.atmospherePreset, false);   // L01-088 与开章同一条规则(storyMoodClass 从未被写过)
  },
  /* 罗盘 = 地图切换(2026-09-23 用户裁决,推翻 #1140 的「地图不要了」只针对故事流这一层):
     点开一张真实小地图(这一站 / 下一站 / 我),再点收回故事流。没有带坐标的地点就别开空地图。 */
  openStoryMap() { if (this._diceMapOpen && this._diceMapOpen()) return;
    if (!(this.data.fmNodes || []).some((n) => n && n.lat && n.lng)) {   // 整条路线没坐标:故事留着;只有「等待放行」那一屏照旧收起
      if (this.data.chapterGate.away) this.closeChapterFull();
      return;
    }
    const n = this.data.nextNode;
    // 以下一站为中心;没有下一站(已走完)就用整条路线的中心
    const center = n && n.lat && n.lng ? { lat: Number(n.lat), lng: Number(n.lng) } : this.data.fmCenter;
    this.setData({ storyMap: true, storyMapCenter: center, sessionToolsOpen: false }, () => this._mapFlyIn());
    this._flushTrail(true);
  },
  closeStoryMap() {
    // P-08 第五轮 D:从「等待放行」屏「返回地图」过来的,「回到故事」回到等待屏(仍被挡着),已放行就照常翻转门进章
    if (this.data.chapterGate.show && this.data.chapterGate.away) { this.backToChapterHold(); return; }
    this.setData({ storyMap: false }); if (this.data.dice.map) { this.setData({ 'dice.map': null }); this.foldNavMap(); }
  },
  /** P-08 第五轮 D(业主):等待放行屏最底下「返回地图」—— 收起等待屏、打开地图。章节门不撤(仍挂着这一章),
   *  放行由带领轮询接着走 _releaseChapterGate;没有带坐标的地点时 openStoryMap 会退回关故事流,记一笔放行时再打开。 */
  leaveChapterHold() {
    if (!this.data.chapterGate.show || !this.data.chapterGate.held) return;
    this._chapterHoldAway = this._pendingChapterGateKey || '';
    this.setData({ 'chapterGate.away': true }, () => this.openStoryMap());
  },
  /** P-08 第五轮 D:地图上再点回这一章 → 仍被挡着就回到等待放行屏;这期间已放行就照常放翻转门进正文。 */
  backToChapterHold() {
    this._chapterHoldAway = '';
    this.setData({ storyMap: false, 'chapterGate.away': false }, () => {
      if (this.data.chapterGate.held && !this._leadHolds((this.data.chapter || {}).id)) this._releaseChapterGate();
    });
  },
  /** 导航交给微信地图:站内不接管导航(#1140 的口径,退出小程序用外部地图零损失)。 */
  openNextStopNav(to) { if (this._navHaptic) this._navHaptic();   // proto-1208 原型 openInMaps vibrate(10)
    const n = to && to.lat ? to : (this.data.storyMap && this.data.dice.map) || this.data.nextNode;
    if (!n || !n.lat || !n.lng) return;
    wx.openLocation({ latitude: Number(n.lat), longitude: Number(n.lng), name: n.name || '', address: n.address || '', scale: 17 });
  },
  // ---------- Wave2: 半高线索抽屉 / 走廊叙事 / 实景参考图 / 错答微冷却 / 30 秒扣放仪式 ----------
  // 2026-12-04:#47(9421a19c)撤掉底部悬浮操作坞,地图在左上角、线索册/提示收进顶栏;坞专用的 onDockMap / onDockHint 已无绑定,一并删除
  /* 原型 stop.js cluesList:底部卡「本局线索 · 你已经知道的」,行 = 完成的站 + 收集到的线索(list-sheet);背包刷新回来再重排一次 */
  openClueDrawer() {
    const rows = () => evidenceKit.clueRows(this.data.nodes, this._voiceWith ? this._voiceWith((this.data.themeBag || {}).clues) : (this.data.themeBag || {}).clues, this._bagRun);
    this.setData({ sessionToolsOpen: false, clueDrawer: { show: true, rows: rows() } });
    if (this.data.themeBag && this.data.themeBag.sessionId && typeof this.refreshThemeBackpack === 'function') {
      Promise.resolve(this.refreshThemeBackpack()).then(() => {
        if (!this._playDisposed && this.data.clueDrawer && this.data.clueDrawer.show) this.setData({ 'clueDrawer.rows': rows() });
      }).catch(() => {});
    }
  },
  closeClueDrawer() { this.setData({ 'clueDrawer.show': false }); },
  openRemoteFallback() {
    const g = this.data.game || {};
    const raw = g.remoteFallbackImage || g.qImg || g.photo || '';
    if (!raw) return;
    const url = secureOwnMedia(raw);
    if (typeof wx !== 'undefined' && typeof wx.previewImage === 'function') {
      wx.previewImage({ current: url, urls: [url] });
    }
  },
  dismissCorridorCue() {
    this._clearCorridorCueTimer();
    this.setData({ 'corridorCue.show': false });
  },
  _clearCorridorCueTimer() {
    if (this._corridorCueTimer) { clearTimeout(this._corridorCueTimer); this._corridorCueTimer = null; }
  },
  _initWalkingSync(chap) {
    let beats = (chap && (chap.corridorBeats || chap.corridor_beats)) || null;
    if (!Array.isArray(beats) || !beats.length) beats = this._rootCorridorBeats || null;
    if (!Array.isArray(beats) || !beats.length) {
      const nodes = (this.data && this.data.nodes) || [];
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i] || {};
        const cand = n.corridorBeats || n.corridor_beats
          || (n.advancedConfig && (n.advancedConfig.corridorBeats || n.advancedConfig.corridor_beats))
          || (n.previewKit && n.previewKit.corridorBeats);
        if (Array.isArray(cand) && cand.length) { beats = cand; break; }
      }
    }
    const list = Array.isArray(beats) ? beats : [];
    const firstId = list[0] && (list[0].id || list[0].text || list[0].subtitle || '');
    const sig = JSON.stringify([chap && chap.id, list.length, firstId]);
    if (this._walkingSyncSig === sig && this._walkingSync) return;
    this._walkingSyncSig = sig;
    this._walkingSync = walkingSync.createWalkingSync({ beats: list, fired: this._lvFiredIds(), includeVoiceSource: this.data.carol === false });   // r17-L10:播过的存进 storyResume,重进不重播
  },
  _onWalkingLocation(loc) {
    this._momentTick(loc);   // r17-L10 #15:接近 / 停留 / 走偏的角色反应
    if (!this._walkingSync || !this._walkingSync.count()) return;
    const total = Math.max(1, Number(this.data.total) || 1);
    const done = Math.max(0, Number(this.data.doneCount) || 0);
    const hit = this._walkingSync.update(Object.assign({
      lat: loc && loc.latitude,
      lng: loc && loc.longitude,
      heading: loc && (loc.direction != null ? loc.direction : loc.heading),
      accuracy: loc && loc.accuracy,
      progress: done / total,
      now: Date.now(),
    }, this._lvFix(loc)));   // r17-L10 #11:作用域(目标站 / 已完成)+ 旁白在念时排队
    if (!hit) return;
    this._lvFired();
    this._clearCorridorCueTimer();
    const hideCue = () => { this._clearCorridorCueTimer(); if (!this._playDisposed) this.setData({ 'corridorCue.show': false }); };
    if (hit.text) {
      this.setData({ corridorCue: this._lvCue(hit) });   // 字幕接 Cast 名字 / 颜色
      this._corridorCueTimer = setTimeout(() => {
        this._corridorCueTimer = null;
        if (!this._playDisposed && !this._corridorCueHeld) this.setData({ 'corridorCue.show': false });
      }, walkingSync.cueMs(hit.text));
    }
    this._corridorCueHeld = false;
    if (hit.audioUrl && this.data.themeBgmOn !== false) {
      const sn = this._narration();
      if (this.data.carol && sn.held() && !sn.playing()) return;   // 暂停时只显示沿途提示，不替换暂停的段落
      // 2026-12-14 审计:放起来了才压低(换掉上一段 corridor 时它的 onEnd 先放开);停止 / 悬浮窗关闭也会调 onEnd
      if (sn.playClip({
        key: 'corridor:' + hit.id,
        url: secureOwnMedia(hit.audioUrl),
        onEnd: () => { this._duckBgm('corridor', false); if (this._corridorCueHeld) { this._corridorCueHeld = false; hideCue(); } },
      })) { this._duckBgm('corridor', true); this._corridorCueHeld = !!hit.text; }   // 字幕跟音频走:念完再收
    }
  },
  _clearPlayCooldown() {
    if (this._playCooldownTimer) { clearInterval(this._playCooldownTimer); this._playCooldownTimer = null; }
    if (this.data.mistakeCooldown && this.data.mistakeCooldown.left) {
      this.setData({ mistakeCooldown: { left: 0, pct: 0 } });
    }
  },
  _startPlayCooldown(sec) {
    this._clearPlayCooldown();
    const total = Math.max(0, Math.min(30, Math.floor(Number(sec) || 0)));
    if (total <= 0) return;
    let left = total;
    this.setData({ mistakeCooldown: { left, pct: 100 } });
    this._playCooldownTimer = setInterval(() => {
      if (this._playDisposed) { this._clearPlayCooldown(); return; }
      left -= 1;
      if (left <= 0) { this._clearPlayCooldown(); return; }
      this.setData({ mistakeCooldown: { left, pct: Math.round((left / total) * 100) } });
    }, 1000);
  },
  _openFaceDownRitual(cfg) {
    if (cfg && typeof cfg === 'object' && cfg.enabled === false) return;
    this._stopFaceDownRitual();
    const o = typeof cfg === 'object' && cfg ? cfg : {};
    const rawSec = typeof cfg === 'number' ? cfg : (o.seconds != null ? o.seconds : o.durationSeconds);
    const total = Math.max(5, Math.min(120, Math.floor(Number(rawSec) || 30)));
    this._faceDownDown = false;
    this.setData({
      faceDown: {
        show: true, active: false, done: false, left: total, total,
        title: String(o.title || '三十秒留白仪式'),
        hint: String(o.prompt || o.hint || ('将手机正面朝下静置 ' + total + ' 秒，听听此刻的街道')),
        fallbackMode: false,
      },
    });
    if (typeof wx !== 'undefined' && typeof wx.onAccelerometerChange === 'function') {
      const onAccel = (res) => {
        const st = this.data.faceDown;
        if (!st || !st.show || st.done || st.fallbackMode) return;
        const down = Number(res && res.z) > 0.72;
        if (down === this._faceDownDown) return;
        this._faceDownDown = down;
        this.setData({ 'faceDown.active': down });
        if (down) this._tickFaceDown();
        else if (this._faceDownTimer) { clearInterval(this._faceDownTimer); this._faceDownTimer = null; }
      };
      // AU-B9:共用的引用计数(utils/play-shake.js),不自己 start / stop
      this._faceDownAccel = playShake.holdAccelerometer(wx, onAccel);
    }
  },
  _tickFaceDown() {
    if (this._faceDownTimer) return;
    this._faceDownTimer = setInterval(() => {
      const st = this.data.faceDown;
      if (this._playDisposed || !st || !st.show || st.done || !st.active) {
        clearInterval(this._faceDownTimer); this._faceDownTimer = null; return;
      }
      const next = st.left - 1;
      if (next <= 0) {
        this._stopFaceDownRitual();
        this.setData({ 'faceDown.left': 0, 'faceDown.active': false, 'faceDown.done': true });
        motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
        return;
      }
      this.setData({ 'faceDown.left': next });
    }, 1000);
  },
  _stopFaceDownRitual() {
    if (this._faceDownTimer) { clearInterval(this._faceDownTimer); this._faceDownTimer = null; }
    const releaseAccel = this._faceDownAccel;
    this._faceDownAccel = null;
    if (typeof releaseAccel === 'function') releaseAccel();
    this._faceDownDown = false;
  },
  startFaceDownFallback() {
    const st = this.data.faceDown;
    if (!st || !st.show || st.done) return;
    this.setData({ 'faceDown.fallbackMode': true, 'faceDown.active': true });
    this._tickFaceDown();
  },
  closeFaceDownRitual() {
    this._stopFaceDownRitual();
    this.setData({ 'faceDown.show': false, 'faceDown.active': false });
  },
  /** 章首入场(原型 mp.html openChapter):章名 + 第一段先居中,其余 opacity 0 / translateY(35rpx),再升起。减弱动态整段跳过。 */
  _clearChapterEntrance() {
    (this._chEnterTimers || []).forEach((t) => clearTimeout(t));
    this._chEnterTimers = [];
  },
  _enterLater(delay, fn) {
    const gen = this._chEnterGen;
    const t = setTimeout(() => {
      this._chEnterTimers = (this._chEnterTimers || []).filter((x) => x !== t);
      if (gen !== this._chEnterGen || this._playDisposed || !this.data.chapterFull) return;
      if (this.data.reducedMotion) { if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 }); return; }
      fn();
    }, delay * motionK());   // 慢放钩子 getApp().globalData.motionScale
    this._chEnterTimers = (this._chEnterTimers || []).concat(t);
  },
  /** 返回 true = 开场还没完(章节门开着,或者章名正要先出来),故事页先别露 */
  _scheduleChapterEntrance(readOnly, wasOpen) {
    this._clearChapterEntrance();
    this._chEnterGen = (this._chEnterGen || 0) + 1;
    const chap = this.data.chapter || {};
    if (this._resumeSeat && reading.seat(this)) return true;
    const gated = this._orderLeads() && !!this.data.chapterGate.show;
    const eligible = !!((this.data.lookOn || this.data.carol) && !chap.ending && !readOnly && (!wasOpen || (this.data.carol && this.data.chapterGate && this.data.chapterGate.show)) && !this.data.reducedMotion); if (eligible && !this._fxFirst('enter:' + chap.id, storyContinuous.chapterStarted(this.data.nodes, chap.id)) && !(this.data.dice.on && this.data.chapterGate.show)) { this._chEnterPending = false; if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 }); return !!(this.data.chapterGate && this.data.chapterGate.show); }   // STORY-FLOW 1211:章首入场本局只播一次；门还开着就等关门；开了掷骰的，门开着 = 还没看过，照样从头放
    if (!eligible) {
      const gateUp = !!(this.data.chapterGate && this.data.chapterGate.show);
      if (!(wasOpen && gateUp)) this._chEnterPending = false;
      if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 });
      if (gated) this._orderCover(0);   // 开了掷骰:封面盖满以后故事页在底下铺好(play-order.js)
      return gateUp;
    }
    if (this.data.chapterGate && this.data.chapterGate.show) {
      this._chEnterPending = true; if (gated) this._orderCover(0);
      return true;
    }
    this._chEnterPending = false;
    this._runChapterEntrance();
    return true;
  },
  _chapterEntranceQuery(done) {
    let q = null;
    try {
      if (typeof this.createSelectorQuery === 'function') q = this.createSelectorQuery();
      else if (typeof wx !== 'undefined' && typeof wx.createSelectorQuery === 'function') q = wx.createSelectorQuery();
    } catch (e) { q = null; }
    if (!q || typeof q.select !== 'function' || typeof q.exec !== 'function') { done(null); return; }
    try {
      let cur = q;
      const queue = (sel) => {
        if (!cur || typeof cur.select !== 'function') return false;
        const selected = cur.select(sel);
        const host = selected && typeof selected.boundingClientRect === 'function' ? selected : cur;
        if (typeof host.boundingClientRect !== 'function') return false;
        const next = host.boundingClientRect();
        cur = next && typeof next.select === 'function' ? next : q;
        return true;
      };
      if (!queue('.chfull__scroll') || !queue('.chh') || !queue('.ch-cin__keep')) { done(null); return; }
      q.exec((res) => done(res || null));
    } catch (e) { done(null); }
  },
  _runChapterEntrance(attempt) {
    const gen = this._chEnterGen;
    if (this._playDisposed || !this.data.chapterFull || this.data.reducedMotion) { this._orderDone('gate'); return; } if (this._orderEnter()) return;   // 开了掷骰：字一出来就站在最后的位置
    if (!attempt) setTimeout(() => this._orderDone('gate'), 1200);   // 量不到章名也不能一直盖着
    this._chapterEntranceQuery((res) => {
      if (gen !== this._chEnterGen || this._playDisposed || !this.data.chapterFull) return;
      if (this.data.reducedMotion) { if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 }); return; }
      const scroll = res && res[0], title = res && res[1], para = res && res[2];
      if (!scroll || !scroll.height || ((!title || !title.height) && (!para || !para.height))) {
        if ((attempt || 0) < 2) this._enterLater(50, () => this._runChapterEntrance((attempt || 0) + 1));
        return;
      }
      const tops = [], bots = [];
      if (title && title.height) { tops.push(title.top); bots.push(title.bottom); }
      if (para && para.height) { tops.push(para.top); bots.push(para.bottom); }
      const blockCenter = (Math.min.apply(null, tops) + Math.max.apply(null, bots)) / 2;
      const keep = (this.data.chapterParas || []).find((p) => p && p.routeAfter), firstChars = keep && keep.text ? keep.text.length : 0;
      const shift = Math.round(((scroll.top + scroll.height / 2) - blockCenter) * 10) / 10;
      const later = (ms, next) => {
        if (gen !== this._chEnterGen || this._playDisposed || !this.data.chapterFull) return;
        if (next) this._enterLater(ms, next);
      };
      clearTimeout(this._chEnterSafe); this._chEnterSafe = setTimeout(() => { if (!this._playDisposed && this.data.chEnter) this.setData({ chEnter: '', chShift: 0 }); }, this.data.carol ? 5200 : 2600); if (this.data.chLead) this.setData({ chLead: false }); this.setData({ chEnter: 'hold', chShift: shift }, () => { this._orderDone('gate');   // proto-1208 保险:入场不许卡在半路(正文偏下、路线清单不出)
        later(32, () => this.setData({ chEnter: 'arm' }, () => {
          later(168, () => this.setData({ chEnter: 'on' }, () => {   // AUDIT-PLAY 1.5:章名 200ms 出现,等第一段显形完再放开(原型 intro.js:70-74)
            later(playLook.cinHoldMs(this.data.lookSheet ? 'paper' : (this._look || {}).style === 'CYBER' ? 'cyber' : '', firstChars), () => this.setData({ chEnter: 'go', chShift: 0 }, () => {
              later(this.data.carol ? 1850 : 1300, () => { if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 }); });
            }));
          }));
        }));
      });
    });
  },
  /** AUDIT-PLAY 1.4(原型 intro.js:68 pointerdown → release):入场还在居中 / 等字时,手指一碰就放开 —— 直接升起,其余块照样一个接一个回来。 */
  _releaseChapterEntrance() {
    const st = this.data.chEnter;
    if (st !== 'hold' && st !== 'arm' && st !== 'on') return false;
    this._clearChapterEntrance();
    this.setData({ chEnter: 'go', chShift: 0 }, () => {
      this._enterLater(1300, () => { if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 }); });
    });
    return true;
  },
  openChapterFull(append) {
    if (this._orderWait()) return;
    const replace = this._diceLook?.replacing?.();
    if (this._diceLook?.defer?.(replace)) return;
    this._clearChapterEntrance();
    this._chEnterGen = (this._chEnterGen || 0) + 1; if (this._festLoad) this._festLoad(this.data.topicId, this._festCity);   // r17-L16 §1:进故事流读一次节日覆盖层(失败不提示)
    if (this.data.chEnter) this.setData({ chEnter: '', chShift: 0 });
    const readOnly = !!this._chapterReadCursor;
    if (readOnly && this._historyReadAttempted && !this._currentCompletedHistory()) { if (typeof this._afterFinishLeave === 'function') this._afterFinishLeave(); return; }
    const wasOpen = this.data.chapterFull && !(this.data.order === 'gate' && !this.data.chapterParas.length);   // 开场前那层空底不算开过
    this._beginStoryMoments(readOnly);
    const items = [];
    const claims = [];     // 读到了、但服务端还没下发的伏笔 —— 渲染完再认领
    const chap0 = this.data.chapter || {};
    this._initWalkingSync(chap0);
    if (!readOnly && chap0.faceDownRitual && !this._faceDownShownKey) {
      this._faceDownShownKey = String(chap0.id || chap0.name || 'ritual');
      this._openFaceDownRitual(chap0.faceDownRitual);
    }
    this._sceneTarget = storyScene.sceneFor(chap0.atmosphereClass || chap0.atmospherePreset, false);   // 开章先按章节氛围定景
    /* 故事变量(契约 §3.1):文本推入前先做 {名字} / {名字|兜底词} 替换。
       值是服务端会话视图下发的 vars map;没值且没兜底时**原样留花括号**(作者看得见),
       不渲染成空串 —— 空串会让漏掉的键永远没人发现。 */
    const vars = readOnly ? null : this._storyVars || null;
    // 氛围跟着正文流走:遇到 mood 块就换,之后的段落都带这个基调(mood 块自己不占一段)。
    let curMood = '';
    let curOdd = 0;   // 越往后越不正常:odd 块起的档位,之后每段都带着(同 mood)
    // cond:试玩里条件正文的「只给谁看」标签(真玩家拿到的条件块已由服务端按本局标签筛过,不带这个)
    // 章节配音:正文段 / 台词块 / 章节卡的 voice 存为 narrationVoice(与 Cast 播音按钮 boolean item.voice 隔离);key 按章 + 块,重铺整章也认得是同一段
    const voiceOf = (b) => { const url = b && typeof b.voice === 'string' ? secureOwnMedia(b.voice.trim()) : '';
      return /^https:\/\//.test(url) ? { narrationVoice: url, voiceKey: String(chap0.id || '') + '|' + String(b.key || url) } : null; };
    const draft = this._draft;
    this._draft = null;
    const quick = draft && !wasOpen && !readOnly && String(chap0.id) === String(draft.chapter) && String(this.data.nextNode?.nodeId) === String(draft.seat);
    const push = (t, cond, literal, who, b) => { let voice = voiceOf(b); const blk = (this._textBlk = (this._textBlk || 0) + 1); /* proto-1208 同一个文字块拆出的段记同一个号,章节图排在整块之后 */ const rows = quick && draft.lines.get(t);
      (rows || String(t || '').split(/\n+/).map(x => handPara(x.trim()))).forEach((p, i) => { const v = p && p.text; if (v) { items.push(Object.assign({ kind: 'text', blk, text: keepNumerals(applyStoryVars(v, literal ? null : vars)), hand: p.hand, mood: curMood, odd: curOdd, cond: i === 0 && cond ? cond : '', who: who || '' }, voice, this.data.dice.on && b && b.key ? { bk: b.key } : null)); who = ''; voice = null; } }); };   // who:说话人画在页边、只标首段(契约 Hard UI rules,不再拼「某某：」)
    const condOf = (b) => (this.data.isPreview && b.when ? String(b.condLabel || '有条件才看到') : '');
    // 真实章节封面必须进入 chapterParas，才能和正文共用近焦/渐隐测量。
    // 外观阅读面照原型 openChapter:不放在章名下,两段正文之后再插入(placeChapterCover)。
    const holdCover = !!(this.data.lookOn && chap0.cover && !chap0.ending);
    if (this.data.chapter && this.data.chapter.cover && !holdCover) {
      items.push({ kind: 'cover', text: '', url: String(this.data.chapter.cover) });
    }
    // 有块流就以块流为准:作者在故事流编辑器里怎么排,这里就怎么铺(文字/图片/音频)。
    //
    // ★ 故事流在【第一个未完成的节点块】处截断 —— 设计文档 §7.1「其后的块:完全不渲染」。
    //   这条不是可选的收敛:节点之后的文字是「走到了才解锁」的剧情,一次铺完就是剧透。
    //   ⚠️ master 上这屏只读 chapter.description,而后端的 description 投影本来就在首个
    //      node 块处停(ChapterFlowCompiler:beforeFirstNode)—— 所以旧代码是安全的,
    //      是「开始消费完整块流」这件事把潜在泄漏变成真泄漏。改块流渲染必须同时补这道闸。
    //   ⚠️ 后端目前仍全量下发 blocks(ApiPlayProgressController 未做 projectPlayerFlow),
    //      所以这只是客户端截断,抓包仍能看到全文。服务端裁剪另开 PR,别把这里当已收口。
    // ⚠️ node 块自身不展开成一段 —— 站点有自己的卡片,再摆一遍会把剧情读成目录;
    //    已完成的节点就地插入它的手记,顺序才跟作者编排的一致。
    // ⚠️ 也不能再叠一次 chapter.description:它就是块流里首个节点之前那些文字块的投影。
    const blocks = (this.data.chapter && this.data.chapter.blocks) || null;
    const diceCards = diceLead.active(this.data);
    const nodes = diceCards && readOnly ? (this._currentCompletedHistory() || {}).nodes || [] : this._quizNodes(this.data.nodes || []);
    /* 内嵌玩法(契约 §1.5):作者把它配成「长在故事流里」的 kit,铺成一个 kind:'kit' 段。
       ⚠️ 它必须仍是**一个 .chfull__para** —— measureChapter 用 selectAll('.chfull__para')
       按下标对齐 chapterParas,多一个少一个都让整屏焦点错位(见 WXML 的循环注释)。
       位置选在第一个未完成节点处:玩家读到「我当前站在这」,玩法就在这一块里等着。 */
    const inlineKit = !readOnly && this._inlineKit();
    const check = this.data.journeyCheck || {};
    const checkNode = nodes.find((n) => String(n.nodeId) === String(check.nodeId));
    const inlineCheck = !readOnly && check.show && !check.blocked && check.present === 'inline'
      && !(checkNode && checkNode.done);
    let kitPlaced = false; let cutNode;   // r17-L03 flow_dead_end:故事流截断在哪一个未完成站
    // 这一站玩法里发生过的内心声音(咔哒等)接在玩法后面;重铺整章也不能丢
    const pushVoices = (nodeId) => ((this._storyVoices || {})[String(nodeId)] || [])
      .forEach((v) => items.push({ kind: 'voice', who: v.who, color: v.color, text: v.text, mood: curMood, odd: curOdd }));
    if (blocks && blocks.length) { const endCaps = []; blocks.forEach((b) => { if (b && b.type === 'cap' && b.cap === 'open') push(b.content, condOf(b), false, '', b); });   // 章节开场白(cap:open):本章正文最前面的普通段落
      let i = 0; for (; i < blocks.length; i += 1) {   // i 留在循环外:走完整个块流(没在未完成的站 / 待选分支处截断)才接结语
        const b = blocks[i];
        if (!b) continue;
        if (b.type === 'node') {
          // 已完成的下架站只作阅读凭据，不并入可玩节点或重开玩法。
          const history = this._historyNodeById(b.nodeId);
          const n = readOnly && this._historyReadAttempted ? history
            : nodes.find((x) => String(x.nodeId) === String(b.nodeId)) || (history && history.done === true ? history : null);
          if (!n || !n.done) {               // 未完成 ⇒ 故事流到此为止
            if (readOnly) break; cutNode = { nodeId: b.nodeId, n };   // r17-L03 flow_dead_end
            if (inlineCheck && String(b.nodeId) === String(check.nodeId)) {
              items.push({ kind: 'journeyCheck', nodeId: b.nodeId, mood: curMood });
              break;
            }
            /* 第十三轮 m1 P1:本章互斥组的另一站(不是第一个未完成站,下发的块流里可能根本没有它)在玩时,玩法铺在这里 ——
               不然故事流在第一个未完成站截断,玩家点「打开任务」什么也看不见。只铺正在玩的那一站,后面的剧情照旧不露。 */
            const kitNode = this._playKitNodeId && String(this._playKitNodeId) !== String(b.nodeId)
              && nodes.find((y) => String(y.nodeId) === String(this._playKitNodeId));
            const laterKit = !!kitNode && !kitNode.done && String(kitNode.chapterId) === String((this.data.chapter || {}).id);
            if (inlineKit && (!this._playKitNodeId || String(this._playKitNodeId) === String(b.nodeId) || laterKit)) {
              const kitNodeId = laterKit ? this._playKitNodeId : b.nodeId;
              items.push({ kind: 'kit', nodeId: kitNodeId, mood: curMood }); kitPlaced = true;
              pushVoices(kitNodeId);
            } else if (n && this._isStoryGame(n)) {
              const entry = Object.assign(storyGameEntry(n, curMood), { auto: !diceCards });
              items.push(entry);
            } else if (n && this.data.carol && !readOnly) items.push(storyGameEntry(n, curMood));   // 业主 12-21 西安 / 上海:圣诞颂歌的树站有坐标,不是故事玩法 → 章在这一站截断后下面什么都没有(1.06z 也没有章末提示、罗盘也藏了)。树站照样留一张站卡(xmas-stop:我已到达 / 怎么走),点它走到站流程
            else this._flowDeadEnd(b.nodeId, items.length ? items[items.length - 1].kind : '', n);   // r17-L22 c6 C2:截断处什么可点的都没放,只记录
            break;
          }
          if (!readOnly) items.push(flowWalk.doneStopCard(n, nodes, curMood, this._mineFor(n.nodeId))); const kitHere = inlineKit && String(this._playKitNodeId) === String(b.nodeId);   // proto/flow:完成的站留一张卡(原型 paintCard),写着这一站的结果
          if (kitHere) {
            items.push({ kind: 'kit', nodeId: b.nodeId, mood: curMood }); kitPlaced = true;
          }
          if (!readOnly) { pushVoices(b.nodeId); this._quizParas(b.nodeId, (history && history.done === true ? history.story : n.story), (it) => items.push(Object.assign({ mood: curMood, odd: curOdd, say: true }, it))); }
          const story = history && history.done === true ? history.story : n.story;
          if (story) push(story, '', history && history.readOnly);
          const read = this._arrivalReadingFor(b.nodeId);   // §27.3 到达读数:作者叙事,接在这一站手记后
          if (read) { const previousOdd = curOdd; curOdd = read.level; push(read.log); curOdd = previousOdd; }
          continue;
        }
        if (b.type === 'text' && b.optional === true) {
          /* 延伸阅读(作者标 optional):折成一张卡,默认收起,点开读全文;who 作副标题。整卡仍是**一个** .chfull__para。 */
          const lines = String(b.content || '').split(/\n+/).map((x) => keepNumerals(applyStoryVars(x.trim(), vars))).filter(Boolean);
          // 实玩评审 #14:两张卡都写「延伸阅读 / 延伸阅读」分不出来 —— 作者没给不同的署名时,副标题用正文开头一句当预告
          const who = b.who ? String(b.who).trim() : '';
          const peek = (ls) => (this.data.lookOn ? ls[0].slice(0, 16) + '…' : (who && who !== '延伸阅读' ? who : (ls[0].length > 18 ? ls[0].slice(0, 18) + '…' : ls[0])));   // proto/read-r7 原型 .more:每行一张卡,卡头预告 = 这行前 16 字 + …,署名进卡内
          if (lines.length) (this.data.lookOn ? lines.map((ln) => [ln]) : [lines]).forEach((ls) => items.push({ kind: 'optional', who, peek: peek(ls), lines: ls, open: false, mood: curMood, odd: curOdd, cond: condOf(b) }));
        } else if (b.type === 'text') {
          const previousOdd = curOdd;
          if (b.level != null) curOdd = Math.max(0, Math.min(3, Number(b.level) || 0));
          push(b.content, condOf(b), false, b.who ? String(b.who) : '', b);
          curOdd = previousOdd;
        }
        else if ((b.type === 'image' || b.type === 'audio') && b.url) {
          items.push({ kind: b.type, text: '', url: String(b.url), altText: typeof b.altText === 'string' ? b.altText.trim() : '', mood: curMood, odd: curOdd }); // altText(#18):图片 aria-label / 音频文字稿
        } else if (b.type === 'dream') {
          const album = storyContinuous.storyAlbum(b, vars);
          if (album) items.push({ ...album, mood: curMood, odd: curOdd });
        } else if (b.type === 'mood') {
          // 标记块:换基调,不产出 item —— items 必须与 .chfull__para 一一对应。
          if (CHAPTER_ATMOSPHERE_VALUES.indexOf(b.mood) >= 0) curMood = b.mood;
        } else if (b.type === 'reveal' && b.content) {
          const lines = String(b.content).split(/\n+/).map((x) => applyStoryVars(x.trim(), vars)).filter(Boolean);
          if (lines.length) items.push({ kind: 'reveal', who: String(b.who || ''), lines, mood: curMood, odd: curOdd });
        } else if (b.type === 'gallery') {
          if (!this.data.carol && b.layout === 9) {
            const grid = storyContinuous.storyGrid(b);
            if (grid) items.push({ ...grid, mood: curMood, odd: curOdd });
            continue;
          }
          (b.images || []).filter((im) => im && im.url).forEach((im, i) => {
            items.push({ kind: 'image', text: '', url: String(im.url), altText: i === 0 && typeof b.altText === 'string' ? b.altText.trim() : '', mood: curMood, odd: curOdd });
          });
        } else if (b.type === 'storyPickup') {
          this._markStoryMoment(b, items);
        } else if (b.type === 'line' || b.type === 'branch') {
          const beforeLine = items.length;
          const stopCast = this._castBlock(b, items, { mood: curMood, odd: curOdd, vars, readOnly, cond: condOf(b) }) === 'stop';
          if (b.type === 'line' && items.length > beforeLine) { const nv = voiceOf(b); if (nv) Object.assign(items[beforeLine], nv); }
          if (stopCast) break;   // 角色 Cast v1:台词 = 普通段落;开了角色的主题,分支块在正文末尾行内选(E3)
          // 分支任务(l-editor):问题 + 2–3 条分支与去向(continue / end / chapter:N)。玩家端的分支选择弹窗归 l-play;
          // 接上之前不产出 item(items 必须与 .chfull__para 一一对应),也不把问题当正文显示 —— 不画点不动的选项。
        } else if (b.type === 'cap') { if (b.cap === 'end') endCaps.push(b);
          // 章节开场白 / 结语(l-editor):都是正文流里的普通段落。open 已铺在最前;end 等本章各站都完成才接在流末尾(不提前剧透结局)。
        } else if (b.type === 'divider') {
          items.push({ kind: 'divider', text: '', mood: curMood, odd: curOdd });   // 作者分割线:一条细线,仍占一个 .chfull__para
        } else if (b.type === 'odd') {
          curOdd = Math.max(0, Math.min(3, Number(b.level) || 0));   // 标记块,同 mood 不产出 item
        } else if (b.type === 'voice' && STORY_VOICE_COLORS[b.who] && b.content) {
          items.push({ kind: 'voice', who: (curOdd >= 3 && STORY_VOICE_ALT[b.who]) || b.who, color: STORY_VOICE_COLORS[b.who],
            text: applyStoryVars(String(b.content), vars), mood: curMood, odd: curOdd, cond: condOf(b), ...(this._voiceLay && { src: b }) });
        } else if (b.type === 'thought' && !readOnly) {
          // 原型 gainThought「得到一个念头」。真玩家只认服务端已下发的念头(没得到的不露名字 = 防剧透);
          // 试玩认草稿里配的。查不到就不出卡,不画空壳。
          const known = this.data.isPreview ? (this._previewThoughts || [])
            : ((this._routeState && this._routeState.thoughts) || []);
          const t = known.find((x) => x && String(x.key) === String(b.thoughtKey));
          if (t) items.push({ kind: 'thought', name: String(t.name || ''), desc: String(t.desc || ''), need: Number(t.need) || 0, mood: curMood, ...(this._voiceLay && { src: b }) });
          else if (!this.data.isPreview && b.thoughtKey) claims.push(String(b.thoughtKey));   // 读到了 ⇒ 向服务端认领
        }
      } if (i >= blocks.length) endCaps.forEach((b) => push(b.content, condOf(b), false, '', b));   // 章节结语(cap:end)
    } else {
      // 无块流的存量章节:沿用旧口径(描述 + 已完成节点的手记),行为逐字不变
      push(this.data.chapter.description);
      // 只接本章节点的手记:不限章节时第 2 章会把第 1 章各站正文整段重放(实走 A17)
      const chapId = this.data.chapter && this.data.chapter.id;
      nodes.forEach((n) => {
        if (!n.done || (chapId != null && String(n.chapterId) !== String(chapId))) return;
        if (diceCards && !n.locked && chapId != null) items.push(flowWalk.doneStopCard(n, nodes, curMood, this._mineFor(n.nodeId)));
        if (n.story) push(n.story, '', readOnly && diceCards);
      });
      /* 没有块流就没有「节点在哪一块」可对:正开着的内嵌玩法只能接在末尾。下面那条兜底要求
         _playKitNodeId 为空,而开站必然记下它 ⇒ 无块流章节的内嵌玩法以前一律不铺,
         玩家只看见手记和「继续探索」,玩法永远打不开(2026-10-27 生产实测:南京路附录盲盒)。 */
      if (inlineKit && this._playKitNodeId) {
        items.push({ kind: 'kit', nodeId: this._playKitNodeId, mood: curMood }); kitPlaced = true;
        pushVoices(this._playKitNodeId);
      }
    }
    // 没有未完成节点(线性走完 / 没有节点块)时,内嵌玩法接在故事流末尾
    if (inlineKit && !kitPlaced && !this._playKitNodeId) items.push({ kind: 'kit', mood: curMood });
    // 存量章节没有块流:检定仍可内嵌;完整块流只在其所属的未完成节点处铺。
    if (inlineCheck && !(blocks && blocks.length)) items.push({ kind: 'journeyCheck', nodeId: check.nodeId, mood: curMood });
    storyContinuous.sayOnce(items); if (this._voiceLay) this._voiceLay(items, readOnly); this._placeGoStart(items, readOnly); this._pushStoryTasks(items, nodes, blocks, readOnly, curMood);   // r17 #6:首站还没开局 → 第一章末「去起点」卡   // V3-15:故事流只放故事,没写内容不再补一句系统提示;延伸任务收进一行入口
    guardFlowDeadEnd(this, items, !readOnly && cutNode, chap0, (n) => storyGameEntry(n, curMood));   // r17-L03 渲染不变量:截断处流末无站卡也无能点的章末行 ⇒ 补站卡 + 上报一次(utils/story-tap.js)
    if (holdCover) flowWalk.placeChapterCover(items, Object.assign({ kind: 'cover', text: '', url: String(chap0.cover) }, this._dicePic(chap0))); this._dicePics(items, chap0.id);
    if (!readOnly && claims.length) this._claimThoughts(claims);
    // 只读回看一屏可读内容都没有(只有封面或空):不开空故事页,交给回看方按走完离开
    if (readOnly && !wasOpen && !items.some((item) => item.kind !== 'cover' && item.kind !== 'divider')) {
      this._chapterReadCursor = null;
      if (typeof this._afterFinishLeave === 'function') this._afterFinishLeave();
      return;
    }
    // 原型 intro.js:first.after(cr)。有正文时路线跟在第一段后;没有正文时 lead 路线仍在章名下。
    let routeInFlow = false;
    if (this.data.lookOn && !chap0.ending) {
      const firstText = items.find((it) => it && it.kind === 'text');
      if (firstText) { firstText.routeAfter = true; routeInFlow = true; }
    }
    const chapterKey = chap0.id != null ? String(chap0.id) : '';
    const chapterChanged = !readOnly && this._shownChapterId != null && this._shownChapterId !== chapterKey; if (chapterChanged && !chap0.ending) this._narrNewChapter();   // 1.05 carol-taps A6:换章停上一章旁白
    const freshOpen = !readOnly && (!wasOpen || chapterChanged); const seen = flowWalk.seenParas(freshOpen ? null : this.data.chapterParas); const readTo = readOnly || this.data.isPreview ? -1 : storyContinuous.readMax(this._runSessionScope(), chapterKey); items.forEach((it, k) => { if (k <= readTo) it.in = true; });   // STORY-FLOW 1211:读过的段重进直接落定,不再显形   // proto/flow:同一章重铺时,已经显形的段落不再重新显形一遍
    const wasHolding = !!this._legHold, topWas = this._storyTop, stay = append || replace || this._resumeSeat;
    const legHold = !readOnly && typeof this._beginChapterLeg === 'function' && this._beginChapterLeg();
    if (legHold && !wasHolding) this._legWasOpen = wasOpen;
    this._reviewPending = false;
    audioSession.keepAwake('chapterFull', true); this._syncPrior(readOnly);   // STORY-FLOW 1211:前几章变了才下发
    this._nextGo(this.data.nextNode, nodes);
    const view = {
      chapterFull: true,
      ...(freshOpen && this.data.dice?.floor ? { 'dice.floor': 0 } : {}),
      ...(replace ? { ...this._diceLook.floor(), 'dice.cards': diceLead.cards(this, undefined, items) } : {}),
      ...(storyPrint.enabled(this.data) ? { 'dice.storyTitle': storyPrint.text(chap0.name || '') } : {}),
      chRide: !!legHold,
      routeInFlow,
      chapterRoute: (this._chRoute = (this.data.lookOn && !chap0.ending && !this.data.carol) ? flowWalk.readingRoute(nodes, chap0.id, this._routeKm && this._routeKm()) : { minutes: 0, count: 0, stops: [] }),   // proto/read-r7b:路线也挂在第一段那一项上(item.route),循环里只读本项数据
      chapterParas: flowWalk.placeRoute(this._castParas(this._carolParas(items)).map((item, i) => Object.assign({
        i, text: '', url: '', audioKey: 'ch' + i,
        in: !!this.data.reducedMotion || !!this._sky || !!(replace && item.kind === 'stopdone') || !!(item.routeAfter && freshOpen) || seen(item), dir: 'up', d: 0,   // Q84a:Skyline 正文不等观察器显形(列表行回收后回来的行不再空着)
      }, item, item.url ? { url: secureOwnMedia(item.url) } : {}, quick ? {} : this._textFx(item, i))), this._chRoute).map(p => storyPrint.row(p, this.data, true)),   /* 故事流语音 / 配图升 https;文字动效:选过风格的主题才有 */
      storyChat: false, flowHold: 0,
    };
    const laid = () => {
      if (!wasOpen) this._storyTop = 0; if (wasOpen && chapterChanged && !legHold && this.data.chapterPrior.length) this._landCurrent();   // STORY-FLOW 1211:换章后上一章留在上面,落到新章章名
      if (!readOnly) this._enterThemeChapter();
      if (legHold) return;
      if (!readOnly && typeof this._noteChapterShown === 'function') this._noteChapterShown();
      if (!readOnly) this.showChapterGate();
      this._orderUp();
      if (!readOnly && !wasOpen) this._resumeStory();
      if (wasOpen && !freshOpen && !readOnly) this._quizStay(stay ? 0 : topWas);
      this._diceLaid(); this.measureChapter(); this._flowAfterDone(stay || freshOpen || readOnly);   // proto/flow 原型 core.js:320:这一站刚完成 → 下一段露出,正文平滑下滚 240px
      if (!this._scheduleChapterEntrance(readOnly, !freshOpen)) this._orderDone('gate');
      this._walkPillArm(freshOpen);   // AUDIT-PLAY 3.1:边走边听胶囊 3.2 秒后滑上来
      if (freshOpen && !this._themeBgm) { clearTimeout(this._bgmSoonT); this._bgmSoonT = setTimeout(() => this.data.chapterFull && this._startThemeBgm(), 1200); }   // AUDIT-PLAY 3.8:开章 1.2 秒后配乐渐入(原型 music.js:44)
      if (this._carolLead) this._narrAt = 0;
      else if (freshOpen) this._narrAt = Date.now() + 4200;   // AUDIT-PLAY 3.9
      if (!this.data.chapterGate.show) this._tiltStart();   // AUDIT-PLAY 2.3 陀螺仪
      if (!this.data.chapterGate.show) this._maybeOpenCarolTrees();
      if (!this.data.chapterGate.show && !this.playChapterVideo(freshOpen)) this.playChapterAudio(true);
    };
    // 预排命中时先把站卡和锚点一起送去排版。实际量到整卡后才解除章门。
    const batch = quick && !legHold && this.data.order === 'gate';
    this.setData(view, batch ? undefined : laid);
    if (batch) laid();
  },
  /** 延伸阅读卡:点一下展开 / 收起。高度变了要重量一次几何(measureChapter 按 .chfull__para 对齐焦点)。 */
  toggleOptionalRead(e) {
    const i = Number(e && e.currentTarget && e.currentTarget.dataset.i);
    const item = (this.data.chapterParas || [])[i];
    if (!item || item.kind !== 'optional') return;
    this.setData({ ['chapterParas[' + i + '].open']: !item.open }, () => this.measureChapter());
  },
  /** 内嵌玩法读到就铺开(原型:登记表、选择题、「在现场」都直接嵌在故事流里),每站只自动开一次 */
  _autoInline(nodeId) {
    this._autoInlined = this._autoInlined || {};
    const key = String(nodeId);
    if (this._autoInlined[key] || this.data.playKit.show || String(this._playKitNodeId) === key) return;
    this._autoInlined[key] = true; this._quizRead(key);
    this.startStoryGame({ currentTarget: { dataset: { nodeid: nodeId } } });
  },
  /** 开局第一屏:故事主题先看开场页(原型 game-intro),「开始游戏」之后才进故事流;
   *  这一局看过就不再出现(试玩每次都看)。不是故事主题直接进故事流。 */
  _openStory() {
    const chapter = this.data.chapter || {};
    if (this.data.dice.on) { this._orderBegin(); return; }   // 开了掷骰的没有出发页:utils/play-order.js
    const seen = !this.data.isPreview && !!storyResume.read(this._runSessionScope()).intro;
    // 角色 Cast v1:开场页(开始游戏)在前,起名(C)与人物表(E1)在它之后、正文之前;没有开场页时直接先过角色门
    if (playBoot.carolSkipIntro(this, seen, storyResume)) return;
    if (this.data.storyIntro.show || (this.data.order && this.data.routeFly.show)) return;   // 出发页、飞越还开着:重读一次不往下走
    if (!Array.isArray(chapter.blocks) || seen) { const go = () => { if (this.data.carol || ['gate', 'read'].includes(this.data.order)) this.openChapterFull(); else this._orderFrom('gate'); }; if (!this._castGate(go)) go(); return; }
    this.setData({ order: this.data.carol ? '' : 'brief', storyIntro: Object.assign({ show: true, out: false, title: this.data.topicName || chapter.name || '', line: introLine(this.data.topicDesc) }, this._introBrief()) }, () => this._syncStatusBar());
    if (this.data.carol) this._fxTimers = (this._fxTimers || []).concat(setTimeout(() => { if (!this._playDisposed) this.startStoryIntro(); }, 3000));   // 试玩:出发前页停 3 秒自己进
  },
  /** 旁白(章节旁白 / 站点语音讲解 / 题面配音 / 故事流音频块)出声时把配乐压低,停了再抬回去。
   *  按来源计数:两路旁白交替时不会被先停的那路提前抬回。 */
  _duckBgm(source, on) {
    this._duckSources = this._duckSources || new Set();
    if (on) this._duckSources.add(source); else this._duckSources.delete(source);
    const ducked = this._duckSources.size > 0;
    const corridorOnly = ducked && this._duckSources.size === 1 && this._duckSources.has('corridor');
    if (this._themeBgm) bgmFade.fadeTo(this._themeBgm, ducked ? (corridorOnly ? walkingSync.duckVolume(BGM_VOLUME.theme, true) : BGM_DUCKED.theme) : BGM_VOLUME.theme, BGM_DUCK_MS);
    if (this._stationBgm) bgmFade.fadeTo(this._stationBgm, ducked ? (corridorOnly ? walkingSync.duckVolume(BGM_VOLUME.station, true) : BGM_DUCKED.station) : BGM_VOLUME.station, BGM_DUCK_MS);
  },
  /** 站点语音讲解(玩法模板「互动工具 · 语音讲解」):这一站的任务一打开就自动讲一次,
   *  与章节旁白共用一个播放器 —— 后播的顶掉前面那段,不会两段同时出声。已完成的站、试玩不自动讲;
   *  重听仍走任务页上的「一段留给你的录音」。 */
  _autoStationVoice(node) {
    const url = node && node.audio;
    if (!url || node.done || this.data.isPreview || this.data.themeBgmOn === false) return;   // F06:旁白关了不自动讲,任务页仍可点着听
    const key = String(node.nodeId);
    this._stationVoiceDone = this._stationVoiceDone || new Set();
    if (this._stationVoiceDone.has(key)) return;
    this._stationVoiceDone.add(key);
    this._preloadNextStationAudio(node);
    this.initAudio();
    const audio = this._audio;
    audio.stop();
    audio.src = secureOwnMedia(url);
    audio.play();
    this.setData({ audioNodeId: node.nodeId });
  },
  /** 主题配乐:作者在主题上配的曲子(详情页同一条),游玩页低音量循环当底乐。
   *  只在玩家第一次点「开始游戏 / 撕卡包」后起播(小程序音频要用户手势),旁白与玩法音频照常叠在上面。 */
  _startThemeBgm() {
    const url = this._topicAudioUrl;   // 主题配乐:游玩页循环底乐(作者媒体);不渲染,只放实例上
    // 圣诞颂歌的配音已混入音乐，不再叠加主题、站点和章节配乐，否则暂停旁白时只剩配乐。
    if (!url || this.data.carol || !this.data.themeBgmOn || this.data.isPreview || this._themeBgm) return;
    const ctx = audioSession.register(wx.createInnerAudioContext(), { kind: audioSession.AMBIENT });
    ctx.src = secureOwnMedia(url);
    ctx.loop = true;
    ctx.onError(() => this._retryBgm(ctx, '_themeBgm', () => this._stopThemeBgm()));
    this._themeBgm = ctx;
    bgmFade.playIn(ctx, this._duckSources && this._duckSources.size ? BGM_DUCKED.theme : BGM_VOLUME.theme);
  },
  /** 配乐出错(弱网 / 断流):不让它无声地死掉。最多重试两次(3 秒、8 秒后),重试用同一个播放器,
   *  期间玩法照常;两次都不行才收掉,不弹窗、不挡玩 —— 配乐只是氛围。 */
  _retryBgm(ctx, slot, giveUp) {
    if (this[slot] !== ctx) return;
    const n = (ctx._cyRetry = (ctx._cyRetry || 0) + 1);
    if (n > 2) { giveUp(); return; }
    if (ctx._cyRetryTimer) clearTimeout(ctx._cyRetryTimer);
    ctx._cyRetryTimer = setTimeout(() => {
      ctx._cyRetryTimer = null;
      if (this[slot] !== ctx || this.data.themeBgmOn === false || this._themeHidden || this._playDisposed) return;
      try { const src = ctx.src; ctx.src = src; ctx.play(); } catch (e) { giveUp(); }
    }, n === 1 ? 3000 : 8000);
  },
  /** 下一站的语音预热:只在 wifi/4g/5g 下、只提前一首、每站一次,不抢当前播放,也不阻塞任何流程。 */
  _preloadNextStationAudio(node) {
    try {
      if (this.data.isPreview || typeof wx.getNetworkType !== 'function') return;
      const nodes = this.data.nodes || [];
      const i = nodes.findIndex((n) => String(n.nodeId) === String(node && node.nodeId));
      const next = nodes.slice(i + 1).find((n) => n && !n.done && n.audio);
      if (!next) return;
      this._preloaded = this._preloaded || new Set();
      const key = String(next.nodeId);
      if (this._preloaded.has(key)) return;
      wx.getNetworkType({ success: (r) => {
        if (!r || ['wifi', '4g', '5g'].indexOf(r.networkType) < 0 || this._preloaded.has(key)) return;
        this._preloaded.add(key);
        const ctx = wx.createInnerAudioContext();   // 不进 audioSession:不抢焦点、不保持亮屏
        ctx.volume = 0;
        // L01-095:只销毁一次,兜底的 20 秒定时器在 canplay / error 先到时一并清掉
        let timer = 0, finished = false;
        const done = () => { if (finished) return; finished = true; clearTimeout(timer); try { ctx.destroy(); } catch (e) {} };
        ctx.onCanplay(done); ctx.onError(done);
        ctx.src = secureOwnMedia(next.audio);
        timer = setTimeout(done, 20000);
      }, fail: () => {} });
    } catch (e) {}
  },
  _stopThemeBgm() {
    if (!this._themeBgm) return;
    if (this._themeBgm._cyRetryTimer) clearTimeout(this._themeBgm._cyRetryTimer);
    audioSession.unregister(this._themeBgm);
    bgmFade.stopOut(this._themeBgm);
    this._themeBgm = null;
  },
  /* 站点背景音乐(模板「背景音乐」):故事流里内嵌的玩法不经 advanced-game 面板,原来一声不响(实走 A13 复核)。
     与主题配乐同一首就继续放主题配乐;不同就暂停主题配乐、改放这一站的,收起玩法再换回来。跟随「背景音乐」开关。 */
  _syncStationBgm(music) {
    const src = music && typeof music.audioUrl === 'string' ? music.audioUrl : '';
    if (!src || this.data.carol || !this.data.themeBgmOn || this.data.isPreview) { this._stopStationBgm(); return; }
    // 同一首曲子可能一边是 http、一边是 https,或签名参数不同:按升 https 后的文件地址比
    const sameFile = (u) => secureOwnMedia(u).split('?')[0];
    if (sameFile(src) === sameFile(this._topicAudioUrl)) { this._stopStationBgm(); this._startThemeBgm(); return; }
    // 每次读回的签名参数都不同:按文件比,同一首不从头再放
    if (this._stationBgm && sameFile(this._stationBgmSrc) === sameFile(src)) return;
    this._stopStationBgm();
    if (this._themeBgm) { try { this._themeBgm.pause(); } catch (e) {} }
    const ctx = audioSession.register(wx.createInnerAudioContext(), { kind: audioSession.AMBIENT });
    ctx.src = secureOwnMedia(src);
    ctx.loop = music.loop !== false;
    ctx.onError(() => this._retryBgm(ctx, '_stationBgm', () => this._stopStationBgm()));
    this._stationBgm = ctx; this._stationBgmSrc = src;
    bgmFade.playIn(ctx, this._duckSources && this._duckSources.size ? BGM_DUCKED.station : BGM_VOLUME.station);
  },
  _stopStationBgm() {
    if (!this._stationBgm) return;
    if (this._stationBgm._cyRetryTimer) clearTimeout(this._stationBgm._cyRetryTimer);
    audioSession.unregister(this._stationBgm);
    bgmFade.stopOut(this._stationBgm);
    this._stationBgm = null; this._stationBgmSrc = '';
    if (this._themeBgm && this.data.themeBgmOn) { try { this._themeBgm.play(); } catch (e) {} }
  },
  /** 入场码页轮询到商家核销:同页重读节点,进度环 / 卡片 / 已体验当场更新,不用退出重进(实走 B6)。 */
  onTicketRedeemed() {
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock) return;
    this.loadData(false);
  },
  /** 读这个账号的两个声音开关(换了账号重读)。返回 setData 片段。 */
  _readSoundPrefs() {
    this._soundMember = this._playMember();
    const p = soundPrefs.read(this._soundMember);
    return { themeBgmOn: p.musicOn, narrationOn: p.voiceOn };
  },
  _syncSoundPrefs() {
    if (this._soundMember === this._playMember()) return;
    const patch = this._readSoundPrefs();
    if (patch.themeBgmOn !== this.data.themeBgmOn) this.setData({ themeBgmOn: patch.themeBgmOn });   // 一个「音频」开关:旁白与音乐同值,页面只存 themeBgmOn
    if (this._storyNarration) this._storyNarration.setOn(patch.narrationOn);
  },
  /** 「音频」(业主 12-13):旁白与所有音乐一起开关;关掉立刻停下正在念的和正在放的。 */
  toggleSound() {
    this._syncSoundPrefs();
    const on = !this.data.themeBgmOn;
    this.setData({ themeBgmOn: on });
    soundPrefs.write(this._soundMember, on);
    if (this._storyNarration) this._storyNarration.setOn(on);
    if (on) { this._startThemeBgm(); return; }
    this._stopStationBgm(); this._stopThemeBgm();
    if (this.data.audioPlaying && this._audio) { try { this._audio.pause(); } catch (e) {} }
  },
  /** 共用播放器 _audio 的音量:章节配乐片段在旁白念时压低,其余(站点语音讲解等人声)照常。 */
  _clipVolume(key) {
    return key === 'chapter' && this._voiceDucking ? CLIP_VOLUME.ducked : CLIP_VOLUME.normal;
  },
  /** 章节配音控制器(整页一个,一个专用播放器)。念的时候所有音乐压低音量(不暂停),念完抬回;
   *  同时在说话的另一路人声(站点语音讲解 / 角色台词)让位,两路人声不叠。 */
  _narration() {
    this._syncSoundPrefs();
    if (this._storyNarration) return this._storyNarration;
    this._storyNarration = storyNarration.createStoryNarration({
      on: this.data.themeBgmOn !== false, meta: () => storyNarration.narrMeta(this.data),   // 2026-12-14 悬浮窗 / 锁屏:章名、主题名、封面
      onChange: (k) => { if (!this._playDisposed && k !== this.data.narrKey) this.setData({ narrKey: k }); }, onPlay: (k) => { if (this._narrFollow) this._narrFollow(k); }, onDry: (k) => { if (this._narrOn) this._narrOn(k); }, onHeld: (h) => { if (!this._playDisposed) this.setData({ 'walkPill.held': h }); },   // AUDIT-PLAY 3.9:正在念的段画下划线
      duck: (on) => {
        this._voiceDucking = on;
        this._duckBgm('storyVoice', on);
        const k = this.data.audioNodeId;
        if (this._audio && k === 'chapter') { try { this._audio.volume = this._clipVolume(k); } catch (e) {} }
        if (on) {
          if (this._castStopVoice) this._castStopVoice();
          if (this._audio && k != null && k !== 'chapter' && this.data.audioPlaying) { try { this._audio.pause(); } catch (e) {} }
        }
      },
    });
    return this._storyNarration;
  },
  startStoryIntro() {
    if (!this.data.storyIntro.show || this.data.storyIntro.out || (this.data.order && this.data.order !== 'brief')) return; if (this._rmAskCommit) this._rmAskCommit();   // r17-L20 P1-4
    if (this.data.introSteps) flowWalk.markIntroStepsSeen();   // c1-IMPROVE-2:三步说明每台手机只看一次
    storyResume.patch(this._runSessionScope(), { intro: true });   // AUDIT-PLAY 3.8:配乐不在点「开始」时起,在开章 1.2 秒后(openChapterFull)
    // N3(2026-11-21):故事开场不问定位;到点「我已到达」/ 首站开局闸时才问(_locateThen),原 P-26 进场即问已撤
    // 玩家先看封面与故事,定位弹窗不再压在开场上
    const next = () => { if (this.data.order) this._orderDone('brief'); else this.openChapterFull(); };   // 往下的先后见 utils/play-order.js;圣诞颂歌没有 order
    this._briefOut(() => { if (!this._castGate(next)) next(); });   // 出发页先淡干净,再出人物表、路线
  },
  /** 初始状态页:这一局只看一次;没有可列的数值就不出 */
  _showStartState(rows) {
    if (!rows || !rows.length || this.data.startState.show) return;
    const scope = this._runSessionScope();
    if (this.data.isPreview ? this._startStateShown : storyResume.read(scope).stats) return;
    this._startStateShown = true;
    storyResume.patch(scope, { stats: true });
    this.setData({ startState: { show: true, out: false, rows } }, () => this._syncStatusBar());
  },
  closeStartState() {
    if (!this.data.startState.show || this.data.startState.out) return;
    const hide = () => this.setData({ 'startState.show': false }, () => this._syncStatusBar());
    if (this.data.reducedMotion) { hide(); return; }
    this.setData({ 'startState.out': true });
    this._fxTimers = (this._fxTimers || []).concat(setTimeout(hide, RM.READ_RISE_MS));   // 原 400
  },
  /** 相册(块类型仍是 dream,面上叫「相册」):点故事流里那条照片带,打开白底全屏 */
  openAlbum(e) {
    const { prior, i } = e.currentTarget.dataset;
    const items = prior == null || prior === '' ? this.data.chapterParas : this.data.chapterPrior?.[prior]?.items;
    const para = items?.[Number(i)];
    if (!para || para.kind !== 'dream' || !(para.images || []).length) return;
    const cur = this.data.carol ? 0 : (Number(e.mark?.shot) || 0) % para.images.length;
    this.setData({ album: { show: true, cur, title: para.title || '相册', images: para.images } });
    this._albumStatusBar(true);
  },
  closeAlbum() {
    if (!this.data.album || !this.data.album.show) return;
    this.setData({ 'album.show': false });
    this._albumStatusBar(false);
  },
  /** 白底全屏时状态栏字换黑,回故事流换回白(页面自绘导航,只动前景色) */
  _albumStatusBar(light) {
    /* 相册底跟外观(深色外观不是白屏);开 / 关都按最上面那层面重算,回故事流时自然恢复 */
    this._syncStatusBar();
  },
  closeChapterFull() {
    this._endStoryMoments();
    // 收起就停章节音频:它属于这一屏,留在后台继续念会跟节点语音导览抢同一个播放器。
    // 整章旁白('chapter')和故事流音频块('ch<i>')都属于这一屏,收起时一并停。
    this.closeAlbum();
    const k = String(this.data.audioNodeId || '');
    if (k === 'chapter' || k.indexOf('ch') === 0) this.stopAudio();
    if (this._storyNarration && !(this._carolCinema && this._carolCinema.closing)) this._storyNarration.stop();
    this._stopStoryDust();
    if (this._settleTimer) clearTimeout(this._settleTimer);
    if (this._chMeasureTimer) clearTimeout(this._chMeasureTimer);
    audioSession.keepAwake('chapterFull', false);
    const cursor = this._chapterReadCursor;
    if (cursor) this.finishChapterVideo(null, false);
    const liveCard = cursor && (this.data.chapterCards || []).find(c => String(c.id) === String(cursor.liveId));
    this._chapterReadCursor = cursor && !liveCard ? cursor : null;
    if (liveCard) this.setData({ chapterFull: false, 'chapterGate.show': false, chapter: this._chapterFromCard(liveCard) });
    else this.setData({ chapterFull: false, 'chapterGate.show': false });
  },

  continueChapterStory() {
    if (this._chapterReadCursor) { this.closeChapterFull(); return Promise.resolve(); }
    const opening = this._routeState && this._routeState.opening;
    // P-29:本章收尾读完了,这才换到下一章(章节卡随 openChapterFull 出现)
    if (this._chapterTrailNext && !this.data.isPreview) {
      if (this._chapterBlocked()) return Promise.resolve();
      chapterDissolve.run(this, () => {   // 章末溶解后再换章;溶解中再点一下仍落在这里,run 挡掉
        const next = this._chapterTrailNext;
        if (!next) return;
        this._chapterTrailNext = null;
        this._chapterTrailRead = Object.assign({}, this._chapterTrailRead, { [String((this.data.chapter || {}).id)]: true });
        storyResume.patch(this._runSessionScope(), { trails: Object.assign({}, storyResume.read(this._runSessionScope()).trails, this._chapterTrailRead) });
        const gap = chapterTrail.gapBefore(this.data.chapterCards, next.id, Object.assign({}, storyResume.read(this._runSessionScope()).trails, this._chapterTrailRead), this.data.nodes);
        const to = gap ? this._chapterFromCard(gap) : next; if (gap) this._chapterTrailNext = next;   // 业主 12-14:中间没有站的章先读
        this._lastActiveChapterId = to.id;
        this._withLookTransition(() => this.setData({ chapter: to }, () => this.openChapterFull()));
      });
      return Promise.resolve();
    }
    // 结局章读完:收起故事流,出结局卡(真实游玩与试玩同一条)
    if (this._afterEndingChapter) {
      const after = this._afterEndingChapter;
      this._afterEndingChapter = null;
      if (this._carolCinema) this._carolCinema.closing = true;
      this.closeChapterFull();
      after();
      return Promise.resolve();
    }
    // 试玩:本章读完 → 下一章 / 看结局 / 回编辑(顶条的「跳过 / 下一章」已删,这里是唯一入口)
    if (this.data.isPreview) { this.advancePreview(); return Promise.resolve(); }
    if (this.data.isMock || !opening || opening.complete || !this.data.chapter.opening) {
      const next = this.data.nextNode;
      const node = next && (this.data.nodes || []).find(n => String(n.nodeId) === String(next.nodeId));
      if (!this._isPlayAccountCurrent()) return Promise.resolve();
      // L01-097:连点不重复发章节结束;上一次回包前直接忽略
      if (this._chapterContinuing) return Promise.resolve();
      const context = { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
        routeSessionId: String((this._routeState || {}).sessionId || ''), chapter: this.data.chapter };
      this._chapterContinueIntent = context;
      this._chapterContinuing = true;
      const done = () => { this._chapterContinuing = false; };
      return Promise.resolve(this._endThemeChapter()).then(ok => {
        done(); if ((!ok || !node) && this._chapterContinueIntent === context && this._isPlayAccountCurrent() && this.data.chapter === context.chapter) require('./utils/story-next-blocked.js').storyNextBlocked(this, ok);   // review-1221 P0-2:章末点了走不下去别静默
        if (!ok || !node || this._chapterContinueIntent !== context || !this._isPlayAccountCurrent()
            || context.owner !== this._playOwner || context.sessionKey !== this._sessionKey()
            || context.routeSessionId !== String((this._routeState || {}).sessionId || '')
            || this.data.chapter !== context.chapter) return;
        const currentNext = this.data.nextNode;
        const currentNode = (this.data.nodes || []).find(n => String(n.nodeId) === String(node.nodeId));
        if (!currentNext || String(currentNext.nodeId) !== String(node.nodeId) || currentNode !== node || currentNode.done) return;
        this._chapterContinueIntent = null;
        this.openSheet(node);
      }, (error) => { done(); throw error; });
    }
    if (!opening.ready) {
      const nodeId = this._routeState.currentNodeId;
      this.setData({ chapterGameAnchor: 'chapter-game-' + nodeId });
      cyToast('请先完成开局玩法');
      return Promise.resolve();
    }
    if (!this._isPlayAccountCurrent() || this._openingSubmitting) return Promise.resolve();
    const context = this._beginRouteWriteContext('_openingWrite');
    const chapter = this.data.chapter;
    const current = () => this._isRouteWriteContextCurrent(context)
      && String((this.data.chapter || {}).id) === String((chapter || {}).id) && (this._routeState || {}).opening
      && String(this._routeState.opening.chapterId) === String(opening.chapterId);
    const payload = Object.assign({}, this._sessionParams(), { topicId: this.data.topicId, chapterId: opening.chapterId });
    this._openingSubmitting = true;
    return this._withThoughtSync(() => req('/api/play/journey/opening/complete', 'POST', Object.assign({}, payload, {
      expectedVersion: this._routeState.version,
    }), { 'content-type': 'application/json' }), current).then(res => {
      if (!current() || res && res.obsolete) return;
      if (Number(res.code) !== 200) {
        cyToast(res.msg || '保存失败，请重试');
        if (isRouteConflict(res)) this.loadData(false);
        return;
      }
      this.closeChapterFull();
      this.loadData(false);
    }).catch(() => { if (current()) cyToast('保存失败，请重试'); }).finally(() => {
      if (this._openingWriteIntent !== context) return;   // 旧回包不得放掉替换上来的那一次(longrun-own-c01-36)
      this._finishRouteWriteContext(context);
      this._openingSubmitting = false;
    });
  },

  /** 章节背景旁白。2026-09-04 起音频是章节属性(chapter.audioUrl)、一章一段,
   *  不再是故事流里某个位置上的可点块 —— 打开本章就播,玩家不用点。
   *  与节点语音导览共用同一个 InnerAudioContext —— 两段同时出声是灾难,
   *  共用播放器天然保证「后播的把前面那段顶掉」。
   *  audioNodeId 在这里存字符串 'ch',节点侧存的是数字 nodeId,=== 比较不会撞。 */
  /** 故事流右上角的声音钮:整章旁白开/关。只有作者配了 audioUrl 时 wxml 才渲染它。 */
  toggleStoryAudio() {
    if (this.data.audioNodeId === 'chapter' && this.data.audioPlaying) { if (this._audio) this._audio.pause(); return; }
    this.playChapterAudio();
  },

  playChapterAudio(auto) {
    const url = secureOwnMedia(this.data.chapter && this.data.chapter.audioUrl);   // z23:未签名引用当没配
    if (!url || this.data.carol) return;
    if (auto && this.data.themeBgmOn === false) return;   // 章节配乐片段归「背景音乐」:关了不自动播;右上角声音钮仍可点着听
    // 自动播每章只一次:故事流每次重铺(开任务、拍照回来、回前台重读)都会走到这里,
    // 放完了再从头放一遍就是「点一下就重来」。重听走右上角的声音钮(toggleStoryAudio,不带 auto)。
    const autoKey = String((this.data.chapter || {}).id || '') + '|' + String(url).split('?')[0];
    if (auto) {
      this._autoChapterAudio = this._autoChapterAudio || new Set();
      if (this._autoChapterAudio.has(autoKey)) return;
      this._autoChapterAudio.add(autoKey);
    }
    // 已经在放这一章的旁白就不要重来 —— 滚动/重测都会再进这里,重播会把它剁成开头一秒。
    // 只认同一段:上一章的旁白还没讲完就翻到下一章时,下一章照常接上,不被挡掉。
    const file = String(url).split('?')[0];
    if (this.data.audioNodeId === 'chapter' && this.data.audioPlaying && this._chapterAudioFile === file) return;
    this.initAudio();
    const audio = this._audio;
    audio.stop();
    audio.src = secureOwnMedia(url);
    audio.volume = this._clipVolume('chapter');
    this._chapterAudioFile = file;
    this.setData({ audioNodeId: 'chapter', audioLoading: true, audioError: '' });
    audio.play();
  },

  /** 故事流里带位置的音频块(2026-09-06 恢复,与上面的整章旁白并存)。
   *  三者共用同一个 InnerAudioContext —— 章节旁白 / 音频块 / 节点语音导览同时出声是灾难,
   *  共用播放器天然保证「后播的把前面那段顶掉」。
   *  key 分三套且互不相等:整章旁白 = 'chapter',块 = 'ch<i>',节点侧 = 数字 nodeId。 */
  toggleChapterAudio(e) {
    const i = Number(e.currentTarget.dataset.i);
    const item = (this.data.chapterParas || [])[i];
    if (!item || item.kind !== 'audio' || !item.url) return;
    this.initAudio();
    const audio = this._audio;
    const key = 'ch' + i;
    const same = this.data.audioNodeId === key;
    if (same && this.data.audioPlaying) { audio.pause(); return; }
    if (same && !this.data.audioError) { audio.play(); return; }
    audio.stop();
    audio.src = secureOwnMedia(item.url);
    audio.play();
    this.setData({ audioNodeId: key });
  },
  /** 正文布局落定后量真实段落;滚动仍共用故事流的去抖与显形路径。 */
  measureChapter() {
    if (this._chMeasureTimer) clearTimeout(this._chMeasureTimer);
    this._chMeasureTimer = setTimeout(() => {
      if (!this.data.chapterFull || this.data.chapterGate.show) return;
      // 这是延时回调:页面有可能已经走掉。那时 selector query 拿不到,量不了也画不了 ——
      // 城市定向改成打开即故事流后,这条路径每次进页面都会走到,不守住就会在卸载后抛。
      if (typeof wx.createSelectorQuery !== 'function') return;
      this._skyWatch();   // Skyline:在屏行重新登记(story-sky.js;WebView 不做)
      this._settleStory();
      this._skyBind();   // Skyline:背景层跟字 / 倾斜的 worklet(story-sky.js;WebView 不做)
      this._startStoryDust();   // 内部先停旧粒子(不动状态栏)
    }, 120);
  },
  /** 纸本卷边(原型 paper.js paperSheet)。只在已有的章节滚动回调里记 scrollTop,不另挂监听。上拉卷下沿,下拉卷上沿。 */
  _paperNote(e) {
    if (this._playDisposed || !this.data.chapterFull || this.data.reducedMotion) return;
    if (String(this.data.lookClass || '').indexOf('look--paper') < 0) return;
    const detail = (e && e.detail) || {};
    this._paperTop = detail.scrollTop || 0;
    if (this._paperRun) return;
    this._paperRun = true;
    if (this._paperLast == null) this._paperLast = this._paperTop;
    this._paperLt = Date.now() - 16;
    this._paperTick();
  },
  _paperTick() {
    if (this._paperTimer) { clearTimeout(this._paperTimer); this._paperTimer = null; }
    if (this._playDisposed || !this._paperRun || !this.data.chapterFull || this.data.reducedMotion
      || String(this.data.lookClass || '').indexOf('look--paper') < 0) {
      this._paperHalt();
      return;
    }
    const now = Date.now();
    const st = this._paperTop || 0;
    const dt = Math.min(64, Math.max(8, now - (this._paperLt || now)));
    const inst = (st - (this._paperLast || 0)) / dt;
    this._paperLast = st;
    this._paperLt = now;
    let v = this._paperV || 0;
    v += (inst - v) * 0.3;
    this._paperV = v;
    const amt = Math.min(1, Math.abs(v) / 2.4);
    const tb = v > 0.02 ? amt : 0;
    const tt = v < -0.02 ? amt : 0;
    let lb = this._paperLb || 0;
    let ltp = this._paperLtp || 0;
    lb += (tb - lb) * (tb > lb ? 0.35 : 0.09);
    ltp += (tt - ltp) * (tt > ltp ? 0.35 : 0.09);
    this._paperLb = lb;
    this._paperLtp = ltp;
    const lf = Math.max(lb, ltp);
    if (Math.abs(inst) < 0.001 && lf < 0.004) { this._paperHalt(); return; }
    const paperCurlB = lb.toFixed(3);
    const paperCurlT = ltp.toFixed(3);
    const paperLift = (lf * 0.9).toFixed(3);
    const paperCurlBs = (0.35 + 0.65 * lb).toFixed(3);
    const paperCurlTs = (0.35 + 0.65 * ltp).toFixed(3);
    if (this._skyPaper && this._skyPaper(lb, ltp, lf * 0.9)) { /* Skyline:写共享变量,不 setData */ } else if (now - (this._paperSet || 0) >= 100) if (paperCurlB !== this.data.paperCurlB || paperCurlT !== this.data.paperCurlT || paperLift !== this.data.paperLift
      || paperCurlBs !== this.data.paperCurlBs || paperCurlTs !== this.data.paperCurlTs) {
      this._paperSet = now; this.setData({ paperCurlB: paperCurlB, paperCurlBs: paperCurlBs, paperCurlT: paperCurlT, paperCurlTs: paperCurlTs, paperLift: paperLift });
    }
    this._paperTimer = setTimeout(() => { this._paperTimer = null; this._paperTick(); }, 16);
  },
  _paperHalt() {
    this._paperRun = false; if (this._skyPaper) this._skyPaper(0, 0, 0);
    this._paperV = 0;
    this._paperLb = 0;
    this._paperLtp = 0;
    if (this._paperTimer) { clearTimeout(this._paperTimer); this._paperTimer = null; }
    if (!this._playDisposed && (this.data.paperLift !== '0.000' || this.data.paperCurlB !== '0.000' || this.data.paperCurlT !== '0.000')) {
      this.setData({ paperCurlB: '0.000', paperCurlT: '0.000', paperLift: '0.000' });
    }
  },
  onChapterScroll(e) { this.onStoryScroll(e); if (this._flowScroll) this._flowScroll(e); },
  showChapterGate() {
    if (this._chapterReadCursor || this._chapterBlocked()) return;
    const chapter = this.data.chapter || {};
    if (!chapter.id || chapter.ending || (this.data.chapterGate.show && this.data.chapterGate.endOnly)) return;
    if (this._chapterEndFirst(() => {
      this.showChapterGate();
      if (!this.data.chapterGate.show && !this.data.carol && this._chEnterPending) {
        this._chEnterPending = false;
        this._runChapterEntrance();
      }
    })) return;   // z27 西安:完成屏还在屏上时再铺一次(同页重读)不拿下一章的门盖掉它   // 结局章不弹开场门:它不是路线的第 N 章;routes16 五轮:「第 N 章完成」先单独放,点了再放门
    const gateScope = JSON.stringify(this._runSessionScope());
    if (this._chapterGateScope !== gateScope) {
      this._chapterGateScope = gateScope; this._seenChapterGates = new Set(); this._booted = false;
    }
    const key = String(this.data.topicId) + ':' + String(chapter.id);
    if (this._seenChapterGates && this._seenChapterGates.has(key)) return;
    this._seenChapterGates = this._seenChapterGates || new Set();
    // 存档:看过的开场门记在本地,中途退出重进不再重播
    const savedGates = storyResume.read(this._runSessionScope()).gates || [];
    if (this._carolLead && (this._leadOff(chapter.id) || savedGates.length || this.data.isPreview || this.data.isMock)) this._carolLead = false;
    if (savedGates.indexOf(String(chapter.id)) >= 0 || (!this.data.storyGate && storyContinuous.chapterStarted(this.data.nodes, chapter.id))) { this._seenChapterGates.add(key); return; }   // STORY-FLOW 1211:本章已有完成的站 = 服务端证明门已过
    // 这一局的第一道门先「开机」(原型 flashl + warm):只在真正开局时放一次
    const boot = !this.data.reducedMotion && !this._seenChapterGates.size && !savedGates.length && !this._booted;
    if (boot && !this.data.carol && !(this.data.dice.on && this.data.order === 'gate')) this._playBoot();
    const cards = storyPrint.cards(this.data).filter(card => !card.opening);
    const index = cards.findIndex(card => String(card.id) === String(chapter.id));
    this._pendingChapterGateKey = key;
    const flip = chapterFlip.buildGateFlip({ cards, chapterId: chapter.id, nodes: this.data.nodes, topicCover: this.data.topicCover, topicName: this.data.topicName, desc: introLine(chapter.description), elapsed: this._gateElapsed() }); if (chapter.opening) Object.assign(flip, { endInfo: null, info: { kicker: chapter.name === '序章' ? '' : '序章', title: storyPrint.title(chapter.name, this.data), desc: introLine(chapter.description), stats: [] } }); if (this._castOn() && !chapter.opening && index >= 0) flip.info = Object.assign({}, flip.info, { book: '第' + (index + 1) + '章' }); flip.endInfo = null;   // E2 书页式章首;routes16 五轮:上一章完成屏由 _chapterEndFirst 单独先放,门里不再带
    if (storyPrint.enabled(this.data)) flip.info.desc = storyPrint.text(flip.info.desc);
    const held = !chapter.opening && this._leadHolds(chapter.id);   // P-08:先停在「等待放行」屏,放行后才放翻转门
    this.setData({ chapterGate: Object.assign({ show: true, held, first: this.data.dice.on && this.data.order === 'gate' && index <= 0, number: chapter.opening ? 0 : (index < 0 ? 1 : index + 1), // 眉标已写「序章 / 第 N 章 / 共 M 章」,副标题再放序数标签就是同一句印两遍(2026-09-22 走查)。
      total: Math.max(cards.length, 1), title: storyPrint.title(chapter.name, this.data), subtitle: '', look: this._gateLook() }, flip) }, () => this._gateStatusBar()); this._chapterShown(false);   // r17-L04 开场门计时 / l-icons:圆点章节号 / 章节印的颜色跟外观
    // 2026-11-11 D-46 业主「点了才能进」:取代 2026-09-24「停一下自己进正文」,章节门只在玩家点按时前进,不再计时兜底
  },
  /** 开局「开机」:黑场里一条白线横向展开再收细,暖光亮起后整层淡出,露出第一道开场门。 */
  _playBoot() {
    this._booted = true;
    this._fxTimers = this._fxTimers || [];
    this.setData({ bootStage: 'on' });
    [['line', 30], ['open', 30 + RM.READ_RISE_MS], ['fade', 30 + 2 * RM.READ_RISE_MS], ['', 30 + 2 * RM.READ_RISE_MS + RM.READ_TRANSITION_MS]].forEach(([stage, at]) => {   // 2026-11-21 阅读面提速:原 60/520/1100/2000
      this._fxTimers.push(setTimeout(() => this.setData({ bootStage: stage }, () => this._syncStatusBar()), at));
    });
  },
  /** 结局卡入场:先挂上(透明),下一拍再加 in,让各段依次浮上来;减弱动态直接落定。 */
  _showEnding(ending) {
    const reduced = !!this.data.reducedMotion;
    this.setData({ previewEnding: Object.assign(ending, ending.real ? this._endingReward() : {}, { in: reduced, off: '' }) }, () => { /* l-play:真结局带上这一局真夺到的勋章 */
      this._syncStatusBar(); if (!reduced) this._fxTimers = (this._fxTimers || []).concat(setTimeout(() => this.setData({ 'previewEnding.in': true }), 30));
    });
  },
  /** P-08:本章在带领场里是否还被队长挡着(仅城市定向;自由探索不按章放行)。 */
  _leadHolds(chapterId) {
    if (Number(this.data.mode) !== 1 || this.data.isPreview || this.data.isMock) return false;
    return leadHoldsChapter(this.data.lead, chapterId, this.data.chapterCards);
  },
  /** P-08:队长放行了这一章 → 收起「等待放行」屏,换上正常的章节翻转门;玩家点按后进正文(D-46)。 */
  _releaseChapterGate() {
    // P-08 第五轮 D:玩家「返回地图」在看地图时放行 → 收起地图,翻转门照常在故事流上播完进正文
    if (this.data.chapterGate.away || this._chapterHoldAway) this.setData({ storyMap: false, 'chapterGate.away': false });
    this._chapterHoldAway = '';
    this.setData({ 'chapterGate.held': false }, () => this._syncStatusBar());
  },
  /** P-08:带领轮询每读到一次进度就对一次 —— 门前(或「返回地图」去了地图上)正在等的那一章放行了就接着进。 */
  _syncChapterHold() {
    const chapterId = (this.data.chapter || {}).id;
    if (this.data.chapterGate.show && this.data.chapterGate.held && !this._leadHolds(chapterId)) { this._releaseChapterGate(); return; }
    // P-08 第五轮 D:「返回地图」时没有带坐标的地点、故事流已收起 → 放行了就重开这一章,开场门照常走翻转门
    if (this._chapterHoldAway && !this.data.chapterFull && this._chapterHoldAway === String(this.data.topicId) + ':' + String(chapterId)
      && !this._leadHolds(chapterId)) { this._chapterHoldAway = ''; this.openChapterFull(); }
  },
  /** 收尾屏撤下。下一章已经在底下铺好的（onGateBare），只接着放入场和声音 */
  _endGateOff() {
    if (this._endGateOffBusy) return;
    this._endGateOffBusy = true;
    const laid = this._endLaid; this._endLaid = false;
    this.setData({ chapterGate: { show: false } }, () => {
      this._endGateOffBusy = false;
      if (!laid) { if (this._chapterEndThen) this._chapterEndThen(); if (!this.data.chapterGate.show) this._orderDone('gate'); return; }
      this._syncStatusBar();
      if (!this.playChapterVideo(true)) this.playChapterAudio(true);
      this._lead = !!this._chEnterPending; this._chEnterPending = false;
      if (this._lead) this._runChapterEntrance(); else this._orderDone('gate');
    });
  },
  continueChapterGate() {
    this._chapterTap();   // r17-L04:每次点「继续」都留痕(被挡住的写 blocked 原因码,3 秒内被挡 3 次再记 tap_dead);只记录,不改行为
    if (this._chapterReadCursor) return; if (this.data.chapterGate.endOnly) return this._endGateOff();   // routes16 五轮:只放了「第 N 章完成」那一屏
    // P-08:等待放行屏上不会有 continue;这里只是兜底,仍被挡着就留在等待屏上
    if (this.data.chapterGate.held) {
      if (this._leadHolds((this.data.chapter || {}).id)) return;
      this.setData({ 'chapterGate.held': false });
    }
    if (this._pendingChapterGateKey) {
      this._seenChapterGates.add(this._pendingChapterGateKey);
      const scope = this._runSessionScope();
      const gates = storyResume.read(scope).gates || [];
      const chapterId = String((this.data.chapter || {}).id || '');
      if (chapterId && gates.indexOf(chapterId) < 0) storyResume.patch(scope, { gates: gates.concat(chapterId).slice(-40) });
    }
    this._pendingChapterGateKey = '';
    const land = this._orderLand(); this._withLookTransition(() => this.setData({ 'chapterGate.show': false }, () => {
      this._chapterEnter(); this._storyStatusBar(true); this.measureChapter(); /* 门一收就是故事流:浅底主题状态栏不闪回白字 */
      if (!this.playChapterVideo()) this.playChapterAudio(true);
      if (this._chEnterPending) { this._chEnterPending = false; this._runChapterEntrance(); } else this._orderDone('gate');
      this._tiltStart();   // AUDIT-PLAY 2.3:章节门收起(它会关传感器)后回到阅读面再开
      this._maybeOpenCarolTrees();
      if (this._walkPillPending) this._walkPillArm(true);   // AUDIT-PLAY 3.1:章节门收起才开始数 3.2 秒
    })); if (land) this._lookQuiet = false;
  },
  /** 滑动核销确认:真正的核销是商家扫玩家的码,这里只是玩家侧把码亮出来并标记本次已出示。
   *  ⚠️ 不在客户端写「已核销」到后端 —— 那是商家侧的动作,客户端说了不算。 */
  /** 顶部条第二行:直线距离 + 按步行 5km/h 的预计用时与到达时刻。
   *  这三个都是估算,文案里已经写了「预计」;真逐向导航要接 SDK,不在这一版。 */
  _syncNavMeta() {
    const m = Number(this.data.nav.remainM) || 0;
    if (!this.data.nav.active) return;
    const minutes = Math.max(1, Math.round(m / (5000 / 60)));
    // L01-098:到达时刻按北京时间算,与营业时段同一口径(设备不在东八区时不再错开)
    const eta = chinaParts(Date.now() + minutes * 60000) || { hours: 0, minutes: 0 };
    const pad = (v) => String(v).padStart(2, '0');
    const navMeta = {
      km: (m / 1000).toFixed(1),
      dur: minutes >= 60 ? Math.floor(minutes / 60) + '小时' + (minutes % 60) + '分' : minutes + '分钟',
      eta: pad(eta.hours) + ':' + pad(eta.minutes),
    };
    const cur = this.data.navMeta || {};
    if (cur.km === navMeta.km && cur.dur === navMeta.dur && cur.eta === navMeta.eta) return;
    this.setData({ navMeta });
  },

  // 空态动作
  goSignup() { this.goBackDetail(); },                                           // 回场次详情去报名
  // C-26:自玩没有(或过期)通行证 → 出路是去主题详情获取通行证(自玩没有「报名」这个动作)。
  // 之前这里会落到 signup 空态文案「你还没有报名这个场次」+「去报名」,把用户指向票务报名。
  goGetPass() {
    const topicId = this.data.topicId;
    if (topicId) { wx.navigateTo({ url: '/pages/topic/index/index?id=' + topicId }); return; }
    this.goBackDetail();
  },
  doRelogin() {
    var that = this;
    app.reLogin(function (ok) {
      if (ok) { that.reloadPlay(); }
      else { cyToast('登录失败，请重新进入'); }
    });
  },
  reloadPlay() {
    this._adoptFirstLogin();   // L01-014:错误态「重新登录」后访客首次绑定,重读不被当成换号挡掉
    this.setData({ loading: true, emptyTip: '', emptyKind: '' }, () => this.loadData(true));
  },

  // 错误态次级退出路径(DS Error §):返回活动详情。play 由详情/票夹压入,优先 navigateBack;无栈则回票夹。
  goBackDetail() {
    if (this._unmaskExit() || !this.data.nodeFailure && this._enterAway()) return;
    // 故事页挂着返回守卫(page-container)时 navigateBack 会被它吃掉:先撤守卫再走(无守卫时同步执行)
    const topicId = this.data.topicId;
    releaseNativeBackGuards(() => {
      if (getCurrentPages().length > 1) wx.navigateBack();
      else wx.reLaunch({ url: ticketWalletUrl(topicId) });
    });
    playBoot.leaveAgain(this);
  },

  // ---------- 数据 ----------
  loadData(first) {
    if (typeof this._clearDiceReview === 'function') this._clearDiceReview();
    diceLead.revoke(this);
    if (!this._isPlayAccountCurrent() || this._themeHidden) return;
    const loadEpoch = this._playLoadEpoch = (this._playLoadEpoch || 0) + 1;
    this._historyReadAttempted = true;
    const requestSession = (this._routeState || {}).sessionId || '';
    const requestOwner = this._boundPlayOwner(), requestTopic = this.data.topicId;
    const online = () => !this._netTypeOff && !this.data.netOff;
    const requestGeneration = online() ? this._capturePlayLoginContext().generation : null;
    let generation = requestGeneration;
    const sessionKey = this._sessionKey();
    const isCurrent = () => this._isPlayAccountCurrent() && loadEpoch === this._playLoadEpoch
      && sessionKey === this._sessionKey();
    const that = this;
    if (this.data.isPreview || this.data.isMock) { this.setData({ loading: false }); return; }
    this._loadCommitted = false;   // 每轮加载重新武装:上一轮的成功不能替这一轮的失败背书
    // 缺场次参数 ≠ 加载失败:reloadPlay 会再次命中这一行 return,给「重新加载」等于给一个
    // 物理上永远回到同一状态的假按钮。单独落 missing,只留真的走得通的出口(回活动详情)。
    if (!this.data.activityId && !this.data.topicId) { this.setData({ loading: false, emptyTip: '链接已失效', emptyKind: 'missing' }); return; }
    this._playLoadStarted = loadEpoch;
    const settled = () => { if (loadEpoch === this._playLoadStarted) this._playLoadSettled = loadEpoch; };
    const onNodes = (res) => {
      settled();
      if (!isCurrent()) return;
      if (that._restartRun) {
        const saved = that._restartRun;
        that._restartRun = null;
        if (!require('./utils/play-restart.js').matches(saved, res)) { wx.reLaunch({ url: '/pages/index/index' }); return; }
        that._restartTicket = saved;
        that._restartNode = saved.nodeId;
      }
      if (nodesFailure.receive(that, res)) return; if (!res.offlineCopy && !res.netFail && that._routeOfflineCopy) { that._routeOfflineCopy = false; if (that.data.routeCopy) that.setData({ routeCopy: false, routeCopyAt: '' }); }   // r17-L21 自检 8:服务端回了话,不再是副本
      if (res.code == 402 || res.code == '402') {
        diceEntry.source(that, null, false);
        // C-26:未购/过期自玩通行证 → needPass 空态 + 「获取通行证」按钮(goGetPass 跳主题详情)。
        // 不再落 registered=false 的「你还没有报名这个场次」——自玩没有报名这个动作,那句指引是错的。
        const needPass = () => that.setData({ loading: false, emptyTip: app.getRequestErrorMessage(res, '请先购买自玩通行证后再开始'), emptyKind: 'needPass' });
        // FE-STORY 7.4:自由探索票过期后,过期前到访过的章节仍可读 —— 先读只读历史,不是自由探索 / 读不到再落 needPass
        that._loadFeExpiredHistory(isCurrent).then((shown) => { if (!shown && isCurrent()) { nodesFailure.forgetFree(that); needPass(); } });
        return;
      }
      if (res.code != 200 && res.code != '200') {
        if (res.netFail && that._applyFeOfflineCache()) return; if (that._keepShownOnNetFail(res)) return;   // 自由探索:断网时读已解锁章节的本地缓存;r17-L33 路线局重读断网:屏上已有内容就保留
        if (res.netFail && that._applyRouteOfflineCache(onNodes)) return;   // r17-L21(c5 P1-6):城市定向断网读本局只读副本(首屏还没内容时)
        var isAuth = (res.msg && (res.msg.indexOf('登录') >= 0 || res.msg.indexOf('认证') >= 0));
        that.setData({ loading: false, emptyTip: isAuth ? '登录已过期，请重新登录' : (res.msg || '加载失败，请重试'), emptyKind: isAuth ? 'auth' : 'error' });
        return;
      }
      const d = res.data;
      if (!isRecord(d) || !isRecordList(d.nodes)) {
        that.setData({ loading: false, emptyTip: '加载失败，请重试', emptyKind: 'error' });
        return;
      }
      // 领队(leadSpectator)是运营身份,本来就不报名本场,不该被未报名空态挡住;
      // 它只解锁渲染,玩家权益仍由 registered 管。判据见 play-lead-spectator-gate.test.js。
      if (d.registered === false && !d.leadSpectator) {
        that.setData({ loading: false, emptyTip: '你还没有报名这个场次', emptyKind: 'signup' });
        return;
      }
      that._playable = d.playable !== false;
      const raw = d.nodes;
      if (!raw.length && !(d.routeState && d.routeState.opening)) {
        that.setData({ loading: false, emptyTip: '路线配置中', emptyKind: 'empty' });
        return;
      }
      const mode = Number(d.mode) || that.data.mode || 1, skipPack = d.productType !== undefined && d.productType !== 2;
      /* 故事变量的两个来源之一(另一个是 advanced 会话视图):/api/play/nodes 回包 data.vars。
         章节文本与节点 story 大多数时候在这个点的会话之前就被读到 —— 只从会话视图取的话
         {name} 会一直原样留着,所以这条必须在首屏成功分支里落。 */
      const routeInput = d.routeState || { routeMode: d.routeMode };
      const acceptProjection = that._acceptRouteStateProjection(routeInput);
      const routeState = acceptProjection ? normalizeRouteState(routeInput) : that._routeState;
      if (!first && d.playable !== false && !res.offlineCopy && reading.hold(that, routeState, () => isCurrent() ? onNodes(res) : that.loadData(false))) return;
      const pin = that._historyConfigPin, config = routeInput.configVersion;
      const key = playHistory.key(playHistory.scope(requestOwner, that.data.activityId, d.topicId, routeState.sessionId));
      const run = (that._runPanels || {}).run;
      const trusted = !!(d.diceRun && d.diceRun.enabled === true && !xmasPlay.isCarol(d.topicId)
        && !that.data.isPreview && !that.data.isMock && !that._themeHidden && !d.leadSpectator && d.playable !== false
        && !res.offlineCopy && !res.obsolete && !res.netFail && !res.httpFail && !('savedAt' in d) && !d.readOnly && !d.offlineCopy
        && key && typeof config === 'string' && precisePlayId(config) && (!pin || pin.key === key && pin.version === config)
        && loadEpoch !== that._revokedReviewLoad && (!requestTopic || String(requestTopic) === String(d.topicId))
        && (d.activityId == null || String(d.activityId) === String(that.data.activityId || 0))
        && online() && generation != null && generation === requestGeneration && generation === that._capturePlayLoginContext().generation
        && requestOwner && requestOwner === that._boundPlayOwner() && isCurrent()
        && precisePlayId(d.topicId) && (!that.data.topicId || String(that.data.topicId) === String(d.topicId))
        && acceptProjection && that._routeStateVersionKnown(routeInput) && Number.isSafeInteger(routeState.version) && routeState.version >= 0
        && diceLead.cardReviewState(routeInput.status)
        && new Set(raw.map(row => precisePlayId(row.nodeId))).size === raw.length
        && routeState.sessionId && (d.runKey == null || precisePlayId(d.runKey) === routeState.sessionId)
        && (!run || !run.sessionId || precisePlayId(run.sessionId) === routeState.sessionId)
        && (!that.data.routeSessionId || precisePlayId(that.data.routeSessionId) === routeState.sessionId)
        && (!that._serverRunKey || that._serverRunKey === routeState.sessionId)
        && requestSession === ((that._routeState || {}).sessionId || '') && (!requestSession || requestSession === routeState.sessionId));
      // 只有本轮在线节点能给回看绑定配置。运行进度 version 不代替配置版本。
      if (trusted) that._historyConfigPin = { key, version: config, loadEpoch };
      // 预读 state 按本次已校验的局号匹配，不能等 _diceBoot 发完第二次请求才写。
      if (first && that._enterOn) that._routeState = routeState;
      that._applyStoryVars(d); that._applyLook(d.look, d.diceRun); that._diceBoot(d); that._quizBoot(raw, d, { trusted }); that._probeCasebook(d.routeState); that._applyCast(d);
      that._puzzlePersonalBest = Number(d.puzzlePersonalBest) || 0;
      // 原局历史只认 /history 的冻结快照；/nodes 的当前作者投影不能冒充旧剧情。
      that._noteStationImageContext(d); if (d.diceRun && d.diceRun.enabled) that._topicMeta = { totalTime: Number(d.totalTime) || 0, totalMileage: d.totalMileage || '', city: d.city || '' }, that.setData({ topicCity: d.city || '' });   // 出发页的分钟、公里、邮票上的地名；没开掷骰的主题照旧
      const catalog = raw.map((n, i) => that.normNode(n, i, mode, trusted));
      const nodes = that._nodesForRoute(catalog, routeState);
      catalog.forEach((node) => { if (node) { delete node._heldAnswer; delete node._heldPass; } });
      that._routeState = routeState;
      that._serverRunKey = precisePlayId(d.runKey);
      diceEntry.source(that, d, acceptProjection && !res.offlineCopy);
      if (!that._currentCompletedHistory()) that._discardCompletedHistory();
      if (acceptProjection) that._versionedRouteState = that._routeStateVersionKnown(routeInput) ? routeState : null;
      that._routeNodeCatalog = catalog;
      if (routeState.thoughtCount > 0) that._askWeRunOnce();
      // 加载/轮询不是原命令终态，不能清除待确认身份。
      that._rootCorridorBeats = (d && (d.corridorBeats || d.corridor_beats)) || null;
      const chapter = that._afterEndingChapter ? that.data.chapter : that.buildChapter(d, nodes);
      // 成功已落地:此后回调里的后处理(rebuild / 会话时钟 / 角色卡)再抛错,不该冒充「加载失败」
      // 把已经渲染出来的首屏盖成错误页 —— 重试只会重跑同一段计算,用户永远出不去。异常仍打 console。
      that._loadCommitted = true;
      // 通关奖励摘要:唯一渲染点(剧本 tab 的奖励卡)随起始页删除,这里只留 js 侧消费
      // (完成页判「有没有券」与奖励文案),所以退回实例字段,不再占一个没人渲染的 data 位。
      that._themeReward = d.reward || null;
      that._passExpiresAt = d.expiresAt || '';
      const topicName = d.topicName || that._entryTopicName || '';
      that._vitalsOn = d.vitalsOn || null;
      const chapterCards = that.buildChapterCards(d, chapter).map((c) => ({
        ...c,
        nodeCount: c.id != null ? nodes.filter((n) => String(n.chapterId) === String(c.id)).length : nodes.length,   // L01-089 序章 / 纯故事章就是 0 处,不再回落成整条路线
      }));
      that._bootDone(nodes); that._fillStationPhotos([catalog, nodes], { chapter, chapterCards, topicCover: d.topicCover });
      const shownCard = !first && that.data.chapterFull && !that._afterEndingChapter && !that._chapterReadCursor && chapterCards.find((c) => c.id != null && String(c.id) === String((that.data.chapter || {}).id));
      // 2026-09-22 拆除:此处原先按主题名正则 /^预制人生/ 把整局 redirectTo 到硬编码分包
      // subpackagePrefab。那条换轨让「用玩法模板 + 主题配置做出《预制人生》」永远无法验收 ——
      // 作者配得再对,一取这个名字就被顶掉,看到的仍是写死在 JS 里的那份。
      that._topicAudioUrl = d.topicAudioUrl || '';
      const early = first && that._draft && that.data.enterIn?.short && !that.data.carol;
      const initial = {
        loading: false, emptyTip: '', emptyKind: '', topicId: d.topicId || '', carol: xmasPlay.isCarol(d.topicId) || d.carol === true, routeSessionId: routeState.sessionId, companionInfo: kitCard.companionOf(d.topicId, d.companion, themeLook.normalizeLook(d.look)), topicName, topicDesc: String(d.topicDesc || '').replace(/^\s*【[^】]*】\s*/, ''), topicCover: d.topicCover || '', topicAiGenerated: d.topicAiGenerated === true,
        mode, playContact: playOverlays.contact(d.contact), packOpen: skipPack || that.data.packOpen, headIn: skipPack || that.data.headIn,
        modeLabel: mode == 2 ? '自由探索' : '城市定向',
        storyGate: mode === 2 && d.storyTotal != null, storyUnlocked: Number(d.storyUnlocked) || 0, storyTotal: Number(d.storyTotal) || 0, storyOffline: false,
        storyExpired: mode === 2 && d.storyTotal != null && d.playable === false,   // FE-STORY 7.4:过期只读,锁卡不出到访按钮
        routeNotice: that._routeNoticeForState(routeState),
        journeyAttributes: routeState.attributes,
        timeBanner: that._armEndCountdown(d),
        // M2 自玩态:顶部状态条"自由探索中 · 有效期至 M/D"
        selfPlay: !!d.selfPlay,
        selfPlayBanner: d.selfPlay ? ('自由探索中 · 有效期至 ' + that._fmtMD(d.expiresAt)) : '',
        chapter: shownCard ? that._chapterFromCard(shownCard) : chapter, nodes, total: nodes.length,   // z27 西安:同页重读不把正读着的章换回第 1 章(rebuild 会当成换章、整章重铺落回章首)
        chapterCards,
        doneCount: nodes.filter((n) => n.done).length,
        myRole: null, 'roleCard.show': false,
        // 首屏成功态与数据同一次 setData 落地:原来放在 setData 回调里,回调里任一处理抛错
        // (rebuild / 会话时钟 / 角色卡)都会把页面永久留在 screen='' 且无提示的地图态 —— 
        // 2026-09-16 截图冒烟拍到的「整屏纯黑、无任何内容与提示」就是这一类无出口态。
        // 2026-09-22 删起始页后首屏直接落卡包,first 不再切屏,保持当前 screen。
        screen: that.data.screen
      };
      const ready = () => {
        if (!isCurrent()) return;
        if (acceptProjection && (that._entryPlain || d.diceRun && d.diceRun.enabled)) diceEntry.flush(that, req);
        that._fbRunStart();   // r17-L22 play_start(按局号幂等,续玩不重复计)
        that._initWalkingSync(that.data.chapter);
        that.rebuild(); that._resumeCarolLead();
        that._loadCompletedHistory(routeInput && routeInput.configVersion, 2);
        that._ensureSessionClock();
        that._syncIdleStats(d.chapters);
        that._syncRunState();
        if (routeState.opening && !routeState.opening.complete) {
          that.setData({ screen: '' });
          that._openStory();
        } else if (String(that.data.mode) !== '2' || skipPack) {
          // 城市定向:打开就是故事流(2026-09-22 裁决「按预制人生来」)。
          // 地图没有删 —— 左上角罗盘随时切回去,只是它不再是第一屏。
          /* R11 g1(j3 F5):已通关(rebuild 按服务端路线态算出的 allDone)的主题重开,回到它的结局与通关卡,
             不再当成新开局放「开始游戏」、序章和定位提示。「继续」照旧回详情(closeFinish)。 */
          if (that.data.allDone && !that.data.dice.on) {
            // E-C1:同一局已放过通关页,从结算 / 足迹卡返回只刷新数据,不重放
            that.setData({ screen: '' });
            if (finishShown.shouldAutoOpenFinish(that._finishShownKey, that._finishKey())) that.openFinish();
          }
          else that._openStory();
        } else if (!first && that.data.chapterFull) that.openChapterFull();
        else if (that._byTicket && !that.data.canContinueGames) that._passFinish();   // 自由探索走完了,票夹「查看记录」:护照盖在卡包上面
        // R9-21:服务端态允许继续时,把上次暂停的会话恢复成 paused(不重开、不丢用时)
        that._restoreRunSession(d, routeState, nodes);
        // N3(2026-11-21 新玩家走查):进页不再弹定位说明 —— 那一刻玩家还没看到封面与故事。
        // 定位只在真正需要时问:点「我已到达」(onArriveTap)或首站开局闸(_startGate),都经 _locateThen;
        // 到达规则(开局 300 米 / 精度放宽 / 扫码)一条不变。
        // (原 a1-v3-21 进页即问一次的入口在此撤掉)
        // 系统授权框在真正取位置那一刻由系统自己弹,这里不预先拉起
        that._themeWait = !!(first && that.data.activityId); that.loadTeamProgress();   // P1 带领场探测(club 场次才 exists,内部自管轮询)
        that._loadPlayerGameModule();
        // P-10/P-11 第四轮 rig 实测:个人局主题运行时(任务 / 背包)原来只在第一次到达的回包里带回来,
        // 开局不读 —— 任务型主题首站「请先开始当前任务」且无处开始。已建局就读一次。
        if (routeState.sessionId) that.refreshThemeBackpack();
        that._consumePendingStart();
        that._consumeVisitOpen();
        if (mode === 2) that._saveFeStoryCache(d);   // 已解锁章节离线可读(按账号 + 局号)
        else if (!res.offlineCopy && !that.data.isPreview && !that.data.isMock) routeOfflineCache.save(that._runSessionScope(), d);   // r17-L21:城市定向同样留一份只读副本
        if (mode === 2 && d.storyTotal != null && d.playable === false) that._loadFeExpiredHistory(isCurrent);   // FE-STORY 7.4:改读只读历史
        // 中途重进一局(开场已看过 / 卡包已拆):主题配乐接着放,原来只在开场与拆包时起播,重进就没了(实走 A7 复核)
        const resumed = storyResume.read(that._runSessionScope());
        if (resumed.intro || resumed.packOpened) that._startThemeBgm();
        that.loadHudCharacter(); that.loadSessionStats(); that._festCity = d.city || '';   // 文档二 L5:状态栏第二行 / 「…」用时与得分
        // 我的申诉 → layer=scoring:首屏落地后打开本局成绩全屏层,只开一次(L01-005)
        if (that._entryLayer && ['*', String(that._orientSessionId())].includes(that._entryLayer)) that.openScoreOverlay();
        that._entryLayer = '';
      };
      that.setData(initial, early ? undefined : ready);
      if (early) ready();
    };
    const soon = first && this._diceSoonOf('nodes');
    const requestNodes = () => {
      const params = this._sessionParams(), url = '/api/play/nodes';
      // 共用在途读时不能证明原请求属于本轮前台加载，仍复用正文。
      const shared = lane.join(lane.key(url, 'GET', params));
      generation = shared || !online() ? null : requestGeneration;
      return shared || req(url, 'GET', params);
    };
    const read = () => requestNodes().then(onNodes).catch((err) => { const received = that._playLoadSettled === loadEpoch;
      settled();
      if (!isCurrent()) return;
      // 网络层 reject(超时/断网/req 抛错):落加载失败态,复用「重新加载」(reloadPlay),避免 loading 死转。
      // 已经落地的成功首屏不在这里被覆盖(见上面的 _loadCommitted)。
      if (that._loadCommitted) {
        // 只打固定标签:生产 console 门禁禁止把异常/响应/身份动态值写进开发者日志。
        console.error('[play] 首屏数据已落地，后处理异常');
        return;
      }
      if (that._restartRun) { that._restartRun = null; wx.reLaunch({ url: '/pages/index/index' }); return; }
      if (nodesFailure.rejected(that, err, received)) return; if (that._applyFeOfflineCache()) return;
      if (that._applyRouteOfflineCache(onNodes)) return;
      that.setData({ loading: false, emptyTip: '加载失败，请重试', emptyKind: 'error' });
    });
    // 票夹预取发生在进页以前，只用那次请求的登录代次。
    if (soon) {
      const record = (app.globalData || {}).recordSoon || {};
      generation = typeof record.release === 'function' ? record.generation : null;
      if (typeof record.release === 'function') record.release();
      const retry = () => { if (isCurrent()) return read(); };
      soon.then((r) => {
        if (!r) return retry();
        const age = Date.now() - record.at;
        if (!(age >= 0 && age <= 60000)) generation = null;
        return onNodes(r);
      }).catch(retry);
    } else read();   // 票夹先读好的那一份,没有就现读
  },
  /** r17-L21(c5 P1-6):城市定向断网时用本局只读副本走一遍同一条首屏落地路径;离线条常亮,联网后自动重读。
   *  只读:到站 / 交答案 / 开局仍走网络、由服务端判定,失败照旧提示,不排队补发。没有副本返回 false。 */
  _applyRouteOfflineCache(onNodes) {
    if (this.data.isPreview || this.data.isMock || this._routeOfflineEpoch === this._playLoadEpoch) return false;   // 同一轮只回放一次
    const d = routeOfflineCache.read(this._runSessionScope());
    if (!d) return false;
    this._routeOfflineEpoch = this._playLoadEpoch; this._routeOfflineCopy = true;
    // 自检 8:不动「网络断了」条(它只跟网络类型走,弱网时等不到类型变化撤掉);副本条自己一个开关,带「重试」
    const at = new Date(d.savedAt || Date.now()), pad = (n) => (n < 10 ? '0' : '') + n;
    this.setData({ routeCopy: true, routeCopyAt: pad(at.getHours()) + ':' + pad(at.getMinutes()) });
    onNodes({ code: 200, data: d, offlineCopy: true });
    return true;
  },

  /** 自检 8:网回来了(force:网络类型恢复;否则:任一请求拿到了服务端回话,30s 节流)。在看副本就重读;页面藏着(相机 / 扫码)时留给 onShow。 */
  _routeCopyBack(force) {
    if (!this._routeOfflineCopy || this._playDisposed) return;
    if (this.data.routeCopy) this.setData({ routeCopy: false, routeCopyAt: '' });   // 网是通的:「加载失败」条立刻撤,提交照常可用
    if (this._themeHidden || this._playLoadSettled !== this._playLoadStarted) return;   // 藏着交给 onShow;已有一轮在读,等它落地
    const now = Date.now();
    const wait = force ? 0 : ROUTE_COPY_RETRY_MS - (now - (this._routeCopyRetryAt || 0));
    if (wait > 0) {   // 弱网下小请求通、/nodes 不通时别每个回包都整页重读:窗口末尾补一次,副本不会没条又没人重读
      if (!this._routeCopyRetryT) this._routeCopyRetryT = setTimeout(() => { this._routeCopyRetryT = 0; this._routeCopyBack(); }, wait);
      return;
    }
    this._routeCopyRetryAt = now;
    this.loadData(false);
  },
  /** 副本条上的「重试」(原「加载失败，请重试」的重新加载):不清屏,读到了换成真数据,读不到继续看副本。 */
  retryRouteCopy() { if (!this._themeHidden) this.loadData(false); },

  // 预览态:把 fabu 产出的 previewData 经现有渲染链归一并落到 data(契约字段已对齐 normNode)
  applyPreviewData(data) {
    if (this._offChapterPreview) this._offChapterPreview();
    const that = this;
    const d = data || {};
    const raw = d.nodes || [];
    this._vitalsOn = d.vitalsOn || null;
    this._previewStartRows = d.startState || [];
    if (this.data.isPreview) { this._previewChapters = d.chapters || []; this._previewChapterIndex = 0; this._previewThoughts = d.thoughts || []; this._previewEndings = d.endings || []; }
    const mode = Number(d.mode) || 1, skipPack = d.productType !== undefined && d.productType !== 2;
    that._noteStationImageContext(d); that._topicMeta = { totalTime: Number(d.totalTime) || 0, totalMileage: d.totalMileage || '', city: d.city || '' }; that.setData({ topicCity: d.city || '' }); that._flyBase = d.mapBase || ''; that._flyManifest = d.mapManifest || null; that._flyVideoBase = d.flyBase || ''; if (d.cityBase) require('./utils/city-bg.js').setBase(d.cityBase);   // parity-20261207 开场「出发前」读数;parity2 预览可指定烘图清单目录
    const catalog = raw.map((n, i) => that.normNode(n, i, mode));
    const routeState = normalizeRouteState(d.routeState || { routeMode: d.routeMode });
    const nodes = applyRouteStateToNodes(catalog, routeState).map((node) => that._nodeForSetData(node));
    catalog.forEach((node) => { if (node) { delete node._heldAnswer; delete node._heldPass; } });
    that._routeState = routeState;
    that._versionedRouteState = that._routeStateVersionKnown(d.routeState) ? routeState : null;
    that._routeNodeCatalog = catalog;
    that._rootCorridorBeats = (d && (d.corridorBeats || d.corridor_beats)) || null;
    that._applyLook(d.look, d.diceRun); const chapter = that.buildChapter(d, nodes); /* 画面风格先落,章节配色 / 时间段才取得到 */
    const chapterCards = that.buildChapterCards(d, chapter);
    that._bootDone(nodes); that._fillStationPhotos([catalog, nodes], { chapter, chapterCards, topicCover: d.topicCover });
    that._serverPerkOnly = d.perkOnly === true; that._noteRunStart(d);   // FE-G7(#866):perkOnly 只在为真时下发,没下发 = 不是;CG-ALL-11 altStations / runStartMode
    this._historyNodes = [];
    that._passExpiresAt = d.expiresAt || '';
    that._topicAudioUrl = d.topicAudioUrl || '';
    this.setData({
      loading: false, emptyTip: '', emptyKind: '', topicId: d.topicId || '', carol: xmasPlay.isCarol(d.topicId) || d.carol === true, routeSessionId: routeState.sessionId, companionInfo: kitCard.companionOf(d.topicId, d.companion, themeLook.normalizeLook(d.look)), topicName: d.topicName || this._entryTopicName || '', topicDesc: String(d.topicDesc || '').replace(/^\s*【[^】]*】\s*/, ''), topicCover: d.topicCover || '', topicAiGenerated: d.topicAiGenerated === true, mode,
      modeLabel: mode == 2 ? '自由探索' : '城市定向', packOpen: skipPack || that.data.packOpen, headIn: skipPack || that.data.headIn,
      routeNotice: that._routeNoticeForState(routeState),
        journeyAttributes: routeState.attributes,
      screen: d.startScreen || '',
      selfPlay: !!d.selfPlay,
      selfPlayBanner: d.selfPlay ? ('自由探索中 · 有效期至 ' + that._fmtMD(d.expiresAt)) : '',
      chapter, nodes, total: nodes.length,
      chapterCards,
      doneCount: nodes.filter((n) => n.done).length
    }, () => {
      that._fbRunStart();   // r17-L22 play_start
      that._initWalkingSync(that.data.chapter);
      that.rebuild();
      that._ensureSessionClock();
      that._syncIdleStats(d.chapters);
      that._syncRunState();
      /* 预览 / 截图夹具:背包读数等主题状态从 d.themeView 进来(预览不拉 /api/play/theme/state),走与回包同一条 _applyThemeView */
      if (that.data.isPreview && d.themeView && typeof that._applyThemeView === 'function') that._applyThemeView(d.themeView);
      if (that.data.isPreview && d.startStory) that._openStory();
      // 城市定向打开即故事流(2026-09-22 裁决)。loadData 那条路径已经这么做了,预览/mock
      // 走的是本方法并直接 return,不补这一句的话作者试玩看到的仍是地图 —— 与玩家不是同一个首屏。
      else if (String(that.data.mode) !== '2' || skipPack) that._openStory();
    });
  },

  /** 站点配图兜底链的上下文:章节图按 chapterId 查,路线封面取主题 imgUrl。/nodes 每次回包都刷新。 */
  _noteStationImageContext(d) {
    this._stationImageCtx = { chapters: stationImage.chapterImagesById(d && d.chapters), topicCover: (d && d.topicCover) || '' }; if (this._syncCityFrame) this._syncCityFrame();   // routes16 E2 §3:夜城底图先用路线自己的图
  },

  /** photo:站点图链首个可用图(空串 = 纹理底);gamePhoto:玩法封面(模板 storyImg)→ 同一条站点链。 */
  _stationPhotos(n) {
    const ctx = this._stationImageCtx || { chapters: {}, topicCover: this.data.topicCover || '' };
    const input = { stationImg: n.imgUrl, chapterImgArr: n.chapterId != null ? ctx.chapters[String(n.chapterId)] : '', topicCover: ctx.topicCover };
    return { photo: stationImage.resolveStationImage(input).src, gamePhoto: stationImage.resolveGameImage(Object.assign({ gameCover: n.storyImg }, input)).src };
  },

  /** 兜底链第二段:用已签名的章节封面 / 章节故事块图 / topicCover 补还空着的 photo、gamePhoto(media-asset: 引用不算图)。 */
  _fillStationPhotos(lists, view) {
    const v = Object.assign({ chapterImgs: (this._stationImageCtx && this._stationImageCtx.chapters) || {} }, view);
    (lists || []).forEach((list) => stationImage.fillStationPhotos(list, v));
  },

  normNode(n, i, mode, trusted) {
    // 后端 validationMethod:0/null 到点即完成 · 1 文字 · 2 拍照 · 3 选项 · 4 扫码 · 5 GPS到达 · 6偏好题组
    const vm = Number(n.validationMethod) || 0;
    let advancedConfig = null;
    try { advancedConfig = n.advancedConfigJson ? JSON.parse(n.advancedConfigJson) : null; } catch (e) { advancedConfig = null; }
    const hasAdvanced = !!(advancedConfig && Object.keys(advancedConfig).some(function (key) {
      if (key === 'schemaVersion') return false;
      const seg = advancedConfig[key];
      return seg && typeof seg === 'object' && seg.enabled;
    }));
    const isGame = hasAdvanced || (vm === 1 || vm === 2 || vm === 3 || vm === 4 || vm === 6), shopDay = Number(mode || this.data.mode) === 2; // 5/0 走到达,不开节点任务
    this._rememberPassText(n.nodeId != null ? n : Object.assign({}, n, { nodeId: i }));
    return {
      nodeId: n.nodeId != null ? n.nodeId : i,
      num: n.sortId != null ? n.sortId : (i + 1),
      sortId: n.sortId != null ? n.sortId : (i + 1),
      name: n.name || ('第 ' + (i + 1) + ' 站'),
      address: n.addressHidden === true ? '' : (n.address || ''), addressHidden: n.addressHidden === true,   // CG-SH04-P1-3(#866):前置关解出前服务端不给地址
      // 第十一轮 i1(j3 F14):作者没写简介就不写,不替作者编一句「走到这里，留意四周」
      description: n.description || n.question || '',
      imgUrl: n.imgUrl || '',
      imgHidden: !n.imgUrl && n.imgHidden === true,          // F07:服务端遮掉的后续站照片,展示点改放剪影占位
      imgCredit: n.imgUrl ? n.imgCredit || '' : '',
      ...this._stationPhotos(n),                             // 站点 / 玩法配图兜底链(pages/play/utils/station-image.js):无图时退章节图 → 路线封面 → 纹理底
      businessTime: n.businessTime || '',
      openStatus: n.openStatus || '',                       // S4 服务端营业态三态(营业中/即将打烊/已打烊);空则大卡回退客户端 inBizWindow
      lng: Number(n.longitude) || 0, lat: Number(n.latitude) || 0,
      done: !!n.done,
      doneAt: parseGameCompletedAt(n.doneAt),   // 手记按服务端真实完成时间排序
      picUrl: n.picUrl || '',          // 当前玩家本人上传的完赛照片；节点封面仍只走 imgUrl
      arrived: !!n.arrived,
      arrivedAt: n.arrivedAt || null,
      gameDone: !!n.gameDone,   // 到店三步第二步:凭证已记录(后端只在 mode=2 下发)
      selfReported: !!n.selfReported,
      hasGame: !!n.hasGame,   // B5 收窄:该店配了答题模板(题面按进店态另行下发)
      gameKind: gameKindOf(vm, advancedConfig, ''),          // 故事流入口卡的图标与动作词
      crowded: n.crowded === true ? true : (n.crowded === false ? false : null),
      inStoreLoad: n.inStoreLoad,
      serviceCapacity: n.serviceCapacity || null,
      expectedWaitMinutes: n.expectedWaitMinutes,
      quantityUnavailable: !!n.quantityUnavailable,
      chapterId: n.chapterId != null ? n.chapterId : null,   // S1 卡堆行章节色条
      hookText: n.hookText || '',                            // S1 卡堆行钩子一句(空则行内回退 description)
      merchantId: n.merchantId || 0,                         // S1 卡堆行「合作商户」标注(后端未下发时恒为0,标注不显示)
      // 节点级前置解锁(服务端 /nodes 下发;硬闸在服务端,这里只做置灰与提示)
      locked: !!n.locked,
      paused: String(n.runtimeStatus || n.stationStatus || '').toUpperCase() === 'PAUSED',
      runtimeStatus: String(n.runtimeStatus || '').toUpperCase(),
      unlockAfterNodeId: n.unlockAfterNodeId != null ? Number(n.unlockAfterNodeId) : 0,
      hasTemplate: isGame,
      hasAdvanced, advancedConfig,
      ...(trusted === true && diceLead.projection(n, advancedConfig)),
      ...(this.data.isPreview ? { previewKit: n.previewKit || null } : {}),
      vm,
      question: n.question || '', options: n.options || null,
      // 题面媒体(看图答题 / 听音答题)。与 audio(整节点语音导览)不是一回事:
      // 那是到达就能听的导览,这是这道题的题面,只在答题卡里出现。
      // 后端签名链接存成 http://,真机不放 http 音频 / 不显 http 图片;与图片同口径升 https(实走复核)
      questionImg: secureOwnMedia(legacyMerchantGameImageUrl(n.questionImg) || n.questionImg), questionAudio: secureOwnMedia(n.questionAudio),
      optionMedia: n.optionMedia || null,
      points: n.xp || 12,
      // 模板呈现字段(/api/play/nodes 已下发)
      gameTitle: n.gameTitle || (vm === 6 ? '生活偏好校准' : (vm === 4 ? '现场打卡' : (vm === 2 ? '拍照任务' : (vm ? '节点任务' : '')))),
      duration: n.duration ? (n.duration + ' 分钟') : '', difficulty: n.difficulty || '', players: n.players || '',
      materials: n.requiredMaterials || '', rule: stripOperatorNotes(n.ruleInstructions || ''), // V-12:运营备注不给玩家看
      story: n.storyText || '', cover: n.storyImg || n.imgUrl || '',
      cardHook: n.cardHookLong || '',
      fragmentText: n.fragmentText || '',
      hint1: n.hint1 || '', hint2: n.hint2 || '', reveal: this._answerTextForSetData(n),
      ...(!this._answerEarned(n) && n.answerReveal ? { _heldAnswer: n.answerReveal } : {}),
      hintLocked: !!n.hintLocked, hintCost: n.hintCost || 0, hintCount: n.hintCount || 0,
      puzzleScoring: !!n.puzzleScoring,
      puzzleHintLevel: Number(n.puzzleHintLevel) || 0,
      puzzleScoreCap: n.puzzleScoreCap == null ? 100 : Number(n.puzzleScoreCap),
      usedHints: Array.isArray(n.usedHints) ? n.usedHints.filter(Boolean) : null,   // 缺记录不能当作全程没用提示
      puzzleScore: n.puzzleScore == null ? null : Number(n.puzzleScore),
      completionMode: n.completionMode || '',
      // P-10:feedbackText 是模板「文字反馈」= 完成后给的话(编辑器占位就是「恭喜你解开了……」)。
      // 未解出前不进页面数据,和答案一样先搁在页外;答错兜底永远不拿它,否则服务端没带原因时答错会显示一句祝贺。
      feedback: '答案还没咬合，再看看四周……', passText: this._passTextForSetData(n),
      ...(!this._answerEarned(n) && this._heldPassLookup(n.nodeId != null ? n.nodeId : i) ? { _heldPass: this._heldPassLookup(n.nodeId != null ? n.nodeId : i) } : {}),
      photoDesc: n.photoRequireDesc || '', filterShot: n.sensorType === 'filter_shot', audio: secureOwnMedia(n.audioUrl), audioDur: (n.audioDuration ? n.audioDuration + '″' : ''),
      medalName: shopDay ? '' : (n.medalName || ''), medalImg: shopDay ? '' : (n.medalImg || ''), medalStyle: shopDay ? '' : (n.medalStyle || 'glow'), couponId: shopDay ? 0 : (n.couponId || 0),
      // 后端 /nodes 新下发的券公开投影(name/amount/endTime;无 code):券页据此显示真面额
      coupon: shopDay ? null : (n.coupon || null),
      // 探店日卡片详情三段各自的料:章节钩子 / 店铺分身 / 本店权益。
      // 三个都只在 mode=2 下发,经典定向恒空 —— 那边的详情页不长这样。
      // 自由探索到访(服务端只在 mode 2 下发;锁定时正文字段已由服务端置空)
      ...(shopDay ? { visited: n.visited === true, visitTime: n.visitTime || null, visitCheck: feVisit.normCheck(n.visitCheck),
        visitRadius: n.visitRadius == null ? null : Number(n.visitRadius), storyLocked: n.storyLocked === true,
        visitedByTeam: n.visitedByTeam === true } : {}),
      npc: n.npc || null,
      perk: n.perk || null, supplyState: n.supplyState === 'WITHDRAWN' || n.supplyState === 'REPLACING' ? n.supplyState : '',
      mistakeCooldownSec: n.mistakeCooldownSec != null ? Number(n.mistakeCooldownSec) : (advancedConfig && advancedConfig.mistakeCooldownSec != null ? Number(advancedConfig.mistakeCooldownSec) : undefined),
      remoteFallbackImage: secureOwnMedia(n.remoteFallbackImage || n.referenceImage || (advancedConfig && advancedConfig.remoteFallbackImage) || ''),
      corridorBeats: n.corridorBeats || n.corridor_beats || (advancedConfig && (advancedConfig.corridorBeats || advancedConfig.corridor_beats)) || null,
    };
  },

  /** 起始页(Figma 3956:12602)章节横滑卡。
   *  后端 chapters 是数组,本页此前只取 [0](见 buildChapter)——卡片行要把多章都摆出来。
   *  拿不到数组就回落到归一后的那一章,不凭空造第二张卡。 */
  buildChapterCards(d, chapter) {
    const list = (d && Array.isArray(d.chapters) && d.chapters.length) ? d.chapters : null;
    if (!list) {
      return [{ key: 'c0', meta: chapter.idxLabel, title: chapter.name, sub: chapter.description,
        cover: chapter.cover, mileage: chapter.mileage, timeText: chapter.timeText,
        description: chapter.description, blocks: chapter.blocks,
        corridorBeats: chapter.corridorBeats || chapter.corridor_beats || null,
        faceDownRitual: chapter.faceDownRitual || chapter.face_down_ritual || null,
        atmospherePreset: chapter.atmospherePreset, atmosphereClass: chapter.atmosphereClass }];
    }
    this._blocksParseSeen = this._blocksParseSeen || {};
    list.forEach((c) => reportBlocksParseFailure(analytics, this._blocksParseSeen,
      c && (c.chapterId != null ? c.chapterId : c.id), c && c.blocks));
    return list.map((c, i) => ({
      key: 'c' + i,
      opening: c.opening === true,
      complete: c.complete === true, ready: c.ready === true, locked: c.locked === true,
      ...(c.chapterLocked === true ? { chapterLocked: true } : {}),   // 自由探索:本章地点都没到访(正文与块已由服务端置空)
      id: c.chapterId != null ? c.chapterId : (c.id != null ? c.id : null),   // 后端键=chapterId(id 是我一开始猜错的)
      category: c.category || '',
      // 占位/空名时标题本身就是「第 N 章」,上面再挂一个同样的序数标签是同一件事说两遍。
      meta: (isChapterPlaceholderName(c.name) || !String(c.name || '').trim())
        ? '' : (c.idxLabel || diceRun.no(i, (d.diceRun || {}).enabled)),
      title: displayChapterName(c.name, i, '第 ' + (i + 1) + ' 章'),
      sub: c.description || '',
      cover: c.imgArr ? String(c.imgArr).split(/[,;]/)[0] : (c.cover || ''),
      mileage: c.totalMileage ? (c.totalMileage + 'km') : '',
      timeText: c.totalTime ? Math.round(c.totalTime / 60) + ' 分钟' : '',
      description: c.description || '',
      blocks: Array.isArray(c.blocks) ? c.blocks : null,
      corridorBeats: c.corridorBeats || c.corridor_beats || null,
      faceDownRitual: c.faceDownRitual || c.face_down_ritual || null,
      audioUrl: c.audioUrl || '', reward: c.rewardText || '',   // D-82 章节级奖励 → 章节结束卡
      videoUrl: secureOwnMedia(c.videoUrl), videoPosterUrl: secureOwnMedia(c.videoPosterUrl),
      atmospherePreset: normalizeAtmosphere(this._themePalette(c.atmospherePreset)),
      atmosphereClass: atmosphereClass(this._themePalette(c.atmospherePreset)) + this._chapterTime(i),
      nodeCount: 0,   // 回填于 loadData:按 chapterId 数节点
    }));
  },

  /** 背景封面:章节图优先,没有就退到主题封面。
   *  F07:不再拿站点图兜底 —— 后面站点的照片到站前不显示,章节封面不能绕过去把它露出来。 */
  _coverOf(chapterCover, topicCover) {
    return chapterCover || String(topicCover || '').split(/[,;]/)[0] || '';
  },

  buildChapter(d, nodes) {
    const c = (d.chapters && d.chapters[0]) || {};
    this._blocksParseSeen = this._blocksParseSeen || {};
    reportBlocksParseFailure(analytics, this._blocksParseSeen, c.id || c.chapterId, c.blocks);
    const placeholderName = isChapterPlaceholderName(c.name);
    return {
      id: c.id || c.chapterId || '',
      opening: c.opening === true,
      // 标题已经是「第 N 章」时,眉标不再重复同一个序数。
      // 序章的眉标就叫「序章」,与标题同名时顶栏会印成「序章 / 序章」。
      idxLabel: (placeholderName || (c.idxLabel && c.idxLabel === c.name)) ? '' : (c.idxLabel || '第一章'),
      // 2026-09-18 UI-20 返修:publish/simple、fabu 建主题时给章节写的默认名是英文占位「Chapter 1」,
      // 不再原样上屏(也不落回主题名把章节标题变成主题名),统一显示「第 N 章」。
      name: displayChapterName(c.name, 0, d.topicName || '城市探索'),
      // 第十一轮 i1(j3 F14):只放作者自己写的章节简介,没写就不出
      description: c.description || '',
      cover: this._coverOf(c.imgArr ? String(c.imgArr).split(/[,;]/)[0] : (c.cover || ''), d.topicCover),
      mileage: c.totalMileage ? (c.totalMileage + 'km') : '',
      timeText: c.totalTime ? Math.round(c.totalTime / 60) + ' 分钟' : '',
      atmospherePreset: normalizeAtmosphere(this._themePalette(c.atmospherePreset)),
      atmosphereClass: atmosphereClass(this._themePalette(c.atmospherePreset)) + this._chapterTime(0),
      routeGeometry: c.routeGeometry || null,
      // 章节背景旁白:进本章自动播放(2026-09-04 拍板)。
      // ⚠️ buildChapter 是**白名单**映射 —— 后端下发了、这里不列,页面就永远读不到。
      //    E1 第一版就漏在这:playChapterAudio 读 this.data.chapter.audioUrl 恒为 undefined,
      //    整条自动播放是死链,而契约测试直接给 page.data.chapter 赋值、绕过了本函数,所以是假绿。
      audioUrl: c.audioUrl || '',
      videoUrl: secureOwnMedia(c.videoUrl), videoPosterUrl: secureOwnMedia(c.videoPosterUrl),
      corridorBeats: c.corridorBeats || c.corridor_beats || d.corridorBeats || d.corridor_beats || null,
      faceDownRitual: c.faceDownRitual || c.face_down_ritual || null,
      // /api/play/nodes 一直在下发章节 blocks(文字/节点/图片/音频),此前本页没人读它。
      // 章节剧情屏要按作者编排的顺序铺开,所以块流必须带到这一层。
      blocks: Array.isArray(c.blocks) ? c.blocks : null
    };
  },

  rebuild() {
    const mode = this.data.mode;
    const nodes = this.data.nodes;
    const rawNextNode = this.computeNext(nodes, null); // 推荐算法不变(内部 pts 仅 mode1 用 sortId,mode2 用 GPS/doneAt,可传 null)
    const visibleNodes = nodes;
    // 陪伴态的目标就是 nav.targetNodeId(原来另存一份 fmTarget 专喂地图箭头,地图删了就没有第二份真值了)
    const activeTargetId = this.data.nav.active && this.data.nav.targetNodeId != null
      ? this.data.nav.targetNodeId
      : (rawNextNode && rawNextNode.nodeId);
    const pinState = (x) => {
      if (this._routeState.routeMode !== 'BRANCH_GRAPH') return getPlayRouteNodeState(x, mode, activeTargetId);
      if (x.done || x.routeNodeState === 'COMPLETED') return 'completed';
      if (activeTargetId != null && String(x.nodeId) === String(activeTargetId)) return 'target';
      return x.routeNodeState === 'PLAYABLE' ? 'actionable' : 'restricted';
    };
    // 自由探索不编号:没有解锁顺序,「第 3 站」这个数字读不出任何含义(2026-09-09 裁决)。
    // num 给空串,free-map 那边就不挂序号胶囊了。
    // 地图上的序号按「地点」数,故事玩法不占号(它们不在地图上)—— 否则两个地点会标成 3 和 8。
    const placeNum = {};
    // 节点对象上也记一份:半屏角标用同一个号,不再用 sortId(开场故事站占了 1 号,地图 1 号站的半屏会写「第 2 站」,实走 A32)
    // 借上一站坐标的站(圣诞颂歌第二节末的幽灵选择:在哪里都能选)不是新地点:不占号,半屏写「故事」,地图不另挂序号;1.06 iPhone 走查:幽灵选择借的是下一站坐标,按 hookText「这一站在故事里」认,且不让它把下一站标成同地
    let placeK = 0, prevLL = '';
    visibleNodes.filter((x) => x.lat && x.lng).forEach((x) => { const ll = Number(x.lat).toFixed(5) + ',' + Number(x.lng).toFixed(5); const inStory = String(x.hookText || '').indexOf('这一站在故事里') === 0; x.sameSpot = inStory || ll === prevLL; if (!inStory) prevLL = ll; if (x.sameSpot) { x.placeNum = 0; return; } placeK += 1; placeNum[String(x.nodeId)] = placeK; x.placeNum = placeK; });
    const fmNodes = visibleNodes.map((x) => ({
      nodeId: x.nodeId, num: mode === 2 || x.sameSpot ? '' : (placeNum[String(x.nodeId)] || x.num), state: pinState(x), lat: x.lat, lng: x.lng,
      imgUrl: String(x.imgUrl || '').split(',')[0],
    }));
    const routePathNodes = this._routeState.routeMode === 'BRANCH_GRAPH'
      ? buildVisibleRoutePath(visibleNodes, this._routeState)
      : nodes;
    const fmPolyline = buildPlayRoute(routePathNodes, mode === 2 ? 'free' : 'classic');
    const fmPlayer = this._loc ? { lat: this._loc.latitude, lng: this._loc.longitude } : null;
    const first = visibleNodes.find((n) => n.lat && n.lng) || nodes.find((n) => n.lat && n.lng) || {};
    const target = activeTargetId != null && this._nodeById(activeTargetId);
    const targetState = getPlayMapState(activeTargetId != null ? 'target' : 'candidate');
    /* computeNext 给的是精简卡片(没有坐标),「导航过去」要坐标:从整节点补上。
       以前 openNextStopNav 拿不到 lat/lng 一律静默 return —— 按钮一直在,点了什么都不发生(2026-10-27 生产实测)。 */
    const nextFull = rawNextNode && this._nodeById(rawNextNode.nodeId);
    const nextNode = rawNextNode && Object.assign({}, rawNextNode, {
      lat: nextFull ? nextFull.lat : rawNextNode.lat,
      lng: nextFull ? nextFull.lng : rawNextNode.lng,
      address: (nextFull && nextFull.address) || rawNextNode.address || '',
      mapStateLabel: targetState.cardLabel,
      mapA11yLabel: targetState.readerLabel,
    });
    let activeChapter = (mode === 1 && !rawNextNode && !this._afterEndingChapter && this.data.dice && this.data.dice.on && this._diceLastChapter(nodes)) || this.data.chapter;   // 掷骰的站都走完了：停在最后那一章，等结尾那一掷
    if (mode === 1 && rawNextNode && !this._afterEndingChapter && !this.data.isPreview
        && !(this._routeState.opening && !this._routeState.opening.complete)) {
      const activeNode = this._nodeById(rawNextNode.nodeId);
      const card = (this.data.chapterCards || []).find((item) => activeNode && item.id != null
        && String(item.id) === String(activeNode.chapterId));
      if (card) activeChapter = this._chapterFromCard(card);
    }
    const fmCenter = (target && target.lat) ? { lat: target.lat, lng: target.lng }
      : (fmPlayer || { lat: first.lat || 31.2304, lng: first.lng || 121.4737 });
    const branchFinished = ['COMPLETED', 'FINISHED'].includes(this._routeState.status);
    const openingPending = this._routeState.opening && !this._routeState.opening.complete;
    // 第十三轮 m1 P1:线性路线里互斥组没走的那一站永远不会 done —— 服务端说这局完成了就是完成了
    const allDone = !openingPending && (this._routeState.routeMode === 'BRANCH_GRAPH'
      ? branchFinished
      : branchFinished || nodes.length > 0 && nodes.every((x) => x.done));
    const doneCount = nodes.filter((x) => x.done).length; if (!this.data.isPreview && this._isPlayAccountCurrent()) runProgress.save(this.data.regId, doneCount, allDone); // review-1221 P1-2
    const canContinueGames = this._canContinueMerchantGames();
    // 凭证三态文案的唯一实现:剧本 tab 方卡与 mode2 六宫格共用 —— 别各写一份,会漂移。
    // 现场状态未知(crowded=null)给空串:WXML 里角标按「有内容才出」渲染。原来的「现场状态待同步」
    // 是占位不是信息,2026-09-05 用户拍板删掉。
    // 已核销**不挂标签**:卡片整张阴掉(.fx-tile.is-done 的 grayscale)已经说清楚了,
    // 再贴一枚「已核销」是同一件事说两遍(用户 2026-09-05 当面定)。
    const proofStatus = (x) => x.done ? '' : (x.crowded === null ? ''
      : (x.selfReported ? '照片已记录' : (x.arrived ? '已到店' : '未到店')));
    // mode2 六宫格瓦片:字段一律取后端有什么显示什么,拿不到就不显示、不编(与商家页 buildPlay 同口径)。
    // ★ 严格保持 nodes 原序 —— 展示顺序由后端决定(商家曝光轮转),前端不许自己 shuffle,
    //   否则商家看板的「谁排第一」对不上账。发牌动画只是把这个已定的顺序演出来。
    // 已核销环改成了等分间断条(见 _ringSegs / index.wxss),
    // 原来那圈点阵的 ringX/ringY 和它们用的 segStep 随之作废,已删。
    const chapById = {};
    (this.data.chapterCards || []).forEach((c) => { if (c.id != null) chapById[String(c.id)] = c; });
    // ⚠️ rebuild() 在发牌那 2.5s 内是可达的(定位成功回调 / 前往 / 结束前往 / 完成任务
    //    四条路径都会调),整表重建会把 fly/land 抹回 false ⇒ 正在飞的卡瞬间消失。
    //    按 nodeId 继承上一轮的动画态和已量好的几何,重建就不再打断动画。
    const prevTile = {};
    (this.data.seatTiles || []).forEach((t) => { prevTile[String(t.nodeId)] = t; });
    // 卡片排布:恒定两列、**卡片尺寸恒定**,张数多了往下滚。
    //   3 章 = 和 4 章一样的排法,右下角空一格;5/6 章卡片一样大,第三行滚下去看。
    // 不按剩余屏高等分:那样 6 章会把卡压扁、3 章又撑得过高,同一个主题换个章数就换一套观感。
    const seatTiles = mode !== 2 ? [] : nodes.map((x, i) => ({
      nodeId: x.nodeId,
      name: x.name || '未命名商家',
      chapterLabel: (() => {
        const c = chapById[String(x.chapterId)];
        // 章名本身就以「第N章」开头时不再前缀序号:「第 1 章 · 第1章 · 美食烹饪」(实走 B11)
        if (!c) return '';
        const title = String(c.title || '');
        const titled = /^\s*第\s*[0-9一二三四五六七八九十百]+\s*章/.test(title);
        return [titled ? '' : c.meta, c.title].filter(Boolean).join(' · ');
      })(),
      imgUrl: String(x.imgUrl || '').split(',')[0],
      imgHidden: !!x.imgHidden,
      photo: x.photo || '',
      ...(this.data.storyGate ? Object.assign(feVisit.tileView(x, this._loc ? this._distText(x) : ''),
        { chapterName: (chapById[String(x.chapterId)] || {}).title || '' }) : {}),
      playName: x.gameTitle || '',
      locked: !!x.locked,
      // ⚠️ normNode() 产的是 businessTime/openStatus,**从来不产 openText** ——
      //    这里原来写 x.openText || '' 导致瓦片营业态永久不显示(2026-08-14 自审发现)。
      ...resolveOpenState(x),   // L01-094 每张只算一次
      done: !!x.done,
      // ⚠️ 三态/拥挤字段必须在 seatTiles 上 —— fx-tile__st(index.wxml)读的是这里,
      //    d798cac9c 曾只加进剧本 tab 的那份副本,导致主屏三态与「排队中」提示恒空白。
      crowded: x.crowded,
      statusText: proofStatus(x),
      waitText: (x.crowded && Number(x.expectedWaitMinutes) > 0)
        ? ('排队约 ' + x.expectedWaitMinutes + ' 分钟，建议先去别家') : '',
      // 发牌节奏由 _dealTiles() 的定时器给(每张两段,一条 transition 画不出弧),
      // 不再走 transition-delay ⇒ 原来的 dealDelay 字段已无消费方,删掉。
      // 飞行几何(从卡包正中弹出 → 扇形弧顶 → 落格),由 _measureDeal() 量完回填。
      // 量不到时留空:WXSS 的 var() 兜底 0px 让卡片原地淡入(高度另有 268rpx 兜底)。
      ...(({ fly = false, land = false, tx0 = '', ty0 = '', tx1 = '', ty1 = '', rot = '' }) =>
        ({ fly, land, tx0, ty0, tx1, ty1, rot }))(prevTile[String(x.nodeId)] || {}),
    }));
    const ringSegs = this._ringSegs(doneCount, nodes.length);
    // 顶部输入地址只搜这一局里的地点(§6.1「只显示这一个主题里的地点」);
    // 针的颜色按玩法给 —— 城市定向蓝 / 自由探索绿。
    const searchPlaces = visibleNodes.filter((x) => x.lat && x.lng).map((x) => ({
      id: String(x.nodeId), name: x.name || '未命名地点', address: x.address || '',
      kind: mode === 2 ? 'free' : 'city', lat: x.lat, lng: x.lng, nodeId: x.nodeId,
    }));
    const storyDistText = nextNode ? this._distText(nextNode) : '';
    // 伏笔:服务端只下发已得到的念头,这里原样带到菜单上(见右上角「伏笔」那一行)
    const storyThoughts = (this._routeState && this._routeState.thoughts) || [];
    /* P-29:上一次停在的那一章(不是 data.chapter —— 重拉节点会把它重置成第一章)刚走完、还有收尾没读 ⇒
       先停在那一章把收尾铺出来,点那一章末尾的「继续探索」再换到下一章(见 continueChapterStory)。
       服务端只把块流下发到第一个未完成节点:章节卡是在最后一站完成前拉的,收尾还没到手(unknown),
       就先安静地停着,等完成后那次重拉带来完整块流再判。读过的收尾记在本局存档里,重进不重放。 */
    const trailCards = this.data.chapterCards || [];
    if (trailCards !== this._trailCardsRef) {
      this._trailCardsRef = trailCards;
      this._trailDoneAtLoad = nodes.filter((n) => n && n.done).map((n) => String(n.nodeId));
    }
    // 先留住本章，再算收尾。进度照常更新，不提前消费收尾、章门或溶解。
    const from = this.data.chapter?.id;
    const crossing = mode === 1 && this.data.chapterFull && !this._chapterReadCursor && String(activeChapter.id) !== String(from);
    const laid = crossing && !this.data.carol && !this.data.isPreview && !this.data.isMock && this._quizLaid;
    const answered = laid && laid.ch === String(from) && nodes.find(n => String(n.nodeId) === laid.id && String(n.chapterId) === laid.ch);
    // 只有末站答题的「继续」抵掉无正文时的滑动；前面站点留下的答题记录不算。
    const lastQuiz = answered && !nodes.slice(nodes.indexOf(answered) + 1).some(n => String(n.chapterId) === laid.ch);
    const waiting = crossing && (this._chapterBlocked() || (answered && !answered.done));
    this._chapterWait = waiting ? this._chapterKey() : null;
    if (waiting) activeChapter = this.data.chapter;
    let trailHold = 'none';
    const trailPrevId = this._lastActiveChapterId;
    if (!waiting && mode === 1 && !this._afterEndingChapter && !this.data.isPreview && trailPrevId != null && String(trailPrevId) !== String(activeChapter.id)) {
      const prevCard = trailCards.find((c) => c && c.id != null && String(c.id) === String(trailPrevId));
      const trailRead = Object.assign({}, storyResume.read(this._runSessionScope()).trails, this._chapterTrailRead);
      trailHold = chapterTrail.trailState(prevCard, nodes, trailRead, this._trailDoneAtLoad);
      if (trailHold !== 'none') { this._chapterTrailNext = activeChapter; activeChapter = this._chapterFromCard(prevCard); } else if (this._dice && !lastQuiz && this._wayHold(prevCard)) { trailHold = 'hold'; this._chapterTrailNext = activeChapter; activeChapter = this._chapterFromCard(prevCard); }
    }
    const gap = !waiting && trailHold === 'none' && mode === 1 && !this._afterEndingChapter && !this.data.isPreview
      && chapterTrail.gapBefore(trailCards, activeChapter.id, Object.assign({}, storyResume.read(this._runSessionScope()).trails, this._chapterTrailRead), nodes);
    if (gap) { this._chapterTrailNext = activeChapter; activeChapter = this._chapterFromCard(gap); } else if (trailHold === 'none') this._chapterTrailNext = null;   // 业主 12-14:无站章先读
    this._lastActiveChapterId = activeChapter.id;
    const cursor = this._chapterReadCursor;
    if (cursor) {
      const history = this._currentCompletedHistory();
      const picked = trailCards.find(c => String(c.id) === String(cursor.id));
      if (this._isPlayAccountCurrent() && cursor.key === this._sessionKey()
          && cursor.sessionId === String((this._routeState || {}).sessionId || '')
          && (!cursor.historyKey || history && cursor.historyKey === playHistory.key(history)
            && cursor.configVersion === history.configVersion)
          && (picked && history && history.chapters.some(chapter => chapter.id === String(picked.id))
            || chapterTrail.chapterReadState(picked, nodes, this._historyNodes) !== 'locked')) {
        // 同局进度可能在回看时推进。保留眼前的旧章，退出时回到最新可玩章。
        if (mode === 1 && this.data.dice?.on && nextFull && activeChapter.id != null
            && String(activeChapter.id) === String(nextFull.chapterId)) cursor.liveId = activeChapter.id;
        activeChapter = this._chapterFromCard(picked);
      }
      else { this.finishChapterVideo(null, false); this._chapterReadCursor = null; this.setData({ chapterFull: false }); }
    }
    let chapterChanged = this.data.chapterFull && String(activeChapter.id) !== String(this.data.chapter.id);
    if (!this._chapterReadCursor && trailHold === 'hold' && this.data.chapterFull && this._chapterTrailShownId !== String(activeChapter.id)) {
      chapterChanged = true;   // 收尾第一次到手:重铺一次本章
      this._chapterTrailShownId = String(activeChapter.id);
    }
    // 真的换到下一章(走完本章最后一站):先放章末溶解,data.chapter 留在本章直到溶解放完,再换章、起骑行 / 章节门
    const dissolveTo = chapterChanged && !this._chapterReadCursor && String(activeChapter.id) !== String(this.data.chapter.id) ? activeChapter : null;
    const source = dissolveTo && !this.data.carol && this._chapterKey();
    const merchantCount = new Set(visibleNodes.filter((node) => Number(node.merchantId) > 0)
      .map((node) => String(node.merchantId))).size; const perkOnlyTopic = perkOnlyOf(mode, visibleNodes, this._serverPerkOnly); const merchantDoneCount = new Set(visibleNodes.filter((node) => Number(node.merchantId) > 0 && node.done).map((node) => String(node.merchantId))).size; // x-fix2 P-3:「我的权益」按商家数,与卡包头同口径
    // 卡包只拆一次:本局拆过的,重进直接落定发好的牌,不再每次重放撕包(实走 B11)
    if (mode === 2 && !this.data.packOpen && !this.data.isPreview && storyResume.read(this._runSessionScope()).packOpened) {
      this.setData({ packOpen: true, headIn: true });
    }
    const heroNode = this.data.hero.show && this.data.hero.node
      && nodes.find((node) => String(node.nodeId) === String(this.data.hero.node.nodeId));
    this._nextGo(nextNode, this._quizNodes(nodes), true);   // 要改写的先写上,不用改写的等下一站换好了再清,中间不露旧名字
    this.setData({ fmNodes, fmPolyline, fmPlayer, fmCenter, nextNode, storyDistText, storyThoughts, chapter: dissolveTo ? this.data.chapter : activeChapter, allDone, doneCount,
      'hero.node': heroNode ? Object.assign({}, seatTiles.find((tile) => String(tile.nodeId) === String(heroNode.nodeId)), this._heroView(heroNode)) : this.data.hero.node,
      remainingGameCount: nodes.filter((node) => node.hasTemplate && (mode === 2 && Number(node.merchantId) > 0
        ? node.hasGame && !node.gameDone : !node.done)).length, canContinueGames,
      total: visibleNodes.length, merchantCount, merchantDoneCount, perkOnlyTopic, evidenceCount: evidenceKit.evidenceCards(nodes).length, seatTiles, ringSegs, searchPlaces }, () => { if (this._bagAgain) this._bagAgain(); this._nextGo(this.data.nextNode, this._quizNodes(this.data.nodes || [])); wx.nextTick(() => packDetail.ensure(this)); /* 细节打磨 S4:卡包流光 / 悬浮 */
      if (source && (this._playDisposed || this._chapterReadCursor || !this.data.chapterFull || source !== this._chapterKey() || String(this._lastActiveChapterId) !== String(dissolveTo.id))) return;
      if (source && this._chapterBlocked()) { this._lastActiveChapterId = from; this._chapterWait = source; }
      else if (dissolveTo) chapterDissolve.run(this, () => this._withLookTransition(() => this.setData({ chapter: dissolveTo }, () => this.openChapterFull()))); else if (chapterChanged) this.openChapterFull(); this._refreshNavRim(); if (this._flowSync) this._flowSync(); if (this._finishTrailWait) this.openFinish();
      wx.nextTick(() => this._measureDeal());   // 布局落定后才量得到瓦片/卡包的真实矩形
      // 探店日:核销完最后一家回到本页(onShow 重拉)时自动弹结算 —— 只认 allDone 上升沿,
      // 重进一个早已完成的主题不重放仪式。经典定向有自己的 completed→openFinish 链,不走这里。
      if (!allDone && nodes.length) this._passNew = true;   // 这次进来以后才走完的:护照从飞进来开始演(utils/any-pass.js)
      if (mode === 2 && !this.data.isPreview) {
        if (!allDone || canContinueGames) { this._sawIncomplete = true; }
        else if (this._sawIncomplete && !this._finCelebrated) {
          this._finCelebrated = true;
          this._fxTimers = (this._fxTimers || []).concat(setTimeout(() => { if (!this._playDisposed) this.openFinish(); }, 400));   // L01-094 进 _fxTimers,卸载一并清
        }
      }
    });
    // L01-030:手记只在打开着时重算;关着时 openJournal 打开那一刻会重算
    if (this.data.showJournal) this.buildJournal();
  },

  /** 章节卡 → 本页 chapter 对象(rebuild 换章与 P-29 停在上一章共用) */
  _chapterFromCard(card) {
    const history = this._currentCompletedHistory();
    if (this._chapterReadCursor && history) {
      card = history.chapters.find(chapter => chapter.id === String(card.id)) || card;
    }
    return {
      id: card.id,
      complete: card.history === true || chapterTrail.chapterReadState(card, this.data.nodes, this._historyNodes) === 'completed',
      opening: card.opening === true,
      idxLabel: card.meta,
      name: card.title,
      description: card.description || card.sub || '',
      cover: this._coverOf(card.cover || '', this.data.topicCover),
      mileage: card.mileage || '',
      timeText: card.timeText || '',
      blocks: card.blocks || null,
      corridorBeats: card.corridorBeats || card.corridor_beats || null,
      faceDownRitual: card.faceDownRitual || card.face_down_ritual || null,
      audioUrl: card.audioUrl || '',
      videoUrl: secureOwnMedia(card.videoUrl), videoPosterUrl: secureOwnMedia(card.videoPosterUrl),
      atmospherePreset: normalizeAtmosphere(this._themePalette(card.atmospherePreset)),
      atmosphereClass: atmosphereClass(this._themePalette(card.atmospherePreset)) + this._chapterTime((this.data.chapterCards || []).indexOf(card)),
    };
  },
  _nodeById(id) { return this.data.nodes.find((n) => n.nodeId === id); },
  // 历史回看专用查找:只在手记/剧情全文里用,不并入可玩 nodes(不给任何操作入口)。
  _historyNodeById(id) {
    if (this._completedHistory && !this._currentCompletedHistory()) return undefined;
    return (this._historyNodes || []).find((n) => String(n.nodeId) === String(id));
  },
  _currentCompletedHistory() {
    const history = this._completedHistory;
    const config = precisePlayId((this._routeState || {}).configVersion);
    return history && this._isPlayAccountCurrent()
      && playHistory.key(history) === playHistory.key(playHistory.scope(this._boundPlayOwner(), this.data.activityId, this.data.topicId, (this._routeState || {}).sessionId))
      && (!config || config === history.configVersion) ? history : null;
  },
  _discardCompletedHistory() {
    if (typeof this._clearDiceHistoryReview === 'function') this._clearDiceHistoryReview();
    const cursor = this._chapterReadCursor;
    this._completedHistory = null;
    this._historyNodes = [];
    this._precedingHistoryInput = null;
    if (cursor && cursor.historyKey) {
      this.finishChapterVideo(null, false);
      this._chapterReadCursor = null;
      const live = (this.data.chapterCards || []).find(card => !card.history && String(card.id) === String(cursor.liveId));
      this.setData({ chapterFull: false, chapter: live ? this._chapterFromCard(live) : { blocks: [], description: '' } });
    }
  },
  _loadCompletedHistory(configVersion, later) {
    if (typeof this._clearDiceHistoryReview === 'function') this._clearDiceHistoryReview();
    const generation = this._historyReadGeneration = (this._historyReadGeneration || 0) + 1;
    this._historyReadAttempted = true;
    if (!this._isPlayAccountCurrent() || this._themeHidden || this.data.isPreview || this.data.isMock) return Promise.resolve(false);
    const target = playHistory.scope(this._boundPlayOwner(), this.data.activityId, this.data.topicId, (this._routeState || {}).sessionId);
    if (!target) return Promise.resolve(false);
    const scopeKey = playHistory.key(target), loadEpoch = this._playLoadEpoch;
    const routeConfig = precisePlayId((this._routeState || {}).configVersion);
    if (configVersion != null && !precisePlayId(configVersion)) return Promise.resolve(false);
    const expectedConfig = precisePlayId(configVersion) || routeConfig || (this._historyConfigPin && this._historyConfigPin.key === scopeKey ? this._historyConfigPin.version : '');
    if (this._historyConfigPin && this._historyConfigPin.key === scopeKey && this._historyConfigPin.version !== expectedConfig) return Promise.resolve(false);
    const current = () => this._isPlayAccountCurrent() && !this._themeHidden
      && generation === this._historyReadGeneration && loadEpoch === this._playLoadEpoch
      && routeConfig === precisePlayId((this._routeState || {}).configVersion)
      && scopeKey === playHistory.key(playHistory.scope(this._boundPlayOwner(), this.data.activityId, this.data.topicId, (this._routeState || {}).sessionId));
    const reviewScope = this._reviewScope, pin = this._historyConfigPin;
    const login = this._capturePlayLoginContext().generation, version = this._routeState.version;
    const online = () => diceLead.active(this.data) && diceLead.current(this) && !xmasPlay.isCarol(this.data.topicId);
    const started = !!reviewScope && online() && Number.isSafeInteger(version) && version >= 0
      && pin && pin.key === scopeKey && pin.version === expectedConfig && (configVersion == null || configVersion === pin.version);
    if (diceLead.active(this.data) && this.data.dice.cards) this._diceSet({ cards: diceLead.cards(this) });
    const reviewCurrent = () => started && pin === this._historyConfigPin && current() && online() && reviewScope === this._reviewScope
      && login != null && login === this._capturePlayLoginContext().generation && version === this._routeState.version;
    return req('/api/play/history', 'GET', { activityId: target.activityId, topicId: target.topicId, routeSessionId: target.routeSessionId }, undefined, true, later).then(response => {
      if (!current()) return false;
      const body = response.data;
      const trusted = !!(reviewCurrent() && response.code == 200 && !response.offlineCopy && !response.obsolete
        && !response.netFail && !response.httpFail && body && typeof body === 'object' && !body.offlineCopy
        && !('savedAt' in body) && body.routeSessionId === target.routeSessionId && body.activityId === target.activityId
        && body.topicId === target.topicId && expectedConfig && body.configVersion === expectedConfig
        && (!routeConfig || routeConfig === expectedConfig) && typeof this._bindDiceHistoryReview === 'function');
      const history = response.code == 200 && playHistory.project(body, target, expectedConfig, {
        trusted, current: () => reviewCurrent() && history === this._currentCompletedHistory(),
        project: row => diceLead.projection(row, null, true),
      });
      if (!history) { this._discardCompletedHistory(); return false; }
      if (!diceLead.active(this.data)) this._historyConfigPin = { key: scopeKey, version: history.configVersion };
      this._completedHistory = history;
      this._historyNodes = history.nodes;
      if (typeof this._bindDiceHistoryReview === 'function' && diceLead.active(this.data)) {
        this._bindDiceHistoryReview(response.data, history, { trusted: trusted && reviewScope === this._reviewScope });
      }
      const cards = this.data.chapterCards || [];
      const missing = history.chapters.filter(chapter => !cards.some(card => String(card.id) === chapter.id));
      if (missing.length) this.setData({ chapterCards: cards.concat(missing) });
      // Prepared for the approved continuous-history renderer; keep live paragraph indexes/bookmarks unchanged.
      // L01-091:只记下输入,渲染器要用时再算(_precedingHistoryParas()),每次读历史不再白算一遍
      this._precedingHistoryInput = { history, chapterId: (this.data.chapter || {}).id, cards };
      if (this.data.showJournal) this.buildJournal();   // L01-030
      if (this.data.chapterFull && diceLead.active(this.data) && !this._chapterReadCursor && !this._afterEndingChapter) {
        this._syncPrior(false); this._leadLay();
      }
      if (this.data.chapterFull && this._chapterReadCursor && !this._afterEndingChapter) {
        const card = this.data.chapterCards.find(card => String(card.id) === String(this._chapterReadCursor.id));
        if (card) this.setData({ chapter: this._chapterFromCard(card) });
        this.openChapterFull();
      }
      return true;
    }).catch(() => false);
  },
  /** 章末那行写的站名(只在开了掷骰的主题里),跟正文用同一份站(utils/story-tap.js nextGo) */
  _nextGo(nextNode, nodes, keep) {
    if (!this.data.dice || !this.data.dice.on) return;
    const go = nextGo(Object.assign({}, this.data, { nextNode }), nodes, this._routeState.routeMode === 'BRANCH_GRAPH');
    if ((go || !keep) && go !== (this.data.dice.go || '')) this.setData({ 'dice.go': go });
  },
  computeNext(nodes, pts) {
    pts = pts || [];
    const mode = this.data.mode;
    const undone = nodes.map((x, i) => ({ x, i })).filter((o) => !o.x.done && !o.x.paused);
    if (!undone.length) return null;
    let pick = undone[0], reason = '';
    if (mode === 1) {
      const state = this._routeState;
      const next = this._hasGenericProofFlow() && state.routeMode === 'LINEAR'
        ? state.status === 'ACTIVE' && nodes.find(node =>
          [state.recommendedNodeId, state.currentNodeId].some(id => id != null && String(id) === String(node.nodeId))
          && state.nodeStates[String(node.nodeId)] === 'PLAYABLE')
        : resolveNextRouteNode(nodes, state);
      if (!next) return null;
      pick = { x: next, i: nodes.findIndex((node) => node && String(node.nodeId) === String(next.nodeId)) };
    } else {
      // P0 推荐条(纯前端加权):距离 × 营业时间窗 × 顺路;正常行走态始终只给第一推荐。P-37:玩法做完只等核销的店不当「下一站」,全都只等核销时不推荐。
      const pending = undone.filter((o) => !o.x.gameDone); if (!pending.length) return null; const scored = this.scoreCandidates(nodes, pts, pending);
      pick = scored[0]; reason = pick.reason;
    }
    const x = pick.x, pt = pts[pick.i] || null;
    return {
      nodeId: x.nodeId, num: x.num, name: x.name, imgUrl: x.imgUrl,
      metaText: mode === 2 && reason ? reason
        : (x.address ? (x.address + (this.data.gpsOk ? '' : ' · 到现场打卡')) : (x.addressHidden ? '解开上一站后显示地址' : '点开看看这一站')),
      _pt: pt
    };
  },

  // P0 推荐评分收口到 utils/play-recommend(已单测);此处只喂 GPS 与当前分钟数
  scoreCandidates(nodes, pts, undone) {
    const now = chinaParts(Date.now());
    return recommend.scoreCandidates(nodes, pts, undone, this._loc, now.hours * 60 + now.minutes);
  },

  // 营业时间窗:解析 "HH:mm-HH:mm";解析不出返回 null(不加不减)。逻辑收口到 utils/geo(已单测),此处只喂当前分钟数。

  // ---------- 卡堆半屏(mode2 决策层):居中标题 + 圆角候选行 + 推荐状态 ----------
  // 距离展示文本(卡堆行大字用,如 "320m"/"1.2km");与 scoreCandidates 内部的中文 reason 文案互不影响、各自独立格式化
  _distText(node) {
    if (!node.lat || !node.lng || !this._loc || (typeof this._deskStart === 'function' && this._deskStart())) return '';   // routes16 真机:桌面完成不在现场,左上角 / 地点卡不写「150.3 公里」
    return geo.distanceText(this.haversine(this._loc.latitude, this._loc.longitude, node.lat, node.lng));
  },
  // 章节色:现有 buildJournal 里没有独立的按 chapterId 取色表(labelCol/bodyCol 走的是完成度沉降色阶),
  // 故卡堆左条统一按 chapterId 哈希一个稳定色;chapterId 缺失时同一套哈希兜底,保证同章节颜色一致。
  /** 「看看别家」:完整地点列表就是卡包(seatTiles 覆盖全部 nodes),关掉半屏就回到它。
   *  2026-09-22 地点卡层删除后两个模式合成同一条路 —— 两个选点面并存只会让人问「这两个有什么区别」。 */
  openPoiFromSheet() {
    this.setData({ 'sheet.show': false, packOpen: true });
  },
  /** ③ 的门店核销码必须经过 merchant 页的单店授权写入+回读闸。 */
  openMerchantFromSheet() {
    const node = this.data.sheet && this.data.sheet.node;
    if (!node || node.nodeId == null) return;
    this.setData({ 'sheet.show': false }, () => {
      wx.navigateTo({ url: '/pages/play/merchant/index?nodeId=' + node.nodeId });
    });
  },
  // 结局层关闭(删卡堆时被误伤,门禁抓回):看完故事要能回到原页
  closeEnding() {
    this._endingEpoch = (this._endingEpoch || 0) + 1;
    this.setData({ 'ending.show': false });
  },
  // ---------- 定位 ----------
  // 游戏可玩且含待完成地点时进页说明用途，拒绝后仍可从原入口重试。
  requestPlayLocation() {
    if (!this._isPlayAccountCurrent() || this._themeHidden || this.data.isPreview || this.data.isMock || this.data.gpsOk || this._locationRequesting || this._locationAskedOnce()) return;   // a1-v3-21
    if (this._castHolds && this._castHolds()) { this._castDeferLocation = true; return; }   // 角色 Cast v1:起名 / 人物表结束后再问定位 一局只问一次
    const that = this;
    // 与加载代际分开；切后台会作废尚未完成的定位回调。
    const epoch = this._playLocationEpoch = (this._playLocationEpoch || 0) + 1;
    const sessionKey = this._sessionKey();
    const current = () => that._isPlayAccountCurrent() && epoch === that._playLocationEpoch
      && !that._themeHidden && sessionKey === that._sessionKey();
    const unavailable = (hint) => {
      if (!current()) return;
      that._locationRequesting = false;
      that._pendingStart = null;
      that.setData({ gpsOk: false, gpsHint: hint });
    };
    this._locationRequesting = true; this._locWait = epoch;
    this.setData({ gpsHint: '正在请求定位…' });
    this._locPrimerEpoch = epoch;   // r17 L23 c7-P2-6:说明弹窗还没回答
    cyModal.show({
      title: '开启定位',
      content: this._locAsk().content,   // N3 一句理由;12-14 圣诞颂歌不提第一站、不扫码
      confirmText: '开启定位',
      cancelText: this._locAsk().cancel,
      success(result) {
        if (that._locPrimerEpoch === epoch) that._locPrimerEpoch = null;
        if (!current()) { that._lateLocAnswer(result, epoch, sessionKey); return; } that._locWait = 0; that._locConsent = !!result.confirm;   // z53
        if (!result.confirm) {
          const resume = that._pendingStart; unavailable(that._hasStationCodes() ? '定位未开启 · 可扫码完成到达' : '定位未开启');
          that._playLocationDeclined = true; that._loc = null; that._switchAsk = '';
          storyResume.patch(that._runSessionScope(), { locationDeclined: true });
          that._stopTracking(); that._scanInstead(); if (resume && that._declinedDesk) that._declinedDesk(resume);   // z53 Q110g
          return;
        }
        that._playLocationDeclined = false; if (that._switchAgreed) that._switchAgreed();   // r17g:从哪一行点进来就只开哪一行
        wx.getLocation({
          type: 'gcj02', isHighAccuracy: true,
          success(loc) {
            if (!current()) return;
            that._loc = arrivalReading.stamp({ longitude: loc.longitude, latitude: loc.latitude, accuracy: loc.accuracy }); that._updateNear();
            that._locationRequesting = false;
            that.setData({ gpsOk: true, gpsHint: Number(that.data.mode) === 1 ? '定位已开启 · 后面各站不用再定位' : '定位已开启' }, () => {
              if (!current()) return;
              that._noteLocAccuracy(loc.accuracy);
              that.rebuild();
              if (current()) that.watchLocation();
              if (current()) that._runPendingStart();   // 授权后接着做刚才被拦下的开局动作
            });
          },
          fail(err) { unavailable(that._hasStationCodes() ? '定位未开启 · 可扫码完成到达' : '定位未开启'); that._locationGuide(err); }
        });
      },
      fail() { that._locAsked = false; unavailable(that._hasStationCodes() ? '定位暂不可用 · 可扫码完成到达' : '定位暂不可用'); }
    });
  },
  /** 定位精度提示:只在「不足/恢复」翻转时 setData,不随每次定位回调刷新 */
  _noteLocAccuracy(accuracy) {
    // r17 L23 c7-P2-4:开局后不再提示精度;路线没有站点码就不写「可扫码」
    const f = (k) => typeof this[k] !== 'function' || this[k](), ctx = { startNeeded: f('_startLocationNeeded'), hasCodes: f('_hasStationCodes'), mode: this.data.mode };
    const low = playAccuracy.lowWithHysteresis(!!this.data.gpsLowAcc, accuracy) && ctx.startNeeded;   // r17-L33 滞回(高楼间不每秒翻)
    if (low === !!this.data.gpsLowAcc) return;
    this.setData({ gpsLowAcc: low, gpsHint: playAccuracy.accuracyHint(low, ctx) });
  },
  /* 第九轮 m2 第 1 项:我走过的路(亮线 + 光晕),只在地图露出、页面在前台时推给地图 */
  _playTrail() {
    // L01-020:按「主题/场次 + 本局」分键。本局是路线局;没有路线局时用这一局的 runKey。
    // 局号未定只记在内存里,不读只按主题/场次留下的线。本机副本超过 24 小时就丢。
    const runId = String(precisePlayId((this._routeState || {}).sessionId) || this._serverRunKey || '');
    const key = runId ? this._sessionKey() + '#' + runId : '';
    if (this._trail && this._trail.key === key) return this._trail;
    const previous = this._trail;
    const carried = previous && !previous.key ? previous.points() : null;
    if (previous && previous.key) previous.persist();
    this._trail = key ? createPlayTrail(wx, key) : createPlayTrail(null, '');
    if (key) {
      const started = this._trail.startedAt();
      if (started && Date.now() - started > PLAY_TRAIL_TTL_MS) this._trail.clear();
    }
    if (carried) carried.forEach((p) => this._trail.note({ latitude: p.lat, longitude: p.lng }));
    if (previous && !this._themeHidden && !this._playDisposed) {
      const visible = this._trailVisible();
      this.setData({ fmTrail: visible ? this._trail.lines().concat(this._teamTrailLines ? this._teamTrailLines() : []) : [] });
    }
    return this._trail;
  },
  _noteMyTrail(loc) {
    if (this.data.isPreview || this.data.isMock || this.data.trailOff) return;
    if (this._playTrail().note(loc)) { this._flushTrail(false); this._carolTick(); }
  },
  _trailVisible() {
    // r17-L21(c5 P1-4):只在真有地图露出时发——大地图 / 导航态 / 左上角雷达是原生地图(不是烘好的图、不是圣诞颂歌)。
    // 原来读正文(chapterFull)也算可见,读着读着每 3s 把整条轨迹发一遍,地图根本不在屏上;雷达展开时 _setNav 强制补发一次。
    const d = this.data;
    return !!(d.storyMap || (d.nav && d.nav.active) || (d.navMap && !d.radarImg && !d.carol));
  },
  _flushTrail(force) {
    if (!(this._themeHidden || this._playDisposed)) this._playTrail();
    if (this._themeHidden || this._playDisposed || !this._trail) return;
    if (!force && !this._trailVisible()) return;
    const now = Date.now();
    if (!force && this._trailAt && now - this._trailAt < 3000) return;
    this._trailAt = now;
    this.setData({ fmTrail: this._trail.lines().concat(this._teamTrailLines ? this._teamTrailLines() : []) });
  },
  /* 第九轮 m2 第 2 项:同场队伍路线。只有场次局(activityId>0)才有「同一场」;预览、演示、自玩都不碰。 */
  _teamTrailEligible() {
    return !!(Number(this.data.activityId) > 0 && !this.data.isPreview && !this.data.isMock);
  },
  _ensureTeamTrail() {
    if (!this._teamTrailEligible()) return null;
    const aid = String(this.data.activityId);
    if (this._teamTrail && this._teamTrailAid === aid) return this._teamTrail;
    if (this._teamTrail) this._teamTrail.pause();
    this._teamTrailAid = aid;
    this._teamTrail = teamTrailKit.createTeamTrail({
      activityId: aid,
      api: {
        state: (data) => req('/api/team/trail/state', 'GET', data, undefined, true),
        // 后端是 @RequestBody:必须发 JSON(默认 POST 是表单编码,rig 实测 500)
        consent: (data) => req('/api/team/trail/consent', 'POST', data, { 'content-type': 'application/json' }, true),
        sync: (data) => req('/api/team/trail/sync', 'POST', data, { 'content-type': 'application/json' }, true),
      },
      readPoints: () => this._playTrail().points(),
      done: () => (this.data.nodes || []).filter((n) => n && n.done).length,
      onTeams: (teams) => this._applyTeams(teams),
    });
    this._teamTrailReady = this._teamTrail.load();
    return this._teamTrail;
  },
  /** 开局前本人表态:还没表过态就先弹,开始按钮把表态和开局一起落下 */
  _teamConsentGate(next) {
    const tt = this._ensureTeamTrail();
    if (!tt) return false;
    const st = tt.state();
    if (!st.available || st.decided || this._teamConsentAsked) return false;
    this._teamConsentAsked = true;
    this._teamConsentNext = next || null;
    // L01-039(业主 2026-11-24 默认 A):开关一律默认关闭,不沿用服务端的 share 默认;玩家自己打开才分享
    this.setData({ teamConsent: { show: true, share: false } });
    return true;
  },
  closeTeamConsent() {
    this._teamConsentAsked = false; this._teamConsentNext = null;
    this.setData({ 'teamConsent.show': false });
  },
  onTeamConsentSwitch() { this.setData({ 'teamConsent.share': !this.data.teamConsent.share }); },
  onTeamConsentStart() {
    const share = !!this.data.teamConsent.share;
    const next = this._teamConsentNext; this._teamConsentNext = null;
    this.setData({ 'teamConsent.show': false });
    const tt = this._teamTrail;
    // 只有服务端确认了「分享」才开始轮询;选了关或没确认成「关」,都不上传
    if (tt) tt.consent(share).then((st) => { if (st.ok && st.share && this.data.gpsOk) tt.start(); if (!st.share) { tt.pause(); this._applyTeams([]); } });
    if (typeof next === 'function') next();
  },
  _startTeamTrail() {
    const tt = this._ensureTeamTrail();
    if (!tt) return;
    Promise.resolve(this._teamTrailReady).then(() => {
      if (this._themeHidden || this._playDisposed || this._teamTrail !== tt) return;
      if (this._teamConsentGate(null)) return;
      tt.start();
    });
  },
  _endTeamTrail() {
    if (this._teamTrail) this._teamTrail.finish();
    this._applyTeams([]);
  },
  _applyTeams(teams) {
    this._teams = Array.isArray(teams) ? teams : [];
    const pins = teamTrailKit.teamPins(this._teams);
    const rail = this._teams.map((t) => ({ key: t.key, img: t.avatar, color: t.color, name: t.name, initial: t.avatar ? '' : teamTrailKit.initialOf(t.name) }));
    const follow = this.data.teamFollowKey && this._teams.find((t) => t.key === this.data.teamFollowKey);
    if (this._themeHidden) { this._teamPatchPending = true; return; }
    this.setData({ fmTeamPins: pins, teamRail: rail, teamFollowKey: follow ? follow.key : '' });
    if (follow && this.data.storyMap) this.setData({ storyMapCenter: { lat: follow.last.latitude, lng: follow.last.longitude } });
    this._flushTrail(true);
  },
  _teamTrailLines() { return teamTrailKit.teamLines(this._teams || []); },
  /** 右侧一排:点一队,地图跟着这一队;再点一次取消 */
  onTeamRailTap(e) {
    const key = e && e.currentTarget && e.currentTarget.dataset ? String(e.currentTarget.dataset.key || '') : '';
    const team = (this._teams || []).find((t) => t.key === key);
    if (!team || this.data.teamFollowKey === key) { this.setData({ teamFollowKey: '' }); return; }
    this.setData({ teamFollowKey: key, storyMapCenter: { lat: team.last.latitude, lng: team.last.longitude } });
  },
  watchLocation() {
    const that = this;
    if (!this._isPlayAccountCurrent() || this._themeHidden || this._playLocationDeclined) { this._stopTracking(); return; }
    if (this._watching || (this._switchesOff && this._switchesOff())) return; // 同一持有者不重复注册监听;两行都关着不持续读(r17g)
    this._watching = true;
    const epoch = this._playLocationEpoch || 0;
    const sessionKey = this._sessionKey();
    const trackingKey = this._trackKey() + ':' + (++playLocationOwnerSequence);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (that._releasePlayTracking === release) {
        that._releasePlayTracking = null;
        that._playTrackingKey = null;
        that._watching = false;
        if (that._playLocationHandler) {
          try { wx.offLocationChange(that._playLocationHandler); } catch (e) {}
          that._playLocationHandler = null;
        }
        if (typeof that._stopLocationHealth === 'function') that._stopLocationHealth();
      }
      bgTracker.release(trackingKey);
    };
    this._playTrackingKey = trackingKey;
    this._releasePlayTracking = release;
    const current = () => that._releasePlayTracking === release && that._isPlayAccountCurrent()
      && !that._themeHidden && epoch === (that._playLocationEpoch || 0) && sessionKey === that._sessionKey();
    if (this._playLocationHandler) {
      try { wx.offLocationChange(this._playLocationHandler); } catch (e) {}
      this._playLocationHandler = null;
    }
    bgTracker.acquire(trackingKey, {
      foregroundOnly: true,
      fail() {
        if (!current()) { release(); return; }
        release();
        that.setData({ gpsOk: false, gpsHint: that._hasStationCodes() ? '定位未开启，可扫码到达' : '定位未开启' });
      },
      success() {
        if (!current() || !that._watching) { release(); return; }
        that._playLocationHandler = (loc) => {
          if (!current() || !that._watching) { release(); return; }
          that._loc = arrivalReading.stamp({ longitude: loc.longitude, latitude: loc.latitude, accuracy: loc.accuracy });
          if (typeof that._onLocationAlive === 'function') that._onLocationAlive();
          that._noteLocAccuracy(loc.accuracy); if (typeof that._huSample === 'function') that._huSample(loc);   // r17-L16 §8 抬头安全层:读速度
          if (typeof that._noteMyTrail === 'function') that._noteMyTrail(loc);
          if (typeof that._onWalkingLocation === 'function') that._onWalkingLocation(loc);
          if (typeof that._onFlowLocation === 'function') that._onFlowLocation();   // xfer FLOW:罗盘针 / 到了 / 边走边听读数,读同一份定位
          /* R11 g1(j4 F7):「下一站 · Xm」与罗盘距离跟着走 —— 以前只在 rebuild 时算一次,走到站上还写着出发时的距离。
             文字没变就不 setData(取整到米 / 0.1km,每 tick 比一次很便宜)。 */
          if (that.data.nextNode) {
            const distText = that._distText(that.data.nextNode);
            if (distText !== that.data.storyDistText) that.setData({ storyDistText: distText });
          }
          if (typeof that._refreshSheetFacts === 'function') that._refreshSheetFacts();   // f-play:开着的地点卡距离 / 步行跟着走
          // S2 陪伴态:仅 nav.active 时才把玩家位置回灌地图(箭头需要跟着走)+ 刷新剩余距离/途中气泡阈值
          // 性能:回灌地图会触发 free-map 全量 _rebuild(重画节点+circles+箭头),GPS 每 1-3s 一次太频繁,
          // 节流成"移动 ≥5 米才回灌";nav.remainM/气泡阈值仍每 tick 刷(便宜,不受影响)。
          if (that.data.nav.active || that.data.chapterFull || that.data.storyMap) {
            const moved = (that._lastNavPushLat == null) ? Infinity
              : that.haversine(that._lastNavPushLat, that._lastNavPushLng, that._loc.latitude, that._loc.longitude);
            if (moved >= 5) {
              that.setData({ fmPlayer: { lat: that._loc.latitude, lng: that._loc.longitude } });
              that._lastNavPushLat = that._loc.latitude;
              that._lastNavPushLng = that._loc.longitude;
            }
            if (that.data.nav.active) that._updateNav(that._loc);
          }
          that._updateNear();   // routes16 五轮:50 米「我已到达」点亮抽成 _updateNear,一次性取位(首次读数 / 重新定位 / 开局重取)也调
        };
        wx.onLocationChange(that._playLocationHandler); if (typeof that._startLocationHealth === 'function') that._startLocationHealth();   // r17 L23 c7-P2-3:失效回调 + 60 秒看门狗
        if (typeof that._startTeamTrail === 'function') that._startTeamTrail();
      }
    });
  },
  // ---------- P1 俱乐部带领(轮询 + 队长控) ----------
  loadTeamProgress() {
    const that = this;
    const progressContext = this._leadOperationContext();
    const options = arguments[0];
    // 返回 promise:true=本次成功(或被更新的响应顶替,不算失败),false=失败 —— 轮询器据此退避
    if (this._playDisposed || !this._isPlayAccountCurrent() || this._themeHidden || !this.data.activityId || this.data.isPreview || this.data.isMock) return Promise.resolve(true);
    const memberId = app.getUserID && app.getUserID();
    const activityId = this.data.activityId;
    const lifecycleEpoch = this._leadLifecycleEpoch || 0;
    const requestEpoch = (this._leadProgressEpoch || 0) + 1;
    this._leadProgressEpoch = requestEpoch;
    const explicitAuditToken = options && options.unlockAuditToken;
    const unlockAuditToken = explicitAuditToken != null
      ? explicitAuditToken
      : (this._leadUnlockChecking ? this._leadUnlockAuditToken : null);
    const claimResponse = () => {
      if (that._playDisposed || that._themeHidden || memberId !== (app.getUserID && app.getUserID()) || activityId !== that.data.activityId) return false;
      // 只拒绝比「已落地」结果更旧的响应，不能以「最新已发起」为准。
      // 否则当 GET 持续慢于 4s 轮询间隔时，每个响应都会被下一请求提前作废而永不刷新。
      if (!that._isLeadOperationContextCurrent(progressContext, false) || that._themeHidden || lifecycleEpoch !== (that._leadLifecycleEpoch || 0)) return false;
      if (requestEpoch < (that._leadProgressAppliedEpoch || 0)) return false;
      that._leadProgressAppliedEpoch = requestEpoch;
      return true;
    };
    const markLeadLoadFailure = () => {
      if (claimResponse()) that.setData({ leadLoadError: true });
      return false;
    };
    // F-W1-10:4 秒轮询的读取失败只落到 leadLoadError,不再每轮弹后端 toast(如换号后的「无权查看本场队伍进度」)。
    return req('/api/club/lead/team-progress', 'GET', { activityId: this.data.activityId }, undefined, true).then((res) => {
      // 轮询、手动重试和放行后对账可能并发；旧响应不得覆盖较新的章节真相。
      if (!claimResponse()) return true;
      if (!(res.code == 200 || res.code == '200') || !res.data) {
        that.setData({ leadLoadError: true });
        return false;
      }
      const d = res.data;
      const auditIntent = that._leadUnlockIntent;
      const unlockAuditDone = unlockAuditToken != null && unlockAuditToken === that._leadUnlockAuditToken
        && auditIntent && auditIntent.auditToken === unlockAuditToken
        && that._isLeadOperationContextCurrent(auditIntent.context, false);
      if (unlockAuditDone && that._leadUnlockIntents[auditIntent.key] === auditIntent) {
        delete that._leadUnlockIntents[auditIntent.key];
        that._leadUnlockIntent = null;
      }
      if (!d.exists) {
        if (unlockAuditDone) that._leadUnlockChecking = false;
        that._leadUnlockPending = unlockAuditDone ? false : !!that._leadUnlockChecking;
        that.setData({
          'lead.exists': false,
          leadLoadError: false,
        });
        that._stopLeadPoll();
        return true;
      }
      // 广播变化时轻提示(一次)
      if (d.broadcast && d.broadcast !== that._lastBroadcast) {
        that._lastBroadcast = d.broadcast;
        that.diegetic('队长：' + d.broadcast);
      }
      const openedWhileWaiting = Number(d.status) === 2
        && Number(that.data.lead.status) !== 2 && that._playable === false;
      const prevLead = that.data.lead;
      const nextLead = {
        exists: true, status: d.status || 1, isLeader: !!d.isLeader, freeEntry: d.freeEntry === true,
        arrived: d.arrived || 0, total: d.total || 0, meArrived: !!d.meArrived,
        chapterName: d.chapterName || '', currentChapterId: d.currentChapterId, nextChapterId: d.nextChapterId, broadcast: d.broadcast || '', directorRun: d.directorRun === true, ended: d.sessionEnded === true,
        members: (d.members || []).slice(0, 8),
        // P-23:只发给队长 —— 谁在罗盘站读取失败两次、等着放行
        skipRequests: that._leadSkipRequests(d.skipRequests),
      };
      // 性能(2026-11-21):4 秒一轮的轮询,进度没变时不再整份回传 lead(含成员列表),只补变了的标志位。
      // L01-092:解锁核对中 / 结果待定只是本页状态(模板不渲染),放实例上,不再走 setData
      that._leadUnlockPending = unlockAuditDone ? false : !!that._leadUnlockChecking;
      if (!sameLeadSnapshot(prevLead, nextLead)) {
        that.setData({ lead: nextLead, leadLoadError: false });
      } else if (that.data.leadLoadError !== false) {
        that.setData({ leadLoadError: false });
      }
      if (unlockAuditDone) that._leadUnlockChecking = false;
      if (openedWhileWaiting) that.loadData(false);
      // P-35:队长放行了新的一章,给玩家一句;P-08:门前正在等的那一章放行了就接着进正文
      const cue = releaseCue(prevLead, that.data.lead);
      if (cue && !that.data.lead.isLeader) that.diegetic(cue);
      // P-23:有成员新卡在罗盘站,给队长一句;放行在「更多」里
      const fresh = (that.data.lead.skipRequests || []).filter(r => !(that._skipCueSeen || {})[r.key]);
      if (fresh.length && that.data.lead.isLeader) {
        that._skipCueSeen = Object.assign({}, that._skipCueSeen);
        fresh.forEach(r => { that._skipCueSeen[r.key] = true; });
        that.diegetic(fresh[0].nickname + ' 在「' + fresh[0].nodeName + '」读不出方向，可在更多里放行');
      }
      that._syncChapterHold();
      that._startLeadPoll();
      return true;
    }).catch(markLeadLoadFailure);
  },
  // 带领场进度轮询:setTimeout 链(./utils/poller.js),上一发没回来不叠发;连续失败 4s→8s→10s 退避,成功复位。
  _startLeadPoll() {
    if (this._playDisposed || !this._isPlayAccountCurrent() || this._themeHidden) return;
    if (!this._leadPoller) {
      this._leadPoller = createPoller({ run: () => this.loadTeamProgress(), interval: 4000, maxInterval: 10000 });
    }
    this._leadPoller.start();
  },
  _stopLeadPoll() {
    this._leadLifecycleEpoch = (this._leadLifecycleEpoch || 0) + 1;
    if (this._leadPoller) this._leadPoller.stop();
  },
  retryLeadProgress() {
    this.setData({ leadLoadError: false }, () => this.loadTeamProgress());
  },
  leadArrive() {
    const that = this;
    if (!this._isPlayAccountCurrent() || this._themeHidden || this._leadArriving || this.data.isPreview || this.data.isMock) return;
    const activityId = this.data.activityId;
    const memberId = app.getUserID && app.getUserID();
    const authorization = app.getAuthorization && app.getAuthorization();
    if (!(Number(activityId) > 0) || !(Number(memberId) > 0) || !authorization || authorization === app.DEV_TOKEN) {
      this.diegetic('请先登录并进入本场'); return;
    }
    const epoch = (this._leadArrivalEpoch || 0) + 1;
    this._leadArrivalEpoch = epoch; this._leadArriving = true;
    const lifecycleEpoch = this._leadLifecycleEpoch || 0;   // 带领轮询生命周期换代(停轮询)后旧签到不再回写
    const live = () => !that._playDisposed && !that._themeHidden && that._leadArrivalEpoch === epoch
      && lifecycleEpoch === (that._leadLifecycleEpoch || 0)
      && activityId === that.data.activityId && memberId === (app.getUserID && app.getUserID())
      && authorization === (app.getAuthorization && app.getAuthorization());
    const finish = (message) => {
      if (that._leadArrivalEpoch === epoch) that._leadArriving = false;
      if (message && live()) that.diegetic(message);
    };
    cyModal.show({
      title: '集合签到定位',
      content: '仅本次签到获取当前位置，用于确认你是否在集合点500米内，不开启持续或后台定位。集合前60分钟起可签到。',
      confirmText: '定位并签到', cancelText: '取消',
      success(result) {
        if (!live()) { finish(); return; }
        if (!result.confirm) { finish(); return; }
        if (typeof wx.getLocation !== 'function') { finish('定位暂不可用'); return; }
        wx.getLocation({
          type: 'gcj02', isHighAccuracy: true,
          success(loc) {
            if (!live()) { finish(); return; }
            if (!loc || !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)
              || Math.abs(loc.latitude) > 90 || Math.abs(loc.longitude) > 180) {
              finish('当前位置无效，请重新定位'); return;
            }
            req('/api/club/lead/arrive', 'POST', { activityId, latitude: loc.latitude, longitude: loc.longitude }).then((r) => {
              if (!live()) { finish(); return; }
              const ok = r.code == 200;
              finish(r.msg || (ok ? '已到集合点' : '签到未完成，请重试'));
              if (ok) that.loadTeamProgress();
            });
          },
          fail() { finish('定位未开启，未提交签到'); }
        });
      },
      fail() { finish('签到确认未完成'); }
    });
  },
  leadStart() {
    if (!this._isPlayAccountCurrent() || !this.data.activityId) return;
    const that = this;
    const context = this._leadOperationContext();
    const lifecycleEpoch = this._leadLifecycleEpoch || 0;
    // L01-096:出发在途时再点不重发 POST
    if (this._leadStarting) return;
    this._leadStarting = true;
    const sequence = this._leadStartSequence = (this._leadStartSequence || 0) + 1;
    req('/api/club/lead/start', 'POST', { activityId: context.activityId }).then((r) => {
      if (sequence === that._leadStartSequence) that._leadStarting = false;
      if (!that._isLeadOperationContextCurrent(context, false)
          || lifecycleEpoch !== (that._leadLifecycleEpoch || 0) || sequence !== that._leadStartSequence) return;
      that.diegetic(r.msg || '出发！');
      that.loadTeamProgress();
    });
  },
  _canUseLeadTools() {
    const lead = this.data.lead;
    return !!(lead && lead.exists && lead.isLeader);
  },
  _leadOperationContext() {
    return { owner: this._boundPlayOwner(), activityId: this.data.activityId,
      sessionKey: this._sessionKey() };
  },
  _isLeadOperationContextCurrent(context, requireLeader) {
    return !!context && this._isPlayAccountCurrent() && context.owner === this._playOwner
      && context.activityId === this.data.activityId && context.sessionKey === this._sessionKey()
      && (!requireLeader || this._canUseLeadTools());
  },
  // 规则 1：带队主题的玩家票必须从当前 activity 入口核销。不能复用商家首页的通用扫码，
  // 否则请求没有场次身份，后端会 fail closed，结算也无法区分同主题的不同团。
  leadVerifyMemberTicket() {
    const that = this;
    if (!this._isPlayAccountCurrent() || !this._canUseLeadTools() || !this.data.activityId) return;
    const context = this._leadOperationContext();
    const seatLogin = captureLogin(app, wx);
    const sequence = this._leadTicketScanSequence = (this._leadTicketScanSequence || 0) + 1;
    const isCurrent = () => that._isLeadOperationContextCurrent(context, true)
      && sequence === that._leadTicketScanSequence;
    let scanSettled = false, loadingShown = false;
    const finishLoading = () => { if (loadingShown) { loadingShown = false; cyLoading.hide(); } };
    wx.scanCode({
      onlyFromCamera: true,
      success(scan) {
        if (!isCurrent() || scanSettled) return;
        scanSettled = true;
        const ticket = resolveLeadMemberTicket(scan.result);
        if (ticket.error) {
          that.diegetic(ticket.error);
          return;
        }
        const request = { url: '/api/registration/scan_group_member_ticket', method: 'POST',
          data: { code: ticket.code, activityId: context.activityId } };
        const target = seatTarget(request);
        if (target) {
          const seatCurrent = () => isCurrent() && loginCurrent(app, wx, seatLogin);
          if (!seatCurrent()) return;
          if (!that._leadVerificationWorkflow) that._leadVerificationWorkflow = createVerificationWorkflow({
            deadlineMs: 15000, storage: wx, getOwner: () => app.getUserID && app.getUserID() });
          const key = seatKey(context.owner, target);
          that._leadVerificationWorkflow.run(key, done => app.sendRequest({
            url: '/api/registration/scan_group_member_ticket', method: 'POST', data: request.data,
            hideLoading: true, autoErrorToast: false,
            success: r => done(classifyVerificationOutcome(r, 'success', undefined, request)),
            fail: (r, status) => done(classifyVerificationOutcome(r, 'fail', status, request)),
            successStatusAbnormal: (r, status) => done(classifyVerificationOutcome(r, 'abnormal', status, request))
          }), result => {
            if (!seatCurrent()) return;
            if (result.status === 'success') motion.haptic({ type: 'medium', reducedMotion: that.data.reducedMotion });
            that.diegetic(result.status === 'unknown'
              ? '原席位结果待确认；再次扫描同一席位只查询结果，请勿改选席位重发'
              : result.response && result.response.msg || '核销未提交');
          }, seatRecovery(app, target, seatCurrent));
          return;
        }
        loadingShown = true; cyLoading.show('正在核销');
        req('/api/registration/scan_group_member_ticket', 'POST', {
          code: ticket.code, activityId: context.activityId
        }).then((r) => {
          finishLoading();
          if (!isCurrent()) return;
          const verified = r.code == 200 || r.code == '200';
          if (verified) motion.haptic({ type: 'medium', reducedMotion: that.data.reducedMotion });
          that.diegetic(r.msg || (verified ? '核销成功' : '核销失败'));
        }).catch(() => { finishLoading(); if (isCurrent()) that.diegetic('核销失败'); });
      },
      fail(error) {
        if (!isCurrent() || scanSettled) return;
        scanSettled = true;
        that.diegetic(isScanCancelled(error) ? '已取消扫码' : '扫码未完成，请重试');
      }
    });
  },
  /** P-23:队伍进度里的放行请求 → 菜单行。站名用本页节点表,找不到就写「这一站」。 */
  _leadSkipRequests(rows) {
    const nodes = this.data.nodes || [];
    return (Array.isArray(rows) ? rows : []).slice(0, 8).map((r) => {
      const node = nodes.find(n => String(n.nodeId) === String(r.nodeId));
      return { key: r.memberId + ':' + r.nodeId, memberId: r.memberId, nodeId: r.nodeId,
        nickname: r.nickname || '队员', nodeName: (node && node.name) || '这一站' };
    });
  },
  /** P-23 队长现场放行:成员读取失败两次后,由成员本人点「跳过这一站」0 分走完。规则全在服务端。 */
  leadReleaseStation(e) {
    if (!this._isPlayAccountCurrent() || !this._canUseLeadTools() || !this.data.activityId) return;
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    if (!ds.memberId || !ds.nodeId || this._leadReleasing) return;
    const context = this._leadOperationContext();
    this.setData({ sessionToolsOpen: false });
    cyModal.show({ title: '放行这一站', content: '让 ' + (ds.nickname || '队员') + ' 跳过「' + (ds.nodeName || '这一站') + '」？这一站记 0 分。', confirmText: '放行',
      success: (result) => {
        if (!result.confirm || !this._isLeadOperationContextCurrent(context, true)) return;
        this._leadReleasing = true;
        req('/api/club/lead/release-station', 'POST', { activityId: this.data.activityId, memberId: ds.memberId, nodeId: ds.nodeId })
          .then((res) => {
            if (!this._isLeadOperationContextCurrent(context, true)) return;
            this.diegetic((res && res.msg) || '请稍后再试');
            this.loadTeamProgress();
          })
          .catch(() => { if (this._isLeadOperationContextCurrent(context, true)) this.diegetic('放行没有发出去，请再试一次'); })
          .finally(() => { this._leadReleasing = false; });
      } });
  },
  leadShowGroupCode() {
    if (!this._canUseLeadTools() || !this.data.activityId) return;
    this.openScene('qr-group-code', { activityId: this.data.activityId, name: '本场次' });
  },
  leadUnlock() {
    if (!this._isPlayAccountCurrent() || !this._canUseLeadTools() || !this.data.activityId) return;
    if (this._leadUnlockIntent && this._leadUnlockIntent.inFlight
      && this._isLeadOperationContextCurrent(this._leadUnlockIntent.context, true)) return;
    const context = this._leadOperationContext();
    const store = scopedRouteActionStore([context.owner, context.sessionKey, 'lead-chapter'], wx);
    const lead = this.data.lead || {};
    const original = { activityId: context.activityId, expectedChapterId: lead.currentChapterId == null ? 0 : lead.currentChapterId,
      targetChapterId: lead.nextChapterId };
    let body;
    try { body = store.payload('unlock', context.activityId, {}, original); }
    catch (error) { this.diegetic(error.message); return; }
    const intent = { context, body };
    this._leadUnlockIntent = intent;
    const current = () => this._leadUnlockIntent === intent && this._isLeadOperationContextCurrent(context, true);
    const submit = () => {
      if (!current()) return;
      intent.inFlight = true;
      this._leadUnlockInFlight = true;
      this._leadUnlockPending = true;
      const input = Object.assign({}, body, { commandId: body.routeActionId });
      const request = body.receiptOnly
        ? req('/api/club/lead/unlock-chapter-receipt', 'GET', { activityId: body.activityId, commandId: body.routeActionId }, undefined, true)
        : req('/api/club/lead/unlock-chapter', 'POST', input);
      request.then(response => {
        const validReceipt = Number(response.code) === 200 && response.data
          && response.data.commandId === body.routeActionId
          && Number(response.data.expectedChapterId) === Number(body.expectedChapterId)
          && Number(response.data.targetChapterId) === Number(body.targetChapterId);
        const unknown = response.netFail || response.httpFail || Number(response.code) === 520 || Number(response.code) === 200 && !validReceipt;
        // 原请求的未知事实属于原账号/场次，即使页面已换场也必须保留；不写当前页状态。
        if (unknown && typeof body._markIntentUnknown === 'function') body._markIntentUnknown();
        if (!current()) return;
        if (unknown) {
          // 队伍当前章发生变化不能证明“本命令”执行过；只保留原身份查回执。
          body.receiptOnly = true;
          this._leadUnlockUnknown = true;
          if (typeof body._markIntentUnknown === 'function') body._markIntentUnknown();
          this.diegetic('章节放行结果待确认，再点放行只查询原命令');
          return;
        }
        this._leadUnlockUnknown = false;
        if (response.intentNotExecuted) {
          cyModal.show({ title: '原操作未执行', content: '期望章节已变化。确认结束原意图，再检查当前章节后操作？', confirmText: '确认',
            success: result => { if (result.confirm && current()) store.resolve('unlock', context.activityId); } });
        } else if (Number(response.code) === 200 || Number(response.code) !== 409 && !body.receiptOnly) store.resolve('unlock', context.activityId);
        this.diegetic(response.msg || '请核对本场章节');
        this.loadTeamProgress();
      }).catch(() => { if (current()) this.diegetic('章节放行结果待确认，再点放行只查询原命令'); })
        .finally(() => {
          intent.inFlight = false;
          if (this._leadUnlockIntent !== intent) return;
          this._leadUnlockInFlight = false;
          if (current()) this._leadUnlockPending = !!this._leadUnlockUnknown;
        });
    };
    if (body.receiptOnly) { submit(); return; }
    if (!body.targetChapterId) { store.resolve('unlock', context.activityId); this.diegetic('本场没有可放行的下一章'); return; }
    cyModal.show({ title: '解锁下一章节', content: '确认放行选定的下一章节？', confirmText: '确认解锁',
      success: result => { if (!current()) return; if (result.confirm) submit(); else store.resolve('unlock', context.activityId); } });
  },
  leadBroadcast() {
    if (!this._isPlayAccountCurrent()) return;
    const context = this._leadOperationContext();
    const intent = {};
    this._leadBroadcastIntent = intent;
    const current = () => this._leadBroadcastIntent === intent && this._isLeadOperationContextCurrent(context);
    let settled = false;
    cyModal.show({
      title: '队长广播',
      editable: true,
      placeholderText: '对全队说一句…',
      success: (res) => {
        if (settled || !current()) return;
        settled = true;
        if (res.confirm && res.content) {
          req('/api/club/lead/broadcast', 'POST', { activityId: context.activityId, text: res.content })
            .then((r) => {
              if (!current()) return;
              this.diegetic(r.msg || '已广播'); this.loadTeamProgress();
            });
        }
      }
    });
  },

  // D-9 队长全团结算:一次核销=全团入结算(到场∩已付)。资金动作,二次确认。
  leadSettle() {
    if (!this._isPlayAccountCurrent() || !this._canUseLeadTools() || !this.data.activityId) return;
    const context = this._leadOperationContext();
    if (this._leadSettleIntent && this._isLeadOperationContextCurrent(this._leadSettleIntent.context)) return;
    const intent = { context };
    this._leadSettleIntent = intent;
    const current = () => this._leadSettleIntent === intent && this._isLeadOperationContextCurrent(context, true);
    const release = () => { if (this._leadSettleIntent === intent) this._leadSettleIntent = null; };
    let settled = false, loading = false;
    const hideLoading = () => { if (loading) { loading = false; cyLoading.hide(); } };
    cyModal.show({
      title: '全团结算',
      content: '将为到场已购票的全体队员核销并入结算，确认结算？',
      confirmText: '结算全团',
      success: (res) => {
        if (settled) return;
        settled = true;
        if (!current()) { release(); return; }
        if (!res.confirm) { release(); this.diegetic('已取消结算'); return; }
        cyLoading.show('正在结算'); loading = true;
        req('/api/club/lead/settle', 'POST', { activityId: context.activityId }).then((r) => {
          hideLoading();
          const owned = current(); release();
          if (!owned) return;
          const ok = r.code == 200 || r.code == '200';
          this.diegetic(r.msg || (ok ? '全团结算完成' : '整团结算失败，请重试'));
          if (ok) this.loadTeamProgress();
        }).catch(() => {
          hideLoading(); const owned = current(); release();
          if (owned) this.diegetic('整团结算失败，请重试');
        });
      },
      fail: () => {
        if (settled) return;
        settled = true; const owned = current(); release();
        if (owned) this.diegetic('结算确认未打开，请重试');
      }
    });
  },

  // ---------- P0 途中彩蛋 ----------
  // GPS 回调里判定:进 radius 且未读 且频控(≥180s/条)→ 弹气泡

  // ---------- S2 前往中陪伴态(FF-32:方向箭头 + 底部陪伴条,mode2 专属) ----------
  // 原来这里还有一个 onGoTap,和下面的 onSheetGoTap 逐行同义。它注释里写的入口(底部推荐条
  // 主 CTA)早已不存在,真实的唯一绑定是工具抽屉里一行标着「到点提醒」的行 —— 标签和动作
  // 对不上。前往 / 我到了只留节点半屏这一个入口(9-09 裁决:点不开或点错的功能一律收口)。
  // 入口:节点详情卡「⊡ 我已到达此站」(无模板节点)。仅 mode2 且有坐标才截胡进 nav。
  _isStoryGame(node) {
    return !!node && !node.lat && !node.lng && node.vm !== 4 && node.vm !== 5
      && ((this.data.chapter && this.data.chapter.blocks) || []).some((block) =>
        block.type === 'node' && block.locationRequired === false
        && String(block.nodeId) === String(node.nodeId));
  },
  startStoryGame(e) {
    const id = e.currentTarget.dataset.nodeid;
    const node = (this.data.nodes || []).find((n) => String(n.nodeId) === String(id));
    const entry = (this.data.chapterParas || []).find((p) => p.kind === 'game' && String(p.nodeId) === String(id));
    if ((this.data.dice || {}).on && node && !node.done && this._quizGo(node, e.type === 'tap')) return; if (!entry || !this._isStoryGame(node) || node.done) return;
    const tooFar = this._startTooFar(node);
    if (tooFar) { this._startRefusal(tooFar, () => this.startStoryGame(e)); return; }
    // P-08:带领场里队长还没放行到这一章 —— 先说清楚,不让玩家玩一遍再被服务端静默拒绝
    if (this._leadHolds(node.chapterId)) {
      if (this._autoInlined) delete this._autoInlined[String(node.nodeId)];
      this.diegetic('本章还没开启，等队长放行');
      return;
    }
    // 存档:记下正开着的玩法,中途退出重进时直接回到它;首个会话视图若显示早已做完(退出前没点继续),直接接着走
    storyResume.patch(this._runSessionScope(), { openNodeId: String(node.nodeId) });
    if (this._entryPlain && e.type === 'tap') this._entryReopen = String(node.nodeId);
    this._freshStoryGame = String(node.nodeId);
    this._storyOpenNode = true; if (this._quizWill(node)) { this._flowInlineOpen = ''; this.startGame(node); return; }   // 新题面自己从正文里长出来，不盖转场
    const go = () => { this._flowInlineOpen = flowWalk.opensInPlace(node, skyPresent(presentOf(node), this.data.sky), this.data.chapterFull) && this._advancedReadyNodeId !== node.nodeId ? String(node.nodeId) : ''; if (this._flowInlineOpen) this.startGame(node); else this._withLookTransition(() => this.startGame(node)); }; if (!this._startWait || !this._startWait(node, go, true, e.type !== 'tap')) go();   // proto/flow:内嵌玩法就地长出来(原型 playStop),不盖转场、不藏正文
  },
  onSheetGoTap() {
    const node = this.data.sheet.node;
    if (this.data.isPreview && node) { this.arrive(node.nodeId, 'preview'); return; }
    const navHere = this.data.nav.active && node && this.data.nav.targetNodeId === node.nodeId;
    // 第十二轮 k2:玩法已解开的站直接收尾,不再开导航让玩家走回去(业主 2026-11-05)
    const solved = node && this._advancedReadyNodeId === node.nodeId;
    if (this.data.mode === 2 && node && !node.done && node.lat && node.lng && !navHere && !solved) { this.startNav(node); return; }
    this.onArriveTap();
  },
  // 进入陪伴态:记录目标 + 路程基准(totalM=当前直线距离),隐藏 peek/卡堆。
  // 到达判定仍由既有 watchLocation(vm0/5 自动)/手动「我到了」/扫码(陪伴条上的入口,调既有 onArriveTap)负责,这里只管展示。
  startNav(node) {
    // 原来这里挡了 mode1,但设计稿 3963:15608(城市定向)同样有导航态 ⇒ 只挡缺坐标
    if (!node || !node.lat || !node.lng) return;
    const loc = this._loc;
    const totalM = loc ? this.haversine(loc.latitude, loc.longitude, node.lat, node.lng) : 0;
    this._lastNavPushLat = null; this._lastNavPushLng = null; // 重置节流基准,进入陪伴态首个 tick 必回灌一次
    this.setData({
      nav: { active: true, targetNodeId: node.nodeId, targetName: node.name || '', remainM: Math.round(totalM), totalM: totalM || 1, hit50: false, hit90: false },
      'sheet.show': false, 'stack.show': false
    }, () => {
      this.rebuild();
      this._syncNavMeta();
    });
    this._lvAwake(true);   // r17-L10 #11:导航态常亮(只前台,D2)
  },
  // 退出陪伴态:到达(onComplete 里加一行调用)或用户点「结束前往」X。nav 本就未激活时是安全 no-op。
  stopNav() {
    if (this._navBubbleTimer) { clearTimeout(this._navBubbleTimer); this._navBubbleTimer = null; }
    this._lvAwake(false);
    this._lastNavPushLat = null; this._lastNavPushLng = null; // 重置节流基准
    this.setData({
      nav: { active: false, targetNodeId: null, targetName: '', remainM: 0, totalM: 0, hit50: false, hit90: false },
      navBubble: { show: false, text: '' }
    }, () => this.rebuild());
  },
  // GPS 回调里驱动:刷新剩余距离,过 50%/90% 路程阈值各触发一次途中 NPC 气泡(S3 companionLine 端点)
  _updateNav(loc) {
    const node = this._nodeById(this.data.nav.targetNodeId);
    if (!node || !node.lat || !node.lng) return;
    const remainM = this.haversine(loc.latitude, loc.longitude, node.lat, node.lng);
    // L01-024:取整后的米数没变就不刷(原来每个 GPS 回调都 setData 两次)
    if (Math.round(remainM) !== this.data.nav.remainM) this.setData({ 'nav.remainM': Math.round(remainM) }, () => this._syncNavMeta());
    const totalM = this.data.nav.totalM || 1;
    const ratio = 1 - remainM / totalM;
    // hit90 优先判、互斥 else if:稀疏 GPS 一跳跨过 50%/90% 两个阈值时只触发一次气泡,
    // 避免两次 companionLine 请求共用一个 _navBubbleTimer、后一次悄悄覆盖前一次。正常步行仍分两个 tick 各触发一次。
    if (ratio >= 0.9 && !this.data.nav.hit90) { this.setData({ 'nav.hit90': true }); this._fetchCompanionLine(); }
    else if (ratio >= 0.5 && !this.data.nav.hit50) { this.setData({ 'nav.hit50': true }); this._fetchCompanionLine(); }
  },
  _fetchCompanionLine() {
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock) return;
    const that = this;
    const nav = this.data.nav;
    if (!nav || !nav.active) return;
    const targetNodeId = nav.targetNodeId;
    const params = this._sessionParams();
    const sessionKey = this._sessionKey(params);
    const sequence = this._companionReadSequence = (this._companionReadSequence || 0) + 1;
    req('/api/play/companionLine', 'GET', params).then((r) => {
      if (!that._isPlayAccountCurrent() || sequence !== that._companionReadSequence
          || sessionKey !== that._sessionKey() || that.data.nav !== nav
          || !nav.active || nav.targetNodeId !== targetNodeId) return;
      if (!(r.code == 200 || r.code == '200') || !r.data || !r.data.line) return;
      that.showNavBubble(r.data.line);
    });
  },
  showNavBubble(text) {
    this.setData({ navBubble: { show: true, text } });
    if (this._navBubbleTimer) clearTimeout(this._navBubbleTimer);
    this._navBubbleTimer = setTimeout(() => this.setData({ 'navBubble.show': false }), 3500);
  },

  haversine(la1, lo1, la2, lo2) { return geo.haversine(la1, lo1, la2, lo2); }, // 收口到 utils/geo(已单测)

  // ---------- 节点详情卡 ----------
  // ===== r17 L15 队伍层(面板组件 cy-team-social 自己轮询;这里只接三个事件) =====
  onTeamState(e) {
    this._teamLeader = !!(e.detail && e.detail.available && e.detail.isLeader);
    const kit = (this.data.playKit || {}).kit;
    const on = this._teamLeader && !!(kit && kit.teamVoteOn);   // 这一站配了全队投票、且本人是领队
    if (kit && kit.type === 'accusation' && !!kit.teamVote !== on) this.setData({ 'playKit.kit.teamVote': on });
  },
  onTeamLayer(e) { const l = (e.detail && e.detail.layer) || 'none'; if (l !== this.data.teamLayer) this.setData({ teamLayer: l }); },
  onTeamVote(e) {
    const d = e.detail || {};
    const kit = (this.data.playKit || {}).kit;
    if (d.kind === 'ACCUSE' && d.choice && kit && kit.type === 'accusation') this.setData({ 'playKit.kit.teamPick': d.choice });
  },
  openSheet(node) {
    // 升级4:节点级前置解锁的**唯一收口**。onSeatTap 之外,还有 goToNode(手记行)也经这里
    // 进详情卡 —— 逐个入口加守卫必漏一个,
    // 所以闸放在这一层。(服务端四个完成入口另有硬闸,这里是 UX 层:先说清「还差什么」。)
    if (!node.done && this._routeInteractionBlocked()) { cyToast(this.data.routeNotice || '路线状态同步中'); return; }
    // C-12:本场已结束(队长结束活动)后,未完成站点不再弹「开始任务」半屏 —— 提交只会被后端拒;
    // 顶部状态条已写明「本场已结束 · 你完成了 N/M 站」,这里不再盖住它。已完成的站仍可回看。
    if (!node.done && this.data.lead && this.data.lead.ended) {
      // 从章节故事流「继续探索」进来时故事流还盖着地图:收起它,让顶部的结束条露出来
      if (this.data.chapterFull) this.closeChapterFull();
      cyToast('本场已结束');
      return;
    }
    if (this._lockedTip(node) || (this.data.dice || {}).on && this._quizTap(node)) return;   // 开了掷骰的不出站点卡:点站就开这一站(play-quiz.js)
    // 全天开放(00:00–23:59)不是有用的营业信息,不挂在地址后(实走复核:每站都写着 00:00–23:59)
    const biz = /^\s*00:00\s*[-–~至]\s*23:59\s*$/.test(String(node.businessTime || '')) ? '' : node.businessTime;
    const story = String(node.story || '');
    const sentence = story.match(/^[^。！？!?]*[。！？!?]?/)[0];
    // S4 营业态换算已抽到 utils/play-open-state.js:大卡、六宫格瓦片、商家权益页共用一份,
    // 免得各自抄一份再各自漂。规则未变(openStatus 优先 → businessTime 兜底 → 都无则空)。
    const { openText, openState } = resolveOpenState(node);
    const sheetNode = Object.assign({}, node, {
      metaLine: (node.address || '此处') + (biz ? (' · ' + biz) : ''),
      openText, openState,
      hasGame: node.hasTemplate,
      // 一句话导语:取第一句,过长才截断并补省略号,不再从句子中间硬切
      gameLede: story ? (sentence.length <= 40 ? sentence : sentence.slice(0, 38) + '…') : '',
      // 简介只是重复标题(如「结语 · 1945年以后」配「1945年以后」)时不再写一遍
      description: node.description && String(node.name || '').indexOf(String(node.description).trim()) >= 0 ? '' : node.description,
      cardHook: node.cardHook || ''
    }, this._sheetFacts(node)); /* l-play:地点卡玻璃面板的距离 / 步行 / 开放,只写拿得到的 */
    const publishedSheet = this._nodeForSetData(sheetNode);
    // 圣诞颂歌无地点的站不弹到站卡
    if (this.data.carol && !node.done && !(node.lat && node.lng) && Number(this.data.mode) !== 2) {
      this.setData({ 'sheet.node': publishedSheet }, () => this.carolGo());
      return;
    }
    this.setData({
      'sheet.show': true, sheetOut: false, 'sheet.node': publishedSheet,
      'sheet.continueText': this.data.allDone ? '查看城市足迹卡' : '前往下一站', sheetShown: this._sheetRollInit(publishedSheet)
    }, () => this._sheetRoll(publishedSheet));
    // M6:开卡时相机平移,让选中节点落到上 1/3 视野(半屏大卡遮住下半屏时仍可见);无坐标节点优雅跳过
    if (node && node.lat && node.lng) {
      const fm = this.selectComponent('#fmMap');
      if (fm && typeof fm.focusNode === 'function') fm.focusNode(node.lat, node.lng);
    }
    // R14 旅程检定入口(契约:allowedActions)。到店前服务端不会给 'check',这里就什么都不弹。
    this._probeJourneyCheck(node); if (!node.done) this._warmAction(node.nodeId);   // 到站 / 答题的上下文先备好
  },
  // P0 导航逃生门:微信内置地图看真实街道(写法同 topic/index goLocation)
  sheetNav() { if (this._navHaptic) this._navHaptic();   // proto-1208 原型 openInMaps vibrate(10)
    const n = this.data.sheet && this.data.sheet.node;
    if (!n || !n.lat || !n.lng) return;
    wx.openLocation({
      latitude: parseFloat(n.lat), longitude: parseFloat(n.lng),
      name: n.name || '目的地', address: n.address || '', scale: 18
    });
  },
  // 线索图片：全屏预览同一段的全部图片
  previewThemeClueImage(e) {
    const { urls, url } = e.currentTarget.dataset;
    if (Array.isArray(urls) && urls.length && url !== '') wx.previewImage({ current: url || urls[0], urls: urls.filter(Boolean) });
  },
  // 节点封面点击:多图时全屏预览(单图/无图不弹)
  previewNodeImages(e) {
    const raw = e.currentTarget.dataset.imgs;
    const urls = raw ? String(raw).split(',').filter(Boolean) : [];
    if (urls.length < 2) return;
    wx.previewImage({ current: urls[0], urls: urls });
  },
  closeSheet() {
    // M9 埋点:节点卡打开后未完成即离开 → node_abandon(可玩性 Lint 原料)
    const n = this.data.sheet && this.data.sheet.node;
    if (n && !n.done && !this.data.isPreview && !this.data.isMock) {
      analytics.track('node_abandon', { bizType: 'topic', bizId: this.data.topicId, properties: { nodeId: n.nodeId, via: 'sheet' } });
    }
    this._outThen('sheet');
  },
  pickPreviewEnding(e) {
    const idx = Number(e.currentTarget.dataset.idx) || 0;
    const ending = this.data.previewEnding;
    const picked = (ending.list || [])[idx];
    // 试玩里点哪个结局就读哪一章(结局章);老数据没有章节就只换卡上的标题
    if (picked && picked.chapter) {
      const card = Object.assign({}, ending, { idx });
      this.setData({ 'previewEnding.show': false }, () => { this._syncStatusBar(); this._playEndingChapter(picked.chapter, () => this._showEnding(card)); });
      return;
    }
    this.setData({ 'previewEnding.idx': idx });
  },
  previewGoBack() {
    wx.navigateBack({
      delta: 1,
      fail: () => wx.switchTab({ url: '/pages/template/index' })
    });
  },
  _completePreviewNode(nodeId) {
    const prior = (this.data.nodes || []).find(node => String(node.nodeId) === String(nodeId));
    const nodes = this.data.nodes.map(node => String(node.nodeId) === String(nodeId) && !node.done
      ? Object.assign({}, node, { done: true, doneAt: Date.now(),
        story: [node.previewKit && node.previewKit.result && node.previewKit.result.text, node.story].filter(Boolean).join('\n') }) : node);
    this._routeNodeCatalog = nodes;
    this._advancedReadyNodeId = null;
    this.setData({ nodes, screen: '', advancedPlay: { show: false, node: null },
      playKit: { show: false, kit: null }, 'sheet.show': false }, () => {
      this.rebuild();
      this.openChapterFull();
      const fresh = nodes.find(node => String(node.nodeId) === String(nodeId));
      if (fresh && fresh.done && !(prior && prior.done) && !fresh.skipped) this.issueThemeCollectible(fresh);
    });
  },
  advancePreview() {
    if (!this.data.isPreview) return;
    const node = this.data.nodes.find(item => !item.done && String(item.chapterId) === String(this.data.chapter.id));
    if (node) { this._completePreviewNode(node.nodeId); return; }
    const index = this._previewChapterIndex + 1;
    const chapter = (this._previewChapters || [])[index];
    if (!chapter) {
      // W-15:最后一章之后给作者看结局(默认兜底那条,可切换看每一个);没配结局才回编辑器
      const list = this._previewEndings || [];
      if (!list.length || this.data.previewEnding.show) { this.previewGoBack(); return; }
      const fallback = list.findIndex(e => e.fallback);
      const idx = fallback < 0 ? 0 : fallback;
      const archive = lifeArchive.fromPreview(this.data.nodes);
      const card = () => this._showEnding({ show: true, list, idx, archive, hasArchive: !lifeArchive.isEmpty(archive) });
      // 结局章(2026-09-24):先像玩家那样把兜底那章当故事流读完,再出结局卡(卡上切换看每一章)
      if (list[idx].chapter) { this._playEndingChapter(list[idx].chapter, card); return; }
      card();
      return;
    }
    chapterDissolve.run(this, () => {   // 章末溶解后再换章(与真实游玩同一段)
      this._previewChapterIndex = index;
      this.stopAudio();
      this._withLookTransition(() => this.setData({ chapter: this.buildChapter({ chapters: [chapter] }, this.data.nodes), chapterGameAnchor: '' }, () => {   // 溶解 → 外观转场 → 换章
        this.openChapterFull();
      }));
    });
  },
  // 预览态:从节点详情卡跳回 fabu 创作器并定位该节点编辑
  previewEditNode() {
    const node = this.data.sheet.node;
    const ec = this.getOpenerEventChannel && this.getOpenerEventChannel();
    ec && ec.emit && ec.emit('editNode', { nodeId: node && node.nodeId });
    this.previewGoBack();
  },
  // ---------- 到达(无模板 / GPS / 手动) ----------
  _arriveTarget() {
    // nav 陪伴态优先按 nav.targetNodeId 解目标(玩家可能在导航别的点,sheet.node/nextNode 都可能是别的站),
    // 否则才落回原有 sheet.node/nextNode 链(非 nav 场景行为不变)。
    const nav = this.data.nav;
    return (nav.active && nav.targetNodeId != null && this._nodeById(nav.targetNodeId))
      || this.data.sheet.node || (this.data.nextNode && this.data.nodes.find((n) => n.nodeId === this.data.nextNode.nodeId));
  },
  /* 业主 2026-11-13:定位只在开局(本局第一次到达)看一次,须在首站约 300 米内;开局之后各站到点不再要定位。
     * 本局已有完成站就是开局校验已过(服务端以进度行为准,这里只是少问一次的提示)。 */
  _startLocationNeeded() {
    return !this._freeStart() && !this._runStartedNow();   // 12-14 圣诞颂歌不卡开局;业主 12-22(z50 Q108h):跳过的站不算开局
  },
  onArriveTap() {
    const node = this._arriveTarget();
    if (!node) return;
    if (this._arrivalWriteUnknown) { this._arrivalUnknownPrompt(); return; }
    // 开局闸(业主 2026-11-13):只看本局是否已开局,与首站是否用高级玩法无关——解开玩法不等于人在起点。
    if ((this.data.dice || {}).on) { if (!this._deskAsking && !this._startAsk(node, () => this.onArriveTap())) { this._keepStart(); this.arrive(node.nodeId, 'arrive'); } return; } const needsLocation = this._startLocationNeeded() && !this._deskStart() && !this._declinedDesk(); if (this._deskAsking) return;   // CG-ALL-11:选了桌面完成就不要定位;routes16 三轮:拒了定位、没码可扫 = 桌面完成(r17 #6 c1 P0-1:没码可扫时先问「按桌面完成?」,不悄悄降级)   // 开了掷骰的:和点站时同一道关(_startAsk),点站问过就不再问
    if (!this.data.gpsOk && !this._isStoryGame(node) && needsLocation) { this._locateThen(() => this.onArriveTap()); return; }   // a1-v3-21 问过不再弹说明;授权后接着到达
    if (needsLocation && this.data.gpsOk && !this._isStoryGame(node) && locOnce.isStaleFix(this._loc, Date.now(), this._staleFixFailedAt)) { this._freshStartFix(() => this.onArriveTap()); return; }
    const tooFar = this._chosenStartMode() ? '' : this._startTooFar(node);   // 选了替代站 / 桌面完成:距离由服务端按替代站判
    if (tooFar) { this._startRefusal(tooFar, () => this.onArriveTap()); return; }
    this.arrive(node.nodeId, 'arrive');
  },
  onScanArrive() {
    const node = this._arriveTarget();
    if (this._arrivalWriteUnknown) { this._arrivalUnknownPrompt(); return; }
    // L01-023:上一次到达 / 打卡还没回包时不开相机,否则扫到的码会被 beginArrivalWrite 静默丢掉
    if (this._arrivalWriteInFlight) { cyToast('上一次打卡还在确认，请稍等'); return; }
    if (node) this.scanArrive(node);
  },
  scanArrive(node) {
    const that = this;
    const sessionKey = this._sessionKey();
    wx.scanCode({
      onlyFromCamera: true,
      success(r) {
        if (!that._isPlayAccountCurrent() || sessionKey !== that._sessionKey()) return;
        if (that._arrivalWriteInFlight) { cyToast('上一次打卡还在确认，请稍等'); return; }
        that.checkin(node ? node.nodeId : null, r.result);
      },
      fail(error) {
        if (isScanCancelled(error)) return;
        that.recordArrivalNetworkFailure('未能打开扫码，请检查相机权限后重试', { type: 'scan', nodeId: node && node.nodeId });
      }
    });
  },
  _beginRouteWriteContext(channel) {
    // 先建好路线动作存储:否则首写时 _routeWritePayload 才懒建,刚捕获的 routeActions 立刻失配。
    this._ensureRouteActionStore();
    const context = { channel, owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
      routeSessionId: String((this._routeState || {}).sessionId || ''), routeActions: this._routeActions };
    this[channel + 'Intent'] = context;
    return context;
  },
  _isRouteWriteContextCurrent(context) {
    return this._isPlayAccountCurrent() && context.owner === this._playOwner
      && this[context.channel + 'Intent'] === context
      && context.sessionKey === this._sessionKey() && context.routeActions === this._routeActions
      && (!context.routeSessionId || context.routeSessionId === String((this._routeState || {}).sessionId || ''));
  },
  _finishRouteWriteContext(context) {
    if (this[context.channel + 'Intent'] !== context) return;
    this[context.channel + 'Intent'] = null;
    this[context.channel + 'InFlight'] = false;
  },

  _ensureGuardAppeal() {
    const owner = this._boundPlayOwner(), session = this._sessionKey();
    const scope = owner + ':' + session;
    if (!this._guardAppeal || this._guardAppealScope !== scope) {
      this._guardAppealScope = scope;
      this._guardAppeal = guardAppeal.create({ storage: wx, owner, session,
        current: () => this._isPlayAccountCurrent() && this._sessionKey() === session && this._guardAppealScope === scope,
        // 守卫申诉只用三条固定接口；按字面量分派，U1 可逐条核对后端映射。
        send: (url, method, body) => {
          const header = { 'content-type': 'application/json' };
          switch (url) {
            case '/api/audit/guard/reference': return req('/api/audit/guard/reference', method, body, header, true);
            case '/api/audit/guard/appeal/receipt': return req('/api/audit/guard/appeal/receipt', method, body, header, true);
            case '/api/audit/guard/appeal': return req('/api/audit/guard/appeal', method, body, header, true);
          }
          throw new Error('Unknown guard appeal endpoint');
        },
        changed: view => this.setData({ guardAppealView: view }), keyFactory: uuid4 });
    }
    return this._guardAppeal;
  },
  restoreGuardAppeal() {
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock || !(this.data.activityId || this.data.topicId)) return;
    try {
      const flow = this._ensureGuardAppeal(); this.setData({ guardAppealView: flow.view() });
      if (flow.view()) return flow.read();
    } catch (error) { this.diegetic(error.message); }
  },
  async reverifyGuardArrival() {
    if (!this._isPlayAccountCurrent() || this._themeHidden) return;
    const flow = this._ensureGuardAppeal(); await flow.read();
    if (!this._isPlayAccountCurrent() || this._themeHidden) return;
    const view = flow.view(), session = this._sessionKey();
    const run = String((this._routeState || {}).sessionId || '');
    if (!view || !view.result || !view.result.canReverify || run !== view.reference.routeSessionId) {
      this.diegetic('原局当前不可重新核验，可继续查询申诉结果'); return;
    }
    const live = () => this._isPlayAccountCurrent() && !this._themeHidden && this._sessionKey() === session
      && String((this._routeState || {}).sessionId || '') === run;
    cyModal.show({ title: '重新现场核验', content: '仅本次获取当前位置；仍执行原现场条件和速度距离守卫，不补发奖励。',
      success: result => {
        if (!result.confirm || !live()) return;
        wx.getLocation({ type: 'gcj02', isHighAccuracy: true,
          success: loc => {
            if (!live()) return;
            if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) { this.diegetic('定位无效，未提交'); return; }
            this._loc = arrivalReading.stamp({ latitude: loc.latitude, longitude: loc.longitude, accuracy: loc.accuracy });
            this.arrive(view.reference.nodeId, 'guard-reverify');
          }, fail: () => { if (live()) this.diegetic('未取得现场定位，未提交'); } });
      } });
  },

  arrive(nodeId, via) {
    if (!this._isPlayAccountCurrent()) return;
    if (this.data.isPreview || this.data.isMock) { this.onComplete(nodeId, {}); return; }
    if (!this.beginArrivalWrite()) { tap.busy(this, 'arrive'); return; }
    const that = this;
    const loc = this._loc || {};
    const context = this._beginRouteWriteContext('_arrivalWrite');
    let arrivalRequestId = null;
    const isCurrent = () => this._isRouteWriteContextCurrent(context);
    let committed = false;
    let notSent = false;
    // 完成请求在伏笔/步数同步之后才生成,带上同步后的路线版本。
    tap.wait(this, 'arrive', this._withThoughtSync(() => {
      if (!isCurrent()) return Promise.resolve({ obsolete: true });
      const located = arrivalReading.timestampOf(loc);   // §23.2:只带真实采样时刻,缺了就不带(旧指纹不变)
      const payload = this._routeWritePayload('arrive', nodeId, Object.assign({ nodeId, longitude: loc.longitude, latitude: loc.latitude,
        accuracy: playAccuracy.accuracyOf(loc) }, located ? { locationTimestamp: located } : {}, this._startModeParams()));   // CG-ALL-11 startMode / altStationId
      arrivalRequestId = payload.routeActionId;
      return req('/api/play/arrive', 'POST', payload);
    }, isCurrent))
      .then((r) => (that._quizSent === String(nodeId) ? that._quizTook(r) : r))   // 掷骰:判对那一刻在后面交的,回话留到点「继续」再办(playrun/story/quiz.js)
      .then((r) => {
        // L01-022:先别放行。成功分支里抛错时,catch 还要能认出这次写入仍是当前这一次。
        if (!isCurrent() || (r && r.obsolete)) return;
        if (r.code == 200 || r.code == '200') {
          committed = true;
          that._resolveRouteAction('arrive', nodeId);
          that.setData({ arrivalGuard: NO_GUARD }); that._cardOf = '';   // 收下了：站点卡用不着了，商家日也不出
          that._noteArrivalReading(nodeId, r.data && r.data.arrivalReading);
          // 完整结算回执的 done 是完成计数；只有纯到店回执才进入商家三步条。
          const completedReceipt = r.data && typeof r.data.firstTime === 'boolean' && Number.isInteger(r.data.done) && String(r.data.nodeId) === String(nodeId);
          if (that.data.mode === 2 && !completedReceipt) { that.onShopDayArrived(nodeId, r.data); return; }
          that.onComplete(nodeId, r.data);
          that._prefetchKit(nodeId);   // r17-L07:到站即预发本站玩法开局(本站已完成 / 没有玩法时不发)
        }
        else if (r.errorCode === 'CHECK_REQUIRED') {
          committed = true;
          that._resolveRouteAction('arrive', nodeId);
          const node = that._nodeById(Number(nodeId));
          if (!node) return;
          that._compassCheckResume = { nodeId: node.nodeId, owner: that._playOwner, sessionKey: that._sessionKey() };
          that.setData({ 'sheet.show': !(that.data.dice || {}).on, 'sheet.node': node, carolSheet: node.nodeId });
          that._probeJourneyCheck(node);
        }
        else if (that._handleRouteConflict(r, 'arrive', nodeId)) return;
        else if (r.httpFail) that.recordArrivalHttpUnknown(r.msg, nodeId, 'arrive', via);
        else if (r.netFail) { notSent = true; that.recordArrivalNetworkFailure('打卡请求没有送达', { type: 'arrive', nodeId, via }); }
        else {
          committed = true;
          that._resolveRouteAction('arrive', nodeId);
          const guard = arrivalGuardView.project(r, nodeId, arrivalRequestId);
          // U05-01/02:稳定原因码 + 服务端批准的替代站(只列本局真实、未完成的节点)
          if (guard) Object.assign(guard, arrivalReading.rejection(r, that.data.nodes));
          that.setData({ arrivalGuard: guard || NO_GUARD, carolSheet: guard && (guard.appealable || (guard.fallbacks || [])[0]) ? guard.nodeId : '' });   // 圣诞颂歌要申诉 / 改去别站时回原站卡,不在弹窗里打转
          if (guard && guard.appealable && guard.appealBizType === 'play_arrive_guard') {
            try { that._ensureGuardAppeal().reference(guard); } catch (error) { that.diegetic(error.message); }
          }
          if (playAccuracy.isLowAccuracyMsg(r.msg)) that.setData({ gpsLowAcc: true, gpsHint: playAccuracy.accuracyHint(true, { startNeeded: true, hasCodes: that._hasStationCodes() }) });
          if (locOnce.isStartRefusal(r)) that._startRefusal(r.msg, () => that.onArriveTap()); else if (that._arriveRefix(r)) that.setData({ arrivalGuard: NO_GUARD, carolSheet: '' });
          else that.diegetic(r.msg || '还没到这一站附近');
          if (that._hasGenericProofFlow()) return that._readGenericProof(nodeId);
        }
      }).catch(() => {
        console.error('[play] arrive handler error');   // L01-022:成功分支里抛错不再被静默吞掉
        if (!isCurrent() || committed || !notSent) return;
        that.recordArrivalNetworkFailure('打卡请求没有送达', { type: 'arrive', nodeId, via });
      }).finally(() => {
        that._finishRouteWriteContext(context); that._quizLand(nodeId); that._cardBack(nodeId); that._resumeChapter();
      });
  },
  checkin(nodeId, code, source) {
    if (!this._isPlayAccountCurrent()) return;
    if (this.data.isPreview || this.data.isMock) { this.onComplete(nodeId, {}); return; }
    const that = this;
    const isGame = source === 'game';
    if (isGame ? !this.beginGameWrite() : !this.beginArrivalWrite()) { tap.busy(this, isGame ? 'answer' : 'arrive'); return; }
    const attempt = isGame ? { type: 'gameCheckin', nodeId, code, viewContext: this._legacyGameContext() } : null;
    const retryAttempt = this._retryGameAttempt || null;
    const extra = { nodeId, code, registrationId: this.data.regId || undefined };   // 点击时的输入,同步期间不变
    const context = this._beginRouteWriteContext(isGame ? '_gameWrite' : '_arrivalWrite');
    const isCurrent = () => this._isRouteWriteContextCurrent(context) && (!isGame || this._isLegacyGameCurrent(attempt.viewContext));
    let committed = false;
    let notSent = false;
    tap.wait(this, isGame ? 'answer' : 'arrive', this._withThoughtSync(() => {
      if (!isCurrent()) return Promise.resolve({ obsolete: true });
      // 完成请求在伏笔/步数同步之后才生成,带上同步后的路线版本。
      const payload = isGame ? this._legacyGameWritePayload('gameCheckin', 'checkin', nodeId, extra, retryAttempt)
        : this._routeWritePayload('checkin', nodeId, extra);
      if (attempt) attempt.payload = payload;
      return req('/api/play/checkin', 'POST', payload);
    }, isCurrent))
      .then((r) => {
        // L01-022:先别放行。成功分支里抛错时,catch 还要能认出这次写入仍是当前这一次。
        if (!isCurrent() || (r && r.obsolete)) return;
        // 扫码以"码→节点"为准:用后端返回的 nodeId 点亮(自由定向扫错码不会点亮错节点)
        if (r.code == 200 || r.code == '200') {
          committed = true;
          that._resolveRouteAction('checkin', nodeId);
          if (isGame) that.clearGameNetworkError();
          const litId = (r.data && r.data.nodeId != null) ? r.data.nodeId : nodeId;
          // 探店日(mode2):静态码只记「进店」,后端不置完成 —— 本地也绝不能走 onComplete,
          // 它会置 done+发庆祝,把「进店」演成「已核销」。改走凭证态合并 + 进商家页三步条。
          if (that.data.mode === 2 && !isGame) { that.onShopDayArrived(litId, r.data); return; }
          that.onComplete(litId, r.data);
        } else if (that._handleRouteConflict(r, 'checkin', nodeId)) return;
        else if (r.httpFail) {
          if (isGame) that.recordGameHttpUnknown(r.msg);
          else that.recordArrivalHttpUnknown(r.msg, nodeId, 'checkin');
        } else if (r.netFail) {
          notSent = true;
          if (isGame) that.recordGameNetworkFailure('扫码结果没有送达', attempt);
          else that.recordArrivalNetworkFailure('扫码结果没有送达', { type: 'checkin', nodeId, code });
        } else if (isGame) {
          committed = true;
          that._resolveRouteAction('checkin', nodeId);
          that._lastGameAttempt = null;
          that.setData({ gNetErr: r.msg || '这枚码对不上这一站', gNetRetryable: false });
          if (that._hasGenericProofFlow()) return that._readGenericProof(nodeId);
        } else {
          committed = true;
          that._resolveRouteAction('checkin', nodeId);
          that.diegetic(r.msg || '这枚码对不上这一站');
          if (that._hasGenericProofFlow()) return that._readGenericProof(nodeId);
        }
      }).catch(() => {
        console.error('[play] checkin handler error');   // L01-022:成功分支里抛错不再被静默吞掉
        if (!isCurrent() || committed || !notSent) return;
        if (isGame) that.recordGameNetworkFailure('扫码结果没有送达', attempt);
        else that.recordArrivalNetworkFailure('扫码结果没有送达', { type: 'checkin', nodeId, code });
      }).finally(() => {
        that._finishRouteWriteContext(context);
      });
  },
  // 2026-09-22 原来这条失败画在底部读数卡的错误条上(带一枚「重试」)。卡随地图层删除后改走
  // 全局 toast:写请求失败必须留下可见提示,重试就是用户再点一次那个动作 —— 静默是最糟的一种。
  recordArrivalNetworkFailure(message, attempt) {
    if (this._hasGenericProofFlow() && attempt && ['arrive', 'checkin'].includes(attempt.type)) {
      this._arrivalWriteUnknown = true;
      this._arrivalUnknown = { kind: attempt.type, nodeId: attempt.nodeId, via: attempt.via };
      return this._readGenericProof(attempt && attempt.nodeId, '打卡结果待确认，请勿重复提交', 'arrive');
    }
    if (!this._goMute || !this._goMute(attempt && attempt.nodeId)) cyToast(message);
  },
  /** E-B2:结果待确认时点到达/扫码不能再静默 —— 重复提示并给「核对一次」(原命令回读,不重发) */
  _arrivalUnknownPrompt() {
    if (this._arrivalVerifyPrompt) return;
    this._arrivalVerifyPrompt = true;
    cyModal.show({ title: '打卡结果待确认', content: '上一次打卡还没确认。核对一次，看看有没有记上。', confirmText: '核对一次', cancelText: '知道了',
      success: (result) => { this._arrivalVerifyPrompt = false; if (result && result.confirm) this.verifyArrivalWrite(); },
      fail: () => { this._arrivalVerifyPrompt = false; } });
  },
  verifyArrivalWrite() {
    const u = this._arrivalUnknown;
    if (!this._isPlayAccountCurrent() || this._arrivalWriteInFlight) return;
    if (!u || u.nodeId == null) { this._arrivalWriteUnknown = false; return; }
    if (this._hasGenericProofFlow()) { this._readGenericProof(u.nodeId, '打卡结果还没确认，请稍后再核对', 'arrive'); return; }
    // 放下闩锁后按原动作号重走一遍:动作已标待确认,请求只查回执不重发;回执还没有就重新落闩
    this._arrivalWriteUnknown = false;
    if (u.kind === 'checkin') this.checkin(u.nodeId, '');
    else this.arrive(u.nodeId, u.via || 'arrive');
  },
  beginArrivalWrite() {
    if (this._arrivalWriteUnknown || this._arrivalWriteInFlight) return false;
    this._arrivalWriteInFlight = true;
    return true;
  },
  recordArrivalHttpUnknown(message, nodeId, kind, via) {
    this._arrivalWriteUnknown = true;
    this._arrivalUnknown = { kind: kind || 'arrive', nodeId, via };
    if (this._hasGenericProofFlow()) return this._readGenericProof(nodeId, '打卡结果待确认，请勿重复提交', 'arrive');
    // 结果未知这条尤其不能静默:看不见它的人只会反复点,而 beginArrivalWrite 已经把后续写拦住了。
    // r17 L23 c7-P2-1:不再拼「网络异常，请重试」,也不叫人重新进入;再点到达 / 扫码时弹「核对一次」(原号回读)。
    cyToast(unknownCopy('arrive', message));
  },
  recordGameNetworkFailure(message, attempt) {
    if (this._gameWriteUnknown) return;
    if (!attempt) return;
    if (!attempt.viewContext) attempt.viewContext = this._legacyGameContext();
    if (!this._isLegacyGameCurrent(attempt.viewContext)) return;
    if (this._hasGenericProofFlow() && ['photo', 'gameCheckin', 'gameScan', 'answer'].includes(attempt.type)) return this.recordGameHttpUnknown(message, attempt.nodeId);
    this._lastGameAttempt = attempt;
    this.setData({ gNetErr: message, gNetRetryable: true, gRetryType: attempt && attempt.type || '', gWriteUnknown: false });
  },
  beginGameWrite() {
    if (this._gameWriteUnknown || this._gameWriteInFlight) return false;
    this._gameWriteInFlight = true;
    return true;
  },
  recordGameHttpUnknown(message, nodeId) {
    this._gameWriteUnknown = true;
    // c1-P1-4:旁边就是「核对结果」按钮，只留一句可执行的话。
    this._gameWriteUnknownMessage = unknownText(message, UNKNOWN_GAME_TEXT);
    // UNKNOWN 保留原局、动作和输入，供原号恢复使用；写入口继续冻结。
    this.setData({ gWrong: false, gNetErr: this._gameWriteUnknownMessage, gNetRetryable: false, gWriteUnknown: true });
    if (this._hasGenericProofFlow()) return this._readGenericProof(nodeId || this.data.game.nodeId, '', 'game');
  },
  clearGameNetworkError() {
    const unknown = !!this._gameWriteUnknown;
    if (!unknown) this._lastGameAttempt = null;
    if (this.data.gNetErr || this.data.gNetRetryable || this.data.gWriteUnknown !== unknown) {
      this.setData({
        gNetErr: unknown ? this._gameWriteUnknownMessage : '',
        gNetRetryable: false,
        gRetryType: '',
        gWriteUnknown: unknown,
      });
    }
  },
  /** 同号恢复保持完整原请求体，包括原版本；冲突后的新意图必须重新确认。 */
  _legacyGameWritePayload(type, kind, nodeId, extra, retryAttempt) {
    // 显式重试在同步等待期间就会结束;调用方须在发起时捕获重试意图并传进来(四处调用方都传,L01-102)。
    // 重试原样发出原命令(同一 routeActionId / 版本 / 输入),不按刷新后的路线状态改写(L01-101)。
    if (retryAttempt && retryAttempt.type === type && retryAttempt.payload) return retryAttempt.payload;
    return this._routeWritePayload(kind, nodeId, extra);
  },
  /** 已授权、本页有定位事件但服务端要新读数:强制重取一次再接着做 */
  _relocateForced(resume) {
    if (this._playLocationDeclined) { this._locationDeclinedToast(); return; }
    this._pendingStart = null;
    const key = this._sessionKey();
    if (typeof wx.getLocation !== 'function') return;
    wx.getLocation({ type: 'gcj02', isHighAccuracy: true,
      success: (loc) => {
        if (key !== this._sessionKey()) return;
        this._loc = arrivalReading.stamp({ longitude: loc.longitude, latitude: loc.latitude, accuracy: loc.accuracy }); this._updateNear();
        resume();
      } });
  },
  /** E-B3:普通作答 / 拍照 / 扫码提交结果待确认时的「核对结果」:放下闩锁,按原动作号回读回执(已落库 → 走成功链;已终态未执行 → 照常提示并清闩锁;仍未知 → 重新落闩) */
  verifyGameWrite() {
    if (!this._gameWriteUnknown || this._gameWriteInFlight || !this._isPlayAccountCurrent()) return;
    const g = this.data.game || {};
    this._gameWriteUnknown = false; this._gameWriteUnknownMessage = '';
    this.clearGameNetworkError();
    const vm = Number(g.vm);
    if (vm === 1 || vm === 3) { this._verifyReadback = true; this.submitGame(); }
    else if (vm === 2) this.submitPhoto(g.nodeId, '');
    else if (vm === 4) this.checkin(g.nodeId, '', 'game');
  },
  retryGameSubmission() {
    if (this._gameWriteUnknown || this._gameWriteInFlight) return;
    const attempt = this._lastGameAttempt;
    this.clearGameNetworkError();
    if (!attempt || !this._isLegacyGameCurrent(attempt.viewContext)) return;
    this._retryGameAttempt = attempt;
    try {
      if (attempt.type === 'photo') this.submitPhoto(attempt.nodeId, attempt.pic);
      else if (attempt.type === 'gameCheckin') this.checkin(attempt.nodeId, attempt.code, 'game');
      else if (attempt.type === 'gameScan') this.scanGame();
      else if (attempt.type === 'puzzleReveal') this.revealAnswer();
      else if (attempt.type === 'answer') this.submitGame();
    } finally { if (this._retryGameAttempt === attempt) this._retryGameAttempt = null; }
  },

  // ---------- 节点玩法 ----------
  startGame(nodeOverride) {
    if (!this.data.isPreview && !this.data.isMock && this._playable === false) {
      cyToast(this.data.timeBanner);
      return;
    }
    if (nodeOverride && nodeOverride.nodeId != null) { if ((this.data.dice || {}).on && this._quizGo(nodeOverride)) return;
      this.setData({ 'sheet.node': nodeOverride, 'sheet.show': this._flowInlineOpen !== String(nodeOverride.nodeId), sheetOut: false }, () => this.startGame());   // proto/flow:就地开的内嵌玩法不闪一下站点卡
      return;
    }
    this.stopAudio(); if (this._storyNarration) this._storyNarration.stop();   // 业主 12-13:开始玩法时旁白停下
    if (this._airRest) { clearTimeout(this._airT); this._airRest(true); }   // 背后的星点先定住再盖上题：没走完就被盖住的过渡引擎停不下来，整页一直重铺
    const node = this.data.sheet.node;
    if (!node || node.ahead) return;   // routes16 五轮:线性路线还没轮到的站不开玩法(卡上写「先完成」)
    if (typeof this._stageEvent === 'function') this._stageEvent('stage_enter', node.nodeId);   // CG-01-P2-9
    if (this._startGate(node, () => this.startGame())) return;   // 开局定位 / 300 米在打开首站玩法之前判,不让玩家答完才被拒
    if (Number(this.data.mode) === 2 && !this.data.isPreview && !this.data.isMock
        && node.merchantId && !node.arrived) {
      this.openMerchantFromSheet();
      return;
    }
    /* 第十一轮 i1:通用局主题里本站任务还没开始时,详情卡的「开始任务」先替玩家开始任务(与背包「开始任务」
       同一条命令、同一套费用选择),成功后再进玩法;原来直接进玩法,服务端回「请先开始当前任务」。 */
    const bagRows = (this.data.themeBag || {}).actionRows || [];
    const questStart = !node.done && bagRows.length && this._questStartFor !== String(node.nodeId) && this._hasGenericProofFlow()
      ? bagRows.find(row => row.kind === 'QUEST'
        && String(row.nodeId) === String(node.nodeId) && row.operation === 'QUEST_START') : null;
    if (questStart) {
      if (!questStart.enabled || this._themeSending) {
        this.setData({ 'sheet.show': false, themeBackpackOpen: true, themeBackpackTab: 'game' }); return;
      }
      if (questStart.costOptions && questStart.costOptions.length && questStart.frozenIndex < 0) {
        this.setData({ 'sheet.show': false, themeBackpackOpen: true, themeBackpackTab: 'game',
          themeCostChoice: { row: questStart, selected: -1 } }); return;
      }
      const context = { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
        sessionId: String((this._routeState || {}).sessionId || ''), epoch: this._playLoadEpoch };
      this._questStartFor = String(node.nodeId);
      return this._startCmdWait(node, Promise.resolve(this._themeGameplayCommand({ operation: 'QUEST_START', contentId: questStart.key })))
        .then(ok => {
          if (ok === true && this._questStartFor === String(node.nodeId) && this._isPlayAccountCurrent()
              && context.owner === this._playOwner && context.sessionKey === this._sessionKey()
              && context.sessionId === String((this._routeState || {}).sessionId || '') && context.epoch === this._playLoadEpoch) this.startGame(node);
        })
        .finally(() => { if (this._questStartFor === String(node.nodeId)) this._questStartFor = ''; });
    }
    if (String(this._playKitNodeId) !== String(node.nodeId)) {
      this._playKitNodeId = node.nodeId;
      this.setData({ playKit: { show: false, kit: null } });
    }
    if (node.hasAdvanced && this._advancedReadyNodeId !== node.nodeId) {
      /* 详情卡「开始任务」进来也认「首个会话视图已做完 → 直接接着走」,与故事里打开同一口径:
         退出前做完没点继续、重进时以前会把第一个玩法空白重开(估数显示未答、找东西 0/3),
         再点交就是「这一题已经答过了 / 已经全部找到了」的死循环(2026-10-27 生产实测)。 */
      if (!node.done) this._freshStoryGame = String(node.nodeId);
      const open = () => { if ((this.data.dice || {}).on) this._quizSeat(node); this.setData({ 'sheet.show': false, chapterGameAnchor: '', advancedPlay: { show: true, node, inline: this._flowInlineOpen === String(node.nodeId) } }); this._flowInlineOpen = ''; };
      if (!this._startWait || !this._startWait(node, open)) open();
      return;
    }
    /* 玩法已通过、本站靠到达收尾(vm 0/5/8/9/10,与 onAdvancedReady 同一白名单):详情卡的「开始任务」
       走到达,不进老任务页 —— 老任务页只写了 vm 1/2/3/4/6,这几个进去只剩标题与录音、零按钮。 */
    if (node.hasAdvanced && ([0, 5, 8, 9, 10].includes(Number(node.vm)) || this._arrivesWithoutPhoto(node))) { this.onSheetGoTap(); return; }
    const chips = [];
    if (node.duration) chips.push({ ic: '⏱', v: node.duration });
    if (node.difficulty) chips.push({ ic: '◇', v: node.difficulty });
    if (node.players) chips.push({ ic: '人', v: node.players });
    const opts = [];
    const optMedia = node.optionMedia || {};
    if (node.options) ['A', 'B', 'C', 'D'].forEach((k) => {
      if (!node.options[k]) return;
      const media = optMedia[k] || {};
      opts.push({ k, v: node.options[k], img: media.img || '', audio: media.audio || '' });
    });
    this.setData({
      hintUnlocking: this._isLegacyHintPending(node.nodeId), scanning: false,
      screen: 'gamePlay', 'sheet.show': false,   // 启动页(p02)已删:详情卡直接进任务
      game: {
        nodeId: node.nodeId, num: node.num, vm: node.vm, title: node.gameTitle || '本站任务',
        cover: node.cover, chips, story: node.story, rule: node.rule, materials: node.materials,
        qname: node.question || '依据现场线索作答', opts,
        qImg: node.questionImg, qAudio: node.questionAudio,
        audio: node.audio, audioDur: node.audioDur, photoDesc: node.photoDesc,
        feedback: node.feedback, passText: this._passTextForSetData(node),
        reveal: (!!node.done || !!node.gameDone || node.revealed === true || String(node.routeNodeState || '').toUpperCase() === 'COMPLETED' || /^(SOLVED|REVEALED|SKIPPED)$/.test(String(node.completionMode || '').toUpperCase())) ? (node.reveal || '') : '',
        hint1: node.hint1, hint2: node.hint2,
        hintLocked: !!node.hintLocked, hintCost: node.hintCost || 0, hintCount: node.hintCount || 0,
        puzzleScoring: !!node.puzzleScoring,
        difficulty: node.difficulty || '',
        mistakeCooldownSec: node.mistakeCooldownSec,
        remoteFallbackImage: node.remoteFallbackImage || '',
        medalName: node.medalName, medalImg: node.medalImg, couponId: node.couponId
      },
      answerInput: '', answerSel: '', photoTaken: false, gWrong: false, gRight: null,
      gNetErr: this._gameWriteUnknown ? this._gameWriteUnknownMessage : '',
      gNetRetryable: false, gWriteUnknown: !!this._gameWriteUnknown,
      shownHints: node.usedHints || [], revealed: false, wrongCount: 0,
      puzzleScoreCap: node.puzzleScoreCap == null ? 100 : node.puzzleScoreCap,
      costLine: (node.answerCost || {}).line || '', triesExhausted: false,   // r17 #9:点之前就写明「再错 −15」(服务端原句)
      // 锁态:按钮仍显示(文案带积分价),点击走解锁确认;明文态与原逻辑一致(hint2-only 也可看)
      canHint: node.puzzleScoring ? (node.usedHints || []).length < node.hintCount : (!!(node.hint1 || node.hint2) || !!node.hintLocked),
      canReveal: node.puzzleScoring && node.hintCount > 0 && (node.usedHints || []).length >= node.hintCount,
      hintLabel: node.hintLocked ? hintCostLabel(node.hintCost)
        : node.puzzleScoring ? puzzleHintLabel((node.usedHints || []).length, node.hintCount)   // P-25:下一条是第几条 + 点之前就写代价
        : plainHintLabel((node.usedHints || []).length, node.hintCount || ((node.hint1 ? 1 : 0) + (node.hint2 ? 1 : 0)))
    }, () => { if (node.vm === 6) this.loadPreference(node); this._autoStationVoice(node); if (!node.done) this.loadHelpLadder(); });
  },
  /** QA-451:拍照站(vm 2)在玩法里点了「不拍照，继续」,服务端回 photoCheck.finishByArrive=true:本站改由「我已到达」收尾,
   *  不再要第二张照片。旧服务端没有这个字段 → 照旧进拍照页;滤镜拍照与自由探索(mode 2)的店不适用。 */
  _arrivesWithoutPhoto(node) {
    return !!node && Number(node.vm) === 2 && !node.filterShot && Number(this.data.mode) !== 2
      && this._arriveWithoutPhotoNodeId === node.nodeId;
  },
  async onAdvancedReady(e) {
    if (!this._isPlayAccountCurrent()) return;
    const active = this.data.advancedPlay, node = active.node;
    if (!active.show || !node || (e.detail && e.detail.nodeId != null && e.detail.nodeId !== node.nodeId)) return;
    if (this._themeChallengeNodeId === Number(node.nodeId)) {
      this._themeChallengeNodeId = null;
      this.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } });
      this.refreshThemeBackpack();
      return;
    }
    this._noteFirstTry(node); const context = { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),   // routes16 五轮 BUG-5:玩法站一次过关记进本局存档(纪念卡「一次答对」)
      epoch: this._playLoadEpoch, active, chapter: this.data.chapter,
      component: this._advancedGameComponent() };
    this._advancedReadyIntent = context;
    const scopeCurrent = () => this._isPlayAccountCurrent() && this._advancedReadyIntent === context
      && context.owner === this._playOwner && context.epoch === this._playLoadEpoch
      && context.sessionKey === this._sessionKey() && String((this.data.chapter || {}).id) === String((context.chapter || {}).id);
    const current = () => scopeCurrent() && this.data.advancedPlay === active
      && active.show && active.node === node && this._advancedGameComponent() === context.component;
    // 玩法作答可能更新路线变量和版本，收尾写入前先读取新的权威版本。
    if (!this.data.isPreview && !this.data.isMock && this._quizSent !== String(node.nodeId)
        && this._routeState
        && (this._routeState.routeMode === 'BRANCH_GRAPH' || this._routeState.sessionId)) {
      if (!(await this.refreshRouteState()) || !current()) {
        if (this._advancedReadyIntent === context) {
          this._advancedReadyIntent = null;
          direct.retry(this);
        }
        return;
      }
    } else if (!current()) return;
    if (direct.land(this, node)) return;
    this._advancedReadyNodeId = node.nodeId;
    const readyState = (context.component && context.component.data && context.component.data.state) || {};
    const photoCheck = (readyState.playKit || {}).photoCheck || {};
    this._arriveWithoutPhotoNodeId = photoCheck.finishByArrive === true ? node.nodeId : null;
    const closed = { show: false, node: null };
    this.setData({ advancedPlay: closed, playKit: { show: false, kit: null }, 'sheet.node': node }, () => {
      if (!scopeCurrent() || this.data.advancedPlay !== closed) return;
      this._advancedReadyIntent = null;
      const q = this._quizNow;
      if (!this.data.carol && q && q.done && !q.more && q.nodeId === String(node.nodeId)) this._quizDrop();
      if (this._hasGenericProofFlow()) {
        this.setData({ themeBackpackOpen: true, themeBackpackTab: 'game' });
        this.refreshThemeBackpack();
        return;
      }
      const config = node.advancedConfig || {};
      if ((config.qa && config.qa.enabled && config.qa.mode === 'SHOT') || (config.scan && config.scan.enabled)) {
        this.onArriveTap();
        return;
      }
      /* vm 0/5 靠到达收尾;8/9/10(猜数字/猜图/找东西)也是 —— 后端
         ValidationMethod.completesOnArrive 白名单就把这三个算作「arrive 收尾」。
       以前只放 0/5 过,其余全被塞进 startGame:守卫刚被 _advancedReadyNodeId
       放行,于是落到老任务页 —— 那屏只写了 vm 1/2/3/4/6,这三个进来只剩一屏
       标题文字、零按钮的死路。 */
      if (node.vm === 0 || node.vm === 5 || node.vm === 8 || node.vm === 9 || node.vm === 10 || this._arrivesWithoutPhoto(node)) {
        if (this._quizCome(node) || this._cardLate(node)) return;
        this.setData({ 'sheet.show': false, sheetOut: false });
        this.onSheetGoTap();
      } else {
        this.startGame();
      }
    });
  },
  /** 弹层模式的站点配乐:advanced-game 不自己出声,交给本页唯一的站点配乐通道。 */
  onAdvancedBgm(e) {
    const music = e && e.detail && e.detail.music;
    if (!music || !this.data.advancedPlay.show) { this._panelBgm = false; this._stopStationBgm(); return; }
    this._panelBgm = true;
    this._syncStationBgm(music);
  },
  onAdvancedClose() { if (this._passBackContinue()) return;   // z22/z23 过关屏返回 = 继续故事
    this._advancedReadyIntent = null;
    this._panelBgm = false;
    this._stopStationBgm();
    const node = this.data.advancedPlay.node;
    if (node && this._themeChallengeNodeId === Number(node.nodeId)) {
      this._themeChallengeNodeId = null;
      this.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } });
      this.refreshThemeBackpack();
      return;
    }
    this.setData({ advancedPlay: { show: false, node: null },
      playKit: { show: false, kit: null },
      'sheet.show': !this.data.chapterFull && !!node && !(this.data.dice || {}).on, 'sheet.node': node || null });
    if (this.data.chapterFull) {
      this.openChapterFull();
    }
  },
  /** P-11:答对那一刻。服务端已判对并落了完成事实;这里只决定回故事流之前停不停这一拍。 */
  _answerRight(nodeId, data, msg) {
    const found = (this.data.nodes || []).find((n) => String(n.nodeId) === String(nodeId)) || {};
    const passText = String(found.passText || '').trim() || this._heldPassLookup(nodeId);
    const node = passText && passText !== String(found.passText || '').trim()
      ? Object.assign({}, found, { passText }) : found;
    const moment = rightMoment({ data, node, mode: this.data.mode, genericProof: this._hasGenericProofFlow() });
    if (!moment) { if (msg) cyToast(msg); this.onComplete(nodeId, data); return; }
    this._flushAnswerRight();
    let done = false;
    const go = () => {
      if (done) return; done = true;
      if (this._answerRightTimer) { clearTimeout(this._answerRightTimer); this._answerRightTimer = null; }
      this._answerRightPending = null;
      this.setData({ gRight: null });
      this.onComplete(nodeId, data);
    };
    this._answerRightPending = go;
    this.setData({ gRight: { text: moment.text, reveal: moment.reveal, fragment: moment.fragment, hold: moment.hold }, gWrong: false });
    if (!moment.hold) this._answerRightTimer = setTimeout(go, RIGHT_AUTO_MS);
  },
  /** 「继续」/ 关题卡 / 离页:答对的完成回执必须照常落到本页,不能因为停了一拍就丢。 */
  _flushAnswerRight() {
    const pending = this._answerRightPending;
    if (pending) pending();
  },
  continueAfterRight() { this._flushAnswerRight(); },
  closeGame() {
    if (this._answerRightPending) { this._flushAnswerRight(); return; }
    // M9 埋点:任务界面未完成即退出 → node_abandon
    const g = this.data.game;
    if (g && g.nodeId && !this.data.isPreview && !this.data.isMock) {
      const n = this.data.nodes.find((x) => x.nodeId === g.nodeId);
      if (n && !n.done) analytics.track('node_abandon', { bizType: 'topic', bizId: this.data.topicId, properties: { nodeId: g.nodeId, via: 'game' } });
    }
    this._preferenceEpoch = (this._preferenceEpoch || 0) + 1;
    this.stopAudio(); this.clearGameNetworkError(); this.setData({ screen: '', scanning: false, hintUnlocking: false, gNetRetryable: false });
  },
  onInput(e) { this.setData({ answerInput: e.detail.value, gWrong: false }); },   // P-10:描红的输入框下一次输入即清
  selOpt(e) { this.setData({ answerSel: e.currentTarget.dataset.k, gWrong: false }); },
  _isPreferenceContextCurrent(context) {
    return !!context && this._preferenceContext === context && context.epoch === this._preferenceEpoch
      && this._isLegacyGameCurrent(context.viewContext);
  },
  loadPreference(node) {
    if (this.data.isPreview) {
      this.setData({ preference: { loading: false, error: '偏好题暂不支持预览，可跳过玩法继续查看故事', steps: [], submitting: false, result: null } });
      return;
    }
    if (!this._isPlayAccountCurrent() || !node || node.nodeId !== this.data.game.nodeId) return;
    const that = this;
    const nodeId = node.nodeId;
    const epoch = (this._preferenceEpoch || 0) + 1;
    this._preferenceEpoch = epoch;
    const context = { epoch, nodeId, viewContext: this._legacyGameContext() };
    this._preferenceContext = context;
    this._preferenceResultContext = null;
    this.setData({ preference: {
      loading: true, error: '', steps: [], stepIndex: 0, choices: {}, inheritedTags: [],
      answerHere: false, submitting: false, result: null, pendingTag: null,
      tagDisclosure: null, progress: null, availableTagValues: []
    } });
    req('/api/play/preference/' + nodeId, 'GET', this._sessionParams()).then((r) => {
      if (!that._isPreferenceContextCurrent(context)) return;
      if (r.code == 200 || r.code == '200') {
        const d = r.data || {};
        that.setData({
          'preference.loading': false,
          'preference.steps': Array.isArray(d.steps) ? d.steps : [],
          'preference.inheritedTags': Array.isArray(d.inheritedTags) ? d.inheritedTags : []
        });
      } else {
        that.setData({ 'preference.loading': false, 'preference.error': r.msg || '偏好题加载失败' });
      }
    });
  },
  retryPreference() {
    const node = (this.data.nodes || []).find((n) => n.nodeId === this.data.game.nodeId);
    if (node) this.loadPreference(node);
  },
  answerPreferenceHere() { this.setData({ 'preference.answerHere': true }); },
  selectPreferenceOption(e) {
    const stepKey = e.currentTarget.dataset.step;
    const optionKey = e.currentTarget.dataset.option;
    this.setData({ ['preference.choices.' + stepKey]: optionKey });
  },
  nextPreferenceStep() {
    const p = this.data.preference;
    const step = p.steps[p.stepIndex];
    if (!step || !p.choices[step.key]) return cyToast('先选一个更像你的答案');
    if (p.stepIndex < p.steps.length - 1) {
      this.setData({ 'preference.stepIndex': p.stepIndex + 1 });
      return;
    }
    this.submitPreference({ choices: p.choices });
  },
  useInheritedPreference(e) {
    this.submitPreference({ choices: {}, reuseTagCode: e.currentTarget.dataset.code });
  },
  submitPreference(payload) {
    if (this.data.isPreview) { cyToast('预览中可跳过此玩法'); return; }
    const context = this._preferenceContext;
    if (!this._isPreferenceContextCurrent(context) || this.data.preference.submitting) return;
    const that = this;
    const nodeId = this.data.game.nodeId;
    const intent = { context };
    this._preferenceWriteIntent = intent;
    const current = () => this._preferenceWriteIntent === intent && this._isPreferenceContextCurrent(context);
    const original = Object.assign({}, payload, { choices: Object.assign({}, payload.choices || {}) });
    this.setData({ 'preference.submitting': true, 'preference.error': '' });
    this._withThoughtSync(() => req('/api/play/preference/' + nodeId + '/submit', 'POST',
      this._routeWritePayload('preference', nodeId, original), { 'content-type': 'application/json' }), current)
      .then((r) => {
        if (!current() || r && r.obsolete) return;
        if (r.code == 200 || r.code == '200') {
          that._resolveRouteAction('preference', nodeId);
          const d = r.data || {};
          if (d.needsTiebreak && d.tiebreak) {
            const steps = that.data.preference.steps.slice();
            if (!steps.some((s) => s.key === d.tiebreak.key)) steps.push(d.tiebreak);
            that.setData({ 'preference.submitting': false, 'preference.steps': steps, 'preference.stepIndex': steps.length - 1 });
            return;
          }
          that._preferenceResultContext = { context, nodeId, progress: d.progress || {} };
          that.setData({
            'preference.submitting': false,
            'preference.result': d.evaluation || null,
            'preference.pendingTag': d.pendingTag || null,
            'preference.tagDisclosure': d.tagDisclosure || null,
            'preference.progress': d.progress || null,
            'preference.availableTagValues': Array.isArray(d.availableTagValues) ? d.availableTagValues : []
          });
        } else if (that._handleRouteConflict(r, 'preference', nodeId)) {
          that.setData({ 'preference.submitting': false, 'preference.error': '路线状态已更新，请重新确认当前选择' });
        } else {
          if (!r.netFail && !r.httpFail) that._resolveRouteAction('preference', nodeId);
          that.setData({ 'preference.submitting': false, 'preference.error': r.msg || '结果没有生成，请重试' });
        }
      }).catch(() => {
        if (current()) this.setData({ 'preference.submitting': false, 'preference.error': '结果没有生成，请重试' });
      }).finally(() => {
        if (this._preferenceWriteIntent === intent) this._preferenceWriteIntent = null;
      });
  },
  _preferenceTagContext(tag) {
    return { preference: this._preferenceContext, tag };
  },
  _isPreferenceTagContextCurrent(context) {
    return !!context && this._isPreferenceContextCurrent(context.preference)
      && this.data.preference.pendingTag === context.tag;
  },
  _hasPreferenceTagWrite() {
    return !!this._preferenceTagIntent && this._isPreferenceTagContextCurrent(this._preferenceTagIntent.context);
  },
  _finishPreferenceTagWrite(intent) {
    if (this._preferenceTagIntent !== intent) return;
    this._preferenceTagIntent = null; this._preferenceTagWrite = false;
  },
  confirmPreferenceTag() {
    if (this.data.isPreview) { cyToast('预览中可跳过此玩法'); return; }
    const tag = this.data.preference.pendingTag;
    const context = this._preferenceTagContext(tag);
    if (!tag || !tag.id || !this._isPreferenceTagContextCurrent(context) || this._hasPreferenceTagWrite()) return;
    const intent = { context };
    this._preferenceTagIntent = intent; this._preferenceTagWrite = true;
    req('/api/play/tag/' + tag.id + '/confirm', 'POST', {}).then((r) => {
      const current = this._preferenceTagIntent === intent && this._isPreferenceTagContextCurrent(context);
      this._finishPreferenceTagWrite(intent);
      if (!current) return;
      if (r.code == 200 || r.code == '200') this.setData({ 'preference.pendingTag': r.data });
      else cyToast(r.msg || '标签没有确认成功');
    }).catch(() => {
      const current = this._preferenceTagIntent === intent && this._isPreferenceTagContextCurrent(context);
      this._finishPreferenceTagWrite(intent);
      if (current) cyToast('标签没有确认成功');
    });
  },
  correctPreferenceTag() {
    const tag = this.data.preference.pendingTag;
    const values = this.data.preference.availableTagValues || [];
    const context = this._preferenceTagContext(tag);
    if (!tag || !tag.id || !values.length || !this._isPreferenceTagContextCurrent(context) || this._hasPreferenceTagWrite()) return;
    this._preferenceTagSheet = { context, values: values.slice() };
    this.setData({ tagSheetShow: true, tagSheetItems: values });
  },
  onTagSheetCancel() { this._preferenceTagSheet = null; this.setData({ tagSheetShow: false }); },
  onTagSheetSelect(e) {
    if (this.data.isPreview) { cyToast('预览中可跳过此玩法'); return; }
    const sheet = this._preferenceTagSheet;
    this._preferenceTagSheet = null;
    this.setData({ tagSheetShow: false });
    if (!sheet || !this._isPreferenceTagContextCurrent(sheet.context)) return;
    const tag = sheet.context.tag, value = sheet.values[e.detail.index];
    if (!tag.id || !value || value === tag.tagValue || this._hasPreferenceTagWrite()) return;
    const intent = { context: sheet.context };
    this._preferenceTagIntent = intent; this._preferenceTagWrite = true;
    req('/api/play/tag/' + tag.id + '/correct', 'POST', { tagValue: value }, { 'content-type': 'application/json' }).then((r) => {
      const current = this._preferenceTagIntent === intent && this._isPreferenceTagContextCurrent(sheet.context);
      this._finishPreferenceTagWrite(intent);
      if (!current) return;
      if (r.code == 200 || r.code == '200') {
        this.setData({ 'preference.pendingTag': r.data }); cyToast('已改为 ' + value);
      } else cyToast(r.msg || '结果没有改成功');
    }).catch(() => {
      const current = this._preferenceTagIntent === intent && this._isPreferenceTagContextCurrent(sheet.context);
      this._finishPreferenceTagWrite(intent);
      if (current) cyToast('结果没有改成功');
    });
  },
  skipPreferenceTag() { this.setData({ 'preference.pendingTag': null }); },
  finishPreferenceResult() {
    const result = this._preferenceResultContext;
    if (!result || !this._isPreferenceContextCurrent(result.context)) return;
    this._preferenceResultContext = null;
    this.onComplete(result.nodeId, result.progress);
  },
  _legacyGameContext() {
    return { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
      epoch: this._playLoadEpoch, game: this.data.game };
  },
  _isLegacyGameCurrent(context) {
    return this._isPlayAccountCurrent() && context.owner === this._playOwner
      && context.sessionKey === this._sessionKey()
      && context.epoch === this._playLoadEpoch && context.game === this.data.game;
  },
  /** 相机 / 扫码是原生页:打开时本页走 onHide(加载代次 +1),回来时再 onShow。回调里只认「还是这一局、
   *  这一站的任务页仍开着」,不认加载代次 —— 否则拍好的照片、扫到的码一律被当成过期结果丢掉,这一站永远交不上。 */
  _isLegacyGameReturn(context) {
    return this._isPlayAccountCurrent() && context.owner === this._playOwner
      && context.sessionKey === this._sessionKey() && this.data.screen === 'gamePlay'
      && context.game === this.data.game;
  },
  scanGame() {
    if (this._gameWriteUnknown) return;
    const that = this, context = this._legacyGameContext();
    if (!this._isLegacyGameCurrent(context)) return;
    let settled = false;
    this.setData({ scanning: true });
    wx.scanCode({
      onlyFromCamera: true,
      success(r) {
        if (settled || !that._isLegacyGameReturn(context)) { that.setData({ scanning: false }); return; }
        settled = true; that.setData({ scanning: false }); that.checkin(context.game.nodeId, r.result, 'game');
      },
      fail(error) {
        if (settled || !that._isLegacyGameReturn(context)) { that.setData({ scanning: false }); return; }
        settled = true;
        that.setData({ scanning: false });
        if (!isScanCancelled(error)) that.recordGameNetworkFailure('未能打开扫码，请检查相机权限后重试', { type: 'gameScan', viewContext: context });
      }
    });
  },
  photoGame() {
    if (this._gameWriteUnknown) return;
    const that = this, g = this.data.game, context = this._legacyGameContext();
    if (!this._isLegacyGameCurrent(context)) return;
    if (this.data.isPreview || this.data.isMock) { this.onComplete(g.nodeId, {}); return; }
    let picked = false;
    this._openShotPick(g.photoDesc, function (urls) {
      if (picked || !that._isLegacyGameReturn(context)) return;
      picked = true;
      const pic = (urls && urls[0]) || '';
      if (!pic) return;
      that.setData({ photoTaken: true, gNetErr: '', gNetRetryable: false });
      that.submitPhoto(g.nodeId, pic);
    });
  },
  /** 拍照 / 作答 / 看答案三种写入的开头:页面还是这一局、没有别的写入在路上,才开一次 */
  _openGameWrite() {
    const viewContext = this._legacyGameContext();
    if (!this._isLegacyGameCurrent(viewContext)) return null;
    if (!this.beginGameWrite()) { tap.busy(this, 'answer'); return null; }
    const retryAttempt = this._retryGameAttempt || null;
    const context = this._beginRouteWriteContext('_gameWrite');
    return { viewContext, retryAttempt, context, isCurrent: () => this._isRouteWriteContextCurrent(context) && this._isLegacyGameCurrent(viewContext) };
  },
  submitPhoto(nodeId, pic) {
    const write = this._openGameWrite(); if (!write) return;
    const { viewContext, retryAttempt, context, isCurrent } = write;
    let committed = false;
    let notSent = false;
    const that = this;
    const attempt = { type: 'photo', nodeId, pic, viewContext }; this._noteMine(nodeId, { img: pic });
    this._lastGameAttempt = attempt;
    this._withThoughtSync(() => {
      attempt.payload = this._legacyGameWritePayload('photo', 'photo', nodeId, { nodeId, picUrl: pic }, retryAttempt);
      return req('/api/play/photo', 'POST', attempt.payload);
    }, isCurrent)
      .then((r) => {
        // L01-022:先别放行。成功分支里抛错时,catch 还要能认出这次写入仍是当前这一次。
        if (!isCurrent()) return;
        if (r.code == 200 || r.code == '200') {
          committed = true;
          that._resolveRouteAction('photo', nodeId);
          that.clearGameNetworkError();
          that.onComplete(nodeId, r.data);
          that._applyAiScore(nodeId, r.data);
        } else if (that._handleRouteConflict(r, 'photo', nodeId)) return;
        else if (r.httpFail) {
          that.recordGameHttpUnknown(r.msg);
        } else if (r.netFail) {
          notSent = true;
          that.recordGameNetworkFailure('照片上传没有送达', attempt);
        } else {
          committed = true;
          that._resolveRouteAction('photo', nodeId);
          that._lastGameAttempt = null;
          that.setData({ gNetErr: r.msg || '照片未上传成功，请重新选择', gNetRetryable: false });
          if (that._hasGenericProofFlow()) return that._readGenericProof(nodeId);
        }
      }).catch(() => {
        console.error('[play] photo handler error');   // L01-022:成功分支里抛错不再被静默吞掉
        if (!isCurrent() || committed || !notSent) return;
        that.recordGameNetworkFailure('照片上传没有送达', attempt);
      }).finally(() => {
        that._finishRouteWriteContext(context);
      });
  },
  submitGame() {
    if (this._gameWriteUnknown) return;
    if (this.data.mistakeCooldown && this.data.mistakeCooldown.left > 0) return;
    if (this.data.triesExhausted && !this._retryGameAttempt) return;   // r17 #9:机会用完只剩看答案
    const g = this.data.game;
    const retry = this._retryGameAttempt;
    const rawAnswer = retry && retry.type === 'answer' ? retry.answer : (g.vm == 3 ? this.data.answerSel : this.data.answerInput);
    const answer = typeof rawAnswer === 'string' ? rawAnswer.trim() : rawAnswer;   // E-A8 纯空格不算答案
    const readback = this._verifyReadback === true; this._verifyReadback = false;
    if (!answer && !readback) return this.setData({ gWrong: true, 'game.feedback': '先把答案填上再提交。' });
    if (this.data.isPreview || this.data.isMock) { this.onComplete(g.nodeId, {}); return; }   // 路线级预览只跳过服务端判题,不跳过空值校验
    /* 业主 2026-11-13 取代逐站 50 米:只有开局(本局还没有完成站)时答案随带当前定位,服务端按 300 米开局校验判;
       还没有定位就先请求定位、给提示,不发请求(没有定位一定会被拒,不该算一次提交)。 */
    const gameNode = (this.data.nodes || []).find((n) => String(n.nodeId) === String(g.nodeId));
    const located = Number(this.data.mode) === 1 && !this._deskStart() && gameNode && gameNode.lat && gameNode.lng && (this._startLocationNeeded() || this._forceStartFix === true);
    if (located && !this._loc) {
      this.setData({ gWrong: false, gNetErr: '开局前请先开启定位，在起点 ' + ARRIVAL_START_RADIUS_TEXT + '内再开始', gNetRetryable: false });
      this._locateThen(() => this.submitGame());   // 授权后用原答案接着提交
      return;
    }
    const write = this._openGameWrite(); if (!write) return;
    const { viewContext, retryAttempt, context, isCurrent } = write;
    let committed = false;
    let notSent = false;
    const attempt = { type: 'answer', nodeId: g.nodeId, answer, viewContext }; this._noteMine(g.nodeId, this._legacyMine(g, answer));   // STORY-FLOW 1211:完成卡写「你的答案」
    const that = this;
    tap.wait(this, 'answer', this._withThoughtSync(() => {
      const fix = located && this._loc ? { longitude: this._loc.longitude, latitude: this._loc.latitude, accuracy: this._loc.accuracy } : {};
      attempt.payload = this._legacyGameWritePayload('answer', 'answer', g.nodeId, Object.assign({ nodeId: g.nodeId, answer }, this._startModeParams(), fix), retryAttempt);
      // 作答的每种结果(答错 / 未到 50 米 / 业务拒绝 / 未送达)都在题卡里就地写明,不再额外弹全局 toast(实走复核:同一句话出现两遍)
      return req('/api/play/answer', 'POST', attempt.payload, undefined, true);
    }, isCurrent))
      .then((r) => {
        // L01-022:先别放行。成功分支里抛错时,catch 还要能认出这次写入仍是当前这一次。
        if (!isCurrent()) return;
        if (r.code == 200 || r.code == '200') { committed = true; if (!that.data.wrongCount) that._right = (that._right || 0) + 1; that._clearPlayCooldown(); that._resolveRouteAction('answer', g.nodeId); that._forceStartFix = false; that.clearGameNetworkError(); that._answerRight(g.nodeId, r.data, r.msg); }   // P-11:答对先在题卡里停一拍「对了」+ 揭示 / 碎片,再回故事流
        else if (that._handleRouteConflict(r, 'answer', g.nodeId)) return;
        // 请求没送到 ≠ 服务端判你答错。原码把 code!=200 一律记 wrongCount++,断网提交两次
        // 就满足 canReveal(wc>=2) —— 系统替你答错两次、直接把答案揭示了。
        else if (r.httpFail) that.recordGameHttpUnknown(r.msg);
        else if (r.netFail) { notSent = true; that.recordGameNetworkFailure('提交没送出去，检查网络后重试', attempt); }
        // 还没到站(50 米围栏)不是答错:按提示条显示,不标红、不计错(实走 A20)
        else if (r.errorCode === 'ARRIVE_FIRST') {
          committed = true;
          that._resolveRouteAction('answer', g.nodeId);
          that._lastGameAttempt = null;
          that.setData({ gWrong: false, gNetErr: r.msg || '先到这一站附近，再开始作答', gNetRetryable: false });
          // E-C6:定位类拒绝(没带坐标 / 过期 / 无效)= 本地与服务端对「是否开局」看法不一致,重新定位后带着原答案再交一次
          if (locOnce.needsFreshFix(r) && Date.now() - (that._answerFixRetryAt || 0) > 30000) {
            that._answerFixRetryAt = Date.now(); that._forceStartFix = true;
            if (that.data.gpsOk) that._relocateForced(() => that.submitGame());
            else { that._loc = null; that._locateThen(() => that.submitGame()); }
          }
        }
        else {
          committed = true;
          that._resolveRouteAction('answer', g.nodeId);
          that._lastGameAttempt = null;
          // ★ 只有后端标了「答案错」(data.answerWrong)才计一次错。业务拒绝(活动已结束/未报名/
          //   先扫码进店/本章未放行…)原来也被计成答错,连碰两次业务错误就解锁「揭示答案」——
          //   等于系统替玩家答错两次。业务拒绝只提示,不计数、不解锁。
          const answerWrong = !!(r.data && r.data.answerWrong);
          const gate = answerGate(r, that.data), d = r.data || {};   // r17 #9 服务端冷却 / 机会用完
          if (gate) { const p = gate.patch; if (gate.wait) that._startPlayCooldown(gate.wait); return that.setData({ gWrong: p.gWrong, gNetErr: p.gNetErr, gNetRetryable: p.gNetRetryable, triesExhausted: p.triesExhausted, canReveal: p.canReveal, costLine: p.costLine }); }   // 字段写全(动态 setData 门禁)
          const refusal = answerWrong ? null : refusalState(r, !that.data.activityId);
          if (refusal) { that.setData({ gWrong: false, gNetErr: '', gNetRetryable: false, emptyTip: refusal.emptyTip, emptyKind: refusal.emptyKind }); return; }
          const wc = answerWrong ? that.data.wrongCount + 1 : that.data.wrongCount;
          if (answerWrong) that._stageEvent('wrong_answer', g.nodeId);   // CG-01-P2-9
          if (answerWrong) that._wrongN = (that._wrongN || 0) + 1;   // proto-sheets 我的游玩记录「答错 N 次」
          if (answerWrong) that._momentWrong(r.data);   // r17-L10 #15:判定回包里服务端选好的 reactiveLine(L13)才出声
          if (answerWrong) {
            motion.haptic({ reducedMotion: that.data.reducedMotion, type: 'heavy' });   // proto-1208 原型 stop.js 答错 60ms 一下长震,light 太轻
            // r17 #9:冷却以服务端为准(2/5/10 秒);老服务端没给时才回退本地分级口径。
            that._startPlayCooldown(d.retryAfterSec != null ? d.retryAfterSec : cooldownSecondsFor({
              mistakeCooldownSec: g.mistakeCooldownSec,
              difficulty: g.difficulty || that.data.topicDifficulty || '',
              enabled: g.mistakeCooldownSec !== 0,
            }));
          }
          const exhausted = !!d.triesExhausted;
          if (answerWrong) { that.setData({ costLine: d.line || '', triesExhausted: exhausted }); that.noteHelpWrong(d.wrongCount || wc); }   // r17 #10 入口脉动
          // 红框 + 错答文案只给真答错;其余业务拒绝在题卡提示条里如实写明,不标红、不改题目反馈
          if (answerWrong) that.setData({ gWrong: true, gNetErr: '', gNetRetryable: false, wrongCount: wc, 'game.feedback': r.msg || g.feedback, canReveal: exhausted || (wc >= 2 && (!!g.reveal || !!g.puzzleScoring)) });
          else that.setData({ gWrong: false, gNetErr: r.msg || '暂时不能作答', gNetRetryable: false });
          if (that._hasGenericProofFlow()) return that._readGenericProof(g.nodeId);
        }
      }).catch(() => {
        console.error('[play] answer handler error');   // L01-022:成功分支里抛错不再被静默吞掉
        if (!isCurrent() || committed || !notSent) return;
        that.recordGameNetworkFailure('提交没送出去，检查网络后重试', attempt);
      }).finally(() => {
        that._finishRouteWriteContext(context);
      });
  },
  _legacyHintBusinessKey(nodeId) {
    return JSON.stringify([this._boundPlayOwner(), this._sessionKey(), (this._routeState || {}).sessionId || '', String(nodeId)]);
  },
  _isLegacyHintPending(nodeId) {
    return !!(this._legacyHintPending && this._legacyHintPending[this._legacyHintBusinessKey(nodeId)]);
  },
  _beginLegacyHint() {
    const context = this._legacyGameContext(), key = this._legacyHintBusinessKey(context.game.nodeId);
    const pending = this._legacyHintPending = this._legacyHintPending || {};
    if (pending[key]) return null;
    const intent = { context, key, pending };
    pending[key] = intent; this._legacyHintIntent = intent;
    return intent;
  },
  _isLegacyHintCurrent(intent) {
    return !!intent && this._legacyHintIntent === intent && this._isLegacyGameCurrent(intent.context);
  },
  _finishLegacyHint(intent) {
    if (!intent) return;
    if (intent.pending[intent.key] === intent) delete intent.pending[intent.key];
    if (this._legacyHintIntent === intent) this._legacyHintIntent = null;
    const game = this.data.game;
    if (this._isPlayAccountCurrent() && game && this._legacyHintBusinessKey(game.nodeId) === intent.key
        && !this._isLegacyHintPending(game.nodeId)) this.setData({ hintUnlocking: false });
  },
  useHint() {
    const g = this.data.game;
    if (!this._isPlayAccountCurrent()) return;
    if (!this.data.isPreview && g.puzzleScoring && this.data.mode === 1) {
      if (this.data.hintUnlocking) return;
      const level = this.data.shownHints.length + 1;
      const intent = this._beginLegacyHint();
      if (!intent) return;
      this.setData({ hintUnlocking: true });
      req('/api/play/puzzle/hint', 'POST', Object.assign(this._sessionParams(), { nodeId: g.nodeId, level }))
        .then((r) => {
          if (!this._isLegacyHintCurrent(intent)) { this._finishLegacyHint(intent); return; }
          if (r.code == 200 || r.code == '200') {
            const hints = Array.isArray(r.data.hints) ? r.data.hints.filter(Boolean)
              : this.data.shownHints.concat([r.data.hint]).filter(Boolean);
            const hintCount = Number(r.data.hintCount || g.hintCount || hints.length);
            // L01-103:服务端给 0 就是 0 分上限(原来 `|| 40` 把它改成 40);没给才沿用当前值
            const capRaw = r.data.scoreCap;
            const scoreCap = capRaw != null && capRaw !== '' && Number.isFinite(Number(capRaw)) ? Number(capRaw) : (this.data.puzzleScoreCap != null ? this.data.puzzleScoreCap : 40);
            const nodeIndex = this.data.nodes.findIndex((n) => String(n.nodeId) === String(g.nodeId));
            const nodes = this.data.nodes.slice();
            if (nodeIndex >= 0) nodes[nodeIndex] = Object.assign({}, nodes[nodeIndex], {
              usedHints: hints,
              puzzleHintLevel: Number(r.data.level) || 0,
              puzzleScoreCap: scoreCap,
            });
            this.setData({   // 一次 setData(原来两次)
              shownHints: hints,
              puzzleScoreCap: scoreCap,
              canHint: hints.length < hintCount,
              canReveal: hints.length >= hintCount,
              hintLabel: puzzleHintLabel(hints.length, hintCount),
              nodes,
            });
          } else {
            cyToast(r.msg || '提示暂时不可用');
          }
          this._finishLegacyHint(intent);
        })
        .catch(() => {
          const current = this._isLegacyHintCurrent(intent);
          this._finishLegacyHint(intent);
          if (!current) return;
          cyToast('提示加载失败，请重试');
        });
      return;
    }
    if (!this.data.isPreview && g.hintLocked) { this.unlockHint(); return; }
    // 按实际配置的提示列表渐进揭示(兼容只配 hint2 的模板,别让人付了分看不到东西)
    const all = [g.hint1, g.hint2].filter(function (t) { return !!t; });
    const hints = this.data.shownHints.slice();
    if (hints.length < all.length) hints.push(all[hints.length]);
    this.setData({ shownHints: hints, canHint: hints.length < all.length, hintLabel: plainHintLabel(hints.length, all.length) });
  },
  // 积分解锁本节点提示:确认弹窗 → 后端扣分(幂等,重复调不重复扣) → 回填明文继续渐进揭示
  unlockHint() {
    if (this.data.isPreview) { this.useHint(); return; }
    const that = this, g = this.data.game;
    if (!this._isPlayAccountCurrent()) return;
    if (this.data.hintUnlocking) return;
    const intent = this._beginLegacyHint();
    if (!intent) return;
    this._stageEvent('hint_open', g.nodeId);   // CG-01-P2-9
    const payload = Object.assign({ nodeId: g.nodeId }, this._sessionParams());
    let confirmed = false;
    this.setData({ hintUnlocking: true }); // 弹窗期间即占位:连点不再叠出第二个弹窗
    // r17 L23 c7-P2-9:上次解锁超时(积分可能已扣)时,再点不再问「确认花 N 积分」,直接核对一次;服务端按 (本人, 本站) 回放,不会二次扣分。
    const recheck = !!(this._hintUnlockUnknown && this._hintUnlockUnknown[g.nodeId]);
    cyModal.show({
      title: recheck ? '核对上次解锁' : '解锁提示',
      content: recheck ? '上次没等到结果，核对一次不会重复扣分' : (Number(g.hintCost) > 0 ? '解锁本节点提示需 ' + g.hintCost + ' 积分，确认解锁？' : '解锁本节点提示？'),
      confirmText: recheck ? '核对一次' : '解锁',
      cancelText: '再想想',
      success(res) {
        if (confirmed) return;
        if (!that._isLegacyHintCurrent(intent)) { that._finishLegacyHint(intent); return; }
        confirmed = true;
        if (!res.confirm) { that._finishLegacyHint(intent); return; }
        app.sendRequest({
          url: '/api/play/hint/unlock', method: 'POST', write: true, // Round5 #10:末段 unlock 不在写动词表,显式标写(游客弹登录)
          // 必须带会话上下文:后端按它验「真的在这场/这个主题里」(与解谜提示同口径),
          // 只发 nodeId 会被拒 —— 否则任何登录用户拿到节点 id 就能读走提示正文。
          data: payload,
          success(resp) {
            if (!that._isLegacyHintCurrent(intent)) return;
            if (resp.code == '200' && resp.data) {
              if (that._hintUnlockUnknown) delete that._hintUnlockUnknown[g.nodeId];
              that.setData({
                'game.hint1': resp.data.hint1 || '',
                'game.hint2': resp.data.hint2 || '',
                'game.hintLocked': false
              });
              that.useHint(); // 解锁后立即揭示第一条
            } else {
              cyToast(app.getRequestErrorMessage(resp, '解锁失败，请重试'));
            }
          },
          fail(resp) {
            if (!that._isLegacyHintCurrent(intent)) return;
            (that._hintUnlockUnknown || (that._hintUnlockUnknown = {}))[g.nodeId] = true;
            cyToast('网络不稳，再点不会重复扣分');
          },
          complete() { that._finishLegacyHint(intent); }
        });
      },
      fail() { if (!confirmed) that._finishLegacyHint(intent); }
    });
  },
  revealAnswer() {
    const g = this.data.game;
    if (this.data.isPreview || !g.puzzleScoring || this.data.mode !== 1) {
      this.setData({ revealed: true, canReveal: false });
      return;
    }
    // r17 #9:看答案前确认「这一站记 0 分」;结果未知的重发不再问(同一动作)。
    if (!this._retryGameAttempt && !this._revealOk) return cyModal.show({ title: '答案', content: '这一站记 0 分', confirmText: '查看',
      success: (res) => { if (res.confirm) { this._revealOk = true; this.revealAnswer(); } } });
    this._revealOk = false;
    const write = this._openGameWrite(); if (!write) return;
    const { viewContext, retryAttempt, context, isCurrent } = write;
    let committed = false;
    let notSent = false;
    const attempt = { type: 'puzzleReveal', nodeId: g.nodeId, viewContext };
    this._lastGameAttempt = attempt;
    this._withThoughtSync(() => {
      attempt.payload = this._legacyGameWritePayload('puzzleReveal', 'puzzleReveal', g.nodeId, { nodeId: g.nodeId }, retryAttempt);
      return req('/api/play/puzzle/reveal', 'POST', attempt.payload);
    }, isCurrent)
      .then((r) => {
        // L01-022:先别放行。成功分支里抛错时,catch 还要能认出这次写入仍是当前这一次。
        if (!isCurrent()) return;
        if (r.code == 200 || r.code == '200') {
          committed = true;
          this._resolveRouteAction('puzzleReveal', g.nodeId);
          this.clearGameNetworkError();
          const answer = (r.data && r.data.answerReveal) || '答案已揭示';
          this._stageEvent('assisted_complete', g.nodeId, { via: 'reveal' });   // CG-01-P2-9
          this.setData({ revealed: true, canReveal: false, puzzleScoreCap: 0, 'game.reveal': answer });
          cyModal.show({
            title: '答案', content: answer, showCancel: false, confirmText: '继续',
            success: () => { if (this._isLegacyGameCurrent(viewContext)) this.onComplete(g.nodeId, r.data || {}); },
          });
        } else if (this._handleRouteConflict(r, 'puzzleReveal', g.nodeId)) return;
        else if (r.httpFail) this.recordGameHttpUnknown(r.msg);
        else if (r.netFail) { notSent = true; this.recordGameNetworkFailure('查看答案请求没有送达', attempt); }
        else {
          committed = true;
          this._resolveRouteAction('puzzleReveal', g.nodeId);
          this._lastGameAttempt = null;
          // r17 #9:看答案还没解锁(先试一次或到站满 90 秒)—— 题卡就地写明服务端原句
          if (r.errorCode === 'ANSWER_LOCKED') return this.setData({ gNetErr: r.msg, gNetRetryable: false });
          cyToast(r.msg || '暂时不能查看答案');
        }
      })
      .catch(() => {
        console.error('[play] puzzleReveal handler error');   // L01-022:成功分支里抛错不再被静默吞掉
        if (!isCurrent() || committed || !notSent) return;
        this.recordGameNetworkFailure('查看答案请求没有送达', attempt);
      })
      .finally(() => {
        this._finishRouteWriteContext(context);
      });
  },

  // ---------- 完成:盖章 + 飞分 + 徽章/券 + 推进 ----------
  /** 探店日进店回执:只合并后端凭证态(arrived/arrivedAt/…),不置 done、不庆祝,
   *  然后带进商家详情页,由三步条接管「拍照 → 出示核销码」。 */
  onShopDayArrived(nodeId, data) {
    const patch = data || {};
    const nodes = this.data.nodes.map((n) => this._nodeForSetData(String(n.nodeId) === String(nodeId) ? Object.assign({}, n, patch) : n));
    this.setData({ nodes, 'sheet.show': false }, () => this.rebuild());
    wx.navigateTo({ url: '/pages/play/merchant/index?nodeId=' + nodeId + '&justScanned=1' });
  },
  _animateCompletedSegment(nodes, nodeId) {
    if (this._routeDrawStop) this._routeDrawStop();
    const segment = completedRouteSegment(nodes, nodeId);
    if (segment.length < 2) return;
    const base = (this.data.fmPolyline || []).filter((line) => !line.gameProgressSegment);
    this._routeDrawStop = motion.routeDraw(segment, (points) => {
      const line = {
        gameProgressSegment: true,
        points: points.map((point) => ({ latitude: point.lat, longitude: point.lng })),
        color: routeColorForKey('confirmed-progress'),
        width: 8,
        borderColor: ROUTE_BORDER_COLOR,
        borderWidth: 2,
        dottedLine: false,
        arrowLine: false,
      };
      this.setData({ fmPolyline: base.concat(line) });
    }, { reducedMotion: this.data.reducedMotion });
  },
  /** P-10/P-11 第四轮:任务型主题先到达、再开始任务、再玩 —— 本站任务只差到达时,带玩法的 0/5 站也靠近即到达(服务端同口径「已记录本局到达，请继续当前任务或操作」)。 */
  /** 第十三轮 m1 P1:任务局里还差到达的其它站(互斥组的另一边不会是「下一站」),供定位自动到达一并判断。 */
  _questArrivalCandidates(primary) {
    if (!this._hasGenericProofFlow()) return [];
    const ids = new Set(((this.data.themeBag || {}).quests || []).filter(row => row.disabledReason === 'NOT_ARRIVED').map(row => String(row.nodeId)));
    return (this.data.nodes || []).filter(n => ids.has(String(n.nodeId)) && !n.done && !(primary && String(primary.nodeId) === String(n.nodeId)));
  },
  _questAwaitsArrival(nodeId) {
    if (!this._hasGenericProofFlow()) return false;
    return ((this.data.themeBag || {}).quests || []).some(row => String(row.nodeId) === String(nodeId) && row.disabledReason === 'NOT_ARRIVED');
  },
  _hasGenericProofFlow() {
    const bag = this.data.themeBag || {};
    return !this.data.isPreview && !this.data.isMock && !!bag.sessionId
      && (bag.runtimeScope === 'PLAYER' || (bag.quests || []).length > 0 || bag.activeQuest || bag.gameplay && bag.gameplay.activeQuest || bag.activeOperation && bag.activeOperation.operationKey);
  },
  _readGenericProof(nodeId, message, domain) {
    const epoch = this._themeEpoch || 0;
    return Promise.allSettled([this.refreshRouteState(), this.refreshThemeBackpack()]).then(reads => {
      if (epoch !== (this._themeEpoch || 0)) return false;
      const node = this._nodeById(nodeId);
      const bag = this.data.themeBag || {};
      const quest = (bag.quests || []).find(row => String(row.nodeId) === String(nodeId));
      const operation = bag.activeOperation || {};
      const confirmed = nodeId != null && (reads[0].status === 'fulfilled' && reads[0].value === true && !!(node && node.done)
        || reads[1].status === 'fulfilled' && reads[1].value === true && (!!(quest && quest.trustedPass === true)
          || String(operation.nodeId) === String(nodeId) && operation.verified === true));
      if (confirmed && domain === 'arrive') this._arrivalWriteUnknown = false;
      if (confirmed && domain === 'game') { this._gameWriteUnknown = false; this._gameWriteUnknownMessage = ''; this.clearGameNetworkError(); }
      if (!confirmed && message) this.diegetic(message);
      return confirmed;
    });
  },
  _captureCompletionEffects() {
    const context = { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
      routeSessionId: String((this._routeState || {}).sessionId || '') };
    this._completionEffects = context;
    return context;
  },
  _isCompletionEffectCurrent(context) {
    return !!context && this._completionEffects === context && this._isPlayAccountCurrent()
      && context.owner === this._playOwner && context.sessionKey === this._sessionKey()
      && context.routeSessionId === String((this._routeState || {}).sessionId || '');
  },
  onComplete(nodeId, data) {
    const afterProfile = !!this._profileNodeId && String(nodeId) === this._profileNodeId; if (this._festLine) this._festLine('checkin_success');
    if (this.data.isPreview) {
      this._completePreviewNode(nodeId);
      if (afterProfile) this._showStartState(this._previewStartRows || []);
      return;
    }
    // 基础到达/凭证不等于正式结算；照片机审仍可能返回 advanceProgress 的完整回执。
    const returnedNodeState = data && data.routeState && data.routeState.nodeStates && data.routeState.nodeStates[String(nodeId)];
    const completedReceipt = data && typeof data.firstTime === 'boolean' && Number.isInteger(data.done) && String(data.nodeId) === String(nodeId);
    const completionNode = this.data.nodes.find(n => String(n.nodeId) === String(nodeId));
    const shopGameReceipt = completedReceipt && Number(this.data.mode) === 2
      && Number(completionNode && completionNode.merchantId) > 0;
    if (this._hasGenericProofFlow() && !completedReceipt || returnedNodeState && returnedNodeState !== 'COMPLETED'
      || data && (data.done === false || data.themeRuntime || data.sharedRuntime || data.disabledReason === 'PROOF_PENDING')) {
      data = data || {};
      const patch = {}; for (const field of ['arrived', 'arrivedAt', 'selfReported', 'picUrl', 'gameDone']) if (data[field] !== undefined) patch[field] = data[field];
      const merge = node => String(node.nodeId) === String(nodeId) ? Object.assign({}, node, patch) : node;
      if (this._routeNodeCatalog) this._routeNodeCatalog = this._routeNodeCatalog.map(merge);
      this.stopNav(); this.clearGameNetworkError();
      this.setData({ nodes: this.data.nodes.map((node) => this._nodeForSetData(merge(node))), screen: '', 'sheet.show': false, flyScore: false, themeBackpackOpen: true, themeBackpackTab: 'game' }, () => this.rebuild());
      if (data.themeRuntime && data.themeRuntime.sessionId) this._applyThemeView(data.themeRuntime);
      const message = data.disabledReason === 'PROOF_PENDING' ? '待审核 / 凭证未通过，请确认原任务' : '凭证已记录，请继续当前任务';
      this.diegetic(message);
      return data.sharedRuntime ? Promise.resolve(this._loadPlayerGameModule()).then(() => this._readGenericProof(nodeId)) : this._readGenericProof(nodeId);
    }
    const effectContext = this._captureCompletionEffects();
    effectContext.awarding = !!(data && (data.medalRank > 0 || data.newBadges?.length));
    const effectsCurrent = () => this._isCompletionEffectCurrent(effectContext);
    const storyOpen = this.data.chapterFull && this._isStoryGame(
      (this.data.nodes || []).find((node) => String(node.nodeId) === String(nodeId)));
    // arrival/game 是可并发的两个写域；任一节点完成都不能解除另一写域的在途/待核对锁。
    // 各请求只在自己的 then/catch 中收口 in-flight，unknown 只能由该动作的权威读回或重进页面清除。
    this.clearGameNetworkError();
    this.stopNav();   // S2 陪伴态:到达即收起陪伴条(nav 未激活时是安全 no-op)
    // P0 推荐采纳埋点:完成的正是当前推荐节点(mode=2)
    if (this.data.mode === 2 && this.data.nextNode && String(this.data.nextNode.nodeId) === String(nodeId) && !this.data.isMock) {
      analytics.track('play_rec_accept', { bizType: 'topic', bizId: this.data.topicId, properties: { nodeId } });
    }
    // 完成事实来自本次服务端成功回执；BRANCH_GRAPH 的下一站仍只认随回执返回或只读刷新得到的 routeState。
    const patchCompleted = (n) => String(n.nodeId) === String(nodeId) ? Object.assign({}, n, {
      done: shopGameReceipt ? !!completionNode.done : true,
      doneAt: shopGameReceipt ? (completionNode.doneAt || 0) : parseGameCompletedAt(data && data.completedAt) || n.doneAt || 0,
      gameDone: shopGameReceipt ? true : n.gameDone,
      earnedXp: shopGameReceipt && data.firstTime === false ? n.earnedXp : (data && (data.xp != null || data.score != null))
        ? Number(data.xp != null ? data.xp : data.score) : n.earnedXp,
      routeNodeState: this._routeState.routeMode === 'BRANCH_GRAPH' ? 'COMPLETED' : n.routeNodeState,
      playable: false,
      puzzleScore: data && data.puzzleScore != null ? Number(data.puzzleScore) : n.puzzleScore,
      completionMode: data && data.completionMode ? data.completionMode : n.completionMode,
    }) : n;
    const catalog = (this._routeNodeCatalog || this.data.nodes).map(patchCompleted);
    this._routeNodeCatalog = catalog;
    const hasRouteProjection = !!(data && data.routeState);
    const acceptedProjection = hasRouteProjection && this._acceptRouteStateProjection(data.routeState);
    const returnedRouteState = acceptedProjection ? normalizeRouteState(data.routeState) : null;
    const routeState = returnedRouteState || this._routeState;
    if (acceptedProjection) this._dropOldDiceFacts(catalog, routeState, this._routeStateVersionKnown(data.routeState), data.routeState);
    effectContext.routeSessionId = String((routeState || {}).sessionId || '');
    const nodes = hasRouteProjection
      ? applyRouteStateToNodes(catalog, routeState)
      : this.data.nodes.map(patchCompleted);
    // 自由探索的玩法结算不代表商家核销；路线投影也不能覆盖已读回的权益事实。
    if (shopGameReceipt) {
      const index = nodes.findIndex(n => String(n.nodeId) === String(nodeId));
      if (index >= 0) nodes[index] = Object.assign({}, nodes[index], {
        done: !!completionNode.done, doneAt: completionNode.doneAt || 0, gameDone: true,
      });
    }
    if (data && data.puzzlePersonalBest != null) {
      this._puzzlePersonalBest = Number(data.puzzlePersonalBest) || 0;
    }
    const node = nodes.find((n) => String(n.nodeId) === String(nodeId)) || {};
    if (node.done && !(completionNode && completionNode.done) && !node.skipped && !(data && data.skipped)) this.issueThemeCollectible(node);
    const score = Number(data && (data.xp != null ? data.xp : data.score));
    // 掷骰到站已经排好两下，页面不能再排一个可能晚于去重窗口执行的尾震。
    if (!diceRun.ping.came()) {
      motion.haptic({ type: 'light', reducedMotion: this.data.reducedMotion });
      setTimeout(() => { if (effectsCurrent() && !diceRun.ping.came()) motion.haptic({ type: 'medium', reducedMotion: this.data.reducedMotion }); }, 55);
    }
    // 飞字(双轨文案:探索值升等级,区别于可抵现积分)
    if (Number.isFinite(score) && score > 0 && data.firstTime !== false) {
      this.setData({ flyScore: true, flyText: '+' + score + ' 探索值' });
      setTimeout(() => { if (effectsCurrent()) this.setData({ flyScore: false }); }, RM.CAPS.waitMs);   // 原 1100;= --cy-motion-celebrate(飞分动画时长)
    }
    // 标记 just-wrote(手记写入)
    const justId = nodeId;
    this._routeState = routeState;
    if (acceptedProjection) {
      this._versionedRouteState = this._routeStateVersionKnown(data.routeState) ? routeState : null;
      if (typeof this._checkDiceReview === 'function') this._checkDiceReview();
    }
    const nodesForView = nodes.map((node) => this._nodeForSetData(node));
    this.setData({
      ...listPatch('nodes', this.data.nodes, nodesForView), routeSessionId: routeState.sessionId,   // r17-L21(c5 P2-2):只发变了的站
      routeNotice: returnedRouteState ? this._routeNoticeForState(returnedRouteState) : this.data.routeNotice,
      journeyAttributes: routeState.attributes,
      screen: '',
      'sheet.show': false
    }, () => {
      if (!effectsCurrent()) return;
      this.rebuild(); this._carolTick();   // 圣诞颂歌:到站完成即补发这一段该拾的
      if (afterProfile) this._showStartState(startStateRows(routeState, this._vitalsOn));
      setTimeout(() => { if (effectsCurrent()) this._animateCompletedSegment(nodes, nodeId); }, 0);
      this._triggerCelebration('task-complete');
      // M2 夜间提示(自玩 22:00–06:00 后端下发 nightWarning):结果时刻一句,非阻断、自动收
      if (data && data.nightWarning === true) this._flashNightHint();
      // mode2 碎片翻卡:完成即翻出该节点碎片(空则不弹)
      if (this.data.mode === 2) {
        const done = nodes.filter((n) => n.done || n.gameDone);
        const frText = node.fragmentText || '';
        // 剩余点位半屏已删(用户裁决):碎片翻卡恢复常弹,剩余点看地点卡层
        const step = this.data.storyGate ? feVisit.fragmentTitle(nodes.filter((n) => n.visited).length) : '我的第 ' + done.length + ' 步';
        if (frText) this.setData({ frag: { show: true, text: frText, step: step + ' · ' + (node.name || '') } });
      }
      const completed = data && data.completed;
      // 已通关后再做选做站,服务端每次仍回 completed=true:只在「这一次才通关」时弹通关卡(实走 A19)
      const completedNow = completed && !this.data.topicCompleted
        && !storyResume.read(this._runSessionScope()).finished;
      if (completedNow) storyResume.patch(this._runSessionScope(), { finished: true });
      /* 服务端这次判了通关(主题规则可以是「主线 N 站」,选做站没走完也算):通关卡按「通关」讲,
         别因为本地还有没走的选做站就把标题写成章节名、把里程碑少算这一个(2026-10-27 生产实测)。 */
      if (completed && !this.data.topicCompleted) this.setData({ topicCompleted: true });
      // 后端本次新得成长徽章(FIRST_STEP/STREAK/TOPIC_CLEAR…),与节点模板勋章不同源,逐一轻提示
      const newBadges = (data && data.newBadges) || [];
      // g20:最后一站不再先叠「解锁徽章」卡 —— 先放尾声,再一张通关卡;徽章照常落在收藏里
      if (newBadges.length && !completedNow) {
        // 原来这里是一句 toast:徽章名一闪就没,badgeCode(服务端给的稳定 ID)被直接丢掉,
        // 玩家既回不到收藏位、也没法核实这枚徽章到底有没有真落进墙里。
        // 改成常驻掉落卡:留住 code,给「查看收藏」和「继续」两条明路。
        this.setData({
          rewardDrop: {
            show: true,
            text: '解锁徽章：' + newBadges.map((b) => b.name).join('、'),
            badges: newBadges.map((b) => ({ code: b.code || '', name: b.name || '徽章' })),
          },
        });
      }
      // 名次奖牌只发给全平台头三个完成该节点的人(node_medal_claim)。原来只要节点配了
      // medalName/medalImg 就弹「专属徽章」——第 4 名起弹的是假奖,勋章墙里根本没有。
      // data.medalRank 才是「这次真夺到了」的事实;没中签就不弹勋章,给一句人话。
      const medalRank = data && Number(data.medalRank) > 0 ? Number(data.medalRank) : 0;
      const hasMedalArt = !!(node.medalName || node.medalImg);
      const previewMedal = !!this.data.isMock;   // 预览在 onComplete 开头就已分流(L01-100)
      if (hasMedalArt && medalRank && completedNow) {
        // g20:最后一站夺到名次奖牌也不再单独弹勋章屏,勋章收进完成页的勋章堆
        (this._wonMedals = this._wonMedals || []).push({ nodeId: node.nodeId, name: node.medalName || '专属徽章', img: node.medalImg || '', rank: medalRank });
        if (node.couponId) this.showCoupon('到店出示核销');
        setTimeout(() => { if (effectsCurrent()) this.openFinish(); }, 600);
      } else if (hasMedalArt && (medalRank || previewMedal) && this.data.carol) {
        playBoot.carolMedal(this, node, medalRank, effectContext);
      } else if (hasMedalArt && (medalRank || previewMedal)) {
        // 模板勋章弹层;关闭时若已通关由 closeMedal 触发通关卡
        this._medalCompletionContext = effectContext;
        this.setData({ medal: { show: true, name: node.medalName || '专属徽章', shortName: (node.medalName || '徽章').slice(0, 2), img: node.medalImg, style: node.medalStyle || 'glow', coupon: node.couponId ? '到店出示核销' : '' } }); if (medalRank) (this._wonMedals = this._wonMedals || []).push({ nodeId: node.nodeId, name: node.medalName || '专属徽章', img: node.medalImg || '', rank: medalRank }); // 完成页勋章堆只收真夺到的
      } else {
        if (hasMedalArt && !this.data.carol) this.diegetic('这个节点的名次奖牌已经发完，完成记录已保存');
        if (node.couponId) this.showCoupon('到店出示核销');
        if (completedNow) setTimeout(() => { if (effectsCurrent()) this.openFinish(); }, 600);  // 末站即便配券也要弹通关卡(原 else-if 漏掉)
      }
      if (!completedNow && (newBadges.length || (hasMedalArt && (medalRank || previewMedal)))) this._triggerCelebration('medal-earned');
      effectContext.awarding = false;
      this._resumeChapter();
      if (storyOpen && this.data.isMock) this.openChapterFull();
      // 城市定向逐站解锁:下一站的 locked 与本站剧情段都在 /nodes 里,完成后同页重读,不等玩家退出重进(实走 A10)。
      if ((this._routeState.routeMode === 'BRANCH_GRAPH' || storyOpen || this.data.mode === 1 || shopGameReceipt) && !this.data.isMock) {
        // routeState 只描述节点状态，未包含本次刚从 HIDDEN 解锁节点的地点/玩法资料。
        // 必须同页重读 /nodes，不能等玩家重新进入页面才看见下一站。
        this.loadData(false);
      }
    });
  },
  closeMedal() {
    const context = this._medalCompletionContext;
    this._medalCompletionContext = null;
    this.setData({ 'medal.show': false }, () => this._resumeChapter());
    if (this.data.allDone && this._isCompletionEffectCurrent(context)) {
      setTimeout(() => { if (this._isCompletionEffectCurrent(context)) this.openFinish(); }, 300);
    }
  },
  // P0 券断链修复:落袋可见(文案+重震动)+ 可点击一跳到卡券包;停留 5s 给足点击窗口
  // M11 掉落分级·重:券=独立 couponBurst 彩带+重震动,不并入完成庆祝语义
  showCoupon(text) {
    motion.haptic({ type: 'heavy', reducedMotion: this.data.reducedMotion }); if ((this.data.dice || {}).on) { this.diegetic('已放入卡券包'); return; }   // 动效分级:券=重
    const colors = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#EEEEEE'];
    const couponBurst = [];
    for (let i = 0; i < 22; i++) couponBurst.push({ i, left: Math.round(Math.random() * 100), color: colors[i % colors.length], dur: (1.4 + Math.random() * 1.2).toFixed(2), delay: (Math.random() * 0.4).toFixed(2) });
    this.setData({ couponToast: true, couponText: text, couponBurst });
    if (this._couponTimer) clearTimeout(this._couponTimer);
    if (this._burstTimer) clearTimeout(this._burstTimer);
    this._burstTimer = setTimeout(() => this.setData({ couponBurst: [] }), 2600);
    this._couponTimer = setTimeout(() => this.setData({ couponToast: false }), 5000);
  },
  // 去优惠券列表:券 toast / 勋章弹层券行 共用(2026-07-31:票夹已删优惠券 tab，改跳独立优惠券页)
  goCouponWallet() {
    this.setData({ couponToast: false, 'medal.show': false }, () => this._resumeChapter());
    this.openScene('game-coupon-wallet');
  },
  continueNext() {
    this.setData({ 'sheet.show': false });
    const nx = this.data.nextNode;
    if (nx) { const node = this._nodeById(nx.nodeId); if (node && node.lat && node.lng) this.setData({ fmCenter: { lat: node.lat, lng: node.lng } }); } if (this.data.chapterFull && !this.data.storyMap && nx) this.openStoryMap(); // review-1221 P2-6:故事流盖着地图时,「前往下一站 / 去这一站」打开小地图对准下一站,不只是收卡
  },
  diegetic(msg) { cyToast(msg); },
  /** 开局太远:不是一闪而过的 toast,而是停住的弹窗 + 「重新定位」重试(数字不断行) */
  _startRefusal(message, retry) {
    const lowAccuracy = message === START_ACCURACY_LOW_TEXT;
    const acc = Math.round(Number((this._loc || {}).accuracy)) || 0, text = lowAccuracy ? (acc > 0 ? '误差约 ' + acc + ' 米。' : '') + playAccuracy.ACCURACY_LOW_ADVICE : keepMeasure(this._farNote(message));   // r17 #6(c1 P0-2):写出实际距离 / 误差;r17 L23 c7-P2-5:iOS 关了微信「精确位置」时说清怎么打开
    const session = this._sessionKey(), offer = this._startModesAvailable();   // CG-ALL-11:还没开局时可换替代站 / 桌面完成
    cyModal.show({ title: lowAccuracy ? START_ACCURACY_LOW_TEXT : (this._startLocationNeeded() ? '还没到起点' : '还没到这一站'), content: text, confirmText: this._playLocationDeclined ? '开启定位' : '重新定位', cancelText: offer ? '换个方式' : '知道了',
      success: (result) => {
        if (!this._isPlayAccountCurrent() || session !== this._sessionKey()) return; if (!result.confirm) { if (offer) this._offerStartModes(retry, true); return; }   // r17 #6:「换个方式」表第一项 = 导航去起点;取消 / 「知道了」不跳腾讯地图
        if (this._playLocationDeclined) { this._setPendingStart(retry); this.onEnableLocation(); return; }
        cyLoading.show('正在定位');   // routes16 N3:高精度定位要几秒,点了「重新定位」得看得见在定位,最多等 8 秒
        wx.getLocation({ type: 'gcj02', isHighAccuracy: true, highAccuracyExpireTime: 8000,
          success: (loc) => {
            cyLoading.hide();
            if (!this._isPlayAccountCurrent() || session !== this._sessionKey()) return;
            const fix = { longitude: loc.longitude, latitude: loc.latitude, accuracy: loc.accuracy };   // 精度原样带上,arrive 请求从 _loc 取
            this._loc = arrivalReading.stamp(fix); this._updateNear();
            if (typeof retry === 'function') retry();
          },
          fail: (err) => {
            cyLoading.hide(); if (!this._isPlayAccountCurrent()) return;
            // r17 L23 c7-P2-5:授权被拒 / 手机定位关时同一个弹窗再开一次没用,走「怎么打开」(去设置);其余照旧重试
            if (['denied', 'off'].includes(locOnce.failKind(err))) { this._setPendingStart(retry); this._locationGuide(err); return; }
            this._startRefusal('没有取到定位，请开启定位后重试', retry);
          } });
      } });
  },
  /** 本局还没开局、定位已知且离首站超过开局半径:返回提示文案(用于在出任何「成功」判定之前拦下) */
  _startTooFar(node) {
    if (!node || Number(this.data.mode) !== 1 || this.data.isPreview || this.data.isMock || !this._loc
      || !node.lat || !node.lng || !this._startLocationNeeded()) return '';
    const dist = this.haversine(this._loc.latitude, this._loc.longitude, node.lat, node.lng);
    // v2 合同(docs/contracts/arrival-policy.v2.json):精度差时最多放宽 200 米;精度超过 200 米先请玩家重新定位
    const verdict = arrivalPolicy.startVerdict(dist, this._loc.accuracy);
    if (verdict === arrivalPolicy.ACCURACY_LOW) return START_ACCURACY_LOW_TEXT;
    return verdict === arrivalPolicy.PASS ? '' : '离起点太远，请到起点 ' + ARRIVAL_START_RADIUS_TEXT + '内再开始';
  },
  /** §27.3:真实到达成功回执里的读数,按本人+本局+节点只记一次;同回执重读、重试不再追加。 */
  _noteArrivalReading(nodeId, raw) {
    const value = arrivalReading.reading(raw);
    if (!value || this.data.isPreview || this.data.isMock) return;
    const k = arrivalReading.key(this._playOwner, String((this._routeState || {}).sessionId || this._sessionKey()), nodeId);
    this._arrivalReadings = this._arrivalReadings || {};
    if (this._arrivalReadings[k]) return;
    this._arrivalReadings[k] = value;
    arrivalReading.record(wx, k, value);
  },
  _arrivalReadingFor(nodeId) {
    if (this.data.isPreview || this.data.isMock) return null;
    const k = arrivalReading.key(this._playOwner, String((this._routeState || {}).sessionId || this._sessionKey()), nodeId);
    const memo = this._arrivalReadings && this._arrivalReadings[k];
    return memo || arrivalReading.lookup(wx, k);
  },
  /** U05-02:服务端批准的替代站 —— 只打开那一站的卡片,到达仍要在那一站真实完成。 */
  openArrivalFallback(e) {
    const target = String(e && e.currentTarget && e.currentTarget.dataset.nodeid || '');
    const guard = this.data.arrivalGuard;
    if (!guard || !(guard.fallbacks || []).some(row => row.nodeId === target)) return;
    const node = this._nodeById(Number(target));
    if (node && !node.done && !((this.data.dice || {}).on && this._quizTap(node))) this.setData({ 'sheet.show': true, 'sheet.node': node });
  },
  // M2 夜间提示(自玩 22:00–06:00):完成结果时刻出,4.6s 自动收;纯展示层,不吃点击不弹窗。
  _flashNightHint() {
    if (this._nightHintTimer) clearTimeout(this._nightHintTimer);
    this.setData({ nightHint: true });
    this._nightHintTimer = setTimeout(() => {
      this._nightHintTimer = null;
      this.setData({ nightHint: false });
    }, 4600);
  },

  /** 「查看收藏」:带着 badgeCode 跳徽章墙——奖励必须能在它自己的详情位被回读到。 */
  openRewardCollection() {
    const first = (this.data.rewardDrop.badges || [])[0] || {};
    this.setData({ 'rewardDrop.show': false }, () => this._resumeChapter());
    wx.navigateTo({
      url: '/subpackageP3/pages/badge-wall/index/index'
        + (first.code ? '?badgeCode=' + encodeURIComponent(first.code) : ''),
      fail: () => this.diegetic('徽章墙无法打开，可以从成长中心进入'),
    });
  },
  closeRewardDrop() { this.setData({ 'rewardDrop.show': false }, () => this._resumeChapter()); },
  /** c1-P2-13:收尾页成就区「去徽章墙 ›」 */
  openBadgeWall() {
    wx.navigateTo({ url: '/subpackageP3/pages/badge-wall/index/index?from=finish', fail: () => this.diegetic('徽章墙无法打开，可以从成长中心进入') });
  },

  // ---------- 章节过场 ----------
  openScene(id, params = {}) {
    const next = getScene(id, params);
    // G-1(2026-10-27):page 档场景(漫游历史 / 优惠券)是页面,不在地图上压 psheet
    if (next.variant === 'page' && next.route) { openPageScene(id, params); return true; }
    if (exitDecision(this.data.sceneStack, 'close') === 'confirm') {
      this.setData({ sceneConfirm: { show: true, action: 'replace', pending: next } });
      return false;
    }
    const sceneStack = pushScene(this.data.sceneStack, next);
    this.setData({ sceneStack, sceneCurrent: currentScene(sceneStack), sceneIn: false, sceneConfirm: { show: false, action: null, pending: null } });
    /* sceneIn 先 false 再置 true:原型 sheet 是 @keyframes up 进场,这里换成同参数的
       transition(仓库 keyframes 只减不增),必须留一帧当起点。 */
    if (this._sceneInTimer) clearTimeout(this._sceneInTimer);
    this._sceneInTimer = setTimeout(() => { this._sceneInTimer = null; this.setData({ sceneIn: true }); }, 20);
    return true;
  },
  backScene() {
    if (exitDecision(this.data.sceneStack, 'back') === 'confirm') {
      this.setData({ sceneConfirm: { show: true, action: 'back', pending: null } });
      return;
    }
    const sceneStack = popScene(this.data.sceneStack);
    this.setData({ sceneStack, sceneCurrent: currentScene(sceneStack), sceneConfirm: { show: false, action: null, pending: null } });
  },
  // 任务列表的行是官方活动:收场景后进官方活动详情(3-18)
  openOfficialEvent(e) {
    this.closeScene();
    wx.navigateTo({ url: '/pages/activity/official-detail/index?id=' + e.detail.id });
  },
  // 「投一张」:scene-roam-poi-detail 只发事件,由宿主收场景再进分包城市签(3-24)
  openCityStamp(e) {
    const place = (e && e.detail && e.detail.place) || '这一站';
    this.closeScene();
    wx.navigateTo({ url: '/subpackageRoam/citystamp/index?kind=sign&place=' + encodeURIComponent(place) });
  },
  closeScene() { if (this._sceneInTimer) { clearTimeout(this._sceneInTimer); this._sceneInTimer = null; }
    this.setData({ sceneStack: [], sceneCurrent: null, sceneIn: false, sceneConfirm: { show: false, action: null, pending: null } }); },
  requestSceneClose() {
    if (exitDecision(this.data.sceneStack, 'close') === 'confirm') {
      this.setData({ sceneConfirm: { show: true, action: 'close', pending: null } });
      return;
    }
    this.closeScene();
  },
  confirmSceneDiscard() {
    if (this.data.sceneConfirm.action === 'back') {
      const sceneStack = popScene(this.data.sceneStack);
      this.setData({ sceneStack, sceneCurrent: currentScene(sceneStack), sceneConfirm: { show: false, action: null, pending: null } });
      return;
    }
    if (this.data.sceneConfirm.action === 'replace' && this.data.sceneConfirm.pending) {
      const sceneStack = pushScene(this.data.sceneStack, this.data.sceneConfirm.pending);
      this.setData({ sceneStack, sceneCurrent: currentScene(sceneStack), sceneConfirm: { show: false, action: null, pending: null } });
      return;
    }
    this.closeScene();
  },
  cancelSceneDiscard() { this.setData({ sceneConfirm: { show: false, action: null, pending: null } }); },
  onPoiTitle(event) {
    const scene = this.data.sceneCurrent, detail = event.detail || {};
    if (!scene || scene.id !== 'roam-poi-detail' || !detail.name || scene.title === detail.name
        || String(scene.params.poiId || '') !== String(detail.poiId || '')
        || String(scene.params.merchantId || '') !== String(detail.merchantId || '')) return;
    this.setData({ 'sceneCurrent.title': detail.name, sceneStack: this.data.sceneStack.map((row, index) => index === this.data.sceneStack.length - 1 ? Object.assign({}, row, { title: detail.name }) : row) });
  },
  openChildScene(event) {
    const detail = event.detail || {};
    if (detail.id) this.openScene(detail.id, detail.params || {});
  },
  onSceneSessionShare() {
    if (wx.showShareMenu) wx.showShareMenu({ withShareTicket: true });
  },
  openStampCameraFromScene() {
    this.closeScene();
    wx.navigateTo({ url: '/subpackageP3/pages/stamp-camera/index/index' });
  },
  blockSceneTouch() {},
  // 收进菜单的动作:先关菜单再执行,与其它 *FromTools 同一条规矩。
  onScanArriveFromTools() { this.setData({ sessionToolsOpen: false }, () => this.onScanArrive()); },
  /* 原型 walk.js 工具卡「暂停这一局 / 继续这一局」:计时从进页就在走,这一行只管停与续。
     还没「开始」过(idle)时先按原链路开一局,再立即停下 —— 结果就是原型的「计时停下，进度保留」;队伍同意门拦下时不再补停。 */
  onRunToggleFromTools() {
    this.setData({ sessionToolsOpen: false }, () => {
      const idle = this.data.runState === 'idle';
      this.onRunToggle();
      if (idle && this.data.runState === 'running') this.onRunToggle();
    });
  },
  openStackOrChaptersFromTools() { this.setData({ sessionToolsOpen: false }, () => this.openStackOrChapters()); },

  toggleSessionTools() { if (this.data.sessionToolsOpen) this._toolsClose(); else { this._toolsOrigin = this._pressOrigin || null; this.setData({ sessionToolsOpen: true, toolsOut: false }); this.loadSessionStats(); this.loadPlayContact(); } },
  onPressOrigin(r) { recordPressOrigin(this, r); if (this._huTap) this._huTap(); },   /* xfer-20261207 POP:utils/wxs/press.wxs 交来刚按下的控件矩形,弹层从这里长出来(原型 LAST_PRESS) */
  closeSessionTools() { this._toolsClose(); },
  /* 定位驱动的两行(自动记录足迹 / 到点提醒):各开各的,开着的点一下当场关;都关了就停掉定位(r17g 真机 P1)。
   * 没开定位先出「开启定位」。实现在 utils/play-location-once.js 的 _locationSwitch。 */
  onLocationRowTap(e) {
    const row = (e && e.currentTarget && e.currentTarget.dataset) || {};
    this._locationSwitch(row.t === 'c7' ? 'remind' : 'trail');
  },

  toggleReducedMotion() {
    const reducedMotion = writeReducedMotion(null, !this.data.reducedMotion); if (reducedMotion === null) { cyToast('设置未保存，请重试'); return; }
    this.setData({ reducedMotion });
    cyToast(reducedMotion ? '已减少动态效果' : '已恢复动态效果');
  },
  _triggerCelebration(moment) {
    if (!moment) return; const won = this.data.medal || {}; if (won.show && (this.data.dice || {}).on) { this._holdBadgeNext(); this.setData({ 'medal.show': false }); this.diegetic('解锁徽章：' + won.name); if (won.coupon) this.showCoupon(won.coupon); }   // 开了掷骰的不出勋章整屏,护照里有
    if ((this.data.dice || {}).on && !/finish/.test(moment)) return;   // 开了掷骰的：题自己答对时已经庆祝过，到站不再落彩片
    this._celebrationSeq = (this._celebrationSeq || 0) + 1;
    this.setData({ celebrationEvent: moment + ':' + this._celebrationSeq });
  },
  leadUnlockFromTools() { this.setData({ sessionToolsOpen: false }, () => this.leadUnlock()); },
  leadVerifyMemberTicketFromTools() { this.setData({ sessionToolsOpen: false }, () => this.leadVerifyMemberTicket()); },
  leadShowGroupCodeFromTools() { this.setData({ sessionToolsOpen: false }, () => this.leadShowGroupCode()); },
  leadBroadcastFromTools() { this.setData({ sessionToolsOpen: false }, () => this.leadBroadcast()); },
  leadSettleFromTools() { this.setData({ sessionToolsOpen: false }, () => this.leadSettle()); },
  // ---------- 剧情两段式:摘要卡 → 全屏叙事页 ----------
  // 只做外壳:文案与顺序都来自 buildJournal 已经算好的 journalCards / 既有节点数据,
  // 这里不参与排序,更不碰防剧透那套(未解锁段落在 wxml 层就没有展开入口)。
  openStory(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    // L01-135:锁住的手记行不止在模板里挡,这里也挡(防剧透不能只靠 bindtap 的三元)
    const card = (this.data.journalCards || []).find((c) => c && String(c.nodeId) === String(ds.id));
    if (card && card.locked) return;
    const live = this._nodeById(ds.id), history = this._historyNodeById(ds.id);
    if (live && live.done && this._historyReadAttempted && !history) return;
    const node = history && (!live || live.done === true) ? history : live;
    if (!node) return;
    this.setData({
      story: {
        show: true,
        title: node.name || '',
        step: ds.step || '',
        cover: node.imgUrl ? String(node.imgUrl).split(',')[0] : '',
        // 节点手记与章节正文同一条规矩:{名字} 在这也要替换(契约 §3.1 的「节点 story」)
        text: applyStoryVars(String(node.description == null ? '' : node.description), node.readOnly ? null : this._storyVars),
      },
    });
  },
  closeStory() { this.setData({ 'story.show': false }); },

  // 起飞过场已删除(用户裁决):过场层与其播放/关闭函数族一并退场

  // ---------- 旅程手记(原型 journalScreen:半屏 + 一行行 .kv) ----------
  openJournal() {
    this._endingEpoch = (this._endingEpoch || 0) + 1;
    this.setData({ showJournal: true, journalOut: false, 'ending.show': false }, () => {
      this.buildJournal();
    });
  },
  openJournalFromTools() { this.setData({ sessionToolsOpen: false }, () => this.openJournal()); },
  /* 自由探索抽屉(原型 x-tools):我的权益 = 这趟已领到的券。 */
  openRightsFromTools() {
    // FE-G3:自由探索的权益就在卡包格子里 —— 关抽屉回到格子层,不跳卡包页
    if (Number(this.data.mode) === 2) {
      this.setData({ sessionToolsOpen: false }, () => { this.closeChapStory(); if (this.data.hero && this.data.hero.show) this.closeHero(); });
      return;
    }
    this.setData({ sessionToolsOpen: false }, () => this.goCouponWallet());
  },

  /* 自由探索的地图模式(原型 x-run):把卡包让开,露出本页本来就有的地图台、读数卡与底栏 ——
     它们原先被 mode!=2 一律关掉。地图那套是按城市定向写的,自由探索只借它的「看」,
     不借「一场会话」:所以底栏没有中键(原型 freeBar 的原话)。 */
  closeJournal() { this._outThen('journal'); },

  // FE-19 入场码:动态核销码,5 分钟有效,过期重开即重签发。
  // 拆两层(用户裁决:核销≠优惠券页):ensureTicket 只取码;展示层各自决定开哪个面。
  ensureTicket() {
    const that = this;
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock) return;             // 预览/mock 不出码
    const regId = this.data.regId;
    if (!regId) { this._explainMissingEntryQr(); return; }
    // L01-149:序号只丢掉过期回包,挡不住连点的第二次 POST。后一次失败会把先签发的码盖成「生成失败」。
    if (this._ticketIssuing) return;
    const owner = this._boundPlayOwner(), sessionKey = this._sessionKey();
    const login = captureLogin(app, wx);
    if (!loginCurrent(app, wx, login)) return;
    this._ticketIssuing = true;
    const sequence = this._ticketIssueSequence = (this._ticketIssueSequence || 0) + 1;
    const current = () => loginCurrent(app, wx, login) && this._isPlayAccountCurrent() && owner === this._playOwner
      && !this.data.isPreview && !this.data.isMock && this.data.regId === regId
      && sequence === this._ticketIssueSequence && sessionKey === this._sessionKey();
    const release = () => { if (sequence === that._ticketIssueSequence) that._ticketIssuing = false; };
    this.setData({ ticket: { show: this.data.ticket.show, url: '', code: '', loading: true, expiresAt: 0 } });
    req('/api/verify/dyncode/issue', 'POST', { registrationId: regId }).then((res) => {
      release();
      if (!current()) return;
      if (String(res.code) === '200' && res.data) {
        if (seatChoice(res.data, regId)) {
          // 旧优惠券出码调用也走同一明确选席组件；不能把整单默认成第一席。
          that.setData({ 'ticket.loading': false, 'ticket.url': '', 'ticket.code': '' });
          that.openScene('qr-ticket', { registrationId: regId, title: that.data.topicName || '', until: that._passExpiresAt || '' });
          return;
        }
        that.setData({ 'ticket.url': res.data.qrcodeUrl || '', 'ticket.code': res.data.code || '', 'ticket.loading': false, 'ticket.expiresAt': res.data.expiresAt || 0 });
      } else {
        that.setData({ 'ticket.loading': false });
        const msg = (res && res.msg) ? res.msg : '入场码生成失败';
        app.tips ? app.tips(msg) : cyToast(msg);
      }
    });
  },
  /** 优惠券页:只属于优惠券 —— 目标节点没配券就不开这页(没有「入场」兜底票)。
   *  入口在详情卡券行:目标节点 = 详情卡正开着的那个。 */
  openTicketFromSheet() {
    this._voucherNode = (this.data.sheet && this.data.sheet.node) || null;
    this.openVoucher();
  },

  // ================= v5.1/v5.2 新玩法(Figma 组件库 v5.1 node 45:248 / v5.2 node 64:304)=================
  // 玩法数据整块由服务端在节点上下发(node.playKit)。没下发时入口行和弹窗都不渲染,
  // 所以这套 UI 对既有节点是纯增量,不需要额外开关,也不会把没有玩法的站点变成有玩法。
  /** cy-advanced-game 每次拿到权威视图都会抛上来;v5.1 新玩法的 sheet 由本页渲染
   *  (那些壳是独立 sheet,套不进面板自己那层 sheet)。 */
  onAdvancedSession(e) {
    if (!this._isPlayAccountCurrent()) return;
    let view = e.detail || {};
    const active = this.data.advancedPlay;
    if (!active.show || !active.node
        || (view.nodeId != null && String(view.nodeId) !== String(active.node.nodeId))) return;
    const component = this._advancedGameComponent();
    const state = component && component.data && component.data.state;
    if (state && view.sessionId != null && state.sessionId != null && String(view.sessionId) !== String(state.sessionId)) return;
    if (state && view.version != null && state.version != null && String(view.version) !== String(state.version)) return;
    const previousKit = this._kit() || {};
    if (view.sessionId != null && previousKit.sessionId != null && String(view.sessionId) === String(previousKit.sessionId)
        && view.version != null && previousKit.version != null
        && Number.isFinite(Number(view.version)) && Number.isFinite(Number(previousKit.version))
        && Number(view.version) < Number(previousKit.version)) return;
    const context = { owner: this._boundPlayOwner(), active, component, epoch: this._playLoadEpoch,
      chapter: this.data.chapter, sessionKey: this._sessionKey() };
    this._advancedSessionContext = context;
    this._autoStationVoice(active.node);
    // scopeCurrent 不要求本回调仍是最新视图:同一会话的重复视图不应吞掉已排好的故事衔接。
    const scopeCurrent = () => this._isPlayAccountCurrent()
      && context.owner === this._playOwner && context.epoch === this._playLoadEpoch
      && context.sessionKey === this._sessionKey() && String((this.data.chapter || {}).id) === String((context.chapter || {}).id)
      && this.data.advancedPlay === active && active.show && this._advancedGameComponent() === component;
    const current = () => this._advancedSessionContext === context && scopeCurrent();
    const qaKey = this._qaInputKey(view.sessionId, active.node.nodeId);
    const submitted = this._qaTypedInputs && this._qaTypedInputs[qaKey];
    if (this._applyR5AdvancedView(direct.panel(this, view))) { this._startOpened(); return; }
    if (this._themeChallengeNodeId === Number(active.node.nodeId)) {
      const kit = pickPlayKit(view, new Date());
      this.setData({ playKit: { show: !!kit, kit: kit && Object.assign(kit, { challenge: view.challenge || null, challengeShared: view.ownerType === 2 }), readyForBase: false } });
      this.refreshThemeBackpack();
      return; // 展示挑战玩法，但不接普通章节的继续/完成路径。
    }
    // 故事变量随权威会话视图一起下来(契约 §3.1):{名字} 的取值 = profile 答案 + 已完成 kit 的结果,
    // 由服务端拼成 map。与 /api/play/nodes 那份走同一套合并口径(见 _mergeStoryVars)。
    this._mergeStoryVars(view.vars);
    if (this._freshStoryGame && String(active.node.nodeId) === this._freshStoryGame) {
      this._freshStoryGame = '';
      // 退出前已经做完、只差「继续故事」:重进打开它时直接接上,不让玩家再点一次
      if (!this.data.isPreview && !this.data.isMock && canContinue(view)) setTimeout(() => { if (current()) this.continueStoryGame(); }, 400);
    }
    /* profile 提交成功后必须重拉一次 nodes:页面级 nodes 是读一次的快照,刚填的名字不会自己
       回到 _storyVars 里,章节里就还是 {name}。只认这一条上升沿,后续每个会话视图不重拉。 */
    const profileDone = !!(view.playKit && view.playKit.profile && view.playKit.profile.done);
    this._onKaccha(view, active.node.nodeId);
    // L01-104:上升沿按「场次 + 本局 + 这一站」记,换站 / 重开一局的资料玩法照样补拉一次
    const profileKey = this._sessionKey() + '#' + String((this._routeState || {}).sessionId || '') + '#' + String(active.node.nodeId);
    if (profileDone && this._profileStoryVarsRefreshed !== profileKey) {
      this._profileStoryVarsRefreshed = profileKey;
      this._refreshStoryVarsFromNodes();
    }
    const previous = this._kit();
    /* 拍物成卡那一屏的「地点」:会话视图里只有 nodeId,主题名与节点名在本页手里 */
    const placeNode = this.data.advancedPlay && this.data.advancedPlay.node;
    const placeName = [this.data.topicName, placeNode && placeNode.name].filter(Boolean).join(' · ');
    view = Object.assign({}, view, { plainOutcome: !((this.data.themeBag || {}).quests || []).length, clueTransform: ((placeNode && placeNode.advancedConfig) || {}).clueTransform }); // 没有通用局:结果反馈没过在本站重来;UG-10 谜面变换模式只在节点公开投影里
    const picked = this.data.isPreview && view.previewKit ? view.previewKit : pickPlayKit(Object.assign({}, view, { placeName }), new Date()); if (picked && picked.type === 'hangman' && placeNode) Object.assign(picked, hangmanStationText(picked, this._solvedPassNode(placeNode, picked.solved === true), stationLabel(playerTitle(placeNode.gameTitle || placeNode.name)))); // 逐字猜词服务端不一定带题面:缺时用本站题干/站名摆在格子上方,解开后才接本站文字反馈
    const kit = skyKit(dailySignRevealState(previous, picked), this.data.sky);
    if (kit && kit.type === 'qa' && kit.passed && submitted && submitted.accepted) kit.acceptedInput = submitted.input;
    if (kit && kit.type === 'qa') kit.remember = (this._castRemember ? this._castRemember(view.trustChanged) : '') || (previous && previous.sessionId != null && String(previous.sessionId) === String(kit.sessionId) && previous.remember) || ''; // 角色信任:判完那次回包才带,同局后续视图沿用
    if (kit && kit.type === 'album' && !kit.done && kit.sessionId === previous.sessionId && kit.version === previous.version) kit.uploaded = !!previous.uploaded;
    if (!kit) this._quizPanel(); if (!kit) { this.setData({ playKit: { show: false, kit: null } }, () => { if (!active.node.done && !this.data.isPreview && String((this._helpLate || this.data.helpPanel).nodeId) !== String(active.node.nodeId) && current()) this.loadHelpLadder(true); }); return; }   // routes16 五轮:弹层自己画的玩法(留言站等)也读本站提示阶梯
    /* 内嵌(契约 §1.5):不弹整屏那一层 —— 它已经长在故事流里了(见 openChapterFull 的
       kind:'kit' 段)。show 关掉、kit 留着,那一块绑的就是它。整屏 / 缺字段照旧。 */
    if (this.data.isPreview) {
      const remember = node => String(node.nodeId) === String(active.node.nodeId)
        ? Object.assign({}, node, { previewKit: kit, previewReadyForBase: view.readyForBase === true }) : node;
      this._routeNodeCatalog = (this._routeNodeCatalog || this.data.nodes).map(remember);
      this.setData({ nodes: this.data.nodes.map(remember) });
    }
    const inline = kit.present === 'inline' && this.data.chapterFull;
    // 内嵌在故事流里的玩法由本页放站点背景音乐;弹层模式由 advanced-game 自己放,这里不重复
    if (inline) this._syncStationBgm(view.playKit && view.playKit.backgroundMusic); else if (!this._panelBgm) this._stopStationBgm();
    const ready = canContinue(view);
    /* 分支走到结局时不自动接着走:结局那段话就是这一站的全部回报,0.9 秒就被翻走等于没看到
       (2026-10-27 生产实测:南京路结案三选一,选完直接跳进附录章节卡)。玩家读完点下面的「继续」。 */
    /* 抛硬币 / 抽卡 / 音乐角 / 相册首屏就「可继续」,但结果本身就是要看的:自动接走会 0.9 秒把抽到的卡翻走(实走 A18)。 */
    const skipped = !!this._skipPhotoNode && this._skipPhotoNode === String(active.node.nodeId); if (skipped && ready) this._skipPhotoNode = '';
    // 新版整屏玩法必须先读完结果；跳过拍照仍按原流程接着走。
    const waitForResult = this.data.modern && !this.data.carol && !skipped && [
      'countdown', 'reaction', 'stopwatch', 'predict', 'ballshake', 'bingo', 'blindtaste',
      'dailysign', 'walk', 'journeycheck', 'photocheck', 'objectcard', 'profile', 'note'
    ].includes(kit.type);
    const advanceStory = !waitForResult && !this._quizOn() && this.data.chapterFull && (this._storyOpenNode || skipped) && ready && !this.data.playKit.readyForBase
      && !['branch', 'random', 'album', 'coinflip', 'compass', 'scan', 'quiethold', 'shout', 'typein', 'steps', 'diceroll'].includes(kit.type) && !!previous.type && (previous.sessionId == null || kit.sessionId == null || String(previous.sessionId) === String(kit.sessionId)); /* 另外只在这一站的玩法已在屏上、从未就绪变成就绪时接着走;换了局也不翻 */
    // 填了一半的草稿按「账号 + 局 + 站」存本地(建档 / 留言组件自取);试玩不存
    if (kit.type === 'profile') this._profileNodeId = String(active.node.nodeId);
    if ((kit.type === 'profile' || kit.type === 'note') && !this.data.isPreview && !this.data.isMock) kit.draftKey = storyResume.draftKey(this._runSessionScope(), active.node.nodeId);
    // 故事里的玩法站也有提示阶梯:每站读一次(没有阶梯时 enabled=false,什么都不出)
    const loadKitHelp = !kit.done && !this.data.isPreview && String((this._helpLate || this.data.helpPanel).nodeId) !== String(active.node.nodeId);
    this.setData({ playKit: direct.take(this, view, this._withShellHead(kitCard.playKitState(this.data.playKit, kit, inline, ready, this._kitStartFull === String(active.node.nodeId), this._castOn(), true, !!this.data.carol))) }, () => { if (current()) diceEntry.panel(this, req); if (loadKitHelp && current()) this._quizLadder(this.loadHelpLadder(true)); }); this._startOpened();   // V3-10/53/11:要整屏的玩法在流里只放入口卡;l-play:玩法开始弹窗选了「全屏」就整屏开
    if (!this.data.isPreview && kit.type === 'branch' && kit.faceDownRitual) {
      const ritualKey = String(active.node.nodeId) + ':' + String(kit.stepId || 'step');
      this._faceDownShownSteps = this._faceDownShownSteps || {};
      if (!this._faceDownShownSteps[ritualKey]) {
        this._faceDownShownSteps[ritualKey] = true;
        this._openFaceDownRitual(kit.faceDownRitual);
      }
    }
    if (advanceStory) {
      const nodeId = String(active.node.nodeId);
      setTimeout(() => {
        const latest = this.data.advancedPlay;
        if (scopeCurrent() && latest.show && latest.node && String(latest.node.nodeId) === nodeId
            && this.data.playKit.readyForBase) this.continueStoryGame();
      }, verdictHold.advanceDelay());   // 判定先被看见(原型一直留到按「继续」);以前 0.9 秒就收走,勾还没显完
    }
    /* 故事流正开着:就地补一块,别让玩家退出重进才看见。只认「还没铺过」这一条上升沿,
       否则每次会话视图(每个动作都来一次)都会重铺整章、把滚到一半的位置弹回开头。 */
    // WebView 整屏题沿用原站卡。内嵌 kit 会把双按钮站卡换成正文前的定位卡。
    if (inline && this._quizOn() && (this._quizNow?.keepCard || this._quizOrigin?.pinned && this._quizOrigin.id === String(this._playKitNodeId))) return;
    if (inline && this.data.chapterFull
        && !(this.data.chapterParas || []).some((p) => p.kind === 'kit'
          && String(p.nodeId) === String(this._playKitNodeId))) {
      this.openChapterFull();
      // 先清空再设:入口卡用的就是同一个 id,同值 setData 不会让 scroll-view 再对准一次,
      // 内嵌玩法的题干会停在入口卡当时的位置、被顶到顶栏底下(2026-09-23 整本试玩)。
      const anchor = 'chapter-kit-' + this._playKitNodeId;   // V3-10/53:块内锚点,让出顶栏与渐隐
      const aim = () => {
        if (!current()) return;
        this.setData({ chapterGameAnchor: '' }, () => { if (current()) this.setData({ chapterGameAnchor: anchor }); });
      };
      const full = this._quizOn(); if (!full) aim();   // 新题面是整屏的，正文里没有内嵌块，别把正在读的地方滚走
      // 第一次是带动画的长距离滚动,途中上方段落还在重排(入场标记),实测会偏 95px 停在顶栏底下;
      // 动画结束后再对准一次(短距离,不会再偏)。ponytail: 固定 1200ms(实测 600ms 仍在重排),改动画要跟着改。
      if (!full) kitAim.reaimWhenSettled(this, anchor, current);   // 等章首入场走完再对准(固定 1200ms 不够,入场最长约 3 秒)
      this._kitLiftedFor = String(this._playKitNodeId);   // reaim 之后自己会抬一次主按钮
    } else if (inline && this.data.chapterFull && this._kitLiftedFor !== String(this._playKitNodeId)) {
      // 就地开的内嵌玩法(块早已在流里,不对准):也要把主按钮抬出底部渐隐(lead 12-10 纸本 听歌识曲「确认」被压),每站一次
      this._kitLiftedFor = String(this._playKitNodeId);
      if (this.data.sky) kitAim.reaimWhenSettled(this, 'chapter-kit-' + this._playKitNodeId, current);
      else kitAim.liftSoon(this, 'chapter-kit-' + this._playKitNodeId);
    }
  },

  /**
   * 两个来源的合并口径(契约 §3.1 的 vars 只有一个真源,但有两处回包):
   *   · 只认非空对象 —— 服务端取不到时整块不下发,空值/缺失**绝不能**把已有值清掉;
   *   · 逐键合并,新回包的键覆盖旧值(每份都是服务端当时的完整快照,新的更接近现在);
   *   · 两份各有的键都留着 —— 会话视图带 kit 结果,nodes 带 profile 答案,谁都不是全集。
   */
  _mergeStoryVars(vars) {
    if (!isRecord(vars) || !Object.keys(vars).length) return false;
    this._storyVars = Object.assign({}, this._storyVars || {}, vars);
    return true;
  },

  /** loadData/刷新回包 → vars。只做提取与合并,不重渲染(重渲染由调用点决定)。 */
  _applyStoryVars(payload) {
    // 咔哒那几句按站随 /nodes 回来(存档修复):重新进页面后故事流里照样在
    const voices = payload && payload.storyVoices;
    if (isRecord(voices)) {
      const next = Object.assign({}, this._storyVoices);
      Object.keys(voices).forEach((nodeId) => { next[nodeId] = kacchaLines(voices[nodeId]); });
      this._storyVoices = next;
    }
    return this._mergeStoryVars(payload && payload.vars);
  },

  /**
   * 咔哒:服务端把玩家的选项改写成了作者定的那一项(overrides 只在发生后下发)。
   * 那句话按站存下来,故事流重铺时接在玩法后面;声音 / 震动 / 提示只在「刚提交」那一下响 ——
   * 再进页面拿到同一份视图不重放。
   */
  _onKaccha(view, nodeId) {
    const profile = (view.playKit && view.playKit.profile)
      || (view.previewKit && view.previewKit.type === 'profile' ? view.previewKit : null);
    const hits = profile && Array.isArray(profile.overrides) ? profile.overrides : [];
    if (!hits.length) return;
    const key = String(nodeId);
    const fresh = !(this._storyVoices && this._storyVoices[key]);
    this._storyVoices = Object.assign({}, this._storyVoices, { [key]: kacchaLines(hits) });
    const prev = this._kit();
    if (!fresh || !prev || prev.type !== 'profile' || prev.done) return;
    motion.haptic({ type: 'heavy', reducedMotion: this.data.reducedMotion });
    cyToast('——咔哒');
  },

  /** profile 提交成功后的补拉:只取 vars,不重跑 loadData(那会把首屏/章节/角色卡整套重演一遍)。 */
  _refreshStoryVarsFromNodes() {
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock) return;
    if (!this.data.activityId && !this.data.topicId) return;
    const params = this._sessionParams();
    const sessionKey = this._sessionKey(params);
    const chapterId = String((this.data.chapter || {}).id || '');
    const loadEpoch = this._playLoadEpoch;
    const sequence = this._storyVarsReadSequence = (this._storyVarsReadSequence || 0) + 1;
    req('/api/play/nodes', 'GET', params, undefined, false, 'new').then((res) => { // 补拉
      if (!this._isPlayAccountCurrent() || sequence !== this._storyVarsReadSequence
          || loadEpoch !== this._playLoadEpoch || sessionKey !== this._sessionKey()
          || chapterId !== String((this.data.chapter || {}).id || '')) return;
      if (!(res.code == 200 || res.code == '200') || !res.data) return;
      if (!this._applyStoryVars(res.data)) return;
      // 章节屏正开着就地重铺一次,让刚填的名字立刻显形(measureChapter 会重新量几何)
      if (this.data.chapterFull) this.openChapterFull();
    }).catch(() => {});
  },

  continueStoryGame(force) {
    const game = this.selectComponent('#advancedGame');
    if (game && (force || this.data.playKit.readyForBase)) this._flowHoldKit(() => game.continueBase());   // proto/flow:先记下玩法块此刻的高度再继续,重铺之前不让它塌掉
  },

  /* 2026-11-24 业主:故事流里除了到站的「我已到达」和答题的确认钮,不留任何按钮 —— 点屏幕往下走。
     这一下依次判:刚把正在显形的字落定(skipReveal)→ 不动;本站玩法玩完 → 回故事;
     章末且已读到底 → 进下一章 / 下一站 / 结局(原「继续探索」);否则往下翻大半屏。
     正文里能点的东西(名字、相册、音频、延伸阅读、选项、玩法卡)都是 catchtap,不会连带翻页。 */
  onStoryTap(e) {
    if (this._quizSkip() || this._diceWait() || (this.data.dice.on && this.openHeroPic(e))) return; if (this._tapSettledAt && Date.now() - this._tapSettledAt < 400) { this._tapSettledAt = 0; return; } if (this.openHeroPic && this.openHeroPic(e)) return;   // proto-1208 点在章节图上 = 看大图,不翻页
    if (this.data.advancedPlay.show && this.data.playKit.kit && this.data.playKit.readyForBase) { this.continueStoryGame(); return; }
    const id = (this.data.chapter || {}).id, endReady = !(this.data.dice || {}).way && !(this.data.dice || {}).seat && storyEndReady(this.data.chapterParas);
    this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, size: true, scrollOffset: true }).exec((res) => {
      const box = res && res[0];
      if (!box || !this.data.chapterFull || this._storyTapStale(id)) return; box.scrollHeight = this._tailBare(box.scrollHeight);
      // Skyline type=list 的 scrollHeight 是估值(结局章 40 段估多 500px+),到底了也算不到底 → 同一章、离估计末尾一屏内、隔 300ms 以上再点一下位置没动 = 到底
      const key = (this.data.chapter || {}).id + ':' + Math.round(box.scrollTop), now = Date.now();
      const stuck = key === this._tapKey && now - this._tapAt > 300 && box.scrollTop + 2 * box.height >= box.scrollHeight; this._tapKey = key; this._tapAt = now;
      const atBottom = stuck || box.scrollTop + box.height >= box.scrollHeight - 48;
      if (atBottom && endReady) { this.continueChapterStory(); return; }
      if (atBottom || !box.node || typeof box.node.scrollTo !== 'function') return;
      box.node.scrollTo({ top: box.scrollTop + Math.round(box.height * 0.7), animated: !this.data.reducedMotion });
    });
  },
  onStoryDone() { if (this._diceTail()) return; if (storyEndReady(this.data.chapterParas)) this.continueChapterStory(); },
  /** 整屏玩法判定通过后点任意处 = 原来的「继续」钮(收起玩法,玩完了就接回故事)。台面 play-stage 抛上来的。 */
  onKitVerdictTap() {
    if (direct.next(this)) return;
    if (this.data.playKit.show) this.closePlayKit();
  },
  /** 故事流里内嵌的玩法:玩的时候点它自己的控件;玩完(readyForBase)点玩法区任意处回故事。 */
  onKitAreaTap() {
    if (this.data.playKit.readyForBase) this.continueStoryGame();
  },
  /** AU-B7:整屏玩法开着时的物理返回 / 侧滑 = 玩法左上角的「退出」(检定在上就先收检定) */
  onGameStageBack() {
    if (this.data.journeyCheck.show && this.data.journeyCheck.present !== 'inline') { this.closeJourneyCheck(); return; }
    if (this._entryPanel) diceEntry.panelExit(this, req, true);
    if (this.data.playKit.show) this.closePlayKit();   // 岔路弹窗也一样:返回 = 先不选,回到故事(同点卡外 .bp__mask)
  },
  closePlayKit() {
    if (this._quizFold()) return; const still = this._quizNow && this._quizNow.folded && !(this.data.chapterParas || []).some((p) => p.kind === 'kit'); this._quizShut(); if (this._collapseKitCard()) return; this._stopPlayKitAudio();   // V3-10/53/11:入口卡点开的整屏只收回到卡
    if (this._storyOpenNode) {   // 玩家主动退出故事里的玩法:重进不再自动打开
      this._storyOpenNode = false;
      storyResume.patch(this._runSessionScope(), { openNodeId: '' });
    }
    this.setData({ 'playKit.show': false });
    if (this.data.chapterFull && this.data.advancedPlay.node) {
      if (this.data.playKit.readyForBase) this.continueStoryGame();
      else if (!this._quizWaits()) this.setData({ advancedPlay: { show: false, node: null }, playKit: { show: false, kit: null } });
      if (!still) this.openChapterFull();
    }
  },

  /** 当前打开的玩法数据;没开玩法时给空对象,让调用方少写一遍空值判断 */
  _kit() { return (this.data.playKit && this.data.playKit.kit) || {}; },

  /** 该铺进故事流的那个内嵌 kit(契约 §1.5);不是内嵌 / 没有玩法 → null。
   *  呈现方式逐字读服务端会话视图的 present(pickPlayKit 搬进来):默认表只在服务端一份,
   *  客户端不重推 —— 字段缺失时按 fullscreen,存量模板行为逐字不变。 */
  _inlineKit() {
    const kit = this._kit();
    return kit.present === 'inline' && !(this._quizLaid && this._quizLaid.id === String(this._playKitNodeId)) ? kit : null;
  },

  /** 服务端在照片回执里给了 AI 参考分,就把它挂到这个节点上。
   *  稿写明「最终以商家审核为准」——所以它不参与完成判定,只是回看这一站时的参考。
   *  没给分就没有这张卡,不造一个占位分。 */
  _applyAiScore(nodeId, data) {
    const ai = data && data.aiScore;
    if (!ai || !(Number(ai.score) > 0)) return;
    const card = {
      score: Number(ai.score),
      comment: ai.comment || '',
      note: ai.note || '最终以商家审核为准',
    };
    const patch = (n) => (n.nodeId === nodeId ? Object.assign({}, n, { aiScore: card }) : n);
    if (this._routeNodeCatalog) this._routeNodeCatalog = this._routeNodeCatalog.map(patch);
    // 两次字面量 setData 而不是拼一个动态对象:U4 门禁静态核对顶层字段消费,
    // 动态键名它判不了,只能进基线债 —— 这里本来就只有两个固定字段,不值当欠那笔。
    this.setData({ nodes: this.data.nodes.map(patch) });
    // 卡正开着这一站时同步一份,否则要等下次打开才看得到
    if (this.data.sheet && this.data.sheet.node && this.data.sheet.node.nodeId === nodeId) {
      this.setData({ 'sheet.node.aiScore': card });
    }
  },

  onPlayKitAction(e) {
    const evt = e.detail || {};
    const detail = evt.detail || {};
    if (this.data.isPreview && !['close', 'requestclose', 'namechange', 'toggle', 'audio', 'seek'].includes(evt.action)) {
      const game = this.selectComponent('#advancedGame');
      // 罗盘卡一出来自动读方向:start / readfail 不是玩家点的,不弹提示(弹出来会压住左转 / 右转)
      const auto = evt.type === 'compass' && (evt.action === 'start' || evt.action === 'readfail');
      if ((!game || !game.previewKitAction(evt)) && !auto) cyToast('预览中可跳过此玩法');
      return;
    }
    switch (evt.action) {
      case 'reference': this._stageEvent('material_view', this._kit().nodeId); return;   // CG-10-D-3:看资料图(#866 material_view)
      case 'teamvote': { const ts = this.selectComponent('#teamSocial'); if (ts) ts.openAccuse(detail.options, this._kit().nodeId); return; }   // r17 L15:领队把嫌疑人发给全队投票
      case 'hint': this.openHelpPanel(); return;   // 原型 hints.js:选项题卡里那行「要个提示」,开同一个提示弹层
      case 'retry': {
        const game = this.selectComponent('#advancedGame');
        const state = game && game.data && game.data.state;
        const kit = this._kit();
        if (!state || !kit.terminal || kit.canRetry !== true || state.canRetry !== true
            || String(state.sessionId) !== String(kit.sessionId) || state.version !== kit.version) return;
        if (!this._quizNow) diceEntry.retry(this, kit);
        return game.retry();
      }
      case 'resubmit':
        if (evt.type === 'photocheck') this._resubmitKitPhoto();
        return;
      case 'continue':
        if ((evt.type === 'qa' || evt.type === 'hangman') && this._kit().type === evt.type && this.data.playKit.readyForBase) {
          this.continueStoryGame();
        }
        return;
      // 纯本地:关闭 / 改草稿 / 切筛选 / 播放器 —— 这些没有服务端可裁决的东西
      case 'close':
      case 'requestclose':
        if (evt.action === 'close' && evt.type === 'qa' && e.currentTarget && e.currentTarget.id === 'playKit') diceEntry.panelExit(this, req);
        if (evt.type === 'album' && this._kit().beforeCard) { this._submitPlayKitAction('ack', {}); return; }
        this.closePlayKit();
        return;
      case 'namechange':
        this.setData({ 'playKit.kit.value': detail.value || '' });
        return;
      case 'toggle':
      case 'audio':
        // 听音答题(qa)与扫码语音回复(scan)的播放按钮抛的是 'audio',
        // 音乐角抛 'toggle' —— 两个名字同一件事,以前只有 toggle 有人接。
        this._togglePlayKitAudio(!!detail.playing);
        return;
      case 'seek': this._seekPlayKitAudio(detail.ratio); return;   // 听歌识曲点波形定位(utils/story-kit-card.js)
      case 'refresh':
        if (evt.type !== 'typein' || !this._kit().r5) { this._submitPlayKitAction(evt.action, detail); return; }
        { const adv = this.selectComponent('#advancedGame');   // typein r5 的刷新 = 回 /state 问一次,同 open(L01-112 不再隐式贯穿)
          if (adv) adv.refreshState(); }
        return;
      case 'open':
        // 时段限定到点:组件不自己开门(本地时钟不是权威),回 /state 问一次,
        // 权威视图回来后重新 pickPlayKit —— 门真开了就会弹该节点真正的玩法。
        { const adv = this.selectComponent('#advancedGame');
          if (adv) adv.refreshState(); }
        return;
      case 'giveup':
        // 沉默点单裁决为「不判定通关」(mechanicsReady 注释),认输没有服务端可记,
        // 收尾这一屏就是它的全部语义 —— 以前它掉进 default 被静默吞掉。
        this.closePlayKit();
        return;
      case 'subscribe':
        this._subscribePlayKit();
        return;
      case 'slowstart':
      case 'slowclaim':
        // 跨日任务的开始与领取都要服务端裁决(日期在服务端算),走同一条委托通道
        this._submitPlayKitAction(evt.action, detail);
        return;
      default:
        // 其余都是要服务端裁决的(作答/提交/认输/刷新/收签/CTA)
        this._submitPlayKitAction(evt.action, detail);
    }
  },

  /**
   * 需要服务端裁决的动作:统一委托 cy-advanced-game 发。
   * 不在本页自己拼请求 —— 幂等键、CAS 版本、unknown 回读那一整套都在组件里,
   * 页面再发一份就会和组件的 version 漂移,漂移之后每次提交都撞"状态已更新"。
   */
  _isTypeInStartCurrent(pending) {
    const context = pending && pending.context, kit = this._kit();
    return !!context && this._typeInStart === pending && this._isPlayAccountCurrent()
      && context.owner === this._playOwner && context.epoch === this._playLoadEpoch
      && context.sessionKey === this._sessionKey() && this.data.advancedPlay === context.active
      && context.active.show && this._advancedGameComponent() === context.component
      && kit.type === 'typein' && pending.sessionId === kit.sessionId;
  },
  _qaInputKey(sessionId, nodeId) {
    if (!this._isPlayAccountCurrent() || !sessionId || !nodeId) return '';
    const scope = this._runSessionScope();
    if (!scope.routeSessionId) return '';
    return JSON.stringify([scope, this._capturePlayLoginContext().generation, String(sessionId), String(nodeId)]);
  },

  _submitPlayKitAction(action, detail) {
    const kit = this._kit();
    if (kit.type === 'album' && ['shoot', 'submit'].includes(action)) {
      submitAlbum(this, action, detail, cyToast); return;
    }
    if (kit.type === 'branch' && action === 'choose' && kit.feedback) {
      const game = this.selectComponent('#advancedGame');
      const visible = this.data.advancedPlay.show && (this.data.playKit.show || this.data.chapterFull && kit.present === 'inline');
      if (!visible || !game || !feedbackWritable(game.data.state, kit)) { cyToast('这段反馈仅可阅读'); return; }
    }
    /* 拍照问答(qa:shoot)不在服务端动作表里(playkit-view 明确注释:放进去会被当成一步直发,
       而组件手里只有出了手机就不存在的临时路径)。所以必须在 serverAction 门禁**之前**分派,
       否则被 `if (!name) return` 拦成死分支 —— 玩家拍完照既不报错也永远不提交。
       ⚠️ 同时必须限定 qa:shoot 只有 qa 组件是合法来源(scan 等其它 kit 不发 shoot),
       否则伪造一个 shoot 就能绕过类型门禁直接走照片上传/提交。
       《预制人生》的 photoCheck 与建档头像是同一条路:拍/选之后先上传,再提交或写回 kit。 */
    if (action === 'shoot') {
      if (kit.type === 'qa') this._submitKitPhoto(detail, {});
      else if (kit.type === 'photocheck') {
        // 判定全在服务端(契约 §2.2):只报图片地址;只记录站(#866 photoCheck.mode=RECORD)走 SUBMIT_PHOTO_RECORD
        this._submitKitPhoto(detail, {
          name: photoSubmitAction(kit),
          payload: (url) => ({ imageUrl: url }),
          onUploaded: (url) => { this._kitPhotoUrl = url; },
        });
      }
      return;
    }
    if (action === 'avatar') {
      if (kit.type === 'profile') this._submitKitPhoto(detail, { avatar: true });
      return;
    }
    const name = serverAction(kit.type, action);
    if (!name) return;                       // 不在册的动作一律不发
    /* 计步:walk 屏发的是 sync(同步微信运动)与 claim(走够了落章),都要走
       wx.login → getWeRunData 拿密文这条路,不能直接 action 空手发。
       ⚠️ 早先只认 'refresh'(旧 steps 屏的事件名)—— 换屏之后那两个动作会掉进
       下面的通用分支,发出去一个没有 encryptedData 的 SUBMIT_STEPS,服务端解不开。 */
    // 第十一轮 i1:计步的「跳过这一站」与读不到上报走通用动作,其余计步动作走微信运动密文那条路
    if (kit.type === 'walk' && action !== 'readfail' && action !== 'skip' || action === 'refresh') { this._submitSteps(); return; }
    if (this._quizCut && this._quizCut()) return;
    const game = this.selectComponent('#advancedGame');
    if (!game) { cyToast('玩法未就绪，请退出后重进'); return; } if (this.data.netOff && retryableKitSubmit(name, kit)) { cyToast('网络断了，联网后再提交'); this.onAdvancedActionFail({ detail: { action: name, reason: 'OFFLINE' } }); return; }   // z49 Q107d:断网不发,放开按钮
    /* payload 要过一次翻译:组件按玩家看到的东西命名,服务端按判定要用的东西命名。
       直接把 detail 发过去,服务端读不到字段会按 0 判 —— 不报错,只是永远不通过。 */
    const payload = serverPayload(kit.type, action, detail); this._noteKitMine(kit, action, detail);   // STORY-FLOW 1211:提交那一刻记下玩家自己的答案
    if (action === 'submit') { direct.submit(this, kit); diceEntry.submit(this, req, kit, payload); if (kit.type === 'qa' || kit.type === 'hangman') diceEntry.tiles(this, kit, payload); }
    if (kit.type === 'typein' && action === 'start') {
      if (!this._isPlayAccountCurrent() || !this.data.advancedPlay.show) return;
      const context = { owner: this._boundPlayOwner(), epoch: this._playLoadEpoch,
        sessionKey: this._sessionKey(), active: this.data.advancedPlay, component: game };
      this.setData({ 'playKit.kit.startConfirmed': false });
      this._typeInStart = { sessionId: kit.sessionId, context, promise: Promise.resolve(game.action(name, payload)) };
      const pending = this._typeInStart;
      pending.promise.then(ok => {
        if (!this._isTypeInStartCurrent(pending)) return;
        if (ok === true) this.setData({ 'playKit.kit.startConfirmed': true });
        else if (!this._kit().startConfirmed && !(game.data || {}).unknown && !(game.data || {}).acting) {
          this.onAdvancedActionFail({ detail: { action: name, sessionId: pending.sessionId } });
        }
      });
      return;
    }
    if (kit.type === 'typein' && action === 'submit' && !kit.startConfirmed) {
      const pending = this._typeInStart;
      if (this._isTypeInStartCurrent(pending) && !pending.submitQueued && !(game.data || {}).unknown) {
        pending.submitQueued = true;
        pending.promise.then(() => {
          if (!this._isTypeInStartCurrent(pending)
              || !this.data.advancedPlay.show || !this._kit().startConfirmed || (game.data || {}).unknown || (game.data || {}).acting) return;
          game.action(name, payload);
        });
        return;
      }
      cyToast('开始计时还未确认，请先确认结果');
      return;
    }
    if (kit.type === 'qa' && kit.mode === 'type' && action === 'submit' && !kit.passed
        && typeof payload.input === 'string' && !(game.data || {}).acting && !(game.data || {}).unknown) {
      const key = this._qaInputKey(kit.sessionId, (this.data.advancedPlay.node || {}).nodeId);
      const state = (game.data || {}).state || {};
      if (key && String(state.sessionId) === String(kit.sessionId) && Number(state.version) === Number(kit.version)) {
        this._qaTypedInputs = this._qaTypedInputs || {};
        const submitted = this._qaTypedInputs[key] = { input: payload.input, accepted: false };
        Promise.resolve(game.action(name, payload)).then(ok => {
          const result = (game.data || {}).state || {};
          if (this._qaInputKey(kit.sessionId, (this.data.advancedPlay.node || {}).nodeId) !== key
              || this._qaTypedInputs[key] !== submitted) return;
          // 只认原提交的确定回包，不拿之后的照片版本推断答案已接受。
          if (ok !== true || Number(result.version) !== Number(kit.version) + 1 || !(result.playKit && result.playKit.qa && result.playKit.qa.passed)) {
            delete this._qaTypedInputs[key]; return;
          }
          submitted.accepted = true;
          const current = this._kit();
          if (current.type === 'qa' && current.passed && String(current.sessionId) === String(kit.sessionId))
            this.setData({ 'playKit.kit.acceptedInput': submitted.input });
        }, () => { if (this._qaTypedInputs[key] === submitted) delete this._qaTypedInputs[key]; });
        return;
      }
    }
    /* 真机 1219 R6:罗盘卡自己会发 start / readfail,那一发还在路上时 game.action 一声不吭丢掉玩家点的「跳过」——
       「已经看到它了」要点两下。跳过排到那一发回来之后再发(最多等 5 秒),同一站同一局才发 */
    // 真机 z37 Q77g:玩家点的「交」同理 —— 猜数字「就猜这个」撞上在途的一发被静默丢掉,组件干等 10 秒(submitting),再点也不理
    if ((action === 'skip' || action === 'submit') && (game.data || {}).acting) { this._queueSkip(kit, detail, 0, action); return; }
    if (game.resendKit && game.resendKit(name, payload)) return; game.action(name, payload);   // z49 Q107d:答案没送到时再交 = 原样重发 / 按原版本发新的,不记第二次
  },
  _queueSkip(kit, detail, n, action) {
    clearTimeout(this._skipQT);
    if (n >= 20) return;
    this._skipQT = setTimeout(() => {
      const now = this._kit(), game = this.selectComponent('#advancedGame');
      if (now.type !== kit.type || String(now.sessionId) !== String(kit.sessionId) || !game) return;
      if ((game.data || {}).acting) this._queueSkip(kit, detail, n + 1, action); else this._submitPlayKitAction(action || 'skip', detail);
    }, 250);
  },

  /**
   * 拍照族的两步走:先上传,再提交地址(qa 拍照题 / photoCheck / 建档头像共用这一条)。
   *
   * <p>两步都可能失败,而且要分开说:上传失败是「照片没传上去」,提交失败是「传上去了但没记上」。
   * 合成一句「提交失败」的话,玩家不知道要不要重拍。
   *
   * <p>cfg.name 给服务端动作名与 payload 组装;cfg.avatar 为真时不发动作,只把地址写回 kit ——
   * 头像在「提交登记」那一步才随 answers 一起走。
   */
  /** 拍物成卡那一屏在等结果:告诉它这一张没交上去,回到取景(页面计数单调递增,组件只认比见过的大)。 */
  _notifyPhotoFail(kind) {
    const kit = this._kit();
    if (!kit || kit.type !== 'photocheck') return;   // P-24:普通拍照审核也要在屏上写「上传失败，请重拍」,不只拍物成卡
    this._photoFailSeq = (this._photoFailSeq || 0) + 1;
    // E-B4:kind='submit' = 照片已传上去、提交没成,地址留在 _kitPhotoUrl 供「重新提交」
    this.setData({ 'playKit.kit.photoFailSeq': this._photoFailSeq, 'playKit.kit.photoFailKind': kind === 'submit' || kind === 'consent' ? kind : 'upload' });
  },
  /** E-B5:视觉判分期间让那一屏显示「审核中」;E-B4:提交成功才丢掉保留的地址 */
  _trackPhotoJudging(pending) {
    const kit = this._kit();
    if (!kit || kit.type !== 'photocheck' || !pending || typeof pending.then !== 'function') return;
    const sessionId = kit.sessionId;
    const set = (on) => { const k = this._kit(); if (k && k.type === 'photocheck' && k.sessionId === sessionId) this.setData({ 'playKit.kit.photoJudging': on }); };
    set(true);
    pending.then((ok) => { if (ok === true) this._kitPhotoUrl = ''; set(false); }, () => set(false));
  },
  /** E-B4:地址还在就原样再交一次,不重传 */
  _resubmitKitPhoto() {
    const kit = this._kit(), game = this.selectComponent('#advancedGame'), url = this._kitPhotoUrl;
    const state = game && game.data && game.data.state;
    if (!url || !kit || kit.type !== 'photocheck' || kit.passed || !state || String(state.sessionId) !== String(kit.sessionId)
        || game.data.acting || game.data.unknown) return;
    const scope = this._runSessionScope(), sessionKey = this._sessionKey();
    const current = () => this._isPlayAccountCurrent() && this._advancedGameComponent() === game
      && this._sessionKey() === sessionKey && this._runSessionScope().routeSessionId === scope.routeSessionId
      && this._kit() === kit && game.data.state === state && !game.data.acting && !game.data.unknown;
    (kit.recordOnly ? Promise.resolve() : this._ensurePhotoConsent(current)).then(() => {   // 只记录站不调模型,不要单独同意(#866)
      if (current()) this._trackPhotoJudging(game.action(photoSubmitAction(kit), { imageUrl: url }));
    }).catch(error => { if (current()) { const declined = error && error.code === 'CONSENT_DECLINED'; if (!declined) cyToast(error.message); this._notifyPhotoFail(declined ? 'consent' : 'submit'); } });
  },

  _ensurePhotoConsent(current) {
    const runId = this._runSessionScope().routeSessionId;
    if (!runId) return Promise.reject(new Error('路线局尚未就绪，请重新进入'));
    const scope = String(this._playMember()) + '|' + this._sessionKey() + '|' + runId;
    let stored = '';
    try { stored = wx.getStorageSync(PHOTO_CONSENT_SCOPE_KEY) || ''; } catch (_) { /* 下次重新确认 */ }
    if (!current()) return Promise.reject(new Error('玩法已变化，请重新进入'));
    if (this._photoConsentScope === scope || stored === scope) return Promise.resolve();
    /* 真机 z39 Q84b:Skyline 上拍照那一层(取景 / 生成藏品卡)总画在同意弹窗上面,root-portal 也压不过 ——
       问同意时先把拍照那一层藏起来(display:none,不卸载:拍好的照片与这一屏状态都在),答完(同意 / 拒绝 / 迟到)再露出来 */
    // 只动拍照组件自己的数据,不动页面 data(迟到的同意结果不许改页面,separate-consent-feature 契约)
    const veil = (on) => { if (this.selectAllComponents) ['#playKit', '.chfull__kit'].forEach((h) => this.selectAllComponents(h + ' >>> .pk-photo').forEach((c) => c.veil(on))); };
    const shown = () => veil(false);
    veil(true);
    return app.requestSeparateConsent('photo', current).then(() => {
      shown();
      if (!current()) throw new Error('玩法已变化，请重新进入');
      this._photoConsentScope = scope;
      try { wx.setStorageSync(PHOTO_CONSENT_SCOPE_KEY, scope); } catch (_) { /* 下次重新确认 */ }
    }, (error) => { shown(); throw error; });
  },

  /** 玩法组件说「这一步没提交成功」(被拒 / 状态已更新 / 回读说没写进去 / 回读也失败)。
   *  只有拍照提交会让那一屏在转圈等,别的动作失败由玩法组件自己的错误提示收尾。 */
  onAdvancedActionFail(e) {
    const detail = (e && e.detail) || {};
    const action = detail.action; if (applyAdvancedRefusal(this, detail)) return;
    const kit = this._kit();
    // 提交确定失败(非 unknown)时通过 failureSeq 解锁对应玩法组件的防重提交锁
    const retryableSubmit = retryableKitSubmit(action, kit);   // 表在 playkit-view.js(断网门禁共用同一张)
    /* 真机 z49 Q107d(消失的她 st3 连线):断网点「确认连线」→ 请求失败 → advanced-game 记成「结果未知、原请求可重发」,
       这里原先只在「确定失败」(非 unknown)时放开玩法卡,于是卡一直「提交中…」;联网后自动重发只试一次,
       Android 刚联网那一下常常还没通,再失败就没人管了,再点也被 game.action 的 unknown 锁静默丢掉。
       现在:断网时不发(_submitPlayKitAction 门禁),直接放开按钮,离线条照常提示;
       答案没送到(NOT_DELIVERED)也放开按钮,玩家再点走 game.resendKit —— 同一份答案原样重发同一幂等键,
       改了答案按原期望版本发新的一条,服务端按键回放 / 按版本回 409,都不会记两次;
       本地锁解开(LOCK_RELEASED,含 120 秒到期)同样放开;请求永远不回由 advanced-game 20 秒兜底按结果未知处理。
       仍在核对原结果(unknown 且不可重发)时不放开,免得结果未明时换答案再交。 */




    if ((retryableSubmit || action === 'CHOOSE' && this._quizMine && this._quizMine()) && (detail.sessionId == null || String(detail.sessionId) === String(kit.sessionId))) {
      const game = this.selectComponent('#advancedGame');
      const why = detail.reason; let told = false; if (game && (!game.data.unknown || game.data.originalRetryable || why === 'OFFLINE')) { this.setData({ 'playKit.kit.failureSeq': (kit.failureSeq || 0) + 1 }); if (this._quizNow) told = this._quizFail(why); } if (why === 'NOT_DELIVERED' && !told) cyToast('答案还没送到，请再交一次');
      // 1219 R6:留言回 400「这一句已经留下了」时本地视图是旧的(服务端开局认领了上次那句)—— 回读一次,done 到了卡就摆通过
      if (action === 'SUBMIT_NOTE' && game && !game.data.unknown && typeof game.refreshState === 'function') game.refreshState();
    }
    if (!this._isPlayAccountCurrent() || !this.data.advancedPlay || !this.data.advancedPlay.show) return;
    if (action !== 'START_CHALLENGE' && action !== 'SUBMIT_PHOTO_CHECK' && action !== 'SUBMIT_PHOTO_RECORD') return;
    const currentGame = this._advancedGameComponent();
    const state = currentGame && currentGame.data && currentGame.data.state;
    // Existing producer emits sessionId for both action failure and unknown-result readback failure.
    if (detail.sessionId == null || kit.sessionId == null || !state || state.sessionId == null
        || String(detail.sessionId) !== String(kit.sessionId) || String(detail.sessionId) !== String(state.sessionId)) return;
    if (action === 'START_CHALLENGE' && kit.type === 'typein') {
      // 局号已在上面核过;组件也已取到(L01-111)。unknown 没有确定结果，保留核对入口，不允许再次开表。
      if (currentGame.data.unknown) return;
      if (kit.startConfirmed) return;
      this._typeInStart = null;
      this._typeInFailSeq = (this._typeInFailSeq || 0) + 1;
      this.setData({ 'playKit.kit.startFailureSeq': this._typeInFailSeq });
    }
    if (action === 'SUBMIT_PHOTO_RECORD') this._notifyPhotoFail(this._kitPhotoUrl ? 'submit' : 'upload'); else if (action === 'SUBMIT_PHOTO_CHECK') {
      this._notifyPhotoFail(this._kitPhotoUrl ? 'submit' : 'upload');
      if (detail.reason === 'PHOTO_MODEL_CONSENT_REQUIRED') {
        this._photoConsentScope = '';
        try { wx.removeStorageSync(PHOTO_CONSENT_SCOPE_KEY); } catch (_) { /* 内存同意已作废 */ }
        const retryKey = String(state.sessionId) + ':' + state.version;
        if (this._photoConsentRetry !== retryKey && this._kitPhotoUrl) {
          this._photoConsentRetry = retryKey;
          this._resubmitKitPhoto();
        }
      }
    }
  },

  _submitKitPhoto(detail, cfg) {
    if (!this._isPlayAccountCurrent()) return;
    const path = (detail && detail.tempFilePath) || '';
    if (!path) return;
    const option = cfg || {};
    const game = this.selectComponent('#advancedGame');
    const kitNow = this._kit();
    /* 拍物成卡那一屏自己有「处理中」,不再盖全屏 loading;失败时那一屏收不到回包,
       要靠 kit.photoFailSeq 通知它回到取景(页面计数单调递增,组件只认比见过的大)。 */
    const cardMode = !!(kitNow && kitNow.type === 'photocheck' && kitNow.mode === 'CARD');
    const fail = (msg) => {
      cyToast(msg);
      if (kitNow && kitNow.type === 'photocheck') this._notifyPhotoFail();
      else if (kitNow && kitNow.type === 'qa') {
        const cur = this._kit();
        if (cur && cur.type === 'qa' && !cur.finished && !cur.passed && String(cur.sessionId) === String(kitNow.sessionId)) {
          this.setData({ 'playKit.kit.failureSeq': (cur.failureSeq || 0) + 1 });
        }
      }
    };
    if (!game) { fail('玩法未就绪，请退出后重进'); return; }
    // 双击锁:同一次拍照上传在途时再收到 shoot 直接忽略,避免起第二个必被 advanced-game 静默丢掉的请求。
    if (this._kitPhotoUploading) return;
    this._kitPhotoUrl = '';
    const kit = this._kit();
    const state = (game.data && game.data.state) || null;
    const sameVersion = (a, b) => a != null && b != null && String(a) === String(b);
    if (!state || !state.sessionId || !kit.sessionId
        || state.sessionId !== kit.sessionId || !sameVersion(state.version, kit.version)) {
      fail('玩法状态不完整，请重进节点');
      return;
    }
    /* ★ 业务身份 + 题目版本隔离:照片是异步上传的,回来时必须仍是**同一 session、同一版本**
       (页面 kit 与 advanced-game 权威 state 都要对得上)。否则玩家在同一页面切到别的节点/会话后,
       旧回包会经 game.action 把上一题的照片提交到下一题/下一个会话。 */
    const nodeIdentity = () => [((game.data || {}).node || {}).nodeId, ((game.data || {}).state || {}).nodeId,
      this._kit().nodeId, ((this.data.advancedPlay || {}).node || {}).nodeId]
      .map(id => id == null ? '' : String(id)).join(':');
    const question = { sessionId: state.sessionId, version: state.version, nodeId: nodeIdentity() };
    const intent = { owner: this._boundPlayOwner(), login: this._capturePlayLoginContext(), sessionKey: this._sessionKey(),
      epoch: this._playLoadEpoch, active: this.data.advancedPlay, game, settled: false, loading: false };
    this._kitPhotoIntent = intent;
    const contextCurrent = () => {
      const login = this._capturePlayLoginContext();
      return this._isPlayAccountCurrent() && intent.owner === this._playOwner
        && intent.login.authorization === login.authorization && intent.login.generation === login.generation
        && intent.sessionKey === this._sessionKey() && intent.epoch === this._playLoadEpoch
        && this.data.advancedPlay === intent.active && this._advancedGameComponent() === game;
    };
    const sameQuestion = () => {
      const currentState = (game.data || {}).state, currentKit = this._kit();
      return currentState && currentState.sessionId === question.sessionId
        && sameVersion(currentState.version, question.version) && currentKit.sessionId === question.sessionId
        && sameVersion(currentKit.version, question.version) && nodeIdentity() === question.nodeId;
    };
    const settle = () => {
      if (intent.settled) return false;
      intent.settled = true;
      if (this._kitPhotoIntent === intent) { this._kitPhotoIntent = null; this._kitPhotoUploading = false; }
      if (intent.loading) { intent.loading = false; cyLoading.hide(); }
      return true;
    };
    this._kitPhotoUploading = true;
    /* ★ 绑页面生命周期:上传中途玩家返回的话,不绑会留下三样东西 ——
       转不掉的遮罩、取消不了的请求、对着已销毁组件调的 game.action。
       写法与 app.js 里既有的两处上传一致(attach + isAborted 双守卫)。 */
    const operation = app.createPageBoundOperation();
    operation.onAbort(() => { settle(); });
    const upload = () => { if (!cardMode && !intent.loading) { cyLoading.show('正在上传'); intent.loading = true; } return operation.attach(app.getUploadClient().uploadAll([path], {
      // 组件拍照回调带了真实 size 就交给共享入口按生产 10MB 预检:超限不发起 wxUploadFile,
      // 直接给「压缩/换文件」可操作文案;size 未知(旧组件/拿不到)按 undefined 放行,由服务端拦截。
      fileSizes: [detail && detail.size],
      mapResult: option.name === 'SUBMIT_PHOTO_CHECK' ? data => ({ url: data.url,
        photoReference: (typeof data.assetId !== 'number' || Number.isSafeInteger(data.assetId))
          && /^[1-9][0-9]{0,18}$/.test(String(data.assetId || '')) ? 'media-asset:' + data.assetId : '' }) : undefined,
      onDone: (r) => {
        const owned = this._kitPhotoIntent === intent && contextCurrent();
        if (!settle()) return;
        if (operation.isAborted()) return;
        operation.finish();
        if (!owned) return;
        const uploaded = r && r.ok && r.results && r.results[0];
        const url = option.name === 'SUBMIT_PHOTO_CHECK' ? uploaded && uploaded.photoReference : uploaded;
        const currentGame = this.selectComponent('#advancedGame');
        if (!sameQuestion()) {
          fail('题目已变化，上一张照片未提交');
          return;
        }
        if (!url) {
          fail((r && r.failures && r.failures[0] && r.failures[0].msg) || '照片没传上去');
          return void (option.onUploadFailed && option.onUploadFailed((r && r.failures && r.failures[0]) || {}));
        }
        // advanced-game 正在 acting/unknown 时会静默 no-op:这里不装成功,给一句可恢复的实话。
        if (currentGame.data.acting || currentGame.data.unknown) {
          fail('确认中，照片未提交，请稍后再试');
          return;
        }
        if (option.avatar) { this.setData({ 'playKit.kit.avatarUrl': url }); return; }
        // cfg 缺省 = qa 拍照题那条老路(不带 name/payload 时按它提交),历史行为逐字不变
        const actionName = option.name || 'SUBMIT_QA';
        const payload = option.payload ? option.payload(url) : { imageUrl: url };
        if (option.onUploaded) option.onUploaded(url); this._noteMine((this.data.advancedPlay.node || {}).nodeId, { img: (uploaded && uploaded.url) || (typeof url === 'string' ? url : '') });
        const pending = currentGame.action(actionName, payload);
        if (actionName === 'SUBMIT_PHOTO_CHECK' || actionName === 'SUBMIT_PHOTO_RECORD') this._trackPhotoJudging(pending);
      },
    })); };
    if (option.name === 'SUBMIT_PHOTO_CHECK') {
      const consentCurrent = () => !operation.isAborted() && this._kitPhotoIntent === intent && contextCurrent() && sameQuestion();
      this._ensurePhotoConsent(consentCurrent).then(() => {
        if (!consentCurrent()) { settle(); operation.finish(); return; }
        upload();
      }).catch(error => {
        const owned = consentCurrent();
        settle();
        if (operation.isAborted()) return;
        operation.finish();
        // 业主 1221:拒绝照片识别不是「上传失败」—— 屏上说清楚并给「不拍照，继续」(服务端审核站收 textConfirmed 照常完成)
        if (owned && error && error.code === 'CONSENT_DECLINED' && kitNow && kitNow.type === 'photocheck') this._notifyPhotoFail('consent');
        else if (owned) fail(error.message);
      });
    } else upload();
  },

  // ================= R14 旅程检定(入口在 encounter.allowedActions,不在 playKit) =================
  /**
   * 节点卡打开时问一次 encounter:服务端只在「已到店 && 未锁定 && 该节点旅程块 check.enabled」
   * 时才把 'check' 放进 allowedActions —— 未到店时这里拿到的是空数组,不弹任何东西。
   * ⚠️ 探测失败一律静默:检定不是通关闸,探测不成功不该打断任何已有路径(打卡/任务/导航都不受影响)。
   */
  _probeJourneyCheck(node) {
    if (!this._isPlayAccountCurrent() || this.data.isPreview || this.data.isMock || !node || node.done) return;
    if (!this.data.topicId) return;
    const current = this.data.journeyCheck;
    if (current.show && current.nodeId === node.nodeId) return;
    const epoch = (this._checkProbeEpoch || 0) + 1;
    this._checkProbeEpoch = epoch;
    const params = { topicId: this.data.topicId, activityId: this.data.activityId || 0, nodeId: node.nodeId, social: 1 };   // r17 L15:会画一人多块互补线索与集合卡
    const loadEpoch = this._playLoadEpoch;
    req('/api/play/encounter', 'GET', params, undefined, true).then((r) => {
      const sheet = this.data.sheet || {};
      const currentNode = (this.data.nodes || []).find(item => String(item.nodeId) === String(node.nodeId));
      if (!this._isPlayAccountCurrent() || epoch !== this._checkProbeEpoch || loadEpoch !== this._playLoadEpoch
          || params.topicId !== this.data.topicId || params.activityId !== (this.data.activityId || 0)
          || !(sheet.show || (this.data.dice || {}).on) || !sheet.node || String(sheet.node.nodeId) !== String(node.nodeId)
          || !currentNode || currentNode.done) return;
      if (!(r.code == 200 || r.code == '200') || !r.data) return this._meetRetry(node);
      // F05 角色卡:roleView 与检定无关,先落(没配 roleViews 时服务端不给,这里清掉上一站的)
      this.setData({ stationRole: r.data.roleView && typeof r.data.roleView === 'object' ? { nodeId: node.nodeId, view: r.data.roleView } : null });
      // r17 L15 集合点:没到齐时服务端不给玩法入口;8 秒再问一次,到齐 / 等满就放出正文与玩法
      const meet = meetView(r.data.rendezvous);
      this.setData({ stationMeet: meet ? Object.assign({ nodeId: node.nodeId }, meet) : null });
      clearTimeout(this._meetT); this._meetRetry(node);
      if (r5PlayerRuntime.isR5(r.data)) {
        if ((r.data.allowedActions || []).includes('check')) this.setData({
          'sheet.show': false, journeyCheck: { show: false }, advancedPlay: { show: true, node },
        });
        return;
      }
      const kit = skyKit(pickJourneyCheck(r.data), this.data.sky);
      if (!kit) return;
      const compass = currentNode.advancedConfig && currentNode.advancedConfig.compass;
      this._compassCheckResume = !kit.blocked && compass && compass.enabled
        ? { nodeId: currentNode.nodeId, owner: this._playOwner, sessionKey: this._sessionKey() } : null;
      this.setData({ journeyCheck: Object.assign({ show: true, nodeId: node.nodeId, receipt: null }, kit) });
      this._restoreJourneyCheck();
      if (kit.present === 'inline' && !kit.blocked) {
        this.setData({ 'sheet.show': false });
        this.openChapterFull(); this._guardInlineCheck();   // 第十二轮 k7 N4:量不到就换整屏检定卡
      }
    }).catch(() => this._meetRetry(node));
  },
  // r17 L15 自检:集合卡还在等、站卡还开着就 8 秒再问;请求失败也接着问,不会停在「还在路上」
  _meetRetry(node) {
    const m = this.data.stationMeet, s = this.data.sheet || {};
    if (m && !m.open && m.nodeId == node.nodeId && s.show && s.node && s.node.nodeId == node.nodeId) { clearTimeout(this._meetT); this._meetT = setTimeout(() => { this._meetT = null; this._probeJourneyCheck(node); }, 8000); }
  },

  _isJourneyCheckIntentCurrent(intent) {
    const kit = this.data.journeyCheck || {};
    return !!intent && this._isPlayAccountCurrent() && this._checkWriteIntent === intent
      && intent.loadEpoch === this._playLoadEpoch && kit.show
      && String(intent.payload.topicId) === String(this.data.topicId)
      && String(intent.payload.activityId) === String(this.data.activityId || 0)
      && String(intent.payload.nodeId) === String(kit.nodeId)
      && intent.payload.checkId === kit.checkId
      && String(intent.payload.sessionId) === String((this._routeState || {}).sessionId);
  },

  onJourneyCheckAction(e) {
    if (!this._isPlayAccountCurrent()) return;
    const action = (e.detail && e.detail.action) || '';
    if (this.data.journeyCheck.r5) return this._r5CheckAction(action);
    return this._legacyCheckAction(action);
  },

  /** 检定屏退出。结算前后都能关 —— 失败也推进是产品口径,这里不设任何通关闸。 */
  closeJourneyCheck() {
    this._checkWriteIntent = null; this._checkActing = false;
    const inline = this.data.journeyCheck.present === 'inline';
    if (this.data.journeyCheck.r5) {
      const pending = this.data.journeyCheck.receipt && this.data.journeyCheck.receipt.pending;
      this._r5CheckView = null;
      this.setData({ advancedPlay: { show: false, node: null }, themeBackpackOpen: !!pending, themeBackpackTab: 'game' });
    }
    const resume = this._compassCheckResume;
    const settled = this.data.journeyCheck.receipt && this.data.journeyCheck.receipt.settled;
    this.setData({ 'journeyCheck.show': false });
    if (!this.data.journeyCheck.r5 && resume && settled && resume.nodeId === this.data.journeyCheck.nodeId
        && resume.owner === this._playOwner && resume.sessionKey === this._sessionKey()) {
      this._compassCheckResume = null;
      this.refreshRouteState().then(ok => {
        if (ok && this._isPlayAccountCurrent() && resume.owner === this._playOwner && resume.sessionKey === this._sessionKey()
            && resume.nodeId === this.data.journeyCheck.nodeId) this.arrive(resume.nodeId);
      });
    }
    if (inline && this.data.chapterFull) {
      const chapterParas = (this.data.chapterParas || []).filter((p) => p.kind !== 'journeyCheck')
        .map((p, i) => Object.assign({}, p, { i }));
      this.setData({ chapterParas }, () => this.measureChapter());
    }
  },

  /**
   * 计步提交。微信运动只给密文,而且**必须先 wx.login 再 getWeRunData**
   * (session_key 要新鲜,否则服务端解不开)—— 这个顺序不能调换。
   * 前端不解密也不上报步数本身,只把密文原样转交。
   */
  _submitSteps() {
    if (!this._isPlayAccountCurrent()) return;
    if (this.data.zeroHpView) {
      this.setData({ themeBackpackOpen: true, themeBackpackTab: 'game' });
      return this.syncZeroHpSteps();
    }
    const game = this.selectComponent('#advancedGame');
    if (!game) { cyToast('玩法未就绪，请退出后重进'); return; }
    const sessionKey = this._sessionKey();
    const kit = this._kit();
    const walk = !this.data.carol && kit.type === 'walk';
    if (walk && (kit.syncing || game.data?.acting)) return;
    const nodeKey = () => String(this._playKitNodeId || (this.data.advancedPlay && this.data.advancedPlay.node
      && this.data.advancedPlay.node.nodeId) || '');
    const nodeId = nodeKey();
    const sequence = this._stepsSubmitSequence = (this._stepsSubmitSequence || 0) + 1;
    const isCurrent = () => this._isPlayAccountCurrent() && sequence === this._stepsSubmitSequence
      && sessionKey === this._sessionKey() && nodeId === nodeKey()
      && this._kit() === kit && this._advancedGameComponent() === game;
    const sync = value => { if (walk) this.setData({ 'playKit.kit.syncing': value }); };
    sync(true);
    wx.login({
      success: (login) => {
        if (!isCurrent()) return;
        if (!login || !login.code) { sync(false); cyToast('微信登录态获取失败'); return; }
        /* 第十一轮 i1:读不到微信运动(拒了授权、这台设备没有)要在屏上说清楚,不能静默;
           拒授权等同罗盘读不出数,报给服务端记到门槛,之后服务端给「跳过这一站」。 */
        const weRunDenied = () => {
          if (!isCurrent()) return;
          sync(false);
          this.setData({ 'playKit.kit.readError': '需要授权微信运动才能计步' });
          game.action('REPORT_SENSOR_FAILURE', { game: 'steps', denied: true });
        };
        if (typeof wx.getWeRunData !== 'function') { weRunDenied(); return; }
        try {
          wx.getWeRunData({
            success: (run) => {
              if (!isCurrent()) return;
              sync(false);
              if (this._kit().readError) this.setData({ 'playKit.kit.readError': '' });
              game.action('SUBMIT_STEPS', { code: login.code, encryptedData: run.encryptedData, iv: run.iv });
            },
            fail: weRunDenied,
          });
        } catch (error) { weRunDenied(); }
      },
      fail: () => { if (isCurrent()) { sync(false); cyToast('微信登录态获取失败'); } },
    });
  },
  /** 治愈音乐角:音频归页面持有,弹窗收起后还能继续放(这一站的玩法就是"听完") */
  _togglePlayKitAudio(shouldPlay) {
    const kit = this._kit();
    if (!kit.audioUrl) { cyToast('这一站还没有配曲目'); return; }
    if (!this._kitAudio) {
      this._kitAudio = audioSession.register(wx.createInnerAudioContext(), { kind: 'kit' });
      this._kitAudio.onPlay(() => audioSession.keepAwake('kitAudio', true));
      this._kitAudio.onPause(() => audioSession.keepAwake('kitAudio', false));
      this._kitAudio.onStop(() => audioSession.keepAwake('kitAudio', false));
      // L01-031:onTimeUpdate 一秒约 4 次。记住上次写过的值,没变的 duration / audioSeconds 不进 setData;
      // 走动的进度只在屏幕上的秒数变了才写。
      const writeKitAudio = (next) => {
        if (this._kit() !== this._kitAudioKit || !this._isPlayAccountCurrent()) return;
        const kit = this._kit();
        const clock = this._kitAudioClock && this._kitAudioClock.kit === kit
          ? this._kitAudioClock
          : (this._kitAudioClock = {
            kit,
            position: kit.position,
            duration: kit.duration,
            audioSeconds: kit.audioSeconds,
          });
        const patch = {};
        if ('position' in next && clock.position !== next.position) {
          clock.position = next.position;
          patch['playKit.kit.position'] = next.position;
        }
        if ('duration' in next && clock.duration !== next.duration) {
          clock.duration = next.duration;
          patch['playKit.kit.duration'] = next.duration;
        }
        if ('audioSeconds' in next && clock.audioSeconds !== next.audioSeconds) {
          clock.audioSeconds = next.audioSeconds;
          patch['playKit.kit.audioSeconds'] = next.audioSeconds;
        }
        if (Object.keys(patch).length) this.setData(patch);
      };
      this._kitAudio.onTimeUpdate(() => {
        writeKitAudio({
          position: Math.floor(this._kitAudio.currentTime || 0),
          duration: Math.floor(this._kitAudio.duration || 0),
          audioSeconds: Math.ceil(this._kitAudio.duration || 0),
        });
      });
      this._kitAudio.onCanplay(() => {
        const seconds = Math.ceil(this._kitAudio.duration || 0);
        if (seconds > 0) writeKitAudio({ audioSeconds: seconds });
      });
      this._kitAudio.onEnded(() => {
        audioSession.keepAwake('kitAudio', false);
        this.setData({ 'playKit.kit.playing': false });
      });
      this._kitAudio.onError(() => {
        audioSession.keepAwake('kitAudio', false);
        this.setData({ 'playKit.kit.playing': false });
        cyToast('曲目播放失败');
      });
    }
    if (shouldPlay) {
      this._kitAudioKit = kit;
      // 音乐角曲目来自玩法配置,同样可能是 http 签名链接(实走复核)
      const kitSrc = secureOwnMedia(kit.audioUrl);
      if (this._kitAudio.src !== kitSrc) this._kitAudio.src = kitSrc;
      this._kitAudio.play();
    } else {
      this._kitAudio.pause();
    }
    this.setData({ 'playKit.kit.playing': shouldPlay });
  },

  _stopPlayKitAudio() {
    if (!this._kitAudio) return;
    this._kitAudio.stop();
    this.setData({ 'playKit.kit.playing': false });
  },


  /** 时段限定玩法的开播提醒:模板 id 由服务端下发,前端不硬编码模板 */
  _subscribePlayKit() {
    const kit = this._kit();
    const tmplId = kit.subscribeTmplId;
    if (!tmplId) { cyToast('提醒暂不可用'); return; }
    wx.requestSubscribeMessage({
      tmplIds: [tmplId],
      success: (res) => {
        if (res[tmplId] === 'accept') {
          this.setData({ 'playKit.kit.subscribed': true });
          this._submitPlayKitAction('subscribe', { tmplId });
          return;
        }
        cyToast('没有开启提醒');
      },
      fail: () => cyToast('提醒开启失败'),
    });
  },

  openVoucher() {
    const node = this._voucherNode || this.data.nextNode;
    const hasCoupon = (node && node.coupon) || (this._themeReward && this._themeReward.finishCoupon);
    if (!hasCoupon) { cyToast('本站没有优惠券'); return; }
    this._syncVoucherView();
    this.ensureTicket();
    this.setData({ 'voucher.show': true });
  },
  openTicketFromTools() { this.setData({ sessionToolsOpen: false }, () => this.openEntryQr()); },
  closeVoucher() { this._voucherNode = null; this.setData({ 'voucher.show': false }); },
  closeFragment() { this.setData({ frag: { show: false, text: '', step: '' } }); },
  buildJournal() {
    const mode = this.data.mode, nodes = this.data.nodes;
    let order = nodes.slice();
    const branch = this._routeState.routeMode === 'BRANCH_GRAPH';
    if (branch) order = orderedJourneyNodes(nodes, this._routeState);
    else if (mode === 1) order.sort((a, b) => a.sortId - b.sortId);
    else {
      // P0 剧情成书:已完成按"我的完成顺序"(doneAt 后端 checkinTime,本地完成即时补),未完成殿后保持防剧透
      const doneArr = nodes.filter((n) => n.done).sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0));
      order = doneArr.concat(nodes.filter((n) => !n.done));
    }
    const focus = branch ? resolveNextRouteNode(order, this._routeState)
      : (mode === 1 ? order.find((n) => !n.done) : nodes.filter((n) => !n.done)[0]);
    const cards = order.map((n, i) => {
      /* 只留 .kv 行真会用到的:key(wx:key)/nodeId(点进全文)/locked(不剧透)/kvK|kvT|kvS。
         gap/scale/ty/blur/opacity/justWrote/canGo 是已删的文字流留下的,一起清掉,
         免得成为「写了没人读」的字段(U4 对计算属性名是盲的,靠它抓不出来)。 */
      const seg = { key: n.nodeId, nodeId: n.nodeId };
      const history = n.done && this._historyNodeById(n.nodeId);
      const paras = String(history ? history.description || '' : n.done && this._historyReadAttempted ? '' : n.description).split('\n');
      if (n.done) {
        // mode=2:标签用"我的第 K 步"(K=完成顺序),路线变成自己的故事线;mode=1 保持原站序
        seg.label = mode === 1 && !branch ? ('第 ' + n.num + ' 站 · 已抵达') : ('我的第 ' + (i + 1) + ' 步 · ' + n.name);
        seg.paras = paras;
      } else if (focus && n.nodeId === focus.nodeId) {
        seg.label = '此刻'; seg.paras = paras;
      } else if (mode === 1) {
        // L01-032(业主 2026-11-24 默认 A):下一站也遮住 —— 锁住的「前路未知」行一律不露剧情文字(原先紧跟「此刻」的那一行露前 40 字)
        seg.label = '前路未知'; seg.locked = true;
        seg.paras = ['░░░░░░░░░ ░░░░░ ░░░░░░░░ ░░░░'];
      } else {
        seg.label = n.name; seg.paras = [];   // x-fix5 P-9:没到过的站不写说明句(业主:不要辅助说明),这一行只剩站名
      }
      /* 原型 .kv 一行三格:左边一格标签、右边标题与一句。
         label 形如「第 3 站 · 已抵达」/「我的第 2 步 · 昼夜咖啡」—— 按「 · 」劈开正好，
         劈不开(「此刻」「前路未知」)就整句当左格、标题回落到节点名。
         正文只取第一段并夹一行:全文仍在点进去那件半屏里,这儿是目录不是正文。 */
      const parts = String(seg.label || '').split(' · ');
      seg.kvK = parts.length > 1 ? parts[0] : (seg.label === n.name ? '未到' : parts[0] || '');   // x-fix2 P-9:节点名不再塞进左格
      seg.kvT = history ? history.name || '' : parts.length > 1 ? parts.slice(1).join(' · ') : (n.name || '');
      seg.kvS = String((seg.paras && seg.paras[0]) || '').slice(0, 40);
      seg.shut = !!seg.locked || !paras.join('').trim(); return seg;   // routes16 三轮:锁住的、或没有可读全文的(openStory 会直接返回)都不给箭头、不接点按
    });
    /* 规则16 历史履约:普通下架的已完成站以只读卡片续在手记末尾(完成时间序);
       不参与上面的主线 order/focus/locked 计算,也没有任何挑战/发奖入口。 */
    const historyCards = (this._historyNodes || []).slice()
      .filter(n => !nodes.some(node => String(node.nodeId) === String(n.nodeId)))
      .sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0))
      .map((n) => {
        const paras = String(n.description == null ? '' : n.description).split('\n');
        const label = (n.readOnly ? '已完成' : '已下架') + ' · ' + (n.name || '');
        const parts = label.split(' · ');
        return {
          key: 'history-' + n.nodeId,
          nodeId: n.nodeId,
          history: true,
          label,
          paras,
          kvK: parts[0] || '',
          kvT: parts.length > 1 ? parts.slice(1).join(' · ') : (n.name || ''),
          kvS: String(paras[0] || '').slice(0, 40),
        };
      });
    // x-fix5 R3-5:多章主题里手记按章分组 —— 每章第一站前出该章的标题,不再把所有站都写在当前章名下。
    // 只有一章(或节点没有章号)时保持原样:顶上一条当前章名。
    const chapterTitle = {};
    (this.data.chapterCards || []).forEach((c) => { if (c && c.id != null) chapterTitle[String(c.id)] = [c.meta, c.title].filter(Boolean).join(' · '); });
    const nodeChapter = {};
    order.forEach((n) => { if (n.chapterId != null) nodeChapter[String(n.nodeId)] = String(n.chapterId); });
    const ids = Object.keys(nodeChapter).map((k) => nodeChapter[k]);
    const multi = new Set(ids).size > 1 && ids.length === order.length;
    let prevChapter = null;
    if (multi) cards.forEach((seg) => {
      const cid = nodeChapter[String(seg.nodeId)];
      if (cid !== prevChapter) { seg.chapterHead = chapterTitle[cid] || ''; prevChapter = cid; }
    });
    // x-fix2 P-9:手记末尾不再配下一章提示这类说明句(业主:不要辅助说明)
    this.setData({
      journalCards: cards.concat(historyCards),
      journalMulti: multi,
    });
  },
  /* ⚠️ onJournalTouchMove / onJournalScroll(滚动沉降:越靠屏幕中央越清晰)
     随文字流一起退场 —— 原型的手记是一张静态列表,没有对焦/模糊/缩放这一层。
     它们留下的 _segGeom / _jscroll0 / _jbusy 也一并删掉,免得成为读不到的死状态。
     goToNode(手记行里的「前往此站」)同批退场:同一个动作在节点半屏里还有
     (「去这家 / 我已到达此站」),不是丢了入口。 */

  // ---------- 通关足迹卡 ----------
  loadEnding() {
    if (!this._isPlayAccountCurrent() || this.data.mode !== 2 || this.data.isPreview || this.data.isMock) return;
    const that = this;
    const epoch = this._endingEpoch = (this._endingEpoch || 0) + 1;
    const params = this._sessionParams();
    const sessionKey = this._sessionKey(params);
    const routeSessionId = String((this._routeState || {}).sessionId || '');
    const isCurrent = () => that._isPlayAccountCurrent() && epoch === that._endingEpoch && that.data.mode === 2
      && sessionKey === that._sessionKey()
      && routeSessionId === String((that._routeState || {}).sessionId || '');
    this.setData({ endingError: false });
    req('/api/play/ending', 'GET', params).then((r) => {
      if (!isCurrent()) return;
      if ((r.code == 200 || r.code == '200') && r.data) {
        const opener = typeof r.data.opener === 'string' ? r.data.opener : '';
        const fragments = Array.isArray(r.data.fragments) ? r.data.fragments : [];
        const hasVisibleContent = opener.trim() !== '' || fragments.some((fragment) => fragment
          && (String(fragment.name || '').trim() !== '' || String(fragment.text || '').trim() !== ''));
        that.setData({ ending: { show: hasVisibleContent, opener, fragments }, endingError: false });
      } else {
        that.setData({ endingError: true });
      }
    }).catch(() => {
      if (!isCurrent()) return;
      that.setData({ endingError: true });
    });
  },
  retryEnding() { this.loadEnding(); },
  /**
   * 真玩家的结局 + 「这一生的档案」(2026-09-24):本局完成后先问服务端走到了哪个结局,
   * 盖在完成页之前;点「继续」才进完成页。主题没配结局 / 拿不到 → 直接进完成页,不挡路。
   */
  _loadLifeEnding(next) {
    if (!this._isPlayAccountCurrent()) return;
    const params = { topicId: this.data.topicId, activityId: this.data.activityId || 0 };
    const routeSessionId = String((this._routeState || {}).sessionId || '');
    const sequence = this._lifeEndingReadSequence = (this._lifeEndingReadSequence || 0) + 1; this._endingBadge = null;   // routes16 结局徽章:每次读结局先清,读不到不沿用上一局
    const isCurrent = () => this._isPlayAccountCurrent() && sequence === this._lifeEndingReadSequence
      && params.topicId === this.data.topicId && params.activityId === (this.data.activityId || 0)
      && routeSessionId === String((this._routeState || {}).sessionId || '');
    const finish = () => { if (isCurrent()) { this._lifeEndingPendingScope = ''; next(); } };
    req('/api/play/journey/ending', 'GET', params, undefined, true).then((res) => {
      if (!isCurrent()) return;
      const d = res && (res.code == 200 || res.code == '200') ? res.data : null; if (this._castEnding) this._castEnding(d); this._endingBadge = (d && d.badge) || null;   // E6:服务端信任 → 「他们怎么看你」;后端 b0ec90aa 结局徽章 {id?, title}
      if (!res || !(res.code == 200 || res.code == '200')) { finish(); return; }
      // 没配结局的路线也给同一张「本局完成」卡(标题取主题名,档案取本局走过的站),不是只有故事路线才有
      const ending = d && d.title ? d : { code: '', title: this.data.topicName || '本局完成', summary: '' };
      this._lifeEndingMeta = { title: d && d.title ? String(d.title) : '', summary: ending.summary ? String(ending.summary) : '', code: d && d.code ? String(d.code) : '' }; if (this.setData) this.setData({ finishEnding: d && d.title ? { title: String(d.title) } : null }); // review-1221 P2-4:完成面板写出这局走到的结局
      const archive = lifeArchive.fromServer(d && d.archive, this.data.nodes);
      const card = (behind) => { if (xmasPlay.isXmas(this._look)) { finish(); return; } if (isCurrent()) this._showEnding({ show: !behind, real: true, idx: 0, list: [{ code: ending.code, title: ending.title, summary: ending.summary || '' }],
        archive, hasArchive: !lifeArchive.isEmpty(archive) }); };
      // 结局章(2026-09-24):服务端挑中的那一章先当故事流读,读完才出结局卡与这一生的档案。
      // 局已结束时服务端回的是归档结果,结局章在 story.chapter 里(进行中的局才在顶层):两处都认,
      // 否则通关后结局章(连同作者配的结尾音乐)永远不播,只剩摘要卡。
      const ch = d && (d.chapter || (d.story && d.story.chapter));
      if (!(this._finSeen && this._finSeen()) && ch && Array.isArray(ch.blocks) && (ch.blocks.length || ch.videoUrl || ch.audioUrl)) {
        this._playEndingChapter({ id: ch.id, chapterId: ch.id, name: ch.name, blocks: ch.blocks,
          atmospherePreset: ch.atmospherePreset, audioUrl: ch.audioUrl, videoUrl: ch.videoUrl, videoPosterUrl: ch.videoPosterUrl }, card, isCurrent);
        return;
      }
      if (this._finSeen && this._finSeen()) { card(true); finish(); } else card(); // review-1221 P1-6:这一局的结局看过了,「查看记录」直接到完成面板,不再重放结局章 / 结局卡;r17 真机:结局卡仍在面板后面备好(不显示),面板才有 ‹、安卓返回回结局,不落到「暂停」
    }).catch(finish);
  },
  /** 把一章结局章当故事流播;章末「继续」时收起它并走 after(出结局卡) */
  _playEndingChapter(chapter, after, isCurrent) {
    const current = () => typeof isCurrent !== 'function' || isCurrent();
    if (!current()) return;
    // 末站作者反馈先读完，不能在背包与反馈层下面抢播尾声。
    if (this.data.r5Verdict && this.data.r5Verdict.show) {
      const owner = this._boundPlayOwner(), sessionKey = this._sessionKey();
      const routeSessionId = String((this._routeState || {}).sessionId || '');
      this._afterR5Verdict = () => {
        if (!this._isPlayAccountCurrent() || owner !== this._playOwner || sessionKey !== this._sessionKey()
            || routeSessionId !== String((this._routeState || {}).sessionId || '')) return;
        this._playEndingChapter(chapter, after, isCurrent);
      };
      return;
    }
    this._afterR5Verdict = null;
    this._playKitNodeId = null;
    this._chapterTrailNext = null;
    this._afterEndingChapter = () => { if (current()) after(); };
    this.stopAudio();
    const built = Object.assign(this.buildChapter({ chapters: [chapter] }, this.data.nodes), { ending: true, idxLabel: '结局' });
    // 结局片的准备在分包里，刚重进时可能还没下完，等它再开演
    const show = () => this.setData({ chapter: built, chapterGameAnchor: '', themeBackpackOpen: false,
      sessionToolsOpen: false, 'sheet.show': false, advancedPlay: { show: false, node: null },
      playKit: { show: false, kit: null, readyForBase: false } }, () => { if (current()) { if (this._carolCinema) this._openCarolEnding(); else this.openChapterFull(); } });
    const film = this.data.carol && this._prepareCarolEnding(built, current);
    if (film && film.then) film.then(() => { if (current()) show(); }); else show();
  },
  continueLifeEnding() {
    const scope = this._lifeEndingShownScope;
    const owner = this._boundPlayOwner(), sessionKey = this._sessionKey();
    const routeSessionId = String((this._routeState || {}).sessionId || '');
    const current = () => this._isPlayAccountCurrent() && owner === this._playOwner
      && sessionKey === this._sessionKey() && routeSessionId === String((this._routeState || {}).sessionId || '')
      && scope === this._lifeEndingShownScope;
    const done = () => {
      if (!current()) return;
      this._lifeEndingPendingScope = '';
      this.setData({ 'previewEnding.show': false }, () => { this._syncStatusBar(); if (current()) this.openFinish(); });
    };
    if (this.data.reducedMotion) { done(); return; }
    if (this.data.previewEnding.off) return;   // 关机动画进行中,别重复点
    // 结束「关机」(原型 bootout):整屏压成一条亮线,再收掉,然后进完成页
    this.setData({ 'previewEnding.off': 'off' });
    this._fxTimers = (this._fxTimers || []).concat(
      setTimeout(() => { if (current()) this.setData({ 'previewEnding.off': 'gone' }); }, RM.READ_SWEEP_MS - 60),   // 原 480 / 820
      setTimeout(done, RM.READ_SWEEP_MS + RM.READ_RISE_MS - 60));
  },
  _finishKey() {
    return finishShown.finishShownKey(this._boundPlayOwner(), this.data.topicId, this.data.activityId, (this._routeState || {}).sessionId);
  },
  _finishViewContext() {
    return { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
      routeSessionId: String((this._routeState || {}).sessionId || ''), epoch: this._finishArtworkEpoch };
  },
  _isFinishViewCurrent(context) {
    return !!context && this._isPlayAccountCurrent() && context.owner === this._playOwner
      && context.sessionKey === this._sessionKey() && context.epoch === this._finishArtworkEpoch
      && context.routeSessionId === String((this._routeState || {}).sessionId || '');
  },
  openFinish() {
    this._endTeamTrail(); if (this._diceHoldFinish()) return;   // 站都走完了就停收队伍轨迹；结尾那一掷没做完，通关页等它
    if (this._festLine) this._festLine('finish');
    if (this._passFinish(1)) return;   // 以前走完的、从票夹「查看记录」进来的:直接是护照
    // R9-21 + R1:通关是会话终点,不管从哪条入口进来都要走统一收尾 —— 只清快照不置 _runStarted,
    // 离页时会被写回;正在跑的那局也在这一刻停表,不能再被当成「暂停中」恢复。
    // (先于下面的结局页:结局页也是通关之后,这一刻就得停表)
    this._endRunSession(); if (this._holdFinishForTrail()) return;   // 末章收尾 / 结语先在故事流里读完,点章末「继续探索」才进通关
    // 所有真实路线先看「本局完成」(有结局写结局,没有就写主题名与本局走过的站,只看一次);探店日与试玩不走这条
    const lifeEndingScope = JSON.stringify([this._boundPlayOwner(), this._sessionKey(), String((this._routeState || {}).sessionId || '')]);
    if (this._lifeEndingPendingScope === lifeEndingScope) return;
    if (!this.data.isPreview && !this.data.isMock && this.data.mode !== 2
        && (!this._lifeEndingShown || this._lifeEndingShownScope !== lifeEndingScope)) {
      this._lifeEndingShown = true; this._lifeEndingShownScope = lifeEndingScope; this._lifeEndingPendingScope = lifeEndingScope;
      this._loadLifeEnding(() => this.openFinish());
      return;
    }
    if (this._passFinish()) return;   // 走完了出护照(圣诞颂歌除外);下面的完成面板是它打不开时的退路
    this.loadEnding();
    this.loadNewLifeOS();
    const isShopDay = this.data.mode === 2;
    const recap = buildPlayRecap(this.data.nodes);
    // 探店日:探索值(total×12 写死)与模板勋章数都是经典定向的读数,对 mode2 显示会撒谎;
    // 真读数 = 已核销商户的集章列表 + 主题通关奖励(grantOnce 在最后一次核销时已发)。
    const finishStamps = isShopDay
      ? this.data.nodes.filter((n) => n.done).map((n) => ({ nodeId: n.nodeId, name: n.name })) : [];
    const puzzleSummary = summarizePuzzleScores(this.data.nodes);
    this.setData({ finishMedalList: buildFinishMedals({ ending: isShopDay ? null : this._endingBadge, allDone: !!this.data.allDone && !isShopDay, reward: this._themeReward, won: this._wonMedals, nodes: this.data.nodes, photo: ((this.data.previewEnding || {}).medal || {}).img, theme: isShopDay ? [] : themeMedals(this.data.themeBag) }) });
    // ⚠️ 别在这里加「通关奖励已发放」行:后端对 FREE_COLLECT 不下发 themeReward(B5 剥离),
    //    前端拿不到真数据,写了就是恒空的死 UI。奖励到账明细归修C后端(grantOnce 结果上凭证面)。
    const earnedXp = (this.data.nodes || []).reduce(function (sum, node) {
      return sum + (node && node.done ? (Number(node.earnedXp) || 0) : 0);
    }, 0);
    this._finishArtworkEpoch = (this._finishArtworkEpoch || 0) + 1;
    const finishView = this._finishViewContext();
    /* R11 g1(j4 F8):「本章完成」只在这一章的站真的都完成时说;一站没做就收尾(长按暂停这一局)说「已结束」 */
    const finishChapterId = this.data.chapter && this.data.chapter.id;
    const finishChapterNodes = finishChapterId == null ? []
      : (this.data.nodes || []).filter((n) => n && n.chapterId != null && String(n.chapterId) === String(finishChapterId));
    const finishChapterDone = finishChapterNodes.length > 0 && finishChapterNodes.every((n) => n.done);
    const finishResultLocal = { topicCompleted: !!this.data.topicCompleted, allDone: !!this.data.allDone, chapterDone: finishChapterDone };
    this._finishShownKey = this._finishKey();
    this.setData({
      showFinish: true, finTab: 'rec', finAll: false, finFit: {},   // z54 结算分页回到「战绩」、半屏收起
      finishResult: finishResult.resolveFinishResult(null, finishResultLocal, 'pending'),
      finishScore: earnedXp,
      finishPuzzleScore: puzzleSummary.score,
      finishPuzzleCount: puzzleSummary.count,
      finishPuzzleBest: Number(this._puzzlePersonalBest) || 0,
      finishStamps, finishDateLabel: finishResult.finishDateLabelAt(Date.now()),
      finishSnap: '', finishSnapError: false,
      finishPhotos: recap.photos,
      canReplayJournal: recap.canReplayJournal,
      // 站末分支图(契约 §3.3):只读本次会话已有的走向记录
      branchPath: this._buildBranchPath(),
      // 主视觉:本次拿到的徽章(有图用图,无图用名字首字);一枚都没有时不硬凑
    }, () => { this._syncStatusBar();
      if (!this._isFinishViewCurrent(finishView) || !this.data.showFinish) return;
      this._triggerCelebration(this.data.mode === 2 ? 'free-finish' : 'classic-finish');
      this.buildReview(); this._startRouteCard(); if (this._finFit) this._finFit(20);   // r17 真机:Skyline 内容框按实量的高
      // L01-029:连线缩略图只在看得见时画 —— 路线卡没开(点不够 / 预览)或生活圈层在上;路线卡失败时由它的 fail 补画
      if (!(this.data.routeCard || {}).on || (this.data.newLifeOS || {}).show) this.paintRouteThumb();
      this._fbRunFinish(); /* r17-L22 route_finish 按局号幂等 */ if (this.data.allDone && !isShopDay && !(this._finSeen && this._finSeen())) this._chapterShown(true, true); /* r17-L04 结局屏埋点,回看不记 */ if (this._finSeen && this._finSeen()) { /* review-1221 P1-6 回看不重放 */ } else this._xmasFinale(isShopDay); if (this._markFinSeen) this._markFinSeen(); // z54 Q111c:结局 → 完成面板两屏,不再叠纪念卡(圣诞寻树仍接管);B:轨迹回顾层(渐进描线 + 成就气泡 + 用时/距离);v13 整个主题走完时盖上通关勋章页
    });
    this.loadMilestone(); this.loadStageEnd(); // BL-186 本章结算与里程碑并列读,不挡完成页
    if (!this.data.allDone) { this.loadSessionStats(); this.loadHudCharacter(); } // 文档二 L5:章节结算的本局成绩名次与 RPG 小结
    this.loadFinishResult(finishResultLocal);
  },
  // U08-01:结果词以服务端本局战报为准;迟到响应(换局/换账号/关面板)丢弃
  _journeyReport(query, act) { return req('/api/play/player-journey/report', 'GET', query, undefined, true, act); },   /* 本局战报:完成页和掷骰护照都从这里读 */ loadFinishResult(local) {
    const query = !this.data.isPreview && !this.data.isMock
      ? finishResult.reportQuery(this.data.activityId, this.data.topicId, (this._routeState || {}).sessionId) : null;
    if (!query) return Promise.resolve(null);
    const finishView = this._finishViewContext();
    const settle = (report, state) => {
      if (!this._isFinishViewCurrent(finishView) || !this.data.showFinish) return;
      this.setData({ finishResult: finishResult.resolveFinishResult(report, local, state), finishRecap: finishResult.recapRows(report),
        finishLoop: report && (report.shareGrid || report.endingGallery || (report.rating && report.rating.grade))
          ? { grid: report.shareGrid || null, gallery: report.endingGallery || null, rating: report.rating && report.rating.grade ? report.rating : null } : null });
      // r17 L12:评级、下一条路线都只读服务端战报(单一真源);评级画在完成面板的 finish-loop 卡里(勋章页 g20 已退役,不复活)
      this.loadFinishRouteRecommendation(report);
      const timing = finishResult.reportTiming(report);
      if (timing && timing.elapsedSeconds > 0) {
        this._reportElapsed = timing.elapsedSeconds; this._reportElapsedKey = this._finishKey();
        if (this.data.reviewElapsed) this.setData({ reviewElapsed: formatElapsed(timing.elapsedSeconds) });
      }
      if (timing && timing.completedAt > 0) this.setData({ finishDateLabel: finishResult.finishDateLabelAt(timing.completedAt) });
    };
    return this._journeyReport(query, 'act').then((response) => {
      const report = finishResult.readReport(response);
      settle(report, report ? 'ok' : 'failed');
      return report;
    }, () => { settle(null, 'failed'); return null; });
  },
  closeFinish() {
    this._hideFinish(() => {
      if (this.data.allDone && !this._canContinueMerchantGames() && !this.data.isPreview && !this.data.isMock && !this._reviewAfterFinish()) this.goBackDetail();   // f-play V3-07:先回故事流只读回看
    });
  },
  _hideFinish(callback) {
    this._finishArtworkEpoch = (this._finishArtworkEpoch || 0) + 1;
    this._milestoneReadSequence = (this._milestoneReadSequence || 0) + 1;
    if (this._reviewTimer) { clearTimeout(this._reviewTimer); this._reviewTimer = null; }
    // L01-028:回看叠加写在故事地图同一份 fmPolyline / fmNodes 上;收起结算时还原,下一次结算按当时的路线重新取底
    if (this._reviewBase) {
      this.setData({ fmPolyline: this._reviewBase, fmNodes: (this.data.fmNodes || []).map((n) => (n && n.reviewLabel ? Object.assign({}, n, { reviewLabel: '' }) : n)) });
      this._reviewBase = null;
    }
    this._finishRecommendationEpoch = (this._finishRecommendationEpoch || 0) + 1;
    this._endingEpoch = (this._endingEpoch || 0) + 1;
    const finishView = this._finishViewContext();
    this.setData({ showFinish: false, 'ending.show': false, 'medalScreen.show': false }, () => { this._syncStatusBar();
      if (this._isFinishViewCurrent(finishView) && !this.data.showFinish && callback) callback();
    });
  },
  openFinishJournal() {
    this._hideFinish(() => this.openJournal());
  },

  loadNewLifeOS() {
    if (!this._isPlayAccountCurrent() || this.data.mode !== 2 || this.data.isPreview || this.data.isMock || !this.data.topicId) return;
    const that = this;
    const topicId = String(this.data.topicId);
    const sessionKey = this._sessionKey();
    const loadEpoch = this._playLoadEpoch;
    const sequence = this._osReadSequence = (this._osReadSequence || 0) + 1;
    this.setData({ 'newLifeOS.loading': true });
    req('/api/play/os/' + topicId, 'GET', {}, undefined, true).then((r) => {
      if (!that._isPlayAccountCurrent() || sequence !== that._osReadSequence
          || topicId !== String(that.data.topicId) || sessionKey !== that._sessionKey()
          || loadEpoch !== that._playLoadEpoch || that.data.mode !== 2) return;
      if (!(r.code == 200 || r.code == '200') || !r.data) {
        that.setData({ 'newLifeOS.loading': false, 'newLifeOS.show': false });
        return;
      }
      const d = r.data;
      const anchors = Array.isArray(d.mapAnchors) ? d.mapAnchors : [];
      const cards = Array.isArray(d.resultCards) ? d.resultCards : [];
      const tags = Array.isArray(d.tags) ? d.tags : [];
      that.setData({ newLifeOS: {
        loading: false,
        show: anchors.length > 0 || cards.length > 0 || tags.length > 0,
        tags,
        resultCards: cards,
        mapAnchors: anchors,
        mapNodes: anchors.map((a) => ({ nodeId: a.nodeId, name: a.name, lat: Number(a.latitude), lng: Number(a.longitude), done: true })),
        actions7Days: Array.isArray(d.actions7Days) ? d.actions7Days : [],
        actions30Days: Array.isArray(d.actions30Days) ? d.actions30Days : []
      } });
      // L01-029:生活圈层晚于完成页回来时盖住路线卡,地图盒的连线缩略图到这时才需要画
      if (that.data.newLifeOS.show && (that.data.routeCard || {}).on && !that.data.finishSnap) that.paintRouteThumb();
    });
  },
  revokeOsTag(e) {
    if (!this._isPlayAccountCurrent()) return;
    const tagId = e.currentTarget.dataset.id;
    if (!tagId) return;
    const topicId = String(this.data.topicId || '');
    const sessionKey = this._sessionKey();
    const loadEpoch = this._playLoadEpoch;
    const requests = this._osTagWrites = this._osTagWrites || Object.create(null);
    const requestKey = JSON.stringify([this._boundPlayOwner(), topicId, sessionKey, String(tagId)]);
    if (requests[requestKey]) return;
    const intent = requests[requestKey] = {};
    const unlock = () => { if (requests[requestKey] === intent) delete requests[requestKey]; };
    const isCurrent = () => this._isPlayAccountCurrent()
      && topicId === String(this.data.topicId || '') && loadEpoch === this._playLoadEpoch
      && sessionKey === this._sessionKey();
    req('/api/play/tag/' + tagId + '/revoke', 'POST', {}).then((r) => {
      unlock();
      if (!isCurrent()) return;
      if (r.code == 200 || r.code == '200') {
        this.setData({ 'newLifeOS.tags': this.data.newLifeOS.tags.filter((tag) => String(tag.id) !== String(tagId)) });
      } else cyToast(r.msg || '撤回没有成功');
    }).catch(() => {
      unlock();
      if (isCurrent()) cyToast('撤回没有成功');
    });
  },

  // ---------- B 通关轨迹回顾层(2D;3D 旋转版已拍板不做)----------
  // 顺序真源:与 _drawRoute 同一套 —— mode2 按我的真实完成顺序(doneAt),mode1 按 sortId。
  // 只连**已完成**节点:回顾的是"我真的走过的路",没走到的点不该出现在轨迹里
  // (页面平时那条 fmPolyline 是全量节点的路线预览,两者语义不同,故另建一条,不复用)。
  _reviewOrderedNodes() {
    const branch = this._routeState.routeMode === 'BRANCH_GRAPH';
    const free = this.data.mode === 2;
    return orderRouteNodes((this.data.nodes || []).filter((n) => n.done && n.lat && n.lng), branch, free, this._routeState);
  },

  // 成就气泡:每一条都必须由**真实存在的字段**推出来,字段没有就不生成这条气泡
  // (任务书硬要求:别摆假数据)。
  // ⚠️ 一个 marker 只能挂一条 callout,所以必须定优先级 + 让位:
  //    徽章/券是"这个点真发生过的事",优先级高于"最快一段"这种统计结论;
  //    最快一段被占了就顺延到下一段最快的**未占用**节点,而不是被静默盖掉
  //    (2026-08-01 实测踩到:最快的那段正好落在有徽章的点上,气泡被覆盖,整条信息消失)。
  _reviewAchievements(ordered) {
    const tag = {};
    if (!ordered.length) return tag;
    // ① 节点自身事实:徽章 > 券
    ordered.forEach((n) => {
      if (n.medalName) tag[n.nodeId] = '徽章 · ' + n.medalName;
      else if (n.couponId) tag[n.nodeId] = '到店券 · 已领';
    });
    // ② 最快一段:两端 doneAt 都是真值才算(否则 doneAt=0 会造出"0 秒最快段");
    //    按间隔升序找第一个还没被占用的节点
    const segs = [];
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1], cur = ordered[i];
      if (!prev.doneAt || !cur.doneAt) continue;
      const gap = cur.doneAt - prev.doneAt;
      if (gap > 0) segs.push({ gap, node: cur });
    }
    segs.sort((a, b) => a.gap - b.gap);
    const seg = segs.find((x) => !tag[x.node.nodeId]);
    if (seg) {
      const mm = Math.floor(seg.gap / 60000), ss = Math.round((seg.gap % 60000) / 1000);
      tag[seg.node.nodeId] = '最快一段 · ' + (mm ? mm + '分' : '') + ss + '秒';
    }
    // ③ 首达:最后补,同样只在该点还空着时给 —— 徽章/最快段都比"第一个到"更具体
    if (!tag[ordered[0].nodeId]) tag[ordered[0].nodeId] = '首达 · ' + (stationLabel(ordered[0].name) || '第一站');
    return tag;
  },

  // 总距离:相邻已完成点的球面距离累加。少于 2 个点算不出来 ⇒ 返回 ''(那一格整格不渲染)
  _reviewDistanceKm(ordered) {
    if (ordered.length < 2) return '';
    let km = 0;   // L01-115:同 utils/geo.js 的 haversine(米),不再手写一份
    for (let i = 1; i < ordered.length; i++) km += geo.haversine(ordered[i - 1].lat, ordered[i - 1].lng, ordered[i].lat, ordered[i].lng) / 1000;
    return km >= 10 ? km.toFixed(0) : km.toFixed(1);
  },

  // 渐进描线:把"我真正走过的那条"一段一段叠到 fmPolyline 上,做出轨迹逐渐展开的感觉。
  // ⚠️ 不动 fmPolyline[0](全量路线)—— play-ui-contract 的既有契约要求完成卡展示**完整路径**,
  //   回顾是在它之上加一层高亮,不是把它换掉。关掉动效偏好时一次画完,不做假动画。
  _startReviewDraw(ordered) {
    if (this._reviewTimer) { clearTimeout(this._reviewTimer); this._reviewTimer = null; }
    const base = (this._reviewBase || []).map((seg) => Object.assign({}, seg, {
      color: '#FFFFFF3A', width: 4, borderWidth: 0, arrowLine: false, dottedLine: true,
    }));
    const pts = ordered.map((n) => ({ latitude: n.lat, longitude: n.lng }));
    if (pts.length < 2) { this.setData({ fmPolyline: base.length ? base : this._reviewBase }); return; }
    const layers = (upto) => base.concat([
      // 原生 map 的 polyline 没有 shadow/glow,发光只能用"加粗半透明垫一层"叠出来
      { points: pts.slice(0, upto), color: '#FFFFFF33', width: 14, borderWidth: 0 },
      { points: pts.slice(0, upto), color: '#FFFFFFEE', width: 5, borderColor: '#00000055', borderWidth: 1, arrowLine: this.data.mode !== 2 },
    ]);
    if (this.data.reducedMotion) { this.setData({ fmPolyline: layers(pts.length) }); return; }
    let i = 2;
    const step = () => {
      this.setData({ fmPolyline: layers(i) });
      i += 1;
      if (i <= pts.length) this._reviewTimer = setTimeout(step, 2 * RM.READ_STAGGER_MS);   // 原 260/站;原生地图 polyline 每拍整层重绘,不压到 40
      else this._reviewTimer = null;
    };
    step();
  },

  /** 站末分支图(契约 §3.3):只读本次会话已有的选择历史,画「你走过的路」。
   *  数据 = _routeState.decisionLog(后端路线引擎按走向写的那份)+ 页面已有的节点名。
   *  ⚠️ 不自己造后端字段:没有记录(不是分支模式 / 没走过)就返回空数组,整块不渲染 ——
   *     不用「当前节点」硬凑一条假路线,那是拿猜的东西冒充走过的事实。
   *  ⚠️ 别人的比例契约里已后置,这里不做。 */
  _buildBranchPath() {
    const state = normalizeRouteState(this._routeState);
    if (state.routeMode !== 'BRANCH_GRAPH') return [];
    const nameOf = (id) => {
      const node = (this.data.nodes || []).find((n) => n && String(n.nodeId) === String(id));
      return node ? (node.name || '') : '';
    };
    const rows = [];
    state.decisionLog.forEach((entry) => {
      if (!entry || entry.fromNodeId == null || entry.toNodeId == null) return;
      rows.push({
        key: String(entry.edgeId || (rows.length + ':' + entry.toNodeId)),
        from: nameOf(entry.fromNodeId),
        to: nameOf(entry.toNodeId),
        at: entry.at ? formatDayDots(entry.at) : '',
      });
    });
    return rows;
  },

  buildReview() {
    const ordered = this._reviewOrderedNodes();
    const all = this._reviewAchievements(ordered);
    // 完成卡小地图上只留一条成就气泡(2026-10-27 用户:站点挨得近,三条气泡互相盖、被裁掉)。
    // 优先级与 _reviewAchievements 一致:徽章 > 券 > 最快一段 > 首达。
    const rank = (t) => ['徽章', '到店券', '最快一段', '首达'].findIndex((p) => t.indexOf(p) === 0);
    const topId = Object.keys(all).sort((a, b) => rank(all[a]) - rank(all[b]))[0];
    const tags = topId != null ? { [topId]: all[topId] } : {};
    // 成就气泡挂到既有 fmNodes 上(节点 pin 全部保留),没有成就的节点 reviewLabel 为空 = 原样显示序号
    const fmNodes = (this.data.fmNodes || []).map((n) => Object.assign({}, n, { reviewLabel: tags[n.nodeId] || '' }));
    const sec = this._runElapsedSeconds();
    if (!this._reviewBase) this._reviewBase = (this.data.fmPolyline || []).slice();
    this.setData({
      fmNodes,
      reviewElapsed: sec > 0 ? formatElapsed(sec) : '',
      reviewDistance: this._reviewDistanceKm(ordered),
      finishAchievements: achievementRows(all, ordered),
    });
    this._startReviewDraw(ordered);
  },

  // 主视觉徽章:优先本次真正拿到的那一枚(有图优先),一枚都没有时返回 null ⇒ 回落到路线缩略图,
  // 不造一个假徽章占位。
  // ---------- C 结束分享:里程碑轴 ----------
  // 档位数字必须是真的:累计完成主题数取 /api/play/my-completed(成长中心同一条只读接口),
  // 按 topicId 去重 —— 与 utils/growth-overview.js 的 completedTopicCount 同口径。
  // ⚠️ 拿不到就整条轴不渲染(milestone=null),不拿本章数据冒充累计、也不填 0 凑一个「第 1 档」。
  //   这条与成长中心「失败不把数据伪装为零」的既有约定一致。
  loadFinishRouteRecommendation(report) {
    if (!this._isPlayAccountCurrent() || !this.data.showFinish) return Promise.resolve(null);
    const requestEpoch = (this._finishRecommendationEpoch || 0) + 1;
    this._finishRecommendationEpoch = requestEpoch;
    const sessionKey = this._sessionKey();
    const activityId = this.data.activityId, topicId = this.data.topicId, mode = this.data.mode;
    const loadEpoch = this._playLoadEpoch;
    const runSessionId = (this._routeState || {}).sessionId;
    const isCurrent = () => this._isPlayAccountCurrent() && this.data.showFinish
      && requestEpoch === this._finishRecommendationEpoch && loadEpoch === this._playLoadEpoch
      && sessionKey === this._sessionKey()
      && activityId === this.data.activityId && topicId === this.data.topicId && mode === this.data.mode;
    this.setData({ finishRouteRecommendation: null, finishPassOffer: null });
    if (!finishRouteRecommendation.isEnabled(app.globalData && app.globalData.features)
        || this.data.isPreview || this.data.isMock) return Promise.resolve(null);
    const source = finishRouteRecommendation.impressionSource({ activityId, topicId, runId: runSessionId });
    const shown = (card) => {
      if (!card || !isCurrent()) return;
      analytics.track('finish_route_recommendation_shown', {
        bizType: card.kind, bizId: card.id,
        properties: finishRouteRecommendation.trackProperties(card, mode)
      });
    };
    // 通行证在售且本人没有时另给一行;读不到就不出
    req('/api/platform-pass', 'GET', {}, undefined, true).then((response) => {
      if (!isCurrent()) return;
      const offer = finishRouteRecommendation.passOffer(response && response.code == 200 ? response.data : null);
      const card = offer && Object.assign(offer, { source });
      this.setData({ finishPassOffer: card }, () => shown(card));
    }, () => {});
    const card = finishRouteRecommendation.fromServer(report && report.nextRoute, Date.now(), finishRouteRecommendation.isIos(wx));
    if (card) card.source = source;
    this.setData({ finishRouteRecommendation: card }, () => shown(card));
    return Promise.resolve(card);
  },

  goFinishRouteRecommendation(e) {
    const card = e.currentTarget.dataset.k === 'pass' ? this.data.finishPassOffer : this.data.finishRouteRecommendation;
    finishRouteRecommendation.openCandidate(card, {
      mode: this.data.mode,
      track: analytics.track,
      navigate: (url) => wx.navigateTo({ url })
    });
  },

  loadMilestone() {
    if (!this._isPlayAccountCurrent() || !this.data.showFinish) return;
    const sequence = this._milestoneReadSequence = (this._milestoneReadSequence || 0) + 1;
    const sessionKey = this._sessionKey();
    const loadEpoch = this._playLoadEpoch;
    // L01-122:完成列表只为数去重后的主题数;同一账号在本页取过一次就复用,再加上这一局
    const owner = this._boundPlayOwner();
    const cached = this._completedTopicCache;
    if (cached && cached.owner === owner) {
      const ids = Object.assign({}, cached.ids);
      if (this.data.topicCompleted && this.data.topicId) ids[String(this.data.topicId)] = true;
      this.setData({ milestone: buildMilestone(Object.keys(ids).length) });
      return;
    }
    this.setData({ milestone: null });
    app.sendRequest({
      url: '/api/play/my-completed', method: 'POST', hideLoading: true, silentError: true,
      success: (res) => {
        if (!this._isPlayAccountCurrent() || !this.data.showFinish
            || sequence !== this._milestoneReadSequence || loadEpoch !== this._playLoadEpoch
            || sessionKey !== this._sessionKey()) return;
        const ok = res && (res.code === 200 || res.code === '200');
        if (!ok || !Array.isArray(res.data)) return;      // 保持 null,轴不出现
        const ids = {};
        res.data.forEach((it) => {
          const id = it && it.topicId;
          if (id != null && id !== '') ids[String(id)] = true;
        });
        this._completedTopicCache = { owner, ids: Object.assign({}, ids) };
        // 完成事实列表按路线局状态算,线性局要所有站(含选做)都走完才落「完成」;这一局刚由服务端判过通关,算上它
        if (this.data.topicCompleted && this.data.topicId) ids[String(this.data.topicId)] = true;
        this.setData({ milestone: buildMilestone(Object.keys(ids).length) });
      },
    });
  },

  /**
   * BL-186 章节阶段结算:本章(未通关)的结算半屏补上作者写的「这一章改变了什么 / 接下来打开什么」。
   * 取数与降级照 _loadLifeEnding 的 /journey/ending:只给故事流真玩家;没配阶段 / 拿不到 → 整块不渲染,不挡路。
   */
  loadStageEnd() {
    const sequence = this._stageEndReadSequence = (this._stageEndReadSequence || 0) + 1;
    if (this.data.stageEnd) this.setData({ stageEnd: null });
    const chapter = this.data.chapter || {};
    const chapterId = Number(chapter.chapterId || chapter.id);
    if (!this._isPlayAccountCurrent() || this.data.allDone || this.data.isPreview || this.data.isMock
        || this.data.mode === 2 || chapter.ending || !Array.isArray(chapter.blocks)
        || !Number.isSafeInteger(chapterId) || chapterId <= 0) return;
    const params = { topicId: this.data.topicId, activityId: this.data.activityId || 0, chapterId };
    const routeSessionId = String((this._routeState || {}).sessionId || '');
    const isCurrent = () => this._isPlayAccountCurrent() && sequence === this._stageEndReadSequence
      && this.data.showFinish && params.topicId === this.data.topicId
      && routeSessionId === String((this._routeState || {}).sessionId || '');
    req('/api/play/journey/stage-end', 'GET', params, undefined, true).then((res) => {
      if (!isCurrent()) return;
      const d = res && (res.code == 200 || res.code == '200') ? res.data : null;
      const changed = d && Array.isArray(d.changed)
        ? Array.from(new Set(d.changed.filter((text) => typeof text === 'string' && text.trim() !== ''))) : [];   // 真机 Q107c:按句子本身作 wx:key,去重
      const open = d && typeof d.open === 'string' ? d.open.trim() : '';
      if (!changed.length && !open) return;
      this.setData({ stageEnd: { changed, open } });
    });
  },

  // ---------- P1 足迹卡:盒内路线缩略图 + 保存用全卡(AD 风格) ----------
  // 共享的路线绘制:把节点(lat/lng)归一化画进 (bx,by,bw,bh) 框(线 + done 实心/未完成描边)
  _drawRoute(g, nodes, bx, by, bw, bh, artwork) {
    // P1 自由定向分享卡:按"我的完成顺序"连线+标序号(每个人路径不同=个性化传播点);mode1 保持 sortId 序
    const mode = artwork ? artwork.mode : this.data.mode;
    const routeState = artwork ? artwork.routeState : this._routeState;
    const free = mode === 2;
    const ordered = orderRouteNodes((nodes || []).filter((n) => n.lat && n.lng), routeState.routeMode === 'BRANCH_GRAPH', free, routeState);
    const pts = ordered.map((n) => ({ x: n.lng, y: -n.lat, done: n.done })); // 纬度取负,越大越靠上
    if (!pts.length) return;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    pts.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
    const pad = 40;
    const s = Math.min((bw - pad * 2) / Math.max(1e-9, maxX - minX), (bh - pad * 2) / Math.max(1e-9, maxY - minY));
    const ox = bx + pad + (bw - pad * 2 - (maxX - minX) * s) / 2, oy = by + pad + (bh - pad * 2 - (maxY - minY) * s) / 2;
    const P = (p) => ({ x: ox + (p.x - minX) * s, y: oy + (p.y - minY) * s });
    const linePts = free ? pts.filter((p) => p.done) : pts; // 自由定向只连走过的路
    g.strokeStyle = PLAY_STORY_CARD.accent; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath();
    linePts.forEach((p, i) => { const q = P(p); i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y); });
    g.stroke();
    let seq = 0;
    pts.forEach((p) => {
      const q = P(p); g.beginPath(); g.arc(q.x, q.y, free && p.done ? 13 : 9, 0, 7);
      if (p.done) {
        g.fillStyle = PLAY_STORY_CARD.accent; g.fill();
        if (free) {
          seq += 1;
          g.fillStyle = PLAY_STORY_CARD.ring; g.font = '600 13px Menlo, monospace';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(seq), q.x, q.y);
        }
      }
      else { g.fillStyle = PLAY_STORY_CARD.surface; g.fill(); g.strokeStyle = PLAY_STORY_CARD.line; g.lineWidth = 2; g.stroke(); }
    });
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; // 还原,别影响后续 fillText
  },
  _rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  },
  _captureFinishArtwork(channel) {
    const sequenceKey = channel + 'ArtworkSequence';
    const sequence = this[sequenceKey] = (this[sequenceKey] || 0) + 1;
    return { owner: this._boundPlayOwner(), sessionKey: this._sessionKey(),
      routeSessionId: String((this._routeState || {}).sessionId || ''), epoch: this._finishArtworkEpoch,
      sequenceKey, sequence, mode: this.data.mode, chapter: Object.assign({}, this.data.chapter),
      nodes: (this.data.nodes || []).map(node => Object.assign({}, node)),
      routeState: JSON.parse(JSON.stringify(this._routeState || {})), doneCount: this.data.doneCount,
      finishScore: this.data.finishScore, poster: posterFacts(this.data),
      lead: Object.assign({}, this.data.lead), milestone: this.data.milestone ? JSON.parse(JSON.stringify(this.data.milestone)) : null };
  },
  _isFinishArtworkCurrent(artwork) {
    return !!artwork && this._isPlayAccountCurrent() && this.data.showFinish
      && artwork.owner === this._playOwner && artwork.epoch === this._finishArtworkEpoch
      && artwork.sequence === this[artwork.sequenceKey] && artwork.sessionKey === this._sessionKey()
      && artwork.routeSessionId === String((this._routeState || {}).sessionId || '');
  },
  _queueFinishCanvas(current, draw, onError) {
    this._finishCanvasQueue = this._finishCanvasQueue || [];
    this._finishCanvasQueue.push({ current, draw, onError });
    this._drainFinishCanvas();
  },
  _drainFinishCanvas() {
    if (this._finishCanvasBusy) return;
    const queue = this._finishCanvasQueue || [];
    let task;
    while (queue.length) { const next = queue.shift(); if (next.current()) { task = next; break; } }
    // L01-132:离屏画布只在有活要画时挂载,画完卸掉,高分屏下不再整页常驻一块位图
    if (!task) { if (this.data.snapActive && !this._playDisposed) this.setData({ snapActive: false }); return; }
    this._finishCanvasBusy = true;
    let released = false;
    const release = () => {
      if (released) return;
      released = true; this._finishCanvasBusy = false; this._drainFinishCanvas();
    };
    const run = () => { try { task.draw(release); } catch (e) { release(); if (task.current() && task.onError) task.onError(); } };
    if (this.data.snapActive) run(); else this.setData({ snapActive: true }, run);   // 先挂上 #snapcv 再查节点
  },
  // 盒内路线缩略图 → finishSnap(仅路线,数字由 HTML finish-stat 负责,不重复)
  paintRouteThumb() {
    const artwork = this._captureFinishArtwork('_thumb');
    const current = () => this._isFinishArtworkCurrent(artwork);
    if (!current()) return;
    this._queueFinishCanvas(current, release => {
      wx.createSelectorQuery().select('#snapcv').fields({ node: true }).exec((res) => {
        if (!current()) { release(); return; }
        if (!res || !res[0] || !res[0].node) { release(); this.setData({ finishSnapError: true }); return; }
        const cv = res[0].node;
        const W = 690, H = 320, dpr = 2;
        cv.width = W * dpr; cv.height = H * dpr;
        const g = cv.getContext('2d'); g.scale(dpr, dpr);
        g.fillStyle = PLAY_STORY_CARD.surface; this._rr(g, 0, 0, W, H, 24); g.fill();
        this._drawRoute(g, artwork.nodes, 0, 0, W, H, artwork);
        wx.canvasToTempFilePath({
          canvas: cv, destWidth: W * dpr, destHeight: H * dpr,
          success: r => { cv.width = cv.height = 0; release(); if (current()) this.setData({ finishSnap: r.tempFilePath, finishSnapError: false }); },
          fail: () => { cv.width = cv.height = 0; release(); if (current()) this.setData({ finishSnapError: true }); }
        });
      });
    }, () => { if (current()) this.setData({ finishSnapError: true }); });
  },
  retryRouteThumb() {
    if ((this.data.routeCard || {}).on) { this.paintRouteThumb(); this._startRouteCard(); return; }
    this.setData({ finishSnapError: false }, () => this.paintRouteThumb());
  },
  /* 第九轮 m2 第 3 项:路线分享卡。真实走过的轨迹优先(首尾各剪 150 米),没有就用完成站的连线;
     单人、队伍、自由探索都一样。路线先在卡上画一遍,再出数字和主题码。不要求分享,也不奖励分享。 */
  _routeCardModel(city) {
    const ordered = this._reviewOrderedNodes();
    const medals = this.data.finishMedalList || [];
    const medalName = (medals[0] && medals[0].name) || (this._themeReward && this._themeReward.finishMedalName) || '';
    const rawMedalImg = medals[0] ? medals[0].img || '' : (this._themeReward && (this._themeReward.finishMedalImg || this._themeReward.medalImg)) || '';   // 名字是哪一枚(结局徽章优先),图就只取那一枚的,不借主题勋章的图
    const medalImg = rawMedalImg ? (app.getImgUrl ? app.getImgUrl(rawMedalImg) : secureOwnMedia(rawMedalImg)) : '';
    const life = this._lifeEndingMeta || {};
    const castRows = (this.data.cast && this.data.cast.ending && this.data.cast.ending.rows) || [];
    const quote = life.summary || (this.data.ending && this.data.ending.opener) || (castRows[0] && castRows[0].line) || '';
    return routeCard.cardModel({
      track: this._trail ? this._trail.points() : [],
      stops: ordered.map((n) => ({ lat: n.lat, lng: n.lng })),
      fallbackKm: this.data.reviewDistance,
      name: this.data.topicName || (this.data.info && this.data.info.name) || '',
      time: this.data.reviewElapsed, doneCount: this.data.doneCount, city: city || '',
      medalName, medalImg, endingTitle: life.title || '', quote, date: this.data.finishDateLabel || '',
    });
  },
  _routeCardExtras(model) {
    const topicId = String(this.data.topicId || '');
    const mid = model.route[Math.floor(model.route.length / 2)];
    const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
    const code = /^\d{1,18}$/.test(topicId) ? wait(new Promise((resolve) => {
      app.sendRequest({ url: '/api/topic/share-code', method: 'POST', hideLoading: true, autoErrorToast: false, data: { id: topicId },
        success: (res) => resolve(res && String(res.code) === '200' && res.data && res.data.qrcodeUrl ? (app.getImgUrl ? app.getImgUrl(res.data.qrcodeUrl) : res.data.qrcodeUrl) : null),
        fail: () => resolve(null) });
    }), 5000) : Promise.resolve(null);
    const city = mid ? wait(new Promise((resolve) => {
      app.sendRequest({ url: '/api/map/reverse-geocode', method: 'POST', hideLoading: true, autoErrorToast: false,
        data: { latitude: Number(mid.lat.toFixed(3)), longitude: Number(mid.lng.toFixed(3)) },
        success: (res) => resolve((res && String(res.code) === '200' && res.data && res.data.city) || ''),
        fail: () => resolve('') });
    }), 4000) : Promise.resolve('');
    return Promise.all([code, city]);
  },
  _startRouteCard() {
    if (this.data.isPreview || this.data.isMock) return;
    const artwork = this._captureFinishArtwork('_route');
    const current = () => this._isFinishArtworkCurrent(artwork);
    const fail = () => {
      if (!current()) return;
      this.setData({ routeCard: { on: true, ready: false, error: true } }, () => this._finFit && this._finFit(1));
      if (!this.data.finishSnap) this.paintRouteThumb();   // L01-029 失败兜底的连线图到这时才画
    };
    this._routeCardFile = '';
    rcKit().then(() => { if (!current()) return; const model = this._routeCardModel('');
    const points = routeCardMap.includePoints(model.route);
    if (points.length < 2) { this.setData({ routeCard: { on: false, ready: false } }); return; }
    const st = routeCardMap.styleFor(this._look);
    // 真实底图优先；SDK 快照失败时由已有 finishSnap 连线图接住，不冒充地图快照成功。
    this._routeMapWait = null;
    this.setData({ routeCard: { on: true, ready: false }, finishSnapError: false,
      routeMap: { points, lines: routeCardMap.polyline(model.route), subkey: st.subkey, layerStyle: st.layerStyle, tone: st.tone, palette: st.palette } }, () => {
      let waitTimer = 0;
      const updated = new Promise((resolve) => { this._routeMapWait = resolve; waitTimer = setTimeout(resolve, 6000); })
        .then(() => clearTimeout(waitTimer));   // L01-119 地图先回来就清掉 6 秒兜底
      updated.then(() => new Promise((r) => setTimeout(r, 600))).then(() => {
        if (!current()) return null;
        const map = this.selectComponent('#routemap');
        return routeCardMap.takeSnapshot(map && map.getMapContext && map.getMapContext());
      }).then((snapPath) => {
        if (!current()) return;
        if (!snapPath) { fail(); return; }
        wx.createSelectorQuery().select('#routecv').fields({ node: true }).exec((res) => {
          if (!current()) return;
          if (!res || !res[0] || !res[0].node) { fail(); return; }
          const cv = res[0].node, dpr = 2; this._routeCv = cv;
          cv.width = routeCard.W * dpr; cv.height = routeCard.H * dpr;
          const g = cv.getContext('2d'); g.scale(dpr, dpr);
          const base = cv.createImage();
          base.onerror = fail;
          base.onload = () => {
            if (!current()) return;
            const extras = this._routeCardExtras(model);
            extras.then(([codeUrl, city]) => {
              if (!current()) return;
              // L01-119:路线与里程沿用开头那一份(重算会再读一遍整条轨迹,首尾模糊点也会变),只补上城市
              const full = Object.assign({}, model, { city: routeCard.cardModel({ city }).city });
              const loadCvImg = (url) => {
                if (!url) return Promise.resolve(null);
                const toLocal = (typeof wx !== 'undefined' && typeof wx.getImageInfo === 'function' && /^https?:\/\//i.test(url))
                  ? new Promise((r) => { wx.getImageInfo({ src: url, success: (info) => r((info && info.path) || url), fail: () => r(url) }); })
                  : Promise.resolve(url);
                return toLocal.then((src) => new Promise((resolve) => {
                  const im = cv.createImage();
                  const timer = setTimeout(() => resolve(null), 5000);
                  im.onload = () => { clearTimeout(timer); resolve(im); };
                  im.onerror = () => { clearTimeout(timer); resolve(null); };
                  im.src = src;
                }));
              };
              const draw = (img, medalImg) => { if (!current()) return; routeCard.drawCard(g, full, 1, img, base, medalImg); [img, base, medalImg].forEach((i) => { if (i) { i.onload = i.onerror = null; i.src = ''; } }); this.setData({ 'routeCard.ready': true }, () => this._finFit && this._finFit(1)); };   // BUG-17:画上卡就把解出的图放掉
              if (!codeUrl && !full.medalImg) { draw(null, null); return; }
              Promise.all([loadCvImg(codeUrl), loadCvImg(full.medalImg)]).then(([cImg, mImg]) => draw(cImg, mImg));
            });
          };
          base.src = snapPath;
        });
      }).catch(fail);
    }); }, fail);
  },
  onRouteMapUpdated() { const w = this._routeMapWait; this._routeMapWait = null; if (w) w(); },
  _routeCardPath(cb) {
    const rc = this.data.routeCard || {};
    if (rc.on && rc.error && !rc.ready) { cb(this.data.finishSnap || ''); return; }
    if (!rc.on || !rc.ready) { cb(''); return; }
    wx.createSelectorQuery().select('#routecv').fields({ node: true }).exec((res) => {
      const cv = res && res[0] && res[0].node;
      if (!cv) { cb(''); return; }
      wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: (r) => cb(r.tempFilePath), fail: () => cb('') });
    });
  },
  shareRouteCard() {
    const artwork = this._captureFinishArtwork('_routeShare');
    const current = () => this._isFinishArtworkCurrent(artwork);
    this._routeCardPath((path) => {
      if (!current()) return;
      if (!path) { this.diegetic('路线卡还没画好，再试一次'); return; }
      if (typeof wx.showShareImageMenu === 'function') wx.showShareImageMenu({ path, fail: () => {} });
      else wx.previewImage({ urls: [path], current: path });
    });
  },
  // 保存/分享用全卡(眉标+衬线题+路线+三列大数字+带领行+品牌脚);回调拿临时路径,不占 finishSnap
  // 第九轮 m2 第 3 项:有路线分享卡时保存的就是那张卡(同一张,不出第二种通关卡)
  paintFinishCard(cb) {
    const rc = this.data.routeCard || {};
    if (rc.on && (rc.ready || rc.error && this.data.finishSnap)) { this._routeCardPath((path) => { if (path) cb(path); else this._paintLegacyFinishCard(cb); }); return; }
    this._paintLegacyFinishCard(cb);
  },
  _paintLegacyFinishCard(cb) {
    const that = this, artwork = this._captureFinishArtwork('_card');
    const current = () => this._isFinishArtworkCurrent(artwork);
    if (!current()) return;
    this._queueFinishCanvas(current, release => {
    let delivered = false;
    const deliver = path => { if (delivered) return; delivered = true; release(); if (current() && cb) cb(path); };
    wx.createSelectorQuery().select('#snapcv').fields({ node: true }).exec((res) => {
      if (!current()) { release(); return; }
      if (!res || !res[0] || !res[0].node) { deliver(''); return; }
      const cv = res[0].node;
      const W = 750, H = 1000, dpr = 2;
      cv.width = W * dpr; cv.height = H * dpr;
      const g = cv.getContext('2d'); g.scale(dpr, dpr);
      g.fillStyle = PLAY_STORY_CARD.page; g.fillRect(0, 0, W, H);
      g.fillStyle = PLAY_STORY_CARD.muted; g.font = '600 22px Menlo, monospace'; g.textAlign = 'left';
      g.fillText(artwork.mode === 2 ? 'C H E N G Y I N · 我 的 探 索 顺 序' : 'C H E N G Y I N · 主 题 通 关', 56, 88);
      g.fillStyle = PLAY_STORY_CARD.text; g.font = '500 52px Georgia, serif';
      g.fillText(String(artwork.poster.title).slice(0, 12), 56, 160);
      const bx = 56, by = 210, bw = W - 112, bh = 380;
      g.fillStyle = PLAY_STORY_CARD.surface; that._rr(g, bx, by, bw, bh, 24); g.fill();
      that._drawRoute(g, artwork.nodes || [], bx, by, bw, bh, artwork);
      const stats = [
        // 与通关卡同一处修正:标签是"点亮坐标"就得给已点亮数,不是总数。
        // 这份是**分享卡**,错数字会被烤进图片传播出去,比页面上错得更久。
        [String(artwork.doneCount || 0), '点亮站点'],
        [String(artwork.finishScore || 0), '探索值'],
        [String(artwork.poster.medals), '获得徽章']
      ];
      stats.forEach((st, i) => {
        const cx = 56 + i * ((W - 112) / 3) + ((W - 112) / 6);
        g.textAlign = 'center';
        g.fillStyle = PLAY_STORY_CARD.text; g.font = '300 84px Menlo, monospace';
        g.fillText(st[0], cx, by + bh + 130);
        g.fillStyle = PLAY_STORY_CARD.muted; g.font = '500 22px -apple-system, sans-serif';
        g.fillText(st[1], cx, by + bh + 170);
      });
      g.textAlign = 'center'; g.fillStyle = PLAY_STORY_CARD.muted; g.font = '400 24px -apple-system, sans-serif';
      if (artwork.lead && artwork.lead.exists) {
        g.fillText('全队 ' + artwork.lead.total + ' 人同行', W / 2, by + bh + 230);
      }
      const footerY = H - 24;
      // 里程碑轴:海报要和屏幕上那张卡是同一件东西,所以这里也画一条。
      // milestone 为 null(累计数没取到)时整条不画 —— 与页面同一条口径,不在海报上补假数字。
      const ms = artwork.milestone;
      if (ms && ms.tiers && ms.tiers.length) {
        const my = by + bh + 290;
        const r = 30, gap = (W - 112 - r * 2) / (ms.tiers.length - 1);
        g.strokeStyle = PLAY_STORY_CARD.line; g.lineWidth = 2;
        g.beginPath(); g.moveTo(56 + r, my); g.lineTo(W - 56 - r, my); g.stroke();
        ms.tiers.forEach((t, i) => {
          const cx = 56 + r + i * gap;
          g.beginPath(); g.arc(cx, my, r, 0, Math.PI * 2);
          if (t.state === 'current' || t.state === 'past') { g.fillStyle = PLAY_STORY_CARD.accent; g.fill(); g.fillStyle = PLAY_STORY_CARD.ring; }   // L01-118 两档本来同画法
          else { g.fillStyle = PLAY_STORY_CARD.surface; g.fill(); g.strokeStyle = PLAY_STORY_CARD.line; g.stroke(); g.fillStyle = PLAY_STORY_CARD.fade; }
          g.textAlign = 'center'; g.font = '700 22px Menlo, monospace';
          g.fillText(String(t.value), cx, my + 8);
        });
        g.textAlign = 'center'; g.fillStyle = PLAY_STORY_CARD.muted; g.font = '400 24px -apple-system, sans-serif';
        const milestoneTitleY = Math.min(my + 62, footerY - 40);
        g.fillText(ms.title, W / 2, milestoneTitleY);
      }
      g.fillStyle = PLAY_STORY_CARD.footer; g.font = '600 22px Menlo, monospace';
      g.fillText('城 瘾 · 走 进 城 市 的 瘾', W / 2, footerY);
      wx.canvasToTempFilePath({
        canvas: cv, destWidth: W * dpr, destHeight: H * dpr,
        success(r) { cv.width = cv.height = 0; deliver(r.tempFilePath); }, fail() { cv.width = cv.height = 0; deliver(''); }
      });
    });
    }, () => { if (current() && cb) cb(''); });
  },
  saveFinishCard() {
    const that = this, intent = this._captureFinishArtwork('_album');
    const current = () => this._isFinishArtworkCurrent(intent);
    if (!current()) return;
    that.diegetic('生成足迹卡…');
    that.paintFinishCard((path) => {
      if (!current()) return;
      if (!path) { that.diegetic('足迹卡生成失败，再试一次'); return; }
      that._saveToAlbum(path, current);
    });
  },
  /** 存相册;没有权限时说明为什么、带去设置,回来开了就自动重存同一张 */
  _saveToAlbum(path, current) {
    wx.saveImageToPhotosAlbum({
      filePath: path,
      success: () => { if (current()) this.diegetic('已保存到相册'); },
      fail: (e) => {
        if (!current()) return;
        const kind = albumSave.saveFailKind(e);
        if (kind === 'cancel') return;
        if (kind !== 'denied') { this.diegetic('保存失败，再试一次'); return; }
        cyModal.show({
          title: '需要相册权限', content: '保存足迹卡要用到相册，请在设置里打开「保存到相册」，回来会自动保存。',
          confirmText: '去设置', cancelText: '先不存',
          success: (r) => {
            if (!r.confirm || !current()) return;
            wx.openSetting({ success: (setting) => { if (current() && albumSave.albumGranted(setting)) this._saveToAlbum(path, current); } });
          },
        });
      },
    });
  },
  _syncCommunityEntry() {
    const owner = app.getUserID && app.getUserID();
    const sync = () => {
      if (this._playDisposed || owner !== (app.getUserID && app.getUserID())) return;
      this.setData({ communityPostWrite: typeof app.canUseCommunity === 'function' && app.canUseCommunity(true) });
    };
    // L01-009:loadFeatureFlags 一进来就把全站社区开关清成 false,回包前别的页会读到关。
    // 同一账号 5 分钟内只读缓存;真去拉时先把清掉的开关放回去,等回包再同步本页入口。
    const fresh = this._communityFlagsOwner === owner && Date.now() - (this._communityFlagsAt || 0) < COMMUNITY_FLAGS_TTL_MS;
    if (fresh || typeof app.loadFeatureFlags !== 'function') { sync(); return; }
    const before = app.globalData && app.globalData.features;
    const saved = before ? {
      read: before.communityPostRead === true, write: before.communityPostWrite === true,
      featureOwner: app._communityFeatureOwner, auth: app._communityFeatureAuthorization,
    } : null;
    const pending = app.loadFeatureFlags();
    const live = app.globalData && app.globalData.features;
    if (saved && live) {
      live.communityPostRead = saved.read; live.communityPostWrite = saved.write;
      app._communityFeatureOwner = saved.featureOwner; app._communityFeatureAuthorization = saved.auth;
    }
    this._communityFlagsOwner = owner; this._communityFlagsAt = Date.now();
    if (pending && typeof pending.then === 'function') pending.then(sync);
    else sync();
  },
  shareFinish() {
    if (typeof app.canUseCommunity !== 'function' || !app.canUseCommunity(true)) { cyToast('当前身份不能发布到广场'); return; }
    // 2026-10-29 业主:「动态」二级页已删,通关后去发现页的全站帖文。
    discoverNav.markDiscoverFeed(app);
    wx.switchTab({ url: '/pages/talent/list/index' });
  },

  // ---------- 音频播放 ----------
  initAudio() {
    if (typeof wx !== 'undefined' && typeof wx.setInnerAudioOption === 'function') { try { wx.setInnerAudioOption({ obeyMuteSwitch: false }); } catch (e) {} }
    const sessionKey = this._sessionKey(), routeSessionId = String((this._routeState || {}).sessionId || '');
    const scope = JSON.stringify([sessionKey, routeSessionId]);
    if (this._audio && this._audioScope === scope) return;
    if (this._audio) this.destroyAudio();
    this._audioScope = scope;
    const that = this;
    const audio = audioSession.register(wx.createInnerAudioContext(), { kind: audioSession.VOICE });   // F06:旁白 / 站点语音讲解
    const current = () => that._audio === audio && that._isPlayAccountCurrent()
      && sessionKey === that._sessionKey() && routeSessionId === String((that._routeState || {}).sessionId || '');
    audio.obeyMuteSwitch = false;       // 静音开关下也出声（语音导览属于内容消费）
    audio.onPlay(() => {
      if (!current()) return;
      audioSession.keepAwake('guideAudio', true);
      that._duckBgm('guide', true);
      try { audio.volume = that._clipVolume(that.data.audioNodeId); } catch (e) {}   // 共用播放器:只有章节配乐片段在旁白下压低
      that.setData({ audioPlaying: true, audioLoading: false, audioError: '' });
    });
    audio.onPause(() => {
      if (!current()) return;
      audioSession.keepAwake('guideAudio', false);
      that._duckBgm('guide', false);
      that.setData({ audioPlaying: false });
    });
    audio.onStop(() => {
      if (!current()) return;
      audioSession.keepAwake('guideAudio', false);
      that._duckBgm('guide', false);
      that.setData({ audioPlaying: false, audioLoading: false });
    });
    audio.onEnded(() => {
      if (!current()) return;
      audioSession.keepAwake('guideAudio', false);
      that._duckBgm('guide', false);
      that.setData({ audioPlaying: false, audioLoading: false });
    });
    audio.onError((err) => {
      if (!current()) return;
      // 原生 errMsg(如 "MediaError:..." / 网络码)不给玩家看;面板上已有「播放失败，点此重试」,提示只说人话且不挡玩法
      const msg = '音频加载失败';
      audioSession.keepAwake('guideAudio', false);
      that._duckBgm('guide', false);
      that.setData({ audioPlaying: false, audioLoading: false, audioError: msg });
      // z23:不弹 toast —— 旁白 / 结局章是背景声,静默;站点讲解面板上已有「播放失败，点此重试」
    });
    audio.onWaiting(() => {
      if (!current()) return;
      that.setData({ audioLoading: true, audioError: '' });
    });
    this._audio = audio;
  },

  toggleAudio() {
    const g = this.data.game;
    if (!g.audio) return;
    this.initAudio();
    const audio = this._audio;
    const curNodeId = this.data.audioNodeId;
    const sameNode = curNodeId === g.nodeId;

    if (sameNode && this.data.audioPlaying) {
      // 同一节点正在播 → 暂停
      audio.pause();
    } else if (sameNode && !this.data.audioPlaying && !this.data.audioError) {
      // 同一节点暂停中 → 继续
      audio.play();
    } else {
      // 不同节点或错误重试 → 换源
      audio.stop();
      audio.src = secureOwnMedia(g.audio);
      audio.play();
      this.setData({ audioNodeId: g.nodeId });
    }
  },

  /** 题面音频(题干配音 / 选项配音)。与节点语音导览共用同一个 InnerAudioContext ——
   *  三处同时出声是灾难,共用播放器天然保证「后播的把前面那段顶掉」。
   *  audioNodeId 在这里存字符串键('q' / 'optA'),节点侧存的是数字 nodeId,=== 比较不会撞。 */
  _toggleMediaAudio(key, url) {
    if (!url) return;
    if (typeof url === 'string' && url.startsWith('/audio/merchant-games/')) {
      url = bundledMerchantGameAudioPath(url);
      if (!url) { cyToast('音频素材不存在'); return; }
    }
    this.initAudio();
    const audio = this._audio;
    const same = this.data.audioNodeId === key;
    if (same && this.data.audioPlaying) { audio.pause(); return; }
    if (same && !this.data.audioError) { audio.play(); return; }
    audio.stop();
    audio.src = secureOwnMedia(url);
    audio.play();
    this.setData({ audioNodeId: key });
  },

  toggleQuestionAudio() {
    this._toggleMediaAudio('q', this.data.game && this.data.game.qAudio);
  },

  toggleOptionAudio(e) {
    const k = e.currentTarget.dataset.k;
    const opt = ((this.data.game && this.data.game.opts) || []).find((o) => o.k === k);
    this._toggleMediaAudio('opt' + k, opt && opt.audio);
  },

  previewQuestionImg() {
    const url = this.data.game && this.data.game.qImg;
    if (url) wx.previewImage({ urls: [url], current: url });
  },

  stopAudio() {
    if (!this._audio) return;
    try { this._audio.stop(); } catch (e) {}
    this.setData({ audioPlaying: false, audioLoading: false, audioError: '', audioNodeId: null });
  },

  pauseAudio() {
    // 走统一音频会话:登记过的 ctx(导览/旁白/玩法音乐/NPC 语音)一并暂停,并记下谁在播
    audioSession.pauseAll();
    if (!this._audio) return;
    try { this._audio.pause(); } catch (e) {}
    // 不清理 audioNodeId——回前台可继续播同一段
  },

  destroyAudio() {
    if (!this._audio) return;
    audioSession.keepAwake('guideAudio', false);
    this._duckBgm('guide', false);
    audioSession.unregister(this._audio);
    try { this._audio.destroy(); } catch (e) {}
    this._audio = null;
    this.setData({ audioPlaying: false, audioLoading: false, audioError: '', audioNodeId: null });
  },

  // 第七轮 C 第 2 项:菜单转发落到公开的主题详情 + 固定封面(不让微信截屏暴露位置和谜面),见 pages/play/utils/play-menu-share.js
  onShareAppMessage(event) {
    const activity = activityShareFromEvent(event);
    if (activity) return activity;
    // c1-P1-8:路径带上分享人凭据(ref),主题页 onLoad 已 referral.capture;拿不到凭据静默降级为普通分享
    const share = playMenuShare(this.data);
    if (!/^\/pages\/topic\/index\/index\?id=/.test(share.path || '')) return share;
    return Object.assign({}, share, {
      promise: referral.sharePathPromise(app, 1, this.data.topicId, share.path).then((r) => Object.assign({}, share, r)),
    });
  },
  // 第七轮 C 第 1 项:不实现 onShareTimeline。朋友圈单页模式没有登录态、不能开局,
  // 卡片落到本页只会是空会话;游玩的传播走 onShareAppMessage → 公开主题详情。

  /* 2026-12-17 业主:不要通关勋章页和横滑「点或拖动切换」—— 所有路线走完直接是完成面板 */
  /** r17 D8:活动局剩 2 小时内在顶栏写「距活动结束 X 分钟」(宽限内写「本局还可玩」),每 30 秒刷新;过点交给服务端判。 */
  _armEndCountdown(d) {
    const carol = d && (xmasPlay.isCarol(d.topicId) || d.carol === true);
    if (carol && d.playable === false) return d.timeNote || '';
    if (this._endCdT) { clearInterval(this._endCdT); this._endCdT = 0; }
    const until = d && !d.selfPlay ? toTimestamp(d.playUntil) : NaN, grace = !!(d && d.playUntilInGrace);
    if (d && d.playable === false) return d.timeNote || '';
    const remaining = until - Date.now();
    if (!(until > 0) || (!carol && remaining <= 0)) return '';
    // 最后一轮按服务端截止时刻收表，宽限也只读服务端给的时刻。
    const tick = () => {
      const left = until - Date.now();
      if (!carol && left < 30000) {
        clearInterval(this._endCdT);
        this._endCdT = 0;
        if (left > 0) this._endCdT = setInterval(tick, left);
      }
      const timeBanner = endCountdown.text(until, grace);
      if (carol || timeBanner !== this.data.timeBanner) this.setData({ timeBanner });
    };
    this._endCdT = setInterval(tick, carol ? 30000 : Math.min(30000, remaining));
    return endCountdown.text(until, grace);
  },
  _openMedalScreen() {},
  copyShareGrid() { const g = (this.data.finishLoop || {}).grid; if (g && g.text) wx.setClipboardData({ data: g.text }); },
  onMedalRecords() { this.setData({ 'medalScreen.show': false }); },
  // 2026-10-23 弹层动效:手动关闭的面板先挂 is-out 播退场(full 档 280ms = --cy-motion-sheet-full-out),
  // 播完再卸载;减动效直接卸载。程序里一关一开的切换不走这里(那是直接换下一层,不叠)。
  _outThen(which) {
    const flag = { journal: 'journalOut', gmod: 'gmodOut', board: 'boardOut' }[which] || 'sheetOut';
    const still = () => this.data[flag];
    const unmount = () => {
      if (which === 'journal') this.setData({ journalOut: false, showJournal: false });
      else if (which === 'gmod') this.setData({ gmodOut: false, 'gameModule.sheetShow': false });
      else if (which === 'board') this.setData({ boardOut: false, 'board.show': false });
      else this.setData({ sheetOut: false, 'sheet.show': false });
    };
    if (this.data.reducedMotion) { unmount(); return; }
    if (still()) return;
    if (which === 'journal') this.setData({ journalOut: true });
    else if (which === 'gmod') this.setData({ gmodOut: true });
    else if (which === 'board') this.setData({ boardOut: true });
    else this.setData({ sheetOut: true });
    this._sheetOutTimers = this._sheetOutTimers || {};
    if (this._sheetOutTimers[flag]) clearTimeout(this._sheetOutTimers[flag]);
    this._sheetOutTimers[flag] = setTimeout(() => {
      if (this._sheetOutTimers) this._sheetOutTimers[flag] = null;
      if (this._playDisposed || !still()) return;
      unmount();
    }, 280);
  },

  // 2026-10-23 弹层动效:右上角工具菜单原来一帧收起;点遮罩 / 再点按钮先淡出(--cy-motion-fast 140ms)再卸载。
  // 菜单里点某一项去别处(扫码、打开章节…)仍是直接收起,马上接下一层,不会两层同时动。
  /* motion-pop:原型 openTools 的行 = v.close(); setTimeout(fn, 220) —— 工具卡先收回 ⋯,220ms 后下一张从 ⋯ 长出(原型 .row 不记 LAST_PRESS)。
   * 行的 bindtap 不动:onLoad 把这几个开卡方法包一层,只在工具卡开着时延后。 */
  _wrapToolsSwitch() {
    TOOLS_SWITCH.forEach((k) => {
      const f = this[k];
      if (typeof f !== 'function' || f._toolsSwitch) return;
      const page = this;
      const w = function () {
        const a = arguments;
        if (!page.data.sessionToolsOpen || page.data.toolsOut || page.data.reducedMotion) return f.apply(page, a);
        const o = page._toolsOrigin;
        page._toolsClose();
        clearTimeout(page._toolsSwitchT);
        page._toolsSwitchT = setTimeout(() => {
          page._toolsSwitchT = null;
          if (page._playDisposed) return;
          page._pressOrigin = o ? Object.assign({}, o, { at: Date.now() }) : null;
          f.apply(page, a);
        }, msScaled(220));
        return undefined;
      };
      w._toolsSwitch = true;
      this[k] = w;
    });
  },
  _toolsClose() {
    if (!this.data.sessionToolsOpen) return;
    if (this.data.reducedMotion) { this.setData({ sessionToolsOpen: false, toolsOut: false }); return; }
    if (this.data.toolsOut) return;
    this.setData({ toolsOut: true });
    if (this._toolsOutTimer) clearTimeout(this._toolsOutTimer);
    this._toolsOutTimer = setTimeout(() => {
      this._toolsOutTimer = null;
      if (this._playDisposed || !this.data.toolsOut) return;
      this.setData({ sessionToolsOpen: false, toolsOut: false });
    }, msScaled(380));   /* xfer-20261207 POP:等工具卡收回 ⋯(原型 sheet close 380ms 后移除) */
  },

  // qx-b3 P7:战报读同一局(runId=本局路线会话),战报页只读,不补完局不发奖。
  // r2-finish 章节完成卡的「用时」:本局跑表到此刻;读不到就不出这一行(不写 0)。
  _gateElapsed() {
    const sec = this._runElapsedSeconds();
    if (sec > 0 && this.data.carol) return playBoot.mins(Math.max(1, Math.round(sec / 60)));
    return sec > 0 ? formatElapsed(sec) : '';
  },
  // r2-finish 结算流程(总览 → 排行榜 → 评价 → 分享):只在整局走完的真实局出入口;同一套 runId 口径。
  /** 结算页 / 行程报告共用的本局参数(L01-117)。withReg:报告还带报名号。 */
  _runQuery(withReg) {
    const q = [];
    if (this.data.activityId) q.push('activityId=' + this.data.activityId);
    if (this.data.topicId) q.push('topicId=' + this.data.topicId);
    const runId = String((this._routeState || {}).sessionId || '');
    if (/^[1-9]\d*$/.test(runId)) q.push('runId=' + runId);
    if (withReg && this.data.regId) q.push('registrationId=' + this.data.regId);
    if (this.data.topicName) q.push('topicName=' + encodeURIComponent(this.data.topicName));
    return q.join('&');
  },
  openSettlement(e) {   // z54 Q111c:完成面板的 排行榜 / 评价 / 分享卡 直达结算页那一步(结算页不再串在结局后面)
    if (this.data.isPreview || this.data.isMock || !this.data.allDone) return;
    const k = e && e.currentTarget && e.currentTarget.dataset.k, q = this._runQuery(false);
    if (!q || this._navLock) return;   // audit AU-B3:成绩 / 战报连点只压一页(锁到这次跳转结束)
    this._navLock = true;
    wx.navigateTo({ url: '/subpackageJourney/pages/settle/index?' + q + (k ? '&step=' + k : ''), complete: () => { this._navLock = false; } });
  },
  openRunReport() {
    if (this.data.isPreview || this.data.isMock) return;
    const q = this._runQuery(true);
    if (!q || this._navLock) return;   // audit AU-B3
    this._navLock = true;
    wx.navigateTo({ url: '/subpackageJourney/pages/report/index?' + q, complete: () => { this._navLock = false; } });
  },
});

/** 完成页「成就」行:_reviewAchievements 的「标题 · 值」拆开,值放右侧,站名做副行(首达的值本身就是站名) */
function achievementRows(tags, ordered) {
  const glyph = { 徽章: '徽', 到店券: '券', 最快一段: '速', 首达: '首' };
  return ordered.filter((n) => tags[n.nodeId]).map((n) => {
    const tag = String(tags[n.nodeId]); const cut = tag.indexOf(' · '); const title = cut < 0 ? tag : tag.slice(0, cut); const value = cut < 0 ? '' : tag.slice(cut + 3); // 只在第一个「 · 」处拆:站名自带「 · 」(「1 · 老门」)不能只留前半段
    const first = title === '首达';
    return { key: String(n.nodeId), title, value: first ? '' : (value || ''), sub: first ? (value || '') : (stationLabel(n.name) || n.name || ''), glyph: glyph[title] || title.slice(0, 1), kind: first ? 'ink' : 'metal' };
  });
}
