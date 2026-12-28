// 背包、线索、证据卡跟着这一局走。行怎么排在 components/panel-items，画在故事页原来的背包和列表卡上。
// 只在开了掷骰的主题里：分包到了，dice-run.js 把这里的方法挂到页面上。

// 只读本局已提交的内容，跳过、未完成和没有回执的站不从题面猜答案。
function submitted(page, run, node, sent) {
  const p = sent.payload;
  if (!p || node.skipped || node.completionMode === 'SKIPPED') return '';
  const words = (sent.kind === 'order' ? run.words : run.echo) || [];
  const text = words.filter(w => w.stop === sent.stop).map(w => w.text).join('、');
  if (text) return text;
  const input = p.input ?? p.text ?? p.answer ?? p.value;
  if (typeof input === 'string' || Number.isFinite(input)) return String(input).trim();
  const scope = page._runSessionScope?.();
  if (scope?.memberId && scope.routeSessionId && String(scope.routeSessionId) === run.sessionId) {
    const mine = page._mineFor?.(node.nodeId);
    if (mine?.t) return mine.t;
    if (mine?.img) return { img: mine.img };
  }
  const opts = node.advancedConfig?.qa?.options;
  if (!Array.isArray(opts)) return '';
  const ids = Array.isArray(p.optionIds) ? p.optionIds : [p.optionId];
  const picks = ids.map(id => opts.find(o => o && id != null && String(o.id) === String(id))).filter(Boolean);
  if (picks.length !== ids.length) return '';
  const labels = picks.map(o => o.label || o.text || o.alt).filter(Boolean).join('、');
  if (labels) return labels;
  const img = picks.length === 1 && (picks[0].img || picks[0].imageUrl);
  return img ? { img } : '';
}

// 照片只进背包的线索页，独立线索抽屉仍只读线索。任务复用同局的作答回显。
function storyPanel(page, panel) {
  function bag(base, current, src) {
    const view = panel.bag(base, current, src);
    const answers = current.answers || [];
    const shots = answers.filter(a => a.kind === 'photo' || a.kind === 'shot');
    view.clues.unshift(...panel.photos({ answers: shots }, src.nodes));
    for (const task of view.taskRows || []) {
      if (task.state !== 'done' || task.id === 'side') continue;
      const sent = answers.find(a => a.nodeId === String(task.id));
      const node = src.nodes.find(n => n.nodeId === task.id);
      if (!sent || !node) continue;
      const own = submitted(page, current, node, sent);
      if (own.img) task.mineImg = own.img;
      else if (own) task.text += ' · ' + own;
    }
    return view;
  }
  return { ...panel, bag };
}

function methods(panel, { toast }) {
  return {
    /** 总控给了新的一份 */
    _bagLive(run) {
      const active = this.data.dice?.on && !this.data.carol;
      this._applyBagRun(run, active ? storyPanel(this, panel) : panel);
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
