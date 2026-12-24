// 地面那块画布用几倍：停着照屏幕真实倍数，在动时 2.4，掉帧就降一档并记住（3 → 2.4 → 2）。低内存老手机固定 2。
// TODO(dice/canvas)：取倍数、分档以后统一走 core/canvas.js；那支还没推新接口（12-24 看到 5343a5624，只有字条），推了把 createTier 换成它的，别处不用动。
// createTier({ dpr, low, saved, save })
//   best       最好能到几倍，地面纹理只照它烘一次，换档不重烘
//   at(t)      这一刻该用几倍；t 毫秒
//   touch(t)   这一帧画面在动
//   lap(t)     每次刷新叫一次，量快慢；隔太久的（切后台）不算
const STEPS = [3, 2.4, 2], HOLD = 80, RUN = 3, LOOK = 45, SLOW = 1000 / 50;

function createTier({ dpr, low, saved, save }) {
  const best = low ? Math.min(dpr, 2) : Math.min(dpr, 3), list = low ? [best] : STEPS.map((k) => Math.min(k, best));
  let cap = Math.min(list.length - 1, Math.max(0, saved | 0)), hot = -1e9, first = -1e9, was = 0, n = 0, sum = 0, lv = -1;
  const busy = (t) => t - hot < HOLD && hot - first >= RUN * 16;   // 碰一下不算，连着动几帧才降
  const level = (t) => Math.min(list.length - 1, busy(t) ? Math.max(cap, 1) : cap);
  return {
    best,
    at: (t) => list[level(t)],
    touch(t) { if (t - hot >= HOLD) first = t; hot = t; },
    lap(t) {
      const d = t - was, now = level(t); was = t;
      if (now !== lv || d <= 0 || d > 250) { lv = now; n = sum = 0; return; }   // 刚换档的那一帧不算
      n += 1; sum += d; if (n < LOOK) return;
      if (sum / n > SLOW && now < list.length - 1) { cap = now + 1; if (save) save(cap); }
      n = sum = 0;
    },
  };
}
/** 从 top 到底分几块：每块一边不超过 max，高是 5 的倍数，三档倍数下接头都落在整颗像素上 */
function split(top, H, k, max) {
  const all = H - top, one = Math.floor(max / k / 5) * 5, n = Math.ceil(all / one), h = Math.ceil(all / n / 5) * 5;
  return Array.from({ length: n }, (_, i) => ({ top: top + i * h, h: Math.min(h, all - i * h) }));
}
const lowEnd = () => { const v = Number(((wx.getDeviceInfo && wx.getDeviceInfo()) || {}).benchmarkLevel); return v > 0 && v < 20; };   // 同 play-look.js readLiteDevice

module.exports = { createTier, split, lowEnd, HOLD };
