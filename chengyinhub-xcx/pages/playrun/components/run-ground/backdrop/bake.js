'use strict';
// 后备页的背景从哪来：画法全在故事页（proto-world 的星空、纸、天，city-bg 的街景），这里只去叫它，不另画。
// 静的一层烘成一张图，同一套外观只烘一次。拿不到就给空，页面留着原来的底色。
const done = new Map();
const lookOf = (look, pal) => ({ style: look.toUpperCase(), palette: pal.toUpperCase() });

function save(canvas) {
  return new Promise((resolve) => {
    wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.86, success: (r) => resolve(r.tempFilePath || ''), fail: () => resolve('') });
  });
}

async function paint(world, look) {
  const { windowWidth: W, windowHeight: H } = wx.getWindowInfo();
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: W, height: H });
  const c = canvas.getContext('2d');
  const w = world.create(look, W, H, { canvas });
  try {
    if (world.backdrop(w, c) === false) return '';
    world.draw(w, c, Date.now(), true); // 减弱动态那一帧：星星和流云都停着
    return await save(canvas);
  } finally {
    world.free(w);
    canvas.width = 1;
    canvas.height = 1;
  }
}

// → { img 整屏一张, kind 字后面飘的是什么, dots 每一颗 }
async function load(look, pal) {
  const l = lookOf(look, pal);
  if (look === 'cyber') return { img: (await require.async('../../../../play/utils/city-bg.js')).cityBgFor(l, 0), kind: '', dots: [] };
  const world = await require.async('../../../../play/utils/proto-world.js');
  const kind = world.particlesFor(l, '');
  return { img: await paint(world, l).catch(() => ''), kind, dots: world.dotsFor(kind) };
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
