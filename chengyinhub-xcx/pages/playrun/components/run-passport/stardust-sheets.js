// 星尘那本前面的几张纸：什么时候画、画多细、显卡里留哪几张。画法在 stardust-stop.js
// 第 i 张纸一张贴图：上半是它的背面（跨页 i+1 的上页），下半是正面（跨页 i 的下页）。第一个跨页的上页贴在封面里头，跟着第 0 张走
const { orbits } = require('./stardust-paint.js');
const { paintStop } = require('./stardust-stop.js');
const TONE = require('../../skins/passport-stardust.js');
const { freeCanvas } = require('../../core/canvas.js');

const MOST = 4;                      // 同时留在显卡里最多几张纸
const SPELL = 8;                     // 一口气最多画这么多毫秒就看一眼
const HALF = .5;                     // 开场连翻的那几下用半张的分辨率

function createSheets({ X, Z: { W, H }, k, D, pages, seed, trip, make, rest, lap }) {
  const n = pages.length, held = new Map(), beds = new Map(); let gone = false, last = Promise.resolve();
  // 画了够久才让一帧：小图一帧能画好几步，不白等
  let from = 0; const wait = async () => { if (Date.now() - from > SPELL) { await rest(); from = Date.now(); } if (gone) throw new Error('passport: 书已经收了'); };
  const sheet = (h, z) => { const c = make(Math.round(W * z), Math.round(h * z)); return [c, c.getContext('2d')]; };
  // 底下的轨道只画一次，每一面都从这里拓
  async function bed(z) {
    if (beds.has(z)) return beds.get(z); const [c, x] = sheet(H * 2, z);
    try { x.fillStyle = TONE.none; x.fillRect(0, 0, c.width, c.height); x.setTransform(z, 0, 0, z, 0, H * z); x.globalCompositeOperation = 'lighter'; await orbits(x, W, H, D, wait); } catch (e) { freeCanvas(c); throw e; }
    beds.set(z, c); lap('各站的底'); return c;
  }
  const side = (s, up) => (pages[s] ? pages[s][up ? 'up' : 'down'] : null);
  async function face(x, s, up, z, y) {
    const f = side(s, up); if (!f) return; x.save(); x.setTransform(z, 0, 0, z, 0, y * z); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.globalCompositeOperation = 'lighter';
    await paintStop(x, { W, H }, f, { seed, date: trip.date, route: trip.route, make, rest: wait, up, k: z, D, nth: nth(s, up) }); x.restore(); lap('各站'); await wait();
  }
  // 这一面头一站是第几站
  const nth = (s, up) => { let v = 0; for (let i = 0; i <= s; i += 1) for (const f of [pages[i].up, pages[i].down]) { if (i === s && (f === side(s, up))) return v; if (f && !(f.wide && f === pages[i].up)) v += f.stops.length; } return v; };
  // 这张纸上现在是哪几张图：迟到的图来了，再叫一次 load 就换上
  const pics = (i) => [side(i, false), side(i + 1, true), i ? null : side(0, true)].flatMap((f) => (f ? f.stops.map((s) => s.image || null) : []));
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const lose = (i) => { const h = held.get(i); if (!h) return; held.delete(i); X.drop(h.t); X.early[i] = null; if (h.lead) { X.drop(h.lead); X.lead = null; } };
  async function one(i, z) {
    if (gone || i < 0 || i >= n) return; const p = pics(i), was = held.get(i); if (was && was.z >= z && same(was.p, p)) return;
    while (!was && held.size >= MOST) lose([...held.keys()].sort((a, b) => Math.abs(b - i) - Math.abs(a - i))[0]);
    const b = await bed(z), out = []; let t = null, lead = null;
    try {
      const [c, x] = sheet(H * 2, z); out.push(c); x.drawImage(b, 0, 0); await face(x, i + 1, true, z, 0); await face(x, i, false, z, H); t = await X.texIn(c, wait); freeCanvas(c); await wait();
      if (!i) { const [q, y] = sheet(H, z); out.push(q); y.drawImage(b, 0, 0); await face(y, 0, true, z, 0); lead = await X.texIn(q, wait); }
    } catch (e) { [t, lead].forEach((v) => v && X.drop(v)); throw e; } finally { out.forEach(freeCanvas); }
    lose(i); held.set(i, { t, lead, z, p }); X.early[i] = t; if (lead) X.lead = lead; lap('各站上显卡');
  }
  const load = (i, z = k) => { const go = last.then(() => one(i, z)); last = go.catch(() => {}); return go; };
  return {
    load: (i) => load(i),
    drop(i) { last = last.then(() => { if (!gone) lose(i); }); },
    // 开场要翻的那几张，半张分辨率先备好；用完那张小底就放掉
    async first(list) { for (const i of list) await load(i, k * HALF); const c = beds.get(k * HALF); if (c) { freeCanvas(c); beds.delete(k * HALF); } },
    get held() { return [...held.keys()]; },
    off() { gone = true; beds.forEach(freeCanvas); beds.clear(); held.clear(); },
  };
}
// 开场翻哪几张：四张以内全翻；再多就翻第一张和最后三张
const riffled = (n) => (n <= MOST ? Array.from({ length: n }, (_, i) => i) : [0, n - 3, n - 2, n - 1]);

module.exports = { createSheets, riffled, MOST };
