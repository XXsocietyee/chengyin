'use strict';
// 演示用的假服务器：规则全部走 contract/dice-run/rules.js，只补上文字。mock-server.js 引用了 http，截图工具打不了包。
const R = require('../../../../../../contract/dice-run/rules.js');
const SAMPLES = require('../../../../../../contract/dice-run/samples.json');

const WHOLE = SAMPLES['圆满'];
const REGRET = SAMPLES['遗憾'];
const SIDE = Object.values(SAMPLES).find((s) => s.side && s.side.question && !s.side.done).side;
const GIFT = SAMPLES['支线做完'].side;
const CLUE = SAMPLES['开局赢，等分点'].clue;
const copy = (v) => JSON.parse(JSON.stringify(v));

function createHost({ stops, dice }) {
  let r = R.create({}, stops);
  let ver = 0;
  const left = dice.slice();
  const host = { net: '' };

  const full = () => {
    const v = R.view(r);
    const die = (kind, d) => (d ? { kind, ...d } : null);
    const won = (d) => !!(d && d.final && d.ok);
    return copy({
      ...WHOLE, ...v, sessionId: r.start ? 'demo' : null, stateVersion: ver, caps: R.CAP,
      healTo: { ...r.cfg.heal, hits: 3 }, place: { afterStop: r.cfg.afterStop, afterLine: 1, quiet: [], noBall: [] },
      answers: r.done.map((stop) => ({ stop, nodeId: '', kind: 'choice', payload: null })),
      start: die('start', v.start), mid: die('mid', v.mid), end: die('end', v.end), suggest: v.phase === 'POINTS' ? R.suggest(v.start.base) : null,
      clue: won(v.start) || won(v.mid) ? CLUE : null,
      side: v.side ? { ...(v.side.done ? GIFT : SIDE), ...v.side } : null,
      ending: v.good === null ? null : v.good ? WHOLE.ending : REGRET.ending,
      echo: r.over ? WHOLE.echo : [], card: v.good === null ? null : WHOLE.card, log: [], words: [],
    });
  };
  const step = (o) => {
    const next = copy(r);
    R.step(next, o, () => left.shift() || 10);
    if (JSON.stringify(next) !== JSON.stringify(r)) { r = next; ver += 1; }
  };
  host.stop = (stop, clean) => { if (!clean) step({ op: 'wrong', stop, kind: 'choice' }); step({ op: 'stop', stop, kind: 'choice', clean }); };
  host.send = async (url, method, data) => {
    if (host.net === 'down') throw { errMsg: 'request:fail' };
    const op = url.split('/').pop();
    try {
      if (op !== 'state') step({ ...data, op, right: true, kind: 'story' });
      return { code: 200, data: full() };
    } catch (e) {
      if (!e.code) throw e;
      return { code: 409, errorCode: e.code, msg: e.code };
    }
  };
  return host;
}

module.exports = { createHost };
