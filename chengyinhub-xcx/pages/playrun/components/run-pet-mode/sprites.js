/* 没有现成图、要当场画的几样：跳的垫子、「对」的影子、拍出来的相片、盖了章的纸、表盘上的点、写着名字的吊牌。画在离屏画布上，当图交给 run-ground。
   make(w, h) 给一张离屏画布，on() 图到了叫一声。一个 key 只画一次，free() 全放掉。 */
const { theme } = require('../run-ground/themes.js'), { ink } = require('./ink.js'), { EYE } = require('./cam.js'), { petArt } = require('../../skins/assets-manifest.js'), { frameAt, boxOf, NARROW } = require('../run-pet/clips.js');
/* 垫子的颜色照 play3d.js 的 hopg；别的颜色和 ink.js、地面共用 */
const PAD = { paper: '#9a7c4c', cyber: '#3a4453', survival: '#8fb0cd', stardust: '#3c3f66' };
/* 四种地面都一样的：表盘上的点、相纸、章 */
const INK = { dot: '#fff', photo: '#fffdf6', paper: '#e2cf9f', stamp: '#a5281b' };
/* 底色往亮色混 on，再乘上灯光。灯照 play3d.js：天光、地面反光、左前上方一盏直射光；n 是面朝哪 */
const hex = (c, i) => parseInt(c.slice(i, i + 2), 16);
const shine = (look, on, n, c = PAD[look], hot = ink(look).lit) => { const day = /paper|surv/.test(look), [sky, sun, land] = day ? [.95, .55, theme(look, '', 'play').g2] : [1.25, 1, '#7f8796'], k = Math.max(0, (n[1] * 2 + n[2] - n[0]) / Math.sqrt(6)); return 'rgb(' + [1, 3, 5].map(i => { const a = hex(c, i), g = hex(land, i) / 255; return Math.min(255, Math.round((a + (hex(hot, i) - a) * on) * (sky * (g + (1 - g) * (n[1] + 1) / 2) + sun * k))); }).join() + ')'; };
/* 吊牌在灯下的颜色：牌面量自原型，洞和字按同样的比例变。pic 是按钮里那张 */
const TAG = { paper: [212, 188, 135], survival: [205, 194, 157], cyber: [255, 249, 202], stardust: [255, 249, 202], lit: [255, 255, 255], pic: [252, 224, 165] }, lit = (look, c) => 'rgb(' + c.map((v, i) => Math.min(255, Math.round(v * TAG[look][i] / [230, 211, 166][i]))).join() + ')';
/* 一圈点涂上颜色；一堆点的外轮廓 */
const trace = (x, p) => p.forEach((o, i) => (i ? x.lineTo(o[0], o[1]) : x.moveTo(o[0], o[1]))), fill = (x, c, ...ps) => { x.fillStyle = c; x.beginPath(); ps.forEach(p => { trace(x, p); x.closePath(); }); x.fill('evenodd'); };
const half = p => p.reduce((h, o) => { for (let n; (n = h.length) > 1 && (h[n - 1][0] - h[n - 2][0]) * (o[1] - h[n - 2][1]) <= (h[n - 1][1] - h[n - 2][1]) * (o[0] - h[n - 2][0]);) h.pop(); h.push(o); return h; }, []), hull = p => { p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); return half(p).concat(half(p.reverse())); };
function createSprites(make, on) {
  const pool = {}, urls = {}, bad = {};   // bad：哪一张没取到，什么时候再试
  const pending = new Set();
  const release = im => {
    pending.delete(im);
    im.onload = im.onerror = null;
    im.src = '';
  };
  const get = (key, w, h, src, paint) => {
    if (pool[key] && !(bad[key] <= Date.now())) return pool[key]; const c = pool[key] || (pool[key] = make(w, h)), x = c.getContext('2d'); if (!src) { paint(x); return c; } let n = bad[key] ? 1 : 0; delete bad[key];
    const im = c.createImage();
    pending.add(im);
    im.onload = () => {
      if (!pending.has(im)) return;
      try { paint(x, im); on(); } finally { release(im); }
    };
    im.onerror = () => {
      if (!pending.has(im)) return;
      if (!n++) { im.src = ''; im.src = src; return; }
      bad[key] = Date.now() + 5000;
      release(im);
    };
    im.src = src;
    return c;
  };
  const cell = (x, im, a, f, dx, dy, w) => { const cw = im.width / a.cols, ch = im.height / Math.ceil(a.frames / a.cols); const b = boxOf(cw, ch), k = w / NARROW.w; x.drawImage(im, f % a.cols * cw, Math.floor(f / a.cols) * ch, cw, ch, dx + (NARROW.w - b.w) / 2 * k, dy + (NARROW.foot - b.foot) * k, b.w * k, b.h * k); };
  return {
    /* 跳的石头：照网页那根圆柱按镜头投到屏上，亮的时候沉下去；沉到地面以下的那一截看不见，不画；太空没有地面，照画 */
    pad: (look, q, f) => (x, v, al) => {
      const top = .5 - Math.min(.2, q.on * .21), at = (a, r, y) => { const k = f / (q.d - Math.sin(a) * r); return [v.w / 2 + (q.X + Math.cos(a) * r) * k, v.hor + (EYE - y) * k]; }, arc = (r, y) => Array.from({ length: 48 }, (_, i) => at(Math.PI * i / 24, r, y)), low = look === 'stardust' ? top - .5 : Math.max(0, top - .5), R = q.r * (1.04 - .08 * (low - top + .5)), up = arc(q.r, top);
      const g = x.createLinearGradient(at(Math.PI, R, 0)[0], 0, at(0, R, 0)[0], 0); for (let i = 0; i < 9; i++) { const e = Math.acos(i / 4 - 1) + Math.atan(q.X / q.d), t = q.r * .08, L = Math.hypot(1, t); g.addColorStop(i / 8, shine(look, q.on, [Math.cos(e) / L, t / L, Math.sin(e) / L])); } /* 底大上小，侧面略朝上 */
      x.globalAlpha = al; /* 上下两圈的外轮廓就是侧面 */ fill(x, g, hull(up.concat(arc(R, low)))); fill(x, shine(look, q.on, [0, 1, 0]), up); x.globalAlpha = 1;
    },
    /* 敲的长短条：照网页那根横着的圆柱投到屏上，朝外的一头是弯的，朝中间的看得见圆头 */
    bar: (look, q, f, pal) => (x, v, al) => {
      const { face: c, lit: hot } = ink(look, pal), on = q.on > 1 ? 1 : 0, at = (X, a) => { const k = f / (q.d - Math.cos(a) * q.r); return [v.w / 2 + X * k, v.hor + (EYE - q.Y - Math.sin(a) * q.r) * k]; }, ring = X => Array.from({ length: 32 }, (_, i) => at(X, Math.PI * i / 16)), ends = [q.X - q.L / 2, q.X + q.L / 2], cap = ends[0] > 0 ? 0 : ends[1] < 0 ? 1 : -1, up = EYE - q.Y, e = Math.atan2(up, q.d), w = Math.acos(q.r / Math.hypot(up, q.d)), top = at(0, e + w)[1], low = at(0, e - w)[1], g = x.createLinearGradient(0, top, 0, low);
      for (let i = 0; i < 13; i++) { const a = e + w - w * i / 6; g.addColorStop(Math.max(0, Math.min(1, (at(0, a)[1] - top) / (low - top))), shine(look, on, [0, Math.sin(a), Math.cos(a)], c, hot)); }
      const end = cap < 0 ? [] : [ring(ends[cap])]; x.globalAlpha = al * (q.on ? 1 : .22); fill(x, g, hull(ring(ends[0]).concat(ring(ends[1]))), ...end); end.forEach(p => fill(x, shine(look, on, [cap * 2 - 1, 0, 0], c, hot), p)); x.globalAlpha = 1;
    },
    dot: () => get('dot', 48, 48, '', x => { x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(24, 24, 24, 0, 7); x.fill(); x.fillStyle = INK.dot; x.beginPath(); x.arc(24, 24, 19, 0, 7); x.fill(); }),
    ghost(look, pet, act, pal) { const a = petArt(pet, act, 'small'); return get(['ghost', look, pet, pal].join(), a.w, a.h, a.url, (x, im) => { cell(x, im, a, 0, 0, 0, a.w); x.globalCompositeOperation = 'source-in'; x.fillStyle = ink(look, pal).face; x.fillRect(0, 0, a.w, a.h); }); },
    shot(look, pet, id, p) {
      const a = petArt(pet, p.act, 'small'), f = p.frame == null ? frameAt(p.act, p.ms || 0) : p.frame, t = theme(look, '', 'play'), b = [look === 'paper' ? INK.paper : t.sky, t.g1, t.g2];
      return get('shot' + id, 220, 250, a.url, (x, im) => { x.fillStyle = INK.photo; x.fillRect(0, 0, 220, 250); const g = x.createLinearGradient(0, 12, 0, 200); [0, .62, 1].forEach((k, i) => g.addColorStop(k, b[i])); x.fillStyle = g; x.fillRect(12, 12, 196, 190); x.save(); x.beginPath(); x.rect(12, 12, 196, 190); x.clip(); cell(x, im, a, f, 12, 0, 196); x.restore(); });
    },
    /* 正对着看的二十面骰：外圈六角，中间一面写着数。c = [底, 字, 棱]，取自 skins/ */
    die(n, c) { return get(['die', n, c].join(), 160, 160, '', x => { const p = (r, a) => [80 + r * Math.sin(a), 82 - r * Math.cos(a)], T = Math.PI / 3, o = [0, 1, 2, 3, 4, 5].map(i => p(76, i * T)), m = [0, 2, 4].map(i => p(45, i * T)), path = a => { x.beginPath(); trace(x, a); x.closePath(); };
      fill(x, c[0], o); [[m[0], o[1], m[1], .1], [m[1], o[2], o[3], .3], [m[1], o[3], m[2], .24], [m[2], o[3], o[4], .3], [m[2], o[5], m[0], .06], [m[1], o[1], o[2], .18], [m[2], o[4], o[5], .16]].forEach(q => { fill(x, 'rgba(0,0,0,' + q[3] + ')', q.slice(0, 3)); });
      x.strokeStyle = c[2]; x.lineJoin = 'round'; x.lineWidth = 2; x.globalAlpha = .7; path(o); x.stroke(); path(m); x.stroke(); m.forEach((q, i) => [-1, 0, 1].forEach(j => { const e = o[(i * 2 + j + 6) % 6]; x.beginPath(); trace(x, [q, e]); x.stroke(); })); x.globalAlpha = 1;
      x.fillStyle = c[1]; x.font = '800 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 80, 84); if (n === 6 || n === 9) x.fillRect(70, 103, 20, 3); }); },
    /* 没有图的东西：一张写着名字的吊牌，尺寸照 props.js 的 tagOf：最多八个字，多过四个分两行。宽高比 1.5 */
    tag(name, look) {
      return get(['tag', look, name].join(), 300, 200, '', x => {
        fill(x, lit(look, [230, 211, 166]), [[44, 4], [296, 4], [296, 196], [44, 196], [4, 100]]); x.fillStyle = lit(look, [122, 74, 30]); x.beginPath(); x.arc(40, 100, 13, 0, 7); x.fill();
        const a = Array.from(name).slice(0, 8), n = a.length > 4 ? Math.ceil(a.length / 2) : a.length, z = Math.min(66, 210 / n), L = [a.slice(0, n).join(''), a.slice(n).join('')].filter(Boolean); x.font = '700 ' + z + 'px "PingFang SC",sans-serif'; x.fillStyle = lit(look, [43, 28, 16]); x.textAlign = 'center'; x.textBaseline = 'middle'; L.forEach((q, i) => x.fillText(q, 172, 102 + (i - (L.length - 1) / 2) * z * 1.15));
      });
    },
    /* 给按钮用的地址。转不出来就给空串，按钮上改写名字 */
    tagUrl(name) { if (urls[name] == null) { try { urls[name] = this.tag(name, 'pic').toDataURL('image/png') || ''; } catch (e) { urls[name] = ''; } } return urls[name]; },
    /* 章的位置、大小照 props.js 的 paper()。那张纸最大时正好是 300×200（竖的 200×270）css px，z 是一个 css px 几个点 */
    stamp(src, tall, n, z) {
      const W = tall ? 200 : 300, H = tall ? 270 : 200; z = Math.min(z || 1, 4);
      return get(['stamp', src, n].join(), Math.round(W * z), Math.round(H * z), src, (x, im) => { x.scale(z, z); x.drawImage(im, 0, 0, W, H); x.translate(W * .7, H * (tall ? .8 : .32)); x.rotate(-.22); x.globalAlpha = .86; x.strokeStyle = x.fillStyle = INK.stamp; [[40, 4], [32, 2]].forEach(([r, w]) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }); x.font = '700 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 2); });
    },
    free() {
      pending.forEach(release);
      Object.keys(pool).forEach(k => { pool[k].width = pool[k].height = 1; delete pool[k]; });
      Object.keys(urls).forEach(k => { delete urls[k]; });
      Object.keys(bad).forEach(k => { delete bad[k]; });
    }
  };
}
module.exports = { shine, fill, hull, createSprites };
