/* ================= 迷雾 Mist · prototype v2 =================
   The game is your route: narrow fog, loops that clear what they enclose, streets you complete, riddles to work out.
   Its own game: no ownership, coins, dice or rivals. Every action answers back (sparks, sweeps, stamps, floods). */
const mapEl = document.getElementById("map"), ui = $("#ui"), ov = $("#ov"), phone = $("#phone");
const lerp = (a, b, t) => a + (b - a) * t, rnd = (() => { let s = 20261205; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
const fmtM = m => m < 1000 ? `${Math.max(5, Math.round(m / 5) * 5)} 米` : `${(m / 1000).toFixed(1)} 公里`;
const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const easeOut = q => 1 - Math.pow(1 - q, 3), backOut = q => { const c = 1.9; return 1 + (c + 1) * Math.pow(q - 1, 3) + c * Math.pow(q - 1, 2); };

/* ---------- constants (metres; playtest time runs fast) */
const BAND_M = 20, STEP_M = 6, WALK_R = 15, SEE_M = 45, CHECK_M = 130, PICK_M = 26, GLOW_M = 170, MAX_GLOWS = 5, SPEED = 24, END_HOLD_MS = 3000, FOG_ALPHA = .8, STILL_S = 3.5, LOOP_MIN = 2800, LOOP_BACK = 26;
const START = { x: 846, y: 1012 };
const DIST = [["武康路", [333, 1327]], ["安福路", [714, 387]], ["湖南路", [810, 995]], ["东平路", [1429, 995]], ["衡山路", [1238, 1603]], ["淮海中路", [1714, 276]]];
const TIERS = [[10, "初见"], [35, "熟客"], [60, "点亮"], [90, "通透"]];
const CATCN = { Landmark: "地标", Cafe: "咖啡", Food: "餐厅", Bar: "酒吧", Books: "书店", Bakery: "烘焙", Park: "公园", Lane: "里弄", Shop: "小店" };
const CATC = { 餐厅: "#FF9F0A", 咖啡: "#AC8E68", 烘焙: "#FF8FA3", 酒吧: "#BF5AF2", 书店: "#0A84FF", 小店: "#64D2FF", 地标: "#5E5CE6", 公园: "#30D158", 里弄: "#FF453A" };
const KIND = { 店猫: ["#FF9F0A", "趴在收银台上，看了你一眼，又睡了。", "它认得常来的人。你还不算。"], 门牌: ["#0A84FF", "蓝底白字，边角的漆掉了一块。", "这个号码在这条街上住了几十年。"], 梧桐叶: ["#30D158", "巴掌大，叶柄还是绿的。", "这条街的树是一九二几年种下的。"],
  井盖: ["#8E8E93", "花纹被鞋底磨得发亮。", "上面的字是繁体的。"], 邮筒: ["#2E9E5B", "投信口还开着，下午四点取信。", "很久没人往里投东西了。"], 老窗: ["#AC8E68", "木框，铁插销，窗台上一盆葱。", "傍晚这扇窗会亮灯。"], 单车: ["#64D2FF", "靠在墙上，车铃是坏的。", "车筐里有一袋没拿走的橘子。"] };
const SIGN_C = "#5E5CE6", GOLD = "#FFD60A";
const ink = c => { const n = parseInt(c.slice(1), 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255 > .62 ? "#000" : "#fff"; };
const rgb = c => { const n = parseInt(c.slice(1), 16); return `${n >> 16},${n >> 8 & 255},${n & 255}`; };
const districtOf = p => { let b = 0, bd = 1e18; DIST.forEach(([, c], i) => { const d = (c[0] - p.x) ** 2 + (c[1] - p.y) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };

/* ---------- streets: sampled every ~12 m; a street is all ways that share a name */
const SAMP = [], SGRID = new Map(), STREETS = new Map(), GC = 40;
ROADS.forEach(r => { for (let i = 0; i + 3 < r.f.length; i += 2) { const L = Math.hypot(r.f[i + 2] - r.f[i], r.f[i + 3] - r.f[i + 1]), n = Math.max(1, Math.round(L / 12));
  for (let k = 0; k < n; k++) { const x = lerp(r.f[i], r.f[i + 2], (k + .5) / n), y = lerp(r.f[i + 1], r.f[i + 3], (k + .5) / n); if (x < 0 || y < 0 || x > MAP.W || y > MAP.H) continue; const id = SAMP.length; SAMP.push({ x, y, st: r.name || "", d: districtOf({ x, y }) });
    const key = Math.floor(x / GC) + "," + Math.floor(y / GC); if (!SGRID.has(key)) SGRID.set(key, []); SGRID.get(key).push(id); if (r.name) { if (!STREETS.has(r.name)) STREETS.set(r.name, { name: r.name, ids: [], w: 0, done: false }); STREETS.get(r.name).ids.push(id); } } } });
for (const [k, s] of STREETS) if (s.ids.length < 9) STREETS.delete(k);
const DTOT = DIST.map((_, i) => SAMP.filter(s => s.d === i).length);
const roadPts = GRAPH.pts.filter((_, i) => GRAPH.adj[i].length);
const DEADENDS = GRAPH.pts.filter((p, i) => GRAPH.adj[i].length === 1 && p.x > 60 && p.y > 60 && p.x < MAP.W - 60 && p.y < MAP.H - 60);
const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
const polyArea = poly => { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j].x * poly[i].y - poly[i].x * poly[j].y; return Math.abs(a) / 2; };

/* ---------- stickers and line icons */
const GLY = { 店猫: `<circle cx="24" cy="27" r="11"/><path d="M14 20l-1-9 8 5M34 20l1-9-8 5"/><circle cx="20" cy="26" r="1.6" fill="currentColor"/><circle cx="28" cy="26" r="1.6" fill="currentColor"/><path d="M22 31q2 2 4 0"/>`,
  门牌: `<rect x="9" y="14" width="30" height="20" rx="4"/><path d="M17 21v7M22 21h6l-4 7M31 21v7"/>`, 梧桐叶: `<path d="M24 40V24M24 24c-9 1-14-4-14-11 5 0 8 2 10 5 0-5 2-8 4-10 2 2 4 5 4 10 2-3 5-5 10-5 0 7-5 12-14 11z"/>`,
  井盖: `<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="8"/><path d="M24 9v6M24 33v6M9 24h6M33 24h6"/>`, 邮筒: `<rect x="14" y="9" width="20" height="26" rx="6"/><path d="M19 17h10M24 35v6M18 41h12"/>`,
  路牌: `<rect x="8" y="11" width="32" height="14" rx="3"/><path d="M24 25v16M15 18h18"/>`, 老窗: `<rect x="12" y="9" width="24" height="30" rx="3"/><path d="M24 9v30M12 24h24"/>`, 单车: `<circle cx="14" cy="30" r="7"/><circle cx="34" cy="30" r="7"/><path d="M14 30l7-13h9l4 13M21 17l5 13M19 17h4M30 17l2-4h3"/>`,
  信: `<path d="M24 8l4 11 11 1-9 7 3 12-9-7-9 7 3-12-9-7 11-1z"/>`, 灯: `<path d="M18 13h12M19 13c-5 4-5 16 0 21h10c5-5 5-17 0-21M24 8v5M22 34v5h4v-5"/>`, 店: `<path d="M24 41s-12-10-12-20a12 12 0 0 1 24 0c0 10-12 20-12 20z"/><circle cx="24" cy="21" r="4.500"/>`,
  谜: `<path d="M17 19a7 7 0 1 1 10 6c-2 1-3 3-3 5M24 37h.01"/>`, 圈: `<path d="M12 30c-3-9 4-18 13-18s15 8 11 16-13 9-18 6"/><path d="M14 36l-2-6 6-1"/>` };
const stickerSVG = (kind, col, px = 64) => `<svg class="stk" width="${px}" height="${px}" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#F5F5F7"/><circle cx="24" cy="24" r="20.500" fill="${col}"/><g fill="none" stroke="${ink(col)}" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round" color="${ink(col)}">${GLY[kind] || GLY.店}</g></svg>`;
const sfp = { x: `<path d="M6 6l12 12M18 6L6 18"/>`, chev: `<path d="M9 5l7 7-7 7"/>`, check: `<path d="M5 12.500l4.500 4.500L19 7"/>`, bag: `<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>`,
  walk: `<circle cx="13" cy="4.500" r="1.800"/><path d="M9 21l2.500-6-2-3 1-4 3 .5 2 3 3 1M10.500 8l-3 2-1 3M13.500 15l2 2.500.5 3.500"/>`, lamp: `<path d="M9 6.500h6M9.500 6.500c-2.500 2-2.500 8 0 10.500h5c2.500-2.500 2.500-8.500 0-10.500M12 4v2.500M11 17v2.500h2V17"/>`,
  person2: `<circle cx="8" cy="8" r="3.200"/><path d="M2 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.600"/><path d="M16 14.200a5 5 0 0 1 6 4.800"/>`, book: `<path d="M4 5h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v14h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4zM12 6v14"/>`,
  gear: `<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>`, help: `<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 1-1 1.700M12 17h.01"/>`,
  arrow: `<path d="M12 20V5M6 11l6-6 6 6"/>`, share: `<path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/>`, loop: `<path d="M6 15c-1.500-4.500 2-9 6.500-9s7.500 4 5.500 8-6.500 4.500-9 3"/><path d="M7 18l-1-3 3-.5"/>`, bulb: `<path d="M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.300 1 2.100h5c0-.8.4-1.600 1-2.100A6 6 0 0 0 12 3z"/>` };
const sf = (n, px = 20, w = 1.9) => `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sfp[n] || ""}</svg>`;
const CAT = `<svg width="100%" height="100%" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#2C2C2E"/><path d="M12 30V14l8 6h8l8-6v16a12 12 0 0 1-24 0z" fill="#F5F5F7"/><circle cx="19" cy="28" r="2" fill="#1C1C1E"/><circle cx="29" cy="28" r="2" fill="#1C1C1E"/><path d="M22 33q2 2 4 0" stroke="#1C1C1E" stroke-width="1.600" fill="none" stroke-linecap="round"/></svg>`;
const photoOf = p => { const pool = PH[p.name] || PH[p.cat] || PH.小店 || []; return pool.length ? pool[Math.abs(Math.round(p.x + p.y)) % pool.length] : ""; };
const colOf = f => f.t === "店" ? CATC[f.cat] || "#8E8E93" : f.t === "信" ? "#BF5AF2" : f.t === "灯" ? GOLD : f.t === "路" ? SIGN_C : f.t === "谜" ? "#F5F5F7" : KIND[f.kind][0];

/* ---------- world */
let G;
function makeWorld() { const finds = [];
  MAP.pois.forEach((p, i) => finds.push({ id: "p" + i, t: "店", kind: "店", name: p.name, cat: CATCN[p.cat] || "小店", x: p.x, y: p.y, seen: false, checked: false }));
  const kinds = Object.keys(KIND); let n = 0;
  for (let i = 0; i < 600 && n < 60; i++) { const q = roadPts[Math.floor(rnd() * roadPts.length)], x = q.x + (rnd() - .5) * 14, y = q.y + (rnd() - .5) * 14; if (x < 40 || y < 40 || x > MAP.W - 40 || y > MAP.H - 40) continue;
    if (finds.some(f => Math.hypot(f.x - x, f.y - y) < 70)) continue; const st = nearestStreet(x, y); if (!st) continue; const kind = kinds[n % kinds.length];
    finds.push({ id: "o" + n, t: "物", kind, name: kind === "门牌" ? `${st} ${20 + Math.floor(rnd() * 380)} 号` : `${st}的${kind}`, street: st, line: KIND[kind][1 + (n >> 3) % 2], x, y }); n++; }
  const lampLines = ["这家的桂花拿铁，九月才有。", "抬头，三楼的窗台有只橘猫。", "下雨天从这儿拐进去，不会淋到。", "我在这儿等过一个人。后来她来了。", "这棵树秋天最好看。"];
  for (let i = 0, k = 0; i < 300 && k < 5; i++) { const q = roadPts[Math.floor(rnd() * roadPts.length)]; if (finds.some(f => Math.hypot(f.x - q.x, f.y - q.y) < 90) || Math.hypot(q.x - START.x, q.y - START.y) < 140) continue;
    finds.push({ id: "l" + k, t: "灯", kind: "灯", name: "一盏灯", line: lampLines[k], by: ["小周", "Mika", "阿杰", "林小雨", "路过的人"][k], x: q.x + 5, y: q.y + 3 }); k++; }
  const others = ["#F97316", "#14B8A6", "#E11D74"].map((c, i) => { const a = roadPts[Math.floor(rnd() * roadPts.length)]; return { c, n: ["周", "M", "杰"][i], name: ["小周", "Mika", "阿杰"][i], x: a.x, y: a.y, path: [], pi: 0, trail: [{ x: a.x, y: a.y }], wait: i }; });
  SAMP.forEach(s => s.w = false); STREETS.forEach(s => { s.w = 0; s.done = false; });
  return { screen: "home", me: { ...START }, head: -Math.PI / 2, cam: { x: START.x, y: START.y, z: 1.15 }, paused: false, fogOn: true, hidden: false, W: 0, DW: DIST.map(() => 0), finds, pocket: [], got: {}, stamps: [], xp: 120, photos: 0, loops: 0,
    riddles: [], walk: null, lastPt: null, track: [], loopFrom: 0, dist: 0, signal: null, sigDone: false, others, lamps: [], prompt: null, queue: [], guideN: 0, card: null, sheet: null, reveal: null, still: 0, holdUntil: 0, walks: [], tierSeen: {},
    parts: [], floats: [], fx: [], combo: 0, comboT: 0, shown: { pct: 0 }, curSt: null, coach: null, t: 0, walkFinds: [], walkStreets: [], walkLoops: [] }; }

/* ---------- fog mask (world space): opaque fog; your path cuts a narrow band; a closed loop cuts its inside */
const MS = 2.5, mask = document.createElement("canvas"); mask.width = Math.ceil(MAP.W / MS); mask.height = Math.ceil(MAP.H / MS); const mx = mask.getContext("2d");
function maskReset() { if (!mx || !mx.fillRect) return; mx.globalCompositeOperation = "source-over"; mx.fillStyle = "#000"; mx.fillRect(0, 0, mask.width, mask.height); }
function punch(x, y, r = BAND_M) { if (!mx || !mx.createRadialGradient) return; const R = r * 1.5 / MS, g = mx.createRadialGradient(x / MS, y / MS, r * .5 / MS, x / MS, y / MS, R); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
  mx.globalCompositeOperation = "destination-out"; mx.fillStyle = g; mx.beginPath(); mx.arc(x / MS, y / MS, R, 0, 7); mx.fill(); }
function punchPoly(poly) { if (!mx || !mx.beginPath) return; mx.globalCompositeOperation = "destination-out"; mx.fillStyle = "#000"; mx.strokeStyle = "#000"; mx.lineJoin = "round"; mx.lineWidth = 26 / MS; mx.beginPath(); poly.forEach((p, i) => i ? mx.lineTo(p.x / MS, p.y / MS) : mx.moveTo(p.x / MS, p.y / MS)); mx.closePath(); mx.fill(); mx.stroke(); }
/* mark street samples near (x, y) as walked; returns streets just completed */
function markWalk(x, y, live) { const gx = Math.floor(x / GC), gy = Math.floor(y / GC), done = []; let add = 0;
  for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) { const L = SGRID.get(ix + "," + iy); if (!L) continue; for (const id of L) { const s = SAMP[id]; if (s.w || Math.hypot(s.x - x, s.y - y) > WALK_R) continue; s.w = true; G.W++; G.DW[s.d]++; add++;
    const st = s.st && STREETS.get(s.st); if (st) { st.w++; if (!st.done && st.w / st.ids.length >= .9) { st.done = true; done.push(st); } } } }
  if (live && add) G.newSamp = (G.newSamp || 0) + add; return done; }
const cityPct = () => G.W / SAMP.length * 100, distPct = i => G.DW[i] / Math.max(1, DTOT[i]) * 100;
const tierOf = p => { let t = -1; TIERS.forEach(([v], i) => { if (p >= v) t = i; }); return t; };
const stPct = st => Math.min(100, Math.round(st.w / st.ids.length / .9 * 100));
function seedHistory() { const pre = [[START, { x: START.x + 300, y: START.y - 30 }], [START, { x: START.x - 90, y: START.y + 210 }]]; G.seed = [];
  for (const [a, b] of pre) { let last = a; for (const p of [a, ...route(a, b)]) { const n = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / STEP_M)); for (let k = 1; k <= n; k++) { const x = lerp(last.x, p.x, k / n), y = lerp(last.y, p.y, k / n); punch(x, y); markWalk(x, y, false); G.seed.push({ x, y }); } last = p; } }
  const cleared = f => G.seed.some(p => Math.hypot(p.x - f.x, p.y - f.y) < BAND_M * 1.3);
  G.finds.forEach(f => { if (!cleared(f)) return; if (f.t === "店") f.seen = true; else { f.done = true; if (f.t === "物") keep(f); } }); G.xp = 120; STREETS.forEach(s => { if (s.done) keep(signOf(s)); });
  DIST.forEach((_, i) => G.tierSeen[i] = tierOf(distPct(i))); G.shown.pct = cityPct(); }
const signOf = st => ({ id: "st:" + st.name, t: "路", kind: "路牌", name: st.name, line: "从头走到尾了。这条路现在是你认得的路。", x: G.me.x, y: G.me.y });

/* ---------- riddles (the morning letter): three, all open at once */
function makeRiddles() { const lib = G.finds.find(f => f.name === "上海图书馆") || G.finds[0];
  return [{ k: "name", tag: "一", text: "有条路，名字里藏着一个省。把它从头走到尾。", hint: "就在你脚下这一片。地图上找找「湖」字。", answer: "湖南路", done: false },
    { k: "loop", tag: "二", text: "绕着藏书最多的那栋楼走一整圈。", hint: "圈要闭合：绕回到你走过的路上，圈住的雾会一下子散开。", at: { x: lib.x, y: lib.y }, answer: lib.name, done: false },
    { k: "dead", tag: "三", text: "找一条没有出口的弄堂，走到底。", hint: "地图上细细的虚线，往往走不通。", done: false }]; }
function solve(r, line) { if (!r || r.done) return; r.done = true; G.xp += 40; G.stamps.push({ t: "谜", name: `第${r.tag}个谜`, day: "今天" }); buzz([14, 40, 14, 40, 40]); slam({ kind: "谜", col: "#F5F5F7", title: "解开了", sub: r.text }); burst(); shake(5);
  say({ ic: "cat", title: line || "答对了。", sub: "信上划掉一条。", pri: 3 }); updCard(); }

/* ---------- prompts: one at a time, by priority */
function say(m) { if (m.ic === "cat") { if (G.guideN >= 6 && !m.pri) return; G.guideN++; } G.queue.push(m); G.queue.sort((a, b) => (b.pri || 0) - (a.pri || 0)); if (!G.prompt || (!G.prompt.coach && (m.pri || 0) > (G.prompt.pri || 0))) nextPrompt(); }
function nextPrompt() { G.prompt = G.queue.shift() || null; if (G.prompt) G.prompt.until = performance.now() + (G.prompt.ms || 4200); drawPrompt(); }
function drawPrompt() { let el = $("#prompt"); if (!G.prompt || G.screen !== "walk") { el && el.remove(); return; } if (!el) { el = document.createElement("div"); el.id = "prompt"; el.setAttribute("role", "status"); phone.appendChild(el); }
  const p = G.prompt; el.className = "mprompt" + (p.coach ? " coach" : ""); el.innerHTML = `<i class="mp-ic">${p.ic === "cat" ? CAT : p.icon || sf("help", 20)}</i><span><b>${p.title}</b>${p.sub ? `<small>${p.sub}</small>` : ""}</span>${p.coach ? `<em>${p.coach}</em>` : ""}`; el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; }
const buzz = p => vib(p);

/* ---------- feedback toolkit: sparks, floating text, stamp slam, shake, confetti */
function sparks(x, y, col, n = 14, sp = 70) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (.35 + Math.random() * .9); G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 0, max: .5 + Math.random() * .5, c: i % 3 ? col : "#FFFFFF", s: 1.6 + Math.random() * 2.4 }); } }
function floatText(x, y, text, c = "#FFFFFF", big) { G.floats.push({ x, y, text, c, t0: performance.now(), big }); }
function shake(px = 4) { const r = $("#roam"); r && r.animate && r.animate([{ transform: "translate(0,0)" }, { transform: `translate(${px}px,${-px * .6}px)` }, { transform: `translate(${-px * .8}px,${px * .5}px)` }, { transform: `translate(${px * .4}px,${px * .3}px)` }, { transform: "translate(0,0)" }], { duration: 320, easing: "ease-out" }); }
function slam(o) { $$(".mslam").forEach(n => n.remove()); const el = document.createElement("div"); el.className = "mslam"; el.innerHTML = `<i class="ms-ring"></i><div class="ms-stk">${stickerSVG(o.kind, o.col, 132)}</div><b>${o.title}</b>${o.sub ? `<small>${o.sub}</small>` : ""}`; phone.appendChild(el); setTimeout(() => el.classList.add("out"), o.ms || 1700); setTimeout(() => el.remove(), (o.ms || 1700) + 420); }
function burst(n = 30) { const cols = ["#FF9F0A", "#0A84FF", "#BF5AF2", "#30D158", "#FF453A", GOLD, "#F5F5F7"]; for (let i = 0; i < n; i++) { const c = document.createElement("i"); c.className = "mcf"; c.style.cssText = `left:196px;top:330px;background:${cols[i % 7]};width:${4 + i % 3 * 2}px;height:${3 + i % 2 * 3}px`; phone.appendChild(c); if (!c.animate) { c.remove(); continue; }
    const a = Math.random() * Math.PI * 2, v = 70 + Math.random() * 150; c.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: .45 }, { transform: `translate(${Math.cos(a) * v * 1.2}px,${Math.sin(a) * v + 190}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => c.remove(); } }
function toast(m) { $$(".mtoast").forEach(n => n.remove()); const t = document.createElement("div"); t.className = "mtoast"; t.setAttribute("role", "status"); t.textContent = m; phone.appendChild(t); setTimeout(() => t.remove(), 2200); }
function bump(sel) { const b = $(sel); b && b.animate && b.animate([{ transform: "scale(1.4)", color: "#FFD60A" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.2,1.6,.4,1)" }); }

/* ---------- walking */
function startWalk() { G.screen = "walk"; G.paused = false; G.track = [{ ...G.me }]; G.loopFrom = 0; G.dist = 0; G.walkFinds = []; G.walkStreets = []; G.walkLoops = []; G.guideN = 0; G.sigDone = false; G.signal = null; G.pctBefore = cityPct(); G.queue = []; G.prompt = null; G.photos = 0; G.newSamp = 0; G.lastPt = { ...G.me };
  G.cam.z = .55; zoomTo(1.15, 1500); render(); if (!LS.get("mist_coach2")) startCoach(); else say({ ic: "cat", title: "信上三个谜，随便先解哪个。", sub: "雾不会跑。", ms: 5000 }); }
let zoomAnim = null; function zoomTo(z, ms) { const z0 = G.cam.z, t0 = performance.now(); zoomAnim = t => { const q = Math.min(1, (t - t0) / ms); G.cam.z = z0 + (z - z0) * easeOut(q); if (q >= 1) zoomAnim = null; }; }
function moveMe(dx, dy) { const nx = clamp(G.me.x + dx, 20, MAP.W - 20), ny = clamp(G.me.y + dy, 20, MAP.H - 20), d = Math.hypot(nx - G.me.x, ny - G.me.y); if (d < .01) return; G.head = Math.atan2(ny - G.me.y, nx - G.me.x); G.me.x = nx; G.me.y = ny; G.dist += d; G.still = 0;
  if (Math.hypot(nx - G.lastPt.x, ny - G.lastPt.y) >= STEP_M) { const n = Math.ceil(Math.hypot(nx - G.lastPt.x, ny - G.lastPt.y) / STEP_M), lx = G.lastPt.x, ly = G.lastPt.y;
    for (let k = 1; k <= n; k++) { const x = lerp(lx, nx, k / n), y = lerp(ly, ny, k / n); punch(x, y); G.track.push({ x, y }); for (const st of markWalk(x, y, true)) streetDone(st); checkLoop(); }
    G.lastPt = { x: nx, y: ny }; if (Math.random() < .5) G.parts.push({ x: nx + (Math.random() - .5) * 6, y: ny + (Math.random() - .5) * 6, vx: -Math.cos(G.head) * 8, vy: -Math.sin(G.head) * 8, life: 0, max: .7, c: "#FFFFFF", s: 2.2, soft: true }); onProgress(); }
  onMove(); }
function onProgress() { const d = districtOf(G.me), t = tierOf(distPct(d)); if (t > (G.tierSeen[d] ?? -1)) { G.tierSeen[d] = t; tierUp(d, t); } if (G.coach && G.coach.step === 0 && G.dist > 70) coachStep(1); }
function streetDone(st) { const s = signOf(st); G.walkStreets.push(st.name); G.xp += 20 + Math.round(st.ids.length / 4); G.pocket.push(s); G.walkFinds.push(s); buzz([12, 30, 12, 30, 30]); G.fx.push({ k: "sweep", st, t0: performance.now(), x: G.me.x, y: G.me.y, dur: 1700 });
  slam({ kind: "路牌", col: SIGN_C, title: `${st.name} · 走完了`, sub: "路牌进了口袋" }); floatText(G.me.x, G.me.y - 30, st.name, "#FFFFFF", true); bump("#cityStat .pstat__v"); updCard();
  const r = G.riddles.find(q => q.k === "name" && !q.done); if (r && st.name === r.answer) setTimeout(() => solve(r, "湖南。一个省。就这么简单。"), 1900); }
function tierUp(d, t) { const [, name] = TIERS[t]; buzz(t >= 2 ? [20, 60, 20, 60, 60] : [15, 50, 30]); G.xp += 20 * (t + 1); if (t >= 1) G.stamps.push({ t: "片区", name: `${DIST[d][0]} · ${name}`, day: "今天" });
  say({ icon: stickerSVG("店", "#F5F5F7", 30), title: `${DIST[d][0]} · ${name}`, sub: t === 2 ? "这片算是点亮了。夜里再来，会不一样。" : t === 1 ? "盖了一枚片区邮票" : `走过了 ${Math.round(distPct(d))}% 的街`, pri: 2 }); if (t >= 2) { burst(); slam({ kind: "店", col: "#F5F5F7", title: `${DIST[d][0]} · 点亮`, sub: "这个片区完成了" }); } }
/* a loop: the path comes back onto itself and encloses real area → the fog inside clears, and what's inside shows itself */
function checkLoop() { const T = G.track, n = T.length - 1, p = T[n]; if (n - G.loopFrom < LOOP_BACK + 6) return;
  let tries = 0; for (let i = n - LOOP_BACK; i >= G.loopFrom && tries < 8; i--) { const q = T[i]; if (Math.abs(q.x - p.x) > 14 || Math.abs(q.y - p.y) > 14 || Math.hypot(q.x - p.x, q.y - p.y) > 14) continue; tries++; const poly = T.slice(i, n + 1), area = polyArea(poly);
    if (area < LOOP_MIN) { i -= 10; continue; } /* doubled back along a street: keep looking further back */
    const dup = G.walkLoops.some(L => Math.abs(L.area - area) < L.area * .3 && inPoly({ x: L.cx, y: L.cy }, poly)); if (dup) { i -= 10; continue; } return closeLoop(poly, n); } }
function closeLoop(poly, n) { G.loops++; const area = polyArea(poly), cx = poly.reduce((a, p) => a + p.x, 0) / poly.length, cy = poly.reduce((a, p) => a + p.y, 0) / poly.length, inside = G.finds.filter(f => !f.done && !f.spot && inPoly(f, poly));
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; poly.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
  G.walkLoops.push({ poly, area, cx, cy }); G.xp += 15 + Math.round(area / 400); buzz([20, 50, 20, 50, 80]); shake(6); G.fx.push({ k: "flood", poly, cx, cy, r: Math.hypot(x1 - x0, y1 - y0) / 2, t0: performance.now(), dur: 1500 });
  setTimeout(() => punchPoly(poly), 420); inside.forEach((f, i) => { f.spot = true; f.spotT = performance.now() + 700 + i * 170; if (f.t === "店") f.seen = true; setTimeout(() => { sparks(f.x, f.y, colOf(f), 10, 50); buzz(6); }, 700 + i * 170); });
  G.holdUntil = performance.now() + 2600; G.camGo = { x: cx, y: cy + 40, z: clamp(Math.min(CW * .72 / (x1 - x0 + 40), CH * .42 / (y1 - y0 + 40)), .45, 1.3), until: performance.now() + 2600 };
  floatText(cx, cy, `圈住了 ${(area / 10000).toFixed(1)} 公顷`, "#FFFFFF", true); bump("#loopStat .pstat__v"); updCard();
  say({ icon: stickerSVG("圈", "#F5F5F7", 30), title: "圈住了一块", sub: inside.length ? `里面有 ${inside.length} 样东西露出来了` : "里面的雾散了", pri: 2 });
  const r = G.riddles.find(q => q.k === "loop" && !q.done); if (r && inPoly(r.at, poly)) setTimeout(() => solve(r, "一整圈。书都在里面。"), 1700); if (G.coach && G.coach.step === 2) coachStep(3); }
function onMove() { const me = G.me;
  for (const f of G.finds) { if (f.done) continue; const d = Math.hypot(f.x - me.x, f.y - me.y);
    if (f.t === "店") { if (!f.seen && d <= SEE_M) { f.seen = true; f.popT = performance.now(); buzz(8); sparks(f.x, f.y, CATC[f.cat] || "#fff", 8, 40); } continue; }
    if (d <= PICK_M) pick(f); }
  if (G.signal && !G.signal.done && Math.hypot(G.signal.x - me.x, G.signal.y - me.y) < 24) { G.signal.done = true; G.sigDone = true; pick({ id: "s" + G.walks.length, t: "信", kind: "信", name: `${nearestStreet(me.x, me.y) || "这个街角"}的旧事`, line: "一九四几年，这里有家照相馆。橱窗里的人，后来都不在这条街上了。", x: me.x, y: me.y }); }
  if (!G.signal && !G.sigDone && G.dist > 520 && !G.coach) spawnSignal();
  const dr = G.riddles.find(q => q.k === "dead" && !q.done); if (dr) for (const e of DEADENDS) if (Math.abs(e.x - me.x) < 14 && Math.hypot(e.x - me.x, e.y - me.y) < 14) { solve(dr, "走到底了。回头吧，没别的路。"); break; }
  let best = null, bd = 22; const gx = Math.floor(me.x / GC), gy = Math.floor(me.y / GC); for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) for (const id of SGRID.get(ix + "," + iy) || []) { const s = SAMP[id]; if (!s.st || !STREETS.has(s.st)) continue; const d = Math.hypot(s.x - me.x, s.y - me.y); if (d < bd) { bd = d; best = s.st; } }
  if (best !== G.curSt) { G.curSt = best; updCard(); } }
function pick(f) { f.done = true; G.pocket.push(f); G.walkFinds.push(f); const now = performance.now(); G.combo = now - G.comboT < 5000 ? G.combo + 1 : 1; G.comboT = now; buzz(G.combo > 1 ? [8, 20, 8] : 10); sparks(f.x, f.y, colOf(f), 16 + G.combo * 4, 80); G.fx.push({ k: "ring", x: f.x, y: f.y, c: colOf(f), t0: now, dur: 600 });
  if (G.combo > 1) floatText(f.x, f.y - 26, `×${G.combo}`, GOLD, true); G.xp += 5 * G.combo; flyToPocket(f); if (G.coach && G.coach.step === 1) coachStep(2); else if (G.walkFinds.length === 1 && !G.coach) say({ ic: "cat", title: "捡到东西了。", sub: "不急着看。停下来再说。" }); }
function spawnSignal() { const c = roadPts.filter(q => { const d = Math.hypot(q.x - G.me.x, q.y - G.me.y); return d > 170 && d < 260; }); const q = c[Math.floor(rnd() * c.length)]; if (!q) return; G.signal = { x: q.x, y: q.y };
  const a = Math.atan2(q.y - G.me.y, q.x - G.me.x) * 180 / Math.PI, dir = ["东", "东南", "南", "西南", "西", "西北", "北", "东北"][Math.round(((a + 360) % 360) / 45) % 8]; buzz([8, 30, 8]);
  say({ ic: "cat", title: `${dir}方向，约 ${fmtM(Math.hypot(q.x - G.me.x, q.y - G.me.y))}`, sub: "那边有点动静。地图上不会标。跟着箭头走。", pri: 2, ms: 6500 }); }
function flyToPocket(f) { const [x, y] = w2s(f.x, f.y), el = document.createElement("i"); el.className = "mfly"; el.innerHTML = stickerSVG(f.kind, colOf(f), 36); el.style.left = x + "px"; el.style.top = y + "px"; phone.appendChild(el); const t = $("#pocketStat"), pr = phone.getBoundingClientRect(), sc = pr.width / 393 || 1, r = t ? t.getBoundingClientRect() : null;
  const tx = r ? (r.left + r.width / 2 - pr.left) / sc : 196, ty = r ? (r.top + 12 - pr.top) / sc : 640; if (!el.animate) { el.remove(); return updCard(); }
  el.animate([{ transform: "translate(-50%,-50%) scale(.2) rotate(-30deg)", opacity: 0 }, { transform: "translate(-50%,-110%) scale(1.35) rotate(8deg)", opacity: 1, offset: .32 }, { transform: `translate(${tx - x - 18}px, ${ty - y - 18}px) scale(.4) rotate(0deg)`, opacity: .9 }], { duration: 820, easing: "cubic-bezier(.3,.7,.3,1)" }).onfinish = () => { el.remove(); updCard(); bump("#pocketStat .pstat__v"); }; }
function stepOthers(dt) { for (const o of G.others) { if (o.wait > 0) { o.wait -= dt; continue; } if (!o.path.length || o.pi >= o.path.length) { const b = roadPts[Math.floor(rnd() * roadPts.length)]; o.path = route(o, b); o.pi = 0; o.wait = 1 + rnd() * 2; continue; }
    let left = SPEED * .5 * dt; while (left > 0 && o.pi < o.path.length) { const q = o.path[o.pi], d = Math.hypot(q.x - o.x, q.y - o.y); if (d <= left) { o.x = q.x; o.y = q.y; o.pi++; left -= d; } else { o.x += (q.x - o.x) / d * left; o.y += (q.y - o.y) / d * left; left = 0; } }
    const l = o.trail[o.trail.length - 1]; if (Math.hypot(o.x - l.x, o.y - l.y) > 18) { o.trail.push({ x: o.x, y: o.y }); if (o.trail.length > 140) o.trail.shift(); }
    for (const L of G.lamps) if (!L.seenBy.has(o.name) && Math.hypot(L.x - o.x, L.y - o.y) < 45) { L.seenBy.add(o.name); if (G.screen === "walk") say({ icon: stickerSVG("灯", GOLD, 30), title: "有人路过了你的灯", sub: `一共 ${L.seenBy.size} 人路过`, pri: 1 }); } } }

/* ---------- drawing */
let baseKey = "", basePrev = "", baseCv = document.createElement("canvas"), cloudPat = null;
const fogLayer = document.createElement("canvas"), cloud = document.createElement("canvas"); cloud.width = cloud.height = 256;
(() => { const c = cloud.getContext("2d"); if (!c || !c.createRadialGradient) return; c.fillStyle = "#07070A"; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 46; i++) { const x = rnd() * 256, y = rnd() * 256, r = 26 + rnd() * 60; for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); g.addColorStop(0, `rgba(${i % 2 ? "58,60,74" : "30,32,42"},.5)`); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } } })();
function pathPoly(g, poly) { g.beginPath(); poly.forEach((p, i) => { const [x, y] = w2s(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); }
function draw(t) { mapFit(mapEl); const g = ctx; if (!g || !g.setTransform) return; cam.x = G.cam.x; cam.y = G.cam.y; cam.z = G.cam.z; const walk = G.screen === "walk";
  const key = `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(3)},${cv.width}`;
  if (key === baseKey) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(baseCv, 0, 0); } else { drawBase(); if (key === basePrev) { baseCv.width = cv.width; baseCv.height = cv.height; const b = baseCv.getContext("2d"); if (b && b.drawImage) { b.drawImage(cv, 0, 0); baseKey = key; } } basePrev = key; }
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.lineCap = g.lineJoin = "round";
  /* completed streets glow softly under everything */
  if (walk || G.screen === "home") for (const st of STREETS.values()) { if (!st.done) continue; g.beginPath(); for (const id of st.ids) { const s = SAMP[id], [x, y] = w2s(s.x, s.y); if (x < -20 || y < -20 || x > CW + 20 || y > CH + 20) continue; g.moveTo(x + 2.2, y); g.arc(x, y, 2.2, 0, 7); } g.fillStyle = "rgba(94,92,230,.55)"; g.fill(); }
  /* found places: grey when passed, colour when checked in */
  for (const f of G.finds) { if (f.t !== "店" || !f.seen) continue; const [x, y] = w2s(f.x, f.y); if (x < -40 || y < -40 || x > CW + 40 || y > CH + 40) continue; const c = CATC[f.cat] || "#8E8E93", pop = f.popT ? Math.min(1, (t - f.popT) / 480) : 1, k = pop < 1 ? backOut(pop) : 1, sel = G.card && G.card.id === f.id ? 1.2 : 1, R = Math.max(.1, 11 * k * sel);
    g.beginPath(); g.arc(x, y, R + 2.5, 0, 7); g.fillStyle = "#fff"; g.fill(); g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = f.checked ? c : "#C7C7CC"; g.fill(); g.fillStyle = f.checked ? ink(c) : "#fff"; g.font = `800 ${Math.round(R)}px -apple-system, "PingFang SC"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(f.cat[0], x, y + .5);
    if (cam.z > .8) { g.font = "600 11px -apple-system, PingFang SC"; g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.95)"; g.strokeText(f.name, x, y + R + 10); g.fillStyle = "#202124"; g.fillText(f.name, x, y + R + 10); } }
  for (const L of G.lamps) { const [x, y] = w2s(L.x, L.y); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = GOLD; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke(); }
  /* this walk's trail: a soft line with a bright head */
  if (walk && G.track.length > 1) { const T = G.track, from = Math.max(0, T.length - 260); g.beginPath(); for (let i = from; i < T.length; i++) { const [x, y] = w2s(T[i].x, T[i].y); i === from ? g.moveTo(x, y) : g.lineTo(x, y); } g.strokeStyle = "rgba(10,132,255,.20)"; g.lineWidth = 9; g.stroke(); g.strokeStyle = "rgba(10,132,255,.55)"; g.lineWidth = 3; g.stroke(); }
  /* fog, with a slow drift so it feels alive */
  if (G.fogOn && G.screen !== "settle") { const fw = Math.ceil(CW / 2), fh = Math.ceil(CH / 2); if (fogLayer.width !== fw) { fogLayer.width = fw; fogLayer.height = fh; } const f = fogLayer.getContext("2d");
    if (f && f.drawImage) { f.setTransform(.5, 0, 0, .5, 0, 0); f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, CW, CH); f.imageSmoothingEnabled = true; const [x0, y0] = w2s(0, 0), w = MAP.W * cam.z, h = MAP.H * cam.z; f.drawImage(mask, x0, y0, w, h); f.fillStyle = "#000"; if (x0 > 0) f.fillRect(0, 0, x0, CH); if (x0 + w < CW) f.fillRect(x0 + w, 0, CW - x0 - w, CH); if (y0 > 0) f.fillRect(0, 0, CW, y0); if (y0 + h < CH) f.fillRect(0, y0 + h, CW, CH - y0 - h);
      f.globalCompositeOperation = "source-in"; const ox = ((t / 90 - cam.x * cam.z * .6) % 256 + 256) % 256, oy = ((t / 160 - cam.y * cam.z * .6) % 256 + 256) % 256; /* one fill with a repeating pattern: with source-in, each separate draw would erase everything outside itself */
      cloudPat = cloudPat || f.createPattern(cloud, "repeat"); if (cloudPat) { f.save(); f.translate(-ox, -oy); f.fillStyle = cloudPat; f.fillRect(ox, oy, CW, CH); f.restore(); }
      g.save(); g.globalAlpha = G.screen === "home" ? .9 : FOG_ALPHA; g.drawImage(fogLayer, 0, 0, CW, CH); g.restore(); } }
  /* effects that live in the world */
  for (const e of G.fx) { const q = (t - e.t0) / e.dur; if (q < 0 || q > 1) continue;
    if (e.k === "flood") { g.save(); pathPoly(g, e.poly); g.clip(); const [cx, cy] = w2s(e.cx, e.cy), R = (e.r + 40) * cam.z, inner = Math.max(0, 1 - easeOut(Math.min(1, q * 1.5))) * R, gr = g.createRadialGradient(cx, cy, inner, cx, cy, R + 1); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.35, `rgba(255,255,255,${.75 * (1 - q)})`); gr.addColorStop(1, `rgba(255,255,255,${.95 * (1 - q)})`); g.fillStyle = gr; g.fillRect(0, 0, CW, CH); g.restore();
      pathPoly(g, e.poly); g.strokeStyle = `rgba(255,255,255,${1 - q})`; g.lineWidth = 3 + 10 * (1 - q); g.stroke(); }
    if (e.k === "ring") { const [x, y] = w2s(e.x, e.y); g.beginPath(); g.arc(x, y, 8 + easeOut(q) * 34, 0, 7); g.strokeStyle = `rgba(${rgb(e.c)},${1 - q})`; g.lineWidth = 3 * (1 - q) + .5; g.stroke(); }
    if (e.k === "sweep") { const reach = easeOut(q) * 1300; g.beginPath(); for (const id of e.st.ids) { const s = SAMP[id], d = Math.hypot(s.x - e.x, s.y - e.y); if (d > reach) continue; const [x, y] = w2s(s.x, s.y); if (x < -20 || y < -20 || x > CW + 20 || y > CH + 20) continue; const head = d > reach - 90 ? 4.2 : 2.6; g.moveTo(x + head, y); g.arc(x, y, head, 0, 7); } g.fillStyle = `rgba(255,255,255,${.95 * (1 - q * q)})`; g.fill(); } }
  G.fx = G.fx.filter(e => t - e.t0 < e.dur);
  /* footprints of other walkers: faint dotted lines, first and last 200 m never shown */
  if (walk) for (const o of G.others) { const tr = o.trail.slice(11, Math.max(11, o.trail.length - 11)); if (tr.length < 2) continue; g.beginPath(); tr.forEach((p, i) => { const [x, y] = w2s(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.setLineDash([2, 7]); g.strokeStyle = "rgba(255,255,255,.34)"; g.lineWidth = 2.2; g.stroke(); g.setLineDash([]); }
  /* lights in the fog; finds a loop has uncovered show as stickers */
  if (walk) { const open = G.finds.filter(f => !f.done && !(f.t === "店" && f.seen)); const near = open.filter(f => !f.spot).map(f => [Math.hypot(f.x - G.me.x, f.y - G.me.y), f]).filter(a => a[0] < GLOW_M).sort((a, b) => a[0] - b[0]).slice(0, MAX_GLOWS);
    g.save(); g.globalCompositeOperation = "lighter"; for (const [d, f] of near) { const [x, y] = w2s(f.x, f.y), pulse = .7 + .3 * Math.sin(t / 560 + f.x), close = 1 - d / GLOW_M, R = (22 + close * 20) * Math.max(.7, cam.z), c = rgb(colOf(f));
      const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(255,255,255,${.9 * pulse})`); gr.addColorStop(.2, `rgba(${c},${.72 * pulse})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
      for (let k = 0; k < 3; k++) { const a = t / 900 + k * 2.1 + f.y, rr = R * .55; g.fillStyle = `rgba(255,255,255,${.55 + .4 * Math.sin(t / 240 + k)})`; g.beginPath(); g.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * .7, 1.4, 0, 7); g.fill(); } } g.restore();
    for (const f of open) { if (!f.spot || t < f.spotT) continue; const [x, y] = w2s(f.x, f.y); if (x < -30 || y < -30 || x > CW + 30 || y > CH + 30) continue; const q = Math.min(1, (t - f.spotT) / 520), k = backOut(q), c = colOf(f), bob = Math.sin(t / 500 + f.x) * 1.5, R = Math.max(.1, 10 * k);
      g.beginPath(); g.arc(x, y + bob, R + 2.5, 0, 7); g.fillStyle = "#F5F5F7"; g.fill(); g.beginPath(); g.arc(x, y + bob, R, 0, 7); g.fillStyle = c; g.fill(); g.fillStyle = ink(c); g.font = `800 ${Math.round(R * 1.05)}px -apple-system, "PingFang SC"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(f.kind[0], x, y + bob + .5); } }
  if (walk && G.signal && !G.signal.done) { const a = Math.atan2(G.signal.y - G.me.y, G.signal.x - G.me.x), [sx, sy] = w2s(G.me.x, G.me.y), r = 46 + Math.sin(t / 300) * 3; g.save(); g.translate(sx + Math.cos(a) * r, sy + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 7); g.lineTo(0, 3); g.lineTo(-7, 7); g.closePath(); g.fillStyle = "#BF5AF2"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); g.restore(); }
  /* particles and floating text */
  for (const p of G.parts) { const q = p.life / p.max, [x, y] = w2s(p.x, p.y); g.globalAlpha = (p.soft ? .35 : 1) * (1 - q); g.fillStyle = p.c; g.beginPath(); g.arc(x, y, p.s * (p.soft ? 1 + q * 2 : 1 - q * .5), 0, 7); g.fill(); } g.globalAlpha = 1;
  for (const f of G.floats) { const q = (t - f.t0) / 1500; if (q > 1) continue; const [x, y] = w2s(f.x, f.y), k = q < .2 ? backOut(q / .2) : 1; g.globalAlpha = q < .7 ? 1 : (1 - q) / .3; g.font = `800 ${Math.round((f.big ? 19 : 14) * k)}px ui-rounded, -apple-system, "PingFang SC"`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(f.text, x, y - 20 - q * 34); g.fillStyle = f.c; g.fillText(f.text, x, y - 20 - q * 34); } g.globalAlpha = 1; G.floats = G.floats.filter(f => t - f.t0 < 1500);
  /* other walkers (blurred positions) and me, with a heading wedge */
  if (walk) for (const o of G.others) { const [x, y] = w2s(Math.round(o.x / 60) * 60, Math.round(o.y / 60) * 60); if (x < -30 || y < -30 || x > CW + 30 || y > CH + 30) continue; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fillStyle = "rgba(255,255,255,.14)"; g.fill(); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = o.c; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); g.fillStyle = "#fff"; g.font = "800 9px -apple-system, PingFang SC"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(o.n, x, y + .5); }
  if (G.screen !== "home") { const [x, y] = w2s(G.me.x, G.me.y), br = (Math.sin(t / 700) + 1) / 2; g.save(); g.translate(x, y); g.rotate(G.head); const wg = g.createRadialGradient(0, 0, 6, 0, 0, 46); wg.addColorStop(0, "rgba(10,132,255,.45)"); wg.addColorStop(1, "rgba(10,132,255,0)"); g.fillStyle = wg; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 46, -.5, .5); g.closePath(); g.fill(); g.restore();
    g.beginPath(); g.arc(x, y, 19 + br * 6, 0, 7); g.fillStyle = `rgba(10,132,255,${.14 + br * .08})`; g.fill(); g.beginPath(); g.arc(x, y, 10.5, 0, 7); g.fillStyle = "#fff"; g.fill(); g.beginPath(); g.arc(x, y, 7.5, 0, 7); g.fillStyle = "#0A84FF"; g.fill();
    if (G.hidden) { g.setLineDash([4, 4]); g.lineDashOffset = -t / 80; g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 16, 0, 7); g.stroke(); g.setLineDash([]); } }
  const gr = g.createLinearGradient(0, 0, 0, 120); gr.addColorStop(0, "rgba(0,0,0,.6)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, CW, 120); }

/* ---------- UI */
const X = (a = "sheet-x") => `<button class="mx" data-a="${a}" aria-label="关闭">${sf("x", 16, 2.4)}</button>`;
function streetHTML() { const st = G.curSt && STREETS.get(G.curSt); if (!st) { const left = G.riddles.filter(r => !r.done).length; return `<span class="mst-name">${left ? `还有 ${left} 个谜` : "三个谜都解开了"}</span><span class="mst-bar off"><i style="width:0"></i></span><em></em>`; }
  return `<span class="mst-name">${st.name}</span><span class="mst-bar ${st.done ? "done" : ""}"><i style="width:${stPct(st)}%"></i></span><em class="num">${st.done ? "走完" : stPct(st) + "%"}</em>`; }
function updCard() { const s = $("#mstreet"); if (s) { const h = streetHTML(); if (s.dataset.h !== h) { s.innerHTML = h; s.dataset.h = h; } } const b = $("#pocketStat .pstat__v"), c = $("#loopStat .pstat__v"); if (b) b.textContent = G.pocket.length; if (c) c.textContent = G.loops; const rd = $("#riddleBtn b"); if (rd) rd.textContent = `${G.riddles.filter(r => r.done).length}/3`; }
function homeHTML() { const rows = DIST.map((d, i) => [d[0], distPct(i), i]).sort((a, b) => b[1] - a[1]).slice(0, 3), kinds = Object.keys(G.got).length, done = [...STREETS.values()].filter(s => s.done).length;
  return `<div class="mhome"><header><small>漫游护照</small><div class="mh-pct"><b class="num" id="homePct">0.0</b><i>%</i></div><span>上海 · 走过的街 · ${done} 条走完 · 圈住 ${G.loops} 块</span></header>
    <div class="mh-dist">${rows.map(([n, p], k) => { const t = tierOf(p); return `<div style="animation-delay:${120 + k * 70}ms"><b>${n}</b><span class="mh-bar"><i style="width:${Math.min(100, p / .6)}%;animation-delay:${300 + k * 90}ms"></i></span><em>${t >= 0 ? TIERS[t][1] : "未到"}</em></div>`; }).join("")}</div>
    <section class="mletter"><div class="ml-head"><i class="ml-cat">${CAT}</i><span><b>今天的信</b><small>三个谜，解哪个都行</small></span></div>
      ${G.riddles.map((r, i) => `<div class="ml-lead ${r.done ? "done" : ""}" style="animation-delay:${260 + i * 110}ms"><em>${r.done ? sf("check", 14, 3) : r.tag}</em><span>${r.text}</span></div>`).join("")}</section>
    <div class="mh-foot"><button class="mh-mini" data-a="atlas">${sf("book", 18)}<span>图鉴 ${kinds}</span></button><button class="mgo" data-a="go"><span>出发</span></button><button class="mh-mini" data-a="atlas">${sf("walk", 18)}<span>足迹 ${G.walks.length}</span></button></div></div>`; }
function walkHTML() { const near = G.finds.find(f => f.t === "店" && f.seen && !f.checked && Math.hypot(f.x - G.me.x, f.y - G.me.y) <= CHECK_M);
  return `<div class="pcard"><div class="pcard__head"><div class="mstreet" id="mstreet">${streetHTML()}</div><button class="mriddle" id="riddleBtn" data-a="riddles" aria-label="今天的谜">${sf("help", 16, 2.2)}<b class="num">${G.riddles.filter(r => r.done).length}/3</b></button></div>
    <div class="pcard__row"><div class="pstat" id="cityStat"><span class="pstat__v">${G.shown.pct.toFixed(1)}%</span><span class="pstat__l">全城的街</span></div>
      <button class="pstat pstat--mid mpocket" id="pocketStat" data-a="pocket" aria-label="口袋，${G.pocket.length} 样"><span class="pstat__v">${G.pocket.length}</span><span class="pstat__l">口袋 · 点开看</span></button>
      <div class="pstat pstat--end" id="loopStat"><span class="pstat__v">${G.loops}</span><span class="pstat__l">圈住的街块</span></div></div></div>
  <div class="pbar ${G.paused ? "" : "pbar--running"}"><div class="pbar__trio">
    <button class="pact" data-a="more" aria-label="更多，打开工具抽屉"><span class="pact__ic"><i class="pic pic--more pact__glyph"></i></span><span class="pact__l">更多</span></button>
    <button class="pact pact--main" id="centre" aria-label="${G.paused ? "继续漫游" : "暂停漫游"}，长按 3 秒结束"><span class="pact__ic pact__ic--main ${G.paused ? "is-go" : "is-pause"}"><svg class="mhold" viewBox="0 0 76 76"><circle cx="38" cy="38" r="35"/></svg><i class="pic ${G.paused ? "pic--play" : "pic--pause"} pact__glyph pact__glyph--main"></i></span><span class="pact__l ${G.paused ? "is-go-t" : "is-pause-t"}" id="centreL">${G.paused ? "继续" : "暂停"}</span></button>
    <button class="pact" data-a="right" aria-label="${near ? "完成探店打卡" : "拍摄探索照片"}"><span class="pact__ic ${near ? "is-ready" : ""}"><i class="pic pic--cam pact__glyph"></i></span><span class="pact__l">${near ? "打卡" : "拍照"}</span></button></div></div>
  <div class="mrail"><button data-a="locate" aria-label="回到我的位置">${sf("arrow", 20, 2.2)}</button></div>`; }
function render() { phone.dataset.screen = G.screen; ui.innerHTML = G.screen === "home" ? homeHTML() : G.screen === "walk" ? walkHTML() : ""; bindCentre(); drawPrompt(); if (G.screen === "home") countUp($("#homePct"), 0, cityPct(), v => v.toFixed(1), 1100, 200);
  let o = ""; if (G.card) o += placeCard(G.card); if (G.reveal) o += revealHTML(); if (G.sheet) o += `<div class="msheet-host"><div class="mdim" data-a="sheet-x"></div><div class="msheet ${G.sheet.full ? "full" : ""}" role="dialog">${X()}${G.sheet.html}</div></div>`;
  if (G.screen === "settle") o += settleHTML(); const key = (G.card ? "c" + G.card.id + (G.card.flip ? 1 : 0) : "") + (G.reveal ? "r" + G.reveal.i + (G.reveal.flip ? 1 : 0) : "") + (G.sheet ? "s" + G.sheet.k : "") + G.screen;
  if (key !== render.key || G.sheet?.dirty) { ov.innerHTML = o; render.key = key; if (G.sheet) G.sheet.dirty = false; if (G.screen === "settle") settleRun(); } placeCardPos(); }
function countUp(el, a, b, f, d = 1300, dl = 0) { if (!el) return; const s = performance.now() + dl; el.textContent = f(a); const fr = t => { if (!el.isConnected) return; const q = clamp((t - s) / d, 0, 1); el.textContent = f(a + (b - a) * easeOut(q)); if (q < 1) requestAnimationFrame(fr); }; requestAnimationFrame(fr); }
function openSheet(k, html, full) { G.sheet = { k, html, full, dirty: true }; G.card = null; render(); }

function placeCard(f) { const d = Math.hypot(f.x - G.me.x, f.y - G.me.y), c = CATC[f.cat] || "#8E8E93", ok = d <= CHECK_M, ph = photoOf(f);
  return `<div class="mcard2 ${G.card.flip ? "flipped" : ""}" id="pcard" data-id="${f.id}" style="--cc:${c};--ci:${ink(c)}" role="dialog" aria-label="${esc(f.name)}"><div class="mc-in">
    <div class="mc-face mc-front"><span class="mc-tag"><i></i>${f.cat}</span><div class="mc-photo" style="background-image:url(${ph})"><span class="mc-turn">↻</span>${X("card-x")}<div class="mc-name"><b>${esc(f.name)}</b><small>${DIST[districtOf(f)][0]} · ${fmtM(d)}</small></div></div>
      ${f.checked ? `<div class="mc-done">${sf("check", 18, 2.6)}已打卡 · 邮票在图鉴里</div>` : `<button class="mbtn" data-a="checkin" data-id="${f.id}" ${ok ? "" : "disabled"}>${ok ? "拍照打卡" : `再走近 ${fmtM(d - CHECK_M)}`}</button>`}</div>
    <div class="mc-face mc-back"><div class="mc-bh"><span><b>${esc(f.name)}</b><small>${f.cat} · ${DIST[districtOf(f)][0]}</small></span><span class="mc-turn">↻</span>${X("card-x")}</div>
      <p>${f.checked ? "你来过了。墙上那张照片里，有你拍的这一张。" : "路过时雾散了，它还是灰的。走近拍一张，它才算是你的。"}</p><div class="mc-who"><i style="background:#F97316">周</i><i style="background:#14B8A6">M</i><i style="background:#A78BFA">林</i><span>3 个人在这儿打过卡</span></div></div></div><span class="mc-tail"></span></div>`; }
function placeCardPos() { const el = $("#pcard"); if (!el || !G.card) return; const [x, y] = w2s(G.card.x, G.card.y), Wc = 290, Hc = 286, L = clamp(x - Wc / 2, 12, CW - Wc - 12); let T = y - 16 - Hc - 12; const tail = T > 96; T = clamp(T, 96, CH - Hc - 280); el.style.left = L + "px"; el.style.top = T + "px"; el.style.setProperty("--tx", clamp(x - L, 26, Wc - 26) + "px"); el.classList.toggle("notail", !tail); }
function checkin(f) { if (!f || f.checked) return; f.checked = true; G.xp += 15; G.photos++; buzz([10, 30, 10]); const fl = document.createElement("div"); fl.className = "mflash"; phone.appendChild(fl); setTimeout(() => fl.remove(), 420); sparks(f.x, f.y, CATC[f.cat] || "#fff", 22, 90); G.fx.push({ k: "ring", x: f.x, y: f.y, c: CATC[f.cat] || "#FFFFFF", t0: performance.now(), dur: 700 });
  const st = { id: "st" + f.id, t: "店", kind: "店", name: f.name, cat: f.cat, line: "打卡盖的邮票。", x: f.x, y: f.y }; G.pocket.push(st); G.walkFinds.push(st); G.card = null; render(); flyToPocket(st); say({ icon: stickerSVG("店", CATC[f.cat] || "#8E8E93", 30), title: `在${f.name}打了卡`, sub: "邮票进了口袋", pri: 1 }); }

function openPocket() { if (!G.pocket.length) { say({ ic: "cat", title: "口袋是空的。", sub: "朝有光的地方走。", pri: 1 }); return; } G.card = null; G.reveal = { i: 0, flip: false }; render(); }
function revealHTML() { const f = G.pocket[G.reveal.i], c = colOf(f), n = G.pocket.length, lab = f.t === "店" ? "邮票" : f.t === "信" ? "雾里的信" : f.t === "灯" ? "一盏灯" : f.t === "路" ? "路牌" : f.kind;
  return `<div class="mrev-host"><div class="mdim" data-a="rev-x"></div><div class="mrev ${G.reveal.flip ? "flipped" : ""}" data-a="rev-flip" style="--cc:${c}" role="dialog" aria-label="口袋里的东西"><div class="mc-in">
    <div class="mc-face mr-front"><span class="mr-n">${G.reveal.i + 1} / ${n}</span><i class="mr-rays"></i><div class="mr-art">${stickerSVG(f.kind, c, 150)}</div><b>${lab}</b><small>轻点翻面</small></div>
    <div class="mc-face mr-back"><div class="mr-art sm">${stickerSVG(f.kind, c, 64)}</div><b>${esc(f.name)}</b><p>${f.t === "灯" ? `「${f.line}」` : f.line}</p>${f.t === "灯" ? `<small>${f.by}留在这儿的</small>` : `<small>${f.street || DIST[districtOf(f)][0]} · 收进图鉴</small>`}</div></div></div>
    <button class="mbtn mrev-next" data-a="rev-next">${G.reveal.i + 1 < n ? "下一样" : "都收好"}</button></div>`; }
function keep(f) { const key = f.t === "灯" ? null : f.t + ":" + f.name; if (key) G.got[key] = { ...f, n: (G.got[key]?.n || 0) + 1 }; }
function revNext() { const n = G.pocket.length; if (G.reveal.i + 1 < n) { G.reveal = { i: G.reveal.i + 1, flip: false }; return render(); } G.pocket.forEach(keep); G.pocket = []; G.reveal = null; render(); updCard(); }

/* sheets */
function riddleSheet() { openSheet("riddles", `<h2>今天的信</h2><p class="mlede">三个谜，先解哪个都行。想不出来，可以要一个提示。</p><div class="mriddles">${G.riddles.map((r, i) => `<div class="mrd ${r.done ? "done" : ""}"><em>${r.done ? sf("check", 16, 3) : r.tag}</em><span><b>${r.text}</b>${r.done ? `<small>解开了 · ${r.answer || "走到底的弄堂"}</small>` : r.hinted ? `<small class="hint">${sf("bulb", 14, 2)}${r.hint}</small>` : ""}</span>${!r.done && !r.hinted ? `<button class="mpill" data-a="hint" data-i="${i}">提示</button>` : ""}</div>`).join("")}</div>`); }
function moreSheet() { const row = (a, ic, t, sub) => `<button class="mrow" data-a="${a}"><i class="mrow-ic">${ic}</i><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span><em>${sf("chev", 14, 2.4)}</em></button>`;
  openSheet("more", `<h2>更多</h2><div class="mgroup">${row("lamp", sf("lamp", 20), "留一盏灯", "在这儿留一句话，给后来的人")}${row("people", sf("person2", 20), "附近的人", `${G.others.length} 个人也在雾里`)}${row("atlas", sf("book", 20), "图鉴和邮票", `${Object.keys(G.got).length} 样 · ${G.stamps.length} 枚`)}</div>
    <div class="mgroup">${row("rules", sf("help", 20), "玩法", "")}${row("settings", sf("gear", 20), "设置", "")}</div>`); }
function rulesSheet() { const kv = (ic, t, d) => `<div class="mkv"><i>${ic}</i><span><b>${t}</b><small>${d}</small></span></div>`;
  openSheet("rules", `<h2>玩法</h2><p class="mlede">雾只沿着你走过的路散开，窄窄一条。散开的雾不会再回来。</p><div class="mgroup pad">${kv(sf("walk", 20), "走完一条街", "一条街走过九成，就算走完，路牌归你。")}${kv(sf("loop", 20), "绕一个圈", "绕回你走过的路上，圈住的雾一下子全散，里面的东西都露出来。")}${kv(sf("bag", 20), "捡东西", "从旁边走过就捡到了，不用点。连着捡有连击。")}${kv(sf("help", 20), "解谜", "信上的谜要自己想。答案都在地图上。")}</div><p class="mfoot">一个片区的街走过 60% 就算点亮。剩下的，愿意走再走。</p>`); }
function lampSheet() { const L = ["这儿的风很舒服。", "抬头看看。", "我今天走到这儿了。", "推荐拐进这条弄堂。"]; openSheet("lamp", `<h2>留一盏灯</h2><p class="mlede">灯会留在你现在站的地方 30 天。路过的人能看到这句话，不会看到你是谁。</p><div class="mchips">${L.map((t, i) => `<button class="${i === 0 ? "on" : ""}" data-a="lamp-pick" data-t="${t}">${t}</button>`).join("")}</div><button class="mbtn" data-a="lamp-put">留在这儿</button>`); G.lampText = L[0]; }
function peopleSheet() { openSheet("people", `<h2>附近的人</h2><p class="mlede">位置只精确到一百米左右。地图上的虚线是他们今天走过的路。</p><div class="mgroup">${G.others.map(o => `<div class="mrow"><i class="mav" style="background:${o.c}">${o.n}</i><span><b>${o.name}</b><small>今天也在雾里走</small></span><button class="mpill" data-a="hello" data-n="${o.name}">打个招呼</button></div>`).join("")}</div>`); }
function settingsSheet() { const tg = (a, on, t, d) => `<button class="mrow mtoggle ${on ? "on" : ""}" data-a="${a}" role="switch" aria-checked="${on}"><span><b>${t}</b><small>${d}</small></span><i></i></button>`;
  openSheet("settings", `<h2>设置</h2><div class="mgroup">${tg("set-fog", G.fogOn, "显示迷雾", "关掉只是不画雾，足迹照常记录")}${tg("set-hide", !G.hidden, "让附近的人看到我", G.hidden ? "已隐身：别人看不到你，你的足迹也不会出现在别人的雾里" : "别人能看到你大概在哪，和你今天走过的路")}</div><p class="mfoot">起点和终点 200 米内的路，从不分享。</p>`); }
function atlasSheet() { const got = Object.values(G.got), cell = f => `<div class="ma-cell"><span>${stickerSVG(f.kind, colOf(f), 54)}</span><b>${esc(f.name)}</b></div>`, signs = got.filter(f => f.t === "路"), places = got.filter(f => f.t === "店");
  const byKind = [...Object.keys(KIND), "信"].map(k => { const mine = got.filter(f => f.kind === k), total = k === "信" ? 6 : G.finds.filter(f => f.kind === k).length; return `<div class="gsect2"><b>${k === "信" ? "雾里的信" : k}</b><span>${mine.length}/${total}</span></div><div class="ma-grid">${mine.map(cell).join("")}${Array.from({ length: Math.min(4, Math.max(0, total - mine.length)) }, () => `<div class="ma-cell empty"><span></span><b>还没找到</b></div>`).join("")}</div>`; }).join("");
  openSheet("atlas", `<h2>图鉴</h2><div class="ma-top"><div><b class="num">${signs.length}</b><small>条街走完</small></div><div><b class="num">${G.loops}</b><small>块圈住</small></div><div><b class="num">${got.length}</b><small>样东西</small></div></div>
    <div class="gsect2"><b>路牌</b><span>${signs.length}/${STREETS.size} 条街</span></div><div class="ma-stamps">${signs.map(f => `<i class="ms" style="--cc:${SIGN_C}"><em>路</em>${esc(f.name)}</i>`).join("") || `<span class="mnone">把一条街从头走到尾，路牌就归你。</span>`}</div>
    <div class="gsect2"><b>邮票</b><span>谜、片区和打卡</span></div><div class="ma-stamps">${[...G.stamps.map(s => `<i class="ms"><em>${s.t}</em>${s.name}</i>`), ...places.map(f => `<i class="ms" style="--cc:${CATC[f.cat]}"><em>${f.cat}</em>${esc(f.name)}</i>`)].join("") || `<span class="mnone">解开一个谜，或者点亮一个片区，就有邮票。</span>`}</div>
    ${byKind}${G.walks.length ? `<div class="gsect2"><b>足迹</b></div><div class="mgroup">${G.walks.map(w => `<div class="mrow"><span><b>${w.title}</b><small>${w.story}</small></span></div>`).join("")}</div>` : ""}`, true); }

/* settlement: no time or distance (owner's ruling) */
function endWalk() { const finds = [...G.walkFinds]; G.pocket.forEach(keep); G.pocket = []; G.reveal = null; G.card = null; G.sheet = null; const st = nearestStreet(G.me.x, G.me.y) || "这一带", from = nearestStreet(G.track[0].x, G.track[0].y) || "家门口", cats = finds.filter(f => f.kind === "店猫").length, solved = G.riddles.filter(r => r.done).length;
  const bits = [G.walkStreets.length ? `把${G.walkStreets.slice(0, 2).join("、")}从头走到了尾` : "", G.walkLoops.length ? `绕了 ${G.walkLoops.length} 个圈` : "", cats ? `碰到 ${cats} 只猫，都没理你` : ""].filter(Boolean);
  const story = `从${from}走到${st}。${bits.length ? bits.join("，") + "。" : "没走完哪条街，也没绕成圈。"}${finds.length ? "" : "口袋是空的，但雾散了一条。也算数。"}这些路，你以后会认得。`;
  G.result = { finds, streets: [...G.walkStreets], loops: [...G.walkLoops], from: G.pctBefore, to: cityPct(), story, solved, track: [...G.track] }; G.walks.unshift({ title: `${st} · 走完 ${G.walkStreets.length} 条街 · 圈住 ${G.walkLoops.length} 块`, story }); G.screen = "settle"; G.prompt = null; G.queue = []; endCoach(); $$(".mslam").forEach(n => n.remove()); render(); }
function settleHTML() { const R = G.result; return `<div class="mset" role="dialog" aria-label="这段足迹"><canvas id="setmap" width="660" height="520"></canvas><div class="ms-body"><small>这段足迹</small>
    <div class="ms-nums"><div><b class="num" id="sn1">0</b><span>走完的街</span></div><div><b class="num" id="sn2">${R.from.toFixed(1)}%</b><span>全城的街</span></div><div><b class="num" id="sn3">0</b><span>圈住的街块</span></div></div>
    <div class="ms-lead ${R.solved ? "ok" : ""}">${R.solved ? sf("check", 16, 2.6) : sf("help", 16, 2)}<span>${R.solved ? `解开了 ${R.solved} 个谜` : "信上的谜还没解开，留到明天"}${R.streets.length ? ` · ${R.streets.join("、")}` : ""}</span></div>
    <div class="ms-finds">${R.finds.map((f, i) => `<i style="animation-delay:${900 + i * 110}ms" title="${esc(f.name)}">${stickerSVG(f.kind, colOf(f), 44)}</i>`).join("") || `<span class="mnone">这次没捡到东西。雾散了也算数。</span>`}</div>
    <div class="ms-story"><i>${CAT}</i><p>${R.story}</p></div>
    <div class="ms-acts"><button class="mbtn" data-a="home">回到护照</button><button class="mbtn ghost" data-a="share">${sf("share", 18, 2.1)}分享</button></div></div></div>`; }
function settleRun() { const R = G.result, cvs = $("#setmap"), g = cvs && cvs.getContext("2d"), t0 = performance.now(); countUp($("#sn1"), 0, R.streets.length, v => Math.round(v), 900, 500); countUp($("#sn2"), R.from, R.to, v => v.toFixed(1) + "%", 1600, 900); countUp($("#sn3"), 0, R.loops.length, v => Math.round(v), 900, 700);
  if (!g || !g.setLineDash) return; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; R.track.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, Rr = Math.max(150, (x1 - x0) / 2 * 1.3, (y1 - y0) / 2 * 1.6), k = 165 / Rr, PX = x => 165 + (x - cx) * k, PY = y => 130 + (y - cy) * k;
  const fr = t => { if (!cvs.isConnected) return; const q = clamp((t - t0 - 250) / 2400, 0, 1), n = Math.max(1, Math.floor(R.track.length * q)); g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = "#0B0B0D"; g.fillRect(0, 0, 330, 260); g.lineCap = g.lineJoin = "round";
    g.beginPath(); for (const r of ROADS) for (let i = 0; i + 3 < r.f.length; i += 2) { if (Math.abs(r.f[i] - cx) > Rr * 1.3 || Math.abs(r.f[i + 1] - cy) > Rr) continue; g.moveTo(PX(r.f[i]), PY(r.f[i + 1])); g.lineTo(PX(r.f[i + 2]), PY(r.f[i + 3])); } g.strokeStyle = "#26262A"; g.lineWidth = 2; g.stroke();
    if (q >= 1) for (const L of R.loops) { g.beginPath(); L.poly.forEach((p, i) => i ? g.lineTo(PX(p.x), PY(p.y)) : g.moveTo(PX(p.x), PY(p.y))); g.closePath(); g.fillStyle = `rgba(245,245,247,${.16 * Math.min(1, (t - t0 - 2650) / 600)})`; g.fill(); }
    for (const [w, a] of [[22, .10], [11, .22], [3.5, 1]]) { g.beginPath(); for (let i = 0; i < n; i++) { const p = R.track[i]; i ? g.lineTo(PX(p.x), PY(p.y)) : g.moveTo(PX(p.x), PY(p.y)); } g.strokeStyle = `rgba(245,245,247,${a})`; g.lineWidth = w; g.stroke(); }
    R.finds.forEach(f => { const idx = R.track.findIndex(p => Math.hypot(p.x - f.x, p.y - f.y) < 60); if (idx >= 0 && idx <= n) { g.beginPath(); g.arc(PX(f.x), PY(f.y), 5, 0, 7); g.fillStyle = colOf(f); g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke(); } });
    const h = R.track[n - 1]; g.beginPath(); g.arc(PX(h.x), PY(h.y), 5.5, 0, 7); g.fillStyle = "#0A84FF"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); if (t - t0 < 3600) requestAnimationFrame(fr); }; requestAnimationFrame(fr); }

/* first walk: three things, taught by doing */
function startCoach() { G.coach = { step: 0 }; coachStep(0); }
function coachStep(k) { if (!G.coach) return; G.coach.step = k; G.queue = G.queue.filter(m => !m.coach); const S = [["往前走", "雾只沿着你走的路散开。用方向键，或长按地图。", "1/3"], ["朝有光的地方走", "雾里的光就是有东西。走过去就捡到了，不用点。", "2/3"], ["绕一个圈", "拐几个弯，绕回你走过的路上。圈住的雾会一下子散开。", "3/3"]][k];
  if (!S) { endCoach(true); say({ ic: "cat", title: "就这三件事：走，捡，圈。", sub: "信上还有三个谜。那个得你自己想。", pri: 3, ms: 5500 }); return; } G.prompt = { ic: "cat", title: S[0], sub: S[1], coach: S[2], until: Infinity }; drawPrompt(); }
function endCoach(done) { if (!G.coach) return; G.coach = null; if (done) LS.set("mist_coach2", "1"); if (G.prompt && G.prompt.coach) { G.prompt = null; drawPrompt(); } }

/* ---------- actions */
function bindCentre() { const b = $("#centre"); if (!b) return; let t0 = 0, raf = 0, held = false; const ring = b.querySelector(".mhold circle"), lab = $("#centreL"), C = 2 * Math.PI * 35;
  const tick = () => { const p = Math.min(1, (performance.now() - t0) / END_HOLD_MS); if (ring) ring.style.strokeDashoffset = C * (1 - p); if (p > .08 && lab) lab.textContent = "松开取消"; if (p >= 1) { held = true; cancelAnimationFrame(raf); buzz([20, 40, 40]); return endWalk(); } raf = requestAnimationFrame(tick); };
  b.onpointerdown = () => { held = false; t0 = performance.now(); if (ring) { ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C; ring.style.opacity = 1; } raf = requestAnimationFrame(tick); };
  const up = e => { cancelAnimationFrame(raf); if (ring) ring.style.opacity = 0; if (held) return; const short = performance.now() - t0 < 350; if (e.type === "pointerup" && short) { G.paused = !G.paused; buzz(8); render(); } else if (lab) lab.textContent = G.paused ? "继续" : "暂停"; };
  b.onpointerup = up; b.onpointercancel = up; b.onpointerleave = e => { if (t0 && !held && performance.now() - t0 > 350) up(e); }; }
document.addEventListener("pointerdown", e => { const b = e.target.closest("#phone button"); if (!b || !b.animate || b.id === "centre") return; b.animate([{ transform: "scale(1)" }, { transform: "scale(.93)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 360, easing: "cubic-bezier(.2,1.4,.4,1)" }); }, true);
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el) return; const a = el.dataset.a;
  if (a === "go") return startWalk();
  if (a === "home") { G.screen = "home"; render.key = ""; return render(); }
  if (a === "sheet-x") { G.sheet = null; return render(); } if (a === "card-x") { G.card = null; return render(); }
  if (a === "more") return moreSheet(); if (a === "rules") return rulesSheet(); if (a === "lamp") return lampSheet(); if (a === "people") return peopleSheet(); if (a === "settings") return settingsSheet(); if (a === "atlas") return atlasSheet(); if (a === "riddles") return riddleSheet();
  if (a === "hint") { G.riddles[+el.dataset.i].hinted = true; buzz(6); return riddleSheet(); }
  if (a === "pocket") return openPocket(); if (a === "locate") { G.holdUntil = 0; G.camGo = null; return; }
  if (a === "right") { const f = G.finds.find(p => p.t === "店" && p.seen && !p.checked && Math.hypot(p.x - G.me.x, p.y - G.me.y) <= CHECK_M); if (f) return checkin(f); G.photos++; buzz(10); const fl = document.createElement("div"); fl.className = "mflash"; phone.appendChild(fl); setTimeout(() => fl.remove(), 420); return toast("拍了一张 · 会留在这段足迹里"); }
  if (a === "checkin") return checkin(G.finds.find(f => f.id === el.dataset.id));
  if (a === "rev-flip") { G.reveal.flip = !G.reveal.flip; buzz(6); return render(); } if (a === "rev-next") return revNext(); if (a === "rev-x") { G.reveal = null; return render(); }
  if (a === "lamp-pick") { G.lampText = el.dataset.t; $$(".mchips button").forEach(b => b.classList.toggle("on", b === el)); return; }
  if (a === "lamp-put") { G.lamps.push({ x: G.me.x, y: G.me.y, text: G.lampText, seenBy: new Set() }); G.sheet = null; render(); buzz([10, 40, 20]); sparks(G.me.x, G.me.y, GOLD, 24, 80); return say({ icon: stickerSVG("灯", GOLD, 30), title: "灯留下了", sub: `「${G.lampText}」会在这儿亮 30 天`, pri: 2 }); }
  if (a === "hello") { el.textContent = "已打招呼"; el.disabled = true; return toast(`向${el.dataset.n}打了个招呼`); }
  if (a === "set-fog") { G.fogOn = !G.fogOn; return settingsSheet(); } if (a === "set-hide") { G.hidden = !G.hidden; return settingsSheet(); }
  if (a === "share") return toast("分享图已生成 · 原型没接分享"); });
document.addEventListener("click", e => { const c = e.target.closest("#pcard"); if (!c || e.target.closest("button")) return; G.card.flip = !G.card.flip; c.classList.toggle("flipped", G.card.flip); buzz(6); render.key = "c" + G.card.id + (G.card.flip ? 1 : 0) + G.screen; });

/* map gestures: drag, pinch, wheel, tap a place, long-press to walk there */
const local = e => { const r = mapEl.getBoundingClientRect(), k = (mapEl.clientWidth || 393) / (r.width || 393); return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
const ptrs = new Map(); let gest = null;
mapEl.addEventListener("pointerdown", e => { mapEl.setPointerCapture?.(e.pointerId); const p = local(e); ptrs.set(e.pointerId, p); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gest = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), z0: G.cam.z }; return; }
  gest = { p, p0: p, moved: false, lp: setTimeout(() => { if (gest && !gest.moved && G.screen === "walk") { gest.long = true; const w = s2w(p[0], p[1]); G.walk = { path: route(G.me, w), i: 0 }; buzz(10); G.fx.push({ k: "ring", x: w.x, y: w.y, c: "#FFFFFF", t0: performance.now(), dur: 600 }); } }, 480) }; });
mapEl.addEventListener("pointermove", e => { if (!ptrs.has(e.pointerId)) return; const p = local(e); ptrs.set(e.pointerId, p); if (!gest) return;
  if (gest.pinch) { if (ptrs.size < 2) return; const [a, b] = [...ptrs.values()]; G.cam.z = clamp(gest.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / gest.pinch, .35, 2.4); return; }
  const dx = p[0] - gest.p[0], dy = p[1] - gest.p[1]; if (!gest.moved && Math.hypot(p[0] - gest.p0[0], p[1] - gest.p0[1]) < 6) return; gest.moved = true; clearTimeout(gest.lp); gest.p = p; G.cam.x -= dx / G.cam.z; G.cam.y -= dy / G.cam.z; G.holdUntil = performance.now() + 3500; G.camGo = null; });
const gup = e => { const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (!gest || !had) return; clearTimeout(gest.lp); const g = gest; if (ptrs.size === 0) gest = null; if (g.pinch || g.moved || g.long || G.screen !== "walk") return; const [x, y] = local(e); let best = null, bd = 24;
  for (const f of G.finds) { if (f.t !== "店" || !f.seen) continue; const [sx, sy] = w2s(f.x, f.y), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = f; } } if (best) { buzz(8); G.card = best; G.card.flip = false; G.holdUntil = performance.now() + 60000; G.camGo = null; G.cam.x = lerp(G.cam.x, best.x, .5); render(); } else if (G.card) { G.card = null; render(); } };
mapEl.addEventListener("pointerup", gup); mapEl.addEventListener("pointercancel", gup);
mapEl.addEventListener("wheel", e => { e.preventDefault(); G.cam.z = clamp(G.cam.z * Math.exp(-e.deltaY * .0015), .35, 2.4); }, { passive: false });
const keys = new Set(); addEventListener("keydown", e => { if (/^(Arrow|[wasdWASD]$)/.test(e.key) && !e.target.closest("input,textarea")) { keys.add(e.key.toLowerCase()); e.preventDefault(); } }); addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
const padEl = $("#pad"), pad = { x: 0, y: 0, on: false }; if (padEl) { const mv = e => { const r = padEl.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } pad.x = x; pad.y = y; $("#padk").style.transform = `translate(${x * 32}px,${y * 32}px)`; };
  padEl.onpointerdown = e => { pad.on = true; padEl.setPointerCapture?.(e.pointerId); mv(e); }; padEl.onpointermove = e => pad.on && mv(e); padEl.onpointerup = padEl.onpointercancel = () => { pad.on = false; pad.x = pad.y = 0; $("#padk").style.transform = ""; }; }

/* ---------- loop */
let lastT = 0, statT = 0;
function step(dt) { G.t += dt; if (zoomAnim) zoomAnim(performance.now()); stepOthers(dt);
  for (const p of G.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.soft) { p.vy += 60 * dt; p.vx *= .97; } } if (G.parts.length) G.parts = G.parts.filter(p => p.life < p.max);
  if (G.screen === "walk" && !G.paused && !G.sheet && !G.reveal) { let vx = pad.x, vy = pad.y; if (keys.has("arrowleft") || keys.has("a")) vx -= 1; if (keys.has("arrowright") || keys.has("d")) vx += 1; if (keys.has("arrowup") || keys.has("w")) vy -= 1; if (keys.has("arrowdown") || keys.has("s")) vy += 1;
    const l = Math.hypot(vx, vy), sp = SPEED * (G.walk && G.walk.fast ? 4 : 1); if (l > .05) { G.walk = null; moveMe(vx / Math.max(1, l) * SPEED * dt, vy / Math.max(1, l) * SPEED * dt); }
    else if (G.walk) { let left = sp * dt; while (left > 0 && G.walk) { const q = G.walk.path[G.walk.i]; if (!q) { G.walk = null; break; } const d = Math.hypot(q.x - G.me.x, q.y - G.me.y); if (d <= left) { moveMe(q.x - G.me.x, q.y - G.me.y); G.walk.i++; left -= d; } else { moveMe((q.x - G.me.x) / d * left, (q.y - G.me.y) / d * left); left = 0; } } }
    else { G.still += dt; if (G.still > STILL_S && G.pocket.length && !G.card && !G.coach && G.still < STILL_S + dt * 2) openPocket(); } }
  if (G.prompt && performance.now() > G.prompt.until) nextPrompt();
  /* the city number eases toward its real value, so it visibly ticks */
  const target = cityPct(); if (Math.abs(target - G.shown.pct) > .0005) { G.shown.pct += (target - G.shown.pct) * Math.min(1, dt * 5); const a = $("#cityStat .pstat__v"); if (a) a.textContent = G.shown.pct.toFixed(1) + "%"; }
  const k = 1 - Math.exp(-dt * 4), now = performance.now(); if (G.camGo && now < G.camGo.until) { G.cam.x += (G.camGo.x - G.cam.x) * k; G.cam.y += (G.camGo.y - G.cam.y) * k; G.cam.z += (G.camGo.z - G.cam.z) * k; G.camBack = true; }
  else if (G.screen === "home") { G.cam.x += (START.x + Math.sin(G.t / 9) * 60 - G.cam.x) * k * .3; G.cam.y += (START.y + 150 + Math.cos(G.t / 11) * 40 - G.cam.y) * k * .3; G.cam.z += (.9 - G.cam.z) * k * .3; }
  else if (now > G.holdUntil) { if (G.camBack) { G.cam.z += (1.15 - G.cam.z) * k; if (Math.abs(G.cam.z - 1.15) < .01) G.camBack = false; } G.cam.x += (G.me.x + Math.cos(G.head) * 26 - G.cam.x) * k; G.cam.y += (G.me.y + Math.sin(G.head) * 26 + 70 / G.cam.z - G.cam.y) * k; }
  const hw = CW / 2 / G.cam.z, hh = CH / 2 / G.cam.z; G.cam.x = clamp(G.cam.x, Math.min(hw, MAP.W / 2), Math.max(MAP.W - hw, MAP.W / 2)); G.cam.y = clamp(G.cam.y, Math.min(hh, MAP.H / 2), Math.max(MAP.H - hh, MAP.H / 2)); }
function loop(t) { const dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; const w0 = performance.now(); step(dt); draw(t); placeCardPos();
  if (G.screen === "walk" && t - statT > 400) { statT = t; updCard(); const r = $(".pact[data-a='right'] .pact__l"), near = G.finds.some(f => f.t === "店" && f.seen && !f.checked && Math.hypot(f.x - G.me.x, f.y - G.me.y) <= CHECK_M); if (r && (r.textContent === "打卡") !== near) render(); const pf = $("#mperf"); if (pf) pf.textContent = `${(performance.now() - w0).toFixed(1)} ms/frame · ${G.W}/${SAMP.length} street points · ${G.track.length} track`; }
  requestAnimationFrame(loop); }

/* ---------- side panel */
const nearestOpen = () => G.finds.filter(f => !f.done && !(f.t === "店" && f.seen)).sort((a, b) => Math.hypot(a.x - G.me.x, a.y - G.me.y) - Math.hypot(b.x - G.me.x, b.y - G.me.y))[0];
function ensureWalk() { if (G.screen !== "walk") { LS.set("mist_coach2", "1"); startWalk(); } G.sheet = null; G.reveal = null; G.card = null; endCoach(); G.paused = false; }
function teleportNear(f, d = 40) { const p = route(f, G.me)[1] || f, L = Math.max(1, Math.hypot(p.x - f.x, p.y - f.y)); G.me.x = f.x + (p.x - f.x) / L * d; G.me.y = f.y + (p.y - f.y) / L * d; G.lastPt = { ...G.me }; G.track.push({ ...G.me }); G.loopFrom = G.track.length - 1; G.cam.x = G.me.x; G.cam.y = G.me.y; G.holdUntil = 0; G.camGo = null; }
/* the smallest closed circuit of streets near c (optionally one that contains `must`): a real block to walk around */
function cycleNear(c, must) { let best = null; const cand = GRAPH.pts.map((p, i) => [Math.hypot(p.x - c.x, p.y - c.y), i]).filter(a => a[0] < 460 && GRAPH.adj[a[1]].length >= 2).sort((a, b) => a[0] - b[0]).slice(0, 60);
  for (const [, s] of cand) for (const [u] of GRAPH.adj[s]) { const D = new Map([[u, 0]]), P = new Map(), H = [[0, u]]; let found = false;
    while (H.length) { let mi = 0; for (let i = 1; i < H.length; i++) if (H[i][0] < H[mi][0]) mi = i; const [d, x] = H.splice(mi, 1)[0]; if (x === s) { found = true; break; } if (d > 1100) break; for (const [v, l] of GRAPH.adj[x]) { if (x === u && v === s) continue; const nd = d + l; if (nd < (D.get(v) ?? Infinity)) { D.set(v, nd); P.set(v, x); H.push([nd, v]); } } }
    if (!found) continue; const poly = []; for (let x = s; x !== undefined; x = P.get(x)) poly.push(GRAPH.pts[x]); const area = polyArea(poly); if (area < LOOP_MIN * 1.6 || (must && !inPoly(must, poly))) continue; if (!best || area < best.area) best = { poly, area }; }
  return best && best.poly; }
function loopPath(c, must) { const cyc = cycleNear(c, must) || cycleNear(c) || cycleNear(G.me); if (!cyc) return route(G.me, c); return [...route(G.me, cyc[0]).slice(0, -1), ...cyc, cyc[0], cyc[1], cyc[2] || cyc[1]].map(p => ({ x: p.x, y: p.y })); }
document.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k === "restart") { LS.set("mist_coach2", ""); return init(); }
  if (k === "home") { G.screen = "home"; G.sheet = G.reveal = G.card = null; endCoach(); render.key = ""; return render(); }
  if (k === "coach") { G.screen = "home"; LS.set("mist_coach2", ""); return startWalk(); }
  if (k === "walk") { ensureWalk(); return render(); }
  if (k === "auto") { ensureWalk(); const f = nearestOpen(); if (f) G.walk = { path: route(G.me, f), i: 0 }; return render(); }
  if (k === "find") { ensureWalk(); const f = G.finds.filter(x => x.t === "物" && !x.done).sort((a, c) => Math.hypot(a.x - G.me.x, a.y - G.me.y) - Math.hypot(c.x - G.me.x, c.y - G.me.y))[0]; if (f) { teleportNear(f, 70); G.walk = { path: [{ x: f.x, y: f.y }], i: 0 }; } return render(); }
  if (k === "pocket") { ensureWalk(); if (!G.pocket.length) G.finds.filter(x => x.t !== "店" && !x.done).slice(0, 3).forEach(f => { f.done = true; G.pocket.push(f); G.walkFinds.push(f); }); return openPocket(); }
  if (k === "place" || k === "checkin") { ensureWalk(); const f = G.finds.filter(x => x.t === "店" && !x.checked).sort((a, c) => Math.hypot(a.x - G.me.x, a.y - G.me.y) - Math.hypot(c.x - G.me.x, c.y - G.me.y))[0]; teleportNear(f, 45); f.seen = true; if (k === "checkin") return checkin(f); G.card = f; G.card.flip = false; G.holdUntil = performance.now() + 60000; return render(); }
  if (k === "street") { ensureWalk(); const st = (G.curSt && STREETS.get(G.curSt) && !STREETS.get(G.curSt).done && STREETS.get(G.curSt)) || [...STREETS.values()].filter(s => !s.done).sort((a, c) => Math.hypot(SAMP[a.ids[0]].x - G.me.x, SAMP[a.ids[0]].y - G.me.y) - Math.hypot(SAMP[c.ids[0]].x - G.me.x, SAMP[c.ids[0]].y - G.me.y))[0];
    for (const id of st.ids) { const s = SAMP[id]; punch(s.x, s.y); if (!s.w) { s.w = true; G.W++; G.DW[s.d]++; st.w++; } } st.done = true; streetDone(st); return; }
  if (k === "loop") { ensureWalk(); G.loopFrom = G.track.length - 1; const lib = G.riddles.find(r => r.k === "loop"); G.walk = { path: lib && !lib.done ? loopPath(lib.at, lib.at) : loopPath(G.me), i: 0, fast: true }; return render(); }
  if (k === "riddle") { ensureWalk(); const r = G.riddles.find(q => !q.done); return solve(r, "答对了。"); }
  if (k === "signal") { ensureWalk(); G.signal = null; G.sigDone = false; spawnSignal(); return render(); }
  if (k === "lamp") { ensureWalk(); return lampSheet(); } if (k === "more") { ensureWalk(); return moreSheet(); } if (k === "riddles") { ensureWalk(); return riddleSheet(); }
  if (k === "tier") { ensureWalk(); const d = districtOf(G.me), need = Math.ceil(DTOT[d] * .6); for (const s of SAMP) { if (G.DW[d] >= need) break; if (s.d !== d || s.w) continue; s.w = true; G.W++; G.DW[d]++; punch(s.x, s.y); const st = s.st && STREETS.get(s.st); if (st) st.w++; } onProgress(); G.cam.z = .5; return render(); }
  if (k === "settle") { ensureWalk(); if (G.track.length < 30) { const f = nearestOpen(); route(G.me, f || { x: G.me.x + 300, y: G.me.y }).forEach(q => moveMe(q.x - G.me.x, q.y - G.me.y)); } return endWalk(); }
  if (k === "atlas") return atlasSheet();
  if (k === "fog") { G.fogOn = !G.fogOn; return; } if (k === "hide") { G.hidden = !G.hidden; return toast(G.hidden ? "已隐身" : "别人能看到你了"); } });

function scalePhone() { const s = innerWidth <= 460 ? Math.min(1, (innerWidth - 24) / 393) : Math.max(.5, Math.min(1, (innerHeight - 32) / 852, (innerWidth - 32) / 393)); document.documentElement.style.setProperty("--s", s); }
function init() { $$("#prompt,.mfly,.mtoast,.mcf,.mslam").forEach(n => n.remove()); G = makeWorld(); maskReset(); G.riddles = makeRiddles(); seedHistory(); render.key = ""; render(); }
addEventListener("resize", scalePhone); scalePhone(); setTheme("light"); init();
const cr = $("#credits"); if (cr) cr.innerHTML = PHC.map(c => `<li>${esc(c.title)} · ${esc(c.artist)} · ${esc(c.license)}</li>`).join("");
window.__mist = { get G() { return G; }, cityPct, STREETS, SAMP }; requestAnimationFrame(loop);
