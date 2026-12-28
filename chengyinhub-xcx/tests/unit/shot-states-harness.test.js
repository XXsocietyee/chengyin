'use strict';
// proto-parity-1208 harness(scripts/_shot_states.js)的纯函数:状态清单 / 命名必须与原型参考图逐字同名,
// 44 个玩法都经生产构造器出 kit,而且 kit 里不带答案字段;生产护栏只认回环地址。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('../../scripts/_shot_states.js');

test('状态清单与 shots/README.md 的原型参考图同名同序', () => {
  assert.deepEqual(h.STATES, ['intro', 'fly-mid', 'fly-end', 'gate', 'read', 'tools', 'map', 'bag', 'finale']);
  assert.deepEqual(Object.keys(h.THEME_KEYS), ['yimao', 'chidao', 'qifeng', 'yeye', 'jiuwu']);
  assert.equal(h.shotName('yimao', 'fly-mid'), 'yimao-fly-mid');
  for (const s of h.STATES) assert.ok(h.STATE_STEPS[s], 'steps for ' + s);
});

test('THEMES / STATES 解析:认键与中文名,未知值报错而不是静默跳过', () => {
  assert.deepEqual(h.themeKeys(''), ['yimao', 'chidao', 'qifeng', 'yeye', 'jiuwu']);
  assert.deepEqual(h.themeKeys('七封信, yimao'), ['qifeng', 'yimao']);
  assert.throws(() => h.themeKeys('nope'), /unknown theme/);
  assert.deepEqual(h.stateList('read,intro'), ['intro', 'read']);
  assert.throws(() => h.stateList('reading'), /unknown state/);
  assert.deepEqual(h.plan({ THEMES: 'yeye', STATES: 'gate,finale' }), ['yeye-gate', 'yeye-finale']);
  assert.equal(h.plan({}).length, 45);
});

test('主题键对上 _shot_parity.js 的 5 个官方主题', () => {
  const { THEMES } = require('../../scripts/_shot_parity.js');
  for (const name of Object.values(h.THEME_KEYS)) assert.ok(THEMES[name], name);
});

test('玩法:原型 KIT_GROUPS 现存 40 个键(已删 4 种旧玩法),每个都由生产构造器出 kit,且不带答案字段', () => {
  assert.equal(h.GAME_KEYS.length, 40);
  assert.equal(new Set(h.GAME_KEYS).size, 40);
  const dispatcher = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit/index.wxml'), 'utf8');
  for (const key of h.GAME_KEYS) {
    const kit = h.kitFor(key);
    assert.ok(kit && kit.type, key);
    assert.ok(dispatcher.includes("kit.type === '" + kit.type + "'"), key + ' → ' + kit.type + ' 不在分发器里');
    const json = JSON.stringify(kit);
    assert.doesNotMatch(json, /"(correct|answer|answerId|answerIds|answerOrder|pairs|correctId)"\s*:/, key + ' kit 带了答案字段(profile.answers 是玩家自己的填写,不算)');
  }
});

test('判定补丁:start 不改 kit;没有对错的玩法 wrong 为 n/a;plan 跳过 n/a', () => {
  for (const key of h.GAME_KEYS) {
    const kit = h.kitFor(key);
    assert.deepEqual(h.verdictPatch(key, 'start', kit), {});
    assert.ok(h.verdictPatch(key, 'correct', kit), key);
    if (h.NO_VERDICT.includes(key) || h.NO_WRONG.includes(key)) assert.equal(h.verdictPatch(key, 'wrong', kit), null, key);
    else assert.equal(h.verdictPatch(key, 'wrong', kit).passed, false, key);
  }
  const names = h.plan({ MODE: 'games', GAMES: 'qaPick,coin', LOOK: 'paper/yellow' });
  assert.deepEqual(names, ['games/paper-yellow-qaPick-start', 'games/paper-yellow-qaPick-correct', 'games/paper-yellow-qaPick-wrong',
    'games/paper-yellow-coin-start', 'games/paper-yellow-coin-correct']);
});

test('外观矩阵 = theme-look.js 的 4 外观 × 5 配色,XMAS 不在矩阵里;合成主题只经 look 字段带外观', () => {
  const m = h.lookMatrix();
  assert.equal(m.length, 20);
  assert.ok(!m.some((l) => l.palette === 'XMAS'));
  assert.deepEqual(h.parseLook('cyber/red'), { style: 'CYBER', palette: 'RED' });
  assert.throws(() => h.parseLook('PAPER/XMAS'), /unknown palette/);
  const t = h.syntheticTopic({ style: 'SURVIVAL', palette: 'BLUE' });
  assert.equal(t.look.style, 'SURVIVAL');
  assert.ok(!Object.values(h.THEME_KEYS).includes(t.topicName));
  assert.ok(!/^99\d+$/.test(String(t.topicId)), '不借官方主题 id');
  assert.equal(h.plan({ MODE: 'looks' }).length, 60);
});

test('生产护栏:只有回环地址算安全', () => {
  for (const u of ['http://127.0.0.1:8080', 'http://localhost/api', 'ws://127.0.0.1:9451', 'http://[::1]:80/x']) assert.equal(h.isLoopback(u), true, u);
  for (const u of ['', 'https://api.example.com', 'http://127.0.0.1.example.com', 'https://localhost.evil.com', 'http://10.0.0.1']) assert.equal(h.isLoopback(u), false, u);
});

// 2026-12-08 kitsB(lead FEEDBACK-games-r1 第 1 条):玩法的呈现方式跟原型 modeOf —— 整屏 / 弹窗那批进整屏外壳,其余是正文里的内嵌卡
test('玩法呈现:原型 KIT_FULL / KIT_POP 进整屏外壳,其余内嵌在阅读页里', () => {
  const FULL = ['album', 'shake', 'react', 'countdown', 'predict', 'random', 'stopwatch', 'hidden'];   // 原型 games.js KIT_FULL
  const POP = ['branch'];                                                                                // 原型 games.js KIT_POP
  for (const key of ['steps', 'react', 'shake', 'quiet', 'compass', 'shout', 'countdown', 'stopwatch', 'photoCheck', 'qaShot', 'typeIn', 'coin', 'dice', 'scan',
    'qaPick', 'sort', 'music', 'album', 'predict', 'random', 'hidden', 'branch']) {
    const m = h.gameMount(h.kitFor(key));
    // kitsB r6:拍照审核 / 拍照打卡在原型里是盖在故事上的取景层(KIT.photoCheck 的 .pvpop),不是正文里的卡 —— 也进整屏外壳
    const full = FULL.includes(key) || POP.includes(key) || key === 'photoCheck' || key === 'qaShot';
    assert.equal(m.inline, !full, key);
    assert.equal(m.playKit.show, full, key + ' show');
    assert.equal(m.playKit.kit.present, full ? 'full' : 'inline', key + ' present');
  }
});

test('演示内容跟原型 DEMO:九宫格是九个地名 + 已点亮 0/1/4,建档三项,相册最多四张(2026-12-08 games-r2/r3 反馈)', () => {
  const b = h.kitFor('bingo');
  assert.equal(b.title, '走到一处点亮一格，连成一线就换奖');
  assert.deepEqual(b.cellSpecs.map((c) => c.t), ['永嘉路', '慎成里', '嘉澜庭', '襄阳南路', '步高里', '建国西路', '陕西南路', '衡山路', '复兴中路']);
  assert.deepEqual(b.filledPositions, [0, 1, 4]);
  assert.deepEqual(h.kitFor('profile').questions.map((q) => q.label), ['你的代号', '你最想找回的东西', '你走路快还是慢']);
  // harness-fixtures2-1210:相册按服务端形状 —— 开局 config.album.images = [{url, line}](ARS 2907);
  // FEEDBACK 1210 P1(#313):albumKit 把作者配图原样放进组件绑定的 images(原来只进没人绑的 authorImages,线上开局只见空上传态);
  // 完成回执才是玩家照片(猜图 items[i].imageUrl 不变)
  const al = h.kitFor('album', { img: (n) => 'http://x/' + n });
  assert.equal(al.images.length, 4);
  assert.equal(al.completionEnabled, true);
  assert.equal(al.title, '相册');
  assert.equal(al.authorImages.length, 4);
  assert.equal(h.verdictPatch('album', 'correct', al).images.length, 2);
  assert.equal(h.kitFor('hidden', { img: (n) => 'http://x/' + n }).imageUrl, 'http://x/9914611.jpg');
  assert.deepEqual(h.kitFor('pricePair', { img: (n) => 'http://x/' + n }).items.map((x) => x.imageUrl),
    ['http://x/9914611.jpg', 'http://x/9914612.jpg', 'http://x/9914613.jpg', 'http://x/9914601.jpg']);
});

test('玩法 kit 交给页面前在逻辑层里重过一遍 JSON:数组得是逻辑层自己的 Array,否则 type: Array 的属性落回 [](games-r3:列表全空)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/_shot_states.js'), 'utf8');
  assert.match(src, /pk = JSON\.parse\(JSON\.stringify\(pk\)\);\s*const d = \{ playKit: pk \};/);
  assert.match(src, /'playKit\.kit': JSON\.parse\(JSON\.stringify\(Object\.assign\(\{\}, p\.data\.playKit\.kit, pt\)\)\)/);
});

test('演示内容跟原型 DEMO(续):逐字猜词「霞 _ 路」+ 七个候选字、以物换物四个交换项带人名、听歌识曲带播放器', () => {
  const hm = h.kitFor('hangman');
  assert.deepEqual(hm.slots.map((x) => x.kind === 'BLANK' ? '_' : x.ch).join(''), '霞_路');
  assert.deepEqual(hm.pool, ['霞', '飞', '路', '淮', '海', '南', '京']);
  assert.equal(hm.inputMode, 'pool');
  const bt = h.kitFor('barter');
  assert.deepEqual(bt.offers.map((x) => x.key), ['弄堂口的阿婆', '邮政大楼门卫', '唱片店老板', '路过的学生']);
  assert.match(h.kitFor('music').audioUrl, /quiz-sijige\.mp3$/);
  const rd = h.kitFor('random');
  assert.deepEqual([rd.cards.length, rd.drawCount], [0, 4], '翻卡:四张盖着的牌');
  // 仍然不带任何答案字段
  for (const k of ['hangman', 'barter', 'music', 'bingo']) assert.ok(!/"(answer|answerId|correct|answerOrder|pairs)"/.test(JSON.stringify(h.kitFor(k))), k);
});

test('拍物成卡走整屏外壳(取景层盖在故事上),不进正文流;普通内嵌玩法不受影响(games-r4)', () => {
  assert.equal(h.gameMount(h.kitFor('objectCard')).inline, false);
  assert.equal(h.gameMount(h.kitFor('objectCard')).playKit.show, true);
  assert.equal(h.gameMount(h.kitFor('sort')).inline, true);
});

test('护栏之前先等运行时:wx.request 和 App 都在了才去 mock(games-r5:刚启动的开发者工具报 wx.request not exists)', async () => {
  let n = 0;
  const mp = { evaluate: async () => { n += 1; if (n === 1) throw new Error('wx.request not exists'); return n >= 4; } };
  assert.equal(await h.waitRuntime(mp, { sleep: async () => {}, tries: 10 }), true);
  assert.equal(n, 4);
  await assert.rejects(() => h.waitRuntime({ evaluate: async () => false }, { sleep: async () => {}, tries: 3 }), /not ready/);
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/_shot_states.js'), 'utf8');
  const guard = src.slice(src.indexOf('async function guardNetwork'));
  assert.ok(guard.indexOf('await waitRuntime(mp)') > 0 && guard.indexOf('await waitRuntime(mp)') < guard.indexOf('mockWxMethod'), '等运行时要排在 mock 之前');
});

// proto/harness-r7(2026-12-09):原型 mp.html 暴露的每个 UI 状态函数都在小程序侧有名字 —— 有对应就有步骤,没有就在 MISSING 里写明原型画的是什么
test('原型全部状态函数:要么有小程序步骤,要么列为 MISSING,两边不重叠;默认 STATES 仍是 9 个', () => {
  const PROTO_FNS = 'showHome showBrief greet leaveConfirm lightbox endCard leaveChapter showGallery celebrate introCard themeOpening nextCard openStop arrive challenge hintLink doneView cast hintsList cluesList evidence rewards record settings playersSheet chatWith race notify watchSay arTurn rewardCard charCard hintPop eggCard recapSheet islandNotify shareCard widgetPreview openWalk statsStrip toast'.split(' ');
  assert.deepEqual(h.PROTO_STATE_NAMES, PROTO_FNS);
  for (const fn of PROTO_FNS) {
    const mapped = !!h.PROTO_STEPS[fn], missing = !!h.MISSING[fn];
    assert.ok(mapped !== missing, fn + (mapped ? ' 既有步骤又列为 MISSING' : ' 既没有步骤也没列 MISSING'));
    if (missing) assert.ok(h.MISSING[fn].length > 4, fn + ' MISSING 要写原型画的是什么');
  }
  assert.equal(h.PROTO_STATES.length + Object.keys(h.MISSING).length, PROTO_FNS.length);
  // 旧的 9 个状态与步骤原样保留
  assert.deepEqual(h.stateList(''), h.STATES);
  assert.deepEqual(h.STATE_STEPS.read, ['startIntro', 'skipFly', 'awaitGate', 'continueGate', 'previewFix', 'settleRead', ['wait', 600]]);
});

test('plan:STATES=proto / all / 点名;MISSING 点名报错并说出原型画的内容', () => {
  const proto = h.plan({ STATES: 'proto', THEMES: 'yimao' });
  assert.deepEqual(proto, h.PROTO_STATES.map((s) => 'yimao-' + s));
  assert.ok(!proto.includes('yimao-notify') && !proto.includes('yimao-showHome'));
  assert.equal(h.plan({ STATES: 'proto' }).length, 5 * h.PROTO_STATES.length);
  const all = h.plan({ STATES: 'all', THEMES: 'yeye' });
  assert.deepEqual(all.slice(0, 9), h.STATES.map((s) => 'yeye-' + s));
  assert.equal(all.length, 9 + h.PROTO_STATES.length);
  assert.deepEqual(h.plan({ STATES: 'cast,leaveConfirm,intro', THEMES: 'jiuwu' }), ['jiuwu-intro', 'jiuwu-leaveConfirm', 'jiuwu-cast']);
  assert.throws(() => h.stateList('notify'), /MISSING in the mini-program: .*横幅/);
  assert.throws(() => h.stateList('lightBox'), /unknown state lightBox/);
  assert.equal(h.plan({}).length, 45, '默认仍是 5 × 9');
});

test('每个状态的步骤都是 runStep 认识的(字符串步骤 / wait / call / await),await 的路径是数据路径', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/_shot_states.js'), 'utf8');
  const known = new Set([...src.matchAll(/case '([a-zA-Z]+)':/g)].map((m) => m[1]));
  for (const [name, steps] of Object.entries(h.STATE_STEPS)) {
    for (const st of steps) {
      if (typeof st === 'string') assert.ok(known.has(st), name + ': unknown step ' + st);
      else {
        assert.ok(['wait', 'call', 'await'].includes(st[0]), name + ': ' + st[0]);
        if (st[0] === 'wait') assert.ok(st[1] > 0);
        if (st[0] === 'await') assert.match(st[1], /^[a-zA-Z]+(\.[a-zA-Z]+)*$/);
      }
    }
  }
  // 弹层 / 半屏类状态都要等到可见再拍,不拍半截入场
  for (const s of ['greet', 'leaveConfirm', 'lightbox', 'openStop', 'doneView', 'cast', 'cluesList', 'evidence', 'charCard', 'openWalk']) {
    const steps = h.STATE_STEPS[s];
    const i = steps.findIndex((x) => Array.isArray(x) && x[0] === 'await');
    assert.ok(i >= 0, s + ' 没等可见');
    assert.ok(steps.slice(i + 1).some((x) => Array.isArray(x) && x[0] === 'wait' && x[1] >= 900), s + ' 可见后没等入场动画');
  }
});

test('_shot_parity 喂给游玩页的站点带 hint1 / hint2(normNode 读的键),hintLink 才有「看提示」', () => {
  const { convert } = require('../../scripts/_shot_parity.js');
  const nodes = convert('一猫三主').nodes;
  assert.ok(nodes.some((n) => n.hint1), '至少一个站有 hint1');
  for (const n of nodes) assert.equal(n.hint1, n.hint);
});

test('theme-settings-1208:LOOK / PAL / FONT 选任意外观 × 子类;MODE=sheet 拍画面风格面板', () => {
  assert.deepEqual(h.plan({ MODE: 'looks', LOOK: 'PAPER', PAL: 'RED', STATES: 'read' }), ['looks/paper-red-read']);
  assert.deepEqual(h.plan({ MODE: 'looks', LOOK: 'paper/red', FONT: 'kai', STATES: 'read' }), ['looks/paper-red-kai-read']);
  assert.equal(h.plan({ MODE: 'looks', LOOK: 'CYBER', STATES: 'read' }).length, 5);
  assert.equal(h.plan({ MODE: 'sheet' }).length, 20);
  assert.deepEqual(h.plan({ MODE: 'sheet', LOOK: 'STARDUST', PAL: 'XMAS' }), ['sheet/stardust-xmas']);
  assert.throws(() => h.lookSelection({ LOOK: 'PAPER', PAL: 'XMAS' }), /unknown palette/);
  assert.throws(() => h.lookSelection({ PAL: 'GREEN' }), /unknown palette/);
  assert.throws(() => h.lookSelection({ FONT: 'COMIC' }), /unknown font/);
});

test('慢放 / 逐帧:MOTION_SCALE 只收 0.1–50,FRAMES 逐帧名与原型侧同名,触发步之前才设慢放', () => {
  assert.equal(h.motionScale(''), 1);
  assert.equal(h.motionScale('10'), 10);
  assert.throws(() => h.motionScale('0'), /MOTION_SCALE/);
  assert.throws(() => h.motionScale('fast'), /MOTION_SCALE/);
  assert.deepEqual(h.frameOpts({}), { n: 24, gap: 100 });
  assert.throws(() => h.frameOpts({ FRAMES: '0' }), /FRAMES/);
  assert.equal(h.frameName('yimao', 'tools', 7), 'frames/yimao-tools/f007');
  assert.deepEqual(h.plan({ MODE: 'frames', THEMES: 'yimao', STATES: 'tools', FRAMES: '2' }), ['frames/yimao-tools/f000', 'frames/yimao-tools/f001']);
  // 末尾的 wait 去掉(那段正是要拍的),触发步 = 最后一个真正做事的步骤(await 不算)
  const f = h.frameSteps(h.STATE_STEPS.greet);
  assert.deepEqual(f.steps, [['call', 'openBriefGreet'], ['await', 'briefGreet.show']]);
  assert.equal(f.trigger, 0);
  const t = h.frameSteps(h.STATE_STEPS.tools);
  assert.equal(t.steps[t.trigger], 'openTools');
  assert.equal(h.frameSteps(h.STATE_STEPS.intro).trigger, -1);
});

test('慢放开关:utils/motion-scale.js 读 globalData.motionScale,未设时为 1(线上不设)', () => {
  const ms = require('../../utils/motion-scale.js');
  const g = global.getApp;
  try {
    global.getApp = () => ({ globalData: { motionScale: 10 } });
    assert.equal(ms.motionScale(), 10);
    assert.equal(ms.ms(300), 3000);
    global.getApp = () => ({ globalData: { motionScale: 'x' } });
    assert.equal(ms.ms(300), 300);
  } finally { global.getApp = g; }
});

test('MODE=flow:一个主题一条路 9 帧,名字带序号;每一步都是 runStep 认识的', () => {
  const names = h.plan({ MODE: 'flow', THEMES: 'yimao' });
  assert.deepEqual(names.slice(0, 2), ['flow/yimao-01-read', 'flow/yimao-02-unlock']);
  assert.equal(names.length, h.FLOW_SEQ.length);
  assert.deepEqual(h.FLOW_SEQ.map((f) => f[0]), ['read', 'unlock', 'play-open', 'play', 'verdict', 'continue-open', 'continue', 'back', 'tap-done']);
  assert.equal(h.plan({ MODE: 'flow' }).length, 5 * h.FLOW_SEQ.length);
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/_shot_states.js'), 'utf8');
  const known = new Set([...src.matchAll(/case '([a-zA-Z]+)':/g)].map((m) => m[1]));
  h.FLOW_SEQ.forEach(([name, steps]) => steps.forEach((st) => {
    if (typeof st === 'string') assert.ok(known.has(st), name + ': unknown step ' + st);
    else assert.ok(['wait', 'call', 'await'].includes(st[0]), name + ': ' + st[0]);
  }));
  assert.throws(() => h.plan({ MODE: 'flows' }), /unknown MODE flows/);
});

test('STORY-FLOW 1211 回头客三张:4 章路线停在第 3 章,前两章全完成带揭晓答案,第 3 章完成一站;存档 key 与 story-resume 同一把', () => {
  assert.deepEqual(h.RESUME_STATES, ['resume3', 'resume3top', 'resume3pick']);
  assert.deepEqual(h.plan({ MODE: 'resume' }), ['resume/chidao-resume3', 'resume/chidao-resume3top', 'resume/chidao-resume3pick']);
  assert.deepEqual(h.plan({ STATES: 'resume3pick' }), ['resume/chidao-resume3pick'], 'STATES 全是 resume* 时按回头客走');
  assert.throws(() => h.plan({ MODE: 'resume', STATES: 'resume9' }), /unknown resume state/);
  const { convert } = require('../../scripts/_shot_parity.js');
  const fx = h.resumeFixture(convert('迟到情书'));
  const [c1, c2, c3, c4] = fx.chapterIds;
  const of = (id) => fx.nodes.filter((n) => String(n.chapterId) === id);
  assert.ok(of(c1).concat(of(c2)).every((n) => n.done && n.answerReveal), '第 1、2 章每站完成且有揭晓答案');
  assert.equal(of(c3).filter((n) => n.done).length, 1);
  assert.equal(of(c4).filter((n) => n.done).length, 0);
  assert.ok(fx.nodes.length >= 10, '长路线 10+ 站');
  assert.equal(fx.runKey, h.RESUME_RUN);
  assert.throws(() => h.resumeFixture(convert('一猫三主')), /4-chapter/);
  const seed = h.resumeSeed(fx);
  const store = {};
  global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: () => {}, getStorageInfoSync: () => ({ keys: Object.keys(store) }) };
  try {
    const sr = require('../../pages/play/utils/story-resume.js');
    store[seed.key] = seed.value;
    const got = sr.read({ memberId: h.RESUME_MEMBER, activityId: '', topicId: fx.topicId, routeSessionId: h.RESUME_RUN });
    assert.deepEqual(got.gates, [c1, c2, c3], '页面读得到这份存档(同一把 key、同一局号)');
    assert.equal(got.pos.chapterId, c3);
    assert.equal(Object.keys(got.mine).length, 2);
  } finally { delete global.wx; }
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/_shot_states.js'), 'utf8');
  assert.match(src, /stub\.__harness = true;/);
  assert.match(src, /never shoot a page that can reach a server/, '回头客页面拍前断言请求桩在位');
});

test('STORY-FLOW 1211 回头客判红:跳回第 1 章视口里没有前几章内容 = 空白;续读落点压在顶栏下', () => {
  assert.deepEqual(h.resumeProblems('resume3top', { prior: 0, landTop: 300, head: 88 }), ['BLANK: no .chprior__h / .chprior__p / .nxd in view']);
  assert.deepEqual(h.resumeProblems('resume3pick', { prior: 0 }).length, 1);
  assert.deepEqual(h.resumeProblems('resume3top', { prior: 5 }), []);
  assert.deepEqual(h.resumeProblems('resume3', { prior: 0, landTop: 40, head: 88 }), ['resume target under HUD: top 40 < contentTop 88']);
  assert.deepEqual(h.resumeProblems('resume3', { prior: 0, landTop: 170, head: 88 }), []);
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/_shot_states.js'), 'utf8');
  assert.match(src, /throw new Error\('RESUME FAIL/, '有问题整轮判红(拍完再判)');
});
