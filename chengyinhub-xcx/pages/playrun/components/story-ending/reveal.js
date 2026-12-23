/* 最后几行怎么出来：四套主题各一种，照网页 index.html 的 revealText、paperWrite（速度照 inkIO 那张表）。纯函数。
   plan(look, 段落, still) → 每段 { blur: 整段从糊到清的毫秒, rows: [{ at, chars: [[字, 几时, 多久]] }] }
   星尘一行一行对上焦；纸本一支笔从头写到尾，逗号停一下、句号停久一点；末世的字乱着凝出来，整段慢慢变清；城市一个字一个字打。 */
const SPEED = { stardust: 1.6, paper: 2.4, survival: 1.4, cyber: 1.8 };
const PUNCT = /[，、；：。！？…,.;:!?”」』）]/, STOP = /[。！？…!?]/, BEAT = /[，。、；：！？]/;
/* 网页的 rng：同一段字，每次写的快慢一样 */
const rng = (seed) => { let s = seed; return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const HOW = {
  stardust: (rows) => ({ ms: rows.length * 140 + 900, rows: rows.map((r, i) => ({ at: i * 140, chars: null })) }),
  paper(rows, text, pen) {
    const k = Math.sqrt(SPEED.paper), per = 50 / k, rnd = rng((text.length * 131 + text.charCodeAt(0)) | 0), t0 = pen.free ? Math.min(2500, pen.free + 120) : 0;
    let t = t0;
    const out = rows.map((r) => {
      const chars = Array.from(r).map((c) => { const p = PUNCT.test(c), d = per * (p ? 0.45 : 0.78 + rnd() * 0.5), at = t; t += d + (p ? (STOP.test(c) ? 230 : 120) / k : 0); return [c, at, d]; });
      t += 60 + rnd() * 50;
      return { at: 0, chars };
    });
    pen.free = t;
    return { ms: t + 700, rows: out };
  },
  survival(rows, text) {
    const n = Array.from(rows.join('')).length, span = Math.min(1400, 500 + n * 9) / SPEED.survival, rnd = rng(n * 131 + text.charCodeAt(0));
    let i = 0;
    return { ms: span + 700, blur: Math.round(span + 500), rows: rows.map((r) => ({ at: 0, chars: Array.from(r).map((c) => [c, (i++ / n) * span * 0.45 + rnd() * span * 0.55, 700]) })) };
  },
  cyber(rows, text) {
    const rnd = rng(text.length * 131 + text.charCodeAt(0));
    let t = 0;
    const out = rows.map((r) => ({ at: 0, chars: Array.from(r).map((c) => { const at = t; t += (BEAT.test(c) ? 120 : 18 + rnd() * 34) / SPEED.cyber; return [c, at, 1]; }) }));
    return { ms: t, rows: out };
  },
};

/* paras = [{ text, rows }]。几段同时进来，纸本只有一支笔，后一段等前一段写完 */
function plan(look, paras) {
  const pen = { free: 0 }, a = paras.map((p) => HOW[HOW[look] ? look : 'stardust'](p.rows, p.text, pen));
  return { paras: a, ms: Math.round(a.reduce((m, p) => Math.max(m, p.ms), 0)) };
}

module.exports = { plan, rng };
