/* 宠物不出屏：每只、每个动作最宽的那一格往左、往右伸多远（画图身高的百分之几，从切图上量的），左右离屏边至少 8，多留 2 给身子一颤。
   放不下就往屏里收；还放不下就站远一点、小一点，最多到九成。 */
'use strict';
const ACTS = 'idle walk walkr walkf walkb walkq sniff cheer sad talk poke'.split(' ');
const PETS = {
  peng: '53,53 55,51 51,55 59,57 55,54 57,44 53,53 64,64 52,52 81,82 54,55',
  douya: '28,28 35,28 28,35 31,30 29,29 36,26 40,27 36,36 34,33 49,49 29,29',
  gudu: '44,44 48,40 44,47 44,46 46,46 48,37 51,41 47,49 46,46 55,54 41,44',
  mashu: '52,53 42,49 51,47 55,56 53,55 51,43 58,49 57,57 40,40 53,53 52,55',
  mian: '41,41 41,40 38,41 44,44 40,43 42,39 49,37 45,45 42,42 52,52 41,41'
};
const EDGE = 10, LEAST = 0.9;
const reach = (pet, act) => { const i = Math.max(0, ACTS.indexOf(act)); return (PETS[pet] || PETS.peng).split(' ')[i].split(',').map(v => v / 100); };
/* q {x, near} 想站的地方；tall 站在最近处多高；r [左, 右]；f 压扁了宽几倍、p 歪了往外探多少，这两样只管往里让，不管大小，不然一蹦一大一小；W 屏宽；l {x, z} 镜头盯着哪、放大几倍 → 收进来以后的 {x, near} */
function inside(q, tall, r, W, l, f, p) {
  const z = l && l.z > 1 ? l.z : 1, o = l ? l.x : 0, a = (EDGE - o) / z + o, b = (W - EDGE - o) / z + o, k = Math.max(LEAST, Math.min(1, (b - a) / ((r[0] + r[1]) * tall * q.near))), t = tall * q.near * k;
  const lo = a + (r[0] * f + p) * t, hi = b - (r[1] * f + p) * t, x = W / 2 * (1 + q.x), at = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, x)); return { x: at === x ? q.x : at / (W / 2) - 1, near: q.near * k };
}
module.exports = { reach, inside, EDGE, LEAST };
