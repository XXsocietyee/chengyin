'use strict'
/* AUDIT-PLAY 4.2:章节图点开的大图(原型 core.js lightbox,浏览器 <img>)长按出系统菜单可存图;
 * 小程序同一处用 image 的 show-menu-by-longpress。只挂在大图上,正文里的小图仍是点一下看大图。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const wxml = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.wxml'), 'utf8')

test('大图长按出系统菜单(存图)', () => {
  assert.match(wxml, /<image class="lbx__pic" src="\{\{heroBox\.url\}\}" mode="widthFix" show-menu-by-longpress="\{\{true\}\}"/)
})

test('正文里的章节图不挂长按菜单(点一下是看大图)', () => {
  const heroes = wxml.match(/<image class="chfull__cover hero__img"[^>]*>/g) || []
  assert.ok(heroes.length >= 2)
  heroes.forEach((h) => assert.doesNotMatch(h, /show-menu-by-longpress/))
})
