// 题里的震动名变成声音，只在这一处。题 → 壳 → 总控 onFeel（掷骰的站）或者故事页 onQuizFeel（页面根上那个壳），两边都送到 hear。
// 开了掷骰、分包到了，故事页才 into；没开的主题这个文件和 core/sound.js 都不取。
const sound = require('../core/sound.js');

const NAME = { touch: 'touch', press: 'touch', next: 'touch', snap: 'snap', burn: 'snap', drag: 'drag', right: 'right', wrong: 'wrong', seam: 'wrong' };   // seam：排序裂开就是错了，捋到底那个 wrong 带 quiet，不响第二次
let page = null, host = null;
let key = '', run = 0, got = false, slip = false;   // 这一局连着答对几站；这一站听到「对」没有、错过没有

/** 换了主题、换了一局、换了外观，都从头数 */
const keyOf = (p) => [p.data.topicId, (p._routeState || {}).sessionId, p.data.dice.look].join('|');

function into(p) {
  if (page === p) return;
  left(page);
  page = p; key = ''; p._quizSound = module.exports;   // 故事页拿它送名字、收尾；没有就是没声音
  host = { on: () => !p._themeHidden && p.data.themeBgmOn !== false, look: () => p.data.dice.look, soft: () => !!(p._storyNarration && p._storyNarration.playing()) };
  const flip = p.toggleSound;
  if (flip && !flip.sound) {   // 关「音频」那一下，正在响的也停
    p.toggleSound = function () { flip.apply(this, arguments); if (page === p) sound.mute(p.data.themeBgmOn === false); };
    p.toggleSound.sound = true;
  }
  sound.join(host);
}
/** 离开游玩页：声音整个关掉 */
function left(p) {
  if (!p || page !== p) return;
  sound.free(host);
  p._quizSound = page = host = null;
}

function hear(e) {
  const { name, quiet } = e || {};
  if (!page || quiet) return;
  const k = keyOf(page);
  if (k !== key) { key = k; run = 0; got = slip = false; }
  if (name === 'end') {                                          // 整道题演完：对过的才算一站，剧情选择没有对错，不算
    sound.play(slip ? 'done2' : 'done');
    if (got) run += 1;
    got = slip = false;
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(NAME, name)) return;
  const n = NAME[name];
  if (n === 'wrong') { run = 0; slip = true; }
  if (n === 'right') { got = true; sound.play(n, { step: run }); } else sound.play(n);
}

module.exports = { into, left, hear };
