/* 场景图上面由手机画的几样：脚下踩实的影、顺着主光倒下去的影、湿地上的倒影、各套一样轻轻动的。图本身在 ../scene-pic。
   只收 ctx 和数据。位置都用屏幕像素，和图一起按 fit 对。 */
const { fit, drift, setOf, S0 } = require('../scene-pic/scene.js');
const { yOfD, pxAt, dOfY, EYE } = require('./lens.js');
const { rgba } = require('./themes.js');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), WET = 350 / 1400;   // 湿面那张比原图小几倍
/* 雨点落在水里的地方，城里那盏灯，都是原图上的像素 */
const DROPS = [[560, 1420, 1], [980, 1500, .8], [300, 1560, 1.1], [760, 1640, 1.3], [1130, 1640, .9], [430, 1390, .7]], LAMP = [[782, 838, 150], [60, 700, 120]];
function createPic(make) {
  let cast = null, mir = null, soft = null, F = null, fk = '';
  const cv = (o, w, h) => { w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h)); if (!o) { const c = make(w, h); o = { c, x: c.getContext('2d'), key: '' }; } else if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; o.key = ''; } return o; };
  const geo = (v) => { const k = v.w + '|' + v.h + '|' + v.hor.toFixed(1); if (k !== fk) { fk = k; F = fit(v.w, v.h, v.hor); } return F; };
  const blob = () => { if (soft) return soft.c; soft = cv(null, 64, 64); const g = soft.x.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, 1], [.3, .8], [.6, .32], [.82, .08], [1, 0]].forEach(([p, a]) => g.addColorStop(p, 'rgba(0,0,0,' + a + ')')); soft.x.fillStyle = g; soft.x.fillRect(0, 0, 64, 64); return soft.c; };
  const spot = (x, X, y, rx, ry, a) => { if (a <= .004) return; x.globalAlpha = a; x.drawImage(blob(), X - rx, y - ry, rx * 2, ry * 2); };
  return {
    /* 宠物踩在地上。p：脚在屏上哪、身高 tall、离地 up（几个身高）；q：地上 {X, d}；m：它这一刻画好的那张 {c, k, w, h, fy, key} */
    tread(x, v, T, p, q, m, a) {
      const sun = T.sunAt, U = pxAt(v, q.d), lift = clamp(1 - p.up * 1.6, 0, 1), t = p.tall;
      /* 顺着光倒下去的那一条：身子的轮廓压黑，越到头越淡。画得小再放大，边自然是软的 */
      if (m && sun.a) {
        const h = sun.soft, k = h / m.h, w = m.w * k; cast = cv(cast, w, h); const key = m.key + '|' + sun.a; if (cast.key !== key) { cast.key = key; const s = cast.x; s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'copy'; s.drawImage(m.c, 0, 0, w, h); s.globalCompositeOperation = 'source-in'; const g = s.createLinearGradient(0, m.fy * k, 0, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); s.fillStyle = g; s.fillRect(0, 0, w, h); s.globalCompositeOperation = 'source-over'; }
        const len = sun.long * t / U, d1 = Math.max(6, q.d + sun.d * len), ex = v.w / 2 + (q.X + sun.x * len) * pxAt(v, d1) - p.x, ey = yOfD(v, d1) - yOfD(v, q.d);
        x.save(); x.globalAlpha = a * sun.a * (.35 + .65 * lift); x.transform(1, 0, -ex / t, -ey / t, p.x, p.y); x.drawImage(cast.c, -m.w / 2, -m.fy, m.w, m.h); x.restore();
      }
      /* 脚底：一大片淡的，两只脚各一小块实的，贴着脚边一道最黑的 */
      const y = p.y - t * .008; spot(x, p.x, y, t * .56, t * .125, a * .5 * (.3 + .7 * lift)); [-1, 1].forEach(s => spot(x, p.x + s * t * .16, y, t * .2, t * .045, a * .85 * lift)); spot(x, p.x, y, t * .36, t * .036, a * .8 * lift); x.globalAlpha = 1;
    },
    /* 湿地上的倒影：越往远越淡，边上轻轻晃，只留在湿的地方。wet：湿面那张，没到就淡一点整块画 */
    mirror(x, v, T, r, up, m, wet, sc, t, eye, a) {
      const f = geo(v), top = Math.min(r.tall * 1.12, v.h - r.y), k = Math.min(sc, 1.25), w = m.w, y0 = r.y + up * r.tall; if (top < 4) return; mir = cv(mir, w * k, top * k); const s = mir.x, n = 30; s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.globalAlpha = 1; s.clearRect(0, 0, mir.c.width, mir.c.height); s.setTransform(k, 0, 0, k, 0, 0);
      /* 一条一条倒着贴，每条正好落在整像素上，不叠也不留缝；越往下晃得越开 */
      s.setTransform(1, 0, 0, 1, 0, 0); const rows = mir.c.height; for (let i = 0; i < n; i++) { const b0 = Math.round(i / n * rows), b1 = Math.round((i + 1) / n * rows), hh = b1 - b0, u = (b0 + b1) / 2 / k / r.tall, al = Math.pow(clamp(1 - u * .86, 0, 1), 1.25), sy = (m.fy - b1 / k) * m.k, sh = hh / k * m.k; if (al < .01 || hh < 1 || sy < 0) continue; const dx = (Math.sin(u * 44 + t * 1.5) * .009 + Math.sin(u * 91 - t * 1.1) * .004) * u * r.tall * k; s.globalAlpha = al; s.setTransform(1, 0, 0, -1, dx, b1); s.drawImage(m.c, 0, sy, m.w * m.k, sh, 0, 0, w * k, hh); }
      s.setTransform(k, 0, 0, k, 0, 0); s.globalAlpha = .3; s.globalCompositeOperation = 'source-atop'; s.fillStyle = '#000'; s.fillRect(0, 0, w, top);   /* ds-ok 水里比岸上暗 */
      s.globalAlpha = 1; if (wet) { const set = setOf(T.look, T.pal), g = drift(set, 1, f, eye), z = f.z / WET * g.k; s.globalCompositeOperation = 'destination-in'; s.drawImage(wet, (f.x - f.cx) * g.k + f.cx + g.x - (r.x - w / 2), (f.y - f.hor) * g.k + f.hor - y0, wet.width * z, wet.height * z); }
      x.globalAlpha = a * T.wet * (wet ? 1 : .4); x.drawImage(mir.c, r.x - w / 2, y0, mir.c.width / k, mir.c.height / k); x.globalAlpha = 1;
    },
    /* 每套只留一样动的：末世水里几圈涟漪，城市一盏灯慢慢明暗 */
    live(x, v, T, t, a) {
      const f = geo(v), X = n => f.x + n * f.z, Y = n => f.y + n * f.z;
      if (T.live === 'rain') DROPS.forEach(([dx, dy, k], i) => { const c = (t / 3.4 + i * .37) % 1, u = c * 1.8; if (u >= 1) return; const y = Y(dy), d = dOfY(v, y), U = pxAt(v, d), al = a * .34 * Math.pow(1 - u, 1.6) * Math.min(1, u * 8); [1, .68, .4].forEach((q, j) => { const R = (.12 + u * .95) * k * q * U; if (R < 1) return; const ry = R * EYE / d; x.lineWidth = Math.max(.5, .9 - u * .4); x.globalAlpha = al * (1 - j * .25); x.strokeStyle = rgba(T.lit, 1); x.beginPath(); x.ellipse(X(dx), y, R, ry, 0, 0, 6.2832); x.stroke(); x.globalAlpha = al * .8; x.strokeStyle = 'rgba(0,0,0,1)'; x.beginPath(); x.ellipse(X(dx), y + .9, R, ry, 0, .1, 3.04); x.stroke(); }); });
      x.globalAlpha = 1;
    },
    free() { [cast, mir, soft].forEach(o => { if (o) o.c.width = o.c.height = 1; }); cast = mir = soft = null; }
  };
}
module.exports = { createPic, S0 };
