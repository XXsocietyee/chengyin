'use strict';
// 发布页在未打开半屏时也要能检查云端草稿。错误按半屏的分组返回，避免同步引用 publishkit 分包。
const parts = 'crank knob hand rope wing film lens stamp key ring leaf bulb bucket brush coin';
const papers = 'card letter poster sketch notice note ticket';
const plays = 'turn code strike catch hide pose fit toss hop light watch dice d20 ask';
const things = 'gramo telegraph clock rail portico camera frame mailbox sign gate tree safe well meter radio boat seal crate';
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const clean = v => typeof v === 'string' ? v.trim() : '';

function errors(run, count) {
  const err = {}, taken = new Set((parts + ' cake charm ticket plaster tea').split(' '));
  let group = 'petPaper';
  const fail = msg => { if (!err[group]) err[group] = msg; };
  const text = (v, label, max, required) => {
    if (v != null && typeof v !== 'string') fail(label + '要填文字');
    else if (required && !clean(v)) fail('请填写' + label);
    else if (clean(v).length > max) fail(label + '最多 ' + max + ' 字');
  };
  const code = (v, label, options) => {
    if (v != null && v !== '' && !options.split(' ').includes(v)) fail('请重新选择' + label);
  };
  const number = (v, label, min, max) => {
    if (v != null && (!Number.isInteger(v) || v < min || v > max)) fail(label + '应为 ' + min + ' 到 ' + max + ' 的整数');
  };
  const gift = (g, lost) => {
    if (!object(g)) return fail('请重新设置物品');
    const id = Number.isInteger(g.id) ? String(g.id) : clean(g.id);
    if (!id || id.length > 64) fail('物品编号需填 1 到 64 字');
    if (lost && taken.has(id)) fail('物品编号重复，请换一个');
    taken.add(id);
    text(g.name, '物品名', 12, true);
    text(g.img, '物品图', 1024);
    const img = clean(g.img);
    if (img && !(/^https:\/\//.test(img) || /^\/(?!\/)/.test(img) && !img.includes('\\') || /^media-asset:[1-9]\d{0,18}$/.test(img))) fail('请重新选择物品图');
    if (lost && (g.stat || g.d != null)) fail('掷输物品不能加状态');
    if (!lost) {
      code(g.stat, '状态', 'hp sta luck');
      if (g.stat) number(g.d, '增加点数', 1, 3);
    }
  };
  const ask = a => {
    if (!object(a) || !Array.isArray(a.items) || !a.items.length || a.items.length > 10) return fail('问话需有 1 到 10 句');
    text(a.open, '开场白', 120);
    text(a.more, '追问', 120);
    let gifts = 0;
    a.items.forEach((row, i) => {
      const prefix = '第 ' + (i + 1) + ' 句';
      if (!object(row)) return fail(prefix + '需要重填');
      text(row.q, prefix + '的问话', 30, true);
      text(row.say, prefix + '的回话', 120, true);
      if (row.give != null) {
        if (++gifts > 1) fail('一站最多送一件物品');
        gift(row.give, false);
      }
      if (row.back == null) return;
      if (!Array.isArray(row.back) || row.back.length > 3) return fail(prefix + '最多接 3 个回应');
      row.back.forEach((reply, j) => {
        const label = prefix + '第 ' + (j + 1) + ' 个回应';
        text(reply && reply.t, label, 30, true);
        text(reply && reply.say, label + '的回话', 120, true);
      });
    });
  };

  code(run.petPaper, '纸张', papers);
  if (run.petStops != null && !object(run.petStops)) fail('请重新配置宠物站点');
  Object.keys(run.petStops || {}).forEach(n => {
    group = 'petStops.' + n;
    const s = run.petStops[n];
    if (!/^[1-9]\d{0,2}$/.test(n) || Number(n) > count) return fail('请重新选择站点');
    if (!object(s)) return fail('请重新配置这一站');
    code(s.thing, '场景物件', things);
    text(s.word, '大字', 4);
    if (s.thing && clean(s.word)) fail('场景物件和大字只能选一样');
    code(s.part, '零件', parts);
    code(s.play, '小游戏', plays);
    const many = ['catch', 'toss'].includes(s.play);
    if ((!many && (s.count != null || s.item != null)) || (s.cover != null && s.play !== 'hide')
        || (s.dc != null && s.play !== 'd20') || (s.ask != null && s.play !== 'ask')) fail('请重新选择小游戏，清除不适用的设置');
    number(s.count, '数量', 3, 20);
    number(s.dc, '门槛', 2, 20);
    code(s.item, '接投物品', parts + ' ' + papers);
    code(s.cover, '藏身处', 'column tree');
    if (s.play === 'ask') ask(s.ask);
  });
  ['mid', 'end'].forEach(at => {
    group = 'loseGive.' + at;
    if (run.loseGive != null && !object(run.loseGive)) fail('请重新设置掷输物品');
    else if (run.loseGive && run.loseGive[at] != null) gift(run.loseGive[at], true);
  });
  group = 'sayEndIf';
  if (run.sayEndIf != null && !object(run.sayEndIf)) fail('请重新设置条件回声');
  else if (run.sayEndIf) ['ok', 'no'].forEach(k => text(run.sayEndIf[k], k === 'ok' ? '掷过回声' : '没掷过回声', 600));
  // DiceRunRules.MAX_BYTES 按 UTF-8 计，中文通常占三个字节。
  const raw = JSON.stringify(run);
  if (raw.length > 40 * 1024 / 3 && encodeURIComponent(raw).replace(/%[0-9A-F]{2}/g, '_').length > 40 * 1024) {
    err.size = '掷骰设置超过 40 KB，请缩短内容';
  }
  return err;
}

module.exports = { errors };
