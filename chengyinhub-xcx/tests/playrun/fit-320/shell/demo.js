'use strict';
// 真外壳里放最长的字，截图用（先跑 node tests/playrun/m5-0/gen.js）：node chengyinhub-xcx/tests/playrun/fit-320/shots.js
const { open } = require('../../m5-0/stage.js');
const T = require('../cases.js');

const G = (P) => P.kid()._e.model.G;
const put = (P, x) => G(P).L.rows.forEach((r, i) => {
  const mine = `b${x.put[Number(r.id.slice(1)) - 1] + 1}` === `b${G(P).round + 1}`;
  if (!r.side) P.tapAt(i + 1);
  if ((G(P).L.rows[i].side > 0) !== mine) P.tapAt(i + 1);
});
const ask = (env, name, kind, x, o) => { const P = open(env, Object.assign({ name }, T.kits[kind](x), o)); env.root.P = P; return P; };
const sorting = (x, at, go) => ({ at, mount(env) { const P = ask(env, 'sorting', 'sorting', x); if (go) go(P, x); return P; } });
const round = (P, x, t) => { P.at(t, () => put(P, x)); P.at(t + 700, () => P.tapAt(0)); P.at(t + 1000, () => { P.judge(); P.at(300, () => { const a = P.acts[P.acts.length - 1]; if (a.type === 'kitaction' && !P.kit.passed) P.judge(); }); }); };
const plain = (name, kind, x, at, o, go) => ({ at, mount(env) { const P = ask(env, name, kind, x, o); if (go) go(P); return P; } });
// 网页那道样例题：390 宽改前改后要一模一样
const std = (name, at, go) => ({ at, mount(env) { const P = open(env, { name: name || dots(env) }); env.root.P = P; if (go) go(P); return P; } });
const dots = (env) => (env.look === 'stardust' || env.look === 'survival' ? 'choice-dot' : 'choice');

module.exports = {
  scenes: {
    lines: sorting(T.LINES, [900, 2500, 3900], (P, x) => { P.at(1200, () => put(P, x)); P.at(2700, () => P.tapAt(0)); P.at(2900, () => P.judge()); }),
    six: sorting(T.SIX, [900]),
    sixgold: sorting(T.SIX, [2600, 4600], (P, x) => round(P, x, 1200)),
    three: sorting(T.THREE, [9600], (P, x) => { round(P, x, 900); round(P, x, 5200); }),
    match: plain('match', 'match', T.MATCH, [1500]),
    match6: plain('match', 'match', T.MATCH6, [1500]),
    choice: { at: [4200], mount(env) { const k = dots(env); return ask(env, k, 'choice', k === 'choice' ? T.CHOICE : T.DOT); } },
    story: plain('story', 'story', T.STORY.a, [2600]),
    quote: plain('story', 'story', T.STORY.c, [2600]),
    storylong: plain('story', 'story', T.STORY.b, [4200]),
    storyhint: plain('story', 'story', T.STORY.b, [4200], {}, (P) => P.at(600, () => { P.hints = [T.HINT]; P.put(); })),
    'std-sorting': std('sorting', [900, 2500], (P) => P.at(1200, () => [1, 2, 2, 3, 4, 4].forEach((i) => P.tapAt(i)))),
    'std-match': std('match', [1500]),
    'std-choice': std('', [4200]),
    'std-story': std('story', [2600]),
  },
};
