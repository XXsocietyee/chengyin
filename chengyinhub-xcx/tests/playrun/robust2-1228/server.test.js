'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.resolve(__dirname, '../../../..', name), 'utf8')
const system = 'chengyinhub-system/src/main/'
const service = system + 'java/com/chengyinhub/business/service/impl/'
const mapper = system + 'resources/mapper/business/'
const controller = 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/'

function ordered(source, ...steps) {
  let offset = 0
  for (const step of steps) {
    const i = source.indexOf(step, offset)
    assert.ok(i >= 0, '缺少或顺序错误 ' + step)
    offset = i + step.length
  }
}

test('投诉在事务中锁本人，再复核本主题未结工单，最后写入', () => {
  const src = read(service + 'CoopComplaintServiceImpl.java')
  ordered(src, '@Transactional', 'Long create(', 'lockMemberById(', 'listByTopic(', 'getReporterMemberId()', 'STATUS_CLOSED', 'insertCoopComplaint(')
  assert.match(read(mapper + 'UmsMemberMapper.xml'), /id="lockMemberById"[^>]*>\s*select id from ums_member where id = #\{id\} for update/i)
})

test('活动投票在内容校验后开启事务，锁会员后查重，选票和积分流水一起提交', () => {
  const src = read(controller + 'ApiBetaGameController.java')
  ordered(src, 'AjaxResult addVote(', 'checkText(', 'execute(', 'lockMemberById(', 'selectCmsBetaGameVoteList(', 'insertCmsBetaGameVote(', 'addPoints(', 'insertUmsMemberPointsDetail(')
  assert.match(read(mapper + 'CmsBetaGameVoteMapper.xml'), /member_id = #\{memberId\}[\s\S]*game_id = #\{gameId\}/)
})

test('聊天投票已有每人每场唯一键和并发冲突处理', () => {
  const schema = read('chengyinhub-admin/sql/migration_content_draft_im_poll_20260828.sql')
  assert.match(schema, /UNIQUE KEY .uk_im_poll_vote_member. \(.poll_id., .member_id.\)/)
  ordered(read(service + 'ImPollServiceImpl.java'), 'ImPoll vote(', 'insertVoteIfOpen(', 'catch (DuplicateKeyException')
})

test('客服工单用原子占位保护并发，释放时核对持有人，不把联系方式和描述写入键名', () => {
  const src = read(controller + 'ApiSupportController.java')
  ordered(src, 'AjaxResult submitTicket(', 'putIfAbsent(', 'createTicket(', 'finally', 'removeIfEquals(')
  assert.match(src, /SHA-256/)
  const redis = read('chengyinhub-framework/src/main/java/com/chengyinhub/framework/web/idempotency/RedisIdempotencyStore.java')
  assert.match(redis, /setIfAbsent\(key, value, ttl\)/)
})
