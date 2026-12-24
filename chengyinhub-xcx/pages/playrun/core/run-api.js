// 掷骰一局的请求。路径、字段、错误码都在 contract.js。点数、输赢、三项数值只认服务器。
// createRunApi({ send, topicId, activityId, sessionId, onRun, slow, roll, gap })   roll：掷骰（contract.js 里 again 的那几个）等多久，不给同 slow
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

// 请求函数用 reject 交回应体时也认
function bodyOf(err) {
  if (err && err.errorCode) return err;
  if (err && err.data && err.data.errorCode) return err.data;
  return null;
}

function createRunApi({ send, topicId, activityId, sessionId, onRun, slow = 8000, roll = slow, gap = 3000 }) {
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

  const landed = (now, { name, params }) => now.enabled && ACTIONS[name].landed(now, params);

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
    if (landed(now, step)) return { ok: true, run: now };
    return { ok: false, why, run: now, msg };
  };

  const post = async (step) => {
    let body;
    try {
      body = await send(ACTIONS[step.name].url, 'POST', { ...common(), ...step.params });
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
  const limit = (job, ms = slow) => {
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, why: 'slow', run }), ms);
    });
    return Promise.race([job, late]).finally(() => clearTimeout(timer));
  };

  const go = (step) => {
    const key = step.name + JSON.stringify(step.params);
    if (flying.has(key)) return flying.get(key).job; // 连点只发一次
    left = step;
    const one = { name: step.name };
    const first = new Promise((resolve, reject) => {
      one.end = resolve;
      one.send = () => { one.at = Date.now(); post(step).then(resolve, reject); };
    });
    one.send();
    const job = one.job = limit(first, ACTIONS[step.name].again ? roll : slow)
      .then((r) => {
        if (left === step && (r.ok || (r.why !== 'slow' && r.why !== 'net'))) left = null;
        return r;
      })
      .finally(() => flying.delete(key));
    flying.set(key, one);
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
    accept: act('accept'),
    heal: act('heal'),
    deed: act('deed'),
    side: act('side'),
    check: act('check'), // (第几站, 这一步交的)：逐项判题
    hint: act('hint'), // (第几站)：幸运换提示；支线传 0，不花幸运
    item: act('item'), // ('use' | 'drop' | 'take', 哪一站送的, 问话送的那件再传 'ask')
    ask: act('ask'), // (第几站, 第几句)：宠物模式里问了一句
    pending: () => (left ? left.name : ''),
    // 掷骰还在路上，玩家等不及：同一份再发一遍，哪个先回来算哪个。没在等、刚发过的回 null
    again(name) {
      const one = [...flying.values()].find((x) => x.name === name && ACTIONS[name].again);
      if (!one || Date.now() - one.at < gap) return null;
      one.send();
      return one.job;
    },
    // 手机断网了：在路上的掷骰不用等到点
    cut() { flying.forEach((one) => { if (ACTIONS[one.name].again) one.end({ ok: false, why: 'net', run }); }); },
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
