'use strict';
// 选图的图：取来、裁好、取不到时写字。图来自别的域名，这里从头到尾不读像素。
const { clamp } = require('../../q-kit/u.js');
const pen = require('../../q-kit/pen.js');
const ahead = require('./ahead.js');
const { freeImage } = require('../../../core/canvas.js');

const MAX = 1024;   // 一张贴图最长边

// 取一张，故事里先取好的直接拿。没取到给 null
function take(st, url, job = {}) {
  if (!url) return Promise.resolve(null);
  const got = ahead.take(url);
  // 首次 Image.src 把下载、解码合在一起。重试远程图时分开记，日志不带地址。
  function attempt(retry) {
    return new Promise(resolve => {
      let done = false, cancel, phase = got && !retry ? 'ahead' : 'src';
      const finish = (im, why) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (why && !job.dead) {
          if (phase === 'download') console.warn('[q-image] download');
          else if (phase === 'decode') console.warn('[q-image] decode');
          else if (phase === 'ahead') console.warn('[q-image] ahead');
          else console.warn('[q-image] src');
          if (why === 'timeout') console.warn('[q-image] timeout');
          if (retry) console.warn('[q-image] failed');
          else console.warn('[q-image] retry');
        }
        if (!im) cancel?.();
        resolve(im);
      };
      const timer = setTimeout(() => finish(null, 'timeout'), retry ? 5500 : 1300);
      job.quit = () => finish(null);
      const accept = im => {
        if (im?.width && im.height && !done) finish(im);
        else { freeImage(im); fail(); }
      };
      const fail = () => finish(null, 'error');
      function load(src) {
        if (done) return;
        try {
          const pad = st.source || (st.source = st.make2d(1, 1));
          if (!pad?.canvas.createImage) { st.image(src).then(accept, fail); return; }
          const im = pad.canvas.createImage();
          cancel = () => freeImage(im);
          im.onload = () => accept(im);
          im.onerror = fail;
          im.src = src;
        } catch (_) { fail(); }
      }
      if (got && !retry) { cancel = got.quit; got.then(accept, fail); }
      else if (retry && /^https:\/\//.test(url) && typeof wx !== 'undefined' && wx.downloadFile) {
        phase = 'download';
        let task;
        try {
          task = wx.downloadFile({ url, fail, success(r) {
            if (r.statusCode !== 200 || !r.tempFilePath) return fail();
            phase = 'decode';
            load(r.tempFilePath);
          } });
        } catch (_) { fail(); }
        if (phase === 'download') cancel = () => task?.abort?.();
      } else load(url);
    });
  }
  return attempt(false).then(im => im || (job.dead ? null : attempt(true)));
}
// 摆的时候用的宽比高：太长太扁的收一收
const ratio = (im) => clamp((im.width / im.height - 0.45) / 1.75) * 1.75 + 0.45;

function screenScale(w, h) {
  const info = typeof wx !== 'undefined' && wx.getWindowInfo && wx.getWindowInfo();
  if (!info || !info.pixelRatio || !info.windowWidth || !info.windowHeight) return Infinity;
  return Math.min(info.windowWidth * info.pixelRatio / w, info.windowHeight * info.pixelRatio / h);
}
// GL 在下一张裁图前已同步上传。二维还要反复画原图，不能共用。
function scratch(st, key, w, h) {
  if (!st.gl) return st.make2d(w, h);
  const m = st[key] || (st[key] = st.make2d(w, h));
  if (m.canvas.width !== w) m.canvas.width = w;
  if (m.canvas.height !== h) m.canvas.height = h;
  return m;
}
function pad(st, ar, side) {
  const limit = screenScale(Math.min(1, ar), Math.min(1, 1 / ar));
  const s = Math.max(16, Math.min(MAX, Math.floor(limit), Math.round(side)));
  return scratch(st, 'cropPad', ar >= 1 ? s : Math.round(s * ar), ar >= 1 ? Math.round(s / ar) : s);
}
// 裁成 ar 那么宽，缩到最长边 side。一次缩太多会毛，分两步
function crop(st, im, ar, side) {
  const m = pad(st, ar, side);
  const sa = im.width / im.height;
  const sw = sa > ar ? im.height * ar : im.width;
  const sh = sa > ar ? im.height : im.width / ar;
  const x = (im.width - sw) / 2;
  const y = (im.height - sh) / 2;
  const { width: w, height: h } = m.canvas;
  m.ctx.imageSmoothingEnabled = true;
  m.ctx.imageSmoothingQuality = 'high';
  // 已经到屏幕像素时直接缩，避免再留一张同尺寸或更大的中间图。
  const scale = Math.min(2, screenScale(w, h));
  if (sw > w * 2.5 && scale > 1) {
    const W = Math.round(w * scale), H = Math.round(h * scale);
    const half = scratch(st, 'halfPad', W, H);
    half.ctx.drawImage(im, x, y, sw, sh, 0, 0, W, H);
    m.ctx.drawImage(half.canvas, 0, 0, W, H, 0, 0, w, h);
    drop(half.canvas);
  } else m.ctx.drawImage(im, x, y, sw, sh, 0, 0, w, h);
  return m.canvas;
}
// 没取到的那张：一张写着字的卡
function card(st, text, ar, side, face) {
  const m = pad(st, ar, side);
  const { ctx } = m;
  const { width: w, height: h } = m.canvas;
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
  return m.canvas;
}
// 还没到的图：一张空白的
function blank(st) {
  const m = st.make2d(8, 8);
  m.ctx.fillStyle = '#8a8a8a'; /* ds-ok 还没到的图，材质会再处理 */
  m.ctx.fillRect(0, 0, 8, 8);
  return m.canvas;
}
function drop(cv) { cv.width = 1; cv.height = 1; }

module.exports = { MAX, take, ratio, crop, card, blank, drop };
