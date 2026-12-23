'use strict';
/* 不用开浏览器的几条：旧主题、体积、卫生、网页对照表，还有各组件源码里不许出现的东西 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { walk } = require('./stage.js'), D = require('./data.js');
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const tryGit = (dir, ...a) => { try { return git(dir, ...a); } catch (_) { return null; } };
const X = 'chengyinhub-xcx/', PR = X + 'pages/playrun/', kb = (n) => (n / 1024).toFixed(1) + ' KB';
/* 去掉注释，行号不变 */
const bare = (s) => s.replace(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(^|[^:\\])\/\/[^\n]*/g, (m, q, p) => (q ? q : (p || '') + m.slice((p || '').length).replace(/[^\n]/g, ' ')));
const hits = (s, re) => { const o = []; s.split('\n').forEach((l, i) => { const m = l.match(re); if (m) o.push([i + 1, m[0], l.trim()]); }); return o; };

/* dir 得正好是仓库根，不然 git 只看得到一部分，会白给一个「过」 */
const isRoot = (dir) => { const t = tryGit(dir, 'rev-parse', '--show-toplevel'); return !!t && fs.realpathSync(t.trim()) === fs.realpathSync(dir); };

/* ---------- 9 旧主题 ---------- */
const SW = /playrun|play-run|dice[-_]?run|run[-_]?dice|\brunOn\b|掷骰/i;
/* 一行算不算在开关后面：自己带开关；或者外层某个 if / wx:if / 方法名 / 选择器带开关 */
function guarded(src, n, ext) {
  const L = src.split('\n'), t = L[n - 1]; if (!t.trim() || /^\s*(\/\/|\/\*|\*|<!--)/.test(t) || SW.test(t)) return true; if (/^[\s})\];,]*$/.test(t)) return true;
  if (ext === '.wxml') { const s = src.split('\n').slice(0, n).join('\n').replace(/<!--[\s\S]*?-->/g, ''), st = []; for (const m of s.matchAll(/<(\/?)([\w-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g)) { if (m[1]) st.pop(); else if (!m[4]) st.push(m[3]); } return st.some((a) => { const q = /wx:(?:if|elif)="([^"]*)"/.exec(a); return q && SW.test(q[1]); }); }
  const b = bare(src).split('\n'), st = []; let head = '';
  for (let i = 0; i < n; i++) for (const c of (i === n - 1 ? b[i].slice(0, Math.max(0, b[i].search(/\S/))) : b[i]) + '\n') { if (c === '{') { st.push(head); head = ''; } else if (c === '}') { st.pop(); head = ''; } else if (c === ';') head = ''; else head += c; }
  /* 「不是掷骰」的那一支不算在开关后面 */
  return st.some((h) => SW.test(h) && !/!\s*[\w.]*(playrun|dice[-_]?run)/i.test(h));
}
function old(c, dir, base) {
  if (!isRoot(dir)) return c.skip('和起点比', dir + ' 不是 git 仓库根，没法和起点比');
  const rev = tryGit(dir, 'rev-parse', '--verify', '-q', base + '^{commit}');
  if (rev == null) return c.skip('和起点比', '取不到起点提交 ' + base + '，先 git fetch origin feat/dice-run');
  const out = git(dir, 'diff', '--no-color', '-U0', '--no-renames', rev.trim(), '--', X + 'pages/play'), un = (tryGit(dir, 'ls-files', '--others', '--exclude-standard', '--', X + 'pages/play') || '').split('\n').filter(Boolean);
  const bad = []; let f = '', n = 0, total = 0, files = new Set();
  const src = {}, read = (p) => (src[p] == null ? (src[p] = fs.existsSync(path.join(dir, p)) ? fs.readFileSync(path.join(dir, p), 'utf8') : '') : src[p]);
  out.split('\n').forEach((l) => {
    let m; if ((m = /^\+\+\+ (?:b\/)?(.+)$/.exec(l))) { if (m[1] !== '/dev/null') f = m[1]; } else if ((m = /^--- (?:a\/)?(.+)$/.exec(l))) { if (m[1] !== '/dev/null') f = m[1]; } else if ((m = /^@@ -\S+ \+(\d+)/.exec(l))) n = +m[1]; else if (l[0] === '+') { total++; files.add(f); if (!guarded(read(f), n, path.extname(f))) bad.push(f.replace(X, '') + ':' + n + ' + ' + l.slice(1).trim().slice(0, 80)); n++; } else if (l[0] === '-') { total++; files.add(f); if (l.slice(1).trim() && !/^\s*(\/\/|\/\*|\*|<!--)/.test(l.slice(1))) bad.push(f.replace(X, '') + ' 删 ' + l.slice(1).trim().slice(0, 80)); } else if (/^Binary files/.test(l)) bad.push(l);
  });
  un.forEach((p) => { if (!SW.test(p)) bad.push(p.replace(X, '') + ' 新文件，没看出和掷骰有关'); });
  c.is(!bad.length, 'pages/play 里没开掷骰的路径不变', total ? files.size + ' 个文件改了 ' + total + ' 行，都在掷骰开关后面' : '和起点 ' + rev.slice(0, 9) + ' 一个字节不差', bad.length + ' 行不在掷骰开关后面：' + bad.slice(0, 40).join('；') + (bad.length > 40 ? '……' : ''));
  const more = git(dir, 'diff', '--name-only', rev.trim(), '--', X).split('\n').filter((p) => p && !p.startsWith(PR) && !p.startsWith(X + 'pages/play/') && !p.startsWith(X + 'tests/') && !p.startsWith(X + 'scripts/'));
  if (more.length) c.always('playrun 以外还动了这些', more.slice(0, 20).join('、') + '。旧主题也会用到，请人看一眼');
  c.always('旧主题逐像素截图', '要微信开发者工具，本机没有，没跑');
}

/* ---------- 10 体积 ---------- */
function size(c, dir) {
  const root = path.join(dir, PR), n = (d) => walk(d).filter((f) => /\.(js|json|wxml|wxss|wxs)$/.test(f) && !/(^|[\\/])demo\.js$/.test(f)).reduce((a, f) => a + fs.statSync(f).size, 0), etc = (d) => walk(d).filter((f) => !/\.(js|json|wxml|wxss|wxs|md)$/.test(f)).reduce((a, f) => a + fs.statSync(f).size, 0);
  if (!fs.existsSync(root)) return c.add('未交付', 'pages/playrun', '分包还不存在');
  const all = n(root) + etc(root); c.is(all <= 680 * 1024, 'pages/playrun 合计 ≤ 680 KB', kb(all) + '（未压缩，不算 demo.js 和 .md；真实包大小以开发者工具为准）');
  const has = D.NAMES.filter((k) => fs.existsSync(path.join(root, 'components', k))), one = has.map((k) => [k, n(path.join(root, 'components', k))]), sum = one.reduce((a, x) => a + x[1], 0);
  if (has.length) c.is(sum <= 80 * 1024, '本组组件合计 ≤ 80 KB', kb(sum) + '：' + one.map(([k, v]) => k + ' ' + kb(v) + '（分到 ' + D.KB[k] + (v > D.KB[k] * 1024 ? '，超了' : '') + '）').join('、'));
  D.NAMES.filter((k) => !has.includes(k)).forEach((k) => c.none(k));
}

/* ---------- 11 卫生 ---------- */
const PH = '示例' + '文字';
const RULES = [
  ['占位文案', new RegExp(PH)],
  ['密钥样子的串', /AKIA[0-9A-Z]{16}|LTAI[0-9A-Za-z]{12,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:secret|token|passw(?:or)?d|api[-_]?key|access[-_]?key)["']?\s*[:=]\s*["'][A-Za-z0-9+/_=-]{16,}["']/i],
  ['IP', /(?<![\w.-])(?!127\.0\.0\.1|0\.0\.0\.0|255\.)(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.-])/],
  ['手机号', /(?<![\d.])1[3-9]\d{9}(?!\d)/],
];
function clean(c, dir, base) {
  const rev = !isRoot(dir) ? null : tryGit(dir, 'rev-parse', '--verify', '-q', base + '^{commit}'); let l;
  if (rev != null) l = git(dir, '-c', 'core.quotepath=off', 'diff', '--name-only', '--diff-filter=AM', rev.trim(), '--', '.').split('\n').concat((tryGit(dir, '-c', 'core.quotepath=off', 'ls-files', '--others', '--exclude-standard') || '').split('\n')).filter(Boolean).filter((f) => !/playrun\/story\/out\//.test(f));
  else l = walk(dir).map((f) => path.relative(dir, f));
  /* 改过的旧文件只看新加的行，不翻旧账 */
  const bad = []; let n = 0;
  l.forEach((f) => { const p = path.join(dir, f); if (!fs.existsSync(p) || !fs.statSync(p).isFile() || /\.(png|jpe?g|webp|gif|woff2?|ttf|mp3|mp4|zip)$/i.test(f)) return; n++; let s = fs.readFileSync(p, 'utf8'); if (rev != null && tryGit(dir, 'cat-file', '-e', rev.trim() + ':' + f) != null) s = git(dir, 'diff', '-U0', '--no-color', rev.trim(), '--', f).split('\n').filter((x) => x[0] === '+' && !x.startsWith('+++')).map((x) => x.slice(1)).join('\n'); /* 各组测试里拿占位文案当禁词来查，不算抄进来 */
    RULES.filter(([k]) => !(k === '占位文案' && /(^|\/)tests\/.*\.js$/.test(f))).forEach(([k, re]) => hits(s, re).forEach(([ln]) => bad.push(k + ' ' + f + ':' + ln))); });
  if (!n) return c.skip('新文件', '一个新加或改过的文件也没找到');
  c.is(!bad.length, '新文件里没有占位文案、密钥、IP、手机号', '看了 ' + n + ' 个新加或改过的文件', bad.length + ' 处：' + bad.slice(0, 30).join('；'));
}

/* ---------- 14 网页对照表 ---------- */
const protoFile = (P, name) => P && (P.files.find((f) => f === name) || P.files.find((f) => f === 'proto/run/src/' + name) || P.files.find((f) => f.startsWith('proto/') && !/\/site\//.test(f) && f.endsWith('/' + name)) || P.files.find((f) => f.endsWith('/' + name)));
function proto(dir, opt) { for (const d of [dir, path.join(__dirname, '..')]) { const s = tryGit(d, 'rev-parse', '--verify', '-q', opt + '^{commit}'); if (s) { const rev = s.trim(), files = git(d, '-c', 'core.quotepath=off', 'ls-tree', '-r', '--full-tree', '--name-only', rev).split('\n').filter(Boolean), memo = {}; return { rev, dir: d, files, lines: (f) => memo[f] || (memo[f] = git(d, 'show', rev + ':' + f).split('\n')) }; } } return null; }
function compare(c, dir, P) {
  const seen = {};
  D.NAMES.forEach((k) => {
    const id = D.ID[k], has = fs.existsSync(path.join(dir, PR, 'components', k)), f = [id, id.toUpperCase(), k].flatMap((n) => [path.join(dir, X, 'tests/playrun', n, 'COMPARE.md'), path.join(dir, PR, 'components', n, 'COMPARE.md')]).find((q) => fs.existsSync(q));
    if (!f) return has ? c.is(false, k, 'tests/playrun/' + id + '/COMPARE.md 不在') : c.none(k);
    if (seen[f]) return c.is(new RegExp(k).test(seen[f]), k, '和同组的写在一张表里', '同组那张表里没提到 ' + k); const s = seen[f] = fs.readFileSync(f, 'utf8');
    const none = [], rows = s.split('\n').filter((l) => /^\s*\|/.test(l) && !/^\s*\|[\s:|-]+\|?\s*$/.test(l)).filter((l) => !/网页出处/.test(l)), bad = [], diff = []; let refs = 0;
    rows.forEach((r) => {
      const cells = r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((x) => x.trim()), name = cells[0].slice(0, 24), st = cells.map((x) => /^\**(做到|没做|有差别|不涉及)/.exec(x)).find(Boolean), rf = [...r.matchAll(/([\w./-]+\.(?:js|css|html|json|py)):(\d+)/g)].filter((m) => !/^(pages|components|story-|run-card)/.test(m[1]));
      if (!st) bad.push(name + ' 没写状态'); else if (st[1] === '没做' || st[1] === '有差别') diff.push(name + '（' + st[1] + '）' + (cells[cells.length - 1] === st[0] ? '' : cells[cells.length - 1].slice(0, 40)));
      if (!rf.length) { if (/网页.{0,8}(没|是)|浏览器|原型.{0,6}没|^(无|没有|新加|—|-)/.test(cells[1] || '')) none.push(name); else bad.push(name + ' 没写网页出处（要有 文件:行）'); }
      rf.forEach((m) => { if (!P) return; refs++; const q = protoFile(P, m[1]); if (!q) bad.push(name + '：原型里没有 ' + m[1]); else if (+m[2] < 1 || +m[2] > P.lines(q).length) bad.push(name + '：' + m[1] + ' 没有第 ' + m[2] + ' 行'); });
    });
    c.is(rows.length > 0 && !bad.length && new RegExp(k).test(s), k, rows.length + ' 行，' + refs + ' 处出处都在' + (none.length ? '，' + none.length + ' 行写明网页没有' : '') + (diff.length ? '。没做／有差别：' + diff.join('；') : ''), !rows.length ? '表是空的' : bad.slice(0, 20).join('；') || '表里没提到 ' + k);
  });
  if (!P) c.skip('抽查出处', '取不到 origin/proto/dice-run');
}

/* ---------- 组件源码 ---------- */
function sources(dir, k) { const d = path.join(dir, PR, 'components', k); return walk(d).filter((f) => /\.(js|wxml|wxss|wxs|json|md)$/.test(f)).map((f) => { const raw = fs.readFileSync(f, 'utf8'); return { rel: path.relative(d, f), raw, code: /\.(md|json)$/.test(f) ? raw : bare(raw), demo: /(^|\/)demo\.js$/.test(f), md: /\.md$/.test(f) }; }); }
const find = (src, re, skip) => src.filter((s) => !s.md && !(skip && skip(s))).flatMap((s) => hits(s.code, re).map(([n, , l]) => s.rel + ':' + n + ' ' + l.slice(0, 70)));
module.exports = { old, size, clean, compare, proto, sources, find, guarded, X, PR, tryGit };
