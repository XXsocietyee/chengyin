// 出图：node shots.js <放哪儿>。390×867、2 倍；真组件、真背包、真结算卡，数是编的。要有 playwright。
const fs = require('fs'), os = require('os'), path = require('path'), Module = require('module'), { chromium } = require('playwright');
const C = path.join(__dirname, '../..'), X = path.join(C, '../../..'), out = path.resolve(process.argv[2] || 'shots'), M7F = path.join(X, 'tests/playrun/m7-f/shots.js');
const m = new Module(M7F, module); m.filename = M7F; m.paths = module.paths; m._compile(fs.readFileSync(M7F, 'utf8').replace(/main\(\)\.catch[^\n]*/, 'module.exports = tool();'), M7F);
const { shoot, host } = m.exports, LOOKS = { stardust: 'default', paper: 'yellow', survival: 'default', cyber: 'default' };
const JOBS = [[path.join(C, 'run-feel'), ['HP平时', 'HP扣一点', 'HP只剩1', 'HP加回来', '得幸运']], [path.join(C, 'run-ball'), ['HP归零']], [host, ['物品', '归零', '结算满']]];
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch(), bad = new Set(), q = JOBS.flatMap(([dir, scenes]) => Object.entries(LOOKS).map(([look, pal]) => ({ dir, scenes, look, pal })));
  await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = q.shift());) {
    const r = await shoot(b, { dir: j.dir, looks: [j.look], pals: [j.pal], pet: 'peng', force: [], w: 390, h: 867, loose: true, scenes: j.scenes, out: fs.mkdtempSync(path.join(os.tmpdir(), 'hp-')) });
    r.shots.forEach((s) => fs.copyFileSync(s.file, path.join(out, path.basename(s.file)))); r.errors.filter((e) => !/Skyline|(tokens|theme-backpack)\.wxss:/.test(e)).forEach((e) => bad.add(e));
  } })); await b.close(); console.log(fs.readdirSync(out).length + ' 张'); if (bad.size) { console.log([...bad].join('\n')); process.exit(1); }
})();
