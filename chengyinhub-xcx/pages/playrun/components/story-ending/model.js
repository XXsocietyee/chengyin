/* 结局：断句、换行、一屏放下的版式。纯函数，不依赖微信。
   输赢和哪一版只认服务器给的 version，这里只排版，不判断。 */
const PETS = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' };
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const OPEN = '「“『（', CLOSE = '」”』）', STOP = '。！？!?…';
const NOHEAD = '，。、；：！？）」』》】”’…—·,.;:!?)%', NOTAIL = '（「『《【“‘(';
const MAX_LINES = 4, MAX_CHARS = 96;   // 原型 echo.js epilogue：最后一屏最多四句、九十六个字
const MIN_FS = 15, TAKE_H = 56;

const chars = (t) => Array.from(String(t == null ? '' : t));
const wide = (c) => c.charCodeAt(0) > 0x2e7f || '“”‘’…—·'.indexOf(c) >= 0;
/* 字宽往宽里估：真机字体不同，宁可早换行，不许多出一行 */
const cell = (c, fs) => (wide(c) ? 1 : c === ' ' ? 0.32 : /[MWmw@%&]/.test(c) ? 0.96 : /[A-Z0-9]/.test(c) ? 0.72 : 0.62) * fs;
const measure = (t, fs) => chars(t).reduce((s, c) => s + cell(c, fs), 0);

const fillPet = (text, petName, pet) => String(text == null ? '' : text).split('{pet}').join(petName || PETS[pet] || PETS.peng);

/* 断句：引号里的句号不断开；省略号、问号叹号连用算一处 */
function split(t) {
  const o = [];
  let q = 0, s = '';
  chars(t).forEach((c, i, a) => {
    s += c;
    if (OPEN.indexOf(c) >= 0) q++;
    if (CLOSE.indexOf(c) >= 0) q = Math.max(0, q - 1);
    const next = a[i + 1] || '', prev = a[i - 1] || '';
    const end = STOP.indexOf(c) >= 0 || (CLOSE.indexOf(c) >= 0 && STOP.indexOf(prev) >= 0);
    if (!q && end && !(next && (STOP + CLOSE).indexOf(next) >= 0)) { if (s.trim()) o.push(s.trim()); s = ''; }
  });
  if (s.trim()) o.push(s.trim());
  return o;
}

/* 换行：行数最少，长短差不多，标点不在行首，单词不拆。tail = 末尾还要跟着放下的宽度（骰子） */
function wrap(text, fs, width, tail) {
  const cs = chars(text), n = cs.length;
  if (!n) return [];
  const sum = [0];
  cs.forEach((c, i) => sum.push(sum[i] + cell(c, fs)));
  const best = [0], from = [0];
  for (let i = 1; i <= n; i++) {
    best[i] = Infinity;
    for (let j = i - 1; j >= 0; j--) {
      const w = sum[i] - sum[j] + (i === n ? tail || 0 : 0);
      if (w > width && i - j > 1) break;
      const r = Math.max(0, (width - w) / width);
      let cost = best[j] + 4 + r * r * 2;
      if (i < n) {
        if (NOHEAD.indexOf(cs[i]) >= 0 || NOTAIL.indexOf(cs[i - 1]) >= 0) cost += 60;
        else if (/[\w'-]/.test(cs[i]) && /[\w'-]/.test(cs[i - 1])) cost += 20;
        else if (/[，。；：！？、—]/.test(cs[i - 1])) cost -= 0.5;
      } else if (j && i - j < 3) cost += 1;
      if (cost < best[i]) { best[i] = cost; from[i] = j; }
    }
  }
  const o = [];
  for (let i = n; i > 0; i = from[i]) o.unshift(cs.slice(from[i], i).join('').trim());
  return o.filter(Boolean);
}

/* 一句太长、自己就占满一屏：从中间的标点断开，前半句留给故事流 */
function halve(t) {
  const cs = chars(t);
  let at = 0;
  cs.forEach((c, i) => { if (/[，；：、,;]/.test(c) && i < cs.length - 2 && Math.abs(i + 1 - cs.length / 2) < Math.abs(at - cs.length / 2)) at = i + 1; });
  at = at || Math.ceil(cs.length / 2);
  return [cs.slice(0, at).join('').trim(), cs.slice(at).join('').trim()];
}

function dims(o) {
  const W = +(o && o.W) || 390, H = +(o && o.H) || 844;
  const side = Math.max(24, Math.round(W * 30 / 390));
  return { W, H, side, inner: W - side * 2, top: Math.max(0, +(o && o.top) || 0), bottom: Math.max(0, +(o && o.bottom) || 0) };
}

/* 收下纪念那一行：先缩字号，再折两行；还放不下就接着折，不截 */
function takeRow(text, width) {
  let fs = 24;
  while (fs > 18 && measure(text, fs) > width) fs--;
  const rows = wrap(text, fs, width), lh = Math.round(fs * 1.3);
  return { text, show: rows.join('\n'), fs, lh, h: Math.max(TAKE_H, rows.length * lh + 16) };
}

/* 某一档松紧下，几句话各占多高。k 1 → 0：先收行距，再收字号 */
function stack(a, k, d, version, die) {
  const gapK = k > 0.5 ? (k - 0.5) * 2 * 0.55 + 0.45 : 0.15 + k * 0.6;
  const fsK = k > 0.7 ? 1 : k / 0.7;
  const lost = version === 'regret', long = a.join('').length > 60;
  const fs = Math.round((MIN_FS + ((long ? 18.5 : 21) - MIN_FS) * fsK) * 2) / 2;
  const z = Math.round((MIN_FS + 1 + ((lost ? (long ? 19 : 21) : long ? 23 : 27) - MIN_FS - 1) * fsK) * 2) / 2;
  let h = 0;
  const paras = a.map((t, i) => {
    const last = i === a.length - 1, f = last ? z : fs, lh = Math.round(f * (last ? 1.6 : 1.7));
    const size = last && die ? (f < 18 ? 34 : 40) : 0;
    const rows = wrap(t, f, d.inner - 2, size ? size + 8 : 0);
    /* 圆满收在中间；遗憾一句比一句离得远 */
    const mt = i === 0 ? 0 : Math.round(gapK * (lost ? 22 + i * 26 : last ? 52 : 34));
    const height = (rows.length - 1) * lh + Math.max(lh, size);
    h += mt + height;
    return { text: t, head: rows.slice(0, -1).join('\n'), end: rows[rows.length - 1] || '', rows, fs: f, lh, mt, die: size, endH: Math.max(lh, size), last };
  });
  return { paras, h };
}

/* 最后一屏。放不下先收行距和字号（不小于 15），再把最前面的句子留给故事流；不截断，不滚动 */
function last(o) {
  const d = dims(o), version = o.version, die = version ? o.die : null;
  const take = takeRow(o.take, d.inner), head = [];
  const low = d.bottom + Math.max(16, Math.round(d.H * 0.055)), space = d.H - d.top - 12 - take.h - 20, room = space - low;
  let a = [];
  (o.lines || []).forEach((p) => String(p).split('\n').forEach((t) => { a = a.concat(split(t)); }));
  while (a.length > 1 && (a.length > MAX_LINES || a.join('').length > MAX_CHARS)) head.push(a.shift());
  let s = { paras: [], h: 0 };
  while (a.length) {
    for (let k = 20; k >= 0; k--) { s = stack(a, k / 20, d, version, die); if (s.h <= room) break; }
    if (s.h <= room) break;
    if (a.length > 1) head.push(a.shift());
    else { const q = halve(a[0]); head.push(q[0]); a = [q[1]]; }
  }
  /* 「收下」那一行离字近一点，底下的角落留给宠物（原型在屏高七成处）；字多了才往下让 */
  const base = Math.max(low, Math.min(Math.round(d.H * 0.27), space - s.h - 44));
  return { paras: s.paras, h: s.h, room, top: d.top + 12, base, take, head, side: d.side, W: d.W, H: d.H, total: d.top + 12 + s.h + 20 + take.h + base };
}

/* 第一屏那句话能占多大 */
function soloBox(o) {
  const d = dims(o), top = d.top + 12;
  return { width: Math.round(d.inner * 0.958), height: Math.min(330, Math.round((d.H - top - d.bottom) * 0.6)), max: 50, min: MIN_FS, W: d.W, H: d.H, top, bottom: d.bottom };
}

const VERSIONS = { whole: 'whole', regret: 'regret' };
const list = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((t) => String(t == null ? '' : t)).filter((t) => t.trim());

/* 页面给的 data 归一。null = 没有结局可演 */
function normalize(data, o) {
  if (!data || typeof data !== 'object') return null;
  const fill = (t) => fillPet(t, o && o.petName, o && o.pet);
  const s = data.said, text = s && typeof s.text === 'string' ? fill(s.text).trim() : '';
  const version = VERSIONS[data.version] || '';
  const said = text ? { text, fs: +s.fs || 0, lines: list(s.lines).map(fill), dwell: String(s.dwell || '') } : null;
  const name = String(data.name || '').trim();
  return {
    said, version, name,
    lines: list(data.lines).map(fill),
    die: version && data.die && typeof data.die === 'object' ? data.die : null,
    take: fill(data.take).trim() || (name ? '收下《' + name + '》的纪念' : '收下纪念'),
    font: String(data.font || ''), still: !!data.still,
  };
}
const keyOf = (m) => (m ? JSON.stringify([m.said && m.said.text, m.version, m.lines, m.die, m.take]) : '');

/* 接口回的一局状态 → 本组件的 data。
   page = { name, take, closing: 原结局最后一段, inks: { 站号: 本机记下的笔迹 }, font, resumed: 进页面时结局已经定了 } */
function fromRun(run, page) {
  const e = run && run.ending, p = page || {};
  if (!e || (run.end && run.end.final !== true)) return null;
  const mine = (Array.isArray(run.echo) ? run.echo : []).filter((q) => q && +q.stop > 0 && q.text), q = mine[mine.length - 1];
  const ink = q && p.inks && p.inks[q.stop];
  const own = list(e.lines);
  return {
    said: q ? (ink && ink.text === q.text ? ink : { text: q.text }) : null,
    name: p.name || '', lines: own.length ? own : list(p.closing),
    version: VERSIONS[e.version] || '', die: VERSIONS[e.version] ? run.end || null : null,
    take: p.take || '', font: p.font || '', still: !!p.resumed,
  };
}

module.exports = { PETS, LOOKS, MIN_FS, TAKE_H, MAX_LINES, MAX_CHARS, measure, fillPet, split, wrap, last, soloBox, normalize, keyOf, fromRun };
