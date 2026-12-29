// 掷骰一局的请求。路径、字段、错误码都在 contract.js。点数、输赢、三项数值只认服务器。
// createRunApi({ send, topicId, activityId, sessionId, onRun, slow, hold })
//   hold：掷、再掷、认了这几步等多久（毫秒）。这段时间里断了网也不交还，隔 2、4、8 秒重读：掷了就是那一份，确实没掷就原样补发。
//   不给就和别的动作一样等 slow
//   send(url, method, data) → Promise<回应体>，用故事页现有的 req（登录、重登、超时都在它里面）
// 每个动作回：
//   { ok: true, run }
//   { ok: false, why, run, msg }   why：
//     slow     太久没回来：骰子停回手里，可以再扔，服务器认得，不会掷两次
//     net      断网，这一步没做成，或者还不知道
//     conflict 两边同时改了，已经重新读过，照 run 重新决定
//     login / update / off / refused
// slow、net 以后 pending() 是那一步的名字；网回来了调 resume()：先重读，做成了就当成功；
//   没做成的，掷骰等玩家再扔，别的用原来那份参数补交。
const { STATE, ACTIONS, verdict, isStale } = require('./contract.js');

const DICE = ['start', 'roll', 'reroll', 'nudge', 'accept'];
const AGAIN = [2000, 4000, 8000];
const CLEAR = ['login', 'update', 'off', 'refused']; // 服务器明说的，等也没用
const nap = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// 请求函数用 reject 交回应体时也认
function bodyOf(err) {
  if (err && err.errorCode) return err;
  if (err && err.data && err.data.errorCode) return err.data;
  return null;
}

function createRunApi({ send, topicId, activityId, sessionId, onRun, slow = 8000, hold = 0 }) {
  let run = null;
  let session = sessionId || '';
  let left = null; // 还没有下文的那一步 { name, params }
  let resuming = null;
  let dead = false;
  const flying = new Map();

  const common = () => {
    const p = { topicId };
    if (activityId) p.activityId = activityId;
    if (session) p.sessionId = session;
    return p;
  };

  // 再掷后补点次数会从头数，新骰的补点或结算不能当作旧请求的回执。
  const sameRoll = (now, { at, rerolls }) => rerolls == null || now?.[at]?.rerolls === rerolls;
  const landed = (now, { name, params }) => now.enabled && sameRoll(now, params) && ACTIONS[name].landed(now, params);

  // 晚到的旧回应不盖掉新的；同一份回执来两次，只报一次
  const take = (next) => {
    if (dead || isStale(next, run)) return run;
    if (left && landed(next, left)) left = null;
    const same = run && run.stateVersion === next.stateVersion && JSON.stringify(run) === JSON.stringify(next);
    if (same) return run;
    run = next;
    if (next.sessionId) session = next.sessionId;
    if (onRun) onRun(run);
    return run;
  };

  const read = async (pet) => {
    const res = await send(STATE, 'GET', pet ? { ...common(), pet } : common());
    if (verdict(res) !== 'ok') throw res;
    return take(res.data);
  };

  const reread = async (step, why, msg) => {
    let now;
    try {
      now = await read();
    } catch (e) {
      return { ok: false, why, run, msg };
    }
    if (!now || !now.enabled) return { ok: false, why: 'off', run: now };
    if (!sameRoll(now, step.params)) return { ok: false, why: 'conflict', run: now };
    if (landed(now, step)) return { ok: true, run: now };
    return { ok: false, why, run: now, msg };
  };

  const post = async (step) => {
    // 重读时另一台手机已经再掷，旧的补点或认了不能补发。
    if (!sameRoll(run, step.params)) return { ok: false, why: 'conflict', run };
    let body;
    try {
      body = await send(ACTIONS[step.name].url, 'POST', { ...common(), ...step.params }, step);
    } catch (err) {
      body = bodyOf(err);
    }
    const v = verdict(body);
    if (v === 'ok') return { ok: true, run: take(body.data) };
    if (v === 'unsent') return { ok: false, why: 'net', run, msg: body.msg };
    // 服务器自己出错：先看做成没有，没做成就把它的话交出去
    if (v === 'unknown') return reread(step, body && body.code >= 500 && body.code !== 520 ? 'refused' : 'net', body && body.msg);
    if (v === 'conflict') return reread(step, 'conflict', body.msg);
    return { ok: false, why: v, run, msg: body.msg };
  };

  // 超过 slow 没回来，先交还给调用方；原来的请求回来以后照样更新 run
  const limit = (job) => {
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, why: 'slow', run }), slow);
    });
    return Promise.race([job, late]).finally(() => clearTimeout(timer));
  };

  const long = (step) => hold > 0 && DICE.includes(step.name);

  // 长等的那几步。step 从头到尾是同一份，补发多少次服务器都认成一次
  const stay = async (step) => {
    let over = false;
    let why = 'slow';
    let timer;
    // 一秒一秒数：切到后台时停住的那段不算
    const late = new Promise((resolve) => {
      const tick = (rest) => { timer = setTimeout(() => (rest > 1000 ? tick(rest - 1000) : resolve({ ok: false, why, run })), Math.min(rest, 1000)); };
      tick(hold);
    });
    const work = async () => {
      let r = await post(step);
      for (let i = 0; !r.ok && r.why === 'net'; i += 1) {
        why = 'net';
        await nap(AGAIN[Math.min(i, AGAIN.length - 1)]);
        if (over || dead) return r;
        let now = null;
        try {
          now = await read();
        } catch (e) {
          const v = verdict(bodyOf(e) || e);
          if (CLEAR.includes(v)) return { ok: false, why: v, run, msg: e.msg };
        }
        if (over || dead) return r;
        if (now && !now.enabled) return { ok: false, why: 'off', run: now };
        if (now) r = landed(now, step) ? { ok: true, run: now } : await post(step);
      }
      return r;
    };
    return Promise.race([work(), late]).finally(() => { over = true; clearTimeout(timer); });
  };

  const go = (step) => {
    const key = step.name + JSON.stringify(step.params);
    if (flying.has(key)) return flying.get(key); // 连点只发一次
    left = step;
    const job = (long(step) ? stay(step) : limit(post(step)))
      .then((r) => {
        if (left === step && (r.ok || (r.why !== 'slow' && r.why !== 'net'))) left = null;
        return r;
      })
      .finally(() => flying.delete(key));
    flying.set(key, job);
    return job;
  };

  const act = (name) => (...args) => go({ name, params: ACTIONS[name].params(run, ...args) });

  const pickUp = async () => {
    const step = left;
    let now;
    try {
      now = await read();
    } catch (e) {
      return { ok: false, why: verdict(e) === 'login' ? 'login' : 'net', run };
    }
    if (!now || !step || left !== step) return { ok: true, run: now }; // 没有欠着的，或者重读时已经有下文
    if (now.enabled && !sameRoll(now, step.params)) {
      left = null;
      return { ok: false, why: 'conflict', run: now };
    }
    if (now.enabled && !ACTIONS[step.name].again) return go(step);
    left = null;
    return { ok: false, why: now.enabled ? 'net' : 'off', run: now };
  };

  return {
    run: () => run,
    state: read,
    start: act('start'),
    points: act('points'),
    roll: act('roll'),
    reroll: act('reroll'),
    nudge: act('nudge'), // (哪一掷, 补过几次)：差一点，花 1 点幸运
    accept: act('accept'),
    heal: act('heal'),
    deed: act('deed'),
    take: act('take'), // (第几站)：挖到的零件进背包
    touch: act('touch'), // (第几站)：花 1 点幸运摸一件
    side: act('side'),
    check: act('check'), // (第几站, 这一步交的)：逐项判题
    hint: act('hint'), // (第几站)：幸运换提示；支线传 0，不花幸运
    item: act('item'), // ('use' | 'drop' | 'take', 哪一站送的, 问话送的那件再传 'ask')
    ask: act('ask'), // (第几站, 第几句)：宠物模式里问了一句
    pending: () => (left ? left.name : ''),
    resume() {
      if (!resuming) {
        resuming = limit(pickUp()).finally(() => {
          resuming = null;
        });
      }
      return resuming;
    },
    // 离开时调用：晚到的回应不再往外报
    free() {
      dead = true;
      left = null;
    },
  };
}

module.exports = { createRunApi };
