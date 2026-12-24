// 句号题的排字，照搬原型 kinds/choice/play/7-dot.js。长度单位都是「宽 390 的一屏」，画的时候再放大到真机。
const { fit: base } = require('../../q-kit/pack.js');
const pen = require('../../q-kit/pen.js');
const { cuts, prices, punct, HEAD } = require('../../q-kit/break.js');

const LX = 24;                       // 版心左边
const LW = 342;                      // 版心宽
const LEFT = '（「『“‘《〈【(';

// 左括号不留在行尾，间隔号不排在行首，最后一行不只剩一个字
function fit(S, t, w, h, a, b) {
  let f0 = '';
  const wid = (s) => pen.width(S.mc, s, f0);
  for (let z = a; ; z -= 1) {
    const f = base(S, t, w, h, z, b);
    let bad = false;
    z = f.z;
    f0 = S.font(z);
    for (let i = 0; i < f.L.length - 1; i += 1) {
      const L = f.L[i];
      const c = L[0].replace(/\s+$/, '').slice(-1);
      if (LEFT.indexOf(c) >= 0 && L[0].trim().length > 1) {
        const k = L[0].lastIndexOf(c);
        const s = L[0].slice(k).trim() + f.L[i + 1][0];
        if (wid(s) > w + z * 0.3) { bad = true; break; }
        f.L[i + 1] = [s, wid(s)];
        f.L[i] = [L[0].slice(0, k), wid(L[0].slice(0, k))];
      }
    }
    for (let i = 1; i < f.L.length; i += 1) {
      if (f.L[i][0][0] === '·' && f.L[i][0].length > 1) {
        const up = `${f.L[i - 1][0]}·`;
        const rest = f.L[i][0].slice(1).trim();
        f.L[i - 1] = [up, wid(up)];
        f.L[i] = [rest, wid(rest)];
      }
    }
    if (f.L.length > 1 && f.L[f.L.length - 1][0].replace(/[\s）」』。，？！]+$/, '').length < 2 && z > a * 0.72) bad = true;
    f.w = Math.max(...f.L.map((l) => l[1]));
    if ((!bad && f.w <= w + z * 0.35) || z <= b) return f;
  }
}

// 开头是「（“ 的，把空着的那半格挂到版心外面
function hang(t) {
  if ('「『（《“‘【'.indexOf(t[0]) < 0) return 0;
  return '“‘'.indexOf(t[0]) < 0 ? 0.5 : 0.1;
}
const off = (f) => (i, l) => -hang(l[0]) * f.z;

// 选项常写成「谁（什么身份）」：括号前先断行，不从名字和身份中间拆开
function opt(S, t, w, h, a, b) {
  const f = fit(S, t, w, h, a, b);
  const i = t.indexOf('（');
  if (i < 1 || t.slice(-1) !== '）' || f.L.length < 2) return f;
  for (let z = f.z; z >= Math.max(b, f.z * 0.8); z -= 1) {
    const p = fit(S, t.slice(0, i), w, 1e4, z, z);
    const q = fit(S, t.slice(i), w, 1e4, z, z);
    const L = p.L.concat(q.L);
    if (L.length * z * 1.26 <= h && L.every((l) => l[1] <= w + z * 0.5) && q.L[q.L.length - 1][0].length > 2) {
      return { L, z, lh: z * 1.26, w: Math.max(p.w, q.w), h: L.length * z * 1.26 };
    }
  }
  return f;
}

// 圆里的选项。先照网页排；网页会把 12:45 从中间切开、最后一行剩一个字、把「最后」拆成两行，碰上这几样才换一种断法
const RUN = /[$¥#]?[A-Za-z0-9À-ɏ]+(?:[’'.%\-:,/&@+]+[A-Za-z0-9À-ɏ]+)*|[\s\S]/gu;   // 连着的英文、数字是一整块
const size = (s) => s.replace(/\s/g, '').length;
// 0 都好 | 1 只是拆了一个词 | 2 切了英文数字、标点在行首、最后一行只剩一个字
function flaw(L, cs) {
  const no = {};
  const { cost } = prices(cs);
  let at = 0;
  cs.forEach((k, i) => {
    if (cost[i] === 3) no[at] = 1;
    for (let j = 1; j < k.length; j += 1) no[at + j] = 2;
    at += size(k);
  });
  at = 0;
  let r = L.length > 1 && Array.from(L[L.length - 1][0]).filter((c) => !punct(c)).length < 2 ? 2 : 0;
  L.forEach(([s], i) => {
    if (i) r = Math.max(r, no[at] || 0, HEAD.indexOf(s[0]) < 0 ? 0 : 2);
    at += size(s);
  });
  return r;
}
function round(S, t, w, h, a, b) {
  const f = opt(S, t, w, h, a, b);
  const cs = t.match(RUN) || [];
  const was = f.L.length > 1 ? flaw(f.L, cs) : 0;
  if (!was) return f;
  for (let { z } = f; z >= Math.max(b, was < 2 ? f.z * 0.8 : 0); z -= 1) {
    const wid = (s) => pen.width(S.mc, s, S.font(z));
    const L = cuts(cs, cs.map(wid), w, { hang: z * 0.35, web: 1 }).cuts.map(([i, j]) => { const s = cs.slice(i, j).join('').trim(); return [s, wid(s)]; });
    const wide = Math.max(...L.map((l) => l[1]));
    if (L.length * z * 1.26 <= h && wide <= w + z * 0.35 && flaw(L, cs) < (z < f.z * 0.8 ? 2 : 1)) return { L, z, lh: z * 1.26, w: wide, h: L.length * z * 1.26 };
  }
  return f;
}

// 小屏：照上面排完，断在说不准的地方的，先在逗号句号后面断，再不行缩一号重排；英文、数字照样不切开
function near(S, t, w, h, a, b) {
  const f = round(S, t, w, h, a, b);
  const cs = t.match(RUN) || [];
  const { cost } = prices(cs);
  const at = {};
  cs.reduce((n, k, i) => { at[n] = cost[i]; return n + size(k); }, 0);
  const rate = (L) => {
    let n = 0;
    return flaw(L, cs) * 3 + L.reduce((r, [s], i) => { const c = i ? at[n] : 0; n += size(s); return r + (c >= 1 && c < 2 ? 1 : 0); }, 0);
  };
  let best = { f, off: rate(f.L) };
  const least = f.z * (/[，。；].*[^，。；」』）]/.test(t) ? 0.55 : 0.75);      // 句子里有逗号句号，值得多缩一点去凑
  for (let { z } = f; z >= b && best.off; z -= 1) {
    if (z < least && best.off < 3) break;          // 只剩说不准的，不为它把字缩太小
    const wid = (s) => pen.width(S.mc, s, S.font(z));
    const L = cuts(cs, cs.map(wid), w, { hang: z * 0.35 }).cuts.map(([i, j]) => { const s = cs.slice(i, j).join('').trim(); return [s, wid(s)]; });
    const wide = Math.max(...L.map((l) => l[1]));
    const off = rate(L);
    if (off < best.off && wide <= w + z * 0.35 && L.length * z * 1.26 <= h) best = { off, f: { L, z, lh: z * 1.26, w: wide, h: L.length * z * 1.26 } };
  }
  return best.f;
}

// 居中的行，两头空着的半格不算宽度
const mid = (f) => (i, l) => {
  const t = l[0].trim();
  return (('（「『《【'.indexOf(t[0]) < 0 ? 0 : -1) + ('）」』》】，。'.indexOf(t.slice(-1)) < 0 ? 0 : 1)) * f.z * 0.25;
};

// 大字：挂掉括号以后每一行都不许出版心
function big(S, t, h, a, b) {
  for (let z = a; ;) {
    const f = opt(S, t, LW + 12, h, z, b);
    if (f.z <= b || f.L.every((l) => l[1] - hang(l[0]) * f.z * (1 + ('」』）'.indexOf(l[0].slice(-1)) < 0 ? 0 : 1)) <= LW)) return f;
    z = f.z - 2;
  }
}

module.exports = { LX, LW, fit, opt, round, near, big, mid, off, hang };
