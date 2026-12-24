// 护照各站和背包的图。原图解开一张几十兆，取到就缩成一小张画布、马上放掉原图；一次最多同时取两张。
// want(一串地址, 边长)：前一张取不到就取后一张。get(地址) 回缩好的，没到就是 null。more() 每多一张叫一次
const { createAssets } = require('../../core/assets.js');
const { freeCanvas } = require('../../core/canvas.js');
const SIDE = 640, AT_ONCE = 2;

function createPics({ canvas, make, rest, more = () => {}, wait = 4000 }) {
  const assets = createAssets({ canvas, base: '', limit: AT_ONCE, wait }), kept = new Map(), queue = [];
  let busy = 0, off = false;
  function put(url, im, side = SIDE) {
    if (off || kept.get(url) || !im || !(im.width > 0)) return;
    const k = Math.min(1, side / Math.max(im.width, im.height)), c = make(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    kept.set(url, c);
  }
  async function one({ urls, side }) {
    for (const url of urls) {
      if (off || kept.get(url)) break;
      if (kept.has(url)) continue; // 取过，没取到
      const im = await assets.image(url);
      if (off) break;
      if (im) { await rest(); put(url, im, side); assets.drop(url); if (kept.get(url)) { more(); break; } }
      kept.set(url, null);
    }
  }
  function next() {
    while (!off && busy < AT_ONCE && queue.length) { busy += 1; const q = queue.shift(); one(q).catch(() => {}).then(() => { busy -= 1; q.done(); next(); }); }
  }
  return {
    put, get: (url) => kept.get(url) || null,
    want(urls, side) { return new Promise((done) => { if (off || !urls.length) { done(); return; } queue.push({ urls, side, done }); next(); }); },
    get done() { return !busy && !queue.length; },
    // 画到一半走了，读着的也一起放
    off() { off = true; queue.splice(0).forEach((q) => q.done()); assets.free(); kept.forEach((c) => freeCanvas(c)); kept.clear(); },
  };
}

module.exports = { createPics };
