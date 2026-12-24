// 把手和状态（model.js）画出来。只要一块 2d 画布，浏览器和微信同一套。
const u = require('../q-kit/u.js');
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const { colors } = require('../q-kit/colors.js');
const pen = require('../q-kit/pen.js');
const { middle } = require('../q-kit/words.js');
const { layout, D, LX, P } = require('./layout.js');
const { createModel } = require('./model.js');
const { createStrips, palette, rgba } = require('./strips.js');
const { paintTool, spark } = require('./tool.js');

const { clamp: cl, smooth: sm, mix, mixHex, fb } = u;
const FAINT = 0.4; // 没有大词时痕迹垫在字底下，淡一点，字照样读得清
const BELOW = 40; // 掉下去的工具可以露到 bottom 下面一点

// 画布盖住组件里的哪一块（px）。组件和截图都用它定大小
const box = (area) => ({ x: 0, y: area.top, w: area.w, h: Math.max(1, Math.min(area.h || area.bottom, area.bottom + BELOW) - area.top) });

/**
 * o = { canvas, clock, look, pal, dice, reduced, area, data, solved, busyMs, on(name, detail), words() → 页面上写字的那一层 }
 * data 是 contract.question() 的结果，word 只有答对以后才有，peek 只有答错过才有。busyMs：真机给 Date.now，算不过来就少算几帧。
 */
function createOrder(o) {
  const { area, data, reduced } = o;
  const on = o.on || (() => {});
  u.noise();
  const C = colors(o.look, o.pal, o.dice);
  const m = C.mat;
  const K = palette(C);
  const zone = box(area);
  const st = stage(o.canvas, { w: zone.w, h: zone.h, dpr: area.dpr });
  const c = st.ctx;
  const clock = Clock(o.clock ? { clock: o.clock } : { canvas: o.canvas });
  const make = (w, h) => {
    const t = st.make2d(w, h);
    t.free = () => { t.canvas.width = 1; t.canvas.height = 1; };
    return t;
  };
  const ruler = make(8, 8).ctx;
  const G = layout(data.items.map((x) => x.label), area, m, C.face, (font, s) => pen.width(ruler, s, font), data.hasWord === false);
  Object.assign(G, { C, K, make, reduced: !!reduced, T: st.still });
  const { W, h, H, n, top, cx } = G;
  const S = createStrips(G);
  const art = paintTool(G);
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // 每次截图一样
  let pt = [];
  let rg = [];
  let jobs = [];
  let full = null;
  let maskT = null;
  let cover = null;
  let word = '';
  let dby = null;
  let frame = 0;
  let slow = 0; // 算一行要几毫秒
  let shown = ''; // 条上切着的大字，对错都算；word 只有答对才有
  let peeked = false;
  let lone = null; // 开场那一条，自己那一截已经在了
  let dead = false;
  let bare = false; // 字已经交给页面，画布这一格不写
  const parts = []; // 和 model 的 s 一一对应，存像素
  const ring = (x, y, a) => { if (!reduced) rg.push({ x, y, t: clock.now(), a }); };
  const dust = (x, y, k, w, hh) => {
    for (let i = 0; i < k && !reduced; i += 1) pt.push({ x: x + (rnd() - 0.5) * w, y: y + (rnd() - 0.5) * (hh || 4), vx: (rnd() - 0.5) * 26, vy: rnd() * 30, l: 0, m: 0.5 + rnd() * 0.5, r: 0.6 + rnd() * 1.5, k: 1 });
  };
  const sparks = (x, y, k) => {
    for (let i = 0; i < k && !reduced; i += 1) {
      const a = rnd() * 6.3;
      const v = 40 + rnd() * 170;
      pt.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, l: 0, m: 0.2 + rnd() * 0.35, r: 1.1, k: 2 });
    }
  };

  const model = createModel({
    ids: data.items.map((x) => x.id),
    lay: G,
    reduced,
    order: o.order,
    solved: o.solved,
    on,
    fx: {
      ready: () => !jobs.length, // 错位的字做好了，工具就越过第一道缝；字在它走过的地方接着浮，等浮完才走会比网页晚 0.2 秒到底
      dust,
      ring,
      wipe() {
        parts.forEach((p) => p && S.clean(p));
        dby = null;
      },
      seam(k, y) {
        if (m === 'survival') dust(LX + W / 2, y, 34, W);
        else if (m === 'cyber') {
          sparks(g.tool.x, y, 22);
          sparks(LX + cx - G.cw * 0.3, y, 10);
        } else if (m === 'stardust') {
          ring(g.tool.x, y, 1.2);
          ring(LX + W * 0.4, y, 0.8);
        }
      },
      sweep(a, b, x, T, dt) {
        const each = (f) => g.s.forEach((s) => parts[s.i] && f(parts[s.i], s.y + s.oy));
        if (m === 'survival') {
          const hit = (y) => {
            const oq = (rnd() * 400) | 0;
            const px = x + (rnd() - 0.5) * 9 - LX;
            each((p, y0) => S.dab(p, px, y - y0 + P, oq, T));
          };
          if (dby == null) dby = a - 4;
          while (dby + 19 < b) {
            dby += 19;
            hit(dby);
            g.hit = 1;
            if (g.sent) on('feel', 'touch');
          }
          if (b > g.end) hit(g.end - 12);
        }
        each((p, y0) => S.sweep(p, a - y0, b - y0, x - LX, T));
        if (m === 'stardust' && rnd() < dt * 9) ring(x + (rnd() - 0.5) * G.cw, b, 0.45);
        if (m === 'cyber' && rnd() < dt * 26) sparks(x, b, 2);
      },
      win() {
        if (!full) jobs = jobs.concat(S.wholeJobs((canvas) => { full = canvas; }));
      },
    },
  });
  const { g } = model;

  // 大字判过以后才给进来；进来了才开始做字形。place：这一条露整张字的第几段
  function put(w, place) {
    const en = /^[\x20-\x7e’]+$/.test(w || '');
    const s = String(w || '').replace(/\s+/g, en ? ' ' : '').trim();
    const t = en ? s.slice(0, 12) : Array.from(s).slice(0, 6).join('');
    if (!t || t === shown || dead) return t;
    shown = t;
    jobs = jobs.concat(S.wordJobs(t, g.s.map((v) => [() => parts[v.i], place(v) * h]), () => {
      S.bloom(clock.now());
      parts.forEach((p) => { if (p && p.last >= 0) p.hot = true; }); // 等久了痕迹已经定住，叫醒它
    }));
    clock.kick(tick);
    return t;
  }
  function setWord(w) {
    if (!word && !G.bare) word = put(w, (s) => s.slot);
  }
  // 答错过：每条露出自己该有的那一段，之后跟着条走
  function setPeek(p) {
    if (!p || !p.text || word || o.solved || G.bare) return;
    peeked = true;
    put(p.text, (s) => p.at[s.id]);
  }
  const flush = () => { while (jobs.length) jobs.shift()(); };

  // ---- 每一帧 ----
  function tick(dt, T) {
    if (dead) return false;
    if (jobs.length) {
      jobs.shift()();
    }
    if (parts.filter(Boolean).length < n && !o.solved) return true; // 还在备料，进场等一等
    let busy = model.tick(dt, T) || jobs.length > 0;
    if (lone && g.moved && !shown) { S.solo(lone); lone = null; } // 挪过条就不再露，等判完
    S.step(T);
    pt = pt.filter((p) => {
      p.l += dt;
      p.vy += (p.k === 1 ? 420 : 260) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.l < p.m;
    });
    rg = rg.filter((r) => T - r.t < 1.5);
    if (pt.length || rg.length) busy = true;
    frame += 1;
    const t0 = o.busyMs ? o.busyMs() : 0;
    const most = slow > 0 ? Math.max(12, Math.floor(14 / slow)) : 0; // 一帧里显字最多花 14 毫秒
    let did = 0;
    if (!g.go && g.ph !== 'done') {
      g.s.map((_, k) => g.s[(k + frame) % n]).forEach((s) => {
        const p = parts[s.i];
        if (p.bt !== s.bt || p.bb !== s.bb || p.dead !== s.dead) {
          Object.assign(p, { bt: s.bt, bb: s.bb, dead: s.dead });
          p.ok.fill(0);
          p.hot = true;
        }
        if (!p.hot) return;
        busy = true;
        if ((reduced || p.cur || (s.slot + frame) % 2 === 0) && (!most || did < most)) did += S.dev(p, T, most && most - did);
      });
    }
    if (o.busyMs && did > 11) slow = mix(slow || (o.busyMs() - t0) / did, (o.busyMs() - t0) / did, 0.2);
    if (!g.go && g.ph !== 'done') { const w = o.words && o.words(); if (busy) st.move(T); else st.rest(); bare = !busy && !!w && w.has(); if (w) { if (busy) w.lift(); else w.put(words(), () => clock.kick(tick)); } }   // 灯牌自己偶尔打火，不算在动
    if (m === 'cyber' && g.ph === 'play' && !reduced) busy = true;
    if (g.go || g.ph === 'done') {
      bare = false;
      if (fuse(T) && g.ph !== 'done') model.done();
      return g.ph !== 'done' || busy;
    }
    draw(T);
    return busy;
  }

  // ---- 画 ----
  /** 停稳以后交给页面的字：位置照 strips.js 的 write()，再加上这一条现在歪了多少。工具会压到字的，都留在画布里 */
  function words() {
    if (g.ph !== 'play' || G.bare || pt.length || rg.length || g.s.some((s) => s.lift > 0.05 || s.a < 1)) return null;
    const [, w, f] = /^(\d+) \S+ (.+)$/.exec(G.font);
    const out = [];
    g.s.forEach((s) => {
      const L = G.L[s.i];
      const x0 = LX + s.x + s.ox;
      const y0 = s.y + s.oy - s.lift * (m === 'survival' ? 2 : 5);
      const a = (h - L.length * G.lh) / 2 + S.ey(60) * 0.6;
      L.forEach((t, k) => out.push({ t, x: x0 + G.tx, y: y0 + a + (k + 0.5) * G.lh + G.fs * 0.36, z: G.fs, f, w, c: K.text, r: s.r + s.tilt, at: [x0 + W / 2, y0 + h / 2] }));
    });
    return middle(f) === null ? null : out;
  }
  function strip(s, T) {
    const p = parts[s.i];
    const lf = s.lift;
    const jy = m === 'survival' ? Math.sin(T * 90 + s.i) * g.jolt * 1.1 : 0;
    const bob = m === 'stardust' && !reduced && !g.go ? Math.sin(T * 1.5 + s.slot * 1.1) * lf * 1.6 : 0;
    const w = W + 2 * P;
    const hh = h + 2 * P;
    c.save();
    c.globalAlpha = s.a;
    c.translate(LX + W / 2 + s.x + s.ox, s.y + s.oy + jy + bob - lf * (m === 'survival' ? 2 : 5) + h / 2);
    c.rotate(s.r + s.tilt);
    c.translate(-W / 2, -h / 2);
    if (m !== 'cyber') {
      c.globalAlpha = Math.min(1, s.a * ((m === 'paper' ? 0.13 : m === 'survival' ? 0.34 : 0.36) + lf * 0.2));
      c.drawImage(p.sh, -30 + lf * 3, -28 + lf * 8, W + 60, h + 60);
      c.globalAlpha = s.a;
    }
    c.drawImage(p.base, -P, -P, w, hh);
    if (p.last >= 0) {
      const a = s.a * (g.clr ? cl(g.clr) : 1) * (G.bare ? FAINT : 1);
      c.globalAlpha = a;
      c.drawImage(p.rev, G.rx, -P, G.rw, hh);
      if (p.halo && !s.dead) {
        const flick = T - p.last < 0.3 && !reduced ? 0.6 + 0.4 * Math.sin(T * 50) : 1;
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = a * cl((g.front - s.y) / h) * flick * 0.75 * S.kw;
        S.drawHalo(c, p);
        c.globalCompositeOperation = 'source-over';
      }
      c.globalAlpha = s.a;
    }
    if (!bare) c.drawImage(p.txt, -P, -P, w, hh);
    if (m === 'cyber' && lf > 0.01) {
      S.shape(c, h);
      c.lineWidth = 1.4;
      c.strokeStyle = rgba(C.ink, 0.7 * lf);
      c.stroke();
    }
    c.restore();
  }
  function wash() {
    c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    c.clearRect(0, 0, zone.w, zone.h);
    c.translate(-zone.x, -zone.y);
  }
  function draw(T) {
    wash();
    const list = g.s.slice().sort((a, b) => a.slot - b.slot);
    list.forEach((s) => s.lift < 0.05 && strip(s, T));
    list.forEach((s) => s.lift >= 0.05 && strip(s, T));
    if (m === 'cyber' && !reduced && !g.clr) {
      Object.keys(g.fault).forEach((k) => {
        if (T - g.fault[k] < 0.5 || rnd() < 0.06) arc(top + k * h + model.at(Number(k)).oy + 1.5);
      });
    }
    rings(T);
    c.save();
    pt.forEach((p) => {
      c.globalAlpha = (1 - p.l / p.m) * (p.k === 1 ? 0.8 : 1);
      if (p.k === 2) {
        c.strokeStyle = mixHex(K.tube, '#ffffff', 0.5); /* ds-ok */
        c.lineWidth = p.r;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
        c.stroke();
      } else {
        c.fillStyle = C.k;
        c.fillRect(p.x, p.y, p.r, p.r);
      }
    });
    c.restore();
    tools(T);
  }
  function arc(y) {
    const x0 = LX + cx - G.cw * 0.42;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k += 1) {
      c.beginPath();
      c.moveTo(x0, y);
      for (let i = 1; i <= 14; i += 1) c.lineTo(x0 + (G.cw * 0.84 * i) / 14, y + (rnd() - 0.5) * 13);
      c.lineWidth = k ? 1 : 4;
      c.strokeStyle = k ? '#fff' : rgba(K.tube, 0.55); /* ds-ok */
      c.stroke();
    }
    c.restore();
  }
  function rings(T) {
    if (!rg.length) return;
    c.save();
    c.beginPath();
    c.rect(LX, top - 2, W, H + 16);
    c.clip();
    c.lineWidth = 1.5;
    rg.forEach((r) => {
      const t = (T - r.t) / 1.5;
      for (let k = 0; k < 3; k += 1) {
        const R = 14 + t * 190 - k * 15;
        if (R < 3) continue;
        const a = r.a * (1 - t) * (1 - k * 0.28);
        [[0, `rgba(255,255,255,${0.4 * a})`], [2, `rgba(0,0,0,${0.28 * a})`]].forEach((q) => {
          c.beginPath();
          c.ellipse(r.x, r.y + q[0], R, R * 0.62, 0, 0, 7);
          c.strokeStyle = q[1];
          c.stroke();
        });
      }
    });
    c.restore();
  }
  function tools(T) {
    const t = g.tool;
    const a = g.ph === 'in' ? cl((T - g.t - 0.35) / 0.3) : g.go ? 0 : g.ph === 'win' ? cl(1 - (T - g.wt) / 0.3) : 1;
    if (!a) return;
    const using = (g.hold && g.hold.t) || g.auto || g.waiting;
    let { y } = t;
    let r = m === 'paper' ? Math.max(-0.12, Math.min(0.12, (t.tx - t.x) * 0.01)) : 0;
    if (m === 'survival') y -= 7 * (1 - Math.min(1, g.hit)) * (using ? 1 : 0.4);
    if (g.waiting && !reduced && T - g.t > 0) { // 等结果：在原地小幅来回，手上的动作没停
      y += Math.sin(T * 5) * 1.6;
      r += Math.sin(T * 3.4) * 0.035;
    }
    c.save();
    c.globalAlpha = a * model.faint();
    c.translate(t.x, y);
    c.rotate(r);
    c.scale(G.ts, G.ts);
    c.drawImage(art.canvas, -art.x, -art.y, art.w, art.h);
    if (m === 'cyber') {
      const lit = using || g.ph === 'show' || g.demo;
      spark(c, K.tube, lit, reduced ? 1 : lit ? 0.85 + 0.15 * Math.sin(T * 61) : 0.72 + 0.28 * Math.sin(T * 2.4));
    }
    c.restore();
  }

  // ---- 长合 ----
  function gold(p) {
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (let k = 1; k < n; k += 1) {
      const L = cl(p * 1.35 - ((k - 1) * 0.35) / n) * W;
      if (L <= 1) continue;
      for (let z = 0; z < 2; z += 1) {
        c.beginPath();
        for (let x = W; x >= W - L; x -= 1.5) {
          const y = k * h + S.ey(x);
          if (x === W) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.lineWidth = z ? 0.9 : 3.1;
        c.strokeStyle = z ? 'rgba(255,246,214,.75)' : C.gold;
        c.stroke();
      }
    }
    c.restore();
  }
  // 低分辨率算长合的范围，放大盖上去
  function mask(p) {
    const w = Math.ceil((W + 2 * P) / 2);
    const hh = Math.ceil((H + 2 * P) / 2);
    if (!maskT) maskT = make(w, hh);
    const im = maskT.ctx.createImageData(w, hh);
    let i = 3;
    for (let y = 0; y < hh; y += 1) {
      for (let x = 0; x < w; x += 1, i += 4) {
        const px = x * 2 - P;
        const py = y * 2 - P;
        const f = fb(px * 0.7, py * 0.7);
        let r;
        if (m === 'paper') {
          r = Math.abs((((py - S.ey(cl(px / W) * W) + h / 2) % h) + h) % h - h / 2) / (h / 2);
          r = r * 0.75 + f * 0.4 + (1 - px / W) * 0.25;
        } else r = (Math.hypot(px - cx, (py - H / 2) * 0.8) / W) * 0.8 + (f - 0.5) * 0.28;
        im.data[i] = sm(0, 0.16, p * 1.55 - r) * 255;
      }
    }
    maskT.ctx.putImageData(im, 0, 0);
    return maskT.canvas;
  }
  function fuse(T) {
    const w = W + 2 * P;
    const hh = H + 2 * P;
    const end = reduced || g.ph === 'done';
    const t = T - g.go;
    const p = end ? 1 : cl(t / { paper: 1.7, survival: 1.45, cyber: 1.2, stardust: 1.9 }[m]);
    if (p < 1) st.move(T); else st.rest();
    if (p < 1) draw(T);
    else wash();
    c.save();
    c.translate(LX - P, top - P);
    if (m === 'cyber') {
      const lit = p >= 1 || t < 0.08 || (t > 0.2 && t < 0.27) || t > 0.42;
      c.globalAlpha = lit ? 1 : 0.25;
      if (lit && p < 1) {
        c.shadowColor = rgba(K.rim, 0.75 * (1 - sm(0.7, 1, p)));
        c.shadowBlur = 46 * st.dpr;
      }
      c.drawImage(full, 0, 0, w, hh);
    } else if (m === 'survival' || p >= 1) {
      c.globalAlpha = cl(p * 3);
      c.drawImage(full, 0, 0, w, hh);
      c.globalAlpha = 1;
      c.translate(P, P);
      if (m === 'survival') gold(p);
    } else {
      if (!cover) cover = make(w * D, hh * D);
      const q = cover.ctx;
      q.globalCompositeOperation = 'copy';
      q.drawImage(mask(p), 0, 0, w * D, hh * D);
      q.globalCompositeOperation = 'source-in';
      q.drawImage(full, 0, 0, w * D, hh * D);
      c.drawImage(cover.canvas, 0, 0, w, hh);
    }
    c.restore();
    if (p < 1) rings(T);
    return p >= 1;
  }

  // ---- 开场 ----
  if (o.solved) {
    setWord(data.word);
    // 没有一条一条的，直接是合上的一张：按摆好的顺序写字
    const L = G.L.slice();
    g.s.forEach((s) => { G.L[s.slot] = L[s.i]; });
    jobs = jobs.concat(S.wholeJobs((canvas) => { full = canvas; }));
    flush();
  } else {
    g.s.slice().sort((a, b) => a.slot - b.slot).forEach((s) => {
      jobs.push(() => { parts[s.i] = S.mk(s.i, h, [G.L[s.i]]); });
    });
    setPeek(data.peek);
    if (!G.bare && !peeked && g.s[0].slot === 0) jobs.push(() => { S.firstJob(lone = parts[0]); });
  }
  clock.kick(tick);

  return {
    model, layout: G, zone, labels: data.items.map((x) => x.label),
    get word() { return word; },
    stage: st,
    // 成品图在组件里的位置；cut 是同一块，从画布左上角算，给 q-kit/shot.js
    at: { x: LX - 4, y: top - P, w: W + 8, h: H + 2 * P },
    cut: { x: LX - 4 - zone.x, y: top - P - zone.y, w: W + 8, h: H + 2 * P },
    setWord,
    setPeek,
    // 回执里答对了，这时的顺序就是对的：整张按它写字
    receipt(r) {
      if (r.ok && g.sent) {
        const L = G.L.slice();
        g.s.forEach((s) => { G.L[s.slot] = L[s.i]; });
      }
      model.receipt(r);
      clock.kick(tick);
    },
    kick: () => clock.kick(tick),
    skip() {
      flush();
      if (shown) S.bloom(Math.max(0, clock.now() - 9));
      if (model.skip(peeked)) {
        flush();
        g.go = clock.now() - 9;
        g.winAt = 0;
      }
      clock.kick(tick);
    },
    free() {
      dead = true;
      clock.stop();
      st.free();
      pt = [];
      rg = [];
      jobs = [];
      parts.length = 0;
      full = null;
    },
  };
}

module.exports = { createOrder, box };
