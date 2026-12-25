/* 宠物的图同一张全程只解一次，故事角落、题里、掷骰、备骰子共用。
   12-24 安卓真机：故事页每进一次、每开一题都重解同一张，用完清了 src 内存也没回落（进页每次多 53 兆）；共用以后每次 4 兆。
   take(手机里的地址, 到了(图|null))  图是大家的，用完撒手就行，不许清 src。
   别的平台没量过，take 是 null，照旧各解各的、用完就清。 */
'use strict';
const kept = new Map(); let pad = null;   // 建图的画布自己留一块：页面上的会拆，拆了图可能跟着不能用
function take(path, then) {
  let e = kept.get(path);
  if (e && e.ok) { then(e.im); return; }
  if (e) { e.wait.push(then); return; }
  pad = pad || wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 });
  e = { im: pad.createImage(), ok: false, wait: [then] }; kept.set(path, e);
  const end = ok => { const l = e.wait; e.wait = []; e.im.onload = e.im.onerror = null; e.ok = ok; if (!ok) kept.delete(path); l.forEach(f => f(ok ? e.im : null)); };
  e.im.onload = () => end(true); e.im.onerror = () => end(false); e.im.src = path;
}
const on = () => { try { return (wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()).platform === 'android'; } catch (e) { return false; } };
module.exports = { take: typeof wx !== 'undefined' && on() ? take : null, share: take, forget: () => { kept.clear(); pad = null; } };
