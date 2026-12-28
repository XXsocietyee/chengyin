'use strict';
// node chengyinhub-xcx/tests/playrun/m5-10/kit.test.js  —— 不开浏览器，几秒内出结果。
// golden.json、proto-colors.json 是原型跑出来的数（same.js --write 和取色时存的），不手改。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { u, clock, stage, colors, touch, mat, pack, entry } = require('./all.js');
const { fakeClock } = require('../../../pages/playrun/core/clock.js');
const golden = require('./golden.json');
const proto = require('./proto-colors.json');

const KIT = path.resolve(__dirname, '../../../pages/playrun/components/q-kit');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
// 浏览器和 node 的 Math.pow 末位可能差一点，小数比到 12 位
const round = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'number' && !Number.isInteger(x) ? Number(x.toFixed(12)) : x)));
const same = (name, v) => assert.deepEqual(round(v), round(golden[name]), name);
const hash = (a) => {
  let h = 2166136261;
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < b.length; i += 1) h = Math.imul(h ^ b[i], 16777619);
  return h >>> 0;
};
const meter = {
  font: '',
  measureText(s) {
    const z = parseFloat(/([\d.]+)px/.exec(this.font)[1]);
    return { width: Array.from(s).reduce((n, c) => n + (c > '\u2e80' ? z : z / 2), 0) };
  },
};

// 字体只比名字和先后；原型的网络字体叫别的名字
const plain = (v) => (typeof v === 'string' ? v.replace(/["']/g, '').replace(/,\s+/g, ',').replace(/^(CyWenKai|CY WenKai|LXGW WenKai[^,]*),/, '') : v);
test('u：和原型同输入同输出', () => {
  const xs = Array.from({ length: 41 }, (_, i) => i / 20 - 0.5);
  same('clamp', xs.map(u.clamp));
  same('smooth', xs.map((x) => u.smooth(0.2, 0.7, x)));
  same('hex', u.hex('#1C2a9f'));
  same('lum', ['#000000', '#F2F2F0', '#2A2442'].map(u.lum));
  same('mixHex', [0, 0.3, 0.55, 1].map((t) => u.mixHex('#0b0b0f', '#FF9E7A', t)));
  same('ease', ['out', 'in', 'io', 'back'].map((k) => xs.map(u.ease[k])));
  const s = { x: 0, v: 2 };
  same('spring', Array.from({ length: 30 }, (_, i) => u.spring(s, 1, 300, 15, i % 3 ? 0.0165 : 0.05)));
  const q = u.noise();
  same('noise', [hash(q.fb), hash(q.wn), u.fb(700.5, -3), u.wn(-9.2, 1033)]);
});

test('colors：四套主题 × 五种配色，和原型跑出来的一样', () => {
  assert.equal(Object.keys(proto).length, 20);
  Object.keys(proto).forEach((k) => {
    const [look, pal] = k.split('/');
    const c = colors.colors(look, pal);
    ['bg', 'ink', 'k', 'acc', 'gold', 'lt', 'face', 'veil', 'mat', 'pal'].forEach((f) => assert.equal(plain(c[f]), plain(proto[k][f]), `${k} ${f}`));
    assert.match(c.neon, /^#[0-9a-f]{6}$/);
  });
  assert.equal(colors.colors('没有', '没有').mat, 'stardust');
});

test('clock：adv 走两遍结果一样，步子和原型一样', () => {
  const run = () => {
    const c = clock.Clock();
    const log = [];
    let n = 0;
    c.kick((dt, now) => {
      log.push([dt, now]);
      n += 1;
      return n < 20;
    });
    c.after(0.2, () => {
      log.push(['到点', c.now()]);
      c.kick((dt, now) => log.push([dt, now]) < 40);
    });
    c.adv(0.1);
    c.adv(0.9);
    return log;
  };
  const a = run();
  assert.deepEqual(a, run());
  assert.ok(a.length > 25);
  assert.ok(Math.abs(a[0][1] - clock.STEP) < 1e-9 && Math.abs(a[0][0] - clock.STEP) < 1e-9);
});

test('clock：同一个 fn 只算一次，取消、停下以后都不再动', () => {
  const c = clock.Clock();
  let n = 0;
  let hit = 0;
  const f = () => {
    n += 1;
    return true;
  };
  c.kick(f);
  c.kick(f);
  c.after(0.05, () => { hit += 1; })();
  c.after(0.05, () => { hit += 10; });
  c.adv(0.165);
  assert.equal(n, 10);
  assert.equal(hit, 10);
  c.stop();
  c.kick(f);
  c.after(0, () => { hit += 100; });
  c.adv(1);
  assert.equal(n, 10);
  assert.equal(hit, 10);
});

test('clock：歇了很久再动，第一格不跳', () => {
  const base = fakeClock();
  const c = clock.Clock({ clock: base, reduced: true });
  assert.equal(c.reduced, true);
  base.adv(5000);
  let first = null;
  c.kick((dt) => {
    first = dt;
    return false;
  });
  c.adv(0.05);
  assert.ok(first <= 0.017, String(first));
  c.stop();
  let alive = false;
  base.raf(() => { alive = true; });
  base.adv(20);
  assert.ok(alive, '别人给的时钟不能被我们停掉');
});

test('touch：微信、手指、鼠标、缩放过的画布', () => {
  const r = { left: 10, top: 100, width: 390, height: 300 };
  assert.deepEqual(touch.point({ touches: [{ clientX: 30, clientY: 150 }] }, r), [20, 50]);
  assert.deepEqual(touch.point({ touches: [], changedTouches: [{ clientX: 30, clientY: 150 }] }, r), [20, 50]);
  assert.deepEqual(touch.point({ touches: [{ x: 7, y: 8 }] }, r), [7, 8]);
  assert.deepEqual(touch.point({ clientX: 30, clientY: 150 }, r), [20, 50]);
  assert.deepEqual(touch.point({ clientX: 205, clientY: 250 }, { ...r, w: 780, h: 600 }), [390, 300]);
});

test('stage：3 倍屏画 3 倍、单边不超过 4096，放掉以后画布缩成 1×1', () => {
  const was = global.wx, scale = require('../../../utils/canvas-scale.js'); scale.forget(); global.wx = { getWindowInfo: () => ({ pixelRatio: 3 }) };
  const calls = [];
  const cv = { width: 0, height: 0, getContext: (t) => (t === 'webgl' ? null : { setTransform: (...a) => calls.push(a) }) };
  const s = stage.stage(cv, { w: 390, h: 844, dpr: 3 });
  assert.deepEqual([cv.width, cv.height], [1170, 2532]);
  assert.equal(calls[0][0], s.dpr);
  s.resize(100, 100);
  assert.equal(s.dpr, 3);
  global.wx = was; scale.forget();
  s.free();
  s.free();
  assert.deepEqual([cv.width, cv.height, s.ctx], [1, 1, null]);
  assert.equal(stage.stage(cv, { w: 10, h: 10, dpr: 2, type: 'webgl' }).gl, null);
  assert.equal(mat.Mat({ C: colors.colors('paper', 'red'), now: () => 0 }, { gl: null, w: 8, h: 8 }), null);
});

test('纸本：手擦到纸边，水也会干，画面停得下来', () => {
  const gl = new Proxy({}, { get: (o, k) => {
    if (typeof k !== 'string' || /^[A-Z0-9_]+$/.test(k)) return k;
    if (k === 'getProgramParameter') return (_, n) => (n === 'ACTIVE_UNIFORMS' ? 0 : true);
    if (k === 'getShaderParameter') return () => true;
    return k === 'isContextLost' ? () => false : () => ({});
  } });
  const m = mat.Mat({ C: colors.colors('paper', 'red'), mat: 'paper', now: () => 0 }, { gl, w: 160, h: 120, board: [0, 0, 160, 120], sheet: [0, 0, 160, 120] });
  assert.ok(m);
  [[0, 60], [159, 60], [80, 0], [80, 119], [80, 60]].forEach(([x, y]) => { for (let i = 0; i < 12; i += 1) m.touch(x, y, i === 0); });
  assert.ok(m.Q.some((v) => v > 0.5), '没沾上水');
  let n = 0;
  m.dirty = false;
  while (m.step(0.016, n * 0.016) && n < 3000) n += 1;
  assert.ok(n > 10 && n < 3000, `${n} 帧还没停`);
});

test('stage：在微信里用离屏画布和 canvas.createImage', async () => {
  const made = [];
  global.wx = { createOffscreenCanvas: (o) => { const c = { o, getContext: () => ({}) }; made.push(c); return c; } };
  try {
    const cv = { getContext: () => ({ setTransform() {} }), createImage: () => ({ set src(v) { setTimeout(() => (v === 'bad' ? this.onerror() : this.onload())); } }) };
    const s = stage.stage(cv, { w: 10, h: 10, dpr: 2 });
    assert.equal(s.make2d(20.2, 9).canvas.width, 21);
    assert.equal(made[0].o.type, '2d');
    await s.image('ok');
    await assert.rejects(s.image('bad'));
    const late = s.image('ok');
    s.free();
    await assert.rejects(late);
    assert.equal(made[0].width, 1);
  } finally {
    delete global.wx;
  }
});

test('mat：灯管和模糊', () => {
  const bar = () => {
    const a = new Float32Array(12000);
    for (let y = 0; y < 100; y += 1) for (let x = 0; x < 120; x += 1) if ((Math.abs(y - 50) < 8 && x > 20 && x < 100) || (Math.abs(x - 60) < 7 && y > 16 && y < 84)) a[y * 120 + x] = 1;
    return a;
  };
  same('tube', hash(mat.tube(bar(), 120, 100, 7)));
  same('blur', hash(mat.blur(bar(), 120, 100, 4, 3)));
});

test('pack：二十套画风、排字、路线', () => {
  const P = pack.path([[20, 30], [180, 30], [180, 200], [60, 260]], 24);
  same('path', [P.length, P.len, P[40], pack.at(P, 200), pack.cut(P, 50, 90)]);
  const TEXT = ['东方华尔街', '船笛响了，她跑下船去', '1871 年的海底电报 Great Northern，后来呢？', '座位空了，带子还在转。没有人把它取走，灯就一直亮到了天亮以前，谁也没说那是谁的。'];
  const all = {};
  LOOKS.forEach((l) => ['default', 'red', 'yellow', 'blue', 'white'].forEach((p) => {
    const k = pack.pack(colors.colors(l, p), l);
    all[`${l}/${p}`] = { ff: k.ff, w: k.w, pal: k.pal, bl: k.bl, hot: k.hot, k: k.k, c: k.c, hv: k.hv, glow: k.glow, f: k.font(20) };
    if (p !== 'default') return;
    k.mc = meter;
    assert.deepEqual(JSON.parse(JSON.stringify(TEXT.map((t, i) => pack.fit(k, t, 300 - i * 30, 120, 48, 11)))), golden.fit[l]);
  }));
  same('pack', all);
});

// 只记账的画布：记下每一笔和当时的透明度
function paper() {
  const log = [];
  let st = { globalAlpha: 1, font: '' };
  const stack = [];
  const own = {
    save: () => stack.push({ ...st }),
    restore: () => { st = stack.pop(); },
    measureText: (s) => meter.measureText.call(st, s),
    createLinearGradient(...points) {
      const stops = [];
      log.push(['createLinearGradient', st.globalAlpha, ...points, stops]);
      return { addColorStop(offset, color) { stops.push([offset, color]); } };
    },
    log,
    depth: () => stack.length,
  };
  return new Proxy(own, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k in st) return st[k];
      return (...a) => log.push([k, st.globalAlpha, ...a]);
    },
    set: (t, k, v) => {
      st[k] = v;
      return true;
    },
  });
}

test('画布按渐变分别记录纸带的色标，交错绘制也不串色', () => {
  const c = paper();
  const a = c.createLinearGradient(0, 0, 1, 0);
  const b = c.createLinearGradient(1, 0, 2, 0);
  a.addColorStop(0, 'transparent');
  b.addColorStop(0, '#fff');
  a.addColorStop(1, '#000');
  assert.deepEqual(c.log, [
    ['createLinearGradient', 1, 0, 0, 1, 0, [[0, 'transparent'], [1, '#000']]],
    ['createLinearGradient', 1, 1, 0, 2, 0, [[0, '#fff']]],
  ]);
});

const FROM = [{ text: '管理员把那盘带子放在桌上，说它等了三十年。', x: 28, y: 380, w: 334, z: 17, lh: 30.6 }, { text: '盒子上没有名字，只有一行铅笔字：天亮以前，请交给她。', x: 28, y: 460, w: 334, z: 17, lh: 30.6 }];

test('entry：八种 × 四套，1.2 秒内演完（排序照网页 1.3 秒，句号 1.7 秒），重放一模一样', () => {
  assert.equal(entry.KINDS.length, 8);
  LOOKS.forEach((look) => entry.KINDS.forEach((k) => {
    const C = colors.colors(look, 'default');
    const run = () => {
      const c = paper();
      const S = entry.chars(c, FROM, C);
      const Z = entry.gait(look, { C, y0: 155, holes: [[100, 600], [290, 600]] });
      const seen = [];
      for (let i = 0; i <= 110; i += 1) {
        const r = entry.enter(k, c, i * 0.0165, S, Z);
        assert.equal(c.depth(), 0, `${look} ${k} save/restore 没配对`);
        seen.push(r);
        if (r === 2) break;
      }
      return { seen, log: c.log };
    };
    const a = run();
    assert.deepEqual(a.log, run().log);
    const ready = a.seen.indexOf(1);
    assert.ok(ready > 0 && ready * 0.0165 <= (k === 'choice-dot' ? 1.1 : 1.05), `${look} ${k} 题 ${ready * 0.0165} 秒才出来`);
    assert.equal(a.seen[a.seen.length - 1], 2);
    assert.ok((a.seen.length - 1) * 0.0165 <= ({ 'choice-dot': 1.72, order: 1.34 }[k] || 1.22), `${look} ${k}`);
    assert.deepEqual(a.seen, [...a.seen].sort(), `${look} ${k} 来回跳`);
  }));
});

test('entry：字飞出去的不是候选字；没有字、减弱动态直接演完', () => {
  const C = colors.colors('paper', 'red');
  const c = paper();
  const S = entry.chars(c, FROM, C);
  const Z = entry.gait('paper', { C, avoid: '她给交请' });
  entry.enter('spell', c, 0.5, S, Z);
  assert.equal(Z.pk.c, '前');
  assert.equal(entry.enter('order', c, 0, [], entry.gait('paper', { C })), 2);
  assert.equal(entry.enter('order', c, 0, S, entry.gait('paper', { C, reduced: true })), 2);
});

test('entry：分行、行号、句读不落行首、卷出去的不要', () => {
  const C = colors.colors('cyber', 'blue');
  const c = paper();
  const S = entry.chars(c, [{ text: '一二三四，五六', x: 0, y: 200, w: 41, z: 10, lh: 20 }, { text: '看不见', x: 0, y: 10, w: 90 }, { text: 'x', y: null }], C);
  // 放不下的句读带着前一个字下去，和正文里浏览器、微信断的一样
  assert.deepEqual(S.map((q) => [q.c, q.ln]), [['一', 0], ['二', 0], ['三', 0], ['四', 1], ['，', 1], ['五', 1], ['六', 1]]);
  assert.deepEqual(entry.chars(c, [{ text: '一二三四', x: 0, y: 200, w: 40, z: 10, lh: 20, ls: 1 }], C).map((q) => [q.x, q.ln]), [[0, 0], [11, 0], [22, 0], [0, 1]], '字距也算进去');
  // 字距和故事页一样算进去，不然越往后越靠左，从中间分开时分错边：纸本 18 号字第 10 个字差 3.2 像素
  const at = (look, more) => entry.chars(c, [Object.assign({ text: '字'.repeat(10), x: 30, y: 200, w: 334, z: 18 }, more)], colors.colors(look)).pop();
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
  near(at('paper').x, 30 + 9 * (at('paper', { ls: 0 }).w + 0.36)); near(at('stardust').x, 30 + 9 * (at('stardust', { ls: 0 }).w + 0.18)); near(at('paper', { ls: 0 }).x, 30 + 9 * at('paper', { ls: 0 }).w);
  const [w320, w430] = [320, 430].map((w) => entry.fromText(c, '字'.repeat(200), C, { w: w - 56 }));
  assert.ok(w320.every((q) => q.x + q.w <= 292.5) && w430.every((q) => q.x + q.w <= 402.5));
  assert.equal(w320.length, 200);
});

test('源码：不碰小程序里没有的东西', () => {
  fs.readdirSync(KIT).filter((f) => f.endsWith('.js') && f !== 'demo.js').forEach((f) => {
    const s = fs.readFileSync(path.join(KIT, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(s, /fontBoundingBox|actualBoundingBox|\.filter\s*=|letterSpacing|Path2D|Intl\.|window\b|requestAnimationFrame|setTimeout|Date\.now|performance\./, f);
    assert.doesNotMatch(s, /阿蓬|示例文字/, f);
  });
});
