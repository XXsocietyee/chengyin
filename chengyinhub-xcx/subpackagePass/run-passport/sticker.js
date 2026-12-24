'use strict';
/* 贴在盖章那一页的宠物贴纸：这一局那只宠物举手的那一格（同网页 STICK.pet('cheer', 7)），沿轮廓切一圈白边，底下一道软影。
   early(宠物)：先下着。art(宠物)：手机里那张图的地址，没下来是空。cut(图, 宠物, make)：切好的画布；图是空的回 null。
   图和掷骰、进场共用一份（../run/components/run-pet/store.js），开了掷骰的早就下过了。 */
const { petArt } = require('../run/skins/assets-manifest.js');
const { store } = require('../run/components/run-pet/store.js');
const { freeCanvas } = require('./lib/core/canvas.js');

const FRAME = 7, W = 404, H = 480, EDGE = 13, ROOM = EDGE + 11;   // 画布同网页那张成品的比例；四边留出白边和影子
const url = (pet) => petArt(pet, 'cheer').url;
const early = (pet) => { store.get(url(pet)); };
const art = (pet) => store.get(url(pet)).then((p) => p || '', () => '');

function cut(im, pet, make) {
  const { w, h, cols } = petArt(pet, 'cheer'), one = make(w, h), x = one.getContext('2d');
  x.drawImage(im, (FRAME % cols) * w, Math.floor(FRAME / cols) * h, w, h, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; let l = w, r = -1, t = h, b = -1;
  for (let i = 0; i < w * h; i += 1) if (d[i * 4 + 3] > 40) { const a = i % w, c = Math.floor(i / w); l = Math.min(l, a); r = Math.max(r, a); t = Math.min(t, c); b = Math.max(b, c); }
  if (r < 0) { freeCanvas(one); return null; }
  const bw = r - l + 1, bh = b - t + 1, k = Math.min((W - ROOM * 2) / bw, (H - ROOM * 2) / bh), dw = bw * k, dh = bh * k, ox = (W - dw) / 2, oy = (H - dh) / 2;
  const put = (c, dx = 0, dy = 0) => c.drawImage(one, l, t, bw, bh, ox + dx, oy + dy, dw, dh), white = make(W, H), y = white.getContext('2d'), out = make(W, H), z = out.getContext('2d');
  for (const q of [EDGE, EDGE / 2]) for (let i = 0; i < 40; i += 1) put(y, q * Math.cos(i * Math.PI / 20), q * Math.sin(i * Math.PI / 20));
  y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fdfdfb'; y.fillRect(0, 0, W, H); /* ds-ok 贴纸的白边 */
  z.save(); z.shadowColor = 'rgba(24,18,30,.42)'; z.shadowBlur = 9; z.shadowOffsetX = 2; z.shadowOffsetY = 5; z.drawImage(white, 0, 0); z.restore();
  put(z);
  [one, white].forEach(freeCanvas);
  return out;
}

module.exports = { early, art, cut };
