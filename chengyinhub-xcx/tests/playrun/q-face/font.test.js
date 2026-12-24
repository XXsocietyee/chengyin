'use strict'
// 画布上的毛笔字：真的 woff2（切到几个字）、真的 assets.js / fonts.js / pen.js，微信那几个接口照文档的样子给假的。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), zlib = require('node:zlib')
const RUN = path.resolve(__dirname, '../../../pages/playrun'), TINY = require('./tiny.json'), F = (k) => Buffer.from(TINY[k], 'base64'), W2 = F('woff2')
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), nap = (ms) => new Promise((r) => setTimeout(r, ms))
const BRUSH = '100px CyMaShan,STKaiti,serif'
/** 新开一次小程序。net：下载多久回来（毫秒），-1 是断网 */
function boot({ net = 0, unzip = true, disk = new Map(), native = true } = {}) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(RUN)) delete require.cache[k]
  require(path.join(RUN, 'skins/assets-manifest.js')).fonts.forEach((f) => { f.files[0].bytes = W2.length })
  const log = [], io = { net }
  const get = (p) => disk.get(p), F2 = {
    readFile: (o) => (get(o.filePath) ? o.success({ data: o.encoding ? get(o.filePath).toString('base64') : ab(get(o.filePath)) }) : o.fail()), mkdir: (o) => o.success(), unlink: (o) => { disk.delete(o.filePath); o.success() },
    copyFile: (o) => { disk.set(o.destPath, get(o.srcPath)); o.success() }, writeFile: (o) => { disk.set(o.filePath, Buffer.from(o.data)); o.success() },
  }
  if (unzip) F2.readCompressedFile = (o) => { assert.equal(o.compressionAlgorithm, 'br'); try { o.success({ data: ab(zlib.brotliDecompressSync(get(o.filePath))) }) } catch (e) { o.fail() } }
  global.getCurrentPages = () => [{ renderer: 'skyline' }]
  global.wx = { env: { USER_DATA_PATH: 'u' }, getFileSystemManager: () => F2, base64ToArrayBuffer: (s) => ab(Buffer.from(s, 'base64')), loadFontFace: (o) => { log.push(o.scopes.join()); if (native) o.success(); else o.fail() },
    downloadFile: (o) => { log.push('下载'); if (io.net < 0) { setTimeout(o.fail, 1); return } setTimeout(() => { disk.set('tmp', W2); o.success({ statusCode: 200, tempFilePath: 'tmp' }) }, io.net) } }
  return { io, log, disk, pen: require(path.join(RUN, 'components/q-kit/pen.js')), fonts: require(path.join(RUN, 'core/fonts.js')) }
}
const ctx = () => { const c = { log: [], measureText: (s) => ({ width: s.length * 10 }) }; ['beginPath', 'moveTo', 'quadraticCurveTo', 'closePath', 'fill', 'stroke'].forEach((k) => { c[k] = () => {} }); c.fill = () => c.log.push('描'); c.fillText = (t) => c.log.push(t + '|' + c.font); return c }
const draw = (pen, t = '铜铃') => { const c = ctx(); pen.fill(c, t, 0, 0, BRUSH); return c.log.filter((x) => x !== '描' || true) }

test('woff2 读出来的轮廓和同一份 TTF 一样，拼字的也一样', () => {
  const { pen } = boot(), W = require(path.join(RUN, 'core/woff2.js')), buf = ab(W2), h = W.head(buf), raw = ab(zlib.brotliDecompressSync(Buffer.from(buf, h.from, h.size)))
  assert.equal(raw.byteLength, h.sum); const rec = () => { const p = []; const c = ctx(); ['moveTo', 'quadraticCurveTo'].forEach((k) => { c[k] = (...a) => p.push(k, ...a) }); return [c, p] }
  const all = (add) => { pen.clear(); add(); return [...'铜铃怀表12Wa，'].map((x) => { const [c, p] = rec(); pen.fill(c, x, 0, 0, BRUSH); assert.ok(p.length > 6, x); return [pen.width(c, x, BRUSH), p] }) }
  assert.deepEqual(all(() => pen.add('CyMaShan', raw, { at: h.at, glyph: W.glyphs(raw, h.at.glyf) })), all(() => pen.add('CyMaShan', ab(F('ttf')))))
  assert.throws(() => W.head(new ArrayBuffer(64)), /woff2/)
})

test('下好就能描，只下一次；解压用的临时文件不留；第二次打开直接读手机里的', async () => {
  const a = boot(); assert.deepEqual(await a.fonts.loadFonts('stardust'), ['CyMaShan']); assert.deepEqual(draw(a.pen), ['描'])
  assert.deepEqual(a.log, ['下载', 'webview,skyline']); assert.ok(![...a.disk.keys()].some((k) => k.endsWith('.br')))
  const b = boot({ net: -1, disk: a.disk }); await b.fonts.loadFonts('stardust'); assert.deepEqual(draw(b.pen), ['描']); assert.deepEqual(b.log, ['webview,skyline'])
})

test('字体没到：先空着，不出别的字体；到了叫一次重排，然后是毛笔字', async () => {
  const a = boot({ net: 60 }); let again = 0; const n = a.fonts.hold('题一', 'stardust', () => { again += 1 })
  assert.deepEqual(draw(a.pen), []); assert.equal(a.pen.blank(), true); assert.equal(a.fonts.brush(), 'blank'); assert.equal(a.fonts.hold('题一', 'stardust', () => { again += 1 }), n)
  await nap(120); assert.equal(again, 1); assert.notEqual(a.fonts.hold('题一', 'stardust', () => {}), n); assert.deepEqual(draw(a.pen), ['描']); assert.equal(a.pen.blank(), false); assert.equal(a.fonts.brush(), '')
})

test('选字：画布上还没有字，只有候选字空着，到了也要重排', async () => {
  const a = boot({ net: 40 }); let again = 0; a.fonts.hold('选字', 'stardust', () => { again += 1 }); assert.equal(a.fonts.brush(), 'blank'); assert.equal(a.pen.blank(), true); await nap(100); assert.equal(again, 1); assert.equal(a.fonts.brush(), '')
})

test('没有字空着就不重排；别的字体写的字照常出', async () => {
  const a = boot({ net: 30 }); let again = 0; a.fonts.hold('题', 'stardust', () => { again += 1 }); const c = ctx(); a.pen.fill(c, '题面', 0, 0, '600 18px PingFang SC,sans-serif'); assert.equal(c.log.length, 1); assert.equal(a.pen.blank(), false)
  await nap(80); assert.equal(again, 0)
})

test('等满了还没到：用后面的手写体，这一题到了也不换；下一题用上；不再让每道题都等', async () => {
  const a = boot({ net: 2700 }); let again = 0; const t0 = Date.now(); a.fonts.hold('一', 'stardust', () => { again += 1 }); assert.deepEqual(draw(a.pen), [])
  while (!again && Date.now() - t0 < 4000) await nap(20)
  const took = Date.now() - t0; assert.ok(took >= a.fonts.WAIT - 20 && took < a.fonts.WAIT + 300, String(took)); assert.deepEqual(draw(a.pen), ['铜铃|100px STKaiti,serif']); assert.equal(a.fonts.brush(), 'sub')
  a.fonts.hold('二', 'stardust', () => { again += 9 }); assert.deepEqual(draw(a.pen), ['铜铃|100px STKaiti,serif'], '第二题不等')
  await nap(500); assert.ok(a.pen.has('CyMaShan')); assert.equal(again, 1); assert.deepEqual(draw(a.pen), ['铜铃|100px STKaiti,serif'], '到了也不半路换')
  a.fonts.hold('三', 'stardust', () => {}); assert.deepEqual(draw(a.pen), ['描'])
})

test('断网：不用等满，马上用后面的字体，能做题；网回来下一题再下', async () => {
  const a = boot({ net: -1, native: false }); let again = 0; a.fonts.hold('一', 'stardust', () => { again += 1 }); draw(a.pen); await nap(40); assert.equal(again, 1); assert.equal(a.pen.blank(), false); assert.equal(draw(a.pen).length, 1)
  a.io.net = 0; a.fonts.hold('二', 'stardust', () => {}); await nap(30); a.fonts.hold('三', 'stardust', () => {}); assert.deepEqual(draw(a.pen), ['描'])
})

test('老微信没有解压接口：照旧试网址，不等，也不空着', async () => {
  const a = boot({ unzip: false }); a.fonts.hold('一', 'stardust', () => assert.fail('不该重排')); assert.deepEqual(draw(a.pen), ['铜铃|' + BRUSH]); await a.fonts.loadFonts('stardust'); assert.ok(a.log.includes('native'))
})

test('字空着的时候手指按下、点按都不算', () => {
  const a = boot({ net: 500 }), { edge } = require(path.join(RUN, 'components/q-kit/touch.js')); let hit = 0
  const m = edge({ d() { hit += 1 }, m() {}, u() { hit += 1 }, c() {}, t() { hit += 1 } }, ['d', 'm', 'u', 'c'], ['t']), t = { identifier: 1, clientX: 100, clientY: 100 }, e = { timeStamp: 1, touches: [t], changedTouches: [t] }, self = {}
  a.fonts.hold('一', 'stardust', () => {}); draw(a.pen); m.d.call(self, e); m.u.call(self, e); m.t.call(self, e); assert.equal(hit, 0)
  a.pen.wait([]); m.d.call(self, e); m.t.call(self, e); assert.equal(hit, 2)
})
