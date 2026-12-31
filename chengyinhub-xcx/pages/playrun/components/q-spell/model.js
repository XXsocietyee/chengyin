'use strict';
// 选字的手和状态：哪一格是缺口、哪个字块放在哪一格、摆在屏幕哪里。纯函数，不画，不判对错。
const FIXED = ['SEPARATOR', 'PREFILLED'];
const RTL = /从右[往向]左/; // 老匾从右往左念，和原型同一个判断
const LATIN = /^[\x21-\x7e]+$/;
const ABC = /^[A-Za-z\u00c0-\u024f]+$/; // 拉丁字母，数字不算

// 字块盘：原型一行 4～6 个；窄屏把间隔收到 6，字块不小于 44。
// side：左右各让开多少（q-kit/lead.js），没给照原型。给了就先保行数，一行放不下那么多才多排一行
// few：字少，盘排成两列大块
// 新版答错后，下方还要放下半尺寸的匾、间距和宠物。
const clearance = h => h < 620 ? 84 : 108;
const reserve = h => clearance(h) + 84;
function stemMax(f, n) {
  const t = tray(n, { w: f.w, h: f.h, top: 0, trayTop: 0, bottom: 0 });
  return Math.min(f.qMax, Math.max(t.rows <= 2 ? 65 : 44, f.goTop - reserve(f.h) - t.h - 56 - f.qTop));
}
function tray(n, area, side, few) {
  if (few && n > 2 && n <= 4) return put(n, area, 2, 12, Math.max(66, Math.min(90, Math.round(76 * (area.h || 844) / 844))));
  let co = n <= 4 ? Math.max(1, n) : n <= 8 ? 4 : n <= 10 ? 5 : 6;
  if (side) {
    const free = area.w - side * 2, rows = Math.ceil(n / co), most = Math.floor((free + 5) / 49);
    co = Math.max(1, Math.min(Math.ceil(n / rows), most));
    const gap = [10, 6, 5].find((g) => (free - (co - 1) * g) / co >= 44) || 5;
    return put(n, area, co, gap, Math.max(44, Math.min(66, Math.floor((free - (co - 1) * gap) / co))));
  }
  const want = co < 4 && area.trayTop != null ? 48 : co <= 4 ? 66 : co === 5 ? 58 : 48;
  const free = area.w - 24;
  const gap = co * want + (co - 1) * 10 <= free ? 10 : 6;
  return put(n, area, co, gap, Math.max(44, Math.min(want, Math.floor((free - (co - 1) * gap) / co))));
}
function put(n, area, co, gap, size) {
  const rows = Math.ceil(n / co);
  // 矮屏先收字块，给下方两行字和匾边留出位置。
  if (area.trayTop != null && rows) {
    const room = area.bottom - area.trayTop - (reserve(area.h) - 16) - (rows - 1) * 3;
    size = Math.max(44, Math.min(size, Math.floor(room / rows)));
  }
  const w = co * size + (co - 1) * gap;
  // 地方紧（小屏、字多、题面长）时行距再收一点，多留给匾
  const row = rows * size + (rows - 1) * gap + 150 > area.bottom - area.top ? 3 : gap;
  const h = rows * size + (rows - 1) * row;
  const x = Math.round((area.w - w) / 2);
  const y = area.trayTop == null ? area.bottom - h : area.trayTop;
  return { co, size, gap, rows, x, y, w, h, at: (i) => ({ x: x + (i % co) * (size + gap), y: y + Math.floor(i / co) * (size + row) }) };
}

// 匾：六个字以内和原型一样排；更长的挑让字最大的那种分行。D 是图像倍数。side：字左右各让开多少，板子、纸、墙照旧围着字画；窄了，五个字也分两行
function board(text, area, y1, mat, D, side) {
  const n = text.length;
  const W = Math.min(682, Math.floor(area.w)), H = Math.max(40, Math.min(682, Math.floor(y1 - area.top)));
  const tall = LATIN.test(text.join('')) ? 1.75 : 1;
  const mg = mat === 'paper' || mat === 'stardust' ? 58 : 36;
  const room = H - Math.max(30, Math.min(84, Math.round(H * 0.32)));
  const fit = (ro) => {
    const co = Math.ceil(n / ro);
    let cw = Math.floor(Math.min(168, (W - 28 - mg) / co, side ? (W - side * 2) / co : 168));
    const ch = Math.floor(Math.min(190, cw * tall, room / ro));
    if (tall === 1) cw = Math.min(cw, ch);
    return { co, ro, cw, ch, z: Math.min(cw * tall, ch) };
  };
  let best = fit(n <= (side ? 4 : 5) ? 1 : 2);
  if (n > 6) for (let ro = 1; ro <= 6; ro++) { const f = fit(ro); if (f.z > best.z) best = f; }
  // 字让开屏边（怕划成返回），纸不跟着缩：纸照网页那么大
  const webw = side && mat === 'stardust' ? (() => { const co = n <= 5 ? n : Math.ceil(n / 2), ro = Math.ceil(n / co); let c = Math.floor(Math.min(168, (W - 28 - mg) / co)); if (tall === 1) c = Math.min(c, Math.floor(Math.min(190, room / ro))); return co * c * D + 36 * D; })() : 0;
  const cw = best.cw * D, ch = best.ch * D, RW = W * D, RH = H * D;
  const pw = best.co * cw + 36 * D, ph = best.ro * ch + 26 * D;
  const px = (RW - pw) >> 1, py = (RH - ph) >> 1, pos = Math.max(0, py);
  let sheet = [px, py, pw, ph];
  if (mat === 'paper') { const ex = Math.max(0, Math.min(64 * D, pos - 8 * D)); sheet = [15 * D, py - ex, RW - 30 * D, ph + ex * 2]; }
  if (mat === 'stardust') { const ex = Math.max(0, Math.min(40 * D, pos - 10 * D)), wx = Math.min(px, (RW - webw) >> 1), ey = px - wx + Math.max(0, Math.min(15 * D + 18, wx - 6 * D)); sheet = [px - ey, py - ex, pw + ey * 2, ph + ex * 2]; }
  return { W, H, RW, RH, co: best.co, ro: best.ro, cw, ch, px, py, pw, ph, board: [px, py, pw, ph], sheet, x: Math.round((area.w - W) / 2), y: area.top };
}

// 服务器给的残笔：这个字露在缺口外面那几笔的轮廓。样子不对就当没有
const stubOf = (s) => { const t = s.stub; return t && !s.ch && Array.isArray(t.box) && t.box.length === 4 && t.box[2] > t.box[0] && t.box[3] > t.box[1] && Array.isArray(t.o) && Array.isArray(t.d) ? t : null; };

function Model(data) {
  const me = { tiles: [], vs: [], last: null, rtl: false, abc: false, q: '', slots: [] };

  const open = (d) => {
    me.q = d.q;
    me.slots = d.slots.map((s) => ({ i: s.i, kind: s.kind, ch: s.ch || '', stub: stubOf(s) }));
    me.rtl = RTL.test(`${d.q || ''}${d.body || ''}`) && !d.pool.every((t) => LATIN.test(t)) && !me.slots.some((s) => LATIN.test(s.ch)); // 数字、字母没有倒着念的，题面里那句说的是别的
    // 整道题都是拉丁字母：换端正的字体。混着汉字、数字的照旧
    me.abc = d.pool.length > 0 && d.pool.every((t) => ABC.test(t)) && me.slots.every((s) => !s.ch || s.kind === 'SEPARATOR' || ABC.test(s.ch));
    // srv：服务器已揭开的字，能换；拿开自己放的就露出它
    me.vs = me.slots.filter((s) => FIXED.indexOf(s.kind) < 0).map((s, k) => ({ no: k + 1, i: s.i, slot: me.slots.indexOf(s), tile: null, srv: s.ch, stub: s.stub }));
    me.tiles = d.pool.map((t) => ({ t, v: null }));
    me.last = null;
    const done = (d.done && d.done.picks) || {};
    me.vs.forEach((v) => {
      const ch = done[v.i];
      const b = ch && ch !== v.srv && me.tiles.find((q) => q.t === ch && !q.v);
      if (b) { v.tile = b; b.v = v; } else if (ch) v.srv = ch;
    });
  };
  const free = (v) => { if (v.tile) { v.tile.v = null; v.tile = null; } };

  me.same = (d) => d.q === me.q && d.slots.length === me.slots.length && d.slots.every((s, k) => s.i === me.slots[k].i && FIXED.indexOf(s.kind) < 0 === FIXED.indexOf(me.slots[k].kind) < 0);
  /** 同一道题的新样子：提示拿走几个字、服务器揭开几格。返回变了的缺口 */
  me.sync = (d) => {
    const was = me.vs.map((v) => me.char(v));
    const left = me.tiles.slice(), next = [];
    me.vs.forEach((v) => { v.srv = d.slots[v.slot].ch || v.srv; if (v.srv) v.stub = null; });
    // 放在缺口里的先对上号：同样的字有两份、拿走一份时，先拿没用上的那份
    const spare = (t) => { let k = left.findIndex((b) => b.t === t && b.v); if (k < 0) k = left.findIndex((b) => b.t === t); return k < 0 ? null : left.splice(k, 1)[0]; };
    // 盘没变时保留同字的原位，回执刷新不能把后一个字换到前一个位置。
    const samePool = d.modern && d.pool.length === left.length && d.pool.every((t, i) => t === left[i].t);
    d.pool.forEach((t) => next.push(samePool ? left.shift() : spare(t) || { t, v: null }));
    left.forEach((b) => { if (b.v) free(b.v); });
    me.tiles = next;
    return me.vs.filter((v, k) => me.char(v) !== was[k]);
  };
  me.char = (v) => (v.tile ? v.tile.t : v.srv);
  me.full = () => me.vs.every((v) => me.char(v));
  me.filled = () => me.vs.filter((v) => me.char(v)).length;
  me.blank = () => me.vs.find((v) => !me.char(v)) || null;
  /** 放一个字。没指定就放手刚摸过的那个空，再是第一个空，都满了换掉刚放的那格 */
  me.put = (b, to) => {
    const v = to || (me.last && !me.char(me.last) ? me.last : me.blank() || me.last || me.vs[0]);
    const from = b.v && b.v !== v ? b.v : null;
    if (from) free(from);
    free(v);
    v.tile = b;
    b.v = v;
    me.last = v;
    return { v, from };
  };
  /** 已经放上的字挪到另一格：那格有字就对换 */
  me.move = (from, to) => {
    const b = from.tile, q = to.tile;
    if (!b || from === to) return false;
    from.tile = q; if (q) q.v = from;
    to.tile = b; b.v = to;
    me.last = to;
    return true;
  };
  me.take = (v) => { if (!v.tile) return false; free(v); return true; };
  /** 只交自己放的；服务器揭开的那几格 contract.letters 会补上 */
  me.picks = () => { const p = {}; me.vs.forEach((v) => { if (v.tile) p[v.i] = v.tile.t; }); return p; };
  open(data);
  return me;
}

module.exports = { Model, tray, board, FIXED, stemMax, clearance };
