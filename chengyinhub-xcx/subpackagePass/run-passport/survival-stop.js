// 末世那本前面的各站、走过的那条线。都直接印在再生纸上：图是两块版套出来的（青黑的网点、橘红的线，没对准），几点到的是喷漆漏版，章是红橡皮。
// 单位是页面像素，(0, 0) 是这一面的左上角。o：{seed, date, route, make, rest, k 画布比页面密几倍}
const { SEAL, HEX, fat, random, seedOf, clamp: cl } = require('./kit.js');
const { freeCanvas } = require('./lib/core/canvas.js');
const tone = require('./skins/passport-survival.js');

const rgb = (f) => f(1).match(/[\d.]+/g).slice(0, 3).map((v) => v / 255), TAU = Math.PI * 2;
const GREEN = rgb(tone.green).map((v) => v * .62), ORANGE = rgb(tone.orange);
const EDGE = .045, LINE = 1.22, TINY = .0235;       // 离边、行高、最小的字（页宽的倍数，和 kit.js 的 words 同一个）
const noise = (R, n) => { const N = Float32Array.from({ length: n * n }, R); return (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = i & n - 1, q = i + 1 & n - 1, y = (j & n - 1) * n, z = (j + 1 & n - 1) * n; return (N[y + p] * (1 - a) + N[y + q] * a) * (1 - b) + (N[z + p] * (1 - a) + N[z + q] * a) * b; }; };

/* ---------- 图：两块版 ---------- */
// 回一张 w × h 的墨，透明底，正片叠到纸上。大图分几段算，中间让帧。w 是页宽，网点的粗细跟它走
async function plate(im, w, h, W, { k, make, rest, seed, fine = 1 }) {
  const m = Math.max(1, Math.round(w * k)), n = Math.max(1, Math.round(h * k)), c = make(m, n), x = c.getContext('2d'), z = Math.max(m / im.width, n / im.height), a = m / z, b = n / z;
  x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - a) / 2, (im.height - b) * .42, a, b, 0, 0, m, n);
  const I = x.getImageData(0, 0, m, n), d = I.data, L = new Uint8Array(m * n), hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < L.length; i += 1, j += 4) { const v = L[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; hist[v] += 1; }
  // 太黑、太灰的照片先拉开：最暗的 3% 到最亮的 3%，中间调往亮里抬，墨不糊成一团
  const cut = (from, step) => { let s = 0, i = from; while (s < L.length * .03 && i >= 0 && i < 256) { s += hist[i]; i += step; } return i - step; }, lo = cut(0, 1), hi = Math.max(lo + 24, cut(255, -1)); let sum = 0; for (let i = 0; i < 256; i += 1) sum += cl((i - lo) / (hi - lo)) * hist[i];
  const g = cl(Math.log(.56) / Math.log(cl(sum / L.length, .06, .94)), .42, 1.5), D = Float32Array.from({ length: 256 }, (_, i) => 1 - Math.pow(cl((i - lo) / (hi - lo)), g));
  await rest();
  const R = random(seed), N = noise(R, 64), f = TAU / Math.max(3.2, W * .0088 * fine * k) * .7071, p = TAU / Math.max(3, W * .0068 * fine * k), A = Float32Array.from({ length: m + n }, (_, i) => Math.cos(i * f) * .25), B = Float32Array.from({ length: m + n }, (_, i) => Math.cos((i - n) * f) * .25), C = Float32Array.from({ length: m + n * 3 }, (_, i) => Math.cos(i * p * .316) * .5 + .5);
  const ox = Math.round(W * .0046 * k), oy = Math.round(W * .003 * k), e = W * .011 * fine * k, q = 1 / (W * k), T = [0, 0, 0];
  for (let y = 0; y < n; y += 1) {
    if (y % 160 === 159) await rest();
    const ey = Math.min(y, n - 1 - y), Y = Math.max(0, y - oy) * m;
    for (let u = 0; u < m; u += 1) {
      const i = y * m + u, j = i * 4, edge = Math.min(u, m - 1 - u, ey), big = N(u * q * 9, y * q * 9), s = D[L[i]], o = D[L[Y + Math.max(0, u - ox)]], warm = (d[j] - d[j + 2]) / 255;
      let ink = 1 - Math.max(0, big - .62) * 1.1; if (edge < e * 1.6) ink *= cl((edge - e * (N(u * q * 37, y * q * 37) * .55 + N(u * q * 170 + 9, y * q * 170) * .32 + big * .5 - .2)) * .8);
      // 青黑：一半网点一半实墨，脸和字还认得出；橘红：平一点，暖的地方多
      const a1 = ink * cl(.42 * s * s + .62 * cl((s * 1.06 - (.5 + A[u + y] + B[u - y + n])) * 3 + .45)), a2 = ink * cl((.16 + .62 * o + .55 * warm) * (.62 + .55 * C[u + y * 3]), 0, .86);
      let t = 1; for (let v = 0; v < 3; v += 1) { T[v] = (1 - a1 * (1 - GREEN[v])) * (1 - a2 * (1 - ORANGE[v])); if (T[v] < t) t = T[v]; }
      const al = 1 - t; for (let v = 0; v < 3; v += 1) d[j + v] = al > .004 ? (T[v] - t) / al * 255 : 0; d[j + 3] = al * 255;
    }
  }
  x.putImageData(I, 0, 0); return c;
}
async function print(x, im, box, W, o) { const [a, b, w, h] = box, c = await plate(im, w, h, W, o); x.drawImage(c, a, b, w, h); freeCanvas(c); await o.rest(); }

/* ---------- 字 ---------- */
const wide = (x, s) => x.measureText(s).width, STOP = '，。、；：！？」』）》…,.!?', OPEN = '「『（《';
function wrap(x, s, w) { const L = ['']; for (const ch of s) { const l = L.length - 1; if (ch === '\n') { if (L[l]) L.push(''); continue; } if (L[l] && wide(x, L[l] + ch) > w && !(STOP.includes(ch) && wide(x, L[l]) <= w)) { const c = L[l].slice(-1); if (L[l].length > 1 && OPEN.includes(c)) { L[l] = L[l].slice(0, -1); L.push(c + ch); } else L.push(ch); } else L[l] += ch; } return L; }
// 一段字放进 w × h：最大 max，一档一档往下试，行数和大小都由它定。末行只剩一个字就再小一点
function fit(x, s, w, h, max, min, font = fat, wt = 900, line = LINE) {
  let f = max, L; for (let i = 0; i < 40; i += 1) { x.font = `${wt} ${f}px ${font}`; L = wrap(x, s, w); const end = L[L.length - 1]; if (f <= min || (L.length * f * line <= h && L.every((v) => wide(x, v) <= w * 1.02) && !(L.length > 1 && [...end].length < 2))) break; f = Math.max(min, f * .95); } return { f, L, h: L.length * f * line, w: Math.max(...L.map((v) => wide(x, v))) };
}
// 最小的字也放不下：从后面一句一句地去掉，留整句
function whole(x, s, ...a) { let t = s.replace(/\s*\n\s*/g, '\n').trim(), q = fit(x, t, ...a); for (let i = 0; i < 60 && q.h > a[1] * 1.001; i += 1) { const u = t.replace(/[^。！？!?\n]*[。！？!?\n]?$/, '').trim(); t = u || t.slice(0, Math.max(1, Math.floor(t.length * .85))); q = fit(x, t, ...a); } return q; }
// 名字：能一行就一行，放不下按词断。没有词典：「区、路、处、的」后头、「第」前头，或两个字两个字地断；末行不剩一个字
const TAIL = '区路街市镇站店馆处院楼桥园巷的', strong = (s, i) => !i || (TAIL.includes(s[i - 1]) && !TAIL.includes(s[i])) || s[i] === '第' || s[i - 2] === '第', word = (s, i) => { if (TAIL.includes(s[i])) return 0; if (strong(s, i)) return 1; let j = i; while (!strong(s, j)) j -= 1; return (i - j) % 2 ? 0 : .86; };
function phrase(x, s, w, h, max, min, line = LINE) {
  const c = [...s], n = c.length; x.font = `900 100px ${fat}`; let best = null;
  const go = (from, L, q) => {
    const all = [...L, c.slice(from).join('')], f = Math.min(max, w / Math.max(...all.map((v) => wide(x, v))) * 100, h / (all.length * line)), k = f * q * [1.5, 1, .86, .8][all.length - 1]; if ((n - from > 1 || !from) && (!best || k > best.k * 1.001)) best = { k, f, L: all };
    if (all.length < 4 && n > 3) for (let i = from + 2; i <= n - 2; i += 1) if (word(c, i)) go(i, [...L, c.slice(from, i).join('')], q * word(c, i));
  }; go(0, [], 1); if (best.f < min) return fit(x, s, w, h, max, min, fat, 900, line);
  x.font = `900 ${best.f}px ${fat}`; return { f: best.f, L: best.L, h: best.L.length * best.f * line, w: Math.max(...best.L.map((v) => wide(x, v))) };
}
// 写出来：t 是第一行的上沿，at 0 靠左、1 靠右、.5 居中
function write(x, q, a, t, ink, at = 0, font = fat, wt = 900, line = LINE) { x.font = `${wt} ${q.f}px ${font}`; x.fillStyle = ink; x.textAlign = at ? (at === 1 ? 'right' : 'center') : 'left'; x.textBaseline = 'alphabetic'; q.L.forEach((s, i) => x.fillText(s, a, t + (i + .5) * q.f * line + q.f * .37)); }
// 喷漆漏版：每个字中间留一道连版的筋，边上飘出一点漆。两块版各喷一次
function spray(x, s, a, y, f, W, R, at = 0) {
  x.save(); x.font = `900 ${f}px ${fat}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const w = wide(x, s); a -= w * at; const b = y + f * .36;
  x.fillStyle = tone.orange(.5); x.fillText(s, a + W * .0045, b + W * .003); x.fillStyle = tone.green(.92); x.fillText(s, a, b);
  for (let i = 0; i < 46; i += 1) { x.globalAlpha = .12 + R() * .4; x.beginPath(); x.arc(a + (R() * 1.12 - .06) * w, y + (R() - .5) * f * 1.15, W * (.0006 + R() * R() * .0022), 0, TAU); x.fill(); } x.restore();
  return w;
}
const bars = (x, s, a, y, f) => { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; x.font = `900 ${f}px ${fat}`; let u = a; for (const ch of s) { const w = wide(x, ch); if (!':. 一二三'.includes(ch)) x.fillRect(u + w / 2 - f * .032, y - f * .6, f * .064, f * 1.2); u += w; } x.restore(); };
function clock(x, s, a, y, f, W, R, at = 0) { x.font = `900 ${f}px ${fat}`; const w = wide(x, s); spray(x, s, a, y, f, W, R, at); bars(x, s, a - w * at, y, f); return w; }

/* ---------- 章 ----------
   圆、椭圆、圆角方、六角轮着来，隔两站换一次没对准的绿墨。top 站名或几点，low 主题名，没有就空着 */
const SHAPE = [
  { w: .78, t: .39, path: (x, k) => x.arc(0, 0, k, 0, TAU) },
  { w: .82, t: .355, s: .9, path: (x, k) => x.ellipse(0, 0, k, k * .74, 0, 0, TAU) },
  { w: .70, t: .43, path: (x, k) => { const a = k * .86, c = k * .20; x.moveTo(-a + c, -a); x.arcTo(a, -a, a, a, c); x.arcTo(a, a, -a, a, c); x.arcTo(-a, a, -a, -a, c); x.arcTo(-a, -a, a, -a, c); } },
  { w: .82, t: .41, path: (x, k) => HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[1] * k, p[0] * k)) },
];
async function stamp(x, top, low, cx, cy, r, o, nth, seed) {
  if (o.note) o.note({ kind: 'seal', x: cx - r * 1.18, y: cy - r * 1.18, w: r * 2.36, h: r * 2.36, paint: (y, q) => stamp(y, top, low, cx, cy, r, { ...o, ...q, note: null }, nth, seed) });
  const S = SHAPE[nth % 4], m = Math.ceil(r * 2.1 * o.k), c = o.make(m, m), y = c.getContext('2d'), R = random(seed + 3), D = String(o.date || '').split(/[.\-/]/), day = D.length > 2 ? `${+D[1]}月${+D[2]}日` : D.join('.'), u = S.s || 1;
  y.translate(m / 2, m / 2); y.scale(r * o.k, r * o.k); y.strokeStyle = y.fillStyle = tone.solid; y.lineJoin = 'round'; for (const [k, w] of [[.965, .056], [.865, .02]]) { y.lineWidth = w; y.beginPath(); S.path(y, k); y.closePath(); y.stroke(); }
  // 字用 100 倍画再缩，太小的字号有的机器不认
  const row = (s, at, f, max) => { if (!s) return; y.save(); y.translate(0, at); y.scale(.01, .01); y.font = `900 ${f * 100}px ${fat}`; const w = wide(y, s), k = Math.min(1, max * 100 / w); y.scale(k, k); y.textAlign = 'center'; y.textBaseline = 'alphabetic'; y.fillText(s, 0, f * 36); y.restore(); };
  y.save(); y.rotate((R() - .5) * .10); y.fillRect(-S.w, -.19 * u, S.w * 2, .38 * u); y.globalCompositeOperation = 'destination-out'; row(day, 0, .33 * u, S.w * 1.8); y.globalCompositeOperation = 'source-over'; row(top, -S.t, .235 * u, 1.14 * u); row(low, S.t, .17 * u, 1.18 * u); y.restore();
  // 墨：朝一边没压实，断断续续；别处零星几个白点
  y.globalCompositeOperation = 'destination-out'; const a = R() * TAU, ca = Math.cos(a), sa = Math.sin(a); for (let i = 0; i < 520; i += 1) { const px = R() * 2 - 1, py = R() * 2 - 1, d = px * ca + py * sa, z = i % 3 ? (d > .45 ? .5 + d : 0) : .5; if (!z) continue; y.globalAlpha = .35 + R() * .6; y.beginPath(); y.ellipse(px, py, .003 + R() * R() * .017 * z, .003 + R() * .009 * z, R() * 3, 0, TAU); y.fill(); }
  y.globalAlpha = 1; y.globalCompositeOperation = 'source-in'; const z = r * 2.1, tint = (s, k) => { y.fillStyle = s; y.fillRect(-2, -2, 4, 4); x.globalAlpha = k; x.drawImage(c, -z / 2, -z / 2, z, z); };
  x.save(); x.translate(cx, cy); x.rotate((R() - .5) * .30); if (nth % 3 === 1) { x.translate(r * .022, r * .016); tint(tone.orange(1), .4); x.translate(-r * .022, -r * .016); tint(tone.green(1), .92); } else tint(tone.red, .93); x.restore(); freeCanvas(c); await o.rest();
}
// 没对准的一道裁切线
function perf(x, a, b, w, W) { [[tone.orange(.34), 0], [tone.green(.42), W * .0035]].forEach(([c, d]) => { x.strokeStyle = c; x.lineWidth = W * .0022; x.setLineDash([W * .011, W * .008]); x.beginPath(); x.moveTo(a + d, b + d); x.lineTo(a + w + d, b + d); x.stroke(); }); x.setLineDash([]); }

/* ---------- 没有图的站：底纹一站一样 ----------
   花样照第几站轮着换，圆心、转多少、疏密由站名算。两块版没对准，字和章底下擦淡 */
const wavy = (x, n, at) => { x.beginPath(); for (let i = 0; i <= n; i += 1) x[i ? 'lineTo' : 'moveTo'](...at(i / n)); x.stroke(); };
const MOTIF = [
  // 等高线：一圈圈不圆的线
  (x, W, H, R) => { const a = R() * 7, b = R() * 7; for (let i = 1; i < 34; i += 1) { const r = W * .034 * i; x.lineWidth = W * (i % 5 ? .0018 : .0042); wavy(x, 90, (u) => { const t = u * TAU, z = r * (1 + .12 * Math.sin(t * 2 + a + i * .06) + .07 * Math.sin(t * 3 + b - i * .09)); return [Math.cos(t) * z, Math.sin(t) * z * .82]; }); } },
  // 光：从一点散出去，一道粗一道细
  (x, W, H, R) => { const n = 15 + Math.floor(R() * 8), far = W * 1.7, r = W * .10; for (let i = 0; i < n * 5; i += 1) { const a = i / (n * 5) * TAU, m = i % 5; if (m === 4) continue; x.lineWidth = W * .0016 * (m + 1); x.beginPath(); x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a) * far, Math.sin(a) * far); x.stroke(); } x.lineWidth = W * .004; for (const q of [.62, .8]) { x.beginPath(); x.arc(0, 0, r * q, 0, TAU); x.stroke(); } },
  // 骰子套骰子
  (x, W, H, R) => { const s = .05 + R() * .05; for (let i = 1; i < 26; i += 1) { const z = W * .046 * i, c = Math.cos(i * s), n = Math.sin(i * s); x.lineWidth = W * (i % 4 ? .0018 : .0046); x.beginPath(); HEX.forEach((p, j) => x[j ? 'lineTo' : 'moveTo']((p[0] * c - p[1] * n) * z, (p[0] * n + p[1] * c) * z)); x.closePath(); x.stroke(); } },
  // 水纹：一行行波浪，中间鼓起来
  (x, W, H, R) => { const f = 5 + R() * 5, d = R() * 7; for (let i = -40; i <= 40; i += 1) { x.lineWidth = W * (i % 6 ? .0018 : .0040); wavy(x, 80, (u) => { const a = (u - .5) * W * 2.6, g = Math.exp(-(a * a) / (W * W * .16)); return [a, i * W * .023 + Math.sin(u * TAU * f + d + i * .22) * W * .026 * (.35 + g)]; }); } },
  // 斜格：两把线交着排
  (x, W, H, R) => { for (const q of [.42 + R() * .3, -.5 - R() * .3]) { x.save(); x.rotate(q); for (let i = -40; i <= 40; i += 1) { x.lineWidth = W * (.0014 + .0036 * Math.pow(Math.cos(i * .24), 2)); x.beginPath(); x.moveTo(-W * 1.6, i * W * .036); x.lineTo(W * 1.6, i * W * .036); x.stroke(); } x.restore(); } },
];
function motif(x, W, H, name, nth, q, clear) {
  const c = q.make(W * q.k, H * q.k), y = c.getContext('2d'), h = seedOf(name) + nth * 7919, R = random(h), cx = W * [.24, .74, .5, .08, .92][(h >>> 3) % 5], cy = H * (.2 + R() * .6), turn = (R() - .5) * .5, draw = MOTIF[nth % MOTIF.length]; y.scale(c.width / W, c.height / H);
  [[tone.orange(.46), 0, 0], [tone.green(.40), W * .0062, W * .0042]].forEach(([s, a, b], i) => { const r = random(h + 1); y.save(); y.translate(cx + a, cy + b); y.rotate(turn + i * .012); y.strokeStyle = s; draw(y, W, H, r); y.restore(); });
  y.globalCompositeOperation = 'destination-out'; y.fillStyle = tone.solid; y.globalAlpha = .7; clear.forEach((b) => { y.beginPath(); if (b.length === 3) y.arc(b[0], b[1], b[2] * 1.03, 0, TAU); else y.rect(...b); y.fill(); }); return c;
}

/* ---------- 一面 ----------
   place 只算摆在哪，不画：图 pic、站名 name（喷漆的大字 big）是 [x, y, 宽, 高]，章 seal 是 [圆心, 半径]。
   站名一面只写一次，写在旁边；几点到的也只写一次：旁边喷得下大的就喷（time 是 [x, y, 字号]），不然写在章里 */
function place({ W, H }, face, up, odd) {
  const e = EDGE * W, top = H * .075, w = W - e * 2, tall = H * .85, out = [];
  if (face.wide) {
    const s = face.stops[0]; if (up) return [s.image ? { s, pic: [e, top, w, tall] } : { s, big: [e, top, w, tall] }];
    return [s.image ? { s, name: [e, H * (s.time ? .16 : .14), W * .42, H * (s.time ? .36 : .72)], time: s.time && [e, H * .72, W * .115], seal: [W * .71, H * .5, SEAL.r * W] } : { s, seal: [W * .5, H * .5, SEAL.r * W * 1.08] }];
  }
  if (face.stops.length < 2) {
    const s = face.stops[0], pw = W * .49, a = odd ? W - e - pw : e, t = odd ? e : e + pw + W * .035, tw = w - pw - W * .035;
    if (!s.image) { const r = W * .218, g = r * 2 + W * .045; return [{ s, big: [odd ? e : e + g, top, w - g, tall], seal: [odd ? W - e - r : e + r + W * .01, H * .5, r] }]; }
    const r = W * (s.time ? .160 : .176); return [{ s, pic: [a, top, pw, tall], name: [t, top, tw, H * .25], time: s.time && [t, H * .385, W * .070], seal: [t + tw - r - W * .004, H * (s.time ? .69 : .635), r] }];
  }
  face.stops.slice(0, 2).forEach((s, i) => {
    const flip = !!i !== odd, y = H * (i ? .525 : .055), h = H * .42, pw = W * .40, r = h * .48, a = flip ? W - e - pw : e, c = flip ? e + r : W - e - r, g = W * .026, t = flip ? e + r * 2 + g : e + pw + g, tw = w - pw - r * 2 - g * 2;
    out.push({ s, pic: s.image && [a, y, pw, h], name: s.image && [t, y, tw, h], big: !s.image && [flip ? t : e, y, tw + pw + g, h], seal: [c, y + h / 2, r], plain: 1, mid: 1, row: [0, H * i / 2, W, H / 2], line: i && H * .5 });
  });
  return out;
}
// 画一面。o.up 上半页；o.odd 换一边放图，几面连着看不呆板；o.nth 这一面头一站是全程第几站（从 0 数）
async function paintStop(x, { W, H }, face, o) {
  const q = { k: 2, nth: 0, ...o }, R = random(q.seed + 5), list = place({ W, H }, face, !!q.up, !!q.odd); let n = 0;
  for (const p of list) {
    const { s } = p, seed = q.seed + 17 * (n += 1);
    if (!s.image) { const c = motif(x, W, H, s.name, q.nth + n - 1, q, [p.seal, p.big].filter(Boolean)); x.save(); if (p.row) { x.beginPath(); x.rect(...p.row); x.clip(); } x.drawImage(c, 0, 0, W, H); x.restore(); freeCanvas(c); await q.rest(); }
    if (p.line) perf(x, W * EDGE, p.line, W * (1 - EDGE * 2), W);
    if (p.pic) await print(x, s.image, p.pic, W, { ...q, seed });
    if (p.big) { const [a, b, w, h] = p.big, t = phrase(x, s.name, w * .94, h * .92, face.wide ? H * .58 : W * .15, W * TINY, 1.12); t.L.forEach((v, i) => clock(x, v, a + w / 2, b + h / 2 + (i - (t.L.length - 1) / 2) * t.f * 1.12, t.f, W, R, .5)); }
    if (p.name) { const [a, b, w, h] = p.name, t = phrase(x, s.name, w, h, W * (face.wide ? .115 : p.mid ? .072 : .088), W * TINY); write(x, t, a, p.mid || (face.wide && !p.time) ? b + (h - t.h) / 2 : b, tone.ink); }
    if (p.time) clock(x, s.time, p.time[0], p.time[1], p.time[2], W, R);
    if (p.seal) await stamp(x, p.time ? '' : s.time, p.plain ? '' : q.route, ...p.seal, q, q.nth + n - 1, seed);
  }
}
// 一张图也没有的清点上半面：这一路的章，一站一枚，错开着盖满
async function paintSeals(x, { W, H }, list, o) {
  const q = { k: 2, ...o }, R = random(q.seed + 71), n = Math.min(18, list.length), pad = W * .035, w = W - pad * 2, h = H * .90, y0 = H * .05; let best = null;
  for (let c = 1; c <= n; c += 1) { const r = Math.ceil(n / c), half = r > 1 && n % c === 0 ? .5 : 0, d = Math.min(w / (c + half), h / (1 + (r - 1) * .92)); if (!best || d > best.d * 1.01) best = { c, r, d, half }; }
  const { c, r, d, half } = best, sx = Math.min(d * 1.5, (w - d) / Math.max(1, c - 1 + half)), sy = r > 1 ? (h - d) / (r - 1) : 0;
  for (let i = 0; i < n; i += 1) { const row = Math.floor(i / c), m = row === r - 1 ? n - c * (r - 1) : c, rr = d * (.455 + R() * .035), free = Math.max(0, w - d - sx * (c - 1 + half)); const cx = pad + free / 2 + d / 2 + (i % c + (m < c ? (c - m) / 2 : 0) + (row % 2 ? half : 0)) * sx, cy = y0 + d / 2 + row * sy + (r === 1 ? (h - d) / 2 * (n > 1 ? (i % 2 ? 1 : -1) : 0) : 0); await stamp(x, list[i], d < W * .3 ? '' : q.route, cx, cy, rr, q, i, q.seed + i * 13); }
}

/* ---------- 走过的那条线 ----------
   第一站在左上，先往右，换行拐过去往回走，红铅笔一路连着，线头落在最后一站的图上。只看先后，不看方位。至少两站才画 */
function route({ x: a, y: b, w, h }, n, image, W, long) {
  const m = n - 1, pw = Math.min(w * .36, W * .34) * (m > 6 ? .76 : 1), ph = Math.min(h * .74, pw * .92), pic = [a + w - pw, b + h * .04, pw, ph], L = w - pw - W * .05; let best = null;
  for (let c = 1; c <= Math.min(m, 4); c += 1) { const r = Math.ceil(m / c), low = r % 2 ? 0 : W * .03, cw = L / c, ch = (h - low) / r, f = Math.min(W * .052, cw * .84 / Math.max(2, long), ch * .44); if (!best || f > best.f * (c > 1 ? .86 : 1.02)) best = { c, r, cw, ch, f }; }
  const { c, cw, ch } = best, pts = Array.from({ length: m }, (_, i) => { const row = Math.floor(i / c), right = row % 2 === 0, col = i % c; return { x: a + (right ? col : c - 1 - col) * cw + W * .014, y: b + row * ch + ch * .28, right }; });
  return { pts, pic, f: best.f, cw, ch, end: [pic[0] + pw * (image ? .16 : .5), pic[1] + ph * (image ? .72 : .5)] };
}
async function paintLine(x, box, line, o) {
  const q = { k: 2, ...o }, W = q.W || box.w / .91, R = random(q.seed + 91), all = line.names, last = all[all.length - 1] || '', rest = all.slice(0, -1), G = route(box, all.length, line.image, W, Math.max(0, ...rest.map((s) => [...s].length)));
  const [pa, pb, pw, ph] = G.pic; if (line.image) await print(x, line.image, G.pic, W, { ...q, seed: q.seed + 3 });
  // 铅笔：两道叠着，一粗一细，手有点抖
  const P = []; const lead = (a, b, bow = 0) => { const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (W * .02))), dx = b[0] - a[0], dy = b[1] - a[1]; for (let i = 0; i <= n; i += 1) { const u = i / n, s = Math.sin(u * Math.PI) * bow; P.push([a[0] + dx * u + dy * s + (R() - .5) * W * .003, a[1] + dy * u - dx * s + (R() - .5) * W * .003]); } };
  const pts = G.pts.map((p) => [p.x, p.y]), curve = (...K) => { const [a, c, e] = K; for (let i = 1; i <= 16; i += 1) { const u = i / 16, v = 1 - u; P.push([0, 1].map((j) => v * v * a[j] + 2 * v * u * c[j] + u * u * e[j] + (R() - .5) * W * .002)); } };
  pts.forEach((p, i) => { if (i) lead(pts[i - 1], p, p[1] === pts[i - 1][1] ? 0 : (G.pts[i].right ? -.16 : -.10)); });
  // 最后一笔不从别的站名上划过：末行往右走的顺着这一行出去；末行往左走的绕到字底下，贴着底边出去，再拐上去
  let tail = pts[pts.length - 1]; const out = pa - W * .045; if (!G.pts[pts.length - 1].right) { const y = Math.min(box.y + box.h, tail[1] + W * .024 + G.f * LINE), l = tail[0] - W * .022, e = [tail[0] + W * .03, y]; curve(tail, [l, tail[1] + (y - tail[1]) * .2], [l, (tail[1] + y) / 2]); curve(P[P.length - 1], [l, y], e); tail = e; }
  const turn = [Math.max(tail[0], out), tail[1]]; lead(tail, turn); curve(turn, [turn[0] + W * .012, G.end[1] + (tail[1] - G.end[1]) * .1], G.end);
  x.save(); x.strokeStyle = tone.red; x.lineCap = x.lineJoin = 'round'; for (const [w, al, d] of [[.0085, .34, .0012], [.0042, .8, 0]]) { x.lineWidth = W * w; x.globalAlpha = al; x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] + W * d, p[1] + W * d)); x.stroke(); }
  // 站：圈一下。最后一站打叉
  x.globalAlpha = .92; x.lineWidth = W * .0042; const ring = (a, b, r) => { x.beginPath(); const w = R() * 7; for (let i = 0; i <= 52; i += 1) { const t = i / 48 * TAU + .6, z = r * (1 + Math.sin(t * 2 + w) * .03 + Math.sin(t * 3 + w * 2) * .02 + i * .0026); x[i ? 'lineTo' : 'moveTo'](a + Math.cos(t) * z, b + Math.sin(t) * z); } x.stroke(); };
  G.pts.forEach((p) => { x.fillStyle = tone.red; x.beginPath(); x.arc(p.x, p.y, W * .0058, 0, TAU); x.fill(); ring(p.x, p.y, W * .0125); });
  const [ea, eb] = G.end, z = W * (line.image ? .022 : .040); x.lineWidth = W * (line.image ? .0075 : .0105); x.beginPath(); x.moveTo(ea - z, eb - z * .9); x.lineTo(ea + z, eb + z); x.moveTo(ea + z * .9, eb - z); x.lineTo(ea - z, eb + z * .9); x.stroke(); if (!line.image) { x.lineWidth = W * .005; ring(ea, eb, z * 1.9); } x.restore();
  await q.rest();
  G.pts.forEach((p, i) => { const t = phrase(x, rest[i], G.cw * .9, G.ch * .66, G.f, W * TINY); write(x, t, p.x + W * .010, p.y + W * .015, tone.ink); });
  const t = phrase(x, last, pw, box.h - ph - box.h * .06, W * .06, W * TINY), y = line.image ? pb + ph + W * .008 : eb + z * 1.9 + W * .02; write(x, t, line.image ? pa : ea, y, tone.ink, line.image ? 0 : .5);
}

module.exports = { paintStop, paintLine, paintSeals, place, route, plate, fit, whole, phrase, write, clock, TINY };
