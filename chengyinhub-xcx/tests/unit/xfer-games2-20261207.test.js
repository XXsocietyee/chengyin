// 2026-12-07 原型 → 正式 · 玩法通道第二波(xfer/games2):
// 硬币 / 六面骰上共用画布渲染器、拍照打卡取景弹出、听歌识曲拖动定位、故事流入口卡种类角标、陪伴宠物 / 角色。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const renderer = require('../../pages/playkit/utils/d20-renderer.js');

/** 假画布:记录每帧画了什么,rAF 手动推进 */
function surface() {
  let calls = [];
  let id = 0;
  const frames = new Map();
  const ctx = { clearRect() { calls = []; }, createRadialGradient() { return { addColorStop() {} }; }, createLinearGradient() { return { addColorStop() {} }; } };
  for (const m of ['setTransform', 'save', 'restore', 'translate', 'scale', 'rotate', 'fillRect', 'beginPath', 'moveTo', 'lineTo',
    'closePath', 'fill', 'stroke', 'clip', 'transform', 'fillText', 'arc', 'setLineDash']) {
    ctx[m] = (...args) => calls.push([m].concat(args));
  }
  return {
    getContext() { return ctx; },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(key) { frames.delete(key); },
    step() { const [key, fn] = frames.entries().next().value; frames.delete(key); fn(); },
    get calls() { return calls; }, get pending() { return frames.size; },
  };
}

test('D6 网格:六个点数面各一,相对两面之和为 7,每个点数都能转到正对玩家且点位朝上', () => {
  const mesh = renderer.meshD6();
  const valued = mesh.faces.filter((f) => f.value);
  assert.deepEqual(valued.map((f) => f.value).sort(), [1, 2, 3, 4, 5, 6]);
  for (const face of valued) {
    const opposite = valued.find((o) => o.normal.every((n, i) => Math.abs(n + face.normal[i]) < 1e-9));
    assert.equal(face.value + opposite.value, 7);
    const q = renderer.orientSolid(face);
    const n = renderer.rotate(q, face.normal);
    assert.ok(n[2] > .999, '点数面正对镜头');
    assert.ok(renderer.rotate(q, face.up)[1] > .999, '点位朝上');
  }
  assert.equal(mesh.faces.length, 6 + 12 + 8, '六个面 + 十二条倒角棱 + 八个角');
});

test('D6 渲染器:roll 转起来,settle 落到服务端点数后才回调;减少动态效果直接落定;颗数跟着点数走', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const canvas = surface();
  let done = 0;
  const dice = renderer.createD6Renderer(canvas, 320, 220, 1, 2, () => done++, (e) => { throw e; });
  const before = JSON.stringify(canvas.calls);
  dice.roll(false);
  t.mock.timers.tick(300); canvas.step();
  assert.notEqual(JSON.stringify(canvas.calls), before, '旋转必须改变投影');
  dice.settle([4], false);
  // 2026-12-07 业主:与 HTML 原型一致(kitsC)—— 掷出那一段走满 ROLL_MS(220π ≈ 691ms)才开始 1150ms 落定
  t.mock.timers.tick(600); canvas.step();
  assert.equal(done, 0, '还在落');
  t.mock.timers.tick(700); canvas.step();
  assert.equal(done, 0, '落定要走满 1150ms');
  t.mock.timers.tick(500); canvas.step();
  assert.equal(done, 1, '落定那一刻回调一次');
  assert.equal(canvas.pending, 0, '落定后不再请求帧');
  dice.roll(true);
  assert.equal(canvas.pending, 0, '减少动态效果:不转');
  dice.settle([2, 5], true);
  assert.equal(done, 2);
  assert.throws(() => dice.settle([7], true), /1–6/);
  assert.throws(() => dice.settle([1, 2, 3], true), /数量/);
  dice.roll(false); dice.dispose();
  assert.equal(canvas.pending, 0, '销毁即停');
});

test('硬币渲染器:翻 2.2 秒落到那一面才回调;rest 直接摆好不回调;停着不自转', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const canvas = surface();
  let done = 0;
  const coin = renderer.createCoinRenderer(canvas, 300, 230, 2, () => done++, (e) => { throw e; });
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '正'), '开局正面朝人');
  coin.idle(true);
  assert.equal(canvas.pending, 0);
  coin.idle(false);
  // r7 评审:停着时正面朝人不动,只在抛的时候翻(原先断言慢慢自转)
  assert.equal(canvas.pending, 0, '停着时正面朝人静止');
  coin.flip('TAILS', false);
  t.mock.timers.tick(1000); canvas.step();
  assert.equal(done, 0);
  t.mock.timers.tick(1300); canvas.step();
  assert.equal(done, 1);
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '反'), '落定反面朝上');
  coin.rest('HEADS');
  assert.equal(done, 1, 'rest 不回调');
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '正'));
  coin.flip('HEADS', true);
  assert.equal(done, 2, '减少动态效果:直接落定并回调');
  coin.idle(false); coin.dispose();
  assert.equal(canvas.pending, 0);
});

test('硬币 / 六面骰组件不再占关键帧,画布坏了有静态兜底', () => {
  for (const kit of ['playkit-coinflip', 'playkit-diceroll']) {
    const wxss = read('pages/playkit/components/' + kit + '/index.wxss');
    assert.ok(!/@keyframes/.test(wxss), kit + ' 不再有 @keyframes');
    assert.ok(!/animation:/.test(wxss), kit + ' 不再有 CSS 动画');
  }
  const coin = read('pages/playkit/components/playkit-coinflip/index.wxml');
  assert.match(coin, /id="coinCanvas"/);
  assert.match(coin, /wx:else class="cf__disc"/);
  const dice = read('pages/playkit/components/playkit-diceroll/index.wxml');
  assert.equal((dice.match(/id="d6Canvas"/g) || []).length, 2, '整屏与内嵌各一块画布(两套构图互斥)');
  assert.equal((dice.match(/catchtap="onRetryD6"/g) || []).length, 2, '画布坏了出静态点位骰子 + 一句说明 + 重试');
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/playkit/components/playkit-coinflip/faces.js')), 'SVG 币面模块已删');
});

/** 组件挂载(同 audit-f02b-playkit 的 mount):observer 按字段触发,wx 可补 */
function mount(file, props = {}, wxExtra = {}) {
  let def;
  global.getApp = () => ({ globalData: {} });
  global.wx = Object.assign({ showToast() {}, vibrateShort() {}, getStorageSync() {}, setStorageSync() {},
    getSystemInfoSync: () => ({}), getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 2 }), nextTick: (fn) => fn() }, wxExtra);
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  const resolved = require.resolve(file);
  delete require.cache[resolved];
  require(file);
  const data = {};
  (def.behaviors || []).forEach((b) => Object.assign(data, JSON.parse(JSON.stringify((b && b.data) || {}))));
  Object.assign(data, JSON.parse(JSON.stringify(def.data || {})));
  Object.entries(def.properties || {}).forEach(([k, v]) => { data[k] = JSON.parse(JSON.stringify(v.value === undefined ? null : v.value)); });
  const vm = { data, triggered: [], triggerEvent(name, detail) { this.triggered.push([name, detail]); }, def, selectComponent: () => null };
  Object.entries(def.methods || {}).forEach(([k, fn]) => { vm[k] = fn.bind(vm); });
  const observers = Object.entries(def.observers || {});
  vm.setData = (patch) => { Object.assign(vm.data, patch); };
  vm.setProps = (patch) => {
    Object.assign(vm.data, patch);
    const keys = Object.keys(patch);
    observers.forEach(([spec, fn]) => {
      const fields = spec.split(',').map((s) => s.trim());
      if (fields.some((f) => keys.includes(f))) fn.apply(vm, fields.map((f) => vm.data[f]));
    });
  };
  vm.setProps(props);
  return vm;
}

test('六面骰组件:画布在时等落定回调才报点数和,画布坏了立刻报出来并回落静态骰子', () => {
  const canvas = surface();
  const vm = mount('../../pages/playkit/components/playkit-diceroll/index.js', { mode: 'd6' });
  vm.createSelectorQuery = () => ({ select() { return { fields() { return { exec(cb) { cb([{ node: canvas, width: 320, height: 220 }]); } }; } }; } });
  vm.def.lifetimes.attached.call(vm);
  vm.def.lifetimes.ready.call(vm);
  vm.setProps({ show: true });
  assert.ok(vm._d6, '整屏打开就挂上画布');
  vm.onRoll();
  assert.equal(canvas.pending, 1, '请求在路上时骰子先转起来');
  const realNow = Date.now; let now = realNow();
  Date.now = () => now;
  try {
    vm.setProps({ values: [3] });
    assert.equal(vm.data.sum, 0, '还在落:不先报和');
    // 2026-12-07 业主:与 HTML 原型一致(kitsC)—— 先走满掷出段(ROLL_MS),再 1150ms 落定
    now += 700; canvas.step();
    assert.equal(vm.data.sum, 0, '掷出段刚走完:开始落定');
    now += 1200; canvas.step();
    assert.equal(vm.data.sum, 3, '落定那一刻报和');
    assert.ok(vm.triggered.some((t) => t[0] === 'settled'));
  } finally { Date.now = realNow; }
  vm._d6Settled = { sum: 9, sub: 'x', hint: '再摇一次' };
  vm.onD6CanvasError();
  assert.equal(vm.data.d6Error, true);
  assert.equal(vm.data.sum, 9, '画布坏了,等落定的那一下立刻报出来');
  assert.equal(vm._d6, null);
});

test('硬币组件:画布翻完才报结果;重开已有结果直接摆好那一面;画布坏了出静态银币', () => {
  const canvas = surface();
  const vm = mount('../../pages/playkit/components/playkit-coinflip/index.js', { headsLabel: '正', headsAction: '喝', tailsLabel: '反', tailsAction: '唱' },
    { onAccelerometerChange() {}, offAccelerometerChange() {}, startAccelerometer() {}, stopAccelerometer() {} });
  vm.createSelectorQuery = () => ({ select() { return { fields() { return { exec(cb) { cb([{ node: canvas, width: 300, height: 230 }]); } }; } }; } });
  vm.def.lifetimes.attached.call(vm);
  vm.def.lifetimes.ready.call(vm);
  vm.setProps({ show: true });
  assert.ok(vm._coin, '打开即挂画布');
  const realNow = Date.now; let now = realNow();
  Date.now = () => now;
  try {
    vm.onFlip();
    vm.setProps({ face: 'TAILS' });
    assert.equal(vm.data.big, '翻着…');
    now += 2300; while (canvas.pending) canvas.step();
    assert.equal(vm.data.big, '反');
    assert.equal(vm.data.shown, 'TAILS');
  } finally { Date.now = realNow; }
  vm.onCoinCanvasError();
  assert.equal(vm.data.coinError, true);
  assert.equal(vm._coin, null);
});

test('拍照打卡:整屏快门只开相机、底栏「从相册选」只开相册;交上去的照片留在取景卡里,换站清空;等判时整屏扫绿', () => {
  const sources = [];
  let success = null;
  const vm = mount('../../pages/playkit/components/playkit-qa/index.js', { mode: 'shot', show: true },
    { chooseMedia(o) { sources.push(o.sourceType.join('+')); success = o.success; } });
  vm._qaContext = () => 'c'; vm._isQaContextCurrent = () => true;
  vm.onCta();
  assert.deepEqual(sources, ['camera']);
  success({ tempFiles: [{ tempFilePath: '/tmp/a.jpg', size: 10 }] });
  assert.equal(vm.data.shotPath, '/tmp/a.jpg');
  assert.ok(vm.triggered.some((t) => t[0] === 'shoot' && t[1].tempFilePath === '/tmp/a.jpg'), '提交链照旧:选到就交');
  vm.setData({ submitted: false });
  vm.onShotAlbum();
  assert.deepEqual(sources, ['camera', 'album']);
  const inline = mount('../../pages/playkit/components/playkit-qa/index.js', { mode: 'shot', show: true, inline: true },
    { chooseMedia(o) { sources.push(o.sourceType.join('+')); } });
  inline._qaContext = () => 'c'; inline._isQaContextCurrent = () => true;
  inline.onCta();
  assert.equal(sources[sources.length - 1], 'camera+album', '内嵌没有底栏,快门两样都给');
  const wxml = read('pages/playkit/components/playkit-qa/index.wxml');
  assert.match(wxml, /class="qs__frame/);
  assert.match(wxml, /bindtap="onShotAlbum"/);
  assert.match(wxml, /class="pcw" change:on="\{\{wash\.run\}\}"/);
  assert.match(wxml, /wx:if="\{\{show && !inline && mode === 'shot'\}\}"/);
  const js = read('pages/playkit/components/playkit-qa/index.js');
  assert.match(js, /if \(fresh && this\.data\.shotPath\) this\.setData\(\{ shotPath: '' \}\);/);
});

test('听歌识曲拖动定位:点波形算比例交给页面,页面只在这一站音频在放时 seek', () => {
  const vm = mount('../../pages/playkit/components/playkit-qa/index.js', { mode: 'pick', audioUrl: 'a.mp3' });
  vm.createSelectorQuery = () => ({ select() { return { boundingClientRect(cb) { return { exec() { cb({ left: 100, width: 200 }); } }; } }; } });
  vm.onSeekWave({ detail: { x: 150 } });
  assert.equal(vm.triggered.length, 0, '还不知道时长:不响应');
  vm.setProps({ audioDuration: 120 });
  vm.onSeekWave({ detail: { x: 150 } });
  assert.deepEqual(vm.triggered.at(-1), ['seek', { ratio: .25 }]);
  vm.onSeekWave({ detail: { x: 999 } });
  assert.deepEqual(vm.triggered.at(-1), ['seek', { ratio: 1 }]);
  assert.match(read('pages/playkit/components/playkit/index.wxml'), /bind:audio="onAudio" bind:seek="onSeek"/);
  assert.match(read('pages/play/index.js'), /case 'seek': this\._seekPlayKitAudio\(detail\.ratio\); return;/);
  const kitCard = require('../../pages/play/utils/story-kit-card.js');
  const api = kitCard.methods();
  const seeks = []; const patches = [];
  const kit = { audioUrl: 'a.mp3', position: 0, duration: 120 };
  const page = { _kit: () => kit, _kitAudio: { duration: 120, seek: (t) => seeks.push(t) }, _kitAudioKit: kit, setData: (p) => patches.push(p) };
  api._seekPlayKitAudio.call(page, .5);
  assert.deepEqual(seeks, [60]);
  assert.deepEqual(patches, [{ 'playKit.kit.position': 60 }]);
  api._seekPlayKitAudio.call(Object.assign({}, page, { _kitAudioKit: {} }), .5);
  api._seekPlayKitAudio.call(page, 2);
  api._seekPlayKitAudio.call(Object.assign({}, page, { _kitAudio: null }), .5);
  assert.equal(seeks.length, 1, '别的站的音频 / 越界比例 / 还没放:都不动');
});

test('故事流入口卡带种类角标,与台面抬头同口径(kit-kind.js)', () => {
  const kitCard = require('../../pages/play/utils/story-kit-card.js');
  const kitKind = require('../../pages/playkit/utils/kit-kind.js');
  for (const [type, meta] of Object.entries(kitCard.KIT_CARD_META)) {
    assert.equal(meta.kind, kitKind.kindOf({ type }), type + ' 的角标和台面不一致');
  }
  const st = kitCard.playKitState(null, { type: 'stopwatch' }, true, false, false, false);
  assert.equal(st.cardKind, 'challenge');
  assert.equal(kitCard.playKitState(null, { type: 'qa' }, true, false, false, false).cardKind, '');
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /class="kk-badge kk-badge--\{\{playKit\.cardKind\}\}"/);
  const css = read('pages/play/index.wxss');
  for (const kind of new Set(Object.values(kitCard.KIT_CARD_META).map((m) => m.kind))) {
    assert.match(css, new RegExp('\\.kk-badge--' + kind + ' \\.kk-badge__i'), kind + ' 的图形没带上');
  }
});

test('陪伴角色:服务端 companion 优先,没给按原型五个主题认,都不是就没有;连戳台词逐档变、震动逐档加重', () => {
  const c = { ...require('../../pages/play/utils/play-companion.js'), ...require('../../pages/playkit/utils/companion-poke.js') };
  assert.equal(c.companionOf(123, null), null, '不是原型主题、服务端也没给 → 没有角色钮');
  const cat = c.companionOf('9914601');
  assert.equal(cat.kind, 'cat');
  assert.equal(cat.name, '白袜团长');
  assert.match(cat.idle, /\/upload\/xfer-20261207\/pet\/cat-idle\.png$/);
  assert.match(cat.happy, /\/pet\/cat-happy\.png$/);
  const srv = c.companionOf(1, { kind: 'meter', name: '小台灯', open: '你好', pokes: { first: ['别戳'] } });
  assert.equal(srv.kind, 'meter');
  assert.equal(srv.name, '小台灯');
  assert.equal(c.pokeLine(srv, 1, 5), '别戳', '服务端台词优先');
  assert.equal(c.companionOf(1, { kind: 'dragon' }).kind, 'cat', '认不出的 kind 落回猫');
  assert.equal(c.pokeLine(cat, 1, 0), c.POKES.cat[0]);
  assert.equal(c.pokeLine(cat, 2, 1), c.POKES_AGAIN.cat[1]);
  assert.equal(c.pokeLine(cat, 3, 0), c.POKES_LOTS.cat[0]);
  assert.equal(c.pokeLine(cat, 4, 0), c.POKES_LOTS.cat[1]);
  assert.equal(c.pokeLine(cat, 5, 0), '', '5 下以后只跳不说');
  assert.deepEqual([1, 2, 3, 6].map(c.pokeHaptic), ['light', 'medium', 'heavy', 'heavy']);
  const js = read('pages/play/index.js');
  assert.equal((js.match(/companionInfo: kitCard\.companionOf\(d\.topicId, d\.companion, themeLook\.normalizeLook\(d\.look\)\)/g) || []).length, 2, /* audit 1208 AU-X2:角色也读主题 look_json.companion */ '两条主题加载路径都带上角色');
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /wx:if="\{\{companionInfo\}\}" bindtap="openCompanion"/);
  assert.match(wxml, /<cy-play-companion [^>]*show="\{\{companionOpen\}\}" info="\{\{companionInfo\}\}" bind:close="closeCompanion"/);
});

test('陪伴浮卡组件:戳一下换开心图 + 震动 + 一句话,1.8 秒内连戳升档;静帧坏了画 2D 矢量角色;不出声', () => {
  const haptics = [];
  const motionPath = require.resolve('../../utils/motion.js');
  require.cache[motionPath] = { id: motionPath, filename: motionPath, loaded: true, exports: { haptic: (o) => haptics.push(o.type) } };
  const c = { ...require('../../pages/play/utils/play-companion.js'), ...require('../../pages/playkit/utils/companion-poke.js') };
  try {
    const vm = mount('../../pages/playkit/components/play-companion/index.js', {});
    vm.setProps({ show: true, info: c.companionOf(9913601) });
    assert.match(vm.data.line, /^当——/, '开场白');
    assert.match(vm.data.figureSrc, /^data:image\/svg\+xml,/);
    vm.onPoke();
    assert.equal(vm.data.happy, true);
    assert.equal(vm.data.pokeKey % 8, 1);
    assert.equal(vm.data.line, c.POKES.clock[0]);
    vm.onPoke(); vm.onPoke();
    assert.equal(vm.data.pokeKey % 8, 3, '第 3 下连戳');
    assert.equal(vm.data.line, c.POKES_LOTS.clock[0]);
    assert.deepEqual(haptics, ['light', 'medium', 'heavy']);
    assert.equal(Math.floor(vm.data.pokeKey / 8), 3, '每戳一下换值');
    vm.onImgError();
    assert.equal(vm.data.figure, true);
    vm.def.lifetimes.detached.call(vm);
  } finally { delete require.cache[motionPath]; }
  const src = read('pages/playkit/components/play-companion/index.js') + read('pages/playkit/components/play-companion/hop.wxs');
  assert.doesNotMatch(src, /createInnerAudioContext|playVoice|\.play\(\)/, '不出声');
  const wxs = read('pages/playkit/components/play-companion/hop.wxs');
  assert.doesNotMatch(wxs, /\bconst\b|\blet\b|=>/, 'WXS 只认 ES5');
  assert.match(wxs, /var K = 300;/);
  assert.match(wxs, /if \(ds\.rm == 1\) return;/, '减少动态效果不动');
  const css = read('pages/playkit/components/play-companion/index.wxss');
  assert.doesNotMatch(css, /@keyframes|border:/, '不加关键帧、浮卡无描边');
  const figures = require('../../pages/playkit/components/play-companion/figures.js');
  assert.deepEqual(Object.keys(figures.SVG), c.KINDS);
});

function svgOf(uri) {
  assert.match(uri, /^data:image\/svg\+xml,/);
  const svg = decodeURIComponent(uri.slice('data:image/svg+xml,'.length));
  assert.equal((svg.match(/<svg\b/g) || []).length, 1);
  assert.ok(svg.endsWith('</svg>'));
  return svg;
}

test('陪伴待机切片:右耳、时分针、电表针和均衡条从原 SVG 切出,身体不留第二份;减少动态效果不叠矢量层', () => {
  const figures = require('../../pages/playkit/components/play-companion/figures.js');
  const c = { ...require('../../pages/play/utils/play-companion.js'), ...require('../../pages/playkit/utils/companion-poke.js') };
  const cat = figures.partUris('cat');
  const clock = figures.partUris('clock');
  const meter = figures.partUris('meter');
  assert.ok(cat && clock && meter);
  assert.equal(figures.partUris('postman'), null);
  assert.equal(figures.partUris('grandpa'), null);
  const catEar = svgOf(cat.ear);
  const catBody = svgOf(cat.body);
  assert.match(catEar, /M144 74 L136 26 L106 58/);
  assert.doesNotMatch(catEar, /M56 74/);
  assert.doesNotMatch(catBody, /M144 74 L136 26 L106 58/);
  assert.match(catBody, /M56 74 L64 26 L94 58/);
  assert.match(catBody, /M136 36 L130 60 L116 56/);
  assert.match(svgOf(cat.tail), /M146 184/);
  assert.doesNotMatch(catBody, /M146 184/);
  assert.match(svgOf(cat.eyes), /cx="80" cy="86"/);
  const handH = svgOf(clock.handH);
  const handM = svgOf(clock.handM);
  const clockBody = svgOf(clock.body);
  assert.match(handH, /x2="100" y2="76"/);
  assert.doesNotMatch(handH, /x2="120"/);
  assert.match(handM, /x2="120" y2="98"/);
  assert.doesNotMatch(handM, /y2="76"/);
  assert.doesNotMatch(clockBody, /y2="76"/);
  assert.doesNotMatch(clockBody, /x2="120" y2="98"/);
  assert.match(svgOf(clock.pend), /y1="150"/);
  assert.match(clockBody, /cy="98" r="40"/);
  const needle = svgOf(meter.needle);
  const meterBody = svgOf(meter.body);
  assert.match(needle, /x1="100" y1="112" x2="100" y2="72"/);
  assert.match(needle, /#ff3df2/);
  assert.doesNotMatch(needle, /<circle/);
  assert.doesNotMatch(meterBody, /y2="72"/);
  assert.match(meterBody, /cy="112" r="5"/);
  assert.match(meterBody, /kWh/);
  for (let i = 0; i < 5; i++) {
    const bar = svgOf(meter['eq' + i]);
    assert.match(bar, /fill="#19f0ff"/);
    assert.equal((bar.match(/<rect\b/g) || []).length, 1, '第 ' + i + ' 根均衡条');
    assert.doesNotMatch(meterBody, new RegExp(bar.match(/<rect\b[^/]*\/>/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.equal(cat.eq0, undefined);
  assert.equal(clock.needle, undefined);
  const wxml = read('pages/playkit/components/play-companion/index.wxml');
  const partsAt = wxml.indexOf('class="cpn__parts');
  const parts = wxml.slice(partsAt);
  assert.ok(parts.indexOf('cpn__piv--ear') < parts.indexOf('src="{{parts.body}}"'), '右耳在身体后面,头才盖得住耳根');
  assert.ok(parts.indexOf('src="{{parts.body}}"') < parts.indexOf('cpn__piv--hand-h'));
  assert.ok(parts.indexOf('cpn__piv--hand-h') < parts.indexOf('cpn__piv--hand-m'));
  assert.ok(parts.indexOf('src="{{parts.body}}"') < parts.indexOf('cpn__piv--needle'));
  assert.match(wxml, /data-happy="\{\{happy \? 1 : 0\}\}"/);
  assert.match(wxml, /data-rm="\{\{reducedMotion \? 1 : 0\}\}"/);
  const css = read('pages/playkit/components/play-companion/index.wxss');
  assert.match(css, /\.cpn__piv--ear \{ transform-origin: 62\.5% 26\.087%; \}/);
  assert.match(css, /\.cpn__piv--hand-m \{ transform-origin: 50% 42\.609%; \}/);
  assert.match(css, /\.cpn__piv--needle \{ transform-origin: 50% 48\.696%; \}/);
  assert.match(css, /\.cpn__piv--eq4 \{ transform-origin: 50% 79\.130%; \}/);
  assert.doesNotMatch(css, /@keyframes|transition:\s*all/);
  assert.doesNotMatch(css, /transition:[^;{}]*(?:width|height|top|left|margin)/);
  const js = read('pages/playkit/components/play-companion/index.js');
  assert.match(js, /this\.setData\(\{ parts: pose\.parts, showParts: pose\.showParts \}\)/);
  assert.doesNotMatch(js, /Object\.assign|setData\(\s*[A-Za-z_]/);
  const vm = mount('../../pages/playkit/components/play-companion/index.js', {});
  vm.setProps({ show: true, info: c.companionOf(9914301), reducedMotion: true });
  assert.equal(vm.data.showParts, false, '减少动态效果:电表留在静帧上');
  vm.setProps({ reducedMotion: false });
  assert.equal(vm.data.showParts, true);
  assert.match(vm.data.parts.needle, /^data:image\/svg\+xml,/);
  assert.match(vm.data.parts.eq0, /^data:image\/svg\+xml,/);
  vm.setProps({ info: c.companionOf(9914601) });
  assert.equal(vm.data.showParts, true);
  assert.match(vm.data.parts.ear, /svg/);
  vm.setProps({ reducedMotion: true });
  assert.equal(vm.data.showParts, false, '减少动态效果:猫也不切右耳');
  vm.setProps({ info: c.companionOf(9913301), reducedMotion: false });
  assert.equal(vm.data.parts, null);
  assert.equal(vm.data.showParts, false);
  vm.setProps({ info: c.companionOf(9914001) });
  assert.equal(vm.data.parts, null, '爷爷不拆');
});

function loadHop() {
  const src = read('pages/playkit/components/play-companion/hop.wxs');
  let now = 0;
  const mod = { exports: {} };
  new Function('getDate', 'module', 'exports', src)(() => new Date(now), mod, mod.exports);
  return { api: mod.exports, at(ms) { now = ms; } };
}

const PIVOTS = ['cpn__bob', 'cpn__piv--tail', 'cpn__piv--eyes', 'cpn__piv--ear', 'cpn__piv--pend', 'cpn__piv--hand-h', 'cpn__piv--hand-m', 'cpn__piv--needle', 'cpn__piv--eq0', 'cpn__piv--eq1', 'cpn__piv--eq2', 'cpn__piv--eq3', 'cpn__piv--eq4'];

function stage(dataset, names) {
  const nodes = {};
  (names || PIVOTS).forEach((name) => {
    nodes[name] = { styles: [], setStyle(s) { this.styles.push(s.transform); } };
  });
  const queue = [];
  const ins = {
    hopped: [],
    getState: () => ins._st || (ins._st = {}),
    getDataset: () => dataset,
    selectComponent: (sel) => nodes[sel.slice(1)] || null,
    setStyle(s) { this.hopped.push(s.transform); },
  };
  return {
    ins,
    nodes,
    owner: { requestAnimationFrame(fn) { queue.push(fn); } },
    step() { const fn = queue.shift(); if (!fn) throw new Error('no frame'); fn(); },
  };
}

function lastTf(node) { assert.ok(node && node.styles.length, 'timer wrote a transform'); return node.styles[node.styles.length - 1]; }
function degOf(tf) {
  const all = [...String(tf).matchAll(/rotate\((-?\d+(?:\.\d+)?)deg\)/g)];
  assert.ok(all.length, tf);
  return Number(all[all.length - 1][1]);
}
function near(actual, expected, what) {
  assert.ok(Math.abs(actual - expected) < 0.05, what + ' got ' + actual + ' want ' + expected);
}

test('陪伴待机计时器:右耳 5s、分针 12s/说话 1.4s、时针 90s、电表针 2.6s/说话 0.25s 写 transform;减少动态效果不写', () => {
  const wxs = read('pages/playkit/components/play-companion/hop.wxs');
  assert.doesNotMatch(wxs, /(^|[^\d.])\.\d/, 'WXS 小数写成 0.5');
  assert.doesNotMatch(wxs, /\bconst\b|\blet\b|=>|@keyframes|mouth|chr__mo/);
  const hop = loadHop();
  const cat = stage({ rm: '0', kind: 'cat', happy: '0' });
  hop.at(0);
  hop.api.pose('cat', '', cat.owner, cat.ins);
  hop.at(0);
  cat.step();
  near(degOf(lastTf(cat.nodes['cpn__piv--ear'])), 0, '右耳起点');
  hop.at(1200);
  cat.step();
  near(degOf(lastTf(cat.nodes['cpn__piv--tail'])), -14, '尾巴仍摆到 -14°');
  hop.at(4370);
  cat.step();
  near(Number(/scaleY\((-?\d+(?:\.\d+)?)\)/.exec(lastTf(cat.nodes['cpn__piv--eyes']))[1]), 0.1, '眼睛仍眨到 0.1');
  hop.at(4650);
  cat.step();
  near(degOf(lastTf(cat.nodes['cpn__piv--ear'])), 12, '右耳 5s 的 93% 转到 12°');

  const clock = stage({ rm: '0', kind: 'clock', happy: '0' });
  hop.at(0);
  hop.api.pose('clock', '', clock.owner, clock.ins);
  hop.at(1600);
  clock.step();
  near(degOf(lastTf(clock.nodes['cpn__piv--pend'])), 14, '钟摆仍摆到 14°');
  hop.at(3000);
  clock.step();
  near(degOf(lastTf(clock.nodes['cpn__piv--hand-m'])), 90, '分针 12s 走到 90°');
  near(degOf(lastTf(clock.nodes['cpn__piv--hand-h'])), 12, '时针 90s 走到 12°');

  const talking = stage({ rm: '0', kind: 'clock', happy: '1' });
  hop.at(0);
  hop.api.pose('clock', '', talking.owner, talking.ins);
  hop.at(700);
  talking.step();
  near(degOf(lastTf(talking.nodes['cpn__piv--hand-m'])), 180, '说话时分针 1.4s');
  near(degOf(lastTf(talking.nodes['cpn__piv--hand-h'])), 2.8, '时针说话时仍是 90s');

  const meter = stage({ rm: '0', kind: 'meter', happy: '0' });
  hop.at(0);
  hop.api.pose('meter', '', meter.owner, meter.ins);
  hop.at(0);
  meter.step();
  near(degOf(lastTf(meter.nodes['cpn__piv--needle'])), -40, '电表针起点 -40°');
  assert.doesNotMatch(lastTf(meter.nodes['cpn__piv--eq0']), /scaleY/, '不说话时均衡条不动');
  hop.at(1600);
  meter.step();
  assert.doesNotMatch(lastTf(meter.nodes['cpn__bob']), /-3px/, '拆开的电表不再整张点头');
  hop.at(2600);
  meter.step();
  near(degOf(lastTf(meter.nodes['cpn__piv--needle'])), 30, '电表针 2.6s 走到 30°');

  const loud = stage({ rm: '0', kind: 'meter', happy: '1' });
  hop.at(0);
  hop.api.pose('meter', '', loud.owner, loud.ins);
  hop.at(0);
  loud.step();
  near(Number(/scaleY\((-?\d+(?:\.\d+)?)\)/.exec(lastTf(loud.nodes['cpn__piv--eq0']))[1]), 0.3, '说话时第一根从 0.3 起跳');
  near(Number(/scaleY\((-?\d+(?:\.\d+)?)\)/.exec(lastTf(loud.nodes['cpn__piv--eq2']))[1]), 1, '第三根延迟 0.12s,开场还是 1');
  hop.at(200);
  loud.step();
  near(Number(/scaleY\((-?\d+(?:\.\d+)?)\)/.exec(lastTf(loud.nodes['cpn__piv--eq0']))[1]), 1.6, '均衡条 0.2s 拉到 1.6');
  hop.at(250);
  loud.step();
  near(degOf(lastTf(loud.nodes['cpn__piv--needle'])), 30, '说话时电表针 0.25s');

  const quiet = stage({ rm: '1', kind: 'cat', happy: '0' });
  hop.at(0);
  hop.api.pose('cat', '', quiet.owner, quiet.ins);
  hop.at(4650);
  quiet.step();
  near(degOf(lastTf(quiet.nodes['cpn__piv--ear'])), 0, '减少动态效果右耳不动');
  const quietClock = stage({ rm: '1', kind: 'clock', happy: '1' });
  hop.at(0);
  hop.api.pose('clock', '', quietClock.owner, quietClock.ins);
  hop.at(3000);
  quietClock.step();
  near(degOf(lastTf(quietClock.nodes['cpn__piv--hand-m'])), 0, '减少动态效果指针不动');
  near(degOf(lastTf(quietClock.nodes['cpn__piv--hand-h'])), 0, '减少动态效果时针不动');
  const quietMeter = stage({ rm: '1', kind: 'meter', happy: '1' });
  hop.at(0);
  hop.api.pose('meter', '', quietMeter.owner, quietMeter.ins);
  hop.at(250);
  quietMeter.step();
  near(degOf(lastTf(quietMeter.nodes['cpn__piv--needle'])), 0, '减少动态效果电表针不动');
  assert.doesNotMatch(lastTf(quietMeter.nodes['cpn__piv--eq0']), /scaleY/, '减少动态效果均衡条不动');
  hop.api.run(9, 0, { requestAnimationFrame() { throw new Error('减少动态效果不该排下一帧'); } }, quiet.ins);
  assert.equal(quiet.ins.hopped.length, 0, '减少动态效果不跳');

  const post = stage({ rm: '0', kind: 'postman', happy: '0' });
  hop.at(0);
  hop.api.pose('postman', '', post.owner, post.ins);
  hop.at(1600);
  post.step();
  assert.match(lastTf(post.nodes['cpn__bob']), /translate3d\(0,-3px,0\)/, '邮差仍点头');
  const grandpa = stage({ rm: '0', kind: 'grandpa', happy: '0' });
  hop.at(0);
  hop.api.pose('grandpa', '', grandpa.owner, grandpa.ins);
  hop.at(1600);
  grandpa.step();
  assert.match(lastTf(grandpa.nodes['cpn__bob']), /translate3d\(0,-3px,0\)/, '爷爷仍点头');
  const bare = stage({ rm: '0', kind: 'meter', happy: '0' }, ['cpn__bob']);
  hop.at(0);
  hop.api.pose('meter', '', bare.owner, bare.ins);
  hop.at(1600);
  bare.step();
  assert.match(lastTf(bare.nodes['cpn__bob']), /-3px/, '电表切不开时仍整张点头');
});

test('体力 / 幸运值换提示:后端没给字段时什么都不变', () => {
  const src = read('pages/play/utils/theme-backpack.js');
  assert.match(src, /if \(typeof view\.stamina === 'number'\) valueRows\.push\(\{ key: 'stamina'/);
  const help = read('pages/play/utils/play-help-panel.js');
  assert.match(help, /const unit = layer\.costUnit === 'LUCK' \? '点幸运值' : '积分';/);
  assert.ok(fs.existsSync(path.join(ROOT, '../sql/draft_20261207_stop_copy_fixes.sql')), '三站文案草稿 SQL');
});
