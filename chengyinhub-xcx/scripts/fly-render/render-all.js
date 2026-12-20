#!/usr/bin/env node
'use strict';
/* render-all.js —— 20 条 routes16 路线的开场飞越视频批量渲染 + 上传清单(sky-wp-d,2026-12-20)。只下载,不上传。
 *   1. 从公开 OSS 前缀下载 maps/<id>.json 与它按外观要的底图(深 / 浅,同客户端 play-fly._flyKind)到 --cache(每条一个目录);
 *   2. 调 render-fly.js 出 <id>-<look>.mp4 / .jpg(海报 = 首帧)/ -end.jpg(终帧);
 *   3. 写 manifests/<id>.json = 线上清单 + "video": 1(客户端 play-fly.js 只在清单声明了片子才请求,code-perf P0-3);
 *   4. 写 UPLOAD.md:要传的 OSS key、字节、sha256、顺序(先片子后清单)。
 * 用法:node scripts/fly-render/render-all.js --out <dir> [--cache <dir>] [--ids 9914301,9913601]
 * 外观表来自 artifacts/routes16-1219/restored/<id>.json 的 look_json(2026-12-20 读);外观改了要更新这里并重渲。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
const LC = require(path.join(ROOT, 'pages/play/utils/look-colors.js'));
const BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/';
const LOOKS = {
  9913001: ['SURVIVAL', 'YELLOW'], 9913101: ['SURVIVAL', 'RED'], 9913201: ['PAPER', 'BLUE'], 9913301: ['PAPER', 'YELLOW'], 9913401: ['PAPER', 'WHITE'],
  9913501: ['PAPER', 'RED'], 9913601: ['PAPER', 'BLUE'], 9913701: ['STARDUST', 'YELLOW'], 9913801: ['SURVIVAL', 'BLUE'], 9913901: ['SURVIVAL', 'DEFAULT'],
  9914001: ['SURVIVAL', 'BLUE'], 9914101: ['PAPER', 'DEFAULT'], 9914201: ['STARDUST', 'DEFAULT'], 9914301: ['CYBER', 'DEFAULT'], 9914401: ['STARDUST', 'WHITE'],
  9914501: ['STARDUST', 'RED'], 9914601: ['STARDUST', 'DEFAULT'], 9914701: ['CYBER', 'DEFAULT'], 9914801: ['PAPER', 'BLUE'], 9915101: ['STARDUST', 'WHITE'],
};
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };

/** curl 下载(走系统代理;带重试,长度不符判失败) */
function get(url) {
  const r = spawnSync('curl', ['-sSfL', '--http1.1', '--retry', '3', '--retry-all-errors', '--max-time', '120', url], { maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return Promise.reject(new Error(url + ' curl ' + r.status + ' ' + String(r.stderr || '').slice(0, 200)));
  return Promise.resolve(r.stdout);
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const out = arg('out'); if (!out) { console.error('usage: --out <dir> [--cache <dir>] [--ids a,b]'); process.exit(2); }
  const cache = arg('cache', path.join(out, '_cache'));
  const ids = (arg('ids', '') || Object.keys(LOOKS).join(',')).split(',').filter(Boolean);
  fs.mkdirSync(path.join(out, 'manifests'), { recursive: true });
  const rows = []; const keys = [];
  for (const id of ids) {
    const [style, palette] = LOOKS[id] || ['STARDUST', 'DEFAULT'];
    const c = LC.colorsFor({ style, palette }); const kind = LC.luminance(c.bg) > LC.luminance(c.ink) ? 'light' : 'dark';
    const dir = path.join(cache, id); fs.mkdirSync(dir, { recursive: true });
    const mraw = await get(BASE + 'maps/' + id + '.json'); fs.writeFileSync(path.join(dir, id + '.json'), mraw);
    const m = JSON.parse(mraw.toString('utf8'));
    const imgName = m.img && m.img[kind]; if (!imgName) { rows.push({ id, err: 'manifest 没有 ' + kind + ' 底图' }); continue; }
    const imgFile = path.join(dir, imgName); if (!fs.existsSync(imgFile)) fs.writeFileSync(imgFile, await get(BASE + 'maps/' + imgName));
    const r = spawnSync(process.execPath, [path.join(__dirname, 'render-fly.js'), '--manifest', path.join(dir, id + '.json'), '--img', imgFile, '--style', style, '--palette', palette, '--id', id, '--out', path.join(out, 'fly')], { encoding: 'utf8' });
    if (r.status !== 0) { rows.push({ id, err: (r.stderr || '').slice(0, 300) }); continue; }
    const info = JSON.parse(r.stdout.trim().split('\n').pop());
    const m2 = Object.assign({}, m, { video: 1 }); const mb = Buffer.from(JSON.stringify(m2));
    fs.writeFileSync(path.join(out, 'manifests', id + '.json'), mb);
    const look = style.toLowerCase();
    for (const f of [id + '-' + look + '.mp4', id + '-' + look + '.jpg', id + '-' + look + '-end.jpg']) { const b = fs.readFileSync(path.join(out, 'fly', f)); keys.push({ key: 'upload/xfer-20261207/fly/' + f, file: 'fly/' + f, bytes: b.length, sha: sha(b) }); }
    keys.push({ key: 'upload/xfer-20261207/maps/' + id + '.json', file: 'manifests/' + id + '.json', bytes: mb.length, sha: sha(mb), note: '线上清单 + "video": 1(其余字段原样;先传上面三个文件再传它)' });
    rows.push(Object.assign({ id, style, palette, kind }, info));
    console.error('ok', id, info.mp4);
  }
  const md = ['# 开场飞越视频上传清单(render-all.js 生成;**未上传**)', '', '顺序:先传 fly/ 下的片子与图,最后传 maps/<id>.json(清单一声明 video,客户端就会去取片子)。回滚 = 把清单换回 _cache/<id>/<id>.json(没有 video 字段 → 客户端退回现有动画)。', '',
    '| 路线 | 外观 | 底 | 秒 | 倍速 | mp4 | 海报 | 终帧 |', '|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => r.err ? '| ' + r.id + ' | 失败:' + r.err + ' |||||||' : '| ' + [r.id, r.style + '/' + r.palette, r.kind, r.seconds, r.timelineSpeed, r.mp4, r.poster, r.end].join(' | ') + ' |'), '',
    '| OSS key | 本地文件 | 字节 | sha256 | 备注 |', '|---|---|---|---|---|', ...keys.map((k) => '| `' + k.key + '` | ' + k.file + ' | ' + k.bytes + ' | `' + k.sha + '` | ' + (k.note || '') + ' |'), ''];
  fs.writeFileSync(path.join(out, 'UPLOAD.md'), md.join('\n'));
  console.log(path.join(out, 'UPLOAD.md'));
}

main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
