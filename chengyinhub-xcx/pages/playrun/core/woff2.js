// 读 woff2 里每个字的轮廓，给 q-kit/pen.js 用。woff2 = 一张目录 + 一整段 brotli；那一段由微信的 readCompressedFile 解开，这里只认解开以后的排法。
// 轮廓换过写法（规范 5.1 的 glyf transform）：七条流挨着放，每个字从哪开始要从头数一遍；数完一次，之后要哪个字读哪个字。
const TAGS = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill';

/** 目录 → { at: 每张表在解开后的数据里从哪开始, from, size: brotli 那一段在文件里的位置 } */
function head(buf) {
  const v = new DataView(buf);
  if (v.getUint32(0) !== 0x774f4632) throw new Error('不是 woff2');
  let p = 48, sum = 0;
  const at = {}, len = () => { let n = 0, b; do { b = v.getUint8(p); p += 1; n = n * 128 + (b & 127); } while (b & 128); return n; };
  for (let i = v.getUint16(12); i > 0; i -= 1) {
    const f = v.getUint8(p), k = f & 63, way = f >> 6; p += 1;
    let tag = TAGS.substr(k * 5, 4);
    if (k === 63) { tag = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3)); p += 4; }
    const outline = tag === 'glyf' || tag === 'loca';
    if (way !== 0) throw new Error(`没见过的写法 ${tag}`);
    let n = len(); if (outline) n = len();   // 换过写法的，占多少看第二个数
    at[tag] = sum; sum += n;
  }
  return { at, from: p, size: v.getUint32(20), sum };
}

/** 解开后的数据 → g => null（空的字）| { part: 拼字的几块从哪开始 } | { ends, xs, ys, on } */
function glyphs(buf, glyf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), n = v.getUint16(glyf + 4), s = [];
  for (let i = 0, p = glyf + 36; i < 7; i += 1) { s.push(p); p += v.getUint32(glyf + 8 + i * 4); }
  let q = 0;
  const short = () => { const b = u8[q]; q += 1; if (b === 253) { q += 2; return u8[q - 2] * 256 + u8[q - 1]; } if (b === 255) { q += 1; return u8[q - 1] + 253; } if (b === 254) { q += 1; return u8[q - 1] + 506; } return b; };
  const pts = new Uint32Array(n), flg = new Uint32Array(n), xy = new Uint32Array(n), cmp = new Uint32Array(n);
  let a = s[1], b = s[2], c = s[3], d = s[4];
  for (let g = 0; g < n; g += 1) {
    const k = v.getInt16(s[0] + g * 2);
    pts[g] = a; flg[g] = b; xy[g] = c; cmp[g] = d;
    if (k > 0) {
      let m = 0; q = a; for (let i = 0; i < k; i += 1) m += short(); a = q;
      for (const to = b + m; b < to; b += 1) { const f = u8[b] & 127; c += f < 84 ? 1 : f < 120 ? 2 : f < 124 ? 3 : 4; }
      q = c; short(); c = q;
    } else if (k < 0) {
      let f = 32, hint = 0;
      while (f & 32) { f = v.getUint16(d); d += 4 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 64 ? 4 : f & 128 ? 8 : 0); hint |= f & 256; }
      if (hint) { q = c; short(); c = q; }
    }
  }
  const sign = (f, z) => (f & 1 ? z : -z);
  return (g) => {
    const k = v.getInt16(s[0] + g * 2); if (!k) return null; if (k < 0) return { part: cmp[g] };
    const ends = [], xs = [], ys = [], on = []; let m = 0, x = 0, y = 0, p = xy[g];
    q = pts[g]; for (let i = 0; i < k; i += 1) { m += short(); ends.push(m - 1); }
    for (let i = 0; i < m; i += 1) {
      const w = u8[flg[g] + i], f = w & 127, h = u8[p], j = u8[p + 1];
      if (f < 10) { y += sign(f, ((f & 14) << 7) + h); p += 1; } else if (f < 20) { x += sign(f, (((f - 10) & 14) << 7) + h); p += 1; } else if (f < 84) { const z = f - 20; x += sign(f, 1 + (z & 48) + (h >> 4)); y += sign(f >> 1, 1 + ((z & 12) << 2) + (h & 15)); p += 1; } else if (f < 120) { const z = f - 84; x += sign(f, 1 + (Math.floor(z / 12) << 8) + h); y += sign(f >> 1, 1 + (((z % 12) >> 2) << 8) + j); p += 2; } else if (f < 124) { x += sign(f, (h << 4) + (j >> 4)); y += sign(f >> 1, ((j & 15) << 8) + u8[p + 2]); p += 3; } else { x += sign(f, (h << 8) + j); y += sign(f >> 1, (u8[p + 2] << 8) + u8[p + 3]); p += 4; }
      xs.push(x); ys.push(y); on.push(w < 128);
    }
    return { ends, xs, ys, on };
  };
}

module.exports = { head, glyphs };
