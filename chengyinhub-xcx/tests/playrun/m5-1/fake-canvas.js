'use strict';
// 假画布：写字 = 在格子中间涂一个「十」；够摸、够连成一条线路
function fakeCanvas(w, h) {
  const cv = { width: w, height: h };
  let ink = false;
  const ctx = {
    fillText(t) { ink = !!String(t).trim(); }, measureText: () => ({ width: 10 }),
    getImageData: (x, y, W, H) => {
      const d = new Uint8ClampedArray(W * H * 4);
      if (ink) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if ((Math.abs(i - W / 2) < W * 0.08 && Math.abs(j - H / 2) < H * 0.36) || (Math.abs(j - H / 2) < H * 0.08 && Math.abs(i - W / 2) < W * 0.36)) d[(j * W + i) * 4 + 3] = 255;
      return { data: d, width: W, height: H };
    },
    createImageData: (W, H) => ({ data: new Uint8ClampedArray(W * H * 4), width: W, height: H }),
  };
  ['setTransform', 'translate', 'scale', 'clearRect', 'strokeRect', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'drawImage', 'putImageData'].forEach((k) => { ctx[k] = () => {}; });
  cv.getContext = (t) => (t === '2d' ? ctx : null);
  return cv;
}

module.exports = { fakeCanvas };
