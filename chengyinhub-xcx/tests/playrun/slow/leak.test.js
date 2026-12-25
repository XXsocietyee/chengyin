'use strict'
// 只给真机对照：掷骰挂的几样能单独不起，替身叫什么都不出错；空着照旧
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), g = {}
global.getApp = () => ({ globalData: g })
const src = fs.readFileSync(path.join(__dirname, '../../../pages/play/utils/dice-run.js'), 'utf8')
const pick = (from, to) => src.slice(src.indexOf(from), src.indexOf(to))
const { offs, NONE } = new Function(pick('const offs = ', 'let live = null') + 'return { offs, NONE }')()
test('开关认得、记次数', () => { g.diceOff = ''; assert.equal(offs('look'), false); g.diceOff = 'dice,look'; assert.equal(offs('look'), true); assert.equal(g.offHit.look, 1); assert.equal(offs('pet'), false) })
test('替身', () => { const n = NONE(); assert.equal(n.free(), undefined); assert.equal(n.then, undefined) })
test('六处都接了', () => { ['dice', 'look', 'head', 'pet', 'next', 'fallsky'].forEach((k) => assert.ok(src.includes("offs('" + k + "')"), k)); const w = fs.readFileSync(path.join(__dirname, '../../../pages/play/index.wxml'), 'utf8'); ['stage', 'veil', 'pic', 'nc'].forEach((k) => assert.ok(w.includes('!diag.' + k), k)) })
