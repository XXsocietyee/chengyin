// parity2 2026-12-07:出发前(原型 core.js showBrief)→ 看路线,出发 → 开场路线飞越(vmap.js vmOpening)→ 路线卡 → 第一道章节门。
// index.js 只留单行挂钩(那个文件的 UI 门禁基线按行号登记)。
//   · 布局:OSS maps/<topicId>.json(原型自己的矢量地图按路线烘成的图 + 路线 + 站点);拿不到就用站点经纬度现算(任何主题都能飞)。
//   · 出发前读数:分钟 / 公里(与原型同源:路线布局的 km)/ 站 / 年(look.story.year);视角行(look.story.povs);
//     「先听 X 说两句」(look.story.guide + open)。
//   · 背景:原型 World 的静层(星尘星云 + 星点 / 纸本纸张 / 末世玻璃)画一次导成图(utils/proto-world.js)。
'use strict';
const RF = require('./route-fly.js');
const FV = require('./fly-video.js');   // 开场飞越视频(原型预渲染,owner 2026-12-10 方案 1)
const protoWorld = require('./proto-world.js');
const LC = require('./look-colors.js');
const flowWalk = require('./flow-walk.js');
const chapterFlip = require('./chapter-flip-data.js');
const storyPrint = require('./story-print.js');
const storyResume = require('./story-resume.js');

const OSS_MAPS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/maps/';
const OSS_FILM = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/finale-film/list-1/';   // 片子的清单另一份,只有掷骰的线取;换片子传 list-2,不覆盖
const CN = '一二三四五六七八九十';
const HOLD_WAIT = 3000;   // 分点那一屏最多为地图扣这么久
let drew = null;   // 代码画好的那张底 { id, local, bleed }：同一条线、同一外观，再进页直接用，一块画布都不建
/** 图文件都还在不在 */
const there = (paths) => { const fs = wx.getFileSystemManager && wx.getFileSystemManager(); return !fs || !fs.access ? Promise.resolve(true) : Promise.all(paths.map((path) => new Promise((ok, no) => fs.access({ path, success: ok, fail: no })))).then(() => true, () => false); };
const DICE_WAIT = 2000;   // 开了掷骰:清单最多等这么久,到点就用代码画的底
// 不是玩法的配置段(服务端投影先写 hintChallenge,再 timer / leaderboard / multiplayer…;每站都开着):不能算成玩法(真机 12-19 第二轮「3 个玩法」)
const NOT_KIT = ['schemaVersion', 'mistakeCooldownSec', 'hintLadder', 'outcomeRules', 'hintChallenge', 'backgroundMusic', 'present', 'timer', 'leaderboard', 'multiplayer'];
/** 一站的玩法种类:advancedConfig 里开着的玩法键;到点即完成的站 ''; 是玩法站但读不出种类 → null(总数不写,不写错的) */
function kitOf(n) {
  if (!n) return '';
  let adv = n.adv || n.advancedConfig;
  if (!adv && n.advancedConfigJson) { try { adv = JSON.parse(n.advancedConfigJson); } catch (e) { adv = null; } }
  const k = adv && typeof adv === 'object' ? Object.keys(adv).find((x) => NOT_KIT.indexOf(x) < 0 && adv[x] && typeof adv[x] === 'object' && adv[x].enabled) : '';
  if (k) return String(k).toLowerCase();
  if (n.previewKit && n.previewKit.type) return String(n.previewKit.type).toLowerCase();
  const vm = Number(n.vm) || 0;
  if (!adv && vm >= 1 && vm <= 6 && vm !== 5) return 'vm' + vm;   // 老式答题 / 拍照 / 扫码等
  return n.hasTemplate || n.hasAdvanced || n.gameTitle ? null : '';   // gameTitle:服务端有模板就下发(配置没带下来时也在)
}
/** 清单坐标核对(GCJ → WGS、过期判断)在 playkit 分包里,按需取一次 */
let geoP = null;
function flyGeo() {
  try { return geoP || (geoP = require.async('../../playkit/utils/fly-geo.js').catch((e) => { geoP = null; throw e; })); } catch (e) { return Promise.reject(e); }
}
/** 平面路线图(雷达 / 导航弹层)在 playkit 分包:按需取一次,取到前雷达不画、进度按 0 */
let fmP = null; let FMc = null;
function flatMap() {
  try { return fmP || (fmP = require.async('../../playkit/utils/flat-map.js').then((f) => (FMc = f(RF))).catch((e) => { fmP = null; throw e; })); } catch (e) { return Promise.reject(e); }
}
const { stripNo } = flowWalk;   // 站名去序号,与 flow-walk 同一份
function nodeLL(n) {
  if (!n) return null;
  const lng = Number(n.lng != null ? n.lng : n.longitude);
  const lat = Number(n.lat != null ? n.lat : n.latitude);
  if (!isFinite(lng) || !isFinite(lat) || (lat === 0 && lng === 0)) return null;
  return { lng, lat };
}

const data = {
  routeFly: { show: false },
  briefGreet: { show: false },
  radarImg: '', radarNorth: 0,
  mapPopup: { show: false },
};

function methods() {
  const api = {
    /** 出发前页的原型读数(play-look.js _introBrief 调) */
    _briefExtra(look, base) {
      const story = (look && look.story) || {};
      const nodes = this.data.nodes || [];
      const stats = (base.stats || []).filter((s) => s.k !== '章');
      if (story.year) stats.push({ v: String(story.year), k: '年' });
      const km = this._routeKm();
      if (km) stats.forEach((s) => { if (s.k === '公里') s.v = String(km); });
      const povs = story.povs || [];
      return {
        stats,
        firstName: stripNo(base.firstName),
        pov: povs.length ? { n: povs.length + ' 个视角', names: povs.join(' · ') } : null,
        guide: story.guide || '',
        go: '看路线，出发',
        topTitle: this.data.topicName || '',
        nodesN: nodes.length,
      };
    },
    /** 路线公里数,出发前 / 飞越路线卡 / 章首分钟同一个数(r9 lead:沿路走的长度,不是站间直线)。
     *  r17-L31:服务端 totalMileage(详情页、iOS 同一列,docs/contracts/route-pacing.v1.json 按坐标复算)→ 烘好的清单 km → 站点现算(直线,最后才用) */
    _routeKm() {
      const L = this._flyLayout; const meta = this._topicMeta || {};
      const m = parseFloat(meta.totalMileage);
      if (m > 0) return m;
      if (L && L.baked && L.km) return L.km;
      return (L && L.km) || 0;
    },
    /** 进页拿到主题后调一次:取烘好的路线清单(失败 → 站点现算),顺手把出发前背景画出来 */
    _flyPrep() {
      flowWalk.attachRide(this);
      const id = String(this.data.topicId || '');
      if (!id || this._flyFor === id) return;
      this._flyFor = id; this._flyTold = this._flyDrawn = false; this._flyLayout = null; this._flyImg = ''; this._flyLocal = '';
      const base = this._flyBase || OSS_MAPS;
      const ready = () => { this._flyTold = true; if (typeof this._maybeLeg === 'function') this._maybeLeg(); };
      // 预览(截图脚本)直接递来本地的同一份清单:开发者工具校验域名时 wx.request 到不了 127.0.0.1,不再退到现算布局
      const pm = this.data.isPreview && this._flyManifest ? RF.layoutFromManifest(JSON.parse(JSON.stringify(this._flyManifest))) : null;
      if (pm) { this._flyLayout = pm; this._flyImg = pm.img ? base + pm.img[this._flyKind()] : ''; this._flyFlat = pm.img && pm.img.flat ? base + pm.img.flat[this._flyKind()] : this._flyImg; this._flyWhy = 'preview manifest'; this._flyPatchKm(); ready(); this._briefBg(); return; }
      if ((this.data.dice || {}).on) this._flyLate = setTimeout(() => { if (this._flyFor === id && !this._flyTold) { this._flyWhy = 'manifest slow'; this._flyDraw(); } }, DICE_WAIT);
      const fallback = () => { if (this._flyFor !== id || this._flyDrawn) return; if ((this.data.dice || {}).on) { this._flyDraw(); return; } this._flyLayout = RF.layoutFromCoords((this.data.nodes || []).map((n) => [Number(n.lng || n.longitude), Number(n.lat || n.latitude)]).filter((c) => c[0] && c[1])); this._flyPatchKm(); ready(); };
      // 片子的清单:和线路清单同时发,谁也不等谁;取不到、不像清单,都当这条线没有片子
      const filmBase = this._filmBase || OSS_FILM;
      const filmList = (this.data.dice || {}).on ? new Promise((ok) => { try { wx.request({ url: filmBase + id + '.json', dataType: 'json', success: (r) => ok(r && r.statusCode === 200 && r.data && r.data.film), fail: () => ok(null) }); } catch (e) { ok(null); } }) : null;
      try {
        wx.request({
          url: base + id + '.json', dataType: 'json',   // OSS 上的公开静态清单(不是后端接口、不带会话)
          success: (res) => {
            if (this._flyFor !== id || this._flyDrawn) return;   // 已经用上代码画的底了:清单后到,这一次不换
            // 退到现算时把原因记在 _flyWhy,探针能直接读
            const L = RF.layoutFromManifest(res && res.statusCode === 200 ? res.data : null);
            if (!L) { this._flyWhy = 'manifest ' + (res && res.statusCode); fallback(); return; }
            const nodes = this.data.nodes || [];
            const co = nodes.map((n) => { const q = nodeLL(n); return q ? [q.lng, q.lat] : null; }).filter(Boolean);
            const take = (G) => {
              if (this._flyFor !== id || this._flyDrawn) return;
              // code-perf P0-2:GCJ 站点 → WGS 清单(L.dll);清单过期 → 站点现算
              L.film = null;   // 线路清单里的 film 不再读
              if (G) {
                L.dll = G.offset(co.length ? co : L.bounds ? [[(L.bounds[0] + L.bounds[2]) / 2, (L.bounds[1] + L.bounds[3]) / 2]] : []);
                if (nodes.length && !G.fits(L, nodes.length, co)) { this._flyWhy = 'manifest stale'; fallback(); return; }
              }
              this._flyLayout = L; const raw = L.img ? base + L.img[this._flyKind()] : ''; const cap = (u, f) => (G && G.capped ? G.capped(u, L, OSS_MAPS, f) : u); this._flyImg = cap(raw);
              // code-perf P0-3:预取底图(与 <image> 同一地址);第三轮:贴图封顶(fly-geo.js capped)
              const want = this._flyImg;   // 第六轮:开飞直接用预取下来的本地文件(<image> 不再重下一遍,黑屏 1.5–2s 的主因)
              if (want && wx.getImageInfo) wx.getImageInfo({ src: want, success: (r) => { if (this._flyImg === want && r && r.path) this._flyLocal = r.path; }, fail() {} });
              this._flyFlat = cap(L.img && L.img.flat ? base + L.img.flat[this._flyKind()] : raw, true);   // 平面图;没有就用 3D 底图缩到 1024
              this._flyPatchKm(); clearTimeout(this._flyLate); ready();
              // 片子晚到晚下:这时还是这条线、这份布局才认
              if (G && filmList) filmList.then((film) => { if (film && this._flyFor === id && this._flyLayout === L) { L.film = film; G.fetchFilm(this._look, L, filmBase); } });
            };
            flyGeo().then(take, () => take(null));
          },
          fail: (e) => { this._flyWhy = e && e.errMsg; fallback(); },
        });
      } catch (e) { fallback(); }
      if (!(this.data.dice || {}).on) this._briefBg();
    },
    /** 开了掷骰、清单取不到:照样有路线图。站点都带经纬度就照真的排,不然照先后排一条弯路;底用代码画,掷骰的时候就备着 */
    _flyDraw() {
      if (this._flyDrawn || this._playDisposed) return;
      this._flyDrawn = this._flyTold = true; clearTimeout(this._flyLate);
      const nodes = this.data.nodes || [], at = nodes.map(nodeLL), all = nodes.length > 1 && at.every(Boolean) && RF.layoutFromCoords(at.map((q) => [q.lng, q.lat]));
      const L = this._flyLayout = all && all.total > 60 ? Object.assign(all, { drawn: true }) : RF.layoutFromOrder(nodes.length);
      this._flyImg = this._flyLocal = this._flyFlat = ''; this._flyBleed = null;
      this._flyPatchKm();
      const look = String((this._look || {}).style || 'STARDUST').toLowerCase(), gone = () => this._playDisposed || this._flyLayout !== L, rest = () => new Promise((ok, no) => setTimeout(() => (gone() ? no(new Error('走了')) : ok()), 16));
      const bad = (e) => { this._flyWhy = 'land ' + (e && (e.message || e.errMsg)); };   // 底画不出来:路线、站点照样走,只有底色
      const id = [this.data.topicId, look, L.W, L.H].concat(this._flyView()).join() + JSON.stringify(L.stopPts), put = (v) => { if (gone()) return; this._flyLocal = v.local; this._flyBleed = v.bleed; if ((this.data.routeFly.show || this.data.routeFly.hold) && !this.data.routeFly.img) this.setData({ 'routeFly.img': v.local, 'routeFly.bleed': this._flyUnder() }); };
      const paint = () => require.async('../../playkit/utils/fly-land.js').then((m) => m.bake({ L, look, seed: String(this.data.topicId || ''), view: this._flyView(), rest, make: (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }) })).then(({ canvas, bleed, near, at, clear }) => {
          const free = () => { canvas.width = canvas.height = near.width = near.height = 1; }, save = (c) => new Promise((success, fail) => wx.canvasToTempFilePath({ canvas: c, fileType: clear ? 'png' : 'jpg', quality: 0.9, success: (r) => success(r.tempFilePath), fail }));
          if (gone()) { free(); return; }
          return save(canvas).then((a) => save(near).then((b) => [a, b])).then(([a, b]) => { free(); drew = { id, local: a, bleed: { bleed, near: b, at } }; put(drew); }, (e) => { free(); bad(e); });
        });
      try {
        const was = drew && drew.id === id ? drew : null;
        this._flyDrew = (was ? there([was.local, was.bleed.near]) : Promise.resolve(false)).then((ok) => (ok ? put(was) : paint())).catch(bad);
      } catch (e) { bad(e); }
    },
    /** 代码画的底摆在哪;星尘、城市再垫一张掷骰场景的远景:只用已经下好的,没有就是包里那张 */
    _flyUnder() { const l = this._look || {}, k = this._diceKit, far = k && k.behind && k.behind(String(l.style || 'STARDUST').toLowerCase(), String(l.palette || 'DEFAULT').toLowerCase()); return Object.assign({}, this._flyBleed, far ? { far } : {}); },
    _flyView() { const w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {}; return [w.windowWidth || 390, w.windowHeight || 844]; },
    _flyPatchKm() {
      const km = this._routeKm(); const si = this.data.storyIntro;
      if (!km || !si || !si.brief || !Array.isArray(si.stats)) return;
      const i = si.stats.findIndex((s) => s.k === '公里');
      if (i >= 0 && si.stats[i].v !== String(km)) this.setData({ ['storyIntro.stats[' + i + '].v']: String(km) });
    },
    /** 卸载:画布缩 0、图解掉、放掉模块里挂的本页(原生内存不等 GC) */
    _flyFree() {
      if (this._flyT) { clearTimeout(this._flyT); this._flyT = null; }
      [this._flyLate, this._flyHoldT].forEach((t) => { if (t) clearTimeout(t); });
      flowWalk.detachRide(this);
      const z = (c) => { try { if (c) { c.width = 0; c.height = 0; } } catch (e) { /* 已释放 */ } };
      const r = this._flatImgObj; if (r) { try { r.img.src = ''; } catch (e) { /* 已释放 */ } z(r.cv); }
      z(this._routeCv); this._flatImgObj = null; this._routeCv = null;
    },
    /** 原型 kindForLook:浅色外观用浅底图 */
    _flyKind() { const c = LC.colorsFor(this._look); return LC.luminance(c.bg) > LC.luminance(c.ink) ? 'light' : 'dark'; },
    /** 出发前背景(原型 showBrief 里的 World):静层导成图片 */
    _briefBg() {
      const look = this._look;
      if (!protoWorld.handles(look) || !wx.createOffscreenCanvas) return;
      try {
        const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const W = sys.windowWidth || 390; const H = sys.windowHeight || 844;
        const cv = wx.createOffscreenCanvas({ type: '2d', width: W, height: H }); const ctx = cv.getContext('2d');
        // proto/home-1208:原型 weather.js 的天不画主题照片(wxBase 只有天色渐变 + 云),这里不再传 img —— 之前半透明封面把雪天的蓝灰压成了深灰(r2 yeye-intro 84%)
        const pw = protoWorld.create(look, W, H, { canvas: cv });
        const bake = () => {
          ctx.clearRect(0, 0, W, H);
          if (protoWorld.backdrop(pw, ctx) === false) return false;
          protoWorld.draw(pw, ctx, Date.now(), true);
          // 雪天:原型 230 片雪(weather.js:40 / 84-87 的大小与透明度),烘成一帧静的,在字的下面
          if (pw.weather === 'snow') for (let i = 0; i < 230; i++) {
            const x = pw.r() * W, y = pw.r() * H, z = Math.pow(pw.r(), 1.8);
            const rad = z < 0.55 ? 1 + z * 2.4 : z < 0.9 ? 2.6 + (z - 0.55) * 9 : 6 + (z - 0.9) * 70;
            if (z > 0.55) { const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(255,255,255,' + (z > 0.9 ? 0.55 : 0.8) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; } else ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + z * 0.4).toFixed(2) + ')';
            ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.29); ctx.fill();
          }
          return true;
        };
        const finish = () => { cv.width = cv.height = 0; protoWorld.free(pw); };   // 烘完即缩 0
        const put = (url) => { if (url && !this._playDisposed && this.data.storyIntro && this.data.storyIntro.show) this.setData({ 'storyIntro.bg': url }); };
        // r17-L07(c5 P1-2):导成临时文件,data 里只放几十字节的路径;原来 toDataURL 把 100–300KB 的 base64 JPEG 过桥、逻辑层与渲染层各存一份。
        // 官方 wx.canvasToTempFilePath(developers.weixin.qq.com/miniprogram/dev/api/canvas/wx.canvasToTempFilePath.html)。
        // 不支持 / 失败(离屏画布导出在个别基础库上不可用)时退回原来的 dataURL。临时文件由微信在小程序退出后清理,不另删。
        const viaDataUrl = () => { let url = ''; try { url = cv.toDataURL('image/jpeg', 0.86); } catch (e) { url = ''; } put(url); finish(); };
        setTimeout(() => {   // storyIntro 还没落
          if (!bake()) { finish(); return; }
          if (typeof wx.canvasToTempFilePath !== 'function') { viaDataUrl(); return; }
          wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.86,
            success: (res) => { if (res && res.tempFilePath) { put(res.tempFilePath); finish(); } else viaDataUrl(); },
            fail: viaDataUrl });
        }, 60);
      } catch (e) { /* 离屏画布不可用:留外观底色 */ }
    },
    /** 有没有路线可飞 */
    _flyReady() { const L = this._flyLayout; return !this.data.carol && (!!(this.data.storyIntro || {}).brief || !!(this.data.dice || {}).on) && !!L && !!L.path && L.path.length >= 2; },
    /** 「看路线，出发」之后:有路线就先飞一遍;返回 true = 接管了,done 在「进入第一章」后调 */
    _flyStart(done) {
      const si = this.data.storyIntro || {};
      // code-perf P2-9
      if (si.bg && !si.show) this.setData({ 'storyIntro.bg': '' });
      const L = this._flyLayout;
      if (!this._flyReady()) return false;
      const look = this._look || {};
      const nodes = this.data.nodes || [];
      const chs = (this.data.chapterCards || []).filter((c) => c && !c.opening && !c.ending).map((c, i) => ({ no: CN[i] || String(i + 1), name: c.title || c.name || '', n: nodes.filter((n) => String(n.chapterId) === String(c.id)).length }));
      const kits = nodes.map(kitOf);
      const games = kits.indexOf(null) >= 0 ? 0 : new Set(kits.filter(Boolean)).size;   // 原型 kitKey:每站玩法种类去重;有站读不出就不写数
      const meta = this._topicMeta || {};
      const stats = [{ v: String(this._routeKm() || ''), k: '公里' }, meta.totalTime ? { v: String(Math.round(meta.totalTime / 60)), k: '分钟' } : null, { v: String(nodes.length), k: '站' }, games ? { v: String(games), k: '个玩法' } : null].filter((s) => s && (s.v || !L.drawn));   // 弯路没有真的公里数,不写
      const story = look.story || {};
      const c = LC.colorsFor(look);
      this._flyDone = done;
      clearTimeout(this._flyHoldT);
      if (done && (this.data.routeFly || {}).hold) { this.setData({ 'routeFly.show': true, 'routeFly.hold': false }); this._flyGuard(); return true; }   // 分点那会儿就备好了：露出来就飞
      this.setData({ routeFly: { show: !!done, hold: !done, layout: this._flyLayoutFor(L), img: this._flyLocal || this._flyImg || '', kind: this._flyKind(), drawn: !!L.drawn, bleed: L.drawn ? this._flyUnder() : {}, glow: c.a || '#5AB8FF', /* ds-ok 原型 vmColor 兜底 */
        me: (story.guide || '我').slice(0, 1), noClouds: look.intro === 'OFF', look: String(look.style || 'STARDUST').toLowerCase(), pal: String(look.palette || 'DEFAULT').toLowerCase(),
        // code-perf P0-3:清单声明了片子才请求
        video: (L.video && FV.clip(this._flyVideoBase, this.data.topicId, look)) || {},   // 没有片子给 {}(属性是 Object,给 null 会报类型告警)
        card: { quick: !!(this.data.dice || {}).on, dice: !!(this.data.dice || {}).on, city: meta.city || '', name: this.data.topicName || '', stats, chs } } });
      if (done) this._flyGuard();
      return true;
    },
    /** 分点那一屏一出来就把地图备在底下：组件、底图、第一格都好了才放分点那一屏走（onRouteFlySet）。最多扣 HOLD_WAIT 毫秒 */
    _flyHold() {
      const f = this.data.routeFly;
      if (this._flyHeld || f.show || this._playDisposed || !this._orderFlies()) return;
      this._flyHeld = true; this._diceTell('stay');
      this._flyHoldT = setTimeout(() => this.onRouteFlySet(), HOLD_WAIT);
      const go = () => { const f = this.data.routeFly; if (f.show || f.hold || this._playDisposed) return; if (!this._flyReady()) this._flyDraw(); if (!this._flyStart(null)) this.onRouteFlySet(); };
      Promise.race([this._flyDrew || Promise.resolve(), new Promise((ok) => setTimeout(ok, HOLD_WAIT / 2))]).then(go, go);
    },
    onRouteFlySet() { clearTimeout(this._flyHoldT); this._diceTell('free'); },
    /** first = 1:stopPts[0] 就是第 1 站 */
    _flyLayoutFor(L) {
      const n = (this.data.nodes || []).length;
      return Object.assign({}, L, { first: n && L.stopPts && L.stopPts.length === n ? 1 : 0, remote: this._flyImg || '' });
    },
    /** 飞越在 playkit 分包：三秒还没挂上（没下到），当作飞完，照常进这一章 */
    _flyGuard() {
      if (this._flyT) clearTimeout(this._flyT);
      this._flyT = setTimeout(() => {
        const c = this.data.routeFly.show && this.selectComponent('#routeFly');
        if (this.data.routeFly.show && !(c && c.seek)) this.onRouteFlyGo();
      }, 3000);
    },
    onRouteFlyGo() {
      const done = this._flyDone; this._flyDone = null;
      const reveal = this._legReveal; this._legReveal = null;
      if (done) { done(); return; }   // 飞越留在上面,等下一步的画面起来了再撤(play-order.js _orderUp)
      if (!reveal && this.data.order && this.data.order !== 'read') return;
      this.setData({ 'routeFly.show': false }, () => {
        if (reveal) reveal();
      });
    },
    /** 非开场章(第二章起)换章时播章间骑行。第一次见到的章只记下,不播(重进不重放)。 */
    _chapterOrd() {
      const ch = this.data.chapter || {};
      const cards = (this.data.chapterCards || []).filter((c) => c && !c.opening && !c.ending);
      const i = cards.findIndex((c) => String(c.id) === String(ch.id));
      if (i >= 0) return i;
      const label = String(ch.idxLabel || '') + String(ch.name || '');
      const num = /第\s*(\d+)\s*章/.exec(label);
      if (num) return Math.max(0, Number(num[1]) - 1);
      const zh = /第\s*([一二三四五六七八九十])\s*章/.exec(label);
      if (zh) return Math.max(0, CN.indexOf(zh[1]));
      return 0;
    },
    _layoutNow() {
      if (this._flyLayout && this._flyLayout.path && this._flyLayout.path.length >= 2 && this._flyLayout.x0 !== null) return this._flyLayout;   // 照先后排的弯路只给开场用
      const coords = (this.data.nodes || []).map((n) => { const q = nodeLL(n); return q ? [q.lng, q.lat] : null; }).filter(Boolean);
      if (coords.length < 2) return null;
      return RF.layoutFromCoords(coords);
    },
    /** 正文已经铺开的章不再补播。章间骑行只在 openChapterFull 露正文之前由 _beginChapterLeg 起。 */
    _maybeLeg() {
      flowWalk.attachRide(this);
      if (this._legHold || this._flyDone || (this.data.routeFly && this.data.routeFly.show)) return;
      const id = (this.data.chapter || {}).id;
      if (this.data.chapterFull && this._shownChapterId != null && String(id) === String(this._shownChapterId)) return;
      this._beginChapterLeg();
    },
    /** 第二章起、序数正好 +1 时,先播章间骑行。没有路线、减弱动态、或这一段还接不上,返回 false,调用方照常铺正文。 */
    _beginChapterLeg() {
      if (this._legHold) return true;
      if (this.data.reducedMotion || this._flyDone || this.data.carol) return false;
      if (this.data.storyIntro && this.data.storyIntro.show) return false;
      if (this.data.routeFly && this.data.routeFly.show) {
        if (this.data.routeFly.card && this.data.routeFly.card.leg) {
          this._legHold = true;
          if (!this._legReveal) this._legReveal = () => this._revealChapterAfterLeg();
          return true;
        }
        return false;
      }
      const ch = this.data.chapter || {};
      const id = ch.id != null ? String(ch.id) : '';
      if (!id || ch.ending || ch.opening) return false;
      const ord = this._chapterOrd();
      if (this._legOrd == null || ord !== this._legOrd + 1 || ord < 1) return false;
      const L = this._layoutNow();
      if (!L) return false;
      // routes16 五轮:上一章完成屏先放,点了再起章间骑行(原来是骑行 → 路线卡 → 章门里才出「第 N 章完成」)
      const go = () => this._legStart(L) === true;
      if (!this._chapterEndFirst(() => { if (!go()) this._revealChapterAfterLeg(); }) && !go()) return false;
      this._legHold = true;
      this._legReveal = () => this._revealChapterAfterLeg();
      return true;
    },
    /** routes16 五轮(真机:ch2→ch3 先出地图 + 开始第三章卡、再出「第 2 章完成」;ch1→ch2 完成屏整个没出):
     *  换进新的一章时,先单独放上一章的「第 N 章完成」,点了再 then()(章间骑行 / 章节门)。章门被跳过(已看过 / 本章已开局)时也照放。
     *  每章只放一次,记进本局存档(ends),重进不重播、不卡在一屏没有提示的完成页上;本章已经有完成的站(老存档)不补放。返回 true = 已放,then 在点过之后调 */
    /** 进页时已走完的站(Q91c:原来第一次换章才取,那时上一章刚走完也算进去 → 本局第一张「第 N 章完成」被当成老存档跳过);路线首次下发即记 */
    _bootDone(nodes) { return this._doneAtOpen || (this._doneAtOpen = (nodes || []).filter((n) => n && n.done).map((n) => String(n.nodeId))); },
    _chapterEndFirst(then) {
      const ch = this.data.chapter || {}, key = String(ch.id), scope = this._runSessionScope(), ends = storyResume.read(scope).ends || [], seen = this._endsShown = this._endsShown || {};
      // z27 西安:进页那一刻就已走完的章(换机 / 清缓存 / z27 前的存档没有 ends)不补放完成屏,只放这次来走完的
      const boot = this._bootDone(this.data.nodes);
      if (!ch.id || ch.opening || ch.ending || this.data.isPreview || this.data.isMock || seen[key] || ends.indexOf(key) >= 0) return false;
      const cards = storyPrint.cards(this.data).filter((c) => c && !c.opening), at = cards.findIndex((c) => String(c.id) === key);
      const prev = at > 0 ? (this.data.nodes || []).filter((n) => n && String(n.chapterId) === String(cards[at - 1].id)) : [];
      const flip = !(prev.length && prev.every((n) => boot.indexOf(String(n.nodeId)) >= 0)) && !(this.data.nodes || []).some((n) => n.done && String(n.chapterId) === key) && chapterFlip.buildGateFlip({ cards, chapterId: ch.id, nodes: this.data.nodes, topicCover: this.data.topicCover, topicName: this.data.topicName, elapsed: this._gateElapsed() });
      if (!flip || !flip.endInfo) return false;
      seen[key] = 1;   // z27:真放了才记「放过」—— 以前先记再判,没放成的那一次也把这一章的完成屏记掉了
      storyResume.patch(scope, { ends: ends.concat(key) });
      this._chapterEndThen = then;
      this.setData({ chapterGate: Object.assign(flip, { show: true, endOnly: true, look: this._gateLook() }) }, () => this._gateStatusBar());
      if (this._chapterShown) this._chapterShown(true, false);   // r17-L04 「第 N 章完成」真放出来
      return true;
    },
    /** routes16 五轮 BUG-5(纪念卡总是「0 一次答对」):玩法站经 arrive 收尾,服务端不给 puzzleScore,原来的 _right 只数老答题页、只在内存。
     *  玩法过关那一下(onAdvancedReady):一次就过(attempts ≤ 1、没有判错重来、没用提示)记进本局存档 firsts,重进还在 */
    _noteFirstTry(node) {
      const k = this._kit() || {};
      if (k.type === 'branch' || k.skipped === true || Number(k.attempts) > 1 || k.failureSeq > 0 || (node.usedHints || []).length) return;   // z25:分支是选剧情不是答题(选错走纠正段也不算判错),跳过放行的也不算
      const scope = this._runSessionScope(), f = storyResume.read(scope).firsts || [], id = String(node.nodeId);
      if (f.indexOf(id) < 0) storyResume.patch(scope, { firsts: f.concat(id) });
    },
    /** 一次答对 = 玩法站一次过关(firsts)∪ 服务端满分站(老答题页 SOLVED 无提示 = 100);跳过的站(帮助面板 / 传感器站,记 SKIPPED)不算(cloud-3 P2) */
    _firstTryCount() {
      const f = storyResume.read(this._runSessionScope()).firsts || [];
      return (this.data.nodes || []).filter((n) => !n.skipped && !/^SKIPPED$/i.test(n.completionMode) && (n.puzzleScore >= 100 || f.indexOf(String(n.nodeId)) >= 0)).length;
    },
    _gateLook() { return this.data.carol ? { style: 'STARDUST', palette: 'XMAS', gate: 'STARDUST' } : this._look ? { style: this._look.style, palette: this._look.palette || '', gate: this._look.gate || '', legacy: !!this._look.legacy, dice: !!this._look.dice } : null; },
    /** 玩家点了路线卡:收起骑行,再放章节门和居中升起。 */
    _revealChapterAfterLeg() {
      // 2026-12-10 业主:路线卡 → 章门也是一次换屏,走外观转场(盖住路段骑行 → 起章门 → 揭开)
      if (typeof this._withLookTransition === 'function' && !this._legInTx) {
        this._withLookTransition(() => { this._legInTx = true; try { this._revealChapterAfterLeg(); } finally { this._legInTx = false; } });
        return;
      }
      this._legHold = false;
      const wasOpen = !!this._legWasOpen;
      this._legWasOpen = false;
      if (typeof this._noteChapterShown === 'function') this._noteChapterShown();
      if (typeof this.showChapterGate === 'function') this.showChapterGate();
      const unveil = () => {
        if (!wasOpen && typeof this._resumeStory === 'function') this._resumeStory();
        if (typeof this.measureChapter === 'function') this.measureChapter();
        if (typeof this._scheduleChapterEntrance === 'function' && !this._scheduleChapterEntrance(false, false)) this._orderDone('gate');
        const gateUp = !!(this.data.chapterGate && this.data.chapterGate.show);
        if (!gateUp && typeof this.playChapterVideo === 'function' && !this.playChapterVideo(true) && typeof this.playChapterAudio === 'function') this.playChapterAudio(true);
      };
      if (this.data.chRide) this.setData({ chRide: false }, unveil);
      else unveil();
    },
    _noteChapterShown() {
      const ch = this.data.chapter || {};
      if (ch.id == null || ch.ending) return;
      this._shownChapterId = String(ch.id);
      this._legOrd = this._chapterOrd();
      this._legPrev = String(ch.id);
    },
    /** 返回 false = 下一站还没到,先不记这一章,等下一次再试。 */
    _legStart(L) {
      const ch = this.data.chapter || {};
      const nodes = this.data.nodes || [];
      const next = this.data.nextNode;
      const leg = flowWalk.legView({ nodes, fmNodes: this.data.fmNodes, nextNode: next, chapter: ch });
      if (!leg.on) return false;
      // 下一站就在脚下(圣诞颂歌第二节末的幽灵选择站借上一站坐标,在哪里都能选):没有路可走,不出路线卡,直接进章
      if (leg.meters != null && leg.meters < 20) return 'skip';
      const prev = leg.fromId != null ? nodes.find((n) => String(n.nodeId) === String(leg.fromId)) : null;
      const nxt = nodes.find((n) => String(n.nodeId) === String(leg.toId)) || next;
      const pll = nodeLL(prev); const nll = nodeLL(nxt);
      let a = pll ? RF.stopIndexFor(L, pll.lng, pll.lat) : -1;
      let b = nll ? RF.stopIndexFor(L, nll.lng, nll.lat) : -1;
      if (b < 0) b = Math.min(L.stopPts.length - 1, Math.max(0, a) + 1);
      if (a < 0) a = Math.max(0, b - 1);
      if (b <= a) b = Math.min(L.stopPts.length - 1, a + 1);
      if (b <= a || !L.stopPts[a] || !L.stopPts[b]) return 'skip';
      const ord = this._chapterOrd();
      const cn = CN[ord] || String(ord + 1);
      let meters = leg.meters;
      if (meters == null) {
        const lat0 = L.bounds ? (L.bounds[1] + L.bounds[3]) / 2 : (nll ? nll.lat : 31);
        const mpp = 156543.03 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, L.z || 17);
        meters = Math.max(0, Math.round((RF.routeDist(L, b) - RF.routeDist(L, a)) * mpp));
      }
      const minutes = leg.minutes || Math.max(1, Math.round(meters / 80));
      const name = stripNo((nxt && nxt.name) || '下一站');
      const look = this._look || {};
      const c = LC.colorsFor(look);
      const story = look.story || {};
      this.setData({ routeFly: {
        show: true, layout: this._flyLayoutFor(L), img: this._flyLocal || this._flyImg || '', kind: this._flyKind(), drawn: !!L.drawn, bleed: L.drawn ? this._flyUnder() : {}, glow: c.a || '#5AB8FF', /* ds-ok 原型 vmColor 兜底 */
        me: (story.guide || '我').slice(0, 1), noClouds: look.intro === 'OFF', look: String(look.style || 'STARDUST').toLowerCase(), pal: String(look.palette || 'DEFAULT').toLowerCase(),
        video: {},   // 真机 Q107e:章间不放片子,也得给 {}(属性是 Object,缺省 undefined 报类型告警)
        card: {
          leg: true, dice: !!(this.data.dice || {}).on, a, b, meters, minutes, etaName: name.slice(0, 10), head: (this.data.topicName || '') + ' · 第' + cn + '章',   /* 原型 vmLeg .tophd__t */
          kicker: '第' + cn + '章 · 下一站', title: name, addr: String((nxt && nxt.address) || '').slice(0, 30),
          go: '开始第' + cn + '章', nav: nll ? { lng: nll.lng, lat: nll.lat, name: name, address: String((nxt && nxt.address) || '') } : null,   /* 原型路线卡的「腾讯地图」 */
        },
      } });
      this._flyGuard();
      return true;
    },
    /** 导航弹层(playkit 分包)不能同步 require 本包的 route-fly.js:向页面要 */
    _flyRF() { return RF; },
    /** 对照截图(scripts/_mp2.js):飞越停在 t */
    flySeek(t) { const c = this.selectComponent('#routeFly'); if (c) c.seek(t); },
    /** 底图图片(离屏画布能画的 Image),取一次缓存 */
    _flatImage(cb) {
      if (this._flatImgObj && this._flatImgObj.src === this._flyFlat) { cb(this._flatImgObj.ready ? this._flatImgObj.img : null); return; }
      if (!this._flyFlat || !wx.createOffscreenCanvas) { cb(null); return; }
      try {
        const cv = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }); const img = cv.createImage();
        const rec = { src: this._flyFlat, img, ready: false, cv }; this._flatImgObj = rec;
        img.onload = () => { rec.ready = true; cb(img); };
        img.onerror = () => { const q = img.src.indexOf('?x-oss'); if (q > 0) { img.src = img.src.slice(0, q); return; } cb(null); };   // 现缩不可用:退回原图
        img.src = this._flyFlat;
      } catch (e) { cb(null); }
    },
    _flatNext() {
      const nodes = this.data.nodes || []; const next = this.data.nextNode;
      const i = next ? nodes.findIndex((n) => String(n.nodeId) === String(next.nodeId)) : -1;
      return Math.max(0, i);
    },
    /** 进下一站那段的起点序号(下一站 = stopPts[si + 1];code-perf P1-6) */
    _flatLeg() {
      const L = this._flyLayout; const nodes = this.data.nodes || [];
      return Math.max(0, this._flatNext() - (L && L.stopPts && L.stopPts.length === nodes.length ? 1 : 0));
    },
    _flatFix() { const pl = this.data.fmPlayer; return !!(pl && pl.lat); },
    /** 这一段走了几成:只认真实定位,没有就是 0(KNOWN 9) */
    _flatProgress(L, si) {
      const pl = this.data.fmPlayer;
      const g = pl && pl.lat && FMc ? FMc.progressFromGps(L, si, Number(pl.lat), Number(pl.lng)) : null;
      return g != null ? g : 0;
    },
    /** 左上雷达(原型 storyHud radar):烘图底图上画这一段、下一站、我;位置 / 进度变了才重画(≤ 2 次 / 秒) */
    _radarPaint(force) {
      const L = this._flyLayout;
      if (!this.data.navMap || !L || !L.img) { if (this.data.radarImg && !this.data.navMap) this.setData({ radarImg: '' }); return; }
      // code-perf P0-4b:定位(约 5 m)或这一段变了才重画,≤ 1 次 / 3 秒
      const now = Date.now(); if (!force && now - (this._radarAt || 0) < 3000) return;
      const si = this._flatLeg(); const fix = this._flatFix(); const pl = this.data.fmPlayer;
      const key = si + ':' + (fix ? Math.round(Number(pl.lat) * 2e4) + ',' + Math.round(Number(pl.lng) * 2e4) : '-');
      if (!force && key === this._radarKey) return; this._radarAt = now; this._radarKey = key;
      flatMap().then((FM) => this._flatImage((img) => {
        const r = FM.radarView(L, si, fix ? this._flatProgress(L, si) : 0); const kind = this._flyKind();
        if (!fix) r.o.player = null;
        const url = FM.render(132, 132, 2, (ctx) => FM.draw(ctx, 132, 132, L, img, kind, r.view, r.o));
        if (url) this.setData({ radarImg: url, radarNorth: +(r.view.rot * 180 / Math.PI).toFixed(1) });
      }), () => { this._radarKey = ''; });
    },
    /** 点雷达 → 导航弹层(原型 mapPopup) */
    openMapPopup() {
      const L = this._flyLayout; const si = this._flatLeg(); const ni = this._flatNext(); const node = (this.data.nodes || [])[ni];
      if (!node) return;
      const full = (this.data.fmNodes || []).some((n) => n.lat && n.lng);
      if (!L || !L.path || !nodeLL(node)) { this.setData({ mapPopup: { show: true, info: mapPopupPlain(node, ni, typeof this._distText === 'function' ? this._distText(node) : '', (this.data.dice || {}).on ? this._flyKind() : '') } }); return; }   // 没有路线、这一站没坐标:只写站名和距离
      const lat0 = L.bounds ? (L.bounds[1] + L.bounds[3]) / 2 : 31; const mpp = !L.bounds && L.km ? L.km * 1000 / L.total : 156543.03 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, L.z || 17);
      const FMm = Math.round((RF.routeDist(L, si + 1) - RF.routeDist(L, si)) * mpp);
      const fix = this._flatFix();
      const show = () => this._flatImage(() => {
        this.setData({ mapPopup: { show: true, info: { layout: L, imgSrc: L.img ? this._flyFlat : '', kind: this._flyKind(), si, fix, p: fix ? this._flatProgress(L, si) : 0, full,
          stop: { num: ni + 1, name: stripNo(node.name), address: node.address || '', lat: node.lat || node.latitude, lng: node.lng || node.longitude, gcj: true, m: FMm, min: Math.max(1, Math.round(FMm / 70)) } } } });
      });
      if (FMc || !fix) show(); else flatMap().then(show, show);   // 有定位才要平面图算进度
    },
    closeMapPopup() { this.setData({ 'mapPopup.show': false }); },
    openMapFull() { this.setData({ 'mapPopup.show': false }); this.openStoryMap(); },
    /** 「先听 X 说两句」(原型 greet):角色开场白 */
    openBriefGreet() {
      const story = (this._look && this._look.story) || {};
      if (!story.guide) return;
      const who = this.data.companionInfo; this.setData({ briefGreet: { show: true, name: story.guide, open: story.open || '', img: (who && who.idle) || '', acts: GREET_ACTS } });   // audit AU-01:角色立绘 = 陪伴角色静帧(没有角色就只出气泡)
    },
    closeBriefGreet() { this.setData({ 'briefGreet.show': false }); },
    goBriefGreet() { this.setData({ 'briefGreet.show': false }); this.startStoryIntro(); },
  };
  return api;
}

const GREET_ACTS = [{ text: '出发', value: 1 }];   // 原型 greet() go:'出发'
/** 没有平面图时的导航弹层内容:站名 / 序号 / 去导航的坐标;距离只在定位算得出时才有(米),算不出就不写,不估。 */
function mapPopupPlain(node, si, distText, kind) {
  const m = /^([\d.]+)\s*(km|m|公里|米)$/.exec(String(distText || node.distText || '').trim());
  const meters = m ? Math.round((m[2] === 'km' || m[2] === '公里') ? Number(m[1]) * 1000 : Number(m[1])) : 0;
  return { si, plain: true, kind, stop: { num: si + 1, name: stripNo(node.name), address: node.address || '', lat: node.lat || node.latitude, lng: node.lng || node.longitude, gcj: true,
    m: meters > 0 ? meters : 0, min: meters > 0 ? Math.max(1, Math.round(meters / 70)) : 0 } };
}
module.exports = { data, methods };
