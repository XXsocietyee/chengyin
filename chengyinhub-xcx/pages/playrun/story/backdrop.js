// 故事页后面那一层（星云、纸、天）：静的一张，画一次导成临时文件，路径写进 worldBg。只给开了掷骰的主题。
// 画法在 ground.js（照网页画，铺多大烘多大），由 look.js 递进来；没给就用故事页自己的 utils/proto-world.js。城市用自己的街景图，不走这里。
//   createBackdrop({ world, page, ground }) → { sync, free }
//     sync  外观或本章天气变了才重画；画过的直接用
//     top、mid、ink  头顶那一条、地平线那一片的平均色和这套外观的字色，还没画出来是 null
//     then  静的那张摆上去以后叫一声（会动的那一层接着烘，见 air.js）
//     free  离开页面：没导完的不要了，画布缩到 0
const sharp = require('./sharp.js');

function createBackdrop({ world, page, ground, then }) {
  const done = {};
  let job = null;

  const drop = (j) => {
    if (!j || !j.canvas) return;
    if (j.g) j.g.free(); else world.free(j.w);
    j.canvas.width = j.canvas.height = 0;
    j.canvas = null;
  };
  /** 屏高 a 到 b 那一条平均是什么颜色 */
  const mean = (c, W, H, a, b, x = 0, y = 0, skip = 1) => {
    const d = c.getImageData(x, y + Math.round(H * a), W, Math.round(H * (b - a))).data, s = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 4 * skip) { n += 1; for (let k = 0; k < 3; k += 1) s[k] += d[i + k]; }
    return s.map((v) => Math.round(v / n));
  };
  const cancel = () => { if (job) { clearTimeout(job.timer); drop(job); job = null; } };
  const put = ({ url, top, mid, ink, key, look, weather }) => { me.top = top; me.mid = mid; me.ink = ink; if (url !== page.data.worldBg) page.setData({ worldBg: url }, () => page._skyBind()); if (then) then(key, look, weather, ink); };   // 节点这时才有，Skyline 重挂跟滚、跟倾斜

  function bake(j, look, weather) {
    const { windowWidth: W, windowHeight: H } = wx.getWindowInfo();
    const g = ground && (j.g = j.g || ground.open(world, look, W, H, { weather }));
    if (ground && !g) return;   // 圣诞不烘
    const fine = !!g && sharp.is(look), s = fine ? sharp.stillScale(g.w, g.h) / (j.less || 1) : 1, px = (v) => Math.round(v * s);   // 星尘默认照屏幕像素烘
    if (fine && !j.half) { j.half = true; j.canvas = { width: 0, height: 0 }; j.timer = setTimeout(() => { try { bake(j, look, weather); } catch (e) { drop(j); if (job === j) job = null; } }, 0); return; }   // 星云算完让一让，再画大的
    const canvas = j.canvas = wx.createOffscreenCanvas({ type: '2d', width: px(g ? g.w : W), height: px(g ? g.h : H) });
    const c = canvas.getContext('2d');
    if (fine) sharp.paint(c, s, g.w, g.h, g.paint);
    else if (g) g.paint(c);
    else {
      j.w = world.create(look, W, H, { canvas, weather });
      if (world.backdrop(j.w, c) === false) { drop(j); return; }
      world.draw(j.w, c, Date.now(), true);   // 减弱动态那一帧：星点停着，不打闪
    }
    let top = null, mid = null;
    try { top = mean(c, px(W), px(H), 0.055, 0.125, g ? px(g.x) : 0, g ? px(g.y) : 0, fine ? 7 : 1); mid = mean(c, px(W), px(H), 0.2, 0.5, g ? px(g.x) : 0, g ? px(g.y) : 0, fine ? 7 : 1); } catch (e) { /* 旧基础库取不到像素：不压影子 */ }
    const ink = g ? g.ink : j.w.C && j.w.C.ink;
    const end = (path) => {
      drop(j);
      if (job !== j) return;
      job = null;
      if (path) { put(done[j.key] = { url: path, top, mid, ink, key: j.key, look, weather: g && g.weather }); }   // 没导成：留外观底色，下次 sync 再来
    };
    wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: fine ? sharp.QUALITY : g ? 0.94 : 0.86, success: (r) => end(r.tempFilePath), fail: () => { if (!fine || j.less || job !== j) { end(''); return; } drop(j); j.g = null; j.less = 2; j.half = false; j.timer = setTimeout(() => { try { bake(j, look, weather); } catch (e) { drop(j); if (job === j) job = null; } }, 0); } });   // 大图导不出来：退一半再试一次
  }

  const me = {
    top: null,
    mid: null,
    ink: null,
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
  return me;
}

module.exports = { createBackdrop };
