'use strict';
// 把 flow 的 ask 交给 core/run-api.js，回来的一律是 { ok, why, run, msg }，不抛错。
const { verdict } = require('../../../core/contract.js');

const CALL = {
  start: (a) => [a.pet], points: (a) => [a], roll: (a) => [a.at], reroll: (a) => [a.at, a.seq], nudge: (a) => [a.at, a.seq], accept: (a) => [a.at], heal: (a) => [a.what, a.seq, a.ball],
  deed: (a) => [a.stop], touch: (a) => [a.stop], take: (a) => [a.stop], ask: (a) => [a.stop, a.i], side: (a) => [a.payload], check: (a) => [a.stop, a.payload], hint: (a) => [a.stop], item: (a) => [a.do, a.stop, a.from],
};
// 读不回来的原因和写的同一套口径：contract.js 的 verdict
const SOFT = { unknown: 'net', unsent: 'net', ok: 'net' };

function readFail(err) {
  const body = err && err.data && err.data.errorCode ? err.data : err;
  const why = verdict(body && (body.code || body.errorCode) ? body : null);
  return { ok: false, why: SOFT[why] || why, msg: body && body.msg };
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
