'use strict'
// 红米真机 1224：Skyline 的组件上有 clearAnimation 这个名字，一叫就报 unimplemented。没打过闪时停下来不许叫它。
const test = require('node:test'), assert = require('node:assert')
const flash = require('../../../pages/playrun/components/story-air/flash.js')
const make = (renderer) => { const c = { renderer, called: 0, clearAnimation() { c.called += 1 } }; return c }

test('Skyline 上停闪电，不叫 clearAnimation', () => { const c = make('skyline'); flash.stop(c, ['.a', '.b']); assert.equal(c.called, 0) })
test('Skyline 打过闪的，停下来归零', () => { const c = make('skyline'); c._lit = { '.a': { value: 0.6 } }; flash.stop(c, ['.a']); assert.equal(c._lit['.a'].value, 0); assert.equal(c.called, 0) })
test('网页那一路照旧清掉', () => { const c = make('webview'); flash.stop(c, ['.a', '.b']); assert.equal(c.called, 2) })
