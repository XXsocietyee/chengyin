/* 这一段路上该发生什么。纯逻辑，不碰微信，也不知道地点名。
   leg = {thing, part, play, count, m, m0, arrived, got, done, stop?}，m 由外面传进来，这里不定位。
   const mem = create();  const r = update(mem, leg);  r.mem 留着下次用，r.events 是这一次该演的。
   事件：{k:'chat'|'dig'|'near'|'here', say: 类别, line: 固定的一句}。每件事在一段路里只发生一次；换了一段就重新算。 */
const { NEAR, chatOf } = require('./lines.js');
const SNIFF = 90, HERE = 20, CHAT = .8, DIG = .55;
const ROAD = 130, REST = 27, STEP = 8 / ROAD;   // 东西一开始在镜头前多远（原型里的单位），到了还剩多远；攒够 STEP 才往前挪一截，照原型：定位一米一米地来，它不会一直原地踏步
const has = leg => !!(leg && (leg.thing || leg.word || leg.play || leg.m0));
const keyOf = leg => has(leg) ? [leg.stop == null ? '' : leg.stop, leg.thing || leg.word || '', leg.part || '', leg.play || ''].join('|') : '';
const here = leg => has(leg) && !!(leg.arrived || (leg.m != null && leg.m <= HERE));
/* 走了多少，0～1。只进不退：定位抖一下，东西不会忽远忽近 */
function gone(leg) { if (!has(leg)) return 0; if (here(leg)) return 1; const m0 = Math.max(1, leg.m0 || leg.m || 1); return Math.max(0, Math.min(1, 1 - (leg.m == null ? m0 : leg.m) / m0)); }
/* 东西离镜头多远 */
const away = u => REST + ROAD * (1 - u);
const create = () => ({ key: null, said: {}, u: 0 });
/* 问的是 leg.ask 里第几句，从 0 数。k 是小游戏里的第几句：没写全的那几句它不出，这里要数回原来的位置 */
const asked = (leg, k) => { let n = -1; return (leg && leg.ask && leg.ask.items || []).findIndex(q => q && q.q && q.say && ++n === k); };
/* 这一站问话送的那件。没有就给 null */
const given = (run, stop) => (run && Array.isArray(run.items) ? run.items : []).find(q => q && q.from === 'ask' && String(q.stop) === String(stop)) || null;
function update(mem, leg) {
  const key = keyOf(leg), same = mem && mem.key === key, said = same ? Object.assign({}, mem.said) : {}, events = [], g = gone(leg), u = !same ? g : g >= 1 || g - mem.u > STEP ? Math.max(mem.u, g) : mem.u;
  const once = (k, e) => { if (said[k]) return; said[k] = 1; if (e) events.push(Object.assign({ k }, e)); };
  if (key) {
    const at = u >= 1, m = leg.m == null ? leg.m0 : leg.m, m0 = Math.max(1, leg.m0 || m || 1);
    if (at) { once('chat'); once('near'); }      // 直接就到了：路上那几句不补
    if (!at && m > SNIFF && m < m0 * CHAT) { const line = chatOf(leg.stop); once('chat', line ? { say: 'chat', line } : { say: 'chat' }); }
    if (leg.part && !leg.got && (at || m <= m0 * DIG)) once('dig', { say: 'dig' });
    if (!at && m <= SNIFF) { once('chat'); once('near', NEAR[leg.thing] ? { line: NEAR[leg.thing] } : { say: 'near' }); }
    if (at) once('here', { say: 'here' });
  }
  return { mem: { key, said, u }, events };
}
module.exports = { SNIFF, HERE, ROAD, REST, create, update, gone, here, has, keyOf, away, asked, given };
