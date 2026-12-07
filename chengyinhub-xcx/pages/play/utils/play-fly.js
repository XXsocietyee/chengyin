// parity2 2026-12-07:出发前(原型 core.js showBrief)→ 看路线,出发 → 开场路线飞越(vmap.js vmOpening)→ 路线卡 → 第一道章节门。
// index.js 只留单行挂钩(那个文件的 UI 门禁基线按行号登记)。
//   · 布局:OSS maps/<topicId>.json(原型自己的矢量地图按路线烘成的图 + 路线 + 站点);拿不到就用站点经纬度现算(任何主题都能飞)。
//   · 出发前读数:分钟 / 公里(与原型同源:路线布局的 km)/ 站 / 年(look.story.year);视角行(look.story.povs);
//     「先听 X 说两句」(look.story.guide + open)。
//   · 背景:原型 World 的静层(星尘星云 + 星点 / 纸本纸张 / 末世玻璃)画一次导成图(utils/proto-world.js)。
'use strict';
const RF = require('./route-fly.js');
const protoWorld = require('./proto-world.js');
const LC = require('./look-colors.js');
const FM = require('./flat-map.js');

const OSS_MAPS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/maps/';
const CN = '一二三四五六七八九十';
const NOT_KIT = ['schemaVersion', 'mistakeCooldownSec', 'hintLadder', 'outcomeRules'];
/** 一站的玩法种类(高级配置里第一个玩法键;没有就按校验方式) */
function kitOf(n) {
  let adv = n && n.adv;
  if (!adv && n && n.advancedConfigJson) { try { adv = JSON.parse(n.advancedConfigJson); } catch (e) { adv = null; } }
  const k = adv && typeof adv === 'object' ? Object.keys(adv).find((x) => NOT_KIT.indexOf(x) < 0 && adv[x]) : '';
  return k || (n && n.gameKind) || '';
}
const stripNo = (s) => String(s || '').replace(/^\s*\d+\s*[·.、]\s*/, '');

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
      const L = this._flyLayout;
      if (L && L.km) stats.forEach((s) => { if (s.k === '公里') s.v = String(L.km); });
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
    /** 进页拿到主题后调一次:取烘好的路线清单(失败 → 站点现算),顺手把出发前背景画出来 */
    _flyPrep() {
      const id = String(this.data.topicId || '');
      if (!id || this._flyFor === id) return;
      this._flyFor = id; this._flyLayout = null; this._flyImg = '';
      const base = this._flyBase || OSS_MAPS;
      const fallback = () => { if (this._flyFor !== id) return; this._flyLayout = RF.layoutFromCoords((this.data.nodes || []).map((n) => [Number(n.lng || n.longitude), Number(n.lat || n.latitude)]).filter((c) => c[0] && c[1])); this._flyPatchKm(); };
      try {
        wx.request({
          url: base + id + '.json', dataType: 'json',   // OSS 上的公开静态清单(不是后端接口、不带会话)
          success: (res) => {
            if (this._flyFor !== id) return;
            const m = res && res.statusCode === 200 ? res.data : null; const L = RF.layoutFromManifest(m);
            if (!L) { fallback(); return; }
            this._flyLayout = L; this._flyImg = L.img ? base + L.img[this._flyKind()] : '';
            this._flyFlat = L.img && L.img.flat ? base + L.img.flat[this._flyKind()] : this._flyImg;   // 原型雷达 / 导航弹层用的平面图(web/assets/map)
            this._flyPatchKm();
          },
          fail: fallback,
        });
      } catch (e) { fallback(); }
      this._briefBg();
    },
    _flyPatchKm() {
      const L = this._flyLayout; const si = this.data.storyIntro;
      if (!L || !L.km || !si || !si.brief || !Array.isArray(si.stats)) return;
      const i = si.stats.findIndex((s) => s.k === '公里');
      if (i >= 0 && si.stats[i].v !== String(L.km)) this.setData({ ['storyIntro.stats[' + i + '].v']: String(L.km) });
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
        const pw = protoWorld.create(look, W, H, { img: this.data.topicCover, canvas: cv });
        const bake = () => {
          ctx.clearRect(0, 0, W, H);
          if (protoWorld.backdrop(pw, ctx) === false) return;
          protoWorld.draw(pw, ctx, Date.now(), true);
          let url = ''; try { url = cv.toDataURL('image/jpeg', 0.86); } catch (e) { url = ''; }
          if (url && this.data.storyIntro && this.data.storyIntro.show) this.setData({ 'storyIntro.bg': url });
        };
        pw.onImg = bake; setTimeout(bake, 60);   // storyIntro 还没落(_introBrief 在 setData 之前调)
      } catch (e) { /* 离屏画布不可用:留外观底色 */ }
    },
    /** 「看路线，出发」之后:有路线就先飞一遍;返回 true = 接管了,done 在「进入第一章」后调 */
    _flyStart(done) {
      const si = this.data.storyIntro || {};
      const L = this._flyLayout;
      if (!si.brief || !L || !L.path || L.path.length < 2) return false;
      const look = this._look || {};
      const nodes = this.data.nodes || [];
      const chs = (this.data.chapterCards || []).filter((c) => c && !c.opening && !c.ending).map((c, i) => ({ no: CN[i] || String(i + 1), name: c.title || c.name || '', n: nodes.filter((n) => String(n.chapterId) === String(c.id)).length }));
      const games = new Set(nodes.map(kitOf).filter(Boolean)).size;   // 原型 kitKey:每站玩法种类去重
      const meta = this._topicMeta || {};
      const stats = [{ v: String(L.km || meta.totalMileage || ''), k: '公里' }, meta.totalTime ? { v: String(Math.round(meta.totalTime / 60)), k: '分钟' } : null, { v: String(nodes.length), k: '站' }, games ? { v: String(games), k: '个玩法' } : null].filter(Boolean);
      const story = look.story || {};
      const c = LC.colorsFor(look);
      this._flyDone = done;
      this.setData({ routeFly: { show: true, layout: L, img: this._flyImg || '', kind: this._flyKind(), glow: c.a || '#5AB8FF', /* ds-ok 原型 vmColor 兜底 */
        me: (story.guide || '我').slice(0, 1), look: String(look.style || 'STARDUST').toLowerCase(), pal: String(look.palette || 'DEFAULT').toLowerCase(),
        card: { city: meta.city || '', name: this.data.topicName || '', stats, chs } } });
      return true;
    },
    onRouteFlyGo() {
      const done = this._flyDone; this._flyDone = null;
      this.setData({ 'routeFly.show': false });
      if (done) done();
    },
    /** 对照截图(scripts/_mp2.js):飞越停在 t */
    flySeek(t) { const c = this.selectComponent('#routeFly'); if (c) c.seek(t); },
    /** 底图图片(离屏画布能画的 Image),取一次缓存 */
    _flatImage(cb) {
      if (this._flatImgObj && this._flatImgObj.src === this._flyFlat) { cb(this._flatImgObj.ready ? this._flatImgObj.img : null); return; }
      if (!this._flyFlat || !wx.createOffscreenCanvas) { cb(null); return; }
      try {
        const cv = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }); const img = cv.createImage();
        const rec = { src: this._flyFlat, img, ready: false, cv }; this._flatImgObj = rec;
        img.onload = () => { rec.ready = true; cb(img); }; img.onerror = () => cb(null); img.src = this._flyFlat;
      } catch (e) { cb(null); }
    },
    /** 这一段:下一站在 stopPts 里的序号 - 1(stopPts[0] 是起点,第 i 站 = stopPts[i + 1]) */
    _flatLeg() {
      const nodes = this.data.nodes || []; const next = this.data.nextNode;
      const i = next ? nodes.findIndex((n) => String(n.nodeId) === String(next.nodeId)) : -1;
      return Math.max(0, i < 0 ? 0 : i);
    },
    /** 这一段走了几成:有定位就投到线上,没有就按本章读到几成(原型 S._readP) */
    _flatProgress(L, si) {
      const pl = this.data.fmPlayer;
      const g = pl && pl.lat ? FM.progressFromGps(L, si, Number(pl.lat), Number(pl.lng)) : null;
      if (g != null) return g;
      const top = this._storyTop || 0; const max = Math.max(1, (this._storyScrollH || 0) - (this._winH || 700));
      return Math.max(0, Math.min(1, top / max));
    },
    /** 左上雷达(原型 storyHud radar):烘图底图上画这一段、下一站、我;位置 / 进度变了才重画(≤ 2 次 / 秒) */
    _radarPaint(force) {
      const L = this._flyLayout;
      if (!this.data.navMap || !L || !L.img) { if (this.data.radarImg && !this.data.navMap) this.setData({ radarImg: '' }); return; }
      const now = Date.now(); if (!force && now - (this._radarAt || 0) < 500) return; this._radarAt = now;
      const si = this._flatLeg(); const p = this._flatProgress(L, si); const key = si + ':' + p.toFixed(3);
      if (!force && key === this._radarKey) return; this._radarKey = key;
      this._flatImage((img) => {
        const r = FM.radarView(L, si, p); const kind = this._flyKind();
        const url = FM.render(132, 132, 2, (ctx) => FM.draw(ctx, 132, 132, L, img, kind, r.view, r.o));
        if (url) this.setData({ radarImg: url, radarNorth: +(r.view.rot * 180 / Math.PI).toFixed(1) });
      });
    },
    /** 点雷达 → 导航弹层(原型 mapPopup) */
    openMapPopup() {
      const L = this._flyLayout; if (!L || !L.img) { this.openStoryMap(); return; }
      const si = this._flatLeg(); const node = (this.data.nodes || [])[si];
      if (!node) { this.openStoryMap(); return; }
      const lat0 = L.bounds ? (L.bounds[1] + L.bounds[3]) / 2 : 31; const mpp = 156543.03 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, L.z || 17);
      const FMm = Math.round((RF.routeDist(L, si + 1) - RF.routeDist(L, si)) * mpp);
      this._flatImage(() => {
        this.setData({ mapPopup: { show: true, info: { layout: L, imgSrc: this._flyFlat, kind: this._flyKind(), si, p: this._flatProgress(L, si),
          stop: { num: si + 1, name: String(node.name || '').replace(/^\s*\d+\s*[·.、]\s*/, ''), address: node.address || '', lat: node.lat || node.latitude, lng: node.lng || node.longitude, gcj: true, m: FMm, min: Math.max(1, Math.round(FMm / 70)) } } } });
      });
    },
    closeMapPopup() { this.setData({ 'mapPopup.show': false }); },
    /** 「先听 X 说两句」(原型 greet):角色开场白 */
    openBriefGreet() {
      const story = (this._look && this._look.story) || {};
      if (!story.guide) return;
      this.setData({ briefGreet: { show: true, name: story.guide, open: story.open || '' } });
    },
    closeBriefGreet() { this.setData({ 'briefGreet.show': false }); },
    goBriefGreet() { this.setData({ 'briefGreet.show': false }); this.startStoryIntro(); },
  };
  return api;
}

module.exports = { data, methods };
