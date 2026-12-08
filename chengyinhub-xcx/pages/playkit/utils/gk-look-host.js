// 从玩法组件往上找玩家页的外观类,并读出「答对记号」单项皮肤。纯函数,没有 Behavior:
// 真机上 Behavior() 返回的是一个字符串标识,往它身上挂导出会在严格模式下抛错、整个组件加载不出来,所以这些函数单独放一个文件。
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

module.exports = { answerClassOf, lookClassOfHost };
