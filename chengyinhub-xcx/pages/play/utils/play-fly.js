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
          url: base + id + '.json', method: 'GET', dataType: 'json',
          success: (res) => {
            if (this._flyFor !== id) return;
            const m = res && res.statusCode === 200 ? res.data : null; const L = RF.layoutFromManifest(m);
            if (!L) { fallback(); return; }
            this._flyLayout = L; this._flyImg = L.img ? base + L.img[this._flyKind()] : '';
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
        me: (story.guide || '我').slice(0, 1), look: String(look.style || 'STARDUST').toLowerCase(),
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
