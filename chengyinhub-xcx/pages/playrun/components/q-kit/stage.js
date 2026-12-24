// 一块画布，浏览器和微信同一套写法。大小走 playrun/core/canvas.js。
const { sizeCanvas, freeCanvas, stillScale, moveScale, pace } = require('../../core/canvas.js');

// 截图和检查时在浏览器里跑：从画布节点自己身上找到网页，小程序里一直是空的
let page = null;
const inWx = () => typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function';

// 离屏画布：画字形、做贴图用。没有画布的地方（node，或者浏览器里还没开过 stage）给 null
function offscreen(w, h) {
  let canvas = null;
  if (inWx()) canvas = wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
  else if (page) canvas = page.createElement('canvas');
  if (!canvas) return null;
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}

// stage(画布节点, { w, h, dpr, type:'2d'|'webgl', attrs })
// w、h 是页面像素。返回的 dpr 是画布现在的倍数，会变；still 是停稳以后的倍数，写了字的贴图按它做。
// 每画一格以前叫 st.move(秒)，停下来那一格改叫 st.rest()：都会把画布换到该有的大小，换过回 true（画布被清空了，要马上画）。拿不到 webgl 时 gl 是 null，由题自己退成二维。
function stage(canvas, opts) {
  const o = Object.assign({ w: 0, h: 0, dpr: 1, type: '2d' }, opts);
  page = canvas.ownerDocument || page;
  const cap = (k) => (o.dpr ? Math.min(o.dpr, k) : k);
  const dpr = sizeCanvas(canvas, o.w, o.h, o.dpr);
  let made = [];
  let dead = false;
  const eye = pace(() => {});
  let first = 0;   // 换画布大小要花一格多的时间：手刚按下去的头两格照停稳的大小画，先有反应，第三格再换
  const fit = (k) => {
    if (dead || k === st.dpr) return false;
    st.dpr = k;
    canvas.width = Math.floor(st.w * k);
    canvas.height = Math.floor(st.h * k);
    if (st.ctx) st.ctx.setTransform(k, 0, 0, k, 0, 0);
    if (st.gl) st.gl.viewport(0, 0, canvas.width, canvas.height);
    return true;
  };
  const st = {
    canvas,
    get still() { return cap(stillScale(st.w, st.h)); },
    move(sec) {
      eye.frame(sec * 1000);
      if (st.dpr === st.still && first < 2) { first += 1; return false; }
      return fit(cap(moveScale(st.w, st.h)));
    },
    // 没人碰、只有一点一点的呼吸：字没动，照停稳了画；量出来跟不上的手机照旧
    idle(sec) { return moveScale(1, 1) <= 2 ? st.move(sec) : st.rest(); },
    rest() { first = 0; eye.rest(); return fit(st.still); },
    // 字交给页面以后，画布里只剩简单的形状：降回在动的倍数，省显存，下一次按下去也不用换
    lean() { return fit(cap(moveScale(st.w, st.h))); },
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
        img.onload = () => (dead ? reject(new Error('画布已经放掉')) : resolve(img));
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
    free() {
      if (dead) return;
      dead = true;
      made.forEach(freeCanvas);
      made = [];
      freeCanvas(canvas);
      st.ctx = null;
      st.gl = null;
    },
  };
  if (o.type === 'webgl') {
    const attrs = Object.assign({ alpha: true, premultipliedAlpha: true, antialias: false }, o.attrs);
    try {
      st.gl = canvas.getContext('webgl', attrs) || null;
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
