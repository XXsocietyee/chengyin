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
// 题面文案取自原型 games.js DEMO / moregames.js(2026-12-08 kitsB:挑战 / 决定这几个补上原型的题目,不再落到构造器的默认眉题);★ 不带任何答案字段(answer / correct / pairs / answerOrder 都不给)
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
  barter: ['barter', { title: '用手上的东西换到一张老唱片', items: [{ id: 'cake', name: '一包桂花糕' }, { id: 'key', name: '一把旧钥匙' }, { id: 'stamp', name: '一枚邮票' }, { id: 'disc', name: '老唱片' }, { id: 'map', name: '一张地图' }], start: ['cake'], goals: [{ label: '老唱片', need: 'disc' }], offers: [{ key: '弄堂口的阿婆', give: 'cake', get: 'key' }, { key: '邮政大楼门卫', give: 'key', get: 'stamp' }, { key: '唱片店老板', give: 'stamp', get: 'disc' }, { key: '路过的学生', give: 'cake', get: 'map' }] }],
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
  react: ['reaction', { rounds: 3, kicker: '屏幕一变色就点' }],
  shake: ['ballShake', { goal: 6, kicker: '倾斜手机，让球撞到边缘 6 次' }],
  quiet: ['quietHold', { seconds: 8, kicker: '在弄堂里保持安静 8 秒' }],
  compass: ['compass', { bearing: 90, kicker: '把手机转向黄浦江的方向（东），对准保持 3 秒', holdSeconds: 3 }],
  shout: ['shout', { seconds: 3, kicker: '对着空旷的江面喊一嗓子，连续喊满 3 秒' }],
  countdown: ['countdown', { seconds: 45, kicker: '一盏灯油烧完之前，找到街角的红色邮筒' }],
  stopwatch: ['stopwatch', { targetSeconds: 10, kicker: '心里默数，在第 10 秒停下' }],
  photoCheck: ['photoCheck', { title: '拍下一块写着路名的蓝色路牌', shotNote: '画面里要能看清路名' }],
  check: ['check', { skill: '敏捷', tier: 'medium', successText: '你稳稳翻了过去。', failText: '脚下一滑，再试一次。' }],
  typeIn: ['typeIn', { title: '30 秒内照着打出这一行', target: '梧桐深处有人家', seconds: 30 }],
  coin: ['coinFlip', { kicker: '抛一次：正面向左，反面向右', heads: { label: '正面', action: '往左拐进弄堂' }, tails: { label: '反面', action: '往右沿大路走' } }],
  dice: ['diceRoll', { kicker: '掷到几，就做第几件事', faces: ['拍一扇门', '数梧桐树', '买一杯咖啡', '找一只猫', '读一块门牌', '听一首歌'] }],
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

// 原型试玩用的图:文件名就是原型 web/assets/chapters|covers 下的原名(HARNESS.md 让拷进 _fixtures/parity 的那一批),
// 取原型对比图所在的那条路线(99146):PIC(i) = 第 i % 3 站配图;猜图 = 三站配图 + 封面去重后的前 4 张
const DEMO_PICS = {
  album: ['9914611.jpg', '9914612.jpg', '9914613.jpg', '9914611.jpg'],
  hidden: '9914611.jpg',
  pricePair: ['9914611.jpg', '9914612.jpg', '9914613.jpg', '9914601.jpg'],
};

function kitFor(key, opts) {
  const o = opts || {};
  if (GAME_KEYS.indexOf(key) < 0) throw new Error('unknown game ' + key);
  const img = o.img || (() => '');
  let kit;
  if (VIEW_SEG[key]) {
    const [seg, cfg] = VIEW_SEG[key];
    const { pickPlayKit } = require('../pages/play/utils/playkit-view.js');
    const segVal = Object.assign({}, cfg);
    // 原型 DEMO.album 是 4 张(imgs: [0, 1, 2, 3] → PIC(i) = 这条路线第 i % 3 站的配图);_fixtures/parity 下有几张用几张
    if (key === 'album') segVal.images = DEMO_PICS.album.map(img).filter(Boolean);
    const view = { sessionId: 'harness', version: 1, status: 'RUNNING', config: key === 'album' ? { outcomeRulesVersion: 1 } : {}, playKit: { [seg]: segVal } };
    kit = pickPlayKit(view, new Date());
  } else {
    const P = require('../pages/publish/utils/publish/advanced-game-preview.js');
    const [builder, cfg] = SAMPLE[key];
    const c = JSON.parse(JSON.stringify(cfg));
    if (key === 'hidden') c.imageUrl = img(DEMO_PICS.hidden);
    if (key === 'pricePair') c.items = c.items.map((it, i) => Object.assign({}, it, { imageUrl: img(DEMO_PICS.pricePair[i % 4]) }));
    if (key === 'accusation') {
      kit = P.buildPreviewKit({ qa: Object.assign({ enabled: true }, c), accusation: { enabled: true, suspects: c.options.map((op) => ({ id: op.id, identity: '', testimony: [{ key: 't1', text: '那天傍晚我在弄堂口。' }] })) } }, {});
    } else {
      kit = P._builders[builder](c);
      // 原型 DEMO.check 的 attr: ['敏捷', 2]:掷之前就列着这一条加值(编辑器试玩构造器不带 mods,这里按会话视图的形状补上)
      // 起始态是「还没抛 / 还没掷」:编辑器试玩构造器自带一个演示结果(face / values),留着的话 start 那张拍到的是结果行
      if (key === 'coin') delete kit.face;
      if (key === 'dice') delete kit.values;
      // 原型 KIT.steps 是演示自动走:400ms 后拍到的已经是「600 步 ✓ 走够了 + 继续」;这边把已走步数摆到目标,拍同一态
      if (key === 'steps') kit.steps = kit.goal;
      // 原型 KIT.scan 开局是二维码框 +「扫一扫」,回执(商家那句)扫完才有;题目 = 原型 DEMO.scan.title
      if (key === 'scan') { kit.scanReply = kit.reply; kit.reply = ''; kit.title = '扫一扫店门口的码，老板会回你一句话'; }
      if (key === 'check') { kit.mods = [{ label: '敏捷', value: 2, held: true }]; kit.title = '翻过这道矮墙？'; }   // 题目 = 原型 DEMO.check.title(线上是这一站的名字)
    }
  }
  if (!kit) throw new Error('no kit for ' + key);
  // 相册:会话视图给出的是「玩家补照片」的相册(images 空、要上传);原型 DEMO.album 是翻看作者放的 4 张 —— 把作者图当作要翻的那几张,不出上传入口
  // 组件读 images[i].url(同完成回执的形状),作者图是一串地址,这里包成 { url }
  if (key === 'album') Object.assign(kit, { title: '翻一翻这一路的旧照片', images: (kit.images && kit.images.length) ? kit.images : (kit.authorImages || []).map((url) => ({ url })), completionEnabled: false });
  // 九宫格:编辑器试玩的构造器自带一副「老张咖啡…」示例盘;对比原型要用原型 DEMO.bingo 的题面、地名和已点亮的三格(lit: [0, 1, 4])
  // 逐字猜词:构造器只在给了答案时才排格子(这里按约定不带答案),所以直接摆出原型 DEMO.hangman 的样子 —— 「霞 _ 路」+ 七个候选字;空格里不放字,判定字段一个不带
  if (key === 'hangman') Object.assign(kit, { title: '补出这条老马路的名字', inputMode: 'pool', slots: [{ i: 0, kind: 'PREFILLED', ch: '霞' }, { i: 1, kind: 'BLANK', ch: '' }, { i: 2, kind: 'PREFILLED', ch: '路' }], pool: Array.from('霞飞路淮海南京') });
  // 听歌识曲:有题目音频才出播放器(原型 DEMO.music.audio);地址指向截图素材服务,不放就只是不出声
  if (key === 'music' && !kit.audioUrl) kit.audioUrl = (o.audioBase || 'http://127.0.0.1:8765/') + 'quiz-sijige.mp3';
  // 翻卡:原型开局是四张盖着的牌(DEMO.random.cards 四条任务此刻还没翻出来);线上盖牌数由 drawCount 给,牌面文字服务端翻开才下发
  if (key === 'random') Object.assign(kit, { cards: [], drawCount: 4 });
  if (key === 'bingo') Object.assign(kit, { title: BINGO_DEMO.title, cellSpecs: BINGO_DEMO.cells.map((t) => ({ t, how: '' })), filledPositions: BINGO_DEMO.lit.slice() });
  return Object.assign(kit, { sessionId: kit.sessionId || 'harness', version: kit.version || 1, present: kit.present || 'full', harnessKey: key });
}

/** 玩法怎么摆(原型 games.js modeOf + tryGame;lead FEEDBACK-games-r1 第 1 条):
 *  整屏那批(KIT_FULL)和弹窗那批(KIT_POP)—— 原型先在正文里放一张入口卡、400ms 后自动点开,截到的是打开后的样子 → 交给整屏外壳 #playKit;
 *  其余是阅读页里段落下面的一张内嵌卡 → 在正文末尾补一段 kind:'kit',由故事流里那份 cy-playkit(inline)渲染。
 *  哪一批是哪一批不在这里另写名单:用游玩页真实的 playKitState(story-kit-card.js,与原型 KIT_FULL / KIT_POP 同一张表)。 */
function gameMount(kit) {
  const { playKitState } = require('../pages/play/utils/story-kit-card.js');
  const st = playKitState(null, Object.assign({}, kit, { present: 'inline' }), true, false, false);
  // 拍照类(拍照审核 / 拍照打卡 / 拍物成卡)是盖在故事上的取景层(原型 .pvpop):playKitState 给的就是入口卡 + 自己打开
  const inline = !st.card;
  const k = Object.assign({}, kit, { present: inline ? 'inline' : 'full' });
  return { inline, playKit: Object.assign({}, st, { kit: k, show: !inline, readyForBase: false }) };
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
  if (key === 'coin') return { done: true, finished: true, face: 'HEADS' };       // 「完成」那张:服务端回的那一面
  if (key === 'dice') return { done: true, finished: true, values: [5] };
  if (key === 'scan') return { done: true, finished: true, reply: k.scanReply || k.reply || '' };   // 「完成」那张:服务端比对通过后回的那句
  if (NO_VERDICT.indexOf(key) >= 0) return { done: true, finished: true, claimed: true, revealed: true, named: true };
  return p;
}

/** 状态机:每个状态从全新预览开始要走的步骤(名字与游玩页真实方法一一对应,见 HARNESS.md) */
const STATE_STEPS = {
  intro: [],
  'fly-mid': ['startIntro', 'awaitFly', ['wait', 3000]],   // 原型 showRoute() +3s:从飞行层出现起算,不含出发前收起的 READ_RISE_MS
  'fly-end': ['startIntro', 'awaitFly', ['wait', 10000]],
  gate: ['startIntro', 'skipFly', 'awaitGate', ['wait', 3000]],
  read: ['startIntro', 'skipFly', 'awaitGate', 'continueGate', 'previewFix', 'settleRead', ['wait', 600]],   // proto/read-r7:等章首入场走完再拍(原型 intro.js 入场约 2.6s);r7 拍在半路 → 正文低 60px、路线清单没淡入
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
  STATES, THEME_KEYS, KIT_GROUPS, GAME_KEYS, PHASES, STATE_STEPS, NO_VERDICT,
  parseList, themeKeys, stateList, gameList, phaseList, shotName, gameShotName, lookShotName, lookSlug,
  parseLook, lookMatrix, isLoopback, syntheticTopic, kitFor, gameMount, waitRuntime, verdictPatch, plan, mapsTable, main: (env) => main(env),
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

/** 刚启动的开发者工具:逻辑层还没装好 wx.request / App 就去 mock 会抛「wx.request not exists」,整轮全挂(games-r5)。等到两样都在再往下走。 */
async function waitRuntime(mp, opts) {
  const o = opts || {};
  const tries = o.tries || 60;
  for (let i = 0; i < tries; i++) {
    let ok = false;
    try { ok = await mp.evaluate(() => typeof wx !== 'undefined' && typeof wx.request === 'function' && typeof getApp === 'function' && !!getApp()); } catch (e) { ok = false; }
    if (ok) return true;
    await (o.sleep || sleep)(o.gapMs || 500);
  }
  throw new Error('mini-program runtime not ready: wx.request / getApp() still missing after ' + tries + ' tries');
}

/**
 * MAP_BASE 下的烘图清单(<id>.json)由 Node 这边先取好,交给 wx.request 的 mock 直接回 200。
 * r7 gates:开发者工具默认校验合法域名(project.config.json 没关 urlCheck),wx.request 打 http://127.0.0.1:8765 直接 fail,
 * 页面退到「站点现算布局」(intro 读 1.46 公里而不是清单的 1.77)、routeFly.img 为空。图片不校验域名,所以照片能出、清单出不来。
 */
async function mapsTable(base, ids, get) {
  const out = {};
  if (!base) return out;
  for (const id of ids) {
    const url = base + id + '.json';
    try { const m = await get(url); if (m && Array.isArray(m.path)) out[url] = m; } catch (e) { /* 清单取不到:页面照常退到现算布局 */ }
  }
  return out;
}

/** 生产护栏:基址非回环 → 只放行回环请求;返回读到的基址。maps = mapsTable() 的结果,命中的请求直接回清单 */
async function guardNetwork(mp, maps) {
  await waitRuntime(mp);
  const base = await mp.evaluate(() => { const a = getApp(); return (a && a.globalData && a.globalData.siteBaseUrl) || ''; });
  const block = !isLoopback(base);
  const table = maps && Object.keys(maps).length ? maps : null;
  if (!block && !table) return { base, mocked: false };
  for (const m of (block ? ['request', 'uploadFile', 'downloadFile', 'connectSocket'] : ['request'])) {
    await mp.mockWxMethod(m, function (options, tbl, blockAll) {
      const u = String((options && options.url) || '');
      const hit = tbl && tbl[u];
      if (hit) {   // 在逻辑层里重新过一遍 JSON:evaluate / mock 递进来的数组不是本运行环境的 Array
        const res = { statusCode: 200, data: JSON.parse(JSON.stringify(hit)), header: {}, errMsg: 'request:ok' };
        setTimeout(() => { if (options && options.success) options.success(res); if (options && options.complete) options.complete(res); }, 0);
        return { abort() {}, onHeadersReceived() {}, offHeadersReceived() {} };
      }
      if (!blockAll) return this.origin(options);
      const loop = /^(?:https?|wss?):\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?:[:/?#]|$)/i.test(u);
      if (loop) return this.origin(options);
      const res = { errMsg: 'harness:fail non-loopback blocked ' + u.slice(0, 80) };
      setTimeout(() => { if (options && options.fail) options.fail(res); if (options && options.complete) options.complete(res); }, 0);
      return { abort() {}, onProgressUpdate() {}, offProgressUpdate() {}, onHeadersReceived() {}, offHeadersReceived() {}, onOpen() {}, onClose() {}, onError() {}, onMessage() {}, send() {}, close() {} };
    }, m === 'request' ? table : null, block);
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
    case 'settleRead':   // 章首入场(chEnter hold→arm→on→go→'')走完、正文回到原位
      for (let i = 0; i < 40; i++) {
        if (await call(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p.data.chapterFull && !p.data.chEnter); })) return '';
        await sleep(100);
      }
      return 'chapter entrance never settled';
    case 'previewFix':   // 预览屏蔽了 GPS:给一个离下一站约 200 米的玩家位置,让罗盘下的距离按真实 _distText 出字(原型 hud.update 的「210 米」)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const n = p.data.nextNode; if (!n || !n.lat || !n.lng) return 'no next stop with coordinates';
        p._loc = { latitude: Number(n.lat) - 0.0018, longitude: Number(n.lng), accuracy: 10 }; p.setData({ storyDistText: p._distText(n) }); if (typeof p._flowSync === 'function') p._flowSync(); return ''; });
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
      const mount = gameMount(kit);
      await mp.evaluate((pk, inline) => {
        const p = getCurrentPages().slice(-1)[0];
        /* ★ 在小程序逻辑层里把参数重新过一遍 JSON(2026-12-08 games-r3:所有玩法的列表都是空的 —— 选项 / 行 / 地名 / 音轨一条不出,题目和按钮却在)。
           evaluate 的参数是开发者工具那一侧反序列化后递进来的,数组不是逻辑层这个运行环境自己的 Array;
           组件属性声明的是 type: Array,这种「外来数组」过不了类型校验,落回缺省的 [] —— 标量和对象不受影响,所以只丢列表。
           线上的 kit 来自 wx.request,在逻辑层里解析,没有这个问题。 */
        pk = JSON.parse(JSON.stringify(pk));
        const d = { playKit: pk };
        if (inline) {
          // 内嵌:正文末尾补一段玩法块(与 index.js 生成的 { kind: 'kit', nodeId, mood } 同形),并滚到它(原型 rd.scrollTo(card.offsetTop - 220))
          const paras = (p.data.chapterParas || []).filter((x) => x.kind !== 'kit');
          const last = paras[paras.length - 1] || {};
          d.chapterParas = paras.concat([{ kind: 'kit', nodeId: 'harness', i: paras.length, mood: last.mood || '' }]);
          d.chapterGameAnchor = 'chapter-kit-harness';
        }
        p.setData(d);
      }, mount.playKit, mount.inline);
      await sleep(900);
      // 与线上一致(index.js 铺内嵌玩法块那段):第一次对准时上方段落还在入场重排,落定后再对准一次(先清空再设,同值不会再滚)
      if (mount.inline) { await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; p.setData({ chapterGameAnchor: '' }, () => p.setData({ chapterGameAnchor: 'chapter-kit-harness' })); }); await sleep(700); }
      if (phase !== 'start') { await mp.evaluate((pt) => { const p = getCurrentPages().slice(-1)[0]; p.setData({ 'playKit.kit': JSON.parse(JSON.stringify(Object.assign({}, p.data.playKit.kit, pt))) }); }, patch); await sleep(1400); }
      await assertPreview(mp);
      const name = gameShotName(look, key, phase);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, key, phase, type: kit.type, mount: mount.inline ? 'inline' : 'full', notes: [] });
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
    const { convert } = require('./_shot_parity.js');
    const ids = mode === 'states' ? themeKeys(env.THEMES).map((t) => convert(THEME_KEYS[t]).topicId) : [];
    const maps = await mapsTable(env.MAP_BASE, ids, (u) => fetch(u).then((r) => (r.ok ? r.json() : null)));
    console.log('map manifests served to wx.request:', Object.keys(maps).length + '/' + ids.length, env.MAP_BASE || '(no MAP_BASE)');
    const g = guard = await guardNetwork(mp, maps);
    console.log('siteBaseUrl', g.base || '(empty)', g.mocked ? '→ requests mocked (non-loopback blocked unless loopback base; map manifests served)' : '(loopback)');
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
