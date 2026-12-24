// 故事页后面那一层（星云、纸、天）：静的一张，画一次导成临时文件，路径写进 worldBg。只给开了掷骰的主题。
// 画法在 ground.js（照网页画，铺多大烘多大），由 look.js 递进来；没给就用故事页自己的 utils/proto-world.js。城市用自己的街景图，不走这里。
//   createBackdrop({ world, page, ground, then, bare }) → { sync, free }
//     sync  外观或本章天气变了才重画；画过的直接用
//     top、mid、ink  头顶那一条、地平线那一片的平均色和这套外观的字色，还没画出来是 null
//     then  静的那张摆上去以后叫一声（会动的那一层接着烘，见 air.js）
//     bare  换成场景图了叫一声（会动的那一层是配着自己画的那张的，收掉）
//     free  离开页面：没导完的不要了，画布缩到 0
const S = require('../components/scene-pic/scene.js');
const low = (v, d) => String(v || d).toLowerCase();

function createBackdrop({ world, page, ground, then, bare }) {
  const done = {};
  let job = null;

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
  /* 有场景图的：和掷骰那一屏同一个地方，压暗的那一张。没到先垫包里的小图，封面、街景一刻都不露 */
  let asked = '';
  function pic(look, key, else_) {
    const l = low(look.style, 'stardust'), p = low(look.palette, 'default'), id = l + '.' + p;
    if (!S.hasStory(l, p)) return false;
    if (done[key] && done[key].pic) { show(done[key]); return true; }
    if (asked === key) return true;
    asked = key;
    let small = false;
    const base = S.dusk(l, p).then((url) => { if (url && asked === key) { small = true; show({ url, ...S.tones(l, p) }); } });
    S.story(l, p).then((url) => base.then(() => url)).then((url) => {
      if (asked !== key) return;
      asked = '';
      if (!url) { if (!small) else_(); return; }   // 断网：留着包里那张小的；连小的都读不了才自己画
      show(done[key] = { url, pic: id, ...S.tones(l, p) });
    });
    return true;
  }
  function show(q) {
    const w = wx.getWindowInfo(), d = page.data, fit = S.cover(w.windowWidth, w.windowHeight, 32) + ';transition:background-image .4s';
    me.top = q.top; me.mid = q.mid; me.ink = null;
    if (d.worldBg === q.url && d.worldFit === fit && (d.worldShade || '') === q.shade && !d.lookCity) return;
    page.setData({ worldBg: q.url, worldFit: fit, worldShade: q.shade, lookWorld: true, lookDepth: [-10, -8], lookGlass: false, lookCity: '', lookCityVideo: '', lookCityCredit: '' }, () => page._skyBind());
  }
  const put = ({ url, top, mid, ink, key, look, weather }) => { me.top = top; me.mid = mid; me.ink = ink; if (url !== page.data.worldBg) page.setData(Object.assign({ worldBg: url }, page.data.worldShade ? { worldShade: '' } : null), () => page._skyBind()); if (then) then(key, look, weather, ink); };   // 节点这时才有，Skyline 重挂跟滚、跟倾斜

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
      if (path) { put(done[j.key] = { url: path, top, mid, ink, key: j.key, look, weather: g && g.weather }); }   // 没导成：留外观底色，下次 sync 再来
    };
    wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: g ? 0.94 : 0.86, success: (r) => end(r.tempFilePath), fail: () => end('') });
  }

  const me = {
    top: null,
    mid: null,
    ink: null,
    sync() {
      const look = page._look;
      if (!look || !look.dice) { cancel(); asked = ''; return; }
      if (pic(look, page._lookKey + '|pic', draw)) { cancel(); if (bare) bare(); return; }
      asked = '';
      draw();
    },
    free() { asked = ''; cancel(); },
  };
  function draw() {
      const look = page._look;
      if (!world.handles(look)) { cancel(); return; }
      const weather = page._chapterWeather(), key = page._lookKey + '|' + weather;
      if (done[key]) { cancel(); put(done[key]); return; }
      if (job && job.key === key) return;
      cancel();
      const j = job = { key };
      j.timer = setTimeout(() => { try { bake(j, look, weather); } catch (e) { drop(j); if (job === j) job = null; } }, 0);
  }
  return me;
}

module.exports = { createBackdrop };
