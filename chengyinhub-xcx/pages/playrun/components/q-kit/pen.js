'use strict';
// 手写体的第二条路：真机的画布认不到装进来的字体，这里直接读字体文件里每个字的轮廓，在画布上描出来。
// 字体没到、或这个字字体里没有，就照旧用 ctx.fillText。用法见 API.md「手写字」。
// 正在等的字体（wait）：那几个字先空着，不先写成别的字体。不等了（shut）：这一题一直用后面的字体，到了也不换。谁等、等多久在 core/fonts.js。
const files = new Map();   // 字体名 → [读好的字体文件]
const due = new Set(), off = new Set();
let gap = false;           // 等的时候有字空着
const ready = (n) => files.has(n) && !off.has(n);
const bare = (n) => n.replace(/["']/g, '').trim();
const FAMILY = /^(?:(\d+|bold|normal)\s+)?([\d.]+)px\s+(.+)$/;

/** 读 TTF（glyf 轮廓）。只取画字要的几张表。woff 是 core/woff2.js 读好的 { at, glyph }，这时 buf 是解开后的那一段 */
function parse(buf, woff) {
  const v = new DataView(buf), at = woff ? woff.at : {}, u16 = (p) => v.getUint16(p), i16 = (p) => v.getInt16(p), u32 = (p) => v.getUint32(p);
  if (!woff && u32(0) !== 0x00010000 && u32(0) !== 0x74727565) throw new Error('不是 TTF');
  for (let i = 0, n = woff ? 0 : u16(4); i < n; i += 1) { const p = 12 + i * 16; at[String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3))] = u32(p + 8); }
  const em = u16(at.head + 18), long = i16(at.head + 50), nh = u16(at.hhea + 34), os = at['OS/2'], up = os ? i16(os + 68) : i16(at.hhea + 4), down = os ? i16(os + 70) : i16(at.hhea + 6), cache = new Map();
  let sub = 0, f12 = 0;
  for (let i = 0, n = u16(at.cmap + 2); i < n; i += 1) { const p = at.cmap + u32(at.cmap + 8 + i * 8), f = u16(p); if (f === 12) f12 = p; else if (f === 4) sub = p; }
  const loca = (g) => at.glyf + (long ? u32(at.loca + g * 4) : u16(at.loca + g * 2) * 2);

  function id(code) {
    if (f12) {
      for (let lo = 0, hi = u32(f12 + 12) - 1; lo <= hi;) { const m = (lo + hi) >> 1, p = f12 + 16 + m * 12; if (code < u32(p)) hi = m - 1; else if (code > u32(p + 4)) lo = m + 1; else return u32(p + 8) + code - u32(p); }
      return 0;
    }
    if (!sub || code > 0xffff) return 0;
    const n2 = u16(sub + 6);
    for (let lo = 0, hi = n2 / 2 - 1; lo <= hi;) {
      const m = (lo + hi) >> 1, end = sub + 14 + m * 2, a = u16(end + n2 + 2);
      if (code > u16(end)) lo = m + 1; else if (code < a) hi = m - 1;
      else { const d = u16(end + n2 * 2 + 2), rp = end + n2 * 3 + 2, r = u16(rp); if (!r) return (code + d) & 0xffff; const g = u16(rp + r + (code - a) * 2); return g && (g + d) & 0xffff; }
    }
    return 0;
  }

  /** 一个字的轮廓：[[起点x,起点y, 控制x,控制y,x,y, …], …]，y 朝上 */
  function outline(g, deep) {
    const w = woff ? woff.glyph(g) : null, out = [];
    if (woff ? !w : loca(g) === loca(g + 1)) return out;
    let p = woff ? w.part : loca(g);
    const n = woff ? (w.ends ? w.ends.length : -1) : i16(p); if (!woff) p += 10;
    if (n < 0) {
      if (deep > 4) return out;
      for (let more = 1; more;) {
        const fl = u16(p), sg = u16(p + 2); p += 4;
        const wide = fl & 1, dx = wide ? i16(p) : v.getInt8(p), dy = wide ? i16(p + 2) : v.getInt8(p + 1); p += wide ? 4 : 2;
        let a = 1, b = 0, c = 0, d = 1; const q = () => { p += 2; return i16(p - 2) / 16384; };
        if (fl & 8) a = d = q(); else if (fl & 0x40) { a = q(); d = q(); } else if (fl & 0x80) { a = q(); b = q(); c = q(); d = q(); }
        const ox = fl & 2 ? dx : 0, oy = fl & 2 ? dy : 0;
        outline(sg, (deep || 0) + 1).forEach((r) => { const t = []; for (let i = 0; i < r.length; i += 2) t.push(a * r[i] + c * r[i + 1] + ox, b * r[i] + d * r[i + 1] + oy); out.push(t); });
        more = fl & 0x20;
      }
      return out;
    }
    if (w) { rings(w, out); return out; }
    const ends = []; for (let i = 0; i < n; i += 1) { ends.push(u16(p)); p += 2; }
    p += 2 + u16(p);
    const N = ends[n - 1] + 1, fs = []; while (fs.length < N) { const f = v.getUint8(p); p += 1; fs.push(f); if (f & 8) { for (let r = v.getUint8(p); r > 0; r -= 1) fs.push(f); p += 1; } }
    const axis = (s, same) => { let q = 0; return fs.map((f) => { if (f & s) { q += f & same ? v.getUint8(p) : -v.getUint8(p); p += 1; } else if (!(f & same)) { q += i16(p); p += 2; } return q; }); };
    const xs = axis(2, 16), ys = axis(4, 32);
    rings({ ends, xs, ys, on: fs.map((f) => f & 1) }, out);
    return out;
  }
  // 点连成圈
  function rings({ ends, xs, ys, on }, out) {
    ends.forEach((e, k) => {
      const s = k ? ends[k - 1] + 1 : 0, m = e - s + 1, P = (i) => { const j = s + (i % m + m) % m; return [xs[j], ys[j], on[j]]; }, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1];
      if (m < 2) return;
      let i0 = 0; while (i0 < m && !P(i0)[2]) i0 += 1;
      const none = i0 === m, st = none ? mid(P(0), P(-1)) : P(i0), r = [st[0], st[1]], from = none ? 0 : i0 + 1; let c = null;
      for (let i = 0; i < (none ? m : m - 1); i += 1) { const q = P(from + i); if (q[2]) { const h = c || q; r.push(h[0], h[1], q[0], q[1]); c = null; } else { if (c) { const h = mid(c, q); r.push(c[0], c[1], h[0], h[1]); } c = q; } }
      const h = c || st; r.push(h[0], h[1], st[0], st[1]); out.push(r);
    });
  }
  return {
    em, up: up / (up - down), down: down / (up - down),   // 上下沿按一个字高折算，和浏览器的 middle、top 一样
    glyph(ch) {
      const code = ch.codePointAt(0); let g = cache.get(code);
      if (g === undefined) { const i = id(code); g = i ? { w: u16(at.hmtx + Math.min(i, nh - 1) * 4) / em, r: outline(i, 0) } : null; cache.set(code, g); }
      return g;
    },
  };
}

/** 放进一份字体文件（TTF 的 ArrayBuffer，或 woff2 解开后的那一段加 woff）。同一个名字可以放好几份切片 */
function add(family, buf, woff) { const f = parse(buf, woff); files.set(family, (files.get(family) || []).concat(f)); }

/** 每个字由谁写：字体里有的描轮廓；没有的那个字、排在手写体前面的英文字体管的字，照旧用系统写。没有手写体就回 null，整句照旧 */
function lay(ctx, text, font) {
  const m = FAMILY.exec(font || ''); if (!m) return null;
  const names = m[3].split(',').map(bare), at = names.findIndex((n) => ready(n) || due.has(n));
  if (at < 0) return null;
  if (due.has(names[at])) { gap = true; return null; }
  const set = files.get(names[at]), z = Number(m[2]), gs = [];
  for (const ch of String(text)) {
    let f = null, g = null;
    if (!at || ch > '\u2e7f') for (f of set) { g = f.glyph(ch); if (g) break; }
    if (g) gs.push({ f, r: g.r, w: g.w * z }); else { ctx.font = font; gs.push({ ch, w: ctx.measureText(ch).width }); }
  }
  return { z, gs, bold: m[1] === 'bold' || Number(m[1]) >= 600, w: gs.reduce((a, g) => a + g.w, 0) };
}

function put(ctx, L, x, y, way) {
  const al = ctx.textAlign, bl = ctx.textBaseline, rest = [];
  let px = x - (al === 'center' ? L.w / 2 : al === 'right' || al === 'end' ? L.w : 0);
  ctx.beginPath();
  L.gs.forEach((g) => {
    if (g.f) {
      const k = L.z / g.f.em, y0 = y + (bl === 'middle' ? (g.f.up + g.f.down) / 2 : bl === 'top' || bl === 'hanging' ? g.f.up : bl === 'bottom' || bl === 'ideographic' ? g.f.down : 0) * L.z;
      g.r.forEach((r) => { ctx.moveTo(px + r[0] * k, y0 - r[1] * k); for (let i = 2; i < r.length; i += 4) ctx.quadraticCurveTo(px + r[i] * k, y0 - r[i + 1] * k, px + r[i + 2] * k, y0 - r[i + 3] * k); ctx.closePath(); });
    } else rest.push([g.ch, px]);
    px += g.w;
  });
  ctx[way]();
  if (L.bold && way === 'fill') { const s = ctx.strokeStyle, w = ctx.lineWidth, j = ctx.lineJoin; ctx.strokeStyle = ctx.fillStyle; ctx.lineJoin = 'round'; ctx.lineWidth = L.z / Math.min(32, Math.max(24, 24 + (L.z - 9) * 8 / 27)); ctx.stroke(); ctx.strokeStyle = s; ctx.lineWidth = w; ctx.lineJoin = j; }   // 浏览器给没有粗体的字体加粗就是这么多
  if (rest.length) { ctx.textAlign = 'left'; rest.forEach((q) => ctx[`${way}Text`](q[0], q[1], y)); ctx.textAlign = al; }
}

/** 不等了的字体从名单里拿掉，免得它半路装好，同一题里字变样 */
const keep = (font) => { const m = off.size && FAMILY.exec(font || ''); return m ? font.slice(0, font.length - m[3].length) + (m[3].split(',').filter((n) => !off.has(bare(n))).join(',') || 'serif') : font; };
const empty = (font) => { const m = due.size && FAMILY.exec(font || ''), n = m && m[3].split(',').map(bare).find((x) => ready(x) || due.has(x)); return !!n && due.has(n); };
const write = (way) => (ctx, text, x, y, font) => { const L = lay(ctx, text, font); if (L) put(ctx, L, x, y, way); else if (!empty(font)) { ctx.font = keep(font); ctx[`${way}Text`](text, x, y); } };
/** 代替 ctx.fillText、ctx.strokeText。font 要单独给：有的手机读 ctx.font 读不回认不得的字体名 */
const fill = write('fill'), stroke = write('stroke');
/** 代替 ctx.measureText(text).width */
function width(ctx, text, font) { const L = lay(ctx, text, font); if (L) return L.w; ctx.font = keep(font); return ctx.measureText(text).width; }

const jobs = new Map();
/** 下一份字体文件放进来，一个地址只下一次。没下到回 false，下次还能再下；谁都不等它 */
function load(family, url, api = typeof wx === 'undefined' ? null : wx) {
  if (jobs.has(url)) return jobs.get(url);
  const job = new Promise((ok, no) => {
    api.downloadFile({ url, fail: no, success: (r) => (r.statusCode === 200 ? api.getFileSystemManager().readFile({ filePath: r.tempFilePath, success: (f) => ok(f.data), fail: no }) : no(new Error(`字体 ${r.statusCode}`))) });
  }).then((buf) => { add(family, buf); return true; }).catch(() => { jobs.delete(url); return false; });
  jobs.set(url, job);
  return job;
}

module.exports = { add, load, fill, stroke, width, has: (family) => files.has(family), clear: () => { files.clear(); due.clear(); off.clear(); gap = false; },
  /** 等这几份：给空的就是不等了 */
  wait(names) { due.clear(); names.forEach((n) => due.add(n)); gap = false; },
  /** 这一题不用这几份：给空的就是都能用 */
  shut(names) { off.clear(); names.forEach((n) => off.add(n)); },
  /** 有字正空着 */
  blank: () => due.size > 0 && gap,
  /** 普通文字也有字空着（选字的候选字） */
  miss() { gap = true; } };
