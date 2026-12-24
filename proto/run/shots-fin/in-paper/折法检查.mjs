/* 折法小检查：node 折法检查.mjs。直接读 in-paper.js 里那张卡，角度从 0 到 90 走 181 步。
   1 每一片每条边长度不变，和底页、背页粘住的点不离开；2 撑条两头够得着；3 V 形折的小三角三条边不变；4 合上时没有一点伸出卡外、整张是平的；5 途中没有一层穿出两页之间 */
import fs from 'fs'; import vm from 'vm';
const src = fs.readFileSync(new URL('../../src/fin/in-paper.js', import.meta.url), 'utf8'), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), DREAM = {of: {}};
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
vm.runInNewContext(src, {DREAM, clamp, rng, FIN: {seg: 0, mix: (a, b, u) => a + (b - a) * u, E: {}}, Math, Array, Float32Array, console});
const {FOLD: F, card} = DREAM.of['in-paper'], g = [.5, .5, .5], C = {snow: g, cream: g, warm: g, deep: g, mid: g, dusk: g, sky: g, r: .6}, D = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), bad = {}, fail = (k, s) => { (bad[k] = bad[k] || []).push(s); }; let n = 0, worst = 0, reach = 0, thick = 0;
for (const part of ['front', 'back']) for (let seed = 1; seed <= 6; seed++) { const S = card({seed: seed * 97}, C, part);
  const at = (o, q, p) => o.k === 'g' ? F.ground(q, p[0], p[1], o.n0) : o.k === 'v' ? F.at(q, o.v.x0, o.b, p[1], 0, p[0] - o.v.x0, Math.abs(o.v.c), o.v.c < 0 ? -1 : 1) : F.at(q, p[0], o.b, p[1], o.n0);
  let ref = null; for (let i = 0; i <= 180; i++) { const q = i / 180 * Math.PI / 2, G = [0, Math.cos(q), Math.sin(q)], all = []; S.pts.forEach((o, k) => {
      if (o.k === 's') { /* 撑条：一头在背页 a 处，一头在离折线 b 的那层上，方向始终平行底页 */ const p0 = F.at(q, o.x, 0, o.a), p1 = F.at(q, o.x, o.b, o.a); all.push([k, [D(p0, p1)]]); if (Math.abs(D(p0, p1) - o.b) > 1e-6) fail('撑条', k); const layer = S.pts.some(l => l.k === 'l' && Math.abs(l.b - o.b) < 1e-9 && Math.min(...l.p.map(v => v[0])) <= o.x + o.w / 2 && Math.max(...l.p.map(v => v[0])) >= o.x - o.w / 2 && Math.max(...l.p.map(v => v[1])) >= o.a - .06); if (!i && !layer) fail('撑条没粘到东西', JSON.stringify(o)); return; }
      if (o.k === 'tab') { const v = Math.atan(1 / o.c), A = F.at(q, o.x0, o.b, 0), B = [A[0], A[1] + G[1] * o.l, A[2] + G[2] * o.l], E = F.at(q, o.x0, o.b, o.l * Math.cos(v), 0, o.s * o.l * Math.sin(v), o.c, 1); all.push([k, [D(A, B), D(B, E), D(E, A)]]); return; }
      const P = o.p.map(p => at(o, q, p)); all.push([k, P.map((a, j) => D(a, P[(j + 1) % P.length]))]); n++;
      if (o.k === 'l' && o.p.some(p => p[1] < .001)) P.forEach((a, j) => { if (o.p[j][1] < .001 && D([0, a[1], a[2] - o.n0], G.map(v => v * o.b)) > 1e-6) fail('脚离开底页', k); });
      if (i > 0 && o.b > 0) P.forEach(a => { if (a[2] < -1e-6 - Math.abs(o.n0)) fail('穿到背页后面', k); });
      if (!i) { P.forEach(a => { reach = Math.max(reach, a[1]); thick = Math.max(thick, Math.abs(a[2])); if (a[1] > F.PL + 1e-6 || a[1] < -1e-6 || Math.abs(a[0]) > F.PW / 2 + 1e-6) fail('合上时露出来', `${part} 第${k}片 ${o.tag || o.k} b=${o.b} (${a.map(v => v.toFixed(2))})`); }); } });
    if (!ref) ref = all; all.forEach(([k, L], j) => L.forEach((v, m) => { const e = Math.abs(v - ref[j][1][m]); worst = Math.max(worst, e); if (e > 1e-6) fail('边长变了', k); })); } }
console.log(`查了 ${n} 次片；边长最大误差 ${worst.toExponential(1)}；合上时离折线最远 ${reach.toFixed(2)}（卡长 ${F.PL}），叠起来最厚 ${thick.toFixed(2)}`); const ks = Object.keys(bad); ks.forEach(k => console.log('✗ ' + k + ' ×' + bad[k].length + '：' + [...new Set(bad[k])].slice(0, 8).join('；'))); console.log(ks.length ? '没过' : '全过'); process.exit(ks.length ? 1 : 0);
