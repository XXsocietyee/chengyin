// 回执判定的兜底(车道 VERDICT,2026-12-10)。
//
// 原型(web/src/world/games.js gameApi):每一次判对 / 判错,卡里都追加一行 .gres —— 点阵 ✓ / ✗ + 一句,卡一直在。
// 小程序各玩法自己画这一行,但只在「这一下是我自己交的」时才画;回执到了而玩法没画(不是它交的、重建时丢了状态),
// 屏上就和开局一模一样(业主 12-09:对错没有任何反馈)。
// 这里只做一件事:盯着 kit 上服务端写回来的判定字段,看出「刚判对 / 刚判错」那一下,交给台面;
// 台面等一拍,玩法自己画了(有判定记号或结果行)就什么都不做,没画才补一行。对错只来自回执,这里不判题。
//
// 只给名单里的玩法兜底:它们自己的判定都带判定记号或 gres,台面认得出「已经画了」。
// 就地写一句、不带记号的那几种(指认 / 时间轴对照 / 拍照审核 / 输入挑战)和没有对错的玩法不在名单里。
const FALLBACK = {
  hangman: { bad: true },                 // 判对它自己收起成答案 + ✓
  estimate: { ok: true, bad: true },
  pricepair: { ok: true, bad: true },
  hidden: { ok: true },                   // 原型点错只是一个圈淡掉,不出 ✗
  reaction: { ok: true, bad: true },
  ballshake: { ok: true },
  quiethold: { ok: true, bad: true },
  shout: { ok: true },
  stopwatch: { ok: true, bad: true },
  blindtaste: { ok: true, bad: true },
};
/* 原型里固定的那一句(games.js KIT.* 的 api.ok / api.bad);带实测数字的(最快几毫秒、差几秒)这里没有,只出记号 */
const OK_LINE = {
  pricepair: () => '就是这里',
  hidden: () => '找到了',
  quiethold: () => '够安静',
  shout: () => '够响！',
  ballshake: (kit) => (Number(kit.goal) > 0 ? '撞够了 ' + Number(kit.goal) + ' 次' : ''),
};
const BAD_LINE = { pricepair: '不是这一张', blindtaste: '不是这一种' };

function passedOf(kit) { return kit.passed === true || kit.solved === true; }

/** kit → 只留判定用得上的几样;不在场(没开 / 没有 type)⇒ null */
function snap(show, kit) {
  if (!show || !kit || typeof kit !== 'object' || !kit.type || kit.terminal) return null;
  return {
    key: String(kit.type) + '#' + String(kit.sessionId == null ? '' : kit.sessionId) + '#' + String(kit.nodeId == null ? '' : kit.nodeId),
    type: String(kit.type),
    ok: passedOf(kit),
    seq: Number(kit.failureSeq) || 0,
    att: Number(kit.attempts) || 0,
  };
}

/** 前后两次快照 → 刚发生的判定:{ ok } 或 null。第一次见到 / 换了一局不算(重进看到的是旧结果,不是刚判的)。 */
function signal(prev, cur) {
  if (!prev || !cur || prev.key !== cur.key) return null;
  const rule = FALLBACK[cur.type];
  if (!rule) return null;
  if (cur.ok && !prev.ok) return rule.ok ? { ok: true } : null;
  if (!cur.ok && (cur.seq > prev.seq || cur.att > prev.att)) return rule.bad ? { ok: false } : null;
  return null;
}

function lineOf(kit, ok) {
  const type = String(kit.type);
  if (ok) return OK_LINE[type] ? String(OK_LINE[type](kit) || '') : '';
  return String(BAD_LINE[type] || kit.wrongFeedback || kit.lastFeedback || kit.feedback || '');
}

/** 分发器在 kit 变化时调:看出刚判的那一下就交给这张卡的台面(台面自己决定补不补) */
function watch(host, show, kit) {
  if (!host) return null;
  const prev = host._rcptSnap || null;
  const cur = snap(show, kit);
  host._rcptSnap = cur;
  const sig = signal(prev, cur);
  if (!sig) return null;
  const stage = host._pkStage;
  const out = { ok: sig.ok, text: lineOf(kit, sig.ok) };
  if (stage && typeof stage.receipt === 'function') stage.receipt(out.ok, out.text);
  return out;
}

module.exports = { watch, snap, signal, lineOf, FALLBACK };
