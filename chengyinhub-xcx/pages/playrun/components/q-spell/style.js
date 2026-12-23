'use strict';
// 字块、手指、缺口按钮的样子，写成行内样式：真机和截图用同一份。颜色只从 q-kit/colors 来。
const place = (x, y) => `left:${x}px;top:${y}px;`;

function tile(C, m, s, k) {
  const base = `width:${s}px;height:${s}px;font-size:${Math.round(s * 0.64)}px;line-height:${s}px;`;
  const face = {
    survival: `background:${C.k};color:${C.bg};border-radius:3px;`,
    // 原型是撕边的多边形；Skyline 没有 clip-path，用四个不一样的圆角代替
    paper: `background:${m.colors.sheet};color:${C.k};border-radius:${['2px 5px 3px 6px/4px 2px 6px 3px', '5px 2px 6px 3px/2px 5px 3px 4px', '3px 6px 2px 4px/5px 3px 4px 2px'][k % 3]};`,
    stardust: 'background:#1b1b1b;color:#f6f4ee;box-shadow:inset 0 0 0 3px #f6f4ee;border-radius:0;', /* ds-ok */
    cyber: `background:#14161f;color:${m.colors.neon};border-radius:6px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);`, /* ds-ok */
  }[C.mat];
  return base + face;
}
const lift = (mat) => `box-shadow:${mat === 'stardust' ? 'inset 0 0 0 3px #f6f4ee,' : ''}0 10px 22px rgba(0,0,0,.3);`; /* ds-ok */
const tray = (L, how) => `${place(L.x, L.y)}width:${L.w}px;height:${L.h}px;${how === 'won' ? 'opacity:0;transform:translateY(40px);' : how === 'wait' ? 'opacity:.35;transform:translateY(8px);' : 'opacity:1;transform:translateY(0);'}`;
function pad(mat, C, x, y, on) {
  const z = mat === 'cyber' ? 30 : 56;
  const face = { survival: `background:${C.k};`, paper: 'background:#5d7f96;', stardust: 'box-shadow:inset 0 0 0 1.5px #fff;', cyber: 'background:#fff;' }[mat]; /* ds-ok */
  return `width:${z}px;height:${z}px;${face}transform:translate(${(x - z / 2).toFixed(1)}px,${(y - z / 2).toFixed(1)}px);opacity:${on ? (mat === 'stardust' ? 0.55 : 0.2) : 0};`;
}
// 缺口上的透明按钮，至少 44
function gap(B, v, D) {
  const w = Math.max(44, B.cw / D), h = Math.max(44, B.ch / D);
  return `${place(Math.round(B.x + (v.x + B.cw / 2) / D - w / 2), Math.round(B.y + (v.y + B.ch / 2) / D - h / 2))}width:${w}px;height:${h}px;`;
}

// 还空着：虚线圈；放了字还没摸：实线圈；摸过就没有。纸本的洞自己看得见，不画
function ring(C, B, v, D, how) {
  if (!how || C.mat === 'paper') return 'opacity:0;';
  const z = Math.min(B.cw, B.ch) / D, w = Math.round(z * 0.8), box = [Math.max(44, B.cw / D), Math.max(44, B.ch / D)];
  const c = { stardust: '#8c8c88', survival: C.k, cyber: C.neon }[C.mat]; /* ds-ok */
  return `${place(Math.round((box[0] - w) / 2 + v.o[0] * B.cw / D), Math.round((box[1] - w) / 2 + v.o[1] * B.ch / D))}width:${w}px;height:${w}px;border:${how === 'blank' ? '1.5px dashed' : '2px solid'} ${c};opacity:${how === 'blank' ? 0.45 : 0.8};`;
}

module.exports = { ring, place, tile, lift, tray, pad, gap };
