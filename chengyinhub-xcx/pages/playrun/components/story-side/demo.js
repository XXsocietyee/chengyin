/* 每个状态一份假数据，只用样例主题《最后一件失物》 */
const base = { show: true, look: 'stardust', pal: 'default', run: null, reduced: false, font: '' };
const at = (data) => Object.assign({}, base, { data });
const side = {
  title: '纸条上的规矩',
  lines: ['纸条是上一任看店的人留的，写给接班的人：', '「有三样东西，不用等人来领，你自己留着。」'],
  gift: '你在登记簿上添了一行：阿蓬，已领走。',
  state: 'idle',
};
const said = [{ text: '在墨点旁边写上「阿蓬」', fs: 26, after: ['它把纸条看了三遍，然后坐得端端正正。'] }];

module.exports = {
  states: {
    idle: at(side),
    fresh: at(Object.assign({}, side, { fresh: true })),
    opening: at(Object.assign({}, side, { state: 'opening' })),
    done: at(Object.assign({}, side, { state: 'done', said })),
    next: at({ way: { kind: 'next', k: '第二章 · 最后一件失物', title: '簿子上的名字' } }),
    end: at({ way: { kind: 'end' } }),
    fin: at({ way: { kind: 'fin', title: '收下最后一张签' } }),
  },
};
