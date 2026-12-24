// 《最后一件失物》的念头、人物、代价。形状同 routeState.thoughts 和 GET /api/play/journey/casebook
const T = [
  { key: 'late', name: '他每天都晚走一刻钟', desc: '登记簿上最后一行，总是比关门晚十五分钟。他在等人。', need: 800, progress: 800, done: true },
  { key: 'tape', name: '带子断过不止一次', need: 1200, progress: 340, done: false },
];
const R = [{ npcId: 11, name: '看店的人', state: 'ally' }, { npcId: 12, name: '摆渡的老赵', state: 'neutral' }, { npcId: null, name: '写明信片的人', state: 'guarded' }];
const C = [{ tag: 'tag.lamp', label: '窗边的灯灭了' }, { tag: 'tag.umbrella', label: '伞留在了渡口，回来时淋了一路雨' }];
const LONG = '登记簿翻到最后几页，墨水洇开，看得出是同一个人在不同的雨天写下的：';
const many = {
  thoughts: [...T, { name: LONG + '他一直没有等到', desc: LONG.repeat(4), done: true }, ...['没有签的那一件', '隔着一条河', '十一年'].map((name) => ({ name, done: false, need: 0, progress: 0 }))],
  relations: [...R, { name: '在阁楼里翻箱子翻了整整一个下午的那位邻居', state: 'guarded' }],
  costs: [...C, ...['钥匙断在锁里', LONG + '湿了一角', '错过末班船'].map((label) => ({ label }))],
};
module.exports = { T, R, C, many, all: { thoughts: T, relations: R, costs: C } };
