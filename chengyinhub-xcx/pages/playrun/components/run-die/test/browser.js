/* 把 engine/ 原样装进普通浏览器。只给测试和截图用，不进小程序逻辑。
   字体：原型的霞鹜文楷要有才像，路径从 FONT 环境变量来。 */
const env = require('node:process').env, fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
function bundle() {
  const files = ['stub/skin.js'].concat(fs.readdirSync(path.join(root, 'engine')).map(f => 'engine/' + f));
  return `window.RD=(()=>{const D={${files.map(f => JSON.stringify(f) + ':function(module,exports,require){' + fs.readFileSync(path.join(root, f), 'utf8') + '\n}').join(',')}},C={};const get=(from,id)=>{const p=from.split('/').slice(0,-1);id.split('/').forEach(s=>s==='..'?p.pop():s!=='.'&&p.push(s));let k=p.join('/');if(!D[k])k+='.js';if(!C[k]){const m=C[k]={exports:{}};D[k](m,m.exports,i=>get(k,i));}return C[k].exports;};return {...get('x','./engine/scene'),...get('x','./engine/die'),...get('x','./stub/skin')};})();`;
}
/* 下面这段在页面里跑 */
const PAGE = `
    /* 一格画面：底色和地面照原型的颜色铺，动画全靠手动 tick */
    window.cell = (o, W = 390, H = 844) => {
      const G = RD.skin(o.look, o.pal).ground, d = document.createElement('div'), c = document.createElement('canvas'), hz = 200 + (H - 350) * .1;
      d.className = 'c'; d.style.cssText = \`width:\${W}px;height:\${H}px;background:linear-gradient(rgba(0,0,0,\${o.look === 'paper' ? .78 : o.look === 'survival' ? .74 : 0}) 0 100%),linear-gradient(\${G.sky} \${hz}px,\${G.g2} \${hz}px,\${G.g1} 100%)\`; c.style.cssText = \`width:\${W}px;height:\${H}px\`; d.append(c); document.body.append(d);
      let t = 0; return RD.createScene({canvas: c, W, H, dpr: o.dpr || 1, look: o.look, pal: o.pal || 'default', reduced: o.reduced, canvas2d: (w, h) => { const q = document.createElement('canvas'); q.width = w; q.height = h; return q; }, clock: {now: () => t, raf: () => 0, caf() {}}});
    };
    window.rival = (S, n) => { const V = S.view, F = V.dist(V.Y(.4)) - 5; return RD.restDie(S, {n, d: F, x: V.W * F / V.f * .25, scale: 1.34}); };
    window.roll = async (S, K, n, wait, v) => { K.throw(v); S.tick(wait || 0); let r = null; K.land(n).then(q => { r = q; }); for (let i = 0; !r && i < 600; i++) { S.step1 ? S.step1() : S.tick(16.7); await 0; await 0; } return r; };
`;
async function open(w, h, dpr) {
  const {chromium} = require('playwright'), b = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']}), p = await b.newPage({viewport: {width: w, height: h}, deviceScaleFactor: dpr || 1}), errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  const font = env.FONT && fs.existsSync(env.FONT) ? `@font-face{font-family:"CY WenKai";src:url(data:font/woff2;base64,${fs.readFileSync(env.FONT).toString('base64')})}` : '';
  await p.setContent(`<style>${font}body{margin:0;display:flex;flex-wrap:wrap}.c{position:relative}canvas{display:block}</style><body></body>`);
  await p.addScriptTag({content: bundle()});
  if (font) await p.evaluate(`document.fonts.load('700 96px "CY WenKai"', '0123456789')`);
  await p.addScriptTag({content: PAGE});
  return {b, p, errors};
}
module.exports = {open, bundle};
