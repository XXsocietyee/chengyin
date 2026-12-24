/* 离屏画布：把手写字和骰子画成一张透明图给屏幕用；把整张正面画成分享图。
 * env 可以换成假的来测。每一步都有退路：图没下来就不画那张图，导出被拒就去掉外来图重画一次。 */
const draw = require('./draw.js');

const MAX = 1365;
const SCALE = 3;
const WAIT = 5000;

const env = {
  canvas(w, h) { return typeof wx !== 'undefined' && wx.createOffscreenCanvas ? wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : null; },
  local(src) {
    if (/^(data:|wxfile:|http:\/\/tmp|http:\/\/usr|\/)/.test(src) || !wx.getImageInfo) return Promise.resolve(src);
    return new Promise((resolve, reject) => wx.getImageInfo({ src, success: (r) => resolve(r.path), fail: reject }));
  },
  save(canvas, type) {
    return new Promise((resolve, reject) => wx.canvasToTempFilePath({ canvas, fileType: type, quality: 0.92, success: (r) => resolve(r.tempFilePath), fail: reject }));
  },
};

const scaleFor = (w, h, want) => Math.min(want || SCALE, MAX / Math.max(w, h));

/* 取一张图；没有、失败、太慢，都当没有 */
function load(e, canvas, src, wait) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    let img = null;
    const done = (v) => { clearTimeout(timer); if (!v && img) { img.onload = img.onerror = null; img.src = ''; } resolve(v); };
    const timer = setTimeout(() => { late = true; done(null); }, wait || WAIT);
    let late = false;
    e.local(src).then((path) => {
      if (late) return;
      img = canvas.createImage();
      img.onload = () => done(img.width && img.height ? img : null);
      img.onerror = () => done(null);
      img.src = path;
    }).catch(() => done(null));
  });
}

function board(e, w, h, want) {
  const k = scaleFor(w, h, want);
  const canvas = e.canvas(Math.round(w * k), Math.round(h * k));
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(k, k);
  return { canvas, ctx, k, tools: { scale: k, off: (a, b) => e.canvas(Math.max(1, a), Math.max(1, b)) } };
}
const drop = (b, pics) => { b.canvas.width = 0; b.canvas.height = 0; (pics || []).forEach((p) => { if (p) p.src = ''; }); };

/* 透明层：w×h 的盒子里由 fn 画 */
function layer(w, h, want, fn, over) {
  const e = over || env;
  try {
    const b = board(e, w, h, want);
    if (!b) return Promise.reject(new Error('no canvas'));
    try { fn(b.ctx, b.tools); } catch (err) { drop(b); throw err; }
    return e.save(b.canvas, 'png').then((path) => { drop(b); if (!path) throw new Error('empty'); return path; }, (err) => { drop(b); throw err; });
  } catch (err) { return Promise.reject(err); }
}

/* 分享图：正面满铺，没有圆角、按钮、高光 */
function front(plan, over, wait) {
  const e = over || env;
  const once = (withPics) => {
    const b = board(e, plan.w, plan.h);
    if (!b) return Promise.reject(new Error('no canvas'));
    const want = withPics ? [plan.photo && plan.photo.src, plan.pet && plan.pet.img] : [null, null];
    let pics = [];
    return Promise.all(want.map((s) => load(e, b.canvas, s, wait))).then((got) => {
      pics = got;
      draw.paintFront(b.ctx, plan, { photo: pics[0], pet: pics[1] }, b.tools);
      return e.save(b.canvas, 'png');
    }).then((path) => { drop(b, pics); if (!path) throw new Error('empty'); return path; }, (err) => { drop(b, pics); throw err; });
  };
  return once(true).catch(() => once(false));
}

module.exports = { MAX, SCALE, env, scaleFor, layer, front, load };
