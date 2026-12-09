// 「答对记号」单项皮肤(编辑器 theme-look-editor 的 答对记号:流星 / 印章 / 雨滴 / 电线 → look_json.answer,themeLook.skinOf(look, 'answer'))。
// 玩家页根上的 lookClass 里带 look-answer--<外观>(theme-look.js lookClass,只在作者单独选了才有);
// 选项前那个记号(圆环 / 方印 / 小方块 / 字母序号盒)默认跟主题外观走(台面 .gk-look--* 给变量),
// 作者单独选了就由这里在玩法根上挂 gk-ans--<外观>,gk-kit.wxss 按它把记号那一组变量换掉。按 look_json 走,不认主题 id。
const { answerClassOf, lookClassOfHost } = require('./gk-look-host.js');

// ★ 只导出 Behavior 本身(真机上它是字符串标识,不能再往上挂属性);纯函数在 gk-look-host.js
module.exports = Behavior({
  data: { gkAns: '' },
  lifetimes: {
    attached() {
      const cls = answerClassOf(lookClassOfHost(this));
      if (cls !== this.data.gkAns) this.setData({ gkAns: cls });
    },
  },
});
