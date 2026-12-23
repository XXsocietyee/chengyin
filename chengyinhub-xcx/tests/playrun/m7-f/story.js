'use strict';
// 《最后一件失物》的八站，形状和 /api/play/nodes 归一以后一样；状态从合同 samples.json 取，不够的在上面改几个字段。
const path = require('node:path');
const samples = require(path.join(__dirname, '../../../../contract/dice-run/samples.json'));
const pick = (opts) => ({ qa: { options: opts.map((text, i) => ({ id: 'abcd'[i], text })) } });
const NAMES = ['没有签的那一件', '洇开的两个字', '断成四截的带子', '登记簿上的四个人', '阁楼的箱子', '十一年', '隔着一条河', '天亮以前'];
const CFG = {
  0: { qa: { options: ['clock', 'radio', 'tape', 'card'].map((k, i) => ({ id: 'abcd'[i], imageUrl: `https://example.com/${k}.jpg` })) } },
  5: pick(['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了']),
  6: pick(['带子里的那句话', '阿蓬的尾巴', '窗边的灯', '登记簿']),
  7: { branch: { start: 'go', steps: { go: { options: [{ id: 'a', text: '把门留着，等她自己来拿' }, { id: 'b', text: '抱上录音机，给她送过河去' }] } } } },
};
const nodes = (done, more) => NAMES.map((name, i) => ({ nodeId: 9001 + i, id: 9001 + i, name, done: i < done, chapterId: 701 + Math.floor(i / 2), passText: `作者写的第 ${i + 1} 句`, picUrl: '', advancedConfig: CFG[i] || {}, ...(more || {})[i] }));
const clone = (v) => JSON.parse(JSON.stringify(v));
const run = (name, more) => ({ ...clone(samples[name]), ...clone(more || {}) });
const sent = (list) => list.map(([stop, kind, payload]) => ({ stop, nodeId: String(9000 + stop), kind, payload }));
const WAYS = { cake: ['桂花糕', 'sta', 2], charm: ['护身符', 'luck', 1], ticket: ['旧车票', null, 0], plaster: ['创可贴', 'hp', 1], tea: ['凉茶', 'sta', 3] };
const item = (stop, id, where) => ({ stop, id, in: where || 'bag', name: WAYS[id][0], ...(WAYS[id][1] ? { stat: WAYS[id][1], d: WAYS[id][2] } : {}) });
module.exports = { samples, nodes, run, sent, item, NAMES, clone };
