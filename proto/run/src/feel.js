/* 看得见的后果：扣一点 HP、只剩 1、一次答对得一颗星、掷出 20。哪种题都走这里，题自己不用管。
   图形和怎么裂都在 hp.js：四套是四种材质，整块实心。只有顶上这一颗在演，题目上不再另放一颗。 */
const FEEL = (() => {
  let row = null, rt = 0;
  const X = () => JN.X && JN.X(), inkOf = () => { const x = X(); return !x ? HPX.inkOf(SCR) : /-dot$/.test(x.kind.id) ? getComputedStyle(x.root.querySelector('.jn-h')).color : x.C.ink; };
  /* 只在变的那一刻出来：一颗图形配「HP 4/5」「幸运 3/5」。HP 只剩 1 时留着，一直跳到这道题做完 */
  function strip(k, n) { clearTimeout(rt); row && row.remove(); const x = X(), r = row = h('div', {class: 'fl'}); r._c = HPX.chip({k, n, max: ST()[STAT_META[k].max], ink: inkOf(), big: 1}); r.append(r._c.el); (x ? x.root : ph()).append(r); if (!DICE.still()) r.animate([{opacity: 0, transform: 'translateY(-10px)'}, {opacity: 1, transform: 'none'}], {duration: 200, easing: 'ease-out'}); return r; }
  const gone = (r, ms) => { rt = setTimeout(() => { r.classList.add('bye'); setTimeout(() => r.remove(), 320); if (row === r) row = null; }, ms); };
  function hit(a, el) { const e = h('i', {class: 'fl-h'}); ph().append(e); setTimeout(() => e.remove(), 620); if (!el && X()) return; /* 题里答错只有红边，整屏不晃 */ el = el || SCR; if (DICE.still() || !el) return; el.animate([0, -1, .85, -.55, .3, 0].map((v, i) => ({translate: v * a + 'px ' + (i % 2 ? .3 : -.3) * v * a + 'px'})), {duration: 300, easing: 'ease-out'}); }

  /* 顶上那一颗自己演：红一下，0.33 秒后放大、裂开、合上，数字翻下去，缩回来 */
  function lose(v0, v1) {
    const still = DICE.still(), r = strip('hp', v0), act = () => { if (!r.isConnected) return; r._c.to(v1); SFX.cue('lose'); v1 === 1 ? r.classList.add('last') : gone(r, (still ? 0 : HPX.LONG) + 900); };
    hit(8); vibrate([30, 30, 60]); SFX.cue('no'); if (still) return act(); setTimeout(() => { vibrate(40); act(); }, 330);
  }
  function gain(k, v0, v1) { const r = strip(k, v0); r._c.to(v1); vibrate(16); SFX.cue('gain'); if (v1 > 1 || k !== 'hp') gone(r, 1500); }

  const API = {lose, gain, hit};

  /* 接到规则上 */
  const _sa = statAdd; statAdd = function (k, d, why) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0) lose(v0, v0 + q); else if (k === 'hp' && q > 0 && X() && !HEAL.on) gain('hp', v0, v0 + q); return q; };
    const _ow = JN.onwin; JN.onwin = () => { _ow && _ow(); const x = X(); if (!x || x.kind.id === 'story') return; if (row && row.classList.contains('last')) row.classList.remove('last'), gone(row, 200); if (x.st._missed) return SFX.cue('ok2'); SFX.cue('ok'); const v = ST().luck; setTimeout(() => X() === x && gain('luck', v, Math.min(5, v + 1)), DICE.still() ? 0 : 650); };
  return API;
})();
