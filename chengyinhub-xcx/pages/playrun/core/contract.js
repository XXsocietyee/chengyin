// 掷骰合同在小程序这边的唯一翻译处：路径、参数、怎么认「这一步做成了」、错误码。
// 合同 contract/dice-run/README.md 改了，只改这里。
const STATE = '/api/play/check/run/state';

const allHeals = (run) => run.heals.hp + run.heals.sta;
// 每一站各存一份判题进度（judges，支线是 "0"），来回做序号才接得上；judge 只是最近判的那一站
const judgeSeq = (run, stop) => {
  const one = (run.judges && run.judges[stop]) || (run.judge && run.judge.stop === stop ? run.judge : null);
  return one ? one.seq : 0;
};
// 同一站可能有两件：答对送的，和宠物模式里问话送的（from 是 ask）
const itemAt = (run, stop, from) => (run.items || []).find((i) => i.stop === stop && (i.from || '') === (from || ''));
// 再掷：交这一颗已经再掷过几次，连点、重发都只算一次。旧后端没有 rerolls，照旧写法
const again = (run, at, seq) => ((run[at] || {}).rerolls === undefined ? { at } : { at, seq: seq === undefined ? run[at].rerolls : seq });
// 补点和认了只针对当前这一掷，旧服务器没有再掷次数时保留原参数。
const decision = (run, at) => (run && run[at] && run[at].rerolls != null ? { at, rerolls: run[at].rerolls } : { at });
// 支线的提示看过几条就是几，不花幸运；主线的看 swaps
const hintSeq = (run, stop) => (stop === 0 ? ((run.side || {}).hints || []).length : run.swaps || 0);

// params(run, ...参数) → 要交的字段；landed(run, 交过的字段) → 服务器上这一步到底做成没有
// again：断网没做成时，等玩家再扔一次，不替他补交
const ACTIONS = {
  start: { url: '/api/play/check/run/start', again: true, params: (run, pet) => ({ pet }), landed: (run) => !!run.start },
  points: { url: '/api/play/check/run/points', params: (run, { hp, sta, luck }) => ({ hp, sta, luck }), landed: (run) => !!run.stat },
  roll: { url: '/api/play/check/run/roll', again: true, params: (run, at) => ({ at }), landed: (run, p) => !!run[p.at] },
  reroll: { url: '/api/play/check/run/reroll', again: true, params: again, landed: (run, p) => !!run[p.at] && (p.seq === undefined ? !!run[p.at].rerolled : run[p.at].rerolls > p.seq) },
  // 补一点：花 1 点幸运，这一颗合计 +1。seq 只在这一颗里数，再掷以后从 0 数
  nudge: { url: '/api/play/check/run/nudge', again: true, params: (run, at, seq) => ({ ...decision(run, at), seq: seq === undefined ? (run[at] || {}).nudges || 0 : seq }), landed: (run, p) => !!run[p.at] && run[p.at].nudges > p.seq },
  accept: { url: '/api/play/check/run/accept', params: decision, landed: (run, p) => !!(run[p.at] && run[p.at].final) },
  heal: {
    url: '/api/play/check/run/heal',
    // ball：1 摇满的，2 摇不了、点按钮的
    params: (run, what, seq, ball) => ({ what, seq: seq !== undefined ? seq : what === 'all' ? allHeals(run) : run.heals[what], ...(ball ? { ball } : {}) }),
    landed: (run, p) => (p.what === 'all' ? allHeals(run) : run.heals[p.what]) > p.seq,
  },
  deed: { url: '/api/play/check/run/deed', params: (run, stop) => ({ stop }), landed: (run, p) => run.deeds.includes(p.stop) },
  // 摸一件：花 1 点幸运，每站一次
  touch: { url: '/api/play/check/run/touch', params: (run, stop) => ({ stop }), landed: (run, p) => (run.touched || []).some((t) => t.stop === p.stop) },
  // 宠物路上挖到的零件进背包：是哪件由服务器按这一站的配置定，每站一件，重发不多给
  take: { url: '/api/play/check/run/take', params: (run, stop) => ({ stop }), landed: (run, p) => (run.items || []).some((i) => i.from === 'part' && i.stop === p.stop) },
  side: {
    url: '/api/play/check/run/side',
    params: (run, payload) => ({ seq: run.side.tries, payload: JSON.stringify(payload) }),
    landed: (run, p) => !!run.side && run.side.tries > p.seq,
  },
  check: {
    url: '/api/play/check/run/check',
    params: (run, stop, payload) => ({ stop, seq: judgeSeq(run, stop), payload: JSON.stringify(payload) }),
    landed: (run, p) => judgeSeq(run, p.stop) > p.seq,
  },
  hint: {
    url: '/api/play/check/run/hint',
    params: (run, stop) => ({ stop, seq: hintSeq(run, stop) }),
    landed: (run, p) => hintSeq(run, p.stop) > p.seq,
  },
  item: {
    url: '/api/play/check/run/item',
    params: (run, what, stop, from) => ({ do: what, stop, ...(from ? { from } : {}) }),
    landed: (run, p) => {
      const it = itemAt(run, p.stop, p.from);
      return p.do === 'take' ? !!it && it.in === 'bag' : !it;
    },
  },
  // 问了一句：服务器不说哪一句带东西，断网后没看见东西就再问一次，不会多给
  ask: {
    url: '/api/play/check/run/ask',
    params: (run, stop, i) => ({ stop, i }),
    landed: (run, p) => !!itemAt(run, p.stop, 'ask'),
  },
};

const WHY = { DR_LOGIN: 'login', DR_NEED_UPDATE: 'update', DR_OFF: 'off', DR_CONFLICT: 'conflict' };

// 一份回应是什么意思：ok | unsent 证明没送到 | unknown 不知道做成没有 | 其余同 run-api 的 why
// 故事页的 req 从不 reject：断网回 {netFail}，HTTP 非 200 回 {httpFail, upstreamCode}
function verdict(body) {
  if (!body) return 'unknown';
  const code = Number(body.code);
  if (code === 200) return body.data ? 'ok' : 'unknown';
  if (code === 401 || Number(body.upstreamCode) === 401) return 'login';
  if (body.errorCode) return WHY[body.errorCode] || 'refused';
  if (body.intentNotExecuted) return 'unsent';
  if (body.httpFail) {
    const up = Number(body.upstreamCode);
    return up >= 400 && up < 500 && up !== 408 ? 'refused' : 'unknown';
  }
  return code >= 400 && code < 500 ? 'refused' : 'unknown';
}

// a 比手上的 b 旧：同一局版本更小，或者已经开了局却收到「还没开局」
function isStale(a, b) {
  if (!b || !b.enabled || !a.enabled) return false;
  if (b.sessionId && !a.sessionId) return true;
  return a.sessionId === b.sessionId && a.stateVersion < b.stateVersion;
}

module.exports = { STATE, ACTIONS, WHY, verdict, isStale };
