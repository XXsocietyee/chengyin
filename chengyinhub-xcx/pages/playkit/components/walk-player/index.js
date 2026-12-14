// cy-walk-player · 边走边听的入口胶囊 + 旁白播放器(2026-12-14 业主)。
// 没有旁白:和原来一样,屏底胶囊,往下读收成右下角圆钮,点一下打开边走边听(open)。
// 旁白在手上(在念 / 暂停着):胶囊先往下滑、收成圆,再变成右下角的播放器 —— 点一下暂停,再点继续(toggle);
//   在念时玻璃里有水面在动(water.wxs),暂停时收平;长按播放器仍可打开边走边听(open)。
// 形态由 machine.js 算,这里只排时间、发事件;页面只给状态(pages/play 体积闸:本组件在 playkit 分包)。
const { motionScale } = require('../../utils/motion-scale.js');
const machine = require('./machine.js');

Component({
  // on 胶囊已滑上来(页面 walkPill.on);min 往下读收起(walkPill.min);ms 慢放钩子 '--ms:N;';look 有外观的主题给 lookClass(墨色胶囊),空 = 默认胶囊;
  // held 旁白在手上(在念或暂停着);playing 旁白正在念
  properties: { on: Boolean, min: Boolean, ms: String, look: String, held: Boolean, playing: Boolean, reducedMotion: Boolean },
  data: { stage: 'pill' },
  observers: {
    'on, min, held, reducedMotion'() { if (this._live) this._sync(); },
  },
  lifetimes: {
    attached() {
      this._live = true;
      // 弹层收起后重新挂上:直接落在该在的形态,不再演一遍
      this._aim = this.data.on ? machine.target(this.data) : 'pill';
      if (this._aim !== 'pill') this.setData({ stage: this._aim });
    },
    detached() { this._live = false; clearTimeout(this._step); clearTimeout(this._wait); },
  },
  methods: {
    /** 状态变了:算去向,该等的等(胶囊先让人读到字;两段旁白之间不来回变),再一步步走过去。 */
    _sync(waited) {
      const d = this.data;
      const k = motionScale();
      const now = Date.now();
      clearTimeout(this._wait);
      if (!d.on) {   // 新开一章:胶囊回到屏底下,从头来
        clearTimeout(this._step); this._step = this._shownAt = this._lingerAt = 0; this._aim = 'pill';
        if (d.stage !== 'pill') this.setData({ stage: 'pill' });
        return;
      }
      if (!this._shownAt) this._shownAt = now;
      let wait = 0;
      if (!d.held && this._aim === 'player') {
        if (!this._lingerAt) this._lingerAt = now + machine.T.LINGER;
        wait = this._lingerAt - now;
      } else {
        this._lingerAt = 0;
        if (d.held && d.stage === 'pill' && !d.reducedMotion) wait = this._shownAt + machine.T.DWELL * k - now;
      }
      if (wait > 0 && waited !== true) { this._wait = setTimeout(() => this._sync(true), wait); return; }   // 等完直接走(中途状态变了,这一拍已被清掉)
      this._lingerAt = 0;
      this._go(machine.target(d), k);
    },
    _go(to, k) {
      if (this._aim === to && (this._step || this.data.stage === to)) return;
      this._aim = to;
      clearTimeout(this._step); this._step = 0;
      const steps = this.data.reducedMotion ? [{ stage: to }] : machine.path(this.data.stage, to);
      const run = (i) => {
        this._step = 0;
        if (!steps[i]) return;
        this.setData({ stage: steps[i].stage });
        if (steps[i + 1]) this._step = setTimeout(() => run(i + 1), steps[i].ms * k);
      };
      run(0);
    },
    onTap() { this.triggerEvent(machine.tapEvent(this.data.stage, this.data.held)); },
    onLong() { if (this.data.stage === 'player') this.triggerEvent('open'); },
  },
});
