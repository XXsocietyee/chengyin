const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

// Exercise the inline script emitted by the TEST controller, without network or real credentials.
const source = fs.readFileSync(path.join(__dirname,
  '../../../chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiStudioMemoryController.java'), 'utf8')
const script = new vm.Script(source.match(/<script nonce="%s">([\s\S]+?)<\/script>/)[1])
const sample = { stages: 20, partners: 2, decisions: 2 }
const preview = '/api/studio/memory/preview'
const key = 'Z'.repeat(43)
function tab(fragment = key) {
  const events = {}
  const addEventListener = (name, fn) => { events[name] = fn }
  const counts = { textContent: '请通过完整分享链接打开。' }
  const refresh = { hidden: true, addEventListener }
  const document = { hidden: false, addEventListener, getElementById: id => ({ counts, refresh })[id] }
  const location = { pathname: preview, hash: '#' + fragment }
  const calls = []
  const timers = new Map()
  script.runInNewContext({
    document, location, addEventListener, AbortController,
    history: { replaceState: (state, title, url) => {
      assert.equal(url, preview)
      location.hash = ''
    } },
    setTimeout(fn, milliseconds) { timers.set(fn, milliseconds); return fn },
    clearTimeout(fn) { timers.delete(fn) },
    fetch(url, options) {
      return new Promise(resolve => calls.push({ url, options, resolve }))
    }
  })
  return {
    counts, calls, refresh, location, events, timers,
    visible(flag) { document.hidden = !flag; events.visibilitychange() },
    expire(ms) {
      assert.equal(timers.size, 1)
      const [fn, duration] = [...timers][0]
      assert.equal(duration, ms)
      fn()
    },
    async reply(index, data) {
      calls[index].resolve({ ok: data !== null, json: async () => ({ code: 200, data }) })
      await new Promise(resolve => setImmediate(resolve))
    }
  }
}

test('Only a complete fragment can initiate an anonymous same-origin, no-store GET', async () => {
  for (const value of ['', 'short', key + '?', key.slice(1), '/' + key.slice(1)]) {
    const page = tab(value)
    assert.equal(page.location.hash, '')
    assert.equal(page.calls.length, 0)
    assert.equal(page.refresh.hidden, true)
  }
  const page = tab()
  assert.equal(page.calls.length, 1)
  assert.equal(page.location.hash, '')
  const { options, url } = page.calls[0]
  assert.equal(url, preview)
  assert.equal(options.method ?? 'GET', 'GET')
  assert.equal(options.mode, 'same-origin')
  assert.equal(options.redirect, 'error')
  assert.equal(options.cache, 'no-store')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.referrerPolicy, 'no-referrer')
  assert.deepEqual({ ...options.headers }, { 'X-Studio-Preview': key })
  await page.reply(0, sample)
  assert.equal(page.counts.textContent, '完成 20 场，合作 2 次，经历 2 次分支。')
  page.expire(60000)
  assert.doesNotMatch(page.counts.textContent, /20/)
  assert.equal(page.refresh.hidden, false)
  page.events.click()
  await page.reply(1, null)
  assert.match(page.counts.textContent, /撤回/)
})

test('Returning to a hidden tab rechecks the link and ignores old responses even after abort', async () => {
  const page = tab()
  page.visible(false)
  assert.ok(page.calls[0].options.signal.aborted)
  page.visible(true)
  await page.reply(1, null)
  await page.reply(0, sample)
  assert.match(page.counts.textContent, /撤回/)
  page.events.click()
  await page.reply(2, sample)
  page.events.pagehide()
  assert.doesNotMatch(page.counts.textContent, /20/)
  assert.equal(page.timers.size, 0)
})

test('Timed out, private and contradictory replies never restore the result', async () => {
  const page = tab()
  page.expire(10000)
  await page.reply(0, sample)
  assert.match(page.counts.textContent, /超时/)
  for (const value of [{ ...sample, answer: 'private' }, { ...sample, stages: 3 },
    { ...sample, partners: -1 }, { ...sample, decisions: 1.5 }, { ...sample, stages: 129 }]) {
    page.events.click()
    await page.reply(page.calls.length - 1, value)
    assert.match(page.counts.textContent, /无效/)
    assert.equal(page.timers.size, 0)
  }
})

test('Opening a different link in the same tab clears the first card and drops stale responses', async () => {
  const page = tab('')
  function open(value) {
    page.location.hash = '#' + value
    page.events.hashchange()
    assert.equal(page.location.hash, '')
  }
  open(key)
  await page.reply(0, sample)
  assert.match(page.counts.textContent, /20/)
  open('Y'.repeat(43))
  assert.doesNotMatch(page.counts.textContent, /20/)
  assert.equal(page.calls[1].options.headers['X-Studio-Preview'], 'Y'.repeat(43))
  open('X'.repeat(43))
  assert.ok(page.calls[1].options.signal.aborted)
  await page.reply(2, { ...sample, stages: 7 })
  await page.reply(1, sample)
  assert.match(page.counts.textContent, /完成 7 场/)
  open('short')
  page.events.pagehide()
  page.events.pageshow({ persisted: true })
  page.events.click()
  assert.equal(page.calls.length, 3)
  assert.equal(page.refresh.hidden, true)
  assert.equal(page.timers.size, 0)
  assert.match(page.counts.textContent, /完整分享链接/)
})
