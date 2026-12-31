/* 角宠小图全程复用，掷骰大图最后一处放手就还，故事角落、题里、掷骰、备骰子共用。
   12-24 安卓真机：故事页每进一次、每开一题都重解同一张，用完清了 src 内存也没回落（进页每次多 53 兆）；共用以后每次 4 兆。
   take(手机里的地址, 到了(图|null))  图是大家的，用完撒手就行，不许清 src。
   别的平台没量过，take 是 null，照旧各解各的、用完就清。 */
'use strict';
const kept = new Map(); let pad = null;   // 建图的画布自己留一块：页面上的会拆，拆了图可能跟着不能用
// 解码的回调只持有共享条目，不能把第一个订阅者留在闭包里。
function load(path, e) {
  const end = ok => {
    e.im.onload = e.im.onerror = null;
    e.ok = ok;
    if (!ok && kept.get(path) === e) kept.delete(path);
    e.wait.forEach(f => f(ok ? e.im : null));
    e.wait.clear();
  };
  e.im.onload = () => end(true); e.im.onerror = () => end(false); e.im.src = path;
}
function take(path, then, hold) {
  let e = kept.get(path);
  const fresh = !e;
  if (!e) {
    pad = pad || wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 });
    e = { im: pad.createImage(), ok: false, users: 0, wait: new Set() };
    kept.set(path, e);
  }
  // 备图不持有。动作和站姿即使命中缓存，也要等最后一处放手才能卸。
  if (hold) e.users++;
  if (e.ok) then(e.im);
  else {
    e.wait.add(then);
    if (fresh) load(path, e);
  }
  return evict => {
    if (hold) { hold = false; e.users--; }
    e.wait.delete(then);
    if (evict && kept.get(path) === e) discard(e, path);
  };
}
function discard(e, path) {
  if (e.users || e.wait.size) return;
  kept.delete(path);
  e.im.onload = e.im.onerror = null;
  e.im.src = '';
}
function trim() { kept.forEach(discard); }
const on = () => { try { return (wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()).platform === 'android'; } catch (e) { return false; } };
module.exports = { take: typeof wx !== 'undefined' && on() ? take : null, share: take, trim, forget: () => { kept.clear(); pad = null; } };
