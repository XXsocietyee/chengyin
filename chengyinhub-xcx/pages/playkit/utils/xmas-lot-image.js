'use strict';
// 圣诞照片卡「保存图片」的画布绘制(从 pages/play/components/xmas-finale 挪来,集成 2026-12-14:pages/play 包体超 1925KB 上限)。
// 只在点「保存图片」时由收尾页 require.async 进来;XE(pages/play/utils/xmas-end.js)由调用方传入 —— 分包之间不能互相 require。
const W = 1080;           // 照片卡保存图宽
const LOT_PX = 354;       // 抽奖白卡在原型里的宽(390 - 弹窗左右 18×2);画到 W 宽,高度按原型排版算

/** 画布公用的一段:取 #xfCanvas、定 w×h、载图、画、导出;同一张图画一次缓存在 comp._img[key](收尾页改了两个人的名字会删掉缓存) */
function paint(comp, key, w, h, srcs, draw) {
  comp._img = comp._img || {};
  if (comp._img[key]) return Promise.resolve(comp._img[key]);
  if (comp.data.busy) return Promise.reject(new Error('busy'));
  comp.setData({ busy: true });
  return new Promise((resolve, reject) => {
    comp.createSelectorQuery().select('#xfCanvas').fields({ node: true, size: true }).exec((res) => {
      const canvas = res && res[0] && res[0].node;
      if (!canvas) { reject(new Error('no canvas')); return; }
      canvas.width = w; canvas.height = h;
      const x = canvas.getContext('2d');
      const load = (src) => new Promise((ok) => { if (!src) { ok(null); return; } const im = canvas.createImage(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
      const rr = (dx, dy, dw, dh, r) => { x.beginPath(); x.moveTo(dx + r, dy); x.arcTo(dx + dw, dy, dx + dw, dy + dh, r); x.arcTo(dx + dw, dy + dh, dx, dy + dh, r); x.arcTo(dx, dy + dh, dx, dy, r); x.arcTo(dx, dy, dx + dw, dy, r); x.closePath(); };
      const cover = (im, dx, dy, dw, dh, r, empty) => { x.save(); rr(dx, dy, dw, dh, r); x.clip(); if (im) { const s = Math.max(dw / im.width, dh / im.height), iw = im.width * s, ih = im.height * s; x.drawImage(im, dx + (dw - iw) / 2, dy + (dh - ih) / 2, iw, ih); } else { x.fillStyle = empty || '#E9DFC8'; x.fillRect(dx, dy, dw, dh); } x.restore(); }; /* ds-ok 保存 / 分享图的画布色(原型 xmCardImage),canvas 读不到 CSS token */
      Promise.all(srcs.map(load)).then((ims) => {
        draw(x, ims, { rr, cover });
        wx.canvasToTempFilePath({ canvas, fileType: 'jpg', quality: 0.9, success: (r) => { comp._img[key] = r.tempFilePath; resolve(r.tempFilePath); }, fail: reject });
      }).catch(reject);
    });
  }).then((p) => { comp.setData({ busy: false }); return p; }, (e) => { comp.setData({ busy: false }); throw e; });
}

/** 圣诞抽奖白卡(xm-pop .xp-card,原型 354px 宽)按原型排版放大到 W 宽:字标 + 圣诞抽奖 + 抽奖码、照片方阵、城市 · 圣诞颂歌 · 日期 / 棵树 · 张。
 *  只画白卡,不画卡外的三步和按钮。 */
function lotImage(comp, XE) {
  const info = comp.data.info || {}, lot = comp.data.lot || XE.grid(info.photos, 0, (info.tiles || []).map((t) => t.src)), ev = comp.data.ev && comp.data.ev.meta ? comp.data.ev : XE.view(info);
  const say = ev.say ? '「' + ev.say + '」' : '', SAY_N = !say ? 0 : say.length > 24 ? 2 : 1;   // 玩家自己的那一句(同 .xp-say):最多两行,每行约 24 字
  const S = W / LOT_PX, P = 12, IN = LOT_PX - P * 2, GRID_TOP = P + 32 + 10, SAY_Y = GRID_TOP + IN + 8, META_Y = SAY_Y + SAY_N * 20 + 10 + 8;
  const duo = comp.data.duo, LH = Math.round((META_Y + 8 + 10 + (duo ? 19 : 0)) * S);   // Lane E 两个人的名字在读数行下面再一行
  const gap = 4, R = lot.rows.length || 1, rh = (IN - gap * (R - 1)) / R, cells = [];
  lot.rows.forEach((r, ri) => { const cw = (IN - gap * (r.cells.length - 1)) / r.cells.length; r.cells.forEach((c, j) => cells.push({ src: c.src, x: P + j * (cw + gap), y: GRID_TOP + ri * (rh + gap), w: cw })); });
  return paint(comp, 'lot', W, LH, [(comp.data.xe || {}).logoDark || XE.asset('logo-dark.png')].concat(cells.map((c) => c.src)), (x, [logo, ...ims], { cover }) => {
    const spaced = (t, px, py, sp, right) => { const cs = String(t).split(''), ws = cs.map((c) => x.measureText(c).width); let cx = right ? px - ws.reduce((a, b) => a + b, 0) - sp * (cs.length - 1) : px; cs.forEach((c, i) => { x.fillText(c, cx, py); cx += ws[i] + sp; }); };
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, LH); /* ds-ok 抽奖白卡(原型 .xp-card #fff),canvas 读不到 CSS token */
    if (logo) { const lw = 64 * S, lh = Math.min(32 * S, lw * logo.height / logo.width); x.drawImage(logo, P * S, (P + 16) * S - lh / 2, lw, lh); }
    x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillStyle = '#000000'; x.font = '700 ' + Math.round(18 * S) + 'px sans-serif'; spaced('圣诞照片卡', (P + 64 + 8) * S, (P + 16) * S, 3 * S); /* ds-ok 原型 .xp-t */
    x.font = '700 ' + Math.round(15 * S) + 'px sans-serif'; spaced(info.code || '', (LOT_PX - P) * S, (P + 16) * S, 1 * S, true);
    cells.forEach((c, i) => cover(ims[i], c.x * S, c.y * S, c.w * S, rh * S, 2 * S, '#EFEBE3')); /* ds-ok 空格底色(同 .xp-ph) */
    if (SAY_N) {
      x.fillStyle = '#262626'; x.font = Math.round(13 * S) + 'px serif'; /* ds-ok 收尾页炭黑,canvas 读不到 CSS token */
      const out = [];
      let cur = '';
      for (const ch of say) { if (x.measureText(cur + ch).width > IN * S && cur) { out.push(cur); cur = ch; } else cur += ch; }
      out.push(cur);
      const rows = out.slice(0, SAY_N);
      if (out.length > SAY_N) rows[SAY_N - 1] = rows[SAY_N - 1].slice(0, -2) + '…」';
      rows.forEach((r, k) => x.fillText(r, P * S, (SAY_Y + 10 + k * 20) * S));
    }
    x.fillStyle = '#616161'; x.font = Math.round(11 * S) + 'px sans-serif'; x.fillText(ev.meta, P * S, META_Y * S); /* ds-ok 原型 .xp-meta */
    x.textAlign = 'right'; x.fillText(ev.count, (LOT_PX - P) * S, META_Y * S);
    if (duo) { x.textAlign = 'left'; x.fillText(duo.line, P * S, (META_Y + 19) * S, IN * S); }
  });
}

module.exports = { lotImage, paint, W, LOT_PX };
