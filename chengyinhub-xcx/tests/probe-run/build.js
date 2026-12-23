// 拼出能直接打开的试验工程：node tests/probe-run/build.js <放到哪> [骰子组件目录]
// 骰子、宠物图地址、AppID 都从正式工程里取，不另存一份。
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const XCX = path.join(__dirname, '../..');
const [out, die = path.join(XCX, 'pages/playrun/components/run-die'), xcx = XCX] = process.argv.slice(2);
if (!out) throw new Error('要写放到哪个目录');
if (fs.existsSync(out) && !fs.existsSync(path.join(out, 'probe-run.txt'))) throw new Error(`${out} 里有别的东西，换一个目录`);

const copy = (a, b) => fs.cpSync(a, path.join(out, b), { recursive: true });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'probe-run.txt'), '由 tests/probe-run/build.js 生成，可以整个删掉。\n');
copy(path.join(__dirname, 'app'), '.');
copy(path.join(die, 'engine'), 'die/engine');
copy(path.join(die, 'stub'), 'die/stub');
copy(path.join(xcx, 'pages/playrun/skins/assets-manifest.js'), 'lib/assets-manifest.js');
copy(path.join(__dirname, 'README.md'), 'README.md');
fs.writeFileSync(path.join(out, 'pkg/filler.js'), `module.exports = '${crypto.randomBytes(450 * 1024).toString('base64')}';\n`);

const real = JSON.parse(fs.readFileSync(path.join(xcx, 'project.config.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'project.config.json'), JSON.stringify({
  appid: real.appid,
  projectname: 'dice-probe',
  compileType: 'miniprogram',
  libVersion: real.libVersion,
  setting: { es6: true, enhance: true, minified: true, postcss: true, skylineRenderEnable: true },
  packOptions: { ignore: [{ type: 'file', value: 'README.md' }, { type: 'file', value: 'probe-run.txt' }] },
}, null, 2));
console.log(`好了：${path.resolve(out)}`);
