// 故事页后面那一层（星云、纸、天）：静的一张，画一次导成临时文件，路径写进 worldBg。只给开了掷骰的主题。
// 画法是故事页自己的 utils/proto-world.js，由页面递进来。城市用自己的街景图，不走这里。
//   createBackdrop({ world, page }) → { sync, free }
//     sync  外观或本章天气变了才重画；画过的直接用
//     free  离开页面：没导完的不要了，画布缩到 0
function createBackdrop({ world, page }) {
  const done = {};
  let job = null;

  const drop = (j) => {
    if (!j || !j.canvas) return;
    world.free(j.w);
    j.canvas.width = j.canvas.height = 0;
    j.canvas = null;
  };
  const cancel = () => { if (job) { clearTimeout(job.timer); drop(job); job = null; } };
  const put = (url) => { if (url !== page.data.worldBg) page.setData({ worldBg: url }, () => page._skyBind()); };   // 节点这时才有，Skyline 重挂跟滚、跟倾斜

  function bake(j, look, weather) {
    const { windowWidth: W, windowHeight: H } = wx.getWindowInfo();
    const canvas = j.canvas = wx.createOffscreenCanvas({ type: '2d', width: W, height: H });
    const c = canvas.getContext('2d');
    j.w = world.create(look, W, H, { canvas, weather });
    if (world.backdrop(j.w, c) === false) { drop(j); return; }
    world.draw(j.w, c, Date.now(), true);   // 减弱动态那一帧：星点停着，不打闪
    const end = (path) => {
      drop(j);
      if (job !== j) return;
      job = null;
      if (path) { done[j.key] = path; put(path); }   // 没导成：留外观底色，下次 sync 再来
    };
    wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.86, success: (r) => end(r.tempFilePath), fail: () => end('') });
  }

  return {
    sync() {
      const look = page._look;
      if (!look || !look.dice || !world.handles(look)) { cancel(); return; }
      const weather = page._chapterWeather(), key = page._lookKey + '|' + weather;
      if (done[key]) { cancel(); put(done[key]); return; }
      if (job && job.key === key) return;
      cancel();
      const j = job = { key };
      j.timer = setTimeout(() => { try { bake(j, look, weather); } catch (e) { drop(j); if (job === j) job = null; } }, 0);
    },
    free: cancel,
  };
}

module.exports = { createBackdrop };
