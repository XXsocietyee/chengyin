'use strict';
// 选图怎么画。openGl 是原型那四种材料；拿不到 webgl、贴图传不上去时用 openFlat，一样能看、能圈、能做完。
// 两种都是 { pics(贴图或原图), paint(model), shot(框) → 成品图路径, free() }
const { hex, lum, mixHex, smooth, noise } = require('../../q-kit/u.js');
const { program, quad, tex, uniforms } = require('../../q-kit/gl.js');
const { shot, save } = require('../../q-kit/shot.js');
const { colors } = require('../../q-kit/colors.js');
const { center, write } = require('./pics.js');
const { VS, TONE, frag } = require('./glsl-packed.js');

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

// 选中的是不是这张。多选时 g.me 是四个真假
const mine = (g, i) => (g.me ? !!g.me[i] : i === g.pick);
// 合上的圈接在哪、两头往哪走。正画着的、松开口子的不算：那里没有从 1 跳回 0
function joins(m, top) {
  const { g } = m;
  const a = new Float32Array(16);
  const b = new Float32Array(16);
  const w = new Float32Array(16);
  const list = g.me ? m.lines().slice(0, -1) : g.ph === 'play' ? [] : m.lines();
  list.filter((Q) => Q.length > 3 && Math.hypot(Q[0][0] - Q[Q.length - 1][0], Q[0][1] - Q[Q.length - 1][1]) < 0.01).slice(0, 4).forEach((Q, i) => {
    const to = (p, q) => { const x = q[0] - p[0]; const y = q[1] - p[1]; const l = Math.hypot(x, y) || 1; return [x / l, y / l, (q[2] - p[2]) / l]; };
    const z = Q[Q.length - 1];
    const p = to(Q[0], Q[1]);
    const q = to(Q[Q.length - 2], z);
    let L = 0;
    for (let k = 1; k < Q.length; k += 1) L += Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]);
    a.set([Q[0][0], Q[0][1] + top, p[0], p[1]], i * 4);
    b.set([q[0], q[1], 1 / L, 0], i * 4);
    w.set([Q[0][2], p[2], z[2], q[2]], i * 4);
  });
  return [a, b, w];
}
// top：y=0 在屏幕上的高；up：画布比 y=0 还高出多少
function openGl(st, look, pal, up, top, dice) {
  const { gl } = st;
  const C = colors(look, pal, dice);
  const prog = program(gl, VS, frag(look));
  let tone;
  try { tone = program(gl, VS, TONE); }
  catch (err) { prog.free(); throw err; }
  const q = quad(gl);
  const A = [0, 1, 2, 3].map(() => tex(gl, { w: 1, h: 1, data: new Uint8Array([138, 138, 138, 255]) }));
  const G = tex(gl, { w: 4, h: 1, data: new Uint8Array(16).map((_, i) => [0, 255, 118, 255][i % 4]) });
  const F = tex(gl, null, { dynamic: true });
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
    // 一张一张换上去，再让显卡自己量一遍明暗：量的是没裁没缩过的原图 raw，缩过的细线会变淡，量出来和原型差很多。传不上去会抛错，由外面换成平的画法
    pics(list, raw) {
      list.forEach((cv, i) => { if (cv) A[i].set(cv, i); });
      const fb = gl.createFramebuffer();
      let t;
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.t, 0);
        tone.use();
        const s = st.make2d(48, 48);   // 先缩成一小张，细亮的线也算得进去
        t = tex(gl);
        list.forEach((cv, i) => {
          if (!cv) return;
          s.ctx.drawImage(raw[i] || cv, 0, 0, 48, 48);
          t.set(s.canvas, 0);
          gl.viewport(i, 0, 1, 1);
          uniforms(gl, tone, { uP: 0 });
          q.draw();
        });
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb);
        if (t) t.free();
      }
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
      g.R.forEach((r, i) => { uR.set([r.x, r.y + top, r.w, r.h], i * 4); uS.set([r.a, fadeBad(g, i)], i * 2); });
      const L = g.lens;
      const [uQa, uQb, uQw] = joins(m, top);
      prog.use();
      gl.viewport(0, 0, st.canvas.width, st.canvas.height);
      uniforms(gl, prog, {
        uR, uS, uQa, uQb, uQw, uZ: [g.zw, g.zh], uPx: [st.canvas.width, st.canvas.height, st.dpr, top], uO: [0, top - up], uE: g.edge && g.crop ? [g.edge[0], g.edge[1] + top, g.edge[2], g.edge[3]] : [0, 0, 0, 0],
        uT: m.now() % 600, uInkB: Math.max(0, g.ink), uGrid: +g.grid, uWait: g.wait, uWin: g.win, uBad: g.badT, uOth: g.oth, uIn: g.inn,
        uL: [L.x, L.y + top, L.fy + top, L.r], uC: [g.cam[0], g.cam[1] + top * (1 - g.cam[2]), g.cam[2], L.fx], uJ: [g.join[0], g.join[1] + top, 0], uP: [g.fin[0], g.fin[1] + top, g.touch], uMe: [0, 1, 2, 3].map((i) => (mine(g, i) ? 1 : 0)), uTube: g.tube, uHv: [0, 1, 2, 3].map((i) => (g.on && i < g.n ? g.on[i] : 1)),
      });
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      q.draw();
    },
    // 成品图：四边化开再画一次，读出来放进刚好那么大的画布。要在画完的同一刻调
    shot(m, box) {
      m.g.crop = true;
      this.paint(m);
      const image = shot(st, { ...box, y: box.y + up });   // 当场就把像素读走了
      m.g.crop = false;
      this.paint(m);
      return image;
    },
    free() { A.concat(G, F, N).forEach((t) => t.free()); q.free(); prog.free(); tone.free(); },
  };
}

function openFlat(st, look, pal, up, dice) {
  const c = st.ctx;
  const C = colors(look, pal, dice);
  const ink = pen(C);
  let list = [];
  // 底片、纸、拓印和城市夜色。只在主画布叠色，不读跨域图片像素。
  function tone(w, h, amount, i) {
    if (amount <= 0) return;
    c.save();
    const layer = (mode, color, opacity) => {
      c.globalCompositeOperation = mode;
      if (c.globalCompositeOperation !== mode) return;
      c.globalAlpha = amount * opacity;
      c.fillStyle = color;
      c.fillRect(-w, -h, w * 2, h * 2);
    };
    layer('saturation', '#808080', C.mat === 'paper' ? .55 : 1);
    if (C.mat === 'stardust') {
      layer('color-dodge', '#919191', .8);
      layer('difference', '#ffffff', 1);
      layer('multiply', '#a1a3a4', 1);
    } else if (C.mat === 'paper') {
      layer('source-over', '#eee8db', .34);
    } else if (C.mat === 'survival') {
      layer('color-dodge', '#a0a0a0', .8);
      layer('overlay', '#202020', .85);
    } else {
      layer('color-dodge', '#707070', .82);
      layer('multiply', mixHex('#8fa8d6', C.neon, .3), 1);
      layer('source-over', C.bg, .28);
      c.globalAlpha = amount * .12;
      c.fillRect(w * ((i * .37 + .2) % 1 - .5), -h, 2, h * 2);
      c.fillRect(-w, h * ((i * .61 + .1) % 1 - .5), w * 2, 2);
    }
    c.restore();
  }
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
      const me = mine(g, i);
      const t = me ? smooth(0, .9, g.badT) : 0;
      const on = all ? 1 : Math.max(seen(g, r), me ? smooth(0, 0.8, g.win) : 0);
      const { w, h } = r, edge = !g.grid && C.mat === 'stardust' ? 5 : 0;
      tile(r, () => {
        const base = c.globalAlpha * (me ? 1 : g.oth) * (g.on ? g.on[i] : 1);
        c.globalAlpha = base;
        c.fillStyle = edge ? mixHex('#060607', '#ecece9', me ? smooth(.9, 1.6, g.win) : 0) : mixHex(C.bg, C.ink, C.lt ? .12 : .16);
        c.fillRect(-w - edge, -h - edge, (w + edge) * 2, (h + edge) * 2);
        c.globalAlpha = base * (1 - fadeBad(g, i) * .75);
        const im = list[i];
        if (typeof im === 'string') {
          c.save();
          c.translate(-w, -h);
          write(c, im, w * 2, h * 2, C.face);
          c.restore();
        } else if (im) {
          c.drawImage(im, ...center(im, w / h), -w, -h, w * 2, h * 2);
          tone(w, h, c.globalAlpha * (1 - on), i);
        }
        if (t) {
          const d = t * Math.min(w, h) * .86;
          c.globalAlpha = base * t * .9;
          c.fillStyle = '#000'; /* ds-ok */
          c.fillRect(-w, -h, 2 * w, 2 * h);
          c.translate(w - d, h - d);
          c.clearRect(0, 0, d, d);
          const f = c.createLinearGradient(0, 0, d / 2, d / 2);
          f.addColorStop(0, '#16100c'); f.addColorStop(1, '#efba82'); /* ds-ok */
          c.fillStyle = f;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(d, 0); c.lineTo(0, d); c.fill();
        }
      });
    });
  };
  const stroke = (m) => {
    m.lines().forEach((P) => one(m, P));
  };
  const one = (m, P) => {
    const { g } = m;
    if (P.length < 2) return;
    c.save();
    c.globalAlpha *= Math.max(0, g.ink) * (1 - smooth(0.5, 1.3, g.badT)) * (1 - g.wait * 0.45);
    c.translate(0, g.badT * g.badT * 40);
    const lit = smooth(0, 1, g.win);
    c.strokeStyle = C.mat === 'survival' ? mixHex(mixHex(C.bg, ink, .62), C.gold, lit) : ink;
    c.lineWidth = P[0][2] * 2;
    if (C.mat === 'paper' || C.mat === 'cyber' && lit) {
      c.shadowColor = ink;
      c.shadowBlur = st.dpr * (C.mat === 'paper' ? 5 : 10 * lit);
    }
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    if (C.mat === 'cyber') {
      c.strokeStyle = mixHex(mixHex(C.k, C.bg, .44), ink, lit);
      c.stroke();
      c.lineWidth = Math.max(1, c.lineWidth - 2 - 2 * lit);
      c.strokeStyle = mixHex(C.bg, '#fff2ef', lit);
    }
    c.stroke();
    c.restore();
  };
  return {
    pics(next) { next.forEach((im, i) => { if (im) list[i] = im; }); },
    paint(m) {
      const { g } = m;
      const L = g.lens;
      c.setTransform(st.dpr, 0, 0, st.dpr, 0, up * st.dpr);
      c.clearRect(0, -up, g.W, g.H + up);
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
    // 成品图也在原画布化边、裁出。截图网页没有微信导出接口，才用中间画布。
    shot(m, box) {
      const k = st.dpr;
      const x = Math.round(box.x * k), y = Math.round((box.y + up) * k);
      const w = Math.min(st.canvas.width - x, Math.round(box.w * k));
      const h = Math.min(st.canvas.height - y, Math.round(box.h * k));
      c.save();
      c.setTransform(1, 0, 0, 1, x, y);
      c.globalCompositeOperation = 'destination-in';
      [[w, 0], [0, h]].forEach(([a, b]) => {
        const l = c.createLinearGradient(0, 0, a, b);
        const f = (16 * k) / (a + b);
        l.addColorStop(0, 'rgba(0,0,0,0)');
        l.addColorStop(f, 'rgb(0,0,0)');
        l.addColorStop(1 - f, 'rgb(0,0,0)');
        l.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = l;
        c.fillRect(0, 0, w, h);
      });
      c.restore();
      if (typeof wx !== 'undefined') return new Promise((resolve) => wx.canvasToTempFilePath({
        canvas: st.canvas, x, y, width: w, height: h, destWidth: w, destHeight: h, fileType: 'png',
        success: (res) => resolve(res.tempFilePath), fail: () => resolve(''),
      }));
      const off = st.make2d(w, h);
      off.ctx.drawImage(st.canvas, x, y, w, h, 0, 0, w, h);
      return save(off.canvas);
    },
    free() { list = []; },
  };
}

module.exports = { openGl, openFlat, pen };
