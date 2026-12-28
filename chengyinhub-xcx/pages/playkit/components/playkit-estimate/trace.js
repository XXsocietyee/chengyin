// 按仪表的宽高比连接相邻采样点，起伏作用于整条线。
module.exports = function trace(width, height, count) {
  const dx = width / count;
  const y = i => height * (.5 + Math.sin(i * .53) * (.064 + .3 * Math.sin(Math.PI * i / count) ** 2));
  return Array.from({ length: count }, (_, i) => {
    const dy = y(i + 1) - y(i);
    return { i, x: i * 100 / count, y: y(i) * 100 / height,
      width: (Math.hypot(dx, dy) + 1) * 100 / width, angle: Math.atan2(dy, dx) * 180 / Math.PI };
  });
};
