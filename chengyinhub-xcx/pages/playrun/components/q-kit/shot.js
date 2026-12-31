'use strict';
// 成品图：把画布里的一块存成图。八种题共用。
// wx.canvasToTempFilePath 的 x、y、width、height 官方没写清是页面像素还是画布像素，
// 所以不用它裁：自己把这一块的像素读出来，放进刚好那么大的离屏画布，整张导出。
const { offscreen } = require('./stage.js');

/** WebGL 读出来是上下颠倒、颜色乘过透明度的，翻正、除回去。纯函数 */
function upright(px, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = ((h - 1 - y) * w + x) * 4;
      const j = (y * w + x) * 4;
      const a = px[i + 3];
      out[j + 3] = a;
      if (!a) continue;
      const k = 255 / a;
      out[j] = px[i] * k;
      out[j + 1] = px[i + 1] * k;
      out[j + 2] = px[i + 2] * k;
    }
  }
  return out;
}

/**
 * st 是 stage() 的结果，box = {x, y, w, h}，从画布左上角算的页面像素。返回临时文件路径，存不下来给空串。
 * WebGL 的要在 draw 完的同一刻调，隔一帧画面就没了。
 */
function shot(st, box) {
  const k = st.dpr;
  const x = Math.max(0, Math.round(box.x * k));
  const y = Math.max(0, Math.round(box.y * k));
  const w = Math.min(st.canvas.width - x, Math.round(box.w * k));
  const h = Math.min(st.canvas.height - y, Math.round(box.h * k));
  const off = w > 0 && h > 0 ? offscreen(w, h) : null;
  if (!off) return Promise.resolve('');
  try {
    if (st.gl) {
      const px = new Uint8Array(w * h * 4);
      st.gl.readPixels(x, st.canvas.height - y - h, w, h, st.gl.RGBA, st.gl.UNSIGNED_BYTE, px);
      const im = off.ctx.createImageData(w, h);
      im.data.set(upright(px, w, h));
      off.ctx.putImageData(im, 0, 0);
    } else off.ctx.putImageData(st.ctx.getImageData(x, y, w, h), 0, 0);
  } catch (err) {
    off.canvas.width = off.canvas.height = 1;
    throw err;
  }
  return save(off.canvas);
}

/** 一整块离屏画布存成图，存完就放掉。返回临时文件路径，存不下来给空串 */
function save(canvas) {
  const free = () => { canvas.width = 1; canvas.height = 1; };
  return new Promise((resolve) => {
    const o = {
      destWidth: canvas.width, destHeight: canvas.height, fileType: 'png',
      success: (r) => { free(); resolve(r.tempFilePath); },
      fail: () => { free(); resolve(''); },
    };
    // 离屏画布有自己的导出（印章相机线上就这么用），老版本没有才走全局那个
    if (typeof canvas.toTempFilePath === 'function') canvas.toTempFilePath(o);
    else wx.canvasToTempFilePath(Object.assign({ canvas }, o));
  });
}

module.exports = { shot, save, upright };
