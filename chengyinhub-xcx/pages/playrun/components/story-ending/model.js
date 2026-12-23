/* 结局：断句、换行、一屏放下的版式。纯函数，不依赖微信。
   输赢和哪一版只认服务器给的 version，这里只排版，不判断。 */
const { petOf } = require('../../core/pet.js');

const OPEN = '「“『（', CLOSE = '」”』）', STOP = '。！？!?…';
const NOHEAD = '，。、；：！？）」』》】”’…—·,.;:!?)%', NOTAIL = '（「『《【“‘(';
const MAX_LINES = 4, MAX_CHARS = 96;   // 原型 echo.js epilogue：最后一屏最多四句、九十六个字
const MIN_FS = 15, TAKE_H = 44, DIE = 40;
const PAIRED = '，。、；：！？「」『』《》（）【】';
/* 字距照网页：星尘 .01em，另外三套 .02em。末世、城市比星尘多断一行就是差在这里 */
const GAP = { stardust: 0.01, paper: 0.02, survival: 0.02, cyber: 0.02 };
const HUD = 97;   // 顶栏第二行（罗盘、站数、背包）在胶囊下面占的高

const chars = (t) => Array.from(String(t == null ? '' : t));
const wide = (c) => c.charCodeAt(0) > 0x2e7f || '“”‘’…—·'.indexOf(c) >= 0;
/* 字宽往宽里估：真机字体不同，宁可早换行，不许多出一行 */
const cell = (c, fs) => (wide(c) ? 1 : c === ' ' ? 0.32 : /[MWmw@%&]/.test(c) ? 0.96 : /[A-Z0-9]/.test(c) ? 0.72 : 0.62) * fs;
const measure = (t, fs) => chars(t).reduce((s, c) => s + cell(c, fs), 0);

const fillPet = (text, petName, pet) => String(text == null ? '' : text).split('{pet}').join(petName || petOf(pet).name);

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

/* 纸本的字体把挨着的两个标点挤紧（「：「」「。」」），量字和摆字用同一条 */
const paired = (a, b) => !!a && !!b && PAIRED.indexOf(a) >= 0 && PAIRED.indexOf(b) >= 0;

/* 换行照网页的 text-wrap: balance：先看最少要几行，再把版心收到刚好还是这么多行，每行就差不多长。
   标点不在行首，单词不拆。o = { ls: 字距（几个字宽）, die: 末尾跟着的骰子要多宽, squeeze: 挨着的两个标点挤掉多少 } */
function wrap(text, fs, width, o) {
  const cs = chars(String(text).trim()), n = cs.length, ls = ((o && o.ls) || 0) * fs, die = (o && o.die) || 0, sq = ((o && o.squeeze) || 0) * fs;
  if (!n) return [];
  const word = (i) => i > 0 && i < n && /[\w'’-]/.test(cs[i]) && /[\w'’-]/.test(cs[i - 1]);
  const open = (i) => i === n || (i > 0 && NOHEAD.indexOf(cs[i]) < 0 && NOTAIL.indexOf(cs[i - 1]) < 0 && cs[i] !== ' ' && !word(i));
  const w = cs.map((c, i) => cell(c, fs) + ls - (sq && paired(cs[i - 1], c) ? sq : 0));
  /* 按这个宽度一行行装满；die 单独掉到下一行也算一行 */
  const fill = (max, shy) => {
    const rows = [];
    let from = 0, at = 0, sum = 0, fit = 0;
    for (let i = 0; i < n; i++) {
      sum += w[i];
      if (sum > max + 0.01 && i > from) {
        let cut = at > from ? at : i;
        if (shy && cut - 2 > from && !/[，。；：！？、]/.test(cs[cut - 1]) && /[，。；：！？、]/.test(cs[cut - 2]) && open(cut - 1) && fit > max - 1) cut--;
        rows.push([from, cut]); from = cut; at = cut; sum = 0;
        for (let k = cut; k <= i; k++) sum += w[k];
      }
      if (open(i + 1)) { at = i + 1; fit = sum; }
    }
    rows.push([from, n]);
    return { rows, alone: die > 0 && fit + die > max + 0.01 };
  };
  const size = (f) => f.rows.length + (f.alone ? 1 : 0), full = fill(width), want = size(full);
  let lo = 0, hi = width;
  while (hi - lo > 0.5) { const m = (lo + hi) / 2; if (m > die && size(fill(m)) <= want) hi = m; else lo = m; }
  let best = fill(hi);
  /* 一行刚好写满、最后一个字前面就是标点：在标点后面断也不多出一行，就在那里断（网页也是这样） */
  const calm = fill(hi, true);
  if (size(calm) <= want && !(calm.alone && !best.alone)) best = calm;
  /* 只剩骰子自己掉下去：带上最后几个字，不让它孤零零一行 */
  if (best.alone) { const r = best.rows[best.rows.length - 1]; let k = r[1] - 2; while (k > r[0] && !open(k)) k--; if (k > r[0]) best = { rows: best.rows.slice(0, -1).concat([[r[0], k], [k, n]]) }; }
  return best.rows.map((r) => cs.slice(r[0], r[1]).join('').trim()).filter(Boolean);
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
  return { text, show: rows.join('\n'), fs, lh, h: Math.max(TAKE_H, rows.length * lh + 8) };
}

/* 某一档松紧下，几句话各占多高。k = 1 就是网页的字号和间距；放不下再往 0 收：先收间距，再收字号 */
function stack(a, k, d, o) {
  const gapK = k > 0.5 ? (k - 0.5) * 1.1 + 0.45 : 0.15 + k * 0.6, fsK = k > 0.7 ? 1 : k / 0.7;
  const lost = o.version === 'regret', long = a.join('').length > 60, half = (v) => Math.round(v * 2) / 2;
  const fs = half(MIN_FS + ((long ? 18.5 : 21) - MIN_FS) * fsK), z = half(MIN_FS + 1 + ((lost ? (long ? 19 : 21) : long ? 23 : 27) - MIN_FS - 1) * fsK);
  let h = 0;
  const paras = a.map((t, i) => {
    const last = i === a.length - 1, f = last ? z : fs, lh = Math.round(f * (last ? 1.6 : 1.75) * 4) / 4, size = last && o.die ? Math.min(DIE, Math.round(f * 1.9 + 2)) : 0;
    const rows = wrap(t, f, d.inner, { ls: GAP[o.look] || GAP.stardust, die: size ? size + 8 : 0, squeeze: o.look === 'paper' ? 0.55 : 0 });
    /* 圆满收在中间；遗憾一句比一句离得远 */
    const mt = i === 0 ? 0 : Math.round(gapK * ((lost ? i * 30 : 34) + (last ? (lost ? 40 : 52) : 0)));
    h += mt + rows.length * lh;
    return { text: t, rows, fs: f, lh, mt, die: size, last };
  });
  return { paras, h };
}

/* 最后一屏。就是网页滑到底的那一屏；网页第一句会淡在顶栏底下，这里整屏往下让到顶栏下面，几样东西之间的距离不变。
   放不下先收间距和字号（不小于 15），再把最前面的句子留给故事流；不截断，不滚动 */
function last(o) {
  const d = dims(o), look = GAP[o.look] ? o.look : 'stardust', version = o.version, die = version ? o.die : null, by = d.H / 844;
  const take = takeRow(o.take, d.inner), head = [], low = d.bottom + Math.max(16, Math.round(d.H * 0.055)), top = d.top + HUD;
  const room = d.H - top - 24 - take.h - low;
  let a = [];
  (o.lines || []).forEach((p) => String(p).split('\n').forEach((t) => { a = a.concat(split(t)); }));
  while (a.length > 1 && (a.length > MAX_LINES || a.join('').length > MAX_CHARS)) head.push(a.shift());
  /* 留几句给故事流，和主题无关：故事页那边算的时候不知道主题，两边要对得上，所以四套都放得下才算放得下 */
  const fits = () => Object.keys(GAP).every((k) => stack(a, 0, d, { version, die, look: k }).h <= room);
  while (a.length && !fits()) {
    if (a.length > 1) head.push(a.shift());
    else { const q = halve(a[0]); if (!q[0] || !q[1]) break; head.push(q[0]); a = [q[1]]; }
  }
  let s = { paras: [], h: 0 };
  for (let k = 20; k >= 0 && a.length; k--) { s = stack(a, k / 20, d, { version, die, look }); if (s.h <= room) break; }
  const at = 269 * by - (s.h + (version === 'regret' ? 0 : 34)) / 2, y = Math.round(Math.max(top, at)), want = 584.75 * by + y - at - take.h / 2;
  const takeTop = Math.round(Math.min(d.H - low - take.h, Math.max(want, y + s.h + 24)));
  return { paras: s.paras, h: s.h, room, y, takeTop, take, head, side: d.side, W: d.W, H: d.H, ls: GAP[look], top };
}

/* 第一屏那句话能占多大 */
function soloBox(o) {
  const d = dims(o), top = d.top + 12;
  return { width: Math.round(d.inner * 0.958), height: Math.min(330, Math.round((d.H - top - d.bottom) * 0.6)), max: 50, min: 24, least: MIN_FS, room: d.H - top - d.bottom - 40, W: d.W, H: d.H, top, bottom: d.bottom };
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
const keyOf = (m) => (m ? JSON.stringify([m.said && m.said.text, m.said && m.said.dwell, m.version, m.lines, m.die, m.take]) : '');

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

module.exports = { MIN_FS, TAKE_H, HUD, MAX_LINES, MAX_CHARS, measure, paired, fillPet, split, wrap, last, soloBox, normalize, keyOf, fromRun };
