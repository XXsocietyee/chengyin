// 手势：点、拖。连线和横滑都是拖，由题自己看坐标决定。坐标一律换成组件里的 px。
// const g = createTouch({ tap, start, move, end, cancel, slop, axis, out, nudge })
// 组件里：bindtouchstart → g.down(e, box)，touchmove → g.move(e)，touchend → g.up(e)，touchcancel → g.abort()
//   box 是画面在屏幕上的 {left, top}，用 out 时还要 {width, height}
//   tap(p)  start(p)  move(p, d)  end(p, v)  cancel()
//   p={x,y}；d={dx,dy,sx,sy}：这一下的位移、从按下算起的总位移；v={vx,vy}：松手速度 px/ms
//   axis: 'x' | 'y'  只认这个方向的拖，另一个方向让给页面滚动
//   out: 拖出画面多少 px 就收场（cancel）；不给就一直跟到松手
//   nudge: createNudge 的那个，或者 () => this.nudge（每一步换新的时候用）。
//     按住的时候不示范，松手、被打断以后重新数五秒；给了它就不用自己调 nudge.touch()
// 有 start 就一定有一个 end 或 cancel，只有一个。
function createTouch({ tap, start, move, end, cancel, slop = 8, axis, out, nudge }) {
  let live = null;
  let held = null; // 按住时停着的示范

  const hold = () => {
    held = (typeof nudge === 'function' ? nudge() : nudge) || null;
    if (held) held.pause();
  };
  const letGo = () => {
    const n = held;
    held = null;
    live = null;
    if (n) n.resume();
  };

  const find = (list, id) => {
    for (let i = 0; i < list.length; i += 1) if (list[i].identifier === id) return list[i];
    return null;
  };
  // 有的画布事件只给 x、y，本来就是画布里的坐标
  const at = (t) => (t.clientX === undefined ? { x: t.x, y: t.y } : { x: t.clientX - live.left, y: t.clientY - live.top });
  const gone = (p) =>
    out !== undefined && (p.x < -out || p.y < -out || p.x > live.width + out || p.y > live.height + out);

  const drop = () => {
    const dragging = live && live.drag;
    letGo();
    if (dragging && cancel) cancel();
  };

  return {
    down(e, box) {
      drop(); // 上一次的松手丢了，先收场
      if (e.touches.length > 1) return;
      const t = e.changedTouches[0];
      live = { id: t.identifier, left: box.left, top: box.top, width: box.width, height: box.height, drag: false, trail: [] };
      live.from = at(t);
      live.last = live.from;
      live.trail.push({ ...live.from, t: e.timeStamp });
      hold();
    },
    move(e) {
      if (!live) return;
      if (e.touches.length > 1) {
        drop();
        return;
      }
      const t = find(e.touches, live.id);
      if (!t) return;
      const p = at(t);
      const sx = p.x - live.from.x;
      const sy = p.y - live.from.y;
      if (!live.drag) {
        if (Math.hypot(sx, sy) < slop) return;
        if (axis && (axis === 'x') !== (Math.abs(sx) >= Math.abs(sy))) {
          letGo();
          return;
        }
        live.drag = true;
        if (start) start(live.from);
        if (!live) return; // start 里收掉了
      }
      if (gone(p)) {
        drop();
        return;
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
      letGo();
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

// 连线：点落在哪一格。rects=[{x,y,w,h}]，pad 是放宽多少；都够得着就取中心最近的，没有给 -1
function hitRect(p, rects, pad = 0) {
  let best = -1;
  let near = Infinity;
  rects.forEach((r, i) => {
    if (p.x < r.x - pad || p.x > r.x + r.w + pad || p.y < r.y - pad || p.y > r.y + r.h + pad) return;
    const far = Math.hypot(p.x - r.x - r.w / 2, p.y - r.y - r.h / 2);
    if (far < near) {
      near = far;
      best = i;
    }
  });
  return best;
}

// 横滑：松手时算不算翻过去。sx 总位移，vx 松手速度，w 一页多宽。-1 往左，1 往右，0 弹回
function swipeOf(sx, vx, w) {
  if (Math.abs(vx) > 0.4 && vx * sx > 0) return Math.sign(sx);
  return Math.abs(sx) > w / 3 ? Math.sign(sx) : 0;
}

module.exports = { createTouch, hitRect, swipeOf };
