// 故事页后面那一层（星云、纸、天）：静的一张，画一次导成临时文件，路径写进 worldBg。只给开了掷骰的主题。
// 画法在 ground.js（照网页画，铺多大烘多大），由 look.js 递进来；没给就用故事页自己的 utils/proto-world.js。城市是一整块平的底色（look-tokens 的 --lk-bg），不画图，也不露封面、街景。
// 业主 12-24：故事页、题目页四套都是平底，不垫场景图（那 20 张 story-*.webp 看着像裂开的地）。
//   createBackdrop({ world, page, ground, then }) → { sync, free }
//     sync  外观或本章天气变了才重画；画过的直接用
//     top、mid、ink  头顶那一条、地平线那一片的平均色和这套外观的字色，还没画出来是 null
//     then  静的那张摆上去以后叫一声（会动的那一层接着烘，见 air.js）
//     bank  烘好的几张跨页共用（bank.js）：再进来不重烘，手机的图片缓存也不会多记一份
//     free  离开页面：没导完的不要了，画布缩到 0

function createBackdrop({ world, page, ground, then, bank, preview }) {
  const done = {}, name = (key) => { const w = wx.getWindowInfo(); return [key, w.windowWidth, w.windowHeight].join('|'); };
  let job = null, gone = false;

  const drop = (j) => {
    if (!j || !j.canvas) return;
    if (j.g) j.g.free(); else world.free(j.w);
    j.canvas.width = j.canvas.height = 0;
    j.canvas = null;
  };
  /** 屏高 a 到 b 那一条平均是什么颜色 */
  const mean = (c, W, H, a, b, x = 0, y = 0) => {
    const d = c.getImageData(x, y + Math.round(H * a), W, Math.round(H * (b - a))).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k += 1) s[k] += d[i + k];
    return s.map((v) => Math.round(v / (d.length / 4)));
  };
  const cancel = () => { if (job) { clearTimeout(job.timer); drop(job); job = null; } };
  const put = ({ url, top, mid, ink, key, look, weather }) => { if (preview) return preview.done(url); me.top = top; me.mid = mid; me.ink = ink; if (url !== page.data.worldBg) page.setData({ worldBg: url }, () => { if (!gone) page._skyBind(); }); if (then) then(key, look, weather, ink); };   // 节点这时才有，Skyline 重挂跟滚、跟倾斜

  function bake(j, look, weather) {
    const { windowWidth: W, windowHeight: H } = wx.getWindowInfo();
    const g = ground && (j.g = ground.open(world, look, W, H, { weather }));
    if (ground && !g) return;   // 圣诞不烘
    const canvas = j.canvas = wx.createOffscreenCanvas({ type: '2d', width: g ? g.w : W, height: g ? g.h : H });
    const c = canvas.getContext('2d');
    if (g) g.paint(c);
    else {
      j.w = world.create(look, W, H, { canvas, weather });
      if (world.backdrop(j.w, c) === false) { drop(j); return; }
      world.draw(j.w, c, Date.now(), true);   // 减弱动态那一帧：星点停着，不打闪
    }
    let top = null, mid = null;
    try { top = mean(c, W, H, 0.055, 0.125, g ? g.x : 0, g ? g.y : 0); mid = mean(c, W, H, 0.2, 0.5, g ? g.x : 0, g ? g.y : 0); } catch (e) { /* 旧基础库取不到像素：不压影子 */ }
    const ink = g ? g.ink : j.w.C && j.w.C.ink;
    const end = (path) => {
      drop(j);
      if (job !== j) return;
      job = null;
      if (path) { const v = done[j.key] = { url: path, top, mid, ink, key: j.key, look, weather: g && g.weather }; if (bank) bank.set(name(j.key), v); put(v); }   // 没导成：留外观底色，下次 sync 再来
    };
    wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: g ? 0.94 : 0.86, success: (r) => end(r.tempFilePath), fail: () => end('') });
  }

  const me = {
    top: null,
    mid: null,
    ink: null,
    sync() {
      if (gone) return;
      const look = preview ? preview.look : page._look;
      if (!look || !look.dice || !world.handles(look)) { cancel(); return; }
      const weather = preview ? preview.weather : page._chapterWeather(), key = (preview ? JSON.stringify(look) : page._lookKey) + '|' + weather;
      if (done[key]) { cancel(); put(done[key]); return; }
      if (job && job.key === key) return;
      cancel();
      const old = bank && bank.get(name(key));
      if (old && preview) return bank.here(old, () => { if (!gone) me.sync(); }, () => preview.done(old.url));
      if (old) { put(done[key] = old); bank.here(old, () => { if (!gone && done[key] === old) { delete done[key]; me.sync(); } }); return; }   // 文件被清了：重画
      const j = job = { key };
      j.timer = setTimeout(() => { try { bake(j, look, weather); } catch (e) { drop(j); if (job === j) job = null; } }, 0);
    },
    free() { gone = true; cancel(); page = then = null; },
  };
  return me;
}

module.exports = { createBackdrop };
