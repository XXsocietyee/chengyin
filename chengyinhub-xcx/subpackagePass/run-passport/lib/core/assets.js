// 按 pages/playrun 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 取图和字体。失败给 null，不抛错，组件自己画静止的样子、用系统字体。
// createAssets({ canvas, base, limit, list, wait }) → { image(path), clip(pet, act), drop(path), has(path), give(path), free() }
//   同一张只下一次；同时最多留 limit 张大图，最久没用的先放掉。放掉就把 src 清空：图解开以后在手机的原生内存里，等回收要等很久
//   base  不给就用现有配置里的图片地址
//   list  素材清单 skins/assets-manifest.js（宠物 → 动作 → {files, cell, frames, fps, foot}），没给就是空表
//   wait  多久没下来算失败（毫秒）
const { baseImgUrl } = require('../../../../utils/config.js');
const { freeImage } = require('./canvas.js');
function createAssets({ canvas, base = baseImgUrl, limit = 2, list = {}, wait = 15000 }) {
  const held = new Map(); // path → 取图的 Promise，越靠后越新。job.img 是那张图
  let dead = false;

  const quit = (path) => {
    const job = held.get(path);
    held.delete(path);
    if (job && job.quit) job.quit();
  };

  const evict = () => {
    for (const path of [...held.keys()]) {
      if (held.size <= limit) return;
      quit(path);
    }
  };

  const load = (path) => {
    let quitNow = null;
    const job = new Promise((resolve) => {
      let timer = null;
      let img = null;
      const settle = (got) => {
        clearTimeout(timer);
        if (!got) quitNow();
        resolve(got);
      };
      quitNow = () => {
        if (!img) return;
        freeImage(img);
        img = null;
        clearTimeout(timer);
        resolve(null); // 还在等的也别等了
      };
      try {
        img = canvas.createImage();
        timer = setTimeout(() => settle(null), wait);
        img.onload = () => settle(img);
        img.onerror = () => settle(null);
        img.src = base + path;
      } catch (e) {
        settle(null);
      }
    });
    job.quit = quitNow;
    return job;
  };

  const assets = {
    image(path) {
      if (dead) return Promise.resolve(null);
      const old = held.get(path);
      if (old) {
        held.delete(path);
        held.set(path, old);
        return old;
      }
      const got = load(path);
      const job = got.then((img) => {
        if (!img && held.get(path) === job) held.delete(path); // 失败不记住，下次还能再取
        return dead && !job.given ? null : img;
      });
      job.quit = got.quit;
      held.set(path, job);
      evict();
      return job;
    },
    // 清单里这个宠物的这个动作；没有给 null
    clip(pet, act) {
      return (list[pet] && list[pet][act]) || null;
    },
    drop: quit,
    has: (path) => held.has(path),
    // 交出去：图归拿的人放，这里不再管
    give(path) {
      const job = held.get(path) || null;
      held.delete(path);
      if (job) job.given = true;
      return job;
    },
    free() {
      dead = true;
      [...held.keys()].forEach(quit);
    },
  };
  return assets;
}
module.exports = { createAssets };
