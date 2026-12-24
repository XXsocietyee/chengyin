'use strict';
// 圆形句号自测：node chengyinhub-xcx/tests/playrun/m5-8/dot.test.js
// 把真的 index.js 放进一个假的小程序环境里跑：假画布记下每一笔，时间手动走。
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../../pages/playrun/components/q-dot');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const { kit: judge } = require('../m5/fake-judge.js');

/* ---------- 假的小程序 ---------- */
let T = 0;
Date.now = () => T;
let frames = [];
let made = [];
function fakeCanvas(w, h) {
  const cv = { width: w || 300, height: h || 150, log: [], node: true };
  const st = { font: '10px x' };
  cv.requestAnimationFrame = (fn) => { frames.push(fn); return fn; };
  cv.cancelAnimationFrame = (fn) => { frames = frames.filter((f) => f !== fn); };
  const num = (a) => (typeof a === 'number' ? Math.round(a * 100) / 100 : typeof a === 'string' ? a : '');
  cv.getContext = () => new Proxy(st, {
    get(o, k) {
      if (k === 'measureText') return (t) => ({ width: [...t].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.55 : 1), 0) * Number(/([\d.]+)px/.exec(o.font)[1]) });
      if (k === 'getTransform') return undefined;
      if (k === 'getImageData') return (x, y, a, b) => { const d = new Uint8ClampedArray(a * b * 4); d.fill(255, 0, a * 80); return { data: d }; };
      if (k === 'createImageData') return (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) });
      if (k in o) return o[k];
      return (...a) => { cv.log.push([k, ...a.map(num)].join(' ')); };
    },
    set(o, k, v) { o[k] = v; if (k !== 'font') cv.log.push(`${String(k)}=${num(v)}`); return true; },
  });
  made.push(cv);
  return cv;
}
let shots = 0;
global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => { shots += 1; o.success({ tempFilePath: `tmp://${shots}` }); } };
let def = null;
global.Component = (d) => { def = d; };
require(path.join(DIR, 'index.js'));

function mount(props) {
  const me = Object.assign({}, def.methods, { data: Object.assign({}, def.data), properties: {}, ev: [], cv: fakeCanvas() });
  Object.keys(def.properties).forEach((k) => { me.properties[k] = def.properties[k].value; });
  me.setData = (d, then) => { Object.assign(me.data, d); if (then) then(); };
  me.triggerEvent = (n, d) => { me.ev.push([n, d]); if (me.hook) me.hook(n, d); };
  me.createSelectorQuery = () => { const q = { select: () => q, fields: () => q, boundingClientRect: (fn) => { q.fn = () => fn({ left: 0, top: 0, width: 390, height: 844 }); return q; }, exec: (cb) => { if (q.fn) q.fn(); else cb([{ node: me.cv, width: 390, height: 844 }]); } }; return q; };
  me.selectComponent = () => ({ put(l, then) { me.words = l; then(); }, lift() { me.words = null; } });   // q-words
  me.set = (p) => { Object.assign(me.properties, p); def.observers[Object.keys(def.observers)[0]].call(me); };
  Object.assign(me.properties, props);
  def.lifetimes.attached.call(me);
  me.got = (n) => me.ev.filter((e) => e[0] === n).map((e) => e[1]);
  return me;
}
async function run(sec) {
  for (let i = 0; i < Math.round(sec * 60); i += 1) { T += 1000 / 60; const f = frames; frames = []; f.forEach((fn) => fn(T)); if (i % 20 === 0) await new Promise((r) => setImmediate(r)); }
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setImmediate(r));
}
const KIT = () => ({ type: 'qa', mode: 'pick', prompt: '哪一样，只有她认得？', attempts: 0, options: [{ id: 'b', t: '窗边的灯' }, { id: 'c', t: '半张船票' }, { id: 'a', t: '带子里的那句话' }, { id: 'd', t: '登记簿' }] });
const AREA = { w: 390, h: 844, top: 112, bottom: 810, dpr: 3 };

// 外壳的最小替身：收 answer 转成提交，手动放回执
function shell(over, kit) {
  const s = { kit: kit || KIT(), fail: 0, sent: [] };
  const look = (over && over.look) || 'stardust';
  const data = () => C.question(s.kit, look, { hints: s.hints });
  const rec = (x) => Object.assign(C.receipt(s.kit, data(), { fail: s.fail }), x);
  s.q = mount(Object.assign({ show: true, look, data: data(), area: AREA, phase: 'play', receipt: rec() }, over));
  s.q.hook = (n, d) => { if (n === 'answer') { s.sent.push(C.submit(data(), d.answer)); s.q.set({ phase: 'judging' }); } };
  s.back = (say) => { s.kit = judge(s.kit, s.sent[s.sent.length - 1].detail, { id: 'a' }); s.q.set({ data: data(), receipt: rec({ text: say || '' }), phase: s.kit.passed ? 'right' : 'wrong' }); };
  s.lose = () => { s.fail += 1; s.q.set({ receipt: rec(), phase: 'off' }); };
  s.hint = (t) => { s.hints = (s.hints || []).concat(t); s.q.set({ data: data() }); };
  const touch = (p) => ({ changedTouches: [{ identifier: 7, clientX: p[0], clientY: p[1] }] });
  s.drag = async (id, part, end) => {
    const g = s.q.scene.g;
    const o = g.o.find((x) => x.id === id);
    const n = Math.atan2(Math.sin(g.need(o) - g.rot.x), Math.cos(g.need(o) - g.rot.x));   // 从现在的位置算还差多少
    const a0 = o.a0 + g.rot.x;
    const at = (a) => [195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH];
    s.q.onDown(touch(at(a0)));
    for (let i = 1; i <= 20; i += 1) { s.q.onMove(touch(at(a0 + (n * (part || 1) * i) / 20))); await run(1 / 60); }
    if (end === 'cancel') s.q.onCancel(); else s.q.onUp(touch([0, 0]));
  };
  s.tap = (id) => { const k = s.q.data.keys.find((x) => s.q.scene.g.o[x.i].id === id); s.q.onTap({ currentTarget: { dataset: { i: k.i } } }); };
  s.close = () => { def.lifetimes.detached.call(s.q); };
  return s;
}

const tests = {
  async 从打开到答对() {
    const s = shell();
    await run(1.5);
    assert.ok(s.q.words, '停下来以后换成普通文字');
    await s.drag('a');
    await run(2);
    assert.deepStrictEqual(s.sent, [{ via: 'kit', action: 'submit', detail: { mode: 'pick', index: 2, optionId: 'a' } }]);
    assert.strictEqual(s.q.got('settle').length, 0);
    s.back();
    await run(4);
    const [e] = s.q.got('settle');
    assert.ok(/^tmp:/.test(e.image) && e.at.w === 390 && e.at.h > 90);
    assert.deepStrictEqual(s.q.got('busy').map((x) => x.on), [true, false]);
    assert.deepStrictEqual(s.q.got('tone').map((x) => x.dark), [false, true, true]);
    ['touch', 'snap', 'right'].forEach((f) => assert.ok(s.q.got('feel').some((x) => x.name === f), f));
    const n = frames.length; await run(0.2); assert.ok(n <= 1 && frames.length === 0, '演完停帧');
    s.close();
  },
  async 错了那个圆退场剩下的重新围() {
    const s = shell();
    await run(1.5); await s.drag('c'); await run(2); s.back('这个谁都认得。'); await run(2.5);
    assert.strictEqual(s.q.got('settle').length, 1);
    assert.ok(!('at' in s.q.got('settle')[0]));
    assert.deepStrictEqual(s.q.data.keys.map((k) => k.t), ['窗边的灯', '带子里的那句话', '登记簿']);
    assert.ok(s.q.words.some((l) => l.t === '这个谁都认得'), '末尾的句号由圆来当');
    await s.drag('a'); await run(2); s.back(); await run(4);
    assert.strictEqual(s.q.got('settle').length, 2);
    s.close();
  },
  async 撤回和被打断都不作答() {
    const s = shell();
    await run(1.5); await s.drag('a', 0.6); await run(1.5); await s.drag('a', 1, 'cancel'); await run(1.5);
    assert.strictEqual(s.sent.length, 0);
    assert.ok(Math.abs(s.q.scene.g.rot.x) < 0.01, '回到原位');
    s.close();
  },
  async 等结果时怎么点都不再发() {
    const s = shell();
    await run(1.5); await s.drag('a'); await run(0.3);
    await s.drag('b'); s.q.onTap({ currentTarget: { dataset: { i: 0 } } }); await run(1); await s.drag('d'); await run(0.5);
    assert.strictEqual(s.sent.length, 1);
    s.close();
  },
  async 回执到之前对错逐笔一样() {
    const logs = [];
    for (const say of ['a', 'c']) {
      const s = shell({}, Object.assign(KIT(), { options: ['带子', '窗灯', '船票', '名簿'].map((t, i) => ({ id: say === 'a' ? 'abcd'[i] : 'xyzw'[i], t })) }));
      await run(1.5); s.q.cv.log = []; await s.drag(say === 'a' ? 'a' : 'x'); await run(3);
      logs.push(s.q.cv.log.join('\n')); s.close();
    }
    assert.ok(logs[0].length > 5000 && logs[0] === logs[1]);
  },
  async 断网后原样再交() {
    const s = shell();
    await run(1.5); await s.drag('a'); await run(2); s.lose(); await run(1);
    assert.ok(s.q.scene.g.lost && s.q.data.keys.find((k) => k.on).t === '带子里的那句话');
    s.tap('a'); await run(2); s.lose(); await run(1); await s.drag('a', 1); await run(2);
    assert.strictEqual(s.sent.length, 3);
    assert.ok(s.sent.every((x) => JSON.stringify(x) === JSON.stringify(s.sent[0])));
    s.back(); await run(4); assert.strictEqual(s.q.got('settle').length, 1);
    s.close();
  },
  async 没交上以后可以换一个() {
    const s = shell();
    await run(1.5); await s.drag('c'); await run(2); s.lose(); await run(1); await s.drag('a'); await run(2);
    assert.deepStrictEqual(s.sent.map((x) => x.detail.optionId), ['c', 'a']);
    s.close();
  },
  async 超时回到能动也算没交上() {
    const s = shell();
    await run(1.5); await s.drag('a'); await run(2); s.q.set({ phase: 'play' }); await run(1);
    assert.ok(s.q.scene.g.lost); s.tap('a'); await run(1); assert.strictEqual(s.sent.length, 2);
    s.close();
  },
  async 只点按钮也能做完() {
    const s = shell();
    await run(1.5); s.tap('c'); await run(2); assert.strictEqual(s.sent.length, 1, '读屏按一下就选'); s.back('不是。'); await run(2.5); s.tap('a'); await run(2); s.back(); await run(4);
    assert.deepStrictEqual(s.sent.map((x) => x.detail.optionId), ['c', 'a']);
    assert.strictEqual(s.q.got('settle').length, 2);
    s.close();
  },
  async 示范不作答手一碰就停() {   // 没碰过之前，叫了以后等 1.03 秒才动（见 cmp-dot/diff.md）
    const s = shell();
    await run(3.4); assert.ok(s.q.demo()); await run(1.6); assert.ok(Math.abs(s.q.scene.g.rot.x) > 0.1);
    await s.drag('b', 0.3); assert.strictEqual(s.q.scene.g.show, null); await run(2);
    s.q.demo(); let most = 0; for (let i = 0; i < 20; i += 1) { await run(0.05); most = Math.max(most, Math.abs(s.q.scene.g.rot.x)); }
    assert.ok(most > 0.25 && most < 0.5, `只晃一截，不转到底：${most}`); await run(2); assert.strictEqual(s.q.scene.g.show, null);
    assert.strictEqual(s.sent.length, 0);
    s.close();
  },
  async 减弱动态事件一个不少() {
    const s = shell({ reduced: true });
    await run(0.1); await s.drag('c'); await run(0.1); s.back('不是。'); await run(0.1); await s.drag('a'); await run(0.1); s.back(); await run(0.2);
    assert.strictEqual(s.sent.length, 2);
    assert.strictEqual(s.q.got('settle').length, 2);
    assert.ok(s.q.got('settle')[1].image);
    assert.ok(!s.q.demo());
    s.close();
  },
  async 重进答对的题直接是完成的样子() {
    const s = shell({}, Object.assign(KIT(), { passed: true, attempts: 2, lastOptionId: 'a' }));
    s.q.skip(); await run(0.3);
    assert.strictEqual(s.q.got('settle').length, 1);
    assert.ok(s.q.got('settle')[0].image);
    s.close();
  },
  async 重进答错过的少一个() {
    const s = shell({}, Object.assign(KIT(), { attempts: 1, lastOptionId: 'c' }));
    await run(1.5); assert.strictEqual(s.q.data.keys.length, 3); assert.strictEqual(s.q.got('settle').length, 0); s.close();
  },
  async 同样的数据再给一遍不重演() {
    const s = shell();
    await run(1.5); await s.drag('c'); await run(2); s.back('不是。'); await run(2.5);
    const g = s.q.scene.g; const t = g.lt; for (let i = 0; i < 3; i += 1) s.q.set({ data: JSON.parse(JSON.stringify(s.q.properties.data)), receipt: Object.assign({}, s.q.properties.receipt) });
    await run(0.5); assert.ok(s.q.scene.g === g && g.lt === t && s.q.got('settle').length === 1); s.close();
  },
  async 提示写在标题下面() {
    const s = shell(); await run(1.5); s.hint('是听的，不是看的'); await run(1.5);
    assert.ok(s.q.words.some((l) => l.t.includes('是听的'))); s.close();
  },
  async 没有对错的题选了就算() {
    const s = shell({}, Object.assign(KIT(), { judge: false })); await run(1.5); await s.drag('b'); await run(1);
    s.q.set({ receipt: Object.assign({}, s.q.properties.receipt, { seq: 1, ok: true, all: true, pick: 'b' }), phase: 'right' }); await run(5);
    assert.ok(s.q.got('settle')[0].image); s.close();
  },
  async 画布不超过屏幕_连开连关30次不涨() {
    made = [];
    for (let i = 0; i < 30; i += 1) { const s = shell({ look: i % 2 ? 'survival' : 'stardust' }); await run(0.2); assert.ok(s.q.cv.width <= 780 && s.q.cv.height <= 1688); s.close(); assert.strictEqual(frames.length, 0); }
    assert.ok(made.every((c) => c.width <= 1 && c.height <= 1), '画布和贴图都放掉');
  },
  async 二到六个圆最长的字都在圆里() {
    const long = '一二三四五六七八九十'.repeat(4).slice(0, 32);
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932]]) for (let n = 2; n <= 6; n += 1) {
      const kit = Object.assign(KIT(), { prompt: '题'.repeat(120), options: Array.from({ length: n }, (_, i) => ({ id: `o${i}`, t: long })) });
      const s = shell({ area: { w, h, top: 100, bottom: h - 20, dpr: 2 } }, kit); await run(1.5);
      const g = s.q.scene.g;
      assert.ok(g.top + g.lay.q.h <= g.hy1 + 1, `${w} ${n} 题面压到圆`);
      g.o.forEach((q) => { assert.ok(Math.hypot(Math.max(...q.f.L.map((l) => l[1])) / 2, 0) <= g.r && q.f.h / 2 <= g.r, `${w} ${n} 字出圆`); assert.strictEqual(q.f.L.map((l) => l[0]).join(''), long); });
      s.q.data.keys.forEach((k) => assert.ok(k.d >= 44));
      s.close();
    }
  },
  不写死宠物_不碰wx_够小() {
    const files = ['index.js', 'index.wxml', 'index.wxss', 'pet.js', 'engine/type.js', 'engine/model.js', 'engine/draw.js', 'engine/scene.js'];
    const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(DIR, f), 'utf8')]));
    Object.entries(src).forEach(([f, t]) => { assert.ok(!/阿蓬|豆芽|咕嘟|麻薯|绵绵|示例文字/.test(t), f); if (f.startsWith('engine')) assert.ok(!/\bwx\.|document\.|window\./.test(t), f); });
    console.log(`     ${files.length} 个文件 ${Math.round(Object.values(src).join('').length / 1024)} K 字（没压缩）`);
  },
};

(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { frames = []; try { await fn(); console.log(`过   ${name}`); } catch (e) { bad += 1; console.log(`没过 ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); } }
  console.log(bad ? `${bad} 项没过` : `全过，${Object.keys(tests).length} 项`);
  process.exitCode = bad ? 1 : 0;
})();
