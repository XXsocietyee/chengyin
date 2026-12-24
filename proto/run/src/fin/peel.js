/* 护照上每一样东西揭起来以后是什么：正面、背面、多厚。【book-turn】交给 badge.js 的 LIFT，不另写一套。
   PEEL.sheet(front, back, mm, more)  一张有厚度的片；front、back 是画布或返回画布的函数
   PEEL.back(T, w, h, [大字, 小字…])  这套主题自己的背面，w、h 是画布像素
   PEEL.die(n)      玩家那颗二十面骰，n 朝着人，材质和刻法就是 die.js 那一颗
   PEEL.roll(draw)  骰子滚一下停住：一串画布，最后一张是停稳的样子
   PEEL.card(T, 卡, B, 标题)  第一个跨页的照片、贴纸
   PEEL.last(T, o)  第三个跨页的徽章；PEEL.set(...)  把结局原文排进一块地方 */
const PEEL = (() => {
  const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, cv = (w, q) => h('canvas', {width: Math.round(w), height: Math.round(q)}), SANS = '"PingFang SC","Noto Sans SC","Heiti SC","Microsoft YaHei",sans-serif';
  const sheet = async (front, back, mm, more) => { const f = typeof front === 'function' ? await front() : front, b = typeof back === 'function' ? await back() : back; if (b) { /* 背面和正面是同一张纸：齿孔、撕边要对得上 */ const x = b.getContext('2d'); x.save(); x.setTransform(-1, 0, 0, 1, b.width, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(f, 0, 0, b.width, b.height); x.restore(); } return {front: f, back: b, mm, dim: .8, ...more}; };

  const BACK = {
    stardust: {p: [[0, '#cfd6e6'], [.3, '#aab3c9'], [.52, '#dde3ef'], [.76, '#9da7c0'], [1, '#c3cbdc']], ink: '#1a2250', line: 1, f: () => `900 1px ${BOOK2.kit.fat('')}`},
    paper: {p: [[0, '#f3ecdc'], [.5, '#eee5d2'], [1, '#e6dbc4']], ink: '#1d2f8f'}, survival: {p: [[0, '#b9a582'], [.5, '#ad9873'], [1, '#a08a66']], ink: '#2a241b'}, cyber: {p: [[0, '#f5f7fa'], [.5, '#eceff4'], [1, '#e3e7ee']], ink: '#161a26'}};
  function back(T, w, q, L) { const B = BACK[T.look] || BACK.paper, c = cv(w, q), x = c.getContext('2d'), r = rng(T.seed + w), g = x.createLinearGradient(0, 0, w, q); B.p.forEach(p => g.addColorStop(...p)); x.fillStyle = g; x.fillRect(0, 0, w, q);
    if (B.line) { x.lineWidth = Math.max(1, q / 700); for (let y = 0; y < q; y += q / 420) { x.strokeStyle = r() < .5 ? 'rgba(255,255,255,.16)' : 'rgba(40,48,80,.09)'; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } } else for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(90,70,40,${(r() * .09).toFixed(3)})`; x.fillRect(r() * w, r() * q, 1 + r() * w / 60, Math.max(1, q / 500)); }
    x.strokeStyle = B.ink; x.globalAlpha = .55; x.lineWidth = Math.max(1, w / 300); x.strokeRect(w * .06, w * .06, w * .88, q - w * .12); x.globalAlpha = 1; x.fillStyle = B.ink; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const [a, ...s] = L.filter(Boolean).map(String), f = Math.min(w * .13, w * .76 / Math.max(2, [...a].length)); x.font = `900 ${f}px ${BOOK2.kit.fat(a)}`; let y = q / 2 - s.length * w * .035 + f * .2; x.fillText(a, w / 2, y); x.font = `500 ${w * .058}px ${SANS}`; s.forEach(t => { y += w * .1; x.fillText(t, w / 2, y); }); BOOK2.kit.paw(x, w / 2, q - w * .16, w * .032); return c; }

  /* ---------- 骰子 ---------- */
  let D3 = null; const kit = {get c() { return D3 || dinit(), D3.r.domElement; }, flat() {}, draw(o, w, hh, q) { const T3 = THREE, {r, sc, cam} = D3, d = 130; if (r.domElement.width !== w || r.domElement.height !== hh) r.setSize(w, hh, false); sc.children.slice().forEach(m => m !== o.B.m && sc.remove(m)); if (!o.B.m.parent) sc.add(o.B.m);
    cam.fov = 2 * Math.atan(hh / q.s / 2 / d) * 180 / Math.PI; cam.aspect = w / hh; cam.position.set(0, 0, d); cam.setViewOffset(w, hh, w / 2 - q.x, hh / 2 - q.y, w, hh); cam.updateProjectionMatrix(); const e = new T3.Quaternion().setFromEuler(new T3.Euler(q.rx || 0, q.ry || 0, q.rz || 0, 'XYZ')), m = o.B.m; o.B.tick(.016); m.position.set(0, 0, 0); m.quaternion.copy(e.multiply(o.q)); const inv = m.quaternion.clone().conjugate(); o.B.U.eye.value.set(0, 0, d / 17).applyQuaternion(inv); o.B.U.key.value.set(-.46, .62, .636).normalize(); r.setClearColor(0, 0); r.render(sc, cam); }};
  function dinit() { const T3 = THREE, r = new T3.WebGLRenderer({alpha: true, antialias: true, preserveDrawingBuffer: true}); r.setPixelRatio(1); D3 = {r, sc: new T3.Scene(), cam: new T3.PerspectiveCamera(30, 1, 10, 400)}; }
  /* 纸上的浅印：六角 */
  const die = n => ({kit, print: '50% 0,93.3% 25%,93.3% 75%,50% 100%,6.7% 75%,6.7% 25%', ready: async () => { dinit2(); const o = DIE.solo(n); return {...o, w: 33.4, h: 34}; }}), dinit2 = () => D3 || dinit();
  const PH = (1 + Math.sqrt(5)) / 2, VX = [[0, 1, PH], [0, 1, -PH], [0, -1, PH], [0, -1, -PH], [1, PH, 0], [1, -PH, 0], [-1, PH, 0], [-1, -PH, 0], [PH, 0, 1], [PH, 0, -1], [-PH, 0, 1], [-PH, 0, -1]].map(v => v.map(q => q / Math.hypot(1, PH))), FC = (() => { const o = [], E = 2 / Math.hypot(1, PH) + 1e-6, d = (a, b) => Math.hypot(...VX[a].map((v, i) => v - VX[b][i])) < E; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) if (d(i, j) && d(j, k) && d(i, k)) o.push([i, j, k]); return o; })();
  /* 滚的时候的线框：真的二十面体转过去，朝着人的那一面写着数 */
  function tumble(x, z, u, v, seed, font) { const f0 = FC[0], m = [0, 1, 2].map(i => (VX[f0[0]][i] + VX[f0[1]][i] + VX[f0[2]][i]) / 3), nr = a => { const l = Math.hypot(...a); return a.map(q => q / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], n = nr(m), up = nr(VX[f0[0]].map((q, i) => q - m[i])), rt = cr(up, n), dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], w = (1 - u) * (1 - u), a = w * 5.2, b = w * 2.1, C = Math.cos(a), S = Math.sin(a), c = Math.cos(b), s = Math.sin(b);
    const P = VX.map(q => { let X = dt(q, rt), Y = dt(q, up), Z = dt(q, n); [Y, Z] = [Y * C - Z * S, Y * S + Z * C]; [X, Y] = [X * c - Y * s, X * s + Y * c]; return [X * z, -Y * z, Z]; }), vis = FC.map((f, i) => ({f, i, z: (P[f[0]][2] + P[f[1]][2] + P[f[2]][2]) / 3})).filter(q => { const [A, B, G] = q.f.map(i => P[i]), g = (B[0] - A[0]) * (G[1] - A[1]) - (B[1] - A[1]) * (G[0] - A[0]); const N = nr([0, 1, 2].map(i => VX[q.f[0]][i] + VX[q.f[1]][i] + VX[q.f[2]][i])); return q.z > .28 && g; }).sort((a, b) => b.z - a.z);
    x.beginPath(); vis.forEach(q => { q.f.forEach((i, j) => x[j ? 'lineTo' : 'moveTo'](P[i][0], P[i][1])); x.closePath(); }); x.stroke(); const t = vis[0]; if (t) { const p = [0, 1].map(i => (P[t.f[0]][i] + P[t.f[1]][i] + P[t.f[2]][i]) / 3), k = cl(t.z * 1.25); x.save(); x.translate(...p); x.scale(k, k); x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(t.i ? 1 + (t.i * 7 + seed) % 20 : v, 0, z * .27); x.restore(); } }
  const roll = (n, draw) => Array.from({length: n}, (_, i) => draw(i / (n - 1)));

  /* ---------- 第一个跨页 ---------- */
  function card(T, q, B, name) { if (q.pet) { const p = q.pet; return {rz: p.rz, name: '阿蓬', it: q, make: async () => { const s = STICK.pet(p.act, p.f, p.src || null, {dir: p.dir, ...(p.src ? {cut: true} : {})}); await s.ready(); return s; }}; }
    return {name: name[0], facts: [name[1]], it: q, make: () => sheet(q.big || q.c, () => back(T, 900, 900 * q.h / q.w, [name[0], name[1], T.name]), [34 * q.w / q.h, 34, .9])}; }

  /* ---------- 第三个跨页 ---------- */
  /* 徽章：一枚居中，两边各一枚稍小；大小照真的毫米来，不各缩各的 */
  async function last(T, o) { const {w: W, h: H} = o, A = BADGE.list(T), D = Math.min(devicePixelRatio || 1, 3) * 1.3, out = [], n = A.length; if (!n) return out; const gap = W * .055, k = Math.min((W * .84 - gap * (n - 1)) / A.reduce((s, b) => s + b.w, 0), H * .74 / Math.max(...A.map(b => b.h))); let x = (W - k * A.reduce((s, b) => s + b.w, 0) - gap * (n - 1)) / 2;
    for (const [i, b] of A.entries()) { const w = b.w * k, q = b.h * k, c = await BADGE.stick(T, b.id, w, D), mid = (i - (n - 1) / 2); out.push({c, pad: c.pad || 0, up: 1, w: c.w, h: c.h, x: x + w / 2 - c.w / 2, y: H * .5 - c.h / 2 + Math.abs(mid) * H * .03 - H * .01, rot: mid * 3.5, at: 0, shine: 0, it: {name: b.name, facts: [T.date], make: async () => BADGE.make(T, b.id)}}); x += w + gap; } return out; }
  /* 折行：标点不站在行首，开引号不留在行尾，最后不剩一两个字 */
  const wrap = (t, m) => { const a = [...t], out = []; while (a.length > m) { let n = a.length - m < 4 ? Math.max(4, a.length - 6) : m; for (let i = Math.min(n, m); i > m * .55; i--) if (/[，。！？；…]/.test(a[i - 1]) && !/[」』）]/.test(a[i] || '') && a.length - i >= 4) { n = i; break; } while (n > 1 && (/[，。、！？…；：」』）》]/.test(a[n] || '') || /[「『（《]/.test(a[n - 1]))) n--; out.push(a.splice(0, n).join('')); } if (a.length) out.push(a.join('')); return out; };
  /* 结局原文：题目一行，下面照原来的断行，一行放不下再折 */
  function set(x, e, w, hh, W, big, small) { for (let f = W * .0385; ; f *= .95) { const rows = [], F = Math.min(W * .074, w / [...e.name].length); rows.push({t: e.name, font: big(F), big: 1, up: F, dn: f * .95}); x.font = small(f); const m = Math.floor(w / f); (e.text || []).forEach((t, i) => wrap(t, m).forEach((s, j) => rows.push({t: s, font: small(f), up: f * (j ? 1.5 : i ? 1.72 : 1.3), dn: 0}))); const q = rows.reduce((s, r) => s + r.up + r.dn, 0); if (q <= hh || f < W * .026) return {rows, h: q}; } }
  /* 下页那一块结局：一种墨 */
  const write = (x, T, W, H, ink) => { const e = T.end; if (!e) return; const K = BOOK2.kit, B = set(x, e, W * .86, H * .76, W, f => `900 ${f}px ${K.fat(e.name)}`, f => `500 ${f}px ${K.SANS}`); let y = H * .5 - B.h / 2 + W * .012; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = ink; B.rows.forEach(r => { y += r.up; x.font = r.font; x.fillText(r.t, W * .07, y); y += r.dn; }); };
  /* 印在纸上的那颗也滚：用它自己的墨画线框，最后一格就是印好的那张 */
  function rollInk(c, v, seed) { const n = c.width, q = c.height, d = c.getContext('2d').getImageData(0, 0, n, q).data; let r = 0, g = 0, b = 0, a = 0; for (let i = 0; i < d.length; i += 16) { const w = d[i + 3]; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w; } const ink = `rgb(${[r, g, b].map(z => Math.round(z / (a || 1))).join(',')})`; return [...roll(8, u => { const o = cv(n, q), x = o.getContext('2d'), z = n * .40; x.translate(n / 2, q / 2); x.strokeStyle = x.fillStyle = ink; x.lineJoin = 'round'; x.lineWidth = Math.max(1, n * .02); tumble(x, z, u * .94, v, seed, `900 ${z * .62}px ${BOOK2.kit.fat('1')}`); return o; }), c]; }
  return {sheet, back, die, roll, rollInk, tumble, card, last, set, write};
})();
