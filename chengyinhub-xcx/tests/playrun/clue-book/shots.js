// 出图：node shots.js <放哪儿> [--w 320 --h 568] [--big 1.3] [--only 念头,人物]。真背包、真组件，四套外观；画布是截图工具的，不是真机。
const fs = require('fs'), os = require('os'), path = require('path'), Module = require('module'), { chromium } = require('playwright');
const X = path.join(__dirname, '../../..'), M7F = path.join(X, 'tests/playrun/m7-f/shots.js'), { bagWxml } = require('./wire.js'), S = require('./story.js');
const opt = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; }, big = Number(opt('--big', 1)), out = path.resolve(process.argv[2] || 'shots');
const read = fs.readFileSync;   // 字放大：只在读进来时把字号乘一下，源文件不动
if (big !== 1) fs.readFileSync = (f, ...a) => { const s = read(f, ...a); return /(panel-items\/book\/index|proto-bag\/index|play\/theme-backpack)\.wxss$/.test(String(f)) ? String(s).replace(/font-size:\s*([\d.]+)rpx/g, (_, n) => `font-size: ${n * big}rpx`) : s; };
const m = new Module(M7F, module); m.filename = M7F; m.paths = module.paths; m._compile(read(M7F, 'utf8').replace(/main\(\)\.catch[^\n]*/, 'module.exports = tool();'), M7F);
const { shoot, host } = m.exports, put = (f, fn) => fs.writeFileSync(path.join(host, f), fn(read(path.join(host, f), 'utf8')));
fs.writeFileSync(path.join(host, 'bag.wxml'), bagWxml(read(path.join(X, 'pages/play/theme-backpack.wxml'), 'utf8')).replace(/src="theme-/g, 'src="../../../../pages/play/theme-'));
put('index.wxml', (s) => s.replace('../../../../pages/play/theme-backpack.wxml', './bag.wxml'));
put('index.json', (s) => s.replace('"proto-bag":', '"clue-book": "/pages/playrun/components/panel-items/book/index",\n    "proto-bag":'));
put('index.wxss', (s) => s + '.pb-clue { background: rgba(127,127,127,.12); }\n');   // 真页面里这一条在 play-overlays.wxss
put('index.js', (s) => s.replace("tab: { type: String, value: 'items' }", "tab: { type: String, value: 'items' }, clueBook: { type: null, value: null }"));
fs.writeFileSync(path.join(host, 'demo.js'), `const { nodes, run } = require('../story.js'), S = ${JSON.stringify(S)};
const at = (name, clueBook, r, steps) => ({ component: true, host: 'width:100%;height:100%;--cy-color-status-danger:#E5484D;--cy-type-micro:10.4px', props: { tab: 'clues', nodes: nodes(3), run: run(r || '支线做完'), clueBook }, at: [], steps: [{ wait: 1500 }, ...(steps || []), { shot: name }] });
module.exports = { scenes: { 不给: at('不给', null), 念头: at('念头', { thoughts: S.T }), 人物: at('人物', { relations: S.R }), 代价: at('代价', { costs: S.C }), 没有线索: at('没有线索', { thoughts: S.T.slice(1), relations: S.R.slice(0, 1) }, '走故事'), 全有: at('全有', S.all), 很长: at('很长', S.many) } };`);
const LOOKS = { stardust: 'default', paper: opt('--paper', 'yellow'), survival: 'default', cyber: 'default' };
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch(), bad = new Set(), only = opt('--only', '不给,念头,人物,代价,没有线索,全有,很长').split(',');
  await Promise.all(Object.entries(LOOKS).map(async ([look, pal]) => {
    const r = await shoot(b, { dir: host, looks: [look], pals: [pal], pet: 'peng', force: [], w: Number(opt('--w', 390)), h: Number(opt('--h', 844)), loose: true, scenes: only, out: fs.mkdtempSync(path.join(os.tmpdir(), 'cb-')) });
    r.shots.forEach((s) => fs.copyFileSync(s.file, path.join(out, `${s.scene}-${look}.png`))); r.errors.filter((e) => !/(tokens|theme-backpack)\.wxss:/.test(e) && !/Skyline|proto-pop\/sheet/.test(e.replace(/.*panel-items.*/, ''))).forEach((e) => bad.add(e));
  })); await b.close(); console.log(fs.readdirSync(out).length + ' 张'); if (bad.size) { console.log([...bad].join('\n')); process.exit(1); }
})();
