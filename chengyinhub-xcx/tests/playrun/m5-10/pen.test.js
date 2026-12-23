'use strict';
// node chengyinhub-xcx/tests/playrun/m5-10/pen.test.js
const assert = require('assert');
const pen = require('../../../pages/playrun/components/q-kit/pen.js');
let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };

/** 只有一个「口」字的小字体：外框一圈直线，里面一圈全是曲线点 */
function font() {
  const T = {}, be = (L) => { const b = Buffer.alloc(L.reduce((a, x) => a + x[0], 0)); let p = 0; L.forEach(([w, v]) => { if (w === 1) b.writeUInt8(v & 255, p); else if (w === 2) b.writeUInt16BE(v & 65535, p); else b.writeUInt32BE(v >>> 0, p); p += w; }); return b; }, s = (...v) => v.map((x) => [2, x]);
  T['OS/2'] = Buffer.alloc(96); T['OS/2'].writeInt16BE(880, 68); T['OS/2'].writeInt16BE(-120, 70);
  T.head = Buffer.alloc(54); T.head.writeUInt16BE(1000, 18); T.head.writeInt16BE(1, 50);
  T.hhea = Buffer.alloc(36); T.hhea.writeInt16BE(900, 4); T.hhea.writeInt16BE(-300, 6); T.hhea.writeUInt16BE(2, 34);
  T.hmtx = be(s(500, 0, 1000, 0));
  T.cmap = be([...s(0, 1, 3, 1), [4, 12], ...s(4, 32, 0, 4, 4, 1, 0, 0x53e3, 0xffff, 0, 0x53e3, 0xffff, (1 - 0x53e3) & 65535, 1, 0, 0)]);
  const g = be([...s(2, 0, 0, 800, 800, 3, 7, 0), ...[1, 1, 1, 1, 0, 0, 0, 0].map((f) => [1, f]), ...s(0, 0, 800, 0, -600, 0, 400, 0), ...s(0, 800, 0, -800, 200, 400, 0, -400)]);
  T.glyf = g; T.loca = be([[4, 0], [4, 0], [4, g.length]]);
  const k = Object.keys(T), out = [be([[4, 0x10000], ...s(k.length, 0, 0, 0)])]; let at = 12 + k.length * 16;
  k.forEach((name) => { out.push(Buffer.concat([Buffer.from(name), be([[4, 0], [4, at], [4, T[name].length]])])); at += T[name].length; });
  const b = Buffer.concat(out.concat(k.map((x) => T[x]))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const ctx = () => { const c = { log: [], font: '', textAlign: 'left', textBaseline: 'alphabetic', fillStyle: '#123', strokeStyle: '#456', lineWidth: 7, measureText: (s) => ({ width: 11 * s.length }) }; ['beginPath', 'moveTo', 'quadraticCurveTo', 'closePath', 'fill', 'stroke', 'fillText', 'strokeText'].forEach((k) => { c[k] = (...a) => c.log.push([k, ...a]); }); return c; };
const of = (c, k) => c.log.filter((x) => x[0] === k), F = '100px CyMaShan,serif';

t('字体没到：照旧用系统字写和量', () => { const c = ctx(); pen.fill(c, '口', 5, 6, F); assert.deepStrictEqual([c.font, c.log], [F, [['fillText', '口', 5, 6]]]); assert.strictEqual(pen.width(c, '口口', F), 22); });
pen.add('CyMaShan', font());
t('字体到了：描轮廓，两圈都闭上，不叫 fillText', () => { const c = ctx(); pen.fill(c, '口', 10, 100, F); assert.strictEqual(of(c, 'fillText').length, 0); assert.strictEqual(of(c, 'closePath').length, 2); assert.deepStrictEqual(of(c, 'moveTo')[0], ['moveTo', 10, 100]); assert.deepStrictEqual(of(c, 'quadraticCurveTo')[1], ['quadraticCurveTo', 90, 20, 90, 20]); assert.deepStrictEqual(of(c, 'moveTo')[1], ['moveTo', 50, 80]); });
t('居中、中线和浏览器一样算', () => { const c = ctx(); c.textAlign = 'center'; c.textBaseline = 'middle'; pen.fill(c, '口', 0, 0, F); const m = of(c, 'moveTo')[0]; assert.ok(Math.abs(m[1] + 50) < 1e-6 && Math.abs(m[2] - 38) < 1e-6, m.join()); });
t('没有的那个字只有它用系统字，位置接着排', () => { const c = ctx(); assert.strictEqual(pen.width(c, '口A口', F), 211); c.log = []; pen.fill(c, '口A口', 0, 0, F); assert.deepStrictEqual(of(c, 'fillText'), [['fillText', 'A', 100, 0]]); assert.strictEqual(of(c, 'moveTo')[2][1], 111); assert.strictEqual(c.textAlign, 'left'); });
t('粗体描一圈边，画笔原样还回去', () => { const c = ctx(); pen.fill(c, '口', 0, 0, `900 ${F}`); assert.strictEqual(of(c, 'stroke').length, 1); assert.deepStrictEqual([c.strokeStyle, c.lineWidth], ['#456', 7]); });
t('排在后面的手写体也认，前面的英文字体照旧管英文', () => { const c = ctx(); pen.fill(c, '口', 0, 0, '400 20px Palatino,CyMaShan'); assert.strictEqual(of(c, 'fillText').length, 0); });
t('不是 TTF 不收', () => { assert.throws(() => pen.add('X', new ArrayBuffer(64)), /TTF/); assert.ok(!pen.has('X')); });
(async () => {
  let hit = 0; const api = (code) => ({ downloadFile: (o) => { hit += 1; o.success({ statusCode: code, tempFilePath: 'a' }); }, getFileSystemManager: () => ({ readFile: (o) => o.success({ data: font() }) }) });
  pen.clear(); assert.strictEqual(await pen.load('CyMaShan', 'u', api(404)), false); assert.ok(!pen.has('CyMaShan'));
  assert.deepStrictEqual(await Promise.all([pen.load('CyMaShan', 'u', api(200)), pen.load('CyMaShan', 'u', api(200))]), [true, true]); assert.strictEqual(hit, 2); assert.ok(pen.has('CyMaShan')); n += 1; console.log('✓ 没下到能再下，下到了只下一次');
  console.log(n + ' 项全过');
})();
