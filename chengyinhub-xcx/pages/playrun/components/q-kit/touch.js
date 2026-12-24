// 手指在画布里的位置，页面像素。微信触摸事件、浏览器的指针和触摸事件都认。
// rect：画布在屏幕上的位置 { left, top, width, height }；画布被缩放过就再给 w、h（没缩放时的大小）
function point(e, rect) {
  const list = (e.touches && e.touches.length && e.touches) || (e.changedTouches && e.changedTouches.length && e.changedTouches);
  const t = list ? list[0] : e;
  const cx = t.clientX == null ? t.pageX : t.clientX;
  const cy = t.clientY == null ? t.pageY : t.clientY;
  // 微信画布的触摸点自带 x、y，已经是画布里的位置
  if (cx == null || !rect) return [t.x || 0, t.y || 0];
  const kx = rect.w && rect.width ? rect.width / rect.w : 1;
  const ky = rect.h && rect.height ? rect.height / rect.h : 1;
  return [(cx - rect.left) / kx, (cy - rect.top) / ky];
}

// iPhone 从屏幕左边往右划就是返回，关不掉。从离左边 24 以内起手的，不算开始拖：点一下照样算，划过的当没碰。
// names：这一块的 [按下, 拖, 松手, 被打断]，照组件自己的方法名
const EDGE = 24, SLIP = 10;
const spot = (t) => [t.clientX == null ? t.pageX : t.clientX, t.clientY == null ? t.pageY : t.clientY];
function edge(methods, names) {
  const [down, move, up, cancel] = names, was = {};
  names.forEach((n) => { was[n] = methods[n]; });
  const each = (l) => Array.from(l || []);
  const out = {};
  out[down] = function onEdgeDown(e) {
    const pins = this._pins = this._pins || new Map();
    if (each(e.touches).length < 2) pins.clear();            // 上一下没收到松手
    each(e.changedTouches).forEach((t) => { const p = spot(t); if (p[0] < EDGE) pins.set(t.identifier, { x: p[0], y: p[1], far: false }); });
    return was[down].call(this, e);
  };
  out[move] = function onEdgeMove(e) {
    const pins = this._pins;
    if (!pins || !pins.size) return was[move].call(this, e);
    each(e.changedTouches).forEach((t) => { const o = pins.get(t.identifier), p = spot(t); if (o && Math.hypot(p[0] - o.x, p[1] - o.y) > SLIP) o.far = true; });
    const free = (l) => each(l).filter((t) => !pins.has(t.identifier)), rest = free(e.changedTouches);
    return rest.length ? was[move].call(this, Object.assign({}, e, { changedTouches: rest, touches: free(e.touches) })) : undefined;
  };
  out[up] = function onEdgeUp(e) {
    const pins = this._pins; let slid = false;
    if (pins) each(e.changedTouches).forEach((t) => { const o = pins.get(t.identifier); if (o) { slid = slid || o.far; pins.delete(t.identifier); } });
    return (slid ? was[cancel] : was[up]).call(this, e);
  };
  return Object.assign(methods, out);
}

module.exports = { point, edge, EDGE };
