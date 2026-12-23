'use strict';
// 掷骰一局(run-rules、run-try)在主题详情里的数据和处理器,照 theme-d20-page.js 展开进 fabu Page。
// 填的内容写在 formData.journeyRules.diceRun;没有这一段的主题,这里什么都不写。
const storyInitialState = require('../utils/publish/story-initial-state.js');
const petChoice = require('../../../utils/pet-choice.js');
const { stopsOf, CAP_END } = require('./theme-dice-stops.js');
const refs = require('./theme-dice-refs.js');
const cyToast = require('../../../utils/toast.js');

const parse = raw => { try { return JSON.parse(raw || '{}') || {}; } catch (_) { return {}; } };
const runOf = raw => parse(raw).diceRun || null;
const withRun = (raw, run) => JSON.stringify(Object.assign(parse(raw), { diceRun: run }));
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const pick = (list, v) => { const key = String(v || '').toLowerCase(); return list.indexOf(key) >= 0 ? key : list[0]; };

/** 故事里已有的图,选图题从里面挑 */
function picsOf(chapters) {
  const out = [];
  const add = (url, alt) => { if (url && !out.some(p => p.url === url)) out.push({ url, alt: String(alt || '').trim() }); };
  (chapters || []).forEach(ch => ((ch && ch.blocks) || []).filter(Boolean).forEach(b => {
    if (b.type === 'image') add(b.url, b.altText);
    else if (b.type === 'gallery' || b.type === 'dream') (b.images || []).forEach(p => add(p && p.url, (p && p.line) || b.altText));
  }));
  return out;
}
const endsOf = (form, graph) => (form.routeMode === 'BRANCH_GRAPH' && graph ? graph.terminalNodeIds : []);

/** 组装保存内容用:号照现在的先后换好、空栏去掉。没有掷骰的规则原样返回,一个字不变。不动 formData。 */
function rulesForSave(form, graph) {
  const raw = form.journeyRules || '', run = runOf(raw);
  if (!run) return raw;
  const now = refs.align(run, form.diceRefs, form.chapters, form.themeRuntimeConfig).run;
  return withRun(raw, refs.outgoing(now, stopsOf(form.chapters, endsOf(form, graph))));
}

/**
 * 骰子在下一章的要写章号,可服务端每存一次章号都换新的,逐字核对必然对不上。
 * payload 是只拿来保存和核对的那一份;读回来以后把里面的章号换成「同一位置那一章」的新号再比,放错章照样对不上。
 */
function follower(payload) {
  const raw = payload.journeyRules, run = runOf(raw);
  const at = run && run.afterChapter ? (payload.chapters || []).findIndex(ch => ch && ch.id != null && String(ch.id) === String(run.afterChapter)) : -1;
  return detail => {
    const chapter = at >= 0 && ((detail && detail.chapters) || [])[at];
    if (chapter && chapter.id != null) payload.journeyRules = withRun(raw, Object.assign({}, run, { afterChapter: String(chapter.id) }));
  };
}

/** 发布前:骰子在下一章,而那一章还没存过、没有章号,发出去玩家那边找不到它。 */
function placeIssue(form, graph) {
  const run = runOf(form.journeyRules);
  if (!run || run.enabled !== true) return '';
  const chapters = (form.chapters || []).map((ch, i) => (ch && !ch.id ? Object.assign({}, ch, { id: 'new-' + i }) : ch));
  const now = refs.align(run, form.diceRefs, chapters, form.themeRuntimeConfig).run;
  return /^new-/.test(refs.outgoing(now, stopsOf(chapters, endsOf(form, graph))).afterChapter || '')
    ? '骰子放在还没存过的新章里，换一段，或先存一次草稿再发布' : '';
}

/** 复制草稿用:号换好,写回这一份 formData。 */
function settle(form) {
  const run = runOf(form.journeyRules);
  if (!run) return;
  const next = refs.align(run, form.diceRefs, form.chapters, form.themeRuntimeConfig);
  if (next.run !== run) form.journeyRules = withRun(form.journeyRules, next.run);
  form.diceRefs = next.refs;
}

// diceOn 单独一份:关掉以后 diceRun 还在,只是 enabled=false
const data = { diceRun: null, diceOn: false, diceStops: [], diceEndings: [], dicePics: [], diceLook: 'stardust', dicePal: 'default', dicePet: 'peng', diceSheetOpen: false, diceTryOpen: false };

const methods = {
  /** 内容刚换成云端的:记下每个号是哪一站、哪个结局。saved = 云端那几章,结语还在正文块里。 */
  _captureDice(saved) {
    const form = this.data.formData, run = runOf(form.journeyRules);
    if (!run) { if (form.diceRefs) this.setData({ 'formData.diceRefs': null }); return; }
    const patch = { 'formData.diceRefs': refs.loaded(form.chapters, form.journeyStory) };
    // 别处写进库的结语可能是别的 key,编辑器一存就换成 cap-end,骰子跟着换
    const onCap = run.afterKey && run.afterKey !== CAP_END && (saved || []).some(ch => ch && (!run.afterChapter || String(ch.id) === String(run.afterChapter))
      && (ch.blocks || []).some(b => b && b.type === 'cap' && b.cap === 'end' && b.key === run.afterKey));
    if (onCap && this.data.editScope !== 'WHITELIST') patch['formData.journeyRules'] = withRun(form.journeyRules, Object.assign({}, run, { afterKey: CAP_END }));
    this.setData(patch);
  },
  /** 本机草稿、复制来的草稿:记过的留着,缺的按现在的先后补上。 */
  _keepDiceRefs() {
    const form = this.data.formData;
    if (runOf(form.journeyRules)) this.setData({ 'formData.diceRefs': Object.assign(refs.current(form.chapters), form.diceRefs) });
  },
  _syncDiceRun() {
    const form = this.data.formData, look = (this.data.lookView && this.data.lookView.look) || {};
    let run = runOf(form.journeyRules), who = form.diceRefs || refs.current(form.chapters);
    const patch = {};
    if (run && this.data.editScope !== 'WHITELIST') {
      const next = refs.align(run, form.diceRefs, form.chapters, form.themeRuntimeConfig);
      if (next.run !== run) patch['formData.journeyRules'] = withRun(form.journeyRules, next.run);
      if (JSON.stringify(next.refs) !== JSON.stringify(form.diceRefs)) patch['formData.diceRefs'] = next.refs;
      run = next.run;
      who = next.refs;
    }
    this.setData(Object.assign(patch, {
      diceRun: run, diceOn: !!run && run.enabled === true,
      diceStops: stopsOf(form.chapters, endsOf(form, this._routeGraph)),
      diceEndings: refs.endingsOf(form.chapters, who, form.themeRuntimeConfig),
      dicePics: picsOf(form.chapters),
      diceLook: pick(LOOKS, look.style), dicePal: pick(PALS, look.palette), dicePet: run ? petChoice.current() : 'peng', // 没有掷骰的主题不去读宠物
    }));
  },
  onDiceRunChange(e) {
    if (this.data.editScope === 'WHITELIST') return;
    const form = this.data.formData, value = e.detail.value;
    try {
      const rules = storyInitialState.parse(form.journeyRules);
      if (value.enabled && rules.checkEnabled === true) throw new Error('先关掉 d20 检定');
      rules.diceRun = value;
      const raw = storyInitialState.serializeChanges(form.journeyRules, rules);
      const next = refs.align(value, form.diceRefs, form.chapters, form.themeRuntimeConfig).refs;
      this.setData({ 'formData.journeyRules': raw, 'formData.diceRefs': next, diceRun: value, diceOn: value.enabled === true, dicePet: petChoice.current() });
    } catch (error) {
      this.setData({ diceRun: this.data.diceRun, diceOn: this.data.diceOn }); // 没写进去:表回到原来的样子
      cyToast((error && error.message) || '没有保存成功，请再试一次。');
    }
  },
  onDiceQuestion(e) { // run-try 的 change
    const run = this.data.diceRun;
    if (!run) return;
    const side = Object.assign({ title: '', lines: [], gift: '' }, run.side, { question: e.detail.value });
    if (!side.question) delete side.question;
    const next = Object.assign({}, run, { side });
    if (!side.question && !side.title && !side.lines.length && !side.gift) delete next.side;
    this.onDiceRunChange({ detail: { value: next } });
  },
  onDiceSheet(e) { this.setData({ diceSheetOpen: !!e.detail.open }); },
  onDiceTry(e) { this.setData({ diceTryOpen: !!e.detail.open }); },
};

module.exports = { data, methods, picsOf, rulesForSave, settle, follower, placeIssue };
