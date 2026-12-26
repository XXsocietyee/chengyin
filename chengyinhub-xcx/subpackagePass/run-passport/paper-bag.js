// 纸本清点那一跨页：上半页是背包里的东西，一样一枚邮票；下半页是最后那条线索的纸条、骰子、结局那句话。
// 少哪样，别的排开占满。摆在哪只有数，画在后面。不碰 wx
const { SANS, random } = require('./kit.js');
const { rose, perforated } = require('./paper-paint.js');
const { flow, clip, etch, put, LEAST } = require('./paper-stop.js');
const { apart } = require('./sum-fit.js');
const tone = require('./skins/passport-paper.js');

const LINE = tone.rose[0][1];
const MOST = 12, SPREAD = 1180;   // 最多几样；最后一样几毫秒起落

// n 样东西排成几格：每一枚尽量大，末一行居中；一枚的高比宽从几种里挑。回 [{x, y, w, h}]，左上角
function cells(n, box, gap) {
  let best = null; for (const r of [1.16, .96, .80, .68]) for (let c = 1; c <= n; c += 1) { const q = Math.ceil(n / c), w = Math.min((box.w - gap * (c - 1)) / c, (box.h - gap * (q - 1)) / q / r); if (!best || w * w * Math.sqrt(r) > best.w * best.w * Math.sqrt(best.r) * 1.02) best = { c, q, w, r }; }
  const { c, q, w, r } = best, h = w * r, gy = q > 1 ? Math.min(gap * 1.6, (box.h - q * h) / (q - 1)) : 0, y0 = box.y + (box.h - q * h - (q - 1) * gy) / 2;
  return Array.from({ length: n }, (_, i) => { const j = Math.floor(i / c), m = Math.min(c, n - j * c), gx = m > 1 ? Math.min(gap * 3, (box.w - m * w) / (m - 1)) : 0; return { x: box.x + (box.w - m * w - (m - 1) * gx) / 2 + (i % c) * (w + gx), y: y0 + j * (h + gy), w, h }; });
}
// 下半页三样各占哪一块，都是页宽、页高的倍数 [x, y, w, h]；dice 那一块里骰子怎么走：横排还是竖着错开
function lower({ clue, dice, said }) {
  const key = (clue ? 'c' : '') + (dice ? 'd' : '') + (said ? 's' : '');
  return { cds: { clue: [.055, .08, .56, .50], dice: [.665, .05, .29, .56], said: [.07, .66, .86, .27] }, cd: { clue: [.055, .11, .58, .78], dice: [.68, .10, .27, .80] }, cs: { clue: [.12, .08, .76, .50], said: [.07, .66, .86, .27] }, ds: { dice: [.16, .09, .68, .36], said: [.09, .52, .82, .40] }, c: { clue: [.13, .13, .74, .74] }, d: { dice: [.10, .08, .80, .50], sign: [.10, .62, .80, .26] }, s: { said: [.10, .12, .80, .76] } }[key] || {};
}
// 骰子在那一块里：一排、一列还是三角，哪样大用哪样，转多少都碰不到
function dice(n, [x, y, w, h], W, H) {
  const { z, at } = apart(n, w * W, h * H), k = Math.min(1, W * .30 / z), cx = (x + w / 2) * W, cy = (y + h / 2) * H;
  return at.map(([p, q]) => ({ x: cx + p * k - z * k / 2, y: cy + q * k - z * k / 2, w: z * k, h: z * k }));
}

/* ---------- 画 ---------- */
const sheet = (make, w, h, D) => { const c = make(Math.max(1, Math.round(w * D)), Math.max(1, Math.round(h * D))), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); return [c, x]; };
// 影子和 print-gl.js 的 cast 一个样
function lifted(make, c, D, z) { const k = z / .636, X = .46 * k, Y = .62 * k, b = 1.5 + z * .85, m = Math.ceil((Math.max(X, Y) + b * 2.4) * D), o = make(c.width + 2 * m, c.height + 2 * m), x = o.getContext('2d'); x.shadowColor = tone.shadow(.52 / (1 + z / 46)); x.shadowBlur = b * 1.6 * D; x.shadowOffsetX = X * D; x.shadowOffsetY = Y * D; x.drawImage(c, m, m); c.width = c.height = 1; return { c: o, pad: m / D }; }
const FONT = (w, W) => (w > W * .24 ? .031 : LEAST); // 邮票大的，名字至少 11 点
// 小邮票里遇到长名字，按实有的字框缩排，避免压图或出框。普通名字沿用原来的字号。
function label(x, name, w, h, style) {
  const t = flow(x, name, w, h, style);
  if (t.h <= h && t.L.length <= style.lines) return t;
  return flow(x, name, w, h, { ...style, least: 1 });
}
// 一枚邮票：齿孔白边，里头一幅图，名字印在图下面；没有图就把名字印满。name 空就只有图
function stamp(make, W, { w, h }, D, { name, image }, held = {}) {
  const [c, x] = sheet(make, w, h, D), e = Math.min(w, h) * .085, iw = w - e * 2, ih = h - e * 2, foot = name && image ? Math.min(ih * .34, Math.max(W * FONT(w, W) * 1.35 * (iw < W * FONT(w, W) * [...name].length ? 2 : 1), ih * .21)) : 0;
  x.fillStyle = tone.stub.paper; perforated(x, w, h); x.globalCompositeOperation = 'source-over';
  if (image) {
    const a = iw, b = ih - foot, whole = image.width && b / a, r = image.height / image.width, k = Math.abs(r - whole) < .6 ? Math.max(a / image.width, b / image.height) : Math.min(a / image.width, b / image.height), p = a / k, q = b / k;
    x.save(); x.beginPath(); x.rect(e, e, a, b); x.clip(); x.fillStyle = tone.die.bed; x.fillRect(e, e, a, b); x.imageSmoothingQuality = 'high'; x.drawImage(image, e + (a - image.width * k) / 2, e + (b - image.height * k) / 2, image.width * k, image.height * k); x.globalAlpha = .5; x.fillStyle = tone.stub.wash; x.fillRect(e, e, a, b); x.restore();
    x.lineWidth = .6; x.strokeStyle = LINE(.55); x.strokeRect(e, e, a, b);
    if (name) { const t = label(x, name, iw, foot, { size: Math.min(W * .042, foot * .74), least: W * FONT(w, W), lines: 2, lead: 1.14 }); put(x, t, w / 2, h - e * .72 - foot + (foot - t.h) / 2, 'center'); }
  } else {
    // 底子都一样，画一次大家用
    if (!held.c) {
      const [b, y] = sheet(make, w, h, D); held.c = b; y.beginPath(); y.rect(e, e, iw, ih); y.clip(); y.fillStyle = tone.die.bed; y.fillRect(e, e, iw, ih); rose(y, { x: w / 2, y: h / 2, r0: w * .16, R: w * .66 }, D);
      y.strokeStyle = tone.ink; y.lineWidth = Math.max(1.4, w * .02); y.strokeRect(e, e, iw, ih); y.lineWidth = .5; y.strokeRect(e + w * .03, e + w * .03, iw - w * .06, ih - w * .06);
    }
    x.drawImage(held.c, 0, 0, w, h);
    const t = label(x, name, iw - w * .10, ih - w * .1, { size: Math.min(W * .062, iw * .34), least: W * LEAST, lines: 4, lead: 1.16 }); put(x, t, w / 2, h / 2 - t.h / 2, 'center');
  }
  return c;
}
// 没拾到的：册子上留给它的那一格，一圈断开的浅印，不写名字
function empty(make, { w, h }, D) { const [c, x] = sheet(make, w, h, D), m = w * .06; x.strokeStyle = LINE(.5); x.lineWidth = Math.max(.8, w * .012); x.setLineDash([w * .05, w * .04]); x.strokeRect(m, m, w - m * 2, h - m * 2); return c; }
// 线索的纸条：撕下来的一条横格纸，上边是撕口
function note(make, W, { w, h }, D, s, seed) {
  const [c, x] = sheet(make, w, h, D), R = random(seed), e = W * .012, q = W * .034, n = 46; x.beginPath(); x.moveTo(0, e * 1.4); for (let i = 1; i < n; i += 1) x.lineTo(w * i / n, e * (.5 + 1.5 * R())); x.lineTo(w, e); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fillStyle = tone.stub.paper; x.fill();
  const t = clip(x, s, w - q * 2.1, h - q * 1.7, { size: W * .070, least: W * LEAST * 1.12, lines: 9, font: SANS, weight: 600, lead: 1.52 }), y0 = (h - t.h) / 2 + e * .5, row = t.f * t.lead;
  x.strokeStyle = LINE(.24); x.lineWidth = .6; x.beginPath(); for (let y = y0 + row * .98 - Math.floor(y0 / row) * row; y < h - e; y += row) { if (y < e * 3) continue; x.moveTo(0, y); x.lineTo(w, y); } x.stroke(); x.strokeStyle = tone.icon(tone.tool.pad); x.beginPath(); x.moveTo(q * .62, e * 2.4); x.lineTo(q * .62, h); x.stroke();
  put(x, t, q * 1.25, y0, 'left', tone.shadow(.86)); return c;
}
// 结局那句话直接印在纸上，和站名一样的墨
function saying(x, W, H, [a, b, w, h], s) { const t = clip(x, s, w * W, h * H, { size: W * .062, least: W * LEAST, lines: 5, lead: 1.42 }); put(x, t, (a + w / 2) * W, (b + h / 2) * H - t.h / 2, 'center'); }

// 下半页只有骰子的时候，底下刻上日期和主题名
async function sign(x, W, H, [a, b, w, h], date, route, o) { const cx = (a + w / 2) * W; await etch(x, route, cx, (b + h * .30) * H, W * .085, o, undefined, w * W); await etch(x, date, cx, (b + h * .80) * H, W * .060, o, undefined, w * W); }

// 清点上半页放什么：东西 → 各站的图 → 都没有（把这一路的章缩小盖满，在 paper-seal.js）
function upper({ items, pages, line }) {
  const have = (items || []).slice(0, MOST); if (have.length) return have.map((q, i) => ({ id: `item${q.id == null ? i : q.id}`, name: q.missed ? '' : q.name || '', image: q.missed ? null : q.image || null, missed: !!q.missed })).filter((q) => q.name || q.image || q.missed);
  const seen = new Set(), out = []; [...(pages || []).flatMap((p) => [p.up, p.down]).flatMap((f) => (f ? f.stops : [])), line || {}].forEach((s) => { if (s.image && !seen.has(s.image)) { seen.add(s.image); out.push({ id: `stop${out.length}`, name: '', image: s.image }); } });
  return out.slice(0, MOST);
}
/* 备好清点的每一样：{id, kind, n, up, x, y, w, h, rot, at, z, c, pad, name, big}。骰子不在里面，它由 print-gl.js 画，这里只告诉它放哪 */
async function pack({ Z: { W, H }, make, rest, lap, S, seed }, o, dn) {
  const R = random(seed + 41), out = [], top = upper(o), clue = (o.clues || []).filter(Boolean).slice(-1)[0] || '', where = lower({ clue, dice: dn, said: o.said }), all = top.length + (clue ? 1 : 0) + dn, step = Math.min(120, SPREAD / Math.max(1, all - 1));
  const add = async (q, z, run) => { const c = lifted(make, run(S * 1.15), S * 1.15, z); out.push({ kind: 'keep', n: 0, z, at: out.length * step, ...q, ...c, big: run }); lap('清点的东西'); await rest(); };
  const at = top.length ? cells(top.length, { x: W * .05, y: H * .07, w: W * .90, h: H * .86 }, W * .022) : [];
  const held = {}; for (let i = 0; i < top.length; i += 1) { const q = at[i]; await add({ ...top[i], up: 1, ...q, rot: (R() - .5) * 3.2 }, 1.6, (D) => top[i].missed ? empty(make, q, D) : stamp(make, W, q, D, top[i], D === S * 1.15 ? held : {})); } if (held.c) held.c.width = held.c.height = 1;
  if (where.clue) { const [a, b, w, h] = where.clue, q = { x: a * W, y: b * H, w: w * W, h: h * H }; await add({ id: 'clue', name: '线索', up: 0, ...q, rot: -1.6 }, 3, (D) => note(make, W, q, D, clue, seed)); }
  return { list: out, said: where.said, sign: where.sign, dice: where.dice ? dice(dn, where.dice, W, H).map((q, i) => ({ ...q, rot: (R() - .5) * 22, at: (out.length + i) * step })) : [], bare: { up: !top.length, down: !clue && !dn && !o.said } };
}

module.exports = { cells, lower, dice, upper, pack, saying, sign, MOST };
