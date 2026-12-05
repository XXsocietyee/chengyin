/* ================= v20 · gameplay: season goal, colour sets, reputation bar, regulars, calmer attacks, intro, clusters ================= */
const SEASON = { day: 12, len: 28, prize: "街区之王称号 + ✦500 城币" };
const VN = {};

/* 2 · colour sets: every shop of one type in one district (2+ shops) → rent ×2; owning half a district still gives ×1.2 */
function setOf(s) { if (!s || s.chance) return null; const a = G.shops.filter(x => !x.chance && x.d === s.d && x.cat === s.cat); return a.length >= 2 ? a : null; }
function allSets() { const seen = new Set(), out = []; for (const s of G.shops) { const a = setOf(s); if (!a || seen.has(s.d + s.cat)) continue; seen.add(s.d + s.cat); out.push({ d: s.d, cat: s.cat, shops: a, mine: a.filter(x => x.owner === "me").length }); } return out.sort((p, q) => q.mine / q.shops.length - p.mine / p.shops.length || p.shops.length - q.shops.length); }
const setsDone = () => allSets().filter(x => x.mine === x.shops.length);
function setMult20(s) { if (s.owner === "house") return 1; const a = setOf(s); if (a && a.every(x => x.owner === s.owner)) return 2;
  const all = G.shops.filter(x => x.d === s.d), n = all.filter(x => x.owner === s.owner).length; return n * 2 >= all.length && n > 1 ? 1.2 : 1; }
function setLine(s) { const a = setOf(s); if (!a) return ""; const n = a.filter(x => x.owner === "me").length, done = n === a.length, area = DIST[s.d][0].replace("街区", "");
  const dots = a.map(x => `<i class="${x.owner === "me" ? "on" : x.owner === "house" ? "" : "them"}"></i>`).join("");
  return `<div class="pc-set ${done ? "done" : ""}"><span class="pc-sd">${dots}</span><span>${done ? `已集齐${area}的${s.cat} · 租金 ×2` : `集齐${area} ${a.length} 家${s.cat} → 租金 ×2`}</span><b>${n}/${a.length}</b></div>`; }

/* 1 · season goal: the first unfinished goal lives under the title; tap for all goals */
const GOALS = [
  { ic: "house", t: "拥有 5 家店", v: () => mineList().length, n: 5 },
  { ic: "trophy", t: "集齐 1 组同类店", v: () => setsDone().length, n: 1 },
  { ic: "glowing_star", t: "声望升到 Lv3", v: () => repLv(), n: 3 }];
const goalNow = () => GOALS.find(g => g.v() < g.n) || GOALS[GOALS.length - 1];
/* 3 · reputation: a bar to the next level and what it unlocks */
const repNext = () => { const L = repLv(), lo = REP_TIERS[L], hi = REP_TIERS[L + 1]; return hi == null ? { p: 1, left: 0, unlock: "已满级" } : { p: (G.rep - lo) / (hi - lo), left: hi - G.rep, unlock: REP_UNLOCK[L + 1] }; };
const _hud20 = hudHTML; hudHTML = function () { const g = goalNow(), v = Math.min(g.v(), g.n), r = repNext();
  return _hud20().replace(/<small>徐汇 · 赛季第 12 天<\/small>/, `<button class="ggoal" data-a="goals" aria-label="本季目标"><span class="gg-ring" style="--p:${v / g.n}"></span><span>本季目标 · ${g.t}</span><b class="num">${v}/${g.n}</b><em>剩 ${SEASON.len - SEASON.day} 天</em></button>`)
    .replace(/<b>Lv(\d+)<\/b><\/button>/, `<b>Lv$1</b><span class="repbar" aria-label="离下一级还差 ${r.left} 声望"><i style="width:${Math.round(r.p * 100)}%"></i></span></button>`); };
function goalsSheet() { const days = SEASON.len - SEASON.day, row = g => { const v = Math.min(g.v(), g.n), ok = v >= g.n; return `<div class="gg-row ${ok ? "ok" : ""}">${i3(g.ic, 34)}<span><b>${g.t}</b><i class="gg-bar"><i style="width:${v / g.n * 100}%"></i></i></span><em class="num">${ok ? "✓" : `${v}/${g.n}`}</em></div>`; };
  const sets = allSets().slice(0, 4).map(x => `<div class="gg-set" style="--cc:${CAT[x.cat] || "#8E8E93"}"><i class="pc-dot"></i><span>${DIST[x.d][0].replace("街区", "")} · ${x.cat}</span><span class="pc-sd">${x.shops.map(y => `<i class="${y.owner === "me" ? "on" : y.owner === "house" ? "" : "them"}"></i>`).join("")}</span><b class="num">${x.mine}/${x.shops.length}</b></div>`).join("");
  const r = repNext();
  openSheet(`<div class="psheet__grab"></div>${X2()}<div class="gscreen ggoals">
    <div class="gg-head"><small>第 1 赛季 · 第 ${SEASON.day}/${SEASON.len} 天</small><b>还剩 ${days} 天</b><span class="gg-prize">${i3("trophy", 22)}三个目标都完成：${SEASON.prize}</span></div>
    <div class="gg-list">${GOALS.map(row).join("")}</div>
    <div class="gsect"><b>同类店集齐</b><span>同一街区同类店全归你 → 每家租金 ×2</span></div><div class="gg-sets">${sets}</div>
    <div class="gsect"><b>声望 Lv${repLv()}</b><span>${r.left ? `再 ${r.left} 声望 → ${r.unlock}` : "已满级"}</span></div><i class="gg-bar big"><i style="width:${r.p * 100}%"></i></i></div>`, "full"); }

/* 4 · reasons to come back: first visit +2 声望, third visit onwards = regular (half rent) */
const visitPrice = s => (VN[s.id] || 0) >= 2 ? Math.ceil(rentOf(s) / 2) : rentOf(s);
const _doCheckin20 = doCheckin2; doCheckin2 = function (s, url) { const theirs = s.owner !== "me" && s.owner !== "house", n = (VN[s.id] || 0) + 1, before = repLv(); VN[s.id] = n;
  _doCheckin20(s, url); if (!theirs) return;
  if (n >= 3) { const back = rentOf(s) - visitPrice(s); G.coins += back; } if (n === 1) G.rep += 2;
  const r = repNext(), msg = n === 1 ? `首次到访 · 额外 +2 声望` : n >= 3 ? `常客 · 这次租金半价` : `再来 1 次就是常客（租金半价）`;
  setTimeout(() => toast(`${msg} · ${r.left ? `再 ${r.left} 声望解锁「${r.unlock}」` : "声望满级"}`), 1600); if (repLv() > before) setTimeout(() => celebrate("glowing_star", 12), 900); };

/* 6 · first launch: four cards that teach the loop (Revolut-style, one idea per screen) */
const INTRO = [["camera", "到别人的店拍照打卡", "走到 40 m 内拍一张照。付一点租金给店主，你拿声望，还能看 TA 的留言墙。"],
  ["triangular_flag", "把空店圈下来", "无人持有的店：先免费打卡，再在门口待 60 秒，它就是你的。"],
  ["money_bag", "等别人来交租", "别人来你的店打卡，你就收租。15 天内回来一次才能保住；有人来抢，赶过去掷骰防守。"],
  ["trophy", "集齐同类店，租金翻倍", "同一街区的同类店全归你，每家租金 ×2。本季目标：拥有 5 家店。"]];
function showIntro() { $$("#phone .gintro").forEach(n => n.remove()); let i = 0; const el = document.createElement("div"); el.className = "gintro"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "玩法介绍"); $("#phone").appendChild(el);
  const draw = () => { const [ic, t, b] = INTRO[i]; el.innerHTML = `<button class="gi-skip">跳过</button><div class="gi-slide" key="${i}"><div class="gi-ic">${i3(ic, 120)}</div><h2>${t}</h2><p>${b}</p></div>
    <div class="gi-dots">${INTRO.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div><button class="gi-next">${i === INTRO.length - 1 ? "开始玩" : "下一步"}</button>`;
    el.querySelector(".gi-next").onclick = () => { vib(8); if (++i >= INTRO.length) return done(); draw(); }; el.querySelector(".gi-skip").onclick = done; };
  const done = () => { try { localStorage.setItem("cm_intro_v1", "1"); } catch (e) {} el.classList.add("out"); setTimeout(() => el.remove(), 320); };
  draw(); }
setTimeout(() => { let seen = false; try { seen = !!localStorage.getItem("cm_intro_v1"); } catch (e) {} try { seen = seen || !!localStorage.getItem("cm_coach_v1"); } catch (e) {} if (!seen && !G.card && !G.sheet && !G.camOpen && !G.modal && !G.route && !G.search) coachStart(); }, 5200);

/* 7 · zoomed out: nearby shops of the same type merge into one dot with a count (yours always stay visible) */
let CL = { t: -1, lead: new Map(), skip: new Set() };
function clusterFrame(t) { if (CL.t === t) return; CL = { t, lead: new Map(), skip: new Set() };
  const pts = G.shops.filter(s => s.owner !== "me").map(s => { const [x, y] = w2s(s.x, s.y); return { s, x, y }; }).filter(p => p.x > -40 && p.y > -40 && p.x < CW + 40 && p.y < CH + 40);
  for (const p of pts) { if (CL.skip.has(p.s) || CL.lead.has(p.s)) continue; const grp = pts.filter(q => q !== p && !CL.skip.has(q.s) && !CL.lead.has(q.s) && q.s.cat === p.s.cat && !!q.s.chance === !!p.s.chance && Math.hypot(q.x - p.x, q.y - p.y) < 30);
    if (grp.length) { CL.lead.set(p.s, grp.length + 1); grp.forEach(q => CL.skip.add(q.s)); } } }
const _drawFar20 = drawFar; drawFar = function (g, s, x, y, t) { clusterFrame(t); if (CL.skip.has(s)) return; _drawFar20(g, s, x, y, t); const n = CL.lead.get(s); if (!n) return;
  const col = catC(s), bx = x + 8, by = y - 8; g.save(); g.beginPath(); g.arc(bx, by, 7.5, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#0A0A0B"; g.stroke();
  g.fillStyle = catInk(col); g.font = "800 9px -apple-system"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, bx, by + .5); g.restore(); };

/* actions + side-panel previews */
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a='goals']"); if (!el) return; e.stopImmediatePropagation(); e.preventDefault(); goalsSheet(); }, true);
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k === "intro") { e.stopImmediatePropagation(); showIntro(); }
  if (k === "goals") { e.stopImmediatePropagation(); previewState2("map"); goalsSheet(); }
  if (k === "next-day") { e.stopImmediatePropagation(); G.checked = {}; SEASON.day = Math.min(SEASON.len, SEASON.day + 1); render(); toast(`第 ${SEASON.day} 天 · 可以再去打卡了`); }
  if (k === "set-done") { e.stopImmediatePropagation(); previewState2("map"); const x = allSets()[0]; if (!x) return; x.shops.forEach(s => { s.owner = "me"; s.lastVisit = 0; s.inkT0 = performance.now(); }); render(); celebrate("trophy", 14);
    banner(i3("trophy", 26), `集齐${DIST[x.d][0].replace("街区", "")}的${x.cat}`, `这 ${x.shops.length} 家店租金 ×2`, "×2", CAT[x.cat] || "#8E8E93"); } }, true);
