// 一面纸画什么。现在只有平纸和字，够看翻页和数据对不对；虹彩、细线、扭索花、印等业主点头，整份换成网页那一页的画法。
// paint(ctx, {w, h}, face, skin)：按页面像素画，外面已经按屏幕倍数放大过。
const SANS = '"CyHei","PingFang SC","Noto Sans SC",sans-serif';
const PAPER = { up: '#e6ebf4', down: '#dfeaf3' };
const COVER = '#170622';

// 放不下就缩小，不折行
function line(ctx, s, x, y, size, max, weight) {
  if (!s) return;
  const font = (n) => `${weight} ${n}px ${SANS}`;
  ctx.font = font(size);
  const w = ctx.measureText(s).width;
  if (w > max) ctx.font = font(size * max / w);
  ctx.fillText(s, x, y);
}

function paint(ctx, { w, h }, face, ink) {
  const { kind, trip } = face;
  ctx.fillStyle = kind === 'cover' ? COVER : PAPER[kind];
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  const x = w * 0.045;
  const max = w * 0.91;
  if (kind === 'cover') {
    ctx.fillStyle = '#cfc8e6';
    ctx.textAlign = 'right';
    line(ctx, trip.year, w * 0.94, h * 0.86, w * 0.07, max, 800);
    ctx.textAlign = 'left';
    return;
  }
  ctx.fillStyle = ink;
  if (kind === 'up') {
    line(ctx, trip.route, x, h * 0.12, w * 0.028, max, 500);
    line(ctx, trip.said, x, h * 0.88, w * 0.04, max, 400);
    return;
  }
  const small = w * 0.028;
  line(ctx, trip.done ? `第 ${trip.done} 站 / 共 ${trip.total} 站` : '', x, h * 0.16, small, max, 500);
  line(ctx, trip.from, x, h * 0.34, w * 0.073, max, 800);
  line(ctx, trip.to, x, h * 0.54, w * 0.073, max, 800);
  line(ctx, trip.km && `走了 ${trip.km} 公里`, x, h * 0.7, small, max, 500);
  line(ctx, [trip.date, trip.dice.map((d) => d.n).join(' · '), trip.serial].filter(Boolean).join('   '), x, h * 0.9, small, max, 500);
}

module.exports = { paint };
