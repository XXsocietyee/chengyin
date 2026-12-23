// 替身，和 M7-d 的 run-card/trio 同属性。那边合进来后 proto-sheets/index.json 换路径，删这个目录
const { skin } = require('../../../skins/index.js');

const uri = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="${c[0]}" stroke="${c[2]}" stroke-width="1.2" stroke-linejoin="round" d="M20 2 36 11v18L20 38 4 29V11z"/><path fill="none" stroke="${c[2]}" stroke-width="1" d="M20 10 30 27H10zM20 2v8M4 11l16-1 16 1M4 29l6-2M36 29l-6-2M20 38 10 27M20 38l10-11"/></svg>`)}`;

function view(data, look, pal) {
  const s = skin(look, pal);
  return ((data && data.dice) || []).map((d, k) => {
    const c = d.lucky ? [s.luck[4], '#2a1900', '#8a5a10'] : d.ok ? s.dieOk : s.dieNo; /* ds-ok 同 M7-d die-mini 的幸运色 */
    const v = d.kind === 'start' ? d.n : d.total;
    return { k, v, img: uri(c), ink: c[1], say: `掷出 ${v}` };
  });
}

Component({
  properties: { show: Boolean, look: String, pal: String, data: { type: null, value: null } },
  data: { dice: [] },
  observers: { 'show, look, pal, data'(show, look, pal, data) { this.setData({ dice: show ? view(data, look, pal) : [] }); } },
});
