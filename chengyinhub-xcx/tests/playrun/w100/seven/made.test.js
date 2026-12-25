'use strict'
// L5-449：加值那一行带着是哪一站；同一类并成一行时记最近那一站
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const F = require(path.join(__dirname, '../../../../pages/playrun/components/run-duel/engine/fields.js'))

test('deed 那一行带 stop，三件并一行取最近那件；别的不带', () => {
  const run = { v: 1, enabled: true, sessionId: '1', stateVersion: 1, phase: 'PLAY', canRoll: 'mid', road: { now: 5 }, stat: { hp: 4, sta: 5, luck: 1 }, need: { mid: 14 }, deeds: [1, 3, 4], start: { n: 15, ok: true, final: true, bonus: [] }, ahead: { bonus: [{ k: 'hp', n: 2 }, { k: 'deed', n: 1, stop: 1 }, { k: 'deed', n: 1, stop: 3 }, { k: 'deed', n: 1, stop: 4 }] } }
  const got = F.read(run, 'mid')
  const row = got.hand.find((b) => b.k === 'deed'); assert.equal(row.stop, 4); assert.equal(row.n, 3); assert.ok(!('stop' in got.hand.find((b) => b.k === 'hp')))
})
