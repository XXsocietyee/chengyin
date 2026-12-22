// 圣诞颂歌只在游玩页用的几件:背包里点「拍照」、开局后弹 5 棵树、读本局选的那一带、拒了照片同意后「不拍照，继续」。
// 原在主包 utils/play-boot.js;只有 pages/play 用,挪进分包省主包(startup-perf-guard 主包源码棘轮),行为逐字不变。
const { noOverlayOpen } = require('../../../utils/play-boot.js');

function bagCamera(page) {
  if (page.closeThemeBackpack) page.closeThemeBackpack();
  setTimeout(() => {
    if (page._playDisposed) return;
    const pk = page.data.playKit || {}, k = pk.kit || {};
    if (pk.cam && !k.passed && !k.finished && !k.done && page.openKitStart) { page.openKitStart({ currentTarget: { dataset: { origin: 'card' } } }); return; }
    const c = page.selectComponent('#carolTrees');
    if (c && c.openCamera) c.openCamera(0);
  }, 360);
}

function scheduleTrees(page, tries) {
  clearTimeout(page._treesT);
  const left = tries == null ? 40 : tries;
  page._treesT = setTimeout(() => {
    const n = page.data || {};
    if (page._playDisposed || n.carolTreesShow) return;
    if (!n.chapterFull || !noOverlayOpen(page)) { if (left > 0) scheduleTrees(page, left - 1); return; }
    page.setData({ carolTreesShow: true });
  }, tries == null ? 2500 : 1500);
}

function areaPicked(p) { try { const m = wx.getStorageSync('cy_carol_area_name_v1') || {}; return m[(p._routeState || {}).sessionId] || m['t' + (p.data || {}).topicId] || ''; } catch (e) { return ''; } }

// 拒了照片处理同意:不拍照继续;确认框点了「继续」就是继续 —— 服务端记完这一站,故事自己往下走(z27 西安:以前停在卡上要再点「已完成」)
function skipPhoto(page, err) {
  const m = (err && err.message) || '';
  if (!/拒绝/.test(m)) { if (m) require('../../../utils/toast.js')(m); return; }
  require('../../../utils/modal.js').show({ title: '不拍照，继续？', content: '这一站不留照片，不计入收集。', confirmText: '继续', cancelText: '再想想',
    success: (r) => { if (!r || !r.confirm || page._playDisposed) return; page._skipPhotoNode = String(((page.data.advancedPlay || {}).node || {}).nodeId || ''); page._submitPlayKitAction('textconfirm', {}); } });
}

module.exports = { bagCamera, scheduleTrees, areaPicked, skipPhoto };
