// 帧间隔（毫秒）→ 平均帧数、最差一帧、超过 0.3 秒的次数
function frames(list) {
  if (!list.length) return null;
  const sum = list.reduce((a, b) => a + b, 0);
  const sorted = [...list].sort((a, b) => a - b);
  return {
    fps: Math.round((list.length / sum) * 10000) / 10,
    worst: Math.round(sorted[sorted.length - 1]),
    p95: Math.round(sorted[Math.floor((sorted.length - 1) * 0.95)]),
    stall: list.filter((d) => d > 300).length,
    n: list.length,
  };
}
const line = (s) => (s ? `平均 ${s.fps} 帧，95% 在 ${s.p95} 毫秒内，最慢一帧 ${s.worst} 毫秒，卡住 ${s.stall} 次` : '没有画出来');

module.exports = { frames, line };
