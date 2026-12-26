'use strict';
// 选项对应 DiceRunRules，名称沿用 run-pet-mode。只生成当前展开的一组控件。
function choices(keys, labels) {
  const names = labels.split(' ');
  return keys.split(' ').map((id, i) => ({ id, name: names[i] }));
}
const things = choices('gramo telegraph clock rail portico camera frame mailbox sign gate tree safe well meter radio boat seal crate',
  '留声机 电报机 大钟 石桥栏 石柱廊 老相机 画架 绿信筒 路牌 大门 梧桐树 保险柜 老井 电表 收音机 老船 大印章 木箱');
const parts = choices('crank knob hand rope wing film lens stamp key ring leaf bulb bucket brush coin',
  '摇把 电键帽 指针 麻绳 铜翅膀 胶卷 镜头 邮票 铜钥匙 门环 梧桐叶 灯泡 水桶 毛笔 旧硬币');
const plays = choices('turn code strike catch hide pose fit toss hop light watch dice d20 ask',
  '摇把手 敲电码 卡点敲钟 接东西 躲猫猫 摆姿势 对位置 投东西 跟着跳 木头人 数秒 比大小 掷骰检定 问话');
const papers = choices('card letter poster sketch notice note ticket', '卡片 信 海报 速写 告示 便条 票');
const covers = choices('column tree', '柱子 树');
const stats = choices('hp sta luck', '生命 体力 幸运');
const label = (options, value, fallback) => (options.find(o => o.id === value) || {}).name || fallback;
const list = v => Array.isArray(v) ? v : [];
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

function groups(m, stops, err) {
  const r = m.rest, pets = obj(r.petStops), lost = obj(r.loseGive), echo = obj(r.sayEndIf);
  const row = (key, title, value) => ({ key, title, value, err: err[key] || '' });
  const stations = stops.map((s, i) => {
    const n = i + 1, pet = obj(pets[n]);
    const what = label(plays, pet.play, pet.word || label(things, pet.thing, label(parts, pet.part, '未设置')));
    const quiet = m.quietStops.includes(n);
    return { ...row('petStops.' + n, n + ' ' + s.name, quiet ? '安静 · ' + what : what), playable: !!pet.play && !quiet };
  });
  Object.keys(pets).forEach(n => {
    if (!/^[1-9]\d{0,2}$/.test(n) || Number(n) > stops.length) {
      stations.push(row('orphan:' + n, '无效站号', n));
      stations[stations.length - 1].err = err['petStops.' + n] || '请清除此站的配置';
    }
  });
  return [
    { title: '宠物小游戏', rows: [row('petPaper', '共用纸张', label(papers, r.petPaper, '默认'))].concat(stations) },
    { title: '掷输专属物品', rows: ['mid', 'end'].map(at => row('loseGive.' + at, at === 'mid' ? '路上没掷过' : '结尾没掷过', lost[at] ? lost[at].name || '待填写' : '不送')) },
    { title: '结尾条件回声', rows: [row('sayEndIf', '按路上掷骰结果说', echo.ok && echo.no ? '已设两句' : echo.ok || echo.no ? '已设一句' : '用结尾台词')] },
  ];
}

function fields(r, group, pics) {
  const out = [];
  const text = (key, title, value, max) => out.push({ type: 'text', key, title, value: value == null ? '' : String(value), max });
  const pick = (key, title, value, options, none = '默认') => out.push({
    type: 'pick', key, title, value: label(options, value, value || none),
    options: [{ id: '', name: none }].concat(options).map(o => ({ ...o, on: o.id === (value || '') })),
  });
  const step = (key, title, value, min, max) => out.push({ type: 'step', key, title, value, min, max });
  const button = (key, title, act, danger = false) => out.push({ type: 'button', key: key + ':' + act, path: key, title, act, danger });
  const gift = (key, g, lost) => {
    if (!g) return button(key, '添加物品', 'give');
    text(key + '.name', '物品名', g.name, 12);
    text(key + '.id', '物品编号', g.id, 64);
    const images = list(pics).filter(p => p && p.url);
    if (g.img && !images.some(p => p.url === g.img)) images.unshift({ url: g.img, alt: '当前物品图' });
    if (images.length) pick(key + '.img', '物品图', g.img, images.map((p, i) => ({ id: p.url, name: p.alt || '章节图 ' + (i + 1), img: p.url })), '无图');
    if (!lost) {
      pick(key + '.stat', '使用时增加', g.stat, stats, '只留作纪念');
      if (g.stat) step(key + '.d', '增加点数', g.d || 1, 1, 3);
    }
    button(key, '移除物品', 'remove', true);
  };
  if (group.startsWith('orphan:')) button(group, '清除无效站点', 'remove', true);
  else if (group === 'petPaper') {
    pick(group, '纸张', r.petPaper, papers);
    if (r.petStops != null && obj(r.petStops) !== r.petStops) button('petStops', '清除无效站点配置', 'remove', true);
  }
  else if (group === 'sayEndIf') {
    const echo = obj(r.sayEndIf);
    text('sayEndIf.ok', '路上掷过了，结尾说', echo.ok, 600);
    text('sayEndIf.no', '路上没掷过，结尾说', echo.no, 600);
  } else if (group.startsWith('loseGive.')) gift(group, obj(r.loseGive)[group.split('.')[1]], true);
  else if (/^petStops\.[1-9]\d{0,2}$/.test(group)) {
    const s = obj(obj(r.petStops)[group.split('.')[1]]), k = group + '.';
    pick(k + 'play', '小游戏', s.play, plays, '不玩');
    if (s.play === 'catch' || s.play === 'toss') {
      const toss = s.play === 'toss';
      step(k + 'count', toss ? '投几次' : '接几个', s.count || (toss ? 7 : 10), 3, 20);
      pick(k + 'item', toss ? '投什么' : '接什么', s.item, parts.concat(papers));
    }
    if (s.play === 'hide') pick(k + 'cover', '藏在哪里', s.cover, covers);
    if (s.play === 'd20') {
      if (s.dc == null) button(k + 'dc', '自定掷骰门槛', 'dc');
      else { step(k + 'dc', '至少掷到', s.dc, 2, 20); button(k + 'dc', '恢复默认门槛', 'remove'); }
    }
    pick(k + 'thing', '场景物件', s.thing, things, '无');
    if (!s.thing || s.word) text(k + 'word', '场景大字', s.word, 4);
    pick(k + 'part', '刨出的零件', s.part, parts, '无');
    if (s.play === 'ask') {
      const a = obj(s.ask), items = list(a.items), key = k + 'ask.items';
      text(k + 'ask.open', '开场白', a.open, 120);
      text(k + 'ask.more', '继续问', a.more, 120);
      const hasGift = items.some(x => x && x.give);
      items.forEach((item, i) => {
        const q = obj(item), p = key + '.' + i, backs = list(q.back), title = '问话 ' + (i + 1);
        text(p + '.q', title, q.q, 30);
        text(p + '.say', '回话', q.say, 120);
        backs.forEach((reply, j) => {
          const b = p + '.back.' + j, name = '回应 ' + (j + 1);
          text(b + '.t', name, obj(reply).t, 30);
          text(b + '.say', '回话', obj(reply).say, 120);
          if (j) button(b, '上移' + name, 'up');
          button(b, '删除' + name, 'remove', true);
        });
        if (backs.length < 3) button(p + '.back', '添加回应', 'add');
        if (q.give || !hasGift) gift(p + '.give', q.give, false);
        if (i) button(p, '上移' + title, 'up');
        if (items.length > 1) button(p, '删除' + title, 'remove', true);
      });
      if (items.length < 10) button(key, '添加问话', 'add');
    }
    if (Object.keys(s).length) button(group, '清空这一站的宠物设置', 'remove', true);
  }
  return out;
}

function nextId(r) {
  const ids = new Set();
  const remember = g => { if (g) ids.add(String(g.id)); };
  Object.values(obj(r.loseGive)).forEach(remember);
  Object.values(obj(r.petStops)).forEach(s => list(obj(obj(s).ask).items).forEach(row => remember(obj(row).give)));
  let n = 1;
  while (ids.has('gift_' + n)) n++;
  return 'gift_' + n;
}

// 路径均来自上面的控件。只动所选字段，保留同级的扩展内容；移除最后一项时不留空容器。
function change(r, path, value, act) {
  if (path.startsWith('orphan:')) {
    delete r.petStops[path.slice(7)];
    if (!Object.keys(r.petStops).length) delete r.petStops;
    return;
  }
  const keys = path.split('.'), key = keys.pop(), parents = [];
  let box = r;
  for (const k of keys) {
    if (['__proto__', 'constructor', 'prototype'].includes(k)) return;
    if (!box[k] || typeof box[k] !== 'object') {
      if (/^\d+$/.test(k) && Array.isArray(box)) return;
      box[k] = {};
    }
    parents.push([box, k]);
    box = box[k];
  }
  if (act === 'add') box[key] = list(box[key]).concat({});
  else if (act === 'give') box[key] = { id: nextId(r) };
  else if (act === 'dc') box[key] = 10;
  else if (act === 'up') box.splice(Number(key) - 1, 0, box.splice(Number(key), 1)[0]);
  else if (act === 'remove' || value === '') {
    if (Array.isArray(box)) box.splice(Number(key), 1); else delete box[key];
  } else box[key] = value;
  if (key === 'play') {
    if (!['catch', 'toss'].includes(value)) { delete box.count; delete box.item; }
    if (value !== 'hide') delete box.cover;
    if (value !== 'd20') delete box.dc;
    if (value !== 'ask') delete box.ask;
    else if (!box.ask) box.ask = { items: [{}] };
  }
  if (key === 'stat') { if (!value) delete box.d; else if (box.d == null) box.d = 1; }
  if (key === 'thing' && value) delete box.word;
  if (key === 'word' && value) delete box.thing;
  for (const [parent, k] of parents.reverse()) {
    if (Array.isArray(parent) || Object.keys(parent[k]).length || k === 'give' || k === 'mid' || k === 'end') break;
    delete parent[k];
  }
}

// 半屏可独立打开。未填写的必填项就地提示，完整的协议检查由发布页传入。
function incomplete(r) {
  const errors = {}, blank = v => typeof v !== 'string' || !v.trim();
  function gift(g) {
    if (g == null) return '';
    if (blank(g.name)) return '请填写物品名';
    return !Number.isInteger(g.id) && blank(g.id) ? '请填写物品编号' : '';
  }
  for (const [n, pet] of Object.entries(obj(r.petStops))) {
    if (obj(pet).play !== 'ask') continue;
    const key = 'petStops.' + n, items = list(obj(pet.ask).items);
    if (!items.length) errors[key] = '问话需有 1 到 10 句';
    for (const [i, item] of items.entries()) {
      const row = obj(item);
      const missing = blank(row.q) ? '请填写问话' : blank(row.say) ? '请填写回话'
        : list(row.back).some(b => blank(obj(b).t) || blank(obj(b).say)) ? '请填完回应和回话' : gift(row.give);
      if (missing) { errors[key] = '第 ' + (i + 1) + ' 句' + missing; break; }
    }
  }
  for (const at of ['mid', 'end']) {
    const missing = gift(obj(r.loseGive)[at]);
    if (missing) errors['loseGive.' + at] = missing;
  }
  return errors;
}

module.exports = { groups, fields, change, incomplete };
