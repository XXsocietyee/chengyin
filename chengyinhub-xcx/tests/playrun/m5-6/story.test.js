'use strict';
// 剧情选择自测：node chengyinhub-xcx/tests/playrun/m5-6/story.test.js
// 前半是手和状态（model.js，不碰画布），后半把真的 index.js 放进假的小程序里跑。画面不在这里验，看 shots/。
const assert = require('node:assert');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../../pages/playrun/components/q-story');
const { Model } = require(path.join(DIR, 'engine/model.js'));
const { cells, flow, even } = require(path.join(DIR, 'engine/type.js'));

const S = (stepId, q, body, ...o) => ({ stepId, q, body, options: o.map((label, i) => ({ id: `${stepId}${i}`, label })), hints: [] });
const A = S('a', '还有十分钟', '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', '把门留着，等她自己来拿', '抱上录音机，给她送过河去');
const B = S('b', '写上名字', '它把纸条看了三遍，然后坐得端端正正。', '把纸条折好，放回登记簿里', '念出声来，让对岸也听见');
const measure = (c, fs) => fs * 0.55;

/* ---------- 只有手和状态 ---------- */
function play(d, over) {
  const s = { t: 0, ev: [] };
  s.m = Model(Object.assign({ W: 390, top: 122, bottom: 806, look: 'stardust', data: d || A, measure, reduced: false, now: () => s.t, on: (n, v) => s.ev.push([n, v]) }, over));
  s.got = (n) => s.ev.filter((e) => e[0] === n).map((e) => e[1]);
  s.run = (sec) => { for (let i = 0; i < Math.round(sec * 60); i += 1) { s.t += 1 / 60; s.m.step(1 / 60, s.t); } };
  s.spot = (r, a) => { const l = r.lines.find((x) => a <= x.a0 + x.w) || r.lines[r.lines.length - 1]; return [l.x + a - l.a0, l.y + r.lh / 2]; };
  // 顺着第 i 句写到 part，写完按住 hold 秒
  s.write = (i, part, o) => {
    const r = s.m.z.m.o[i];
    const x = Object.assign({ from: s.m.z.lure ? r.lo : r.s, hold: 0.5 }, o);
    s.m.down(s.spot(r, x.from));
    for (let a = x.from; a <= r.L * part && s.m.z.dn; a += 4) { s.m.move(s.spot(r, a)); s.run(1 / 60); }
    if (part === 1) s.m.move([s.spot(r, r.L)[0] + 8, s.spot(r, r.L)[1]]);
    s.run(x.hold);
    if (!x.keep) s.m.up();
  };
  return s;
}

const tests = {
  排字标点不放行首() {
    const cs = cells('把录音机抱到门口，按下播放，让整条街都听见她十一年前说过的那句话', 27.5, () => 14);
    [flow, even].forEach((f) => f(cs, 334).forEach(([a, b]) => { assert.ok(!'，。'.includes(cs[a].c)); assert.ok(cs.slice(a, b).reduce((w, c) => w + c.w, 0) <= 334.5); }));
  },
  正文最后一行不剩一个字() {
    const t = '它把纸条看了三遍，然后坐得端端正正。';
    for (let W = 120; W < 340; W += 3) { const cs = cells(t, 16, () => 9); const L = flow(cs, W); assert.strictEqual(L.map(([a, b]) => cs.slice(a, b).map((c) => c.c).join('')).join(''), t); const [a, b] = L[L.length - 1]; assert.ok(cs.slice(a, b).filter((c) => c.c !== '。').length > 1, `宽 ${W}`); }
  },
  打开以后每句都起了头() {
    const s = play();
    s.run(2);
    assert.strictEqual(s.m.z.st, 'go');
    s.m.z.m.o.forEach((r) => assert.ok(r.s0 > 10 && r.s0 < r.L * 0.46));
  },
  没碰过会自己探一截再退回_不会交() {
    const s = play();
    let far = 0;
    for (let i = 0; i < 400; i += 1) { s.run(0.05); far = Math.max(far, s.m.z.m.o[0].s - s.m.z.m.o[0].s0); }
    assert.ok(far > 30 && far < 60);
    assert.ok(!s.m.z.lure);
    assert.strictEqual(s.got('answer').length, 0);
  },
  写到最后一个字就定_只交一次() {
    const s = play();
    s.run(2);
    s.write(1, 1);
    s.run(2);
    assert.deepStrictEqual(s.got('answer'), [{ index: 1 }]);
    assert.strictEqual(s.m.z.st, 'set');
  },
  短选项写到一半松手退回去() {
    const s = play(S('a', '还有十分钟', '你打算怎么办？', '把门留着吧', '给她送过去'));
    s.run(2);
    s.write(0, 0.7);
    const r = s.m.z.m.o[0];
    const was = r.s;
    s.run(0.5);
    assert.ok(r.s > was - 1, '先停一会儿');
    s.run(3);
    assert.ok(Math.abs(r.s - r.s0) < 1);
    assert.strictEqual(s.got('answer').length, 0);
  },
  写着写着别的句子退掉_换一句又回来() {
    const s = play();
    s.run(2);
    s.write(0, 0.7);
    assert.ok(s.m.z.m.o[1].gone > 0.3);
    s.write(1, 0.6);
    assert.ok(s.m.z.m.o[1].gone < 0.05);
    assert.ok(s.m.z.m.o[0].gone > 0.2);
  },
  按住不动不会自己写完() {
    const s = play();
    s.run(2);
    const r = s.m.z.m.o[0];
    s.m.down(s.spot(r, r.L));
    s.run(3);
    assert.ok(r.s < r.s0 + 20);
    s.m.up();
    assert.strictEqual(s.got('answer').length, 0);
  },
  停得久的地方墨深() {
    const s = play();
    s.run(2);
    s.write(0, 0.5, { hold: 1.2, keep: true });
    const r = s.m.z.m.o[0];
    const b = Math.floor(r.s / 4);
    assert.ok(r.dw[b] > 0.6 && r.dw[b - 20] < 0.4, `${r.dw[b]} ${r.dw[b - 20]}`);
  },
  点按钮_点一下整句写完() {
    [false, true].forEach((reduced) => {
      const s = play(A, { reduced });
      s.run(2);
      const r = s.m.z.m.o[0];
      s.m.tap(0);
      s.run(0.3);
      assert.ok(Math.abs(r.s - r.s0 - 0.3 * 520) < 12, `一秒 520，照网页：${r.s - r.s0}`);
      assert.strictEqual(s.got('answer').length, 0);
      s.run((r.L - r.s) / 520 + 0.3);
      assert.deepStrictEqual(s.got('answer'), [{ index: 0 }]);
    });
  },
  手指点一下只渗一点_不会交() {
    const s = play();
    s.run(2);
    const r = s.m.z.m.o[0];
    s.m.down(s.spot(r, r.L * 0.6));
    s.run(0.1);
    s.m.up();
    s.run(0.5);
    assert.ok(r.s < r.s0 + 20);
    s.run(3);
    assert.ok(Math.abs(r.s - r.s0) < 1);
    assert.strictEqual(s.got('answer').length, 0);
  },
  等结果时不往下走() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.run(6);
    assert.strictEqual(s.m.z.st, 'set');
    assert.ok(s.m.z.m.o[1].gone < 0.9, '另一句还看得见');
    s.m.tap(1);
    s.m.down([60, 420]);
    s.run(1);
    assert.strictEqual(s.got('answer').length, 1);
  },
  回来了接着往下写() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.m.next(B);
    s.run(4);
    assert.strictEqual(s.m.z.st, 'go');
    assert.strictEqual(s.m.z.prev.text, A.options[0].label);
    assert.strictEqual(s.m.z.data, B);
    assert.ok(s.m.z.prev.y < 130, '写好的那句到了页顶');
    s.write(1, 1);
    s.m.end('结局 · 听见了\n对岸有人应了一声。');
    s.run(4);
    assert.strictEqual(s.m.z.st, 'over');
    const { said, at } = s.got('over')[0];
    assert.deepStrictEqual(said.map((x) => x.text), [A.options[0].label, B.options[1].label]);
    assert.deepStrictEqual(said[0].after, [B.body]);
    assert.deepStrictEqual(said[1].after, ['结局 · 听见了', '对岸有人应了一声。']);
    said.forEach((x) => { assert.strictEqual(x.lines.join(''), x.text); assert.ok(/^[0-9]+$/.test(x.dwell)); assert.ok(x.fs > 14); });
    assert.ok(at.h > 60 && at.x === 64 && at.w === 310);
  },
  字号只减不增() {
    const s = play();
    s.run(2);
    const k = s.m.z.z.k;
    s.write(0, 1);
    s.m.next(S('c', '', '好。', '走', '留下来'));
    s.run(4);
    assert.ok(s.m.z.z.k <= k);
  },
  没交上_字留着_补一个字再交同一句() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.m.back();
    s.run(4);
    const r = s.m.z.m.o[0];
    assert.ok(r.s > r.L * 0.8 && r.s < r.L, `${r.s}/${r.L}`);
    assert.ok(s.m.z.m.o[1].gone < 0.05);
    s.m.tap(0);
    s.run(1);
    assert.deepStrictEqual(s.got('answer'), [{ index: 0 }, { index: 0 }]);
  },
  没交上_手指也能补完() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.m.back();
    s.run(1.2);
    s.write(0, 1);
    assert.strictEqual(s.got('answer').length, 2);
  },
  以为没交上_其实到了_接着往下走() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.m.back();
    s.run(1);
    s.m.next(B);
    s.run(4);
    assert.strictEqual(s.m.z.data, B);
    assert.strictEqual(s.m.z.prev.text, A.options[0].label);
    assert.strictEqual(s.got('answer').length, 1);
  },
  没交上以后改写别的_写到一半才知道先前那句到了() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.m.back();
    s.run(1);
    s.write(1, 0.6, { keep: true });
    s.m.end('好。');
    s.m.skip();
    s.run(0.6);
    assert.strictEqual(s.m.z.st, 'over', '快进，马上收尾');
    assert.deepStrictEqual(s.got('over')[0].said.map((x) => x.text), [A.options[0].label]);
    assert.strictEqual(s.got('answer').length, 1);
  },
  别处已经选过_直接换到新的一段() {
    const s = play();
    s.run(2);
    s.m.next(B);
    s.run(2);
    assert.strictEqual(s.m.z.data, B);
    assert.strictEqual(s.m.z.prev, null);
    s.m.end('好。');
    assert.strictEqual(s.got('over').length, 1);
  },
  没交上_改写另一句() {
    const s = play();
    s.run(2);
    s.write(0, 1);
    s.m.back();
    s.run(1);
    s.write(1, 1);
    assert.deepStrictEqual(s.got('answer').pop(), { index: 1 });
  },
  手被打断_不算点也不算交() {
    const s = play();
    s.run(2);
    s.write(0, 0.6, { keep: true });
    s.m.up(true);
    s.run(4);
    assert.ok(s.m.z.m.o[0].s < s.m.z.m.o[0].L * 0.7);   // 长的停在描到的地方（q-long），不往下写
    assert.strictEqual(s.got('answer').length, 0);
  },
  提示插在正文下面() {
    const s = play();
    s.run(2);
    const y = s.m.z.m.o[0].y;
    s.m.hint('两句都可以写');
    const h = s.m.z.runs.find((r) => r.k === 'h');
    assert.ok(h.y > s.m.z.m.b.y && h.y < s.m.z.m.o[0].y && s.m.z.m.o[0].y >= y - 1);
  },
  四句最长也不出界_小屏和大屏() {
    const L = S('l', '登记簿翻到最后一页，窗外的雨停了', '她每次来都只看，不说自己丢了什么，走的时候却总要回头看一眼窗台上的录音机。', ...Array(4).fill('把录音机抱到门口，按下播放，让整条街都听见她十一年前说过的那句话'));
    [[320, 77, 530], [390, 122, 806], [430, 130, 894]].forEach(([W, top, bottom]) => {
      const s = play(L, { W, top, bottom });
      assert.ok(s.m.z.fits, `宽 ${W}`);
      s.m.z.runs.forEach((r) => { assert.ok(r.y >= top - 0.5 && r.y + r.h <= bottom + 1, `宽 ${W} ${r.k} ${r.y + r.h}`); r.lines.forEach((l) => assert.ok(l.x + l.w <= W - 18)); });
    });
  },
  实在放不下就说放不下() { assert.strictEqual(play(S('x', '题', '字'.repeat(1000), '走', '留')).m.z.fits, false); },
  减弱动态也能走完() {
    const s = play(A, { reduced: true });
    s.run(0.35);
    assert.ok(s.m.z.m.b.s > 0 && s.m.z.m.o[0].gone === 1, '字快出来，先后还照网页：正文先，几句话后');
    s.run(0.4);
    assert.strictEqual(s.m.z.st, 'go');
    s.write(0, 1);
    s.m.end('好。');
    s.run(1);
    assert.strictEqual(s.m.z.st, 'over');
  },
  示范只探一句_手一碰就停() {
    const s = play();
    s.run(30);
    assert.ok(s.m.demo());
    s.run(0.8);
    assert.ok(s.m.z.lure);
    s.write(0, 0.4);
    assert.ok(!s.m.z.lure);
    assert.strictEqual(s.got('answer').length, 0);
  },
};

Object.assign(tests, {
  写到一半返回_不交_再进来从写到的地方接着() {
    // 手还按着、松开正在退、读屏点了正在自己写：三种都一样
    [(s) => s.write(0, 0.6, { keep: true, hold: 0 }), (s) => s.write(0, 0.6, { hold: 0.1 }), (s) => { s.m.tap(0); s.run(0.3); }].forEach((go, k) => {
      const s = play();
      s.run(3);
      go(s);
      const r = s.m.z.m.o[0], at = r.s, kept = JSON.parse(JSON.stringify(s.m.save()));
      assert.ok(at > r.s0 + 20 && at < r.L - 20, `第 ${k} 种没写到一半`);
      s.run(3);
      assert.strictEqual(s.got('answer').length, 0, `第 ${k} 种还是交了`);
      assert.strictEqual(s.m.down(s.spot(r, 40)), false);
      const b = play(null, { kept });
      b.run(3);
      const q = b.m.z.m.o[0];
      assert.ok(Math.abs(q.lo - at) < 1 && q.s >= at - 1, `第 ${k} 种停在 ${q.lo}，应该在 ${at}`);
      assert.strictEqual(b.m.z.m.o[1].s < b.m.z.m.o[1].L * 0.6, true);
      b.run(5);
      assert.strictEqual(b.got('answer').length, 0);
      assert.deepStrictEqual(b.m.save().at.toFixed(3), kept.at.toFixed(3));   // 没再写就又返回，还在
      const c = play(null, { kept });
      c.run(3);
      c.write(0, 1);
      assert.deepStrictEqual(c.got('answer'), [{ index: 0 }]);
    });
  },
  写到一半返回_再进来可以改写另一句() {
    const s = play();
    s.run(3);
    s.write(0, 0.6, { keep: true, hold: 0 });
    const b = play(null, { kept: s.m.save() });
    b.run(3);
    b.write(1, 1);
    assert.deepStrictEqual(b.got('answer'), [{ index: 1 }]);
  },
  写完在等结果时返回_那一份不受影响() {
    const s = play();
    s.run(3);
    s.write(0, 1);
    assert.strictEqual(s.m.save(), null);
    s.m.next(B);
    s.run(4);
    assert.strictEqual(s.m.z.data.stepId, 'b');
    assert.strictEqual(s.got('answer').length, 1);
  },
  没动过笔就返回_不留东西_别的一段不认() {
    const s = play();
    s.run(3);
    assert.strictEqual(s.m.save(), null);
    const b = play(B, { kept: { stepId: 'a', id: 'a0', at: 0.6, dwell: '55' } });
    b.run(3);
    assert.strictEqual(b.m.z.half, null);
    assert.ok(b.m.z.m.o.every((r) => r.lo === r.s0));
  },
});

/* ---------- 真的 index.js ---------- */
let T = 0;
let frames = [];
const num = (o, k) => { if (!(k in o)) o[k] = typeof k === 'string' && /^[A-Z_0-9]+$/.test(k) ? k.length : null; return o[k]; };
// 假的 WebGL：每个调用都接住，编译和链接都算成功
function fakeGl() {
  const log = [];
  return new Proxy({ log }, { get(o, k) {
    if (k in o) return o[k];
    if (typeof k === 'string' && /^[A-Z_0-9]+$/.test(k)) return num(o, k);
    return (...a) => { log.push(String(k)); if (/^create/.test(k)) return {}; if (/^getActive/.test(k)) return { name: `v${a[1]}`, type: 1, size: 1 }; if (/Parameter$/.test(k)) return k === 'getParameter' ? 16 : true; if (/InfoLog/.test(k)) return ''; if (k === 'getAttribLocation') return 0; if (k === 'getShaderPrecisionFormat') return { precision: 23 }; if (k === 'getUniformLocation') return {}; if (k === 'getExtension') return {}; return undefined; };
  } });
}
let noGl = false;
let alive = 0;
function fakeCanvas(w, h) {
  const cv = { width: w || 300, height: h || 150 };
  cv.requestAnimationFrame = (fn) => { frames.push(fn); return fn; };
  cv.cancelAnimationFrame = (fn) => { frames = frames.filter((f) => f !== fn); };
  const st = { font: '10px x' };
  const ctx = new Proxy(st, { get(o, k) {
    if (k === 'measureText') return (t) => ({ width: [...t].length * 0.55 * Number(/([\d.]+)px/.exec(o.font)[1]) });
    if (k === 'createImageData' || k === 'getImageData') return (a, b, c, d) => ({ data: new Uint8ClampedArray((c || a) * (d || b) * 4) });
    return k in o ? o[k] : () => {};
  }, set(o, k, v) { o[k] = v; return true; } });
  cv.getContext = (t) => { if (t === '2d') return ctx; if (noGl) return null; alive += 1; cv.gl = cv.gl || fakeGl(); return cv.gl; };
  return cv;
}
Date.now = () => T;
global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://said.png' }) };
global.Behavior = (d) => d;
let def = null;
global.Component = (d) => { def = d; };
require(path.join(DIR, 'index.js'));
const AREA = { w: 390, h: 844, top: 108, bottom: 806, dpr: 3 };
async function run(sec) {
  for (let i = 0; i < Math.round(sec * 60); i += 1) { T += 1000 / 60; const f = frames; frames = []; f.forEach((fn) => fn(T)); if (i % 20 === 0) await new Promise((r) => setImmediate(r)); }
  await new Promise((r) => setImmediate(r));
}
function mount(over) {
  const beh = def.behaviors[0];
  const me = Object.assign({}, beh.methods, def.methods, { data: JSON.parse(JSON.stringify(def.data)), properties: {}, ev: [], cv: fakeCanvas() });
  [beh.properties, def.properties].forEach((p) => Object.keys(p).forEach((k) => { me.properties[k] = p[k].value; }));
  me.setData = (d, then) => { Object.assign(me.data, d); if (then) then(); };
  me.triggerEvent = (n, d) => { me.ev.push([n, d]); };
  me.createSelectorQuery = () => { const q = { select: () => q, fields: () => q, exec: (cb) => cb([{ node: me.cv, width: 390, height: 844 }]) }; return q; };
  me.set = (p) => { Object.assign(me.properties, p); def.observers[Object.keys(def.observers)[0]].call(me); };
  me.got = (n) => me.ev.filter((e) => e[0] === n).map((e) => e[1]);
  me.off = () => def.lifetimes.detached.call(me);
  Object.assign(me.properties, { show: true, data: A, area: AREA, receipt: { seq: 0, fail: 0, all: false } }, over);
  def.lifetimes.attached.call(me);
  return me;
}
const touch = (x, y) => ({ changedTouches: [{ identifier: 3, clientX: x, clientY: y, pageX: x, pageY: y }] });
async function write(q, i) {
  const r = q.m.z.m.o[i];
  q.onDown(touch(r.lines[0].x + r.s, r.lines[0].y + r.lh / 2));
  for (const l of r.lines) for (let d = 0; d <= l.w + 8 && q.finger != null && q.m.z.st === 'go'; d += 4) { q.onMove(touch(l.x + d, l.y + r.lh / 2)); await run(1 / 60); }
  await run(0.6);
  q.onUp(touch(0, 0));
}

Object.assign(tests, {
  async 组件_两步走到结局() {
    const q = mount();
    await run(2.5);
    assert.ok(q.m, '画布起来了');
    await write(q, 0);
    assert.deepStrictEqual(q.got('answer'), [{ answer: { index: 0 } }]);
    q.set({ phase: 'judging' });
    await run(1);
    q.set({ phase: 'play', data: B, receipt: { seq: 1, fail: 0, all: false } });
    await run(4);
    assert.strictEqual(q.got('settle').length, 0, '换一段不算完');
    await write(q, 1);
    q.set({ phase: 'right', receipt: { seq: 2, fail: 0, all: true, text: '结局 · 听见了\n对岸有人应了一声。' } });
    await run(4);
    const [s] = q.got('settle');
    assert.strictEqual(q.got('settle').length, 1);
    assert.strictEqual(s.seq, 2);
    assert.strictEqual(s.image, 'tmp://said.png');
    assert.strictEqual(s.said.length, 2);
    assert.ok(s.at.y >= 80 && s.at.h > 60);
    assert.deepStrictEqual(q.got('busy').map((b) => b.on), [true, false, true, false]);
    q.off();
    await run(0.2);
    assert.strictEqual(frames.length, 0, '关掉以后不再跑');
  },
  async 组件_没交上再交() {
    const q = mount();
    await run(2.5);
    await write(q, 0);
    q.set({ phase: 'off', receipt: { seq: 0, fail: 1, all: false } });
    await run(2);
    q.onTap({ currentTarget: { dataset: { i: 0 } } });
    await run(1);
    assert.deepStrictEqual(q.got('answer').map((a) => a.answer.index), [0, 0]);
    q.off();
  },
  async 组件_写到一半返回_外壳要走_再进来还在() {
    const q = mount();
    await run(2.5);
    q.onTap({ currentTarget: { dataset: { i: 0 } } });
    await run(0.25);
    const at = q.m.z.m.o[0].s, keep = q.save();
    await run(2);
    assert.strictEqual(q.got('answer').length, 0);
    q.set({ show: false });
    q.off();
    for (const over of [{ keep }]) {   // 外壳从 keep 给
      const b = mount(Object.assign({ show: false }, over));
      b.set({ show: true });
      assert.deepStrictEqual(b.save(), keep);   // 画布还没拿到就又返回
      await run(2.5);
      assert.ok(Math.abs(b.m.z.m.o[0].lo - at) < 1 && b.m.z.m.o[0].s >= at - 1);
      b.off();
    }
  },
  async 组件_切后台手就松开() {
    const q = mount();
    await run(2.5);
    q.onDown(touch(40, q.m.z.m.o[0].y + 10));
    def.pageLifetimes.hide.call(q);
    assert.strictEqual(q.finger, null);
    assert.deepStrictEqual(q.got('busy').map((b) => b.on), [true, false]);
    q.off();
  },
  async 组件_没有显卡也能做完() {
    noGl = true;
    const q = mount();
    await run(0.5);
    noGl = false;
    assert.ok(q.data.plain);
    const pick = (i) => q.onPick({ currentTarget: { dataset: { i } } });
    pick(1);
    assert.strictEqual(q.got('answer').length, 0);
    pick(1);
    q.set({ phase: 'off', receipt: { seq: 0, fail: 1, all: false } });
    pick(1);
    pick(0);
    assert.strictEqual(q.got('answer').length, 2);
    q.set({ data: B, receipt: { seq: 1, fail: 1, all: false } });
    pick(0);
    pick(0);
    q.set({ receipt: { seq: 2, fail: 1, all: true, text: '好。' } });
    const [s] = q.got('settle');
    assert.strictEqual(s.said.length, 2);
    assert.deepStrictEqual(s.said[1].after, ['好。']);
    q.off();
  },
  只有一个选项也写得完() {
    const s = play(S('c', '最后', '门开了。', '走进去')); s.run(3); s.write(0, 1);
    assert.deepStrictEqual(s.got('answer').length || s.got('pick').length, 1);
  },
  async 组件_字太多换成能滚的() {
    const q = mount({ data: S('x', '题', '字'.repeat(1000), '走', '留') });
    await run(0.5);
    assert.ok(q.data.plain && !q.m);
    q.off();
  },
});

(async () => {
  let bad = 0;
  const only = process.argv[2];
  for (const k of Object.keys(tests)) {
    if (only && !k.includes(only)) continue;
    try { await tests[k](); } catch (e) { bad += 1; console.log(`没过 ${k}\n${e.stack.split('\n').slice(0, 6).join('\n')}`); }
  }
  console.log(bad ? `${bad} 项没过` : `全过，${Object.keys(tests).length} 项`);
  process.exitCode = bad ? 1 : 0;
})();
