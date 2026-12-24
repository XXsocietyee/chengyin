/* 跟它说一句别的。纯逻辑，不碰 wx：发一句、最多等三秒、没说成就换成现成的台词。
   createChat({ after(毫秒, fn) → 取消, send(号, {text, pet, stop, v}), think(), done({lines, ai?, do?}), ctx(), wide?() })
     ask({text, pet, stop}) → 收下了没有；heard(号, 回话)；drop() 不要了，回来也不说；busy 在等
   回话是后端那一格：{ok:true, line, ai:true} 或 {ok:false, why}。玩家的字只在 send 里过一下手，不留。 */
const W = require('./lines.js'), { len } = require('../run-pet/bubble.js');
const MAX = 60, SLOW = 3000, TAG = 'AI 生成', LEAST = 450 /* 「…」至少露这么久，同点着问的那排 */, WIDE = 26 /* 一个气泡放得下几个字 */;
const said = id => W.answer(id, {}).lines, only = id => said(id)[0], bare = t => t.replace(/[\s，。！？、…,.!?~～]/g, '');

/* 没说成时说哪一句，全是现成的。next(哪一组, 几句) 给这回轮到第几句 */
const MISS = {
  topic: () => [said('answer')],                                         // 问剧情、答案、走法：不告诉
  unsafe: () => [[only('story')], [W.SAY.chat[0]]],
  again: () => [[only('cute')], [W.SAY.chat[2]], [W.SAY.chat[0]]],       // 慢、断网、出错：再说一遍也许就成了
  rest: () => [[W.SAY.chat[2]], [W.SAY.chat[0]], [W.SAY.chat[1]]]        // 没开、次数用完：不招呼他再说
};
const GROUP = { topic: 'topic', unsafe: 'unsafe', off: 'rest', limit: 'rest' };
const HURT = /难受|难过|想哭|不想活|想死|自杀|自残|活不下去|活着没意思|撑不住/;
function miss(why, text, c, next) {
  if (HURT.test(text)) return W.answer('sad', c);                        // 心里难受的，不拿玩笑话接
  const same = why !== 'unsafe' && W.asks(c).find(q => bare(q.q) === bare(text)); if (same) return W.answer(same.id, c);
  const k = GROUP[why] || 'again', a = MISS[k](); return { lines: a[next(k) % a.length], do: {} };
}

/* 气泡放不下的，一句一句说：先按句子拆，再按逗号，再不行对半断；数字不拆开。wide 是一个气泡放得下几个字 */
const once = (a, wide) => a.reduce((o, q) => { const z = o.length - 1; if (z >= 0 && len(o[z] + q) <= wide) o[z] += q; else o.push(q); return o; }, []);
function cut(line, wide = WIDE) {
  if (len(line) <= wide) return [line]; for (const re of [/[^。！？!?…]*[。！？!?…]+|[^。！？!?…]+$/g, /[^，、；,;]*[，、；,;]+|[^，、；,;]+$/g]) { const a = line.match(re); if (a && a.length > 1) return once([].concat(...a.map(q => cut(q, wide))), wide); }
  const c = Array.from(line); let n = Math.ceil(c.length / 2); while (n < c.length - 1 && /[\w.]/.test(c[n]) && /[\w.]/.test(c[n - 1])) n++; if (n >= c.length - 1 && c.length < 3) return [line]; return cut(c.slice(0, n).join(''), wide).concat(cut(c.slice(n).join(''), wide));
}

/* 玩家打的：去掉头尾空格、换行；空的不算，最多 60 */
const clean = t => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
const fits = t => !!t && t.length <= MAX;

function createChat(o) {
  let n = 0, now = null; const turn = {}, next = k => (turn[k] = turn[k] == null ? 0 : turn[k] + 1);
  const end = (j, r) => { if (now !== j || j.r) return; j.r = r; j.slow(); if (j.ripe) tell(j); };
  const tell = j => { now = null; o.done(Object.assign({}, j.r, { lines: [].concat(...j.r.lines.map(l => cut(l, o.wide && o.wide()))) })); };
  const fail = (j, why) => end(j, miss(why, j.text, o.ctx(), next));
  return {
    ask({ text, pet, stop }) {
      const t = clean(text); if (now || !fits(t)) return false;
      const j = now = { id: ++n, text: t }; o.think();
      j.slow = o.after(SLOW, () => fail(j, 'slow')); j.least = o.after(LEAST, () => { j.ripe = 1; if (j.r) tell(j); });
      o.send(j.id, { text: t, pet, stop, v: 1 }); return true;
    },
    heard(id, res) {
      const j = now; if (!j || j.id !== id) return; const line = res && res.ok === true && res.ai === true && typeof res.line === 'string' ? clean(res.line) : '';
      if (line) end(j, { lines: [line], ai: true, do: {} }); else fail(j, res && res.why || 'error');
    },
    drop() { const j = now; now = null; if (j) { j.slow(); j.least(); } },
    get busy() { return !!now; }
  };
}
/* 键盘上面还剩一截：它往后退几步，脚站在输入框上面，头上留一个气泡。退到 near=.35 还不够（小屏），整块地往上挪一点。
   top 是顶上那排的底，bar 是输入框的上沿 → {near, sink} */
function stand(v, top, bar) {
  const feet = bar - 10, high = v.tall * 1.3, k = (feet - v.hor) / (v.foot - v.hor), room = (feet - top - 64) / high, near = Math.round(Math.max(.35, Math.min(.99, k, room)) * 1000) / 1000;
  return { near, sink: Math.max(0, Math.ceil(v.hor + (v.foot - v.hor) * near - feet)) };
}
module.exports = { MAX, SLOW, LEAST, TAG, createChat, stand, miss, cut, clean, fits };
