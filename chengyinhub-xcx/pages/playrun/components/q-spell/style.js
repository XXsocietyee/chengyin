'use strict';
// 字块、手指、缺口按钮的样子，写成行内样式：真机和截图用同一份。颜色只从 q-kit/colors 来。
const place = (x, y) => `left:${x}px;top:${y}px;`;

// 撕边的字条，同原型那个多边形。小程序没有 clip-path，画成一张底图
const slip = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path fill="${c}" d="M0 3 22 0 51 2 78 0 100 4 98 38 100 71 97 100 64 98 33 100 2 97 0 62z"/></svg>`)}`;

const SANS = '-apple-system,"PingFang SC","Helvetica Neue",Roboto,Arial,sans-serif'; // 拉丁字母用，毛笔、楷体里的字母认不清
function tile(C, m, s, abc) {
  const base = `${abc ? `font-family:${SANS};font-weight:500;` : ''}width:${s}px;height:${s}px;font-size:${(s * 0.64).toFixed(2)}px;line-height:${s}px;`;
  const face = {
    survival: `background:${C.k};color:${C.bg};border-radius:3px;`,
    paper: `background:url(${slip(m.colors.sheet)}) 0 0/100% 100% no-repeat;color:${C.k};`,
    stardust: 'background:#1b1b1b;color:#f6f4ee;box-shadow:inset 0 0 0 3px #f6f4ee;border-radius:0;', /* ds-ok */
    cyber: `background:#14161f;color:${m.colors.neon};border-radius:6px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);`, /* ds-ok */
  }[C.mat];
  return base + face;
}
// 拿在手里的字：跟着手慢半拍；只有末世有影子，另三种的影子在网页里也被自己的样子盖掉
const lift = (mat) => `transition:transform .12s;${mat === 'survival' ? 'box-shadow:0 10px 22px rgba(0,0,0,.3);' : ''}`; /* ds-ok */
const tray = (L, how) => `${place(L.x, L.y)}width:${L.w}px;height:${L.h}px;${how === 'won' ? 'opacity:0;transform:translateY(40px);' : how === 'wait' ? 'opacity:.35;transform:translateY(0);' : 'opacity:1;transform:translateY(0);'}`;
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
// 减弱动态时的示范：那一格亮一下，不挪不擦。on 是这会儿亮不亮
const glow = (C, on) => `background:radial-gradient(circle,${C.mat === 'cyber' ? C.neon : C.gold}b3 0%,${C.mat === 'cyber' ? C.neon : C.gold}00 70%);opacity:${on ? 1 : 0};transition:opacity .4s;`;

// 判错的那格：里面的字淡下去，一直到换字。c 是垫在字底下的颜色
const pale = (c) => `background:radial-gradient(circle,${c} 0%,${c} 40%,${c}00 72%);opacity:.62;transition:opacity .4s;`;

module.exports = { SANS, glow, pale, place, tile, lift, tray, pad, gap };
