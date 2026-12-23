/* 星尘、末世、城市的站点小票：用那一站自己的图（stampPic：玩家照片 → 站点图 → 章首图 → 主题色加站名）。纸本本来就有图，不走这里。
   FIN_STAMP(st, T) → 元素，交给 T.stampOf */
function FIN_STAMP(st, T) {
  if (T.look === 'paper') return null;
  const el = stampEl(st, true), pic = h('img', {class: 'fs-p', src: stampPic(st), alt: ''}); el.classList.add('fs', 'fs-' + T.look);
  if (T.look === 'survival') el.querySelector('.pin__en').prepend(pic);
  if (T.look === 'cyber') { const c = el.querySelector('.tkt__c'); c.querySelector('.tkt__band span').textContent = st.n.name.slice(0, 12); c.querySelector('.tkt__body').replaceWith(pic); }
  return el;
}
