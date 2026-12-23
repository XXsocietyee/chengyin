/* 每个状态的假数据。steps 按先后一条条塞给 data。只有这里的数字是编的。 */
const ev = (id, type, k, from, to, at) => ({ id, type, k, from, to, at });
module.exports = {
  looks: ['stardust', 'paper', 'survival', 'cyber'], pals: ['default', 'red', 'yellow', 'blue', 'white'],
  states: {
    掉一颗心: [{ event: ev('a1', 'lose', 'hp', 3, 2) }],
    掉到只剩一颗: [{ event: ev('b1', 'lose', 'hp', 2, 1) }],
    只剩一颗: [{ event: ev('c1', 'last', 'hp', 1, 1) }],
    只剩一颗又做完了: [{ event: ev('d1', 'last', 'hp', 1, 1) }, { event: ev('d1', 'last', 'hp', 1, 1), over: true }],
    掉光: [{ event: ev('e1', 'lose', 'hp', 1, 0) }],
    连掉两颗: [{ event: ev('f1', 'lose', 'hp', 3, 2) }, { event: ev('f2', 'lose', 'hp', 2, 1) }],
    得一颗星: [{ event: ev('g1', 'gain', 'luck', 2, 3) }],
    星已经满了: [{ event: ev('h1', 'gain', 'luck', 5, 5) }],
    心回来: [{ event: ev('i1', 'gain', 'hp', 0, 2) }],
    体力回来: [{ event: ev('j1', 'gain', 'sta', 0, 3) }],
    掷出二十: [{ event: ev('k1', 'nova') }],
    同一件来两次: [{ event: ev('l1', 'lose', 'hp', 4, 3) }, { event: ev('l1', 'lose', 'hp', 4, 3) }]
  }
};
