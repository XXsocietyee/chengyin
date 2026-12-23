'use strict';
// MAP-OPEN 车道(2026-12-10):地图打开 / 换段时玩家看到的东西逐项对齐原型(docs/handoff/proto-parity-1208/AUDIT-MAP-OPEN-1210.md)。
// 原型 = origin/design/prototype-web prototype/web/mp.html 的矢量地图(vmOpening / vmLeg / mapPopup);各条注明清单编号。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = require('../../pages/play/utils/route-fly.js');
require('../../pages/playkit/components/route-fly/parts.js').take(RF, require('../../pages/play/utils/fly-video.js'));   // 组件在 playkit 分包,这两份由页面递进去
const FM = require('../../pages/playkit/utils/flat-map.js')(RF);   // perf 第二轮:挪到 playkit 分包,工厂接 route-fly
const WXML = read('pages/playkit/components/route-fly/index.wxml');
const CSS = read('pages/playkit/components/route-fly/index.wxss');
const rule = (css, sel) => (css.split('\n').find((l) => l.startsWith(sel + ' {')) || '');
const LAYOUT = RF.layoutFromCoords([[121.43, 31.21], [121.432, 31.212], [121.435, 31.211], [121.437, 31.214], [121.44, 31.215], [121.443, 31.217]]);

/* ---------- 投影:与 CSS 3D(perspective 1.5H、消失点 50%/top、rotateX(tilt) rotate(rot) scale(s) translate(-x,-y))逐点相同 ---------- */
// 独立实现:按 CSS 规范把 4×4 矩阵乘出来,再做透视除法(不抄 RF.project 的写法)
function cssPoint(c, q, W, H, top) {
  const mul = (A, B) => A.map((r, i) => B[0].map((_, j) => r.reduce((s, _v, k) => s + A[i][k] * B[k][j], 0)));
  const t = c.tilt * Math.PI / 180;
  const RX = [[1, 0, 0, 0], [0, Math.cos(t), -Math.sin(t), 0], [0, Math.sin(t), Math.cos(t), 0], [0, 0, 0, 1]];
  const RZ = [[Math.cos(c.rot), -Math.sin(c.rot), 0, 0], [Math.sin(c.rot), Math.cos(c.rot), 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  const SC = [[c.s, 0, 0, 0], [0, c.s, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  const TR = [[1, 0, 0, -c.x], [0, 1, 0, -c.y], [0, 0, 1, 0], [0, 0, 0, 1]];
  const D = 1.5 * H; const P = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, -1 / D, 1]];
  const M = mul(P, mul(RX, mul(RZ, mul(SC, TR))));
  const v = M.map((r) => r[0] * q.x + r[1] * q.y + r[3]);
  return { x: W / 2 + v[0] / v[3], y: top * H + v[1] / v[3] };
}

test('O8 标记投影 = CSS 3D 平面上同一点的屏幕位置(开场 60% / 章间 52%,低机位、转向、俯视都对)', () => {
  const cams = [{ x: 600, y: 700, s: 1.25, rot: -1.2, tilt: 56 }, { x: 400, y: 300, s: 0.4, rot: 0, tilt: 0 }, { x: 900, y: 500, s: 1.7, rot: 2.4, tilt: 46 }, { x: 500, y: 800, s: 1.3, rot: 0.7, tilt: 55 }];
  let worst = 0;
  for (const c of cams) for (const top of [0.6, 0.52]) for (let i = 0; i < 30; i++) {
    const q = { x: c.x + Math.sin(i * 7.1) * 340, y: c.y + Math.cos(i * 3.3) * 340 };
    const a = RF.project(c, q, 390, 844, top); const b = cssPoint(c, q, 390, 844, top);
    if (!a) continue;
    worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y));
  }
  assert.ok(worst < 1e-6, 'max error ' + worst);
  // 到了视点背后不画(不会把背后的点翻到屏上)
  assert.equal(RF.project({ x: 0, y: 0, s: 1, rot: 0, tilt: 80 }, { x: 0, y: 5000 }, 390, 844, 0.6), null);
});

/* ---------- 组件:每帧写 --x* / --y*,标记在屏幕层,不在 3D 平面里 ---------- */
function mountFly(props) {
  let def;
  global.Component = (d) => { def = d; };
  const buzz = [];
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort: (o) => buzz.push(o.type) };
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
  const inst = {
    data: Object.assign({}, def.data, { layout: LAYOUT, img: 'https://x/a.jpg', kind: 'dark', glow: '#5AB8FF', me: '我', card: { city: '上海', name: '路线', stats: [], chs: [] }, look: 'stardust', pal: 'default', reducedMotion: false }, props),
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); },
    createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; }, fields() { return { exec() {} }; } }; } }; },
    triggerEvent() {},
  };
  Object.assign(inst, def.methods); inst._autoplay = false; inst._sp = Promise.resolve({ bake: () => '' });
  def.lifetimes.attached.call(inst); clearInterval(inst._wd);
  inst.buzz = buzz;
  return inst;
}
const varsOf = (s) => Object.fromEntries(String(s).split(';').filter(Boolean).map((kv) => { const i = kv.indexOf(':'); return [kv.slice(0, i), kv.slice(i + 1)]; }));

test('O8 / O11 / L5 每帧按相机把起点、各站、终点、「我」投到屏幕上', () => {
  const fly = mountFly();
  const tl = fly._tl;
  for (const t of [tl.rideEnd - 1500, tl.rideEnd + 200, tl.T_END]) {
    fly.seek(t);
    const v = varsOf(fly.data.mvars); const f = tl.frameAt(t); const pts = LAYOUT.stopPts;   // code-perf P0-1:标记变量只写在 .mks 上
    const chk = (q, k) => { const s = RF.project(f.cam, q, 390, 844, 0.6); assert.equal(v['--x' + k], s ? s.x.toFixed(1) + 'px' : '-999px', k); assert.equal(v['--y' + k], s ? s.y.toFixed(1) + 'px' : '-999px', k); };
    pts.slice(1, -1).forEach((q, i) => chk(q, i));
    chk(pts[0], 's'); chk(pts[pts.length - 1], 'f'); chk(f.me, 'm');
  }
  const leg = mountFly({ card: { leg: true, a: 1, b: 2, meters: 300, minutes: 4, title: '下一站' } });
  leg.seek(1000);
  const f = leg._tl.frameAt(1000); const s = RF.project(f.cam, LAYOUT.stopPts[2], 390, 844, 0.52);
  assert.equal(varsOf(leg.data.mvars)['--x1'], s.x.toFixed(1) + 'px', '章间跟随点 52%');
});

test('O8 模板:标记层在 3D 平面之外、雾与暗角之下;位置只走 translate(缺变量落到屏外,不堆在左上角)', () => {
  const plane = WXML.slice(WXML.indexOf('<view class="m3__plane"'), WXML.indexOf('<view class="mks"'));
  assert.doesNotMatch(plane, /class="mk\b/, '平面里不再有标记');
  const i = WXML.indexOf('<view class="mks" wx:if="{{ready}}" style="{{mvars}}">');
  assert.ok(i > WXML.indexOf('</view>\n    </view>', WXML.indexOf('m3__plane')) && i < WXML.indexOf('<view class="m3__haze'), '在相机之后、雾之前');
  assert.match(WXML, /class="mk mk--stop \{\{pinState\[index\]\}\}" wx:for="\{\{pins\}\}" wx:key="n" style="transform:translate\(var\(--x\{\{index\}\},-999px\),var\(--y\{\{index\}\},-999px\)\)/);
  for (const k of ['m', 's', 'f']) assert.ok(WXML.includes('transform:translate(var(--x' + k + ',-999px),var(--y' + k + ',-999px))'), k);
  assert.doesNotMatch(CSS, /rotateX\(var\(--ntilt\)\)|--kk|--is\b/, '不再在 3D 里立广告牌、按深度乘回尺寸');
  assert.match(rule(CSS, '.mk__c'), /transform:translate\(-50%, calc\(var\(--mb, 0px\) \* -1\)\);/);
});

test('O8 站钉照原型 mp.html:2276-2277:30px、底边在点下 4px、3px 白圈 + 投影、14px 字;下一站红底无外晕;经过只换蓝底', () => {
  const pin = rule(CSS, '.m3pin');
  assert.match(pin, /width:30px; height:30px;/);
  assert.doesNotMatch(pin, /position:/, '站钉自己就是 .mk__c(绝对定位、底边落在点上);再写 position 会把它挤回文档流、挂到点下面(原型 .vm .m3__mk--stop .m3pin{position:absolute!important})');
  assert.match(pin, /box-shadow:0 0 0 3px #ffffff, 0 6px 14px rgba\(0,0,0,\.5\);/);
  assert.match(pin, /font-weight:700; font-size:14px;/);
  assert.match(rule(CSS, '.mk--stop .mk__c'), /--mb:-4px;/);
  assert.match(rule(CSS, '.mk--stop.next .m3pin'), /^\.mk--stop\.next \.m3pin \{ background:#FF3B30; color:#ffffff; \}/);
  assert.match(rule(CSS, '.mk--stop.pass .m3pin'), /^\.mk--stop\.pass \.m3pin \{ background:#2D8CFF; color:#ffffff; \}/);
  assert.match(rule(CSS, '.m3pin__b'), /font-weight:700;/, '原型 <b> = bold 700');
  assert.match(rule(CSS, '.m3start'), /--mb:-9px;/);
  assert.match(rule(CSS, '.m3flag'), /--mb:-2px;/);
});

test('O9 经过光圈(原型 passRing .3s ease-out):scale .6→2.4、透明度 1→0,只在经过的 300ms 里', () => {
  assert.match(rule(CSS, '.m3pin__r'), /left:-6px; top:-6px; right:-6px; bottom:-6px; border-radius:50%; box-shadow:0 0 0 2px rgba\(90,184,255,\.9\); opacity:var\(--ro, 0\); transform:scale\(var\(--rs, \.6\)\);/);
  const tl = RF.timeline(LAYOUT, { W: 390, H: 844 });
  let w = null; for (let t = 0; t < tl.rideEnd; t += 1) { if (tl.frameAt(t).pin[0].on) { w = t; break; } }
  assert.ok(w != null);
  const at = (dt) => tl.frameAt(w + dt).pin[0];
  assert.deepEqual([at(0).rs, at(0).ro], [0.6, 1]);
  const mid = at(150); assert.ok(mid.rs > 1.5 && mid.rs < 2.4 && mid.ro > 0 && mid.ro < 0.5, JSON.stringify(mid));   // ease-out:过半程已走大半
  assert.equal(at(310).ro, 0);
});

test('O4b 关数跳一下:原型 lvBump .45s cubic-bezier(.3,1.6,.4,1),1.5 → 1(中途回弹到 1 以下)', () => {
  assert.equal(RF.bumpScale(0), 1.5);
  assert.equal(RF.bumpScale(1), 1);
  let min = 9; for (let k = 0; k <= 1; k += 0.01) min = Math.min(min, RF.bumpScale(k));
  assert.ok(min < 1, '回弹过头 ' + min);
});

test('O12 终点旗:只摆旗布(旗杆不动),m3wave 1s ease-in-out alternate,从旗子亮起那一刻起摆', () => {
  assert.deepEqual(RF.flagWave(0), { sk: -5, sx: 0.96 });
  assert.deepEqual(RF.flagWave(1000), { sk: 4, sx: 1 });
  assert.deepEqual(RF.flagWave(500), { sk: -0.5, sx: 0.98 });   // ease-in-out 对称,半程正中
  assert.ok(RF.flagWave(250).sk < -5 + 9 * 0.25, 'ease-in:前四分之一走得比线性慢');
  assert.deepEqual(RF.flagWave(1500), RF.flagWave(500), 'alternate 往回摆');
  assert.match(rule(CSS, '.m3flag__c'), /transform-origin:3px 12px; transform:skewY\(var\(--fsk, 0deg\)\) scaleX\(var\(--fsx, 1\)\);/);
  assert.doesNotMatch(rule(CSS, '.m3flag__svg'), /transform/, '旗杆 + 旗布整体不动');
  const fly = mountFly(); fly.seek(fly._tl.rideEnd);
  assert.equal(varsOf(fly.data.mvars)['--fsk'], '-5deg', '到终点那一帧从 -5° 起摆');
});

test('O14 到终点两下轻震(原型 chime ×2 间隔 140ms);每过一站一下;对照截图 / 减弱动效不震', async () => {
  const fly = mountFly();
  const tl = fly._tl; const pins = LAYOUT.stopPts.length - 2;
  fly._timer = 1; fly._ms = 1;   // 在播
  for (let t = 0; t <= tl.rideEnd + 50; t += 16) fly._render(tl.frameAt(t));
  assert.equal(fly.buzz.length, pins + 1);
  await new Promise((r) => setTimeout(r, 170));
  assert.equal(fly.buzz.length, pins + 2, '140ms 后第二下');
  assert.ok(fly.buzz.every((x) => x === 'light'));
  const shot = mountFly(); shot.seek(tl.rideEnd + 100);
  assert.equal(shot.buzz.length, 0);
});

test('L3 章间地平线雾照原型 m3haze 3.6s:0–2.52s 为 1,再 ease 到 0', () => {
  const tl = RF.legTimeline(LAYOUT, { W: 390, H: 844, a: 1, b: 2, meters: 300, minutes: 4 });
  assert.equal(tl.frameAt(0).haze, 1);
  assert.equal(tl.frameAt(2520).haze, 1);
  const mid = tl.frameAt(3060).haze; assert.ok(mid > 0.1 && mid < 0.3, 'ease 半程 ≈ .2:' + mid);
  assert.equal(tl.frameAt(3600).haze, 0);
  assert.equal(tl.frameAt(5000).haze, 0);
});

test('O19 / L4 图源署名:开场贴底让开安全区;章间挪到顶上 100px(原型 .route3 .vm__attr)', () => {
  assert.match(rule(CSS, '.vm__attr'), /bottom:calc\(8px \+ env\(safe-area-inset-bottom\)\);/);
  assert.match(rule(CSS, '.is-leg .vm__attr'), /bottom:auto; top:100px;/);
});

test('O1v 开场视频:黑幕留到片子真开播才撤;片子不行退回动画时黑幕一直在(不先露底色、不二次变黑)', () => {
  let def; global.Component = (d) => { def = d; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {}, createVideoContext: () => ({ seek() {}, pause() {} }) };
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
  const inst = { data: Object.assign({}, def.data, { layout: LAYOUT, img: '', kind: 'dark', glow: '#5AB8FF', card: { city: '', name: '', stats: [], chs: [] }, look: 'stardust', video: { srcs: ['a.mp4', 'b.mp4'], posters: ['a.jpg', 'b.jpg'] } }), setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); }, createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; } }; } }; }, triggerEvent() {} };
  Object.assign(inst, def.methods); inst._autoplay = false; inst._sp = Promise.resolve({ bake: () => '' });
  def.lifetimes.attached.call(inst); clearInterval(inst._wd);
  assert.equal(inst.data.vmode, 'video');
  assert.ok(!inst.data.blackOff, '片子还没开播:黑着');
  inst.onVErr(); assert.ok(!inst.data.blackOff, '换下一个候选:仍黑着');
  inst.onVErr(); assert.equal(inst.data.vmode, '', '两个都不行 → 退回动画');
  assert.ok(!inst.data.blackOff, '退回动画:从黑幕起(原型首帧)');
  inst._vClear(); inst._stop();
  const ok = Object.assign({}, inst, { data: Object.assign({}, def.data, inst.data, { video: { srcs: ['a.mp4'], posters: [] } }) });
  Object.assign(ok, def.methods); def.lifetimes.attached.call(ok); clearInterval(ok._wd);
  ok.onVPlay(); assert.equal(ok.data.blackOff, true, '开播那一刻撤黑幕');
  ok._vClear(); ok._stop();
});

/* ---------- 导航弹层:下一站脉冲圈 ---------- */
test('P2 导航弹层的下一站脉冲圈(原型 drawMarks big:1.3s 线性,半径 10→32、2px、透明度 1→0)叠在图上的站点处', () => {
  const L = LAYOUT; const r = FM.popupView(L, 1, 0.3, false, 342, 440, '站');
  assert.equal(r.o.pulse, true);
  // 图里不再画静态的那一圈(由叠层脉冲);雷达仍画(静帧)
  const arcs = (o) => { const calls = []; const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 10 }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...a) => calls.push([k, ...a]))), set: (t, k, v) => { t[k] = v; return true; } }); FM.draw(ctx, 342, 440, L, null, 'dark', r.view, o); return calls.filter((c) => c[0] === 'arc' && c[3] === 10).length; };
  assert.equal(arcs(r.o), 1, '只剩「我」的白点那一圈(r=10)');
  assert.equal(arcs(Object.assign({}, r.o, { pulse: false })), 2, '雷达:站点静态圈 + 我');
  const p = FM.pinScreen(L, 342, 440, r.view, 2);
  const want = (() => { const v = r.view; const dx = (L.stopPts[2].x - v.x) * v.s; const dy = (L.stopPts[2].y - v.y) * v.s; return { x: 171 + dx * Math.cos(v.rot) - dy * Math.sin(v.rot), y: 220 + dx * Math.sin(v.rot) + dy * Math.cos(v.rot) }; })();
  assert.ok(Math.abs(p.x - want.x) < 0.1 && Math.abs(p.y - want.y) < 0.1);
  const wxml = read('pages/playkit/components/map-popup/index.wxml');
  assert.match(wxml, /<image class="mapv__img"[^>]*\/><view class="mapv__pulse mapv__pulse--\{\{info\.kind\}\}" wx:if="\{\{pulse\}\}" style="left:\{\{pulse\.x\}\}%;top:\{\{pulse\.y\}\}%" aria-hidden="true"><\/view>/);
  const css = read('pages/playkit/components/map-popup/index.wxss');
  assert.match(css, /animation: mpPulse calc\(1\.3s \* var\(--ms, 1\)\) linear infinite;/);
  assert.match(css, /@keyframes mpPulse \{ from \{ background-size: 42rpx 42rpx; opacity: 1; \} to \{ background-size: 127rpx 127rpx; opacity: 0; \} \}/);
  assert.match(css, /\.is-rm \.mapv__pulse \{ animation: none; \}/);
  assert.match(read('pages/playkit/components/map-popup/index.js'), /pulse: pct\(FM\.pinScreen\(L, MW, MH, r\.view, v\.si \+ 1\)\)/);
  assert.doesNotMatch(read('pages/roam/index.wxss'), /@keyframes r-go\b/, '换出来的关键帧名额:漫游页没人用的 r-go');
});

/* ---------- 底图与清单 ---------- */
test('T1 20 条官方路线的烘图清单:站点都在路线上、按顺序、都在图内,深 / 浅两张图按 id 命名', () => {
  const dir = path.join(ROOT, '../assets/xfer-20261207/maps');
  const files = fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f));
  assert.equal(files.length, 20);
  for (const f of files) {
    const id = f.replace('.json', ''); const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const L = RF.layoutFromManifest(m); assert.ok(L, id);
    assert.ok(L.stopPts.length >= 3, id);
    L.stopPts.forEach((s, i) => {
      assert.ok(Math.hypot(L.path[s.k].x - s.x, L.path[s.k].y - s.y) <= 1, id + ' stop ' + i + ' on path');
      assert.ok(s.x >= 0 && s.y >= 0 && s.x <= m.W && s.y <= m.H, id + ' stop ' + i + ' in image');
      if (i) assert.ok(s.k > L.stopPts[i - 1].k, id + ' stops in order');
    });
    assert.deepEqual([m.img.dark, m.img.light], [id + '-dark.jpg', id + '-light.jpg']);
  }
});

test('O22 深 / 浅底图按外观:20 个外观 × 配色与原型 PAL_LIGHT(mp.html:4578)一致', () => {
  const LC = require('../../pages/play/utils/look-colors.js');
  const PAL_LIGHT = { stardust: ['white'], paper: ['blue', 'red', 'yellow', 'white'], survival: ['white'], cyber: [] };
  let def; global.Component = (d) => { def = d; };
  for (const st of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) for (const pal of ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE']) {
    const c = LC.colorsFor({ style: st, palette: pal });
    const kind = LC.luminance(c.bg) > LC.luminance(c.ink) ? 'light' : 'dark';   // = play-fly _flyKind
    assert.equal(kind, PAL_LIGHT[st.toLowerCase()].includes(pal.toLowerCase()) ? 'light' : 'dark', st + '/' + pal);
  }
  assert.match(read('pages/play/utils/play-fly.js'), /_flyKind\(\) \{ const c = LC\.colorsFor\(this\._look\); return LC\.luminance\(c\.bg\) > LC\.luminance\(c\.ink\) \? 'light' : 'dark'; \}/);
  void def;
});

/* ---------- L6 章间路线的顶栏(lead 12-10 DevTools 帧 P0:路线盖住页面返回,玩家没有页内退路也没有标题) ---------- */
test('L6 章间路线:圆返回钮(→ 暂停确认,不直接退页)+「主题 · 第N章」整段都在、压在路线之上;开场飞越不出', () => {
  const page = read('pages/play/index.wxml');
  const fly = page.indexOf('<cy-route-fly id="routeFly"');
  const back = page.indexOf('<view class="play-back leg-back cyb cyb--at {{lookClass}}" wx:if="{{routeFly.show && routeFly.card.leg}}" style="top:{{chrome.backMid}}px" bindtap="openLeaveConfirm" aria-role="button" aria-label="返回" hover-class="cyb--on"');
  assert.ok(fly > 0 && back > fly, '同一颗标准返回钮(cyb、胶囊左侧同一位置),只在章间(card.leg)出');
  assert.match(page, /<text class="st-intro__top leg-top cyb-t" wx:if="\{\{routeFly\.show && routeFly\.card\.leg\}\}" style="top:\{\{chrome\.backMid\}\}px">\{\{routeFly\.card\.head\}\}<\/text>/, '标题同出发前顶栏(原型 .tophd__t)');
  assert.match(page, /<proto-pop class="\{\{lookClass\}\}" wx:if="\{\{leavePop\.show \|\| leavePop\.keep\}\}" style="position:relative;z-index:135"/, '暂停确认的宿主抬到路线之上(章间路线上点返回)');
  const css = read('pages/play/index.wxss');
  const z = (re) => Number((css.match(re) || [])[1]);
  const flyZ = Number((page.match(/<cy-route-fly id="routeFly" class="route-fly" style="z-index:(\d+)"/) || [])[1]);
  assert.ok(z(/\.play-back\.leg-back, \.st-intro__top\.leg-top\{ z-index:(\d+); \}/) > flyZ, '顶栏压在路线上');
  assert.ok(135 > z(/\.play-back\.leg-back, \.st-intro__top\.leg-top\{ z-index:(\d+); \}/), '暂停确认浮在路线与顶栏之上');
  const { openLeaveConfirm } = require('../../pages/play/utils/play-look.js').methods();
  for (const carol of [false, true]) {
    const calls = [];
    const host = { data: { carol }, _queueCarol: name => { calls.push(name); return true; }, setData: patch => calls.push(patch) };
    openLeaveConfirm.call(host);
    assert.deepEqual(calls, carol ? ['leave'] : [{ 'leavePop.show': true, 'leavePop.keep': true }]);
    if (carol) {
      host._queueCarol = () => false;
      openLeaveConfirm.call(host);
      assert.deepEqual(calls[1], { 'leavePop.show': true, 'leavePop.keep': true });
    }
  }
  // 标题 = 原型 S.g.name + ' · 第' + chapterNo(S.ci) + '章'
  assert.match(read('pages/play/utils/play-fly.js'), /head: \(this\.data\.topicName \|\| ''\) \+ ' · 第' \+ cn \+ '章'/);
  assert.doesNotMatch(read('pages/play/utils/play-fly.js').slice(0, read('pages/play/utils/play-fly.js').indexOf('onRouteFlyGo')), /head:/, '开场飞越的卡没有 head → 不出顶栏(原型开场只有跳过)');
});

/* ---------- O4c 关数收尾(lead 12-10 DevTools:卡上方停着「0 / 7 关」,一猫三主 / 迟到情书 / 旧物罢工 / 七封信) ---------- */
test('O4c 飞完关数停在 N / N,到终点 900ms 后淡出;卡一出来关数就不在了(动画、开场视频、15s 兜底三条路都一样)', async () => {
  const pins = LAYOUT.stopPts.length - 2;
  // KNOWN 11:读数按站数(站钉 + 终点站;stopPts[0] 就是第 1 站时再加 first),不再是「6 / 6 关」对「8 站」
  const N = pins + 1;
  const tl = RF.timeline(LAYOUT, { W: 390, H: 844 });
  assert.equal(tl.frameAt(tl.rideEnd).lvN, pins);
  assert.equal(tl.frameAt(tl.rideEnd + 899).lv.o, 1, '到终点后 900ms 内还在');
  assert.equal(tl.frameAt(tl.rideEnd + 1200).lv.o, 0, '然后淡出(.3s)');
  assert.ok(tl.rideEnd + 1200 < tl.cardAt, '卡出来之前已经淡完');
  assert.match(WXML, /<view class="m3lv \{\{lvOn \? 'on' : ''\}\}" wx:if="\{\{!leg && !vmode && !cardOn\}\}"/, '卡在位时不渲染关数');
  // 动画路:终帧
  const live = mountFly(); live.seek(live._tl.T_END);
  assert.equal(live.data.lvN, N); assert.equal(live.data.lvOn, false); assert.ok(live.data.cardOn);
  // 开场视频路:片子播完 → 卡浮上,底下的平面落在终帧(有相机、各站点亮、关数 N / N)
  let def; global.Component = (d) => { def = d; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {}, createVideoContext: () => ({ seek() {}, pause() {} }) };
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
  const v = { data: Object.assign({}, def.data, { layout: LAYOUT, img: '', kind: 'dark', glow: '#5AB8FF', card: { city: '', name: '', stats: [], chs: [] }, look: 'stardust', video: { srcs: ['a.mp4'], posters: [] } }), setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); }, createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; }, fields() { return { exec() {} }; } }; } }; }, triggerEvent() {} };
  Object.assign(v, def.methods); v._autoplay = false; v._sp = Promise.resolve({ bake: () => '' });
  def.lifetimes.attached.call(v); clearInterval(v._wd);
  assert.equal(v.data.cam, '', '片子在播:平面还没画');
  v.onVPlay(); v.onVEnd(); v._vClear();
  assert.equal(v.data.cardOn, true);
  assert.notEqual(v.data.cam, '', '卡浮上时平面有相机(终帧全线俯视)');
  assert.equal(v.data.lvN, N);
  assert.ok(v.data.pinState.every((x) => /on/.test(x)), '各站点亮');
  assert.equal(v.data.vmode, 'end'); assert.match(WXML, /<block wx:if="\{\{vmode === 'video'\}\}">/, '播完不再停在原生视频 / 首帧图上(片子首帧里烘着「0 / N 关」),露出终帧平面');
  assert.equal(v.data.cardPre, true, '卡片从入场起点(pre)浮上,终帧平面在底下'); assert.ok(varsOf(v.data.mvars)['--x0'], '标记有位置');
  // 跳过(点地图):原型 skipped → 骑行立即走完,关数写成 N / N,900ms 后淡出
  // perf 第二轮:跳过 = 收掉动画、直接落到终帧(读数 N / N、路线卡浮上)
  const sk = mountFly(); sk._begun = true; sk._ms = 1; sk._t0 = Date.now() - 1500; sk.onSkip();
  assert.equal(sk.data.lvN, N, '跳过后关数 = N / N'); assert.equal(sk.data.cardOn, true); assert.equal(sk.data.litMode, 'byd');
  // 减弱动效:直接终帧
  const rm = mountFly({ reducedMotion: true }); rm.play(); assert.equal(rm.data.lvN, N); assert.equal(rm.data.lvOn, false);
  // 15s 兜底:不再是 vars:''(没有相机的平面 + 「0 / N」),而是终帧
  const realSI = global.setInterval; let tick = null;
  global.setInterval = (fn) => { tick = fn; return 1; };
  try {
    const w = mountFly(); w._try = () => {};   // 模拟一直没起跑
    w.data.vars = ''; w.data.cam = ''; w.data.cardOn = false;
    for (let i = 0; i < 50; i++) tick();
    assert.equal(w.data.cardOn, true); assert.notEqual(w.data.cam, ''); assert.equal(w.data.lvN, N); assert.equal(w.data.lvOn, false);
  } finally { global.setInterval = realSI; }
});
