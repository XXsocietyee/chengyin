'use strict';
/* gen-shared-copies —— 分包副本由规范源生成(AUDIT-1122 A5,2026-11-22) */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const gen = require('../../scripts/gen-shared-copies.js');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-copies-'));
  const put = (rel, body) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), body); };
  put('utils/motion.js', 'module.exports = 1;');
  put('pages/play/components/x/index.js',
    "const m = require('../../../../utils/motion.js');\nconst a = require('./art.js');\nconst url = '/pages/play/x';\n");
  put('pages/play/components/x/art.js', 'module.exports = 2;');
  const manifest = { families: [{
    name: 'x', source: 'pages/play/components/x', files: ['index.js', 'art.js'], rebaseRelativeRequires: true,
    replace: [['/pages/play/', '/pages/playkit/']],
    copies: ['pages/playkit/components/x', 'subA/components/x'],
  }] };
  return { dir, manifest };
}

test('A5:生成的副本按所在深度重算外部 require,家族内 require 与其余内容逐字保留', () => {
  const { dir, manifest } = fixture();
  try {
    gen.write(dir, gen.plan(dir, manifest));
    const deep = fs.readFileSync(path.join(dir, 'pages/playkit/components/x/index.js'), 'utf8');
    const shallow = fs.readFileSync(path.join(dir, 'subA/components/x/index.js'), 'utf8');
    assert.match(deep, /require\('\.\.\/\.\.\/\.\.\/\.\.\/utils\/motion\.js'\)/);
    assert.match(shallow, /require\('\.\.\/\.\.\/\.\.\/utils\/motion\.js'\)/);
    assert.match(shallow, /require\('\.\/art\.js'\)/);
    assert.match(shallow, /'\/pages\/playkit\/x'/);
    // 生成的相对路径真的能解析到同一个模块
    assert.equal(require(path.join(dir, 'subA/components/x/index.js')) !== undefined, true);
    assert.equal(fs.readFileSync(path.join(dir, 'subA/components/x/art.js'), 'utf8'), 'module.exports = 2;');
    assert.equal(gen.stale(gen.plan(dir, manifest)).length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('A5 负控:手改副本或缺副本都会被 --check 判出', () => {
  const { dir, manifest } = fixture();
  try {
    gen.write(dir, gen.plan(dir, manifest));
    fs.appendFileSync(path.join(dir, 'subA/components/x/art.js'), '// hand edit');
    fs.rmSync(path.join(dir, 'pages/playkit/components/x/index.js'));
    const bad = gen.stale(gen.plan(dir, manifest)).map((x) => x.dest).sort();
    assert.deepEqual(bad, ['pages/playkit/components/x/index.js', 'subA/components/x/art.js']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('A5:仓库里登记的副本全部等于生成结果', () => {
  const items = gen.plan();
  // 2026-12-08:玩法分包那份 cy-illus 副本(6 个文件)撤掉了(唯一用它的指认「结果确认中」改成一行字,预下载合计要 < 2MB),登记数 29 → 23
  assert.ok(items.length >= 23);
  assert.deepEqual(gen.stale(items).map((x) => x.dest), []);
});

/* ---- 减包 size-h(2026-12-24):副本只留用到的部分 ---- */
const ROOT = path.resolve(__dirname, '../..');
const manifest = require('../../scripts/shared-copies.json');
const trimmed = manifest.families.flatMap((f) => Object.entries(f.trim || {}).flatMap(([dir, rules]) => Object.entries(rules)
  .map(([file, rule]) => ({ family: f, file, rule, dest: path.posix.join(dir, file), src: path.posix.join(f.source, file) }))));

test('size-h:裁剪只留点名的导出和它们用到的顶层声明,副作用语句与注释里的字样不误判', () => {
  const src = [
    "'use strict'", "const A = require('./a.js')", 'const used = /[/*]"/.exec(`${A.x + "}"}`)', 'let n = 1, m = 2',
    '// 只给 b 用', 'function onlyB() { return n }', 'function a(x) { return used ? x : { m: 1, onlyB: 2 }.m }',
    'const b = () => onlyB()', 'a.tag = 1', 'module.exports = {', "  a, b, c: a, 'd': m,", '}',
  ].join('\n');
  const out = gen.trimJs(src, { exports: ['a', 'c'] }, { source: 's' });
  assert.match(out, /function a\(x\)/);
  assert.match(out, /a\.tag = 1/);
  assert.match(out, /const A = require/);
  assert.match(out, /module\.exports = \{ a, c: a \};/);
  assert.doesNotMatch(out, /onlyB\(\)|const b|let n|只给 b 用/);
  const mod = { exports: {} };
  new Function('module', 'require', out)(mod, () => ({ x: 1 }));
  assert.deepEqual(Object.keys(mod.exports), ['a', 'c']);
  assert.throws(() => gen.trimJs(src, { exports: ['nope'] }, { source: 's' }), /没有导出 nope/);
  assert.match(gen.trimJs(src, { exports: ['d'] }, { source: 's' }), /let n = 1, m = 2/);
});

test('size-h:wxss 只整条删,留下的选择器和声明原样、先后不变', () => {
  const src = '/* h */\n.x { a: 1; } /* t */\n.i--p .y, .i--q .y { --k: url("a;}b"); b: 2; }\n.i--q { c: 3; }\n.z { --k: 1; }\n.w .gone, .w { d: 4 }\n';
  const out = gen.trimWxss(src, { names: { prefix: 'i--', keep: ['p'] }, dropVars: ['--k'], dropClasses: ['gone'] }, { source: 's' });
  assert.equal(out.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim(), '.x { a: 1; } .i--p .y { b: 2; } .w { d: 4 }');
});

test('size-h:每份裁过的副本,本分包有人用的导出一个不少(按调用者反查)', () => {
  assert.deepEqual(gen.underTrimmed(), []);
  // 负控:清单里去掉一个在用的导出,必须判出来
  const probe = trimmed.find((x) => x.rule.exports);
  const m = JSON.parse(JSON.stringify(manifest));
  const rule = m.families.find((f) => f.name === probe.family.name).trim[path.posix.dirname(probe.dest)][probe.file];
  const used = [...gen.usedExports(ROOT, probe.dest)];
  rule.exports = rule.exports.filter((x) => x !== used[0]);
  assert.deepEqual(gen.underTrimmed(ROOT, m), [{ dest: probe.dest, missing: [used[0]] }]);
});

test('size-h:裁过的 js 里每条语句都和规范源逐字相同,且没有用到却没带上的声明', () => {
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const x of trimmed.filter((y) => y.file.endsWith('.js'))) {
    // 规范源先按副本位置改写 require / 字面量,再比语句
    const plain = gen.render(read(x.src), Object.assign({}, x.family, { trim: null }), x.file, x.dest.slice(0, -x.file.length - 1)); // file 自己可能带目录(core/assets.js)
    const text = (src) => gen.statements(src).map((s) => ({ s, body: src.slice(s.s, s.e) }));
    const from = text(plain); const have = text(read(x.dest));
    const picked = [...Object.keys(x.rule.keys || {}), ...Object.keys(x.rule.items || {})];
    const headOf = (s) => s.toks.slice(0, 2).map((k) => k.v).join(' ');
    let at = 0;
    for (const h of have) {
      if (/^module\.exports = \{/.test(h.body) || picked.some((n) => headOf(h.s) === 'var ' + n)) continue;
      const hit = from.findIndex((f, i) => i >= at && f.body === h.body);
      assert.ok(hit >= 0, `${x.dest}: 规范源里没有(或先后变了)「${h.body.slice(0, 60)}」`);
      at = hit + 1;
    }
    const names = (list) => new Set(list.flatMap((f) => gen.declared(f.s) || []));
    const all = names(from); const mine = names(have);
    for (const h of have) for (const r of gen.refs(h.s.toks)) if (all.has(r)) assert.ok(mine.has(r), `${x.dest}: 用到 ${r} 却没带上`);
    // 真的加载得起来,导出的常量和规范源一样
    if (x.rule.exports) {
      const a = require(path.join(ROOT, x.src)); const b = require(path.join(ROOT, x.dest));
      assert.deepEqual(Object.keys(b).sort(), [...x.rule.exports].sort(), x.dest);
      if (!picked.length) {
        for (const k of x.rule.exports) {
          if (typeof a[k] === 'function') assert.equal(String(b[k]), String(a[k]), `${x.dest} ${k}`);
          else assert.deepEqual(b[k], a[k], `${x.dest} ${k}`);
        }
      }
    }
  }
});

test('票夹预下载玩法分包只加载一次真实入口，不依赖裁剪副本', async () => {
  const file = path.join(ROOT, 'subpackagePass/enter/ahead.js');
  const load = require('node:module').createRequire(file);
  const calls = [];
  load.async = async id => {
    calls.push(path.relative(ROOT, load.resolve(id)).split(path.sep).join('/'));
    return load(id);
  };
  const mod = {};
  new Function('require', 'module', fs.readFileSync(file, 'utf8'))(load, mod);
  const first = mod.exports.pack('kit');
  assert.equal(mod.exports.pack('kit'), first);
  assert.equal(await first, true);
  assert.equal(mod.exports.has('kit'), true);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^pages\/playkit\//);
  assert.ok(!trimmed.some(x => x.dest === calls[0]), calls[0]);
});

test('size-h:别的分包用 require.async 碰裁过的副本,只能是预下载(不取里面的东西)', () => {
  const dests = new Set(trimmed.map((x) => x.dest));
  const pkg = (f) => (f.startsWith('pages/') ? f.split('/').slice(0, 2).join('/') : f.split('/')[0]);
  const hits = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (/^(tests|scripts|docs|artifacts|node_modules)$/.test(rel)) continue;
      if (e.isDirectory()) { walk(rel); continue; }
      if (!rel.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      for (const m of src.matchAll(/require(?:\.async)?\(\s*['"`]([^'"`]+)['"`]\s*\)([^;\n]{0,24})/g)) {
        const to = m[1].startsWith('/') ? m[1].slice(1) : path.posix.join(path.posix.dirname(rel), m[1]);
        const dest = dests.has(to) ? to : dests.has(to + '.js') ? to + '.js' : null;
        if (dest && pkg(dest) !== pkg(rel)) hits.push([rel, dest, m[2].replace(/\(.*/, '')]);
      }
    }
  })('.');
  // play-boot 的 done 不收参数,signup 只 catch:都只为触发分包下载
  assert.deepEqual(hits.sort(), [
    ['pages/play/utils/play-boot.js', 'pages/playkit/utils/reading-motion.js', '.then'],
    ['subpackageMember/signup/index.js', 'pages/playkit/utils/reading-motion.js', '.catch'],
  ]);
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-boot.js'), 'utf8'), /\bdone\s*=\s*\(\)\s*=>|function done\(\)/);
});
