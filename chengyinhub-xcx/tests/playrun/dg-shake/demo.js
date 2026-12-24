// node scripts/dice-shot/shot.js tests/playrun/dg-shake --out 目录 --size 390x867
const { one } = require('../../../pages/playrun/components/run-duel/demo.js');
const still = { x: 0, y: -0.76, z: -0.64 }, acc = (x) => ({ emit: ['onAccelerometerChange', Object.assign({}, still, { x })] });
const wave = (n) => Array.from({ length: n }, (_, i) => [acc(Math.sin(i / 14 * 2 * Math.PI) * 2.4), { wait: 20 }]).flat(), calm = (n) => Array.from({ length: n }, () => [acc(0), { wait: 20 }]).flat();
const first = { kind: 'first', dice: [15] }, mid = { kind: 'mid', dice: [18], stat: { hp: 3, sta: 5, luck: 3 }, deeds: [1, 2, 3], clue: true };
const fsm = { downloadFile: (o) => { if (o.fail) o.fail({}); return { abort() {} }; }, getFileSystemManager: () => ({ access: (o) => o.fail && o.fail({}), readFile: (o) => o.fail && o.fail({}), stat: (o) => o.fail && o.fail({}) }) };   // 存在本机的图：当作一张都没有
const scenes = {
  开局: one(first, { steps: [{ wait: 2400 }, { shot: '1-大字' }, { wait: 1900 }, { shot: '2-摇一摇' }, { wait: 260 }, { shot: '3-晃' }] }),
  路上: one(mid, { steps: [{ wait: 800 }, ...calm(20), { shot: '1-摇一摇' }, ...wave(40), { shot: '2-正在摇' }, ...calm(9), { expect: 'act', type: 'roll' }, { wait: 200 }, { shot: '3-掷出去' }] }),
  往上划: one(mid, { wx: { startAccelerometer: (o) => o.fail && o.fail({ errMsg: 'deny' }) }, steps: [{ wait: 1700 }, { shot: '往上划' }] }),
  结尾: one({ kind: 'end', dice: [18], stat: { hp: 5, sta: 5, luck: 1 }, deeds: [1, 2, 3], clue: true }, { steps: [{ wait: 1500 }, { shot: '摇一摇' }] }),
};
Object.keys(scenes).forEach((k) => { scenes[k].wx = Object.assign({}, fsm, scenes[k].wx); });
module.exports = { scenes };
