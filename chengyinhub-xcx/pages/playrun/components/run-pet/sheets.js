/* 取图和放图。不碰 wx：
   createSheets({ loader, resolve, pet, tier, clock, store, still })
   loader()                  给一张空图：小程序 () => canvas.createImage()，浏览器 () => new Image()
   resolve(pet, name, tier)  给地址
   store                     给了就先下到手机里再用，几处共用，见 store.js；不给就直接用网上的地址
   take(地址, 到了)          给了（要有 store）图就从共用的那份拿，放掉只是撒手，见 pool.js
   make(w, h)                给一张离屏画布，图到了先在上面解开；不给就不先解
   still                     一张站着的地址，包里的直接用，线上的走 store；一张都还没到的时候画它，名字是 STILL
   keep(names) 只留这几张：没有的去取，多的立刻放掉。
   hold(names) 另外还要留着的几张，keep 不放它们；hold([]) 立刻放掉。
   取不到：有 store 的，它自己已经取过三次，这一场不再要，重新进来再取；没有的重试一次，再不行 5 秒内不再试。failed() 为真。 */
const { STILL } = require('./clips.js');
const AGAIN = 5000;
// 共用图只在第一次拿到时预绘。清池后同地址的新图仍要预绘，不能留住旧图。
const warmed = new WeakSet();
// 下载归全局仓库。等待期间只让它持有条目，离场时可以断开条目到组件的引用。
const deliver = e => path => {
  const use = e.use;
  e.use = null;
  if (use) use(path);
};
function pending(e, download, use) {
  e.use = use;
  download.then(deliver(e));
}
function createSheets(o) {
  const clock = o.clock || Date.now, all = new Map(), bad = new Map(); let one = null, kept = [], held = [];
  /* 画一个点，逼它现在就解开，不留到换动作那一格 */
  let dot = null;
  const thaw = im => {
    if (!o.make || warmed.has(im)) return;
    try {
      dot = dot || o.make(1, 1).getContext('2d');
      dot.drawImage(im, 0, 0, 1, 1, 0, 0, 1, 1);
      if (o.take) warmed.add(im);
    } catch (e) { /* 解不开就到时候再说 */ }
  };
  const drop = e => {
    e.use = null;
    if (typeof e.cancel === 'function') e.cancel();
    e.cancel = null;
    if (!o.take) { e.im.onload = e.im.onerror = null; e.im.src = ''; }
    e.im = null;
  };
  const lose = e => { drop(e); all.delete(e.name); bad.set(e.name, o.store ? Infinity : clock()); };
  function open(e) {
    if (require('../../../../utils/t9').is('F')) { all.delete(e.name); bad.set(e.name, Infinity); return; }
    const im = e.im = o.take ? {} : o.loader(), url = o.resolve(o.pet, e.name, o.tier);
    im.onload = () => { if (e.im === im) { thaw(im); e.ok = true; } };   // 先解开再说「到了」：旧的那张放到这一刻才换
    im.onerror = () => {
      if (e.im !== im) return; if (o.store) o.store.forget(url); if (e.tried) return lose(e);
      drop(e); e.tried = true; open(e);
    };
    if (!o.store) { im.src = url; return; }
    pending(e, o.store.get(url), p => {
      if (e.im !== im) return;
      if (!p) return lose(e);
      if (!o.take) { im.src = p; return; }
      e.cancel = o.take(p, got => {
        if (e.im !== im) return;
        if (!got) { im.onerror(); return; }
        e.im = got; thaw(got); e.ok = true;
      }, true);
    });
  }
  const failed = n => { const t = bad.get(n); if (t == null) return false; if (clock() - t < AGAIN) return true; bad.delete(n); return false; };
  function still() {
    if (!o.still) return null;
    if (!one && o.take) {   // 站着的这张也从共用的那份拿
      const q = one = { im: null, ok: false }, use = p => { if (p && one === q) q.cancel = o.take(p, im => { if (one === q && im) { q.im = im; q.ok = true; } }, true); };
      if (/^http/.test(o.still)) pending(q, o.store.get(o.still), use); else use(o.still);
    }
    if (!one) {
      const im = o.loader(); if (!im) return null; one = { im, ok: false }; im.onload = () => { if (one && one.im === im) one.ok = true; };
      if (o.store && /^http/.test(o.still)) pending(one, o.store.get(o.still), p => { if (p && one && one.im === im) im.src = p; }); else im.src = o.still;
    }
    return one.ok ? one.im : null;
  }
  function tidy() {
    const names = kept.concat(held.filter(n => kept.indexOf(n) < 0));
    all.forEach((e, n) => { if (names.indexOf(n) < 0) { all.delete(n); drop(e); } });
    names.forEach(n => { if (!all.has(n) && !failed(n)) { const e = { name: n, ok: false, tried: false, im: null }; all.set(n, e); open(e); } });
  }
  return {
    keep(names) { kept = names; tidy(); },
    hold(names) { held = names; tidy(); },
    ready: n => { const e = all.get(n); return !!(e && e.ok); },
    get: n => { if (n === STILL) return still(); const e = all.get(n); return e && e.ok ? e.im : null; },
    failed, still,
    clear() { dot = null; kept = held = []; all.forEach(drop); all.clear(); bad.clear(); if (one) { drop(one); one = null; } },
    get size() { return all.size; }
  };
}
module.exports = { createSheets };
