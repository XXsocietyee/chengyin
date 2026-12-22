// cy-walk-player · 边走边听的胶囊 + 旁白播放器(2026-12-14 业主「没有新的一页」:边走边听 = 后台念 + 正文里能暂停、继续)。
// 本章有配音才出;一直是白色实心。没在念 / 暂停 = ▶,在念 = ❚❚。旁白没在念:屏底胶囊(往下读收成右下角圆钮),点一下开始念。
// 旁白在手上(在念 / 暂停着):胶囊先往下滑、收成圆,再到右下角当播放器 —— 点一下暂停,再点继续。点按只发 toggle,念 / 停由页面的 onWalkVoice 做。
// 圆里的水位是沙漏:本章旁白还剩多少(machine.remaining),在念时起波(water.wxs),暂停时停在当前水位。没有声音、没有震动。
// 形态由 machine.js 算,这里只排时间、取水位;页面只给状态(pages/play 体积闸:本组件在 playkit 分包)。
const { motionScale } = require('../../utils/motion-scale.js');
const machine = require('./machine.js');
// 弹层开关会把本组件卸掉重挂:各段时长 / 念到哪一段记在模块里,重挂后水位接着算
const mem = { dur: {}, last: '' };

Component({
  // on 胶囊已滑上来(页面 walkPill.on);min 往下读收起(walkPill.min);ms 慢放钩子 '--ms:N;';look 有外观的主题给 lookClass(墨色胶囊),空 = 默认胶囊;
  // voice 本章带配音的段的 key(换行隔开,按顺序);held 手上那一段的 key(在念或暂停着,'' = 没有);playing 旁白正在念
  properties: { on: Boolean, min: Boolean, ms: String, look: String, voice: String, held: String, playing: Boolean, reducedMotion: Boolean },
  data: { stage: 'pill', _lv: -2 },   // _lv 水面往下推多少(machine.level:-2 满 – 88 空)
  observers: {
    'on, min, held, reducedMotion'() { if (this._live) this._sync(); },
    'voice, held, playing'() { if (this._live) this._gauge(); },
  },
  lifetimes: {
    attached() {
      this._live = true;
      // 弹层收起后重新挂上:直接落在该在的形态,不再演一遍
      this._aim = this.data.on ? machine.target(this.data) : 'pill';
      if (this._aim !== 'pill') this.setData({ stage: this._aim });
      this._gauge();
    },
    detached() { this._live = false; clearTimeout(this._step); clearTimeout(this._wait); clearInterval(this._poll); },
  },
  // r17-L07(c5 P1-5):后台不再每半秒取水位(旁白照常在后台念),回前台取一次再接着取。官方自定义组件 pageLifetimes(developers.weixin.qq.com/miniprogram/dev/framework/custom-component/lifetimes.html)
  pageLifetimes: {
    hide() { clearInterval(this._poll); this._poll = 0; },
    show() { if (this._live) this._gauge(); },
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
    /** 沙漏:在念时每半秒取一次水位;暂停 / 没在念只取一次(水停着)。 */
    _gauge() {
      clearInterval(this._poll); this._poll = 0;
      this._level();
      if (this.data.playing) this._poll = setInterval(() => this._level(), machine.T.POLL);
    },
    _level() {
      const d = this.data;
      const keys = d.voice ? d.voice.split('\n') : [];
      let at = keys.indexOf(d.held);
      let frac = 0;
      if (at < 0) at = keys.indexOf(mem.last) + 1;   // 没在念:停在上一段之后(新的一章 = 从头,满的)
      else {
        mem.last = d.held;
        try {   // 这一段念到哪:后台播放器给得出就按秒,给不出就按段
          const m = wx.getBackgroundAudioManager();
          if (m.src && m.duration > 0) { mem.dur[d.held] = m.duration; frac = m.currentTime / m.duration; }
        } catch (e) {}
      }
      const lv = machine.level(machine.remaining(keys, mem.dur, at, frac));
      if (lv !== d._lv) this.setData({ _lv: lv });
    },
    onTap() { this.triggerEvent('toggle'); },   // 页面:旁白在手上 → 暂停 ⇄ 继续;不在手上 → 开始念
  },
});
