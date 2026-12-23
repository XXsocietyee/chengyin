// 手势示范的画面。纯函数，不碰 wx：小程序和截图用的是同一份。
// plan(o)      -> 每个小块不变的样式
// frame(o, p)  -> 每个小块这一刻的位置和深浅；p = 0 和 p = 1 全部看不见
// still(o)     -> 减弱动态时那张不动的样子
// o = { kind, from, to, skin }，坐标是示范层里的 px
const KINDS = ['tap', 'drag', 'link', 'swipe', 'hold', 'tilt', 'shake', 'throw'];
const LENGTH = { tap: 1100, drag: 1600, link: 1600, swipe: 1000, hold: 2000, tilt: 2200, shake: 1400, throw: 1500 };
const SAY = {
  tap: '点一下',
  drag: '按住拖过去',
  link: '从这一个连到另一个',
  swipe: '滑一下',
  hold: '按住不放',
  tilt: '左右倾斜手机',
  shake: '摇一摇手机',
  throw: '按住，往上扔出去',
};
// 没给终点时往哪边走
const REACH = { drag: [96, 0], link: [96, 0], swipe: [-120, 0], throw: [0, -180] };
// 走的路弯多少，按距离算
const BEND = { drag: 0.12, throw: 0.08 };

// 每个主题自己的笔：星尘是光点，纸本是墨和印，末世是粗的警示圈，城市是菱形准星
const BRUSH = {
  stardust: { tip: [18, 9, 0], ring: [44, 22, 0, 1.5, 'solid'], dab: [7, 7, 4], line: 2, card: 14 },
  paper: { tip: [22, 8, 8], ring: [42, 3, -4, 2.5, 'solid'], dab: [17, 8, 4], line: 5, card: 3 },
  survival: { tip: [20, 10, 0], ring: [46, 23, 0, 3.5, 'dashed'], dab: [11, 5, 1], line: 4, card: 6 },
  cyber: { tip: [15, 1, 45], ring: [34, 1, 45, 2, 'solid'], dab: [13, 3, 0], line: 2, card: 0 },
};
const DABS = 8;
const TICKS = 12;
const PHONE = [48, 86];

const clamp = (v) => Math.min(1, Math.max(0, v));
const span = (a, b, p) => clamp((p - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
const n = (v) => Math.round(v * 100) / 100;

const kindOf = (kind) => (KINDS.includes(kind) ? kind : 'tap');

// 从 from 到 to 的路：t 处的位置和朝向
function route(o) {
  const a = o.from;
  const [rx, ry] = REACH[o.kind] || [0, 0];
  const b = o.to || { x: a.x + rx, y: a.y + ry };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bend = BEND[o.kind] || 0;
  // 总是往上弯
  const side = dx < 0 ? -1 : 1;
  const at = (t) => {
    const k = Math.sin(Math.PI * t) * bend * side;
    return { x: a.x + dx * t + dy * k, y: a.y + dy * t - dx * k };
  };
  const turn = (t) => {
    const u = at(clamp(t - 0.02));
    const v = at(clamp(t + 0.02));
    return (Math.atan2(v.y - u.y, v.x - u.x) * 180) / Math.PI;
  };
  return { at, turn, dist: Math.hypot(dx, dy) };
}

const box = (w, h, r, more) =>
  `position:absolute;box-sizing:border-box;left:${-w / 2}px;top:${-h / 2}px;width:${w}px;height:${h}px;border-radius:${r}px;${more}`;

function plan(o) {
  const kind = kindOf(o.kind);
  const s = o.skin;
  const b = BRUSH[s.look];
  const out = [];
  const add = (id, css) => out.push({ id, css });
  const solid = `background:${s.acc};box-shadow:0 0 0 1.5px ${s.bg};`;
  const hollow = ([size, r, , w, style]) => box(size, size, r, `border:${w}px ${style} ${s.acc};`);

  if (kind === 'tilt' || kind === 'shake') {
    const phone = (style) => box(PHONE[0], PHONE[1], 9, `border:3px ${style} ${s.acc};`);
    if (kind === 'tilt') add('ghost', phone('dashed'));
    if (kind === 'shake') for (let i = 0; i < 4; i += 1) add(`bar${i}`, box(b.line + 1, i % 2 ? 26 : 44, b.dab[2], solid));
    add('phone', `${phone('solid')}background:${s.bg};`);
    add('tip', box(b.tip[0], b.tip[0], b.tip[1], solid));
    return out;
  }
  if (kind === 'link') {
    const { dist } = route({ ...o, kind });
    const bar = (color) => `position:absolute;left:0;top:${-b.line / 2}px;width:${n(dist)}px;height:${b.line}px;transform-origin:0 50%;background:${color};`;
    if (s.look === 'cyber') add('line2', bar(s.acc2));
    add('line', bar(s.acc));
    add('start', hollow([22, b.ring[1], 0, 2, 'solid']));
  }
  if (kind === 'drag' || kind === 'swipe' || kind === 'throw') {
    for (let i = 0; i < DABS; i += 1) {
      // 尾巴细，头上粗
      const k = 0.55 + (0.45 * i) / (DABS - 1);
      add(`dab${i}`, box(n(b.dab[0] * (s.look === 'stardust' ? k : 1)), n(b.dab[1] * k), b.dab[2], solid));
    }
  }
  if (kind === 'drag' || kind === 'link') add('goal', hollow([kind === 'drag' ? 56 : 30, b.card, 0, 2, 'dashed']));
  if (kind !== 'tap' && kind !== 'hold') {
    // 两笔叠在一起，不能带描边，否则尖会被切开
    add('arrowA', box(16, b.line + 1.5, b.dab[2], `background:${s.acc};`));
    add('arrowB', box(16, b.line + 1.5, b.dab[2], `background:${s.acc};`));
  }
  if (kind === 'drag') add('card', box(52, 52, b.card, `border:2px solid ${s.acc};background:${s.glass};`));
  if (kind === 'hold') for (let i = 0; i < TICKS; i += 1) add(`tick${i}`, box(4, 11, b.dab[2], solid));
  add('ring', hollow(b.ring));
  add('tip', box(b.tip[0], b.tip[0], b.tip[1], solid));
  return out;
}

const put = (at, { r = 0, sc = 1, o = 1 }) =>
  `transform:translate(${n(at.x)}px,${n(at.y)}px) rotate(${n(r)}deg) scale(${n(sc)});opacity:${n(o)}`;
const HIDE = 'opacity:0';

// 箭头两笔，尖在 at
function arrow(at, turn, o) {
  const one = (side) => {
    const a = ((turn + side * 40) * Math.PI) / 180;
    return put({ x: at.x - Math.cos(a) * 7, y: at.y - Math.sin(a) * 7 }, { r: turn + side * 40, o });
  };
  return { arrowA: one(1), arrowB: one(-1) };
}

function phoneAt(kind, o, swing, on) {
  const c = o.from;
  if (kind === 'tilt') {
    const r = swing * 26;
    const a = (r * Math.PI) / 180;
    // 里面那一颗总往低的那边滚
    const roll = swing * (PHONE[0] / 2 - 15);
    const ball = { x: c.x + Math.cos(a) * roll, y: c.y + Math.sin(a) * roll };
    return { phone: put(c, { r, o: on }), tip: put(ball, { r: r + BRUSH[o.skin.look].tip[2], sc: 0.8, o: on }) };
  }
  const at = { x: c.x + swing * 11, y: c.y };
  const out = { phone: put(at, { r: swing * 7, o: on }), tip: put(at, { r: BRUSH[o.skin.look].tip[2], sc: 0.8, o: on }) };
  [-1, -1, 1, 1].forEach((side, i) => {
    // 往哪边甩，哪边的线亮
    const near = 0.35 + 0.65 * clamp(swing * side);
    out[`bar${i}`] = put({ x: c.x + side * (i % 2 ? 57 : 46), y: c.y }, { o: on * near });
  });
  return out;
}

function touchAt(kind, o, p) {
  const b = BRUSH[o.skin.look];
  const on = ease(span(0, 0.12, p)) * (1 - ease(span(0.88, 1, p)));
  const press = ease(span(0.1, 0.2, p)) * (1 - ease(span(0.8, 0.88, p)));
  const tip = (at, more) => put(at, { r: b.tip[2], sc: 1.35 - 0.35 * press, o: on, ...more });
  const ring = (at, a, z) => {
    const t = span(a, z, p);
    return t > 0 && t < 1 ? put(at, { r: b.ring[2], sc: 0.5 + t, o: 1 - t }) : HIDE;
  };

  if (kind === 'tap') {
    const down = ease(span(0.15, 0.3, p)) * (1 - ease(span(0.45, 0.6, p)));
    return { tip: tip(o.from, { sc: 1.35 - 0.45 * down }), ring: ring(o.from, 0.28, 0.85) };
  }
  if (kind === 'hold') {
    const out = { tip: tip(o.from), ring: ring(o.from, 0.8, 0.99) };
    return { ...out, ...ticks(o.from, span(0.2, 0.8, p), on) };
  }

  const way = route({ ...o, kind });
  if (kind === 'throw') {
    // 先往回收一点，再甩出去；手停在六成的地方，东西接着飞
    const back = ease(span(0.18, 0.42, p));
    const fly = span(0.42, 0.8, p) ** 1.6;
    const t = fly > 0 ? -0.12 + 1.12 * fly : -0.12 * back;
    const line = (u) => (u < 0 ? { x: o.from.x + (way.at(0.1).x - o.from.x) * u * 10, y: o.from.y + (way.at(0.1).y - o.from.y) * u * 10 } : way.at(u));
    const hand = 1 - span(0.62, 0.76, p);
    return {
      tip: tip(line(Math.min(t, 0.6)), { o: on * hand }),
      ring: t > 0.6 ? ring(way.at(0.6), 0.6, 0.9) : HIDE,
      ...trail(way, t, on, 0.55, b),
    };
  }
  const t = ease(kind === 'swipe' ? span(0.2, 0.62, p) : span(0.22, 0.78, p));
  const at = way.at(t);
  const out = { tip: tip(at), ring: kind === 'swipe' ? HIDE : ring(way.at(1), 0.78, 0.99) };
  if (kind === 'link') {
    out.start = put(o.from, { o: on });
    out.goal = put(way.at(1), { o: on });
    out.line = stretch(o.from, way.turn(0.5), t, on, 0);
    out.line2 = stretch(o.from, way.turn(0.5), t, on * 0.8, 3);
    return out;
  }
  if (kind === 'drag') {
    out.card = put(at, { sc: 1 + 0.06 * press, o: on });
    out.goal = put(way.at(1), { o: on * 0.8 });
  }
  return { ...out, ...trail(way, t, on, kind === 'swipe' ? 0.7 : 1, b) };
}

function stretch(at, turn, t, o, off) {
  return `transform:translate(${n(at.x)}px,${n(at.y + off)}px) rotate(${n(turn)}deg) scaleX(${n(t)});opacity:${t > 0 ? n(o) : 0}`;
}

function ticks(c, t, on) {
  const out = {};
  for (let i = 0; i < TICKS; i += 1) {
    const r = (i * 360) / TICKS;
    const a = ((r - 90) * Math.PI) / 180;
    const lit = clamp(t * TICKS - i);
    out[`tick${i}`] = put({ x: c.x + Math.cos(a) * 30, y: c.y + Math.sin(a) * 30 }, { r, o: on * (0.25 + 0.75 * lit) });
  }
  return out;
}

// 走过的地方留下的点；keep 是尾巴留多长
function trail(way, t, on, keep, b) {
  const out = {};
  for (let i = 0; i < DABS; i += 1) {
    const u = (i + 0.5) / DABS;
    const old = (t - u) / keep;
    const o = old > 0 ? on * clamp(1.05 - old * 0.8) : 0;
    out[`dab${i}`] = o ? put(way.at(u), { r: way.turn(u) + (b.dab[0] === b.dab[1] ? 45 : 0), o }) : HIDE;
  }
  return out;
}

const line = (o, by) => plan(o).map(({ id }) => by[id] || HIDE);

function frame(o, p) {
  const kind = kindOf(o.kind);
  if (p <= 0 || p >= 1) return line(o, {});
  if (kind === 'tilt' || kind === 'shake') {
    const on = ease(span(0, 0.12, p)) * (1 - ease(span(0.88, 1, p)));
    const turns = kind === 'tilt' ? 1 : 4;
    return line(o, phoneAt(kind, o, -Math.sin(span(0.12, 0.88, p) * Math.PI * 2 * turns), on));
  }
  return line(o, touchAt(kind, o, p));
}

function still(o) {
  const kind = kindOf(o.kind);
  if (kind === 'tilt') return line(o, { ghost: put(o.from, { r: -26, o: 0.5 }), ...phoneAt(kind, o, 1, 1) });
  if (kind === 'shake') {
    const by = phoneAt(kind, o, 0, 1);
    for (let i = 0; i < 4; i += 1) by[`bar${i}`] = by[`bar${i}`].replace(/opacity:.*/, 'opacity:1');
    return line(o, by);
  }
  const b = BRUSH[o.skin.look];
  const tip = put(o.from, { r: b.tip[2] });
  const ring = put(o.from, { r: b.ring[2] });
  if (kind === 'tap') return line(o, { tip, ring });
  if (kind === 'hold') return line(o, { tip, ...ticks(o.from, 0.7, 1) });
  const way = route({ ...o, kind });
  // 连线、拖动的箭头停在终点框外面
  const stop = kind === 'swipe' || kind === 'throw' ? 1 : clamp(1 - (kind === 'drag' ? 34 : 20) / Math.max(1, way.dist));
  const by = { tip, ...arrow(way.at(stop), way.turn(stop), 1) };
  if (kind === 'link') {
    const turn = way.turn(0.5);
    return line(o, { ...by, goal: put(way.at(1), {}), line: stretch(o.from, turn, stop, 1, 0), line2: stretch(o.from, turn, stop, 0.8, 3) });
  }
  for (let i = 0; i < DABS; i += 1) {
    const u = (i + 0.5) / DABS;
    if (u < stop - 0.04) by[`dab${i}`] = put(way.at(u), { r: way.turn(u), o: 0.45 + 0.55 * u });
  }
  if (kind === 'drag') {
    by.card = put(o.from, {});
    by.goal = put(way.at(1), {});
  }
  return line(o, by);
}

module.exports = { KINDS, LENGTH, SAY, plan, frame, still };
