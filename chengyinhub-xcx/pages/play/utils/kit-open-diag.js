// 1221 P0 临时诊断(夜巡 st4 分类,末世·黄,Skyline 故事流里卡位空白;WebView 正常)。抓到结论后整段删除。
// 只在 Skyline 且非正式版打;记录只有布尔与固定枚举(不含服务端数据 / 身份 / 题面)。
// 每个阶段先打一条 measured:'pending'(Skyline 列表里不在屏的节点 boundingClientRect 永不回调,不能等它),量到了再打一条。
// 尺寸三档:none 无节点 / zero 零高或零宽 / some 有尺寸。stageSky / cardFrame:台面根是否挂了 st--sky / gk-card。
function kitOpenDiag(page, kit, nodeId) {
  if (!page || !page.data || !page.data.sky) return;
  let env = 'release';
  try { env = wx.getAccountInfoSync().miniProgram.envVersion; } catch (e) { /* 正式版 */ }
  if (env === 'release') return;
  const id = String(nodeId);
  const blk = '#kitblk-' + id;
  const size = (x) => (!x ? 'none' : (x.height > 0 && x.width > 0 ? 'some' : 'zero'));
  const shot = (phase) => {
    if (page._playDisposed) return;
    const d = page.data;
    const rec = {
      phase: phase === 'open' ? 'open' : 'settled',
      present: !kit ? 'none' : (kit.present === 'inline' ? 'inline' : 'fullscreen'),
      classify: !!kit && kit.type === 'classify',
      storyOpen: !!d.chapterFull,
      blockInFlow: (d.chapterParas || []).some((p) => p && p.kind === 'kit' && String(p.nodeId) === id),
      measured: 'pending',
    };
    const out = () => { console.info('[sky-diag] kit-open', Object.assign({}, rec)); };
    out();
    page.createSelectorQuery()
      .select(blk).boundingClientRect()
      .select(blk + ' >>> .st').boundingClientRect()
      .select(blk + ' >>> .g-col').boundingClientRect()
      .select(blk + ' >>> .cf__card').boundingClientRect()
      .select(blk + ' >>> .cf__bins').boundingClientRect()
      .select(blk + ' >>> .st.st--sky').boundingClientRect()
      .select(blk + ' >>> .st.gk-card').boundingClientRect()
      .exec((res) => {
        const r = res || [];
        rec.measured = 'yes';
        rec.block = size(r[0]); rec.stage = size(r[1]); rec.gcol = size(r[2]); rec.cfCard = size(r[3]); rec.cfBins = size(r[4]);
        rec.stageSky = !!r[5]; rec.cardFrame = !!r[6];
        out();
      });
  };
  shot('open');
  setTimeout(() => shot('settled'), 1500);
}

module.exports = { kitOpenDiag };
