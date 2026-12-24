/* 没有现成图、要当场画的几样：跳的垫子、「对」的影子、拍出来的相片、盖了章的纸、表盘上的点、写着名字的吊牌。画在离屏画布上，当图交给 run-ground。
   make(w, h) 给一张离屏画布，on() 图到了叫一声。一个 key 只画一次，free() 全放掉。 */
const { EYE } = require('./cam.js'), { petArt } = require('../../skins/assets-manifest.js'), { frameAt, boxOf, NARROW } = require('../run-pet/clips.js');
/* 照 play3d.js 的 GROUND：垫子、亮起来、影子、相片的底 */
const C = {
  paper: { pad: '#9a7c4c', hot: '#ae3826', face: '#2a1d12', bg: ['#e2cf9f', '#e9dcbb', '#c9b384'] }, cyber: { pad: '#3a4453', hot: '#ff6cc3', face: '#f5f7fb', bg: ['#0c0f15', '#262c37', '#0b0e14'] },
  survival: { pad: '#8fb0cd', hot: '#d3591b', face: '#17263b', bg: ['#6f88a3', '#f1f6fa', '#b4c6d7'] }, stardust: { pad: '#3c3f66', hot: '#ffd27a', face: '#f6f3e6', bg: ['#04050b', '#04050b', '#04050b'] }
};
/* 四种地面都一样的：表盘上的点、相纸、章 */
const INK = { dot: '#fff', photo: '#fffdf6', stamp: '#a5281b' };
/* 底色往亮色混 on，再乘上灯光。灯照 play3d.js：天光 [白天, 夜里]，地面反光，一盏从左前上方来的直射光；n 是面朝哪 */
const LAMP = { paper: [.95, .55, '#c9b384'], survival: [.95, .55, '#b4c6d7'], cyber: [1.25, 1, '#7f8796'], stardust: [1.25, 1, '#7f8796'] }, hex = (c, i) => parseInt(c.slice(i, i + 2), 16);
const shine = (look, on, n) => { const c = C[look], [sky, sun, land] = LAMP[look], k = Math.max(0, (n[1] * 2 + n[2] - n[0]) / Math.sqrt(6)); return 'rgb(' + [1, 3, 5].map(i => { const a = hex(c.pad, i), g = hex(land, i) / 255; return Math.min(255, Math.round((a + (hex(c.hot, i) - a) * on) * (sky * (g + (1 - g) * (n[1] + 1) / 2) + sun * k))); }).join() + ')'; };
/* 吊牌在灯下的颜色：牌面量自原型，洞和字按同样的比例变。pic 是按钮里那张 */
const TAG = { paper: [212, 188, 135], survival: [205, 194, 157], cyber: [255, 249, 202], stardust: [255, 249, 202], lit: [255, 255, 255], pic: [252, 224, 165] }, lit = (look, c) => 'rgb(' + c.map((v, i) => Math.min(255, Math.round(v * TAG[look][i] / [230, 211, 166][i]))).join() + ')';
function createSprites(make, on) {
  const pool = {}, urls = {}, bad = {};   // bad：哪一张没取到，什么时候再试
  const get = (key, w, h, src, paint) => {
    if (pool[key] && !(bad[key] <= Date.now())) return pool[key]; const c = pool[key] || (pool[key] = make(w, h)), x = c.getContext('2d'); if (!src) { paint(x); return c; } let n = bad[key] ? 1 : 0; delete bad[key];
    const im = c.createImage(); im.onload = () => { if (pool[key] === c) { paint(x, im); on(); } im.onload = im.onerror = null; im.src = ''; }; im.onerror = () => { if (pool[key] === c && !n++) { im.src = ''; im.src = src; return; } if (pool[key] === c) bad[key] = Date.now() + 5000; im.onload = im.onerror = null; }; im.src = src; return c;
  };
  const cell = (x, im, a, f, dx, dy, w) => { const cw = im.width / a.cols, ch = im.height / Math.ceil(a.frames / a.cols); const b = boxOf(cw, ch), k = w / NARROW.w; x.drawImage(im, f % a.cols * cw, Math.floor(f / a.cols) * ch, cw, ch, dx + (NARROW.w - b.w) / 2 * k, dy + (NARROW.foot - b.foot) * k, b.w * k, b.h * k); };
  return {
    /* 跳的石头：照网页那根圆柱（上面半径 r，底下大 4%，高 .5，亮的时候沉下去）按镜头投到屏上，偏在一边的自己就斜 */
    pad: (look, q, f) => (x, v, al) => {
      const top = .5 - Math.min(.2, q.on * .21), at = (a, r, y) => { const k = f / (q.d - Math.sin(a) * r); return [v.w / 2 + (q.X + Math.cos(a) * r) * k, v.hor + (EYE - y) * k]; }, arc = (r, y) => Array.from({ length: 48 }, (_, i) => at(Math.PI * i / 24, r, y)), fill = (p, c) => { x.fillStyle = c; x.beginPath(); p.forEach((o, i) => (i ? x.lineTo(o[0], o[1]) : x.moveTo(o[0], o[1]))); x.fill(); }, R = q.r * 1.04, up = arc(q.r, top);
      const g = x.createLinearGradient(at(Math.PI, R, 0)[0], 0, at(0, R, 0)[0], 0); for (let i = 0; i < 9; i++) { const e = Math.acos(i / 4 - 1) + Math.atan(q.X / q.d), t = q.r * .08, L = Math.hypot(1, t); g.addColorStop(i / 8, shine(look, q.on, [Math.cos(e) / L, t / L, Math.sin(e) / L])); } /* 底大上小，侧面略朝上 */
      x.globalAlpha = al; const all = up.concat(arc(R, top - .5)).sort((a, b) => a[0] - b[0]), half = p => p.reduce((h, o) => { for (let n; (n = h.length) > 1 && (h[n - 1][0] - h[n - 2][0]) * (o[1] - h[n - 2][1]) <= (h[n - 1][1] - h[n - 2][1]) * (o[0] - h[n - 2][0]);) h.pop(); h.push(o); return h; }, []); /* 上下两圈的外轮廓就是侧面 */
      fill(half(all).concat(half(all.reverse())), g); fill(up, shine(look, q.on, [0, 1, 0])); x.globalAlpha = 1;
    },
    dot: () => get('dot', 48, 48, '', x => { x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(24, 24, 24, 0, 7); x.fill(); x.fillStyle = INK.dot; x.beginPath(); x.arc(24, 24, 19, 0, 7); x.fill(); }),
    ghost(look, pet, act) { const a = petArt(pet, act, 'small'); return get(['ghost', look, pet].join(), a.w, a.h, a.url, (x, im) => { cell(x, im, a, 0, 0, 0, a.w); x.globalCompositeOperation = 'source-in'; x.fillStyle = C[look].face; x.fillRect(0, 0, a.w, a.h); }); },
    shot(look, pet, id, p) {
      const a = petArt(pet, p.act, 'small'), f = p.frame == null ? frameAt(p.act, p.ms || 0) : p.frame, b = C[look].bg;
      return get('shot' + id, 220, 250, a.url, (x, im) => { x.fillStyle = INK.photo; x.fillRect(0, 0, 220, 250); const g = x.createLinearGradient(0, 12, 0, 200); [0, .62, 1].forEach((k, i) => g.addColorStop(k, b[i])); x.fillStyle = g; x.fillRect(12, 12, 196, 190); x.save(); x.beginPath(); x.rect(12, 12, 196, 190); x.clip(); cell(x, im, a, f, 12, 0, 196); x.restore(); });
    },
    /* 正对着看的二十面骰：外圈六角，中间一面写着数。c = [底, 字, 棱]，取自 skins/ */
    die(n, c) { return get(['die', n, c].join(), 160, 160, '', x => { const p = (r, a) => [80 + r * Math.sin(a), 82 - r * Math.cos(a)], T = Math.PI / 3, o = [0, 1, 2, 3, 4, 5].map(i => p(76, i * T)), m = [0, 2, 4].map(i => p(45, i * T)), path = a => { x.beginPath(); a.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); }, dim = v => { x.fillStyle = 'rgba(0,0,0,' + v + ')'; x.fill(); };
      path(o); x.fillStyle = c[0]; x.fill(); [[m[0], o[1], m[1], .1], [m[1], o[2], o[3], .3], [m[1], o[3], m[2], .24], [m[2], o[3], o[4], .3], [m[2], o[5], m[0], .06], [m[1], o[1], o[2], .18], [m[2], o[4], o[5], .16]].forEach(q => { path(q.slice(0, 3)); dim(q[3]); });
      x.strokeStyle = c[2]; x.lineJoin = 'round'; x.lineWidth = 2; x.globalAlpha = .7; path(o); x.stroke(); path(m); x.stroke(); m.forEach((q, i) => [-1, 0, 1].forEach(j => { const e = o[(i * 2 + j + 6) % 6]; x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(e[0], e[1]); x.stroke(); })); x.globalAlpha = 1;
      x.fillStyle = c[1]; x.font = '800 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 80, 84); if (n === 6 || n === 9) x.fillRect(70, 103, 20, 3); }); },
    /* 没有图的东西：一张写着名字的吊牌，尺寸照 props.js 的 tagOf：最多八个字，多过四个分两行。宽高比 1.5 */
    tag(name, look) {
      return get(['tag', look, name].join(), 300, 200, '', x => {
        x.fillStyle = lit(look, [230, 211, 166]); x.beginPath(); [[44, 4], [296, 4], [296, 196], [44, 196], [4, 100]].forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); x.fill(); x.fillStyle = lit(look, [122, 74, 30]); x.beginPath(); x.arc(40, 100, 13, 0, 7); x.fill();
        const a = Array.from(name).slice(0, 8), n = a.length > 4 ? Math.ceil(a.length / 2) : a.length, z = Math.min(66, 210 / n), L = [a.slice(0, n).join(''), a.slice(n).join('')].filter(Boolean); x.font = '700 ' + z + 'px "PingFang SC",sans-serif'; x.fillStyle = lit(look, [43, 28, 16]); x.textAlign = 'center'; x.textBaseline = 'middle'; L.forEach((q, i) => x.fillText(q, 172, 102 + (i - (L.length - 1) / 2) * z * 1.15));
      });
    },
    /* 给按钮用的地址。转不出来就给空串，按钮上改写名字 */
    tagUrl(name) { if (urls[name] == null) { try { urls[name] = this.tag(name, 'pic').toDataURL('image/png') || ''; } catch (e) { urls[name] = ''; } } return urls[name]; },
    /* 章的位置、大小照 props.js 的 paper() */
    stamp(src, tall, n) {
      const W = tall ? 200 : 300, H = tall ? 270 : 200;
      return get(['stamp', src, n].join(), W, H, src, (x, im) => { x.drawImage(im, 0, 0, W, H); x.translate(W * .7, H * (tall ? .8 : .32)); x.rotate(-.22); x.globalAlpha = .86; x.strokeStyle = x.fillStyle = INK.stamp; [[40, 4], [32, 2]].forEach(([r, w]) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }); x.font = '700 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 2); });
    },
    free() { Object.keys(pool).forEach(k => { pool[k].width = pool[k].height = 1; delete pool[k]; }); }
  };
}
module.exports = { createSprites };
