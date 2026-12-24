'use strict';
// REDO-KITS-BRIEF 规则 2–3:scripts/skyline-webview-equiv.js 本身的行为(负控取自被回退的 cloud-7 两处真错)。
const test = require('node:test');
const assert = require('node:assert/strict');
const { compare, parse } = require('../../scripts/skyline-webview-equiv.js');

test('删掉的声明必须在同一选择器里原样还在;挪位置 / 换行不算删', () => {
  const base = '.a { color: #000; background: #000; }\n.b { margin: 0 }';
  assert.deepEqual(compare(base, '.a {\n  background:  #000;\n  color: #000;\n}\n.b { margin: 0; }').removed, []);
  // 负控(cloud-7 blindtaste):.bt__lid 的 background:#000 被删,WebView 变了
  const r = compare('.bt__lid { background: #000; border-radius: 8rpx; }', '.bt__lid { border-radius: 8rpx; }');
  assert.deepEqual(r.removed, [{ selector: '.bt__lid', decl: 'background: #000' }]);
});

test('带 Skyline 门的选择器随便加;不带门的新增 / 改写算改 WebView', () => {
  const base = '.a { color: #000; }';
  assert.deepEqual(compare(base, base + '\n.k--sky .a { color: #111; }\n.st--sky .a { box-shadow: none; }').added, []);
  assert.deepEqual(compare(base, '.a { color: #000; letter-spacing: 2rpx; }').added, [{ selector: '.a', decl: 'letter-spacing: 2rpx' }]);
  const changed = compare('.a { letter-spacing: .04em; }', '.a { letter-spacing: 1.2rpx; }');
  assert.equal(changed.removed.length, 1); assert.equal(changed.added.length, 1);
});

test('编译检查:规则块里再开选择器 / 花括号不配平都报;@media 与 @keyframes 可以嵌套', () => {
  // 负控(cloud-7 blindtaste:规则插进未闭合的块 → 上传时 WXSS 编译失败)
  assert.equal(parse('.bt__step-no { color: #000;\n.bt__step-l { margin: 0 }\n}').errors.length, 1);
  assert.equal(parse('.a { color: #000;').errors.length, 1);
  assert.equal(parse('.a { color: #000; } }').errors.length, 1);
  const ok = parse('@media (prefers-reduced-motion: reduce) { .a { animation: none } }\n@keyframes k { 0% { opacity: 0 } 100% { opacity: 1 } }');
  assert.deepEqual(ok.errors, []);
  assert.ok(ok.blocks.has('@keyframes k > 0%'));
  assert.ok(ok.blocks.has('@media (prefers-reduced-motion: reduce) > .a'));
});

test('等价改写:允许清单里 decl(原)+ to(新)一起登记才两边都放行;只登原声明时新声明仍报改 WebView', () => {
  const fs = require('node:fs'); const path = require('node:path');
  // 只验配对逻辑:用 compare 拿到 removed / added,再按清单规则判
  const r = compare('.a { letter-spacing: .04em; font-size: var(--t); }', '.a { letter-spacing: calc(var(--t) * .04); font-size: var(--t); }');
  const entry = { selector: '.a', decl: 'letter-spacing: .04em', to: 'letter-spacing: calc(var(--t) * .04)' };
  assert.deepEqual(r.removed.map((x) => x.decl), [entry.decl]);
  assert.deepEqual(r.added.map((x) => x.decl), [entry.to]);
  const src = fs.readFileSync(path.join(__dirname, '../../scripts/skyline-webview-equiv.js'), 'utf8');
  assert.match(src, /allowedTo = \(file, x\) => allow\.some\(\(a\) => a\.file === file && a\.selector === x\.selector && a\.to === x\.decl\)/);
  assert.match(src, /\^skyline-webview-equiv-allow\(\\\.\[\\w-\]\+\)\?\\\.json\$/, '各车道各一份清单');
});

test('Skyline Q53 match 连线:形状与填色在 ::before(遮罩经行内 --ma-m),元素本身透明;WebView 同色同形', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const root = path.join(__dirname, '../..');
  const w = fs.readFileSync(path.join(root, 'pages/playkit/components/playkit-match/index.wxml'), 'utf8');
  const s = fs.readFileSync(path.join(root, 'pages/playkit/components/playkit-match/index.wxss'), 'utf8');
  assert.match(w, /style="[^"]*--ma-m:url\(\{\{item\.mask\}\}\);[^"]*"/);
  assert.doesNotMatch(w, /mask-image:url\(\{\{item\.mask\}\}\)/, '遮罩不再挂在带过渡的元素上');
  assert.match(s, /\.ma__lines \.ma__line \{[^}]*background: transparent;/);
  assert.match(s, /\.ma__lines \.ma__line::before \{ content: ""; position: absolute; left: 0; top: 0; right: 0; bottom: 0; background: var\(--gk-hi\); -webkit-mask-image: var\(--ma-m\); mask-image: var\(--ma-m\);/);
});

test('只跳过 pages/playrun 这一个目录:旧页面改了、删了、搬进来改了仍会被抓,名字像的目录也抓;playrun 自己写坏了也抓', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync, spawnSync } = require('node:child_process');
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'equiv-')), mini = path.join(repo, 'chengyinhub-xcx');
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { stdio: 'pipe' });
  const put = (f, s) => { const p = path.join(mini, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
  const long = Array.from({ length: 20 }, (_, i) => `.m${i} { color: #00${i + 10}; }`).join('\n');
  try {
    git('init', '-q'); put('scripts/skyline-webview-equiv.js', fs.readFileSync(path.join(__dirname, '../../scripts/skyline-webview-equiv.js')));
    put('pages/play/index.wxss', '.a { color: #000; }'); put('pages/topic/old.wxss', long); git('add', '-A'); git('commit', '-qm', 'base'); git('tag', 'base');
    const run = (change) => {
      git('checkout', '-q', '-f', 'base'); git('clean', '-qfd'); Object.entries(change).forEach(([f, s]) => (s === null ? fs.rmSync(path.join(mini, f)) : put(f, s))); git('add', '-A');
      const r = spawnSync(process.execPath, [path.join(mini, 'scripts/skyline-webview-equiv.js'), '--base', 'base'], { encoding: 'utf8' }); return [r.status, r.stdout];
    };
    const fresh = { 'pages/playrun/components/x/index.wxss': '.x { color: #fff; }' };
    assert.equal(run(fresh)[0], 0, 'playrun 新写的不比');
    for (const [why, change, say] of [
      ['旧页面改了颜色', { ...fresh, 'pages/play/index.wxss': '.a { color: #111; }' }, /✗ pages\/play\/index\.wxss/],
      ['旧页面加了没门的样式', { ...fresh, 'pages/play/index.wxss': '.a { color: #000; }\n.b { top: 0; }' }, /✗ pages\/play\/index\.wxss/],
      ['旧样式文件删了', { ...fresh, 'pages/play/index.wxss': null }, /pages\/play\/index\.wxss: 文件被删了/],
      ['旧文件搬进 playrun 又改了', { 'pages/topic/old.wxss': null, 'pages/playrun/old.wxss': long.replace('#0010', '#fff') }, /✗ pages\/playrun\/old\.wxss/],
      ['名字像的目录', { 'pages/playrunner/a.wxss': '.x { color: #fff; }' }, /✗ pages\/playrunner\/a\.wxss/],
      ['playrun 花括号没闭合', { 'pages/playrun/a.wxss': '.x { color: #fff;' }, /编译:/],
    ]) { const [code, out] = run(change); assert.equal(code, 1, why); assert.match(out, say, why); }
  } finally { fs.rmSync(repo, { recursive: true, force: true }); }
});
