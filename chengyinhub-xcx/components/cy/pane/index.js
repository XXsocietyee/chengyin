// cy-pane:弹层里「会被换掉的那块内容」的容器(业主 2026-12-05 弹层高度跟内容走)。
// 放在 cy-sheet / cy-modal 里,包住随页签 / 步骤切换的内容;页签栏、固定按钮留在外面。
// 弹层收到 contentWillChange(dir) 时调这里的 play(dir):新内容从方向一侧滑入并淡入(只动 transform / opacity,
// 与高度同一根弹簧,见 utils/wxs/fit.wxs);减动效下只做 150ms 淡入。宿主也可以自己 selectComponent 后调 play。
// properties:distance=横向滑入距离(px,默认 28)
const reducedMotionBehavior = require('../../../behaviors/reduced-motion.js');
const { childRelations } = require('../../../behaviors/content-fit.js');

Component({
  behaviors: [reducedMotionBehavior],
  relations: childRelations(),
  properties: {
    distance: { type: Number, value: 28 },
  },
  data: { _cmd: '' },
  methods: {
    /** dir:1 = 去后面的页签(内容从右侧进),-1 = 回前面(从左侧进),0 = 原地淡入 */
    play(dir) {
      const d = dir > 0 ? 1 : (dir < 0 ? -1 : 0);
      this._seq = (this._seq || 0) + 1;
      this.setData({ _cmd: this._seq + ':' + d });
    },
  },
});
