/* 解开压过的数据表：外面一层 base64，里面是裸 deflate（RFC 1951，python 的 zlib、wbits=-15 压出来的那种）。
   只解打进包里的固定数据，不认坏数据。出来是一串 ASCII 字符。 */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

function bytesOf(text) {
  const at = {}, out = []; let v = 0, k = 0;
  for (let i = 0; i < 64; i++) at[ABC[i]] = i;
  for (const c of text) { v = (v << 6 | at[c]) & 0xffff; k += 6; if (k > 7) { k -= 8; out.push(v >> k & 255); } }
  return out;
}
/* 每个符号的码长 → n 每种长度几个，s 按码排好的符号 */
function table(len) {
  const n = Array(16).fill(0), s = [];
  for (let k = 1; k < 16; k++) len.forEach((l, i) => { if (l === k) { n[k]++; s.push(i); } });
  return { n, s };
}
function inflate(text) {
  const src = bytesOf(text), out = []; let p = 0, last = 0;
  const bits = (k) => { let v = 0; for (let i = 0; i < k; i++, p++) v |= (src[p >> 3] >> (p & 7) & 1) << i; return v; };
  const next = (t) => { for (let k = 1, code = 0, first = 0, i = 0; ; k++) { code |= bits(1); if (code - first < t.n[k]) return t.s[i + code - first]; i += t.n[k]; first = first + t.n[k] << 1; code <<= 1; } };
  while (!last) {
    last = bits(1);
    const kind = bits(2), len = []; let a = 288, b = 30;
    if (kind === 1) for (let i = 0; i < 318; i++) len.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : i < 288 ? 8 : 5);   // 固定码表；太短的数据 zlib 会用它
    else if (kind !== 2) throw new Error('inflate');   // 原样存的那种，文字压不出来
    const q = Array(19).fill(0); if (kind === 2) { a = bits(5) + 257; b = bits(5) + 1; const c = bits(4) + 4; for (let i = 0; i < c; i++) q[ORDER[i]] = bits(3); }
    const t = table(q);
    while (len.length < a + b) { const s = next(t); if (s < 16) len.push(s); else for (let v = s < 17 ? len[len.length - 1] : 0, k = s < 17 ? 3 + bits(2) : s < 18 ? 3 + bits(3) : 11 + bits(7); k > 0; k--) len.push(v); }
    const L = table(len.slice(0, a)), D = table(len.slice(a));
    for (let s; (s = next(L)) !== 256;) {
      if (s < 256) { out.push(String.fromCharCode(s)); continue; }
      s -= 257; const e = s < 8 || s > 27 ? 0 : (s >> 2) - 1, n = s > 27 ? 258 : s < 8 ? s + 3 : (4 + (s & 3) << e) + 3 + bits(e);
      const d = next(D), f = d < 4 ? 0 : (d >> 1) - 1, back = d < 4 ? d + 1 : (2 + (d & 1) << f) + 1 + bits(f);
      for (let i = 0; i < n; i++) out.push(out[out.length - back]);
    }
  }
  return out.join('');
}
module.exports = { inflate };
