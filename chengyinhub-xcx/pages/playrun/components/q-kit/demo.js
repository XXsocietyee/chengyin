// 截图用。只有样例主题《最后一件失物》的字。不进小程序包。
const { Clock } = require('./clock.js');
const { stage } = require('./stage.js');
const { colors } = require('./colors.js');
const { hex } = require('./u.js');
const { Mat, glyph, tube } = require('./mat.js');
const P = require('./pack.js');
const { enter, gait, chars, fromText, ground } = require('./entry.js');

const STORY = {
  choice: ['十七号的窗户，正对着这间屋子。', '那边亮着一盏灯。'],
  'choice-dot': ['对岸那盏灯灭了一下，又亮了。', '她看见这边了。'],
  image: ['架子上的东西都挂着签。', '只有最里头那一件，没有。'],
  spell: ['登记簿上有它。', '捡到的地方那一栏，有两个字叫水洇开了。'],
  order: ['你插上电，声音清楚了一点。', '带子断过，接的时候乱了。'],
  match: ['来问过的人，簿子上都记着他们说的话，', '却没写丢的是什么。'],
  sorting: ['阁楼上有一只箱子，装着剩下的东西。', '她的地址应该就在里面。'],
  story: ['天快亮了。'],
};
const Q = '四截声音，先后是什么？';
const LONG = '管理员把那盘带子放在桌上，说它等了三十年。盒子上没有名字，只有一行铅笔字：天亮以前，请交给她。'.repeat(8).slice(0, 300); // 编辑器里一段故事最多 300 字

const soft = (c) => `rgba(${hex(c).join(',')},.86)`; // 故事里的字就是这么淡

function open(env, kind, make) {
  const C = colors(env.look, env.pal);
  const st = stage(env.canvas(env.W, env.H), { w: env.W, h: env.H, dpr: env.dpr });
  const clock = Clock({ clock: env.clock, reduced: env.reduced });
  const Z = gait(env.look, {
    C, W: env.W, H: env.H, y0: kind === 'spell' || kind === 'image' ? 187 : 155, dpr: st.dpr, reduced: env.reduced,
    holes: [[112, 700], [195, 560], [278, 700]],
  });
  const S = make(st.ctx, C);
  const t0 = clock.now();
  const frame = () => {
    const r = enter(kind, st.ctx, clock.now() - t0, S, Z);
    // 句号题回 1 以后底色归题自己画，这里替它垫上
    if (kind === 'choice-dot' && r) env.root.style.background = ground(P.pack(C)).b;
    return r < 2;
  };
  frame();
  clock.kick(frame);
  return { free: () => { clock.stop(); Z.free(); st.free(); } };
}

const scenes = {};
Object.keys(STORY).forEach((k) => {
  const top = k === 'story' ? [603.4] : [549.9, 602.3];
  scenes[`in-${k}`] = {
    at: [200, 600, 850],
    // 句号那种压快了四分之一，原型要走久一点才是同一格
    proto: { kind: k, from: 'enter', at: k === 'choice-dot' ? { 200: 250, 600: 750, 850: 1063 } : undefined },
    mount: (env) => open(env, k, (c, C) => chars(c, STORY[k].map((text, i) => ({
      text, x: 30, y: top[i] + 14, w: env.W - 60, z: 16, lh: 32, col: soft(C.ink),
    })), C)),
  };
});
// 故事里没有位置：从题面自己的字长出来
scenes['no-place'] = { at: [500], mount: (env) => open(env, 'order', (c, C) => fromText(c, Q, C, { w: env.W - 56 })) };
// 一屏全是字
scenes.long = { at: [400], mount: (env) => open(env, 'order', (c, C) => chars(c, [{ text: LONG, x: 30, y: 110, w: env.W - 60, z: 16, lh: 32 }], C)) };

// 四种材料：摸过一笔、收尾一半
scenes.mat = {
  at: [900],
  mount(env) {
    const C = colors(env.look, env.pal);
    const w = 330;
    const h = 260;
    const st = stage(env.canvas(w, h, 30, 230), { w, h, dpr: 2, type: 'webgl', attrs: { preserveDrawingBuffer: true } });
    const clock = Clock({ clock: env.clock });
    const [W, H] = [st.canvas.width, st.canvas.height];
    const m = Mat({ C, now: clock.now, rand: () => 0.5 }, { gl: st.gl, w: W, h: H, board: [60, 60, W - 120, H - 120], sheet: [24, 24, W - 48, H - 48] });
    ['船', '灯'].forEach((ch, n) => {
      const z = 260;
      let a = glyph(ch, z, z, 0);
      if (C.mat === 'cyber') a = tube(a, z, z, 8);
      for (let y = 0; y < z; y += 1) for (let x = 0; x < z; x += 1) m.g[(y + 130) * W + x + 70 + n * 262] = a[y * z + x];
    });
    m.sync();
    m.line(90, 200, 420, 330, true);
    clock.kick((dt, now) => {
      m.step(dt, now);
      m.draw(now);
      return true;
    });
    return { free: () => { clock.stop(); m.free(); st.free(); } };
  },
};

// 画风：排字、色块、线、做旧
scenes.pack = {
  at: [0],
  mount(env) {
    const st = stage(env.canvas(390, 640, 0, 100), { w: 390, h: 640, dpr: env.dpr });
    const S = P.pack(colors(env.look, env.pal), env.look, st.dpr);
    const c = st.ctx;
    P.text(c, S, P.fit(S, Q, 330, 170, 84, 20), 195, 110, { col: S.hot });
    P.text(c, S, P.fit(S, LONG.slice(0, 49), 330, 90, 30, 12), 30, 250, { al: 'l' });
    for (let i = 0; i < 6; i += 1) {
      P.shape(c, S, (q) => q.arc(48 + i * 59, 360, 25, 0, 7), i);
      P.text(c, S, P.fit(S, '灯', 40, 40, 24, 12), 48 + i * 59, 360, { col: S.bl[i][1], flat: 1 });
    }
    const L = P.path([[30, 430], [180, 430], [180, 560], [360, 560]], 24);
    P.line(c, S, L, 6, S.hot);
    P.line(c, S, P.cut(L, 60, 300).map((p) => [p[0], p[1] + 34]), 2, S.pal[1], { dash: [6, 5] });
    P.worn(c, S, { h: 640, top: 100 });
    return { free: () => { P.unpack(S); st.free(); } };
  },
};

module.exports = { scenes };
