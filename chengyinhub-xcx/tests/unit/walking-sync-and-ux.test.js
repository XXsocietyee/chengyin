'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const walkingSync = require('../../utils/walking-sync.js');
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

  // 进度达标触发 PROGRESS
  const hit2 = engine.update({ lat: 31.2304, lng: 121.4737, progress: 0.55, now: 4000 });
  assert.ok(hit2);
  assert.equal(hit2.id, 'pr1');

  // 原地驻留 > 45s 触发 DWELL
  const hit3 = engine.update({ lat: 31.2304, lng: 121.4737, progress: 0.55, now: 48000 });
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
  assert.match(playWxml, /class="play-dock"/);
  assert.match(playWxml, /class="clue-drawer"/);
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
  const ticketLines = shareCard.cardLines({ win: true, nodesText: '5/5', scored: true, scoreText: '98', medalName: '外滩夜行者', endingQuote: '每个转角都藏着旧日回声' }, '外滩三封信');
  assert.equal(ticketLines.medal, '外滩夜行者');
  assert.equal(ticketLines.quote, '每个转角都藏着旧日回声');
});
