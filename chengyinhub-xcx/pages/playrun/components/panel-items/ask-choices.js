'use strict'
function askChoices(run, theme, nameOf) {
  const text = v => typeof v === 'string' && v.trim()
  const bag = Array.isArray(run.items) ? run.items.filter(x => x && x.in === 'bag' && !x.pending &&
    text(x.id) && Number.isInteger(x.stop) && x.stop > 0 && text(x.name)) : []
  const choices = bag.map(x => {
    const same = bag.filter(b => b.name === x.name)
    const here = same.filter(b => b.stop === x.stop)
    let t = same.length > 1 ? x.name + ' · ' + x.stop : x.name
    if (here.length > 1 && (x.from || here.filter(b => !b.from).length > 1)) {
      const origin = here.filter(b => b.from === x.from).length === 1 && { ask: '问话', part: '零件', touch: '触摸' }[x.from]
      t += ' · ' + (origin || here.indexOf(x) + 1)
    }
    const part = x.from === 'part', stat = nameOf(x.stat), at = '第' + x.stop + '站'
    const use = part ? at + '用的零件。' : stat && x.d > 0 ? stat + ' +' + x.d : '留作纪念吧。'
    return { i: [x.stop, x.from, x.id].join(':'), label: t, t: '出示「' + x.name + '」',
      key: JSON.stringify([x.stop, x.from, x.id, x.name, x.stat, x.d]),
      say: '还记得这件东西吗？', back: [
        { t: '哪儿来的？', say: at + (part ? '挖到的。' : x.from === 'ask' ? '聊着聊着拿到的。' : x.from === 'touch' ? '摸到的。' : '拿到的。') },
        { t: part ? '在哪儿用？' : stat ? '能补什么？' : '能用掉吗？', say: use }
      ] }
  })
  choices.push(...theme)
  const { clue, side } = run
  if (text(clue)) choices.push({ i: 'clue', key: 'clue:' + clue, t: '线索说了什么？', say: clue })
  if (side && side.done === true && text(side.gift)) choices.push({ i: 'side', key: 'side:' + side.gift, t: '支线留下了什么？', say: side.gift })
  return choices
}

function themeChoices(receipt, revision) {
  return receipt.items
    .map(({ id, name, quantity }, i, all) => ({
      i: 'theme:' + id + ':' + revision, key: JSON.stringify([id, name, quantity, receipt.version]),
      t: name + ' · 主题' + (all.some((x, j) => j !== i && x.name === name) ? i + 1 : ''),
      say: '还记得这件东西吗？', back: [{ t: '还有几件？', say: '背包里还有 ' + quantity + ' 件。' }]
    }))
}

module.exports = { askChoices, themeChoices }
