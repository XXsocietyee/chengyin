/* 把 engine/ 原样装进普通浏览器。只给测试和截图用，不进小程序逻辑。
   纸本的数字自带（engine/digits.js），不用再装字体。 */
const path = require('path'), root = path.join(__dirname, '..');
const {bundle: pack} = require('../../../../../scripts/dice-shot/bundle.js');
const bundle = () => pack(path.join(root, 'test/entry.js'), 'RD');
/* 下面这段在页面里跑 */
const PAGE = `
    /* 一格画面：底色和地面照原型的颜色铺，动画全靠手动 tick */
    window.cell = (o, W = 390, H = 844) => {
      const G = RD.floor(o.look, o.pal), d = document.createElement('div'), c = document.createElement('canvas'), hz = 200 + (H - 350) * .1;
      d.className = 'c'; d.style.cssText = \`width:\${W}px;height:\${H}px;background:linear-gradient(\${G.bg} \${hz}px,\${G.low} \${hz + 170}px)\`; c.style.cssText = \`width:\${W}px;height:\${H}px\`; d.append(c); document.body.append(d);
      let t = 0; return RD.createScene({canvas: c, W, H, dpr: o.dpr || 1, look: o.look, pal: o.pal || 'default', reduced: o.reduced, canvas2d: (w, h) => { const q = document.createElement('canvas'); q.width = w; q.height = h; return q; }, clock: {now: () => t, raf: () => 0, caf() {}}});
    };
    window.rival = (S, n) => { const V = S.view, F = V.dist(V.Y(.4)) - 5; return RD.restDie(S, {n, d: F, x: V.W * F / V.f * .25, scale: 1.34}); };
    window.roll = async (S, K, n, wait, v) => { K.throw(v); S.tick(wait || 0); let r = null; K.land(n).then(q => { r = q; }); for (let i = 0; !r && i < 600; i++) { S.step1 ? S.step1() : S.tick(16.7); await 0; await 0; } return r; };
`;
async function open(w, h, dpr) {
  const {chromium} = require('playwright'), b = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']}), p = await b.newPage({viewport: {width: w, height: h}, deviceScaleFactor: dpr || 1}), errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap}.c{position:relative}canvas{display:block}</style><body></body>`);
  await p.addScriptTag({content: bundle()});
  await p.addScriptTag({content: PAGE});
  return {b, p, errors};
}
module.exports = {open, bundle};
