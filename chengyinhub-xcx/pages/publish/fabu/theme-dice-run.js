'use strict';
// 掷骰一局(run-rules、run-try)在主题详情里的数据和处理器,照 theme-d20-page.js 展开进 fabu Page。
// 填的内容写在 formData.journeyRules.diceRun;没有这一段的主题,这里什么都不写。
const storyInitialState = require('../utils/publish/story-initial-state.js');
const petChoice = require('../../../utils/pet-choice.js');
const { stopsOf, orderChapter, CAP_END } = require('./theme-dice-stops.js');
const extras = require('./theme-dice-extras.js');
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

/** 支线没填完时回 {side, todo},填完了回 null。草稿照存(服务端原样留着),发布时由 publishIssue 拦下。 */
function unfinished(form) {
  const side = (runOf(form.journeyRules) || {}).side, todo = (form.diceRefs || {}).todo || 0;
  return side && (noStory(side) || (side.question && todo)) ? { side, todo } : null;
}
const noStory = side => !String(side.title || '').trim() || !(side.lines || []).some(t => String(t).trim());
/** 服务端不存空的段落、提示和名字,送之前先去掉,存完核对才对得上;整条支线都空就不送。 */
function tidySide(run) {
  if (!run.side) return run;
  const side = Object.assign({}, run.side), full = rows => (rows || []).filter(t => String(t).trim());
  ['title', 'gift'].forEach(k => { if (!String(side[k] || '').trim()) delete side[k]; });
  side.lines = full(side.lines);
  if (!side.lines.length) delete side.lines;
  if (side.question && side.question.hints) {
    side.question = Object.assign({}, side.question, { hints: full(side.question.hints) });
    if (!side.question.hints.length) delete side.question.hints;
  }
  const out = Object.assign({}, run, { side });
  if (!Object.keys(side).length) delete out.side;
  return out;
}

/** 组装保存内容用:号照现在的先后换好、空栏去掉。没有掷骰的规则原样返回,一个字不变。不动 formData。 */
function rulesForSave(form, graph) {
  const raw = form.journeyRules || '', run = runOf(raw);
  if (!run) return raw;
  const now = refs.align(run, form.diceRefs, form.chapters, form.themeRuntimeConfig).run;
  return withRun(raw, refs.outgoing(tidySide(now), stopsOf(form.chapters, endsOf(form, graph))));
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

/** 发布前:支线没填完;骰子在下一章,而那一章还没存过、没有章号,发出去玩家那边找不到它。 */
function publishIssue(form, graph) {
  const run = runOf(form.journeyRules);
  if (!run || run.enabled !== true) return '';
  if (unfinished(form)) return '掷骰的支线还没填完';
  const chapters = (form.chapters || []).map((ch, i) => (ch && !ch.id ? Object.assign({}, ch, { id: 'new-' + i }) : ch));
  const now = refs.align(run, form.diceRefs, chapters, form.themeRuntimeConfig).run;
  const stops = stopsOf(chapters, endsOf(form, graph));
  const outgoing = refs.outgoing(tidySide(now), stops);
  const errors = extras.errors(outgoing, stops.length);
  const key = Object.keys(errors)[0];
  if (key) {
    const where = key.startsWith('petStops.') ? '第 ' + key.split('.')[1] + ' 站' : key === 'loseGive.mid' ? '路上掷输' : key === 'loseGive.end' ? '结尾掷输' : '掷骰设定';
    return where + '：' + errors[key];
  }
  return /^new-/.test(outgoing.afterChapter || '')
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
const data = { diceProblems: {}, diceRun: null, diceOn: false, diceStops: [], diceEndings: [], dicePics: [], diceLook: 'stardust', dicePal: 'default', dicePet: 'peng', diceSheetOpen: false, diceTryOpen: false };

const methods = {
  /** 内容刚换成云端的:记下每个号是哪一站、哪个结局。saved = 云端那几章,结语还在正文块里;held = 没填完的支线,空着的栏云端没有,按本机这份放回去。 */
  _captureDice(saved, held) {
    const form = this.data.formData;
    let run = runOf(form.journeyRules);
    if (!run) { if (form.diceRefs) this.setData({ 'formData.diceRefs': null }); return; }
    const patch = { 'formData.diceRefs': refs.loaded(form.chapters, form.journeyStory) };
    if (this.data.editScope !== 'FULL') { this.setData(patch); return; }
    // 别处写进库的结语可能是别的 key,编辑器一存就换成 cap-end,骰子跟着换
    const onCap = run.afterKey && run.afterKey !== CAP_END && (saved || []).some(ch => ch && (!run.afterChapter || String(ch.id) === String(run.afterChapter))
      && (ch.blocks || []).some(b => b && b.type === 'cap' && b.cap === 'end' && b.key === run.afterKey));
    if (onCap) run = Object.assign({}, run, { afterKey: CAP_END });
    if (held) {
      run = Object.assign({}, run, { side: held.side });
      if (held.todo) patch['formData.diceRefs'].todo = held.todo;
    }
    if (held || onCap) patch['formData.journeyRules'] = withRun(form.journeyRules, run);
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
    if (run && this.data.editScope === 'FULL') {
      const next = refs.align(run, form.diceRefs, form.chapters, form.themeRuntimeConfig);
      if (next.run !== run) patch['formData.journeyRules'] = withRun(form.journeyRules, next.run);
      if (JSON.stringify(next.refs) !== JSON.stringify(form.diceRefs)) patch['formData.diceRefs'] = next.refs;
      run = next.run;
      who = next.refs;
    }
    const stops = stopsOf(form.chapters, endsOf(form, this._routeGraph));
    if (run) patch.dicePet = petChoice.current();
    this.setData(Object.assign(patch, {
      diceRun: run, diceOn: !!run && run.enabled === true,
      diceStops: stops, diceProblems: run ? extras.errors(run, stops.length) : {},
      diceEndings: refs.endingsOf(form.chapters, who, form.themeRuntimeConfig),
      dicePics: picsOf(form.chapters),
      diceLook: pick(LOOKS, look.style), dicePal: pick(PALS, look.palette),
    }));
  },
  onDiceRunChange(e) {
    if (this.data.editScope !== 'FULL') return;
    const form = this.data.formData, value = e.detail.value;
    try {
      const rules = storyInitialState.parse(form.journeyRules);
      if (value.enabled && rules.checkEnabled === true) throw new Error('先关掉 d20 检定');
      rules.diceRun = value;
      const raw = storyInitialState.serializeChanges(form.journeyRules, rules);
      const next = refs.align(value, form.diceRefs, form.chapters, form.themeRuntimeConfig).refs;
      this.setData({ 'formData.journeyRules': raw, 'formData.diceRefs': next, diceRun: value, diceProblems: extras.errors(value, this.data.diceStops.length), diceOn: value.enabled === true, dicePet: petChoice.current() });
    } catch (error) {
      this.setData({ diceRun: this.data.diceRun, diceOn: this.data.diceOn }); // 没写进去:表回到原来的样子
      cyToast((error && error.message) || '没有保存成功，请再试一次。');
    }
  },
  onDiceQuestion(e) { // run-try 的 change
    const run = this.data.diceRun;
    if (!run || this.data.editScope !== 'FULL') return;
    const side = Object.assign({ title: '', lines: [], gift: '' }, run.side, { question: e.detail.value });
    if (!side.question) delete side.question;
    const next = Object.assign({}, run, { side });
    if (!side.question && !side.title && !side.lines.length && !side.gift && Object.keys(side).length === 3) delete next.side;
    this.onDiceRunChange({ detail: { value: next } });
    if (this.data.formData.diceRefs) this.setData({ 'formData.diceRefs': Object.assign({}, this.data.formData.diceRefs, { todo: side.question ? e.detail.issues || 0 : 0 }) });
  },
  onDiceSheet(e) { this.setData({ diceSheetOpen: !!e.detail.open }); },
  onDiceTry(e) { this.setData({ diceTryOpen: !!e.detail.open }); },
};

module.exports = { data, methods, picsOf, orderChapter, runOf, rulesForSave, settle, follower, publishIssue, unfinished };
