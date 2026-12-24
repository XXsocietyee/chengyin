// 分包的占位页（微信要求每个分包至少一页）。平时没有入口，误入就画「页面不存在」。
// 故事页拿不到画布时，掷骰、做题、宠物这几步整屏在这里演，见 core/visit.js。
const visit = require('../core/visit.js');
const { skin } = require('../skins/index.js');
const { readReducedMotion } = require('../../../utils/motion-preference.js');

const STORY = ['boot', 'story', 'read', 'off'];
// 要用故事页的画面，先回去再做
const LATER = ['login', 'leave', 'again', 'pet.story'];

// 故事页（上一页）这一刻的背景：图、天气，直接接着用；没有的由 backdrop 照它的画法补
function storySky() {
  const pages = getCurrentPages();
  const d = (pages[pages.length - 2] || {}).data || {};
  return typeof d.wfxKind === 'string' ? { img: d.lookCity || d.worldBg || '', kind: d.wfxKind, dots: d.wfxDots } : null;
}

Page({
  data: { job: null, bg: '', story: null, reduced: false },
  onLoad() {
    const job = visit.now();
    if (!job) return;
    this._later = [];
    this._job = job;
    const { look, pal, pet, page, start, state } = job;
    this.setData({ job: { look, pal, pet, page }, bg: skin(look, pal).bg, story: storySky(), reduced: readReducedMotion() }, () => {
      if (visit.now() !== job) return; // 还没画好就走了
      this._stage = this.selectComponent('#stage');
      job.stage = this._stage;
      this._stage.start({ ...start, state });
    });
  },
  onUnload() {
    const job = visit.now();
    if (!this._later) return;
    if (!this._stage) {
      visit.close(job.state, true);
      return;
    }
    const state = this._stage.state();
    const { onPage } = job;
    this._stage.stop();
    visit.close(state, !this._over);
    this._gone = true;
    this._later.forEach(onPage);
  },
  onView({ detail }) {
    if (STORY.includes(detail.scene) && detail.scene !== 'boot') this._leave();
  },
  onStagePage({ detail }) {
    // 页面收了，总控还在等的那次请求才回来：照样交给故事页
    if (this._gone || !LATER.includes(detail.type)) {
      this._job.onPage(detail);
      return;
    }
    this._later.push(detail);
    this._leave();
  },
  _leave() {
    if (this._over) return;
    this._over = true;
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) });
  },
  onBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1, fail: () => wx.reLaunch({ url: '/pages/index/index' }) });
      return;
    }
    wx.reLaunch({ url: '/pages/index/index' });
  },
});
