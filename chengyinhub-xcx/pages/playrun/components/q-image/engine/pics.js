'use strict';
// 选图的图：取来、裁好、取不到时写字。图来自别的域名，这里从头到尾不读像素。
const { clamp } = require('../../q-kit/u.js');
const pen = require('../../q-kit/pen.js');
const ahead = require('./ahead.js');
const { freeImage } = require('../../../core/canvas.js');

const MAX = 1024;   // 一张贴图最长边

// 取一张，故事里先取好的直接拿。没取到给 null
function take(st, url, job = {}) {
  const got = ahead.take(url);
  if (st.ctx) {
    // 二维直接在主画布解码，不把离屏预取的 Image 交给另一块画布。
    if (got) got.quit();
    return direct(st, url, job);
  }
  if (!got) return load(st, url, job);
  job.quit = got.quit;
  // 预取交给题后，退出时由题取消，取消不能当作失败再取一次。
  return got.then((im) => im || (job.dead ? null : load(st, url, job)));
}
async function direct(st, url, job) {
  for (let i = 0; i < 2 && !job.dead; i += 1) {
    const im = await st.image(url).catch(() => null);
    if (im && im.width > 0 && im.height > 0) return im;
    freeImage(im);
  }
  return null;
}
// 用离屏画布自己的 createImage，画到它上面才稳
function load(st, url, job) {
  const pad = st.make2d(1, 1);
  if (!pad || typeof pad.canvas.createImage !== 'function') return st.image(url).catch(() => null);
  return new Promise((ok) => {
    const im = pad.canvas.createImage();
    im.onload = () => ok(im);
    job.quit = im.onerror = () => { freeImage(im); ok(null); };
    im.src = url;
  });
}
// 摆的时候用的宽比高：太长太扁的收一收
const ratio = (im) => clamp((im.width / im.height - 0.45) / 1.75) * 1.75 + 0.45;

function screenScale(w, h) {
  const info = typeof wx !== 'undefined' && wx.getWindowInfo && wx.getWindowInfo();
  if (!info || !info.pixelRatio || !info.windowWidth || !info.windowHeight) return Infinity;
  return Math.min(info.windowWidth * info.pixelRatio / w, info.windowHeight * info.pixelRatio / h);
}
function pad(st, ar, side) {
  const limit = screenScale(Math.min(1, ar), Math.min(1, 1 / ar));
  const s = Math.max(16, Math.min(MAX, Math.floor(limit), Math.round(side)));
  return st.make2d(ar >= 1 ? s : Math.round(s * ar), ar >= 1 ? Math.round(s / ar) : s);
}
function center(im, ar) {
  const sa = im.width / im.height;
  const sw = sa > ar ? im.height * ar : im.width;
  const sh = sa > ar ? im.height : im.width / ar;
  return [(im.width - sw) / 2, (im.height - sh) / 2, sw, sh];
}
// 裁成 ar 那么宽，缩到最长边 side。一次缩太多会毛，分两步
function crop(st, im, ar, side) {
  const m = pad(st, ar, side);
  const [x, y, sw, sh] = center(im, ar);
  const { width: w, height: h } = m.canvas;
  m.ctx.imageSmoothingEnabled = true;
  m.ctx.imageSmoothingQuality = 'high';
  // 已经到屏幕像素时直接缩，避免再留一张同尺寸或更大的中间图。
  const scale = Math.min(2, screenScale(w, h));
  if (sw > w * 2.5 && scale > 1) {
    const W = Math.round(w * scale), H = Math.round(h * scale);
    const half = st.make2d(W, H);
    half.ctx.drawImage(im, x, y, sw, sh, 0, 0, W, H);
    m.ctx.drawImage(half.canvas, 0, 0, W, H, 0, 0, w, h);
    drop(half.canvas);
  } else m.ctx.drawImage(im, x, y, sw, sh, 0, 0, w, h);
  return m.canvas;
}
// 没取到的那张：一张写着字的卡
function card(st, text, ar, side, face) {
  const m = pad(st, ar, side);
  write(m.ctx, text, m.canvas.width, m.canvas.height, face);
  return m.canvas;
}
function write(ctx, text, w, h, face) {
  ctx.fillStyle = '#ece8df'; /* ds-ok 一张纸卡，四套主题都是这个颜色 */
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#23201c'; /* ds-ok 纸卡上的字 */
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cs = Array.from(text);
  let z = Math.round(Math.min(w, h) * 0.17);
  let per = 1;
  let rows = [];
  for (; z > 9; z -= 2) {
    per = Math.max(1, Math.floor((w * 0.84) / z));
    rows = [];
    for (let i = 0; i < cs.length; i += per) rows.push(cs.slice(i, i + per).join(''));
    if (rows.length * z * 1.4 <= h * 0.84) break;
  }
  const f = `500 ${z}px ${face}`;
  rows.forEach((t, i) => pen.fill(ctx, t, w / 2, h / 2 + (i - (rows.length - 1) / 2) * z * 1.4, f));
}
function drop(cv) { cv.width = 1; cv.height = 1; }

module.exports = { MAX, take, ratio, center, crop, card, write, drop };
