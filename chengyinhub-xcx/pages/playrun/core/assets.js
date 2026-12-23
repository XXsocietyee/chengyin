// 取图。同一张只下一次；失败给 null，不抛错，组件自己画静止的样子；同时最多留 limit 张大图。
// createAssets({ canvas, base, limit }) → { image(path), drop(path), free() }
function createAssets({ canvas, base, limit = 2 }) {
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
      const img = canvas.createImage();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = base + path;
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

module.exports = { createAssets };
