/* 取图和放图。不碰 wx：
   createSheets({ pool, loader, resolve, pet, tier, clock, store, still })
   pool                      几处共用的那份图，见 pool.js；不给就自己一份，下面三样只在这时用
   loader()                  给一张空图：浏览器 () => new Image()
   resolve(pet, name, tier)  给地址
   store                     给了就先下到手机里再用，几处共用，见 store.js；不给就直接用网上的地址
   make(w, h)                给一张离屏画布，图到了先在上面解开；不给就不先解
   still                     一张站着的地址，包里的直接用，线上的走 store；一张都还没到的时候画它，名字是 STILL
   keep(names) 只留这几张：没有的去取，多的不再占着，别处也不用才真放掉。
   hold(names) 另外还要留着的几张，keep 不放它们；hold([]) 不再占着。
   取不到：有 store 的，它自己已经取过三次，这一场不再要，重新进来再取；没有的重试一次，再不行 5 秒内不再试。failed() 为真。 */
const { STILL } = require('./clips.js'), { createPool } = require('./pool.js');
const AGAIN = 5000;
function createSheets(o) {
  const clock = o.clock || Date.now, pool = o.pool || createPool(o), all = new Map(), bad = new Map(); let one = null, kept = [], held = [];
  const drop = e => pool.give(e.pic, e.lost), noStill = () => { one = { pic: {}, lost: noStill }; };
  function open(name) {
    const e = { lost: () => { all.delete(name); bad.set(name, o.store || o.pool ? Infinity : clock()); } };
    all.set(name, e); e.pic = pool.take(o.resolve(o.pet, name, o.tier), e.lost);
  }
  const failed = n => { const t = bad.get(n); if (t == null) return false; if (clock() - t < AGAIN) return true; bad.delete(n); return false; };
  function still() {
    if (!o.still) return null;
    if (!one) one = { pic: pool.take(o.still, noStill, !/^http/.test(o.still)), lost: noStill };
    return one.pic.ok ? one.pic.im : null;
  }
  function tidy() {
    const names = kept.concat(held.filter(n => kept.indexOf(n) < 0));
    all.forEach((e, n) => { if (names.indexOf(n) < 0) { all.delete(n); drop(e); } });
    names.forEach(n => { if (!all.has(n) && !failed(n)) open(n); });
  }
  return {
    keep(names) { kept = names; tidy(); },
    hold(names) { held = names; tidy(); },
    ready: n => { const e = all.get(n); return !!(e && e.pic.ok); },
    get: n => { if (n === STILL) return still(); const e = all.get(n); return e && e.pic.ok ? e.pic.im : null; },
    failed, still,
    clear() { kept = held = []; all.forEach(drop); all.clear(); bad.clear(); if (one) { if (one.pic.im) drop(one); one = null; } },
    get size() { return all.size; }
  };
}
module.exports = { createSheets };
