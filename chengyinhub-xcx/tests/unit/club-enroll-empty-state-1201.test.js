'use strict';
// A-08(12-01 验收):pages/club/enroll 无参打开(取我的第一个俱乐部)且没有团时,只剩顶部一行小字 + 插画。
// 必须:页标题「报名名册」在;空态时不再出「· 0 个团」小字;整页空态有标题、俱乐部名和「返回」。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wxml = fs.readFileSync(path.resolve(__dirname, '../../pages/club/enroll/index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');

test('报名名册空态:页标题 + 整页空态(标题/俱乐部名/返回),不留「0 个团」小字', () => {
  assert.match(wxml, /<cy-page-title title="报名名册"/);
  const sub = wxml.match(/<view class="sub[^"]*"[^>]*>/);
  assert.ok(sub, '有团时仍显示俱乐部 · 团数');
  assert.match(sub[0], /wx:if="\{\{!\(teamsState === 'ready' && teams\.length === 0\)\}\}"/);
  const empty = wxml.match(/<cy-empty\b[^>]*wx:elif="\{\{teamsState === 'ready' && teams\.length === 0\}\}"[^>]*>/);
  assert.ok(empty, '没有团走 cy-empty');
  assert.match(empty[0], /\bfill="\{\{true\}\}"/);
  assert.match(empty[0], /title="还没有城市定向团"/);
  assert.match(empty[0], /sub="\{\{clubName\}\}"/);
  assert.match(empty[0], /cta="返回" bind:cta="goBack"/);
});
