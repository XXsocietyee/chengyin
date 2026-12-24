'use strict';
// 清点那一页的徽章名、卡名：放得下一行就一行；放不下对半分两行，末行不许只剩一个字
const test = require('node:test');
const assert = require('node:assert');
const D = '../../subpackagePass/run-passport/';

// 只认字宽的假画布：一个字就是一个字号宽；别的调用都收下
function fake(seen) {
  const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), set: () => true });
  const state = { font: '10px a' };
  return new Proxy(state, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'measureText') return (s) => ({ width: [...s].length * Number(/([\d.]+)px/.exec(t.font)[1]) });
      if (k === 'fillText') return (s) => seen.push(s);
      return any();
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
}
const NAME = '甲乙丙丁戊己庚辛壬癸子丑';
const make = () => ({ width: 1, height: 1, getContext: () => fake([]) });

for (const look of ['survival', 'stardust', 'city', 'paper']) {
  const { paintGot } = require(`${D}${look}-sum.js`);
  for (const [n, badges, cards] of [3, 5, 6, 8, 12].flatMap((n) => [[n, 3, 0], [n, 0, 3], [n, 6, 6], [n, 1, 1], [n, 1, 0], [n, 0, 1]])) {
    test(`${look}：${n} 个字的名字，徽章 ${badges} 卡 ${cards}`, async () => {
      for (const W of [390, 1000]) {
        const seen = [], name = NAME.slice(0, n), list = (k) => Array.from({ length: k }, () => ({ name, image: '' }));
        await paintGot('wide', { badges: list(badges), badgeTotal: badges, cards: list(cards), rewards: [] }, { x: fake(seen), W, H: W * 0.7, k: 2, D: 2, seed: 7, make, rest: async () => {}, lamps: null });
        const parts = [...new Set(seen.filter((s) => name.includes(s) && s.length))];
        assert.ok(parts.length, '名字没写出来');
        // 几处格子大小不一样，有的一行有的两行；写出来的只许是整个名字，或者对半的那两行
        const cut = Math.ceil(n / 2), two = [name.slice(0, cut), name.slice(cut)], odd = parts.filter((p) => p !== name && !(n > 3 && two.includes(p)));
        assert.deepEqual(odd, [], `W=${W} 写成了 ${parts.join(' / ')}`);
        assert.equal(two.filter((p) => parts.includes(p)).length % 2, 0);
      }
    });
  }
}
