'use strict';
// A-15(2026-12-01 验收):商家+玩家账号打开 pages/coop/list 直接被送回首页。
// 根因:/api/coop/list 对有商家行、但商家权限没解析通过的账号回 403 → listState='permission' →
// 该分支的 cy-error 挂了 auto-back:2s 半屏后栈底 reLaunch('/pages/index/index'),理由一闪而过。
// 修法:无权限态原地讲清原因(后端 msg 作 sub)并可重试,不再自动离页。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('协作列表无权限态原地停住、讲原因、可重试', () => {
  const wxml = read('pages/coop/list/index.wxml');
  const permission = wxml.match(/<cy-error[^>]*wx:elif="\{\{listState === 'permission'\}\}"[^>]*\/>/g) || [];
  assert.equal(permission.length, 2, '收到的 / 我发出的 两个页签各一处');
  for (const tag of permission) {
    assert.doesNotMatch(tag, /auto-back/);
    assert.match(tag, /title="当前身份不能查看协作邀请"/);
    assert.match(tag, /sub="\{\{listErrorText\}\}"/);
    assert.match(tag, /retry="重试" bind:retry="load"/);
  }
});

test('403 落 permission 态并带后端原因,页面自身不跳走', () => {
  const js = read('pages/coop/list/index.js');
  assert.match(js, /listState: status === 401 \? 'login' : 'permission'/);
  assert.match(js, /listErrorText: failureText\(value, '当前身份不能查看协作邀请'\)/);
  assert.doesNotMatch(js, /wx\.reLaunch\(/);
});
