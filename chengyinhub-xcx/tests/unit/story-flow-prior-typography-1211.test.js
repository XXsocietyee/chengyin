'use strict'
/* STORY-FLOW 1211(领队 DevTools:前几章字体 / 页边和当前章对不上):前几章的段落 / 章名 / 宽块与当前章同一份排版。
 * 规则:pages/play 里每一条给 .chfull__para / .chh / .chfull__para--wide / --hero 定样式的规则,同一条规则上必须并列
 * .chprior__p / .chprior__h / .chprior__w(--hero)。显形 / 动效 / 状态类(st-line、is-in、tfx、odd、ch-cin、is-chat …)不并列:
 * 前几章是静态的,永远落定。改外观只改一处,两边一起变。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const DIR = path.join(__dirname, '../../pages/play')
const FILES = fs.readdirSync(DIR).filter((f) => f.endsWith('.wxss'))
const SKIP = /st-line|is-in\b|is-flick|tfx|\.odd\d|from-top|is-reading|ch-cin|is-chat|--kit|--who|--drop|::?before|::?after|:first-child|:last-child|:nth/

function mapsel(s) {
  return s
    .replace('.chfull__para.chfull__para--hero', '.chprior__w.chprior__w--hero')
    .replace('.chfull__para:not(.chfull__para--wide)', '.chprior__p')
    .split('.chfull__para--wide').join('.chprior__w')
    .split('.chfull__para--hero').join('.chprior__w--hero')
    .replace(/\.chfull__para(?![\w-])/g, '.chprior__p')
    .replace(/\.chh(?![\w-])/g, '.chprior__h')
}
const wants = (s) => /\.chfull__para(?![\w])|\.chfull__para--(wide|hero)|\.chh(?![\w-])/.test(s) && !SKIP.test(s)

/** 所有规则的选择器表(去掉注释;@media 里的规则一并算,@ 开头的前导不算) */
function rules(src) {
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, ' ')
  const out = []
  let last = 0
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]
    if (c === '{') {
      const sel = clean.slice(last, i).trim()
      if (sel && sel[0] !== '@') out.push(sel.split(',').map((x) => x.trim().replace(/\s+/g, ' ')))
      last = i + 1
    } else if (c === '}' || c === ';') last = i + 1
  }
  return out
}

test('每条当前章段落 / 章名 / 宽块的样式规则,同一条规则上都并列了前几章的对应选择器(前几章排在前面,原选择器文字不动)', () => {
  const missing = []
  let covered = 0
  for (const f of FILES) {
    for (const list of rules(fs.readFileSync(path.join(DIR, f), 'utf8'))) {
      for (const s of list) {
        if (!wants(s)) continue
        const m = mapsel(s)
        if (m === s) continue
        if (list.indexOf(m) < 0) missing.push(f + ': ' + s + '  →  缺 ' + m)
        else covered++
      }
    }
  }
  assert.deepEqual(missing, [], '前几章与当前章必须同一份排版(STORY-FLOW 1211)')
  assert.ok(covered >= 20, '确实扫到了规则(' + covered + ')')
})

test('关键外观:纸本字族 / 字号 / 行高、外观页边、章名页边、宽块页边都覆盖到前几章', () => {
  const all = FILES.map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n')
  for (const re of [
    /\.play\.look--paper \.chfull\.is-proto \.chprior__p, \.play\.look--paper \.chfull\.is-proto \.chfull__para:not\(\.chfull__para--wide\) \{ font-size: 35rpx; line-height: 1\.95; letter-spacing: \.02em; \}/,
    /\.play\.look--paper\.story-font--hand \.chfull\.is-proto \.chprior__p, [^{]+\{ font-family: "CyWenKai"/,
    /\.chfull\.is-proto \.chprior__p, \.chfull\.is-proto \.chfull__para:not\(\.chfull__para--wide\) \{ margin-left: 58rpx; margin-right: 58rpx; \}/,
    /\.chfull\.is-proto \.chprior__h, \.chfull\.is-proto \.chh \{ display: flex; flex-direction: column; margin: 0 58rpx 65rpx; \}/,
    /\.chprior__w, \.chfull__para--wide\{margin-left:40rpx;margin-right:40rpx;\}/,
    /\.chfull \.chprior__p, \.chfull \.chprior__w, \.chfull \.st-line\{margin-bottom:var\(--cy-space-5\);\}/,
  ]) assert.match(all, re)
  const flow = fs.readFileSync(path.join(DIR, 'flow.wxss'), 'utf8')
  assert.doesNotMatch(flow, /\.chprior__p\s*\{|\.chprior__w\s*\{/, '前几章不再有自己的一份段落 / 宽块排版')
})

test('显形 / 动效类不并列到前几章:前几章永远落定', () => {
  const all = FILES.map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n')
  assert.doesNotMatch(all, /\.chprior__p\.(st-line|is-in|tfx)/)
  assert.doesNotMatch(all, /ch-cin[^{,]*\.chprior__h/)
})

test('WXML:前几章的完成卡 / 图片 / 分割线都包在 .chprior__w 里(同当前章 .chfull__para--wide);外观主题的图用同一个 hero 框', () => {
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8')
  const at = wxml.indexOf('<view class="chprior ch-li" list-item')
  const block = wxml.slice(at, wxml.indexOf('<view class="chprior__cur ch-li"', at))
  const frame = /<view wx:if="\{\{item\.kind !== 'text'\}\}" class="chprior__w \{\{modern && item\.kind === 'stopdone' \? 'dc-wide' : ''\}\} \{\{\(item\.kind === 'image' \|\| item\.kind === 'grid'\) && lookOn \? 'chprior__w--hero' : ''\}\}">/
  const tags = require('../../scripts/wxml-conditional-lint.js').readTags(block)
  const start = tags.findIndex(t => frame.test(t.raw))
  assert.ok(start >= 0, '图片和九宫格共用带外观条件的宽块')
  const children = []
  let depth = 1
  for (const tag of tags.slice(start + 1)) {
    if (tag.closing) {
      if (--depth === 0) break
      continue
    }
    if (depth === 1) children.push(tag.raw)
    if (!tag.selfClosing) depth++
  }
  assert.equal(depth, 0, '宽块必须闭合')
  assert.ok(children.some(tag => /^<template wx:elif="\{\{item\.kind === 'grid'\}\}" is="photoGrid" /.test(tag)))
  assert.ok(children.some(tag => /^<view wx:elif="\{\{item\.kind === 'image' && lookOn\}\}" class="hero hero--fit" /.test(tag)))
  assert.match(block, /<story-echo wx:elif="\{\{item\.kind === 'stopdone' && dice\.on && \(item\.echo \|\| dice\.echo && dice\.echo\[item\.nodeId\]\)\}\}"[^>]*\/><view wx:elif="\{\{item\.kind === 'stopdone'\}\}" class="nxd"/)
  assert.match(block, /class="hero hero--fit"[^>]*><image class="chfull__cover hero__img"/)
})
