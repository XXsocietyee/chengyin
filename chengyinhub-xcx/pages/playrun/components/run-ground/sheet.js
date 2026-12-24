/* 故事那张纸上的几样东西，ground.js 和 paper.js 铺的是同一张。x 画笔，W、H 纸多大，r 随机数（先后不能换）。 */
/* 一根纤维 */
const hair = (x, a, c, L, g, e) => { x.moveTo(a, c); x.quadraticCurveTo(a + Math.cos(g + e) * L * .5, c + Math.sin(g + e) * L * .5, a + Math.cos(g) * L, c + Math.sin(g) * L); };
/* 斑：n 没有就不撒 */
const specks = (x, n, W, H, r) => { if (!n) return; x.fillStyle = 'rgba(78,52,26,.22)'; for (let i = 0; i < n; i++) x.fillRect(r() * W, r() * H, .4 + r() * .9, .4 + r() * .9); }; /* ds-ok 纸上的斑 */
/* 两边发黄 */
const aged = (x, P, W, H) => { if (P.fox) [[0, 1], [W, -1]].forEach(([a, s]) => { const g = x.createLinearGradient(a, 0, a + s * 34, 0); g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)'); x.fillStyle = g; x.fillRect(Math.min(a, a + s * 34), 0, 34, H); }); }; /* ds-ok 同上 */
/* 两边的红格线 */
const rules = (x, W, H) => [[24, 1.3, .5], [W - 24, 1.3, .5], [28, .6, .38], [W - 28, .6, .38]].forEach(([a, w, q]) => { x.fillStyle = 'rgba(178,46,36,' + q + ')'; x.fillRect(a - w / 2, 0, w, H); }); /* ds-ok 同上 */
module.exports = { hair, specks, aged, rules };
