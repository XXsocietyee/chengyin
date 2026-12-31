'use strict';
// 外壳的尺寸。原型按 390×844 定的数，换到别的屏幕按这里算。全部 px，纯函数。
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const len = (s) => Array.from(String(s || '')).length;

const ROW = 4;   // 开着掷骰的，返回和提示那一行比胶囊的中线低这么多（网页 .tophd 的中线 74，画的胶囊 70）；和故事页的 dice.row 是同一个数
/** win {w,h,dpr,safe} chrome {contentTop,actionTop,actionRight}（utils/nav-safe-area.js），mid 是胶囊的中线：返回按钮和故事页那颗（cy-back.wxss .cyb--at）落在同一处，进题、回故事时不跳 */
function frame(win, chrome) {
  const w = win.w, h = win.h, safe = win.safe || 0, roomy = clamp((h - 568) / 276, 0, 1);
  // 网页按 390×844 的 iPhone 画：题面离顶 122、整屏的题 112，「继续」离底 44、东西的下沿离底 38（连线 32）。
  // 安卓状态栏矮、底下没有安全区，照胶囊和安全区算会整个往上、往下跑：和网页一样高的屏（800 起，844 到位）按网页的比例补回来，只多让、不少让。矮的屏一寸都不能浪费，照旧
  const tall = clamp((h - 800) / 44, 0, 1), far = (now, web) => Math.round(now + Math.max(0, web * h / 844 - now) * tall), up = (now, web) => Math.round(now + Math.max(0, web - now) * tall);
  const side = w < 350 ? 20 : 28, goBottom = up(Math.max(safe + 10, 20), 44), goH = 52, qTop = far(chrome.contentTop + 2 + roomy * 17, 122);
  return { w, h, dpr: Math.min(win.dpr || 1, 3), safe, side, qTop, qMax: Math.round(h * 0.3), wholeTop: far(chrome.actionTop + 44 + roomy * 13, 112), matchFoot: up(Math.max(safe - 2, 16), 32),
    headTop: chrome.actionTop, rowTop: chrome.mid ? Math.round(chrome.mid) - 19 : chrome.actionTop, tipTop: Math.min(chrome.actionTop + 20, qTop - 38), headRight: chrome.actionRight, goBottom, goH, goTop: h - goBottom - goH, bottom: h - up(Math.max(safe + 4, 16), 38), readTop: far(chrome.contentTop + 6 + roomy * 3, 112) };
}
/** 题面字号：短的照原型 20，越长越小，再长就在自己那一块里滚 */
function stem(q, body, f) {
  const n = len(q) + len(body), fs = n <= 40 ? 20 : n <= 70 ? 18 : n <= 110 ? 16.5 : 15;
  return { fs, lh: Math.round(fs * (n <= 40 ? 1.62 : 1.5) * 10) / 10, max: f.qMax };
}
const NOH = '，。、；：？！）」』》”’…—,.;:?!)';
/** 最后一行别只剩一个字：从上一行让一个字下来（网页是 text-wrap: pretty，小程序没有）。字母数字按 0.56 个字宽估；一串字母数字不从中间拆 */
function tail(text, w, fs) {
  const c = Array.from(String(text || '')), wide = (x) => (x < '\u2000' ? 0.56 : 1), latin = (x) => x != null && /[A-Za-z0-9]/.test(x), room = w / fs + 0.01;
  if (room < 4 || c.includes('\n')) return c.join('');
  let at = 0, use = 0;
  for (let i = 0; i < c.length; i += 1) {
    use += wide(c[i]);
    if (use > room) { let n = i; while (n > at + 1 && (NOH.includes(c[n]) || (latin(c[n]) && latin(c[n - 1])))) n -= 1; at = n; use = c.slice(n, i + 1).reduce((s, x) => s + wide(x), 0); }
  }
  const real = c.slice(at).filter((x) => !NOH.includes(x));
  if (!at || real.length > 1 || at < 2 || latin(real[0])) return c.join('');
  let cut = at - 1; while (cut > 1 && (NOH.includes(c[cut]) || (latin(c[cut]) && latin(c[cut - 1])))) cut -= 1;
  return `${c.slice(0, cut).join('')}\n${c.slice(cut).join('')}`;
}
const MSG = 44;
// 题面底边往下多少才是题组件的 top。原型各题自己定的，组件里又各自加了一段，这里减掉，画出来才和原型同高：
// 竹简 y0+47；排序的工具要让开两行话，是 y0+62（组件自己加 38）；选字、连线 y0+46；分类 y0+61（组件加 10）；选图 y0+58（组件加 8）
const BELOW = { choice: 47, order: 24, spell: 46, match: 46, image: 50, sorting: 51 };
// 比 390 窄的屏，一句话常常要占两行：下面那块多让一点，两行正好放得下，不贴着题。390 起照原型
const SLIM = { choice: 60, spell: 56, match: 56, sorting: 60 };
const OWN = { order: 38, image: 8, sorting: 10 };        // 组件自己又往下加的那一段
const below = (f, kind) => (f.w < 390 && SLIM[kind]) || BELOW[kind] || 8 + MSG;
const TRAY = 34;   // 开了掷骰的选字：字块最后一排离底边（安全区以上）至少这么多。组件自己又往上收 2
/** 给题组件的那块地方。qh = 题面真正占的高 */
function area(f, qh, kind, dice) {
  // peak：选图答对后推近的那张最高到哪，和回复里的成品图同高，收场不再动一下。连线的底边照原型，离屏底 32
  return { w: f.w, h: f.h, top: Math.ceil(f.qTop + Math.min(qh, f.qMax) + below(f, kind)), bottom: kind === 'match' ? f.h - f.matchFoot : kind === 'spell' && dice ? Math.min(f.bottom, f.h - f.safe - TRAY + 2) : f.bottom, peak: f.readTop, dpr: f.dpr };
}
/** 整块都归题组件，只让开返回和提示那一行；高的屏再空一点，标题和原型同高（112） */
const whole = (f) => ({ w: f.w, h: f.h, top: f.wholeTop, bottom: f.bottom, dpr: f.dpr });
const dense = q => q && q.kind === 'match' && Math.max(q.left?.length || 0, q.right?.length || 0) >= 4;
// 正误气泡和确认键共用题面下沿。拼字盘在自己的布局里预留气泡。
function under(a, f, q) {
  if (!q || !(q.multi || q.kind === 'table' || q.modern && q.kind !== 'story')) return a;
  // 新题型把正误气泡排在底部，矮屏不再在题干下重复预留两行。
  if (q.modern && f.h <= 660 && OWN[q.kind]) {
    a.top += 4 - below(f, q.kind);
    a.compact = true;
  }
  const gap = q.modern && dense(q) ? 42 : q.modern && q.kind !== 'spell' && q.kind !== 'table' ? require('../q-spell/model.js').clearance(f.h) : 14;
  return Object.assign(a, { bottom: Math.min(a.bottom, f.goTop - gap) });
}
const base = (f, qh) => Math.ceil(f.qTop + Math.min(qh, f.qMax) - 0.01);        // 题面底边，网页是往上取整的
const msgTop = (f, qh) => base(f, qh) + 10;
const LINE = 21.75;
/** 占几行：汉字和全角标点算一个字宽，英文数字算 0.56 */
const rowsOf = (text, w, fs) => String(text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(Array.from(l).reduce((s, x) => s + (x < '\u2000' ? 0.56 : 1), 0) * fs / w - 0.01)), 0);
/** 反馈和提示那几行。两行起铺一层底。三行起题往下让 push 这么多（手一碰就收起、题回原位），不许横着切掉半行；
 * 分类的箱名在最上面一条，底板改成往上盖题面。rows 量过就用量的 */
function note(text, f, qh, kind, real, n, box, board) {
  if (kind === 'choice-dot' || kind === 'story') return {};   // 这两种自己写那句话、自己让位，外壳一动就让了两遍
  const rows = real || rowsOf(text, f.w - f.side * 2, 14.5), y0 = base(f, qh), see = f.qTop + Math.min(qh, f.qMax) + below(f, kind) + (OWN[kind] || 0);
  if (board?.compact) {
    const long = rows > 2, pad = long ? 10 : 2, h = Math.min(rows, 2) * LINE + pad * 2;
    return { rows, plate: rows > 1, long, top: Math.floor((board.bottom + f.goTop - h) / 2), pad, h, push: 0 };
  }
  // 连线：话的下沿再空 20，原型就是这样把整张往下让的；n 是右边几条
  // 网页的连线不铺底：几行就让几行，让完底下不够再把整张缩一点，最小 0.7（kinds/match/kind.js place）
  let gap = 0; if (kind === 'match' && n && f.w >= 390 && rows < 7) {
    const all = area(f, qh, kind).bottom - see, one = box ? box.one : Math.floor(Math.min(126, all / n)), y = box ? box.y : see + Math.max(0, (all - n * one) * 0.36); gap = Math.max(0, Math.round(y0 + 30 + rows * LINE - y));
    const room = f.h - 18 - y - gap; if (rows > 2) return { rows, plate: false, long: false, top: Math.round(y0 + 10), pad: 0, h: rows * LINE, push: gap, zoom: n * one > room ? Math.round(Math.max(0.7, room / (n * one)) * 1000) / 1000 : 1, from: Math.round(y) };
  }
  // 选字：匾真正的上下沿 box 由题组件量好给来。话压不到匾就什么都不动；压到了把匾往下缩（最小 0.7），字块一个都不挪
  if (kind === 'spell' && box && box.tray) {
    // 新版上方是字盘，答错和提示都用原来的滚动区域，最多露两行。
    const pad = rows < 2 ? 0 : 2;
    return { rows, plate: rows > 1, long: rows > 2, top: y0 + 4, pad, h: Math.min(2, rows) * LINE + pad * 2, push: 0 };
  }
  if (kind === 'spell' && box) {
    const long = rows > 2, pad = rows < 2 ? 0 : long ? 10 : 2, h = Math.min(rows, Math.floor((f.h * 0.4 - pad * 2) / LINE)) * LINE + pad * 2, top = Math.round(y0 + (rows < 2 ? 10 : long ? 4 : 8));
    const over = Math.max(0, top + h + 6 - box.top), tall = box.foot - box.top, k = Math.max(0.7, 1 - over / tall);
    return { rows, plate: rows > 1, long, top, pad, h, push: Math.max(0, Math.ceil(over - tall * (1 - k) - 0.01)), fit: { k: Math.round(k * 1000) / 1000, y: Math.round(box.foot) } };
  }
  if (rows < 2) return { rows, plate: false, long: false, top: Math.round(y0 + 10), pad: 0, h: LINE, push: gap };
  const long = rows > 2, pad = long ? 10 : 2; let h = Math.min(rows, Math.floor((f.h * 0.4 - pad * 2) / LINE)) * LINE + pad * 2;
  // 窄屏的连线、排序：题往下让，底下不够就整张缩一点，每条缩完手指还有 44 高；还不够，话少露几行、在自己那块里滚。最下面那条不许出屏
  if (long && f.w < 390 && (kind === 'match' || kind === 'order')) {
    const room = area(f, qh, kind).bottom - see, spare = f.h - 8 - see - room, one = kind === 'match' && n ? Math.min(126, room / n) : room / 8, k = Math.min(1, Math.max(0.7, 44 / one)), most = Math.floor(spare + room * (1 - k)), y = y0 + 4;
    while (y + h + 6 - see > most && h > LINE * 2 + pad * 2) h -= LINE;
    const push = Math.max(0, Math.ceil(y + h + 6 - see));
    return { rows, plate: true, long, top: Math.round(y), pad, h, push, zoom: push > spare ? Math.floor(Math.max(k, 1 - (push - spare) / room) * 1000) / 1000 : 1, from: Math.round(see) };
  }
  let top = y0 + (long ? 4 : 8); if (long && kind === 'sorting') top = Math.min(top, Math.max(f.headTop + 46, see - 6 - h));
  return { rows, plate: true, long, top: Math.round(top), pad, h, push: long ? Math.max(0, Math.ceil(top + h + 6 - see)) : gap };
}
/** 回复比那块地方长：高度收到整行。ps = 每一段 {top, height}，从第一段的顶算起。放得下回 null */
function whole28(ps, max) {
  const last = ps[ps.length - 1]; if (!last || last.top + last.height <= max + 0.5) return null;
  let h = 0; ps.forEach((p) => { const n = Math.max(1, Math.round(p.height / 28)); for (let i = 1; i <= n; i += 1) { const y = p.top + p.height * i / n; if (y <= max) h = Math.max(h, y); } });
  return h || max;
}

// 答题宠物的脚和气泡都在按钮上方，留出跳起、转身和两行话的位置。
function buddy(f, q) {
  // 四行以上的配对优先留足行高，气泡在按钮上方单行翻页。
  if (dense(q)) return { by: .4, right: 22, bottom: f.h - f.goTop + 3,
    bub: { high: 30, right: 150, bottom: 16, size: 34, max: (f.w - 110) / .4, pad: [9, 20] } };
  const small = f.h < 620, by = small ? 0.58 : 0.72;
  return { by, right: 22, bottom: f.h - f.goTop + 12,
    bub: { high: small ? 50 : 60, right: 150, bottom: small ? 24 : 38, size: small ? 23 : 19, max: (f.w - 158) / by, pad: [9, 16] } };
}

function clearSheet(sheet, f, note) {
  const bottom = f.goTop - require('../q-spell/model.js').clearance(f.h) - (note.push || 0);
  if (!sheet || sheet.foot <= bottom || sheet.foot <= sheet.top) return null;
  const h = sheet.foot - sheet.top, top = sheet.top + (note.fit ? (1 - note.fit.k) * h : 0);
  // 先用匾上方的留白，最远移到字盘下方；仍然不够再缩。
  const limit = sheet.tray == null ? top : sheet.tray + 14;
  const k = Math.min(Math.max(.5, (bottom - top) / h), (bottom - limit) / h);
  if (k <= 0) return null;
  return { y: (bottom - k * sheet.foot) / (1 - k), k };
}

/** 读回复：成品图移到上面缩好，字接在下面。th = 回复那几段的真实高。board：收场时题板还留着，字最低到它上面，长了在里面滚 */
function read(f, at, th, board) {
  const top = f.readTop, floor = board ? clamp(board - 4, top + 56, f.goTop - 20) : f.goTop - 20;
  if (!at || !(at.w > 0) || !(at.h > 0)) return { img: null, textTop: top, textMax: floor - top, textBottom: Math.min(floor, top + th) };
  const need = th ? Math.min(th, (floor - top) * 0.5) + 24 : 0, k = clamp(Math.min((floor - top - need) / at.h, (f.w - 24) / at.w), 0.3, 1);
  const x = (f.w - at.w * k) / 2, y = th ? top : Math.max(top, (floor - at.h * k) / 2), textTop = Math.round(y + at.h * k + 24);
  return { img: { x: x - at.x, y: y - at.y, k }, textTop, textMax: Math.max(0, floor - textTop), textBottom: Math.min(floor, textTop + th) };
}
/** 飞回故事：to 是行首那颗小记号量出来的位置 {x,y,w,h?}。h 给了就对准它的正中，长宽比不同也不偏 */
function home(at, to) {
  const k = to.w / at.w; return { x: to.x - at.x, y: to.y + (to.h ? (to.h - at.h * k) / 2 : 0) - at.y, k };
}
/** 答对时宠物站哪：回复下面有地方就站在「继续」上面；没地方就站到它右边，按钮让开（buddy.js good）。mute：那时话在它头顶、回复和按钮之间，要 45 高，没有就不说；most：放得下几个字，两行要 66 高 */
/** 回复每一行占到哪：[左, 右, 上, 下]。ps = 各段量出来的 {top, height}（从第一段顶算起），折行照字宽估（同 rowsOf） */
function inkOf(f, texts, ps, top, max, fs, lh) {
  const w = f.w - f.side * 2, out = [];
  texts.forEach((t, i) => {
    let y = top + (ps[i] ? ps[i].top : 0);
    String(t || '').split('\n').forEach((l) => {
      const all = Array.from(l).reduce((s, x) => s + (x < '\u2000' ? 0.56 : 1), 0) * fs, n = Math.max(1, Math.ceil(all / w - 0.01));
      for (let k = 0; k < n; k += 1, y += lh) if (y < top + max - 1) out.push([f.side, f.side + (k < n - 1 ? w : Math.min(w, all - w * (n - 1))), y, y + lh]);
    });
  });
  return out;
}
/** 剧情选择里宠物蹲哪（原型 kinds/story/pet.js floor）：「继续」上沿和右边每一行的上沿都能当地面，挑头顶最空、放得最大的一处；左边的短行不挡。没有就是 null */
function perch(f, ink) {
  let best = null;
  [f.goTop, ...ink.filter((l) => l[1] > f.w - 90).map((l) => l[2] + 3)].forEach((y) => {
    for (let by = 0.86; by >= 0.5 - 1e-6; by -= 0.04) {
      if (y - 112 * by > 100 && !ink.some((l) => l[1] > f.w - 22 - 114 * by && l[3] > y - 112 * by && l[2] < y - 4)) { if (!best || by > best.by + 0.01) best = { y, by }; break; }
    }
  });
  return best;
}
function stand(f, textBottom, story, ink) {
  // 剧情选择：脚正好踩在「继续」上沿，最大 .86，挡着字就小一点，小到 .5 还放不下就不来（原型 kinds/story/pet.js floor）
  if (story && ink) { const p = perch(f, ink); return { low: !p, mute: true, by: p ? Math.round(p.by * 100) / 100 : 0.5, right: 4, bottom: Math.round(f.h - (p ? p.y : f.goTop)), goRight: f.side }; }
  if (story) { const k = Math.min(0.86, (f.goTop - textBottom) / 112); return { low: k < 0.5, mute: true, by: Math.round(Math.max(0.5, k) * 100) / 100, right: 4, bottom: Math.round(f.h - f.goTop), goRight: f.side }; }
  const by0 = clamp((f.goTop - 8 - textBottom) / 150, 0.5, 0.92), low = by0 <= 0.7, by = low ? 0.5 : by0;
  return { low, mute: low && f.goTop - textBottom < 45, most: low ? Math.floor((Math.min(327, f.w - 63) - 26) / 15) * (f.goTop - textBottom < 66 ? 1 : 2) : 99, by: Math.round(by * 100) / 100, right: 4, bottom: low ? f.goBottom - 4 : Math.round(f.h - f.goTop - by * 9), goRight: low ? 98 : f.side,
    ...(low ? { bub: { right: 35, max: Math.min(327, f.w - 63), bottom: f.h - f.goTop + 24, least: f.h - f.goTop + 8, roof: Math.floor(f.h - textBottom) - 4 } } : {}) };   // 三边同一份数：390×844 上右边离 35、最宽 327、离底 120，最低 104，左边至少留 28，离回复 4，字 15 不缩
}
const move = (m) => 'translate(' + m.x.toFixed(1) + 'px,' + m.y.toFixed(1) + 'px) scale(' + m.k.toFixed(4) + ')';

/** 题的画布照成品图那样挪：整块按图的左上角缩 */
const tow = (at, m, lag) => `;--qs-ox:${at.x}px;--qs-oy:${at.y}px;--qs-tx:${m.x.toFixed(1)}px;--qs-ty:${m.y.toFixed(1)}px;--qs-tk:${m.k.toFixed(4)};--qs-tl:${lag}ms`;

module.exports = { buddy, clearSheet, ROW, tow, frame, stem, tail, note, rowsOf, whole28, area, whole, under, msgTop, read, home, stand, inkOf, perch, move, clamp, MSG };
