'use strict';
// 停稳以后，画布里的字换成系统的字：屏幕多清楚，字就多清楚。竹简、排序、连线、分类共用；圆形句号自己有一份。
//   put(字, 摆好了叫谁)  字 = [{ t, x 左边, y 基线, z 字号, f 字体, w 字重, c 颜色, a 不透明度, r 转多少弧度, at:[x, y] 绕哪转 }]，都是整屏的页面像素
//   lift()               画布已经把字画回去了，这里收走
// 画布按基线写字，页面按行高摆字，中间差多少看字体，还会取整：先照真的字号摆一个字量一次。量不出来就不换，字一直留在画布里。
const feet = new Map();   // 字体、字重、字号 → 基线离这一行的顶多少像素
const px = (v) => `${Math.round(v * 100) / 100}px`;
const type = (l) => `font-family:${l.f};font-weight:${l.w};font-size:${px(l.z)};line-height:${px(l.z * 1.4)}`;
// 页面的字只落在整像素上，零头用 transform 补：不补的话，换的那一下字会上下跳一点
function css(l, foot) {
  const x = Math.floor(l.x);
  const at = l.y - foot;
  const y = Math.floor(at);
  const turn = Math.abs(l.r || 0) > 1e-4;
  return `left:${x}px;top:${y}px;${type(l)};color:${l.c}${l.a < 1 ? `;opacity:${l.a.toFixed(3)}` : ''}`
    + `${turn ? `;transform-origin:${px(l.at[0] - l.x)} ${px(l.at[1] - at)}` : ''};transform:translate(${px(l.x - x)},${px(at - y)})${turn ? ` rotate(${l.r.toFixed(5)}rad)` : ''}`;
}

Component({
  options: { virtualHost: true },
  data: { on: false, lines: [], face: '' },
  lifetimes: { detached() { this.job = null; } },
  methods: {
    put(lines, then) {
      if (this.job || !lines || !lines.length) return;
      const job = this.job = {};
      const types = lines.map(type).filter((f, i, a) => a.indexOf(f) === i);
      const next = () => {
        if (this.job !== job) return;
        const f = types.find((x) => !feet.has(x));
        if (f) { this.measure(f, next); return; }
        if (types.some((x) => feet.get(x) === null)) return;
        this.setData({ on: true, face: '', lines: lines.map((l, k) => ({ k, t: l.t, css: css(l, feet.get(type(l))) })) }, () => { if (this.job === job) { job.on = true; then(); } });
      };
      next();
    },
    lift() {
      if (!this.job) return;
      this.job = null;
      if (this.data.on || this.data.face) this.setData({ on: false, face: '' });
    },
    /** 字已经由这里写着：画布这一格不要再写 */
    has() { return !!this.job && !!this.job.on; },
    measure(f, next) {
      this.setData({ face: f }, () => {
        this.createSelectorQuery().select('.qw__em').boundingClientRect().select('.qw__foot').boundingClientRect().exec((r) => {
          const [a, b] = r || [];
          const v = a && b && a.height ? b.top + b.height - a.top : 0;
          feet.set(f, v && v > a.height * 0.5 && v < a.height ? v : null);
          next();
        });
      });
    },
  },
});
