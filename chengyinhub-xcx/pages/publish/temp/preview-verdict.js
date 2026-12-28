// 编辑页试玩的判定屏(照「城瘾玩法试玩台」:玩完一整屏涌上来,成功绿、失败红,反馈就写在这一屏)。
// 只在作者自己的手机上算:答案来自他刚填的配置,不经过任何下发通道;正式游玩仍由服务端判定。

const answerText = require('../utils/answer-text.js');

const pickIds = detail => (Array.isArray(detail.optionIds) ? detail.optionIds : [detail.optionId]).filter(Boolean);

/** 本地判一次对错:'win' / 'fail';判不了(估数、比价这类答案在玩法自己那儿)返回 ''。
    台面自己判过的(verdict)照它的;抽卡、扫码玩完就算成功。 */
function judge(advanced, kit, action, detail) {
  const d = detail || {};
  if (!kit) return '';
  if (action === 'verdict') return d.kind === 'fail' ? 'fail' : 'win';
  if (action === 'settled' && (kit.type === 'coinflip' || (kit.type === 'diceroll' && kit.mode !== 'd20'))) return 'win';
  if (action === 'drawn' || action === 'scanned') return 'win';
  if (kit.type === 'typein') return kit.passed ? 'win' : 'fail';
  if (kit.type === 'journeycheck') return kit.receipt && kit.receipt.settled ? (kit.receipt.success ? 'win' : 'fail') : '';
  if (kit.type === 'blindtaste') {
    const answer = advanced && advanced.blindTaste && advanced.blindTaste.answerKey;
    return d.key && answer ? (d.key === answer ? 'win' : 'fail') : '';
  }
  // 排序 / 连线 / 分类:与服务端同一条——整体全对才算过(顺序逐位相等 / 连线集合相等 / 每条都进了对的箱)
  if (kit.type === 'sort' && action === 'submit') {
    const want = (advanced && advanced.sort && advanced.sort.answerOrder) || [];
    const got = Array.isArray(d.order) ? d.order : [];
    return want.length && got.length === want.length && got.every((id, i) => id === want[i]) ? 'win' : 'fail';
  }
  if (kit.type === 'match' && action === 'submit') {
    const key = p => p[0] + '>' + p[1];
    const want = ((advanced && advanced.match && advanced.match.pairs) || []).map(key).sort().join('|');
    return want && (Array.isArray(d.pairs) ? d.pairs : []).map(key).sort().join('|') === want ? 'win' : 'fail';
  }
  if (kit.type === 'classify' && action === 'submit') {
    const want = (advanced && advanced.classify && advanced.classify.answer) || {}, got = d.placement || {};
    const ids = Object.keys(want);
    return ids.length && ids.length === Object.keys(got).length && ids.every(id => got[id] === want[id]) ? 'win' : 'fail';
  }
  // 选字 / 逐字猜词:一格一格比,别名也算;大小写和全半角照服务端 HangmanGameplay
  if (kit.type === 'hangman' && action === 'submit') {
    const seg = (advanced && advanced.hangman) || {}, fold = c => { const k = String(c).normalize('NFKC'); return seg.caseSensitive === true ? k : k.toLowerCase(); };
    const letters = v => Array.from(String(v == null ? '' : v)).filter(c => /[\p{L}\p{Nd}]/u.test(c)).map(fold).join('');
    const got = letters(d.slots ? (kit.slots || []).map(s => (d.slots[s.i] != null ? d.slots[s.i] : s.ch)).join('') : d.input);
    return got && [seg.answer].concat(Array.isArray(seg.aliases) ? seg.aliases : []).some(a => letters(a) === got) ? 'win' : 'fail';
  }
  const qa = advanced && advanced.qa;
  if (kit.type !== 'qa' || !qa) return '';
  if (action === 'shoot') return 'win';
  if (d.mode === 'type') {
    // 与服务端同一规则(AnswerNormalizer):旧的首尾空格 + 大小写仍判对,再多接受全角/NBSP/首尾标点;
    // 多个答案用 、 , ， ; ； 隔开(pages/publish/utils/answer-text.js 的共享分隔符)。
    // 作者加的「其他可接受写法」服务端整条比对(AnswerPolicy.matchesAny),试玩同样认(L04-032)
    const aliases = (advanced.answerPolicy && Array.isArray(advanced.answerPolicy.acceptedAliases)) ? advanced.answerPolicy.acceptedAliases : [];
    return answerText.matchesAnyOf(qa.answerText, d.input) || aliases.some(alias => String(alias || '').trim() && answerText.equivalent(alias, d.input)) ? 'win' : 'fail';
  }
  if (d.mode === 'pick') {
    const options = Array.isArray(qa.options) ? qa.options : [];
    const ids = pickIds(d);
    const chosen = ids.length ? options.filter(o => ids.indexOf(o.id) >= 0) : [options[d.index]].filter(Boolean);
    if (!chosen.length) return 'fail';
    if (qa.multi) {
      const right = options.filter(o => o.correct).map(o => o.id).sort().join('|');
      return chosen.map(o => o.id).sort().join('|') === right ? 'win' : 'fail';
    }
    return qa.judge === false || chosen[0].correct ? 'win' : 'fail';   // 没有对错的题选哪个都算完成,和服务端一致
  }
  return 'win';
}

/** 判定屏上那句话和配图:作者在「结果反馈」里打开了哪一边就带哪一边,没打开就只有对勾 / 两个字。 */
function feedback(advanced, kind, detail, type) {
  const config = advanced || {}, rules = config.outcomeRules || {}, d = detail || {};
  const qa = config.qa || {}, ids = pickIds(d);
  let picked;
  if (d.mode === 'pick' && !qa.multi) {
    picked = (qa.options || []).find((o, i) => ids.length ? o.id === ids[0] : i === d.index);
  } else if (type === 'coinflip' && (d.face === 'HEADS' || d.face === 'TAILS')) {
    picked = config.coinFlip?.[d.face.toLowerCase()];
  } else if (type === 'diceroll' && config.diceRoll?.mode !== 'd20' && config.diceRoll?.diceCount !== 2) {
    picked = config.diceRoll?.faces?.[d.sum - 1];
  } else if (type === 'random' && !(config.random?.drawCount > 1)) {
    picked = config.random?.items?.[d.index];
  } else if (type === 'blindtaste' && d.key) {
    picked = config.blindTaste?.options?.find(o => o.key === d.key);
  }
  // 与 GameplayOutcomeRules.select 一致，选中 after 时整行替换，不拼接另一行的配图。
  const row = picked?.after || (kind === 'win' ? rules.pass : rules.fail) || {};
  const legacy = d.mode === 'pick' && !picked?.after ? picked : null;
  const images = legacy?.fbImgs?.length ? legacy.fbImgs : row.images;
  return {
    text: String(legacy?.fb || '').trim() || (typeof row.reply === 'string' ? row.reply.trim() : ''),
    images: (Array.isArray(images) ? images : []).filter(url => typeof url === 'string' && url).slice(0, 3),
  };
}

/** 找东西试玩:点在图上的百分比坐标(0–100)→ 命中了哪个还没找到的热区 id,没中返回 ''。
    热区坐标是 0–1 的比例,只来自作者本机这份配置,不进 kit。 */
function hiddenHit(advanced, kit, point) {
  const p = point || {};
  if (!kit || !isFinite(p.x) || !isFinite(p.y)) return '';
  const spots = (advanced && advanced.hiddenObject && Array.isArray(advanced.hiddenObject.hotspots)) ? advanced.hiddenObject.hotspots : [];
  const found = {};
  (kit.targets || []).forEach(t => { if (t && t.found) found[t.id] = true; });
  const x = p.x / 100, y = p.y / 100;
  const spot = spots.find((h, i) => {
    const id = h.id || ('t' + i), r = Number(h.r) > 0 ? Number(h.r) : 0.08;
    return !found[id] && Math.hypot(x - Number(h.x), y - Number(h.y)) <= r;
  });
  return spot ? (spot.id || ('t' + spots.indexOf(spot))) : '';
}

/** 剧情选择走一步:下一段的样子和 advanced-game-preview 的 branch 一样;到了终点 ended,没有选项 */
function branchStep(advanced, kit, detail) {
  const steps = (advanced && advanced.branch && Array.isArray(advanced.branch.steps)) ? advanced.branch.steps : [];
  const at = steps.find(s => s.id === kit.stepId), o = at && (at.options || []).find(x => x.id === detail.optionId);
  const step = o && steps.find(s => s.id === o.nextStepId);
  if (!step) return null;
  const str = v => String(v == null ? '' : v).trim();
  return Object.assign({}, kit, { title: str(step.title), body: str(step.body), stepId: step.id, ended: !!step.terminal || !(step.options || []).length,
    options: (step.options || []).map(x => ({ id: x.id, t: str(x.label), fb: '', end: '' })) });
}

/** 新题面交上来一次 → 判完以后的 kit(题面 q-shell 按它演对错);不该判的返回 null。
    话用作者刚填的:选项自己的那句先说,没写才用「答对 / 答错」那两句。 */
function next(advanced, kit, action, detail) {
  const d = detail || {};
  if (!kit || kit.finished) return null;
  if (kit.type === 'branch') return action === 'choose' && !kit.ended ? branchStep(advanced, kit, d) : null;
  const kind = action === 'submit' ? judge(advanced, kit, action, d) : action === 'miss' ? 'fail' : '';
  if (!kind) return null;
  const win = kind === 'win', attempts = (Number(kit.attempts) || 0) + 1, max = Number(kit.maxTries || kit.maxAttempts) || 0;
  const { text, images: feedbackImages } = feedback(advanced, kind, d, kit.type);
  const out = Object.assign({}, kit, { attempts, feedback: text, feedbackImages, finished: win || (max > 0 && attempts >= max) });
  if (kit.type === 'hangman') return Object.assign(out, { solved: win, wrongFeedback: win ? '' : text });
  return Object.assign(out, { passed: win, lastOptionId: d.optionId || '' });
}

module.exports = { judge, feedback, hiddenHit, next };
