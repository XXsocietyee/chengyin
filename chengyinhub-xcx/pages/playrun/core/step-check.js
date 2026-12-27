// 没有掷骰的主题，一道题逐步判：连线、分类、排序、选字。有掷骰的用 run-api 的 check。
// 题要先照现有接口开起来；全做对以后照现有接口把整份交上去才算完成。
// createStepCheck({ send, topicId, activityId, nodeId, slow }) → { read(), check(payload), judge() }
//   read、check 都回 { ok, judge, run, why, wait, msg, res }；没判过 judge 是 null，run 是服务器回的整份，没办成时 res 是收到的那份回应
//   why：slow 太久没回来 / net 断网 / wait 答错要等 wait 秒 / ended 次数用完或过时 / login / refused
const { STATE, ACTIONS, verdict } = require('./contract.js');

const WHY = { DR_WAIT: 'wait', DR_ENDED: 'ended' };
const SOFT = { unknown: 'net', unsent: 'net' };

function createStepCheck({ send, topicId, activityId, nodeId, slow = 8000 }) {
  let judge = null;
  let unsure = false; // 上一步不知道到没到，先问清楚再交下一步
  let flying = null;

  const common = () => ({ topicId, ...(activityId ? { activityId } : {}), nodeId });
  const seq = () => (judge ? judge.seq : 0);
  const take = (data) => {
    const next = (data.judges || {})[nodeId];
    if (next && next.seq >= seq()) judge = next;
  };
  const post = async (url, method, data) => {
    let body = null;
    try {
      body = await send(url, method, data);
    } catch (e) {
      body = e && e.data && e.data.errorCode ? e.data : e;
    }
    const v = verdict(body);
    if (v !== 'ok') {
      const why = (body && WHY[body.errorCode]) || SOFT[v] || v;
      return { ok: false, v, why, judge, wait: why === 'wait' && body.data ? body.data.wait : 0, msg: body && body.msg, res: body };
    }
    take(body.data);
    return { ok: true, judge, run: body.data };
  };
  const limit = (job) => {
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(() => {
        unsure = true;
        resolve({ ok: false, why: 'slow', judge });
      }, slow);
    });
    return Promise.race([job, late]).finally(() => clearTimeout(timer));
  };

  const read = async () => {
    const r = await post(STATE, 'GET', common());
    if (r.ok) unsure = false;
    return r;
  };

  const step = async (payload, openId) => {
    if (unsure) {
      const was = seq();
      const r = await read();
      if (!r.ok || seq() > was) return r; // 上一步其实到了，照它的结果来
    }
    const was = seq();
    const r = await post(ACTIONS.check.url, 'POST', { ...common(), ...(openId ? { openId } : {}), seq: was, payload: JSON.stringify(payload) });
    if (r.ok || r.v !== 'unknown') return r;
    unsure = true;
    const now = await read();
    return now.ok && seq() > was ? now : r;
  };

  return {
    judge: () => judge,
    read: () => limit(read()),
    // 连点只发一次
    check(payload, openId) {
      if (!flying) {
        flying = limit(step(payload, openId)).finally(() => {
          flying = null;
        });
      }
      return flying;
    },
  };
}

module.exports = { createStepCheck };
