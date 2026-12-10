'use strict'
// 业主 2026-12-10:主题购买页标题上方一行「城市 · 区」,从 address_name 的行政区前缀读。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const { placeLine } = require('../../pages/topic/utils/topic-detail-facts.js')

test('placeLine:直辖市 / 省辖市 / 港澳 / 县级市 / 自治区,认不出给空串', () => {
  assert.equal(placeLine('上海市静安区·静安雕塑公园（北京西路—石门二路）'), '上海 · 静安区')
  assert.equal(placeLine('浙江省杭州市上城区·南宋御街城楼—大井巷'), '杭州 · 上城区')
  assert.equal(placeLine('青岛市市南区·银鱼巷南巷口出发'), '青岛 · 市南区')
  assert.equal(placeLine('香港特别行政区中西区·皇后像广场花园出发'), '香港 · 中西区')
  assert.equal(placeLine('澳门特别行政区路氹城·新濠天地大堂出发'), '澳门 · 路氹城')
  assert.equal(placeLine('江苏省苏州市昆山市·周庄'), '苏州 · 昆山市')
  assert.equal(placeLine('广西壮族自治区南宁市青秀区·南湖'), '南宁 · 青秀区')
  assert.equal(placeLine('北京市'), '北京')
  assert.equal(placeLine('上海市浦东新区·陆家嘴'), '上海 · 浦东新区')
  assert.equal(placeLine('上海 · 上海半岛酒店大堂出发'), '')
  assert.equal(placeLine('静安雕塑公园'), '')
  assert.equal(placeLine(null), '')
})

test('购买页:封面题签与详情大标题上方都读 info.place,读不出退回类型', () => {
  const wxml = zhSource(path.join(__dirname, '../../pages/topic/index/index.wxml'))
  assert.match(wxml, /class="cv-type">\{\{ info\.place \|\| \(info\.productType == 2 \? '自由探索' : '城市定向'\) \}\}/)
  assert.match(wxml, /<text class="hero-place" wx:if="\{\{info\.place\}\}">\{\{info\.place\}\}<\/text>\s*<view class="hero-title">/)
  const js = zhSource(path.join(__dirname, '../../pages/topic/index/index.js'))
  assert.match(js, /res\.data\.place = placeLine\(res\.data\.addressName\);/)
})
