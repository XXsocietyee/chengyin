// 掷骰护照的「这一趟的记录」只读本局结算单，关掉还是同一本护照。
const methods = {
  _bookPanel() {
    const { dice, carol, nodes, pSheet } = this.data;
    if (this._playDisposed || carol || !dice || !dice.on || dice.scene !== 'passport' || pSheet) return;
    const { run } = this._runPanels || {};
    if (!run || !run.enabled || run.phase !== 'DONE' || !run.sessionId || !Array.isArray(nodes) || !nodes.length) return;
    if (!Array.isArray(run.answers) || (run.stat && !run.caps) || (!run.tally && !run.ending && !run.end)) return;
    const stage = this._diceStage && this._diceStage.data;
    if (!stage || !stage.run || stage.run.sessionId !== run.sessionId) return;
    const book = stage.d && stage.d['run-passport'];
    const trip = book && book.trips && book.trips[0];
    if (book && (book.wait || !trip || trip.id !== String(run.sessionId))) return;
    if (!book && (!stage.still || stage.still.do2 !== 'record')) return;
    this.openPSheet('recap');
  },
};

module.exports = { methods };
