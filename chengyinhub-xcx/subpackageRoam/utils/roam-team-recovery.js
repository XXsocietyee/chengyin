'use strict'
const { createRecovery } = require('../shared/utils/team-event-command.js')
const { exactId, reader, sameReader } = require('../../utils/user-character.js')
const i18n = require('../../utils/i18n')
require('../i18n/roamTeamCmd')
const tt = (k, p) => i18n.t('roamTeamCmd', k, p)
const FINAL = ['APPLIED', 'REJECTED', 'CANCELLED']
function dispose(host) {
  if (host._teamRecoveries) host._teamRecoveries.dispose()
  host._teamRecoveries = null
  host.setData({ teamCommandRows: [], teamCommandError: '', busy: false })
}
function mount(host, app, platform) {
  // L05-150:隐藏时已 dispose 并清过面板;回来重挂时没有旧实例就不再多写一次空数据
  if (host._teamRecoveries) dispose(host)
  const actor = reader(app), instances = new Map(), rows = new Map()
  let stopped = false, scanError = false
  const current = () => !stopped && !host._hidden && !host._unloaded && sameReader(app, actor)
  function render() {
    if (!current()) return
    const visible = Array.from(rows.values()).filter(v => v.state || v.busy)
    host.setData({ teamCommandRows: visible, busy: visible.some(v => v.busy) })
  }
  function ensure(value) {
    const targetId = exactId(value)
    if (!current() || scanError || !actor.id || !actor.token || !targetId) return null
    if (!instances.has(targetId)) {
      // 第十一轮 g2(j4 F1):终态回执静默归档(settle),面板只列结果未知的原请求;不露队伍号、成员号、请求号。
      const instance = createRecovery({ app, platform, domain: 'TEAM', targetId, settle: true,
        changed(value) {
          if (!current()) return
          const input = value.input || {}
          rows.set(targetId, { targetId, state: value.card || value.busy ? value.state : '',
            label: value.label, message: value.message, busy: value.busy,
            terminal: FINAL.includes(value.state),
            detail: input.action === 'apply' ? String(input.message || '')
              : input.action === 'handle' ? (input.approved ? tt('approve') : tt('reject')) : '' })
          render()
        },
        terminal(receipt, command) { if (current()) host.afterTeamCommandTerminal(receipt, command) },
      })
      instances.set(targetId, instance)
    }
    return instances.get(targetId)
  }
  const manager = {
    current,
    start(target, action, input) {
      const instance = ensure(target)
      if (!instance) {
        if (current() && !scanError) host.setData({ teamCommandError: tt('unavailable') })
        return Promise.resolve()
      }
      return instance.start(action, input)
    },
    act(target, action) {
      if (!current() || !['query', 'retry', 'cancel', 'acknowledge'].includes(action)) return
      const instance = instances.get(exactId(target))
      if (instance) instance[action]()
    },
    dispose() { stopped = true; instances.forEach(instance => instance.dispose()) },
  }
  host._teamRecoveries = manager
  if (!actor.id || !actor.token) return manager
  try {
    const info = platform.getStorageInfoSync()
    if (!info || !Array.isArray(info.keys)) throw Error('invalid storage inventory')
    const prefix = 'cy-team-event-command-v1:' + actor.id + ':TEAM:'
    info.keys.forEach(key => {
      if (typeof key !== 'string' || !key.startsWith(prefix)) return
      const target = key.slice(prefix.length)
      if (exactId(target) === target) ensure(target)
    })
  } catch (_) {
    scanError = true
    if (current()) host.setData({ teamCommandError: tt('scanFail') })
  }
  return manager
}
function manager(host, app, platform) {
  return host._teamRecoveries && host._teamRecoveries.current() ? host._teamRecoveries : mount(host, app, platform)
}
module.exports = { mount, manager, dispose }
