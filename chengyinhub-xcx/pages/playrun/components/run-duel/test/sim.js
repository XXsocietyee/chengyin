/* 假时钟 + 假服务器 + 假骰子：把一局从头演到尾，记下所有指令。 */
'use strict';
const { createFlow } = require('../engine/flow.js');
function sim(o) {
  let t = 0; const net = [], jobs = [], out = [], S = o.server, sent = [];
  const at = (ms, fn) => jobs.push({ at: t + ms, fn });
  const dieT = Object.assign({ roll: 900, stop: 700, abort: 400 }, o.die), winT = o.win === undefined ? 2600 : o.win;
  let shown = null, thrown = 0, gen = 0, winGen = 0, dead = false;
  const flow = createFlow({
    kind: o.kind, from: o.from, reduced: o.reduced, now: () => t,
    emit(who, what, ...a) {
      out.push({ t, who, what, a });
      if (who === 'die') {
        if (what === 'throw') { thrown = t; gen++; }
        if (what === 'land') { const g = gen, w = o.reduced ? 0 : Math.max(0, thrown + dieT.roll - t) + dieT.stop; shown = a[0]; at(w * .4, () => g === gen && flow.slow([a[0], 3, 17])); at(w, () => g === gen && flow.settled()); }
        if (what === 'skip') { const g = gen; at(30, () => g === gen && flow.settled()); }
        if (what === 'abort') { gen++; if (!o.lostAbort) at(dieT.abort, () => flow.back()); }
        if (what === 'face' && a[0] != null) shown = +a[0];
      }
      if (who === 'win') { if (what === 'play') { const g = ++winGen; at(o.reduced ? 100 : winT, () => g === winGen && flow.won()); } if (what === 'skip') { const g = winGen; at(30, () => g === winGen && flow.won()); } if (what === 'leave') winGen++; }
      if (who === 'act') {
        sent.push({ t, type: what }); const i = sent.length - 1, p = o.net ? o.net(i, what, t) : { ms: 120 };
        if (p.lost) return;                                                  // 没发到
        if (p.down) { at(p.ms || 50, () => flow.fail('NET')); return; }       // 当场报错
        const reply = S.act(what, a[0]);                                     // 服务器做了
        if (p.eaten) return;                                                 // 做了，但回执丢了
        (Array.isArray(p.ms) ? p.ms : [p.ms]).forEach(ms => at(ms, () => flow.receive(reply)));
      }
    }
  });
  const step = ms => {
    const end = t + ms;
    while (t < end && !dead) {
      const n = Math.min(end, Math.max(t, flow.next()), ...jobs.map(j => Math.max(t, j.at)));
      t = n; for (;;) { const j = jobs.filter(x => x.at <= t).sort((a, b) => a.at - b.at)[0]; if (!j) break; jobs.splice(jobs.indexOf(j), 1); j.fn(); }
      flow.tick(); if (n === end) break;
    }
  };
  const until = (st, max) => { const e = t + (max || 40000); while (t < e && ![].concat(st).includes(flow.st)) step(10); return flow.st; };
  return { flow, step, until, out, sent, get t() { return t; }, get shown() { return shown; }, stop() { dead = true; flow.free(); }, of: (w, k) => out.filter(x => x.who === w && (!k || x.what === k)) };
}
module.exports = { sim };
