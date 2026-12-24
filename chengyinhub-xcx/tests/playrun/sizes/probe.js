'use strict';
// 在页面里跑：这一刻屏幕上每一行字、每个能点的、宠物、气泡各在哪。只量，不判；判在 rules.js。
// 普通文字直接问浏览器；画布里的字照各题自己画它时用的数算（q-*/draw.js 里 fill 的那几行），再按画布真正摆在哪换到屏幕上。
const { words } = require('../../../pages/playrun/components/q-dot/engine/draw.js');
const pen = require('../../../pages/playrun/components/q-kit/pen.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');
const { SMALL } = require('../../../pages/playrun/components/q-kit/break.js');
const MT = require('../../../pages/playrun/components/q-match/engine/type.js');
const MM = require('../../../pages/playrun/components/q-match/engine/model.js');
const MR = require('../../../pages/playrun/components/q-match/engine/run.js');
const PUNCT = /[\s，。、；：！？”’）》」』…—·,.!?)|｜（《「『“‘(【】;:]/g;
const r1 = (v) => Math.round(v * 10) / 10;

/** 屏幕上的一块。phone 是手机框 */
function boxer(phone) {
  const P = phone.getBoundingClientRect();
  return (e) => { const r = e.getBoundingClientRect(); return { x: r.left - P.left, y: r.top - P.top, w: r.width, h: r.height }; };
}
let ruler = null;
const wid = (f, t) => { ruler = ruler || document.createElement('canvas').getContext('2d'); return pen.width(ruler, t, f); };
/** 连线的字怎么排的：组件不往外给，用它自己的 layout、split、setType 再算一遍 */
function matchType(kid) {
  const d = kid.data, a = d.area, q = d.data, N = q.left.length, T = q.left.concat(q.right).map((x) => x.label), top = Math.max(0, a.top - MR.ROOM), { mat, face } = colors(d.look, d.pal, d.dice), key = [d.look, a.w, a.top, a.bottom, T.join()].join('|');
  if (matchType.key === key) return matchType.val;
  wid('10px serif', '她'); const even = MM.layout(Math.max(N, q.right.length), a.w, MR.ROOM, a.bottom - top), L = MT.split(a.w < SMALL && ruler, T, N, mat, Object.assign({ lw: even.half, rw: even.half }, even), a.w, face), F = MT.setType(ruler, T, mat, L.half, L.H, face, { N, lw: L.lw, rw: L.rw, small: a.w < SMALL });
  matchType.key = key; matchType.val = Object.assign({ cyber: mat === 'cyber', wid: (t) => wid(`500 ${F.z}px ${face}`, t) }, F); return matchType.val;
}
const cut = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) }; };

function see(e, phone) { let a = 1; for (let x = e; x && x !== phone; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden') return 0; a *= Number(c.opacity); } return a; }

/** 画布里的一行字：x 左边、cy 正中、w 宽、z 字号，都是组件里的 px */
function canvasLines(kid, kind, W, end) {   // end：只要成品图里的那几行
  const L = [], put = (g, i, n, t, x, cy, w, z, cell) => { if (t && t.trim()) L.push({ g, i, n, t, x, y: cy - z / 2, w, h: z, z, cell }); };
  if (kind === 'choice-dot') {
    const s = kid.scene; if (!s || !s.g.lay) return L;
    const k = W / 390, g = s.g; if (end) { if (g.fe && ['good', 'done'].includes(g.ph)) g.fe.L.forEach((l, i) => put('答案', i, g.fe.L.length, l[0], 24 * k, (g.ey - g.fe.h / 2 + (i + 0.5) * g.fe.lh) * k, l[1] * k, g.fe.z * k)); return L; } if (!['play', 'judge', 'wait', 'bad'].includes(g.ph)) return L;
    const live = g.live(), all = words(g); let at = 0; const eat = (f, name, circle) => f.L.forEach((l, i) => { const q = all[at++]; put(name, i, f.L.length, q.t, q.x * k, (q.y + q.lh / 2) * k, q.w * k, q.z * k, circle); });
    eat(g.lay.q, '题面'); if (g.lay.m) eat(g.lay.m, '那句话');
    live.forEach((q, i) => { const p = g.pos(q); eat(q.f, `选项${i + 1}`, { round: true, x: p[0] * k, y: p[1] * k, r: p[2] * k }); });
  }
  if (kind === 'choice' && kid.m) {
    const { g } = kid.m; g.rows.forEach((q) => { if (q.fail > 0.5 || q.s > 0.15) return; let y = q.y + (kid.m.height(q) - q.h) / 2; q.lines.forEach((l, i) => { put(`选项${q.i + 1}${i && l.z !== q.lines[0].z ? '补充' : ''}`, i, q.lines.length, l.t, g.mid ? (W - l.w) / 2 : g.left || 44, y + l.h / 2, l.w, l.z, { x: 14 + (g.inset || 0), y: q.y, w: W - 28 - 2 * (g.inset || 0), h: kid.m.height(q) }); y += l.h; }); });
  }
  if (kind === 'order' && kid.game) {
    const { layout: G, model } = kid.game; if (model.g.ph === 'done') return L;
    model.g.s.forEach((s) => { const A = G.L[s.i], y0 = s.y + s.oy + (G.h - A.length * G.lh) / 2; A.forEach((t, i) => put(`第${s.slot + 1}条`, i, A.length, t, 16 + G.tx + s.x + s.ox, y0 + (i + 0.5) * G.lh, wid(G.font, t), G.fs, { x: 16 + s.x + s.ox, y: s.y + s.oy, w: G.W, h: G.h })); });
  }
  if (kind === 'match' && kid.r) {
    const { m } = kid.r, F = matchType(kid), B = kid.r.boxes(), top = kid.top, w = F.wid; if (m.g.al < 0.5) return L;
    const one = (name, l, x, y, h, cell) => l.forEach((t, i) => put(name, i, l.length, t, x - (/^[「『（《“‘]/.test(t) && !F.cyber ? F.z * 0.46 : 0), y + h / 2 + (i - (l.length - 1) / 2) * F.lh, w(t), F.z, cell));
    B.left.forEach((b, k) => one(`左${k + 1}`, F.l[k], b.x + F.pad, top + b.y, b.h, { x: b.x, y: top + b.y, w: b.w, h: b.h }));
    m.g.S.forEach((s, i) => { const b = B.right[i], y = top + kid.r.y + s.y; if (s.al > 0.5) one(`右${s.slot + 1}`, F.l[B.left.length + i], b.x + 19 + s.x - (s.done ? 7 : 0), y, b.h, { x: b.x + s.x, y, w: b.w - 17, h: b.h }); });
  }
  if (kind === 'sorting' && kid._e) {
    const { G } = kid._e.model, S = G.L, z = G.zoom || 1, lh = S.lh || 1.4; if (!S || G.leave || G.out) return L; S.many = kid.data.data.bins.length - G.round > 2;
    const X = (x) => W / 2 + (x - W / 2) * z, Y = (y) => S.top + (y - S.top - G.scroll) * z, page = { x: X(S.sl), y: Y(S.top), w: (S.sr - S.sl) * z, h: (S.bot - S.top) * z };
    S.rows.forEach((r, k) => r.L.forEach((t, i) => put(`第${k + 1}条`, i, r.L.length, t.trim(), X(r.cx - r.w / 2 + r.off), Y(r.y0 + (i + 0.5) * S.s * lh), wid(`500 ${S.s}px ${S.face}`, t.trim()) * z, S.s * z, page)));
    S.hl.forEach((h, k) => h.L.forEach((t, i) => { const w = wid(S.hf, t.trim()); put(k ? '右箱名' : '左箱名', i, k && G.L.many ? 1 : h.L.length, t.trim(), X(k ? S.sr - 18 - w : S.sl + 18), Y(S.top + 19 + (i + 0.5) * S.hs * 1.4), w * z, S.hs * z, page); }));
    (S.heads || []).forEach((h, k) => put(`类名${k + 1}`, 0, 1, h[0], X(S.sl + 20), Y(h[1] + 11), wid(S.hf, h[0]) * z, S.hs * z, page));
  }
  if (kind === 'spell' && kid.play) {
    const { B, G } = kid.play.state(), D = B.RW / B.W, { model } = kid.play; if (G.ended) return L;
    model.slots.forEach((s, i) => { const v = model.vs.find((q) => q.slot === i), c = v ? model.char(v) : s.ch, k = i % B.co, cw = B.cw / D, ch = B.ch / D; if (c) put(`匾第${i + 1}格`, 0, 1, c, B.x + (B.px + 18 * D) / D + (model.rtl ? B.co - 1 - k : k) * cw + cw * 0.05, B.y + (B.py + 13 * D) / D + Math.floor(i / B.co) * ch + ch / 2, cw * 0.9, Math.min(cw, ch) * 0.9, { x: B.x, y: B.y, w: B.W, h: B.H }); });
    L.sheet = { x: B.x + B.board[0] / D, y: B.y + B.board[1] / D, w: B.board[2] / D, h: B.board[3] / D };
  }
  if (kind === 'story' && kid.m) {
    const { z } = kid.m; if (!(end ? ['fin', 'over'] : ['in', 'go', 'set']).includes(z.st)) return L;
    let o = 0; z.runs.forEach((r) => { const name = { t: '标题', b: '正文', h: '提示', p: '上一句' }[r.k] || `选项${o += 1}`; if (r.gone > 0.7) return; r.lines.forEach((l, i) => put(name, i, r.lines.length, l.cs.map((c) => c.c).join(''), l.x, l.y + r.lh / 2 - z.S, l.w, r.fs, { x: 0, y: 0, w: W, h: 1e4 })); });
  }
  return L;
}

/** 普通文字：一段一段、一行一行 */
function domLines(phone, box, W, H) {
  const out = [], tw = document.createTreeWalker(phone, NodeFilter.SHOW_TEXT), rg = document.createRange(), P = phone.getBoundingClientRect();
  while (tw.nextNode()) {
    const n = tw.currentNode, e = n.parentElement; if (!n.data.trim() || e.tagName === 'STYLE' || e.tagName === 'SCRIPT' || e.closest('.qd__words')) continue;
    const a = see(e, phone); if (a < 0.2) continue;
    let clip = { x: -1e4, y: -1e4, w: 2e4, h: 2e4 }, roll = null, tiny = false;
    for (let x = e; x && x !== phone; x = x.parentElement) { const c = getComputedStyle(x); if (c.overflowX !== 'visible' || c.overflowY !== 'visible') { const b = box(x); if (b.w < 3 || b.h < 3) tiny = true; const can = /auto|scroll/.test(c.overflowY) && x.scrollHeight > x.clientHeight + 1; if (can) roll = roll || { b, more: x.scrollHeight - x.clientHeight }; else clip = cut(clip, b); } }
    if (tiny) continue;
    const cs = getComputedStyle(e), eb = e.getBoundingClientRect(), k = e.offsetWidth ? eb.width / e.offsetWidth : 1, z = parseFloat(cs.fontSize) * k, rows = [], ch = Array.from(n.data); let at = 0;
    ch.forEach((c) => { const s = at; at += c.length; if (!c.trim()) return; rg.setStart(n, s); rg.setEnd(n, at); const r = rg.getClientRects()[0]; if (!r || !r.width) return; const mid = r.top + r.height / 2 - P.top, l = rows[rows.length - 1]; if (l && Math.abs(l.mid - mid) < z * 0.5) { l.t += c; l.x2 = Math.max(l.x2, r.right - P.left); l.x = Math.min(l.x, r.left - P.left); } else rows.push({ t: c, mid, x: r.left - P.left, x2: r.right - P.left }); });
    const cls = (sel) => e.closest(sel), name = cls('.qs__stem') ? '题面' : cls('.qs__words') ? '那句话' : cls('.qs__r') ? '回复' : cls('.qs__go') ? '继续' : cls('.qs__hint') ? '提示按钮' : cls('.qs__tip') ? '提示气泡' : cls('.rp__say') ? '气泡' : cls('.qs__retry') ? '再交一次' : cls('.qs__k') ? '字块' : cls('.qc__row') ? '错的那句' : cls('.qso__pins') ? '钉住的箱名' : cls('.qst__o') ? '选项' : cls('.qst__h') ? '提示' : cls('.qst__in') ? '正文' : `${e.className}`.split(' ')[0];
    const g = out.gs = (out.gs || 0) + 1; rows.forEach((l, i) => out.push({ g: name === '气泡' ? '气泡' : `${name}#${g}`, name, i, n: rows.length, t: l.t, x: l.x, y: l.mid - z / 2, w: l.x2 - l.x, h: z, z, clip, roll: roll && roll.b, more: roll && roll.more, dom: true, e }));
  }
  return out;
}

/** 宠物真正有颜色的地方。回 {box, hit(块) → 压进去几像素} */
function pet(phone, box) {
  const c = phone.querySelector('.rp__cv'); if (!c || see(c, phone) < 0.2) return null;
  const b = box(c); if (b.w < 4) return null;
  let d; try { d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; } catch (_) { return { box: b, blind: true, hit: () => 0 }; }
  const w = c.width, h = c.height, kx = b.w / w, ky = b.h / h; let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 140) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  // 压进去多深：盖住的那几点，横竖各多宽，取小的
  const hit = (q) => { let a = w, e = -1, s = h, f = -1, n = 0; for (let y = Math.max(0, Math.ceil((q.y - b.y) / ky)); y < Math.min(h, (q.y + q.h - b.y) / ky); y += 2) for (let x = Math.max(0, Math.ceil((q.x - b.x) / kx)); x < Math.min(w, (q.x + q.w - b.x) / kx); x += 2) if (d[(y * w + x) * 4 + 3] > 140) { n += 1; a = Math.min(a, x); e = Math.max(e, x); s = Math.min(s, y); f = Math.max(f, y); } return n < 3 ? 0 : Math.min((e - a) * kx, (f - s) * ky); };
  return { box: { x: b.x + x0 * kx, y: b.y + y0 * ky, w: (x1 - x0) * kx, h: (y1 - y0) * ky }, hit };
}

/** 这一刻。keep：读回复以前画布里的字，成品图缩了以后照着换算 */
function probe(P, phone, W, H, keep) {
  const box = boxer(phone), s = P.s, kid = P.kid(), kind = s.data.kind, items = [], st = s.data.st || {}, res = { W, H, kind, phase: s.data.phase, read: !!st.read, items };
  const plate = phone.querySelector('.qs__say.is-plate'), say = plate && see(plate, phone) > 0.5 ? box(plate) : null; res.plate = say;
  domLines(phone, box, W, H).forEach((l) => { const o = Object.assign({}, l); delete o.e; items.push(o); });
  const kidEl = phone.querySelector('.qs__kid'), shown = kidEl && !st.read && see(kidEl, phone) > 0.5;
  if (shown && kid) {
    const cv = [...phone.querySelectorAll('canvas')].filter((c) => c.closest('.qs__kid') || !c.closest('.qs__pet,.qs__entry')).find((c) => c.offsetWidth > 40), host = cv && cv.offsetParent, hb = host && box(host), k = host && host.offsetWidth ? hb.w / host.offsetWidth : 1, sh = (b) => (b && !b.round ? { x: hb.x + b.x * k, y: hb.y + b.y * k, w: b.w * k, h: b.h * k } : b && { round: true, x: hb.x + b.x * k, y: hb.y + b.y * k, r: b.r * k });
    if (cv && hb) { const L = canvasLines(kid, kind, W); L.forEach((l) => items.push(Object.assign(l, sh(l), { z: l.z * k, name: l.g, cell: sh(l.cell) }))); if (L.sheet) res.sheet = sh(L.sheet); }
  }
  // 成品图里的字
  const im = phone.querySelector('.qs__img'); if (im && keep && keep.lines.length && see(im, phone) > 0.5) { const b = box(im), a = keep.at; if (a && a.w > 0) { const k = b.w / a.w; res.img = Object.assign({ k }, b); keep.lines.forEach((l) => items.push({ g: `成品图·${l.g}`, name: '成品图', img: true, i: l.i, n: l.n, t: l.t, x: b.x + (l.x - a.x) * k, y: b.y + (l.y - a.y) * k, w: l.w * k, h: l.h * k, z: l.z * k })); } }
  // 能点的
  res.btns = [...phone.querySelectorAll('[aria-role=button],[role=button]')].filter((e) => see(e, phone) > 0.2 || (!e.textContent.trim() && e.closest('.qs__kid') && shown && see(e, phone) > 0)).filter((e) => !e.closest('.qs__kid') || shown).map((e) => { const b = box(e), c = getComputedStyle(e, '::after'); if (c.content !== 'none' && c.position === 'absolute') { const t = -parseFloat(c.top) || 0, d = -parseFloat(c.bottom) || 0; b.y -= t; b.h += t + d; } const L = e.classList, v = L.contains('qs__go') ? '继续' : L.contains('qs__hint') ? '提示按钮' : L.contains('qs__back') ? '返回' : L.contains('qs__tip') ? '提示气泡' : L.contains('qs__retry') ? '再交一次' : L.contains('qs__k') ? '字块' : ''; if (v === '继续') { const f = e.querySelector('.qs__slab'); if (f) Object.assign(b, cut(b, box(f))); } return Object.assign(b, { name: v || (e.getAttribute('aria-label') || '').slice(0, 6) || `${e.className}`, solid: !!v, off: e.getAttribute('aria-disabled') === 'true' }); }).filter((b) => b.w > 0 && b.h > 0);
  const bub = phone.querySelector('.rp__say'); if (bub && see(bub, phone) > 0.5) { const b = box(bub); res.bub = Object.assign(b, { lines: s.selectComponent('.qs__pet').data.lines.length, low: bub.classList.contains('rp__say--b') }); }
  const p = pet(phone, box); if (p) { res.pet = p.box; res.blind = p.blind; items.forEach((l) => { if (l.name !== '气泡') l.pet = r1(p.hit(l)); }); res.btns.forEach((b) => { if (b.solid) b.pet = r1(p.hit(b)); }); if (res.sheet) res.sheetPet = r1(p.hit(res.sheet)); }
  return res;
}
const real = (t) => Array.from(t.replace(PUNCT, '')).length;
module.exports = { cut, probe, canvasLines, real };
