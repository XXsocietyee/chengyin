/* 地上立着的立体字：木头人的一二三、数秒和比大小的数。照原型 play3d.js 的 block()：有厚度，弹着立起来，倒下去躺在地上，淡掉再收。
   const W = createWords(make);
   W.sync([{id, text, d, x, u, on, down, hv, v}], {look, walk, dt, still, puff})   每帧给一遍眼下该立着的；不在里面的自己倒下去
     d、x 离镜头多远、左右；u 字多高（原型的 unit）；on 亮起来那种颜色；down 倒；hv 立起来时蹦多高；v 倒得多快
   W.items(cam) → run-ground 的 things，自己会画（draw）    W.clear() 全收掉 */
const LENS = require('../run-ground/lens.js'), PX = 112, PAD = 16, HALF = Math.PI / 2, STAY = 4200, GONE = 5200;
/* face 正面 side 侧面 back 背面，acc 那两样是亮起来的；gd 躺久了褪成的颜色；so 影子，ref 倒影，cap 雪 */
const C = {
  paper: { face: '#2a1d12', side: '#8d6c45', back: '#c3a678', acc: '#ae3826', accS: '#611c12', gd: '#dece9f', sh: '#4a3110', so: .34, fat: .035, font: '700 $px CyWenKai,"Kaiti SC","STKaiti","Songti SC",serif' },
  cyber: { face: '#f5f7fb', side: '#73839d', back: '#1d2431', acc: '#ff6cc3', accS: '#6b1f58', gd: '#1d222b', sh: '#000000', so: .5, ref: .3, font: '800 $px "PingFang SC",sans-serif' },
  survival: { face: '#17263b', side: '#4f6a87', back: '#8ba3ba', acc: '#d3591b', accS: '#7a2f0b', gd: '#dce5ee', sh: '#2c4664', so: .32, cap: 1, font: '800 $px "PingFang SC",sans-serif' },
  stardust: { face: '#f6f3e6', side: '#7d83ad', back: '#15172b', acc: '#ffd27a', accS: '#7a5412', gd: '#04050b', sh: '#000000', so: 0, font: '800 $px "PingFang SC",sans-serif' }
};
const rgb = c => c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number), mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return 'rgb(' + p.map((n, i) => Math.round(n + (q[i] - n) * k)).join() + ')'; }, clamp = (n, a, b) => Math.max(a, Math.min(b, n));
function createWords(make) {
  const list = [], pool = {}; let look = '', walk = 0, seq = 0, clock = 0;
  /* 一张图：字填成一种颜色。kind face 带一道亮边（雪地是一层雪），ref 往下淡出去，sh 画得很小，放大了自然就糊 */
  function pic(t, col, kind) {
    const key = [look, t, col, kind].join('|'); if (pool[key]) return pool[key]; const G = C[look], q = kind === 'sh' ? .1 : kind === 'face' ? 1.5 : 1, P = PX * q, pad = PAD * q, probe = pool.probe || (pool.probe = make(8, 8)), font = G.font.replace('$px', Math.round(P) + 'px'), m = probe.getContext('2d'); m.font = font;
    const w = Math.ceil(m.measureText(t).width + pad * 2), h = Math.ceil(P * 1.16 + pad), c = pool[key] = make(w, h), x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
    const put = (cl, dx, dy) => { x.fillStyle = x.strokeStyle = cl; x.fillText(t, w / 2 + dx, pad * .5 + P * .96 + dy); if (G.fat) { x.lineWidth = P * G.fat; x.strokeText(t, w / 2 + dx, pad * .5 + P * .96 + dy); } };
    if (kind === 'face') { put(G.cap ? '#ffffff' : mix(col, '#ffffff', .3), 0, 0); x.globalCompositeOperation = 'source-atop'; put(col, G.cap ? 0 : 1.5, G.cap ? 9 : 1.5); } else put(col, 0, 0);
    if (kind === 'ref') { x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, 0, h); [0, .3, .6, 1].forEach(k => g.addColorStop(k, 'rgba(0,0,0,' + Math.pow(k, 2.2).toFixed(3) + ')')); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    return c;
  }
  /* 画一层。at(y) → [横挪, 高, 往镜头这边多少]，y 是从脚底往上的高 */
  function sheet(x, v, b, im, w, h, n, at) {
    const f = LENS.focal(v.h), d = b.s - walk, row = y => { const p = at(y), k = f / Math.max(4, d - p[2]); return [v.w / 2 + (b.x + p[0]) * k, v.hor + (LENS.EYE - p[1]) * k, w * k]; };
    for (let i = 0; i < n; i++) { const a = row(h * (n - i) / n), c = row(h * (n - i - 1) / n), t = Math.min(a[1], c[1]), e = Math.abs(c[1] - a[1]), ww = (a[2] + c[2]) / 2; if (e < .05) continue; x.drawImage(im, 0, im.height * i / n, im.width, im.height / n, (a[0] + c[0]) / 2 - ww / 2, t, ww, e + (i < n - 1 ? .4 : 0)); }
  }
  function draw(b, x, v, al) {
    const G = C[look], on = b.on > .5, old = b.down != null ? clock - b.down : 0, dim = old > 350 && look !== 'stardust' ? .58 : 0, col = c => dim ? mix(c, G.gd, dim) : mix(c, c, 0), D = b.u * .24, sin = Math.sin(b.a), cos = Math.cos(b.a), up = b.y + b.hop, T = b.text;
    const face = pic(T, col(on ? G.acc : G.face), 'face'), k = b.u / PX / 1.5, w = face.width * k, h = face.height * k, flat = b.a < 1.5, n = flat ? 8 : 1, op = al * b.op; if (op < .01) return;
    x.save();
    if (G.ref) { x.globalAlpha = op * G.ref; const r = pic(T, col(on ? G.acc : G.face), 'ref'), f = LENS.focal(v.h) / (b.s - walk - D), y = v.hor + (LENS.EYE + up) * f, W = w * f; x.translate(v.w / 2 + b.x * f, y); x.scale(1, -1); x.drawImage(r, -W / 2, -h * sin * f, W, h * sin * f); x.restore(); x.save(); }
    else if (G.so) { x.globalAlpha = op * G.so * .8; sheet(x, v, b, pic(T, G.sh, 'sh'), w, h, 4, y => [y * sin * .42, .05, -y * cos - y * sin * .85]); }
    x.globalAlpha = op; const L = flat ? 4 : 7, step = i => { const e = i / L, q = clamp((e - .1) / .9, 0, 1), s = Math.round(q * q * (3 - 2 * q) * 3) / 3; return mix(on ? G.accS : G.side, G.back, s); };
    for (let i = L; i >= 0; i--) { const t = D * (1 - i / L) * (.25 + .75 * sin), im = i ? pic(T, dim ? mix(step(i), G.gd, dim) : step(i), 'side') : face; sheet(x, v, b, im, w, h, n, y => [0, y * sin + t * cos + up, -y * cos + t * sin]); }
    x.restore();
  }
  function move(b, dt, o) {
    const old = b.down != null ? clock - b.down : 0;
    if (look === 'stardust') { const k = o.still ? 1 : clamp((clock - b.born) / 420, 0, 1), g = b.down != null ? clamp(old / 420, 0, 1) : 0; b.a = HALF - g * .5; b.op = k * k * (1 - g); b.y = 1 + (o.still ? 0 : Math.sin(clock / 900 + b.s) * .25) - (1 - k) * 5 - g * g * 9; if (g >= 1) b.dead = 1; }
    else {
      b.op = old > STAY ? clamp(1 - (old - STAY) / 900, 0, 1) : 1; b.y = 0;
      if (o.still) b.a = b.down != null ? 0 : HALF;
      else if (b.down != null) { b.av -= (26 * Math.cos(b.a) + 5) * dt; b.a += b.av * dt; if (b.a < 0) { b.a = 0; if (b.av < -2.2) { if (o.puff) o.puff(b.s - walk, b.x); b.av *= -.22; } else b.av = 0; } }
      else { b.av += ((HALF - b.a) * 90 - b.av * 11) * dt; b.a = clamp(b.a + b.av * dt, 0, 2); }
    }
    b.hv -= 34 * dt; b.hop = o.still ? 0 : Math.max(0, b.hop + b.hv * dt); if (!b.hop) b.hv = Math.max(0, b.hv);
    if (b.down != null && (old > GONE || b.s - walk < 5)) b.dead = 1;
  }
  return {
    sync(want, o) {
      const dt = clamp(o.dt || 0, 0, .09); clock += (o.dt || 0) * 1000; if (o.look !== look) { look = o.look; Object.keys(pool).forEach(k => { pool[k].width = pool[k].height = 1; delete pool[k]; }); } walk = o.walk || 0;
      const up = b => b.down == null;
      want.forEach(q => { let b = list.find(e => e.id === q.id && up(e) && e.text === q.text); if (!b) { if (q.down) return; b = { id: q.id, key: ++seq, text: q.text, s: walk + q.d, x: q.x, u: q.u, a: .001, av: 0, hop: 0, hv: o.still ? 0 : q.hv || 0, y: 0, op: 1, born: clock, down: null }; list.push(b); } b.on = q.on ? 1 : 0; b.v = q.v; if (q.down) { b.down = clock; b.av = q.v || -1.4; } });
      list.forEach(b => { if (up(b) && !want.some(q => q.id === b.id && q.text === b.text)) { b.down = clock; b.av = b.v || -1.4; } });
      for (let n = Math.max(1, Math.ceil(dt / .02)), i = 0; i < n; i++) list.forEach(b => move(b, dt / n, o));
      for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1);
    },
    items(c) { return list.map(b => ({ id: 'word' + b.key, x: 0, near: Math.min(1.15, c.d1 / (b.s - walk)), shadow: 0, ph: [b.a, b.hop, b.y, b.op, b.on, b.s - walk, b.down != null && clock - b.down > 350 ? 1 : 0].map(n => +n.toFixed(3)).join(), draw: (x, v, al) => draw(b, x, v, al) })); },
    get list() { return list; },
    clear() { list.length = 0; look = ''; Object.keys(pool).forEach(k => { pool[k].width = pool[k].height = 1; delete pool[k]; }); }
  };
}
module.exports = { createWords };
