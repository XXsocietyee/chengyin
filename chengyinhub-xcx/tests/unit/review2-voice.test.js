'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open } = require('../helpers/net-page')

for (const [aiVoice, carol] of [[true, false], [false, false], [undefined, false], [true, true]]) {
  test('沿途语音字幕合成标识，aiVoice=' + aiVoice + '，carol=' + carol, async t => {
    const w = open({ body(d) {
      d.carol = carol
      d.routeState.playerProfile = { name: '乙' }
      d.castConfig = { enabled: true, cast: [{ id: 'c_a', name: '甲' }] }
      d.corridorBeats = [{
        id: 'b1', nodeId: d.nodes[0].nodeId, castId: 'c_a', text: '对白',
        phase: 'enroute', lat: 1, lng: 2, audioUrl: '/profile/voice.mp3',
        ...(aiVoice === undefined ? {} : { aiVoice })
      }]
    } })
    t.after(() => w.close())
    await w.wait(3000)
    const p = w.page
    let clip
    p.setData({ themeBgmOn: true })
    p._narration = () => ({ held: () => false, playClip(o) { clip = o; return false } })
    p._onWalkingLocation({ latitude: 1, longitude: 2, accuracy: 1 })
    const cue = p.data.corridorCue
    assert.equal(clip.url, '/profile/voice.mp3')
    assert.deepEqual([cue.show, cue.text], [true, '对白'])
    if (!carol) assert.equal(cue.speaker, '甲')
    assert.equal(cue.ai, !carol && aiVoice === true)
    const xml = fs.readFileSync(require.resolve('../../pages/play/index.wxml'), 'utf8')
    assert.match(xml, /wx:if="{{corridorCue.ai}}">AI 合成<\/text>/)
  })
}

test('旧调用保持原结果，只有显式启用来源标识才传递合成标记', () => {
  const { createWalkingSync } = require('../../pages/play/utils/walking-sync')
  const beats = [{ id: 'a', text: '对白', lat: 1, lng: 2, aiVoice: true }]
  const hit = options => createWalkingSync({ beats, ...options }).update({ lat: 1, lng: 2, now: 90000 }).beat
  const original = hit({})
  assert.ok(!('aiVoice' in original))
  assert.deepEqual(hit({ includeVoiceSource: true }), { ...original, aiVoice: true })
})
