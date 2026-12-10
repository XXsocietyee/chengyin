// 回执判定的兜底(车道 VERDICT 2026-12-10,docs/handoff/proto-parity-1208/VERDICT.md S2)。
// 原型 gameApi 每次判对 / 判错都在卡里追加 ✓ / ✗ + 一句;这边各玩法只在自己交的那一下才画。
// 这里盯 kit 上服务端写回的判定字段,看出「刚判」的那一下交给台面;台面见玩法没画才补一行。不判题。
// 只给自己的判定都带记号 / gres 的玩法兜底(台面认得出「已经画了」)。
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
/* 原型固定句(games.js KIT.*);带实测数字的只出记号 */
const OK_LINE = {
  pricepair: () => '就是这里',
  hidden: () => '找到了',
  quiethold: () => '够安静',
  shout: () => '够响！',
  ballshake: (kit) => (Number(kit.goal) > 0 ? '撞够了 ' + Number(kit.goal) + ' 次' : ''),
};
const BAD_LINE = { pricepair: '不是这一张', blindtaste: '不是这一种' };

function passedOf(kit) { return kit.passed === true || kit.solved === true; }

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

/** 任何玩法「刚判」的那一下(不看兜底名单):给台面补波 + 圈 + 色差用(VERDICT 1210-7)。第一次见到、换了一局不算 */
function judged(prev, cur) {
  if (!prev || !cur || prev.key !== cur.key) return null;
  if (cur.ok && !prev.ok) return { ok: true };
  if (!cur.ok && (cur.seq > prev.seq || cur.att > prev.att)) return { ok: false };
  return null;
}

/** 前后快照 → { ok } / null;第一次见到、换了一局不算 */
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

/** 分发器在 kit 变化时调 */
function watch(host, show, kit) {
  if (!host) return null;
  const prev = host._rcptSnap || null;
  const cur = snap(show, kit);
  host._rcptSnap = cur;
  const stage = host._pkStage;
  // 原型 gameApi.ok / bad 每一下都过 ditherWave:玩法只在自己交的那一下扫,回执别处来的(重进 / 预览 / 别的路径)这里补
  const j = judged(prev, cur);
  if (j && stage && typeof stage.judged === 'function') stage.judged(j.ok);
  const sig = signal(prev, cur);
  if (!sig) return null;
  const out = { ok: sig.ok, text: lineOf(kit, sig.ok) };
  if (stage && typeof stage.receipt === 'function') stage.receipt(out.ok, out.text);
  return out;
}

module.exports = { watch, snap, signal, judged, lineOf, FALLBACK };
