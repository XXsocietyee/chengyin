'use strict';
// 真的 run-stage 接一台照合同规则（contract/dice-run/rules.js）算的假服务器。怎么走由 ../walk.js 说。
const R = require('../../../../../contract/dice-run/rules.js');
const S = require('../../../../../contract/dice-run/samples.json');
const WHOLE = S['圆满'], REGRET = S['遗憾'], copy = (v) => JSON.parse(JSON.stringify(v));
const has = (value, label) => ({ op: 'HAS_TAG', value, label });
/** o：dice 依次掷出；points 怎么分；at 停在哪一颗前面；mode 优势 | 劣势；mods 要不要加值的原因 */
function createServer(o) {
  const cfg = { bonusCap: 6, outcomeTags: { mid: { ok: 'tag.a', no: 'tag.b' } }, mods: o.mods ? [{ label: '收着那封信', value: 2, at: ['mid', 'end'], when: has('tag.k') }, { label: '店主不信你', value: -1, at: ['mid', 'end'], when: has('tag.k') }] : [] };
  if (o.mode) cfg[o.mode === 'advantage' ? 'advantageIf' : 'disadvantageIf'] = { mid: [has('tag.k', '登记簿翻过了')], end: [has('tag.k', '登记簿翻过了')] };
  let r = R.create(cfg, 4), ver = 0; const left = o.dice.slice(), sv = { net: '', ms: 60, log: [], get run() { return r; } };
  const step = (q) => { const n = copy(r); const out = R.step(n, q, () => left.shift() || 10); if (JSON.stringify(n) !== JSON.stringify(r)) { r = n; ver += 1; } return out; };
  const full = () => {
    const v = R.view(r), die = (kind, d) => (d ? { kind, ...d } : null), won = (d) => !!(d && d.final && d.ok);
    return copy({ ...WHOLE, ...v, sessionId: r.start ? 'walk' : null, stateVersion: ver, caps: R.CAP, healTo: { ...r.cfg.heal, hits: 3 }, place: { afterStop: r.cfg.afterStop, afterLine: 1, quiet: [], noBall: [] }, answers: [],
      start: die('start', v.start), mid: die('mid', v.mid), end: die('end', v.end), suggest: v.phase === 'POINTS' ? R.suggest(v.start.base) : null, clue: won(v.start) ? S['开局赢，等分点'].clue : null, side: null,
      ending: v.good === null ? null : v.good ? WHOLE.ending : REGRET.ending, echo: [], card: v.good === null ? null : WHOLE.card, log: [], words: [], say: { ...WHOLE.say, mid: '砸到我了！要不要看看写的什么？' } });
  };
  sv.full = full;
  sv.send = async (url, method, data) => {
    const op = url.split('/').pop(); sv.log.push(op); await new Promise((f) => { setTimeout(f, sv.ms); });
    if (sv.net === 'down') return { netFail: true, msg: 'request:fail' };
    try { if (op !== 'state') step({ ...data, op }); } catch (e) { if (!e.code) throw e; return { code: 409, errorCode: e.code, msg: e.code }; }
    if (sv.net === 'lost') return { netFail: true, msg: 'request:fail' };
    return { code: 200, data: full() };
  };
  if (o.at !== 'start') {
    const keep = left.splice(0); left.push(o.first || 12); step({ op: 'start', pet: 'peng' }); step({ op: 'points', hp: 3, sta: 6, luck: 3 });
    for (let i = 1; i <= (o.at === 'mid' ? r.cfg.afterStop : 4); i++) step({ op: 'stop', stop: i, kind: 'choice', clean: false });
    if (o.at === 'end' && !r.mid) { left.push(20); step({ op: 'roll', at: 'mid' }); }
    Object.assign(r.stat, o.points);
    step({ op: 'story', tags: ['tag.k'] }); left.splice(0); left.push(...keep);
  }
  return sv;
}
const no = () => {}, miss = (o) => o && o.fail && o.fail({ errMsg: 'fail' });
const wx = { getAppBaseInfo: () => ({ fontSizeSetting: 16 * (globalThis.__big || 1), SDKVersion: '3.8.0' }), getPrivacySetting: miss, loadFontFace: no, onError: no, offError: no, onNetworkStatusChange: no, offNetworkStatusChange: no, downloadFile: (o) => { miss(o); return { abort: no }; }, getFileSystemManager: () => ({ access: miss, readFile: miss, stat: miss, mkdir: miss, writeFile: miss, unlink: miss, readdir: miss }) };
module.exports = { scenes: { 台: { component: true, props: {}, wx } }, createServer };
