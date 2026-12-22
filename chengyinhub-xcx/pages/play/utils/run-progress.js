// review-1221 flow P1-2:城市路线中途离开后,票夹写「进行中 · 已走 N 站」、按钮写「继续游戏」(subpackageMember/signup 读同一个键)。
// 只有 pages/play 用:放在分包里,不占主包(startup-perf-guard)。
// 票夹列表接口没有局内进度,这里只记本机最近一次看到的已走站数(按报名号);读不到就照旧不写,不猜。走完 / 一站未走清掉,最多留 30 条。
const KEY = 'cy_run_progress';
function save(regId, done, finished) {
  const id = String(regId || ''), d = finished ? 0 : Number(done) || 0;
  let m;
  try { m = wx.getStorageSync(KEY) || {}; } catch (e) { return; }
  if (!id || (m[id] || 0) === d) return;
  if (d) m[id] = d; else delete m[id];
  const k = Object.keys(m);
  if (k.length > 30) delete m[k[0]];
  try { wx.setStorageSync(KEY, m); } catch (e) { /* 存不上:票夹照旧写「开始游戏」 */ }
}
module.exports = { save, KEY };
