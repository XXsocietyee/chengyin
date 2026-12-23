'use strict';
// 键盘来字：没有候选字的题。字从系统键盘来，匾、材质、摸一摸都还是选字那一套，这里只补三样：
//   typing(model, data) 打的字怎么落进空里 · board(…) 键盘弹起来也露得出的匾 · Text(…) 不知道几个字的那一处空
const { fb } = require('../q-kit/u.js');
const { wrap } = require('../q-order/layout.js');
const pen = require('../q-kit/pen.js');

// 打完还没摸过：半显，看得清自己打了什么。纸和石头颗粒粗，要多显一点才认得出
const DAMP = { paper: 0.68, survival: 0.6, stardust: 0.42, cyber: 0 };
// 摸了多少才算数：半显的那点不算在内，剩下的摸过一半多
const RUBBED = (mat) => { const a = Math.min(1, DAMP[mat] * 1.25); return a + (1 - a) * 0.55; };

/** 旧组件 playkit-hangman 的 distribute：去掉空白，按能填的格子顺序一格一个 */
const letters = (text) => Array.from(String(text || '')).filter((c) => c.trim());

/** 给 Model 加上 type()。typed 'slots' 格子数定了；'text' 不知道几个字，整句放进唯一那处空 */
function typing(me, d) {
  const free = d.typed === 'text';
  me.typed = d.typed;
  me.text = '';
  /** 打到现在的整句。返回变了的缺口 */
  me.type = (text) => {
    const was = me.vs.map((v) => me.char(v)), L = free ? [] : letters(text);
    me.text = String(text || '');
    me.over = !free && L.length > me.vs.length;
    me.vs.forEach((v, k) => { const t = free ? (me.text.trim() ? me.text : '') : L[k]; v.tile = t ? { t, v } : null; });
    me.last = me.blank() || me.vs[me.vs.length - 1];
    return me.vs.filter((v, k) => me.char(v) !== was[k]);
  };
  // 打多了的：格子就这么多，落不进去的收走
  me.trim = () => { if (!me.over) return false; me.type(letters(me.text).slice(0, me.vs.length).join('')); return true; };
  /** 键盘题每一格都交，服务器揭开的也在里面：和旧组件 hangmanPayload 一样 */
  me.picks = () => { const p = {}; me.vs.forEach((v) => { if (me.char(v)) p[v.i] = me.char(v); }); return p; };
  me.answer = () => (free ? { text: me.text } : { picks: me.picks() });
  me.take = () => false;
  // 服务器已揭开的，从头连着的那几格先在输入框里（旧组件 initialText）
  let head = '';
  if (!free) for (const v of me.vs) { if (!v.srv) break; head += v.srv; }
  me.type(d.text != null && d.text !== '' ? d.text : head);
}

/** 匾：和有字块时一样大、一样高；字多了也不超过键盘弹起来还剩的那块 */
function board(make, area, y1) {
  const cap = Math.max(96, (area.h || area.bottom) * 0.58 - area.top), B = make(y1), D = B.RW / B.W;
  if (B.ph / D <= cap) return B;
  const S = make(area.top + Math.min(B.H, cap + 60));
  S.y += Math.round((B.H - S.H) / 2);
  return S;
}

const RATE = 0.384;
/** 不知道几个字的那一处空：匾不动，字越打越长，自己变小、换行，空跟着字走 */
function Text(o) {
  const { B, D, st, font, pipe } = o;
  const iw = B.pw - 36 * D, ih = B.ph - 20 * D, cx = B.px + B.pw / 2, cy = B.py + B.ph / 2, w1 = {};
  const ruler = st.make2d(8, 8);
  const wide = (s) => { let n = 0; Array.from(s).forEach((c) => { if (w1[c] == null) w1[c] = ruler ? pen.width(ruler.ctx, c, `100px ${font}`) / 100 : 1; n += w1[c]; }); return n; };
  let L = null;
  const me = {
    /** 排一次。open：键盘还开着，字后面留一小截空，接着写。改的是 v 的位置和 B 的格子大小 */
    lay(v, raw, open) {
      const t = String(raw || '').trim().replace(/\s+/g, ' '), top = Math.min(ih * 0.86, 116 * D);
      let z = top, rows = [''], lh = z;
      if (t) {
        for (; ; z *= 0.95) {
          const k = z;
          rows = wrap((s) => wide(s) * k, t, iw);
          lh = z * (rows.length > 1 ? 1.16 : 1.04);
          const tail = open ? z * 0.42 : 0;
          if (z < 7 * D || (rows.length * lh <= ih && (rows.length < 2 || z < 60 * D) && rows.every((s, i) => wide(s) * k + (i === rows.length - 1 ? tail : 0) <= iw))) break;
        }
      }
      const p = Math.min(z * 0.17, 13 * D) + 2 * D, y0 = cy - rows.length * lh / 2;
      L = { z, lh, p, t, r: [], amp: Math.max(8, Math.min(44, z * 0.26)) };
      rows.forEach((s, i) => {
        const w = t ? wide(s) * z : z * 0.86, tail = t && open && i === rows.length - 1 ? z * 0.42 : 0, x = cx - (w + tail) / 2;
        L.r.push({ s, x, y: y0 + i * lh, w, tail, x0: x - p, x1: x + w + tail + p, y0: y0 + i * lh - p * 0.35, y1: y0 + (i + 1) * lh + p * 0.35 });
      });
      const e = L.amp / 2 + 6, lo = (k, a) => Math.max(a, Math.floor(Math.min(...L.r.map((r) => r[k])) - e)), hi = (k, b) => Math.min(b, Math.ceil(Math.max(...L.r.map((r) => r[k])) + e));
      v.x = lo('x0', B.px + 4 * D); v.y = lo('y0', B.py + 4 * D);
      B.cw = hi('x1', B.px + B.pw - 4 * D) - v.x; B.ch = hi('y1', B.py + B.ph - 4 * D) - v.y;
      v.o = [0, 0];
    },
    /** 离空的边多远，和选字的 dist 同一把尺：1 在边上，小于 1 在里面 */
    dist(x, y) {
      let d = 1e9;
      L.r.forEach((r) => {
        const rd = Math.min((r.y1 - r.y0) / 2, L.z * 0.42), a = Math.abs(x - (r.x0 + r.x1) / 2) - (r.x1 - r.x0) / 2 + rd, b = Math.abs(y - (r.y0 + r.y1) / 2) - (r.y1 - r.y0) / 2 + rd;
        d = Math.min(d, Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - rd);
      });
      return 1 + (d + (fb(x * 1.1 + 31, y * 1.1) - 0.5) * L.amp) / (RATE * Math.min(B.cw, B.ch));
    },
    /** 灯牌：空着的时候弯一圈没亮的管子 */
    ring(x, y) { const r = L.r[0], q = Math.hypot(x - (r.x0 + r.x1) / 2, y - (r.y0 + r.y1) / 2); return Math.max(0, 1 - Math.abs(q - L.z * 0.46) / Math.max(4, L.z * 0.018)); },
    /** 字。off：判错了，每一行下半截错开，笔画接不上 */
    ink(v, off) {
      const w = B.cw, h = B.ch, a = new Float32Array(w * h), q = st.make2d(w, h), f = `${L.z}px ${font}`;
      if (!q || !L.t) return a;
      q.ctx.fillStyle = '#fff'; /* ds-ok 只当遮罩用 */
      q.ctx.textAlign = 'left'; q.ctx.textBaseline = 'middle';
      L.r.forEach((r) => pen.fill(q.ctx, r.s, r.x - v.x, r.y - v.y + L.lh / 2, f));
      const d = q.ctx.getImageData(0, 0, w, h).data;
      for (let i = 0; i < a.length; i += 1) a[i] = d[i * 4 + 3] / 255;
      q.canvas.width = q.canvas.height = 1;
      const b = pipe(a, w, h, L.z);
      if (!off) return b;
      const s = new Float32Array(w * h), dx = Math.max(3, Math.round(L.z * 0.11));
      for (let y = 0; y < h; y += 1) { const Y = y + v.y - L.r[0].y, low = Y > 0 && (Y % L.lh) > L.lh * 0.52; for (let x = 0; x < w; x += 1) { const X = low ? x - dx : x; s[y * w + x] = X >= 0 ? b[y * w + X] : 0; } }
      return s;
    },
    /** 字后面接着写的那一小截还空着 */
    bare(x, y) { const r = L.r[L.r.length - 1]; return !L.t || (r.tail > 0 && x + (fb(x * 0.7 + 60, y * 0.7) - 0.5) * L.amp > r.x + r.w + r.tail * 0.25); },
    last: (y) => y >= L.r[L.r.length - 1].y0,
  };
  return me;
}

module.exports = { DAMP, RUBBED, typing, letters, board, Text };
