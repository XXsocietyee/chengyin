'use strict';
// 2026-11-01 VPS master 测试服实测:玩家首页 / 商家首页加载时把后端回来的同一个角色再写一遍,
// 会话版本被推进,同屏还在路上的请求全部作废成「登录状态已变更」—— 玩家首页「编辑精选 / 附近活动 /
// 即将上线」只剩空标题,商家首页「收入没更新成功」。
// 契约:角色没变不推进会话版本(能力快照照常刷新);角色真变了照常推进(见 registration-seat-session-revision)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createSessionStore } = require('../../utils/session/session-store.js');

const source = fs.readFileSync(path.resolve(__dirname, '../../app.js'), 'utf8');
const start = source.indexOf('  setUserRole: function (snapOrRole) {');
const end = source.indexOf('\n  },', start);
assert.ok(start > 0 && end > start);

function fixture(role) {
  const rows = {};
  const wx = { getStorageSync: (key) => rows[key], setStorageSync(key, value) { rows[key] = JSON.parse(JSON.stringify(value)); },
    removeStorageSync(key) { delete rows[key]; } };
  const session = createSessionStore({ wx, target: {}, now: () => 1000 });
  session.applySnapshot({ user_id: 11, authorization: 'synthetic-authorization', role });
  // 执行真实的 app.setUserRole 与真实 session-store,不伪造版本号。
  // L10-066:能力快照经 roleGuard.storeSnapshot 写入(键名只在 roleGuard 定义)
  const roleGuard = { storeSnapshot: (snap) => wx.setStorageSync('role_permission_cache_v1', snap) };
  const app = Object.assign(new Function('wx', 'roleGuard', 'return ({' + source.slice(start + 2, end + 4) + '});')(wx, roleGuard), { getSession: () => session });
  return { rows, session, app };
}

test('同一角色(字符串)回写不推进会话版本', () => {
  const h = fixture('merchant'), revision = h.session.getRevision();
  h.app.setUserRole('merchant');
  assert.equal(h.session.getRevision(), revision);
});

// 2026-12-04:#19(79b42eb9)起只有带完整 permission 的 /api/role/info 快照才写 roleGuard 缓存
// (防 /api/user/info 这类不含 permission 的回写覆盖权限快照),这里按真实快照形状喂入并补负控。
test('同一角色的能力快照只刷新能力缓存,不推进会话版本', () => {
  const h = fixture('player'), revision = h.session.getRevision();
  h.app.setUserRole({ role: 'player', isClubLeader: true, permission: { club: true } });
  assert.equal(h.session.getRevision(), revision);
  assert.equal(h.rows.role_permission_cache_v1.isClubLeader, true);
  // 负控:不含 permission 的同角色回写既不推进版本,也不能覆盖已有能力快照
  h.app.setUserRole({ role: 'player', isClubLeader: false });
  assert.equal(h.session.getRevision(), revision);
  assert.equal(h.rows.role_permission_cache_v1.isClubLeader, true);
});

test('角色真变了照常回写并推进会话版本', () => {
  const h = fixture('player'), revision = h.session.getRevision();
  h.app.setUserRole({ role: 'club' });
  assert.equal(h.session.getUserRole(), 'club');
  assert.ok(h.session.getRevision() > revision);
  h.app.setUserRole('');
  assert.equal(h.session.getUserRole(), 'club');
});

// 2026-12-04:守住 #25(fcd311e1)的本意 —— 商家降级为玩家时复位残留 user_type=2;同角色且类型一致时不动版本。
test('角色与残留 user_type 矛盾时才复位 user_type;一致或为空时不写', () => {
  const h = fixture('merchant');
  h.session.setUserType(2);
  const revision = h.session.getRevision();
  h.app.setUserRole('merchant');
  assert.equal(h.session.getRevision(), revision, '商家 + user_type=2 一致,不推进版本');
  h.app.setUserRole('player');
  assert.equal(h.session.getUserRole(), 'player');
  assert.equal(h.session.getUserType(), 1, '降级玩家必须复位残留的 user_type=2');
  const empty = fixture('player'), emptyRevision = empty.session.getRevision();
  empty.app.setUserRole('player');
  assert.equal(empty.session.getRevision(), emptyRevision, 'user_type 为空时不补写、不推进版本');
});
