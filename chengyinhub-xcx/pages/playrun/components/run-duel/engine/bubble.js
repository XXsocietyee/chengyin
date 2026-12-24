/* 一句话排成几行、多大的字。只往上长：底边贴着头顶，最多四行；上面放不下就把字缩小。右上角有胶囊，长到那么高就让开它。
   行自己断好（逗号句号不落在行首），量出来多高就是多高，才敢说一定盖不住脸。纯函数。 */
'use strict';
const SIZES = [16, 15, 14, 13, 12, 11, 10], MAX = 4, SAY = 13, STOP = /[，。！？、；：…—～」』”’）》,.!?;:)\]%]/, OPEN = /[「『“‘（《(\[]/, END = /[。！？…!?][」』”’）》)]*$/, MID = /[，、；：,;:—][」』”’）》)]*$/, TAIL = /^[的了吗呢吧啊呀着过们得地么]/, NUM = /[一二三四五六七八九十百千两半几第]$/;
const wide = c => (/[\x20-\x7e]/.test(c) ? (/[ ilj.,;:!'|]/.test(c) ? 0.3 : /[mwMW@]/.test(c) ? 0.9 : c === '1' ? 0.5 : 0.58) : 1);
const len = t => [...t].reduce((n, c) => n + wide(c), 0), trim = t => t.replace(/ +$/, ''), cut = t => END.test(t.trim()) || MID.test(t.trim());   // 半句话只剩一个字落在行首、行尾，也尽量不要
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
/* o: {W, bottom 气泡底边最低到哪, top 最高能到哪, cap: {left, bottom} 胶囊} → {size, lines, w, h, y, right} */
function layout(text, o) {
  const cap = o.cap || { left: o.W, bottom: 0 }, room = o.bottom - o.top; let last = null;
  for (const size of SIZES) for (const beside of [false, true]) {      // 先当够不着胶囊排；够着了再让开它重排一次
    const px = Math.round(size * 1.125), py = Math.round(size * 0.8), lh = Math.round(size * 1.5), right = beside ? cap.left - 8 : o.W - 14, max = Math.min(270, right - 14), rows = lines(text, Math.min(SAY * 16 / size, (max - px * 2) / size), MAX), n = Math.min(rows.length, MAX), h = n * lh + py * 2, y = o.bottom - h;
    if (!beside && y < cap.bottom + 4) continue;
    last = { size, px, py, lh, right, lines: rows, w: Math.min(max, Math.ceil(Math.max(...rows.map(len)) * size) + px * 2), h, y };
    if (rows.length <= MAX && h <= room) return last;
  }
  if (last.lines.length > MAX) { const k = last.lines.slice(0, MAX); k[MAX - 1] = [...k[MAX - 1]].slice(0, -1).join('') + '…'; last.lines = k; }
  return last;
}
const even = (text, per) => lines(text, per).join('\n');
module.exports = { layout, len, even, lines, SAY };
