'use strict';
/* cy-walk-player 的形态机(2026-12-14 业主:边走边听「先下滑成圆,再变成播放器」)。纯函数,单测直接跑。
 *
 * 形态 stage:
 *   pill   屏底居中的胶囊(图标 +「边走边听」)
 *   drop   胶囊往下滑一截,字先淡掉
 *   dot    在下滑的位置收成一个圆
 *   mini   右下角的圆钮(没有旁白时往下读收起的样子,点开边走边听)
 *   player 右下角的播放器(透明玻璃 + 水面 + 播放 / 暂停)
 * 去向:旁白在手上(在念或暂停着)= player;否则往下读 = mini,其余 = pill。 */
const T = {
  DROP: 240,     // 下滑,字淡出
  DOT: 320,      // 收成圆
  BACK: 400,     // 播放器回到屏底中间的圆
  DWELL: 2100,   // 胶囊滑上来(.7s)再留 1.4 秒让人读到「边走边听」,才开始变
  LINGER: 1500,  // 一段念完到下一段开始之间不来回变
};

function target(p) {
  if (p && p.held) return 'player';
  return p && p.min ? 'mini' : 'pill';
}

/** 从 from 走到 to 依次经过的形态;ms = 进了这一形态之后等多久再走下一步。 */
function path(from, to) {
  if (from === to) return [];
  const last = { stage: to, ms: 0 };
  if (to === 'player' && from === 'pill') return [{ stage: 'drop', ms: T.DROP }, { stage: 'dot', ms: T.DOT }, last];
  if (to === 'player' && from === 'drop') return [{ stage: 'dot', ms: T.DOT }, last];
  if (to === 'pill' && from === 'player') return [{ stage: 'dot', ms: T.BACK }, last];
  return [last];
}

/** 点一下发什么:正在变成 / 已经是播放器 = toggle(暂停 ⇄ 继续),其余 = open(打开边走边听)。 */
function tapEvent(stage, held) {
  return stage === 'player' || (held && (stage === 'drop' || stage === 'dot')) ? 'toggle' : 'open';
}

module.exports = { T, target, path, tapEvent };
