/* ================= v22 · less on screen: details open on tap ================= */
/* HUD: title + three chips + one "today" chip. Goal, route and deeds live in a small pop-up behind it. Search is a round button. */
const _hud22 = hudHTML; hudHTML = function () { const L = todayList(), n = L.filter(s => TODAY.seen[s.id]).length;
  return _hud22().replace(/<button class="ggoal"[\s\S]*?<\/button>/g, "").replace(/<button class="ggoal gtoday[\s\S]*?<\/button>/g, "").replace(/<button class="gchip" data-a="deeds"[\s\S]*?<\/button>/, "")
    .replace(/<\/div><\/div>\s*$/, `<button class="gchip gmore" data-a="hud-more" aria-label="今日路线、本季目标和地契册"><span class="gg-ring" style="--p:${n / Math.max(1, L.length)}"></span><b class="num">${n}/${L.length}</b></button></div></div>`); };
const _search22 = searchHTML; searchHTML = function () { return G.search ? _search22() : ""; };
function hudPop() { $$("#phone .gpop-host").forEach(x => x.remove()); const g = goalNow(), v = Math.min(g.v(), g.n), L = todayList(), n = L.filter(s => TODAY.seen[s.id]).length, el = document.createElement("div"); el.className = "gpop-host";
  const row = (a, ic, t, val) => `<button data-a="${a}">${i3(ic, 26)}<span>${t}</span><b class="num">${val}</b><i>›</i></button>`;
  el.innerHTML = `<div class="gpop-dim" data-a="pop-x"></div><div class="gpop" role="menu">${row("today", "person_walking", "今日路线", `${n}/${L.length}`)}${row("goals", "trophy", g.t, `${v}/${g.n}`)}${row("deeds", "framed_picture", "地契册", Object.keys(DEEDS).length)}</div>`;
  $("#phone").appendChild(el); el.querySelectorAll(".gpop button").forEach((b, i) => b.animate && b.animate([{ transform: "translateY(-8px) scale(.96)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: EZ.bouncyMs, delay: i * 40, easing: EZ.bouncy, fill: "backwards" })); }

/* card: the front keeps photo, owner, the two numbers and one button; the rest is on the back, and each reason explains itself when tapped */
const SHORT = [[/ · 打卡要付租/, ""], [/无人持有 · 可以圈下/, "空店 · 可圈"], [/已褪色 · \d+ 天内半价赎回/, "已褪色 · 可半价赎回"]];
const _placeCard22 = placeCard; placeCard = function (s) { let h = _placeCard22(s); if (!h) return h; const t = document.createElement("div"); t.innerHTML = h; const card = t.firstElementChild, front = card.querySelector(".pc-front"), back = card.querySelector(".pc-back");
  const own = front.querySelector(".pc-own"); if (own) SHORT.forEach(([a, b]) => { const last = own.lastChild; if (last && last.nodeType === 3) last.textContent = last.textContent.replace(a, b); });
  const meta = front.querySelector(".pc-name small"); if (meta) meta.textContent = `${area(s)} · ${dm(s)} m`;
  const set = front.querySelector(".pc-set"); if (set) back.insertBefore(set, back.querySelector(".pc-acts"));
  card.querySelectorAll(".pc-cue").forEach(c => c.remove());
  front.querySelector(".pc-photo").insertAdjacentHTML("beforeend", `<span class="pc-turn" aria-hidden="true">↻</span>`); back.querySelector(".pc-bh .pc-x").insertAdjacentHTML("beforebegin", `<span class="pc-turn" aria-hidden="true">↻</span>`);
  back.querySelectorAll(".pc-why").forEach(r => { const sm = r.querySelector("small"); if (!sm) return; r.dataset.a = "why"; r.dataset.tip = sm.textContent; r.setAttribute("role", "button"); sm.remove(); r.insertAdjacentHTML("beforeend", `<i class="pc-more">›</i>`); });
  return t.innerHTML; };
checkinModal = function (s, run) { const P = PEOPLE[s.owner], r = visitPrice(s); return { icon: "camera", title: `在${P.n}的店打卡`, body: "", rows: [["coin", "你付", `−${r} 城币`, "neg"], ["glowing_star", "你得", "+3 声望", "pos"], ["speech_balloon", "解锁", `${s.wall.length} 条留言`]], ok: "拍照打卡", run }; };
function tipPop(row) { $$("#ovl .pc-tip").forEach(x => x.remove()); const card = row.closest(".pc-back"); if (!card) return; const el = document.createElement("div"); el.className = "pc-tip"; el.textContent = row.dataset.tip; el.dataset.a = "tip-x"; card.appendChild(el);
  let y = row.offsetTop || 0, q = row.offsetParent; while (q && q !== card) { y += q.offsetTop || 0; q = q.offsetParent; } el.style.top = (y + (row.offsetHeight || 36) + 2) + "px"; el.animate && el.animate([{ transform: "translateY(-6px) scale(.96)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: EZ.snappyMs, easing: EZ.snappy }); }

document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); const stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
  if ($("#ovl .pc-tip") && (!el || el.dataset.a !== "why")) { $$("#ovl .pc-tip").forEach(x => x.remove()); if (el && el.dataset.a === "tip-x") return stop(); if (!el && e.target.closest("#ovl .gcard")) return stop(); }
  if (!el) return; const a = el.dataset.a;
  if (a === "hud-more") { stop(); return hudPop(); }
  if (a === "pop-x") { stop(); return $$("#phone .gpop-host").forEach(x => x.remove()); }
  if (el.closest(".gpop")) $$("#phone .gpop-host").forEach(x => x.remove());
  if (a === "why") { stop(); vib(6); const open = $("#ovl .pc-tip"), same = open && open.textContent === el.dataset.tip; $$("#ovl .pc-tip").forEach(x => x.remove()); if (!same) tipPop(el); } }, true);
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; $$("#phone .gpop-host").forEach(x => x.remove()); if (b.dataset.p === "hud-more") { e.stopImmediatePropagation(); previewState2("map"); hudPop(); } }, true);
const _render22 = render; render = function () { _render22(); if (G.sheet || G.card || G.camOpen || G.modal) $$("#phone .gpop-host").forEach(x => x.remove());
  const rail = $("#ui .grail"); if (rail && !rail.querySelector("[data-a='search']")) rail.insertAdjacentHTML("afterbegin", `<button class="gr-btn" data-a="search" aria-label="搜索店名、街区或玩家"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg></button>`); };
