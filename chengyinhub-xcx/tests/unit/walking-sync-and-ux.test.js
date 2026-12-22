'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const walkingSync = require('../../pages/play/utils/walking-sync.js');
const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');
const { cooldownSecondsFor } = require('../../pages/play/utils/mistake-cooldown.js');
const reviewView = require('../../pages/topic/utils/review-view.js');
const shareCard = require('../../subpackageJourney/utils/share-card.js');

test('walking-sync: haversine 距离、方位角与同向/反向防穿帮判定', () => {
  // 人民广场附近约 111 米北向位移
  const d = walkingSync.haversineM(31.2300, 121.4737, 31.2310, 121.4737);
  assert.ok(d > 105 && d < 118, `expected ~111m, got ${d}`);

  const north = walkingSync.bearingDeg(31.2300, 121.4737, 31.2310, 121.4737);
  assert.ok(north < 2 || north > 358, `expected ~0 deg, got ${north}`);

  const east = walkingSync.bearingDeg(31.2300, 121.4737, 31.2300, 121.4750);
  assert.ok(Math.abs(east - 90) < 2, `expected ~90 deg, got ${east}`);

  assert.equal(walkingSync.angleDiffDeg(350, 10), 20);
  assert.equal(walkingSync.isBearingAligned(15, 0, 55), true);
  assert.equal(walkingSync.isBearingAligned(180, 0, 55), false);

  const beatWithFallback = {
    id: 'b1',
    text: '看你的左手边，那扇铁门就是当年邮局后门。',
    fallbackText: '留意街角那扇老铁门，它是当年邮局的后门。',
    bearing: 90,
    bearingTolerance: 50,
  };
  assert.deepEqual(walkingSync.resolveBeatLine(beatWithFallback, 100), {
    text: beatWithFallback.text,
    aligned: true,
  });
  assert.deepEqual(walkingSync.resolveBeatLine(beatWithFallback, 270), {
    text: beatWithFallback.fallbackText,
    aligned: false,
  });

  // 无 fallbackText 且反向行走时，自动剔除方向短语防穿帮
  const beatStrip = {
    id: 'b2',
    text: '在你的右手边，石库门楣刻着 1932。',
    fallbackText: '',
    bearing: 0,
    bearingTolerance: 45,
  };
  const stripped = walkingSync.resolveBeatLine(beatStrip, 180);
  assert.equal(stripped.aligned, false);
  assert.doesNotMatch(stripped.text, /右手边/);
  assert.match(stripped.text, /石库门楣刻着 1932/);
});

test('walking-sync: LANDMARK / PROGRESS / DWELL 触发、去重与实时钟开场白', () => {
  const engine = walkingSync.createWalkingSync({
    beats: [
      { id: 'lm1', triggerType: 'LANDMARK', lat: 31.2304, lng: 121.4737, radiusM: 40, bearing: 0, text: '左手边就是旧书店', fallbackText: '旧书店就在这附近', audioUrl: 'https://www.chengyinhub.com/a.mp3', speaker: '沈青' },
      { id: 'pr1', triggerType: 'PROGRESS', progressMin: 0.5, text: '路程过半，天色慢了下来。' },
      { id: 'dw1', triggerType: 'DWELL', dwellSec: 45, text: '停下歇一歇也好，线索不会跑。' },
    ],
  });
  assert.equal(engine.count(), 3);

  // 先在远处，不触发
  assert.equal(engine.update({ lat: 31.2200, lng: 121.4737, heading: 180, progress: 0.1, now: 1000 }), null);

  // 走入地标但反向行走(180° vs 0°)，触发 fallbackText 且只触发一次
  const hit1 = engine.update({ lat: 31.2304, lng: 121.4737, heading: 180, progress: 0.2, now: 2000 });
  assert.ok(hit1);
  assert.equal(hit1.id, 'lm1');
  assert.equal(hit1.aligned, false);
  assert.equal(hit1.text, '旧书店就在这附近');
  assert.equal(hit1.speaker, '沈青');
  assert.equal(engine.update({ lat: 31.2304, lng: 121.4737, heading: 0, progress: 0.2, now: 3000 }), null, '同一节拍不重复触发');

  // 进度达标触发 PROGRESS(r17-L10:两条之间全局冷却 90s,所以放在 95s)
  assert.equal(engine.update({ lat: 31.2304, lng: 121.4737, progress: 0.55, now: 4000 }), null, '冷却期内只排队');
  const hit2 = engine.update({ lat: 31.2304, lng: 121.4737, progress: 0.55, now: 95000 });
  assert.ok(hit2);
  assert.equal(hit2.id, 'pr1');

  // 原地驻留 > 45s 触发 DWELL(上一条之后再等满冷却)
  const hit3 = engine.update({ lat: 31.2304, lng: 121.4737, progress: 0.55, now: 190000 });
  assert.ok(hit3);
  assert.equal(hit3.id, 'dw1');

  // 四时段真实时钟开场句
  assert.equal(walkingSync.timeOfDayOpener(new Date(2026, 10, 27, 8, 0)).label, '晨');
  assert.equal(walkingSync.timeOfDayOpener(new Date(2026, 10, 27, 13, 0)).label, '午');
  assert.equal(walkingSync.timeOfDayOpener(new Date(2026, 10, 27, 18, 0)).label, '黄昏');
  assert.equal(walkingSync.timeOfDayOpener(new Date(2026, 10, 27, 22, 0)).label, '夜');
});

test('walking-sync & story-narration: 静音键穿透与 0.25 音量闪避闭环', () => {
  let silentOpts = null;
  assert.equal(walkingSync.ensureAudioPlaysInSilentMode({ setInnerAudioOption: (o) => { silentOpts = o; } }), true);
  assert.deepEqual(silentOpts, { obeyMuteSwitch: false });

  assert.equal(walkingSync.duckVolume(0.4, true), 0.1);
  assert.equal(walkingSync.duckVolume(0.4, false), 0.4);
  assert.equal(walkingSync.duckVolume(1, true), 0.25);

  const duckEvents = [];
  let onEndCb = null;
  let playedSrc = '';
  const narration = createStoryNarration({
    wx: { setInnerAudioOption: (o) => { silentOpts = o; } },
    createAudio: () => ({
      stop() {},
      play() {},
      destroy() {},
      onEnded(cb) { onEndCb = cb; },
      onError() {},
      set src(v) { playedSrc = v; },
      get src() { return playedSrc; },
    }),
    duck: (on) => duckEvents.push(on),
  });
  let clipDone = false;
  assert.equal(narration.playClip({ key: 'corridor:lm1', url: 'https://www.chengyinhub.com/v.mp3', onEnd: () => { clipDone = true; } }), true);
  assert.deepEqual(duckEvents, [true]);
  onEndCb();
  assert.equal(clipDone, true);
  assert.deepEqual(duckEvents, [true, false]);
  narration.destroy();
});

test('分级错答微冷却: 轻松 3s / 电影与硬核 8s / 禁用或单测默认 0s', () => {
  assert.equal(cooldownSecondsFor({ difficulty: 'light' }), 3);
  assert.equal(cooldownSecondsFor({ difficulty: '★轻松漫游' }), 3);
  assert.equal(cooldownSecondsFor({ difficulty: 'movie' }), 8);
  assert.equal(cooldownSecondsFor({ difficulty: 'hardcore' }), 8);
  assert.equal(cooldownSecondsFor({ difficulty: '★★★深度推理' }), 8);
  assert.equal(cooldownSecondsFor({ mistakeCooldownSec: 5 }), 5);
  assert.equal(cooldownSecondsFor({ enabled: false, difficulty: 'hardcore' }), 0);
  assert.equal(cooldownSecondsFor({}), 0);
});

test('评价分布、三维评分编码与防剧透解析契约', () => {
  const encoded = reviewView.encodeReviewContents({
    spoiler: true,
    story: 5,
    play: 4,
    route: 5,
    tags: ['故事好', '地点选得好'],
    text: '结尾反转很震撼',
  });
  assert.equal(encoded, '[剧透] [氛围5/玩法4/实景5] 故事好，地点选得好。结尾反转很震撼');

  const dec = reviewView.decorateComment({
    id: 99,
    contents: encoded,
    ownerType: 2,
    imgArr: 'a.jpg;b.jpg',
  }, (u) => 'https://cdn.example/' + u);
  assert.equal(dec.isSpoiler, true);
  assert.equal(dec.spoilerRevealed, false);
  assert.equal(dec.verified, true);
  assert.deepEqual(dec.dimensions, ['氛围 5', '玩法 4', '实景 5']);
  assert.equal(dec.displayContents, '故事好，地点选得好。结尾反转很震撼');
  assert.deepEqual(dec.photos, ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg']);

  const bars = reviewView.buildRatingBars({ 5: 8, 4: 2 }, 10);
  assert.equal(bars.length, 5);
  assert.deepEqual(bars[0], { star: 5, count: 8, percent: 80 });
  assert.deepEqual(bars[1], { star: 4, count: 2, percent: 20 });
  assert.deepEqual(bars[4], { star: 1, count: 0, percent: 0 });
});

test('游玩页线索解锁、半高抽屉、实景参考图、扣放仪式与充能解锁提示契约', () => {
  const playWxss = read('pages/play/index.wxss');
  const playWxml = read('pages/play/index.wxml');
  const helpWxml = read('pages/play/play-help.wxml');
  const helpJs = read('pages/play/utils/play-help-panel.js');

  assert.doesNotMatch(playWxss, /\.fx-story__hd\.is-kitq \.fx-story__acts\{\s*display:\s*none;/);
  assert.doesNotMatch(playWxml, /class="play-dock"/);
  assert.match(playWxml, /themeBag\.inventoryEnabled && \(themeBag\.capacity > 0 \|\| themeBag\.counts\.items > 0\)/);
  // proto-1208 READ:有外观的主题顶栏只留一个背包入口(原型 storyHud),线索册钮只在老主题出
  // AUDIT-SYSTEM(业主 12-09 照原型去掉顶栏多出来的钮):线索册 / 案件册挪进「更多 → 本局线索」(原型 stop.js cluesList)
  assert.match(playWxml, /wx:if="\{\{!gameModule\.enabled && themeBag\.clues\[0\]\}\}" bindtap="openClueDrawer"/);
  // proto/sheetsA-r7:线索册改成原型 cluesList 底部卡(list-sheet,壳同工具卡),不再是自绘半高抽屉
  assert.match(helpWxml, /<list-sheet wx:if="\{\{clueDrawer\.show\}\}"/);   // r7c:挪进 .play 根节点
  assert.match(playWxml, /现场被围挡\/找不到？查看实景参考图继续/);
  assert.match(playWxml, /class="fd-ritual"/);
  assert.match(playWxml, /静默凝视 30 秒/);
  assert.match(helpWxml, /tapHintChargeOrb/);
  assert.match(helpJs, /onAccelerometerChange/);

  // 充能 6 次即可解锁免费提示，不再弹冷冰冰的确认框
  const store = {};
  const prevWx = global.wx;
  const prevApp = global.getApp;
  let vibrated = 0;
  let usedReq = null;
  global.wx = {
    getStorageSync: (k) => store[k],
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    vibrateShort: () => { vibrated += 1; },
  };
  global.getApp = () => ({ getUserID: () => '42' });
  try {
    const help = require('../../pages/play/utils/play-help-panel.js');
    const inst = Object.assign({
      data: Object.assign({ game: { nodeId: 11 } }, JSON.parse(JSON.stringify(help.data))),
      _routeState: { sessionId: '88' },
      setData(patch) { Object.assign(this.data, patch); },
    }, help.methods((url, method, data) => {
      usedReq = { url, method, data };
      return Promise.resolve({ code: 200, data: { level: 1, type: 'TEXT', content: '抬头看铜牌' } });
    }));
    inst.data.helpPanel.rows = [{ level: 1, type: 'TEXT', label: '文字提示', state: 'free', cost: 0, action: '免费', hintChallenge: { targetTaps: 6 }, content: null, contentType: '', charge: '', pending: false, error: '' }];
    inst.tapHelpRow({ currentTarget: { dataset: { level: 1, charge: '1' } } });
    assert.equal(inst.data.helpPanel.charge.active, true);
    assert.equal(usedReq, null);
    for (let i = 0; i < 6; i += 1) inst.tapHintChargeOrb();
    assert.equal(vibrated, 6);
    assert.equal(inst.data.helpPanel.charge, null);
    assert.ok(usedReq && usedReq.url === '/api/play/help/use');
  } finally {
    global.wx = prevWx;
    global.getApp = prevApp;
  }

  // 影院票根分享卡支持可选勋章与结局金句
  const ticketLines = shareCard.cardLines({ win: true, nodesText: '5/5', scored: true, scoreText: '98', medalName: '外滩夜行者', medalImg: 'https://cdn.example/m1.png', endingQuote: '每个转角都藏着旧日回声' }, '外滩三封信');
  assert.equal(ticketLines.medal, '外滩夜行者');
  assert.equal(ticketLines.medalImg, 'https://cdn.example/m1.png');
  assert.equal(ticketLines.quote, '每个转角都藏着旧日回声');
});

test('Wave4: walking-sync 支持 subtitle/content/line 兜底，且 play 章节链路与根回退保留 corridorBeats', () => {
  const beats = walkingSync.normalizeCorridorBeats([
    { id: 's1', triggerType: 'PROGRESS', progressMin: 0.2, subtitle: '沿着石库门砖墙往前走' },
    { id: 's2', triggerType: 'DWELL', dwellSec: 30, content: '驻足看看雕花门楣' },
    { id: 's3', triggerType: 'PROGRESS', progressMin: 0.8, line: '快到终点了' },
  ]);
  assert.equal(beats.length, 3);
  assert.equal(beats[0].text, '沿着石库门砖墙往前走');
  assert.equal(beats[1].text, '驻足看看雕花门楣');
  assert.equal(beats[2].text, '快到终点了');

  const playJs = read('pages/play/index.js');
  const buildChap = playJs.slice(playJs.indexOf('  buildChapter(d, nodes) {'), playJs.indexOf('  rebuild() {'));
  assert.match(buildChap, /corridorBeats:\s*c\.corridorBeats \|\| c\.corridor_beats \|\| d\.corridorBeats \|\| d\.corridor_beats/);
  const buildCards = playJs.slice(playJs.indexOf('  buildChapterCards(d, chapter) {'), playJs.indexOf('  _coverOf('));
  assert.match(buildCards, /corridorBeats:\s*c\.corridorBeats \|\| c\.corridor_beats/);
  const fromCard = playJs.slice(playJs.indexOf('  _chapterFromCard(card) {'), playJs.indexOf('  _nodeById('));
  assert.match(fromCard, /corridorBeats:\s*card\.corridorBeats \|\| card\.corridor_beats/);
  const initSync = playJs.slice(playJs.indexOf('  _initWalkingSync(chap) {'), playJs.indexOf('  _onWalkingLocation('));
  assert.match(initSync, /this\._rootCorridorBeats/);
  assert.match(initSync, /n\.advancedConfig\.corridorBeats/);
});

test('Wave4: playkit-view 透传 view 根 mistakeCooldownSec 与 branch.faceDownRitual，覆盖 8 类核心玩法', () => {
  const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
  const now = new Date('2026-11-27T12:00:00+08:00');
  const segs = [
    ['qa', { mode: 'PICK', title: 'q', options: [] }],
    ['sort', { prompt: 's', items: [] }],
    ['match', { prompt: 'm', left: [], right: [] }],
    ['classify', { prompt: 'c', bins: [], items: [] }],
    ['barter', { title: 'b', items: [], start: [], goals: [], offers: [] }],
    ['mixer', { title: 'mx', tracks: [] }],
    ['hangman', { title: 'h', slots: [] }],
    ['blindTaste', { title: 'bt', options: [] }],
  ];
  for (const [key, seg] of segs) {
    const kit = pickPlayKit({ sessionId: 1, version: 1, mistakeCooldownSec: 8, playKit: { [key]: seg } }, now);
    assert.equal(kit.mistakeCooldownSec, 8, `${key} 应回退读取 view.mistakeCooldownSec`);
    const segOverride = pickPlayKit({ sessionId: 1, version: 1, mistakeCooldownSec: 8, playKit: { [key]: Object.assign({ mistakeCooldownSec: 5 }, seg) } }, now);
    assert.equal(segOverride.mistakeCooldownSec, 5, `${key} 应优先读取 seg.mistakeCooldownSec`);
  }

  for (const comp of ['playkit-barter', 'playkit-mixer', 'playkit-hangman', 'playkit-blindtaste']) {
    const js = read(`pages/playkit/components/${comp}/index.js`);
    const wxml = read(`pages/playkit/components/${comp}/index.wxml`);
    assert.match(js, /mistake-cooldown\.js/, `${comp} 须接入 mistake-cooldown.js`);
    assert.match(js, /mistakeCooldownSec:\s*\{\s*type:\s*Number/, `${comp} 须声明 mistakeCooldownSec 属性`);
    assert.match(wxml, /class="pk-cd[" ]/, `${comp} 须渲染冷却条`);   // 1219 R6:hangman 的条子带 is-idle 占位类
  }

  const branchKit = pickPlayKit({
    sessionId: 2, version: 1,
    playKit: { branch: { currentStep: { id: 'epilogue', title: '尾声', body: '静候', options: [], faceDownRitual: { durationSeconds: 30, prompt: '扣下手机听海风' } } } },
  }, now);
  assert.deepEqual(branchKit.faceDownRitual, { durationSeconds: 30, prompt: '扣下手机听海风' });

  const playJs = read('pages/play/index.js');
  assert.match(playJs, /mistakeCooldownSec:\s*node\.mistakeCooldownSec/);
  assert.match(playJs, /remoteFallbackImage:\s*node\.remoteFallbackImage/);
  assert.match(playJs, /kit\.type === 'branch' && kit\.faceDownRitual[\s\S]*?this\._openFaceDownRitual\(kit\.faceDownRitual\)/);
  assert.match(playJs, /typeof cfg === 'number' \? cfg : \(o\.seconds != null \? o\.seconds : o\.durationSeconds\)/);
  assert.match(playJs, /o\.prompt \|\| o\.hint/);
});

test('Wave4: hintChallenge 支持 target 与 prompt，并在停止/切后台时调用 wx.stopAccelerometer', () => {
  const prevWx = global.wx;
  const prevApp = global.getApp;
  let stopped = 0;
  let offCalled = 0;
  global.wx = {
    startAccelerometer: () => {},
    onAccelerometerChange: () => {},
    offAccelerometerChange: () => { offCalled += 1; },
    stopAccelerometer: () => { stopped += 1; },
    vibrateShort: () => {},
  };
  global.getApp = () => ({ getUserID: () => '7' });
  try {
    const help = require('../../pages/play/utils/play-help-panel.js');
    const projected = help.project({
      enabled: true,
      hintChallenge: { target: 4, prompt: '摇晃 4 次唤醒信号' },
      layers: [{ level: 1, type: 'TEXT', usable: true, free: true }],
    });
    assert.deepEqual(projected.rows[0].hintChallenge, { target: 4, prompt: '摇晃 4 次唤醒信号' });
    const inst = Object.assign({
      data: Object.assign({ game: { nodeId: 11 } }, JSON.parse(JSON.stringify(help.data))),
      _routeState: { sessionId: '88' },
      setData(patch) { Object.assign(this.data, patch); },
    }, help.methods(() => Promise.resolve({ code: 200, data: { level: 1, type: 'TEXT', content: '线索' } })));
    inst.data.helpPanel.rows = projected.rows;
    inst.data.helpPanel.hintChallenge = projected.hintChallenge;
    inst.tapHelpRow({ currentTarget: { dataset: { level: 1, charge: '1' } } });
    assert.equal(inst.data.helpPanel.charge.targetTaps, 4);
    assert.equal(inst.data.helpPanel.charge.prompt, '摇晃 4 次唤醒信号');
    inst.cancelHintCharge();
    assert.equal(offCalled, 1);
    assert.equal(stopped, 1);
  } finally {
    global.wx = prevWx;
    global.getApp = prevApp;
  }

  const playJs = read('pages/play/index.js');
  const suspendBody = playJs.slice(playJs.indexOf('  _suspendForeground() {'), playJs.indexOf('  onUnload() {'));
  assert.match(suspendBody, /this\._stopFaceDownRitual\(\)/);
  assert.match(suspendBody, /this\._stopHintCharge\(\)/);
});

test('Wave4: 底部悬浮坞已收纳至顶栏、户外浅底高对比与减弱动态护栏', () => {
  const playWxml = read('pages/play/index.wxml');
  const playWxss = read('pages/play/index.wxss');
  const helpWxss = read('pages/play/play-help.wxss');
  const surfaceWxss = read('pages/playkit/style/play-surface.wxss');
  const lookWxss = read('pages/play/look-tokens.wxss');

  assert.doesNotMatch(playWxml, /class="play-dock"/);
  assert.match(playWxml, /class="corridor-cue"[^>]*top:calc\(\{\{chrome\.contentTop\}\}px \+ 148rpx\)/);
  assert.match(playWxss, /\.corridor-cue\{[^}]*z-index:var\(--cy-z-popover\)/);
  assert.match(playWxss, /\.fd-ritual\{[^}]*z-index:var\(--cy-z-toast\)/);

  assert.match(surfaceWxss, /#7B1212/);
  assert.match(lookWxss, /#7B1212/);

  // proto/pop-r7b:提示改成原型 hintPop(充能球是 .hl__orb 圆环,无过渡),减弱动态护栏落在行与转圈上
  assert.match(helpWxss, /\.play--reduced-motion \.hl__row \{ transition: none; \}/);
  assert.match(playWxss, /\.play--reduced-motion \.gp2__cd-fill, \.play--reduced-motion \.fd-ritual__ring\{\s*transition:none;\s*\}/);
  assert.match(surfaceWxss, /\.pk--reduced \.pk-cd__fill \{\s*transition: none;\s*\}/);
});

test('Wave4: 3D 金属勋章接入结算页与双海报、防孤字换行、评价标签与后端维度、首页筛选', () => {
  const journeyView = require('../../subpackageJourney/utils/journey-view.js');
  const routeCard = require('../../pages/play/utils/route-card.js');

  const report = journeyView.reportView({
    scopeKind: 'RUN', runState: 'COMPLETED', completionKind: 'LEGITIMATE_COMPLETION',
    completedNodes: 5, totalNodes: 5,
    finishMedalImg: 'https://cdn.example/medal-3d.png',
    finishMedalName: '苏州河夜巡徽章',
    endingQuote: '每一盏桥灯都记得你的脚步',
  });
  assert.equal(report.medalImg, 'https://cdn.example/medal-3d.png');
  assert.equal(report.medalName, '苏州河夜巡徽章');
  assert.equal(report.endingQuote, '每一盏桥灯都记得你的脚步');

  const settleWxml = read('subpackageJourney/pages/settle/index.wxml');
  const settleJs = read('subpackageJourney/pages/settle/index.js');
  assert.match(settleWxml, /<image wx:if="\{\{\(heroMedalSrc \|\| report\.medalImg\) && !medalImgBroken\}\}" class="st-hero__medal" src="\{\{heroMedalSrc \|\| report\.medalImg\}\}" mode="aspectFit" binderror="onMedalImgError" \/>/);
  assert.match(settleJs, /d\.finishMedalImg \|\| d\.medalImg/);
  assert.match(settleJs, /wx\.getImageInfo/);

  // 防止中文标题第二行落单一个字
  const wrapped = shareCard.wrapTitle('七张没有邮戳的明信片', (s) => Array.from(s).length * 10, 90, 2);
  assert.deepEqual(wrapped, ['七张没有邮戳的明', '信片']);

  // share-card 支持绘制真实 medalImg
  const drawCalls = [];
  const ctx = new Proxy({ measureText: (s) => ({ width: String(s).length * 14 }), createLinearGradient: () => ({ addColorStop() {} }) }, {
    get(t, k) { if (k in t) return t[k]; return (...a) => { drawCalls.push([k, a]); }; },
    set(t, k, v) { t[k] = v; return true; },
  });
  shareCard.draw(ctx, 360, 450, { kicker: '已通关', title: '七张没有邮戳的明信片', medal: '邮差之印', quote: '愿信抵达', meta: '节点 5/5', medalImage: { w: 200 } }, 1, null);
  assert.ok(drawCalls.some(([k]) => k === 'drawImage'), '传入 medalImage 时必须绘制真实勋章图');

  // route-card 支持绘制 finishMedalImg
  const rcCalls = [];
  const rcCtx = new Proxy({ measureText: (s) => ({ width: Array.from(String(s)).length * 20 }), createLinearGradient: () => ({ addColorStop() {} }) }, {
    get(t, k) { if (k in t) return t[k]; return (...a) => { rcCalls.push(k); }; },
    set: () => true,
  });
  const rcModel = routeCard.cardModel({ track: [{ lat: 31.23, lng: 121.47 }, { lat: 31.24, lng: 121.48 }], name: '外滩三封信', finishMedalImg: 'https://cdn.example/m.png' });
  assert.equal(rcModel.medalImg, 'https://cdn.example/m.png');
  routeCard.drawCard(rcCtx, rcModel, 1, null, null, { w: 120 });
  assert.ok(rcCalls.includes('drawImage'), 'route-card 传入 medalImage 时应绘制勋章图');

  // topic review-view 保留后端 dimensions map 与 tags
  const dec = reviewView.decorateComment({
    id: 101,
    contents: '剧情非常动人',
    dimensions: { 氛围: 5, 玩法: 4, 实景: 5 },
    tags: ['故事好', '地点选得好'],
  });
  assert.deepEqual(dec.dimensions, ['氛围 5', '玩法 4', '实景 5']);
  assert.deepEqual(dec.tags, ['故事好', '地点选得好']);

  const topicWxml = read('pages/topic/index/index.wxml');
  assert.match(topicWxml, /class="rev-tags" wx:if="\{\{item\.tags\.length\}\}"/);
  assert.match(topicWxml, /class="rev-tag"/);

  // 首页搜索与分类筛选已按业主 12-01 要求撤回，首页保持生产版式。
});

test('Wave5: playKit 嵌套 mistakeCooldownSec/hintChallenge、remoteFallbackImage 兜底、voice 别名与清场 polish', () => {
  const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
  const now = new Date('2026-11-27T12:00:00+08:00');

  // 1) view.playKit.mistakeCooldownSec 嵌套回退优先级：seg > view.playKit > view
  const qaNested = pickPlayKit({
    sessionId: 10, version: 1,
    mistakeCooldownSec: 3,
    playKit: {
      mistakeCooldownSec: 7,
      hintChallenge: { target: 5, prompt: '摇一摇充能' },
      remoteFallbackImage: 'https://cdn.example/ref-playkit.jpg',
      qa: { mode: 'PICK', title: '看门牌', options: [] },
    },
  }, now);
  assert.equal(qaNested.mistakeCooldownSec, 7);
  assert.deepEqual(qaNested.hintChallenge, { target: 5, prompt: '摇一摇充能' });
  assert.equal(qaNested.referenceUrl, 'https://cdn.example/ref-playkit.jpg');

  // seg.referenceImage 与 seg.remoteFallbackImage 优先于 view.playKit / view
  const qaSegFallback = pickPlayKit({
    sessionId: 11, version: 1,
    remoteFallbackImage: 'https://cdn.example/ref-view.jpg',
    playKit: { qa: { mode: 'TYPE', title: '找字', remoteFallbackImage: 'https://cdn.example/ref-seg.jpg' } },
  }, now);
  assert.equal(qaSegFallback.referenceUrl, 'https://cdn.example/ref-seg.jpg');

  const qaViewFallback = pickPlayKit({
    sessionId: 12, version: 1,
    remoteFallbackImage: 'https://cdn.example/ref-view.jpg',
    playKit: { qa: { mode: 'TYPE', title: '找字' } },
  }, now);
  assert.equal(qaViewFallback.referenceUrl, 'https://cdn.example/ref-view.jpg');

  // hangman 同步支持 view.playKit.remoteFallbackImage / view.remoteFallbackImage / seg.remoteFallbackImage
  const hmNested = pickPlayKit({
    sessionId: 13, version: 1,
    playKit: {
      mistakeCooldownSec: 6,
      hintChallenge: { target: 4 },
      remoteFallbackImage: 'https://cdn.example/hm-fallback.jpg',
      hangman: { title: '猜字', slots: [] },
    },
  }, now);
  assert.equal(hmNested.mistakeCooldownSec, 6);
  assert.deepEqual(hmNested.hintChallenge, { target: 4 });
  assert.equal(hmNested.referenceUrl, 'https://cdn.example/hm-fallback.jpg');

  // 2) walking-sync 支持 b.voice 音频别名（包括仅配 voice 无文字节拍）
  const beats = walkingSync.parseCorridorBeats([
    { id: 'v1', triggerType: 'PROGRESS', progressMin: 0.3, text: '听见钟声', voice: 'https://cdn.example/bell.mp3' },
    { id: 'v2', triggerType: 'PROGRESS', progressMin: 0.6, voice: 'https://cdn.example/only-voice.mp3' },
  ]);
  assert.equal(beats.length, 2);
  assert.equal(beats[0].audioUrl, 'https://cdn.example/bell.mp3');
  assert.equal(beats[1].audioUrl, 'https://cdn.example/only-voice.mp3');

  // 3) _stopHintCharge() 清理 charge.active=false，切后台回来不留死弹层
  const help = require('../../pages/play/utils/play-help-panel.js');
  const inst = Object.assign({
    data: Object.assign({ game: { nodeId: 11 } }, JSON.parse(JSON.stringify(help.data))),
    _routeState: { sessionId: '88' },
    setData(patch) { Object.assign(this.data, patch); },
  }, help.methods(() => Promise.resolve({ code: 200, data: {} })));
  inst.data.helpPanel.charge = { active: true, level: 1, progress: 50, taps: 3, targetTaps: 6 };
  inst._stopHintCharge();
  assert.equal(inst.data.helpPanel.charge.active, false);

  // 4) pk--reduced 挂在 qa / classify / sort / match 根容器；settle 勋章无 border-radius:50% 与 filter:drop-shadow
  for (const comp of ['playkit-qa', 'playkit-classify', 'playkit-sort', 'playkit-match']) {
    assert.match(read(`pages/playkit/components/${comp}/index.wxml`), /pk--reduced/, `${comp} 根容器须挂 pk--reduced`);
  }
  const settleWxss = read('subpackageJourney/pages/settle/index.wxss');
  const medalRule = settleWxss.match(/\.st-hero__medal\s*\{[^}]*\}/)[0];
  assert.doesNotMatch(medalRule, /border-radius|drop-shadow/);
  assert.match(medalRule, /z-index:\s*2/);
});
