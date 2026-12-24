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

/** 这一条怎么摆：三段中间各空 GAP，把手站在空里；数字站在自己那一段正上方，挨得太近就互相让 */
const GAP = 42;
function layout(N, W) {
  const w = Math.min(342, W - 48), u = Math.min((w - 2 * GAP) / N, 34), l = (w - N * u - 2 * GAP) / 2;
  return {
    w, u, l,
    /** 第 i 个图形的正中 */
    mid: (i, v) => l + (i + 0.5) * u + (i >= v.hp ? GAP : 0) + (i >= v.hp + v.sta ? GAP : 0),
    knobs: v => [l + v.hp * u + GAP / 2, l + (v.hp + v.sta) * u + GAP * 1.5],
    /** 第 j 个把手在 x 时，分界在第几格 */
    cut: (j, x) => (x - l - GAP * (j + 0.5)) / u,
    heads(v) {
      const a = l + v.hp * u, b = l + GAP + (v.hp + v.sta) * u, G = Math.min(92, w / 3), c = [(l + a) / 2, (a + GAP + b) / 2, (b + GAP + w - l) / 2];
      c[0] = clamp(c[0], 34, w - 34 - 2 * G); c[2] = clamp(c[2], 34 + 2 * G, w - 34); c[1] = clamp(c[1], c[0] + G, c[2] - G);
      if (c[1] - c[0] < G) c[0] = c[1] - G;
      return c;
    },
  };
}

module.exports = { KS, MIN, fits, first, move, add, same, layout, GAP };
