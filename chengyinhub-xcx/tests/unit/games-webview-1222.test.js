'use strict';
// games-1222:业主三款成品 HTML 游戏经 <web-view> 打开(subpackageGames/web),默认关。
// 托管页 games-web/play.html 只认固定白名单;games-web/build.js 对 manifest.sha256 有任何不一致都拒绝构建。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const cp = require('node:child_process');

const root = path.join(__dirname, '..', '..');
const repoRoot = path.join(root, '..');
const config = require('../../utils/config.js');
const games = require('../../subpackageGames/web/games.js');
const PAGE = path.join(root, 'subpackageGames/web/index.js');
const BASE = 'https://games.example.com/h5';

function loadPage(base) {
  const saved = config.gamesWebBase;
  config.gamesWebBase = base;
  const calls = { title: [], back: 0 };
  let def;
  global.Page = (d) => { def = d; };
  global.wx = {
    setNavigationBarTitle: (o) => calls.title.push(o.title),
    navigateBack: () => { calls.back += 1; },
    reLaunch: () => {},
  };
  delete require.cache[require.resolve(PAGE)];
  require(PAGE);
  const page = Object.assign({}, def, { data: Object.assign({}, def.data) });
  page.setData = (patch) => Object.assign(page.data, patch);
  return { page, calls, restore() { config.gamesWebBase = saved; delete global.Page; delete global.wx; } };
}

function open(base, g) {
  const h = loadPage(base);
  try { h.page.onLoad(g === undefined ? {} : { g }); return h; } finally { h.restore(); }
}

test('默认关:config.gamesWebBase 出厂为空,三款游戏都不出 web-view', () => {
  assert.equal(config.gamesWebBase, '');
  for (const g of ['monopoly', 'mist', 'world']) {
    const { page } = open(config.gamesWebBase, g);
    assert.equal(page.data.state, 'off', g);
    assert.equal(page.data.src, '', g);
  }
});

test('不是 https 的根地址一律当关', () => {
  for (const base of ['http://games.example.com', 'games.example.com', '//games.example.com', 'ftp://x.com',
    'https://', 'https://user:pw@games.example.com', 'https://games.example.com/?a=1', 'https://games.example.com/#x', 'javascript:alert(1)']) {
    assert.equal(games.normalizeBase(base), '', base);
    assert.equal(open(base, 'mist').page.data.state, 'off', base);
  }
  assert.equal(games.normalizeBase(' https://games.example.com/h5/ '), 'https://games.example.com/h5');
});

test('不认识的游戏拒绝打开,即使已配根地址', () => {
  for (const g of [undefined, '', 'orient', 'MIST', 'constructor', '__proto__', '../world', 'world/index.html']) {
    const { page, calls } = open(BASE, g);
    assert.equal(page.data.state, 'unknown', String(g));
    assert.equal(page.data.src, '', String(g));
    assert.deepEqual(calls.title, [], String(g));
  }
});

test('每款游戏的地址与标题', () => {
  const want = { monopoly: '城市大富翁', mist: '城市迷雾', world: '城市定向' };
  for (const [g, title] of Object.entries(want)) {
    const { page, calls } = open(BASE + '/', g);
    assert.equal(page.data.state, 'ready', g);
    assert.equal(page.data.src, BASE + '/play.html?g=' + g);
    assert.deepEqual(calls.title, [title]);
  }
  assert.deepEqual(Object.keys(games.GAMES), Object.keys(want));
});

test('地址里没有任何个人信息:只由根地址与游戏名组成', () => {
  const h = loadPage(BASE);
  try {
    h.page.onLoad({ g: 'world', token: 'tk', openid: 'oid', memberId: '7', phone: '13800000000', lat: '31.2', lng: '121.4' });
  } finally { h.restore(); }
  assert.equal(h.page.data.src, BASE + '/play.html?g=world');
  assert.doesNotMatch(h.page.data.src, /token|openid|member|phone|mobile|lat|lng|location|13800000000/i);
  const src = (fs.readFileSync(PAGE, 'utf8') + fs.readFileSync(path.join(root, 'subpackageGames/web/games.js'), 'utf8'))
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(src, /getStorage|globalData|getApp\(|getLocation|token|openid/, '页面不读登录态或定位');
});

test('web-view 加载失败 → 错误态;重试 → 重新挂上 web-view', () => {
  const h = loadPage(BASE);
  try {
    h.page.onLoad({ g: 'monopoly' });
    assert.equal(h.page.data.state, 'ready');
    h.page.onWebError({ detail: {} });
    assert.equal(h.page.data.state, 'error');
    h.page.retry();
    assert.equal(h.page.data.state, 'ready');
    assert.equal(h.page.data.src, BASE + '/play.html?g=monopoly');
  } finally { h.restore(); }
  const off = loadPage('');
  try {
    off.page.onLoad({ g: 'mist' });
    off.page.retry();
    assert.equal(off.page.data.state, 'off', '关着时重试不会凭空出 web-view');
  } finally { off.restore(); }
  const wxml = fs.readFileSync(path.join(root, 'subpackageGames/web/index.wxml'), 'utf8');
  assert.match(wxml, /<web-view wx:if="\{\{state === 'ready'\}\}" src="\{\{src\}\}" binderror="onWebError"/);
  assert.equal((wxml.match(/<web-view/g) || []).length, 1, '一页只能有一个 web-view');
  assert.match(wxml, /<cy-error wx:if="\{\{state === 'error'\}\}"[^>]*bind:retry="retry"/);
  assert.match(wxml, /<cy-empty wx:elif="\{\{state === 'off'\}\}"[^>]*bind:cta="goBack"/);
});

test('不加入口:除本页外没有任何页面跳到 subpackageGames', () => {
  const hits = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === 'tests' || e.name === 'subpackageGames') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|wxml|json)$/.test(e.name) && e.name !== 'app.json'
        && /\/subpackageGames\//.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(root, p));
    }
  })(root);
  assert.deepEqual(hits.filter((f) => !f.startsWith('scripts/') && !f.startsWith('docs/') && !f.startsWith('artifacts/')), []);
});

// ---- games-web/play.html ----
function runPlay(search) {
  const html = fs.readFileSync(path.join(repoRoot, 'games-web/play.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const appended = [];
  const doc = {
    title: '城瘾',
    createElement: (tag) => ({ tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }),
    body: { appendChild: (el) => appended.push(el) },
  };
  vm.runInNewContext(scripts[0], { location: { search }, document: doc });
  return { appended, title: doc.title, html };
}

test('play.html:白名单内的游戏放进同源 iframe,allow 只有 autoplay 与 fullscreen', () => {
  const want = { monopoly: 'games/monopoly.html', mist: 'games/mist.html', world: 'games/world/index.html' };
  for (const [g, src] of Object.entries(want)) {
    const { appended, title } = runPlay('?g=' + g);
    assert.equal(appended.length, 1, g);
    assert.equal(appended[0].tag, 'iframe');
    assert.equal(appended[0].attrs.src, src);
    assert.equal(appended[0].attrs.allow, 'autoplay; fullscreen');
    assert.equal(title, games.GAMES[g].title);
  }
});

test('play.html:白名单外一律不出 iframe,也不内联任何游戏代码', () => {
  for (const s of ['', '?g=', '?g=orient', '?g=https://evil.example/x', '?g=../x', '?g=constructor', '?g=__proto__', '?x=1&g=WORLD']) {
    assert.deepEqual(runPlay(s).appended, [], s);
  }
  const { html } = runPlay('');
  assert.ok(Buffer.byteLength(html) < 4096, '托管页只是一层壳');
  assert.doesNotMatch(html, /<script[^>]+src=|https?:\/\//, '不引外部脚本、不写死任何外部地址');
});

// ---- games-web/build.js ----
const build = require('../../../games-web/build.js');

function gitRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'games-web-src-'));
  const run = (args) => cp.execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  run(['init', '-q']);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, 'proto/games', rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, 'proto/games', rel), body);
  }
  run(['add', '-A']);
  run(['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'x']);
  return { dir, run };
}

const FILES = {
  'monopoly.html': '<!doctype html><p>m</p>',
  'mist.html': '<!doctype html><p>f</p>',
  'world/index.html': '<head><script src="' + build.THREE_CDN + '"></script></head>',
  'world/assets/a.bin': Buffer.from([0, 1, 2, 3]),
};

function manifestFor(files, dir) {
  const file = path.join(dir, 'manifest.sha256');
  fs.writeFileSync(file, Object.entries(files).map(([rel, body]) => build.sha256(Buffer.from(body)) + '  ' + rel).join('\n') + '\n');
  return file;
}

test('build.js:与 manifest 一致才写 dist/,内容逐字节不变', () => {
  const { dir } = gitRepo(FILES);
  const out = path.join(dir, 'dist');
  try {
    const r = build.build({ repo: dir, ref: 'HEAD', out, manifest: manifestFor(FILES, dir) });
    assert.equal(r.count, 4);
    for (const [rel, body] of Object.entries(FILES)) assert.deepEqual(fs.readFileSync(path.join(out, 'games', rel)), Buffer.from(body), rel);
    assert.ok(fs.existsSync(path.join(out, 'play.html')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build.js:改一个字节 / 多一个文件 / 少一个文件都拒绝构建,不写 dist/', () => {
  const cases = [
    Object.assign({}, FILES, { 'world/assets/a.bin': Buffer.from([0, 1, 2, 4]) }),
    Object.assign({}, FILES, { 'extra.js': 'x' }),
  ];
  for (const files of cases) {
    const { dir } = gitRepo(files);
    const out = path.join(dir, 'dist');
    try {
      assert.throws(() => build.build({ repo: dir, ref: 'HEAD', out, manifest: manifestFor(FILES, dir) }), /拒绝构建/);
      assert.equal(fs.existsSync(out), false);
      assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('.games-web-')), [], '不留半成品');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  const missing = Object.assign({}, FILES);
  delete missing['mist.html'];
  const { dir } = gitRepo(missing);
  try {
    assert.throws(() => build.build({ repo: dir, ref: 'HEAD', out: path.join(dir, 'dist'), manifest: manifestFor(FILES, dir) }), /缺少 mist\.html/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build.js:提交的 manifest 正好是三款游戏,且 play.html 白名单指向的入口都在里面', () => {
  const manifest = build.readManifest(path.join(repoRoot, 'games-web/manifest.sha256'));
  for (const entry of ['monopoly.html', 'mist.html', 'world/index.html']) assert.ok(manifest.has(entry), entry);
  for (const rel of manifest.keys()) assert.match(rel, /^(monopoly\.html|mist\.html|world\/.+)$/, rel);
  const ignore = fs.readFileSync(path.join(repoRoot, 'games-web/.gitignore'), 'utf8');
  assert.match(ignore, /^dist\/$/m, 'dist/ 不进仓');
});

test('build.js --local-three:默认关;开了只换那一处地址,且恰好一处', () => {
  assert.equal(build.swapThree(Buffer.from('<script src="' + build.THREE_CDN + '"></script>')).toString(), '<script src="vendor/three.min.js"></script>');
  assert.throws(() => build.swapThree(Buffer.from('<p>none</p>')), /实际 0 次/);
  assert.throws(() => build.swapThree(Buffer.from(build.THREE_CDN + build.THREE_CDN)), /实际 2 次/);
  const { dir } = gitRepo(FILES);
  try {
    const fake = path.join(dir, 'three.min.js');
    fs.writeFileSync(fake, 'not three');
    assert.throws(() => build.build({ repo: dir, ref: 'HEAD', out: path.join(dir, 'dist'), manifest: manifestFor(FILES, dir), localThree: fake }), /sha256/);
    assert.equal(fs.existsSync(path.join(dir, 'dist')), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
