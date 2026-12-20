// cy-playkit-musiccorner · 治愈音乐角(Figma v5.1,node 47:289)
//
// 组件不持有 InnerAudioContext:音频要跨弹窗生命周期继续播(用户可能收起面板继续走路),
// 播放器归页面,组件只把"播/停"意图往上抛,并按 position/duration 画进度。
// 2026-12-08 原型 music.js musicPlayer:46 根条,高 = (22 + |sin(i·.5 + r·2)|·50 + r·28)% × 44px(原来是旧稿的 17 根)。
// 种子固定 —— 波形不表示真实响度,只要每次重渲染都一样、不抖;高度换成 rpx(44px = 85rpx)。与听歌识曲(playkit-qa)同一条公式。
const BAR_HEIGHTS = (function () {
  let seed = 11;
  const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const out = [];
  for (let i = 0; i < 46; i++) { const pct = Math.min(100, 22 + Math.abs(Math.sin(i * 0.5 + r() * 2)) * 50 + r() * 28); out.push(Math.round(85 * pct / 100)); }
  return out;
}());
const DEFAULT_HINT = '按下播放就可以继续；音乐会一直陪你走到下一站。';   // 原型 KIT.musiccorner 的 .sub.c,逐字

/** 玩家页根上的 lookClass(look--stardust … look-palette--blue)→ gk-look--* gk-pal--*(style/gk-looks.wxss 认;与台面 play-stage 同一套写法)。
 *  音乐角内嵌时不套台面,卡面自己画,所以自己带这两个类;没有外观(编辑页试玩 / 老主题)= 空,落回故事流给的那张卡。 */
function gkLookClass(lookClass) {
  const s = ' ' + String(lookClass || '') + ' ';
  const look = /\slook--([a-z]+)\s/.exec(s);
  if (!look) return '';
  const pal = /\slook-palette--([a-z]+)\s/.exec(s);
  return 'gk-look--' + look[1] + ' gk-pal--' + (pal ? pal[1] : 'default');
}

/** 纯函数:秒 → M:SS(歌曲长度不会到小时) */
function formatTime(seconds) {
  const total = seconds > 0 ? Math.floor(seconds) : 0;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + (s < 10 ? '0' + s : String(s));
}

/** 纯函数:播放进度 → 点亮几根波形条。0 时一根不亮,播完全亮。 */
function litBarCount(position, duration, barCount) {
  if (!(duration > 0) || !(position > 0)) return 0;
  const ratio = Math.min(1, position / duration);
  return Math.round(ratio * barCount);
}

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { lookClassOfHost } = require('../../utils/gk-look-host.js');
// 2026-08-27 触感:落在播放/暂停开关上,light 档(会被反复切换,重了变吵)。
Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    inline: { type: Boolean, value: false }, // 故事流内嵌:不出半屏,原位渲染
    show:      { type: Boolean, value: false },
    eyebrow:   { type: String,  value: '治愈音乐角' },
    arrived:   { type: Boolean, value: false },
    title:     { type: String,  value: '' },
    trackName: { type: String,  value: '店主的歌单' },
    duration:  { type: Number,  value: 0 },   // 秒
    position:  { type: Number,  value: 0 },   // 秒
    playing:   { type: Boolean, value: false },
    hint:      { type: String,  value: '' },   // 2026-12-08 起不显示:说明句照原型写死(defaultHint);属性留着,分发器还在绑
  },
  data: {
    bars: BAR_HEIGHTS,
    litBars: 0,
    canGo: false,   // 原型 KIT.musiccorner:按过一次播放,「继续」才亮
    timeCur: '0:00',
    timeTot: '',
    gkLook: '',     // 内嵌时的外观类(逐外观卡面);半屏不带
    defaultHint: DEFAULT_HINT,
  },
  lifetimes: {
    attached() {
      const cls = this.data.inline ? gkLookClass(lookClassOfHost(this)) : '';
      /* Skyline(this.renderer):外观卡多挂 mc--sky,换掉 Skyline 画不了的装饰(index.wxss 末尾);WebView 不挂 */
      const v = cls && this.renderer === 'skyline' ? cls + ' mc--sky' : cls;
      if (v !== this.data.gkLook) this.setData({ gkLook: v });
    },
  },
  observers: {
    /* 重进时已经在播 / 播过一段:「继续」直接是亮的(只写 canGo,不回写被监听的字段) */
    'playing, position, show': function (playing, position) { if (!this.data.canGo && (playing || position > 0)) this.setData({ canGo: true }); },
    'position, duration': function (position, duration) {
      this.setData({
        litBars: litBarCount(position, duration, BAR_HEIGHTS.length),
        timeCur: position > 0 ? formatTime(position) : '0:00',
        timeTot: duration > 0 ? formatTime(duration) : '',
      });
    },
  },
  methods: {
    _formatTime: formatTime,       // 纯算法出口,供单测
    _litBarCount: litBarCount,
    _gkLookClass: gkLookClass,

    onToggle() {
      // 播放/暂停是开关型动作:轻一档就够,重了会在连续切换时变吵
      // 原型 onPlay:按下播放那一下就放行(不等音频真的出声 —— 加载失败也不能把人卡在这一站)
      if (!this.data.canGo) this.setData({ canGo: true });
      this.triggerEvent('toggle', { playing: !this.data.playing });
    },
    onGo() { if (this.data.canGo) this.onClose(); },
    onClose() { this.triggerEvent('close'); },
  },
});
