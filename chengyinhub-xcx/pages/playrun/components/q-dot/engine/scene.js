// 一块画布上的一道句号题：时钟、画布、手指坐标、什么时候换成普通文字。组件和截图用同一份。不碰 wx。
const { stage } = require('../../q-kit/stage.js');
const { Clock } = require('../../q-kit/clock.js');
const { pack, unpack } = require('../../q-kit/pack.js');
const { colors } = require('../../q-kit/colors.js');
const { lum } = require('../../q-kit/u.js');
const { offscreen } = require('../../q-kit/stage.js');
const { stillScale } = require('../../../core/canvas.js');
const { middle } = require('../../q-kit/words.js');
const { Dot } = require('./model.js');
const { draw, words, ground } = require('./draw.js');
const { SMALL } = require('../../q-kit/break.js');

// o：canvas、area {w,h,top,dpr}、look pal reduced data receipt、clock（截图给假的）、on(名字, 内容)
//   on：answer {index} · settle {seq, at} · feel 名字 · busy 真假 · tone {bg, ink, dark, ms} · words 行数组或 null · keys 能点的圆
function Scene(o) {
  const { canvas, area } = o;
  const k = area.w / 390;                    // 设计宽 390 → 这台手机
  const st = stage(canvas, { w: area.w, h: area.h, dpr: area.dpr });
  const clock = Clock(o.clock ? { clock: o.clock } : { canvas });
  const S = pack(colors(o.look, o.pal, o.dice), o.look, st.dpr * k);
  const meter = st.make2d(1, 1);
  S.mc = meter ? meter.ctx : st.ctx;
  let dead = false;
  // 时间和胶囊：很亮的底用黑，很暗的用白，中间的（末世的橙）跟主题走
  const dark = (b) => { const l = lum(b); return l > 0.62 || l < 0.4 ? l < 0.4 : !S.lt; };
  let still = false;                         // 字正在交给页面
  let bare = false;                          // 已经交过去了，画布里不写
  let keysAt = '';
  const g = Dot({
    S, small: area.w < SMALL, data: o.data, H: area.h / k, top: area.top / k, foot: o.data.multi ? (area.h - area.bottom) / k : 0, reduced: o.reduced, receipt: o.receipt, keep: o.keep,
    emit(name, x) {
      if (dead) return;
      if (name === 'tone') { const G = x < 0 ? { b: '', f: S.C.ink } : ground(S, x); o.on('tone', { bg: G.b, ink: G.f, dark: dark(G.b || S.bg), ms: 0 }); } else if (name === 'settle') {
        if (x.at) { draw(g, st.ctx); o.on('settle', { seq: x.seq, at: { x: 0, y: x.at.y * k, w: area.w, h: x.at.h * k } }); } else o.on('settle', x);
      } else o.on(name, x);
    },
  });

  // 交给页面的字：y 是基线，画布里每行写在正中往下 0.04 个字高
  const mid = middle(S.ff);
  const line = (w) => ({ t: w.t, x: w.x * k, y: (w.y + w.lh / 2 + w.z * (0.04 + mid)) * k, z: w.z * k, f: S.ff, w: S.w, c: w.col });
  function keys() {
    const on = g.ph === 'play' || g.ph === 'in';
    const L = on ? g.live().map((q) => { const p = g.arm === q ? [195, g.C + g.RH, g.r] : g.pos(q); return { i: q.i, x: (p[0] - p[2]) * k, y: (p[1] - p[2]) * k, d: p[2] * 2 * k, t: q.on ? `已选，${q.t}` : q.t, on: g.arm === q }; }) : [];
    const id = L.map((b) => `${b.i}${b.on}${b.t}${Math.round(b.x)}${Math.round(b.y)}`).join();
    if (id !== keysAt) { keysAt = id; o.on('keys', L); }
  }
  const paged = !S.glow && !S.hv && mid !== null;   // 停下来字交给页面。灯管的字带光、末世的字描粗过，手机上普通文字做不出来，留在画布上
  const at3 = () => { S.D = st.dpr * k; };
  function frame(dt, now) {
    if (dead) return false;
    const go = g.step(dt);
    if (dead) return false;
    if (go) st.move(now); else if (!bare) st.rest();
    at3();
    if (go || g.ph !== 'play') {
      draw(g, st.ctx);
      if (still) { still = false; bare = false; o.on('words', null); }
      return go;
    }
    draw(g, st.ctx, !bare);
    keys();
    if (paged) {
      still = true;
      // 普通文字先摆好，再把画布上的字擦掉，中间不闪空
      o.on('words', words(g).map(line), () => { if (!still || dead) return; bare = true; st.lean(); at3(); draw(g, st.ctx, false); });
    }
    return false;
  }
  const wake = () => clock.kick(frame);
  const at = (p) => [p[0] / k, p[1] / k];
  const mark = () => [g.ph, g.lt, g.arm && g.arm.i, g.live().length].join();
  // 手和回执都从这里进：有东西变了才重新开始走帧
  const act = (fn) => (...a) => {
    if (dead) return undefined;
    const was = mark();
    const r = fn(...a);
    if (g.moving || mark() !== was) { if (!g.held) keys(); wake(); }
    return r;
  };

  draw(g, st.ctx);
  if (o.reduced && g.ph !== 'done') g.skip();
  keys();
  wake();
  return {
    g, S, canvas,
    down: act((p) => g.down(at(p))),
    move: act((p) => g.move(at(p))),
    up: act(() => g.up()),
    cancel: act(() => g.up(true)),
    tap: act((i) => g.tap(i)),
    choose: act((i) => g.choose(i)),
    demo: act(() => g.demo()),
    submit: act(() => { if (g.many) g.many.submit(); }),
    skip: act(() => { g.skip(); g.moving = true; }),
    receipt: act((r, phase) => g.receipt(r, phase)),
    update: act((d) => g.update(d)),
    // 成品图：另用一块小画布按屏幕真实倍数画，字才清楚。拿不到离屏画布给 null
    still() {
      const y = g.py - 6;
      const h = g.ch + 12;
      const D = stillScale(390, h);
      const m = offscreen(Math.floor(390 * D), Math.floor(h * D));
      if (!m) return null;
      const was = S.D;
      S.D = D;
      draw(g, m.ctx, true, y);
      S.D = was;
      return m.canvas;
    },
    free() { dead = true; clock.stop(); unpack(S); st.free(); },
  };
}

module.exports = { Scene };
