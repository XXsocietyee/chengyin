// 镜头：和原型 play3d.js 同一套数。世界坐标只用「多远 d、往右 x、多高 y」。
const EYE = 9.6;            // 眼睛高
const RAD = 2.05;           // 骰子外接球半径
const REST = RAD * 0.7947;  // 躺平时球心离地

function createView(o) {
  const W = o.W, H = o.H;
  const v = o.view || {};
  const f = v.f || 603 * H / 844;
  const Y = r => 200 + (H - 350) * r;
  const hz = v.hz == null ? Y(0.1) : v.hz;
  const dist = y => EYE * f / Math.max(8, y - hz);
  const near = dist(Y(0.93)), far = dist(Y(0.4));
  // 镜头：dz 往前为正，dx 往右为正
  const proj = (d, x, y, cam) => {
    const k = f / Math.max(4, d - (cam ? cam.dz : 0));
    return { x: W / 2 + (x - (cam ? cam.dx : 0)) * k, y: hz + (EYE - (y || 0)) * k, k };
  };
  return {
    W, H, f, hz, Y, dist, near, far, proj,
    home: { d: far, x: -W * far / f * 0.1 },           // 宠物平时站的地方
    rival: { d: far - 5, x: W * (far - 5) / f * 0.25, r: RAD * 1.34 },
    // 屏幕上一颗骰子 → 它在地上的哪儿
    die(p) {
      const s = RAD * f / Math.max(1, p.r), h = EYE - REST;
      const flat = Math.sqrt(Math.max(16, s * s - h * h));
      const lx = (p.x - W / 2) / f;
      const d = flat / Math.sqrt(1 + lx * lx);
      return { d, x: lx * d };
    },
    // 屏幕上一双脚 → 它站在哪儿
    feet(p) { const d = dist(p.b); return { d, x: (p.x - W / 2) * d / f }; },
  };
}

/** 镜头要退多远，才能让骰子整颗待在 top 以上。原型 open.js back()：一次半格，最多十八格；矮屏（不到 700）放宽到四十，不然会压在字上。 */
function back(view, d, top, least) {
  const most = view.H < 700 ? 40 : 18;
  let c = least || 0;
  while (c < most && view.hz + EYE * view.f / (d + c) + REST * 0.35 * view.f / (d + c) > top - 14) c += 0.5;
  return c;
}

/** 开场：骰子整颗都要在大字上面。正常屏幕不用退，返回 0。 */
function clearOf(view, d, top) {
  let c = 0;
  while (c < 40 && view.hz + (EYE - REST + RAD) * view.f / (d + c) > top) c += 0.5;
  return c;
}

/** 没拿到外面的 geo 时用的位置：刚掷完、都在原处。 */
function restGeo(view) {
  const D = view.near, at = view.proj(D, 0, REST), q = view.proj(view.rival.d, view.rival.x, REST * 1.34), p = view.proj(view.home.d, view.home.x, 0);
  const h = 186 * view.H / 844;
  return {
    die: { x: at.x, y: at.y, r: RAD * at.k },
    rival: { x: q.x, y: q.y, r: view.rival.r * q.k },
    pet: { x: p.x, t: p.y - h, b: p.y, w: h * 0.945, h },
  };
}

module.exports = { createView, back, clearOf, restGeo, EYE, RAD, REST };
