// 护照上点到的是哪一样、它的正反两面长什么样。背面只写手上有的：在哪一站、哪天、怎么来的；没有的那一行不写。
// at(o, x, y) 回点到的那一样，没点到是 null；make(那一样, o) 回 hold.js 要的 thing。只碰画布，不碰 wx。
// o：{look, book, content 书的数据, trip, pet 宠物的名字, at 摊开的是第几个跨页, end 清点是第几个, sw, sh, image(地址) 读好的照片, make, rest}
const { LIFT, RAD, SEAL, HEX, fat, SANS, paw, pose, fold, random, seedOf } = require('./kit.js');
const { boxes } = require('./photos.js');
const { draw: seal } = require('./stamp.js');
const TONE = require('./skins/held.js');
const N = 1024, M = .04, FINGER = 22, IN = 1 - M * 2;   // 图见方多少；四边空出几成；手指碰得到的地方至少 44 见方
const INK = { cyber: () => require('./skins/passport-cyber.js').ink, paper: () => require('./skins/passport-paper.js').ink, survival: () => require('./skins/passport-survival.js').red, stardust: () => require('./skins/passport-stardust.js').silver(1) };
const free = (c) => { c.width = c.height = 1; };
const day = (stop) => [stop.day, stop.time].filter(Boolean).join(' ');

// 页上这一样在屏上的哪里：正中、宽高、歪多少
function place({ book: { Z, F }, sw, sh }, q) {
  const P = pose(1, 0, Z), A = LIFT * RAD, on = (x, v) => { const p = P.go(q.up ? fold(x, v, 0, A) : [x, v, 0], F.s); return [p[0] + F.open[0] + sw / 2, p[1] + F.open[1] + sh / 2]; };
  const r = (q.up ? -1 : 1) * (q.rz || 0) * RAD, c = Math.cos(r), s = Math.sin(r), m = on(q.x, q.y), e = on(q.x + q.w / 2 * c, q.y + q.w / 2 * s), g = on(q.x - q.h / 2 * s, q.y + q.h / 2 * c);
  return { x: m[0], y: m[1], w: 2 * Math.hypot(e[0] - m[0], e[1] - m[1]), h: 2 * Math.hypot(g[0] - m[0], g[1] - m[1]), rz: Math.atan2(e[1] - m[1], e[0] - m[0]) };
}

function itemFacts(trip, it) {
  if (!it || it.missed) return null;
  const src = trip.items.find((v) => v.id === it.id) || {};
  const stop = src.at && trip.stops.find((s) => s.name.startsWith(src.at));
  return [it.name || '道具', stop ? stop.name : src.at, stop ? day(stop) : '', '路上得到的'];
}

const FROM = ['开局掷的', '路上掷的', '结尾掷的'];
// 书自己登记的那几样（清点的东西、骰子、线索）：背面写什么。认不出的、没拾到的回 null
function known({ content, trip, look }, q) {
  const [, kind, n] = /^([a-z]+)-?(\d*)/.exec(q.id) || [], i = Number(n), end = [trip.route, trip.date];
  // 纸本用物品本身的编号（可能是字母），另外三套用当前页内的下标。
  if (look === 'paper' && q.id.startsWith('item')) {
    const it = content.items.find((v) => q.id === 'item' + v.id);
    if (it) return itemFacts(trip, it);
  }
  if (kind === 'item') return itemFacts(trip, content.items[i]);
  if (kind === 'stop') { const seen = new Set(), pics = content.pages.flatMap((p) => p.up.stops.concat(p.up.wide ? [] : p.down.stops)).concat(content.line || []).filter((s) => s.image && !seen.has(s.image) && seen.add(s.image)), s = trip.stops.find((v) => v.name === q.name) || (pics[i] && (pics[i].name ? trip.stops.find((v) => v.name === pics[i].name) : trip.stops[trip.stops.length - 1])); return s ? [s.name, day(s), trip.route] : null; }
  if (kind === 'die') { const d = trip.dice[i]; return d ? [`${d.n} 点`, trip.dice.length === 3 ? FROM[i] : '', ...end] : null; }
  if (kind === 'clue' || kind === 'note') return ['线索', trip.route, content.clues.length ? '路上得到的' : ''];
  return kind === 'said' ? ['结局', ...end] : null;
}

// 摊开的这一页上能拿的
function list(o) {
  const { book, content, trip, at, end, look } = o, { Z } = book, { W, H } = Z, n = book.sheets || 0, station = at < n ? content.pages[at] : at === n ? content.here : null, out = [];
  const shot = (url) => { const s = trip.stops.find((v) => v.pics.some((p) => p.mine && p.url === url)); return s ? [s.name, day(s), '自己拍的'] : [trip.route, '自己拍的']; };
  const spot = (f, up) => (f.spots || []).map((s, i) => {
    if (s.kind !== 'seal') { const a = s.w * .09, b = s.h * .10; s = { ...s, x: s.x - a, y: s.y - b, w: s.w + a * 2, h: s.h + b * 2 }; } // 四边留点纸，名字不贴边
    const v = s.y + s.h / 2, base = { ...s, id: `${s.kind}${i}`, up, x: s.x + s.w / 2 - W / 2, y: up ? H - v : v, z: 1, box: s };
    if (f.kind === 'bag') return { ...base, kind: 'item', facts: itemFacts(trip, s.q) };
    if (s.kind !== 'seal') { const one = f.data[s.kind === 'badge' ? 'badges' : 'cards']; return { ...base, facts: [s.q.name || (one[i] || one[0] || {}).name || trip.route, trip.route, s.kind === 'badge' ? '徽章' : '拍成的卡'] }; }
    const q = f.stops[i], t = q && trip.stops.find((k) => k.name === q.name && k.time === q.time); return t && { ...base, facts: [t.name, day(t), '走到这一站盖的'] };
  }).filter(Boolean);
  const faces = (p) => [[p.up, true], [p.down, false]].forEach(([f, up]) => {
    out.push(...spot(f, up)); if (!f.stops) return;
    boxes(look, f, up).forEach(([l, t, w, h], i) => { const s = f.stops[i]; if (s.mine && s.url) out.push({ id: `photo${i}`, kind: 'photo', url: s.url, up, x: (l + w / 2 - .5) * W, y: (up ? 1 - t - h / 2 : t + h / 2) * H, w: w * W, h: h * H, z: 0, facts: shot(s.url) }); });
  });
  if (station) { faces(station); return out; }
  if (at === n) {
    const last = trip.stops[trip.stops.length - 1], d = SEAL.r * 2.08 * W;
    if (last) out.push({ id: 'seal', kind: 'seal', round: true, last, up: false, x: (SEAL.x - .5) * W, y: SEAL.y * H, w: d, h: d, z: 0, facts: [last.name, day(last), '最后一站盖的'] });
    book.things.forEach((q) => { const p = /^photo-?(\d)/.exec(q.id), url = p && (trip.photos[Number(p[1])] || {}).url; if (url) out.push({ ...q, up: true, kind: 'photo', url, facts: shot(url), hide: q.id }); if (q.id === 'sticker') out.push({ ...q, up: true, kind: 'thing', facts: [o.pet, trip.route], hide: q.id }); });
    return out;
  }
  if (at === end) { book.things.forEach((q) => { if (/^(photo|sticker)/.test(q.id)) return; const facts = known(o, q); if (facts) out.push({ ...q, up: !!q.up, kind: 'thing', facts, hide: q.id }); }); return out; }
  const tail = content.tail[at - n - 1]; if (tail) faces(tail); return out;
}
// 挨着的几样归中心最近的那一样，压在上面的先算
function pick(o, x, y) {
  let best = null;
  list(o).forEach((q) => { const b = place(o, q), t = -b.rz, dx = x - b.x, dy = y - b.y, u = Math.abs(dx * Math.cos(t) - dy * Math.sin(t)), v = Math.abs(dx * Math.sin(t) + dy * Math.cos(t)), hw = Math.max(FINGER, b.w / 2), hh = Math.max(FINGER, b.h / 2); if (u > hw || v > hh) return; const z = Math.max(u / hw, v / hh) - (q.z || 0) * 9; if (!best || z < best.d) best = { d: z, q: { ...q, from: b } }; });
  return best && best.q;
}

/* ---------- 正面 ---------- */
const round = (x, w, h, r) => { x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath(); };
// 这一样的底：章和骰子是它自己的形状，别的是圆角的一张
function shape(x, q) { if (q.round) { x.beginPath(); x.arc(q.w / 2, q.h / 2, q.w / 2, 0, Math.PI * 2); } else if (/^die/.test(q.id)) { x.beginPath(); HEX.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](q.w * (.5 + a * .5), q.h * (.5 + b * .5))); x.closePath(); } else round(x, q.w, q.h, Math.min(q.w, q.h) * .08); }
// 星尘：红银、绿金、蓝云母，照灯下看见的颜色上一遍
async function tinted(x, rest) { const { base, silver, gold, mica } = TONE.foil, step = N / 4; for (let y = 0; y < N; y += step) { const im = x.getImageData(0, y, N, step), d = im.data; for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255 * .5; for (let k = 0; k < 3; k += 1) d[i + k] = Math.min(255, ((base[k] * (1 - b) + mica[k] * b) * (1 - r) + silver[k] * r) * (1 - g) + gold[k] * g); } x.putImageData(im, 0, y); await rest(); } }
async function printed(q, o) {
  const { look, make, rest, trip } = o, c = make(N, N), x = c.getContext('2d'), kx = N * IN / q.w, ky = N * IN / q.h, on = () => x.setTransform(kx, 0, 0, ky, N * M, N * M), [a, b] = TONE.sheet[look], g = (on(), x.createLinearGradient(0, 0, q.w, q.h)); g.addColorStop(0, a); g.addColorStop(1, b);
  x.save(); shape(x, q); x.fillStyle = g; x.fill(); x.clip();
  if (q.paint) { // 墨另画一张再盖上来：画的时候会擦，别把底擦穿了
    const i = make(N, N), y = i.getContext('2d'); if (look === 'stardust') { y.fillStyle = a; y.fillRect(0, 0, N, N); y.globalCompositeOperation = 'lighter'; } y.setTransform(kx, 0, 0, ky, N * M - q.box.x * kx, N * M - q.box.y * ky);
    try { await q.paint(y, { k: Math.min(8, Math.max(kx, ky)), make, rest }); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(i, 0, 0); } finally { free(i); }
  } else {
    const s = make(720, 720); await seal(s, { stop: q.last.time || '', name: q.last.name, date: trip.date, route: trip.route, ink: INK[look](), seed: seedOf(trip.serial) }, rest); const e = q.w * .02; x.drawImage(s, e, e, q.w - e * 2, q.h - e * 2); free(s);
  }
  x.restore(); x.setTransform(1, 0, 0, 1, 0, 0); if (look === 'stardust') await tinted(x, rest); return c;
}
async function thing(q, o) {
  const got = await o.book.lift(q.id); if (!got) return null; const c = o.make(N, N), x = c.getContext('2d'); if (/^(die|said)/.test(q.id)) { x.setTransform(N * IN / q.w, 0, 0, N * IN / q.h, N * M, N * M); shape(x, q); x.fillStyle = o.look === 'stardust' ? `rgb(${TONE.foil.base})` : TONE.sheet[o.look][0]; x.fill(); x.setTransform(1, 0, 0, 1, 0, 0); }
  const e = /^die/.test(q.id) ? N * .05 : 0; x.imageSmoothingQuality = 'high'; x.drawImage(got.canvas, N * M + e, N * M + e, N * IN - e * 2, N * IN - e * 2); free(got.canvas); return c;
}
const whole = (im, make) => { const c = make(N, N), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, N, N); return c; };

/* ---------- 背面 ---------- */
function back(look, facts, w, h, seed, make) {
  const B = TONE.back[look], cw = 900, ch = Math.round(Math.min(1600, 900 * h / w)), c = make(cw, ch), x = c.getContext('2d'), r = random(seed), g = x.createLinearGradient(0, 0, cw, ch), U = Math.min(cw, ch * 1.25); B.p.forEach(([a, s]) => g.addColorStop(a, s)); x.fillStyle = g; x.fillRect(0, 0, cw, ch);
  if (B.brushed) { x.lineWidth = Math.max(1, ch / 700); for (let y = 0; y < ch; y += ch / 420) { x.strokeStyle = TONE.line[r() < .5 ? 0 : 1]; x.beginPath(); x.moveTo(0, y); x.lineTo(cw, y); x.stroke(); } } else for (let i = 0; i < 900; i += 1) { x.fillStyle = TONE.speck(r() * .09); x.fillRect(r() * cw, r() * ch, 1 + r() * cw / 60, Math.max(1, ch / 500)); }
  const [name, ...all] = facts.filter(Boolean), flat = ch < cw * .5, rows = flat && all.length ? [all.join('  ')] : all, size = Math.min(flat ? ch * .30 : U * .13, cw * .70 / Math.max(2, [...name].length)), small = Math.min(flat ? ch * .18 : U * .078, ...rows.map((t) => cw * .74 / Math.max(1, [...t].length * .8))), tall = size + rows.length * small * 1.6; let y = (ch - tall) / 2 + size * .86 - U * .02;
  x.fillStyle = B.ink; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `900 ${size}px ${fat}`; x.fillText(name, cw / 2, y); x.font = `500 ${small}px ${SANS}`; rows.forEach((t) => { y += small * 1.6; x.fillText(t, cw / 2, y); }); if (ch - y > U * .17) paw(x, cw / 2, Math.min(ch - U * .13, y + U * .12), U * .032); return c;
}

/* 拿起来要的一份。照片露全；别的四边空出 M，背面照正面的边裁，翻过来对得上 */
async function made(q, o) {
  const { look, make, rest } = o, G = TONE.gloss[look], under = o.print; let front, w = q.w, h = q.h, win = null, rim = null, from = q.from; const photo = q.kind === 'photo';
  if (photo) { const im = o.image(q.url); if (!im) return null; const a = im.width / im.height, b = from.w / from.h, e = .03; front = whole(im, make); w = 100 * Math.max(1, a); h = w / a; win = [Math.min(1, b / a), Math.min(1, a / b)]; const m = e * Math.min(w, h); w += m * 2; h += m * 2; rim = [m / w, m / h]; } else front = q.kind === 'thing' ? await thing(q, o) : await printed(q, o);
  if (!front) return null; await rest();
  const plain = back(look, q.facts, w, h, seedOf(q.facts.join('')), make); let rear = make(N, N); const x = rear.getContext('2d'), m = photo ? 0 : N * M; x.drawImage(plain, m, m, N - m * 2, N - m * 2); free(plain); if (!photo) { x.globalCompositeOperation = 'destination-in'; x.setTransform(-1, 0, 0, 1, N, 0); x.drawImage(front, 0, 0); } await rest();
  if (!photo) { from = { ...from, w: from.w / IN, h: from.h / IN }; w /= IN; h /= IN; }
  const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
  return { from, gloss: G, print: { c: rgb(under[q.up ? 0 : 1]), a: q.hide ? .18 : photo ? .55 : .8 }, thing: { front, back: rear, w, h, win, rim, rimC: rgb(look === 'cyber' ? TONE.rimCity : TONE.rim) }, free() { [front, rear].forEach(free); rear = null; } };
}

module.exports = { list, place, pick, made, whole };
