// node design/prototypes/motion-1205/build.mjs —— 把 src/ 内联成两个自包含的 html(零外链、零依赖)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, 'src', f), 'utf8');
const b64 = (f) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(here, 'src', 'covers', f)).toString('base64');
// WXSS 的 rpx → calc(N * var(--u)),--u = 屏宽 / 750
const rpx = (css) => css.replace(/(-?\d*\.?\d+)rpx/g, (_, n) => `calc(${n} * var(--u))`);

// 封面取自 assets/covers/official-20-topics(仓内真实主题封面,见 src/prep-assets.py)
const tickets = [
  { cover: 'vanished-her', title: '消失的她', sub: '城市定向 · 剩 12 天', tag: '未通关', color: '#E8C66A', expiry: '12 天内过期' },
  { cover: 'one-cat-three-owners', title: '一猫三主', sub: '自由探索 · 剩 3 天', tag: '', color: '#7CF0A0', expiry: '3 天内过期' },
  { cover: 'sapphire', title: '蓝宝石', sub: '城市定向 · 今天过期', tag: '未通关', color: '#E8C66A', expiry: '今天过期' },
  { cover: 'mansion-tales', title: '洋楼怪谈', sub: '城市定向 · 剩 30 天', tag: '未通关', color: '#E8C66A', expiry: '30 天内过期' },
  { cover: 'band-reunion', title: '乐队重聚', sub: '城市定向', tag: '12月20日开始', color: '#E8C66A', expiry: '', locked: true }
];
const coverCss = tickets.map((t, i) =>
  `.cv${i}{background-image:url(${b64(t.cover + '.jpg')})}\n.bd${i}{background-image:url(${b64(t.cover + '.bg.jpg')})}`).join('\n');

// 入场码:真实 QR 点阵(内容是「CHEIN PROTOTYPE - NOT A TICKET」),圆点 + 码心黑块,照 cy-dot-qr 的静态样子
function qrSvg() {
  const rows = src('qr.txt').trim().split('\n'), n = rows.length, mid = (n - 1) / 2, hole = 3.6;
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (rows[r][c] !== '1' || finder(r, c)) continue;
    if (Math.abs(r - mid) < hole && Math.abs(c - mid) < hole) continue;
    d += `<circle cx="${c + 0.5}" cy="${r + 0.5}" r=".42"/>`;
  }
  const eye = (x, y) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.8" fill="none" stroke="#111" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="1"/>`;
  const logo = `<rect x="${mid + 0.5 - 3}" y="${mid + 0.5 - 3}" width="6" height="6" rx="1.6"/>`;
  return `<svg viewBox="0 0 ${n} ${n}" fill="#111" aria-hidden="true">${d}${eye(0, 0)}${eye(n - 7, 0)}${eye(0, n - 7)}${logo}</svg>`;
}

function page(name, extra) {
  let html = src(name + '.html');
  const parts = Object.assign({
    BASE_CSS: rpx(src('base.css')), PAGE_CSS: rpx(src(name + '.css')), LIB_JS: src('lib.js'), PAGE_JS: src(name + '.js')
  }, extra);
  for (const [k, v] of Object.entries(parts)) html = html.split(`/*{{${k}}}*/`).join(v);
  if (/\/\*\{\{/.test(html)) throw new Error(name + ': 有未替换的占位符');
  fs.writeFileSync(path.join(here, name + '.html'), html);
  console.log(name + '.html', (html.length / 1024).toFixed(0) + ' KB');
}

page('wallet', {
  COVER_CSS: coverCss,
  TICKETS: JSON.stringify(tickets.map(({ cover, ...t }) => t)),
  QR_SVG: JSON.stringify(qrSvg())
});
page('springs', {});
