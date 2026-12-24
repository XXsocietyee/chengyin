// 把故事页那张纸（dice/flat-8 3e4b8bec 的 story/ground.js，原样调用）按五色各烘一张大的，给 平纸.py 当地的底色和纤维。
// node 烘纸.mjs <ground.js> <proto-world.js> <输出目录>
//   sheet-<色>.png  1600×1760 点，3 倍；near-<色>.png 同一张纸脚下那块，8 倍；story-<色>.png 故事页一屏 390×844，验收拿它比
// 金箔屑不要（任务书第 1 条）；红边线、黄斑在纸的四边，渲染时裁掉。
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'
const rq = createRequire('/opt/'); let pw; try { pw = rq('playwright') } catch (e) { pw = createRequire(import.meta.url)('playwright') }
const [G, PW, OUT] = process.argv.slice(2), src = fs.readFileSync(G, 'utf8'), P = (0, eval)('(' + fs.readFileSync(PW, 'utf8').match(/const PAPER = (\{[\s\S]*?\n\});/)[1] + ')')
fs.mkdirSync(OUT, { recursive: true }); const b = await pw.chromium.launch()
const one = async (pal) => {
  const p = await b.newPage(); await p.setContent('<body></body>')
  const run = (W, H, s, crop, gold) => p.evaluate(async ([src, P, pal, W, H, s, crop, gold]) => {
    window.wx = { createOffscreenCanvas: ({ width, height }) => { const c = document.createElement('canvas'); c.width = width; c.height = height; return c } }
    const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, () => ({}))
    const T = JSON.parse(JSON.stringify(P)); if (!gold) delete T[pal.toUpperCase()].gold
    const o = m.exports.open({ PAPER: T, create: () => ({ C: { ink: [0, 0, 0] }, fam: 'paper' }), free() {} }, { style: 'PAPER', palette: pal }, W, H), [x, y, w, h] = crop || [0, 0, W, H], c = document.createElement('canvas'); c.width = w * s; c.height = h * s
    const g = c.getContext('2d'); g.scale(s, s); g.translate(-x - o.x, -y - o.y); o.paint(g); return c.toDataURL('image/png').slice(22)
  }, [src, P, pal, W, H, s, crop, gold]).then((d) => Buffer.from(d, 'base64'))
  fs.writeFileSync(path.join(OUT, `story-${pal}.png`), await run(390, 844, 1, null, true))
  fs.writeFileSync(path.join(OUT, `sheet-${pal}.png`), await run(1600, 1760, 3))
  fs.writeFileSync(path.join(OUT, `near-${pal}.png`), await run(1600, 1760, 8, [608, 1312, 384, 416])); await p.close(); console.log(pal)
}
await Promise.all((process.argv[5] || 'default,blue,red,white,yellow').split(',').map(one)); await b.close()
