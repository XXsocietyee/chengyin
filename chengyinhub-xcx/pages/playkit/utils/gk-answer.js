// 「答对记号」单项皮肤(编辑器 theme-look-editor 的 答对记号:流星 / 印章 / 雨滴 / 电线 → look_json.answer,themeLook.skinOf(look, 'answer'))。
// 玩家页根上的 lookClass 里带 look-answer--<外观>(theme-look.js lookClass,只在作者单独选了才有);
// 选项前那个记号(圆环 / 方印 / 小方块 / 字母序号盒)默认跟主题外观走(台面 .gk-look--* 给变量),
// 作者单独选了就由这里在玩法根上挂 gk-ans--<外观>,gk-kit.wxss 按它把记号那一组变量换掉。按 look_json 走,不认主题 id。
const STYLES = { stardust: 1, paper: 1, survival: 1, cyber: 1 };

/** lookClass 字符串 → 'gk-ans--paper' | ''(没单独选 / 认不出 = 空,记号跟外观) */
function answerClassOf(lookClass) {
  const m = /(?:^|\s)look-answer--([a-z]+)(?:\s|$)/.exec(String(lookClass || ''));
  return m && STYLES[m[1]] ? 'gk-ans--' + m[1] : '';
}

/** 沿宿主往上找玩家页的 lookClass(玩法 → cy-playkit → 页面,最多五层) */
function lookClassOfHost(comp) {
  let owner = comp;
  for (let i = 0; i < 5; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) return '';
    if (typeof owner.data.lookClass === 'string') return owner.data.lookClass;
  }
  return '';
}

const behavior = Behavior({
  data: { gkAns: '' },
  lifetimes: {
    attached() {
      const cls = answerClassOf(lookClassOfHost(this));
      if (cls !== this.data.gkAns) this.setData({ gkAns: cls });
    },
  },
});

module.exports = behavior;
module.exports.answerClassOf = answerClassOf;
module.exports.lookClassOfHost = lookClassOfHost;
