'use strict';

const { fitRows } = require('../../utils/share-lines.js');

/* r2-finish + Wave2 统一影院票根结算纪念卡:
 * 对齐 pages/play/utils/route-card.js 的深暖剧场票根美学(黑金描边、穿孔齿口、路线星轨、金色勋章印、结局引文、成绩栏)。
 * 只画服务端事实(主题名、结果、节点、分数、名次、勋章/金句);没有的行不画。帖文 4:5、故事 9:16。 */

function cardLines(report, topicName) {
  const r = report || {};
  const lines = [];
  if (r.nodesText && r.nodesText !== '未知') lines.push('节点 ' + r.nodesText);
  if (r.scored) lines.push(r.scoreText + ' 分');
  if (r.rankSub) lines.push(r.rankText);
  const out = {
    kicker: r.win ? '已通关' : (r.result && r.result !== '未知' ? r.result : ''),
    title: String(topicName || '').slice(0, 24),
    meta: lines.join(' · ')
  };
  if (r.medalName) out.medal = String(r.medalName).trim().slice(0, 16);
  if (r.medalImg) out.medalImg = String(r.medalImg).trim();
  if (r.endingQuote) out.quote = String(r.endingQuote).trim().replace(/\s+/g, ' ').slice(0, 44);
  return out;
}

function wrapTitle(title, measure, maxW, maxRows) {
  const rows = fitRows(title, measure, maxW, maxRows || 2);
  if (rows.length === 2) {
    const r0 = Array.from(rows[0]);
    const r1 = Array.from(rows[1]);
    // 防止中文标题第二行落单一个字（如「七张没有邮戳的明信 / 片」→「七张没有邮戳的明 / 信片」）
    if (r1.length === 1 && r1[0] !== '…' && r0.length >= 3 && !/^[A-Za-z0-9]$/.test(r1[0])) {
      const moved = r0.pop();
      const cand0 = r0.join('');
      const cand1 = moved + r1.join('');
      if (measure(cand1) <= maxW) return [cand0, cand1];
    }
  }
  return rows;
}

const SIZES = { post: { w: 360, h: 450 }, story: { w: 270, h: 480 } };

// 对齐 route-card.js 影院票根配色(导出图片固定画布色,不随主题)
const C = Object.freeze({
  page: '#0E0C0B', /* ds-ok 影院票根深底 */
  stub: '#141110', /* ds-ok 票根下半深暖底 */
  notch: '#070606', /* ds-ok 票根齿口阴影 */
  gold: '#E5C27A', /* ds-ok 剧场烫金 */
  goldSoft: 'rgba(229,194,122,.16)', /* ds-ok 烫金柔底 */
  goldLine: 'rgba(229,194,122,.36)', /* ds-ok 票根金线 */
  text: '#F7F2E8', /* ds-ok 象牙白大字 */
  muted: 'rgba(247,242,232,.72)', /* ds-ok 票根副文 */
  route: 'rgba(229,194,122,.82)', /* ds-ok 路线金虚线 */
});

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

function draw(ctx, w, h, card, t, logo, medalImg) {
  const p = t == null ? 1 : clamp01(t);
  const ease = (x) => 1 - Math.pow(1 - clamp01(x), 3);
  const pop = (x) => { const k = clamp01(x); return k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 4) : 1; };
  const sealP = ease(p / 0.5); const badgeP = pop((p - 0.25) / 0.45); const textP = ease((p - 0.4) / 0.6);
  const cx = w / 2;
  const artH = h * 0.48;
  const pad = Math.round(w * 0.036);
  const medal = medalImg || (card && card.medalImage) || null;

  ctx.globalAlpha = 1;
  ctx.fillStyle = C.page; ctx.fillRect(0, 0, w, h);
  // 上半:深剧场幕布 + 渐变聚光 + 路线轨迹虚线 + 3D 金属勋章舞台(无图时回落双环金印)
  if (typeof ctx.createLinearGradient === 'function') {
    const bg = ctx.createLinearGradient(0, 0, 0, artH);
    bg.addColorStop(0, '#1D1816'); /* ds-ok 影院顶光 */
    bg.addColorStop(1, C.page);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, artH);
  }
  ctx.save();
  ctx.strokeStyle = C.route; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.setLineDash([2, 8]);
  ctx.beginPath(); ctx.moveTo(w * 0.12, artH * 0.8); ctx.bezierCurveTo(w * 0.3, artH * 0.34, w * 0.45, artH * 0.88, w * 0.62, artH * 0.48); ctx.bezierCurveTo(w * 0.75, artH * 0.2, w * 0.84, artH * 0.34, w * 0.88, artH * 0.18); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = C.text; ctx.beginPath(); ctx.arc(w * 0.12, artH * 0.8, 4, 0, Math.PI * 2); ctx.arc(w * 0.88, artH * 0.18, 4, 0, Math.PI * 2); ctx.fill();

  const sy = artH * 0.44;
  ctx.globalAlpha = sealP;
  if (medal) {
    const mr = Math.min(w, h) * 0.175 * (0.4 + 0.6 * sealP);
    ctx.fillStyle = C.goldSoft; ctx.beginPath(); ctx.arc(cx, sy, mr + 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.goldLine; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, sy, mr + 2, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, sy, mr, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(medal, cx - mr, sy - mr, mr * 2, mr * 2);
    ctx.restore();
  } else {
    const R = Math.min(w, h) * 0.13 * (0.4 + 0.6 * sealP);
    ctx.fillStyle = C.goldSoft; ctx.beginPath(); ctx.arc(cx, sy, R + 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.goldLine; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, sy, R + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(cx, sy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.page; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, sy, R * 0.78, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = C.page; ctx.lineWidth = R * 0.14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(cx - R * 0.34, sy); ctx.lineTo(cx - R * 0.06, sy + R * 0.28); ctx.lineTo(cx + R * 0.38, sy - R * 0.26); ctx.stroke();
    if (p < 1) { ctx.strokeStyle = 'rgba(229,194,122,' + (0.6 * (1 - p)).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, sy, R * (1 + p * 1.6), 0, Math.PI * 2); ctx.stroke(); } /* ds-ok 动画光环 */
  }
  ctx.globalAlpha = 1;

  // 下半票根弧 + 深暖票根底
  const lift = artH * 0.12; const rx = w * 0.82; const ry = lift / 0.22; const ey = artH - lift + ry;
  ctx.fillStyle = C.stub; ctx.beginPath(); ctx.ellipse(cx, ey, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(0, ey, w, h - ey);

  // 票根细金框 + 穿孔分割线 + 左右齿口
  ctx.fillStyle = C.goldLine;
  ctx.fillRect(pad, pad, w - pad * 2, 1);
  ctx.fillRect(pad, h - pad, w - pad * 2, 1);
  ctx.fillRect(pad, pad, 1, h - pad * 2);
  ctx.fillRect(w - pad - 1, pad, 1, h - pad * 2);
  const splitY = Math.round(artH + w * 0.01);
  for (let dx = pad + 18; dx < w - pad - 18; dx += 12) ctx.fillRect(dx, splitY, 6, 1.5);
  ctx.fillStyle = C.notch;
  ctx.beginPath(); ctx.arc(pad, splitY + 1, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w - pad, splitY + 1, 9, 0, Math.PI * 2); ctx.fill();

  // 徽标压在票根弧顶
  const bs = w * 0.175 * (0.4 + 0.6 * badgeP); const by = artH - lift;
  ctx.globalAlpha = clamp01(badgeP * 1.4);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5; /* ds-ok 徽标投影 */
  ctx.fillStyle = '#FFFFFF'; rrect(ctx, cx - bs / 2, by - bs / 2, bs, bs, bs * 0.27); ctx.fill(); ctx.restore(); /* ds-ok 徽标底 */
  if (logo) ctx.drawImage(logo, cx - bs * 0.36, by - bs * 0.36, bs * 0.72, bs * 0.72);
  ctx.globalAlpha = 1;

  // 文字:勋章/眉题胶囊 → 剧场标题 → 结局金句 → 成绩
  const base = w * 0.175;
  const rise = (1 - textP) * 14;
  ctx.globalAlpha = textP;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let y = by + base / 2 + w * 0.065 + rise;
  const badge = (card && (card.medal || card.kicker)) || '';
  if (badge) {
    ctx.font = '600 ' + Math.round(w * 0.042) + 'px sans-serif';
    const cw = ctx.measureText(badge).width + w * 0.08; const ch = w * 0.082;
    ctx.fillStyle = C.goldSoft; rrect(ctx, cx - cw / 2, y, cw, ch, ch / 2); ctx.fill();
    ctx.fillStyle = C.gold; ctx.fillText(badge, cx, y + ch / 2);
    y += ch + w * 0.045;
  }
  const fs = Math.round(w * 0.082);
  ctx.fillStyle = C.text; ctx.font = '800 ' + fs + 'px "Songti SC", Georgia, sans-serif';
  wrapTitle(card.title, (x) => ctx.measureText(x).width, w * 0.82, 2).forEach((ln) => { ctx.fillText(ln, cx, y + fs * 0.56); y += fs * 1.24; });
  if (card && card.quote) {
    ctx.fillStyle = C.muted; ctx.font = '400 ' + Math.round(w * 0.038) + 'px "Songti SC", Georgia, sans-serif';
    fitRows('“' + card.quote + '”', (x) => ctx.measureText(x).width, w * 0.8, 1).forEach((ln) => { ctx.fillText(ln, cx, y + w * 0.03); y += w * 0.07; });
  }
  if (card && card.meta) {
    ctx.fillStyle = C.muted; ctx.font = '500 ' + Math.round(w * 0.046) + 'px sans-serif';
    ctx.fillText(card.meta, cx, y + w * 0.045);
  }
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.gold; ctx.font = '800 ' + Math.round(w * 0.048) + 'px sans-serif'; ctx.fillText('城瘾', cx, h - w * 0.065);
}

module.exports = { cardLines, wrapTitle, draw, SIZES, LOGO: '/images/cy_logo_mark.png' };
