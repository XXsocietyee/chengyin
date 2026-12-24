// 星尘那本前面的几张纸：什么时候画、画多细、显卡里留哪几张。画法在 stardust-stop.js
// 一个跨页一张贴图，上半是上页，下半是下页。第一个跨页的上页贴在封面里头
const { orbits } = require('./stardust-paint.js');
const { paintStop } = require('./stardust-stop.js');
const TONE = require('../../skins/passport-stardust.js');
const { freeCanvas } = require('../../core/canvas.js');

const MOST = 4;                      // 同时留在显卡里最多几个跨页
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
  // 这一面头一站是第几站
  const count = (f) => (f ? f.stops.length : 0), nth = (s, up) => pages.slice(0, s).reduce((v, p) => v + (p.up.wide ? 1 : count(p.up) + count(p.down)), 0) + (up || pages[s].up.wide ? 0 : count(pages[s].up));
  async function face(x, s, up, z) {
    const f = pages[s][up ? 'up' : 'down']; if (!f) return; x.save(); x.setTransform(z, 0, 0, z, 0, up ? 0 : H * z); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.globalCompositeOperation = 'lighter';
    await paintStop(x, { W, H }, f, { seed, date: trip.date, route: trip.route, make, rest: wait, up, k: z, D, nth: nth(s, up) }); x.restore(); lap('各站'); await wait();
  }
  // 这一跨页上现在是哪几张图：迟到的图来了，再叫一次 load 就换上；没换的不重画
  const pics = (s) => [pages[s].up, pages[s].down].flatMap((f) => (f ? f.stops.map((q) => q.image || null) : [])), same = (a, b) => a.every((v, i) => v === b[i]);
  const lose = (s) => { const h = held.get(s); if (!h) return; held.delete(s); X.drop(h.t); X.early[s] = null; };
  async function one(s, z) {
    if (gone || s < 0 || s >= n) return; const p = pics(s), was = held.get(s); if (was && was.z >= z && same(was.p, p)) return;
    const far = [...held.keys()].filter((q) => q !== s).sort((a, b) => Math.abs(b - s) - Math.abs(a - s)); while (held.size >= MOST) lose(far.shift()); // 换画的时候新旧两张都算
    const b = await bed(z), [c, x] = sheet(H * 2, z); let t = null;
    try { x.drawImage(b, 0, 0); await face(x, s, true, z); await face(x, s, false, z); t = await X.texIn(c, wait); await wait(); } catch (e) { if (t) X.drop(t); throw e; } finally { freeCanvas(c); }
    lose(s); held.set(s, { t, z, p }); X.early[s] = t; lap('各站上显卡');
  }
  const load = (s, z = k) => { const go = last.then(() => one(s, z)); last = go.catch(() => {}); return go; };
  return {
    load: (s) => load(s),
    drop(s) { if (!gone) lose(s); },
    // 开场翻得到的那几个跨页，半张分辨率先备好；四个以内全翻，再多就是第一个和最后三个。用完那张小底就放掉
    async first() { const list = pages.map((_, i) => i).filter((i) => !i || i > n - MOST); for (const s of list) await load(s, k * HALF); const c = beds.get(k * HALF); if (c) { freeCanvas(c); beds.delete(k * HALF); } },
    get held() { return [...held.keys()]; },
    off() { gone = true; beds.forEach(freeCanvas); beds.clear(); held.clear(); },
  };
}

module.exports = { createSheets, MOST };
