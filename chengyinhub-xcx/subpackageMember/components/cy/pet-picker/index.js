const { PETS, indexOf, still } = require('./pets.js');
const { createPlayer } = require('./player.js');

const LIST = PETS.map((p) => ({ id: p.id, name: p.name, still: still(p.id) }));

Component({
  options: { multipleSlots: true },
  properties: {
    show: { type: Boolean, value: false },
    pet: { type: String, value: 'peng' },   // 正在用的
    reduced: { type: Boolean, value: false },
  },
  data: { pets: [], at: 0, using: 0, live: false, cmd: '' },
  observers: {
    pet(id) { this.setData({ using: indexOf(id) }); },
    show(on) { if (on) this.open(); else this.stop(); },
  },
  lifetimes: { detached() { this.stop(); } },
  pageLifetimes: {
    hide() { this.stop(); },
    show() { if (this.data.show) this.start(false); },
  },
  methods: {
    open() {
      const at = indexOf(this.data.pet);
      this._n = 0;
      // 图到打开时才给，个人页首屏不多取
      this.setData({ pets: LIST, at, live: false }, () => {
        this.place();
        this.start(false);
      });
    },
    // 不滑，直接摆好
    place() {
      this._n += 1;
      this.setData({ cmd: this.data.at + ':set:' + this._n });
    },
    // 面板是打开后才挂上去的，画布可能要等一两拍
    start(hello, left = 20) {
      if (this.data.reduced || !this.data.show) return;
      if (this._player) { this._player.show(PETS[this.data.at].id, hello); return; }
      this.createSelectorQuery().select('.pp__cv').fields({ node: true, size: true }).exec((r) => {
        if (!this.data.show || this._player) return;
        const hit = r && r[0];
        if (!hit || !hit.node || !hit.width) {
          if (left) this._wait = setTimeout(() => this.start(hello, left - 1), 50);
          return;
        }
        this.place();
        const cv = hit.node;
        const dpr = Math.min(3, (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2);
        cv.width = Math.round(hit.width * dpr);
        cv.height = Math.round(hit.height * dpr);
        this._player = createPlayer({
          ctx: cv.getContext('2d'), w: cv.width, h: cv.height,
          raf: (f) => cv.requestAnimationFrame(f), caf: (id) => cv.cancelAnimationFrame(id), now: Date.now,
          load: (url) => new Promise((ok, no) => { const im = cv.createImage(); im.onload = () => ok(im); im.onerror = no; im.src = url; }),
          onLive: (live) => { if (this.data.live !== live) this.setData({ live }); },
        });
        this._player.show(PETS[this.data.at].id, hello);
      });
    },
    stop() {
      clearTimeout(this._wait);
      if (this._player) this._player.stop();
      this._player = null;
    },
    onDrag() { if (this._player) this._player.stop(); },
    onSettle(e) { this.turnTo(e.at); },
    onTap(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (i === this.data.at) { if (this._player) this._player.poke(); return; }
      if (this._player) this._player.stop();
      this._n += 1;
      this.setData({ cmd: i + ':' + this._n });
      this.turnTo(i);
    },
    // 换到中间：等它站定再高兴一下
    turnTo(at) {
      const moved = at !== this.data.at;
      this.setData({ at });
      clearTimeout(this._wait);
      this._wait = setTimeout(() => this.start(moved), this.data.reduced ? 0 : 330);
    },
    onOk() {
      if (this.data.at === this.data.using) return;
      this.triggerEvent('choose', { pet: PETS[this.data.at].id });
    },
    onClose() { this.triggerEvent('close'); },
  },
});
