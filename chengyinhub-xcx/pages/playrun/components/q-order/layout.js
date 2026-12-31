// 排版和四种材料的脾气。纯函数，量字宽的 measure(font, text) 由外面给。数值照搬原型 kinds/order/kind.js。
const KAI = 'Palatino,"Times New Roman",CyMaShan,"STKaiti","KaiTi",serif';
// 弹簧（跟手的脾气）、横向传开的快慢、多久才算看清、缝开多大、工具最快走多快、大字的字体
const MAT = {
  paper: { k: 420, c: 40, rot: 0.00075, lat: 0.0035, jit: 0.3, set: 2.3, wait: 1.35, gap: 7, vmax: 620, mr: 10, tx: 12, wt: 400, face: KAI },
  survival: { k: 520, c: 46, rot: 0, lat: 0, jit: 0, set: 0, wait: 0.3, gap: 5, vmax: 900, mr: 10, tx: 12, wt: 400, face: KAI },
  cyber: { k: 760, c: 53, rot: 0.0002, lat: 0.0004, jit: 0.05, set: 0.75, wait: 0.55, gap: 3, vmax: 1100, mr: 18, tx: 18, wt: 200, face: '"PingFang SC","Noto Sans SC",sans-serif' },
  stardust: { k: 380, c: 38, rot: 0.0003, lat: 0.0022, jit: 0.28, set: 2.1, wait: 1.3, gap: 6, vmax: 640, mr: 15, tx: 18, wt: 900, face: '"Songti SC","STSong","Noto Serif SC",serif' },
};
const D = 2; // 一条的贴图是两倍
const LX = 16; // 左右各空多少
const P = 10; // 每条贴图四周多留的
const FR = 26; // 大字左边多显多少
const HEAD = 38; // 工具比最上面一条高出来的
const ROW = [0, 0, 128, 112, 92, 84, 76];
const BARE = 72; // 没有大词：右边不留栏，工具和痕迹只剩这么宽，叠在字的右头
const SMALL = 0.6; // 没有大词时工具缩到几成，正好待在 HEAD 里，不压第一条的字
const EDGE = 6; // 缝全开以后，最下面一条离屏幕底至少留多少
const THIN = 3; // 小屏上一道缝至少开这么大，看得出裂了
const TALL = { paper: 64, survival: 63, cyber: 52, stardust: 66 }; // 工具接触的那条线往上有多高

// 折行：数字、英文不拆开，标点不落在行首，开引号不留在行尾
function wrap(width, t, w) {
  const tk = t.match(/[A-Za-z0-9.:,'’\-+–]+|\s+|[\s\S]/g) || [];
  const L = [];
  let l = '';
  tk.forEach((one) => {
    let k = one;
    if (!l && /^\s+$/.test(k)) return;
    // 一长串英文自己就比一行宽，只好拆
    while (width(k) > w && k.length > 1) {
      let n = k.length;
      while (n > 1 && width(l + k.slice(0, n)) > w) n -= 1;
      L.push(l + k.slice(0, n));
      l = '';
      k = k.slice(n);
    }
    if (l && width(l + k) > w && !/^[，。、；：！？”’）》」』…—,.!?)|｜]/.test(k)) {
      const m = l.match(/[“‘（《「『(]$/);
      if (m) {
        l = l.slice(0, -1);
        k = m[0] + k;
      }
      L.push(l.replace(/\s+$/, ''));
      l = /^\s+$/.test(k) ? '' : k;
    } else l += k;
  });
  if (l) L.push(l);
  return L;
}

// 最后一行只剩一个字：从上一行让一个字（英文数字是一整串）下来
const real = (l) => Array.from(l.replace(/[\s，。、；：！？”’）》」』“‘（《「『…—,.!?)|｜]/g, '')).length;
function tail(L) {
  const n = L.length;
  if (n < 2 || real(L[n - 1]) > 1) return L;
  const tk = L[n - 2].match(/[A-Za-z0-9.:,'’\-+–]+|\s+|[\s\S]/g) || [];
  let k = tk.length - 1;
  while (k > 0 && (/^[，。、；：！？”’）》」』…—,.!?)|｜\s]/.test(tk[k]) || /[“‘（《「『(]$/.test(tk[k - 1]))) k -= 1;
  if (k < 1 || real(tk.slice(0, k).join('')) < 2) return L;
  return L.slice(0, n - 2).concat(tk.slice(0, k).join('').replace(/\s+$/, ''), tk.slice(k).join('') + L[n - 1]);
}

/**
 * 先排文字，剩下的地方全给大字。area 见 API.md。
 * 大字几个字也算答案的一部分，答对以前不知道，一律按三个字留宽。bare：这道题没有大词，整条都给字。
 * dice：开了掷骰的，字从 26 往下找一行放得下的（最小 18），离纸边 28，整块占空当的七八成、中心在屏高 55%。放不下先收条高，再照原来那套缩字。
 */
function layout(labels, area, mat, face, measure, bare, dice, modern) {
  const M = MAT[mat];
  const n = labels.length;
  const W = area.w - LX * 2;
  // 确认键上方外壳已留 14px，补到网页的 20px（844 高时下沿 728）。
  const head = modern && area.h <= 660 ? 8 : HEAD;
  const room = area.bottom - area.top - head - (modern ? 6 : 0);
  const bigDice = dice && !modern;
  // 缝裂开要占的地方：底边到屏幕底那一截先用，不够才从条高里匀，每道缝留够 THIN
  const under = Math.max(0, area.h - area.bottom - EDGE) || 0;
  const keep = Math.max(0, THIN * (n - 1) - under);
  const full = Math.floor(((room - keep) / n) * D) / D;
  let h = Math.min(Math.floor((ROW[n] || 72) * D) / D, full);
  if (modern && h < 54) h = Math.floor(((room - keep - 8) / n) * D) / D;
  const edge = Math.round(28 * Math.min(1, area.w / 390));
  let pick = null;
  const attempt = (fs, cw, lh, pad, mr = M.mr, tx = M.tx, gap = 14) => {
    const font = `400 ${fs}px ${face}`;
    const tw = bare ? W - tx - (modern ? 44 : tx) : W - cw - mr - tx - gap;
    let L = labels.map((t) => wrap((s) => measure(font, s), t, tw));
    if (fs <= 14.6) L = L.map((l) => tail(l)).map((l, i) => (measure(font, l[l.length - 1]) <= tw + fs ? l : L[i]));
    // 行尾的标点可以探出去一点，探到条的外面就不行：换小一号
    if (bare && L.some((l) => l.some((t) => measure(font, t) > W - tx - (modern ? 38 : 4)))) return null;
    const rows = Math.max(...L.map((l) => l.length));
    if (rows * lh + pad > h) return null;
    return { fs, cw, L, lh, font, rows, mr, tx, tw };
  };
  if (bigDice) {
    const old = h;
    const big = (v, most) => {
      if (!pick) h = Math.min(v, full);
      for (let fs = 26; fs >= 18; fs -= 0.5) for (let cw = Math.min(150, Math.round(h * n * 0.373)); cw >= 88 && !pick; cw -= 6) { const a = attempt(fs, cw, fs * 1.36, 14, M.mr, edge); if (a && a.rows <= most && a.L.every((l) => l.length < 2 || real(l[l.length - 1]) > 1)) pick = a; }
    };
    [Math.floor(Math.min(250, (room * 0.8) / n) * D) / D, full].forEach((v) => { big(v, 1); big(v, 2); });
    if (!pick) h = Math.max(old, Math.min(full, 90));
  }
  // 无大字栏的票不按栏宽选字号。短票宽度算到 88 以下会跳过正常字号。
  const wide = modern && bare && area.h <= 660 ? 88 : Math.min(150, Math.round(((h * n) / 3) * 1.12));
  for (let fs = 21; fs >= 12.5 && !pick; fs -= 0.5) {
    for (let cw = wide; cw >= 88 && !pick; cw -= 6) {
      const a = attempt(fs, cw, fs * 1.42, 18);
      if (!a) continue;
      if (fs > 16.5 && a.rows > 1) continue;
      if (fs > 14.6 && (a.rows > 3 || a.L.some((l) => l.length > 1 && real(l[l.length - 1]) < 2))) continue;
      pick = a;
    }
  }
  // 原型最多 6 条、每条二十来字；这里要放得下 8 条、每条 40 字，再挤一挤
  // 收边距、收行距、大字让窄一点，先保住字不小于 11 px；实在放不下（屏又小、题面又长）才再小
  for (let fs = 12.5; fs >= 9 && !pick; fs -= 0.5) for (let cw = 88; cw >= 38 && !pick; cw -= 2) pick = attempt(fs, cw, fs * 1.22, 4, 8, 10, 12);
  if (!pick) {
    const fs = 9;
    const font = `400 ${fs}px ${face}`;
    pick = { fs, cw: 38, lh: 11, font, mr: 8, tx: 10, tw: W - 68, L: labels.map((t) => tail(wrap((s) => measure(font, s), t, W - 68))) };
  }
  pick.rows = Math.max(...pick.L.map((l) => l.length));
  if (bare) pick.cw = BARE;
  const H = h * n;
  const spare = Math.max(0, room - keep - H);
  const top = Math.round(area.top + head + (bigDice ? Math.max(0, Math.min(spare, area.h * 0.55 - H / 2 - area.top - head)) : spare * 0.3));
  const { cw, mr } = pick;
  const rx = Math.round(W - mr - cw - FR);
  return Object.assign(pick, { mat, n, W, h, H, top, cx: W - mr - cw / 2, rx, rw: W - rx, bottom: area.bottom, foot: (area.h || area.bottom + 2) + 22,
    bare: !!bare, ts: bare ? SMALL : 1, tall: TALL[mat] * (bare ? SMALL : 1), slack: Math.max(0, area.bottom - top - H) + under });
}

// 合成一张以后四周有一圈边（相纸的白边、灯箱的灯管），条挤的时候首尾两行会碰上：往中间收，越靠中间动得越少
const FRAME = { cyber: 7, stardust: 7 };
function inset(G, n) {
  const free = (G.h - G.rows * G.lh + G.lh - G.fs) / 2;
  return G.n > 1 ? Math.max(0, (FRAME[G.mat] || 0) - free) * (1 - (2 * n) / (G.n - 1)) : 0;
}

module.exports = { MAT, D, LX, P, FR, wrap, tail, inset, layout };
