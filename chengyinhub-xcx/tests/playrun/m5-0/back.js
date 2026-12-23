'use strict';
// 故事页真的背景：pages/play 自己的 proto-world.js（星尘、纸、天色、漂浮的星和雨雪）、index.wxss 里的玻璃和城市纱、仓库里的城市图。
// 截图时垫在外壳下面。const { back } = require('./back.js')；页面里先跑 back(look, pal)，SHOT.open 之后调 BACK(document.getElementById('phone'))。
const fs = require('fs'), path = require('path');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');
const XCX = path.resolve(__dirname, '../../..'), PLAY = path.join(XCX, 'pages/play');

/** 从 index.wxss 原样取这几条，rpx 按 390 宽换 */
function css() {
  const src = fs.readFileSync(path.join(PLAY, 'index.wxss'), 'utf8').split('\n');
  return src.filter((l) => /^(\.wfx|\.look--stardust\.look-palette--white \.wfx|\.pw-(bg|sheet|glass)|\.look-city(__veil)? )/.test(l)).join('\n').replace(/([\d.]+)rpx/g, (m, n) => `${n * 390 / 750}px`);
}

function boot(look, pal, sheet, photo) {
  const L = { style: { stardust: 'STARDUST', paper: 'PAPER', survival: 'SURVIVAL', cyber: 'CYBER' }[look], palette: pal.toUpperCase() };
  window.BACK = (phone) => {
    const W = phone.clientWidth, H = phone.clientHeight, el = (cls, css2) => { const d = document.createElement('div'); d.className = cls; d.style.cssText = css2 || ''; return d; };
    const root = el(`look--${look} look-palette--${pal}`, 'position:absolute;inset:0;overflow:hidden;z-index:0'), st = document.createElement('style'); st.textContent = sheet; root.append(st);
    const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 });
    if (photo) {
      root.append(Object.assign(new Image(), { src: photo, className: 'look-city', style: 'object-fit:cover;left:-32px;width:calc(100% + 64px);top:-32px;height:116%' }), el('look-city__veil'));
    } else {
      const w = WORLD.create(L, W, H), still = cv(W, H), c = still.getContext('2d'); c.scale(2, 2); WORLD.backdrop(w, c);
      const bg = `background-image:url(${still.toDataURL('image/jpeg', 0.92)})`;
      if (look === 'paper') { const s = el('pw-sheet', 'left:-8px;width:calc(100% + 16px)'); s.append(el('pw-sheet__t', bg)); root.append(s); } else root.append(el('pw-bg', bg + ';z-index:0'));
      if (look === 'survival') root.append(el('pw-glass'));
    }
    const kind = WORLD.particlesFor(L);
    if (kind) { const f = el(`wfx wfx--${kind}`); WORLD.dotsFor(kind).forEach((p) => f.append(el('wfx__p', `left:${p.x}%;top:${p.y}%;width:${p.d}px;height:${p.d}px;opacity:${p.o}`))); root.append(f); }
    phone.prepend(root);
  };
}

function back(look, pal) {
  const jpg = path.join(XCX, `../assets/xfer-20261207/city/city-${pal}-0.jpg`), photo = look === 'cyber' ? 'data:image/jpeg;base64,' + fs.readFileSync(jpg).toString('base64') : '';
  return `(() => { const wx = { createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }) };\n${bundle(path.join(PLAY, 'utils/proto-world.js'), 'WORLD')}\n(${boot})(${JSON.stringify(look)}, ${JSON.stringify(pal)}, ${JSON.stringify(css())}, ${JSON.stringify(photo)}); })();`;
}
module.exports = { back };
