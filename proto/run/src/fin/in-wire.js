/* 把别处写好的开场接到这一页。开场文件原样放着不改，新版来了换掉 in-<主题>.js、.css 和 site/assets/in/<主题>/ 就行。
   差别只有一处：这三套写的时候，公用层落地后停 500 毫秒，它们自己的钟在这段里接着走；这一页的公用层只停 100 毫秒，少的 400 毫秒在这里补，不然落地后会往前跳一截。星尘是照这一页写的，不经过这里 */
['cyber', 'paper', 'survival'].forEach(look => { const k = 'in-' + look, o = DREAM.of[k], ADD = 400; if (!o) return;
  const ms = o.ms + ADD, at = o.land * o.ms, real = u => { const t = u * ms; return t <= at ? t / o.ms : t < at + ADD ? o.land : (t - ADD) / o.ms; };
  DREAM.of[k] = {...o, ms, land: at / ms, hold: o.hold * o.ms / ms, prep: T => o.prep(T), async build(...a) { const m = await o.build(...a); return {frame: (u, n) => m.frame(Math.min(1, real(u)), n), wait: n => m.wait && m.wait(n), raw: m}; }}; });
