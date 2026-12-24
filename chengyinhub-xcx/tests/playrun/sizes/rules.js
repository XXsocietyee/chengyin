'use strict';
// probe.js 量到的一刻 → 哪里不对、差几像素。纯函数。
const PUNCT = /[\s，。、；：！？”’）》」』…—·,.!?)|｜（《「『“‘(【】;:]/g;
const real = (t) => Array.from(String(t).replace(PUNCT, '')).length;
const over = (a, b) => ({ w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) });
const deep = (a, b) => { const o = over(a, b); return o.w > 1 && o.h > 1 ? Math.min(o.w, o.h) : 0; };
const LEAST = 11, TAP = 44, SLACK = 1.5;

/** 气泡站在「继续」右边那种的四条规矩，390×844 上右 35、最宽 327、离底 120～104；别的屏照 q-shell/layout.js stand 同一份数缩 */
function bubble(b, r) {
  const L = [], right = r.W - b.x - b.w, foot = r.H - b.y - b.h, max = Math.min(327, r.W - 63), go = r.btns.find((x) => x.name === '继续'), base = r.H >= 844 ? 96 : go ? r.H - go.y : 72;
  if (b.lines > 2) L.push(['气泡多于两行', '气泡', b.lines - 2, '行']);
  if (!b.low) return L;
  if (Math.abs(right - 35) > 1) L.push(['气泡右边不是 35', '气泡', right - 35]);
  if (b.w > max + 1) L.push(['气泡太宽', '气泡', b.w - max]);
  if (foot > base + 24 + 1 || foot < base + 8 - 1) L.push(['气泡离底不对', '气泡', foot > base + 24 ? foot - base - 24 : base + 8 - foot]);
  return L;
}

/** → [[哪一类, 哪里, 差几, 单位或补充]] */
function check(r) {
  const out = [], add = (k, w, d, m) => out.push([k, w, Math.round(d * 10) / 10, m || '']), T = r.items, seen = (l) => (l.roll ? over(l, l.roll).h > l.h * 0.5 : true);
  const plate = (l) => r.plate && l.name !== '那句话' && over(l, r.plate).w > 1 ? over(l, r.plate).h : 0;
  const hid = (l) => plate(l) >= l.h * 0.98;   // 整行在底板下面，看不见
  T.forEach((l) => {
    const name = l.g.replace(/#\d+$/, '');
    if (l.z < LEAST - 0.05) add('字太小', name, LEAST - l.z);
    if (l.i === l.n - 1 && l.n > 1 && real(l.t) === 1 && !/[A-Za-z0-9]{2}/.test(l.t)) add('末行只剩一个字', name, 1, '字');
    if (!seen(l) || hid(l)) return;
    const ex = Math.max(-l.x, l.x + l.w - r.W), ey = Math.max(-l.y, l.y + l.h - r.H); if (Math.max(ex, l.roll ? 0 : ey) > 0.5) add('字出屏', name, Math.max(ex, ey));
    if (l.clip) { const c = l.clip, d = Math.max(c.x - l.x, l.x + l.w - c.x - c.w, c.y - l.y, l.y + l.h - c.y - c.h); if (d > 1) add('字切掉', name, d); }
    if (l.cell && !l.cell.round) { const c = l.cell, d = Math.max(c.x - l.x, l.x + l.w - c.x - c.w, c.y - l.y, l.y + l.h - c.y - c.h); if (d > SLACK) add('字出格', name, d); }
    if (l.cell && l.cell.round) { const c = l.cell, dx = Math.max(Math.abs(l.x - c.x), Math.abs(l.x + l.w - c.x)), dy = Math.max(Math.abs(l.y - c.y), Math.abs(l.y + l.h - c.y)), d = Math.hypot(dx, dy) - c.r; if (d > SLACK) add('字出圆', name, d); }
    if (l.pet > 2) add('宠物压字', name, l.pet);
    const p = plate(l); if (p > l.h * 0.15 && p < l.h * 0.98) add('底板切到半行', name, Math.min(p, l.h - p));
    if (r.bub && l.name !== '气泡') { const d = deep(l, r.bub); if (d > SLACK) add('气泡压字', name, d); }
    r.btns.forEach((b) => { if (!b.solid || b.name === l.name) return; const d = deep(l, b); if (d > SLACK) add('字压按钮', `${name}×${b.name}`, d); });
  });
  // 不同两段的字叠在一起
  for (let i = 0; i < T.length; i += 1) for (let j = i + 1; j < T.length; j += 1) { const a = T[i], b = T[j]; if (a.g === b.g || a.name === '气泡' || b.name === '气泡' || !seen(a) || !seen(b) || hid(a) || hid(b)) continue; const d = deep(a, b); if (d > SLACK) add('字压字', `${a.g.replace(/#\d+$/, '')}×${b.g.replace(/#\d+$/, '')}`, d); }
  r.btns.forEach((b) => { if (b.off) return; const s = Math.min(b.w, b.h); if (s < TAP - 0.5) add('能点的小于 44', b.name, TAP - s); if (b.pet > 6) add('宠物压按钮', b.name, b.pet); if (b.solid && Math.max(-b.x, b.x + b.w - r.W, b.y + b.h - r.H) > 0.5) add('按钮出屏', b.name, Math.max(-b.x, b.x + b.w - r.W, b.y + b.h - r.H)); if (r.bub && b.solid && deep(b, r.bub) > SLACK) add('气泡压按钮', b.name, deep(b, r.bub)); });
  if (r.bub) { bubble(r.bub, r).forEach((x) => add(...x)); const b = r.bub, d = Math.max(-b.x, b.x + b.w - r.W, -b.y, b.y + b.h - r.H); if (d > 0.5) add('气泡出屏', '气泡', d); }
  if (r.sheet) { const by = [['底板', r.plate], ['气泡', r.bub]].concat(r.btns.filter((b) => b.solid).map((b) => [b.name, b])); by.forEach(([n, b]) => { const d = b && deep(r.sheet, b); if (d > SLACK) add('答案匾被盖', `匾×${n}`, d); }); if (r.sheetPet > 2) add('答案匾被盖', '匾×宠物', r.sheetPet); T.forEach((l) => { if (l.name === '那句话') { const d = deep(r.sheet, l); if (d > SLACK) add('答案匾被盖', '匾×那句话', d); } }); }
  return out;
}

/** 一道题的许多刻 → 一样的合成一行，留最重的一次；只闪过一刻的不算（东西还在路上） */
function sum(states) {
  const m = new Map(), count = {};
  states.forEach((r) => { count[r.at] = (count[r.at] || 0) + 1; const once = new Set(); check(r).forEach(([k, w, d, u]) => { const key = [r.at, k, w].join('|'), n = count[r.at] - 1, x = m.get(key) || { at: r.at, k, w, d: 0, u, n: 0 }; if (!once.has(key)) { x.n += 1; once.add(key); } if (d > x.d) Object.assign(x, { d, shot: n }); m.set(key, x); }); });
  return [...m.values()].filter((x) => x.n > 1 || count[x.at] < 3);
}
module.exports = { check, sum, real, deep };
