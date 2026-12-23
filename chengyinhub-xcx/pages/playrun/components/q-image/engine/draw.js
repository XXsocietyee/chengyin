'use strict';
// 选图怎么画。openGl 是原型那四种材料；拿不到 webgl、贴图传不上去时用 openFlat，一样能看、能圈、能做完。
// 两种都是 { pics(画布们), paint(model), shot(框) → {canvas} | null, free() }
const { hex, lum, mix, smooth, noise } = require('../../q-kit/u.js');
const { program, quad, tex, uniforms } = require('../../q-kit/gl.js');
const { colors } = require('../../q-kit/colors.js');
const { VS, TONE, frag } = require('./glsl.js');

const rgb = (h) => hex(h).map((v) => v / 255);

// 笔的颜色：主题强调色；和底色太近就换成金色
function pen(C) {
  if (C.mat === 'cyber') return C.neon;
  if (C.mat === 'survival') return C.acc;
  if (C.mat === 'stardust' && C.lt) return '#D8371E';   // 底片是黑的，白底上也得看得见：看片台上本来就用红蜡笔
  if (C.mat === 'paper' && C.lt && lum(C.acc) < 0.2) return '#A8321F';
  const a = hex(C.acc);
  const b = hex(C.bg);
  return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) < 150 ? C.gold : C.acc;
}
const fadeBad = (g, i) => (g.win && i === g.pick ? g.bad[i] * (1 - smooth(0.1, 0.9, g.win)) : g.bad[i]);

function openGl(st, look, pal) {
  const { gl } = st;
  const C = colors(look, pal);
  const prog = program(gl, VS, frag(look));
  const tone = program(gl, VS, TONE);
  const q = quad(gl);
  const A = [0, 1, 2, 3].map(() => tex(gl, { w: 1, h: 1, data: new Uint8Array([138, 138, 138, 255]) }));
  const G = tex(gl, { w: 4, h: 1, data: new Uint8Array(16).map((_, i) => [0, 255, 118, 255][i % 4]) });
  const F = tex(gl);
  const no = noise();
  const nd = new Uint8Array(no.n * no.n * 4);
  for (let i = 0; i < no.fb.length; i += 1) { nd[i * 4] = no.fb[i] * 255; nd[i * 4 + 1] = no.wn[i] * 255; nd[i * 4 + 3] = 255; }
  const N = tex(gl, { w: no.n, h: no.n, data: nd }, { repeat: true });
  gl.disable(gl.BLEND);
  prog.use();
  uniforms(gl, prog, {
    uA0: 0, uA1: 1, uA2: 2, uA3: 3, uG: 4, uF: 5, uN: 6,
    uBg: rgb(C.bg), uInk: rgb(C.ink), uK: rgb(C.k), uAcc: rgb(pen(C)), uGold: rgb(C.gold), uLt: C.lt ? 1 : 0,
  });
  let first = true;

  return {
    // 一张一张换上去，再让显卡自己量一遍明暗。传不上去会抛错，由外面换成平的画法
    pics(list) {
      list.forEach((cv, i) => { if (cv) A[i].set(cv, i); });
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.t, 0);
      tone.use();
      const s = st.make2d(48, 48);   // 先缩成一小张，细亮的线也算得进去
      const t = tex(gl);
      list.forEach((cv, i) => {
        if (!cv) return;
        s.ctx.drawImage(cv, 0, 0, 48, 48);
        t.set(s.canvas, 0);
        gl.viewport(i, 0, 1, 1);
        uniforms(gl, tone, { uP: 0 });
        q.draw();
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      t.free();
      const e = gl.getError();
      if (e) throw new Error(`贴图没传上去：${e}`);
    },
    paint(m) {
      const { g } = m;
      if (g.dirty || first) { F.set({ w: g.fw, h: g.fh, data: g.F }, 5); g.dirty = false; first = false; }
      A.forEach((t, i) => t.bind(i));
      G.bind(4);
      F.bind(5);
      N.bind(6);
      const uR = new Float32Array(16);
      const uS = new Float32Array(8);
      g.R.forEach((r, i) => { uR.set([r.x, r.y, r.w, r.h], i * 4); uS.set([r.a, fadeBad(g, i)], i * 2); });
      const L = g.lens;
      prog.use();
      gl.viewport(0, 0, st.canvas.width, st.canvas.height);
      uniforms(gl, prog, {
        uR, uS, uZ: [g.zw, g.zh], uPx: [st.canvas.width, st.canvas.height, st.dpr], uE: g.edge && g.crop ? g.edge : [0, 0, 0, 0],
        uT: m.now() % 600, uInkB: Math.max(0, g.ink), uWait: g.wait, uWin: g.win, uBad: g.badT, uOth: g.oth, uIn: g.inn,
        uL: [L.x, L.y, L.fy, L.r], uC: [...g.cam, L.fx], uJ: [...g.join, 0], uP: [...g.fin, g.touch], uPick: g.pick, uTube: g.tube,
      });
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      q.draw();
    },
    // 成品图：四边化开再画一次，读出来放进刚好那么大的画布。要在画完的同一刻调
    shot(m, box) {
      const k = st.dpr;
      const x = Math.max(0, Math.round(box.x * k));
      const y = Math.max(0, Math.round(box.y * k));
      const w = Math.min(st.canvas.width - x, Math.round(box.w * k));
      const h = Math.min(st.canvas.height - y, Math.round(box.h * k));
      const off = w > 0 && h > 0 ? st.make2d(w, h) : null;
      if (!off) return null;
      const px = new Uint8Array(w * h * 4);
      m.g.crop = true;
      this.paint(m);
      gl.readPixels(x, st.canvas.height - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      m.g.crop = false;
      this.paint(m);
      const im = off.ctx.createImageData(w, h);
      for (let r = 0; r < h; r += 1) {
        for (let c = 0, i = (h - 1 - r) * w * 4, j = r * w * 4; c < w; c += 1, i += 4, j += 4) {
          const a = px[i + 3];
          const u = a ? 255 / a : 0;   // 颜色乘过透明度，除回去
          im.data[j] = px[i] * u;
          im.data[j + 1] = px[i + 1] * u;
          im.data[j + 2] = px[i + 2] * u;
          im.data[j + 3] = a;
        }
      }
      off.ctx.putImageData(im, 0, 0);
      return off.canvas;
    },
    free() { A.concat(G, F, N).forEach((t) => t.free()); q.free(); prog.free(); tone.free(); },
  };
}

function openFlat(st, look, pal) {
  const c = st.ctx;
  const C = colors(look, pal);
  const ink = pen(C);
  let list = [];
  const tile = (r, f) => { c.save(); c.translate(r.x, r.y); c.rotate(r.a); f(); c.restore(); };
  // 这张看过多少：场里取 25 点的平均
  const seen = (g, r) => {
    let s = 0;
    for (let u = -2; u <= 2; u += 1) for (let v = -2; v <= 2; v += 1) { const x = Math.round(((r.x + u * 0.4 * r.w) / g.zw) * g.fw); const y = Math.round(((r.y + v * 0.4 * r.h) / g.zh) * g.fh); s += g.F[(Math.min(g.fh - 1, Math.max(0, y)) * g.fw + Math.min(g.fw - 1, Math.max(0, x))) * 4 + 2]; }
    return Math.min(1, s / 25 / 255 * 1.6);
  };
  const scene = (m, all) => {
    const { g } = m;
    g.R.forEach((r, i) => {
      const me = i === g.pick;
      const bad = Math.max(fadeBad(g, i), me ? smooth(0, 1.1, g.badT) * 0.5 : 0);
      const on = all ? 1 : Math.max(0.5 + 0.5 * seen(g, r), me ? smooth(0, 0.8, g.win) : 0);
      tile(r, () => {
        const base = c.globalAlpha * (me ? 1 : g.oth);
        c.globalAlpha = base;
        c.fillStyle = C.lt ? mixed(C.bg, C.ink, 0.12) : mixed(C.bg, C.ink, 0.16);
        c.fillRect(-r.w - 3, -r.h - 3, r.w * 2 + 6, r.h * 2 + 6);
        c.globalAlpha = base * on * (1 - bad * 0.75);
        if (list[i]) c.drawImage(list[i], -r.w, -r.h, r.w * 2, r.h * 2);
      });
    });
  };
  const stroke = (m) => {
    const { g } = m;
    const P = m.line();
    if (P.length < 2) return;
    c.save();
    c.globalAlpha *= Math.max(0, g.ink) * (1 - smooth(0.5, 1.3, g.badT)) * (1 - g.wait * (0.35 + 0.35 * Math.sin(m.now() * 5)));
    c.translate(0, g.badT * g.badT * 40);
    c.strokeStyle = ink;
    c.lineWidth = P[0][2] * 2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.stroke();
    c.restore();
  };
  return {
    pics(next) { next.forEach((cv, i) => { if (cv) list[i] = cv; }); },
    paint(m) {
      const { g } = m;
      const L = g.lens;
      c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      c.clearRect(0, 0, g.W, g.H);
      c.save();
      c.globalAlpha = g.inn;
      c.translate(g.cam[0], g.cam[1]);
      c.scale(g.cam[2], g.cam[2]);
      scene(m, false);
      stroke(m);
      c.restore();
      if (L.r > 2) {
        c.save();
        c.beginPath();
        c.arc(L.x, L.y, L.r, 0, Math.PI * 2);
        c.fillStyle = C.bg;
        c.fill();
        c.save();
        c.clip();
        c.translate(L.x, L.y);
        c.scale(2.2, 2.2);
        c.translate(-L.fx, -L.fy);
        scene(m, true);
        stroke(m);
        c.restore();
        c.strokeStyle = C.ink;
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(L.x, L.y, L.r, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    },
    // 整块搬过去，四边化开。不读像素
    shot(m, box) {
      const k = st.dpr;
      const off = st.make2d(box.w * k, box.h * k);
      if (!off) return null;
      const { width: w, height: h } = off.canvas;
      off.ctx.drawImage(st.canvas, box.x * k, box.y * k, w, h, 0, 0, w, h);
      off.ctx.globalCompositeOperation = 'destination-in';
      [[w, 0], [0, h]].forEach(([a, b]) => {
        const l = off.ctx.createLinearGradient(0, 0, a, b);
        const f = (16 * k) / (a + b);
        l.addColorStop(0, 'rgba(0,0,0,0)');
        l.addColorStop(f, 'rgb(0,0,0)');
        l.addColorStop(1 - f, 'rgb(0,0,0)');
        l.addColorStop(1, 'rgba(0,0,0,0)');
        off.ctx.fillStyle = l;
        off.ctx.fillRect(0, 0, w, h);
      });
      return off.canvas;
    },
    free() { list = []; },
  };
}
function mixed(a, b, t) { const p = hex(a); const q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], t))).join(',')})`; }

module.exports = { openGl, openFlat, pen };
