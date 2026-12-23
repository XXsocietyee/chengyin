// 取图和字体。失败给 null，不抛错，组件自己画静止的样子、用系统字体。
// createAssets({ canvas, base, limit, list, wait }) → { image(path), clip(pet, act), drop(path), free() }
//   同一张只下一次；同时最多留 limit 张大图，最久没用的先放掉
//   base  不给就用现有配置里的图片地址
//   list  素材清单 skins/assets-manifest.js（宠物 → 动作 → {files, cell, frames, fps, foot}），没给就是空表
//   wait  多久没下来算失败（毫秒）
const { baseImgUrl } = require('../../../utils/config.js');

function createAssets({ canvas, base = baseImgUrl, limit = 2, list = {}, wait = 15000 }) {
  const held = new Map(); // path → 取图的 Promise，越靠后越新
  let dead = false;

  const evict = () => {
    for (const path of [...held.keys()]) {
      if (held.size <= limit) return;
      held.delete(path);
    }
  };

  const load = (path) =>
    new Promise((resolve) => {
      let timer = null;
      const settle = (img) => {
        clearTimeout(timer);
        resolve(img);
      };
      try {
        const img = canvas.createImage();
        timer = setTimeout(() => settle(null), wait);
        img.onload = () => settle(img);
        img.onerror = () => settle(null);
        img.src = base + path;
      } catch (e) {
        settle(null);
      }
    });

  const assets = {
    image(path) {
      if (dead) return Promise.resolve(null);
      const old = held.get(path);
      if (old) {
        held.delete(path);
        held.set(path, old);
        return old;
      }
      const job = load(path).then((img) => {
        if (!img && held.get(path) === job) held.delete(path); // 失败不记住，下次还能再取
        return dead ? null : img;
      });
      held.set(path, job);
      evict();
      return job;
    },
    // 清单里这个宠物的这个动作；没有给 null
    clip(pet, act) {
      return (list[pet] && list[pet][act]) || null;
    },
    drop(path) {
      held.delete(path);
    },
    free() {
      dead = true;
      held.clear();
    },
  };
  return assets;
}

const fonts = new Map(); // 字体名 → 装字体的 Promise

// 装字体：整个小程序一个名字只装一次。成了给字体名，失败给 null，下次还能再装。
// native 是给画布用的
function loadFont({ family, path, base = baseImgUrl, api = typeof wx === 'undefined' ? null : wx }) {
  if (fonts.has(family)) return fonts.get(family);
  if (!path || !api || typeof api.loadFontFace !== 'function') return Promise.resolve(null);
  const job = new Promise((resolve) => {
    try {
      api.loadFontFace({
        global: true,
        family,
        source: `url("${base}${path}")`,
        scopes: ['webview', 'native'],
        success: () => resolve(family),
        fail: () => resolve(null),
      });
    } catch (e) {
      resolve(null);
    }
  }).then((name) => {
    if (!name) fonts.delete(family);
    return name;
  });
  fonts.set(family, job);
  return job;
}

module.exports = { createAssets, loadFont };
