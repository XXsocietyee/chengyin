'use strict';
// 后备页的背景从哪来：和故事页同一张（story/ground.js 的星空、纸、天，city-bg 的街景），这里只去叫它，不另画。
// 静的一层烘成一张图，同一套外观只烘一次。拿不到就给空，页面留着原来的底色。
const ground = require('../../../story/ground.js');
const sharp = require('../../../story/sharp.js');

const done = new Map();
const lookOf = (look, pal) => ({ style: look.toUpperCase(), palette: pal.toUpperCase() });

function save(canvas, quality = 0.94) {
  return new Promise((resolve) => {
    wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality, success: (r) => resolve(r.tempFilePath || ''), fail: () => resolve('') });
  });
}

async function paint(world, look) {
  const { windowWidth: W, windowHeight: H } = wx.getWindowInfo();
  const g = ground.open(world, look, W, H);
  if (!g) return '';
  const fine = sharp.is(look), s = fine ? sharp.scaleOf(look, g.w, g.h) : 1;   // 星尘默认照屏幕像素烘
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: Math.round(g.w * s), height: Math.round(g.h * s) });
  try {
    if (fine) { sharp.paint(canvas.getContext('2d'), s, g.w, g.h, g.paint); return await save(canvas, sharp.QUALITY); }
    g.paint(canvas.getContext('2d'));
    return await save(canvas);
  } finally {
    g.free();
    canvas.width = canvas.height = 0;
  }
}

// → { img 整屏一张, kind 字后面飘的是什么, dots 每一颗 }
async function load(look, pal) {
  const l = lookOf(look, pal);
  if (look === 'cyber') return { img: (await require.async('../../../../play/utils/city-bg.js')).cityBgFor(l, 0), kind: '', dots: [] };
  const world = await require.async('../../../../play/utils/proto-world.js');
  const kind = world.particlesFor(l, '');
  return { img: await paint(world, l).catch(() => ''), kind, dots: ground.dots(world, kind) };
}

function backdrop(look, pal) {
  const key = `${look}.${pal}`;
  if (!done.has(key)) {
    const job = load(look, pal).catch(() => null).then((r) => {
      if (!r || !r.img) done.delete(key); // 没成，下次再来
      return r;
    });
    done.set(key, job);
  }
  return done.get(key);
}

module.exports = { backdrop };
