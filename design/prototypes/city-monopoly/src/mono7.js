/* ================= v16 · dark look: warm night city + smoked glass (light stays one tap away) ================= */
THEMES.dusk = { land: "#0A0A0B", park: "#0E1A12", water: "#0A1522", bld: "#161618", bldLine: "#1F1F22",
  RF: ["#3C3C42", "#333338", "#29292D", "#29292D", "#252528", "#222225", "#1C1C1F"],
  RC: ["#0A0A0B", "#0A0A0B", "#0A0A0B", "#0A0A0B", "#0A0A0B", "#0A0A0B", null],
  lab: ["#C7C7CC", "#8E8E93"], halo: "rgba(10,10,11,.92)", name: "#F5F5F7",
  wall: "#3A3A3F", roof: "#232326", roofL: "#2E2E32", shadow: "rgba(0,0,0,.5)", haze: "10,10,11" };
function applyLook(dark) { DARK = dark; setTheme(dark ? "dusk" : "light"); artFromTheme(); BC.key = BC.prev = "";
  const ph = $("#phone"); if (ph) ph.classList.toggle("dk", dark); document.documentElement.classList.toggle("dk", dark);
  document.querySelectorAll("[data-p='theme-dark'],[data-p='theme-light']").forEach(b => b.classList.toggle("on", (b.dataset.p === "theme-dark") === dark));
  const m = document.querySelector("meta[name=theme-color]"); if (m) m.content = dark ? "#000000" : "#F5F1EA"; render(); }
window.addEventListener("click", e => { const b = e.target.closest("[data-p='theme-dark'],[data-p='theme-light']"); if (!b) return; e.stopImmediatePropagation(); applyLook(b.dataset.p === "theme-dark"); }, true);
applyLook(true);
