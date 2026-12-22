#!/usr/bin/env node
'use strict';
/* games-web/build.js —— 把业主三款成品 HTML 游戏原样拷进 dist/,供 web-view 托管(games-1222)
 *
 * 用法:
 *   node games-web/build.js --chein-app <chein-app 检出目录> [--ref origin/proto/integrated-1218] [--out games-web/dist]
 *                           [--local-three <three@0.128.0 的 build/three.min.js>]
 *   node games-web/build.js --chein-app <目录> --print-manifest   (只打印 <ref> 当前的 sha256 清单,不构建)
 *
 * - 游戏从 chein-app 的 <ref> 里 proto/games/ 读出(git 对象,不需要切分支),一字节都不改。
 * - 每个文件都要和 games-web/manifest.sha256 一致;多一个、少一个、错一个字节都拒绝构建,不写 dist/。
 * - --local-three(默认关):world/index.html 头部从 cdnjs 同步加载 three.js,国内可能慢或失败。
 *   开了以后只把那一个地址换成同目录的 vendor/three.min.js,并核对本地文件 sha256;恰好替换一处,否则失败。
 *   开了它,托管的 world/index.html 就不再与原件逐字节相同 —— 用不用由业主决定。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');

const HERE = __dirname;
const DEFAULT_REF = 'origin/proto/integrated-1218';
const SOURCE_DIR = 'proto/games';
const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const THREE_LOCAL = 'vendor/three.min.js';
const THREE_SHA256 = '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function readManifest(file) {
  const out = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(/^([0-9a-f]{64}) {2}(.+)$/);
    if (!m) throw new Error('manifest 行格式不对: ' + line);
    if (out.has(m[2])) throw new Error('manifest 重复路径: ' + m[2]);
    out.set(m[2], m[1]);
  }
  return out;
}

function git(repo, args, opts) {
  return cp.execFileSync('git', ['-C', repo].concat(args), Object.assign({ maxBuffer: 256 * 1024 * 1024 }, opts));
}

// 返回 Map<相对 proto/games/ 的路径, Buffer>
function readGames(repo, ref) {
  try { git(repo, ['rev-parse', '--verify', '--quiet', ref + '^{commit}'], { stdio: 'pipe' }); } catch (e) {
    throw new Error('找不到 ' + ref + ':先在 chein-app 里 git fetch origin proto/integrated-1218');
  }
  const files = new Map();
  const list = git(repo, ['ls-tree', '-r', '-z', ref, SOURCE_DIR + '/']).toString('utf8').split('\0').filter(Boolean);
  for (const row of list) {
    const m = row.match(/^(\d+) (\w+) ([0-9a-f]+)\t(.+)$/);
    if (!m) throw new Error('看不懂的 ls-tree 行: ' + row);
    if (m[2] !== 'blob' || m[1] !== '100644') throw new Error('不是普通文件: ' + m[4]);
    files.set(m[4].slice(SOURCE_DIR.length + 1), git(repo, ['cat-file', 'blob', m[3]]));
  }
  return files;
}

function verify(files, manifest) {
  const problems = [];
  for (const [rel, want] of manifest) {
    if (!files.has(rel)) problems.push('缺少 ' + rel);
    else if (sha256(files.get(rel)) !== want) problems.push('内容不一致 ' + rel);
  }
  for (const rel of files.keys()) if (!manifest.has(rel)) problems.push('manifest 里没有 ' + rel);
  return problems;
}

function swapThree(html) {
  const parts = html.toString('utf8').split(THREE_CDN);
  if (parts.length !== 2) throw new Error('world/index.html 里 three.js 地址应恰好出现 1 次,实际 ' + (parts.length - 1) + ' 次;不替换');
  return Buffer.from(parts.join(THREE_LOCAL), 'utf8');
}

function build(opts) {
  const repo = opts.repo;
  const ref = opts.ref || DEFAULT_REF;
  const out = path.resolve(opts.out || path.join(HERE, 'dist'));
  const manifest = readManifest(opts.manifest || path.join(HERE, 'manifest.sha256'));
  const files = readGames(repo, ref);
  const problems = verify(files, manifest);
  if (problems.length) throw new Error('与 manifest.sha256 不一致,拒绝构建:\n  ' + problems.join('\n  '));

  let three = null;
  if (opts.localThree) {
    three = fs.readFileSync(opts.localThree);
    if (sha256(three) !== THREE_SHA256) throw new Error('--local-three 文件的 sha256 不是 three@0.128.0 build/three.min.js');
    if (!files.has('world/index.html')) throw new Error('没有 world/index.html');
    files.set('world/index.html', swapThree(files.get('world/index.html')));
  }

  // 先写到临时目录,全部写完再换上,半途失败不留半个 dist/
  const tmp = fs.mkdtempSync(path.join(path.dirname(out), '.games-web-'));
  try {
    fs.copyFileSync(opts.playHtml || path.join(HERE, 'play.html'), path.join(tmp, 'play.html'));
    for (const [rel, buf] of files) {
      const dest = path.join(tmp, 'games', rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
    }
    if (three) {
      const dest = path.join(tmp, 'games', 'world', THREE_LOCAL);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, three);
    }
    fs.rmSync(out, { recursive: true, force: true });
    fs.renameSync(tmp, out);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
  return { out, count: files.size, localThree: !!three };
}

function parseArgs(argv) {
  const opts = {};
  const keys = { '--chein-app': 'repo', '--ref': 'ref', '--out': 'out', '--local-three': 'localThree' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--print-manifest') { opts.printManifest = true; continue; }
    const key = keys[argv[i]];
    if (!key || argv[i + 1] == null) throw new Error('用法: node games-web/build.js --chein-app <目录> [--ref <ref>] [--out <目录>] [--local-three <three.min.js>]');
    opts[key] = argv[i += 1];
  }
  if (!opts.repo) throw new Error('缺少 --chein-app <chein-app 检出目录>');
  return opts;
}

if (require.main === module) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.printManifest) {
      // 游戏有意更新后,由人审过再覆盖 manifest.sha256;构建本身从不改 manifest。
      const files = readGames(opts.repo, opts.ref || DEFAULT_REF);
      process.stdout.write([...files.keys()].sort().map((rel) => sha256(files.get(rel)) + '  ' + rel + '\n').join(''));
      return;
    }
    const r = build(opts);
    console.log('已写入 ' + r.out + ':play.html + ' + r.count + ' 个游戏文件,全部与 manifest.sha256 一致'
      + (r.localThree ? ';world/index.html 的 three.js 已换成本地 vendor/three.min.js(该文件不再与原件逐字节相同)' : ''));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { build, verify, readManifest, swapThree, sha256, THREE_CDN, THREE_LOCAL, THREE_SHA256, DEFAULT_REF };
