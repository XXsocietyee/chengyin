'use strict';
// 排字：先找能放下的最大字号，长句按标点断行。算法照搬原型 kinds/choice/kind.js 的 wrap / bal / split / layout。
// measure(text, size, big) → 宽度
const NO_HEAD = /[，。？！、：；」』》）”’…→%]/;
const NO_TAIL = /[「『《（“‘]$/;
// [字号, 用大字, 收紧]
const SIZES = [[50, 1], [46, 1], [42, 1], [38, 1], [34, 1], [31, 1], [28, 1], [25, 1], [20, 0], [18.5, 0], [17, 0], [16, 0], [15, 0], [14, 0], [14, 0, 1], [13, 0, 1]];
const { SMALL } = require('../../q-kit/break.js');
// 小屏上补充那一行不许小于 13，字缩不动了再收行间的空
const SLIM = SIZES.concat([[13, 0, 2]]);
const PAD = [40, 16, 8];
const SIDE = 92;          // 左右一共留多少
const REPLY = [65, 46, 46];   // 错了以后要写两行回应，平常 / 收紧时至少留这么高

function wrap(text, width, m) {
  const out = [];
  let s = '';
  (text.match(/[0-9A-Za-z:.-]+|—+|…+|[\s\S]/g) || []).forEach((q) => {
    if (!s || m(s + q) <= width || NO_HEAD.test(q[0])) { s += q; return; }
    const tail = s.match(NO_TAIL);
    let head = q;
    if (tail) { s = s.slice(0, -1); head = tail[0] + q; }
    out.push(s);
    s = head.trim() ? head : '';
  });
  if (s) out.push(s);
  return out;
}

// 最后一行只剩一个字：从上一行让一个字（英文数字是一整串）下来，在那里换行。字宽是真量的（网页是 text-wrap: pretty）
const count = (s) => Array.from(s.replace(/[\s，。、；：！？”’）》」』“‘（《「『…—·,.!?)]/g, '')).length;
// 普通文字的标点不能探出行外：标点跟着前一个字一起换行，和 wrap 不同
function fold(text, width, m) {
  const out = [];
  let s = '';
  (text.match(/(?:[「『《（“‘]*(?:[0-9A-Za-z:.-]+|[\s\S]))[，。？！、：；」』》）”’…→%]*/g) || []).forEach((q) => {
    if (s && m((s + q).replace(/\s+$/, '')) > width) { out.push(s); s = q.trim() ? q : ''; } else s += q;
  });
  if (s) out.push(s);
  return out;
}
function tail(text, width, m) {
  const L = text.indexOf('\n') < 0 ? fold(text, width, m) : [];
  const n = L.length;
  if (n < 2 || count(L[n - 1]) > 1) return text;
  const tk = L[n - 2].match(/[0-9A-Za-z:.-]+|—+|…+|[\s\S]/g);
  let k = tk.length - 1;
  while (k > 0 && (!count(tk[k]) || (k > 1 && NO_TAIL.test(tk[k - 1])))) k -= 1;
  if (k < 1 || count(tk.slice(0, k).join('')) < 2) return text;
  const want = Array.from((tk.slice(k).join('') + L[n - 1]).replace(/\s/g, '')).length;
  let at = text.length;
  for (let left = want; left > 0 && at > 0;) { at -= 1; if (/\S/.test(text[at])) left -= 1; }
  return `${text.slice(0, at).replace(/\s+$/, '')}\n${text.slice(at)}`;
}

// 在标点后面断开。不用后行断言，旧 iPhone 不认
const clauses = (text) => text.match(/[^→，；。：]*[→，；。：]|[^→，；。：]+$/g) || [text];

// 行数不变，尽量按标点断、让每行一样长
function balance(text, width, m) {
  let lines = wrap(text, width, m);
  const n = lines.length;
  if (n < 2) return lines;
  const parts = clauses(text);
  if (parts.length > 1) {
    const by = [];
    let s = '';
    parts.forEach((q) => {
      if (s && m(s + q) > width) { by.push(s); s = q; } else s += q;
    });
    by.push(s);
    if (by.length === n && by.every((q) => m(q) <= width + 1)) return by;
  }
  for (let b = width; b > width * 0.4; b -= 6) {
    const next = wrap(text, b, m);
    if (next.length > n) break;
    lines = next;
  }
  return lines;
}

// 「正文（补充）」「正文——补充」：补充用小一号的字
function split(text) {
  const m = text.match(/^(.{1,14}?)((?:（.+）|——.+))$/);
  return m ? [m[1], m[2]] : [text, ''];
}

function fit(label, size, big, pad, width, measure, reply) {
  const [main, extra] = split(label);
  const small = big ? Math.max(15.5, size * 0.54) : Math.max(width < SMALL - SIDE ? 13 : 0, size * 0.88);
  const at = (z, b) => (t) => measure(t, z, b);
  const lines = balance(main, width, at(size, big)).map((t) => ({ t, z: size, big }));
  const n = lines.length;
  let ok = true;
  // 大字断在半句中间不好看：小一档的大字能按标点断，就等那一档
  if (big && size > 25 && lines.some((l, i) => i < n - 1 && !/[，。；：→！？]$/.test(l.t)) && clauses(main).length > 1
    && clauses(main).every((t) => measure(t, 25, 1) <= width)) ok = false;
  if (extra) balance(extra, width, at(small, 0)).forEach((t) => lines.push({ t, z: small, big: 0 }));
  if (big && (n > (size > 30 ? 1 : 2) || lines.length > 3)) ok = false;
  let w = 0;
  let h = 0;
  lines.forEach((l) => {
    l.w = measure(l.t, l.z, l.big);
    l.h = l.z * (l.big ? 1.16 : 1.38);
    w = Math.max(w, l.w);
    h += l.h;
  });
  return { lines, w, h, need: Math.max(h + pad, reply, pad > 20 ? 52 : 40), ok };
}

// 开了掷骰、短选项又少：整卷不到空当一半的，字从 64 往下找，每句撑高到 TALL，整卷占到 FILL 上下。390 起才放，窄屏照旧
const ROOMY = [[64, 1], [56, 1]].concat(SIZES.slice(0, 5));
const FILL = 0.6, TALL = 180;
/** 回 {rows, z, big, sum, grow}；东西不少、或者本来就快六成了，回 null */
function roomy(labels, avail, W, measure, plan, less = 0) {
  if (W < SMALL || Math.min(avail, plan.sum * 1.42) >= avail * 0.58) return null;
  for (let i = 0; i < ROOMY.length; i += 1) {
    const [z, big] = ROOMY[i];
    const rows = labels.map((t) => fit(t, z, big, PAD[0], W - SIDE - less, measure, 0));
    if (!rows.every((q) => q.ok && q.lines.length < 2)) continue;
    const most = Math.min(avail * FILL, TALL * rows.length);
    rows.forEach((q) => { q.need = Math.max(q.need, REPLY[0]); });
    const sum = rows.reduce((s, q) => s + q.need, 0);
    if (sum <= most) return { rows, z, big, sum, tight: false, grow: most - sum };
  }
  return null;
}

/** labels → { rows:[{lines,w,h,need}], z, big, sum, tight }，sum 是最少要多高。less：每行再窄多少 */
function layout(labels, avail, W, measure, judge, less = 0) {
  const list = W < SMALL ? SLIM : SIZES;
  for (let i = 0; i < list.length; i += 1) {
    const [z, big, tight = 0] = list[i];
    const rows = labels.map((t) => fit(t, z, big, PAD[tight], W - SIDE - less, measure, judge ? REPLY[tight] : 0));
    const sum = rows.reduce((s, q) => s + q.need, 0);
    if ((sum <= avail && rows.every((q) => q.ok)) || i === list.length - 1) return { rows, z, big, sum, tight: !!tight };
  }
  return null;
}

module.exports = { wrap, fold, tail, balance, split, layout, roomy };
