'use strict';
// 护照那四本和 film.js 直接跑在浏览器里：假的钟，真的 WebGL。ms.js、same.js 用。站名、照片都是编的
const BOOKS = { survival: require('../chengyinhub-xcx/pages/playrun/components/run-passport/survival.js'), paper: require('../chengyinhub-xcx/pages/playrun/components/run-passport/paper.js'), stardust: require('../chengyinhub-xcx/pages/playrun/components/run-passport/stardust.js'), cyber: require('../chengyinhub-xcx/pages/playrun/components/run-passport/city.js') };
const F = require('../chengyinhub-xcx/pages/playrun/components/run-passport/film.js');
const { fakeClock } = require('../chengyinhub-xcx/pages/playrun/core/clock.js');
const { passport } = require('../chengyinhub-xcx/pages/playrun/components/run-passport/model.js');
const { skin, rgb } = require('../chengyinhub-xcx/pages/playrun/skins/index.js');
const WHOLE = require('../contract/dice-run/samples.json')['圆满'];
const make = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
function photo(n) { const c = make(600, 450), x = c.getContext('2d'); let s = n * 77 + 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; x.fillStyle = n ? '#8a5' : '#58a'; x.fillRect(0, 0, 600, 450); for (let i = 0; i < 60; i += 1) { x.fillStyle = `rgba(${r() * 255 | 0},${r() * 255 | 0},${r() * 255 | 0},.5)`; x.beginPath(); x.arc(r() * 600, r() * 450, 10 + r() * 70, 0, 7); x.fill(); } return c; }
async function open(look, { sw = 390, sh = 844, dpr = 1.5, seen = false, still = false, warm = false } = {}) {
  const canvas = make(sw * dpr, sh * dpr), gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: false }), clock = fakeClock(16); document.body.appendChild(canvas); canvas.style.cssText = `display:block;width:${sw}px;height:${sh}px`;
  const nodes = ['甲站桥头', '乙处', '丙处的灯', '丁处', '戊处', '己处', '辛处', '庚站渡口'].map((name, i) => ({ name: `${i + 1} · ${name}`, latitude: 10 + i / 500, longitude: 20 + (i % 3) / 700, done: true, doneAt: 1000 * (i + 1), picUrl: i === 2 ? 'a.jpg' : '', imgUrl: i === 4 ? 'b.jpg' : '' })), s = skin(look, 'default');
  const trip = passport(WHOLE, { topicName: '最后一件失物', nodes }), opt = { gl, trip, photos: [photo(0), photo(1)], sw, sh, dpr, still, alive: () => true, ticket: seen ? null : { title: '最后一件失物', sub: '城市定向', tag: '已通关', image: photo(1) }, lamps: [s.acc, s.acc2].map((c) => rgb(c).map((v) => v / 255)), make, rest: () => Promise.resolve(), lap() {} };
  const book = await BOOKS[look].open(opt); let mute = false; for (const k of ['scene', 'shot', 'calm']) if (book[k]) { const f = book[k]; book[k] = (...a) => (mute ? undefined : f(...a)); } // 快进的时候不画
  const log = [], film = F.createFilm({ book, clock, stiff: look === 'cyber', still, seen, on: { frame() {}, button: (b) => log.push(b), title() {}, wallet() {}, feel() {}, done: () => log.push('done'), time() {} } });
  if (warm && F.warm) await F.warm(book, async () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return true; });
  film.run();
  const px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  // 一格：脚本几毫秒、连画完几毫秒
  const tick = () => { const a = performance.now(); clock.adv(16); const b = performance.now(); done(); return [b - a, performance.now() - a]; };
  const read = () => { const d = new Uint8Array(canvas.width * canvas.height * 4); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
  return { canvas, gl, clock, book, film, log, tick, read, run(ms) { mute = true; for (let t = 0; t < ms; t += 16) clock.adv(16); mute = false; }, until(b) { mute = true; for (let i = 0; i < 1200 && log[log.length - 1] !== b; i += 1) clock.adv(16); mute = false; if (log[log.length - 1] !== b) throw new Error(`等不到 ${b}`); } };
}
module.exports = { open };
