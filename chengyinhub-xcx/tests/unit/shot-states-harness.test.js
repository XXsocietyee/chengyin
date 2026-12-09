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

test('玩法:原型 KIT_GROUPS 的 44 个键,每个都由生产构造器出 kit,且不带答案字段', () => {
  assert.equal(h.GAME_KEYS.length, 44);
  assert.equal(new Set(h.GAME_KEYS).size, 44);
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
    if (h.NO_VERDICT.includes(key)) assert.equal(h.verdictPatch(key, 'wrong', kit), null, key);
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
  const al = h.kitFor('album', { img: (n) => 'http://x/' + n });
  assert.equal(al.images.length, 4);
  assert.equal(al.completionEnabled, false);
  // games-r4:相册 / 找东西 / 猜图没图 —— 夹具要的文件名(a.jpg、hidden.jpg、p0.jpg)不在 HARNESS.md 让拷的那批里;
  // 现在用原型 assets 的原名,且形状是组件真读的那个(相册 images[i].url、猜图 items[i].imageUrl)
  assert.deepEqual(al.images.map((x) => x.url), ['http://x/9914611.jpg', 'http://x/9914612.jpg', 'http://x/9914613.jpg', 'http://x/9914611.jpg']);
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
