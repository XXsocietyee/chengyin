/* 取图和放图。不碰 wx：
   createSheets({ loader, resolve, pet, tier, clock })
   loader()                  给一张空图：小程序 () => canvas.createImage()，浏览器 () => new Image()
   resolve(pet, name, tier)  给地址
   keep(names) 只留这几张：没有的去取，多的立刻放掉。取不到重试一次，再不行 5 秒内不再试，failed() 为真。 */
const AGAIN = 5000;
function createSheets(o) {
  const clock = o.clock || Date.now, all = new Map(), bad = new Map();
  const drop = e => { e.im.onload = e.im.onerror = null; e.im.src = ''; e.im = null; };
  function open(e) {
    const im = e.im = o.loader();
    im.onload = () => { if (e.im === im) e.ok = true; };
    im.onerror = () => {
      if (e.im !== im) return; drop(e);
      if (!e.tried) { e.tried = true; return open(e); }
      all.delete(e.name); bad.set(e.name, clock());
    };
    im.src = o.resolve(o.pet, e.name, o.tier);
  }
  const failed = n => { const t = bad.get(n); if (t == null) return false; if (clock() - t < AGAIN) return true; bad.delete(n); return false; };
  return {
    keep(names) {
      all.forEach((e, n) => { if (names.indexOf(n) < 0) { all.delete(n); drop(e); } });
      names.forEach(n => { if (!all.has(n) && !failed(n)) { const e = { name: n, ok: false, tried: false, im: null }; all.set(n, e); open(e); } });
    },
    ready: n => { const e = all.get(n); return !!(e && e.ok); },
    get: n => { const e = all.get(n); return e && e.ok ? e.im : null; },
    failed,
    clear() { all.forEach(drop); all.clear(); bad.clear(); },
    get size() { return all.size; }
  };
}
module.exports = { createSheets };
