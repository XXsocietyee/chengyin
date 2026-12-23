#!/usr/bin/env node
'use strict';
// 把一批截图拼成一张带标签的大图。行 = 状态，列 = 主题（或配色）。
const fs = require('node:fs');
const path = require('node:path');
const { SITE, launch, openPage } = require('./browser.js');

const NAMES = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市', default: '默认', red: '红', yellow: '黄', blue: '蓝', white: '白' };
const nameOf = (k) => (NAMES[k] ? `${NAMES[k]} ${k}` : k);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// grid = { cols:[标签], rows:[{ label, cells:[图片路径|null] }] }
async function compose(browser, grid, out, width) {
  const cell = (f) => (f ? `<img src="/fs${encodeURI(path.resolve(f))}" width="${width}">` : '<i>没有这张</i>');
  const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#e9e9ec;color:#111;font:600 13px/1.4 "PingFang SC","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif}
table{border-spacing:10px}th{padding:2px 4px;text-align:left;vertical-align:top}tbody th{width:110px;word-break:break-all}
td{vertical-align:top}img{display:block}i{display:block;width:${width}px;padding:20px 0;text-align:center;background:#ddd;color:#a00;font-style:normal}</style>
<table><thead><tr><th></th>${grid.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${grid.rows.map((r) => `<tr><th>${esc(r.label)}</th>${r.cells.map((f) => `<td>${cell(f)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const { page, lost, close } = await openPage(browser, { w: 150 + grid.cols.length * (width + 12), h: 600, scale: 1.5, mounts: { '/sheet.html': html, '/fs': '/' } });
  await page.goto(`${SITE}/sheet.html`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  if (lost.size) throw new Error(`图片读不到：${[...lost].join('、')}`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  await page.locator('table').screenshot({ path: out });
  await close();
  return out;
}

function gridOf(shots, by) {
  const other = by === 'look' ? 'pal' : 'look';
  const uniq = (f) => [...new Set(shots.map(f))];
  const cols = uniq((s) => s[by]);
  const many = uniq((s) => s[other]).length > 1;
  const rowOf = (s) => `${s.scene} · ${/^\d+$/.test(s.shot) ? `${s.shot} 毫秒` : s.shot}${many ? ` · ${nameOf(s[other])}` : ''}`;
  return { cols: cols.map(nameOf), rows: uniq(rowOf).map((label) => ({ label, cells: cols.map((c) => { const s = shots.find((x) => rowOf(x) === label && x[by] === c); return s ? s.file : null; }) })) };
}

function readShots(dir) {
  const book = path.join(dir, 'shots.json');
  if (!fs.existsSync(book)) throw new Error(`${dir} 里没有 shots.json，先跑 shot.js --out ${dir}`);
  return JSON.parse(fs.readFileSync(book, 'utf8')).map((s) => ({ ...s, file: path.resolve(dir, s.file) })).filter((s) => fs.existsSync(s.file));
}

async function main() {
  const o = { width: 195 };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (k === '--out') o.out = argv[i += 1];
    else if (k === '--by') o.by = argv[i += 1];
    else if (k === '--scene') o.scenes = argv[i += 1].split(',');
    else if (k === '--width') o.width = Number(argv[i += 1]);
    else if (k.startsWith('--')) throw new Error(`不认识的参数 ${k}`);
    else o.dir = k;
  }
  if (!o.dir) throw new Error('要给 shot.js 的输出目录');
  if (o.by && !['look', 'pal'].includes(o.by)) throw new Error('--by 只能是 look 或 pal');
  const shots = readShots(o.dir).filter((s) => !o.scenes || o.scenes.includes(s.scene));
  if (!shots.length) throw new Error('一张截图都没有');
  const n = (k) => new Set(shots.map((s) => s[k])).size;
  const browser = await launch();
  try {
    console.log(`大图写到 ${await compose(browser, gridOf(shots, o.by || (n('pal') > n('look') ? 'pal' : 'look')), o.out || path.join(o.dir, 'sheet.png'), o.width)}`);
  } finally {
    await browser.close();
  }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });

module.exports = { compose, gridOf, readShots, nameOf };
