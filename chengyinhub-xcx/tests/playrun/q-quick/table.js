#!/usr/bin/env node
'use strict';
// 一张表：每种题每个能点能拖的，按下去多久变样、多久震；交出去以后等的样子、又点一下有没有回应、什么时候给「再交一次」、多久出结果。
// 服务器回 0.1 秒、3 秒、10 秒、断网四种。假手机、假时钟（../feel/phone.js），不是真机：node tests/playrun/q-quick/table.js [小程序目录] [题,题]
const path = require('path'), root = path.resolve(process.argv[2] || path.join(__dirname, '../../..')), HERE = __dirname;
process.chdir(root);
const { ready } = require(path.join(root, 'tests/playrun/feel/phone.js')), { SEND } = require(path.join(HERE, 'hands.js'));
const LOOK = { choice: 'paper', 'choice-dot': 'stardust', image: 'survival', spell: 'cyber', order: 'stardust', sorting: 'paper', match: 'cyber', story: 'survival' };
const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(LOOK), sec = (ms) => (ms == null ? '没有' : ms < 1000 ? `${Math.round(ms)} 毫秒` : `${(ms / 1000).toFixed(1)} 秒`);
// 会变样的：画布上画的、着色器的数、送到界面的按下样子。时间自己在走不算
const seen = (s) => s.split(';').filter((x) => x && (!/^setData/.test(x) || /"nod":"|"ghost":\{/.test(x)) && !/^(T|t|time|uT|uTime),/.test(x)).join(';');
const has = (P, re) => P.env.find(P.s, (n) => re.test(n.at.class || '')).length > 0;

async function press(name) {
  const p0 = await ready(name, LOOK[name]), keys = p0.keys(); p0.free(); const row = [];
  for (const k of keys) {
    const tile = name === 'spell' && /放进空里/.test(k.name) ? { k: keys.filter((x) => /放进空里/.test(x.name)).indexOf(k) } : null, L = [];
    if (name === 'order' && /捋/.test(k.name)) { k.x = 334; k.y -= 20; k.w = 1; }
    for (const on of [false, true]) { const P = await ready(name, LOOK[name]), out = []; P.take(); const t0 = P.now(); P.feels.length = 0; if (on) P.down([k.w ? k.x : 195, k.y], tile); out.push(P.take()); for (let n = 0; n < 10; n += 1) { await P.go(16); out.push(P.take()); } L.push([out, P.feels.map((f) => f[0] - t0)[0]]); P.free(); }
    let last = '', ms = null; for (let n = 0; n < L[1][0].length && ms == null; n += 1) { const a = seen(L[0][0][n]), b = seen(L[1][0][n]); if (a) last = a; if (b && b !== last && (last || /"nod"|"ghost"/.test(b))) ms = n * 16; else if (b) last = b; }
    row.push([k.name.slice(0, 14), ms, L[1][1]]);
  }
  return row;
}
/** 交一次，照 net 回；第 1.5 秒再点一下 */
async function trip(name, net) {
  const P = await ready(name, LOOK[name]), r = {};
  await SEND[name]({ kid: P.kid, go: P.go, dn: (p) => P.down(p), mv: (p) => P.move(p), up: (p) => P.up(p) }); for (let i = 0; i < 300 && !P.asked(); i += 1) await P.go(16);
  const t0 = P.asked()[0], sent = () => P.acts.filter((a) => a[1].type === 'check' || a[1].type === 'kitaction').length, n0 = sent(), at = () => P.now() - t0, due = []; let told = n0;
  if (net === 'off') due.push(t0 + 60); else due.push(t0 + net);
  P.wrongAt = null; const f0 = P.feels.length;
  for (let i = 0; i < 800 && P.now() - t0 < 12500; i += 1) {
    if (due.length && P.now() >= due[0]) { due.shift(); if (net === 'off') { if (P.asked()[1].type === 'check') P.lost = (P.lost || 0) + 1; else P.kit = Object.assign({}, P.kit, { failureSeq: P.kit.failureSeq + 1 }); P.same = P.kit.failureSeq; const p = P.props(); p.data.same = P.same; P.s.setProps(p); } else if (name === 'story') { P.kit = Object.assign({}, P.kit, { version: 2, ended: true, title: '', body: '天亮了。', options: [] }); P.s.setProps(P.props()); } else P.judge(); }
    if (net === 'off' && sent() > told) { told = sent(); due.push(P.now() + 60); }
    if (r.quiet == null && P.s.data.st.wait) r.quiet = at();
    if (r.retry == null && has(P, /qs__retry/)) r.retry = at();
    if (r.tap == null && at() >= 1500 && P.s._m.view().ph === 'judging') { P.take(); const f = P.feels.length; P.down([195, 420], name === 'spell' ? { k: 2 } : null); r.tap = P.feels.length > f || /"nod":"/.test(P.take()) ? '轻震，暗一下' : '没反应'; P.up([195, 420]); }
    if (r.done == null) { const w = P.feels.slice(f0).find((x) => x[1] === 'wrong' || x[1] === 'right'); if (w) r.done = w[0] - t0; else if (name === 'story' && P.s.data.st.read) r.done = at(); }
    await P.go(16);
  }
  r.more = sent() - n0; P.free(); return r;
}
(async () => {
  for (const name of only) {
    for (const [n, ms, buzz] of await press(name)) console.log(`按|${name}|${n}|${sec(ms)}|${sec(buzz)}`);
    for (const net of [100, 3000, 10000, 'off']) { const r = await trip(name, net); console.log(`等|${name}|${net === 'off' ? '断网' : sec(net)}|${sec(r.quiet)}|${r.tap || '早就回了'}|${sec(r.retry)}|${r.more}|${sec(r.done)}`); }
  }
})();
