// 1221 P0(夜巡 st1 猜数字,Skyline 下「开始任务」不出玩法,WebView 正常):onAdvancedSession 走哪条分支,vConsole 一条可判。
// 每次先打一条 blockOnScreen:'pending',量到了再打一条 yes/no。path = 走到哪条出口(r5 视图 / 主题挑战 / 主路径);只在 Skyline 且非正式版打;记录只有布尔与固定枚举(不含服务端数据 / 身份 / 题面),开局一次、1.5 s 对准后再一次。
function kitOpenDiag(page, kit, nodeId, path) {
  if (!page || !page.data || !page.data.sky) return;
  let env = 'release';
  try { env = wx.getAccountInfoSync().miniProgram.envVersion; } catch (e) { /* 正式版 */ }
  if (env === 'release') return;
  const id = String(nodeId);
  const shot = (phase) => {
    if (page._playDisposed) return;
    const d = page.data;
    const rec = {
      phase: phase === 'open' ? 'open' : 'settled',
      path: path === 'r5' ? 'r5' : (path === 'challenge' ? 'challenge' : 'main'),
      present: !kit ? 'none' : (kit.present === 'inline' ? 'inline' : 'fullscreen'),
      storyOpen: !!d.chapterFull,
      hasKitView: !!kit,
      estimate: !!kit && kit.type === 'estimate',
      blockInFlow: (d.chapterParas || []).some((p) => p && p.kind === 'kit' && String(p.nodeId) === id),
      entryCard: !!(d.playKit && d.playKit.card),
      fullShown: !!(d.playKit && d.playKit.show && !d.playKit.pop),
      blockOnScreen: 'pending',
    };
    const out = () => { console.info('[sky-diag] kit-open', Object.assign({}, rec)); };
    out();   // 先打:Skyline 列表里不在屏的块 boundingClientRect 永不回调,不能等它
    let h = 0;
    try { h = wx.getWindowInfo().windowHeight; } catch (e) { /* 旧基础库 */ }
    // 块里的台面 .st 与玩法卡 .gk:没有节点 = 'none',高度 0 = 'zero',否则 'some'(z31:块在屏却什么都不画)
    const size = (x) => (!x ? 'none' : (x.height > 0 && x.width > 0 ? 'some' : 'zero'));
    page.createSelectorQuery().select('#kitblk-' + id).boundingClientRect()
      .select('#kitblk-' + id + ' >>> .st').boundingClientRect()
      .select('#kitblk-' + id + ' >>> .gk').boundingClientRect().exec((res) => {
      const r = res && res[0];
      rec.blockOnScreen = r && r.bottom > 0 && (!h || r.top < h) ? 'yes' : 'no';
      rec.block = size(r); rec.stage = size(res && res[1]); rec.card = size(res && res[2]);
      out();   // 回调到了才有第二条;没有第二条 = 块没渲染(不在屏)
    });
  };
  shot('open');
  setTimeout(() => shot('settled'), 1500);
}

module.exports = { kitOpenDiag };
