
/* ================= v15 · performance + one motion language ================= */
/* one spring, used everywhere: sampled into CSS linear() so CSS, WAAPI and canvas share the same physics */
function springCurve(k, c, n = 44) { let x = 0, v = 0, t = 0; const dt = 1 / 240, xs = []; while (t < 2.5) { v += (k * (1 - x) - c * v) * dt; x += v * dt; t += dt; xs.push(x); if (t > .25 && Math.abs(1 - x) < .0015 && Math.abs(v) < .02) break; }
  const step = Math.max(1, Math.floor(xs.length / n)), pts = []; for (let i = 0; i < xs.length; i += step) pts.push(+xs[i].toFixed(3)); pts.push(1); return { css: `linear(0, ${pts.join(", ")})`, ms: Math.round(t * 1000) }; }
try { if (window.CSS && CSS.supports("transition-timing-function", "linear(0, 0.5, 1)")) { const B = springCurve(260, 19), S = springCurve(420, 38), R = document.documentElement.style;
  Object.assign(EZ, { bouncy: B.css, bouncyMs: B.ms, snappy: S.css, snappyMs: S.ms }); R.setProperty("--ease-bouncy", B.css); R.setProperty("--dur-bouncy", B.ms + "ms"); R.setProperty("--ease-snappy", S.css); R.setProperty("--dur-snappy", S.ms + "ms"); } } catch (e) {}

/* thumbnails: pins draw a 96 px pre-cropped tile instead of scaling a 420 px photo every frame */
const THC = new Map(), _imgOf15 = imgOf; imgOf = url => { if (!url) return null; const c0 = THC.get(url); if (c0) return c0; const im = _imgOf15(url); if (!im) return null;
  const S = 96, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"); if (!x || !x.drawImage) return im; const sw = im.naturalWidth, sh = im.naturalHeight, m = Math.min(sw, sh); try { x.drawImage(im, (sw - m) / 2, (sh - m) / 2, m, m, 0, 0, S, S); } catch (e) { return im; } THC.set(url, c); return c; };

/* still camera → reuse the last base map instead of redrawing ~2,000 roads and ~2,900 buildings */
const BC = { cv: document.createElement("canvas"), key: "", prev: "" }, _drawBase15 = drawBase;
drawBase = function (extra) { const t = performance.now(), inkBusy = G.shops.some(s => s.owner !== "house" && (t - (s.inkT0 || -1e9) < 1800 || (s.flashT && t - s.flashT < 900)));
  const key = `${cam.x.toFixed(2)},${cam.y.toFixed(2)},${cam.z.toFixed(4)},${CAMX.p.toFixed(4)},${CAMX.b.toFixed(4)},${CAMX.cy.toFixed(4)},${cv.width}x${cv.height}|` + G.shops.map(s => s.owner + (weathered(s) ? 1 : 0)).join("");
  if (key === BC.key && !inkBusy) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(BC.cv, 0, 0); PERF.cached = true; return; }
  PERF.cached = false; _drawBase15(extra);
  if (key === BC.prev && !inkBusy) { if (BC.cv.width !== cv.width || BC.cv.height !== cv.height) { BC.cv.width = cv.width; BC.cv.height = cv.height; } const b = BC.cv.getContext("2d"); if (b) { b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, cv.width, cv.height); b.drawImage(cv, 0, 0); BC.key = key; } }
  BC.prev = key; };

/* adaptive resolution: drop the canvas pixel ratio while frames are slow, restore it when there is headroom */
let DPRCAP = 2; mapFit = function (el) { cv = el; DPR = Math.min(DPRCAP, devicePixelRatio || 1); CW = cv.clientWidth || 393; CH = cv.clientHeight || 852; if (cv.width !== Math.round(CW * DPR) || cv.height !== Math.round(CH * DPR)) { cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR); BC.key = BC.prev = ""; } ctx = cv.getContext("2d"); };
Object.assign(PERF, { work: 4, gap: 16.7, slow: 0, fast: 0, lastT: 0, shown: false });
const _loop15 = loop2; loop2 = function (t) { const t0 = performance.now(); if (PERF.lastT) PERF.gap += (t - PERF.lastT - PERF.gap) * .08; PERF.lastT = t; _loop15(t); const w = performance.now() - t0; PERF.work += (w - PERF.work) * .08;
  if (PERF.work > 12) { if (++PERF.slow > 45 && DPRCAP > 1.25) { DPRCAP -= .25; PERF.slow = 0; } } else PERF.slow = 0;
  if (PERF.work < 5 && DPRCAP < 2) { if (++PERF.fast > 180) { DPRCAP += .25; PERF.fast = 0; } } else PERF.fast = 0; };
setInterval(() => { const txt = `${Math.round(1000 / Math.max(1, PERF.gap))} fps · ${PERF.work.toFixed(1)} ms/frame · DPR ${DPR} · ${PERF.cached ? "map cached" : PERF.calls < 0 ? "flat map" : PERF.calls + " draw calls"}`; const a = $("#perf"); if (a) a.textContent = txt; const o = $("#fpsov"); if (o) o.textContent = txt; }, 500);
window.addEventListener("click", e => { const b = e.target.closest("[data-p='fps']"); if (!b) return; e.stopImmediatePropagation(); const o = $("#fpsov"); if (o) o.remove(); else { const d = document.createElement("div"); d.id = "fpsov"; $("#phone").appendChild(d); } }, true);
/* pin shadow: blurred once into a sprite, instead of a live shadowBlur on every pin every frame */
let SHS = null; function shSprite() { if (SHS) return SHS; const c = document.createElement("canvas"); c.width = 50; c.height = 53; const x = c.getContext("2d"); if (x) { x.shadowColor = "rgba(0,0,0,.30)"; x.shadowBlur = 8; x.shadowOffsetY = 3; x.fillStyle = "#fff"; x.beginPath(); if (x.roundRect) x.roundRect(10, 7, 30, 30, 7); else x.rect(10, 7, 30, 30); x.fill(); x.shadowColor = "transparent"; x.globalCompositeOperation = "destination-out"; x.beginPath(); if (x.roundRect) x.roundRect(10, 7, 30, 30, 7); else x.rect(10, 7, 30, 30); x.fill(); } return SHS = c; }
