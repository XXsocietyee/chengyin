'use strict';
// 把 flow 的 ask 交给 core/run-api.js，回来的一律是 { ok, why, run, msg }，不抛错。
const CALL = {
  start: (a) => [a.pet], points: (a) => [a], roll: (a) => [a.at], reroll: (a) => [a.at], accept: (a) => [a.at], heal: (a) => [a.what],
  deed: (a) => [a.stop], side: (a) => [a.payload], check: (a) => [a.stop, a.payload], hint: (a) => [a.stop], item: (a) => [a.do, a.stop],
};
const WHY = { DR_LOGIN: 'login', DR_NEED_UPDATE: 'update', DR_OFF: 'off', DR_CONFLICT: 'conflict' };

function readFail(err) {
  const body = err && err.errorCode ? err : err && err.data && err.data.errorCode ? err.data : null;
  if (body) return { ok: false, why: WHY[body.errorCode] || 'refused', msg: body.msg };
  return { ok: false, why: err && err.code === 401 ? 'login' : 'net' };
}

// 读一局，run-api 自己不限时，这里限
function read(api, pet, slow) {
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, why: 'slow' }), slow); });
  const job = api.state(pet).then((run) => ({ ok: true, run }), readFail);
  return Promise.race([job, late]).finally(() => clearTimeout(timer));
}

async function run(api, ask, slow = 8000) {
  try {
    return ask.op === 'state' ? await read(api, ask.args.pet, slow) : await api[ask.op](...CALL[ask.op](ask.args));
  } catch (e) {
    return readFail(e);
  }
}

module.exports = { run };
