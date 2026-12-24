/* 一句话怎么断行、放不下怎么拆成几句先后说。所有气泡共用，网页 proto/run/src/bubble.js 是同一套。纯函数。 */
'use strict';
const { len, widest, big } = require('./measure.js');
const MAX = 4, LEAST = 13, STOP = /[，。！？、；：…—～」』”’）》,.!?;:)\]%]/, OPEN = /[「『“‘（《(\[]/, END = /[。！？…!?][」』”’）》)]*$/, MID = /[，、；：,;:—][」』”’）》)]*$/, TAIL = /^[的了吗呢吧啊呀着过们得地么]/, NUM = /[一二三四五六七八九十百千两半几第]$/;
const trim = t => t.replace(/ +$/, ''), cut = t => END.test(t.trim()) || MID.test(t.trim());   // 半句话只剩一个字落在行首、行尾，也尽量不要
/* 断行：不许留一个字单独成行，标点跟着上一个字算一个。放不下一行时先找句子断，再找逗号断，再匀开；数字和外文单词不拆。
   和网页 proto/run/src/dice.js 的 WRAP 是同一套算法、同一组数。每行最多 per 个字宽 */
function units(p, per) {
  const u = []; let glue = false;
  for (const c of [...p]) { const z = u[u.length - 1]; if (z && (glue || STOP.test(c) || c === ' ' || (/[A-Za-z0-9'%.:-]/.test(c) && /[A-Za-z0-9'.:-]$/.test(z) && len(z) + 1 <= per))) u[u.length - 1] += c; else u.push(c); glue = OPEN.test(c); }
  return u;
}
/* 一行一行往下排，满了就换行；末行只剩一个字就从上一行借一个下来 */
function pour(u, per, W, solo) {
  const cut = [0]; let n = 0;
  u.forEach((t, i) => { if (i > cut[cut.length - 1] && n + W[i].t > per + 0.01) { cut.push(i); n = 0; } n += W[i].f; });
  const k = cut.length - 1; while (k && solo(cut[k], u.length) && cut[k] - cut[k - 1] > 2) cut[k]--;
  return cut.map((c, i) => trim(u.slice(c, cut[i + 1]).join('')));
}
/* rough：反正放不下，不用细排。细排从最少几行起试，不许留单字的最多多试三行；长句子一行一行排，不然要算好几秒 */
const LONG = 60;
function row(p, per, rough) {
  if (len(trim(p)) <= per + 0.01) return [p];
  const u = units(p, per), n = u.length, W = u.map(t => ({ f: len(t), t: len(trim(t)) })), F = [0], N = [0];   // F 宽度、N 实字数，都从头累着
  u.forEach((t, i) => { F.push(F[i] + W[i].f); N.push(N[i] + [...t].filter(c => c !== ' ' && !STOP.test(c) && !OPEN.test(c)).length); });
  const w = (i, j) => F[j - 1] - F[i] + W[j - 1].t, lone = (i, j) => N[j] - N[i] < 2, all = F[n];
  if (rough || [...p].length > LONG) return pour(u, per, W, lone);
  const pay = u.map((t, i) => { const s = t.trim(); return i === n - 1 || END.test(s) ? 0 : MID.test(s) ? 0.12 : 0.5 + (TAIL.test(u[i + 1]) ? 0.3 : 0) + (NUM.test(s) ? 0.3 : 0) + (cut(u[i + 1]) || (i > 0 && cut(u[i - 1])) ? 0.6 : 0); });
  const low = Math.max(2, Math.ceil(u.reduce((m, t) => m + Math.min(per, len(t.replace(/ /g, ''))), 0) / (per + 0.01) - 1e-6));
  for (const strict of [true, false]) for (let K = low; K <= (strict ? Math.min(n, low + 3) : n); K++) {
    const avg = all / K, C = [Array(n + 1).fill(1e9)], B = [[]]; C[0][0] = 0;
    for (let k = 1; k <= K; k++) {
      C[k] = Array(n + 1).fill(1e9); B[k] = [];
      for (let j = k; j <= n; j++) for (let i = j - 1; i >= k - 1; i--) {
        const l = w(i, j); if (l > per + 0.01 && j - i > 1) break; if (C[k - 1][i] >= 1e9 || (strict && lone(i, j))) continue;
        const c = C[k - 1][i] + Math.pow((l - avg) / per, 2) + pay[j - 1]; if (c < C[k][j]) { C[k][j] = c; B[k][j] = i; }
      }
    }
    if (C[K][n] < 1e9) { const out = []; for (let k = K, j = n; k; j = B[k--][j]) out.unshift(trim(u.slice(B[k][j], j).join(''))); return out; }
  }
  return [p];
}
/* max：最多要几行。明摆着超过就粗排 */
const lines = (text, per, max) => { const q = Math.max(2, per), ps = String(text).split('\n'), rough = max && ps.reduce((n, p) => n + Math.max(1, Math.ceil(len(p.replace(/ /g, '')) / (q + 0.01) - 1e-6)), 0) > max; return ps.reduce((a, p) => a.concat(row(p, q, rough)), []); };
/* 从想要的大小一号一号往下试，最小 13；微信里字调大了，两头都跟着大 */
const sizes = top => { const a = [], lo = Math.max(LEAST, LEAST * big()), hi = Math.max(top * big(), lo); for (let z = hi; z > lo + 0.01; z -= 1) a.push(+z.toFixed(2)); a.push(+lo.toFixed(2)); return a; };
/* 能从哪儿拆：先句号，再逗号，实在没有就在字中间，不拆数字、外文单词，标点不落在开头 */
function spots(t) {
  const c = Array.from(t), a = [[], [], []]; let s = '';
  for (let i = 0; i < c.length - 1; i++) { s += c[i]; const n = c[i + 1]; if (STOP.test(n) || n === ' ' || OPEN.test(c[i]) || (/[A-Za-z0-9'.]/.test(c[i]) && /[A-Za-z0-9'.]/.test(n))) continue; a[n === '\n' || c[i] === '\n' || END.test(trim(s.slice(-4))) ? 0 : MID.test(trim(s.slice(-4))) ? 1 : 2].push(s.length); }
  return a;
}
/* 这一句全放得下就全放；放不下拆成两句，两句尽量一样长；还不行就先说放得下的最长一段。
   fits(字, 字号) 给出排好的样子，放不下给 null；要给一个 force，连一句都放不下时照样排。→ {...样子, text 这回说的, rest 还没说的} */
function page(text, list, fits, force) {
  const t = String(text).trim(); for (const z of list) { const g = fits(t, z); if (g) return { ...g, text: t, rest: '' }; }
  const a = spots(t.length > 400 ? t.slice(0, 400) : t), two = i => [t.slice(0, i).trim(), t.slice(i).trim()];
  if (len(t) < 110) for (const z of list) for (const k of a) { let best = null; for (const i of k) { const [p, q] = two(i), d = Math.abs(len(p) - len(q)); if ((!best || d < best.d) && fits(p, z) && fits(q, z)) best = { d, p, q }; } if (best) return { ...fits(best.p, z), text: best.p, rest: best.q }; }
  for (const z of list) for (const k of a) for (let n = k.length; n--;) if (k[n] < 100) { const [p, q] = two(k[n]), g = fits(p, z); if (g) return { ...g, text: p, rest: q }; }
  return { ...force(t, list[list.length - 1]), text: t, rest: '' };
}
/* 一个框：max 连内边距最宽多少，high 最高多少。n 给 0 就是放不下也排 */
function box(t, z, { max, high, px, py, lh, weight }, n) { const per = (max - 2 * px - 2) / z; if (n && len(t.replace(/[ \n]/g, '')) > per * n) return null; const rows = lines(t, per, MAX), h = Math.ceil(rows.length * z * lh) + 2 * py; return n && (rows.length > n || h > high) ? null : { lines: rows, size: z, w: Math.min(Math.max(max, 0), widest(rows, z, weight || 600) + 2 * px), h }; }
/* 想要 top 那么大的字，放进 q 这个框 → {lines, size, w, h, text, rest} */
const fill = (text, top, q) => page(text, sizes(top), (t, z) => box(t, z, q, MAX), (t, z) => box(t, z, q, 0));
/* 只按字宽拆：一段最多 wide 个字宽 */
const split = (t, wide) => { const g = page(t, [1], s => (len(s) <= wide ? {} : null), () => ({})); return g.rest ? [g.text].concat(split(g.rest, wide)) : [g.text]; };
/* 读完要多久：一个字 0.18 秒，至少 3 秒 */
const read = t => Math.max(3000, Array.from(t).length * 180);
module.exports = { len, lines, page, fill, split, sizes, read, widest, big, MAX, LEAST };
