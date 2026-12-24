/* 掷骰分包里一直循环的动画：页面一藏（切后台、跳到别的页）就摘掉，回来再接着。
   Skyline 的样式表没有 animation-play-state，所以不是暂停，是根节点挂上 xx--away、那条动画变 none。
   以后谁再加一条循环，没写藏起来怎么停，这里就红。 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), DIR = path.join(ROOT, 'pages/playrun');
const LOOPS = ['dz-up', 'dz-st', 'rp-sent', 'hp-beat', 'hp-last', 'hp-turn', 'hp-blink', 'rmDot', 'rp-run', 'nc-dot'];

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'test') return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? files(full) : e.name.endsWith('.wxss') ? [full] : [];
  });
}
function rules(css) {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]|\{[^}]*\})*\}/g, '');
  return [...flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m, at) => ({ at, sels: m[1].split(',').map((s) => s.trim()), body: m[2] }));
}
const parts = (sel) => sel.split(/\s+/).pop().match(/\.[\w-]+|::?[\w-]+/g) || [];
const weight = (sel) => (sel.match(/\.[\w-]+/g) || []).length;
const loopOf = (body) => body.split(';').filter((d) => /^\s*animation\s*:/.test(d)).flatMap((d) => d.split(':')[1].split(/,(?![^(]*\))/)).filter((a) => /\binfinite\b/.test(a)).map((a) => a.trim().split(/\s+/)[0]);

/** 每条循环，和压不住它的那几条 */
function scan(css) {
  const all = rules(css), loops = [], bare = [];
  for (const r of all) for (const name of loopOf(r.body)) for (const sel of r.sels) {
    loops.push(name);
    const own = parts(sel);
    const stopped = all.some((k) => /animation\s*:\s*none/.test(k.body) && k.sels.some((s) => {
      if (!/^\.[\w-]+--away\s/.test(s)) return false;
      const mine = parts(s), gap = weight(s) - weight(sel);
      return mine.every((p) => own.includes(p)) && mine.includes('::after') === own.includes('::after') && (gap > 0 || (gap === 0 && k.at > r.at));
    }));
    if (!stopped) bare.push(sel + ' @ ' + name);
  }
  return { loops, bare };
}
const PASS = path.join(ROOT, 'subpackagePass/run-passport');   // 护照也归总控管，只是住在另一个分包
const SHEETS = [DIR, PASS].flatMap(files).map((f) => ({ rel: path.relative(DIR, f), ...scan(fs.readFileSync(f, 'utf8')) })).filter((s) => s.loops.length);

test('循环的就是登记过的那 10 条，一条不多', () => {
  assert.deepEqual([...new Set(SHEETS.flatMap((s) => s.loops))].sort(), [...LOOPS].sort());
});

test('每条循环都写了藏起来怎么停，而且压得住', () => {
  assert.deepEqual(SHEETS.flatMap((s) => s.bare.map((b) => s.rel + ' ' + b)), []);
});

test('有循环的组件：页面藏起来挂上 away，回来摘掉，根节点认它', () => {
  const homes = SHEETS.map((s) => path.join(DIR, path.dirname(s.rel)));
  assert.equal(homes.length, 6);
  const was = { Component: global.Component, Behavior: global.Behavior };
  let def;
  global.Behavior = (d) => d;
  global.Component = (d) => { def = d; };
  try {
    for (const home of homes) {
      const js = path.join(home, 'index.js');
      delete require.cache[js];
      require(js);
      assert.equal(def.data.away, false, home);
      const c = { ...Object.assign({}, ...(def.behaviors || []).map((b) => b && b.methods)), ...def.methods, data: { ...def.data }, setData(q) { Object.assign(this.data, q); } };
      def.pageLifetimes.hide.call(c);
      assert.equal(c.data.away, true, home);
      def.pageLifetimes.show.call(c);
      assert.equal(c.data.away, false, home);
      const root = /<view [^>]*?class="([^"]*)"/.exec(fs.readFileSync(path.join(home, 'index.wxml'), 'utf8'))[1];
      const name = /\.([\w-]+--away)\s/.exec(fs.readFileSync(path.join(home, 'index.wxss'), 'utf8'))[1];
      assert.ok(root.includes("{{away ? '" + name + "' : ''}}"), home + ' 根节点没有 ' + name);
    }
  } finally { Object.assign(global, was); }
});

test('负控：没写的、写了压不住的、伪元素没写到的，都要抓出来', () => {
  const loop = '.a.b { animation: x 1s infinite; }';
  assert.equal(scan(loop).bare.length, 1);
  assert.equal(scan('.k--away .a { animation: none; }\n' + loop).bare.length, 1, '同样重、写在前面，压不住');
  assert.equal(scan(loop + '\n.k--away .a { animation: none; }').bare.length, 0);
  assert.equal(scan('.w::after { animation: x 1s infinite; }\n.k--away .w { animation: none; }').bare.length, 1);
  assert.equal(scan('.w { animation: y 1s ease 1, x 1s cubic-bezier(.2, .9, .3, 1) infinite; }').loops.join(), 'x');
});
