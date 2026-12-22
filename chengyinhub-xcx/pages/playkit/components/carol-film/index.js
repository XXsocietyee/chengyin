'use strict';
const { MEDIA } = require('../../../../utils/xmas-gate.js');
const items = require('../../utils/carol-items.js');

// 每段都是无声画面。演出进度跟原混音走，暂停或缓冲不计入前奏。
const TEXT_AT = 15.9;
const WATCHDOG = 8500;
Component({
  properties: {
    film: { type: Object, value: null },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { poster: '', clips: [], at: 0, key: '', flight: '', landing: '', paused: false, fading: false, visible: false, title: '', date: '' },
  lifetimes: {
    ready() { this.triggerEvent('ready'); },
    detached() { this._gone = true; clearTimeout(this._tick); this._sn = null; },
  },
  pageLifetimes: {
    hide() { this._hidden = true; this._pauseVideo(); },
    show() { this._hidden = false; this._last = Date.now(); },
  },
  methods: {
    noop() {},
    start(sn) {
      const { side, door } = this.data.film;
      this._sn = sn;
      this._time = 0;
      this._stall = 0;
      this._last = Date.now();
      const clips = [];
      if (door) {
        clips.push({ name: 'door', url: MEDIA + 'door-' + side + '.mp4' });
        this._placeKey();
      }
      if (side === 'A') clips.push({ name: 'light', url: MEDIA + 'light-2027.mp4' });
      clips.push({ name: 'montage', url: MEDIA + (side === 'A' ? 'shop-2027.mp4' : 'city-2026.mp4') });
      this.setData({ poster: door ? MEDIA + 'door-' + side + '.jpg' : '', clips, key: items.sprite('key'), landing: door ? MEDIA + 'key-landing-' + side + '.png' : '',
        title: side === 'A' ? '未来之灵' : '过去之灵', date: side === 'A' ? '2027 · 往前看' : '2026 · 回头看' }, () => this._step());
    },
    _placeKey() {
      const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const width = w.windowWidth, height = w.windowHeight, scale = Math.max(width / 750, height / 1624);
      // 与视频的 cover 同一个变换。第 1 秒可见的钥匙框为 (515,812)–(555,939)。
      this._target = { x: width / 2 + 160 * scale, y: height / 2 + 63.5 * scale, size: 127 * scale };
      this._from = this.data.film.from || { x: width * .85, y: height * .13 };
      if (this.data.film.from) return;
      wx.createSelectorQuery().select('.ptb-bag').boundingClientRect(r => {
        if (r && r.width) this._from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }).exec();
    },
    _fly(t) {
      const a = this._from, b = this._target, p = Math.min(1, t / .9), k = 1 - Math.pow(1 - p, 3), u = 1 - k;
      const x = a.x * u + b.x * k - 130 * u * k, y = a.y * u + b.y * k - 340 * u * k;
      const h = b.size * (.5 + .5 * p + 1.6 * Math.sin(p * Math.PI));
      this.setData({ flight: 'transform:translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) rotate(' + (k * 390) +
        'deg) scale(' + (h / 100) + ') scaleX(' + (1 - .65 * p) + ');opacity:' + Math.min(1, (1 - p) * 9) });
    },
    toggle() {
      if (this._gone || !this._sn) return;
      if (this.data.paused) this._sn.resume(); else this._sn.pause();
      this._manual = !this.data.paused;
      this.setData({ paused: this._manual });
      if (this._manual) this._pauseVideo();
    },
    // 1.06 业主:开门那段可以跳过 —— 直接收片回结局正文,配乐由宿主照常接着淡出
    skip() {
      if (this._gone || !this._sn || this._skipped) return;
      this._skipped = true;
      clearTimeout(this._tick);
      this._pauseVideo();
      if (this._manual) this._sn.resume();
      this.triggerEvent('end');
    },
    _pauseVideo() {
      if (!this._playing) return;
      this._playing = false;
      wx.createVideoContext('film' + this.data.at, this).pause();
    },
    _step() {
      if (this._gone || this._skipped) return;
      const now = Date.now(), dt = Math.min(500, now - this._last);
      this._last = now;
      if (!this._hidden) {
        const sn = this._sn, media = sn.mixTime();
        const paused = this._manual || !!(sn.held() && !sn.playing());
        if (this.data.paused !== paused) this.setData({ paused });
        if (!paused) {
          const next = media === null ? this._time + dt / 1000 : media;
          this._stall = next > this._time ? 0 : this._stall + dt;
          if (this._stall >= WATCHDOG) sn.skipMix();   // 慢网降级为静音画面，绝不补播旧配音
          this._time = Math.max(next, this._time);
          // 混音的旁白起点只约束最早入场时间。等最后一段画面播完再淡出。
          if (this._done && this._time >= this._fadeAt + 1.2) { this.triggerEvent('end'); return; }
          this._frame();
        } else this._pauseVideo();
      }
      this._tick = setTimeout(() => this._step(), this._time < 1 ? 34 : 80);
    },
    _frame() {
      const t = this._time, d = this.data, clip = d.clips[d.at];
      if (this._done && t >= this._fadeAt && !d.fading) this.setData({ fading: true });
      if (!clip || this._done || this._moving) return;
      if (clip.name === 'door' && t < .9) {
        if (!d.reducedMotion) this._fly(t);
        return;
      }
      if (d.flight) this.setData({ flight: '' });
      if (this._stall > 400) { this._pauseVideo(); return; }
      if (this._playing) return;
      this._playing = true;
      wx.createVideoContext('film' + d.at, this).play();
    },
    played(e) {
      if (Number(e.currentTarget.dataset.i) !== this.data.at || this._gone) return;
      if (this.data.paused || this._hidden) { this._playing = true; this._pauseVideo(); return; }
      const time = e.detail.currentTime;
      if (!this.data.visible && time > 0) this.setData({ visible: true });
      if (time >= 3.5 && !this.data.hideTitle && this.data.clips[this.data.at].name === 'montage') this.setData({ hideTitle: true });
    },
    advance(e) {
      const n = this.data.at;
      if (this._gone || Number(e.currentTarget.dataset.i) !== n || this._moving || this._done) return;
      if (n + 1 >= this.data.clips.length) {
        this._playing = false;
        this._done = true;
        this._fadeAt = Math.max(TEXT_AT - 1.2, this._time);
        return;
      }
      this._moving = true;
      this._playing = false;
      this.setData({ at: n + 1, visible: false, flight: '' }, () => { this._moving = false; });
    },
  },
});
