const base = { show: true, look: 'stardust', pal: 'default', run: null, reduced: false, pet: 'peng', petName: '阿' + '蓬' };
const said = { text: '把门留着，等她自己来拿' };
const states = (m) => { const o = {}; Object.keys(m).forEach((k) => { const v = m[k]; o[k] = Object.assign({}, base, v.reduced ? { reduced: true } : {}, { data: v.data }); }); return { states: o }; };
module.exports = { base, said, states };
