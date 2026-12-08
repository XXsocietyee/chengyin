// cy-play-companion · 陪伴角色浮卡(2026-12-07 原型 pet3d.js / character.js → 正式)。
// 静帧 + transform:待机和被戳都只动 transform(./hop.wxs,无关键帧)。
// 待机:猫眨眼 + 摇尾巴 + 右耳抖一下;大钟钟摆来回摆,时针 90s、分针 12s 空转;电表针 2.6s 来回扫。
// 说话(开心那 1.3 秒)时分针改 1.4s、电表针改 0.25s,五根均衡条才按 0.2s 错开跳。没有嘴型。
// 邮差 / 爷爷整张静帧轻微上下并点头。减少动态效果时耳、针、跳和点头都不动。
// 戳一下 → 跳(同一文件里的弹簧)+ 换开心的那张图 + 震动 + 一句短话;
// 连戳越多话越变、震得越重(原型 tap 的四档)。没有声音、没有 AI 聊天(后端通道)。
// 静帧在 OSS(info.idle / info.happy)。猫、大钟、电表的静帧分不出耳朵 / 眼睛 / 尾巴 / 钟摆 / 指针,待机改叠 ./figures.js 切好的矢量层;
// 任一张静帧加载失败 → 整只改画这组矢量(照样待机)。减少动态效果时留在静帧上。邮差和爷爷不拆。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const { pokeLine, pokeHaptic, TAP_WINDOW_MS, HAPPY_MS } = require('../../utils/play-companion.js');
const { figureUri, partUris } = require('./figures.js');
const G = require('../chapter-flip/gates.js');   // 震动节拍(原型 pet3d.js:227-231 的多段)

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    // companionOf() 的结果:{ kind, name, desc, open, first, again, lots, idle, happy };null = 这个主题没有角色
    info: { type: Object, value: null },
  },
  data: {
    line: '',
    happy: false,
    figure: false,
    figureSrc: '',
    // 每戳一下换值:WXS 读它起跳。末三位是这一下是第几连戳(1–7),高位是序号 —— 只走 change: 通道,不另设字段
    pokeKey: 0,
    // 猫 / 大钟 / 电表待机用的矢量层(figures.partUris);showParts 为假时(减少动态效果,或这种角色不需要拆层)留着整张静帧
    parts: null,
    showParts: false,
  },
  observers: {
    'show, info': function (show, info) {
      clearTimeout(this._poseTimer);
      const pose = this._partState();
      if (!show || !info) {
        this._syncParts(pose);
        return;
      }
      this._taps = 0;
      this._tapAt = 0;
      this._seq = 0;
      const figureSrc = this._figureKind === info.kind ? this.data.figureSrc : figureUri(info.kind);
      this._figureKind = info.kind;
      // 开场白(原型 greet / aiOpened);作者没写就从第一组戳台词里挑一句,不空着
      this.setData({
        line: info.open || pokeLine(info, 1, 0),
        happy: false,
        figureSrc: figureSrc,
        parts: pose.parts,
        showParts: pose.showParts,
      });
    },
    reducedMotion: function () { this._syncParts(this._partState()); },
  },
  lifetimes: {
    detached() { clearTimeout(this._poseTimer); },
  },
  methods: {
    /** 猫 / 大钟 / 电表在非减少动态效果时用矢量层待机;主题还没到或切不开就保持现状 */
    _partState() {
      const info = this.data.info;
      const kind = info && info.kind;
      const parts = (kind === 'cat' || kind === 'clock' || kind === 'meter') ? partUris(kind) : null;
      const showParts = !!(parts && this.data.reducedMotion !== true);
      return {
        parts: parts,
        showParts: showParts,
        changed: this.data.showParts !== showParts || this.data.parts !== parts,
      };
    },
    _syncParts(pose) {
      if (!pose.changed) return;
      this.setData({ parts: pose.parts, showParts: pose.showParts });
    },
    /** 手指按下角色的那一下(原型 pet3d.js:231 vibrate(6)) */
    onPress() { if (this.data.info && this.data.show) G.buzz(G.HAPTIC.press, this.data.reducedMotion); },
    /** 戳一下(按钮语义,不是滑动):1.8 秒内再戳算连戳 */
    onPoke() {
      const info = this.data.info;
      if (!info || !this.data.show) return;
      const now = Date.now();
      const n = now - (this._tapAt || 0) < TAP_WINDOW_MS ? (this._taps || 0) + 1 : 1;
      this._taps = n;
      this._tapAt = now;
      const line = pokeLine(info, n, this._seq || 0);
      if (n <= 2) this._seq = (this._seq || 0) + 1;
      // 原型:第 1 下 12、第 2 下 14、第 3 下 [8,40,8]、之后 [6,30,6,30,6]
      if (n >= 3) G.buzz(n === 3 ? G.HAPTIC.pokeLots : G.HAPTIC.pokeAway, this.data.reducedMotion);
      else motion.haptic({ reducedMotion: this.data.reducedMotion, type: pokeHaptic(n) });
      this.setData({ pokeKey: (Math.floor(this.data.pokeKey / 8) + 1) * 8 + Math.min(n, 7), happy: true, line: line || this.data.line });
      clearTimeout(this._poseTimer);
      this._poseTimer = setTimeout(() => { if (this.data.happy) this.setData({ happy: false }); }, HAPPY_MS);
    },
    /** 静帧没加载出来(还没传 OSS / 断网):这一局改画 2D 矢量角色 */
    onImgError() {
      if (!this.data.figure) this.setData({ figure: true });
    },
    onClose() { this.triggerEvent('close'); },
    noop() {},
  },
});
