// 掷骰一局的请求。合同：contract/dice-run/README.md。点数、输赢、三项数值只认服务器。
// createRunApi({ send, topicId, activityId, sessionId, onRun, slow })
//   send(url, method, data) → Promise<回应体>，用故事页现有的请求函数
// 每个动作回：
//   { ok: true, run }
//   { ok: false, why, run, msg }   why：
//     slow     太久没回来：骰子停回手里，可以再扔，服务器认得，不会掷两次
//     net      断网，这一步也确实没做成
//     conflict 两边同时改了，已经重新读过，照 run 重新决定
//     login / update / off / refused
const BASE = '/api/play/check/run/';

// 逐项判题的序号每一站各记一份（judges，支线是 "0"），来回做才接得上
const judgeSeq = (run, stop) => ((run.judges || {})[stop] || (run.judge && run.judge.stop === stop ? run.judge : { seq: 0 })).seq;

// 回应丢了以后重读一局，看这一步到底做成没有
const LANDED = {
  start: (run) => !!run.start,
  points: (run) => !!run.stat,
  roll: (run, p) => !!run[p.at],
  reroll: (run, p) => !!(run[p.at] && run[p.at].rerolled),
  accept: (run, p) => !!(run[p.at] && run[p.at].final),
  heal: (run, p) => (p.what === 'all' ? run.heals.hp + run.heals.sta : run.heals[p.what]) > p.seq,
  deed: (run, p) => run.deeds.includes(p.stop),
  side: (run, p) => !!run.side && run.side.tries > p.seq,
  check: (run, p) => judgeSeq(run, p.stop) > p.seq,
  hint: (run, p) => run.swaps > p.seq,
  item: (run, p) => {
    const it = run.items.find((i) => i.stop === p.stop);
    return p.do === 'take' ? !!it && it.in === 'bag' : !it;
  },
};

const WHY = { DR_LOGIN: 'login', DR_NEED_UPDATE: 'update', DR_OFF: 'off', DR_CONFLICT: 'conflict' };

// 现有请求函数遇到非 200 有时走 reject，回应体在 err.data 里；两种都收
function bodyOf(err) {
  if (err && err.errorCode) return err;
  if (err && err.data && err.data.errorCode) return err.data;
  return null;
}

function createRunApi({ send, topicId, activityId, sessionId, onRun, slow = 8000 }) {
  let run = null;
  let session = sessionId || '';
  const flying = new Map();

  const common = () => {
    const p = { topicId };
    if (activityId) p.activityId = activityId;
    if (session) p.sessionId = session;
    return p;
  };

  // 晚到的旧回应不许盖掉新的
  const take = (next) => {
    if (run && next.enabled && next.sessionId === run.sessionId && next.stateVersion < run.stateVersion) return run;
    run = next;
    if (next.sessionId) session = next.sessionId;
    if (onRun) onRun(run);
    return run;
  };

  const read = async (pet) => {
    const res = await send(`${BASE}state`, 'GET', pet ? { ...common(), pet } : common());
    if (res.code !== 200) throw res;
    return take(res.data);
  };

  const reread = async (name, params, fallback) => {
    let now;
    try {
      now = await read();
    } catch (e) {
      return { ok: false, why: fallback, run };
    }
    if (now.enabled && LANDED[name](now, params)) return { ok: true, run: now };
    return { ok: false, why: fallback, run: now };
  };

  const post = async (name, params) => {
    let body;
    try {
      body = await send(BASE + name, 'POST', { ...common(), ...params });
    } catch (err) {
      body = bodyOf(err);
      if (!body) return reread(name, params, 'net');
    }
    if (body.code === 200) return { ok: true, run: take(body.data) };
    const why = WHY[body.errorCode] || 'refused';
    if (why === 'conflict') return reread(name, params, 'conflict');
    return { ok: false, why, run, msg: body.msg };
  };

  const act = (name, params) => {
    const key = name + JSON.stringify(params);
    if (flying.has(key)) return flying.get(key); // 连点只发一次
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, why: 'slow', run }), slow);
    });
    const job = Promise.race([post(name, params), late]).finally(() => {
      clearTimeout(timer);
      flying.delete(key);
    });
    flying.set(key, job);
    return job;
  };

  return {
    run: () => run,
    state: read,
    start: (pet) => act('start', { pet }),
    points: ({ hp, sta, luck }) => act('points', { hp, sta, luck }),
    roll: (at) => act('roll', { at }),
    reroll: (at) => act('reroll', { at }),
    accept: (at) => act('accept', { at }),
    heal: (what) =>
      act('heal', { what, seq: what === 'all' ? run.heals.hp + run.heals.sta : run.heals[what] }),
    deed: (stop) => act('deed', { stop }),
    side: (payload) => act('side', { seq: run.side.tries, payload: JSON.stringify(payload) }),
    // 连线、分类、排序、选字一步一问，结果在 run.judge；支线的题 stop=0
    check: (stop, payload) => act('check', { stop, seq: judgeSeq(run, stop), payload: JSON.stringify(payload) }),
    hint: (stop) => act('hint', { stop, seq: run.swaps }),
    item: (what, stop) => act('item', { do: what, stop }), // what: use | drop | take
  };
}

module.exports = { createRunApi };
