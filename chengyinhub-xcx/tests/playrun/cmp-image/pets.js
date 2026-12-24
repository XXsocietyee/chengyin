'use strict';
// PETS=ok（一次圈对）或 PETS=ok2（圈错过再圈对） node tests/playrun/cmp-image/six.js image <主题> --long
// 不截图：从判对那一帧起，每一帧（16 毫秒）看宠物画的是哪个动作、气泡在不在，打印变了的那几帧。PETS_WIDE=1 另打印说完前后手张多宽（不透明的地方左右差多少，按 150 宽的格子算）。PETLAG=150 让小程序每张宠物图晚这么多毫秒才到。
const WATCH = ([isP, c]) => {
  const G = () => eval(c), wide = (cv, k) => { const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, Math.round(h * 0.86)).data; let a = w, b = 0; for (let i = 3, n = 0; i < d.length; i += 4, n += 1) if (d[i] > 60) { const x = n % w; if (x < a) a = x; if (x > b) b = x; } return b > a ? Math.round((b - a) / k) : 0; };
  let t0 = null, was = ''; const L = window.PETLOG = [], W = window.PETWIDE = []; let drew = '-';
  const look = (now) => {
    if (t0 == null && G() && G().ph === 'win') t0 = now; if (t0 == null) return;
    let v, cv, k;
    if (isP) { const q = PET.p, C = document.querySelector('#ph').classList, on = C.contains('by-ok') && C.contains('by-in'); v = [JN.X().ph === 'read' ? '读' : '演', on ? q.a.state : '-', on && q.el.querySelector('.pt__bub').classList.contains('on') ? '气泡' : '-']; if (on) { cv = q.a.cv; k = 480 / 150; } } else {
      const s = SHOT.live.s, q = s.selectComponent('.qs__pet'), e = q && q._core; if (e && !e._seen) { e._seen = 1; const f = e.step; e.step = () => { const r = f(); drew = r.st.name || '-'; return r; }; }
      v = [s.data.st.read ? '读' : '演', !e || e.away ? '-' : drew, e && q.data.line ? '气泡' : '-']; if (e && !e.away && q._cv) { cv = q._cv; k = q._k; }
    }
    if (v.join() !== was) { was = v.join(); L.push([Math.round(now - t0), ...v]); } if (window.PETWIDTH && cv) W.push([Math.round(now - t0), wide(cv, k)]);
  };
  const raf = isP ? (f) => requestAnimationFrame(f) : (f) => SHOT.clock.raf(f), step = (t) => { look(isP ? performance.now() : t); raf(step); }; raf(step);
};
async function pets(S, isP, h) {
  const p = S.page, { c, till, path_, lift, loop } = h; await S.go(6000 - S.t);
  if (process.env.PETS === 'ok2') { await path_(S, isP, loop(3), 1300, [], []); await lift(S); await till('bad'); await S.go(5000); }
  await path_(S, isP, loop(2), 1300, [], []); await p.evaluate(WATCH, [isP, c]); if (!isP && process.env.PETLAG) await p.evaluate((ms) => { HTMLCanvasElement.prototype.createImage = () => { const im = new Image(); let f = null; Object.defineProperty(im, 'onload', { get: () => f, set(v) { f = v; } }); im.addEventListener('load', () => SHOT.clock.wait(ms).then(() => f && f())); return im; }; }, Number(process.env.PETLAG)); await lift(S); const t0 = S.t;
  while (S.t - t0 < 6400) { const t = S.t - t0; await S.draw(t > 2600 && t < 2900 ? 1 : 0); if (process.env.PETS_WIDE) await p.evaluate((v) => { window.PETWIDTH = v; }, t > 4700 && t < 5500); await S.go(16); if (t > 2600) await p.waitForTimeout(15); }
  const L = await p.evaluate(() => window.PETLOG), read = (L.find((x) => x[1] === '读') || [0])[0];
  console.log(`${isP ? '网页  ' : '小程序'} ${h.look} ${process.env.PETS}\n` + L.map((x) => `  判对后 ${x[0]}（读回复后 ${x[0] - read}）：${x.slice(1).join(' ')}`).join('\n'));
  if (process.env.PETS_WIDE) console.log(`${isP ? '网页  ' : '小程序'} 手张多宽 ` + (await p.evaluate(() => window.PETWIDE)).map((x) => `${x[0] - read}:${x[1]}`).join(' '));
}
module.exports = { pets };
