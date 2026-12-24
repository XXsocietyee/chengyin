/* 每个状态的假数据：states[名字] = {props, play?, at?}。
   props 直接喂给组件；play：到了以后开始小游戏，再走 at 毫秒；finish：'win' | 'lose' 直接停在玩完那一屏，reply 是服务器随后回来的 run。
   图的地址由外面给：demo.make(art)。样例只有《最后一件失物》那种东西，不带剧情、不带地点名。 */
const G = require('./games/index.js');
const RUN = { v: 1, enabled: true, pet: null, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [] };
const TOUCH = Object.assign({}, RUN, { road: { now: 3, over: false }, items: [], touched: [], next: 0, canTouch: true });
const LEG = {
  turn: { thing: 'gramo', part: 'crank' }, code: { thing: 'telegraph', part: 'knob' }, strike: { thing: 'clock', part: 'hand' },
  catch: { thing: 'rail', part: 'rope', count: 7 }, hide: { thing: 'portico', part: 'wing', cover: 'column' }, toss: { thing: 'mailbox', part: 'stamp', count: 7 }
};
const leg = (play, m, o) => Object.assign({ play, stop: 3, carry: 'card', m, m0: 400, arrived: m === 0, got: false, done: false }, LEG[play] || MORE[play], o);
/* M4-d 的八个，文件到了才有画面 */
const MORE = {
  hop: { thing: 'gate', part: 'key' }, pose: { thing: 'camera', part: 'film' }, fit: { thing: 'frame', part: 'lens' }, light: { thing: 'sign', part: 'key' }, watch: { thing: 'clock', part: 'hand' }, dice: { thing: 'crate', part: 'coin' }, d20: { thing: 'safe', part: 'coin' },
  ask: { thing: 'radio', part: 'knob', ask: { open: '滋……谁在转我？', items: [{ q: '你会唱歌吗？', say: '会，就是有点走调。' }, { q: '你怕下雨吗？', say: '怕，一潮就沙沙响。' }] } }
};
const LEG2 = {};
function make(art) {
  const p = (l, o, x) => Object.assign({ props: Object.assign({ show: true, run: RUN, data: Object.assign({ leg: l, anchor: { chapter: 2, line: 5 }, art, seed: 7 }, x) }, o) });
  const s = {
    没配东西: p(null), 远: p(leg('turn', 360, { turn: 40 })), 近: p(leg('turn', 120, { got: true })), 刨到: Object.assign(p(leg('turn', 150)), { at: 5200 }), 到了: Object.assign(p(leg('turn', 0, { got: true })), { at: 3000 }),
    做过了: Object.assign(p(leg('turn', 0, { got: true, done: true })), { at: 3000 }), 没饼干: p(leg('toss', 300), null, { snack: 0 }), 只有字: Object.assign(p(leg('strike', 0, { thing: null, word: '剪刀', got: true })), { at: 3000 }),
    最长的一句: Object.assign(p(leg('turn', 300)), { say: '拨 12356，有人会听你说。' }), 不动: Object.assign(p(leg('turn', 150), { reduced: true }), { at: 4000 })
  };
  Object.assign(LEG2, LEG, MORE); Object.keys(LEG2).filter(G.has).forEach(k => { s['玩_' + k] = Object.assign(p(leg(k, 0, { got: true })), { play: true, at: { turn: 1500, code: 1500, strike: 1700, catch: 4200, hide: 3600, toss: 900 }[k] || 2600 }); });
  s.玩完_等着 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'win' }); s.玩完_断网 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'win', at: 7500 });
  s.玩完_幸运 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'win', reply: Object.assign({}, RUN, { stat: { hp: 4, sta: 6, luck: 3 }, deeds: [3], gifts: [{ stop: 3, k: 'luck', n: 1 }] }) }); s.玩完_没成 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'lose' });
  ['catch', 'hide', 'dice'].forEach(k => { if (LEG2[k]) s['玩完_' + k] = Object.assign(p(leg(k, 0, { got: true })), { finish: 'win' }); });   // 举着纸的那一屏，各只宠物都要看：纸不盖眼睛、话不压纸
  /* 摸一件：touch 是要点那颗星，reply 是服务器随后回来的 run，miss 是没成（总控让 data.touchFail 加一） */
  const lk = (o, x) => Object.assign({ props: { show: true, run: Object.assign({}, TOUCH, o), data: { leg: leg('turn', 300), anchor: 1, art, seed: 7 } } }, x), got = (g, o) => lk(null, { touch: true, reply: Object.assign({}, TOUCH, { stat: { hp: 4, sta: 6, luck: 1 }, touched: [Object.assign({ stop: 3 }, g)], canTouch: false }, o) });
  s.摸_能摸 = lk(); s.摸_体力 = got({ got: 'sta' }, { stat: { hp: 4, sta: 7, luck: 1 } }); s.摸_生命 = got({ got: 'hp' }, { stat: { hp: 5, sta: 6, luck: 1 } }); s.摸_下一掷 = got({ got: 'next' }, { next: 2 });
  s.摸_小东西 = got({ got: 'item', id: 'cake' }, { items: [{ stop: 3, from: 'touch', id: 'cake', in: 'bag', name: '桂花糕', stat: 'sta', d: 2 }] }); s.摸_没成 = lk(null, { touch: true, miss: true }); s.摸_摸过了 = lk({ stat: { hp: 4, sta: 7, luck: 1 }, touched: [{ stop: 3, got: 'sta' }], canTouch: false }); s.摸_没有幸运 = lk({ stat: { hp: 4, sta: 6, luck: 0 }, canTouch: false });
  return s;
}
module.exports = { make, states: make({ base: '' }), RUN, TOUCH, LEG, leg };
