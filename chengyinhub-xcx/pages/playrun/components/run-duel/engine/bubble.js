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
function row(p, per) {
  if (len(trim(p)) <= per + 0.01) return [p];
  const u = units(p, per), n = u.length, w = (i, j) => len(trim(u.slice(i, j).join(''))), lone = (i, j) => [...u.slice(i, j).join('')].filter(c => c !== ' ' && !STOP.test(c) && !OPEN.test(c)).length < 2, all = len(p);
  for (const strict of [true, false]) for (let K = 2; K <= n; K++) {
    const avg = all / K, C = [Array(n + 1).fill(1e9)], B = [[]]; C[0][0] = 0;
    for (let k = 1; k <= K; k++) {
      C[k] = Array(n + 1).fill(1e9); B[k] = [];
      for (let j = k; j <= n; j++) for (let i = j - 1; i >= k - 1; i--) {
        const l = w(i, j); if (l > per + 0.01 && j - i > 1) break; if (C[k - 1][i] >= 1e9 || (strict && lone(i, j))) continue;
        const s = u[j - 1].trim(), c = C[k - 1][i] + Math.pow((l - avg) / per, 2) + (j === n || END.test(s) ? 0 : MID.test(s) ? 0.12 : 0.5 + (TAIL.test(u[j]) ? 0.3 : 0) + (NUM.test(s) ? 0.3 : 0) + (cut(u[j]) || (j > 1 && cut(u[j - 2])) ? 0.6 : 0)); if (c < C[k][j]) { C[k][j] = c; B[k][j] = i; }
      }
    }
    if (C[K][n] < 1e9) { const out = []; for (let k = K, j = n; k; j = B[k--][j]) out.unshift(trim(u.slice(B[k][j], j).join(''))); return out; }
  }
  return [p];
}
const lines = (text, per) => String(text).split('\n').reduce((a, p) => a.concat(row(p, Math.max(2, per))), []);
/* o: {W, bottom 气泡底边最低到哪, top 最高能到哪, cap: {left, bottom} 胶囊} → {size, lines, w, h, y, right} */
function layout(text, o) {
  const cap = o.cap || { left: o.W, bottom: 0 }, room = o.bottom - o.top; let last = null;
  for (const size of SIZES) for (const beside of [false, true]) {      // 先当够不着胶囊排；够着了再让开它重排一次
    const px = Math.round(size * 1.125), py = Math.round(size * 0.8), lh = Math.round(size * 1.5), right = beside ? cap.left - 8 : o.W - 14, max = Math.min(270, right - 14), rows = lines(text, Math.min(SAY * 16 / size, (max - px * 2) / size)), n = Math.min(rows.length, MAX), h = n * lh + py * 2, y = o.bottom - h;
    if (!beside && y < cap.bottom + 4) continue;
    last = { size, px, py, lh, right, lines: rows, w: Math.min(max, Math.ceil(Math.max(...rows.map(len)) * size) + px * 2), h, y };
    if (rows.length <= MAX && h <= room) return last;
  }
  if (last.lines.length > MAX) { const k = last.lines.slice(0, MAX); k[MAX - 1] = [...k[MAX - 1]].slice(0, -1).join('') + '…'; last.lines = k; }
  return last;
}
const even = (text, per) => lines(text, per).join('\n');
module.exports = { layout, len, even, lines, SAY };
