// 纸本清点那一跨页：上半页是背包里的东西，一样一枚邮票；下半页是最后那条线索的纸条、骰子、结局那句话。
// 少哪样，别的排开占满。摆在哪只有数，画在后面。不碰 wx
const { SANS, random } = require('./kit.js');
const { rose, perforated } = require('./paper-paint.js');
const { flow, put, LEAST } = require('./paper-stop.js');
const tone = require('../../skins/passport-paper.js');

const MOST = 12, SPREAD = 1180;   // 最多几样；最后一样几毫秒起落

// n 样东西排成几格：每一枚尽量大，末一行居中。r 高比宽。回 [{x, y, w, h}]，左上角
function cells(n, box, r, gap) {
  let best = null; for (let c = 1; c <= n; c += 1) { const q = Math.ceil(n / c), w = Math.min((box.w - gap * (c - 1)) / c, (box.h - gap * (q - 1)) / q / r); if (!best || w > best.w + .01) best = { c, q, w }; }
  const { c, q, w } = best, h = w * r, gy = q > 1 ? Math.min(gap * 1.6, (box.h - q * h) / (q - 1)) : 0, y0 = box.y + (box.h - q * h - (q - 1) * gy) / 2;
  return Array.from({ length: n }, (_, i) => { const j = Math.floor(i / c), m = Math.min(c, n - j * c), gx = m > 1 ? Math.min(gap * 2.2, (box.w - m * w) / (m - 1)) : 0; return { x: box.x + (box.w - m * w - (m - 1) * gx) / 2 + (i % c) * (w + gx), y: y0 + j * (h + gy), w, h }; });
}
// 下半页三样各占哪一块，都是页宽、页高的倍数 [x, y, w, h]；dice 那一块里骰子怎么走：横排还是竖着错开
function lower({ clue, dice, said }) {
  const key = (clue ? 'c' : '') + (dice ? 'd' : '') + (said ? 's' : '');
  return { cds: { clue: [.055, .08, .56, .50], dice: [.665, .05, .29, .56], said: [.07, .66, .86, .27] }, cd: { clue: [.055, .11, .58, .78], dice: [.68, .10, .27, .80] }, cs: { clue: [.12, .08, .76, .50], said: [.07, .66, .86, .27] }, ds: { dice: [.16, .09, .68, .36], said: [.09, .52, .82, .40] }, c: { clue: [.13, .13, .74, .74] }, d: { dice: [.10, .22, .80, .56] }, s: { said: [.10, .12, .80, .76] } }[key] || {};
}
// 三颗骰子在那一块里：扁的一排，方的摆成一个三角
function dice(n, [x, y, w, h], W, H) {
  const a = w * W, b = h * H, wide = a > b * 1.5 || n < 3, z = Math.min(W * .19, wide ? Math.min(a / (n + .2), b) : Math.min(a / 2.02, b / 1.9)), cx = x * W + a / 2, cy = y * H + b / 2;
  const at = wide ? Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * z * 1.12, (i % 2 ? .07 : -.04) * z]) : [[-.50, -.42], [.50, -.30], [.02, .46]].map(([p, q]) => [p * z, q * z]);
  return at.slice(0, n).map(([p, q]) => ({ x: cx + p - z / 2, y: cy + q - z / 2, w: z, h: z }));
}

/* ---------- 画 ---------- */
const sheet = (make, w, h, D) => { const c = make(Math.max(1, Math.round(w * D)), Math.max(1, Math.round(h * D))), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); return [c, x]; };
// 影子和 print-gl.js 的 cast 一个样
function lifted(make, c, D, z) { const k = z / .636, X = .46 * k, Y = .62 * k, b = 1.5 + z * .85, m = Math.ceil((Math.max(X, Y) + b * 2.4) * D), o = make(c.width + 2 * m, c.height + 2 * m), x = o.getContext('2d'); x.shadowColor = tone.shadow(.52 / (1 + z / 46)); x.shadowBlur = b * 1.6 * D; x.shadowOffsetX = X * D; x.shadowOffsetY = Y * D; x.drawImage(c, m, m); c.width = c.height = 1; return { c: o, pad: m / D }; }
// 一枚邮票：齿孔白边，里头一幅图，名字印在图下面；没有图就把名字印满。name 空就只有图
function stamp(make, W, { w, h }, D, { name, image }, seed) {
  const [c, x] = sheet(make, w, h, D), e = w * .085, R = random(seed), iw = w - e * 2, ih = h - e * 2, foot = name && image ? Math.min(ih * .34, Math.max(W * LEAST * 1.35 * (iw < W * LEAST * [...name].length ? 2 : 1), ih * .17)) : 0;
  x.fillStyle = tone.stub.paper; perforated(x, w, h); x.globalCompositeOperation = 'source-over';
  if (image) {
    const a = iw, b = ih - foot, whole = image.width && b / a, r = image.height / image.width, k = Math.abs(r - whole) < .6 ? Math.max(a / image.width, b / image.height) : Math.min(a / image.width, b / image.height), p = a / k, q = b / k;
    x.save(); x.beginPath(); x.rect(e, e, a, b); x.clip(); x.fillStyle = '#e4def2'; x.fillRect(e, e, a, b); x.imageSmoothingQuality = 'high'; x.drawImage(image, e + (a - image.width * k) / 2, e + (b - image.height * k) / 2, image.width * k, image.height * k); x.fillStyle = 'rgba(196,150,84,.10)'; x.fillRect(e, e, a, b); x.restore();
    x.lineWidth = .6; x.strokeStyle = 'rgba(31,45,170,.55)'; x.strokeRect(e, e, a, b);
    if (name) { const t = flow(x, name, iw, foot * 1.02, { size: Math.min(W * .038, foot * .66), least: W * LEAST * .96, lines: 2, lead: 1.14 }); put(x, t, w / 2, h - e * .72 - foot + (foot - t.h) / 2, 'center'); }
  } else {
    x.save(); x.beginPath(); x.rect(e, e, iw, ih); x.clip(); x.fillStyle = '#e9e4f6'; x.fillRect(e, e, iw, ih); rose(x, { x: w * (.2 + R() * .6), y: h * (.25 + R() * .5), r0: w * .12, R: w * .62 }, D); x.restore();
    x.strokeStyle = tone.ink; x.lineWidth = Math.max(.7, w * .010); x.strokeRect(e, e, iw, ih); x.lineWidth = .5; x.strokeRect(e + w * .03, e + w * .03, iw - w * .06, ih - w * .06);
    const t = flow(x, name, iw - w * .10, ih - w * .1, { size: Math.min(W * .062, iw * .34), least: W * LEAST, lines: 4, lead: 1.16 }); put(x, t, w / 2, h / 2 - t.h / 2, 'center');
  }
  return c;
}
// 线索的纸条：撕下来的一条横格纸，上边是撕口
function note(make, W, { w, h }, D, s, seed) {
  const [c, x] = sheet(make, w, h, D), R = random(seed), e = W * .012, q = W * .034, n = 46; x.beginPath(); x.moveTo(0, e * 1.4); for (let i = 1; i < n; i += 1) x.lineTo(w * i / n, e * (.5 + 1.5 * R())); x.lineTo(w, e); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fillStyle = tone.stub.paper; x.fill();
  const t = flow(x, s, w - q * 2.1, h - q * 1.7, { size: W * .050, least: W * LEAST, lines: 9, font: SANS, weight: 600, lead: 1.52 }), y0 = (h - t.h) / 2 + e * .5, row = t.f * t.lead;
  x.strokeStyle = 'rgba(31,45,170,.20)'; x.lineWidth = .6; x.beginPath(); for (let y = y0 + row * .98 - Math.floor(y0 / row) * row; y < h - e; y += row) { if (y < e * 3) continue; x.moveTo(0, y); x.lineTo(w, y); } x.stroke(); x.strokeStyle = 'rgba(214,72,46,.42)'; x.beginPath(); x.moveTo(q * .62, e * 2.4); x.lineTo(q * .62, h); x.stroke();
  put(x, t, q * 1.25, y0, 'left', '#2a2440'); return c;
}
// 结局那句话直接印在纸上，和站名一样的墨
function saying(x, W, H, [a, b, w, h], s) { const t = flow(x, s, w * W, h * H, { size: W * .062, least: W * LEAST, lines: 5, lead: 1.42 }); put(x, t, (a + w / 2) * W, (b + h / 2) * H - t.h / 2, 'center'); }

// 清点上半页放什么：东西 → 各站的图 → 都没有（印那条线，不在这里）
function upper({ items, pages, line }) {
  const have = (items || []).slice(0, MOST); if (have.length) return have.map((q, i) => ({ id: `item${q.id == null ? i : q.id}`, name: q.name || '', image: q.image || null })).filter((q) => q.name || q.image);
  const seen = new Set(), out = []; [...(pages || []).flatMap((p) => [p.up, p.down]).flatMap((f) => (f ? f.stops : [])), line || {}].forEach((s) => { if (s.image && !seen.has(s.image)) { seen.add(s.image); out.push({ id: `stop${out.length}`, name: '', image: s.image }); } });
  return out.slice(0, MOST);
}
/* 备好清点的每一样：{id, kind, n, up, x, y, w, h, rot, at, z, c, pad, name, big}。骰子不在里面，它由 print-gl.js 画，这里只告诉它放哪 */
async function pack({ Z: { W, H }, make, rest, lap, S, seed }, o, dn) {
  const R = random(seed + 41), out = [], top = upper(o), clue = (o.clues || []).filter(Boolean).slice(-1)[0] || '', where = lower({ clue, dice: dn, said: o.said }), all = top.length + (clue ? 1 : 0) + dn, step = Math.min(120, SPREAD / Math.max(1, all - 1));
  const add = async (q, z, run) => { const c = lifted(make, run(S * 1.35), S * 1.35, z); out.push({ kind: 'keep', n: 0, z, at: out.length * step, ...q, ...c, big: run }); lap('清点的东西'); await rest(); };
  const at = top.length ? cells(top.length, { x: W * .05, y: H * .07, w: W * .90, h: H * .86 }, 1.2, W * .022) : [];
  for (let i = 0; i < top.length; i += 1) { const q = at[i]; await add({ ...top[i], up: 1, ...q, rot: (R() - .5) * 3.2 }, 1.6, (D) => stamp(make, W, q, D, top[i], seed + i * 31)); }
  if (where.clue) { const [a, b, w, h] = where.clue, q = { x: a * W, y: b * H, w: w * W, h: h * H }; await add({ id: 'clue', name: '线索', up: 0, ...q, rot: -1.6 }, 3, (D) => note(make, W, q, D, clue, seed)); }
  return { list: out, said: where.said, dice: where.dice ? dice(dn, where.dice, W, H).map((q, i) => ({ ...q, rot: (R() - .5) * 22, at: (out.length + i) * step })) : [], bare: { up: !top.length, down: !clue && !dn && !o.said } };
}

module.exports = { cells, lower, dice, upper, pack, saying, MOST };
