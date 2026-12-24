/* 地上立着的立体字：木头人的一二三、数秒和比大小的数。照原型 play3d.js 的 block()：有厚度，一下立起来，倒下去躺在地上，淡掉再收。
   const W = createWords(make);
   W.sync([{id, text, d, x, u, on, down, hv, v}], {look, walk, dt, still, puff})   每帧给一遍眼下该立着的；不在里面的自己倒下去
     quick 一局完了：立着的全倒下，0.7 秒收干净
     d、x 离镜头多远、左右；u 字多高（原型的 unit）；on 亮起来那种颜色；down 倒；hv 立起来时蹦多高；v 倒得多快
   W.items(cam, k) → run-ground 的 things，自己会画（draw）；k 是画布一点有几个像素，斜着的那几条要对齐像素，边才是直的、接缝才看不见    W.clear() 全收掉 */
const LENS = require('../run-ground/lens.js'), { calm } = require('../run-pet/body.js'), PX = 112, PAD = 16, HALF = Math.PI / 2, STAY = 4200, GONE = 5200, WIPE = 700, EDGE = [76.5, 40.8], LOT = 2;   // EDGE：左上那道边亮多少、右下暗多少，照原型的 .30 / .16
/* face 正面 side 侧面 back 背面，acc 那两样是亮起来的；gd 躺久了褪成的颜色；so 影子，ref 倒影，cap 雪 */
const C = {
  paper: { face: '#2a1d12', side: '#8d6c45', back: '#c3a678', acc: '#ae3826', accS: '#611c12', gd: '#dece9f', sh: '#4a3110', so: .34, fat: .035, font: '400 $px CyWenKai,"Kaiti SC","STKaiti","Songti SC",serif' },
  cyber: { face: '#f5f7fb', side: '#73839d', back: '#1d2431', acc: '#ff6cc3', accS: '#6b1f58', gd: '#1d222b', sh: '#000000', so: .5, ref: .3, font: '800 $px "PingFang SC",-apple-system,sans-serif' },
  dusk: { face: '#eaddbf', side: '#8d6c45', back: '#3a2a1a', acc: '#ff7a5c', accS: '#611c12', gd: '#2f2921', sh: '#000000', so: .4, fat: .035, font: '400 $px CyWenKai,"Kaiti SC","STKaiti","Songti SC",serif' },   // ds-ok 纸本默认色的深底：字用浅的
  survival: { face: '#dbe5ee', side: '#5f7892', back: '#26333f', acc: '#ff8a3d', accS: '#7a2f0b', gd: '#343233', sh: '#000000', so: .4, cap: 1, font: '800 $px "PingFang SC",-apple-system,sans-serif' },
  stardust: { face: '#f6f3e6', side: '#7d83ad', back: '#15172b', acc: '#ffd27a', accS: '#7a5412', gd: '#04050b', sh: '#000000', so: 0, sky: 1, font: '800 $px "PingFang SC",-apple-system,sans-serif' }
};
C.dawn = { ...C.stardust, face: '#23252f', side: '#6b6f8c', back: '#b9bbc6', acc: '#b8620a', gd: '#e1e2e4' };   // ds-ok 星尘白的浅底：字用深的
const rgb = c => c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number), mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return 'rgb(' + p.map((n, i) => Math.round(n + (q[i] - n) * k)).join() + ')'; }, clamp = (n, a, b) => Math.max(a, Math.min(b, n)), add = (c, n) => 'rgb(' + rgb(c).map(v => Math.round(clamp(v + n, 0, 255))).join() + ')', SNOW = '#ffffff', RIME = '#edf5ff'; /* ds-ok 字顶上的雪，正面和侧面 */
function createWords(make) {
  const list = [], pool = {}, last = {}; let todo = [], look = '', walk = 0, seq = 0, clock = 0;
  /* 一张图：字填成一种颜色。kind face 左上一道亮边、右下一道暗边（雪地是一层雪），ref 往下淡出去，sh 先缩得很小再放大，糊成一片 */
  function pic(t, col, kind) {
    const key = [look, t, col, kind].join('|'); if (pool[key]) return pool[key]; const G = C[look], face = kind === 'face', q = face ? 1.5 : 1, P = PX * q, pad = PAD * q, probe = pool.probe || (pool.probe = make(8, 8)), font = G.font.replace('$px', Math.round(P) + 'px'), m = probe.getContext('2d'); m.font = font;
    const w = Math.ceil(m.measureText(t).width + pad * 2), h = Math.ceil(P * 1.16 + pad), sheet = () => { const c = make(w, h), x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; return [c, x, (cl, dx, dy) => { x.fillStyle = x.strokeStyle = cl; x.fillText(t, w / 2 + dx, pad * .5 + P * .96 + dy); if (G.fat) { x.lineWidth = P * G.fat; x.strokeText(t, w / 2 + dx, pad * .5 + P * .96 + dy); } }]; };
    const [c, x, put] = sheet(); pool[key] = c;
    /* 雪：顶上露出来的是雪，字往下错开一截再盖上；正面那道边一高一低，照原型的 5.5 + 1.5·sin */
    const snow = (white, drop) => { put(white, 0, 0); const [d, , low] = sheet(); low(col, 0, 0); x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < w; i += 2) x.drawImage(d, i, 0, 2, h, i, drop(i / w) * q, 2, h); x.globalCompositeOperation = 'source-over'; d.width = d.height = 1; };
    if (!face) { if (G.cap && kind === 'side') snow(RIME, () => 5); else put(col, 0, 0); } else if (G.cap) snow(SNOW, u => 5.5 + 1.5 * Math.sin(u * 90)); else {
      const e = 1.6 * q; put(add(col, EDGE[0]), 0, 0); x.globalCompositeOperation = 'source-atop'; put(col, e, e);
      { const [d, y, low] = sheet(); low(add(col, -EDGE[1]), 0, 0); y.globalCompositeOperation = 'destination-out'; low(col, -e, -e); x.drawImage(d, 0, 0); d.width = d.height = 1; }
    }
    if (kind === 'ref') { x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, 0, h); [0, .3, .6, 1].forEach(k => g.addColorStop(k, 'rgba(0,0,0,' + Math.pow(k, 2.2).toFixed(3) + ')')); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    if (kind === 'sh') { const l = make(Math.ceil(w * .1), Math.ceil(h * .1)); l.getContext('2d').drawImage(c, 0, 0, l.width, l.height); x.clearRect(0, 0, w, h); x.imageSmoothingEnabled = true; x.drawImage(l, 0, 0, w, h); l.width = l.height = 1; }
    return c;
  }
  /* 要一张图：备好了就给；没备好先拿同一个字上一张顶着，排队去烘。动着的时候一格最多烘 LOT 张 */
  function ask(t, col, kind) {
    const key = [look, t, col, kind].join('|'), id = t + '|' + kind; if (!pool[key]) { if (last[id]) { if (!todo.some(q => q[0] === key)) todo.unshift([key, t, col, kind]); return last[id]; } pic(t, col, kind); }
    return (last[id] = pool[key]);
  }
  /* 字正面、侧面眼下各是什么颜色：on 亮了几成，u 躺下去褪了几成 */
  function hue(on, u) {
    const G = C[look], dim = Math.round(u * 4) / 4 * .58, c = on ? mix(G.side, G.accS, on) : G.side, S = dim ? mix(c, G.gd, dim) : mix(c, c, 0), B = dim ? mix(G.back, G.gd, dim) : G.back, F = mix(G.face, G.acc, on);
    return { face: u ? mix(F, G.gd, Math.round(u * 9) / 9 * .58) : F, side: q => mix(S, B, q) };
  }
  /* 字一立起来就把它倒下去要用的那些排上，站着的时候慢慢烘 */
  function plan(t, on) { const put = (col, kind) => { const key = [look, t, col, kind].join('|'); if (!pool[key] && !todo.some(q => q[0] === key)) todo.push([key, t, col, kind]); }, sides = u => { const h = hue(on, u); for (let i = 0; i < 7; i++) put(h.side(i / 6), 'side'); }; sides(0); if (C[look].sky) return; for (let i = 1; i < 10; i++) put(hue(on, i / 9).face, 'face'); for (let i = 1; i < 5; i++) sides(i / 4); }
  /* 画一层。at(y) → [横挪, 高, 往镜头这边多少]，y 是从脚底往上的高。上下两头不一样宽时，一条一条画：每条的上下边都落在整像素上，不叠也不漏；
     条数按边上斜了多少来定，一条最多错开半个像素。fade(u) 从脚到顶的浓淡 */
  function sheet(x, v, b, im, w, h, at, K, al, fade) {
    const f = LENS.focal(v.h), d = b.s - walk, row = u => { const p = at(h * u), k = f / Math.max(4, d - p[2]); return [v.w / 2 + (b.x + p[0]) * k, v.hor + (LENS.EYE - p[1]) * k, w * k, k]; }, lo = row(0), hi = row(1), Y0 = Math.round(hi[1] * K), Y1 = Math.round(lo[1] * K), H = Math.abs(Y1 - Y0);
    const lean = Math.max(Math.abs(hi[2] - lo[2]) / 2 + Math.abs(hi[0] - lo[0])) * K, n = Math.max(1, Math.min(H, 72, Math.ceil(lean * 2))); if (H < 1) return;
    if (n < 2) { x.globalAlpha = al * (fade ? fade(.5) : 1); x.drawImage(im, hi[0] - hi[2] / 2, Math.min(lo[1], hi[1]), hi[2], Math.abs(lo[1] - hi[1])); return; }
    /* 屏幕上的一行对着字上多高：高和远近都是 y 的一次式，反过来解 */
    const A = lo[1] - v.hor, B = hi[1] - v.hor, back = y => { const Y = y - v.hor, q = lo[3] / hi[3]; return clamp((Y - A) / ((Y - A) - q * (Y - B)), 0, 1); };
    for (let i = 0; i < n; i++) { const p = Y0 + Math.round((Y1 - Y0) * i / n), q = Y0 + Math.round((Y1 - Y0) * (i + 1) / n); if (p === q) continue; const a = back(p / K), c = back(q / K), m = row(back((p + q) / 2 / K)), t = im.height * (1 - Math.max(a, c)), e = im.height * Math.abs(a - c); if (e < .01) continue; if (fade) x.globalAlpha = al * fade((a + c) / 2); else x.globalAlpha = al; x.drawImage(im, 0, t, im.width, e, m[0] - m[2] / 2, Math.min(p, q) / K, m[2], Math.abs(q - p) / K); }
  }
  function draw(b, x, v, al, K) {
    const G = C[look], T = b.text, old = b.down != null ? clock - b.down : 0, u = !C[look].sky ? clamp(old / 700, 0, 1) : 0, on = Math.round(b.tone * 4) / 4, H = hue(on, u), D = b.u * .24, sin = Math.sin(b.a), cos = Math.cos(b.a), up = b.y + b.hop;
    const F = H.face, face = ask(T, F, 'face'), k = b.u / PX / 1.5, w = face.width * k, h = face.height * k, op = al * b.op; if (op < .01) return;
    x.save();
    if (G.ref) { x.globalAlpha = op * G.ref; const r = ask(T, F, 'ref'), f = LENS.focal(v.h) / (b.s - walk - D), y = v.hor + (LENS.EYE + up) * f, W = w * f; x.translate(v.w / 2 + b.x * f, y); x.scale(1, -1); x.drawImage(r, -W / 2, -h * sin * f, W, h * sin * f); x.restore(); x.save(); }
    else if (G.so) sheet(x, v, b, ask(T, G.sh, 'sh'), w, h, y => [y * sin * .42, .05, -y * cos - y * sin * .85], K, op * G.so, u => 1 - .45 * u * sin);
    /* 侧面的层数按它在屏上摊开多少来：两层最多隔三个像素 */
    const wide = D * (.25 + .75 * sin) * LENS.focal(v.h) / (b.s - walk) * Math.max(Math.abs(cos), .2) * K, L = Math.round(clamp(wide / 3, 6, 13)), side = i => { const q = clamp((i / L - .1) / .9, 0, 1), s = Math.round(q * q * (3 - 2 * q) * 6) / 6; return H.side(s); };
    for (let i = L; i >= 0; i--) { const t = D * (1 - i / L) * (.25 + .75 * sin); sheet(x, v, b, i ? ask(T, side(i), 'side') : face, w, h, y => [0, y * sin + t * cos + up, -y * cos + t * sin], K, op); }
    x.restore();
  }
  function move(b, dt, o) {
    const old = b.down != null ? clock - b.down : 0;
    if (C[look].sky) { const k = o.still ? 1 : clamp((clock - b.born) / 420, 0, 1), g = b.down != null ? clamp(old / 420, 0, 1) : 0; b.a = HALF - g * .5; b.op = k * k * (1 - g); b.y = 1 - (1 - k) * 5 - g * g * 9; if (g >= 1) b.dead = 1; }
    else {
      b.op = old > STAY ? clamp(1 - (old - STAY) / 900, 0, 1) : 1; b.y = 0;
      if (o.still) b.a = b.down != null ? 0 : HALF;
      else if (b.down != null) { b.av -= (26 * Math.cos(b.a) + 5) * dt; b.a += b.av * dt; if (b.a < 0) { b.a = 0; if (b.av < -2.2 && o.puff) o.puff(b.s - walk, b.x); b.av = 0; } }
      else { [b.a, b.av] = calm(b.a, b.av, dt, HALF); if (Math.abs(b.a - HALF) < .002 && Math.abs(b.av) < .03) { b.a = HALF; b.av = 0; } }
    }
    const q = b.quick != null ? clock - b.quick : 0; if (q) { b.op *= clamp(1 - (q - 250) / 450, 0, 1); if (q > WIPE) b.dead = 1; } b.tone += (b.on - b.tone) * (o.still ? 1 : 1 - Math.exp(-dt * 14));
    b.hv -= 34 * dt; b.hop = o.still ? 0 : Math.max(0, b.hop + b.hv * dt); if (!b.hop) b.hv = Math.max(0, b.hv);
    if (b.down != null && (old > GONE || b.s - walk < 5)) b.dead = 1;
  }
  const wipe = () => { Object.keys(pool).forEach(k => { pool[k].width = pool[k].height = 1; delete pool[k]; }); Object.keys(last).forEach(k => { delete last[k]; }); todo = []; };
  return {
    sync(want, o) {
      const dt = clamp(o.dt || 0, 0, .09); clock += (o.dt || 0) * 1000; if (o.look !== look) { look = o.look; wipe(); } walk = o.walk || 0;
      const up = b => b.down == null;
      want.forEach(q => { let b = list.find(e => e.id === q.id && up(e) && e.text === q.text); if (!b) { if (q.down) return; b = { id: q.id, key: ++seq, text: q.text, s: walk + q.d, x: q.x, u: q.u, a: .001, av: 0, hop: 0, hv: o.still ? 0 : q.hv || 0, y: 0, op: 1, born: clock, down: null, tone: q.on ? 1 : 0 }; list.push(b); plan(b.text, b.tone); } b.on = q.on ? 1 : 0; b.v = q.v; if (q.down) { b.down = clock; b.av = q.v || -1.4; } });
      list.forEach(b => { if (up(b) && !want.some(q => q.id === b.id && q.text === b.text)) { b.down = clock; b.av = !o.quick && b.v || -1.4; } });
      if (o.quick) list.forEach(b => { if (b.quick == null && !want.some(q => q.id === b.id)) b.quick = clock; });
      for (let n = Math.max(1, Math.ceil(dt / .02)), i = 0; i < n; i++) list.forEach(b => move(b, dt / n, o));
      for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1);
    },
    items(c, K) { todo.splice(0, LOT).forEach(q => pic(q[1], q[2], q[3])); return list.map(b => ({ id: 'word' + b.key, x: 0, near: Math.min(1.15, c.d1 / (b.s - walk)), shadow: 0, ph: [b.a, b.hop, b.y, b.op, b.tone, b.s - walk, b.down != null ? Math.min(700, clock - b.down) : 0].map(n => +n.toFixed(3)).join(), draw: (x, v, al) => draw(b, x, v, al, K || 1) })); },
    get list() { return list; },
    clear() { list.length = 0; look = ''; wipe(); }
  };
}
module.exports = { createWords, TINT: C };
