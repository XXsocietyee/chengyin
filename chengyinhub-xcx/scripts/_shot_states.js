// 原型对齐 harness(2026-12-08,dev-only,不进包:scripts/_* 在 packOptions 外,根 .gitignore 单独放行本文件)。
// 一条命令在微信开发者工具里把「原型的每个状态」拍成与 docs/handoff/proto-parity-1208/shots/proto/ 同名的截图,
// 再交给 _pixdiff_batch.py 出像素差表。只调游玩页真实方法,不改业务代码。
//
// ── 前置 ──────────────────────────────────────────────────────────────────────────
//   · Mac 上装好微信开发者工具,并打开「设置 → 安全 → 服务端口」;cli 路径默认同 _shot_parity.js(可用 WX_CLI 改)。
//   · npm i -D miniprogram-automator 不在依赖里:`npm i --no-save miniprogram-automator` 或 NODE_PATH 指向已装的那份。
//   · 可选:章节配图 / 封面(同 _shot_parity.js:原型 web/assets/covers|chapters/*.jpg → scripts/_fixtures/parity/,
//     在那里 `python3 -m http.server 8765 --bind 127.0.0.1`);开场飞行底图同 _mp2.js 的 MAP_BASE / CITY_BASE。
//     DevTools「详情 → 本地设置」勾「不校验合法域名」。
//
// ── 用法(都在 chengyinhub-xcx/ 下跑)──────────────────────────────────────────────
//   WX_AUTO_PORT=9451 OUT=/tmp/mp node scripts/_shot_states.js                 # 5 主题 × 9 状态 → OUT/<theme>-<state>.png
//   THEMES=yimao,chidao STATES=intro,gate node scripts/_shot_states.js          # 只拍子集
//   MODE=games LOOK=PAPER/YELLOW GAMES=qaPick,sort node scripts/_shot_states.js # 44 玩法 × start/correct/wrong → OUT/games/<look>-<key>-<phase>.png
//   MODE=looks STATES=read,tools node scripts/_shot_states.js                   # 合成玩家主题 × 4 外观 × 5 配色 → OUT/looks/<style>-<palette>-<state>.png
//   node scripts/_shot_states.js --plan                                         # 不连 DevTools,只打印将要拍的文件清单(自检用)
//   python3 scripts/_pixdiff_batch.py --proto ../docs/handoff/proto-parity-1208/shots/proto --mp /tmp/mp --out /tmp/mp/diff
//
// ── 环境变量 ─────────────────────────────────────────────────────────────────────
//   WX_AUTO_PORT 自动化端口(默认 9451) · OUT 输出目录(默认 <repo>/.lane-logs/mp-states) · THEMES 主题键或中文名,逗号分隔
//   STATES 状态名,逗号分隔(默认全部 9 个) · MODE states|games|looks · LOOK 玩法模式的外观 STYLE/PALETTE(默认 STARDUST/DEFAULT)
//   GAMES 玩法键子集(原型 KIT_GROUPS 键) · PHASES start,correct,wrong 子集 · WX_CLI DevTools cli 路径
//   SETTLE_MS 每个状态拍前额外等待(默认 0)
//
// ── 安全 ─────────────────────────────────────────────────────────────────────────
//   绝不打生产:连上后读 getApp().globalData.siteBaseUrl。不是 127.0.0.1 / localhost 时,把 wx.request / uploadFile /
//   downloadFile / connectSocket 全部 mock 成只放行回环地址;并且每个状态拍前断言游玩页 isPreview === true,否则中止。
'use strict';
const fs = require('fs');
const path = require('path');

const XCX = path.resolve(__dirname, '..');
const ROOT = path.resolve(XCX, '..');

/* ===================== 纯函数(tests/unit/shot-states-harness.test.js 覆盖) ===================== */

/** 与 shots/README.md 同名同序:proto/<theme>-<state>.jpg */
const STATES = ['intro', 'fly-mid', 'fly-end', 'gate', 'read', 'tools', 'map', 'bag', 'finale'];
/** 主题键 → _shot_parity.js THEMES 的中文名(原型 GAMES 同序) */
const THEME_KEYS = { yimao: '一猫三主', chidao: '迟到情书', qifeng: '七封信', yeye: '爷爷的画', jiuwu: '旧物罢工' };
/** 原型 KIT_GROUPS(games.js + moregames.js + dice3d.js 追加后)的 44 个键,同组同序 */
const KIT_GROUPS = [
  ['问答', ['qaPick', 'qaText', 'music', 'hangman', 'branch', 'blindTaste']],
  ['推理', ['sort', 'match', 'classify', 'barter', 'accusation', 'compare']],
  ['互动', ['estimate', 'pricePair', 'hidden', 'predict', 'random', 'profile', 'note', 'mixer', 'objectCard', 'bingo', 'album', 'musiccorner', 'dailySign', 'diyname', 'slowtask']],
  ['挑战', ['steps', 'react', 'shake', 'quiet', 'compass', 'shout', 'countdown', 'stopwatch', 'photoCheck', 'qaShot', 'check', 'typeIn', 'silentorder']],
  ['决定', ['coin', 'dice', 'd20']],
  ['营销', ['scan']],
];
const GAME_KEYS = KIT_GROUPS.reduce((a, g) => a.concat(g[1]), []);
const PHASES = ['start', 'correct', 'wrong'];

function parseList(s) { return String(s || '').split(/[,\s]+/).map((x) => x.trim()).filter(Boolean); }

/** THEMES 环境变量 → 主题键列表(认键或中文名;未知名报错,不静默跳过) */
function themeKeys(env) {
  const all = Object.keys(THEME_KEYS);
  const want = parseList(env);
  if (!want.length) return all;
  return want.map((w) => {
    if (THEME_KEYS[w]) return w;
    const k = all.find((x) => THEME_KEYS[x] === w);
    if (!k) throw new Error('unknown theme ' + w + ' (known: ' + all.join(',') + ')');
    return k;
  });
}
function pickFrom(all, env, what) {
  const want = parseList(env);
  if (!want.length) return all.slice();
  want.forEach((w) => { if (all.indexOf(w) < 0) throw new Error('unknown ' + what + ' ' + w + ' (known: ' + all.join(',') + ')'); });
  return all.filter((x) => want.indexOf(x) >= 0);
}
const stateList = (env) => pickFrom(STATES, env, 'state');
const gameList = (env) => pickFrom(GAME_KEYS, env, 'game');
const phaseList = (env) => pickFrom(PHASES, env, 'phase');

/** 截图名:与原型参考图同名(扩展名不同,_pixdiff_batch 按去扩展名的名字配对) */
function shotName(theme, state) { return theme + '-' + state; }
function gameShotName(look, key, phase) { return 'games/' + lookSlug(look) + '-' + key + '-' + phase; }
function lookShotName(look, state) { return 'looks/' + lookSlug(look) + '-' + state; }
function lookSlug(look) { return String(look.style).toLowerCase() + '-' + String(look.palette).toLowerCase(); }

/** LOOK=STYLE/PALETTE → { style, palette },按 theme-look.js 的真枚举校验(XMAS 不在 4×5 矩阵里,但允许显式指定) */
function parseLook(s) {
  const TL = require('../pages/play/utils/theme-look.js');
  const [st, pa] = String(s || 'STARDUST/DEFAULT').toUpperCase().split('/');
  const style = st || 'STARDUST', palette = pa || 'DEFAULT';
  if (!TL.STYLES.some((x) => x.value === style)) throw new Error('unknown look style ' + style);
  if (!TL.PALETTES.some((p) => p[0] === palette) && !(palette === TL.XMAS && style === 'STARDUST')) throw new Error('unknown palette ' + palette);
  return { style, palette };
}

/** 4 外观 × 5 配色(XMAS 只属圣诞寻树,不进矩阵) */
function lookMatrix() {
  const TL = require('../pages/play/utils/theme-look.js');
  const out = [];
  TL.STYLES.forEach((s) => TL.PALETTES.forEach((p) => out.push({ style: s.value, palette: p[0] })));
  return out;
}

function isLoopback(url) {
  const m = /^(?:https?|wss?):\/\/(\[[^\]]+\]|[^/:?#]+)/i.exec(String(url || ''));
  if (!m) return false;
  const h = m[1].toLowerCase();
  return h === 'localhost' || h === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(h);
}

/** 一个合成的「玩家自建主题」:不带官方 id / 名称,外观只经 look_json(=applyPreviewData 的 d.look)进来 */
function syntheticTopic(look) {
  const base = [31.2165, 121.4505];
  const chapters = [
    { id: 'syn-c1', chapterId: 'syn-c1', sortId: 1, idxLabel: '第一章', name: '巷口的旧邮筒', description: '从一封没寄出的信开始。',
      blocks: [{ type: 'text', text: '傍晚的风从弄堂口吹进来，邮筒上的漆掉了一半。' }, { type: 'text', text: '你在投信口摸到一张折了四折的纸条。' }] },
    { id: 'syn-c2', chapterId: 'syn-c2', sortId: 2, idxLabel: '第二章', name: '梧桐下的回信', description: '有人在等回音。',
      blocks: [{ type: 'text', text: '纸条上只写了一个门牌号。' }] },
  ];
  const nodes = [0, 1, 2, 3].map((i) => ({
    nodeId: 'syn-n' + (i + 1), sortId: i + 1, chapterId: i < 2 ? 'syn-c1' : 'syn-c2', name: ['旧邮筒', '石库门', '梧桐道', '老唱片店'][i],
    address: '示例路 ' + (i + 1) + ' 号', description: '', storyText: '', hasGame: false, validationMethod: 0,
    latitude: base[0] + i * 0.0012, longitude: base[1] + Math.sin(i) * 0.0015, imgUrl: '',
  }));
  return {
    topicId: 'harness-synthetic', topicName: '一封没寄出的信', topicDesc: '玩家自建 · 外观矩阵', topicCover: '', mode: 1, productType: 1,
    totalTime: 3600, totalMileage: '2.1', city: '上海', look: Object.assign({ story: { guide: '邮差', open: '这封信你替我送一程？' } }, look),
    chapters, endings: [], nodes,
  };
}

/* ---------- 玩法 kit:全部经生产代码的构造器产出(编辑器试玩 BUILDERS / 玩家页 pickPlayKit),这里只给题面 ---------- */
// 题面文案取自原型 games.js DEMO / moregames.js;★ 不带任何答案字段(answer / correct / pairs / answerOrder 都不给)
const SAMPLE = {
  qaPick: ['qa', { mode: 'PICK', title: '外滩海关大楼顶上的大钟，每到整点会敲响哪首曲子？', options: [{ id: 'o1', label: '《东方红》' }, { id: 'o2', label: '《茉莉花》' }, { id: 'o3', label: '《威斯敏斯特》钟声' }] }],
  qaText: ['qa', { mode: 'TYPE', title: '石库门的“石库”指的是门框的什么材料？打一个字。' }],
  music: ['qa', { mode: 'PICK', title: '这段出自 1937 年《马路天使》的旋律是？', audioUrl: '', options: [{ id: 'o1', label: '《四季歌》' }, { id: 'o2', label: '《夜上海》' }, { id: 'o3', label: '《天涯歌女》' }] }],
  qaShot: ['qa', { mode: 'SHOT', title: '拍一张“梧桐”', shotNote: '拍到梧桐树或梧桐叶' }],
  hangman: ['hangman', { title: '补出这条老马路的名字', format: '___' }],
  branch: ['branch', { startStepId: 'a', steps: [{ id: 'a', title: '门楼下的选择', body: '团长在牌楼下停住，回头看你。', options: [{ label: '跟它进弄堂', next: 'b' }, { label: '目送它离开', next: 'c' }] }] }],
  blindTaste: ['blindTaste', { title: '闭上眼，尝一口', hint: '先闻，再尝', options: [{ key: 'a', label: '桂花' }, { key: 'b', label: '茉莉' }, { key: 'c', label: '玫瑰' }] }],
  sort: ['sort', { prompt: '按年代从早到晚排好', items: [{ label: '外滩开埠 1843' }, { label: '大世界开业 1917' }, { label: '国际饭店落成 1934' }, { label: '东方明珠落成 1994' }] }],
  match: ['match', { prompt: '把老路名和今天的路名连起来', left: [{ label: '霞飞路' }, { label: '静安寺路' }, { label: '福煦路' }, { label: '贝当路' }], right: [{ label: '淮海中路' }, { label: '南京西路' }, { label: '延安中路' }, { label: '衡山路' }] }],
  classify: ['classify', { prompt: '这些建筑各是什么风格？', bins: [{ label: '石库门' }, { label: '新古典' }, { label: '装饰艺术' }], items: [{ label: '步高里' }, { label: '海关大楼' }, { label: '国际饭店' }, { label: '建业里' }, { label: '和平饭店' }, { label: '汇丰银行' }] }],
  barter: ['barter', { title: '用手上的东西换到一张老唱片', items: [{ id: 'cake', name: '一包桂花糕' }, { id: 'key', name: '一把旧钥匙' }, { id: 'stamp', name: '一枚邮票' }, { id: 'disc', name: '老唱片' }], start: ['cake'], goals: [{ label: '换到老唱片', need: 'disc' }], offers: [{ give: 'cake', get: 'key' }, { give: 'key', get: 'stamp' }, { give: 'stamp', get: 'disc' }] }],
  accusation: ['qa', { mode: 'PICK', title: '是谁把信藏进了邮筒？', options: [{ id: 's1', label: '邮差老周' }, { id: 's2', label: '弄堂口的阿婆' }, { id: 's3', label: '唱片店老板' }] }],
  estimate: ['estimate', { title: '国际饭店落成时，它有多少米高？', min: 20, max: 150, unit: '米' }],
  pricePair: ['pricePair', { title: '哪一张是这一章写到的地方？', items: [{ label: 'A' }, { label: 'B' }, { label: 'C' }, { label: 'D' }] }],
  hidden: ['hiddenObject', { title: '在图里找到藏起来的猫', imageUrl: '', hotspots: [{ label: '猫' }] }],
  predict: ['predict', { question: '明天下午三点，团长会出现在哪条街？', options: [{ key: 'a', label: '永嘉路' }, { key: 'b', label: '襄阳南路' }, { key: 'c', label: '建国西路' }] }],
  random: ['random', { deckName: '翻一张，完成卡上的任务', cards: [{ text: '找一扇蓝色的门，拍下来' }, { text: '问一位路人：这条路以前叫什么？' }, { text: '在梧桐下站一分钟，听听风' }, { text: '找到一块写着年份的门牌' }] }],
  profile: ['profile', { title: '给自己建一份档案', questions: [{ key: 'code', kind: 'text', label: '你的代号', placeholder: '比如：夜行者', maxLength: 12 }, { key: 'want', kind: 'text', label: '你最想找回的东西', placeholder: '比如：一封信', maxLength: 12 }, { key: 'pace', kind: 'text', label: '你走路快还是慢', placeholder: '快 / 慢', maxLength: 12 }] }],
  note: ['note', { title: '给下一个走到这里的人留一句话', presets: ['抬头看屋檐', '慢一点走', '右手边有惊喜', '这里的风很好'] }],
  mixer: ['mixer', { title: '这首老歌里，哪一轨被静音了？', tracks: [{ label: '钢琴' }, { label: '小号' }, { label: '鼓' }, { label: '人声' }] }],
  bingo: ['bingo', {}],
  steps: ['steps', { goal: 600 }],
  react: ['reaction', { rounds: 3 }],
  shake: ['ballShake', { goal: 6 }],
  quiet: ['quietHold', { seconds: 8 }],
  compass: ['compass', { bearing: 90, hint: '把手机转向黄浦江的方向（东），对准保持 3 秒', holdSeconds: 3 }],
  shout: ['shout', { seconds: 3 }],
  countdown: ['countdown', { seconds: 45, kicker: '一盏灯油烧完之前，找到街角的红色邮筒' }],
  stopwatch: ['stopwatch', { targetSeconds: 10 }],
  photoCheck: ['photoCheck', { title: '拍下一块写着路名的蓝色路牌', shotNote: '画面里要能看清路名' }],
  check: ['check', { skill: '敏捷', tier: 'medium', successText: '你稳稳翻了过去。', failText: '脚下一滑，再试一次。' }],
  typeIn: ['typeIn', { title: '30 秒内照着打出这一行', target: '梧桐深处有人家', seconds: 30 }],
  coin: ['coinFlip', { kicker: '抛一次：正面向左，反面向右', heads: { label: '正面', action: '往左拐进弄堂' }, tails: { label: '反面', action: '往右沿大路走' } }],
  dice: ['diceRoll', { faces: ['拍一扇门', '数梧桐树', '买一杯咖啡', '找一只猫', '读一块门牌', '听一首歌'] }],
  d20: ['diceRoll', { mode: 'd20', dc: 12, modifier: 2, successText: '成功', failText: '失败' }],
  scan: ['scan', { reply: '“欢迎来到 1930 年的永嘉路。”' }],
  dailySign: ['dailySign', {}],
};
// 编辑器试玩构造器没有的段:走玩家页 pickPlayKit(服务端会话视图 → kit),与真实下发同一条路
const VIEW_SEG = {
  compare: ['compare', { prompt: '两条时间线，哪几处对不上？', left: { title: '报纸上', events: [{ id: 'l1', label: '1934 落成' }, { id: 'l2', label: '1937 停业' }] }, right: { title: '门卫的回忆', events: [{ id: 'r1', label: '1934 落成' }, { id: 'r2', label: '1938 停业' }] } }],
  musiccorner: ['musicCorner', { title: '治愈音乐角', trackName: '店主的歌单', durationSeconds: 180 }],
  diyname: ['diyName', { title: '给你的作品起个名字', suggestions: ['梧桐信', '慢邮差'], maxLength: 16 }],
  slowtask: ['slowTask', { title: '跨日慢任务' }],
  silentorder: ['silentOrder', { title: '沉默点单', rule: '不说话，只用手势点一杯咖啡', limitSeconds: 60 }],
  objectCard: ['photoCheck', { title: '拍下一件老物件，做成能转着看的藏品卡', mode: 'CARD', cardTitle: '老物件' }],
  album: ['album', { images: [] }],
};

const BINGO_DEMO = { title: '走到一处点亮一格，连成一线就换奖', cells: ['永嘉路', '慎成里', '嘉澜庭', '襄阳南路', '步高里', '建国西路', '陕西南路', '衡山路', '复兴中路'], lit: [0, 1, 4] };

/* 呈现方式(原型 games.js modeOf):KIT_FULL → 整屏;KIT_POP → 居中弹层;其余 → 阅读页正文里的一张内嵌卡。
 * 小程序里同一份名单在 pages/play/utils/story-kit-card.js(KIT_FULLSCREEN_FROM_CARD / KIT_POP_FROM_CARD),这里直接读它,不另抄一份。
 * 内嵌档的摆法与玩家页一致:playKit.show = false 时,正文流里 kind:'kit' 那一段渲染 <cy-playkit inline>(index.wxml)。 */
function presentOf(kit) {
  const card = require('../pages/play/utils/story-kit-card.js');
  const type = kit && kit.type;
  if (card.KIT_FULLSCREEN_FROM_CARD.indexOf(type) >= 0) return 'full';
  if (card.KIT_POP_FROM_CARD.indexOf(type) >= 0) return 'pop';
  // 拍物成卡是盖在故事上的取景卡(分发器里 mode === 'CARD' && !inline 才走它),不进正文流
  if (type === 'photocheck' && kit.mode === 'CARD') return 'full';
  return 'inline';
}
/** 交给页面的 setData 补丁:整屏 / 弹层走外壳 #playKit;内嵌把正文换成只有这一段玩法卡(原型 tryGame 的内嵌档也是顶栏下只有这一张卡) */
function gamePatch(kit, forceFull) {
  const present = forceFull ? 'full' : presentOf(kit);
  if (present !== 'inline') return { present, data: { playKit: { show: true, kit, readyForBase: false } } };
  return { present, data: { playKit: { show: false, kit, readyForBase: false, card: false, pop: false }, readSkip: true, chapterParas: [{ i: 0, kind: 'kit', d: 0 }] } };
}

function kitFor(key, opts) {
  const o = opts || {};
  if (GAME_KEYS.indexOf(key) < 0) throw new Error('unknown game ' + key);
  const img = o.img || (() => '');
  let kit;
  if (VIEW_SEG[key]) {
    const [seg, cfg] = VIEW_SEG[key];
    const { pickPlayKit } = require('../pages/play/utils/playkit-view.js');
    const segVal = Object.assign({}, cfg);
    // 原型 DEMO.album 是 4 张(imgs: [0, 1, 2, 3]);_fixtures/parity 下有几张用几张
    if (key === 'album') { segVal.title = '翻一翻这一路的旧照片'; segVal.images = [img('a.jpg'), img('b.jpg'), img('c.jpg'), img('d.jpg')].filter(Boolean); }
    const view = { sessionId: 'harness', version: 1, status: 'RUNNING', config: key === 'album' ? { outcomeRulesVersion: 1 } : {}, playKit: { [seg]: segVal } };
    kit = pickPlayKit(view, new Date());
  } else {
    const P = require('../pages/publish/utils/publish/advanced-game-preview.js');
    const [builder, cfg] = SAMPLE[key];
    const c = JSON.parse(JSON.stringify(cfg));
    if (key === 'hidden') c.imageUrl = img('hidden.jpg');
    if (key === 'pricePair') c.items = c.items.map((it, i) => Object.assign({}, it, { img: img('p' + i + '.jpg') }));
    if (key === 'accusation') {
      kit = P.buildPreviewKit({ qa: Object.assign({ enabled: true }, c), accusation: { enabled: true, suspects: c.options.map((op) => ({ id: op.id, identity: '', testimony: [{ key: 't1', text: '那天傍晚我在弄堂口。' }] })) } }, {});
    } else {
      kit = P._builders[builder](c);
    }
  }
  if (!kit) throw new Error('no kit for ' + key);
  // 九宫格:编辑器试玩的构造器自带一副「老张咖啡…」示例盘;对比原型要用原型 DEMO.bingo 的题面、地名和已点亮的三格(lit: [0, 1, 4])
  // 相册:会话视图给出的是「玩家补照片」的相册(images 空、要上传);原型 DEMO.album 是翻看作者放的 4 张 —— 把作者图当作要翻的那几张,不出上传入口
  if (key === 'album') Object.assign(kit, { title: '翻一翻这一路的旧照片', images: (kit.images && kit.images.length) ? kit.images : (kit.authorImages || []), completionEnabled: false });
  if (key === 'bingo') Object.assign(kit, { title: BINGO_DEMO.title, cellSpecs: BINGO_DEMO.cells.map((t) => ({ t, how: '' })), filledPositions: BINGO_DEMO.lit.slice() });
  return Object.assign(kit, { sessionId: kit.sessionId || 'harness', version: kit.version || 1, present: kit.present || 'full', harnessKey: key });
}

// 没有对 / 错之分的玩法(抛硬币、音乐角、签到…):只拍 start 与「完成」,wrong 记 n/a
const NO_VERDICT = ['coin', 'dice', 'musiccorner', 'silentorder', 'slowtask', 'steps', 'countdown', 'random', 'album', 'note', 'profile', 'dailySign', 'diyname', 'scan', 'bingo', 'predict', 'branch'];
/** 判完的样子 = 服务端回包把这些字段写回 kit(与 playkit-view 产出的字段同名);组件内部状态不在这里伪造 */
function verdictPatch(key, phase, kit) {
  if (phase === 'start') return {};
  const k = kit || {};
  if (phase === 'wrong' && NO_VERDICT.indexOf(key) >= 0) return null;
  const ok = phase === 'correct';
  const p = ok
    ? { attempts: 1, finished: true, passed: true, lastCorrect: true, solved: true, done: true }
    : { attempts: 1, finished: false, passed: false, lastCorrect: false, failureSeq: 1, feedback: '不对，再想想。', lastFeedback: '不对，再想想。' };
  if (k.type === 'qa' && k.mode === 'pick' && (k.options || []).length) p.lastOptionId = k.options[ok ? 0 : 1].id;
  if (k.type === 'qa' && k.mode === 'pick' && ok) p.answerId = k.options[0].id;
  if (k.type === 'accusation') Object.assign(p, ok ? { outcome: 'CORRECT', outcomeLabel: '指认成立' } : { wrongAttempt: true, retryNote: '证词对不上，再看看' });
  if (k.type === 'journeycheck') p.receipt = { rolled: true, tier: k.tier || 'medium', dc: 13, dice: [ok ? 17 : 4], kept: ok ? 17 : 4, total: ok ? 17 : 4, success: ok, nat: '', rerolled: false, settled: false, text: '', failCostLabel: '', hp: null, luck: null, exhausted: false, mods: [] };
  if (k.type === 'diceroll' && k.mode === 'd20') p.result = { values: [ok ? 15 : 3], kept: ok ? 15 : 3, total: (ok ? 15 : 3) + (k.modifier || 0), success: ok, text: ok ? k.successText : k.failText, sandbox: true, modifierSource: 'TEMPLATE_FIXED' };
  if (k.type === 'estimate') Object.assign(p, { submitted: true, locked: ok });
  if (k.type === 'compass' || k.type === 'quiethold' || k.type === 'shout') p.success = ok;
  if (NO_VERDICT.indexOf(key) >= 0) return { done: true, finished: true, claimed: true, revealed: true, named: true };
  return p;
}

/** 状态机:每个状态从全新预览开始要走的步骤(名字与游玩页真实方法一一对应,见 HARNESS.md) */
const STATE_STEPS = {
  intro: [],
  'fly-mid': ['startIntro', 'awaitFly', ['wait', 3000]],   // 原型 showRoute() +3s:从飞行层出现起算,不含出发前收起的 READ_RISE_MS
  'fly-end': ['startIntro', 'awaitFly', ['wait', 10000]],
  gate: ['startIntro', 'skipFly', 'awaitGate', ['wait', 3000]],
  read: ['startIntro', 'skipFly', 'awaitGate', 'continueGate', ['wait', 1800]],
  tools: ['startIntro', 'skipFly', 'awaitGate', 'continueGate', ['wait', 1200], 'openTools', ['wait', 900]],
  map: ['startIntro', 'skipFly', 'awaitGate', 'continueGate', ['wait', 1200], 'openMap', ['wait', 1200]],
  bag: ['startIntro', 'skipFly', 'awaitGate', 'continueGate', ['wait', 1200], 'openBag', ['wait', 900]],
  finale: ['startIntro', 'skipFly', 'awaitGate', 'continueGate', ['wait', 1200], 'openFinale', ['wait', 4000]],
};

/** --plan:列出将要写的文件(不连 DevTools) */
function plan(env) {
  const mode = env.MODE || 'states';
  if (mode === 'states') {
    const out = [];
    themeKeys(env.THEMES).forEach((t) => stateList(env.STATES).forEach((s) => out.push(shotName(t, s))));
    return out;
  }
  if (mode === 'games') {
    const look = parseLook(env.LOOK);
    const out = [];
    gameList(env.GAMES).forEach((k) => phaseList(env.PHASES).forEach((ph) => {
      if (verdictPatch(k, ph, kitFor(k)) !== null) out.push(gameShotName(look, k, ph));
    }));
    return out;
  }
  if (mode === 'looks') {
    const states = parseList(env.STATES).length ? stateList(env.STATES) : ['intro', 'gate', 'read'];
    const out = [];
    lookMatrix().forEach((l) => states.forEach((s) => out.push(lookShotName(l, s))));
    return out;
  }
  throw new Error('unknown MODE ' + mode + ' (states|games|looks)');
}

module.exports = {
  presentOf, gamePatch, BINGO_DEMO,
  STATES, THEME_KEYS, KIT_GROUPS, GAME_KEYS, PHASES, STATE_STEPS, NO_VERDICT,
  parseList, themeKeys, stateList, gameList, phaseList, shotName, gameShotName, lookShotName, lookSlug,
  parseLook, lookMatrix, isLoopback, syntheticTopic, kitFor, verdictPatch, plan, main: (env) => main(env),
};

/* ===================== DevTools 驱动(miniprogram-automator) ===================== */

async function connect(port) {
  const automator = require('miniprogram-automator');
  require('miniprogram-automator/out/MiniProgram').default.prototype.checkVersion = async () => {};
  const { spawn } = require('child_process'); const net = require('net');
  const CLI = process.env.WX_CLI || '/Volumes/iOS_Dev_Drive/Applications/wechatwebdevtools.app/Contents/MacOS/cli';
  const free = (p) => new Promise((r) => { const s = net.createServer(); s.once('error', () => r(false)); s.once('listening', () => s.close(() => r(true))); s.listen(p, '127.0.0.1'); });
  if (await free(port)) spawn(CLI, ['auto', '--project', XCX, '--auto-port', String(port), '--trust-project'], { stdio: 'ignore', detached: true }).unref();
  for (let i = 0; i < 120 && (await free(port)); i++) await sleep(1000);
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + port });
  for (let i = 0; i < 60; i++) { try { await mp.pageStack(); await mp.currentPage(); break; } catch (e) { await sleep(1000); } }
  return mp;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 生产护栏:基址非回环 → 只放行回环请求;返回读到的基址 */
async function guardNetwork(mp) {
  const base = await mp.evaluate(() => { const a = getApp(); return (a && a.globalData && a.globalData.siteBaseUrl) || ''; });
  if (isLoopback(base)) return { base, mocked: false };
  for (const m of ['request', 'uploadFile', 'downloadFile', 'connectSocket']) {
    await mp.mockWxMethod(m, function (options) {
      const u = String((options && options.url) || '');
      const loop = /^(?:https?|wss?):\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?:[:/?#]|$)/i.test(u);
      if (loop) return this.origin(options);
      const res = { errMsg: 'harness:fail non-loopback blocked ' + u.slice(0, 80) };
      setTimeout(() => { if (options && options.fail) options.fail(res); if (options && options.complete) options.complete(res); }, 0);
      return { abort() {}, onProgressUpdate() {}, offProgressUpdate() {}, onHeadersReceived() {}, offHeadersReceived() {}, onOpen() {}, onClose() {}, onError() {}, onMessage() {}, send() {}, close() {} };
    });
  }
  return { base, mocked: true };
}

/** 全新预览:reLaunch 游玩页 preview=1,喂 fixture;断言 isPreview */
async function freshPreview(mp, data) {
  let ok = false;
  for (let k = 0; k < 4 && !ok; k++) {
    await mp.reLaunch('/pages/play/index?preview=1'); await sleep(2500);
    ok = await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p && p.applyPreviewData && p.data && p.data.isPreview === true); });
  }
  if (!ok) throw new Error('play page did not open in preview mode — abort (never shoot a non-preview page)');
  await mp.evaluate((dd) => { getCurrentPages().slice(-1)[0].applyPreviewData(dd); }, data);
  await sleep(2000);
}

async function assertPreview(mp) {
  const ok = await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p && p.data && p.data.isPreview === true && p.route === 'pages/play/index'); });
  if (!ok) throw new Error('current page is not the play page in preview mode — abort');
}

/** 每个步骤 = 游玩页真实方法;返回 note(状态没到达时写进 manifest,不假装拍到了) */
async function runStep(mp, step) {
  if (Array.isArray(step) && step[0] === 'wait') { await sleep(step[1]); return ''; }
  const call = (fn) => mp.evaluate(fn);
  switch (step) {
    case 'startIntro':   // 出发前 →「看路线，出发」:startStoryIntro → _flyStart(有路线就飞)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; if (!(p.data.storyIntro && p.data.storyIntro.show)) return 'storyIntro not shown'; p.startStoryIntro(); return ''; });
    case 'skipFly': {    // 等开场飞行出现,再按路线卡「进入第一章」(onRouteFlyGo);没路线就没有飞行,直接进章
      for (let i = 0; i < 20; i++) {
        const st = await call(() => { const p = getCurrentPages().slice(-1)[0]; return { fly: !!(p.data.routeFly && p.data.routeFly.show), gate: !!(p.data.chapterGate && p.data.chapterGate.show), full: !!p.data.chapterFull }; });
        if (st.fly) { await call(() => { getCurrentPages().slice(-1)[0].onRouteFlyGo(); }); return ''; }
        if (st.gate || st.full) return 'no route fly (layout missing?)';
        await sleep(300);
      }
      return 'route fly never appeared';
    }
    case 'awaitFly':
      for (let i = 0; i < 30; i++) {
        if (await call(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p.data.routeFly && p.data.routeFly.show); })) return '';
        await sleep(100);
      }
      return 'route fly never appeared (no layout / reduced motion?)';
    case 'awaitGate':
      for (let i = 0; i < 30; i++) {
        if (await call(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p.data.chapterGate && p.data.chapterGate.show); })) return '';
        await sleep(200);
      }
      return 'chapter gate never showed';
    case 'continueGate':
      return call(() => { const p = getCurrentPages().slice(-1)[0]; if (p.data.chapterGate && p.data.chapterGate.show) { p.continueChapterGate(); return ''; } return p.data.chapterFull ? '' : 'not on reading page'; });
    case 'openTools':
      return call(() => { const p = getCurrentPages().slice(-1)[0]; if (!p.data.sessionToolsOpen) p.toggleSessionTools(); return ''; });
    case 'openMap': {    // 左上角:罗盘 → 雷达(onNavTap)→ 再点 = 导航弹层(openMapPopup,原型 mapPopup);没底图时退大地图
      await call(() => { const p = getCurrentPages().slice(-1)[0]; if (!p.data.navMap) p.onNavTap(); if (typeof p._radarPaint === 'function') p._radarPaint(true); });
      let radar = false;   // 雷达底图是离屏画布异步烘的:等它到了再点,否则 onNavTap 会走大地图分支
      for (let i = 0; i < 15 && !radar; i++) { await sleep(200); radar = await call(() => !!getCurrentPages().slice(-1)[0].data.radarImg); }
      await mp.evaluate((r) => { const p = getCurrentPages().slice(-1)[0]; if (r) p.onNavTap(); else if (p.openMapPopup) p.openMapPopup(); }, radar);
      await sleep(600);   // openMapPopup 在 _flatImage 回调里才 setData
      const how = await call(() => { const p = getCurrentPages().slice(-1)[0]; return p.data.mapPopup && p.data.mapPopup.show ? '' : 'mapPopup not shown (no flat layout → story map)'; });
      return radar ? how : ['radar image never baked; called openMapPopup directly', how].filter(Boolean).join('; ');
    }
    case 'openBag':      // 原型 openBag = 主题背包(proto-bag,theme-backpack.wxml)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const r = p.openThemeBackpack(); if (r && r.catch) r.catch(() => {}); return p.data.themeBackpackOpen ? '' : 'themeBackpackOpen false'; });
    case 'openFinale':   // 与 _shot_parity.js 同:临时关 isPreview 让 _openFinale 走正式分支,立刻还原
      return call(() => { const p = getCurrentPages().slice(-1)[0]; p.data.isPreview = false; p.data.allDone = true; p.setData({ showFinish: true }); let r; try { r = p._openFinale(false); } finally { p.data.isPreview = true; } return r === false ? '_openFinale returned false (medal screen path)' : ''; });
    default:
      throw new Error('unknown step ' + step);
  }
}

async function shootStates(mp, OUT, env, manifest) {
  const { convert } = require('./_shot_parity.js');
  const extra = Number(env.SETTLE_MS || 0);
  for (const theme of themeKeys(env.THEMES)) {
    const data = convert(THEME_KEYS[theme]);
    if (env.MAP_BASE) data.mapBase = env.MAP_BASE;
    if (env.CITY_BASE) data.cityBase = env.CITY_BASE;
    for (const state of stateList(env.STATES)) {
      await freshPreview(mp, data);
      const notes = [];
      for (const st of STATE_STEPS[state]) { const n = await runStep(mp, st); if (n) notes.push(n); }
      if (extra) await sleep(extra);
      await assertPreview(mp);
      const name = shotName(theme, state);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, theme, state, notes });
      console.log('shot', name, notes.length ? '(' + notes.join('; ') + ')' : '');
    }
  }
}

async function shootGames(mp, OUT, env, manifest) {
  const look = parseLook(env.LOOK);
  const topic = syntheticTopic(look);
  fs.mkdirSync(path.join(OUT, 'games'), { recursive: true });
  const IMG = env.PARITY_IMG_BASE || 'http://127.0.0.1:8765/';
  const hasImg = fs.existsSync(path.join(__dirname, '_fixtures/parity'));
  const img = (n) => (hasImg && fs.existsSync(path.join(__dirname, '_fixtures/parity', n)) ? IMG + n : '');
  for (const key of gameList(env.GAMES)) {
    const kit = kitFor(key, { img });
    for (const phase of phaseList(env.PHASES)) {
      const patch = verdictPatch(key, phase, kit);
      if (patch === null) { manifest.push({ name: gameShotName(look, key, phase), key, phase, notes: ['n/a: no right/wrong in this game'] }); continue; }
      await freshPreview(mp, topic);
      // 先到阅读页(外观 / 章节配色已落),再把 kit 交给整屏玩法外壳 #playKit(index.wxml cy-playkit)
      for (const st of ['startIntro', 'skipFly', 'awaitGate', 'continueGate', ['wait', 1000]]) await runStep(mp, st);
      // 2026-12-08:按原型 modeOf 分档(GAME_MODE=full 可强制回到一律整屏的旧拍法);内嵌档的 kit 放进正文流,不再交给整屏外壳
      const gp = gamePatch(kit, env.GAME_MODE === 'full');
      await mp.evaluate((d) => { const p = getCurrentPages().slice(-1)[0]; p.setData(d); }, gp.data);
      await sleep(900);
      if (phase !== 'start') { await mp.evaluate((pt) => { const p = getCurrentPages().slice(-1)[0]; p.setData({ 'playKit.kit': Object.assign({}, p.data.playKit.kit, pt) }); }, patch); await sleep(1400); }
      await assertPreview(mp);
      const name = gameShotName(look, key, phase);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, key, phase, type: kit.type, present: gp.present, notes: [] });
      console.log('shot', name);
    }
  }
}

async function shootLooks(mp, OUT, env, manifest) {
  fs.mkdirSync(path.join(OUT, 'looks'), { recursive: true });
  const states = parseList(env.STATES).length ? stateList(env.STATES) : ['intro', 'gate', 'read'];
  for (const look of lookMatrix()) {
    for (const state of states) {
      await freshPreview(mp, syntheticTopic(look));
      const notes = [];
      for (const st of STATE_STEPS[state]) { const n = await runStep(mp, st); if (n) notes.push(n); }
      await assertPreview(mp);
      const lookClass = await mp.evaluate(() => getCurrentPages().slice(-1)[0].data.lookClass || '');
      const name = lookShotName(look, state);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, look, state, lookClass, notes });
      console.log('shot', name, lookClass);
    }
  }
}

async function main(env) {
  const mode = env.MODE || 'states';
  plan(env);   // 先校验参数,错了不连 DevTools
  const OUT = path.resolve(env.OUT || path.join(ROOT, '.lane-logs/mp-states'));
  fs.mkdirSync(OUT, { recursive: true });
  const mp = await connect(Number(env.WX_AUTO_PORT || 9451));
  const manifest = [];
  let guard = null;
  try {
    const g = guard = await guardNetwork(mp);
    console.log('siteBaseUrl', g.base || '(empty)', g.mocked ? '→ non-loopback requests blocked' : '(loopback)');
    if (mode === 'states') await shootStates(mp, OUT, env, manifest);
    else if (mode === 'games') await shootGames(mp, OUT, env, manifest);
    else await shootLooks(mp, OUT, env, manifest);
  } finally {
    fs.writeFileSync(path.join(OUT, 'manifest-' + mode + '.json'), JSON.stringify(manifest, null, 1));
    if (guard && guard.mocked) { try { await Promise.all(['request', 'uploadFile', 'downloadFile', 'connectSocket'].map((m) => mp.restoreWxMethod(m))); } catch (e) { /* 断开时 DevTools 自会丢弃 mock */ } }
    await mp.disconnect();
  }
}

if (require.main === module) {
  if (process.argv.includes('--plan')) { plan(process.env).forEach((n) => console.log(n)); process.exit(0); }
  main(process.env).then(() => process.exit(0), (e) => { console.error('FAIL', e && e.stack || e); process.exit(1); });
}
