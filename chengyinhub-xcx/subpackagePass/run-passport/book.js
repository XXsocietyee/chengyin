// 一本中缝横着的书：摊开时上面一页、下面一页，往上掀是下一页。只有数，不画、不碰 wx。
// 长度的单位是一页的高，中缝是 0，往下为正。faces 两个两个一对：faces[2i] 在上，faces[2i+1] 在下；
// 第 L 张纸正面是 faces[2L+1]，背面是 faces[2L+2]。第 0 张是硬封面，不弯。
const ROWS = 24;
const BEND = 0.55;   // 纸有多软：外边比中缝先走多少
const W = 16;        // 松手以后约 0.4 秒停稳，不来回晃
const FLING = 0.12;  // 松手那一刻的快慢往前看多少秒，决定翻过去还是落回来

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v) => { const u = clamp(v); return u * u * (3 - 2 * u); };

// 翻到 p（0 平躺在下页，1 平躺在上页）时，从中缝到外边一格一格的位置和倾角
function leaf(p, stiff) {
  const c = stiff ? 0 : BEND;
  const out = [];
  let y = 0;
  let z = 0;
  const turn = (s) => Math.PI * ease(p * (1 + c) - c * (1 - s));
  for (let i = 0; i <= ROWS; i += 1) {
    out.push({ y, z, a: turn(i / ROWS) });
    const mid = turn((i + 0.5) / ROWS);
    y += Math.cos(mid) / ROWS;
    z += Math.sin(mid) / ROWS;
  }
  return out;
}

const reach = (p, s, stiff) => leaf(p, stiff)[Math.round(s * ROWS)].y;

// 手指捏着离中缝 s 的地方，现在在 y：纸翻到了几分
function solve(y, s, stiff) {
  let a = 0;
  let b = 1;
  for (let i = 0; i < 14; i += 1) {
    const m = (a + b) / 2;
    if (reach(m, s, stiff) > y) a = m; else b = m;
  }
  return (a + b) / 2;
}

function createBook(count, start = 0) {
  let spreads = Math.ceil(count / 2);
  let at = start;
  let dir = 0;      // 1 往后翻，-1 往前翻，0 停着
  let p = 0;
  let v = 0;
  let goal = 0;
  let held = null;  // {y0 按下的地方, t, s 捏着离中缝多远, home 那个地方原来在哪}
  const can = (d) => at + d >= 0 && at + d < spreads;
  const page = () => (dir > 0 ? at : at - 1);
  const begin = (d) => { dir = d; p = d > 0 ? 0 : 1; v = 0; };

  return {
    get at() { return at; },
    get moving() { return dir !== 0; },
    can,
    grow(n) { spreads = Math.ceil(n / 2); },
    // 正在自己落下的时候又按住，就接着捏住那一张
    grab(y, t) { held = { y0: y, t, s: dir ? 1 : clamp(Math.abs(y), 0.35), home: dir ? reach(p, 1, page() === 0) : null }; v = 0; },
    move(y, t) {
      if (!held) return;
      const dy = y - held.y0;
      if (!dir) {
        if (Math.abs(dy) < 0.02) return;
        const d = dy < 0 ? 1 : -1;
        if (!can(d)) return;
        begin(d);
        held.home = d * held.s;
      }
      const next = solve(held.home + dy, held.s, page() === 0);
      const dt = Math.max(8, t - held.t) / 1000;
      v = v * 0.4 + ((next - p) / dt) * 0.6;
      p = next;
      held.t = t;
    },
    drop() { held = null; if (dir) goal = p + v * FLING > 0.5 ? 1 : 0; },
    turn(d) { if (dir || !can(d)) return false; held = null; begin(d); goal = d > 0 ? 1 : 0; return true; },
    // 不演，直接到那一页
    jump(d) { if (dir || !can(d)) return false; held = null; at += d; return true; },
    // 走 ms 毫秒。落稳的那一次回 true
    step(ms) {
      if (!dir || held) return false;
      const t = Math.min(ms, 64) / 1000;
      const x = p - goal;
      const k = v + W * x;
      const e = Math.exp(-W * t);
      p = clamp(goal + (x + k * t) * e);
      v = (v - W * k * t) * e;
      if (Math.abs(p - goal) > 0.004 || Math.abs(v) > 0.1) return false;
      if (goal === (dir > 0 ? 1 : 0)) at += dir;
      dir = 0; p = 0; v = 0;
      return true;
    },
    // 画这一刻要的：底下露出来的两面、正在翻的那张、书摊开了几分（合着的时候只有下面一页，整本要往上挪半页）
    view() {
      const l = page();
      const open = (n) => (n > 0 ? 1 : 0);
      if (!dir) return { up: 2 * at, down: 2 * at + 1, leaf: null, open: open(at) };
      return { up: 2 * l, down: 2 * l + 3, leaf: { front: 2 * l + 1, back: 2 * l + 2, p, stiff: l === 0, rows: leaf(p, l === 0) }, open: l === 0 ? p : 1 };
    },
  };
}

module.exports = { createBook, leaf, solve, ROWS };
