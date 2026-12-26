/* 名字不换人：上一页滑上来的那行字，自己走到下一页标题的位置。
   from / to：两行字在屏幕上的框 { x, y, fs }（左上角，px；fs 是字号，可省）。
   p：0 → 1 的时间进度（匀速），快慢这里算。
   返回要加在「新标题」上的位移和缩放（原点在左上角）：p = 0 时它正好盖在旧那行字上，p = 1 时回到自己的位置。 */
const MS = 760;

/* cubic-bezier(.5, 0, .15, 1) */
const at = (t, a, b) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
function ease(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 30; i++) { if (at(t, 0.5, 0.15) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
  return at(t, 0, 1);
}
const ok = (r) => !!r && Number.isFinite(r.x) && Number.isFinite(r.y);

function carry(from, to, p) {
  if (!ok(from) || !ok(to)) return { x: 0, y: 0, k: 1, still: true };
  const u = 1 - ease(Number(p) || 0), k0 = from.fs > 0 && to.fs > 0 ? from.fs / to.fs : 1;
  return { x: (from.x - to.x) * u, y: (from.y - to.y) * u, k: 1 + (k0 - 1) * u, still: u === 0 };
}
/* 旧那行字离开屏幕、压在顶栏下、或没量到，就不搬，直接换页 */
const seen = (from, view) => ok(from) && from.y > 60 && from.y < ((view && view.h) || 812) - 44;
const css = (r) => 'translate(' + r.x.toFixed(1) + 'px,' + r.y.toFixed(1) + 'px) scale(' + r.k.toFixed(4) + ')';

// 章底和新标题使用同一套窗口尺寸。新接口缺哪一项才补哪一项。
function win(key) {
  const read = get => get && (get.call(wx) || {})['window' + key];
  return read(wx.getWindowInfo) || read(wx.getSystemInfoSync);
}

module.exports = { win, carry, seen, css, ease, MS };
