// 通关纪念海报(影院票根 / 收藏卡版式):
// 上半为真实路线地图快照舞台,中段穿孔票根分割线,下半为剧场级深暖票根(通关勋章、路线名、结局标题与金句、紧凑里程/用时页脚、主题小程序码)。
// 首尾各 150 米不画,别把家门口露出来。纯绘制:canvas 2D 上下文由调用方给,本文件不碰 wx,方便单测。

const W = 750;
const H = 1000;
const NUMBER_BOX = Object.freeze({ x: 56, y: 620, w: W - 300, h: 300 });
const CODE = Object.freeze({ cx: W - 136, cy: 792, r: 92 });
const FUZZ_M = 150;
const C = Object.freeze({
  page: '#0E0C0B',
  stub: '#141110',
  notch: '#070606',
  text: '#F7F2E8',
  gold: '#E5C27A',
  goldSoft: 'rgba(229,194,122,.16)',
  goldLine: 'rgba(229,194,122,.34)',
  goldDim: 'rgba(229,194,122,.78)',
  quote: 'rgba(247,242,232,.78)',
  muted: 'rgba(247,242,232,.58)',
  ring: '#FFFFFF',
});

function distM(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

function clean(points) {
  return (Array.isArray(points) ? points : []).map((p) => ({ lat: Number(p && p.lat), lng: Number(p && p.lng) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0));
}

function lengthM(points) {
  let m = 0;
  for (let i = 1; i < points.length; i++) m += distM(points[i - 1], points[i]);
  return m;
}

/** 从一端沿路线走 meters 米,把那一段剪掉(切点按比例插值) */
function cutHead(points, meters) {
  let left = meters;
  for (let i = 1; i < points.length; i++) {
    const d = distM(points[i - 1], points[i]);
    if (d >= left) {
      const t = d > 0 ? left / d : 0;
      const a = points[i - 1], b = points[i];
      return [{ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }].concat(points.slice(i));
    }
    left -= d;
  }
  return points.slice(-1);
}

/** 首尾各剪掉 150 米;整条不到 600 米时各剪四分之一,总还留一段能画 */
function fuzzEnds(points, meters) {
  const pts = clean(points);
  if (pts.length < 2) return pts;
  const total = lengthM(pts);
  const cut = Math.min(meters == null ? FUZZ_M : meters, total / 4);
  const head = cutHead(pts, cut);
  return cutHead(head.slice().reverse(), cut).reverse();
}

function kmText(meters) {
  const km = Math.max(0, Number(meters) || 0) / 1000;
  return km >= 10 ? km.toFixed(0) : km.toFixed(1);
}

/** 卡片要的字段。distanceM 优先用真实走过的轨迹,没有就用调用方给的站间距离 */
function cardModel(input) {
  const i = input || {};
  const raw = clean(i.track);
  const route = raw.length >= 2 ? raw : clean(i.stops);
  const meters = raw.length >= 2 ? lengthM(raw) : (Number(i.fallbackKm) || 0) * 1000;
  return {
    route: fuzzEnds(route, FUZZ_M),
    big: kmText(meters),
    name: String(i.name || '').slice(0, 14),
    time: String(i.time || ''),
    stops: Number(i.doneCount) > 0 ? Number(i.doneCount) + ' 站' : '',
    city: String(i.city || '').replace(/市$/, '').slice(0, 8),
    medal: String(i.medalName || i.medal || '').trim().slice(0, 16),
    medalImg: String(i.medalImg || i.finishMedalImg || '').trim(),
    ending: String(i.endingTitle || i.ending || '').trim().slice(0, 18),
    quote: String(i.quote || i.endingQuote || '').trim().replace(/\s+/g, ' ').slice(0, 48),
    date: String(i.date || '').trim().slice(0, 16),
  };
}

function measure(g, text, fallbackPx) {
  if (g && typeof g.measureText === 'function') {
    const w = g.measureText(text).width;
    if (Number.isFinite(w) && w > 0) return w;
  }
  return Array.from(String(text || '')).length * fallbackPx;
}

function wrapText(g, text, maxW, maxLines, fallbackPx) {
  const chars = Array.from(String(text || '').trim());
  if (!chars.length) return [];
  const rows = [];
  let line = '';
  for (let i = 0; i < chars.length; i += 1) {
    const next = line + chars[i];
    if (line && measure(g, next, fallbackPx) > maxW) {
      if (rows.length + 1 >= maxLines) {
        let trimmed = line;
        while (trimmed.length > 1 && measure(g, trimmed + '…', fallbackPx) > maxW) trimmed = trimmed.slice(0, -1);
        rows.push(trimmed + '…');
        return rows;
      }
      rows.push(line);
      line = chars[i];
    } else {
      line = next;
    }
  }
  if (line) rows.push(line);
  if (rows.length === 2) {
    const r0 = Array.from(rows[0]);
    const r1 = Array.from(rows[1]);
    if (r1.length === 1 && r1[0] !== '…' && r0.length >= 3 && !/^[A-Za-z0-9]$/.test(r1[0])) {
      const moved = r0.pop();
      const cand1 = moved + r1.join('');
      if (measure(g, cand1, fallbackPx) <= maxW) return [r0.join(''), cand1];
    }
  }
  return rows;
}

function fillPill(g, x, y, w, h) {
  const r = h / 2;
  g.beginPath();
  g.arc(x + r, y + r, r, Math.PI * 0.5, Math.PI * 1.5);
  g.arc(x + w - r, y + r, r, -Math.PI * 0.5, Math.PI * 0.5);
  g.fill();
}

// 底图只用真实地图快照;没有快照就是纯底色,调用方在失败时不进入绘制,不画任何替代底图
function drawBase(g, mapImage) {
  g.fillStyle = C.page; g.fillRect(0, 0, W, H);
  if (mapImage) {
    g.drawImage(mapImage, 0, 0, W, H);
  }
  if (typeof g.createLinearGradient === 'function') {
    const topV = g.createLinearGradient(0, 0, 0, 150);
    topV.addColorStop(0, 'rgba(14,12,11,.74)');
    topV.addColorStop(1, 'rgba(14,12,11,0)');
    g.fillStyle = topV; g.fillRect(0, 0, W, 150);

    const sh = g.createLinearGradient(0, 340, 0, H);
    sh.addColorStop(0, 'rgba(14,12,11,0)');
    sh.addColorStop(0.32, 'rgba(16,13,12,.76)');
    sh.addColorStop(0.48, 'rgba(20,17,16,.97)');
    sh.addColorStop(1, C.stub);
    g.fillStyle = sh; g.fillRect(0, 340, W, H - 340);
  } else {
    g.fillStyle = C.stub; g.fillRect(0, 548, W, H - 548);
  }
}

/** mapImage:地图快照,路线已在快照里。
 *  L02-100:第三个参数原是 progress,调用方恒传 1;位置先留着,不再读。 */
function drawCard(g, model, _progress, codeImage, mapImage, medalImage) {
  const m = model || {};
  drawBase(g, mapImage);

  // 影院票根外框细线(用 fillRect,不调用 stroke)
  const pad = 24;
  g.fillStyle = C.goldLine;
  g.fillRect(pad, pad, W - pad * 2, 1.5);
  g.fillRect(pad, H - pad, W - pad * 2, 1.5);
  g.fillRect(pad, pad, 1.5, H - pad * 2);
  g.fillRect(W - pad - 1.5, pad, 1.5, H - pad * 2);

  // 顶部剧场眉标
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.fillStyle = C.gold;
  g.font = '600 20px Menlo, -apple-system, sans-serif';
  g.fillText('CHENGYIN  ·  城瘾纪念票根', 52, 68);
  const topRight = m.date || m.city || '';
  if (topRight) {
    g.textAlign = 'right';
    g.fillStyle = C.goldDim;
    g.font = '500 20px Menlo, -apple-system, sans-serif';
    g.fillText(topRight, W - 52, 68);
    g.textAlign = 'left';
  }

  // 票根穿孔分割线 + 左右半圆齿口
  const splitY = 552;
  g.fillStyle = C.goldLine;
  for (let dx = 56; dx < W - 56; dx += 20) {
    g.fillRect(dx, splitY, 10, 2);
  }
  g.fillStyle = C.notch;
  g.beginPath(); g.arc(pad, splitY + 1, 16, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(W - pad, splitY + 1, 16, 0, Math.PI * 2); g.fill();

  // 下半票根主区(避开右侧二维码/勋章槽)
  const leftX = NUMBER_BOX.x;
  const textMaxW = (codeImage || medalImage) ? (CODE.cx - CODE.r - 36 - leftX) : (W - leftX * 2);
  let y = 594;

  // 通关勋章胶囊(有勋章名用勋章名,缺省退回「探索通关纪念」)
  const badgeText = m.medal || '探索通关纪念';
  g.font = '600 22px -apple-system, "PingFang SC", sans-serif';
  const badgeW = Math.min(textMaxW, measure(g, badgeText, 22) + 52);
  g.fillStyle = C.goldSoft;
  fillPill(g, leftX, y, badgeW, 42);
  g.fillStyle = C.gold;
  g.beginPath(); g.arc(leftX + 20, y + 21, 5, 0, Math.PI * 2); g.fill();
  g.fillText(badgeText, leftX + 34, y + 29);
  y += 88;

  // 路线标题(剧场大字)
  if (m.name) {
    g.fillStyle = C.text;
    g.font = '700 46px "Songti SC", "STSong", Georgia, -apple-system, serif';
    const titleRows = wrapText(g, m.name, textMaxW, 2, 46);
    titleRows.forEach((row) => {
      g.fillText(row, leftX, y);
      y += 58;
    });
  }

  // 结局标题与引文(缺失时优雅回落,不硬凑假文案)
  const endingTitle = m.ending && m.ending !== m.name ? m.ending : '';
  if (endingTitle) {
    y += 4;
    g.fillStyle = C.gold;
    g.font = '600 25px -apple-system, "PingFang SC", sans-serif';
    const endRows = wrapText(g, '「' + endingTitle + '」', textMaxW, 1, 25);
    if (endRows.length) {
      g.fillText(endRows[0], leftX, y);
      y += 38;
    }
  }
  if (m.quote) {
    g.font = '400 23px "Songti SC", Georgia, -apple-system, serif';
    const qRows = wrapText(g, m.quote, textMaxW - 22, 2, 23);
    if (qRows.length) {
      const qTop = y - 20;
      g.fillStyle = C.goldLine;
      g.fillRect(leftX, qTop, 3, qRows.length * 34 - 6);
      g.fillStyle = C.quote;
      qRows.forEach((row) => {
        g.fillText(row, leftX + 16, y);
        y += 34;
      });
    }
  }

  // 底部紧凑行程数据页脚(距离 · 用时 · 站数 · 城市)
  const footLineY = 890;
  g.fillStyle = C.goldLine;
  g.fillRect(leftX, footLineY, textMaxW, 1);

  const kmLabel = m.big ? (m.big + ' 公里') : '';
  const row = [kmLabel, m.time, m.stops, m.city].filter(Boolean);
  if (row.length) {
    let x = leftX;
    row.forEach((t, idx) => {
      g.fillStyle = idx === 0 && kmLabel ? C.gold : C.muted;
      g.font = (idx === 0 && kmLabel ? '700 ' : '500 ') + '25px -apple-system, "PingFang SC", sans-serif';
      g.fillText(t, x, footLineY + 42);
      x += measure(g, t, 24) + 24;
    });
  }

  // 右上票根勋章槽(3D 金属勋章, 居中落在穿孔线与二维码之间)
  if (medalImage) {
    const mx = CODE.cx;
    const my = codeImage ? 624 : CODE.cy;
    const mr = codeImage ? 50 : 76;
    g.fillStyle = C.goldSoft; g.beginPath(); g.arc(mx, my, mr + 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.goldLine; g.beginPath(); g.arc(mx, my, mr + 3, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.clip();
    g.drawImage(medalImage, mx - mr, my - mr, mr * 2, mr * 2);
    g.restore();
  }

  // 右下角主题小程序码(双金白环框)
  if (codeImage) {
    g.fillStyle = C.goldLine; g.beginPath(); g.arc(CODE.cx, CODE.cy, CODE.r + 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.ring; g.beginPath(); g.arc(CODE.cx, CODE.cy, CODE.r, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(CODE.cx, CODE.cy, CODE.r - 10, 0, Math.PI * 2); g.clip();
    const s = (CODE.r - 10) * 2;
    g.drawImage(codeImage, CODE.cx - s / 2, CODE.cy - s / 2, s, s);
    g.restore();
  }
}

module.exports = { W, H, NUMBER_BOX, CODE, FUZZ_M, fuzzEnds, lengthM, cardModel, drawCard, kmText, distM };
