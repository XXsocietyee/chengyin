/* 卡是 300 × 420，屏幕和分享图都从这里拿位置 */
const W = 300, H = 420;
function place(dice) {
  const n = dice.length, sum = dice.reduce((s, d) => s * 7 + d.total, 3), gap = dice.map((d) => Math.abs(d.total - d.need)), top = gap.indexOf(Math.min.apply(null, gap));
  return dice.map((d, i) => { const k = ((d.total * 37 + sum * 11 + i * 53) % 100) / 100, k2 = ((d.total * 71 + sum * 3 + i * 29) % 100) / 100; return { x: 280 / n * (i + 0.5) + 10 + (k - 0.5) * 16, y: 316 + (k2 - 0.5) * 12, size: i === top ? 68 : 52, rot: (k * 2 - 1) * 24 }; });
}
function items(d) {
  return [
    { t: d.title, x: 18, y: 376, fs: 14 }, { t: d.endingName, x: W - 18, y: 376, fs: 14, r: 1 },
    { t: [d.place, d.date].filter(Boolean).join(' · '), x: 18, y: 398, fs: 11 }, { t: d.serial, x: W - 18, y: 398, fs: 11, r: 1 },
  ].filter((q) => q.t);
}
const PET = { x: 210, y: 66, w: 70, h: 84 };
module.exports = { W, H, place, items, PET };
