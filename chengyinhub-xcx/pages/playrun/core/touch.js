// 手势：点、拖。连线和横滑都是拖，由题自己看坐标决定。坐标一律换成组件里的 px。
// const g = createTouch({ tap, start, move, end, cancel, slop })
// 组件里：bindtouchstart → g.down(e, box)，box 是画面在屏幕上的 {left, top}
//   tap(p)  start(p)  move(p, d)  end(p, v)  cancel()
//   p={x,y}；d={dx,dy,sx,sy}：这一下的位移、从按下算起的总位移；v={vx,vy}：松手速度 px/ms
function createTouch({ tap, start, move, end, cancel, slop = 8 }) {
  let live = null;

  const find = (list, id) => {
    for (let i = 0; i < list.length; i += 1) if (list[i].identifier === id) return list[i];
    return null;
  };
  const at = (t) => ({ x: t.clientX - live.left, y: t.clientY - live.top });

  const drop = () => {
    const dragging = live && live.drag;
    live = null;
    if (dragging && cancel) cancel();
  };

  return {
    down(e, box) {
      if (e.touches.length > 1) {
        drop();
        return;
      }
      const t = e.changedTouches[0];
      live = { id: t.identifier, left: box.left, top: box.top, drag: false, trail: [] };
      live.from = at(t);
      live.last = live.from;
      live.trail.push({ ...live.from, t: e.timeStamp });
    },
    move(e) {
      if (!live) return;
      const t = find(e.touches, live.id);
      if (!t) return;
      const p = at(t);
      const sx = p.x - live.from.x;
      const sy = p.y - live.from.y;
      if (!live.drag) {
        if (Math.hypot(sx, sy) < slop) return;
        live.drag = true;
        if (start) start(live.from);
      }
      const d = { dx: p.x - live.last.x, dy: p.y - live.last.y, sx, sy };
      live.last = p;
      live.trail.push({ ...p, t: e.timeStamp });
      if (live.trail.length > 5) live.trail.shift();
      if (move) move(p, d);
    },
    up(e) {
      if (!live) return;
      const t = find(e.changedTouches, live.id);
      if (!t) return;
      const p = at(t);
      const { drag, trail } = live;
      live = null;
      if (!drag) {
        if (tap) tap(p);
        return;
      }
      const a = trail[0];
      const ms = Math.max(1, e.timeStamp - a.t);
      if (end) end(p, { vx: (p.x - a.x) / ms, vy: (p.y - a.y) / ms });
    },
    // 来电、切出去、系统手势打断
    abort: drop,
  };
}

module.exports = { createTouch };
