/* 气泡里的数字单独包一层好上色；能点的那句句尾加一颗箭头。各处照旧只写 textContent，这里在画出来之前接手 */
(() => {
  const B = '.pm__bub,.pt__bub,.msg:not(.me)';
  const dress = e => {
    if (!e.querySelector('.bub-n')) [...e.childNodes].forEach(n => { if (n.nodeType !== 3 || !/\d/.test(n.data)) return; n.replaceWith(...n.data.split(/(\d+(?:\.\d+)?)/).filter(Boolean).map(t => /^\d/.test(t) ? h('b', {class: 'bub-n', text: t}) : t)); });
    if (e.matches('.is-act,.od-tip') && e.textContent && !e.querySelector('.bub-go')) e.append(h('i', {class: 'bub-go', 'aria-hidden': 'true'}));
  };
  new MutationObserver(rs => rs.forEach(r => { if (r.target.matches(B)) dress(r.target); else r.addedNodes.forEach(n => n.nodeType === 1 && n.matches('.msg:not(.me),.od-tip') && dress(n)); })).observe(document.body, {childList: true, subtree: true});
})();
