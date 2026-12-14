// 横滑卡带的「磁吸」(2026-12-14 业主:滑完要吸到第一张卡的位置,不能停在两张之间)。
// 用法(WXML):<scroll-view id="recoRail" data-snap="689" scroll-x enhanced
//               bindscroll="onRail" binddragstart="onRail" binddragend="onRail">
//      (JS)  :onRail(e) { railSnap.on(this, e); }   卸载 / detached 时 railSnap.clear(this)
//             (不调 clear 也不出错:卸载后那一次查询拿不到节点,直接返回)
// data-snap = 一张卡宽 + 间距(rpx),紧挨着决定它的那段 WXML 写;id 同页唯一(循环里拼上条目 id);
// data-snap-item = 卡的 class:量每张卡的真实位置当停靠点(rpx 逐条取整会累积歪,414 宽第五张差 5px);量不到退回步长。
// data-snap-ms = 吸附动画时长,缓出;不写走默认快吸(首页写长,业主要「慢一代」)。
// 必须 enhanced —— 吸附走 ScrollViewContext.scrollTo,不往 data 里写 scroll-left:
//   · 写回 data 的 scroll-left 会留在 data 里,卡带被 wx:if 重建(切 tab / 收起再展开 / 列表刷新)时从旧位置开场;
//   · 同值 setData 组件不动,还得靠加小数骗它;
//   · wx:for 里的卡带没有静态 setData 键可写。
// 停手 120ms 没有新的滚动事件 = 惯性走完,按最近的一张吸过去。手指还按着(dragstart → dragend 之间)先不吸、
// 松手再起表;按着不动满 600ms 才吸 —— 哪个机型万一不报 dragend,也只是晚一点,不会从此不吸。
const STOP_MS = 120;
const HELD_MS = 600;

function pxPerRpx() {
  let w = 375;
  try { w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (e) { w = 375; }
  return w / 750;
}

/** 停在 left 时该吸到哪(px)。停靠点 = 每张卡的首位(index × step,或量出来的各卡偏移数组)再加「最右」:
 *  最后几张吸不到首位,滑到底就整条贴右,不把最后一张拽回去切掉半张。 */
function targetOf(left, step, max) {
  const near = Array.isArray(step)
    ? step.reduce((best, p) => (Math.abs(p - left) < Math.abs(best - left) ? p : best), 0)
    : Math.round(left / step) * step;
  let target = Math.round(near);
  if (max > 0 && (target > max || max - left < Math.abs(target - left))) target = max;
  return Math.max(0, target);
}

function stateOf(ctx, id) {
  const all = ctx._railSnap || (ctx._railSnap = {});
  return all[id] || (all[id] = { timer: 0, held: false, seen: false, width: 0, tried: null });
}

function settle(ctx, id, cfg, s, timer) {
  const want = { node: true, size: true, scrollOffset: true, computedStyle: ['paddingLeft', 'paddingRight'] };
  let q = ctx.createSelectorQuery().select('#' + id).fields(want);
  if (cfg.item) q = q.selectAll('#' + id + ' .' + cfg.item).boundingClientRect();
  q.exec((res) => {
    const box = res && res[0];
    // 查询回来之前又动了(起了新表)/ 已卸载:这一次作废
    if (s.timer !== timer || !box || !box.node || typeof box.node.scrollTo !== 'function') return;
    const left = Number(box.scrollLeft) || 0;
    // 可视宽 = 盒宽减去 scroll-view 自己的左右 padding(护照两排的左缩进写在 scroll-view 上,不随内容滚)
    const view = (Number(box.width) || 0) - (parseFloat(box.paddingLeft) || 0) - (parseFloat(box.paddingRight) || 0);
    const max = Math.floor((Number(box.scrollWidth) || s.width) - view);
    // 第 i 张吸到第一张的位置 = 它离第一张的距离(同为视口坐标)
    const cards = (cfg.item && res[1]) || [];
    const stops = cards.length > 1 ? cards.map((c) => c.left - cards[0].left) : null;
    const target = targetOf(left, stops || cfg.step * pxPerRpx(), max);
    if (Math.abs(target - left) < 1.5) { s.tried = null; return; }
    // 同一处吸同一个目标只试一次:到不了就算了,不来回拉
    if (s.tried && s.tried.target === target && Math.abs(s.tried.left - left) < 1.5) return;
    s.tried = { target, left };
    const opt = { left: target, animated: !(ctx.data && ctx.data.reducedMotion) };
    if (opt.animated && cfg.ms > 0) { opt.duration = cfg.ms; opt.easingFunction = 'easeOutCubic'; }
    box.node.scrollTo(opt);
  });
}

function on(ctx, e) {
  const el = (e && e.currentTarget) || {};
  const ds = el.dataset || {};
  const step = Number(ds.snap);
  if (!el.id || !(step > 0)) return;
  const s = stateOf(ctx, el.id);
  const type = String(e.type || '').toLowerCase();
  clearTimeout(s.timer);
  s.timer = 0;
  if (type === 'dragstart') { s.held = true; s.tried = null; }
  else if (type === 'scroll') { s.seen = true; s.width = (e.detail && e.detail.scrollWidth) || s.width; }
  else s.held = false;   // dragend:松手了;没有惯性的话后面不会再来 scroll,这里就得起表
  if (!s.seen) return;
  const cfg = { step, item: ds.snapItem || '', ms: Number(ds.snapMs) || 0 };
  const timer = s.timer = setTimeout(() => settle(ctx, el.id, cfg, s, timer), s.held ? HELD_MS : STOP_MS);
}

function clear(ctx) {
  const all = ctx._railSnap || {};
  Object.keys(all).forEach((id) => { clearTimeout(all[id].timer); all[id].timer = 0; });
  ctx._railSnap = {};
}

module.exports = { on, clear, targetOf };
