/* 每个状态的假数据：states[名字] = {props, play?, at?}。
   props 直接喂给组件；play：到了以后开始小游戏，再走 at 毫秒；finish：'win' | 'lose' 直接停在玩完那一屏，reply 是服务器随后回来的 run。
   图的地址由外面给：demo.make(art)。样例只有《最后一件失物》那种东西，不带剧情、不带地点名。 */
const RUN = { v: 1, enabled: true, pet: null, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [] };
const LEG = {
  turn: { thing: 'gramo', part: 'crank' }, code: { thing: 'telegraph', part: 'knob' }, strike: { thing: 'clock', part: 'hand' },
  catch: { thing: 'rail', part: 'rope', count: 7 }, hide: { thing: 'portico', part: 'wing', cover: 'column' }, toss: { thing: 'mailbox', part: 'stamp', count: 7 }
};
const leg = (play, m, o) => Object.assign({ play, stop: 3, carry: 'card', m, m0: 400, arrived: m === 0, got: false, done: false }, LEG[play], o);
function make(art) {
  const p = (l, o, x) => Object.assign({ props: Object.assign({ show: true, run: RUN, data: Object.assign({ leg: l, anchor: { chapter: 2, line: 5 }, art, seed: 7 }, x) }, o) });
  const s = {
    没配东西: p(null), 远: p(leg('turn', 360)), 近: p(leg('turn', 120, { got: true })), 刨到: Object.assign(p(leg('turn', 150)), { at: 5200 }), 到了: Object.assign(p(leg('turn', 0, { got: true })), { at: 3000 }),
    做过了: Object.assign(p(leg('turn', 0, { got: true, done: true })), { at: 3000 }), 没饼干: p(leg('toss', 300), null, { snack: 0 }), 只有字: Object.assign(p(leg('strike', 0, { thing: null, word: '剪刀', got: true })), { at: 3000 }),
    最长的一句: Object.assign(p(leg('turn', 300)), { say: '拨 12356，有人会听你说。' }), 不动: Object.assign(p(leg('turn', 150), { reduced: true }), { at: 4000 })
  };
  Object.keys(LEG).forEach(k => { s['玩_' + k] = Object.assign(p(leg(k, 0, { got: true })), { play: true, at: { turn: 1500, code: 1500, strike: 1700, catch: 4200, hide: 3600, toss: 900 }[k] }); });
  s.玩完_等着 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'win' }); s.玩完_断网 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'win', at: 7500 });
  s.玩完_幸运 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'win', reply: Object.assign({}, RUN, { stat: { hp: 4, sta: 6, luck: 3 }, deeds: [3] }) }); s.玩完_没成 = Object.assign(p(leg('turn', 0, { got: true })), { finish: 'lose' });
  return s;
}
module.exports = { make, states: make({ base: '' }), RUN, LEG, leg };
