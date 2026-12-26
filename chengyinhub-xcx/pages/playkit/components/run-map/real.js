'use strict';
/* 真城市的底：片子最后一格当地图（不带线和站牌的那张：线、站都由手机画），线和站照那一格的位置。回 { map, stops, pics } 交给 film.js 画，走法、时间、收拢都和别的底一样；对不上、没下来回 null，照旧走抽象路线。
   o：{ film 见 playkit/utils/film.js, all 这条线所有的站 [{ name, k 是走过的第几站，没走过 -1 }], pics 走过的站的图, look, pal, sw, sh, image(地址, 毫秒, 哪块画布建), pen, make, wait }
   最后一格要切、要压淡，都画进二维画布，所以由 pen（二维离屏画布）建；切好的画布再上贴图 */
const { keyOf } = require('../../utils/film.js');
const { shows } = require('./board.js');
const { CONF } = require('./film.js');
const { MAX_SIDE } = require('../../../../utils/canvas-scale.js');
const { clamp } = require('./land.js');
const LOW = 0.95;   // 图的下边裁掉一条不要：自带的那行出处在里面，镜头拉近了会放得很大；出处由组件自己写
const PALE = 0.46;  // 没走到的地方压淡多少

async function real(o) {
  const { film: f, all, make } = o, e = f && f.end;
  if (!e || !f.map || f.key !== keyOf(o.look, o.pal) || !all || e.at.length !== all.length || e.route.some((p) => p[1] > LOW)) return null;
  const im = await o.image(f.map, o.wait, o.pen);
  if (!im || !shows(im, make, () => console.warn('[run-map] 底图画出来是空的'))) return null;
  const W = im.width, H = Math.round(im.height * LOW), a = H / W, part = (w, h, y, hh) => { const c = make(Math.round(w), Math.round(h)), x = c.getContext('2d'); x.drawImage(im, 0, y, W, hh, 0, 0, c.width, c.height); return [c, x]; };
  const k = Math.min(1, MAX_SIDE / H), [dark, x] = part(W * k, H * k, 0, H), n = 3, b = Math.min(1, MAX_SIDE / W, MAX_SIDE / (H / n));
  x.globalAlpha = PALE; x.fillStyle = `rgb(${CONF[o.look].tint.bg.join(',')})`; x.fillRect(0, 0, dark.width, dark.height);
  const lit = [0, 1, 2].map((i) => part(W * b, H / n * b, H * i / n, H / n)[0]), [z, y] = [make(1, 1)].map((c) => [c, c.getContext('2d')])[0]; y.fillStyle = 'rgb(0,0,255)'; y.fillRect(0, 0, 1, 1);   // 高低：一整片平地
  im.src = '';
  const road = e.route.map((p) => [p[0], p[1] / LOW]);
  /* 停下来的镜头：路线放中间，不露图的边 */
  const mid = (i) => { const v = road.map((p) => p[i]); return (Math.min(...v) + Math.max(...v)) / 2; }, zoom = Math.max(1, o.sh / (o.sw * a)), hx = .5 / zoom, hy = o.sh / (2 * o.sw * zoom * a);
  const map = { meta: { W, H, route: road.reduce((r, p) => r.concat(p), []), stopAt: e.at.map((i) => i / (road.length - 1)), len: e.len, roads: [], water: [], fw: [0, 0, -1], rt: [1, 0, 0], up: [0, 1, 0], tv: 1, eye: [0, 0, 100], fit: { h: 1, x: clamp(mid(0), hx, 1 - hx), y: clamp(mid(1), hy, 1 - hy) } }, pics: [dark, ...lit, z] };
  return { map, stops: all.map((s) => ({ name: s.k < 0 ? '' : s.name, dim: s.k < 0 })), pics: all.map((s) => (s.k < 0 ? Promise.resolve(null) : o.pics[s.k])), free: () => map.pics.forEach((c) => { c.width = c.height = 1; }) };
}
module.exports = { real };
