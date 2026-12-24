// 点数分成三份。上限跟着服务器给的 caps 走；生命、体力至少 1（合同第 3 节），幸运可以是 0。
const KS = ['hp', 'sta', 'luck'];
const MIN = { hp: 1, sta: 1, luck: 0 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const whole = n => Number.isInteger(n);
function fits(v, N, caps) {
  return !!v && KS.every(k => whole(v[k]) && v[k] >= MIN[k] && v[k] <= caps[k]) && v.hp + v.sta + v.luck === N;
}
/** 先替玩家分好的样子：用服务器的 suggest；它没给或对不上，才按原型 OPENING.deal 摆一份合规的 */
function first(suggest, N, caps) {
  if (fits(suggest, N, caps)) return { hp: suggest.hp, sta: suggest.sta, luck: suggest.luck };
  const q = Math.round(N * 0.25), v = { hp: clamp(q, MIN.hp, caps.hp), luck: clamp(q, MIN.luck, caps.luck), sta: 0 };
  v.sta = N - v.hp - v.luck;
  while (v.sta > caps.sta) { v.sta--; if (v.hp < caps.hp) v.hp++; else v.luck++; }
  while (v.sta < MIN.sta) { v.sta++; if (v.luck > MIN.luck) v.luck--; else v.hp--; }
  return v;
}
/** 第 j 个分界（0 生命和体力之间，1 体力和幸运之间）拖到第 p 格；顶到头时推着另一个走 */
function move(v, j, p, caps) {
  const N = v.hp + v.sta + v.luck, C = caps;
  let a = v.hp, b = v.hp + v.sta;
  p = Math.round(p);
  if (!Number.isFinite(p)) return { hp: v.hp, sta: v.sta, luck: v.luck };
  if (j === 0) {
    a = clamp(p, Math.max(MIN.hp, N - C.luck - C.sta), Math.min(C.hp, N - MIN.sta));
    b = clamp(b, Math.max(a + MIN.sta, N - C.luck), Math.min(N, a + C.sta));
  } else {
    b = clamp(p, Math.max(MIN.hp + MIN.sta, N - C.luck), Math.min(N, C.hp + C.sta));
    a = clamp(a, Math.max(MIN.hp, b - C.sta), Math.min(C.hp, b - MIN.sta));
  }
  return { hp: a, sta: b - a, luck: N - b };
}
/** 点某一份加一：从剩下两份里多的那份拿，一样多先拿体力。加不了就原样 */
function add(v, k, caps) {
  const o = { hp: v.hp, sta: v.sta, luck: v.luck };
  if (o[k] >= caps[k]) return o;
  const from = ['sta', 'luck', 'hp'].filter(q => q !== k && o[q] > MIN[q]).sort((x, y) => o[y] - o[x])[0];
  if (from) { o[k]++; o[from]--; }
  return o;
}
const same = (a, b) => KS.every(k => a[k] === b[k]);

/** 上面三列、下面一根条怎么摆。条填满整行，一点一格，两根把手各占 GAP；三列各站在自己那一段正中，挨得太近就互相让 */
const GAP = 32;
function layout(N, W) {
  const w = Math.min(342, W - 48), u = (w - 2 * GAP) / N, slim = W < 350, icon = slim ? 34 : 40, size = slim ? 44 : 52, sp = slim ? 7 : 10;
  return {
    w, u, icon, size,
    /** 第 i 格的正中 */
    mid: (i, v) => (i + 0.5) * u + (i >= v.hp ? GAP : 0) + (i >= v.hp + v.sta ? GAP : 0),
    knobs: v => [v.hp * u + GAP / 2, (v.hp + v.sta) * u + GAP * 1.5],
    /** 第 j 个把手在 x 时，分界在第几格 */
    cut: (j, x) => (x - GAP * (j + 0.5)) / u,
    /** 三列：c 正中，w 多宽（图形、空、数字），d 数字从哪儿开始 */
    heads(v) {
      const a = v.hp * u, b = GAP + (v.hp + v.sta) * u, q = KS.map(k => icon + sp + size * (v[k] > 9 ? 1.24 : 0.66)), c = [a / 2, (a + GAP + b) / 2, (b + GAP + w) / 2], far = i => (q[i] + q[i + 1]) / 2 + 14;
      c[0] = Math.max(c[0], q[0] / 2); c[1] = Math.max(c[1], c[0] + far(0)); c[2] = Math.max(c[2], c[1] + far(1));
      c[2] = Math.min(c[2], w - q[2] / 2); c[1] = Math.min(c[1], c[2] - far(1)); c[0] = Math.min(c[0], c[1] - far(0));
      return c.map((x, i) => ({ c: x, w: q[i], d: icon + sp }));
    },
  };
}

module.exports = { KS, MIN, fits, first, move, add, same, layout, GAP };
