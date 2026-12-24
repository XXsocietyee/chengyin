// 一面纸画什么：平纸、字、章。画不出 WebGL 的手机看的就是它。
// paint(ctx, {w, h}, face, seal, photos)：按页面像素画，外面已经按屏幕倍数放大过。seal 是印好的那张画布，photos 最多两张读好的图，没有就不画。
const SANS = '"CyHei","PingFang SC","Noto Sans SC",sans-serif';
const TONE = require('../../skins/passport.js');
const { SEAL } = require('./kit.js');

// 放不下就缩小，不折行
function line(ctx, s, x, y, size, max, weight) {
  if (!s) return;
  const font = (n) => `${weight} ${n}px ${SANS}`;
  ctx.font = font(size);
  const w = ctx.measureText(s).width;
  if (w > max) ctx.font = font(size * max / w);
  ctx.fillText(s, x, y);
}

// 一张照片：铺满那一格，多的裁掉
function shot(ctx, im, x, y, w, h) {
  const k = Math.max(w / im.width, h / im.height), a = w / k, b = h / k;
  ctx.drawImage(im, (im.width - a) / 2, (im.height - b) / 2, a, b, x, y, w, h);
}

function paint(ctx, { w, h }, face, seal, photos) {
  const { kind, trip } = face;
  ctx.fillStyle = TONE[kind];
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  const x = w * 0.045;
  const max = w * 0.91;
  if (kind === 'cover') {
    ctx.fillStyle = TONE.coverText;
    ctx.textAlign = 'right';
    line(ctx, trip.year, w * 0.94, h * 0.86, w * 0.07, max, 800);
    ctx.textAlign = 'left';
    return;
  }
  ctx.fillStyle = TONE.text;
  if (kind === 'up') {
    line(ctx, trip.route, x, h * 0.12, w * 0.028, max, 500);
    (photos || []).forEach((im, i) => shot(ctx, im, x + i * w * 0.465, h * 0.21, w * 0.445, h * 0.56));
    line(ctx, trip.said, x, h * 0.88, w * 0.04, max, 400);
    return;
  }
  const small = w * 0.028, side = seal ? w * (SEAL.x - SEAL.r - 0.04) - x : max;   // 盖着章，字让开它
  if (seal) { const z = SEAL.r * 2 * w / 0.96; ctx.drawImage(seal, SEAL.x * w - z / 2, SEAL.y * h - z / 2, z, z); }
  line(ctx, trip.done ? `第 ${trip.done} 站 / 共 ${trip.total} 站` : '', x, h * 0.16, small, side, 500);
  line(ctx, trip.from, x, h * 0.34, w * 0.073, side, 800);
  line(ctx, trip.to, x, h * 0.54, w * 0.073, side, 800);
  line(ctx, trip.km && `走了 ${trip.km} 公里`, x, h * 0.7, small, side, 500);
  line(ctx, [trip.date, trip.dice.map((d) => d.n).join(' · '), trip.serial].filter(Boolean).join('   '), x, h * 0.9, small, max, 500);
}

module.exports = { paint };
