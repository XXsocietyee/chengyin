// 背包、线索、证据卡跟着这一局走。行怎么排在 components/panel-items，画在故事页原来的背包和列表卡上。
// 只在开了掷骰的主题里：分包到了，dice-run.js 把这里的方法挂到页面上。
function methods(panel, { toast }) {
  return {
    /** 总控给了新的一份 */
    _bagLive(run) {
      this._applyBagRun(run, panel);
      const { clueDrawer, evidence, nodes, themeBag } = this.data;
      if (!this._bagRun) { if (clueDrawer.show) this.openClueDrawer(); } else if (clueDrawer.show) this.setData({ 'clueDrawer.rows': panel.clueRows(run, nodes, this._voiceWith ? this._voiceWith(themeBag.clues) : themeBag.clues) });
      if (evidence.show) this.openEvidenceCards();
    },
    /** 站点数据变了，照手里这一份重排 */
    _bagAgain() { if (this._bagRun) this._bagLive(this._bagRun.run); },
    /** 急停、换成按钮版：背包回到原样，还没弹完的「获得」不弹了 */
    _bagOff() { if (this._bagRun) { this._gains = []; this._bagLive(null); } },
    /** 用、丢、装没办成：背包盖着总控的提示条，在这里说，按钮马上松开 */
    _bagFail(notice) {
      if (!this._bagJob || !notice || !notice.owed || notice.owed.op !== 'item') return;
      this._freeBagJob();
      if (this.data.themeBackpackOpen) toast(notice.text);
    },
    /** 按返回：最上面那张收起来。true = 接住了 */
    _bagBack() {
      const d = this.data;
      if (!this._bagRun) return false;
      if (d.clueDrawer.show) this.closeClueDrawer();
      else if (d.evidence.show) this.closeEvidenceCards();
      else if (d.themeBackpackOpen) this.closeThemeBackpack();
      else return false;
      return true;
    },
  };
}

module.exports = { methods };
