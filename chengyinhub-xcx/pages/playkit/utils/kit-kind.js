// 玩法种类 → 角标(2026-12-07 原型 → 正式,原型 web/src/world/gameskin.js 的 KIND 表)。
// 六类:问答 / 推理 / 玩 / 挑战 / 运气 / 扫码。键是正式的 kit.type(playkit/index.js KIT_TYPES),
// 不是原型的 key;问答 qa 的拍照模式(shot)归「挑战」,与原型 qaShot 同。
// 只决定角标画哪个图形,不碰任何判定。

const KIND_OF_TYPE = {};
[
  ['qa', 'qa musiccorner hangman branch accusation blindtaste'],
  ['reason', 'sort match classify barter compare'],
  ['play', 'estimate pricepair hidden predict random profile note mixer objectcard bingo album diyname silentorder timewindow'],
  ['challenge', 'steps walk reaction ballshake quiethold compass shout countdown stopwatch photocheck journeycheck typein dailysign slowtask'],
  ['luck', 'coinflip diceroll'],
  ['scan', 'scan'],
].forEach(([kind, list]) => list.split(' ').forEach((t) => { KIND_OF_TYPE[t] = kind; }));

const KIND_LABEL = { qa: '问答', reason: '推理', play: '玩一玩', challenge: '挑战', luck: '运气', scan: '扫码' };

/** kit({ type, mode }) → 六类之一;认不出的落到 play(与原型 kindOf 同口径) */
function kindOf(kit) {
  const type = String((kit && kit.type) || '').toLowerCase();
  if (type === 'qa' && String((kit && kit.mode) || '').toLowerCase() === 'shot') return 'challenge';
  return KIND_OF_TYPE[type] || 'play';
}

module.exports = { KIND_OF_TYPE, KIND_LABEL, kindOf };
