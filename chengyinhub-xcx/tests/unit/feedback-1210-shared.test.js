'use strict';
// 车道 FEEDBACK 1210 · 共用那一套(台面 / 记号 / 结果行):判对与判错每一下都照原型的时长与样子出,判错那行真的淡掉。
// 原型:origin/design/prototype-web prototype/web/src/world/dither.js(ditherCheck / ditherCross / ditherWave)、games.css:38-41 / :434-449。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const STAGE = 'pages/playkit/components/play-stage/';
const MARK = 'pages/playkit/components/gk-mark/';

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function fakeTimers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  let seq = 0; const q = new Map(); const all = [];
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); all.push(ms || 0); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  return {
    all,
    next() { const e = [...q.entries()].sort((a, b) => a[1].ms - b[1].ms)[0]; if (!e) return null; q.delete(e[0]); e[1].fn(); return e[1].ms; },
    restore() { global.setTimeout = real.s; global.clearTimeout = real.c; },
  };
}
function inst(def, data) {
  const log = [];
  const c = Object.assign({
    data: Object.assign({}, def.data, data),
    setData(p) { log.push(Object.assign({}, p)); Object.assign(this.data, p); },
    selectOwnerComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
  c.log = log;
  return c;
}

/* ---------- 记号:原型点阵亮到 25 / 50 / 75 / 100% 的那一刻 ---------- */
test('记号 ✓:四步在 326 / 419 / 513 / 647ms(原型 180ms 起 520ms 显出,1.25t > .9·bayer + .25·行);✗ 在 104 / 154 / 204 / 254ms', () => {
  const def = load(MARK + 'index.js');
  for (const [ok, want] of [[true, [326, 419, 513, 647]], [false, [104, 154, 204, 254]]]) {
    const t = fakeTimers();
    try {
      const m = inst(def, { ok, reducedMotion: false, step: 0 });
      m._run();
      assert.deepEqual(t.all, want, ok ? '✓' : '✗');
      assert.equal(m.data.step, 0, '开始时什么都不亮(原型 t=0 没有一格过线)');
      for (let s = 1; s <= 4; s++) { t.next(); assert.equal(m.data.step, s); }
    } finally { t.restore(); }
  }
  // 两种记号的节奏确实不一样:叉比勾快一倍多
  const src = read(MARK + 'index.js');
  assert.match(src, /STEPS_OK = \[326, 419, 513, 647\]/);
  assert.match(src, /STEPS_NO = \[104, 154, 204, 254\]/);
});

test('记号:同一行再判一次(seq 换值)从头再显一遍;减少动态直接实图', () => {
  const def = load(MARK + 'index.js');
  const t = fakeTimers();
  try {
    const m = inst(def, { ok: false, reducedMotion: false, step: 0 });
    m._run(); t.next(); t.next(); t.next(); t.next();
    assert.equal(m.data.step, 4);
    m._run();   // observer 'ok, seq'
    assert.equal(m.data.step, 0, '第二次判错也从点阵重新显出');
    const r = inst(def, { ok: true, reducedMotion: true, step: 0 });
    r._run();
    assert.equal(r.data.step, 4);
  } finally { t.restore(); }
});

/* ---------- 判定圈:原型 @keyframes dring 30% 处到峰 .95 ---------- */
test('判定圈:对 570ms 升到 .95、1.33s 退;错 210ms 升、.49s 退(原型 .dring 1.9s / .dring--bad .7s)', () => {
  const def = load(STAGE + 'index.js');
  const css = read('pages/playkit/style/gk-frame.wxss');
  assert.match(css, /\.gk-ring \{[^}]*opacity: 0; transition: opacity 1\.33s ease-out;/);
  assert.match(css, /\.gk-ring--bad \{ background: #FF3B30; transition-duration: \.49s; \}/);
  assert.match(css, /\.gk-ring--on \{ opacity: \.95; transition-duration: \.57s; \}/);
  assert.match(css, /\.gk-ring--bad\.gk-ring--on \{ transition-duration: \.21s; \}/);
  for (const [bad, up] of [[false, 570], [true, 210]]) {
    const t = fakeTimers();
    try {
      const st = inst(def, { show: true, reducedMotion: false, card: true, cardInline: false });
      st.ring(bad);
      assert.equal(st.data.ringOn, true); assert.equal(st.data.ringBad, bad);
      assert.ok(t.all.includes(up), (bad ? '错' : '对') + ' 升 ' + up + 'ms,实际 ' + t.all);
      let guard = 0; while (st.data.ringOn && guard++ < 10) t.next();
      assert.equal(st.data.ringOn, false);
    } finally { t.restore(); }
  }
});

/* ---------- 色差:最后一段也有时长 ---------- */
test('色差:对 ok 150 → ok2 210 → ok-end 240 → 收(.6s);错 bad 135 → bad-end 315 → 收(.45s);每段都有过渡', () => {
  const def = load(STAGE + 'index.js');
  for (const [bad, plan] of [[false, [['ok', 150], ['ok2', 210], ['ok-end', 240]]], [true, [['bad', 135], ['bad-end', 315]]]]) {
    const t = fakeTimers();
    try {
      const st = inst(def, { show: true, reducedMotion: false });
      st._chroma(bad);
      const seen = [];
      for (const [cls, dur] of plan) {
        assert.equal(st.data.chroma, cls);
        seen.push(cls);
        const fired = (function step() { const e = t.next(); return e; })();
        assert.equal(fired, dur, cls + ' 停 ' + dur + 'ms');
      }
      assert.equal(st.data.chroma, '');
      assert.equal(plan.reduce((a, p) => a + p[1], 0), bad ? 450 : 600);
    } finally { t.restore(); }
  }
  const css = read(STAGE + 'index.wxss');
  assert.match(css, /\.st--chroma-ok-end \.st__body \{ text-shadow: none; transition: text-shadow \.24s ease-out; \}/);
  assert.match(css, /\.st--chroma-bad-end \.st__body \{ text-shadow: none; transition: text-shadow \.315s ease-out; \}/);
});

test('判错连着来:第二下(过了去重窗口)照样色差 + 红圈 + 淡红闪,每一下都出', () => {
  const def = load(STAGE + 'index.js');
  const realNow = Date.now;
  let now = 1e6; Date.now = () => now;
  const t = fakeTimers();
  try {
    const st = inst(def, { show: true, reducedMotion: false, card: true });
    st.nudge();
    assert.equal(st.data.chroma, 'bad'); assert.equal(st.data.ringBad, true); assert.equal(st.data.flash, true);
    let g = 0; while (t.next() !== null && g++ < 20);
    assert.equal(st.data.chroma, ''); assert.equal(st.data.ringOn, false); assert.equal(st.data.flash, false);
    now += 1500;
    st.nudge();
    assert.equal(st.data.chroma, 'bad', '第二次判错也有红色差'); assert.equal(st.data.ringOn, true); assert.equal(st.data.flash, true);
    now += 1500;
    st.judged(true);
    assert.equal(st.data.chroma, 'ok', '错过之后判对:彩色'); assert.equal(st.data.ringBad, false);
  } finally { t.restore(); Date.now = realNow; }
});

/* ---------- 结果行入场与淡出 ---------- */
test('结果行入场 = 原型 gkIn(.4s ease、12px 上移、6px 糊),复用 pk-in 不加关键帧;只填 backwards,判错那行才能在 2.2s 淡出', () => {
  const surf = read('pages/playkit/style/play-surface.wxss');
  assert.match(surf, /from \{ transform: translateY\(var\(--pk-in-y, 36rpx\)\); opacity: 0; filter: var\(--pk-in-f, none\); \}/);
  assert.match(surf, /to \{ transform: none; opacity: 1; filter: none; \}/);
  const kit = read('pages/playkit/style/gk-kit.wxss');
  const rule = /\.gres\.pk-in, \.gk-res\.pk-in \{([^}]*)\}/.exec(kit);
  assert.ok(rule, '.gres.pk-in 规则在');
  for (const d of ['--pk-in-y: 23rpx', '--pk-in-f: blur(6px)', 'animation-duration: .4s', 'animation-timing-function: ease', 'animation-fill-mode: backwards']) assert.ok(rule[1].includes(d), d);
  assert.match(kit, /\.gres--fade \{ opacity: 0; \}/);
  assert.match(kit, /\.gres \{[^}]*transition: opacity \.45s ease;/);
  // 台面兜底那一行同样
  const wxml = read(STAGE + 'index.wxml');
  assert.match(wxml, /class="st__rcpt pk-in /);
  const css = read(STAGE + 'index.wxss');
  assert.match(css, /\.st__rcpt\.pk-in \{[^}]*animation-fill-mode: backwards;/);
  assert.match(css, /\.st__rcpt--fade \{ opacity: 0; \}/);
});

test('判错那行:任何同时挂 pk-in 与 gres--fade 的结果行,都被 .gres.pk-in 的 backwards 覆盖、或淡出类摘掉动画(否则淡出被末帧压住)', () => {
  const dir = path.join(ROOT, 'pages/playkit/components');
  const bad = [];
  for (const k of fs.readdirSync(dir)) {
    const f = path.join(dir, k, 'index.wxml');
    if (!fs.existsSync(f)) continue;
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/class="([^"]*)"/g)) {
      const c = m[1];
      if (!/\bpk-in\b/.test(c) || !/--fade\b/.test(c)) continue;
      const covered = /(^|\s)(gres|gk-res|st__rcpt)(\s|$)/.test(c);
      if (covered) continue;
      // 组件自己的结果节点:它的 wxss 必须给这个节点 backwards
      const css = fs.existsSync(path.join(dir, k, 'index.wxss')) ? fs.readFileSync(path.join(dir, k, 'index.wxss'), 'utf8') : '';
      const own = (c.match(/[a-z][\w-]*__[\w-]+/g) || []).filter((n) => !/--/.test(n));
      const ok = own.some((n) => new RegExp('\\.' + n + '(\\.pk-in)?[^{]*\\{[^}]*animation-fill-mode: backwards').test(css));
      // 或者:淡出类自己摘掉动画(Skyline 的 fill 一律按 forwards,backwards 在那边不起作用;cloud-8 reaction / stopwatch 走这条)
      const kills = (c.match(/[a-z][\w-]*--fade\b/g) || []).some((n) => new RegExp('\\.' + n + '\\s*\\{[^}]*animation: none').test(css));
      if (!ok && !kills) bad.push(k + ': ' + c.trim());
    }
  }
  assert.deepEqual(bad, [], '这些节点淡不掉:' + bad.join(' | '));
});

/* ---------- 种类角标:判对填满;纸本另歪 -4° ---------- */
test('种类角标判对填满高亮色;只有纸本歪 -4°(原型 gameskin.css:151),别的外观不歪', () => {
  const skin = read('pages/playkit/style/gameskin.wxss');
  assert.match(skin, /\.gk-badge--done \{ background: var\(--gk-hi\); transform: rotate\(var\(--gk-done-rot, 0deg\)\); \}/);
  const looks = read('pages/playkit/style/gk-looks.wxss');
  assert.match(looks, /\.gk-look--paper \{ --gk-done-rot: -4deg; \}/);
  assert.equal((looks.match(/--gk-done-rot/g) || []).length, 1, '只有纸本设');
  // 台面上三处角标(卡框 / 整屏 / 抬头)判对都挂 gk-badge--done
  const wxml = read(STAGE + 'index.wxml');
  assert.equal((wxml.match(/verdict === 'win' \|\| doneTap \|\| \(rcpt && rcpt\.ok\) \? 'gk-badge--done'/g) || []).length, 3);
});

test('结果行:判错再判错 / 判错后判对,旧行先摘掉再挂新行(原型 games.js:77 remove → append),入场与记号从头出', () => {
  const R = require('../../pages/playkit/utils/gk-result.js');
  const t = fakeTimers();
  try {
    const log = [];
    const comp = { data: { gres: null, reducedMotion: true }, setData(p) { log.push(JSON.parse(JSON.stringify(p))); Object.assign(this.data, p); } };
    R.bad(comp, '一');
    assert.deepEqual(log.map((p) => p.gres && p.gres.t), ['一'], '第一次不用先摘');
    log.length = 0; R.bad(comp, '二');
    assert.deepEqual(log.map((p) => (p.gres === null ? null : p.gres.t)), [null, '二']);
    log.length = 0; R.ok(comp, '对');
    assert.deepEqual(log.map((p) => (p.gres === null ? null : p.gres.t)), [null, '对']);
  } finally { t.restore(); }
});
