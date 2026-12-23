const test = require('node:test');
const assert = require('node:assert/strict');
const ink = require('../../../pages/playrun/components/story-echo/ink.js');

const measure = (t, fs) => (t === ' ' ? 0.28 : /[ilt.,'!]/.test(t) ? 0.26 : 0.5) * fs;
const HEAD = '，。、；：！？）」』》】”’…—·,.;:!?)%';
const cn = (t) => Array.from(t).filter((c) => c.charCodeAt(0) > 0x2e7f && HEAD.indexOf(c) < 0 && '（「『《【'.indexOf(c) < 0).length;
const LONG = '抱上录音机，绕三公里的桥，赶在天亮以前把那句只录过一遍的话，亲手送回到她的窗台上。';
const CN = ['把门留着，等她自己来拿', '蹲下来，问它想不想留下', '在墨点旁边写上「阿蓬」', LONG, '她说：「放这儿吧。我每天都把它擦一遍。」', '等', '好。', '听得见，听得见，听得见！'];

test('断行：标点不在行首，左引号不在行尾，最后一行不剩一个字，不超宽，一个字不丢', () => {
  for (const text of CN) for (const fs of [16, 20, 26, 34, 40, 46]) for (const width of [254, 300, 317, 334]) {
    const l = ink.layout(measure, { text }, { fs, width }), at = text + ' ' + fs + ' ' + width + ' ' + l.lines.map((q) => q.text).join(' / ');
    assert.equal(l.lines.map((q) => q.text).join(''), text, at);
    l.lines.forEach((q, i) => {
      assert.ok(q.w <= width + 0.5, '超宽 ' + at);
      if (i) assert.ok(HEAD.indexOf(q.text[0]) < 0, '标点在行首 ' + at);
      assert.ok('（「『《【'.indexOf(q.text[q.text.length - 1]) < 0, '左引号在行尾 ' + at);
      assert.equal(q.y, i * l.lh);
    });
    if (l.lines.length > 1) assert.ok(cn(l.lines[l.lines.length - 1].text) > 1, '最后一行剩一个字 ' + at);
  }
});
test('断行：任意 1 到 40 字都守住同样的规矩', () => {
  const src = '窗外的河水慢慢亮起来录音机还在转阿蓬趴在门槛上听着脚步声谁也没有说话只有那盏灯';
  for (let n = 1; n <= 40; n++) for (let k = 0; k < 6; k++) {
    const cs = Array.from(src).slice(0, n);
    for (let i = 3 + k; i < cs.length - 1; i += 5 + k) cs[i] = '，。、！'[i % 4];
    const text = cs.join(''), l = ink.layout(measure, { text }, { fs: 26, width: 317 }), at = l.lines.map((q) => q.text).join(' / ');
    assert.equal(l.lines.map((q) => q.text).join(''), text);
    l.lines.forEach((q, i) => { assert.ok(q.w <= 317.5); if (i) assert.ok(HEAD.indexOf(q.text[0]) < 0, at); });
    if (l.lines.length > 1) assert.ok(cn(l.lines[l.lines.length - 1].text) > 1, at);
  }
});
test('断行：先在逗号、句号后面换；一句长过一行才硬断', () => {
  const L = (text, fs, width) => ink.layout(measure, { text }, { fs, width }).lines.map((q) => q.text);
  /* 这几句的断法和网页量出来的一样 */
  assert.deepEqual(L(CN[0], 26, 330), [CN[0]]);
  assert.deepEqual(L(CN[0], 40, 300), ['把门留着，', '等她自己来拿']);
  assert.deepEqual(L(CN[1], 40, 300), ['蹲下来，', '问它想不想留下']);
  assert.deepEqual(L(LONG.slice(0, -1), 26, 330), ['抱上录音机，', '绕三公里的桥，赶在天亮以', '前把那句只录过一遍的话，', '亲手送回到她的窗台上']);
  /* 每一小句都放得下一行时，只在标点后面断 */
  const text = '抱上录音机，绕三公里的桥，趁天还没亮，给她送过河去，顺便告诉她。';
  for (const [fs, width] of [[26, 330], [30, 254], [34, 316], [40, 300]]) L(text, fs, width).slice(0, -1).forEach((q) => assert.ok(/[，。]$/.test(q), fs + ' ' + q));
});
test('英文字距：格子按正文字体量，不按手写体量；纸本按楷体', () => {
  const seen = [], g = { set font(v) { this.f = v; seen.push(v); }, measureText() { return { width: /Rub/.test(this.f) ? 5 : 9 }; } };
  assert.equal(ink.measurer(g, 'Rub')('a', 26), 9);
  ink.measurer(g, 'Rub', 'paper')('a', 26);
  assert.ok(!/Rub/.test(seen.join()) && /PingFang/.test(seen[0]) && /WenKai/.test(seen[1]));
});
test('纯英文：不拆单词，行首没有空格', () => {
  const text = 'Leave the door open, and wait for her to come back';
  const l = ink.layout(measure, { text }, { fs: 26, width: 317 });
  assert.ok(l.lines.length > 1);
  assert.deepEqual(l.lines.map((q) => q.text.trim()).join(' ').split(/\s+/), text.split(' '));
  l.lines.forEach((q) => assert.ok(!/^\s/.test(q.text)));
  const w = ink.layout(measure, { text: 'Supercalifragilisticexpialidocious' }, { fs: 40, width: 200 });
  w.lines.forEach((q) => assert.ok(q.w <= 200.5));
  assert.equal(w.lines.map((q) => q.text).join(''), 'Supercalifragilisticexpialidocious');
});
test('空句、一个字', () => {
  assert.deepEqual(ink.layout(measure, { text: '' }, { fs: 26, width: 300 }).lines, []);
  assert.equal(ink.layout(measure, null, { fs: 26, width: 300 }).h, 0);
  const l = ink.layout(measure, { text: '等' }, { fs: 26, width: 300 });
  assert.equal(l.lines.length, 1);
  assert.ok(ink.cutAt(l) > 0 && ink.cutAt(l) < l.L);
});
test('当时断好的行：字号一样就照用，放不下或对不上就重排', () => {
  const said = { text: '蹲下来，问它想不想留下', fs: 26, lines: ['蹲下来，', '问它想不想留下'] };
  const L = (s, o) => ink.layout(measure, s, o).lines.map((q) => q.text);
  assert.deepEqual(L(said, { fs: 26, width: 317 }), said.lines);
  assert.ok(ink.layout(measure, said, { fs: 26, width: 120 }).lines.every((q) => q.w <= 120.5));
  assert.equal(L(Object.assign({}, said, { lines: ['别的话'] }), { fs: 26, width: 317 }).join(''), said.text);
});
test('fit：给出放得下的最大字号', () => {
  for (const text of CN) {
    const box = { width: 254, height: 122, max: 46, min: 16 }, fs = ink.fit(measure, { text }, box), l = ink.layout(measure, { text }, { fs, width: 254 });
    assert.ok(l.h <= 122 && l.w <= 254.5, text + fs);
    if (fs < 46) { const m = ink.layout(measure, { text }, { fs: fs + 1, width: 254 }); assert.ok(m.h > 122 || m.w > 254.5); }
  }
});
test('写到哪：只前进不后退，停过的地方更慢，没写完停在字与字之间', () => {
  const l = ink.layout(measure, { text: CN[0], dwell: '0090000000' }, { fs: 26, width: 317 });
  let last = -1;
  for (let p = 0; p <= 1.0001; p += 0.01) { const s = ink.reach(l, p); assert.ok(s >= last); last = s; }
  assert.equal(ink.reach(l, 0), 0);
  assert.equal(ink.reach(l, 1), l.L);
  const cells = l.lines.flatMap((q) => q.cells), cost = cells.map((c, i) => c.t - (i ? cells[i - 1].t : 0));
  assert.ok(Math.max(...cost) > cost[0] * 3);
  const cut = ink.cutAt(l);
  assert.ok(cells.some((c) => c.a === cut) && cut > l.L * 0.55 && cut < l.L * 0.9);
  assert.equal(ink.reach(l, 1, true), cut);
});

/* 记下每一次落笔的假画布 */
function fake() {
  const log = [], g = { save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, rect() {}, clip() { log.push(['clip']); }, fill() {}, stroke() {}, fillRect() {}, strokeText() {}, clearRect() {}, setTransform() {},
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), fillText(t) { log.push(['t', t, g.globalCompositeOperation]); } };
  return { g, log };
}
test('四种主题：写到 0 什么都没有；写完每个字都在；没写完的尾巴仍露出来', () => {
  const l = ink.layout(measure, { text: CN[0] }, { fs: 40, width: 300 }), has = (log) => Array.from(CN[0]).filter((c) => log.some((x) => x[1] === c)).length;
  for (const look of ['stardust', 'paper', 'survival', 'cyber', 'constructor', undefined]) for (const own of [true, false]) {
    let f = fake(); ink.paint(f.g, l, { look, pal: 'default', p: 0, own }); assert.equal(f.log.length, 0);
    f = fake(); ink.paint(f.g, l, { look, pal: 'default', p: 1, own }); assert.equal(has(f.log), 11);
    f = fake(); ink.paint(f.g, l, { look, pal: 'default', p: 0.5, own }); assert.ok(has(f.log) > 2 && has(f.log) < 11);
    f = fake(); ink.paint(f.g, l, { look, pal: 'default', p: 1, cut: true, own }); assert.equal(has(f.log), 11);
    if (!own) assert.ok(f.log.every((x) => x[2] !== 'destination-out'), '共用画布上不许擦');
  }
});
test('星尘写到一半有雾：刚写的字被雾盖着，早写的显出来了；写完、别的主题都没有', () => {
  const l = ink.layout(measure, { text: CN[0] }, { fs: 40, width: 300 });
  const shot = (o) => { const f = fake(), a = []; let mist = 0; f.g.globalAlpha = 1; f.g.save = () => a.push(f.g.globalAlpha); f.g.restore = () => { f.g.globalAlpha = a.pop(); }; f.g.quadraticCurveTo = () => { mist++; }; const lit = {}; f.g.fillText = (t) => { lit[t] = Math.max(lit[t] || 0, f.g.globalAlpha); }; ink.paint(f.g, l, Object.assign({ pal: 'default', own: true }, o)); return { mist, lit }; };
  const m = shot({ look: 'stardust', p: 0.6 }), on = Object.keys(m.lit);
  assert.ok(m.mist > 0 && m.lit['把'] > 0.8 && m.lit[on[on.length - 1]] < 0.1, JSON.stringify(m.lit));
  assert.ok(shot({ look: 'stardust', p: 0.6, own: false }).mist > 0);
  for (const o of [{ look: 'stardust', p: 1 }, { look: 'stardust' }, { look: 'stardust', p: 1, cut: true }, { look: 'paper', p: 0.6 }, { look: 'survival', p: 0.6 }]) { const r = shot(o); assert.equal(r.mist, 0); assert.ok(Object.values(r.lit).every((v) => v === 1)); }
});
test('配色：没写完的印刷字、写好的字，在二十套底色上都看得清', () => {
  const lum = (c) => { const q = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; };
  const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const pal of ['default', 'red', 'yellow', 'blue', 'white']) {
    const c = ink.tone(look, pal);
    assert.ok(con(c.k, c.bg) >= 4.5, look + pal);
    const h = (q) => [1, 3, 5].map((i) => parseInt(q.slice(i, i + 2), 16)), k = h(c.ink), g = h(c.bg);
    const tail = '#' + k.map((v, i) => Math.round(v * c.soft + g[i] * (1 - c.soft)).toString(16).padStart(2, '0')).join('');
    assert.ok(con(tail, c.bg) >= 4.5, '没写成的 ' + look + pal);
    if (look === 'cyber') assert.ok(con(c.neon, c.bg) >= 3, pal + con(c.neon, c.bg));
  }
  assert.equal(ink.tone('paper', 'red', { ink: '#123456', bg: 'nope' }).ink, '#123456');
});
