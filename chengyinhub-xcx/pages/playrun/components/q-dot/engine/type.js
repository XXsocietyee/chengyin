// 句号题的排字，照搬原型 kinds/choice/play/7-dot.js。长度单位都是「宽 390 的一屏」，画的时候再放大到真机。
const { fit: base } = require('../../q-kit/pack.js');
const pen = require('../../q-kit/pen.js');
const { lines, rate } = require('../../q-kit/break.js');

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

// 圆里的字：照上面排完，断在词中间、末行只剩一个字的，先在逗号句号后面断，再不行缩一号重排
function round(S, t, w, h, a, b) {
  const f = opt(S, t, w, h, a, b);
  const was = rate(f.L.map((l) => l[0]));
  if (!was.bad && !was.rough) return f;
  let best = { f, off: was.bad * 3 + was.rough };
  const least = f.z * (/[，。；].*[^，。；」』）]/.test(t) ? 0.55 : 0.75);      // 句子里有逗号句号，值得多缩一点去凑
  for (let { z } = f; z >= b && best.off; z -= 1) {
    if (z < least && best.off < 3) break;          // 只剩说不准的，不为它把字缩太小
    const font = S.font(z);
    const wide = (s) => pen.width(S.mc, s, font);
    const r = lines(t, w, wide, { hang: z * 0.35 });
    const off = r.bad * 3 + r.rough;
    if (off < best.off && r.L.length * z * 1.26 <= h) {
      const L = r.L.map((s) => [s, wide(s)]);
      best = { off, f: { L, z, lh: z * 1.26, w: Math.max(...L.map((l) => l[1])), h: L.length * z * 1.26 } };
    }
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

module.exports = { LX, LW, fit, opt, round, big, mid, off, hang };
