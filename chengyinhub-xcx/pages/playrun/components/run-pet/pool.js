/* 宠物的图整个小程序只读一份，故事角落、做题、掷骰、宠物模式共用。清空 src 在安卓上还不干净，读一次涨一次，所以少读。
   createPool({ loader, store, make })
   take(地址, 取不到时叫谁, 直接用)  要一张：没有就去取，已经有的只多记一处在用。给 { im, ok }，到了 ok 才为真
   give(那张, 取不到时叫谁)          这一处不用了。没有别处在用、也不在留着的名单里，才放掉
   stay(地址们)                      没人用也留着的几张：换宠物时换掉，旧的没人用就放
   low()                             内存吃紧：没人用的全放，正在画的不动
   取不到：有 store 的，它自己取过三次；图坏了忘掉重取一次，再不行告诉所有在等的。重取和忘掉都只做一次。 */
const { petArt } = require('../../skins/assets-manifest.js'), { idOf } = require('./pets.js'), { store } = require('./store.js');
function createPool(o) {
  const all = new Map(); let keep = [], dot = null;
  /* 画一个点，逼它现在就解开，不留到换动作那一格 */
  const thaw = im => { if (!o.make) return; try { dot = dot || o.make(1, 1).getContext('2d'); dot.drawImage(im, 0, 0, 1, 1, 0, 0, 1, 1); } catch (e) { /* 解不开就到时候再说 */ } };
  const shut = e => { e.im.onload = e.im.onerror = null; e.im.src = ''; e.im = null; };
  const free = e => { all.delete(e.url); shut(e); };
  const lose = e => { const who = e.users; e.users = []; free(e); who.forEach(f => f()); };
  const tidy = list => all.forEach(e => { if (!e.users.length && list.indexOf(e.url) < 0) free(e); });
  function open(e) {
    const im = e.im = o.loader();
    im.onload = () => { if (e.im === im) { thaw(im); e.ok = true; } };   // 先解开再说「到了」：旧的那张放到这一刻才换
    im.onerror = () => { if (e.im !== im) return; if (e.net) o.store.forget(e.url); if (e.tried) return lose(e); shut(e); e.tried = true; open(e); };
    if (!e.net) { im.src = e.url; return; }
    o.store.get(e.url).then(p => { if (e.im !== im) return; if (p) im.src = p; else lose(e); });
  }
  return {
    take(url, lost, plain) {
      let e = all.get(url); if (e) { e.users.push(lost); return e; }
      e = { url, im: null, ok: false, tried: false, net: !!o.store && !plain, users: [lost] }; all.set(url, e); open(e); return e;
    },
    give(e, lost) { const i = e.users.indexOf(lost); if (i >= 0) e.users.splice(i, 1); if (e.im && !e.users.length && keep.indexOf(e.url) < 0) free(e); },
    stay(urls) { keep = urls; tidy(keep); }, low() { tidy([]); }, get size() { return all.size; }
  };
}
/* 图由一块一直在的画布造：哪处的画布拆了，别处的图都还在。
   没人用也留这只的三张：故事、做题、掷骰来回换都要它们。只在页面上还有宠物或总控时留，都拆了一张不剩 */
const STAY = [['idle', 'small'], ['walk', 'small'], ['idle', 'stage']]; let one = null, here = 0, mine = [];
function pool() { if (!one) { const cv = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }); one = createPool({ store, loader: () => cv.createImage(), make: () => cv }); } return one; }
const count = n => { here += n; if (one) one.stay(here ? mine : []); };
module.exports = {
  createPool, join: () => count(1), leave: () => count(-1), low() { if (one) one.low(); },
  shared(pet) { mine = STAY.map(([a, tier]) => petArt(idOf(pet), a, tier).url); const p = pool(); p.stay(here ? mine : []); return p; },
  /* 先占住一张，已经下好的才占。给 放手()，没占到给 null */
  early(url) { if (!store.path(url)) return null; const p = pool(), lost = () => {}, e = p.take(url, lost); return () => p.give(e, lost); }
};
