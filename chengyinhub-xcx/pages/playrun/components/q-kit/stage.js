// 一块画布，浏览器和微信同一套写法。大小走 playrun/core/canvas.js。
const { release } = require('./gl.js');
const { sizeCanvas, freeCanvas, freeImage, loseContext } = require('../../core/canvas.js');

// 截图和检查时在浏览器里跑：从画布节点自己身上找到网页，小程序里一直是空的
let page = null;
const inWx = () => typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function';

// 离屏画布：画字形、做贴图用。没有画布的地方（node，或者浏览器里还没开过 stage）给 null
function offscreen(w, h) {
  let canvas = null;
  if (inWx()) canvas = wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
  else if (page) canvas = page.createElement('canvas');
  if (!canvas) return null;
  // 微信创建时已经定了尺寸。同值再写也会重置画布。
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}

// stage(画布节点, { w, h, dpr, type:'2d'|'webgl', attrs })
// w、h 是页面像素。返回的 dpr 是真正用上的倍数，可能比给的小。拿不到 webgl 时 gl 是 null，由题自己退成二维。
function stage(canvas, opts) {
  const o = Object.assign({ w: 0, h: 0, dpr: 1, type: '2d' }, opts);
  page = canvas.ownerDocument || page;
  const shared = o.type === 'webgl' && require('./board.js').surfaces.get(canvas);
  const dpr = sizeCanvas(canvas, o.w, o.h, o.dpr, false, !!shared);
  let made = [];
  let pics = [];
  let dead = false;
  const st = {
    canvas,
    w: o.w,
    h: o.h,
    dpr,
    ctx: null,
    gl: null,
    // 尺寸是实际像素，不再乘倍数
    make2d(w, h) {
      const m = offscreen(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
      if (m) made.push(m.canvas);
      return m;
    },
    image(url) {
      return new Promise((resolve, reject) => {
        const img = typeof canvas.createImage === 'function' ? canvas.createImage() : page.createElement('img');
        pics.push([img, reject]);
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('图没取到'));
        img.src = url;
      });
    },
    resize(w, h) {
      st.w = w;
      st.h = h;
      st.dpr = sizeCanvas(canvas, w, h, o.dpr);
      if (st.ctx) st.ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      if (st.gl) st.gl.viewport(0, 0, canvas.width, canvas.height);
    },
    // gone：组件拆了，画布不会再用，WebGL 的画笔也还掉
    free(gone) {
      if (dead) return;
      dead = true;
      made.forEach(freeCanvas);
      made = [];
      pics.forEach(([img, no]) => { freeImage(img); no(new Error('画布已经放掉')); });
      pics = [];
      if (st.gl) release(st.gl);
      if (shared) {
        if (st.gl && !st.gl.isContextLost?.()) {
          st.gl.useProgram(null);
          st.gl.clearColor(0, 0, 0, 0);
          st.gl.clear(st.gl.COLOR_BUFFER_BIT);
          // 首掷借来的上下文带深度和多采样。收题后把像素还掉，不和下一次掷骰重叠。
          if (shared.dice) freeCanvas(canvas);
        }
      } else {
        if (gone) loseContext(st.gl);
        freeCanvas(canvas);
      }
      st.ctx = null;
      st.gl = null;
    },
  };
  if (o.type === 'webgl') {
    // 题面按绘制顺序叠加，不做深度测试。需要深度的调用者仍可显式开启。
    const attrs = Object.assign({ alpha: true, premultipliedAlpha: true, antialias: false, depth: false }, o.attrs);
    try {
      if (shared) attrs.preserveDrawingBuffer = true;
      st.gl = shared && shared.gl || canvas.getContext('webgl', attrs) || null;
      if (shared) shared.gl = st.gl;
      if (st.gl?.isContextLost?.()) st.gl = null;
    } catch (_) {
      st.gl = null;
    }
    if (st.gl) st.gl.viewport(0, 0, canvas.width, canvas.height);
  } else {
    st.ctx = canvas.getContext('2d');
    st.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return st;
}

module.exports = { stage, offscreen };
