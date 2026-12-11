// 原型对齐 harness(2026-12-08,dev-only,不进包:scripts/_* 在 packOptions 外,根 .gitignore 单独放行本文件)。
// 一条命令在微信开发者工具里把「原型的每个状态」拍成与 docs/handoff/proto-parity-1208/shots/proto/ 同名的截图,
// 再交给 _pixdiff_batch.py 出像素差表。只调游玩页真实方法,不改业务代码。
//
// ── 前置 ──────────────────────────────────────────────────────────────────────────
//   · Mac 上装好微信开发者工具,并打开「设置 → 安全 → 服务端口」;cli 路径默认同 _shot_parity.js(可用 WX_CLI 改)。
//   · npm i -D miniprogram-automator 不在依赖里:`npm i --no-save miniprogram-automator` 或 NODE_PATH 指向已装的那份。
//   · 可选:章节配图 / 封面(同 _shot_parity.js:原型 web/assets/covers|chapters/*.jpg → scripts/_fixtures/parity/,
//     在那里 `python3 -m http.server 8765 --bind 127.0.0.1`);开场飞行底图同 _mp2.js 的 MAP_BASE / CITY_BASE。
//   · 开场飞越视频:FLY_BASE=http://127.0.0.1:8765/oss/fly/(<topicId>-<外观>.mp4 / .jpg,缺了用 -default);片子 8–14s,fly-end 要等片子播完。
//     DevTools「详情 → 本地设置」勾「不校验合法域名」。
//
// ── 用法(都在 chengyinhub-xcx/ 下跑)──────────────────────────────────────────────
//   WX_AUTO_PORT=9451 OUT=/tmp/mp node scripts/_shot_states.js                 # 5 主题 × 9 状态 → OUT/<theme>-<state>.png
//   THEMES=yimao,chidao STATES=intro,gate node scripts/_shot_states.js          # 只拍子集
//   STATES=proto node scripts/_shot_states.js                                   # 原型全部状态函数里小程序有对应的 27 个(名字 = 原型函数名,见 STATES-MAP.md)
//   STATES=all node scripts/_shot_states.js                                     # 9 个核心状态 + proto
//   node scripts/_proto_states.js                                               # 云端 / 本机出原型参考图(playwright,同名)
//   MODE=games LOOK=PAPER/YELLOW GAMES=qaPick,sort node scripts/_shot_states.js # 44 玩法 × start/correct/wrong → OUT/games/<look>-<key>-<phase>.png
//   MODE=looks STATES=read,tools node scripts/_shot_states.js                   # 合成玩家主题 × 4 外观 × 5 配色 → OUT/looks/<style>-<palette>-<state>.png
//   MODE=resume node scripts/_shot_states.js                                   # STORY-FLOW 1211 回头客:4 章路线停在第 3 章 → OUT/resume/chidao-resume3 / -resume3top / -resume3pick.png(也可 STATES=resume3,resume3top,resume3pick)
//   MODE=flow THEMES=yimao node scripts/_shot_states.js                         # 读 → 解锁 → 玩 → 判定 → 继续 → 往回滚,一条路 9 帧 → OUT/flow/<theme>-<nn>-<step>.png(FLOW.md)
//   MODE=looks LOOK=PAPER PAL=RED STATES=read node scripts/_shot_states.js       # 只拍一种外观 × 子类(LOOK=PAPER/RED 同义;FONT=KAI 加字体 → looks/paper-red-kai-read.png)
//   MODE=sheet LOOK=CYBER ADV=1 node scripts/_shot_states.js                    # 发布页「画面风格」面板本身(按 look 预置后打开,ADV=1 展开高级)→ OUT/sheet/<style>-<palette>.png
//   MODE=xmas node scripts/_shot_states.js                                     # 圣诞颂歌收尾页 + 圣诞抽奖照片卡 × 9 / 16 / 30 张 → OUT/xm-finale.png、xm-pop.png(对 xmas-end/xm-finale.png / xm-pop.png)、xm-*-16、xm-*-30
//   MODE=xmas XMAS_PHOTOS=16,25,30 STATES=xm-pop XMAS_END_BASE=http://127.0.0.1:8765/xmas-end/ node scripts/_shot_states.js
//                                                                               # 换照片张数看 4 / 5 列和「超过 25 取最近 25」→ OUT/xm-pop-16.png …;素材走本机
//   node scripts/_shot_states.js --plan                                         # 不连 DevTools,只打印将要拍的文件清单(自检用)
//   MOTION_SCALE=10 MODE=frames STATES=tools,charCard FRAMES=40 FRAME_MS=150 node scripts/_shot_states.js
//                                                                               # 慢放逐帧:触发状态后每 FRAME_MS 拍一帧 → OUT/frames/<theme>-<state>/f000.png …
//   python3 scripts/_pixdiff_batch.py --proto ../docs/handoff/proto-parity-1208/shots/proto --mp /tmp/mp --out /tmp/mp/diff
//
// ── 环境变量 ─────────────────────────────────────────────────────────────────────
//   WX_AUTO_PORT 自动化端口(默认 9451) · OUT 输出目录(默认 <repo>/.lane-logs/mp-states) · THEMES 主题键或中文名,逗号分隔
//   STATES 状态名,逗号分隔(默认 9 个核心状态;proto / all 见上) · MODE states|games|looks|frames|sheet|flow · LOOK 玩法模式的外观 STYLE/PALETTE(默认 STARDUST/DEFAULT);
//   looks / sheet 模式里 LOOK=STYLE 或 STYLE/PALETTE、PAL=PALETTE、FONT=HAND|SONG|KAI|HEI|BOLD 过滤 4×5 矩阵(不给 = 全部 20 种)
//   GAMES 玩法键子集(原型 KIT_GROUPS 键) · PHASES start,correct,wrong 子集 · WX_CLI DevTools cli 路径
//   SETTLE_MS 每个状态拍前额外等待(默认 0)
//   XMAS_END_BASE 圣诞颂歌收尾素材基址(默认 OSS upload/xfer-20261207/xmas-end/;写进 getApp().globalData.xmasEndBase,同 MAP_BASE 的用法)
//   XMAS_PHOTOS  xmas 模式抽奖卡的照片张数,逗号分隔(默认 9,16,30;9 张时文件名不带张数) · PHOTO_BASE 照片基址(默认 OSS 上的圣诞树照片 upload/xfer-20261207/xmas/img/)
//   MOTION_SCALE 慢放倍数(默认 1;0.1–50):写 getApp().globalData.motionScale,所有接了 utils/motion-scale.js 的时长 × 它。
//                frames 模式只在「触发步」之前才设(前面的开场 / 章门照原速走完),拍完还原为 1
//   FRAMES 逐帧模式拍几帧(默认 24,1–400) · FRAME_MS 帧间隔(默认 100ms;DevTools 截一张约 150–400ms,实际时刻记进 manifest 的 atMs)
//
// ── 守卫(scripts/_shot_guard.js,默认开)─────────────────────────────────────────────
//   每拍一张,在逻辑层量一遍当前页面 + 全部组件(静态读 WXML 得出选择器,automator 的 $$ 一层层进组件),结束写 OUT/guard.json 并打印
//   `GUARD <n> issues (...)`。每条 issue 带 rule / kind / state / look / selector 和数字(盒子、差值、阈值)。查的是:
//     1 row-mismatch 同行相邻按钮高度 / 中线差 > GUARD_TOL(默认 2px)  2 off-viewport / nav-overlap(状态栏、胶囊)/ home-band / marker-sunk(0×0 锚点上的标记下沉)
//     3 text-clipped / title-truncated(scrollWidth > 宽度)  4 open-empty-list(弹窗开着、页面数组非空、组件属性空或 0 行)
//     5 array-prop-dotted-path(静态全仓,出现即报;单测同一套,零例外)
//     6 verdict-same(MODE=games 同一玩法 correct / wrong 终帧反馈区像素差 ≤ GUARD_DIFF,默认 0.01)  7 pop-no-motion(MOTION_SCALE>1 的 frames 模式第 0、1 帧弹窗一样)
//   一张图一个盒子都没量到 = GUARD FAIL,整轮退出码 1。GUARD=0 关 · GUARD_IGNORE=子串或 /正则/,逗号分隔
//   只跑静态:node scripts/_shot_guard.js --static · 只量当前屏:node scripts/_shot_guard.js --live <名字> · 调阈值:--diff a.png b.png
//   例:MODE=games GAMES=accusation,qaPick PHASES=correct,wrong node scripts/_shot_states.js && jq '.issues[]|{rule,kind,state,selector}' $OUT/guard.json
//       MOTION_SCALE=10 MODE=frames STATES=charCard FRAMES=4 node scripts/_shot_states.js   # 规则 7
//   单测:node --test tests/unit/shot-guard.test.js(纯规则 + 规则 5 全仓扫描 + 不进包)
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
/** STATES:默认 9 个核心状态;`proto` = 原型全部有对应的状态,`all` = 两者;也可逐个点名(MISSING 的名字会被拒,并说明原型画的是什么) */
function stateList(env) {
  const want = parseList(env);
  const core = STATES.concat(PROTO_STATES.filter((n) => STATES.indexOf(n) < 0));
  const all = core.concat(POP_ONLY);   // 点名时也认 pop-cam-1210 那 4 个;STATES=all 的张数不变
  if (!want.length) return STATES.slice();
  if (want.length === 1 && want[0] === 'pops') return POP_STATES.slice();   // pop-cam-1210:每一个居中弹窗
  if (want.every((w) => MOTION_STATES.indexOf(w) >= 0 || all.indexOf(w) >= 0) && want.some((w) => MOTION_STATES.indexOf(w) >= 0)) {
    return all.concat(MOTION_STATES).filter((x) => want.indexOf(x) >= 0);   // 动效状态(不是原型状态函数)只点名拍,不进 proto / all
  }
  if (want.length === 1 && want[0] === 'proto') return PROTO_STATES.slice();
  if (want.length === 1 && want[0] === 'all') return core;
  const extra = Object.keys(STATE_STEPS).filter((n) => all.indexOf(n) < 0 && !MISSING[n]);   // 只点名时拍的额外状态(look-transitions)
  want.forEach((w) => {
    if (MISSING[w]) throw new Error('state ' + w + ' is MISSING in the mini-program: ' + MISSING[w]);
    if (all.indexOf(w) < 0 && extra.indexOf(w) < 0) throw new Error('unknown state ' + w + ' (known: ' + all.concat(extra).join(',') + ',proto,all,pops)');
  });
  return all.concat(extra).filter((x) => want.indexOf(x) >= 0);
}
/* pop-cam-1210:GAMES=photo = 三个拍照玩法(取景层);GAMES=pops = 玩法里的居中弹窗(岔路弹窗 / 指认确认) */
const GAME_ALIAS = { photo: ['photoCheck', 'qaShot', 'objectCard'], pops: ['branch', 'accusation'] };
const gameList = (env) => { const w = parseList(env); return pickFrom(GAME_KEYS, w.length === 1 && GAME_ALIAS[w[0]] ? GAME_ALIAS[w[0]].join(',') : env, 'game'); };
/** LOOK 可以写多个(逗号隔开),或 LOOK=4 = 四个外观各拍一遍(默认配色) */
function lookList(s) {
  const v = String(s || '').trim();
  if (v === '4') return require('../pages/play/utils/theme-look.js').STYLES.map((x) => parseLook(x.value + '/DEFAULT'));
  const parts = parseList(v);
  return (parts.length ? parts : ['']).map(parseLook);
}
const phaseList = (env) => pickFrom(PHASES, env, 'phase');

/** 截图名:与原型参考图同名(扩展名不同,_pixdiff_batch 按去扩展名的名字配对) */
function shotName(theme, state) { return theme + '-' + state; }
function gameShotName(look, key, phase) { return 'games/' + lookSlug(look) + '-' + key + '-' + phase; }
function lookShotName(look, state) { return 'looks/' + lookSlug(look) + '-' + state; }
function lookSlug(look) { return String(look.style).toLowerCase() + '-' + String(look.palette).toLowerCase() + (look.storyFont ? '-' + String(look.storyFont).toLowerCase() : ''); }
function sheetShotName(look) { return 'sheet/' + lookSlug(look); }

/* ---------- 圣诞颂歌收尾(xmas-end,业主 12-10 定稿)----------
 * xm-finale = 收尾页(xmas-finale 组件 stage done);xm-pop = 其上弹起的圣诞抽奖照片卡。名字与原型 screens.js 的屏 id 同名。
 * 游玩页的 _xmasFinale 在预览里不接管(真实通关才接管),这里直接把同形状的 xmasFinale 模型喂给组件,再调组件自己的 keepCard / openLottery。 */
const XMAS_STATES = ['xm-finale', 'xm-pop'];
// 默认照片 = OSS 上已有的 30 张圣诞树照片(cloud-xmas 清单,公开图片,不是业务接口);PHOTO_BASE 可换成本机 _fixtures/parity
const XMAS_PHOTO_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/img/';
const XMAS_PICS = ['sh-yuyuan.jpg', 'sh-moneyshops.jpg', 'sh-lapie.jpg', 'sh-paulaner.jpg', 'sh-bfc.jpg', 'sh-ifc.jpg', 'sh-pdkerry.jpg', 'sh-grandgateway.jpg', 'hk-starstreet.jpg', 'mo-taipa-houses.jpg',
  'hrb-xicheng.jpg', 'hrb-icesnow.jpg', 'bj-xishiku.jpg', 'bj-skp.jpg', 'bj-universal.jpg', 'bj-rosewood.jpg', 'sz-upperhills.jpg', 'sz-starbucks-uh.jpg', 'sz-mixc-luohu.jpg', 'sz-mixcworld.jpg',
  'sz-k11ecoast.jpg', 'gz-lourdes.jpg', 'gz-whiteswan.jpg', 'cd-ifs.jpg', 'cd-taikooli.jpg', 'cd-pinganqiao.jpg', 'cd-raffles.jpg', 'cd-skp.jpg', 'tj-wanghailou.jpg', 'xa-wuxingjie.jpg'];
function xmasStateList(env) { return pickFrom(XMAS_STATES, env, 'xmas state'); }
function xmasPhotoCounts(env) {
  const l = parseList(env).map(Number);
  if (l.some((n) => !(n >= 0 && n <= 60 && Math.floor(n) === n))) throw new Error('XMAS_PHOTOS must be integers 0–60');
  return l.length ? l : [9, 16, 30];   // lead 12-10:默认就拍 3 / 4 / 5 列(30 张 = 超过 25 取最近 25)
}
function xmasShotName(state, photos) { return state + (photos === 9 ? '' : '-' + photos); }
/** 与 xmas-play.js finaleModel 同形状的收尾模型(原型 xm-finale 的读数:上海 · 7 棵树 · 9 张 · 我的圣诞卡 / 图鉴 7 / 12) */
function xmasFixture(photos, photoBase) {
  const b = photoBase || XMAS_PHOTO_BASE;
  const pics = []; for (let i = 0; i < photos; i++) pics.push(b + XMAS_PICS[i % XMAS_PICS.length] + (i >= XMAS_PICS.length ? '?n=' + i : ''));
  const tiles = ['外滩源', '半岛酒店', '宝格丽酒店', '静安嘉里中心', '浦东嘉里城', '上海万象城', '蟠龙天地'].map((name, i) => ({ key: 'h' + i, name, src: b + XMAS_PICS[i % XMAS_PICS.length], own: i < photos, story: false, badge: '', earned: false, l: 20, span: 0 }));
  return { show: true, runKey: 'harness:xmas-end', no: 'No.27024', code: 'XM27-8K4Q', date: '2026.12.24', city: '上海', cityId: 'sh', route: '北外滩到外滩源 · 江边市集',
    ending: '', endingShort: '', plate: '', prize: null, tiles, cols: 3, rows: 3, got: 7, total: 12, walked: 7, shot: Math.min(photos, 7), earned: [], photos: pics };
}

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

/** looks / sheet 模式的外观子集(theme-settings-1208):LOOK=PAPER 或 PAPER/RED,PAL=RED,FONT=KAI;按 theme-look.js 真枚举校验 */
/** LOOK=4 或逗号列表走 lookList(本 lane 的四外观/多选);其余走 lookSelection(STYLE[/PAL]、PAL、FONT) */
function looksFor(env) {
  const v = String((env || {}).LOOK || '').trim();
  return (v === '4' || v.indexOf(',') >= 0) ? lookList(v) : lookSelection(env);
}
function lookSelection(env) {
  const TL = require('../pages/play/utils/theme-look.js');
  const e = env || {};
  const [st, pa] = String(e.LOOK || '').toUpperCase().split('/');
  const pal = String(e.PAL || pa || '').toUpperCase(), font = String(e.FONT || '').toUpperCase();
  if (st && !TL.STYLES.some((x) => x.value === st)) throw new Error('unknown look style ' + st);
  if (pal && !TL.PALETTES.some((p) => p[0] === pal) && pal !== TL.XMAS) throw new Error('unknown palette ' + pal);
  if (pal === TL.XMAS && st && st !== 'STARDUST') throw new Error('unknown palette ' + pal + ' for ' + st);
  if (font && !TL.STORY_FONTS.some((f) => f[0] === font)) throw new Error('unknown font ' + font);
  const list = pal === TL.XMAS ? [{ style: 'STARDUST', palette: TL.XMAS }]
    : lookMatrix().filter((l) => (!st || l.style === st) && (!pal || l.palette === pal));
  return font ? list.map((l) => Object.assign({}, l, { storyFont: font })) : list;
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
  branch: ['branch', { startStepId: 'a', steps: [{ id: 'a', title: '门楼下的选择', body: '团长在牌楼下停住，回头看你。', options: [{ id: 'o1', label: '跟它进弄堂', next: 'b' }, { id: 'o2', label: '目送它离开', next: 'c' }] }] }],
  blindTaste: ['blindTaste', { title: '闭上眼，尝一口', hint: '先闻，再尝', options: [{ key: 'a', label: '桂花' }, { key: 'b', label: '茉莉' }, { key: 'c', label: '玫瑰' }] }],
  sort: ['sort', { prompt: '按年代从早到晚排好', items: [{ label: '外滩开埠 1843' }, { label: '大世界开业 1917' }, { label: '国际饭店落成 1934' }, { label: '东方明珠落成 1994' }] }],
  match: ['match', { prompt: '把老路名和今天的路名连起来', left: [{ label: '霞飞路' }, { label: '静安寺路' }, { label: '福煦路' }, { label: '贝当路' }], right: [{ label: '淮海中路' }, { label: '南京西路' }, { label: '延安中路' }, { label: '衡山路' }] }],
  classify: ['classify', { prompt: '这些建筑各是什么风格？', bins: [{ label: '石库门' }, { label: '新古典' }, { label: '装饰艺术' }], items: [{ label: '步高里' }, { label: '海关大楼' }, { label: '国际饭店' }, { label: '建业里' }, { label: '和平饭店' }, { label: '汇丰银行' }] }],
  barter: ['barter', { title: '用手上的东西换到一张老唱片', items: [{ id: 'cake', name: '一包桂花糕' }, { id: 'key', name: '一把旧钥匙' }, { id: 'stamp', name: '一枚邮票' }, { id: 'disc', name: '老唱片' }, { id: 'map', name: '一张地图' }], start: ['cake'], goals: [{ label: '老唱片', need: 'disc' }], offers: [{ key: '弄堂口的阿婆', give: 'cake', get: 'key' }, { key: '邮政大楼门卫', give: 'key', get: 'stamp' }, { key: '唱片店老板', give: 'stamp', get: 'disc' }, { key: '路过的学生', give: 'cake', get: 'map' }] }],
  accusation: ['qa', { mode: 'PICK', title: '是谁把信藏进了邮筒？', options: [{ id: 's1', label: '邮差老周' }, { id: 's2', label: '弄堂口的阿婆' }, { id: 's3', label: '唱片店老板' }] }],
  estimate: ['estimate', { title: '国际饭店落成时，它有多少米高？', min: 20, max: 150, unit: '米' }],
  pricePair: ['pricePair', { title: '哪一张是这一章写到的地方？', items: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }] }],   // 服务端 items[{id, name, imageUrl}](ARS 3125-3146)
  hidden: ['hiddenObject', { title: '在图里找到藏起来的猫', imageUrl: '', hotspots: [{ label: '猫' }] }],
  predict: ['predict', { question: '明天下午三点，团长会出现在哪条街？', options: [{ key: 'a', label: '永嘉路' }, { key: 'b', label: '襄阳南路' }, { key: 'c', label: '建国西路' }] }],
  random: ['random', { deckName: '翻一张，完成卡上的任务', cards: [{ text: '找一扇蓝色的门，拍下来' }, { text: '问一位路人：这条路以前叫什么？' }, { text: '在梧桐下站一分钟，听听风' }, { text: '找到一块写着年份的门牌' }] }],
  profile: ['profile', { title: '给自己建一份档案', questions: [{ key: 'code', kind: 'text', label: '你的代号', maxLength: 12 }, { key: 'want', kind: 'text', label: '你最想找回的东西', maxLength: 12 }, { key: 'pace', kind: 'text', label: '你走路快还是慢', maxLength: 12 }] }],   // 服务端题目 {key, label, kind, required:true, maxLength, options?},不下发 placeholder(ARS 3480-3500)
  note: ['note', { title: '给下一个走到这里的人留一句话', presets: ['抬头看屋檐', '慢一点走', '右手边有惊喜', '这里的风很好'] }],
  mixer: ['mixer', { title: '这首老歌里，哪一轨被静音了？', tracks: [{ label: '钢琴' }, { label: '小号' }, { label: '鼓' }, { label: '人声' }] }],
  bingo: ['bingo', {}],
  steps: ['steps', { goal: 600 }],
  react: ['reaction', { rounds: 3, kicker: '屏幕一变色就点', goalMs: 320 }],   // 校验器要求 goalMs(Validator 2972)
  shake: ['ballShake', { goal: 6, kicker: '倾斜手机，让球撞到边缘 6 次' }],
  quiet: ['quietHold', { seconds: 8, kicker: '在弄堂里保持安静 8 秒' }],
  compass: ['compass', { bearing: 90, kicker: '把手机转向黄浦江的方向（东），对准保持 3 秒', holdSeconds: 3 }],
  shout: ['shout', { seconds: 3, kicker: '对着空旷的江面喊一嗓子，连续喊满 3 秒' }],
  countdown: ['countdown', { seconds: 45, kicker: '一盏灯油烧完之前，找到街角的红色邮筒' }],
  stopwatch: ['stopwatch', { targetSeconds: 10, kicker: '心里默数，在第 10 秒停下', toleranceMs: 300 }],   // 校验器要求 toleranceMs(Validator 3071)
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
  compare: ['compare', { prompt: '两条时间线，哪几处对不上？', left: { label: '报纸上', items: [{ id: 'l1', time: '1934', text: '大楼落成' }, { id: 'l2', time: '1937', text: '舞厅停业' }] }, right: { label: '门卫的回忆', items: [{ id: 'r1', time: '1934', text: '大楼落成' }, { id: 'r2', time: '1938', text: '舞厅停业' }] } }],
  musiccorner: ['musicCorner', { title: '治愈音乐角', trackName: '店主的歌单', durationSeconds: 180 }],
  diyname: ['diyName', { title: '给你的作品起个名字', suggestions: ['梧桐信', '慢邮差'], maxLength: 16 }],
  slowtask: ['slowTask', { title: '跨日慢任务', waitDays: 1, started: false, claimed: false, daysLeft: 1 }],   // 服务端恒给 waitDays / started / claimed / daysLeft(ARS 2990-3009)
  silentorder: ['silentOrder', { title: '沉默点单', rule: '不说话，只用手势点一杯咖啡', limitSeconds: 60 }],
  objectCard: ['photoCheck', { title: '拍下一件老物件，做成能转着看的藏品卡', mode: 'CARD', cardTitle: '老物件' }],
  album: ['album', { images: [] }],
};

/* 服务端九格的达成条件,位序即格序(chengyinhub-system BingoCells.CELLS) */
const BINGO_HOW = ['完成第 1 个点', '完成 3 个点', '完成 5 个点', '一天内完成 3 个点', '两天各来一次', '连续两天来', '周末来一次', '完成 8 个点', '中午前完成一次'];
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
    // 服务端开局给作者配图 config.album.images = [{url, line}](ARS 2907);albumKit 把它放进 authorImages,玩家页不渲染 —— 线上开局就是上传态,harness 照实拍
    if (key === 'album') segVal.images = DEMO_PICS.album.map(img).filter(Boolean).map((url) => ({ url, line: '' }));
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
      // 服务端 d20 视图没有 successText / failText / 试玩标记,kicker 只在配置里给了才有(ARS 3055-3066;PKV preview:false)
      if (key === 'd20') { kit.preview = false; kit.kicker = ''; delete kit.successText; delete kit.failText; }
      if (key === 'dice') delete kit.values;
      // 原型 KIT.steps 是演示自动走:400ms 后拍到的已经是「600 步 ✓ 走够了 + 继续」;这边把已走步数摆到目标,拍同一态
      if (key === 'steps') kit.steps = kit.goal;
      // 服务端签到在领取前只给 {signer, sealText, claimedDate, lines: []},不下发签号(ARS 3011-3020)
      if (key === 'dailySign') Object.assign(kit, { lines: [], serialLabel: '', claimed: false, revealed: false });
      // 服务端分支 currentStep.options[{id, label}] → kit {id, t} + stepId + writable(ARS 4183-4200 / PKV)
      if (key === 'branch') Object.assign(kit, { stepId: 'a', writable: true, options: (kit.options || []).map((op, i) => ({ id: 'o' + (i + 1), t: op.t })) });
      // 服务端题目恒 required:true(ARS 3480-3500)
      if (key === 'profile') kit.questions = (kit.questions || []).map((q) => Object.assign({}, q, { required: true }));
      // 原型 KIT.scan 开局是二维码框 +「扫一扫」,回执(商家那句)扫完才有;题目 = 原型 DEMO.scan.title
      if (key === 'scan') { kit.scanReply = kit.reply; kit.reply = ''; delete kit.title; }   // 服务端 scan 段不带题目(ARS 3241-3266),组件退回「扫描这一站的二维码」
      // 服务端 check 视图 {exhausted, checkId, present, skill, tier, mods[{when, value, label, held}], advantage, disadvantage}:没有题目、没有成败文案(落定文案在回执里)
      if (key === 'check') { kit.mods = [{ when: '', label: '敏捷', value: 2, held: true }]; delete kit.title; delete kit.successText; delete kit.failText; }
    }
  }
  if (!kit) throw new Error('no kit for ' + key);
  // 相册:会话视图给出的是「玩家补照片」的相册(images 空、要上传);原型 DEMO.album 是翻看作者放的 4 张 —— 把作者图当作要翻的那几张,不出上传入口
  // 组件读 images[i].url(同完成回执的形状),作者图是一串地址,这里包成 { url }
  // 九宫格:编辑器试玩的构造器自带一副「老张咖啡…」示例盘;对比原型要用原型 DEMO.bingo 的题面、地名和已点亮的三格(lit: [0, 1, 4])
  // 逐字猜词:构造器只在给了答案时才排格子(这里按约定不带答案),所以直接摆出原型 DEMO.hangman 的样子 —— 「霞 _ 路」+ 七个候选字;空格里不放字,判定字段一个不带
  if (key === 'hangman') Object.assign(kit, { title: '补出这条老马路的名字', inputMode: 'pool', slots: [{ i: 0, kind: 'PREFILLED', ch: '霞' }, { i: 1, kind: 'BLANK', ch: '' }, { i: 2, kind: 'PREFILLED', ch: '路' }], pool: Array.from('霞飞路淮海南京') });
  // 听歌识曲:有题目音频才出播放器(原型 DEMO.music.audio);地址指向截图素材服务,不放就只是不出声
  if (key === 'music' && !kit.audioUrl) kit.audioUrl = (o.audioBase || 'http://127.0.0.1:8765/') + 'quiz-sijige.mp3';
  // 翻卡:原型开局是四张盖着的牌(DEMO.random.cards 四条任务此刻还没翻出来);线上盖牌数由 drawCount 给,牌面文字服务端翻开才下发
  if (key === 'random') Object.assign(kit, { cards: [], drawCount: 4 });
  // 服务端九宫格恒给 labels 与内置达成条件 how(PlayBingoServiceImpl 133-139 / BingoCells 66-74);奖励只在配置给了才有
  if (key === 'bingo') Object.assign(kit, { title: BINGO_DEMO.title, labels: BINGO_DEMO.cells.slice(), cellSpecs: BINGO_DEMO.cells.map((t, i) => ({ t, how: BINGO_HOW[i] })), filledPositions: BINGO_DEMO.lit.slice(), lineReward: '', fullReward: '' });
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
// 原型里没有判错这一态的玩法(games.js:181 / :193 / :199 只有 api.ok):wrong 记 n/a,不拍(VERDICT 1210-4)
const NO_WRONG = ['compass', 'shake', 'shout'];
/** 判完的样子 = 服务端回包把这些字段写回 kit(与 playkit-view 产出的字段同名);组件内部状态不在这里伪造 */
function verdictPatch(key, phase, kit) {
  if (phase === 'start') return {};
  const k = kit || {};
  if (phase === 'wrong' && (NO_VERDICT.indexOf(key) >= 0 || NO_WRONG.indexOf(key) >= 0)) return null;
  const ok = phase === 'correct';
  const p = ok
    ? { attempts: 1, finished: true, passed: true, lastCorrect: true, solved: true, done: true }
    : { attempts: 1, finished: false, passed: false, lastCorrect: false, failureSeq: 1, feedback: '不对，再想想。', lastFeedback: '不对，再想想。' };
  // 逐字猜词 / 限时打字:判错那句在 kit.wrongFeedback(PKV 由 lastFeedback 映射;派发器只绑 wrong-feedback)
  if (!ok && (k.type === 'hangman' || k.type === 'typein')) p.wrongFeedback = '不对，再想想。';
  if (k.type === 'qa' && k.mode === 'pick' && (k.options || []).length) p.lastOptionId = k.options[ok ? 0 : 1].id;
  if (k.type === 'qa' && k.mode === 'pick' && ok) p.answerId = k.options[0].id;
  // 线上 OUTCOME_LABEL.SOLVED = 正常结案,terminal / screen 由 accusation.result 推出(playkit-questo 168-232)
  if (k.type === 'accusation') Object.assign(p, ok ? { outcome: 'SOLVED', outcomeLabel: '正常结案', terminal: true, screen: [] } : { wrongAttempt: true, retryNote: '证词对不上，再看看' });
  if (k.type === 'journeycheck') p.receipt = { rolled: true, tier: k.tier || 'medium', dc: 13, dice: [ok ? 17 : 4], kept: ok ? 17 : 4, total: ok ? 17 : 4, success: ok, nat: '', rerolled: false, settled: false, text: '', failCostLabel: '', hp: null, luck: null, exhausted: false, mods: [] };
  if (k.type === 'diceroll' && k.mode === 'd20') p.result = { values: [ok ? 15 : 3], kept: ok ? 15 : 3, total: (ok ? 15 : 3) + (k.modifier || 0), success: ok, text: '', sandbox: true, modifierSource: 'TEMPLATE_FIXED' };   // 服务端 d20 回执不带成败文案
  // VERDICT 1210-4:补上各玩法自己画判定要读的那个回执字段,harness 拍到的是玩法自己的 ✓ / ✗,不是开局
  // 服务端档位只有 HIT / CLOSE / MISS(AdvancedActionJudgement 599);交过就带 guess;locked 不是 kit 字段
  if (k.type === 'estimate') Object.assign(p, ok ? { submitted: true, tier: 'HIT', guess: 84, answer: 84 } : { submitted: false, tier: 'MISS', guess: 60 });
  // 原型 DEMO.hangman 的答案「补全了：霞飞路」;服务端判对后空格改成 FILLED(HangmanGameplay.projection 640-672)
  if (k.type === 'hangman' && ok) Object.assign(p, { display: '霞飞路', slots: (k.slots || []).map((sl) => (sl.kind === 'BLANK' ? { i: sl.i, kind: 'FILLED', ch: '飞' } : sl)) });
  if (k.type === 'pricepair' && (k.items || []).length > 1) p.lastPickId = k.items[ok ? 0 : 1].id;
  if (k.type === 'blindtaste' && ok && (k.options || []).length) Object.assign(p, { selectedKey: k.options[0].key, locked: true });
  // 落定文案来自掷骰 / 结算回执(服务端),不在 kit 上
  if (k.type === 'journeycheck' && p.receipt) Object.assign(p.receipt, { settled: true, text: ok ? '你稳稳翻了过去。' : '脚下一滑，再试一次。' });
  // 找东西:服务端给 foundIds / missCount,PKV 映射成 targets[].found / used(ARS 3099-3121;没有 passed)
  if (k.type === 'hidden') { if (ok) { delete p.passed; delete p.solved; } Object.assign(p, ok ? { targets: (k.targets || []).map((t) => Object.assign({}, t, { found: true })) } : { used: 1 }); }
  // 混音:服务端恒给 lastTrackId(ARS 3415),组件靠它标行、写「听出 …」
  if (k.type === 'mixer' && (k.tracks || []).length > 1) p.lastTrackId = k.tracks[ok ? 0 : 1].id;
  // 时间轴对照 / 排序:服务端带回上一次交的标法 / 顺序,组件按它重摆
  if (k.type === 'compare') p.lastMarked = [((k.right || {}).items || []).slice(-1)[0] ? k.right.items.slice(-1)[0].id : ''].filter(Boolean);
  if (k.type === 'sort') p.lastOrder = ok ? (k.items || []).map((it) => it.id).sort() : (k.items || []).map((it) => it.id);   // 判对 = 按题面顺序 i0…(构造器按配置顺序编号);判错 = 开局打乱的那一排原样交
  if (key === 'coin') return { done: true, finished: true, face: 'HEADS' };       // 「完成」那张:服务端回的那一面
  if (key === 'dice') return { done: true, finished: true, values: [5] };
  if (key === 'scan') return { done: true, finished: true, reply: k.scanReply || k.reply || '' };   // 「完成」那张:服务端比对通过后回的那句
  if (key === 'predict' && (k.options || []).length) return { done: true, finished: true, myOptionKey: k.options[0].key };   // 「完成」= 服务端记下了本人选的那一项
  const done = { done: true, finished: true, claimed: true, revealed: true, named: true };
  // 完成态的内容按服务端回包补齐(ARS 3436-3451 / PKV),不让完成帧空着
  if (key === 'random') return Object.assign(done, { drawn: [{ id: 'c1', label: '找一扇蓝色的门，拍下来', content: '' }], remaining: Math.max(0, (k.drawCount || 4) - 1) });
  if (key === 'diyname') return Object.assign(done, { value: (k.suggestions || [])[0] || '梧桐信' });
  if (key === 'slowtask') return Object.assign(done, { started: true, daysLeft: 0, unlockText: '昨天种下的那句话，今天长出了回音。' });
  if (key === 'note') return Object.assign(done, { mine: (k.presets || [])[0] || '慢一点走' });
  if (key === 'dailySign') return Object.assign(done, { lines: ['今日宜慢行'] });
  if (key === 'album') return Object.assign(done, { images: DEMO_PICS.album.slice(0, 2).map((n) => ({ url: (process.env.PARITY_IMG_BASE || 'http://127.0.0.1:8765/') + n })) });
  if (NO_VERDICT.indexOf(key) >= 0) return done;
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

/* ---------- 原型全部 UI 状态函数(proto/harness-r7,2026-12-09)----------
 * 原型 mp.html 暴露的每个状态函数(showHome … toast)在小程序里的对应:状态名 = 原型函数名,
 * 与 scripts/_proto_states.js 拍的 proto/<theme>-<fn>.png 逐字同名,_pixdiff_batch.py 按名字配对。
 * 对照表(含 file:line)见 docs/handoff/proto-parity-1208/STATES-MAP.md。
 * 默认 STATES 仍是上面 9 个;STATES=proto 拍下面全部有对应的,STATES=all = 9 + proto。 */
const R = ['startIntro', 'skipFly', 'awaitGate', 'continueGate', 'previewFix', 'settleRead', ['wait', 600]];   // = read
const PROTO_STEPS = {
  showBrief: [],                                                                            // = intro(出发前)
  greet: [['call', 'openBriefGreet'], ['await', 'briefGreet.show'], ['wait', 900]],         // play-fly.js openBriefGreet;proto-pop 入场 ~400ms
  leaveConfirm: R.concat([['call', 'openLeaveConfirm'], ['await', 'leavePop.show'], ['wait', 900]]),
  lightbox: R.concat(['openHero', ['await', 'heroBox.on', 4000], ['wait', 900]]),           // play-look.js openHeroPic:等图载入后 spring 落定
  endCard: R.concat(['toNextChapter', ['await', 'chapterGate.show', 6000], ['wait', 3000]]),  // 部分:小程序是下一章章门里的「第 N 章完成」,不是正文里的卡
  leaveChapter: R.concat(['toNextChapter', 'awaitLeg', ['wait', 1600]]),                     // 第二章起的路段骑行(_beginChapterLeg → route-fly 路线卡)
  chEnd: R.concat(['toNextChapter']),   // 章末溶解(utils/chapter-dissolve.js):toNextChapter 在溶解开始那一刻返回,MODE=frames 从字开始散拍起
  introCard: ['startIntro', 'awaitFly', ['await', 'routeFly.show'], ['wait', 10000]],       // = fly-end(路线卡在飞完后居中出现)
  themeOpening: ['startIntro', 'awaitFly', ['wait', 3000]],                                 // = fly-mid
  nextCard: R.concat(['scrollGame', ['wait', 1200]]),                                       // 部分:正文里的玩法入口(chfull__game-cue),没有地图条 / 到了，开始 / 怎么走
  openStop: R.concat(['openStopSheet', ['await', 'sheet.show'], ['wait', 900]]),           // 站点详情半屏(openSheet)
  arrive: R.concat(['startFirstGame', ['wait', 1600]]),                                     // 到站即开玩法(预览里 arrive() 会直接记完成,所以走 startStoryGame/startGame)
  challenge: R.concat(['startFirstGame', ['wait', 1600]]),
  hintLink: R.concat(['startHintGame', ['await', 'canHint', 3000], ['wait', 900]]),         // gp2「看提示（1/2）」:要 _shot_parity 给 hint1(本 PR 修了键名)
  hintPop: R.concat(['hintFixture', ['await', 'helpPanel.show'], ['wait', 900]]),   // proto/pop-r7b:原型 hintPop = 提示阶梯弹窗(play-help.wxml proto-pop);预览不读 /api/play/help,由 hintFixture 喂三层再走真 openHelpPanel
  doneView: R.concat(['completeOne', ['wait', 2600], 'openDoneSheet', ['await', 'sheet.show'], ['wait', 900]]),
  cast: R.concat(['castFixture', ['call', 'openCastBill'], ['await', 'cast.bill.show'], ['wait', 900]]),
  cluesList: R.concat([['call', 'openClueDrawer'], ['await', 'clueDrawer.show'], ['wait', 900]]),   // 线索册:新开局为空,与原型新开局「完成站点后…」同态
  evidence: R.concat([['call', 'openEvidenceCards'], ['await', 'evidence.show'], ['wait', 900]]),
  rewards: R.concat([['call', 'openJourneyRewards'], ['await', 'journeyRewards.show'], ['wait', 900]]),   // 预览不读奖励接口,按站点列出(proto-sheets)
  record: R.concat([['call', 'openPSheet', 'record'], ['await', 'pSheet'], ['wait', 900]]),
  settings: R.concat(['openTools', ['wait', 600], 'openSettings', ['wait', 900]]),         // 工具卡 →「设置」:工具卡收回,设置卡单独长出
  rewardCard: R.concat(['rewardFixture', ['wait', 1400]]),   // 原型 rewardCard(ITEMS.cake):不走完站(计数仍 0/N),只出「获得 桂花糕」小卡
  charCard: R.concat(['charFixture', ['await', 'charOv.show'], ['wait', 900]]),
  recapSheet: R.concat([['call', 'openPSheet', 'recap'], ['await', 'pSheet'], ['wait', 900]]),   // 原型 recapSheet() 也直接开在正文上
  shareCard: R.concat([['call', 'openPSheet', 'share'], ['await', 'pSheet'], ['wait', 900]]),
  hintsList: R.concat([['call', 'openPSheet', 'hints'], ['await', 'pSheet'], ['wait', 900]]),
  openWalk: R.concat([['call', 'openWalk'], ['await', 'walk.show'], ['wait', 1200]]),
  toast: R.concat(['toast', ['wait', 500]]),
};
const POP_STEPS = {
  /* pop-cam-1210:原型没有同名状态函数的居中弹窗(都落在 .popw / .gpopw 那一条居中规矩上),只在 STATES=pops 或点名时拍 */
  chapters: R.concat(['chapterPick', ['await', 'chapterPick.show'], ['wait', 900]]),        // 切换章节(proto-pop list)
  kitStart: R.concat(['kitStartFixture', ['await', 'kitStart.show'], ['wait', 900]]),       // 玩法开始弹窗(.lk-popwrap)
  storyTasks: R.concat([['call', 'openStoryTasks'], ['await', 'storyTasks.show'], ['wait', 900]]),   // 延伸任务(.lk-popwrap)
  confirm: R.concat(['confirmFixture', ['wait', 900]]),                                      // 普通确认框(modal-host → proto-pop)
};
/** 每一个居中弹窗(STATES=pops):原型有同名函数的 5 个 + 上面 4 个 */
const POP_STATES = ['greet', 'leaveConfirm', 'hintPop', 'charCard', 'introCard', 'chapters', 'kitStart', 'storyTasks', 'confirm'];
const POP_ONLY = ['chapters', 'kitStart', 'storyTasks', 'confirm'];
/* ---------- MODE=flow(proto/flow-1210):读 → 解锁 → 玩 → 判定 → 继续 → 往回滚,一条路走到底 ----------
 * 与上面各状态不同:整条只开一次预览,中间不重来,每一步拍一帧 → OUT/flow/<theme>-<nn>-<step>.png。
 * 看的是衔接(有没有换屏 / 闪 / 丢滚动位置),所以每帧还把正文的 scrollTop、段数、是否被藏起来记进 manifest。
 * 原型同一条路的参考帧:docs/handoff/proto-parity-1208/flow/proto-*.jpg;逐步对照见 FLOW.md。 */
const FLOW_SEQ = [
  ['read', R],                                                                                   // 章首,入场走完
  ['unlock', ['scrollGame', ['wait', 1200]]],                                                    // 往下读到站卡(原型 proto-02-card)
  ['play-open', ['startFirstGame', ['wait', 300]]],                                              // 刚点开的那一瞬:正文不该被藏起来 / 盖住
  ['play', [['await', 'playKit.kit', 6000], ['wait', 1600]]],                                    // 玩法长在卡下面(原型 proto-06 / 07)
  ['verdict', ['flowVerdict', ['wait', 1600]]],                                                  // 判定通过(原型 proto-09-right / 09b-collapsed)
  ['continue-open', ['completeOne', ['wait', 300]]],                                             // 刚继续的那一瞬:正文不该闪 / 重排
  ['continue', [['wait', 2600]]],                                                                // 下一段露出并往下带(原型 proto-10c)
  ['back', ['scrollBack', ['wait', 1200]]],                                                      // 往回滚:前面的正文 + 带结果的站卡(原型 proto-11-back)
  ['tap-done', ['tapDone', ['wait', 500]]],                                                      // 点完成的卡:「站名 · 结果」(原型 proto-12-tapdone)
];
function flowShotName(theme, i, step) { return 'flow/' + theme + '-' + String(i + 1).padStart(2, '0') + '-' + step; }


/* ===================== STORY-FLOW 1211:回头客(非预览)三张 —— MODE=resume ===================== */
// 4 章路线(迟到情书:4 章 11 站),服务端进度在第 3 章:第 1、2 章全部完成(带揭晓答案),第 3 章完成一站。
// 以回头客身份打开(不是 preview=1):getApp().sendRequest 被换成只回本夹具的桩(/api/play/nodes → 夹具,其余 404),
// getUserID 固定为 RESUME_MEMBER,本局续玩存档(storyResume:开场 / 章门 / 读到哪 / 一次性动效 / 你的答案)预先写好。
//   resume3      开页落点:第 3 章读到的地方(不是第 1 章)
//   resume3top   同一页滚到最顶:第 1 章(完成卡「第 N 站 · 已完成」+ 你的答案 / 答案)
//   resume3pick  同一页点「切换章节 → 第一章」:流里滚到第 1 章章名,不重开
const RESUME_STATES = ['resume3', 'resume3top', 'resume3pick'];
const RESUME_MEMBER = '9001';
const RESUME_RUN = '77001';
function resumeStateList(env) { return pickFrom(RESUME_STATES, env, 'resume state'); }
function resumeShotName(theme, state) { return 'resume/' + theme + '-' + state; }
/** 都是回头客三张时 MODE=states 也按 resume 走(STATES=resume3 直接可用) */
function isResumeRequest(env) { const want = parseList(env.STATES); return env.MODE === 'resume' || (!!want.length && want.every((s) => RESUME_STATES.indexOf(s) >= 0)); }
/** /api/play/nodes 回包:章序按 sortId;第 1、2 章全完成,第 3 章只完成第一站,第 4 章未开始 */
function resumeFixture(data) {
  const d = JSON.parse(JSON.stringify(data));
  const chapters = (d.chapters || []).filter((c) => !c.opening && !c.ending);
  if (chapters.length < 4) throw new Error('resume fixture needs a 4-chapter route (got ' + chapters.length + '); use THEMES=chidao');
  const cid = (c) => String(c.chapterId != null ? c.chapterId : c.id);
  const byChapter = (c) => d.nodes.filter((n) => String(n.chapterId) === cid(c)).sort((a, b) => (a.sortId || 0) - (b.sortId || 0));
  let t = Date.UTC(2026, 11, 10, 6, 0, 0);
  const done = (n) => { n.done = true; n.gameDone = true; n.arrived = true; n.doneAt = new Date(t += 9 * 60000).toISOString(); n.completionMode = 'SOLVED'; };
  d.nodes.forEach((n) => { n.done = false; n.gameDone = false; });
  byChapter(chapters[0]).concat(byChapter(chapters[1])).forEach(done);
  done(byChapter(chapters[2])[0]);
  return Object.assign(d, { mode: 1, productType: 1, registered: true, playable: true, selfPlay: true, runKey: RESUME_RUN, chapterIds: chapters.map(cid) });
}
/** 本局续玩存档(与 pages/play/utils/story-resume.js 同一把 key):看过开场 / 前三章的门与入场 / 前两章的章末溶解,读到第 3 章第 2 段;两站记下了玩家自己的答案 */
function resumeSeed(fixture) {
  const ids = fixture.chapterIds;
  const firstOf = (i) => fixture.nodes.filter((n) => String(n.chapterId) === ids[i]).sort((a, b) => (a.sortId || 0) - (b.sortId || 0))[0];
  const fx = {};
  ids.slice(0, 3).forEach((id) => { fx['enter:' + id] = 1 });
  ids.slice(0, 2).forEach((id) => { fx['dissolve:' + id] = 1 });
  const mine = {};
  mine[String(firstOf(0).nodeId)] = { t: '红砖墙下的邮筒' };   // 与揭晓答案不同:卡上出「你的答案」+「答案」
  mine[String(firstOf(1).nodeId)] = { t: String(firstOf(1).answerReveal || '') };   // 相同:只写一行答案
  return {
    key: 'cy_story_resume:play_paused_run_v2:m' + RESUME_MEMBER + ':t' + fixture.topicId + ':r' + RESUME_RUN,
    value: { runId: RESUME_RUN, intro: true, packOpened: true, stats: true, gates: ids.slice(0, 3), trails: { [ids[0]]: true, [ids[1]]: true },
      pos: { chapterId: ids[2], i: 2, nodeId: '' }, readMax: { [ids[2]]: 2 }, fx, mine },
  };
}

/** 小程序没有对应界面的原型状态:原型函数 → 原型画的是什么(不造 UI,只记下来) */
const MISSING = {
  showHome: '主题选择:三棱锥转台 + 主题名 / 外观 · 城市 · 分钟 · 公里 + 选择 / 组件库(不在游玩页,游玩页返回是 navigateBack)',
  showGallery: '组件库:4 外观 × 5 配色同一套组件(原型开发面板;小程序用 MODE=looks 覆盖外观矩阵)',
  celebrate: '开场飞完后的彩纸(栅格开场 map.js celebrate);route-fly 飞完没有彩纸',
  playersSheet: '正在玩同一主题的人(app 版)',
  chatWith: '与同玩者私信(app 版)',
  race: '比赛条「谁先到下一站」(app 版)',
  notify: '顶部通知横幅「城印 · 已到达」(app 版锁屏;小程序是系统订阅消息)',
  watchSay: 'Apple Watch 转向提示(app 版)',
  arTurn: 'AR 箭头取景(app 版)',
  eggCard: '彩蛋卡「得到一个念头」浮层(小程序只有正文里的 thought 段,预览 fixture 无 thoughts)',
  islandNotify: '灵动岛通知(app 版)',
  widgetPreview: '主屏幕小组件(app 版)',
  statsStrip: '生命 / 体力 / 幸运 状态条(看外观主题的阅读页没有;小程序只在背包里有 hp)',
};
/** 原型状态函数全集(同 mp.html 暴露顺序) */
const PROTO_STATE_NAMES = ['showHome', 'showBrief', 'greet', 'leaveConfirm', 'lightbox', 'endCard', 'leaveChapter', 'showGallery', 'celebrate', 'introCard', 'themeOpening',
  'nextCard', 'openStop', 'arrive', 'challenge', 'hintLink', 'doneView', 'cast', 'hintsList', 'cluesList', 'evidence', 'rewards', 'record', 'settings', 'playersSheet',
  'chatWith', 'race', 'notify', 'watchSay', 'arTurn', 'rewardCard', 'charCard', 'hintPop', 'eggCard', 'recapSheet', 'islandNotify', 'shareCard', 'widgetPreview',
  'openWalk', 'statsStrip', 'toast'];
Object.assign(STATE_STEPS, PROTO_STEPS, POP_STEPS);
const PROTO_STATES = PROTO_STATE_NAMES.filter((n) => !MISSING[n]);
/** 不是原型状态函数的动效状态(PROTO_STEPS 里有步骤,但不在 PROTO_STATE_NAMES):只能点名,STATES=proto / all 不含 */
const MOTION_STATES = Object.keys(PROTO_STEPS).filter((n) => PROTO_STATE_NAMES.indexOf(n) < 0);

/* ---------- 几何探针(pop-cam-1210)----------
 * 截图之后量一遍屏上每个居中弹窗 / 取景层零件的盒子,连同它离屏幕正中的偏移写进 manifest 的 geom。
 * 「弹窗有时偏高」这类问题看截图只能目测,这里给数:dy < 0 = 偏高。跨组件用 SelectorQuery 的 >>>。 */
const GEOM_TARGETS = [
  { key: 'proto-pop', kind: 'pop', sel: ['.play >>> .pp', '{look} >>> .pp'] },
  { key: 'kit-start', kind: 'pop', sel: ['.lk-popwrap .lk-pop'] },
  { key: 'branch-pop', kind: 'pop', sel: ['.lk-popwrap .bp'] },
  { key: 'coop-hint', kind: 'pop', sel: ['.phl-pop__card'] },
  { key: 'accusation-confirm', kind: 'pop', sel: ['.play >>> .ac-cf__panel', '{look} >>> .ac-cf__panel'] },
  { key: 'route-card', kind: 'pop', sel: ['.play >>> .op2__pop'] },
  { key: 'verdict', kind: 'pop', sel: ['{look} >>> .pv__body', '.play >>> .pv__body'] },
  { key: 'cam-viewfinder', kind: 'cam', sel: ['{look} >>> .pc__pop', '{look} >>> .oc__vf'] },
  { key: 'cam-live', kind: 'cam', sel: ['{look} >>> .pc__cam', '{look} >>> .oc__live'] },
  { key: 'cam-bar', kind: 'cam', sel: ['{look} >>> .pc__bar', '{look} >>> .oc__bar'] },
  { key: 'cam-shutter', kind: 'cam', sel: ['{look} >>> .pc__shutter', '{look} >>> .oc__shutter'] },
];
/** 盒子 → 离屏幕正中的偏移与四边留白(px,保留 1 位) */
function geomOffsets(rect, win) {
  const r1 = (n) => Math.round(n * 10) / 10;
  return { left: r1(rect.left), top: r1(rect.top), width: r1(rect.width), height: r1(rect.height),
    right: r1(win.width - rect.left - rect.width), bottom: r1(win.height - rect.top - rect.height),
    dx: r1(rect.left + rect.width / 2 - win.width / 2), dy: r1(rect.top + rect.height / 2 - win.height / 2) };
}

/* ---------- 慢放 / 逐帧(proto/motion-pop-1208)---------- */
/** MOTION_SCALE → 倍数;空 = 1;不是 0.1–50 的数就报错(不静默按原速拍) */
function motionScale(v) {
  if (v === undefined || v === null || String(v).trim() === '') return 1;
  const s = Number(v);
  if (!(s >= 0.1 && s <= 50)) throw new Error('MOTION_SCALE must be a number in 0.1–50, got ' + v);
  return s;
}
function intIn(v, def, lo, hi, what) {
  if (v === undefined || v === null || String(v).trim() === '') return def;
  const n = Number(v);
  if (!(Number.isInteger(n) && n >= lo && n <= hi)) throw new Error(what + ' must be an integer in ' + lo + '–' + hi + ', got ' + v);
  return n;
}
/** FRAMES / FRAME_MS */
function frameOpts(env) { return { n: intIn(env.FRAMES, 24, 1, 400, 'FRAMES'), gap: intIn(env.FRAME_MS, 100, 16, 5000, 'FRAME_MS') }; }
const isWaitStep = (s) => Array.isArray(s) && (s[0] === 'wait' || s[0] === 'await');
/** 逐帧:去掉末尾的等待(那段时间正是要拍的),返回 { steps, trigger } —— trigger = 最后一个真正做事的步骤下标(在它之前设慢放) */
function frameSteps(steps) {
  const out = (steps || []).slice();
  while (out.length && Array.isArray(out[out.length - 1]) && out[out.length - 1][0] === 'wait') out.pop();
  let trigger = -1;
  for (let i = out.length - 1; i >= 0; i--) if (!isWaitStep(out[i])) { trigger = i; break; }
  return { steps: out, trigger };
}
function frameName(theme, state, i) { return 'frames/' + theme + '-' + state + '/f' + String(i).padStart(3, '0'); }

/** --plan:列出将要写的文件(不连 DevTools) */
function plan(env) {
  const mode = isResumeRequest(env) ? 'resume' : (env.MODE || 'states');
  motionScale(env.MOTION_SCALE);
  if (mode === 'frames') {
    const { n } = frameOpts(env);
    const out = [];
    themeKeys(env.THEMES).forEach((t) => stateList(env.STATES).forEach((s) => { for (let i = 0; i < n; i++) out.push(frameName(t, s, i)); }));
    return out;
  }
  if (mode === 'states') {
    const out = [];
    themeKeys(env.THEMES).forEach((t) => stateList(env.STATES).forEach((s) => out.push(shotName(t, s))));
    return out;
  }
  if (mode === 'games') {
    const out = [];
    lookList(env.LOOK).forEach((look) => gameList(env.GAMES).forEach((k) => phaseList(env.PHASES).forEach((ph) => {
      if (verdictPatch(k, ph, kitFor(k)) !== null) out.push(gameShotName(look, k, ph));
    })));
    return out;
  }
  if (mode === 'looks') {
    const states = parseList(env.STATES).length ? stateList(env.STATES) : ['intro', 'gate', 'read'];
    const out = [];
    looksFor(env).forEach((l) => states.forEach((s) => out.push(lookShotName(l, s))));
    return out;
  }
  if (mode === 'sheet') return lookSelection(env).map(sheetShotName);
  if (mode === 'xmas') {
    const out = [];
    xmasPhotoCounts(env.XMAS_PHOTOS).forEach((n) => xmasStateList(env.STATES).forEach((s) => out.push(xmasShotName(s, n))));
    return out;
  }
  if (mode === 'flow') {
    const out = [];
    themeKeys(env.THEMES).forEach((t) => FLOW_SEQ.forEach((f, i) => out.push(flowShotName(t, i, f[0]))));
    return out;
  }
  if (mode === 'resume') {
    const out = [];
    themeKeys(env.THEMES || 'chidao').forEach((t) => resumeStateList(env.STATES).forEach((s) => out.push(resumeShotName(t, s))));
    return out;
  }
  throw new Error('unknown MODE ' + mode + ' (states|games|looks|frames|sheet|flow|xmas|resume)');
}

module.exports = {
  STATES, THEME_KEYS, KIT_GROUPS, GAME_KEYS, PHASES, STATE_STEPS, NO_VERDICT, NO_WRONG, PROTO_STATE_NAMES, PROTO_STATES, PROTO_STEPS, MOTION_STATES, MISSING,
  POP_STATES, GAME_ALIAS, GEOM_TARGETS, geomOffsets, lookList,
  parseList, themeKeys, stateList, gameList, phaseList, shotName, gameShotName, lookShotName, lookSlug,
  parseLook, lookMatrix, lookSelection, sheetShotName, isLoopback, syntheticTopic, kitFor, gameMount, waitRuntime, verdictPatch, plan, mapsTable, main: (env) => main(env),
  motionScale, frameOpts, frameSteps, frameName, FLOW_SEQ, flowShotName,
  XMAS_STATES, xmasStateList, xmasPhotoCounts, xmasShotName, xmasFixture,
  RESUME_STATES, RESUME_MEMBER, RESUME_RUN, resumeStateList, resumeShotName, isResumeRequest, resumeFixture, resumeSeed, resumeProblems,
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
  if (Array.isArray(step) && step[0] === 'call') {   // ['call', 方法名, 参数?]:游玩页真实方法,最多一个参数
    return mp.evaluate((m, a) => { const p = getCurrentPages().slice(-1)[0]; if (typeof p[m] !== 'function') return 'no method ' + m; const r = a === undefined ? p[m]() : p[m](a); if (r && r.catch) r.catch(() => {}); return ''; }, step[1], step[2]);
  }
  if (Array.isArray(step) && step[0] === 'await') {  // ['await', 'a.b.c', 超时ms]:等页面数据这一路径为真
    const until = Date.now() + (step[2] || 3000);
    while (Date.now() < until) {
      if (await mp.evaluate((k) => { let v = getCurrentPages().slice(-1)[0].data; for (const s of k.split('.')) v = v == null ? v : v[s]; return !!v; }, step[1])) return '';
      await sleep(120);
    }
    return 'never saw ' + step[1];
  }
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
    case 'openSettings':   // 工具卡里的「设置」行(tools-sheet openSettings)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const t = p.selectComponent('.tsh-host'); if (!t) return 'tools sheet not open'; t.openSettings(); return ''; });
    case 'openTools':
      return call(() => { const p = getCurrentPages().slice(-1)[0]; if (!p.data.sessionToolsOpen) p.toggleSessionTools(); return ''; });
    case 'openMap': {    // 左上角:罗盘 → 雷达(onNavTap)→ 再点 = 导航弹层(openMapPopup,原型 mapPopup);没底图时退大地图
      await call(() => { const p = getCurrentPages().slice(-1)[0]; if (!p.data.navMap) p.onNavTap(); if (typeof p._radarPaint === 'function') p._radarPaint(true); });
      let radar = false;   // 雷达底图是离屏画布异步烘的:等它到了再点,否则 onNavTap 会走大地图分支
      for (let i = 0; i < 15 && !radar; i++) { await sleep(200); radar = await call(() => !!getCurrentPages().slice(-1)[0].data.radarImg); }
      await mp.evaluate((r) => { const p = getCurrentPages().slice(-1)[0]; if (r) p.onNavTap(); else if (p.openMapPopup && !(p.data.mapPopup && p.data.mapPopup.show)) p.openMapPopup(); }, radar);
      await sleep(600);   // openMapPopup 在 _flatImage 回调里才 setData
      const how = await call(() => { const p = getCurrentPages().slice(-1)[0]; return p.data.mapPopup && p.data.mapPopup.show ? '' : 'mapPopup not shown (no flat layout → story map)'; });
      return radar ? how : ['radar image never baked; called openMapPopup directly', how].filter(Boolean).join('; ');
    }
    case 'openBag':      // 原型 openBag = 主题背包(proto-bag,theme-backpack.wxml)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const r = p.openThemeBackpack(); if (r && r.catch) r.catch(() => {}); return p.data.themeBackpackOpen ? '' : 'themeBackpackOpen false'; });
    case 'openFinale':   // 与 _shot_parity.js 同:临时关 isPreview 让 _openFinale 走正式分支,立刻还原
      return call(() => { const p = getCurrentPages().slice(-1)[0]; p.data.isPreview = false; p.data.allDone = true; p.setData({ showFinish: true }); let r; try { r = p._openFinale(false); } finally { p.data.isPreview = true; } return r === false ? '_openFinale returned false (medal screen path)' : ''; });
    case 'openHero': {   // 正文里第一张配图(cover / image 段)→ openHeroPic,与 onStoryTap 点中图时同一个入口
      const r = await call(() => { const p = getCurrentPages().slice(-1)[0];
        const para = (p.data.chapterParas || []).find((x) => (x.kind === 'cover' || x.kind === 'image') && x.url);
        if (!para) return { note: 'no picture paragraph in this chapter' };
        p.setData({ chapterGameAnchor: 'chapter-block-' + para.i }); return { url: para.url, cap: para.altText || para.caption || '' }; });
      if (r.note) return r.note;
      await sleep(700);
      return mp.evaluate((u, c) => { const p = getCurrentPages().slice(-1)[0]; return p.openHeroPic({ target: { dataset: { hero: u, cap: c } }, detail: { y: 400 } }) ? '' : 'openHeroPic refused (lookOn false?)'; }, r.url, r.cap);
    }
    case 'toNextChapter': {   // 预览:advancePreview 逐站记完成,本章做完后换下一章(= 原型 leaveChapter 之前「本章走完」)
      // 换章前先放章末溶解(utils/chapter-dissolve.js,page._chDissolve):溶解一开始就返回,逐帧从字散开拍起;
      // 原来等到 chapter.id 变了才返回,那时溶解已经放完、骑行路线卡已经盖上来,逐帧第 0 帧就是路线卡。
      const ch0 = await call(() => String((getCurrentPages().slice(-1)[0].data.chapter || {}).id));
      for (let i = 0; i < 12; i++) {
        const started = await call(() => { const p = getCurrentPages().slice(-1)[0]; p.advancePreview(); return !!p._chDissolve; });
        if (started) return '';
        for (let t = 0; t < 18; t++) {
          await sleep(50);
          const st = await call(() => { const p = getCurrentPages().slice(-1)[0]; return { d: !!p._chDissolve, ch: String((p.data.chapter || {}).id) }; });
          if (st.d || st.ch !== ch0) return '';
        }
      }
      return 'chapter never changed after 12 advancePreview()';
    }
    case 'awaitLeg':   // 第二章起的路段骑行(play-fly.js _beginChapterLeg → routeFly.card.leg);没有就记原因
      for (let i = 0; i < 600 && await call(() => !!getCurrentPages().slice(-1)[0]._chDissolve); i++) await sleep(100);   // 章末溶解放完才换章、起骑行
      for (let i = 0; i < 30; i++) {
        if (await call(() => { const f = getCurrentPages().slice(-1)[0].data.routeFly; return !!(f && f.show && f.card && f.card.leg); })) return '';
        await sleep(150);
      }
      return 'no chapter leg (reducedMotion / _flyDone / no layout) — shot shows the chapter gate instead';
    case 'scrollGame':   // 正文里第一个玩法入口(kind: 'game')滚到视口
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const g = (p.data.chapterParas || []).find((x) => x.kind === 'game');
        if (!g) return 'no game entry in this chapter'; p.setData({ chapterGameAnchor: '' }, () => p.setData({ chapterGameAnchor: 'chapter-game-' + g.nodeId })); return ''; });
    case 'openStopSheet':
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const n = (p.data.nodes || []).find((x) => !x.done && String(x.chapterId) === String((p.data.chapter || {}).id)) || (p.data.nodes || []).find((x) => !x.done);
        if (!n) return 'no open stop'; p.openSheet(n); return ''; });
    case 'startFirstGame':   // 本章第一个没做的站:有正文入口走 startStoryGame(真实路径),否则 startGame(node)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const n = (p.data.nodes || []).find((x) => !x.done && String(x.chapterId) === String((p.data.chapter || {}).id));
        if (!n) return 'no open stop in this chapter';
        const entry = (p.data.chapterParas || []).find((x) => x.kind === 'game' && String(x.nodeId) === String(n.nodeId));
        if (entry) p.startStoryGame({ currentTarget: { dataset: { nodeid: n.nodeId } } }); else p.startGame(n); return entry ? '' : 'no story entry; startGame(node)'; });
    case 'startHintGame':   // 第一个带提示(hint1/hint2)的站开玩法
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const n = (p.data.nodes || []).find((x) => !x.done && (x.hint1 || x.hint2));
        if (!n) return 'no stop with hint1/hint2 in fixture'; p.startGame(n); return ''; });
    case 'hintFixture':   // 提示阶梯:预览里 loadHelpLadder 直接返回;喂与原型 hintPop 同形的三层(第 1 层免费可解、第 2 层扣分、答案待上一层),再调真 openHelpPanel
      return call(() => { const p = getCurrentPages().slice(-1)[0];
        if (p.data.screen !== 'gamePlay') { const n = (p.data.nodes || []).find((x) => !x.done && (x.hint1 || x.hint2)) || (p.data.nodes || []).find((x) => !x.done); if (!n) return 'no open stop'; p.startGame(n); }
        const row = (level, type, label, state, cost, action) => ({ level, type, label, state, cost, unit: '分', action, content: null, contentType: '', charge: '', pending: false, error: '' });
        p.setData({ helpPanel: Object.assign({}, p.data.helpPanel, { enabled: true, freeLeft: 2, skip: { level: 0 }, receipt: null, receiptOpen: false,
          rows: [row(1, 'TEXT', '文字提示', 'free', 0, '免费'), row(2, 'TEXT', '文字提示', 'cost', 20, '20 分'), row(3, 'ANSWER', '答案', 'gated', 0, '需先看上一层')] }) });
        p.openHelpPanel(); return ''; });
    case 'completeOne':   // 预览里把本章第一个没做的站记完成(_completePreviewNode → issueThemeCollectible 城印飞进背包)
      return call(() => { getCurrentPages().slice(-1)[0].advancePreview(); return ''; });
    case 'openDoneSheet':
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const n = (p.data.nodes || []).find((x) => x.done); if (!n) return 'no done stop'; p.openSheet(n); return ''; });
    case 'castFixture': {   // 预览里 _applyCast 直接返回:用主题自己的向导角色喂一份规范化 cast(cast-config.js normalizeCast 的输入形状)
      const { normalizeCast } = require('../utils/cast-config.js');
      const guide = await call(() => { const p = getCurrentPages().slice(-1)[0]; return ((p._look && p._look.story) || {}).guide || ''; });
      // 头像字与一句话取原型 data.js 的 ex.char(av / d),与原型 cast() = lrow(char.av, char.n, char.d) 同源
      const CHAR = { 白袜团长: ['猫', '在三条街各有一个主人的胖猫'], 慢邮差老周: ['邮', '送一封迟到了很多年的信'], 海关大钟: ['钟', '外滩江边报时近百年'], 爷爷: ['爷', '画了半幅江南长卷的人'], 老电表: ['电', '155 号窗台罢工带头人'] };
      const ch = CHAR[guide] || ['', ''];
      // 原型 cast() 还列 S.pov.povs(多视角主题,data.js POV;官方五条里只有一猫三主有):头像字 av · 名字 · role
      const POV = { 白袜团长: [['周', '周伯', '永嘉路 · 一楼窗台'], ['林', '林眠', '嘉澜庭 · 拱廊下的画室'], ['苏', '小苏', '步高里 · 牌楼边的小店']] };
      const cast = [{ id: 'guide', name: guide || '向导', glyph: ch[0], identity: ch[1], color: '#8E8E93', clues: [] }]   // ds-ok 白名单色
        .concat((POV[guide] || []).map(([g, n, r], i) => ({ id: 'pov' + i, name: n, glyph: g, identity: r, color: '#8E8E93', clues: [] })));   // ds-ok 白名单色
      const cfg = normalizeCast({ enabled: true, cast });
      return mp.evaluate((c) => { const p = getCurrentPages().slice(-1)[0]; p._castSet(JSON.parse(JSON.stringify(c))); return ''; }, cfg);
    }
    case 'rewardFixture':   // 原型 _proto_states 的 rewardCard 用 ITEMS.cake;小卡由 theme-backpack gainCard 在背包新进物品时给出,这里直接喂同样的一张
      return call(() => { const p = getCurrentPages().slice(-1)[0]; p.setData({ pReward: { g: '糕', t: '获得 桂花糕', s: '体力 +2 · 已装进背包', k: Date.now() } }); return ''; });
    case 'charFixture': {   // 我的角色:预览里 _overlayLive 为假;用原型 ST() 的初值(生命 5/5 · 体力 10/10 · 幸运 3/5),经页面自己的 _charView 出视图(站数 / 一次答对取页面真值)
      const attrs = [{ label: '生命值', value: 5, max: 5, percent: 100 }, { label: '体力', value: 10, max: 10, percent: 100 }, { label: '幸运值', value: 3, max: 5, percent: 60 }];
      return mp.evaluate((a) => { const p = getCurrentPages().slice(-1)[0]; const v = p._charView({ attributes: a }); v.pop.acts = [{ text: '打开背包', value: 'bag', ghost: true }, { text: '好的', value: 'ok' }];   // 原型 charCard acts
        p.setData({ sessionToolsOpen: false, charOv: { show: true, state: 'ok', view: v } }); return ''; }, attrs);
    }
    case 'chapterPick':   // 切换章节:照 openStackOrChapters 的那一句开(不收起阅读页);单章主题没有这张弹窗
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const cards = p.data.chapterCards || []; if (cards.length < 2) return 'single chapter: no chapter list';
        const idx = Math.max(0, cards.findIndex((c) => String(c.id) === String((p.data.chapter || {}).id))); const states = p._chapterPickStates();
        p.setData({ 'chapterPick.show': true, 'chapterPick.cur': idx, 'chapterPick.states': states, 'chapterPick.acts': p._chapterPickActs(states, idx) }); return ''; });
    case 'kitStartFixture':   // 玩法开始弹窗:正文里第一处故事玩法入口走真 openKitStart(拍照站 / 已完成的站不弹,记进 notes)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const g = (p.data.chapterParas || []).find((x) => x.kind === 'game'); if (!g) return 'no story game entry in this chapter';
        p.openKitStart({ currentTarget: { dataset: { nodeid: g.nodeId, origin: 'story' } } }); return (p.data.kitStart || {}).show ? '' : 'openKitStart did not open the start dialog (photo stop / done / not a story game)'; });
    case 'confirmFixture':   // 普通确认框:页面的命令式弹窗宿主(带外观的页面上渲染成 proto-pop)
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const h = p.selectComponent('#cy-modal-host'); if (!h || typeof h.open !== 'function') return 'no #cy-modal-host';
        h.open({ title: '回到主题列表？', content: '进度会保存在这一站，回来接着走。', confirmText: '回到列表', cancelText: '继续走' }); return ''; });
    case 'flowVerdict': {   // 判定通过:与 games 模式同一份 verdictPatch(服务端回包写回 kit 的那几个字段),写在正开着的那份 kit 上
      const kit = await call(() => { const k = getCurrentPages().slice(-1)[0].data.playKit.kit; return k ? { type: k.type, mode: k.mode, options: (k.options || []).map((o) => ({ id: o.id })) } : null; });
      if (!kit) return 'no playKit.kit — the game never mounted';
      return mp.evaluate((pt) => { const p = getCurrentPages().slice(-1)[0]; p.setData({ 'playKit.kit': JSON.parse(JSON.stringify(Object.assign({}, p.data.playKit.kit, pt))) }); return ''; }, verdictPatch('', 'correct', kit));
    }
    case 'scrollBack':   // 往回滚到第一张完成的站卡(kind: 'stopdone');还没有这种卡时退到第一段
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const paras = p.data.chapterParas || []; const d = paras.find((x) => x.kind === 'stopdone');
        const id = d ? 'chapter-game-' + d.nodeId : 'chapter-block-0';
        p.setData({ chapterGameAnchor: '' }, () => p.setData({ chapterGameAnchor: id })); return d ? '' : 'no done-stop card in the story (kind stopdone) — scrolled to the first paragraph'; });
    case 'tapDone':   // 点完成的站卡(onDoneStopTap):轻提示「站名 · 结果」
      return call(() => { const p = getCurrentPages().slice(-1)[0]; const d = (p.data.chapterParas || []).find((x) => x.kind === 'stopdone');
        if (!d) return 'no done-stop card'; if (typeof p.onDoneStopTap !== 'function') return 'no onDoneStopTap'; p.onDoneStopTap({ currentTarget: { dataset: { nodeid: d.nodeId } } }); return ''; });
    case 'toast':   // 页面自己的轻提示(cy-toast,diegetic)
      return call(() => { getCurrentPages().slice(-1)[0].diegetic('完成：选项问答'); return ''; });
    default:
      throw new Error('unknown step ' + step);
  }
}

/** 量屏上的居中弹窗 / 取景层零件(见 GEOM_TARGETS)。量不到的不记;探针本身出错只记一条 error,不影响截图 */
async function probeGeom(mp) {
  try {
    await mp.evaluate((targets) => {
      const p = getCurrentPages().slice(-1)[0];
      const look = String(p.data.lookClass || '').split(/\s+/).filter(Boolean)[0];
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const jobs = [];
      targets.forEach((t) => t.sel.forEach((sel) => { if (sel.indexOf('{look}') >= 0 && !look) return; jobs.push({ key: t.key, kind: t.kind, sel: sel.replace('{look}', '.' + look) }); }));
      p.__geom = null;
      const q = wx.createSelectorQuery();
      jobs.forEach((j) => q.selectAll(j.sel).boundingClientRect());
      q.exec((res) => {
        const out = [];
        (res || []).forEach((list, i) => (list || []).forEach((r) => { if (r && r.width > 0 && r.height > 0) out.push({ key: jobs[i].key, kind: jobs[i].kind, sel: jobs[i].sel, left: r.left, top: r.top, width: r.width, height: r.height }); }));
        p.__geom = { win: { width: w.windowWidth, height: w.windowHeight }, rects: out };
      });
    }, GEOM_TARGETS);
    await sleep(300);
    const g = await mp.evaluate(() => getCurrentPages().slice(-1)[0].__geom || null);
    if (!g) return [{ error: 'selector query did not answer' }];
    const seen = {};
    return g.rects.filter((r) => { const k = r.key + '|' + r.left + '|' + r.top; if (seen[k]) return false; seen[k] = 1; return true; })
      .map((r) => Object.assign({ key: r.key, kind: r.kind, sel: r.sel, screen: g.win.width + 'x' + g.win.height }, geomOffsets(r, g.win)));
  } catch (e) { return [{ error: String((e && e.message) || e) }]; }
}

async function shootStates(mp, OUT, env, manifest) {
  const { convert } = require('./_shot_parity.js');
  const extra = Number(env.SETTLE_MS || 0);
  for (const theme of themeKeys(env.THEMES)) {
    const data = convert(THEME_KEYS[theme]);
    // r9:本主题烘好的路线清单直接随预览数据递进去(play-fly.js _flyPrep 预览分支),不靠 wx.request —— 开发者工具校验域名时请求到不了 127.0.0.1,
    // 页面会退到站点现算布局(公里数 / 关卡数都和原型对不上)。仓库根 assets/xfer-20261207/maps/<topicId>.json 就是 OSS 上那一份。
    try { data.mapManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/xfer-20261207/maps', String(data.topicId) + '.json'), 'utf8')); } catch (e) { /* 没有烘图清单的主题照旧走请求 / 现算 */ }
    if (env.MAP_BASE) data.mapBase = env.MAP_BASE;
    if (env.FLY_BASE) data.flyBase = env.FLY_BASE;   // 开场飞越视频目录(本地 http://127.0.0.1:8765/oss/fly/),同 MAP_BASE
    if (env.CITY_BASE) data.cityBase = env.CITY_BASE;
    for (const state of stateList(env.STATES)) {
      await freshPreview(mp, data);
      const notes = [];
      for (const st of STATE_STEPS[state]) { const n = await runStep(mp, st); if (n) notes.push(n); }
      if (extra) await sleep(extra);
      await assertPreview(mp);
      const name = shotName(theme, state);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, theme, state, notes, geom: await probeGeom(mp) });
      await guardShot(mp, { name, state, theme });
      console.log('shot', name, notes.length ? '(' + notes.join('; ') + ')' : '');
    }
    // STATES=proto / all:原型有、小程序没有的状态也进 manifest(不拍,记原型画的是什么),_pixdiff_batch 那边是「缺图」
    if (/^(proto|all)$/.test(String(env.STATES || '').trim())) Object.keys(MISSING).forEach((st) => manifest.push({ name: shotName(theme, st), theme, state: st, missing: true, notes: ['MISSING in mini-program: ' + MISSING[st]] }));
  }
}

/** 写 getApp().globalData.motionScale(utils/motion-scale.js 读它) */
async function setMotionScale(mp, s) {
  return mp.evaluate((v) => { const a = getApp(); if (!a.globalData) a.globalData = {}; a.globalData.motionScale = v; return a.globalData.motionScale; }, s);
}

/** MODE=frames:每个状态从全新预览走到触发步之前 → 设慢放 → 触发 → 每 FRAME_MS 拍一帧(不等动画落定) */
async function shootFrames(mp, OUT, env, manifest) {
  const { convert } = require('./_shot_parity.js');
  const scale = motionScale(env.MOTION_SCALE);
  const { n, gap } = frameOpts(env);
  for (const theme of themeKeys(env.THEMES)) {
    const data = convert(THEME_KEYS[theme]);
    if (env.MAP_BASE) data.mapBase = env.MAP_BASE;
    if (env.FLY_BASE) data.flyBase = env.FLY_BASE;   // 开场飞越视频目录(本地 http://127.0.0.1:8765/oss/fly/),同 MAP_BASE
    if (env.CITY_BASE) data.cityBase = env.CITY_BASE;
    for (const state of stateList(env.STATES)) {
      await setMotionScale(mp, 1);
      await freshPreview(mp, data);
      const notes = [];
      const { steps, trigger } = frameSteps(STATE_STEPS[state] || PROTO_STEPS[state]);
      if (trigger < 0) notes.push('no trigger step: frames start from the fresh preview');
      else await sleep(Number(env.SETTLE_MS || 0));
      let t0 = Date.now();
      for (let i = 0; i < steps.length; i++) {
        if (i === trigger) { await setMotionScale(mp, scale); t0 = Date.now(); }
        const r = await runStep(mp, steps[i]); if (r) notes.push(r);
      }
      if (trigger < 0) { await setMotionScale(mp, scale); t0 = Date.now(); }
      fs.mkdirSync(path.join(OUT, 'frames', theme + '-' + state), { recursive: true });
      const at = [];
      for (let i = 0; i < n; i++) {
        const wait = t0 + i * gap - Date.now();
        if (wait > 0) await sleep(wait);
        at.push(Date.now() - t0);
        await mp.screenshot({ path: path.join(OUT, frameName(theme, state, i) + '.png') });
        if (GUARD && i < 2) await GUARD.afterFrame(mp, { name: theme + '-' + state, scale }, i);   // 规则 7:第 0、1 帧的弹窗是否已在终态
      }
      await setMotionScale(mp, 1);
      await assertPreview(mp);
      manifest.push({ name: theme + '-' + state, theme, state, scale, frames: n, gapMs: gap, atMs: at, notes });
      await guardShot(mp, { name: frameName(theme, state, n - 1), state, theme });   // 规则 1–4 看落定后的最后一帧
      console.log('frames', theme + '-' + state, n + ' × ' + gap + 'ms @ ×' + scale, notes.length ? '(' + notes.join('; ') + ')' : '');
    }
  }
}

async function shootGames(mp, OUT, env, manifest) {
  for (const look of lookList(env.LOOK)) await shootGamesLook(mp, OUT, env, manifest, look);   // pop-cam-1210:LOOK 可以是多个 / LOOK=4
}
async function shootGamesLook(mp, OUT, env, manifest, look) {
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
      // settleRead:等章首入场(chEnter)走完再挂玩法 —— 玩家只能在正文铺好后点入口卡打开岔路弹窗;入场中途挂上去,
      // 拍到的是黑底 + 屏中章标题从弹窗后透出来、顶栏还没出(lead 12-10 branch-overlap-1210.png 就是这个挂载时序)
      for (const st of ['startIntro', 'skipFly', 'awaitGate', 'continueGate', 'settleRead', ['wait', 1000]]) await runStep(mp, st);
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
      if (mount.inline) { await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; if (typeof p._aimKitBlock === 'function') p._aimKitBlock('harness'); else p.setData({ chapterGameAnchor: '' }, () => p.setData({ chapterGameAnchor: 'chapter-kit-harness' })); }); await sleep(Number(process.env.KIT_SETTLE_MS || 3200)); }   // 走游戏自己的对准(含入场走完再对准),等入场结束再拍
      if (phase !== 'start') { await mp.evaluate((pt) => { const p = getCurrentPages().slice(-1)[0]; p.setData({ 'playKit.kit': JSON.parse(JSON.stringify(Object.assign({}, p.data.playKit.kit, pt))) }); }, patch); await sleep(1400); }
      await assertPreview(mp);
      const name = gameShotName(look, key, phase);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      const geom = await probeGeom(mp);
      manifest.push({ name, key, phase, type: kit.type, mount: mount.inline ? 'inline' : 'full', notes: [], geom });
      await guardShot(mp, { name, state: key + '-' + phase, key, phase, look: lookSlug(look), png: path.join(OUT, name + '.png'), geom });   // 规则 6:correct / wrong 都拍完就比反馈区
      console.log('shot', name);
    }
  }
}

async function shootLooks(mp, OUT, env, manifest) {
  fs.mkdirSync(path.join(OUT, 'looks'), { recursive: true });
  const states = parseList(env.STATES).length ? stateList(env.STATES) : ['intro', 'gate', 'read'];
  for (const look of looksFor(env)) {
    for (const state of states) {
      await freshPreview(mp, syntheticTopic(look));
      const notes = [];
      for (const st of STATE_STEPS[state]) { const n = await runStep(mp, st); if (n) notes.push(n); }
      await assertPreview(mp);
      const lookClass = await mp.evaluate(() => getCurrentPages().slice(-1)[0].data.lookClass || '');
      const name = lookShotName(look, state);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, look, state, lookClass, notes, geom: await probeGeom(mp) });
      await guardShot(mp, { name, state, look: lookSlug(look) });
      console.log('shot', name, lookClass);
    }
  }
}

/** MODE=flow:一个主题一次预览走完 FLOW_SEQ,每步一帧;每帧记下正文的滚动位置和是否还在屏上 */
async function shootFlow(mp, OUT, env, manifest) {
  const { convert } = require('./_shot_parity.js');
  const extra = Number(env.SETTLE_MS || 0);
  fs.mkdirSync(path.join(OUT, 'flow'), { recursive: true });
  for (const theme of themeKeys(env.THEMES)) {
    const data = convert(THEME_KEYS[theme]);
    if (env.MAP_BASE) data.mapBase = env.MAP_BASE;
    if (env.CITY_BASE) data.cityBase = env.CITY_BASE;
    await freshPreview(mp, data);
    for (let i = 0; i < FLOW_SEQ.length; i++) {
      const notes = [];
      for (const st of FLOW_SEQ[i][1]) { const n = await runStep(mp, st); if (n) notes.push(n); }
      if (extra) await sleep(extra);
      await assertPreview(mp);
      const name = flowShotName(theme, i, FLOW_SEQ[i][0]);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      await guardShot(mp, { name, state: FLOW_SEQ[i][0], theme });
      const reader = await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0], d = p.data, k = d.playKit || {}, a = d.advancedPlay || {};
        return { scrollTop: Math.round(p._storyTop || 0), paras: (d.chapterParas || []).map((x) => x.kind).join(','),
          hidden: !!(d.screen === 'gamePlay' || (k.show && !k.pop) || (a.show && !k.kit)), chapterFull: !!d.chapterFull }; });
      manifest.push({ name, theme, step: FLOW_SEQ[i][0], reader, notes });
      console.log('shot', name, JSON.stringify(reader), notes.length ? '(' + notes.join('; ') + ')' : '');
    }
  }
}


/** STORY-FLOW 1211:回头客三张。只在 MODE=resume(或 STATES 全是 resume*)时跑;请求一律走本夹具的 sendRequest 桩,外网仍由 guardNetwork 挡着 */
async function openResume(mp, fixture, seed) {
  await mp.evaluate((fx, sd, member) => {
    const app = getApp();
    if (!app.__harnessOrig) app.__harnessOrig = { send: app.sendRequest, uid: app.getUserID };
    const stub = function (p) {
      const url = String((p && p.url) || '');
      setTimeout(() => {
        if (/\/api\/play\/nodes(?:\?|$)/.test(url)) { if (p.success) p.success({ code: 200, data: JSON.parse(JSON.stringify(fx)) }); }
        else if (p.success) p.success({ code: 404, msg: 'harness: no fixture for ' + url.slice(0, 60) });
        if (p.complete) p.complete({});
      }, 0);
    };
    stub.__harness = true;
    app.sendRequest = stub;
    app.getUserID = () => member;
    app.__harnessResume = true;
    wx.setStorageSync(sd.key, JSON.parse(JSON.stringify(sd.value)));
  }, fixture, seed, RESUME_MEMBER);
  await mp.reLaunch('/pages/play/index?topicId=' + fixture.topicId);
  await sleep(4500);
}
async function assertResume(mp, fixture) {
  const r = await mp.evaluate((cur) => {
    const p = getCurrentPages().slice(-1)[0], app = getApp();
    return { ok: !!(p && p.route === 'pages/play/index' && p.data.isPreview === false && app.__harnessResume === true && app.sendRequest && app.sendRequest.__harness === true),
      chapter: String((p && p.data.chapter && p.data.chapter.id) || ''), prior: ((p && p.data.chapterPrior) || []).map((c) => c.id), full: !!(p && p.data.chapterFull), want: cur };
  }, fixture.chapterIds[2]);
  if (!r.ok) throw new Error('resume page is not on the harness request stub — abort (never shoot a page that can reach a server)');
  return r;
}
async function closeResume(mp, seed) {
  try {
    await mp.evaluate((key) => { const app = getApp(); const o = app.__harnessOrig; if (o) { app.sendRequest = o.send; app.getUserID = o.uid; } delete app.__harnessOrig; app.__harnessResume = false; try { wx.removeStorageSync(key); } catch (e) { /* 清不掉:下一次 seed 会覆盖 */ } }, seed.key);
  } catch (e) { /* 断开时 DevTools 重编译会还原 */ }
}
/** 视口里实际看得见什么(1211 领队:跳回第 1 章整屏空白要判红)。prior = 前几章章名 / 正文 / 完成卡在视口里的个数;
 *  landTop = 续读落点那一段的顶边,head = 顶栏下沿(chrome.contentTop)—— 落点不许压在 HUD 下。 */
async function resumeView(mp, anchor) {
  await mp.evaluate((a) => {
    const app = getApp(); app.__harnessView = null;
    const p = getCurrentPages().slice(-1)[0];
    p.createSelectorQuery().select('.chfull__scroll').boundingClientRect().selectAll('.chprior__h, .chprior__p, .chprior .nxd').boundingClientRect().select('#' + a).boundingClientRect().exec((r) => {
      const box = r && r[0]; const list = (r && r[1]) || []; const el = r && r[2];
      app.__harnessView = { box: !!box, prior: box ? list.filter((e) => e.height > 0 && e.bottom > box.top && e.top < box.bottom).length : 0,
        landTop: el ? Math.round(el.top) : null, head: Math.round(((p.data.chrome || {}).contentTop) || 0) };
    });
  }, anchor);
  for (let i = 0; i < 20; i++) { await sleep(100); const v = await mp.evaluate(() => getApp().__harnessView); if (v) return v; }
  return { box: false, prior: 0, landTop: null, head: 0 };
}
function resumeProblems(state, view) {
  const out = [];
  if ((state === 'resume3top' || state === 'resume3pick') && !(view.prior > 0)) out.push('BLANK: no .chprior__h / .chprior__p / .nxd in view');
  if (state === 'resume3' && view.landTop != null && view.landTop < view.head) out.push('resume target under HUD: top ' + view.landTop + ' < contentTop ' + view.head);
  return out;
}
async function shootResume(mp, OUT, env, manifest) {
  const { convert } = require('./_shot_parity.js');
  fs.mkdirSync(path.join(OUT, 'resume'), { recursive: true });
  const failed = [];
  for (const theme of themeKeys(env.THEMES || 'chidao')) {
    const fixture = resumeFixture(convert(THEME_KEYS[theme]));
    const seed = resumeSeed(fixture);
    try {
      for (const state of resumeStateList(env.STATES)) {
        await openResume(mp, fixture, seed);   // 每张都重新以回头客打开:落点、一次性动效都按「重进」算
        const before = await assertResume(mp, fixture);
        const notes = [];
        if (before.chapter !== before.want) notes.push('current chapter ' + before.chapter + ' (expected ' + before.want + ')');
        if (state === 'resume3top') {
          await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; p.createSelectorQuery().select('.chfull__scroll').node().exec((r) => { const n = r && r[0] && r[0].node; if (n && n.scrollTo) n.scrollTo({ top: 0, animated: false }); }); });
          await sleep(1500);
        } else if (state === 'resume3pick') {
          const idx = await mp.evaluate((id) => { const p = getCurrentPages().slice(-1)[0]; const i = (p.data.chapterCards || []).findIndex((c) => String(c.id) === id); p.openStackOrChapters && p.openStackOrChapters(); return i; }, fixture.chapterIds[0]);
          await sleep(600);
          await mp.evaluate((i) => { const p = getCurrentPages().slice(-1)[0]; p.onPickChapterAct({ detail: { value: i } }); }, idx);
          await sleep(1500);
        }
        if (env.SETTLE_MS) await sleep(Number(env.SETTLE_MS));
        await assertResume(mp, fixture);
        const name = resumeShotName(theme, state);
        await mp.screenshot({ path: path.join(OUT, name + '.png') });
        await guardShot(mp, { name, state, theme });
        const reader = await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0], d = p.data;
          return { chapter: String((d.chapter || {}).id || ''), prior: (d.chapterPrior || []).map((c) => c.id + ':' + (c.h ? 'parked' : c.items.length)), anchor: d.chapterGameAnchor || '',
            scrollTop: Math.round(p._storyTop || 0), gate: !!(d.chapterGate || {}).show, enter: d.chEnter || '', pick: !!(d.chapterPick || {}).show,
            doneCards: (d.chapterPrior || []).reduce((a, c) => a.concat(c.items.filter((x) => x.kind === 'stopdone').map((x) => x.k + '|' + (x.mine ? '你的答案 ' + x.mine + '|答案 ' + x.ans : x.result))), []).slice(0, 4) }; });
        if (reader.gate) notes.push('chapter gate showed again');
        const view = await resumeView(mp, seed.value.pos.nodeId ? 'chapter-game-' + seed.value.pos.nodeId : 'chapter-block-' + seed.value.pos.i);
        const bad = resumeProblems(state, view);
        if (bad.length) { failed.push(name + ': ' + bad.join('; ')); notes.push.apply(notes, bad); }
        reader.view = view;
        manifest.push({ name, theme, state, reader, notes });
        console.log('shot', name, JSON.stringify(reader), notes.length ? '(' + notes.join('; ') + ')' : '');
      }
    } finally { await closeResume(mp, seed); }
  }
  if (failed.length) throw new Error('RESUME FAIL (' + failed.length + '):\n  ' + failed.join('\n  '));   // 先把每张都拍完、manifest 写完,再判红
}

/** 发布页「画面风格」面板:按 look 预置 formData.look 后打开(不保存、不发请求外的任何写);ADV=1 展开「高级」 */
async function shootSheet(mp, OUT, env, manifest) {
  fs.mkdirSync(path.join(OUT, 'sheet'), { recursive: true });
  const TL = require('../pages/play/utils/theme-look.js');
  for (const look of lookSelection(env)) {
    const notes = [];
    await mp.reLaunch('/pages/publish/fabu/index'); await sleep(2500);
    const route = await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; return p ? p.route : ''; });
    if (route !== 'pages/publish/fabu/index') { notes.push('landed on ' + route + ' (login / creator gate?)'); manifest.push({ name: sheetShotName(look), look, notes }); console.log('skip', route); continue; }
    const raw = TL.serializeLook(Object.assign({ transition: 'AUTO' }, look));
    await mp.evaluate((r, adv) => {
      const p = getCurrentPages().slice(-1)[0];
      p.setData({ 'formData.look': r, 'formData.chapters': (p.data.formData.chapters && p.data.formData.chapters.length) ? p.data.formData.chapters : [{ name: '巷口的旧邮筒' }, { name: '梧桐下的回信' }], lookAdv: !!adv });
      p.openLookEditor();
    }, raw, env.ADV === '1');
    await sleep(1200);
    const view = await mp.evaluate(() => { const v = getCurrentPages().slice(-1)[0].data.lookView || {}; return { head: v.palHead, on: (v.palettes || []).filter((x) => x.on).map((x) => x.label), has: v.hasPalettes, summary: v.summary }; });
    const name = sheetShotName(look);
    await mp.screenshot({ path: path.join(OUT, name + '.png') });
    manifest.push({ name, look, view, notes });
    await guardShot(mp, { name, state: 'sheet', look: lookSlug(look) });
    console.log('shot', name, JSON.stringify(view));
  }
}

/** MODE=xmas:全新预览(护栏同上)→ 喂收尾模型 → 组件 keepCard(收尾页)→ openLottery(照片卡)。
 *  组件句柄走游玩页自己的 selectComponent('#xmasFinale')(在逻辑层 evaluate 里),不靠 automator 的标签选择器 ——
 *  glass-easel 下按标签名选不到自定义组件(lead 12-10 实测 $$ 为 0)。挂不上时把诊断写进 manifest。 */
async function xmasDrive(mp, fx, state) {
  await mp.evaluate((d) => { const p = getCurrentPages().slice(-1)[0]; p.setData({ showFinish: true, xmasFinale: JSON.parse(JSON.stringify(d)) }); return ''; }, fx);
  let r = null;
  for (let i = 0; i < 20; i++) {
    await sleep(200);
    r = await mp.evaluate((st) => {
      const p = getCurrentPages().slice(-1)[0];
      const c = typeof p.selectComponent === 'function' ? p.selectComponent('#xmasFinale') : null;
      if (!c) return { found: false, showFinish: !!p.data.showFinish, show: !!(p.data.xmasFinale && p.data.xmasFinale.show), route: p.route, isPreview: p.data.isPreview };
      if (typeof c._clear === 'function') c._clear();
      if (c.data.stage !== 'done') c.keepCard();
      if (st === 'xm-pop' && !c.data.lotShow) c.openLottery();
      return { found: true, stage: c.data.stage, lot: !!c.data.lotShow, cols: c.data.lot && c.data.lot.cols, year: c.data.ev && c.data.ev.year, logo: (c.data.xe || {}).logoDark || '' };
    }, state);
    if (r && r.found) return r;
  }
  return r;
}

async function shootXmas(mp, OUT, env, manifest) {
  const { convert } = require('./_shot_parity.js');
  const data = convert(THEME_KEYS[themeKeys(env.THEMES)[0]]);
  await mp.evaluate((b) => { const a = getApp(); if (!a.globalData) a.globalData = {}; a.globalData.xmasEndBase = b || ''; return ''; }, env.XMAS_END_BASE || '');
  for (const n of xmasPhotoCounts(env.XMAS_PHOTOS)) {
    for (const state of xmasStateList(env.STATES)) {
      await freshPreview(mp, data);
      const name = xmasShotName(state, n);
      const r = await xmasDrive(mp, xmasFixture(n, env.PHOTO_BASE), state);
      if (!r || !r.found) { const note = 'xmas-finale did not mount: ' + JSON.stringify(r); manifest.push({ name, state, photos: n, notes: [note] }); console.log('skip', name, note); continue; }
      await sleep(1200 + Number(env.SETTLE_MS || 0));   // 收尾页淡入 .45s、照片卡升起 .32s,再等照片载入
      if (state === 'xm-pop') r.logoOk = await mp.evaluate(() => { const c = getCurrentPages().slice(-1)[0].selectComponent('#xmasFinale'); return c ? (c._logoOk === undefined ? null : c._logoOk) : 'no component'; });   // 抽奖卡字标载没载出来(null = 还没回 load / error)
      await assertPreview(mp);
      await mp.screenshot({ path: path.join(OUT, name + '.png') });
      manifest.push({ name, state, photos: n, view: r, notes: [] });
      await guardShot(mp, { name, state });
      console.log('shot', name, JSON.stringify(r));
    }
  }
}

/* 守卫(scripts/_shot_guard.js):main 里建,每个 shoot* 拍完一张调 guardShot;没建(单测直接调 shoot*)就什么也不做 */
let GUARD = null;
async function guardShot(mp, ctx) { if (GUARD) await GUARD.afterShot(mp, ctx); }

async function main(env) {
  const mode = isResumeRequest(env) ? 'resume' : (env.MODE || 'states');
  plan(env);   // 先校验参数,错了不连 DevTools
  const OUT = path.resolve(env.OUT || path.join(ROOT, '.lane-logs/mp-states'));
  fs.mkdirSync(OUT, { recursive: true });
  const mp = await connect(Number(env.WX_AUTO_PORT || 9451));
  const manifest = [];
  let guard = null;
  let guardResult = null;
  GUARD = require('./_shot_guard.js').createGuard(env, OUT, mode);   // 布局 / 动效守卫:每张图之后查一遍,结束写 OUT/guard.json(GUARD=0 关)
  try {
    const { convert } = require('./_shot_parity.js');
    const ids = mode === 'states' || mode === 'frames' || mode === 'flow' || mode === 'resume' ? themeKeys(mode === 'resume' ? env.THEMES || 'chidao' : env.THEMES).map((t) => convert(THEME_KEYS[t]).topicId) : [];
    const maps = await mapsTable(env.MAP_BASE, ids, (u) => fetch(u).then((r) => (r.ok ? r.json() : null)));
    console.log('map manifests served to wx.request:', Object.keys(maps).length + '/' + ids.length, env.MAP_BASE || '(no MAP_BASE)');
    const g = guard = await guardNetwork(mp, maps);
    console.log('siteBaseUrl', g.base || '(empty)', g.mocked ? '→ requests mocked (non-loopback blocked unless loopback base; map manifests served)' : '(loopback)');
    const scale = motionScale(env.MOTION_SCALE);
    if (mode !== 'frames' && scale !== 1) { await setMotionScale(mp, scale); console.log('motionScale', scale); }
    if (mode === 'states') await shootStates(mp, OUT, env, manifest);
    else if (mode === 'frames') await shootFrames(mp, OUT, env, manifest);
    else if (mode === 'flow') await shootFlow(mp, OUT, env, manifest);
    else if (mode === 'resume') await shootResume(mp, OUT, env, manifest);
    else if (mode === 'games') await shootGames(mp, OUT, env, manifest);
    else if (mode === 'sheet') await shootSheet(mp, OUT, env, manifest);
    else if (mode === 'xmas') await shootXmas(mp, OUT, env, manifest);
    else await shootLooks(mp, OUT, env, manifest);
  } finally {
    fs.writeFileSync(path.join(OUT, 'manifest-' + mode + '.json'), JSON.stringify(manifest, null, 1));
    if (GUARD) guardResult = GUARD.finish();
    try { await setMotionScale(mp, 1); } catch (e) { /* 断开时不要紧:globalData 随 DevTools 重编译回到 1 */ }
    if (guard && guard.mocked) { try { await Promise.all(['request', 'uploadFile', 'downloadFile', 'connectSocket'].map((m) => mp.restoreWxMethod(m))); } catch (e) { /* 断开时 DevTools 自会丢弃 mock */ } }
    await mp.disconnect();
  }
  if (guardResult && !guardResult.ok) throw new Error('GUARD FAIL: ' + guardResult.blind.length + ' shot(s) measured nothing, see guard.json');   // 守卫量不到东西 = 失败,不当成 0 issues
}

if (require.main === module) {
  if (process.argv.includes('--plan')) { plan(process.env).forEach((n) => console.log(n)); process.exit(0); }
  main(process.env).then(() => process.exit(0), (e) => { console.error('FAIL', e && e.stack || e); process.exit(1); });
}
