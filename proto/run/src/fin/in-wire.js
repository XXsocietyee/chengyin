/* 把别处写好的开场接到这一页。开场文件原样放着不改，新版来了换掉 in-<主题>.js、.css 和 site/assets/in/<主题>/ 就行。差别两处，都在这里补：
   1. 这三套写的时候，公用层落地后停 500 毫秒，它们自己的钟在这段里接着走；这一页的公用层只停 100 毫秒，少的 400 毫秒补上，不然落地后会往前跳一截。星尘是照这一页写的，不经过这里。
   2. 末世最后停在一块平的底色上，这一页真的掷骰那屏后面有天、有雨。底下那屏开了 350 毫秒以后镜头停稳，两边的阿蓬、骰子、地重合，就从这时候化过去，不让天一下子换掉。EASE 里删掉末世，就回到它自己的让开 */
{ const ADD = 400, EASE = {survival: [380, 850]};
  for (const look of ['cyber', 'paper', 'survival']) { const k = 'in-' + look, o = DREAM.of[k]; if (!o) continue;
    const ms = o.ms + ADD, at = o.land * o.ms, real = u => { const t = u * ms; return t <= at ? t / o.ms : t < at + ADD ? o.land : (t - ADD) / o.ms; }, ez = EASE[look];
    DREAM.of[k] = {...o, ms, land: at / ms, hold: o.hold * o.ms / ms, prep: T => o.prep(T), async build(root, ...a) { const m = await o.build(root, ...a); let n0 = 0;
      return {raw: m, wait: n => m.wait && m.wait(n), frame(u, n) { const v = Math.min(1, real(u)); m.frame(v, n); if (!ez) return; if (v < o.land - 1e-6) n0 = 0; else if (!n0) n0 = n; const q = n0 ? clamp((n - n0 - ez[0]) / (ez[1] - ez[0]), 0, 1) : 0; root.style.opacity = 1 - q * q * (3 - 2 * q); }}; }}; } }
