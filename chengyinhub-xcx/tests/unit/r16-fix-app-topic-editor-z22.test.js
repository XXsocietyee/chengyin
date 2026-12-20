'use strict';
// z22 club topic editor (pages/publish/fabu):
//  - 保存草稿 failed on 价格不能为空: the never-saved default ticket (price '') went up as price null
//  - pending-save notice for a new draft dropped the server's message
//  - 保存票种 disabled: tapping lists every missing field
//  - Android Back with the inline ticket editor open left the editor with no prompt
//  - node address 「上海市上海市黄浦区…」 from wx.chooseLocation
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function loadPage() {
  const toasts = [], modals = [];
  global.wx = {
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {},
    showToast: (o) => toasts.push(o.title), showLoading() {}, hideLoading() {},
    showModal: (o) => modals.push(o), getSystemInfoSync: () => ({}), getWindowInfo: () => ({}),
  };
  global.getCurrentPages = () => [];
  global.getApp = () => ({ globalData: {}, getUserID: () => 7, getRequestErrorMessage: (r, d) => d, sendRequest() {} });
  let page; global.Page = (value) => { page = value; };
  delete require.cache[require.resolve('../../pages/publish/fabu/index')];
  require('../../pages/publish/fabu/index');
  page.data = JSON.parse(JSON.stringify(page.data));
  page.setData = (patch, cb) => {
    Object.keys(patch).forEach((key) => {
      const parts = key.split('.');
      let t = page.data;
      while (parts.length > 1) { const k = parts.shift(); t[k] = t[k] || {}; t = t[k]; }
      t[parts[0]] = patch[key];
    });
    if (cb) cb();
  };
  return { page, toasts, modals };
}

test('z22: disabled 保存票种 lists every missing field, first one is the old block reason', () => {
  const { page } = loadPage();
  page.setData({ editingTicket: { name: '', mode: 1, meetingPoint: '', price: '', totalStock: 100, syncWithTheme: true } });
  const reasons = page._ticketBlockReasons(page.data.editingTicket);
  assert.ok(reasons.includes('请填写票种名称') && reasons.includes('请选择集合地点') && reasons.includes('请填写票价'), reasons.join('|'));
  assert.equal(page._ticketBlockReason(page.data.editingTicket), reasons[0]);
  assert.equal(reasons[0], '请填写票种名称');
  page.setData({ editingTicket: { name: '城市定向票', mode: 1, meetingPoint: '人民广场', price: '0', totalStock: 100, syncWithTheme: true } });
  const left = page._ticketBlockReasons(page.data.editingTicket);
  assert.ok(!left.some((r) => /名称|集合地点|票价/.test(r)), '¥0 with name and meeting point is not blocked by those: ' + left.join('|'));
  const src = read('pages/publish/fabu/index.js');
  const tap = src.slice(src.indexOf('  onSaveTicketDisabledTap() {'), src.indexOf('  // 保存票种（新增 or 覆盖）'));
  assert.match(tap, /cyToast\('还差：' \+/);
});

test('z22: Android Back closes the inline ticket editor first and asks when it has unsaved edits', () => {
  const { page } = loadPage();
  let asked = null;
  require('../../utils/modal.js').show = (o) => { asked = o; };
  page.setData({ showTicketEditor: true, editingTicket: { editIndex: -1, name: '' } });
  page._ticketEditorBase = JSON.stringify(page.data.editingTicket);
  const top = page._overlayStack()[0];
  assert.ok(top, 'ticket editor is a back-closable layer');
  assert.equal(page._backGuardOn(), true, 'page-container back guard mounts while it is open');
  top.close();
  assert.equal(page.data.showTicketEditor, false, 'unchanged editor just closes');
  page.setData({ showTicketEditor: true, editingTicket: { editIndex: -1, name: '' } });
  page._ticketEditorBase = JSON.stringify(page.data.editingTicket);
  page.setData({ 'editingTicket.price': '0' });
  page._overlayStack()[0].close();
  assert.ok(asked, 'edited ticket asks first');
  assert.equal(asked.confirmText, '放弃修改');
  assert.equal(page.data.showTicketEditor, true, 'stays open until the author confirms');
  asked.success({ confirm: true });
  assert.equal(page.data.showTicketEditor, false);
});

test('z22: drafts skip never-saved unpriced city tickets; saved tickets (with id) always go up', () => {
  const src = read('pages/publish/fabu/index.js');
  assert.match(src, /const draftTickets = draft && productType === 1\s*\? this\.data\.formData\.tickets\.filter\(t => t\.id \|\| !\(t\.price === '' \|\| t\.price == null\)\) : this\.data\.formData\.tickets;/);
  assert.match(src, /const formattedTickets = draftTickets\.map\(/);
});

test('z22: pending notice for a new draft keeps the server message', () => {
  const src = read('pages/publish/fabu/index.js');
  assert.match(src, /: creating \? \(res\.msg \? res\.msg \+ '；' : '网络中断，'\) \+ '暂时确认不了是否已保存/);
});

test('z22: chooseLocation address with a repeated leading city is collapsed', () => {
  const { pickLocation } = require('../../utils/location/location-manager.js');
  const picked = [];
  const env = { wx: { chooseLocation: (o) => o.success({ name: '外滩', address: '上海市上海市黄浦区中山东一路', latitude: 31.2, longitude: 121.5 }) }, toast() {} };
  pickLocation({ onPick: (poi) => picked.push(poi) }, env);
  assert.equal(picked[0].address, '上海市黄浦区中山东一路');
  const env2 = { wx: { chooseLocation: (o) => o.success({ name: 'x', address: '广东省广州市天河区', latitude: 23.1, longitude: 113.3 }) }, toast() {} };
  pickLocation({ onPick: (poi) => picked.push(poi) }, env2);
  assert.equal(picked[1].address, '广东省广州市天河区', 'non-repeated addresses are untouched');
});
