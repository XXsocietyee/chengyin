'use strict';
/* 分享海报(业主 2026-12-09 选定 B「黑白电影海报」,超出 HTML 原型的唯一一处;参考 docs/handoff/proto-parity-1208/share-poster/)。
 * 260×372 墨黑卡:满版黑白高对比照片 + 下半渐入墨黑 + 左上「城市 · 首站街名」+ 两行大标题 + 站 / 公里 / 分钟 + 小程序码。
 * 所有外观、所有路线同一张。纯函数(选图 / 拆标题 / 街名 / 读数)由 tests/unit/share-poster.test.js 覆盖;
 * paint() 在离屏 2D 画布上按同一版式画 3 倍图,「保存图片」存的就是它。 */

/* 建筑 / 街景的站名用词:海报只要街道和楼,不要花、信纸这类静物(业主:玫瑰封面太丑) */
const BUILDING_RE = /(楼|厦|银行|洋行|旧址|公馆|故居|教堂|饭店|大楼|建筑|石柱|立面|屋顶|骑楼|街|路|巷|弄|胡同|里弄|大道|桥|塔|门楼|牌坊|广场|码头|车站|老站|钟楼|商场|剧院|影院|邮局|学堂|会馆)/;

const text = (v) => (v == null ? '' : String(v).trim());
const firstImg = (v) => {
  if (Array.isArray(v)) return text(v[0]);
  const s = text(v);
  return s ? text(s.split(',')[0]) : '';
};

/* 能直接显示的图:media-asset: 引用要服务端签过才是图(游玩页 normNode 已把签好的放在 photo) */
const usable = (u) => !!u && !/^media-asset:/i.test(u);

/** 海报用图:按站序第一张「建筑或街景」的站点照片;一张都没有就用路线封面。
 *  站点图先取游玩页签好的 photo,再取 imgUrl;退回到封面的那几站不算(那就是封面)。后面的站被服务端遮图(imgHidden)的不取,不剧透。 */
function pickPosterPhoto(nodes, cover) {
  const list = Array.isArray(nodes) ? nodes : [];
  const coverImg = firstImg(cover);
  for (let i = 0; i < list.length; i += 1) {
    const n = list[i];
    if (!n || n.imgHidden || !BUILDING_RE.test(text(n.name) + ' ' + text(n.description))) continue;
    const img = [firstImg(n.photo), firstImg(n.imgUrl)].find((u) => usable(u) && u !== coverImg);
    if (img) return img;
  }
  return usable(coverImg) ? coverImg : '';
}

/** 标题拆成等长两行(迟到 / 情书);奇数字数时上行多一个字。 */
function splitTitle(name) {
  const chars = Array.from(text(name).replace(/\s+/g, ''));
  if (chars.length < 2) return [chars.join(''), ''];
  const cut = Math.ceil(chars.length / 2);
  return [chars.slice(0, cut).join(''), chars.slice(cut).join('')];
}

/** 首站地址里的街名:「天津市和平区解放北路80号」→「解放北路」 */
function streetOf(address) {
  const s = text(address).replace(/^.*?(省|自治区)/, '').replace(/^.*?市/, '').replace(/^.*?(区|县)/, '');
  const m = /([一-龥]{1,10}?(大道|路|街|巷|弄|胡同|道))/.exec(s);
  return m ? m[1] : '';
}

/** 图址:页面数据里已是绝对地址(https OSS,或试玩夹具的 http 回环)的原样用,和页面自己的 <image> 同一个值;
 *  只有相对路径才过 app.getImgUrl。以前一律过 getImgUrl,回环 http 被它判成不可信、返回空,海报就没照片了。 */
function resolveWith(app) {
  return (u) => {
    const s = text(u);
    if (!s || /^(https?:|wxfile:|data:)/i.test(s)) return s;
    return app && typeof app.getImgUrl === 'function' ? (app.getImgUrl(s) || s) : s;
  };
}

/* 取不到真码(没登录 / 主题未上架 / 试玩)时码位放城瘾标(与 dot-qr 码中心同一张),不留空白,也不画假码 */
const QR_MARK = '/images/cy_logo_mark.png';

function posterModel(src) {
  const s = src || {};
  const url = typeof s.resolve === 'function' ? s.resolve : (v) => v;
  const nodes = Array.isArray(s.nodes) ? s.nodes.filter(Boolean) : [];
  const first = nodes.find((n) => !n.addressHidden && text(n.address)) || null;
  const street = first ? streetOf(first.address) : '';
  const [t1, t2] = splitTitle(s.topicName);
  const km = text(s.km);
  const minutes = Number(s.minutes) > 0 ? String(Math.round(Number(s.minutes))) : '';
  return {
    photo: url(pickPosterPhoto(nodes, s.cover)) || '', photoBw: '',
    kicker: [text(s.city), street].filter(Boolean).join(' · '),
    t1, t2,
    stats: [
      nodes.length ? { v: String(nodes.length), k: '站' } : null,
      km ? { v: km, k: '公里' } : null,
      minutes ? { v: minutes, k: '分钟' } : null,
    ].filter(Boolean),
    qr: text(s.qr), qrMark: QR_MARK,
  };
}

/* ---------- 画布:与 index.wxss .cb* 同一版式,单位是设计稿 px,整体放大 SCALE 倍 ---------- */
const W = 260, H = 372, SCALE = 3;
const INK = '#0E0D0C', PAPER = '#F4EFE4'; /* ds-ok 海报墨黑 / 米白(业主选定 B) */

function loadImage(canvas, src) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const use = (path) => { const img = canvas.createImage(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = path; };
    if (/^data:|^wxfile:|^http:\/\/tmp/.test(src) || typeof wx === 'undefined' || !wx.getImageInfo) { use(src); return; }
    wx.getImageInfo({ src, success: (r) => use(r.path), fail: () => resolve(null) });
  });
}

/* 黑白 + 提对比(grayscale 1 · contrast 1.5),逐像素做,不依赖 ctx.filter */
function monochrome(ctx, x, y, w, h) {
  const data = ctx.getImageData(x, y, w, h);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    const c = Math.max(0, Math.min(255, (g - 128) * 1.5 + 128));
    p[i] = p[i + 1] = p[i + 2] = c;
  }
  ctx.putImageData(data, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/* 逐字画,带字距(画布没有 letter-spacing) */
function spaced(ctx, str, x, y, gap) {
  let cx = x;
  Array.from(str).forEach((ch) => { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + gap; });
  return cx - gap;
}

const PH = H - 70;   /* 照片区:下留 70px */
/** BUG-17:导出后画布缩到 0、解出的图放掉(原生位图不等 GC) */
const shut = (cv, ims) => (p) => { cv.width = cv.height = 0; ims.forEach((i) => { if (i) i.src = ''; }); return p; };

/** 照片先在画布上按海报的裁切(cover,center 30%)裁好、转黑白提对比,出一张临时图。
 *  卡片直接显示这张图(不依赖 <image> 上的 CSS filter),「保存图片」也画它。失败 resolve ''。 */
function monoPhoto(src, scale) {
  const k = scale || 2;
  if (!src || typeof wx === 'undefined' || typeof wx.createOffscreenCanvas !== 'function') return Promise.resolve('');
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: W * k, height: PH * k });
  const ctx = canvas.getContext('2d');
  return loadImage(canvas, src).then((photo) => {
    if (!photo) return '';
    const s = Math.max((W * k) / photo.width, (PH * k) / photo.height), dw = photo.width * s, dh = photo.height * s;
    ctx.drawImage(photo, (W * k - dw) * 0.5, (PH * k - dh) * 0.3, dw, dh);
    monochrome(ctx, 0, 0, W * k, PH * k);
    return new Promise((resolve) => wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.9, success: (r) => resolve(r.tempFilePath), fail: () => resolve('') })).then(shut(canvas, [photo]));
  }).catch(() => '');
}

/** 画海报,resolve 临时文件路径(失败 resolve '') */
function paint(model) {
  if (typeof wx === 'undefined' || typeof wx.createOffscreenCanvas !== 'function') return Promise.resolve('');
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: W * SCALE, height: H * SCALE });
  const ctx = canvas.getContext('2d');
  const bw = !!model.photoBw;
  return Promise.all([loadImage(canvas, model.photoBw || model.photo), loadImage(canvas, model.qr || model.qrMark)]).then(([photo, qr]) => {
    ctx.scale(SCALE, SCALE);
    roundRect(ctx, 0, 0, W, H, 10); ctx.clip();
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
    if (photo) {   /* cover,定位 center 30%,只铺上面(下留 70px) */
      if (bw) ctx.drawImage(photo, 0, 0, W, PH);   /* 已裁好、已黑白 */
      else {
        const ph = H - 70, s = Math.max(W / photo.width, ph / photo.height), dw = photo.width * s, dh = photo.height * s;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, ph); ctx.clip();
        ctx.drawImage(photo, (W - dw) * 0.5, (ph - dh) * 0.3, dw, dh); ctx.restore();
        try { monochrome(ctx, 0, 0, W * SCALE, ph * SCALE); } catch (e) { /* 取不到像素就留原色 */ }
      }
    }
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, 'rgba(14,13,12,0)'); fade.addColorStop(0.35, 'rgba(14,13,12,0)');
    fade.addColorStop(0.7, 'rgba(14,13,12,.85)'); fade.addColorStop(0.82, INK); fade.addColorStop(1, INK);
    ctx.fillStyle = fade; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'top';
    if (model.kicker) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '10px sans-serif'; spaced(ctx, model.kicker, 18, 16, 4); }
    const LH = 54 * 0.98;
    ctx.save(); ctx.fillStyle = PAPER; ctx.font = '900 54px "Songti SC", "STSong", serif';
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 2;
    const lines = [model.t1, model.t2].filter(Boolean);
    lines.forEach((ln, i) => spaced(ctx, ln, 16, H - 72 - (lines.length - i) * LH + (LH - 54) / 2, 2));
    ctx.restore();
    let x = 18;
    (model.stats || []).forEach((st) => {
      ctx.fillStyle = PAPER; ctx.font = 'italic 800 22px sans-serif'; ctx.fillText(st.v, x, H - 16 - 13 - 3 - 22);
      const w1 = ctx.measureText(st.v).width;
      ctx.globalAlpha = 0.65; ctx.font = '10px sans-serif'; ctx.fillText(st.k, x, H - 16 - 13); const w2 = ctx.measureText(st.k).width; ctx.globalAlpha = 1;
      x += Math.max(w1, w2) + 16;
    });
    if (qr) {
      ctx.fillStyle = PAPER; roundRect(ctx, W - 16 - 50, H - 16 - 50, 50, 50, 4); ctx.fill();
      ctx.drawImage(qr, W - 16 - 46, H - 16 - 46, 42, 42);
    }
    return new Promise((resolve) => wx.canvasToTempFilePath({ canvas, fileType: 'png', success: (r) => resolve(r.tempFilePath), fail: () => resolve('') })).then(shut(canvas, [photo, qr]));
  }).catch(() => '');
}

module.exports = { resolveWith, BUILDING_RE, pickPosterPhoto, splitTitle, streetOf, posterModel, paint, monoPhoto, W, H, PH };
