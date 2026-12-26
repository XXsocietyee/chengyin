// 盖章后面那几个跨页（得到的、数、路线卡）的平画法：纯底加大字。平页那一套用它。
// paintTail(x, {W, H}, face, up, ink)：画一面，up 真是上页。face = {kind, side, data}，side 是 wide 时上下两页是同一样东西。只画字和图，不碰底、不碰 wx
const { fat } = require('./kit.js');
const { seat } = require('./route-seat.js');
const { shade } = require('./skins/passport.js');

const L = .06, SMALL = .044; // 都是页宽的倍数
const many = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const time = (m) => { const n = Math.round(m), h = Math.floor(n / 60), r = n % 60; return [h ? `${h} 小时` : '', r || !h ? `${r} 分` : ''].filter(Boolean).join(' '); };
const far = (km) => `${km >= 10 ? Math.round(km * 10) / 10 : Math.round(km * 100) / 100} 公里`;
const less = (d) => { const has = (k) => d[k] !== undefined; return [has('steps') && `${many(d.steps)} 步`, has('score') && `解谜 ${many(d.score)}`, has('best') && `最佳 ${many(d.best)}`, has('hp') && `HP ${d.hp}`, has('stamina') && `体力 ${d.stamina}`, has('luck') && `幸运 ${d.luck}`].filter(Boolean); };
// 一格里放一句，能多大就多大，不折行
function word(x, s, b, most, W, mid) {
  if (!s) return; x.font = `900 100px ${fat}`; const f = Math.max(Math.min(W * .02, b.w / Math.max(1, [...s].length)), Math.min(most, b.h * .8, b.w * 100 / Math.max(1, x.measureText(s).width)));
  x.font = `900 ${f}px ${fat}`; x.textBaseline = 'middle'; x.textAlign = mid ? 'center' : 'left'; x.fillText(s, mid ? b.x + b.w / 2 : b.x, b.y + b.h / 2);
}
// 几句平分一面：一行放 c 句
function cells(x, list, b, c, most, W, draw) {
  const r = Math.ceil(list.length / c), h = b.h / r;
  list.forEach((s, i) => { const j = Math.floor(i / c), here = j === r - 1 ? list.length - j * c : c, w = b.w / here, q = { x: b.x + (i % c) * w + W * .01, y: b.y + j * h, w: w - W * .02, h }; if (draw) draw(s, q); else word(x, s, q, most, W, true); });
}
function sum(x, { W, H }, { side, data: d }, up) {
  const b = { x: W * L, y: H * .08, w: W * (1 - 2 * L), h: H * .84 }, walk = [d.minutes !== undefined && time(d.minutes), d.done && (d.total ? `${d.done} / ${d.total} 站` : `${d.done} 站`)].filter(Boolean), head = d.km === undefined ? walk.shift() : far(d.km);
  if (side === 'wide') { if (up) word(x, head, b, W * .24, W, true); else if (walk.length) cells(x, walk, b, 1, W * .15, W); return; }
  if (up) { word(x, head, { ...b, h: walk.length ? b.h * .62 : b.h }, W * .2, W, true); if (walk.length) cells(x, walk, { ...b, y: b.y + b.h * .64, h: b.h * .36 }, walk.length, W * .075, W); return; }
  const list = less(d);
  cells(x, list, b, list.length > 3 ? 2 : 1, W * .1, W);
}
function got(x, { W, H }, { side, data: d }, up) {
  const b = { x: W * L, y: H * .08, w: W * (1 - 2 * L), h: H * .84 }, wide = side === 'wide', all = d.badges.concat(d.cards), rows = all.length ? all : d.rewards, n = Math.ceil(rows.length / 2), part = !wide || (rows.length < 2 && up) ? rows : up ? rows.slice(0, n) : rows.slice(n), say = d.badges.length && up ? `徽章 ${d.badgeGot}${d.badgeTotal ? ` / ${d.badgeTotal}` : ''}` : '';
  if (!part.length) { word(x, say || rows[0].name || '', b, W * .1, W, true); return; }
  if (say) { word(x, say, { ...b, h: b.h * .2 }, W * .06, W, true); b.y += b.h * .24; b.h *= .76; }
  cells(x, part, b, all.length ? Math.min(3, part.length) : part.length > 2 ? 2 : 1, 0, W, (q, c) => {
    if (q.image) { const h = q.name ? c.h * .72 : c.h * .94, k = Math.min(c.w / q.image.width, h / q.image.height), w = q.image.width * k, z = q.image.height * k; x.drawImage(q.image, c.x + (c.w - w) / 2, c.y + (h - z) / 2, w, z); word(x, q.name, { ...c, y: c.y + h, h: c.h - h }, W * .045, W, true); return; }
    if (all.length) { word(x, q.name, c, W * .08, W, true); return; }
    word(x, q.name, { ...c, h: c.h * .62 }, W * .08, W, true); word(x, q.taken ? '已领' : '没领', { ...c, y: c.y + c.h * .58, h: c.h * .36 }, W * .05, W, true);
  });
}
// 图铺满上下两页，那一句压在最下面
function card(x, { W, H }, { data: d }, up) {
  const im = d.image, k = Math.max(W / im.width, 2 * H / im.height), w = im.width * k, h = im.height * k, s = d.said || d.title, rows = s ? Math.max(1, Math.min(3, Math.ceil([...s].length * SMALL / .92))) : 0; x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
  if (im.spots) { const E = W * .014, q = seat(im, { x: 0, y: 0, w: W, h: 2 * H - (rows ? W * (.05 + rows * .07) : 0) }, H, { side: E, top: E, bottom: E }, W * .008), { from: f } = q; x.fillStyle = shade(.62); x.fillRect(0, 0, W, H); x.drawImage(im, f.x, f.y, f.w, f.h, q.x, q.y - (up ? 0 : H), q.w, q.h); } else x.drawImage(im, (W - w) / 2, H - h / 2 - (up ? 0 : H), w, h);
  if (!up && s) { const a = [...s], w = W * .92, n = rows, b = { x: W * .04, y: H - W * (.02 + n * .07), w, h: W * n * .07 }, m = Math.ceil(a.length / n); x.fillStyle = shade(.62); x.fillRect(0, b.y - W * .02, W, H); x.fillStyle = '#fff'; for (let i = 0; i < n; i += 1) word(x, a.slice(i * m, i * m + m).join(''), { ...b, y: b.y + i * b.h / n, h: b.h / n }, W * .05, W); } // ds-ok: 压在图上
  x.restore();
}
// 没走到的站：空的章圈，外圈实、里圈虚。上半两个下半两个，只有一个就在中缝上
function blank(x, { W, H }, { data: { n } }, up, ink) {
  const R = Math.min(W * .2, H * .36), top = n === 1 ? 1 : Math.ceil(n / 2), m = up ? top : n - top, L = n === 1 ? [[W / 2, up ? H : 0]] : m === 1 ? [[W / 2, H / 2]] : [[W * .27, H / 2], [W * .73, H / 2]], ring = (a, b, r, w, k) => { x.lineWidth = w; const s = Math.PI * 2 / k; for (let i = 0; i < k; i += 1) { x.beginPath(); x.arc(a, b, r, i * s, (i + (k > 1 ? .55 : 1)) * s); x.stroke(); } };
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.strokeStyle = ink || x.fillStyle; x.globalAlpha = .55; L.forEach(([a, b]) => { ring(a, b, R, W * .006, 1); ring(a, b, R * .86, W * .004, 44); }); x.restore();
}
function paintTail(x, Z, face, up, ink) { x.fillStyle = ink; ({ sum, got, card, blank })[face.kind](x, Z, face, up, ink); }

// 读屏念的
function sayTail({ kind, data: d }) {
  if (kind === 'bag') return d.items.filter((q) => !q.missed).map((q) => q.name || '道具').join('、') || '未拾取';
  if (kind === 'blank') return `还有 ${d.n} 站没到`;
  if (kind === 'card') return d.said || d.title || '走过的路线';
  if (kind === 'sum') return [d.km !== undefined && far(d.km), d.minutes !== undefined && time(d.minutes), ...less(d)].filter(Boolean).join('，');
  return d.badges.concat(d.cards).map((q) => q.name).concat(d.rewards.map((q) => `${q.name} ${q.taken ? '已领' : '没领'}`)).filter(Boolean).join('，');
}

// 四本各有自己的画法（<套>-sum.js）：把一面交给它。o 同那一套画各站的，up 真是上页，wide 的两面各画一次
const onto = ({ paintSum, paintGot, paintCard }, ink) => (x, { W, H }, f, up, o) => {
  if (f.kind === 'blank') return blank(x, { W, H }, f, !!up, ink);
  const opts = { ...o, x, W, H, up: !!up };
  if (f.kind === 'bag') {
    // 借用各套整跨页的卡格。浅印没有名字、图片、触点，也不进奖励统计。
    const trace = (c) => {
      const w = Math.min(c.w, c.h * .74) * .9, h = w / .74;
      x.save(); x.strokeStyle = ink; x.globalAlpha = .4; x.lineWidth = W * .003;
      x.setLineDash([W * .012, W * .009]); x.strokeRect(c.x + (c.w - w) / 2, c.y + (c.h - h) / 2, w, h); x.restore();
    };
    return paintGot('wide', { cards: f.data.items }, { ...opts, trace });
  }
  return ({ sum: paintSum, got: paintGot, card: paintCard })[f.kind](f.side, f.data, opts);
};
// 印在这一面上的章、徽章、卡各在哪，给「拿起来看」用（pick.js）：画的人每画一枚叫一次 note({kind, q, x, y, w, h, paint})，数是这一面里的页面像素；paint(画笔, {k, make, rest}) 在同一处照样再画一枚。重画一遍就重记
const noted = (f) => { f.spots = []; return (q) => { f.spots.push(q); }; };
// 一面里用到的图，读好的；拿来认图换过没有
const shown = (f) => (f.stops ? f.stops.map((s) => s.image) : f.kind === 'blank' ? [] : f.kind === 'bag' ? f.data.items.map((q) => q.image) : f.kind === 'got' ? f.data.badges.concat(f.data.cards).map((q) => q.image) : [f.data.image]).map((v) => v || null);

module.exports = { onto, noted, shown, paintTail, sayTail };
