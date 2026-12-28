// 七种题的试玩:用玩家那一套题面(cy-q-try → q-shell)。这里只管给它什么、判完换成什么、什么时候收。
// 新题面请不出来(分包没下到、画布起不来、这种填法它不接)就退回原来的试玩画面,题照样能做完。
const preview = require('../utils/publish/advanced-game-preview.js');
const themeLook = require('../utils/publish/theme-look.js');
const verdict = require('./preview-verdict.js');

const STEP = ['sort', 'match', 'classify', 'hangman'];   // 逐项判的四种,kit.type 就是配置段名;选字还有一种是带候选字的打字题
const spelled = kit => kit.type === 'qa' && kit.mode === 'type' && !!kit.letterPool;

/** 当前主题的外观、配色。主题编辑页就在下面那一层;单独编辑玩法时没有主题,用默认 */
function themeOf(pages) {
  const page = (pages || []).slice().reverse().find(p => p && p.route === 'pages/publish/fabu/index'), form = (page && page.data && page.data.formData) || {};
  const look = themeLook.normalizeLook(form.look);
  return { look: look.style.toLowerCase(), pal: (look.palette || 'default').toLowerCase() };
}

/** 提示:先用提示梯子里的文字,没开梯子就用那两条老提示 */
function hintsOf(advanced, form) {
  const ladder = advanced && Array.isArray(advanced.hintLadder) ? advanced.hintLadder.filter(r => r && r.type === 'TEXT').map(r => r.payload) : [];
  return (ladder.length ? ladder : [form && form.hint1, form && form.hint2]).map(v => String(v == null ? '' : v).trim()).filter(Boolean);
}

/** 这副 kit 该不该请新题面。准不准以玩家那边的 contract.kindOf 为准,这里只挡掉肯定不是的 */
function maybe(kit) {
  if (spelled(kit)) return true;
  if (kit.type === 'qa') return kit.mode === 'pick' && !kit.multi && !kit.imageUrl && !kit.audioUrl;
  return kit.type === 'branch' || STEP.includes(kit.type);
}

/** 给 kit 挂上新题面要的东西;不是七种题的原样还回去 */
function dress(kit, advanced, form, theme) {
  if (!kit) return kit;
  const one = k => {
    // 先让作者抛或掷，落定后才显示该面的反馈。点数沿用原试玩配置。
    if (k.type === 'coinflip') return { ...k, previewFace: k.face, face: '' };
    if (k.type === 'diceroll' && k.mode !== 'd20') {
      const faces = (advanced.diceRoll?.faces || []).map(face => typeof face === 'string' ? face : face?.action || '');
      return { ...k, faces, diceCount: k.values.length, previewValues: k.values, values: [] };
    }
    if (!maybe(k)) return k;
    const policy = advanced.answerPolicy || {}, config = STEP.includes(k.type) ? advanced[k.type] : spelled(k) ? Object.assign({}, advanced.qa, { aliases: policy.acceptedAliases }) : null;
    const answer = config ? { config, no: verdict.feedback(advanced, 'fail').text } : null;
    return Object.assign({}, k, { fresh: { look: theme.look, pal: theme.pal, hints: hintsOf(advanced, form), stem: String((form && form.questionName) || '').trim(), answer } });
  };
  const out = one(kit);
  if (Array.isArray(kit.queue)) out.queue = kit.queue.map(one);
  return out;
}

const methods = {
  /** 造试玩的 kit。三个试玩入口都走这里 */
  _pvBuild(advanced, opts) { return dress(preview.buildPreviewKit(advanced, opts), advanced, this.data.formData, themeOf(typeof getCurrentPages === 'function' ? getCurrentPages() : [])); },
  /** 题面交上来一次:本地判完,把结果写回 kit。旧画面里的剧情选择也走这里,不然点了没反应 */
  onPvQuestion(e) {
    const kit = this.data.pvKit, d = e.detail || {};
    if (!kit || !this.data.previewVisible) return false;
    const after = verdict.next(this._pvAdvanced || this.data.advanced, kit, d.action, d.detail);
    if (after) this.setData({ pvKit: after, pvDone: this.data.pvDone || !!(after.ended || after.finished) });
    return !!after;
  },
  /** 一道题看完:后面还排着题就接着上,没有就和「继续故事」一样 */
  onPvQuestionDone() {
    const kit = this.data.pvKit, rest = (kit && kit.queue) || [];
    if (!rest.length) { this.onPvContinue(); return; }
    this.setData({ pvDone: false, pvKit: Object.assign({}, rest[0], { queue: rest.slice(1) }) });
  },
  onPvQuestionFall() { if (this.data.pvKit) this.setData({ pvKit: Object.assign({}, this.data.pvKit, { fresh: null }) }); },
};

module.exports = { themeOf, hintsOf, dress, methods };
