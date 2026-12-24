// 纪念卡上的「再走一条线」。通关面板没打开过时，页面手里没有这一局的记录，直接叫重玩会当成不能玩；这里先把局号交过去。
// 能不能再玩由服务器说：replayThemeSession 会先重读这一局，不许就不开。
//   page.again({ sessionId, replayAllowed })  → 成没成       page.why()  没成的原因
function createAgain(page) {
  let busy = false;
  return (run) => {
    if (busy || !run || !run.sessionId) return Promise.resolve();
    busy = true;
    return Promise.resolve().then(() => page.again({ sessionId: run.sessionId, replayAllowed: true })).then((ok) => {
      if (ok) return; // 新的一局已经在打开，这一页的不再接
      busy = false;
      page.toast(page.why() || '这一局暂时不能再玩');
    }, () => {
      busy = false;
      page.toast('网络不太好，稍后再试');
    });
  };
}

module.exports = { createAgain };
