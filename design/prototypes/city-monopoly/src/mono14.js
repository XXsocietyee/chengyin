/* ================= v23 · app only (no mini-program capsule) + settings: hide my status on the map ================= */
const SET = { show: true }; try { if (localStorage.getItem("cm_hide_status") === "1") SET.show = false; } catch (e) {}
const GEAR = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-.9a7.6 7.6 0 0 0 2.6 1.5l.5 2.5h4l.5-2.5a7.6 7.6 0 0 0 2.6-1.5l2.3.9 2-3.4z"/></svg>`;
const EYEOFF = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c5.5 0 9 6 9 6a15 15 0 0 1-2.6 3.3M6.5 7.6A15 15 0 0 0 3 12s3.500 6 9 6c1.300 0 2.500-.3 3.600-.8"/></svg>`;
function settingsSheet() { const tog = (a, on, t, sub) => `<button class="gtoggle st-row ${on ? "on" : ""}" data-a="${a}" role="switch" aria-checked="${on}"><span><b>${t}</b><small>${sub}</small></span><i></i></button>`, nav = (a, ic, t) => `<button class="st-nav" data-a="${a}">${i3(ic, 24)}<span>${t}</span><i>›</i></button>`;
  openSheet(`<div class="psheet__grab"></div>${X2()}<div class="gscreen ggoals"><div class="gg-head"><b>设置</b></div>
    <div class="gsect"><b>隐私</b></div>${tog("set-show", SET.show, "在地图上显示我的状态", SET.show ? "别的玩家能看到你现在的位置，和你刚去过哪家店" : "已隐身：别人看不到你的位置和刚去过的店。你的店仍会显示店主是你")}
    <div class="gsect"><b>帮助</b></div><div class="st-list">${nav("set-intro", "memo", "玩法介绍")}${nav("set-coach", "person_walking", "重新走一遍新手引导")}</div>
    <div class="gfoot">城市大富翁只在城瘾 App 里提供</div></div>`); }
function setShow(v) { SET.show = v; try { localStorage.setItem("cm_hide_status", v ? "0" : "1"); } catch (e) {} }
const _render23 = render; render = function () { _render23(); const ui = $("#ui"); if (!ui || ui.querySelector(".gset")) return;
  ui.insertAdjacentHTML("beforeend", `<button class="gset ${SET.show ? "" : "hid"}" data-a="settings" aria-label="${SET.show ? "设置" : "设置，已隐身"}">${GEAR}${SET.show ? "" : `<em>${EYEOFF}</em>`}</button>`); };
/* hidden: your own dot gets a dashed ring, and your check-ins are recorded without your name */
const _loop23 = loop2; loop2 = function (t) { _loop23(t); if (SET.show || G.camOpen || !ctx || !ctx.setLineDash) return; const g = ctx, [x, y] = w2s(G.me.x, G.me.y); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.setLineDash([4, 4]); g.lineDashOffset = -t / 80; g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 17, 0, 7); g.stroke(); g.setLineDash([]); };
const _doCheckin23 = doCheckin2; doCheckin2 = function (s, url) { _doCheckin23(s, url); if (SET.show) return; const h = s.history && s.history[0]; if (h && h.who === "me") { h.anon = true; h.what = "匿名来打过卡"; } setTimeout(() => toast("隐身中 · 这次打卡不显示你的名字"), 3800); };
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el) return; const a = el.dataset.a, stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
  if (a === "settings") { stop(); return settingsSheet(); }
  if (a === "set-show") { stop(); setShow(!SET.show); vib(8); settingsSheet(); return toast(SET.show ? "别人现在能在地图上看到你" : "已隐身 · 别人在地图上看不到你"); }
  if (a === "set-intro") { stop(); G.sheet = null; render(); return showIntro(); }
  if (a === "set-coach") { stop(); G.sheet = null; return coachStart(); } }, true);
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k === "settings") { e.stopImmediatePropagation(); previewState2("map"); settingsSheet(); }
  if (k === "hide-status") { e.stopImmediatePropagation(); previewState2("map"); setShow(!SET.show); render(); toast(SET.show ? "别人现在能在地图上看到你" : "已隐身 · 别人在地图上看不到你"); } }, true);
