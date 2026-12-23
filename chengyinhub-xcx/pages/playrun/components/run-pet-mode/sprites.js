/* 没有现成图、要当场画的几样：跳的垫子、「对」的影子、拍出来的相片、盖了章的纸、表盘上的点。画在离屏画布上，当图交给 run-ground。
   make(w, h) 给一张离屏画布，on() 图到了叫一声。一个 key 只画一次，free() 全放掉。 */
const { petArt } = require('../../skins/assets-manifest.js'), { frameAt } = require('../run-pet/clips.js');
/* 照 play3d.js 的 GROUND：垫子、亮起来、影子、相片的底 */
const C = {
  paper: { pad: '#9a7c4c', hot: '#ae3826', face: '#2a1d12', bg: ['#e2cf9f', '#e9dcbb', '#c9b384'] }, cyber: { pad: '#3a4453', hot: '#ff6cc3', face: '#f5f7fb', bg: ['#0c0f15', '#262c37', '#0b0e14'] },
  survival: { pad: '#8fb0cd', hot: '#d3591b', face: '#17263b', bg: ['#6f88a3', '#f1f6fa', '#b4c6d7'] }, stardust: { pad: '#3c3f66', hot: '#ffd27a', face: '#f6f3e6', bg: ['#04050b', '#04050b', '#04050b'] }
};
function createSprites(make, on) {
  const pool = {};
  const get = (key, w, h, src, paint) => {
    if (pool[key]) return pool[key]; const c = pool[key] = make(w, h), x = c.getContext('2d'); if (!src) { paint(x); return c; }
    const im = c.createImage(); im.onload = () => { if (pool[key] === c) { paint(x, im); on(); } im.onload = im.onerror = null; im.src = ''; }; im.onerror = () => { im.onload = im.onerror = null; }; im.src = src; return c;
  };
  const cell = (x, im, a, f, dx, dy, w, h) => { const cw = im.width / a.cols, ch = im.height / Math.ceil(a.frames / a.cols); x.drawImage(im, f % a.cols * cw, Math.floor(f / a.cols) * ch, cw, ch, dx, dy, w, h); };
  return {
    /* e：面压得多扁（高比宽），s：侧面多厚（和宽比） */
    pad(look, hot, e, s) { return get(['pad', look, hot, e.toFixed(2)].join(), 200, Math.ceil(200 * (e + s)), '', x => { const ry = 100 * e, d = 200 * s, el = y => { x.beginPath(); x.ellipse(100, y, 99, ry - 1, 0, 0, 7); x.fill(); }; x.fillStyle = C[look][hot ? 'hot' : 'pad']; el(ry + d); x.fillRect(1, ry, 198, d); x.fillStyle = 'rgba(0,0,0,.3)'; el(ry + d); x.fillRect(1, ry, 198, d); x.fillStyle = C[look][hot ? 'hot' : 'pad']; el(ry); }); },
    dot: () => get('dot', 48, 48, '', x => { x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.arc(24, 24, 24, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(24, 24, 19, 0, 7); x.fill(); }),
    ghost(look, pet, act) { const a = petArt(pet, act, 'small'); return get(['ghost', look, pet].join(), a.w, a.h, a.url, (x, im) => { cell(x, im, a, 0, 0, 0, a.w, a.h); x.globalCompositeOperation = 'source-in'; x.fillStyle = C[look].face; x.fillRect(0, 0, a.w, a.h); }); },
    shot(look, pet, id, p) {
      const a = petArt(pet, p.act, 'small'), f = p.frame == null ? frameAt(p.act, p.ms || 0) : p.frame, b = C[look].bg;
      return get('shot' + id, 220, 250, a.url, (x, im) => { x.fillStyle = '#fffdf6'; x.fillRect(0, 0, 220, 250); const g = x.createLinearGradient(0, 12, 0, 200); [0, .62, 1].forEach((k, i) => g.addColorStop(k, b[i])); x.fillStyle = g; x.fillRect(12, 12, 196, 190); x.save(); x.beginPath(); x.rect(12, 12, 196, 190); x.clip(); cell(x, im, a, f, 12, 0, 196, 196 * a.h / a.w); x.restore(); });
    },
    /* 章的位置、大小照 props.js 的 paper() */
    stamp(src, tall, n) {
      const W = tall ? 200 : 300, H = tall ? 270 : 200;
      return get(['stamp', src, n].join(), W, H, src, (x, im) => { x.drawImage(im, 0, 0, W, H); x.translate(W * .7, H * (tall ? .8 : .32)); x.rotate(-.22); x.globalAlpha = .86; x.strokeStyle = x.fillStyle = '#a5281b'; [[40, 4], [32, 2]].forEach(([r, w]) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }); x.font = '700 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 2); });
    },
    free() { Object.keys(pool).forEach(k => { pool[k].width = pool[k].height = 1; delete pool[k]; }); }
  };
}
module.exports = { createSprites };
