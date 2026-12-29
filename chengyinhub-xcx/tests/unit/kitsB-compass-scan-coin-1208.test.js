// 2026-12-08 kitsB:罗盘指向 / 扫码参与 / 抛硬币 与 HTML 原型(games.js KIT.compass / KIT.scan、dice3d.js KIT.coin)对齐后的几条钉子。
// 只钉「结果从哪儿来、什么时候摆出来」和卡内版式的硬约束;逐像素的对照在车道的几何核对里做。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const kit = (name, ext) => read('pages/playkit/components/playkit-' + name + '/index.' + ext);
const same = (actual, expected, msg) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, msg);   // 组件跑在 vm 里,数组不是同一个 realm

function mountCoin(props) {
  let config;
  const calls = { ok: [], ring: [], haptic: [], animate: [] };
  const timers = [];
  const file = path.join(ROOT, 'pages/playkit/components/playkit-coinflip/index.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    Component(v) { config = v; }, Date, Math,
    wx: { nextTick() {} },
    setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; },
    clearTimeout(id) { if (timers[id - 1]) timers[id - 1].dead = true; },
    require(name) {
      if (name === '../../utils/stage-verdict.js') return require('../../pages/playkit/utils/stage-verdict.js');
      if (name.endsWith('/play-shake.js')) return { createShakeDetector: () => () => {}, holdAccelerometer: () => () => {} };
      if (name.endsWith('/reduced-motion.js')) return {};
      if (name.endsWith('/motion.js')) return { haptic(o) { calls.haptic.push(o.type); } };
      if (name.endsWith('/gk-result.js')) return { ok(c, t, o) { calls.ok.push([t, o]); c.setData({ gres: { ok: true, t } }); }, bad() {}, reset(c) { c.setData({ gres: null }); }, clearTimers() {} };
      if (name.endsWith('/d20-renderer.js')) return { createCoinRenderer() { throw new Error('no canvas in this test'); }, PALETTE_FIELDS: [] };
      if (name.endsWith('/sky-style.js')) return require('../../pages/playkit/utils/sky-style.js');
      throw new Error('unexpected dependency: ' + name);
    },
  }, { filename: file });
  const data = JSON.parse(JSON.stringify(config.data));
  for (const [k, v] of Object.entries(config.properties)) data[k] = v.value;
  Object.assign(data, { show: true, headsLabel: '正面', headsAction: '往左', tailsLabel: '反面', tailsAction: '往右' }, props || {});
  const events = [];
  const inst = Object.assign({ data, setData(p) { Object.assign(this.data, p); }, triggerEvent(n, d) { events.push([n, d]); },
    selectComponent() { return { ring(bad) { calls.ring.push(bad); } }; },
    animate(sel, frames, ms) { calls.animate.push([sel, frames, ms]); } }, config.methods);
  const run = (ms) => timers.filter((t) => !t.dead && !t.done && t.ms === ms).forEach((t) => { t.done = true; t.fn(); });
  return { inst, config, calls, events, timers, run };
}

test('抛硬币:点下去只发请求(震一下),哪一面只认服务端的 face;落定 520ms 后才出结果行 + 判定圈', () => {
  const h = mountCoin();
  h.inst.onFlip();
  assert.deepEqual(h.events.map((e) => e[0]), ['flip']);
  assert.deepEqual(h.calls.haptic, ['medium'], '原型 flip():vibrate(20) —— 点下去就震,落地不震');
  assert.equal(h.inst.data.big, '翻着…');
  assert.equal(h.inst.data.shown, '', '请求没回来之前没有任何一面');
  assert.equal(h.calls.ok.length, 0);
  // 服务端回了反面:没有画布时 2200ms 后落定
  h.inst.data.face = 'TAILS';
  h.config.observers.face.call(h.inst, 'TAILS');
  assert.equal(h.inst.data.shown, '');
  h.run(2200);
  assert.equal(h.inst.data.shown, 'TAILS');
  assert.equal(h.inst.data.big, '反面');
  assert.equal(h.inst.data.lab, '', '原型落定后那两行说明不回来,做什么写在结果行');
  assert.deepEqual(h.events.map((e) => e[0]), ['flip', 'settled']);
  assert.equal(h.calls.ok.length, 0, '结果行在落定之后一拍');
  h.run(520);
  same(h.calls.ok, [['反面：往右', { won: '反面' }]]);
  same(h.calls.ring, [false]);
  assert.doesNotMatch(kit('coinflip', 'js'), /Math\.random/, '组件里不许有随机数:结果永远来自 FLIP_COIN');
});

test('抛硬币:重开时已有结果 → 安静地摆结果行,不再演、不再震', () => {
  const h = mountCoin({ face: 'HEADS' });
  h.config.observers['show, headsLabel, headsAction, tailsLabel, tailsAction'].call(h.inst, true);
  assert.equal(h.inst.data.big, '正面');
  same(h.calls.ok, [['正面：往左', { silent: true, won: '正面' }]]);
  assert.deepEqual(h.calls.ring, []);
  assert.deepEqual(h.calls.haptic, []);
});

test('抛硬币:落定那一下是原型 thud 的弹簧(与骰子共用 d20-renderer 的 playThud),不加 @keyframes;没有 this.animate 才走类切换', () => {
  const js = kit('coinflip', 'js');
  assert.match(js, /const sprung = !!this\._coin && typeof playThud === 'function' && playThud\(this, '#coinCanvas'\);/);
  assert.match(js, /this\.setData\(\{ land: true, thud: !sprung \}\);/);
  assert.match(kit('coinflip', 'wxss'), /\.cf--thud \.cf__cv \{ transform: scale\(1\.07, \.93\); transition: none; \}/);
  assert.doesNotMatch(kit('coinflip', 'wxss'), /@keyframes/);
  const t = require('../../pages/playkit/utils/d20-renderer.js').thudFrames();
  assert.deepEqual(t.frames[0].scale, [1.07, 0.93]);
  assert.deepEqual(t.frames[t.frames.length - 1].scale, [1, 1]);
});

test('三张卡:内嵌时根不带第二层内距 / 底 / 投影,按钮顺排在流里(不再用贴底的 .g-btn)', () => {
  for (const [name, root] of [['coinflip', '.cf'], ['compass', '.cp'], ['scan', '.gk.sc']]) {
    const css = kit(name, 'wxss');
    const body = css.match(new RegExp(root.replace(/\./g, '\\.') + ' \\{([^}]*)\\}'));
    assert.ok(body, name + ' 根规则');
    assert.match(body[1], /padding: var\(--pk-col-pad, var\(--pk-top, 208rpx\) 44rpx /, name + ':内嵌 0,整屏 = 原型 .gk--full');
    assert.match(body[1], /background: transparent;/, name);
    assert.match(body[1], /box-shadow: none;/, name);
    const wxml = kit(name, 'wxml');
    assert.doesNotMatch(wxml, /class="g-btn/, name + ' 的按钮在卡里顺排');
    if (name !== 'compass') assert.match(wxml, /class="gk__k [^"]*"|class="gk__k"/, name + ' 有眉题');   // 罗盘 12-27:题目就是那一句,不另起眉题
    assert.match(wxml, /catchtap="onClose"[^>]*aria-label="继续"/, name + ' 结果行有「继续」,且不再冒泡到故事流的「点一下继续」(否则一次点击走两遍)');
    assert.match(wxml, /<cy-gk-mark [^>]*size="big"/, name + ' 用点阵勾');
  }
});

test('罗盘:手动转向只转盘面不交方位;方位只来自罗盘读数,结果行只跟服务端的 done 走', () => {
  const js = kit('compass', 'js'), wxml = kit('compass', 'wxml').replace(/<!--[\s\S]*?-->/g, '');
  // r7 评审照原型加回「◀ 左转 / 右转 ▶」:只在读不到方向(manual)时转盘面,_turn 不碰 _heading,交的永远是罗盘读数
  // 2026-12-10 业主:不要左转 / 右转按钮,也不拖表盘 —— 只跟手机罗盘走
  assert.doesNotMatch(wxml, /左转|右转|cp__btns|onTurn|onDial/);
  assert.doesNotMatch(wxml, /bindtap="onStart"/, '原型没有「开始」:卡一出来就读罗盘');
  assert.match(js, /_turn\(deg\) \{\s*if \(!this\._manual\) return;\s*this\._manualHd = /);
  assert.doesNotMatch(js.slice(js.indexOf('_enterManual() {'), js.indexOf('onVerdict(e) {')), /this\._heading =|triggerEvent\('submit'/, '手动盘面不写读数、不交方位');
  assert.match(js, /this\.triggerEvent\('submit', withAttempt\(\{ bearing \}/);
  assert.match(js, /'show, done, skipped': function \(show, done, skipped\) \{\s*if \(!\(show && done && !skipped\)\) \{ gkResult\.reset\(this\); return; \}/);
  assert.doesNotMatch(kit('compass', 'wxss').replace(/\/\*[\s\S]*?\*\//g, ''), /(^|\n)\s*\.cp__(btn|tri)/, 'sky-kits:转向钮 2026-12-10 起已从 wxml 删掉,样式随之删(死规则,省体积)');
});

test('扫码:回执到了才是结果(原型 api.ok),只有这一局里刚扫的那次才震 / 亮判定圈;显形档不走这条', () => {
  const js = kit('scan', 'js'), wxml = kit('scan', 'wxml');
  assert.match(js, /if \(!show \|\| normalizeKind\(kind\) === '显形' \|\| !\(reply \|\| imageUrl \|\| audioUrl\)\) \{\n\s+gkResult\.reset\(this\);\n\s+if \(!show\) this\._setVerdict\(''\);\n\s+return;\n\s+\}/);
  assert.match(js, /const fresh = this\._scannedEpoch === this\._scanEpoch;/);
  assert.match(wxml, /class="\{\{kindKey === '显形' \? 'g-col' : 'gk'\}\} sc /, '显形档的根不变');
  assert.match(wxml, /class="sbtn2 pri sc__cont" wx:if="\{\{\(inline \|\| carol\) && [^"]*\(kindKey !== '显形' && \(reply \|\| imageUrl \|\| audioUrl\)\)\)\}\}" catchtap="onClose"/, '内嵌也有「继续」');
  assert.match(kit('scan', 'wxss'), /\.sc__frame \{[^}]*width: 423rpx; height: 423rpx;[^}]*border-radius: 46rpx;[^}]*background: var\(--gk-tile\);/, '原型 .scan2 220px / 24px / 控件底');
});
