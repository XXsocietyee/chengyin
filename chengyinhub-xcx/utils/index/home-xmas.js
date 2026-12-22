// 2026-12-08 首页圣诞内容与图案(屏外画一次导出成图)
const config = require('../config.js');

const XMAS_BASE = config.baseImgUrl + 'home-banners/xmas/';
const OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/img/';

// 业主 2026-12-10:圣诞颂歌卖到 1.5;2026-12-13 改到 1.3(多数商场 1.3 撤树)。主题一发布首页就露出圣诞屏(不等 12.15),到 1.3 收起
const XMAS_TO = '2027-01-03';

// c1-P2-9:首页弹窗上的活动日期 = 游戏开门日(xmas-gate OPEN_AT,12.15)到首页收起日(XMAS_TO);只在这里拼一次,不再手写
const POP_SPAN = '12.15 — ' + Number(XMAS_TO.slice(5, 7)) + '.' + Number(XMAS_TO.slice(8, 10));

function ymd(d) {
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function isXmasOn(now, envVersion) {
  if (envVersion && envVersion !== 'release') return true;
  const day = ymd(now || new Date());
  return day <= XMAS_TO;
}

const CLIPS = [1, 2, 3, 4].map((n) => ({ src: XMAS_BASE + 'v' + n + '.mp4', poster: XMAS_BASE + 'p' + n + '.jpg' }));
// 开屏四页 = 城瘾广告(地铁 / 城市路线 / 拼贴 / 闪星字标),全年每天首次打开播;圣诞街景只在首屏轮播
const ADS_BASE = config.baseImgUrl + 'home-banners/ads/';
const ADS = [1, 2, 3, 4].map((n) => ({ src: ADS_BASE + 'a' + n + '.mp4', poster: ADS_BASE + 'a' + n + '.jpg' }));

// 2026-12-10 业主:首页只放能买的城(哈尔滨今年没有确认的树,不上);文字与树数照抄 subpackageJourney/data/xmas-tree-hunt.js(tests/unit/xmas-home-cities.test.js 防漂移)
// 2026-12-18 业主:不再规定路线,每座城按区域选(区域数 = 原路线数)
const AREAS = { sh: 2, hk: 4, mo: 3, sz: 2 };
const CITIES = [
  ['sh', '上海', 6, '静安寺、愚园路两个区域，选一带自己找树', '16:00 出发，天黑后南京西路的橱窗更亮'],
  ['hk', '香港', 14, '中环、铜锣湾、尖沙咀四个区域，选一带自己找树', '17:00 出发，18:00 亮灯后看光影秀'],
  ['mo', '澳门', 11, '路氹度假村和半岛前地三个区域，选一带自己找树', '17:00 出发，前地亮灯后转路氹'],
  ['bj', '北京', 3, '三里屯一带自己找树', '17:00 出发，天黑后太古里整点有灯光秀'],
  ['sz', '深圳', 4, '福田和宝安两个区域，选一带自己找树', '17:00 出发，天黑亮灯后逛'],
  ['gz', '广州', 2, '天河路一带逛商场，自己找树', '16:00 出发，天黑后天河路一路的灯更亮'],
  ['cd', '成都', 2, '春熙路、太古里一带自己找树', '17:00 出发，天黑后星光树更亮'],
  ['qd', '青岛', 5, '香港中路一带自己找树', '15:30 出发，天黑后五四广场一带亮灯'],
  ['tj', '天津', 7, '滨江道金街一带自己找树', '15:00 出发慢慢逛，天黑后金街亮灯'],
  ['xa', '西安', 4, '南门、南大街一带自己找树', '16:30 出发，天黑后南大街灯更亮'],
].map((c, i) => ({ id: c[0], name: c[1], trees: c[2], areas: AREAS[c[0]] || 1, blurb: c[3], best: c[4], cover: OSS + c[0] + '-bg-1.jpg', no: i + 1 }));

const CATALOG_URL = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/catalog.json';
const CATALOG_TTL_MS = 5 * 60 * 1000;
let _remoteCache = null;
let _remoteAt = 0;

/** 把 OSS 动态 catalog.json 转为首页圣诞城市卡与总棵数(未下发的城沿用本地兜底)。 */
function citiesFromCatalog(remote) {
  if (!remote || !Array.isArray(remote.cities) || !remote.cities.length) return null;
  const byId = {};
  remote.cities.forEach((c) => { if (c && c.id) byId[c.id] = c; });
  const list = CITIES.map((base, i) => {
    const r = byId[base.id];
    if (!r) return base;
    if (r.hidden) return null;
    const trees = Array.isArray(r.trees) ? r.trees.length : (Number(r.trees) || base.trees);
    return {
      id: base.id,
      name: r.name || base.name,
      trees,
      areas: base.areas,
      blurb: base.blurb || r.blurb,   // 2026-12-18 业主:改成区域自己找树,包内一句为准(远端清单还写着旧路线)
      best: r.best || base.best,
      cover: r.cover || base.cover,
      no: i + 1,
    };
  }).filter(Boolean);
  remote.cities.forEach((r) => {
    if (!r || !r.id || r.hidden || list.some((c) => c.id === r.id)) return;
    const trees = Array.isArray(r.trees) ? r.trees.length : (Number(r.trees) || 0);
    if (!trees) return;
    list.push({
      id: r.id,
      name: r.name || r.id,
      trees,
      blurb: r.blurb || '',
      best: r.best || '',
      cover: r.cover || (OSS + r.id + '-bg-1.jpg'),
      no: list.length + 1,
    });
  });
  list.forEach((c, i) => { c.no = i + 1; });
  return {
    cities: list,
    dots: [0].concat(list.map((c) => c.id)),
  };
}

/** 首页拉取 OSS 动态圣诞城市配置(失败静默沿用本地 CITIES,无需重传小程序即可更换地点介绍)。 */
function loadRemoteCities(cb, wxApi) {
  const done = typeof cb === 'function' ? cb : () => {};
  if (_remoteCache && _remoteAt && Date.now() - _remoteAt < CATALOG_TTL_MS) { done(_remoteCache); return; }
  const api = wxApi || (typeof wx !== 'undefined' ? wx : null);
  if (!api || typeof api.request !== 'function') { done(null); return; }
  try {
    api.request({
      url: CATALOG_URL,
      dataType: 'json',
      timeout: 5000,
      success: (res) => {
        const parsed = res && res.statusCode === 200 ? citiesFromCatalog(res.data) : null;
        if (parsed) { _remoteCache = parsed; _remoteAt = Date.now(); }
        done(parsed);
      },
      fail: () => done(null),
    });
  } catch (e) { done(null); }
}

function snowFlakes(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ x: (i * 37) % 100, d: 6 + (i * 7) % 9, s: 4 + (i * 5) % 8, dl: -((i * 13) % 12), o: (35 + (i % 5) * 12) / 100 });
  }
  return out;
}


function drawKnit(ctx, w, h) {
  const S = 6;
  ctx.fillStyle = '#5E0A10'; /* ds-ok */
  ctx.fillRect(0, 0, w, h);
  const RED = ['#B3141D', '#B8161F', '#AD121B', '#BB1921']; /* ds-ok */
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
      const base = cream ? '#EFE4CF' : RED[(r * 7 + c * 3) % 4]; /* ds-ok */
      const hi = cream ? '#FFF8EA' : '#D23A40'; /* ds-ok */
      [[-0.45, 0.3], [0.45, 0.7]].forEach((lr) => {
        const cx = c * S + S * lr[1];
        const cy = r * S + S * 0.55;
        const g = ctx.createLinearGradient(cx, r * S, cx, r * S + S * 1.1);
        g.addColorStop(0, hi); g.addColorStop(0.55, base); g.addColorStop(1, '#4A070C'); /* ds-ok */
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(cx, cy, S * 0.27, S * 0.62, lr[0], 0, Math.PI * 2); ctx.fill();
      });
    }
  }
}

const PAC_W = 96;
const PAC_H = 112;
const PAC_ROWS = [];
for (let r = 0; r < 8; r++) {
  const n = 2 + r * 2; const xs = [];
  for (let i = 0; i < n; i++) xs.push(Math.round(PAC_W / 2 + (i - (n - 1) / 2) * 5));
  PAC_ROWS.push({ y: 22 + r * 10, xs });
}
const PAC_PATH = [];
PAC_ROWS.forEach((rw, r) => (r % 2 ? rw.xs.slice().reverse() : rw.xs).forEach((x) => PAC_PATH.push([x, rw.y, r % 2 ? -1 : 1])));
const PAC_STEPS = PAC_PATH.length + 10;
const pctX = (v) => (v / PAC_W * 100).toFixed(3) + '%';
const pctY = (v) => (v / PAC_H * 100).toFixed(3) + '%';
const PAC_DOTS = PAC_PATH.map((p, i) => {
  const big = i % 9 === 4; const k = big ? 1 : 0; const z = big ? 3 : 2;
  return { big, s: 'left:' + pctX(p[0] - k) + ';top:' + pctY(p[1] - k) + ';width:' + pctX(z) + ';height:' + pctY(z) + ';' };
});
const PAC_SPRITE = [
  ['..xxx..', '.xxxxx.', 'xxxx...', 'xxx....', 'xxxx...', '.xxxxx.', '..xxx..'],
  ['..xxx..', '.xxxxx.', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..'],
];
function drawPacBase(ctx, s) {
  const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x * s, y * s, w * s, h * s); };
  px(0, 0, PAC_W, PAC_H, '#000'); /* ds-ok */
  PAC_ROWS.forEach((rw, r) => { if (r % 2 === 1) px(rw.xs[0] - 3, rw.y + 5, rw.xs[rw.xs.length - 1] - rw.xs[0] + 7, 1, '#1FA34A'); }); /* ds-ok */
  px(PAC_W / 2 - 1, 102, 3, 6, '#1FA34A'); /* ds-ok */
  [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [1, 1]].forEach((q) => px(PAC_W / 2 + q[0], 12 + q[1], 1, 1, '#FFD23F')); /* ds-ok */
}
function drawPacSprite(ctx, s, mouth, ox, oy) {
  ctx.fillStyle = '#FFE600'; /* ds-ok */
  PAC_SPRITE[mouth].forEach((row, r) => row.split('').forEach((ch, k) => { if (ch === 'x') ctx.fillRect(ox + k * s, oy + r * s, s, s); }));
}
function pacStyle(step) {
  const p = PAC_PATH[step];
  if (!p) return '';
  return 'left:' + pctX(p[0] - 3) + ';top:' + pctY(p[1] - 3) + ';width:' + pctX(7) + ';height:' + pctY(7) + ';' + (p[2] < 0 ? 'transform:scaleX(-1);' : '');
}

const DOT_COLORS = ['#1E6BFF', '#FF6A1F', '#FFD23F', '#F6A6C8', '#0E8A3A', '#FFFFFF', '#A8CCF0']; /* ds-ok */
function confettiDots(pts, w, h) {
  return pts.map((p) => {
    const d = w / 35 + Math.random() * (w / 55);
    const sx = Math.random() * w; const sy = Math.random() * h;
    return 'left:' + (p[0] - d / 2).toFixed(1) + 'px;top:' + (p[1] - d / 2).toFixed(1) + 'px;width:' + d.toFixed(1) + 'px;height:' + d.toFixed(1)
      + 'px;background:' + DOT_COLORS[(Math.random() * DOT_COLORS.length) | 0] + ';--dx:' + (sx - p[0]).toFixed(1) + 'px;--dy:' + (sy - p[1]).toFixed(1)
      + 'px;transition-delay:' + (Math.random() * 0.35).toFixed(2) + 's;';
  });
}

function sampleText(ctx, w, h, lines, step) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#000'; /* ds-ok */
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

module.exports = {
  isXmasOn, CLIPS, ADS, CITIES, CATALOG_URL, citiesFromCatalog, loadRemoteCities, snowFlakes, drawKnit, sampleText, confettiDots,
  PAC_W, PAC_H, PAC_DOTS, PAC_STEPS, drawPacBase, drawPacSprite, pacStyle, XMAS_TO, POP_SPAN,
};
