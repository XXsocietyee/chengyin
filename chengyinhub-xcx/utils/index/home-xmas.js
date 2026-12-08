// 2026-12-08 首页改版(业主拍板,参考 Fotografiska 小程序):圣诞期开屏短片 / 圣诞弹窗 / 圣诞颂歌横滑城市卡 / 飘雪,
// 以及「发布你的城市主题」彩色圆点拼字、圣诞颂歌红毛衣针织底、像素吃豆人圣诞树三块 canvas 画法。
// 短片与海报走服务端静态目录(不进主包);没传上去时 binderror 退回纯色。
const config = require('../config.js');

const XMAS_BASE = config.baseImgUrl + 'home-banners/xmas/';
const OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/img/';

// 业主默认项:12.20—12.26 上线,12.27 起自动换回日常版。开发版 / 体验版始终打开,便于验收。
const XMAS_FROM = '2026-12-20';
const XMAS_TO = '2026-12-26';

function ymd(d) {
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function isXmasOn(now, envVersion) {
  if (envVersion && envVersion !== 'release') return true;
  const day = ymd(now || new Date());
  return day >= XMAS_FROM && day <= XMAS_TO;
}

// 开屏只用 4 段,一段一页。
const CLIPS = [1, 2, 3, 4].map((n) => ({ src: XMAS_BASE + 'v' + n + '.mp4', poster: XMAS_BASE + 'p' + n + '.jpg' }));

// 与 subpackageJourney/data/xmas-tree-hunt.js 同源(城市 id / 名称 / 树数 / 介绍 / 出发时间 / 封面);主包不能 require 分包数据,这里只放卡片要显示的字段。
const CITIES = [
  ['sh', '上海', 18, '梧桐小马路到外滩江边，大树小店一路收集', '16:00 出发，蓝调时刻亮灯'],
  ['hk', '香港', 22, '冬日小镇三区连灯，维港边一路收集大树', '17:00 出发，18:00 亮灯后看光影秀'],
  ['mo', '澳门', 17, '葡式前地看童话树，路氹度假村比巨树', '17:00 出发，前地亮灯后转路氹'],
  ['hrb', '哈尔滨', 5, '中央大街面包石路上，老建筑穹顶配圣诞灯', '15:30 出发，16:30 天黑亮灯'],
  ['bj', '北京', 15, '王府井酒店大堂到三里屯礼盒楼，红墙城里找树', '16:30 出发，17:30 老建筑亮灯'],
  ['sz', '深圳', 9, '后海、福田、宝安三片商圈，海风里找大树', '17:00 出发，天黑亮灯后逛'],
  ['gz', '广州', 10, '天河路音乐盒到珠江边灯光节，再去沙面老街', '17:00 出发，18:30 灯光节开场'],
  ['cd', '成都', 5, '东大街两棵星愿树，到建设路的 18 米星光树', '17:00 出发，18:30 亮灯'],
  ['qd', '青岛', 10, '红瓦老城老建筑到海边灯塔，带着海风找树', '15:30 出发，17:00 灯塔边点灯'],
  ['tj', '天津', 8, '老建筑、洋楼和海河，树少但夜景足', '16:30 出发，海河边看亮灯'],
  ['xa', '西安', 10, '城墙根下，老街配圣诞树', '16:30 出发，17:40 天黑亮灯后'],
].map((c, i) => ({ id: c[0], name: c[1], trees: c[2], blurb: c[3], best: c[4], cover: OSS + c[0] + '-bg-1.jpg', no: i + 1 }));

const TREE_TOTAL = CITIES.reduce((s, c) => s + c.trees, 0);

// 雪:纯装饰层(pointer-events:none),只在圣诞期且未开「减弱动态」时渲染。
function snowFlakes(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ x: (i * 37) % 100, d: 6 + (i * 7) % 9, s: 4 + (i * 5) % 8, dl: -((i * 13) % 12), o: (35 + (i % 5) * 12) / 100 });
  }
  return out;
}

// ---------- canvas 画法(参数 ctx 为 2d context,w/h 为逻辑像素) ----------

// 红色毛衣针织底:每针 V 形两瓣,带明暗;米白雪花 / 驯鹿 / 圣诞树花纹带。画一次,不循环。
function drawKnit(ctx, w, h) {
  const S = 6;
  ctx.fillStyle = '#5E0A10';
  ctx.fillRect(0, 0, w, h);
  const RED = ['#B3141D', '#B8161F', '#AD121B', '#BB1921'];
  const MOT = {
    flake: ['...x...', '.x.x.x.', '..xxx..', 'xxxxxxx', '..xxx..', '.x.x.x.', '...x...'],
    deer: ['x.x....', '.x.....', '.xxxxx.', '..xxxx.', '..x..x.', '..x..x.'],
    tree: ['...x...', '..xxx..', '.xxxxx.', '..xxx..', '.xxxxx.', 'xxxxxxx', '...x...'],
  };
  const cols = Math.ceil(w / S) + 1;
  const rows = Math.ceil(h / S) + 1;
  const on = {};
  const band = (r0, m, gap, off) => {
    for (let c0 = off; c0 < cols; c0 += gap) {
      MOT[m].forEach((row, r) => row.split('').forEach((ch, c) => { if (ch === 'x') on[(r0 + r) + ':' + (c0 + c)] = 1; }));
    }
  };
  const rule = (r) => { for (let c = 0; c < cols; c += 2) on[r + ':' + c] = 1; };
  const top = Math.round(rows * 0.2);
  const bot = Math.round(rows * 0.78);
  rule(top); band(top + 2, 'flake', 10, 1); rule(top + 10); band(top + 13, 'deer', 9, 2); rule(top + 20);
  rule(bot); band(bot + 2, 'tree', 10, 3); rule(bot + 10);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cream = on[r + ':' + c];
      const base = cream ? '#EFE4CF' : RED[(r * 7 + c * 3) % 4];
      const hi = cream ? '#FFF8EA' : '#D23A40';
      [[-0.45, 0.3], [0.45, 0.7]].forEach((lr) => {
        const cx = c * S + S * lr[1];
        const cy = r * S + S * 0.55;
        const g = ctx.createLinearGradient(cx, r * S, cx, r * S + S * 1.1);
        g.addColorStop(0, hi); g.addColorStop(0.55, base); g.addColorStop(1, '#4A070C');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(cx, cy, S * 0.27, S * 0.62, lr[0], 0, Math.PI * 2); ctx.fill();
      });
    }
  }
}

// 像素吃豆人圣诞树:在 96×112 的格子上画,外层按整数倍放大,保持像素感。返回每帧调用的 draw(t)。
const PAC = [
  ['..xxx..', '.xxxxx.', 'xxxx...', 'xxx....', 'xxxx...', '.xxxxx.', '..xxx..'],
  ['..xxx..', '.xxxxx.', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..'],
];
function pacTree(ctx, scale) {
  const W = 96;
  const rows = [];
  for (let r = 0; r < 8; r++) {
    const n = 2 + r * 2; const y = 22 + r * 10; const xs = [];
    for (let i = 0; i < n; i++) xs.push(Math.round(W / 2 + (i - (n - 1) / 2) * 5));
    rows.push({ y, xs });
  }
  const path = [];
  rows.forEach((rw, r) => (r % 2 ? rw.xs.slice().reverse() : rw.xs).forEach((x) => path.push([x, rw.y, r % 2 ? -1 : 1])));
  const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x * scale, y * scale, w * scale, h * scale); };
  return function draw(t, still) {
    const step = still ? -1 : Math.floor(t / 140) % (path.length + 10);
    px(0, 0, W, 112, '#000');
    rows.forEach((rw, r) => { if (r % 2 === 1) px(rw.xs[0] - 3, rw.y + 5, rw.xs[rw.xs.length - 1] - rw.xs[0] + 7, 1, '#1FA34A'); });
    px(W / 2 - 1, 102, 3, 6, '#1FA34A');
    [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [1, 1]].forEach((q) => px(W / 2 + q[0], 12 + q[1], 1, 1, '#FFD23F'));
    path.forEach((p, i) => {
      if (i <= step) return;
      const big = i % 9 === 4;
      px(p[0] - (big ? 1 : 0), p[1] - (big ? 1 : 0), big ? 3 : 2, big ? 3 : 2, big ? '#FF6A1F' : '#F4D6B0');
    });
    if (step >= 0 && step < path.length) {
      const p = path[step];
      PAC[Math.floor(t / 160) % 2].forEach((row, r) => row.split('').forEach((ch, k) => {
        if (ch === 'x') px(p[0] + (p[2] < 0 ? 6 - k : k) - 3, p[1] + r - 3, 1, 1, '#FFE600');
      }));
    }
  };
}

// 「城市主题」彩色圆点拼字(参考 Typeflow):点阵取自离屏文字,圆点从四散聚成字,停 1.6 秒再散,循环。
const DOT_COLORS = ['#1E6BFF', '#FF6A1F', '#FFD23F', '#F6A6C8', '#0E8A3A', '#FFFFFF', '#A8CCF0'];
function confetti(ctx, w, h, sample) {
  const pts = sample || [];
  const dots = pts.map((p) => ({
    tx: p[0], ty: p[1], sx: Math.random() * w, sy: Math.random() * h,
    r: w / 70 + Math.random() * (w / 110), c: DOT_COLORS[(Math.random() * DOT_COLORS.length) | 0], d: Math.random() * 0.35,
  }));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  return function draw(t, still) {
    const T = (t / 1000) % 5.2;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    dots.forEach((p) => {
      let k;
      if (still || (T >= 2 && T < 3.6)) k = 1;
      else if (T < 2) k = ease(Math.max(0, Math.min(1, (T - p.d) / 1.5)));
      else k = 1 - ease(Math.max(0, Math.min(1, (T - 3.6 - p.d) / 1.2)));
      ctx.beginPath();
      ctx.arc(p.sx + (p.tx - p.sx) * k, p.sy + (p.ty - p.sy) * k, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.c;
      ctx.fill();
    });
  };
}

// 在同一块 canvas 上先写字取点阵:返回文字覆盖到的格点坐标。
function sampleText(ctx, w, h, lines, step) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 ' + Math.round(h * 0.38) + 'px sans-serif';
  lines.forEach((t, i) => ctx.fillText(t, w / 2, h * (0.29 + i * 0.42)));
  const data = ctx.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (data[(y * w + x) * 4 + 3] > 128) pts.push([x, y]);
    }
  }
  ctx.clearRect(0, 0, w, h);
  return pts;
}

module.exports = { isXmasOn, CLIPS, CITIES, TREE_TOTAL, snowFlakes, drawKnit, pacTree, confetti, sampleText, XMAS_FROM, XMAS_TO };
