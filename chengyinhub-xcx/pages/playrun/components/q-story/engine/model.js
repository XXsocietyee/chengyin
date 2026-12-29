'use strict';
// 剧情选择：接着写。每句话已经起了头，手指顺着往右写，印刷体一路变成自己的字，写到最后一个字就定了。照搬原型 kinds/story/kind.js。
// 一段文字 = 一个 run：沿着行走的长度叫 a，写到哪叫 s；dw 停了多久，tw 什么时候写的，gone 退掉多少，lo 松手以后退回到哪。
// 不碰画布和 wx。Model({ W, top, bottom, look, measure(字,字号,粗细), reduced, data, now(), on(名字, 值), kept })，kept 是上次没写完就返回时 save() 给的那份
const { clamp, mix, smooth } = require('../../q-kit/u.js');
const { breath, demos } = require('../../q-kit/still.js');
const { cells, flow, even, punct, TAIL } = require('./type.js');
const { cuts, SMALL } = require('../../q-kit/break.js');
const { lead } = require('../../q-kit/lead.js');

const BIN = 4;
const HOLD = 0.42;      // 等结果时，写完以后的动作停在这一刻
// 开了掷骰的长选项（多于一行，或多于 LONG 个字）：描过的停手不退。过了 DONE 成再松手，隔 REST 秒自己描完；不到的停着等，接着描能续上；改描别的一条，才跟着那一条一点点退
const LONG = 8, DONE = 0.8, REST = 0.35;
// 开了掷骰的短选项（都不超过 LONG 个字）：一行放得下就尽量大，从 BIG 里挑一屏放得下的最大一档，先缩选项再缩正文，右边至少留 EDGE；几句一起往中间挪，隔开 APART。按 390 宽写的，别的宽照比例
const BIG = [64, 56, 48, 40], EDGE = 44, APART = 58;
const MID = 0.58;       // 开了掷骰的：几条选项整组的中心在屏高的几成
const SHOW = [0.8, 2.6];     // 短选项的示范：能动以后多久开始、一条占多久，秒

const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);

/** 题面和正文的版心：左右各空多少。没开掷骰的照旧 */
const pad = (w, dice) => { const r = w < 350 ? 24 : 28; return { l: dice === false ? r : 44, r }; };
/** 要写的几句、写好的那句从哪起：开了掷骰的比题面再往里缩一截，起笔离开屏边（q-kit/lead.js） */
const penX = (w, dice) => Math.max(pad(w, dice).l, lead(w, dice));

function Model(o) {
  const LX = pad(o.W, o.dice).l;
  const OX = penX(o.W, o.dice);
  const TW = o.W - LX - pad(o.W, o.dice).r;
  const OW = o.W - OX - pad(o.W, o.dice).r;
  const TOP = o.top;
  const BOT = o.bottom;
  const mat = o.look;
  const dice = o.dice !== false;
  const bold = mat === 'paper' ? 400 : 600;   // 楷体只有一种粗细，网页也不加粗；写 600 会被系统描粗
  const sparks = mat === 'survival' || mat === 'cyber';
  const rate = () => (o.reduced || z.hurry ? 6 : 1);
  const steps = o.dice === true;   // 开了掷骰：碰过没写完，停手了还示范
  const shows = demos(steps);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const z = {
    v: 0, st: 'in', runs: [], m: null, prev: null, cur: null, z: null, data: null, S: 0, Y: 0, G: 0, dim: 0, C: [o.W / 2, (TOP + BOT) / 2], hy: [-9, -9], ex: 11, rp: new Float32Array(24), ri: 0, rx: -99, ry: -99, pt: [],
    mem: {}, path: [], t0: o.now(), act: 0, hint: '', touched: false, dn: false, up: 0, lost: null, half: null, left: false, lure: null, wait: 0, ready: null, fits: true,
  };

  /* ---------- 排 ---------- */
  function run(k, text, fs, lh, wt, fair, at) {
    const r = { k, fs, lh, wt, lines: [], L: 0, s: 0, gone: 0, text: String(text || ''), lo: 0 };
    const [x, tw] = k === 'o' || k === 'p' ? [at || OX, OW] : [LX, TW];
    r.text.split('\n').forEach((par) => {
      if (!par) return;
      const cs = cells(par, fs, (c) => o.measure(c, fs, wt));
      // 小屏上按词断，括号里尽量不断；390 照网页
      const rows = o.W < SMALL ? cuts(cs.map((c) => c.c), cs.map((c) => c.w), tw, { line: 4, even: fair ? 1 : 8 }).cuts : (fair ? even : flow)(cs, tw);
      rows.forEach((ab) => {
        let w = 0;
        const a = cs.slice(ab[0], ab[1]).map((c) => { const q = { c: c.c, x: w, w: c.w }; w += c.w; return q; });
        r.lines.push({ y: 0, x, w, a0: r.L, cs: a });
        r.L += w;
      });
    });
    r.h = r.lines.length * lh;
    const n = Math.ceil(r.L / BIN) + 2;
    r.dw = new Float32Array(n);
    r.tw = new Float32Array(n).fill(-99);
    return r;
  }
  const place = (r, y) => { r.y = y; r.lines.forEach((l, i) => { l.y = y + i * r.lh; }); return y + r.h; };
  const sizes = (k) => { const q = Math.min(1, k); return { o: Math.round(20.5 * k * 2) / 2, b: Math.max(13.5, Math.round(16 * q * 2) / 2), t: Math.round(20 * q * 2) / 2, gap: 24 * q, k }; };
  const S = o.W / 390;
  const brief = (d) => dice && !!d.options.length && d.options.every((x) => x.label && Array.from(x.label).length <= LONG);
  // 短选项多大、从哪起：几句同一列，最长的那句在屏正中，起笔不过 OX
  function short(d, u) {
    if (!brief(d)) return { fs: u.o, x: OX };
    const em = Math.max(...d.options.map((x) => cells(x.label, 100, (c) => o.measure(c, 100, 400)).reduce((a, c) => a + c.w, 0))) / 100;
    const fs = Math.floor(Math.min((u.big || BIG[BIG.length - 1]) * Math.max(1, S) * Math.min(1, u.k), (o.W - OX - EDGE * S - 1) / em) * 2) / 2;
    return { fs, x: Math.max(OX, Math.round((o.W - em * fs) / 2)) };
  }
  function make(d, u) {
    const { fs, x: at } = short(d, u);
    const own = (text) => run('o', text, fs, fs * 1.42, 400, true, at);
    return { t: d.q ? run('t', d.q, u.t, u.t * 1.5, bold, true) : null, b: d.body ? run('b', d.body, u.b, u.b * 1.68, 400) : null, o: d.options.map((x, i) => Object.assign(own(x.label), { i, id: x.id })) };
  }
  const need = (m, prev, g) => (prev ? prev.h + g : 0) + (m.t ? m.t.h + 6 : 0) + (m.b ? m.b.h : 0) + m.o.reduce((a, r) => a + r.h + g, 0);
  /** 字号只减不增：后面的段落不会忽大忽小。最小也放不下就回 null，换成能滚的普通文字 */
  function fit(d, prev) {
    for (let k = z.z ? z.z.k : 1.36; k > 0.73; k -= 0.04) {
      const few = brief(d);
      for (const big of few && k >= 1 ? BIG.filter((v) => !z.z || v <= (z.z.big || v)) : [0]) {
        const u = Object.assign(sizes(k), big ? { big } : null);
        if (need(make(d, u), prev, few && k >= 1 ? APART * S : Math.max(k > 0.8 ? 18 : 12, u.gap - 6)) <= BOT - TOP) return u;
      }
    }
    return null;
  }
  // 提示插在正文和选项之间；放不下就先收紧，再不行先盖住正文
  function lay(hint) {
    const { m } = z;
    const hr = hint ? run('h', hint, z.z.b, z.z.b * 1.55, 500) : null;
    const n = m.o.length + (z.prev ? 1 : 0);
    let y = TOP;
    let room = BOT - TOP - need(m, z.prev, 0) - (hr ? hr.h + 12 : 0);
    let swap = false;
    let bare = false;
    if (hr && room < n * 12) {
      swap = true;
      room += m.b ? m.b.h : 0;
      if (room < n * 12 && m.t) { bare = true; room += m.t.h; }
    }
    const g = Math.max(11, Math.min(40, room / Math.max(1, n + 0.8)));
    z.ex = Math.min(20, g / 2 + 1);
    z.runs = [];
    if (z.prev) { y = place(z.prev, y) + Math.min(26, g); z.runs.push(z.prev); }
    if (m.t && !bare) { y = place(m.t, y) + 6; z.runs.push(m.t); }
    if (m.b && !swap) { y = place(m.b, y); z.runs.push(m.b); }
    z.hy = [-9, -9];
    if (hr) { y = place(hr, y + (swap ? 0 : 12)); hr.s = hr.L; z.runs.push(hr); z.hy = [hr.y, hr.y + hr.h]; }
    const all = m.o.reduce((a, r) => a + r.h, 0);
    const rest = BOT - y - all - g * m.o.length;
    let from = y + Math.max(0, Math.min(120, rest * 0.5)) + g;
    let gap = g;
    if (dice && m.o.length) {
      const k = m.o.length - 1;
      if (z.big && k) gap = Math.max(g, Math.min(APART * S, (BOT - y - g - all) / k));
      const at = (o.H || BOT + 38) * MID - (all + gap * k) / 2;     // 只往下挪：长选项原来就低的不提上来
      from = Math.max(z.big ? y + g : from, Math.min(at, BOT - all - gap * k));
    }
    m.o.forEach((r) => { from = place(r, from) + gap; z.runs.push(r); });
    z.hint = hint || '';
    z.v += 1;
    keys();
  }
  // 每句一个透明按钮，给读屏用
  function keys() {
    o.on('keys', z.m.o.map((r) => ({ i: r.i, x: OX - 10, y: r.y - 4, w: OW + 20, h: Math.max(44, r.h + 8), t: r.text, on: r === z.lost })));
  }

  // 小屏。末世的纸片边上是毛的：多盖几个像素才盖得全第一个字；前面的引号、括号跟着一起盖
  function chip(r, c0) {
    const i = c0.findIndex((c) => TAIL.indexOf(c.c) < 0 && c.c !== '"' && c.c !== "'");
    const q = c0[Math.max(0, i)];
    const s = Math.min(q.x + q.w + r.fs * 0.2, r.L > r.fs * 2 ? r.L * 0.75 : r.L * 0.45);
    r.dw.fill(0.3, 0, Math.ceil(s / BIN) + 1);   // 涂满，不留石头的麻点
    return s;
  }

  function start(d, prev) {
    const u = fit(d, prev);
    if (!u) { z.fits = false; return false; }
    z.z = u;
    z.data = d;
    z.prev = prev || null;
    z.S = 0;
    z.m = make(d, u);
    z.big = brief(d);
    const old = z.mem[d.stepId];
    z.m.o.forEach((r) => {
      const c0 = r.lines[0].cs;
      const q = c0[c0.length > 2 && TAIL.indexOf(c0[0].c) >= 0 ? 1 : 0];
      r.s0 = Math.min(q.x + q.w + (sparks ? 0 : 2), r.L * 0.45);
      if (mat === 'survival' && o.W < SMALL) r.s0 = chip(r, c0);
      r.lo = r.s0;
      r.keep = 0;
      r.long = dice && (r.lines.length > 1 || Array.from(r.text).length > LONG);
      r.gone = 1;
      if (old && old[r.id]) r.dw.set(old[r.id].slice(0, r.dw.length));
    });
    z.half = resume(d.stepId);
    if (steps) shows.touch();   // 新的一段，重新数
    Object.assign(z, { cur: null, lost: null, sent: null, st: 'in', ti: o.now(), wait: 0, ready: null, dn: false, auto: null });
    lay('');
    o.on('say', [d.q, d.body].filter(Boolean).join('。'));
    wake();
    return true;
  }

  /* ---------- 写到一半返回 ---------- */
  // 最后一个字从哪儿起：停在这里，再动一下笔才算写完
  function tail(r) {
    const l = r.lines[r.lines.length - 1];
    const q = l.cs.filter((x) => !punct(x.c)).pop() || l.cs[l.cs.length - 1];
    return Math.max(r.s0, l.a0 + q.x);
  }
  /** 玩家按了返回：笔停在这一刻，后面收回去那一小段不再往下写，也不会交。回写到哪；已经交出去的、没动过笔的回 null */
  function save(snapshot) {
    if (!free()) return null;
    const far = (x) => (x === z.cur && !z.lure ? Math.max(x.s, x.lo) : Math.max(x.lo, x.keep));   // 示范时自己探出去的那一截不算
    const r = [z.cur, z.m.o.find((x) => x.keep), z.half, z.lost].find((x) => x && far(x) > x.s0 + 1);
    const at = r ? far(r) : 0;
    if (!snapshot) Object.assign(z, { left: true, dn: false, auto: null, lure: null });
    if (!r) return null;
    const s = Math.min(at, tail(r));
    return { stepId: z.data.stepId, id: r.id, at: s / r.L, dwell: Array.from(r.dw.slice(0, Math.ceil(s / BIN) + 1), (v) => Math.round(clamp(v) * 9)).join('') };
  }
  // 接着上次写：那一句停在写到的地方，墨的深浅也照旧。屏宽变了按比例算
  function resume(stepId) {
    const k = o.kept;
    const r = k && k.stepId === stepId && z.m.o.find((x) => x.id === k.id);
    if (!r || !(k.at > 0)) return null;
    r.lo = Math.max(r.s0, Math.min(r.L * k.at, tail(r)));
    const w = String(k.dwell || '');
    const n = Math.min(r.dw.length, Math.ceil(r.lo / BIN) + 1);
    for (let i = 0; i < n && w; i += 1) r.dw[i] = (Number(w[Math.min(w.length - 1, Math.floor((i / n) * w.length))]) || 0) / 9;
    return r;
  }

  /* ---------- 手 ---------- */
  const wake = () => { z.act = o.now(); o.on('wake'); };
  function near(y) {
    let b = null;
    let d = 20;
    z.m.o.forEach((r) => { const k = y < r.y ? r.y - y : y > r.y + r.h ? y - r.y - r.h : 0; if (k < d) { d = k; b = r; } });
    return b;
  }
  function aim(r, X, Y) {
    let li = Math.max(0, Math.min(r.lines.length - 1, Math.floor((Y - r.y) / r.lh)));
    let cur = r.lines.findIndex((l) => r.s <= l.a0 + l.w + 0.1);
    if (cur < 0) cur = r.lines.length - 1;
    if (li !== cur && Math.abs(Y - (r.lines[cur].y + r.lh / 2)) < r.lh * 0.85) li = cur;
    const l = r.lines[li];
    return l.a0 + Math.max(0, Math.min(l.w, X - l.x + 7));
  }
  const free = () => z.st === 'go' || z.st === 'in';
  function down(p) {
    if (z.dn || z.left || !free() || (z.data.modern && z.auto)) return false;
    if (z.st === 'in') z.ti -= 9;
    const r = near(p[1]);
    unlure(r);
    if (!r) { if (z.hint && z.st === 'go') lay(''); wake(); return false; }
    shows.touch();
    Object.assign(z, { touched: true, lure: null, cur: r, fx: p[0], fy: p[1], dn: true, mv: 0, sd: r.s, auto: null, at: o.now() });
    o.on('feel', 'touch');
    if (mat === 'stardust') ripple(p[0], p[1], 1);
    wake();
    return true;
  }
  function move(p) {
    if (!z.dn) return;
    z.mv += Math.hypot(p[0] - z.fx, p[1] - z.fy);
    if (mat === 'stardust' && Math.hypot(p[0] - z.rx, p[1] - z.ry) > 34) ripple(p[0], p[1], 0.55);
    z.fx = p[0];
    z.fy = p[1];
    wake();
  }
  function up(cancel) {
    if (!z.dn) return;
    z.dn = false;
    z.up = o.now();
    const c = z.cur;
    z.m.o.forEach((r) => { if (r !== c && r.keep) r.keep = r.s > r.lo + 1 ? r.s : 0; });
    if (c && c.long && z.mv >= 6 && c.s > c.lo + c.fs) c.keep = c.s;
    z.rest = !cancel && c && c.keep && c.s >= c.L * DONE ? c : null;   // 被系统打断的不替玩家写完，停着
    if (!cancel && c && z.data.modern && z.mv < 6) tap(c.i);
    else if (!cancel && z.lost && z.cur === z.lost && z.mv < 6 && z.up - z.at < 0.3 && z.st === 'go') tap(z.cur.i);   // 手指点一下只渗一点，照网页；没交上的那句点一下就再交
    wake();
  }
  /** 点按钮（读屏）：整句一口气写完，照网页；没交上的那句也是 */
  function tap(i) {
    const r = z.m && z.m.o[i];
    if (!r || !free() || z.dn || z.left || (z.data.modern && z.auto)) return;
    if (z.st === 'in') z.ti -= 9;
    unlure(r);
    shows.touch();
    Object.assign(z, { touched: true, lure: null, cur: r, auto: r });
    wake();
  }
  function ripple(X, Y, k) { z.rx = X; z.ry = Y; z.rp.set([X, Y, o.now() - z.t0, k], (z.ri++ % 6) * 4); }
  // 手一碰示范就停：描到一半的那条，手正要写它的马上退到起头，别的几帧里退掉
  function unlure(c) {
    if (!z.lure || !z.lure.all) return;
    z.lure = null;
    z.m.o.forEach((r) => { if (r === c) r.s = r.lo; else r.off = r.s > r.lo; });
  }
  /** 示范：短选项从头描到尾再退掉，一条一条轮；长的往前探一小截，自己退回去。最多两轮，碰过就不再出 */
  function demo() {
    if (z.st !== 'go' || z.left || z.dn || z.auto || z.lure || o.reduced || (z.touched && !steps) || !shows.can()) return false;
    shows.did();
    const on = steps ? z.m.o.findIndex((r) => r.keep || r === z.half) : -1;   // 有一条写到一半：从停下的地方往前探
    if (on >= 0) { z.lure = { t: o.now(), i: on, n: 1 }; wake(); return true; }
    z.lure = z.big ? { t: o.now(), i: 0, n: z.m.o.length, all: true } : { t: o.now(), i: z.nth = ((z.nth == null ? -1 : z.nth) + 1) % z.m.o.length, n: 1 };
    wake();
    return true;
  }

  /* ---------- 每一帧 ---------- */
  // 写到第几格就记下时间和停留
  function ink(r, s, dt, now) {
    const a = r.s;
    r.s = Math.min(r.L, s);
    const b0 = Math.floor(a / BIN);
    const b1 = Math.min(r.dw.length - 1, Math.floor(r.s / BIN));
    if (r.s > a) for (let b = b0; b <= b1; b += 1) { if (b > b0 || r.tw[b] < 0) r.tw[b] = now; r.dw[b] = Math.max(r.dw[b], 0.02); }
    for (let b = -8; b <= 8; b += 1) {
      const k = b1 + b;
      if (k < 0 || k >= r.dw.length) continue;
      r.dw[k] = Math.min(1, r.dw[k] + dt * 0.95 * Math.exp((-b * b) / 15));
      if (mat !== 'survival' && b1 - k <= 1) r.tw[k] = now;
    }
  }
  const wetTo = (r, s, now) => { for (let b = Math.floor(r.s / BIN); b <= s / BIN; b += 1) r.tw[b] = now; r.s = s; };
  function pos(r, s) {
    const l = r.lines.find((q) => s <= q.a0 + q.w) || r.lines[r.lines.length - 1];
    return [l.x + Math.min(s, l.a0 + l.w) - l.a0, l.y + r.lh / 2];
  }
  function puff(P, n) {
    const cy = mat === 'cyber';
    for (let i = 0; i < n; i += 1) {
      const a = rnd() * 6.28;
      const v = cy ? 40 + rnd() * 120 : 12 + rnd() * 50;
      z.pt.push({ x: P[0] + (rnd() - 0.5) * 8, y: P[1] + (rnd() - 0.5) * 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (cy ? 40 : 14), r: cy ? 1.2 + rnd() * 1.6 : 0.8 + rnd() * 1.7, a: cy ? 1 : 0.85, l: cy ? 0.35 + rnd() * 0.3 : 0.6 + rnd() * 0.5, S: z.S });
    }
  }

  // 正文从句尾长出来，再是几句话，各自起个头
  function enter(now) {
    const t = now - z.ti;
    const fast = o.reduced ? 9 : 1;   // 减弱动态：每一样各自快九倍，先后照旧
    const { m } = z;
    let a = 0;
    [m.t, m.b].forEach((r) => {
      if (!r) return;
      const v = r === m.t ? 620 : 1250;
      const tt = (t - a) * fast;
      if (tt > 0 && r.s < r.L) wetTo(r, Math.min(r.L, tt * v), now);
      a += (r.L / v) * 0.82;
    });
    let done = !m.b || m.b.s >= m.b.L;
    m.o.forEach((r, i) => {
      const k = clamp(((t - a * 0.8 - 0.1 - i * 0.13) * fast) / 0.5);
      r.gone = 1 - k;
      if (k > 0.3) { const s = Math.min(r.lo, ((k - 0.3) / 0.7) * r.lo); if (s > r.s) ink(r, s, 0.004, now); }
      if (k < 1) done = false;
    });
    if (!done) return;
    m.o.forEach((r) => { r.gone = 0; r.s = r.lo; });
    z.st = 'go';
    z.tg = now;
    if (!z.touched && !o.reduced) { z.lure = z.big ? { t: now + SHOW[0], i: 0, n: m.o.length, all: true } : { t: now + 1.4, i: 0, n: 1 }; shows.did(); }
  }
  function write(c, dt, now) {
    if (z.data.modern && z.dn) return;
    const to = z.dn ? aim(c, z.fx, z.fy) : c.L;
    let gap = to - c.s;
    // 写到行尾，下一行自己先起个头
    const turn = c.lines.find((l) => l.a0 && Math.abs(c.s - l.a0) < 1.5);
    if (z.dn && gap <= 0 && turn) gap = Math.min(24, 24 + turn.a0 - c.s);
    let st = gap <= 0 ? 0 : gap < 90 ? Math.min(gap, Math.max(gap * Math.min(1, dt * 22), 60 * dt)) : (z.dn ? 270 : 520) * dt;
    // 手走多远才写多远：按住不动只渗一点，按在句尾也不会自己写完
    if (z.dn) st = Math.max(0, Math.min(st, z.mv < 6 ? 90 * dt : st, z.sd + 8 + z.mv * 1.6 - c.s));
    const was = c.s;
    ink(c, was + st, dt, now);
    z.C = pos(c, c.s);
    const l = c.lines.find((q) => c.s <= q.a0 + q.w + 0.1);
    if (sparks && l && l.cs.some((q) => was < l.a0 + q.x + q.w / 2 && c.s >= l.a0 + q.x + q.w / 2)) { o.on('feel', 'drag'); if (!o.reduced) puff(z.C, mat === 'cyber' ? 3 : 5); }   // 写过一个字震一下
    if (z.lost && c !== z.lost && c.s - c.s0 > (c.L - c.s0) * 0.35) { z.lost.lo = z.lost.s0; z.lost = null; keys(); }   // 改主意写别的一句
    if (z.half && c !== z.half && c.s - c.s0 > (c.L - c.s0) * 0.35) { z.half.lo = z.half.s0; z.half = null; }
    if (c.s >= c.L - 5) commit(c, now);
    if (z.hint && z.st === 'go') lay('');   // 一动笔提示就让开
  }
  // 改描别的一条：那一条描出去多少，停着的这条就退回多少
  function back1(r, c) {
    const pr = smooth(0.06, 0.6, (c.s - c.s0) / (c.L - c.s0));
    r.s = Math.min(r.s, r.lo + (r.keep - r.lo) * (1 - pr));
    if (pr >= 1) r.keep = 0;
  }
  function play(dt, now) {
    if (z.left) return false;
    const { m } = z;
    const c = z.cur;
    const w = z.dn || z.auto;
    let live = !!w;
    if (z.rest && !w && z.rest === c && now - z.up > REST) { z.rest = null; z.auto = c; return true; }
    if (w) m.o.forEach((r) => { if (r !== c && r.keep) back1(r, c); });
    m.o.forEach((r) => { if (r.off) { r.s = Math.max(r.lo, r.s - dt * 1400); r.off = live = r !== c && r.s > r.lo; } });
    if (c && w) { write(c, dt, now); if (z.st !== 'go') return true; } else if (now - z.up > 0.75) {
      m.o.forEach((r) => { const lo = Math.max(r.lo, r.keep); if (r.s > lo) { r.s = Math.max(lo, r.s - dt * (260 + (r.s - lo) * 1.6)); live = true; } });
    } else live = true;
    // 写得越多，别的句子退得越多
    const pr = c && c !== z.lost ? clamp((c.s - c.s0) / (c.L - c.s0)) : 0;
    if (c && c.s <= c.lo + 0.5 && !w) z.cur = null;
    m.o.forEach((r) => {
      const g = r === c || (c && c.keep && !w && now - z.up > 0.75) ? 0 : smooth(0, 1, pr) * 0.62;   // 停着等的时候，别的几句看得清，好改主意
      r.gone += (g - r.gone) * Math.min(1, dt * 9);
      if (Math.abs(g - r.gone) > 0.004) live = true;
    });
    if (z.lure && !w) {
      const q = (now - z.lure.t) / SHOW[1];
      if (q >= z.lure.n) z.lure = null;
      else if (q >= 0) {
        const r = z.lost || m.o[(z.lure.i + Math.floor(q)) % m.o.length];
        const e = q % 1;
        m.o.forEach((x) => {
          let g = 0;
          const lo = Math.max(x.lo, x.keep);
          if (x === r && z.lure.all) g = (smooth(0.02, 0.5, e) - smooth(0.6, 0.8, e)) * (x.L - x.lo);   // 从头描到尾，停一下，退掉
          else if (x === r && e < 0.62) g = Math.sin(Math.PI * smooth(0, 0.62, e)) * Math.max(0, Math.min(46, x.L - lo - 8));
          const s = lo + g;
          if (s > x.s) wetTo(x, s, now); else x.s = s;
        });
      }
      live = true;
    }
    return live;
  }

  /* ---------- 写完 ---------- */
  function commit(c, now, quiet) {
    c.s = c.L + 40;
    c.gone = 0;
    z.sent = c;
    shows.done();
    z.pt.forEach((q) => { q.l = Math.min(q.l, 0.3); });   // 写完了，飞着的灰和火星赶紧落完
    z.m.o.forEach((r) => { r.keep = 0; if (r !== c) { r.s = r.s0; r.g0 = r.gone; } });
    Object.assign(z, { st: 'set', cur: c, tc: now, wait: 0, ready: null, C: pos(c, c.L), dn: false, auto: null, lost: null, half: null, lure: null, rest: null });
    if (quiet) return;
    o.on('feel', mat === 'survival' ? 'burn' : 'touch');   // 末世两连震（网页 [10,30,16]），声音照「放下」
    o.on('say', '在等结果');
    o.on('answer', { index: c.i });
  }
  /** 没交上：写好的留着，只有最后一个字退回印刷体；补上它就再交一次。也可以改写别的 */
  function back() {
    if (z.st !== 'set' || z.ready) return;
    const c = z.cur;
    c.lo = tail(c);
    c.s = Math.min(c.s, c.L);
    shows.touch();
    Object.assign(z, { st: 'go', lost: c, cur: null, up: o.now() - 1, G: 0, dim: 0 });
    keys();
    o.on('say', '没交上，点一下再交');
    wake();
  }
  function keep(after) {
    const c = z.cur;
    const mm = z.mem[z.data.stepId] = z.mem[z.data.stepId] || {};
    z.m.o.forEach((r) => { mm[r.id] = r.dw.slice(); });
    z.path.push({ text: c.text, fs: c.fs, x: c.lines[0].x, lines: c.lines.map((l) => l.cs.map((q) => q.c).join('')), dwell: Array.from(c.dw, (v) => Math.round(clamp(v) * 9)).join(''), after, dw: c.dw.slice() });
  }
  // 以为没交上，其实到了：把那句补完，照常往下走
  function late() { if (z.st === 'go' && z.sent) commit(z.sent, o.now(), true); return z.st === 'set' && !z.ready; }
  /** 服务器回来了：接着往下写。别处已经选过的，直接换到新的一段 */
  function next(d) { if (!late()) { if (!start(d, null)) o.on('plain'); return; } keep(lines(d.body)); z.ready = { d }; o.on('step', { n: z.path.length }); wake(); }
  /** 走到结局 */
  function end(text) { if (!late()) { if (z.st === 'go' || z.st === 'in') { z.st = 'over'; o.on('over', { said: z.path }); } return; } keep(lines(text)); z.ready = { end: true }; o.on('step', { n: z.path.length }); wake(); }

  // 其余几句退掉 → 纸往上走，写好的这句到页顶 → 下一段
  function settle(dt, now) {
    const c = z.cur;
    // 按钟走，不按帧累加，掉帧时快慢才和网页一样；没回来就停在 HOLD，等了多久记在 wait 里
    if (!z.ready) z.wait = Math.max(z.wait, now - z.tc - HOLD);
    const t = (now - z.tc - z.wait) * rate();
    // 等结果：刚写的这句停住，等久了整句慢慢明暗，没有东西跑
    for (let i = 3; i < 24; i += 4) z.rp[i] *= Math.exp(-dt * 10);   // 手带起来的水纹赶紧平
    z.dim = !z.ready && !o.reduced ? breath(now - z.tc) : z.dim * Math.max(0, 1 - dt * 5);
    z.G = Math.max(z.G, smooth(0.05, 1.1, t));
    z.m.o.forEach((r) => { if (r !== c) r.gone = mix(r.g0, 1, smooth(0, 0.8, t)); });
    const fade = smooth(0.55, 1.05, t);
    z.runs.forEach((r) => { if (r === z.prev) r.gone = fade; else if (r.k !== 'o') { r.gone = fade; r.s = r.L * (1 - fade); } });
    if (!z.ready) return;
    if (z.ready.end) { if (t >= 1.35) finish(c, now); return; }
    z.S = (c.y - TOP) * smooth(0, 1, (t - 0.95) / 0.75);
    if (t < 1.72) return;
    const p = Object.assign(run('p', c.text, c.fs, c.lh, 400, true, c.lines[0].x), { s: c.L + 40 });
    p.dw.set(c.dw);
    z.Y += c.y - TOP;
    z.S = 0;
    z.G = 0;
    if (!start(z.ready.d, p)) o.on('plain');
  }
  // 结局：写过的每一句按顺序排回来，成为落进故事的那张
  function finish(c, now) {
    const L = z.path.slice(-6);
    z.one = L.length === 1;
    if (z.one) { z.runs = z.m.o.slice(); z.v += 1; } else {
      let y = TOP;
      const all = L.reduce((a, q) => a + q.lines.length * (dice ? q.fs : z.z.o) * 1.42 + 16, -16);
      const u = all > BOT - TOP ? sizes(z.z.k * Math.max(0.5, (BOT - TOP) / all)) : z.z;
      const rs = L.map((q) => { const same = dice && u === z.z, fs = same ? q.fs : u.o, r = Object.assign(run('p', q.text, fs, fs * 1.42, 400, true, same ? q.x : 0), { gone: 0 });   // 写的时候多大、在哪一列，排回来还在那
        r.s = r.L + 40; const n = r.dw.length; for (let i = 0; i < n; i += 1) r.dw[i] = q.dw[Math.min(q.dw.length - 1, Math.floor((i / n) * q.dw.length))]; return r; });
      rs.forEach((r, i) => { y = place(r, y + (i ? 16 : 0)); });
      const last = rs[rs.length - 1];
      last.tw.set(c.tw.slice(0, last.tw.length));
      z.runs = rs;
      z.S = last.y - c.y;
      z.S0 = z.S;
      z.Y -= z.S;
      z.C = [last.lines[0].x + 200, last.y + last.h / 2];
      z.v += 1;
    }
    z.st = 'fin';
    z.tf = now;
  }
  function land(dt, now) {
    const t = (now - z.tf) * rate();
    z.runs.forEach((r) => { for (let b = 0; b < r.tw.length; b += 1) r.tw[b] -= dt * (o.reduced ? 120 : 5); });   // 先干透，不然留下的是半显的字
    if (!z.one) z.S = z.S0 * (1 - smooth(0, 0.8, t));
    z.G = 1;
    if (t < (z.one ? 0.35 : 1.15)) return;
    z.S = 0;
    z.pt = [];
    z.st = 'over';
    const a = z.runs[0];
    const b = z.runs[z.runs.length - 1];
    o.on('over', { at: { x: OX - 12, y: a.y - 16, w: OW + 24, h: b.y + b.h - a.y + 32 }, mine: z.one ? { y: z.cur.y - a.y, h: z.cur.h } : null, said: z.path.map((q) => ({ text: q.text, fs: q.fs, lines: q.lines, dwell: q.dwell, after: q.after, ...(dice ? { x: q.x } : null) })) });
  }

  /** 走一帧，返回还要不要下一帧 */
  function step(dt, now) {
    let live = true;
    if (z.st === 'in') enter(now);
    else if (z.st === 'go') live = play(dt, now);
    else if (z.st === 'set') settle(dt, now);
    else if (z.st === 'fin') land(dt, now);
    else live = false;
    for (let i = z.pt.length - 1; i >= 0; i -= 1) {
      const q = z.pt[i];
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += (mat === 'cyber' ? 260 : 150) * dt;
      q.vx *= 0.97;
      q.a -= dt / q.l;
      if (q.a <= 0) z.pt.splice(i, 1); else live = true;
    }
    const idle = now - z.act;
    return live || (z.st !== 'over' && (idle < 3 || ((mat === 'stardust' || mat === 'cyber') && !o.reduced && idle < 12)));
  }

  start(o.data, null);
  return {
    z, step, down, move, up, tap, demo, back, next, end, save,
    hint(t) { if ((z.st === 'go' || z.st === 'in') && t && t !== z.hint) { lay(t); wake(); } },
    skip() { if (z.st === 'set' || z.st === 'fin') { z.hurry = true; wake(); } },
  };
}

module.exports = { Model, pad, penX, lines };
