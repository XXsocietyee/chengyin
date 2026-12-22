<template>
  <section class="publish-desk">
    <p v-if="!allowed">暂无审核权限</p>
    <template v-else>
      <el-select v-model="tab" :disabled="saving" @change="load()">
        <el-option v-for="(m, i) in modes" :key="i" :label="m.label" :value="i" />
      </el-select>
      <el-button :disabled="saving" @click="load()">刷新列表</el-button>
      <template v-if="!task">
        <el-table v-loading="loading" :data="rows" :empty-text="loaded ? '暂无记录' : '请刷新列表'">
          <el-table-column label="审核对象" min-width="260">
            <template slot-scope="s">{{ caption(s.row) }}</template>
          </el-table-column>
          <el-table-column :label="timeLabel" min-width="180">
            <template slot-scope="s">{{ timeOf(s.row) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="100">
            <template slot-scope="s">
              <el-button type="text" :disabled="loading" @click="load(s.row)">查看详情</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-button :disabled="loading || !trail.length" @click="load(null, trail.slice(0, -1))">上一页</el-button>
        <el-button :disabled="loading || next === null" @click="load(null, trail.concat(next))">下一页</el-button>
      </template>
      <article v-else>
        <el-button type="text" :disabled="saving" @click="load(null, trail)">返回列表</el-button>
        <h3>{{ mode.label }}　{{ caption(task.row) }}</h3>
        <p>{{ timeLabel }}　{{ timeOf(task.row) }}</p>
        <template v-if="seasonReview">
          <p>本季起止　{{ seasonTime(task.row.seasonStart) }} 至 {{ seasonTime(task.row.expiresAt) }}</p>
          <p>本季首次取得席位　{{ seasonTime(task.row.firstAt) }}</p>
          <p>本次挑战登记　{{ seasonTime(task.row.claimedAt) }}</p>
          <p>原排位　{{ task.row.won ? '本次挑战取得席位' : '已有其他挑战先取得席位' }}</p>
          <p v-if="task.row.firstAt === task.row.claimedAt">两条记录在同一毫秒，以服务端登记的原排位为准。</p>
          <p>独立审核只记录异议结论，不改变原排位，不发放奖励或现实权益。</p>
        </template>
        <template v-if="reporting">
          <p>举报单　{{ task.row.reportId }}　复审编号　{{ task.row.reviewId }}</p>
          <p v-if="task.row.current">请独立复核原稿。撤销仅针对该版公开许可，不撤销作者资格。</p>
          <p v-else>该公开版本已失效。仅可归档此单，不读取原稿，不处理其他版本。</p>
        </template>
        <template v-if="mode.api.key === 'grantId'">
          <p>实名登记　{{ task.row.registered ? '已登记' : '未登记' }}</p>
          <p>到期时间　{{ task.row.expiresAt == null ? '未提供' : task.row.expiresAt }}</p>
        </template>
        <p v-if="task.digest">送审副本摘要　{{ task.digest }}</p>
        <template v-if="task.source">
          <h4>玩法与路线来源</h4>
          <p>原作品　{{ task.source.workId }}　公开修订 R{{ task.source.revision }}　送审版 V{{ task.source.version }}</p>
          <p>原作仅许可免费采用空结构。请另行核对新稿的文字与素材授权，派生作品不能再次授权采用。</p>
        </template>
        <template v-if="mode.api.key === 'reviewId'">
          <p>发布资格编号　{{ task.grantId }}</p>
          <p>材料使用授权　{{ task.materialsAuthorized ? '已授权' : '未授权' }}</p>
          <p>隐私授权　{{ task.privacyAuthorized ? '已授权' : '未授权' }}</p>
          <template v-if="task.appealOf != null">
            <h4>申诉复核 · 原审核单 {{ task.appealOf }}</h4>
            <p>原处理理由　{{ task.priorReason }}</p>
            <p>申诉由原处理人以外的审核员复核。通过后仍需作者手动重新上架，原举报记录保留。</p>
          </template>
        </template>
        <template v-if="task.text">
          <h4>送审原稿</h4>
          <pre>{{ task.text }}</pre>
        </template>
        <template v-if="task.events">
          <h4>审核记录</h4>
          <pre>{{ task.events }}</pre>
        </template>
        <template v-if="!fixedDecision">
          <p v-if="pending && !canPass">实名登记或授权条件不足，不能通过。</p>
          <p>请核对材料真实性，由独立审核员填写{{ pending ? '审核意见' : '撤销理由' }}。</p>
          <el-input v-model="note" type="textarea" :rows="3" :disabled="!!intent || saving"
                    autocomplete="off" :placeholder="limit === 200 ? '必填，限200字，不含链接或个人信息' : '必填，限1000字'" />
        </template>
        <div v-if="!intent" class="actions">
          <template v-if="seasonReview">
            <el-button v-hasPermi="['business:audit:review']" type="primary" @click="prepare('UPHELD')">异议成立</el-button>
            <el-button v-hasPermi="['business:audit:review']" @click="prepare('DISMISSED')">驳回异议</el-button>
          </template>
          <template v-else-if="reporting">
            <template v-if="task.row.current">
              <el-button v-hasPermi="['business:audit:review']" @click="prepare('DISMISSED')">驳回举报</el-button>
              <el-button v-hasPermi="['business:audit:review']" type="danger" @click="prepare('REVOKED')">撤销该版公开许可</el-button>
            </template>
            <el-button v-else v-hasPermi="['business:audit:review']" @click="prepare('STALE')">归档失效举报</el-button>
          </template>
          <template v-else-if="pending">
            <el-button v-hasPermi="['business:audit:review']" type="primary" :disabled="!canPass" @click="prepare(mode.api.pass)">通过</el-button>
            <el-button v-hasPermi="['business:audit:review']" type="danger" @click="prepare('REJECTED')">退回</el-button>
          </template>
          <el-button v-else v-hasPermi="['business:audit:review']" type="danger" @click="prepare('REVOKED')">撤销</el-button>
        </div>
        <div v-else class="actions">
          <p v-if="attempted">提交结果未确认。可按原请求重试，或刷新列表核实。</p>
          <p v-else-if="seasonReview">请确认受理编号、原排位证据和异议结论。</p>
          <p v-else>{{ reporting ? '请确认被举报版本和处理决定。' : '请确认审核对象和意见。' }}</p>
          <strong>{{ intent.label }}　{{ caption(task.row) }}</strong>
          <pre v-if="!fixedDecision">{{ intent.body.feedback || intent.body.reason }}</pre>
          <el-button v-hasPermi="['business:audit:review']" type="danger" :loading="saving" @click="submit()">
            {{ attempted ? '重试原请求' : '确认' + intent.label }}
          </el-button>
          <el-button v-if="!attempted" :disabled="saving" @click="intent = null">取消</el-button>
        </div>
      </article>
    </template>
  </section>
</template>

<script>
import { studioRead, studioWrite, studioId } from '@/api/business/studioTest'

const first = { key: 'id', pass: 'APPROVED', queue: 'submission-review/queue', detail: 'submission-review/detail', decide: 'submission-review/decide' }
const author = { key: 'grantId', pass: 'ACTIVE', queue: 'publisher-review/queue', audit: 'publisher-review/audit', decide: 'publisher-review/decide', revoke: 'publisher-review/revoke' }
const publish = { key: 'reviewId', pass: 'APPROVED', queue: 'public-review/queue', detail: 'public-review/detail', audit: 'public-review/audit', decide: 'public-review/decide', revoke: 'public-review/revoke' }
const report = { key: 'id', queue: 'release-review/queue', detail: publish.detail, decide: 'release-review/decide' }
const season = { key: 'id', queue: 'season-review/queue', decide: 'season-review/decide' }
const seasonReasons = { ORDER: '席位取得次序', ELIGIBILITY: '挑战资格' }
const reasons = { UNSAFE_SITE: '地点安全风险', INAPPROPRIATE: '内容不当', PRIVACY: '隐私风险', RIGHTS: '权利争议', BROKEN: '无法游玩' }
const actions = { DISMISSED: '驳回举报', REVOKED: '撤销该版公开许可', STALE: '归档失效举报' }
const modes = Object.freeze([
  { label: '作品首审 · 待审', api: first, status: 'PENDING' },
  { label: '个人发布资格 · 待审', api: author, status: 'PENDING' },
  { label: '个人发布资格 · 已通过', api: author, status: 'ACTIVE' },
  { label: '版本公开复审 · 待审', api: publish, status: 'PENDING' },
  { label: '版本公开复审 · 已通过', api: publish, status: 'APPROVED' },
  { label: '公开版本举报 · 待处理', api: report, status: 'PENDING' },
  { label: '虚拟地点挑战异议 · 待处理', api: season, status: 'PENDING' }
])
const labels = {
  format: '文件格式', story: '剧本', echo: '选择回应',
  title: '标题', name: '名称', description: '说明', summary: '简介', scenes: '场次', scene: '场次',
  body: '正文', text: '文本', content: '内容', narrative: '叙述', options: '选项', choices: '选项',
  hint: '提示', hints: '提示', prompt: '提示', answer: '答案', roles: '角色', role: '角色',
  privateText: '角色私有稿', privateDraft: '角色私有稿', script: '稿件', dialogue: '对白',
  version: '版本', actorType: '操作人类型', operation: '操作', resultStatus: '处理结果',
  reason: '理由', createdAt: '操作时间', status: '状态', label: '名称', next: '下一步'
}
const terms = { ADMIN: '审核员', MEMBER: '作者', APPLY: '申请', APPEAL: '申诉', DECIDE: '审核', REVOKE: '撤销',
  WITHDRAW: '撤回', ACTIVE: '已生效', PENDING: '待审', APPROVED: '已通过', REJECTED: '已退回', REVOKED: '已撤销', WITHDRAWN: '已撤回' }
function check(ok) { if (!ok) throw new Error('审核数据无效') }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const digest = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
const validTime = v => Number.isFinite(v) || (typeof v === 'string' && !!v.trim())
const validId = v => typeof v === 'number' ? Number.isSafeInteger(v) && v > 0 :
  typeof v === 'string' && /^[1-9]\d{0,18}$/.test(v) && (v.length < 19 || v <= '9223372036854775807')
const smaller = (a, b) => String(a).length !== String(b).length ? String(a).length < String(b).length : String(a) < String(b)
function pageOf(mode, data, before) {
  const api = mode.api
  check(data && Array.isArray(data.items) && (before == null || validId(before)))
  let last = before
  const items = data.items.map(r => {
    check(r && validId(r[api.key]) && (last == null || smaller(r[api.key], last)))
    last = r[api.key]
    const { id, submissionId, version, submittedAt, grantId, reviewId, status, appliedAt, expiresAt, registered } = r
    if (api === season) {
      const { claimId, scene, bindingRevision, seasonStart, won, firstAt, claimedAt, appealedAt, reason } = r
      check(uuid(claimId) && typeof won === 'boolean' && Number.isInteger(scene) && scene >= 1 && scene <= 128)
      check(Number.isSafeInteger(bindingRevision) && bindingRevision > 0)
      check(typeof reason === 'string' && Object.prototype.hasOwnProperty.call(seasonReasons, reason))
      check([seasonStart, expiresAt, firstAt, claimedAt, appealedAt].every(v =>
        Number.isSafeInteger(v) && v > 0 && Number.isFinite(new Date(v).getTime())))
      check(seasonStart < expiresAt && seasonStart <= firstAt && firstAt <= claimedAt && claimedAt <= appealedAt)
      return Object.freeze({ id, claimId, scene, bindingRevision, seasonStart, expiresAt, won, firstAt, claimedAt, appealedAt, reason })
    }
    if (api === report) {
      const { reportId, workId, revision, title, reason, reportedAt, current } = r
      check(uuid(reportId) && uuid(workId) && validId(reviewId) && typeof current === 'boolean')
      check(Number.isSafeInteger(version) && version > 0 && Number.isSafeInteger(revision) && revision > 0)
      check(typeof title === 'string' && title.trim() && Array.from(title).length <= 96)
      check(typeof reason === 'string' && Object.prototype.hasOwnProperty.call(reasons, reason))
      check(Number.isSafeInteger(reportedAt) && reportedAt > 0 && Number.isFinite(new Date(reportedAt).getTime()))
      return Object.freeze({ id, reportId, workId, revision, version, title, reviewId, reason, reportedAt, current })
    }
    if (api !== first) check(status === mode.status && validTime(appliedAt))
    if (api === author) {
      check(typeof registered === 'boolean' && (expiresAt == null || validTime(expiresAt)))
      return Object.freeze({ grantId, status, appliedAt, expiresAt, registered })
    }
    check(uuid(submissionId) && Number.isSafeInteger(version) && version >= 0)
    if (api === first) {
      check(validTime(submittedAt))
      return Object.freeze({ id, submissionId, version, submittedAt })
    }
    check(digest(r.digest))
    return Object.freeze({ reviewId, submissionId, version, status, digest: r.digest, appliedAt })
  })
  if (api !== first) check(typeof data.hasMore === 'boolean')
  if (api === report) check(items.length <= 20 && new Set(items.map(r => r.reportId)).size === items.length)
  if (api === season) check(items.length <= 20 && new Set(items.map(r => r.claimId.toLowerCase())).size === items.length)
  const next = api === first ? data.nextBeforeId : (data.hasMore ? last : null)
  if (next != null || data.hasMore === true) check(items.length && validId(next) && (before == null || smaller(next, before)))
  return { items, next: next == null ? null : next }
}
function describe(value, key = '', pad = '') {
  if (value == null) return '未提供'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value !== 'object') {
    if (['operation', 'actorType', 'resultStatus', 'status'].includes(key) && Object.prototype.hasOwnProperty.call(terms, value)) return terms[value]
    return value === '' ? '（空）' : String(value)
  }
  return Object.keys(value).map(k => {
    const v = value[k]
    const label = Array.isArray(value) ? (key === 'scenes' ? `第${Number(k) + 1}场` : `${Number(k) + 1}.`) :
      (Object.prototype.hasOwnProperty.call(labels, k) ? labels[k] : k)
    return pad + label + (v && typeof v === 'object' ? '\n' : '　') + describe(v, k, pad + '  ')
  }).join('\n') || '（空）'
}
const owns = (value, key) => Object.prototype.hasOwnProperty.call(value, key)
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => owns(value, key))
const sceneFields = ['id', 'game', 'prompt', 'items', 'payoff', 'route', 'hint', 'clueA', 'clueB']
function validEchoLine(text) {
  if (typeof text !== 'string' || !text.trim() || Array.from(text).length > 300) return false
  // Reject controls, bidi overrides, line separators and unpaired surrogates without splitting valid pairs.
  if (/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text)) return false
  return !/:\/\/|\/\/[a-z0-9]|(?:https?|javascript|vbscript|data|file|mailto|tel)\s*:|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i.test(text.normalize('NFKC'))
}
// Keep declaration changes detectable during pre-submit revalidation without placing
// receipts in the rendered manuscript, Vue task data or an audit decision.
const clipReceipts = new WeakMap()
function withoutClipKey(text) {
  check(!/(?:audio|video):[0-9]{1,19}:[0-9]{1,19}:[0-9a-f]{64}/.test(text))
  return text
}
function clipScene(scene, receipts) {
  const { clueA, clueB, ...shown } = scene
  const parts = clueA.split(':')
  check(parts.length === 4 && (parts[0] === 'audio' || parts[0] === 'video'))
  check(validId(parts[1]) && (parts[2] === '0' || validId(parts[2])) && digest(parts[3]))
  check(clueB.trim() && Array.from(scene.prompt + '\n' + clueB).length <= 4096)
  receipts.push(parts[3])
  return { ...shown, '素材类型': parts[0] === 'audio' ? '音频' : '视频',
    '素材编号': parts[1], '素材版本': parts[2], '玩家可见的等价文字': clueB }
}
// chein.studio/3 display fields are published text. Show every one, payoff-side entries included,
// with the exact passage each range marks, so the reviewer checks them like prompt and payoff.
const displayFields = ['chapter', 'place', 'styles', 'lines', 'pictures', 'clues']
const sides = { prompt: '剧情', payoff: '回应（解题后才给玩家）' }
const styleNames = { title: '标题', heading: '小标题', narration: '旁白', letter: '信件',
  bold: '加粗', italic: '斜体', underline: '下划线', strike: '删除线' }
const plainText = (v, max) => typeof v === 'string' && v.trim() && v === v.trim() && Array.from(v).length <= max
const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max
function marked(scene, entry) {
  check(owns(sides, entry.in) && whole(entry.from, 0, 4095) && whole(entry.length, 1, 4096))
  const chars = Array.from(scene[entry.in])
  check(entry.from + entry.length <= chars.length)
  return sides[entry.in] + '第' + (entry.from + 1) + '至' + (entry.from + entry.length) + '字「' +
    chars.slice(entry.from, entry.from + entry.length).join('') + '」'
}
function displayOf(s) {
  const shown = {}
  if (owns(s, 'chapter')) {
    check(exact(s.chapter, ['number', 'title']) && whole(s.chapter.number, 1, 128) && plainText(s.chapter.title, 96))
    shown['章节'] = '第' + s.chapter.number + '章　' + s.chapter.title
  }
  if (owns(s, 'place')) {
    const p = s.place
    check(exact(p, ['name', 'latitude', 'longitude', 'radius']) && plainText(p.name, 64) && whole(p.radius, 20, 200))
    check(Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
    shown['地点（仅用于地图和距离）'] = { '名称': p.name, '纬度': String(p.latitude), '经度': String(p.longitude), '半径（米）': String(p.radius) }
  }
  if (owns(s, 'styles')) {
    check(Array.isArray(s.styles) && s.styles.length <= 64)
    shown['排版'] = s.styles.map(e => {
      check(exact(e, ['in', 'from', 'length', 'style']) && owns(styleNames, e.style))
      return styleNames[e.style] + '　' + marked(s, e)
    })
  }
  if (owns(s, 'lines')) {
    check(Array.isArray(s.lines) && s.lines.length <= 16)
    shown['对白'] = s.lines.map(e => {
      check(exact(e, ['in', 'from', 'length', 'speaker']) && plainText(e.speaker, 16))
      return '说话人　' + e.speaker + '　' + marked(s, e)
    })
  }
  if (owns(s, 'pictures')) check(Array.isArray(s.pictures) && s.pictures.length === 0)
  if (owns(s, 'clues')) {
    check(Array.isArray(s.clues) && s.clues.length <= 4)
    shown['线索卡'] = s.clues.map(e => {
      check(exact(e, ['in', 'title', 'body']) && owns(sides, e.in) && plainText(e.title, 48) && plainText(e.body, 300))
      return { '出现于': sides[e.in], '标题': e.title, '正文': e.body }
    })
  }
  return shown
}
function studioText(doc, expectedTitle, task) {
  check(exact(doc, ['format', 'story']) && exact(doc.story, ['title', 'style', 'scenes']))
  const { title, style, scenes } = doc.story
  check(typeof title === 'string' && title.trim() && Array.from(title).length <= 96 && typeof style === 'string')
  if (expectedTitle !== undefined) check(title === expectedTitle)
  check(Array.isArray(scenes) && scenes.length > 0 && scenes.length <= 128)
  const v2 = doc.format === 'chein.studio/2'
  const v3 = doc.format === 'chein.studio/3'
  check(v2 || v3 || doc.format === 'chein.studio/1')
  const ids = new Set()
  const forks = new Map()
  const receipts = []
  let linked = false
  const displayed = scenes.map((s, i) => {
    const hasEcho = s && owns(s, 'echo')
    const extra = v3 && s ? displayFields.filter(k => owns(s, k)) : []
    check(exact(s, (hasEcho ? sceneFields.concat('echo') : sceneFields).concat(extra)) && sceneFields.every(k => typeof s[k] === 'string'))
    check(uuid(s.id) && !ids.has(s.id.toLowerCase()))
    ids.add(s.id.toLowerCase())
    if (s.game === 'fork' && s.route === 'both') forks.set(s.id.toLowerCase(), i + 1)
    const plain = extra.length ? Object.fromEntries(Object.entries(s).filter(([k]) => !extra.includes(k))) : s
    const base = s.game === 'field' && s.items === 'clip' ? clipScene(plain, receipts) : plain
    const shown = extra.length ? { ...base, ...displayOf(s) } : base
    if (!hasEcho) return shown
    check((v2 || v3) && s.route === 'both' && s.game !== 'fork' && exact(s.echo, ['source', 'first', 'second']))
    const { source, first, second } = s.echo
    check(uuid(source) && forks.has(source.toLowerCase()))
    check(validEchoLine(first) && validEchoLine(second) && first.trim().normalize() !== second.trim().normalize())
    linked = true
    return { ...shown, echo: { '关联分支': '第' + forks.get(source.toLowerCase()) + '场　' + source,
      '选择第一项后的回应': first, '选择第二项后的回应': second } }
  })
  check(v3 || linked === v2)
  const story = { title, style, scenes: displayed }
  const text = describe(expectedTitle === undefined ? { format: doc.format, story } : story)
  check(!receipts.some(receipt => text.includes(receipt)))
  if (task && receipts.length) clipReceipts.set(task, receipts)
  return withoutClipKey(text)
}
function manuscript(raw, task) {
  check(typeof raw === 'string' && raw.trim())
  if (!/^\s*[\[{]/.test(raw)) return withoutClipKey(raw)
  const doc = JSON.parse(raw)
  check(doc && Object.keys(doc).length)
  if (owns(doc, 'format') || (doc.story && owns(doc.story, 'scenes'))) return studioText(doc, undefined, task)
  if (owns(doc, 'scenes')) check(Array.isArray(doc.scenes) && doc.scenes.length &&
    !doc.scenes.some(s => s && (owns(s, 'echo') || (s.game === 'field' && s.items === 'clip'))))
  return withoutClipKey(describe(doc))
}
function appealOf(d) {
  if (d.appealOf == null && d.priorReason == null) return null
  check(validId(d.appealOf) && smaller(d.appealOf, d.reviewId))
  check(typeof d.priorReason === 'string' && d.priorReason.trim() && validNote(d.priorReason, false))
  return { appealOf: d.appealOf, priorReason: d.priorReason }
}
// Credit is server-owned metadata. Never derive it from the author's manuscript or an audit note.
function bindCredit(task, detail) {
  const credit = detail.source
  if (credit == null) return
  check(typeof credit === 'object' && !Array.isArray(credit) && Object.keys(credit).length === 3 &&
    ['workId', 'revision', 'version'].every(key => owns(credit, key)))
  const { workId, revision, version } = credit
  check(uuid(workId) && workId.length === 36 && workId !== '00000000-0000-0000-0000-000000000000')
  check(workId.toLowerCase() !== detail.submissionId.toLowerCase() &&
    (!task.row.workId || workId.toLowerCase() !== task.row.workId.toLowerCase()))
  check([revision, version].every(n => Number.isInteger(n) && n > 0 && n <= 2147483647))
  task.source = Object.freeze({ workId, revision, version })
}
function taskOf(api, row, d, events) {
  const t = { row }
  if (api === season) return Object.freeze(t)
  if (api === report) {
    if (!row.current) return Object.freeze(t)
    // The queue pins the original review. Never resolve the work's latest version by title or workId.
    check(d && d.reviewId === row.reviewId && d.version === row.version && uuid(d.submissionId))
    check(validId(d.grantId) && digest(d.digest) && d.materialsAuthorized === true && d.privacyAuthorized === true)
    appealOf(d)
    bindCredit(t, d)
    check(typeof d.document === 'string' && typeof row.title === 'string')
    Object.assign(t, { digest: d.digest, submissionId: d.submissionId, grantId: d.grantId,
      text: studioText(JSON.parse(d.document), row.title, t) })
    return Object.freeze(t)
  }
  if (api.audit) {
    check(Array.isArray(events) && (api !== author || events.length))
    check(events.every(e => e && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length))
    // Never render account identifiers or arbitrary fields from a review audit payload.
    const history = events.map(({ actorType, operation, resultStatus, reason, createdAt }) =>
      ({ actorType, operation, resultStatus, reason, createdAt }))
    t.events = history.length ? describe(history) : ''
  }
  if (api !== author) {
    check(d && d.submissionId === row.submissionId && d.version === row.version && digest(d.digest))
    if (api === first) check(d.submittedAt === row.submittedAt)
    else {
      check(d.reviewId === row.reviewId && d.digest === row.digest && validId(d.grantId))
      check(typeof d.materialsAuthorized === 'boolean' && typeof d.privacyAuthorized === 'boolean')
      const appeal = appealOf(d)
      check(!events.slice(1).some(e => e.operation === 'APPEAL'))
      if (appeal) {
        const initial = events[0]
        check(initial && initial.operation === 'APPEAL' && initial.actorType === 'MEMBER' && initial.resultStatus === 'PENDING')
        check(initial.reason === '申诉复核原单 #' + appeal.appealOf)
        Object.assign(t, appeal)
      } else check(!events.length || events[0].operation === 'APPLY')
      Object.assign(t, { grantId: d.grantId, materialsAuthorized: d.materialsAuthorized, privacyAuthorized: d.privacyAuthorized })
    }
    bindCredit(t, d)
    t.digest = d.digest
    t.text = manuscript(d.document, t)
  }
  return Object.freeze(t)
}
function eligible(api, t) {
  return api === first || (api === author ? t.row.registered === true : t.materialsAuthorized === true && t.privacyAuthorized === true)
}
function validNote(note, initial) {
  const chars = Array.from(note)
  if (!note || chars.length > (initial ? 1000 : 200)) return false
  if (chars.some(c => {
    const n = c.codePointAt(0)
    return (n < 32 && !(initial && (n === 10 || n === 13))) || (n >= 127 && n <= 159)
  })) return false
  return initial || !/(1[3-9]\d{9}|\d{15,}|身份证号|私信|微信号|https?:|www\.|:\/\/)/i.test(note.normalize('NFKC').replace(/[\s\u200b-\u200d-]/g, ''))
}
function makeIntent(mode, task, status, note, requestId) {
  const api = mode.api
  const revoke = status === 'REVOKED'
  check(uuid(requestId) && requestId[14] === '4' && /^[89ab]$/i.test(requestId[19]))
  if (api === season) {
    const { claimId } = task.row
    check(uuid(claimId) && (status === 'UPHELD' || status === 'DISMISSED'))
    return Object.freeze({ mode, task, status, body: Object.freeze({ claimId, status, requestId }),
      path: api.decide, label: status === 'UPHELD' ? '异议成立' : '驳回异议' })
  }
  if (api === report) {
    const { reportId, current } = task.row
    check(uuid(reportId) && typeof current === 'boolean')
    check(current ? task.text && digest(task.digest) && (revoke || status === 'DISMISSED') : status === 'STALE')
    return Object.freeze({ mode, task, status, body: Object.freeze({ reportId, status, requestId }),
      path: api.decide, label: actions[status] })
  }
  check(validNote(note, api === first))
  check(mode.status === 'PENDING' ? [api.pass, 'REJECTED'].includes(status) : revoke && !!api.revoke)
  check(status !== api.pass || eligible(api, task))
  const row = task.row
  const body = { requestId }
  if (api === first) Object.assign(body, { submissionId: row.submissionId, digest: task.digest, feedback: note })
  else {
    body.reason = note
    if (api === author) body.grantId = row.grantId
    else Object.assign(body, { reviewId: row.reviewId, grantId: task.grantId, digest: task.digest })
  }
  if (!revoke) body.status = status
  return Object.freeze({ mode, task, status, body: Object.freeze(body), path: revoke ? api.revoke : api.decide,
    label: revoke ? '撤销' : status === 'REJECTED' ? '退回' : '通过' })
}
function receiptMatches(intent, result) {
  const b = intent.body
  if (!result || result.status !== intent.status) return false
  if (intent.mode.api === season) return result.claimId === b.claimId
  if (intent.mode.api === report) {
    const row = intent.task.row
    return result.reportId === row.reportId && result.workId === row.workId &&
      result.revision === row.revision && result.reason === row.reason
  }
  if (intent.mode.api === first) return result.submissionId === b.submissionId && result.digest === b.digest && result.feedback === b.feedback
  const key = intent.mode.api.key
  return result[key] === b[key] && result.reason === b.reason
}

export default {
  name: 'StudioPublishDesk',
  data() {
    return { modes, tab: 0, rows: [], next: null, trail: [], task: null, note: '', intent: null,
      loading: false, loaded: false, saving: false, attempted: false, seq: 0, closed: false }
  },
  computed: {
    allowed() {
      const permissions = this.$store && this.$store.getters && this.$store.getters.permissions
      const can = p => this.$auth && typeof this.$auth.hasPermi === 'function'
        ? this.$auth.hasPermi(p) === true : Array.isArray(permissions) && permissions.includes(p)
      return can('business:audit:review') && (!this.fixedDecision || can('business:audit:list'))
    },
    mode() { return this.modes[this.tab] },
    reporting() { return this.mode.api === report },
    seasonReview() { return this.mode.api === season },
    fixedDecision() { return this.reporting || this.seasonReview },
    timeLabel() { return this.seasonReview ? '异议时间' : this.reporting ? '举报时间' : '提交时间' },
    pending() { return this.mode.status === 'PENDING' },
    canPass() { return !!this.task && eligible(this.mode.api, this.task) },
    limit() { return this.mode.api === first ? 1000 : 200 }
  },
  watch: {
    allowed(ok) { if (!ok) this.clear() }
  },
  beforeDestroy() { this.closed = true; this.clear() },
  methods: {
    caption(r) {
      if (r.claimId) return `受理编号 ${r.claimId}　第${r.scene}场　绑定版本 ${r.bindingRevision}　${seasonReasons[r.reason]}`
      if (r.reportId) return `《${r.title}》 第${r.version}版　作品 ${r.workId}　目录修订 ${r.revision}　${reasons[r.reason]}　${r.current ? '待复核' : '已失效'}`
      if (r.grantId != null) return `资格编号 ${r.grantId}　${r.registered ? '已实名登记' : '未实名登记'}`
      return `${r.reviewId != null ? '复审编号 ' + r.reviewId + '　' : ''}作品 ${r.submissionId}　第${r.version}版`
    },
    seasonTime(value) { return new Date(value).toISOString().replace('T', ' ').replace('Z', ' UTC') },
    timeOf(r) {
      if (r.claimId) return this.seasonTime(r.appealedAt)
      if (r.reportId) return new Date(r.reportedAt).toLocaleString('zh-CN', { hour12: false })
      return r.submittedAt == null ? r.appliedAt : r.submittedAt
    },
    clear() {
      this.seq++
      Object.assign(this, { rows: [], next: null, trail: [], task: null, note: '', intent: null,
        loading: false, loaded: false, saving: false, attempted: false })
    },
    live(seq) { return !this.closed && this.allowed && seq === this.seq },
    async read(seq, row) {
      const mode = this.mode
      const api = mode.api
      const before = this.trail[this.trail.length - 1]
      const params = api === first || this.fixedDecision ? {} : { status: mode.status }
      if (before != null) {
        check(validId(before))
        params[this.fixedDecision ? 'before' : 'beforeId'] = before
      }
      const get = async (path, query) => {
        check(this.live(seq) && this.mode === mode)
        const data = await studioRead(path, query)
        check(this.live(seq) && this.mode === mode)
        return data
      }
      const page = pageOf(mode, await get(api.queue, params), before)
      if (!row) return page
      check(page.items.some(r => same(r, row)))
      if (api === report) {
        const detail = row.current ? await get(api.detail, { reviewId: row.reviewId }) : null
        return taskOf(api, row, detail)
      }
      const query = api === first ? { submissionId: row.submissionId } : { [api.key]: row[api.key] }
      const d = api.detail ? await get(api.detail, query) : null
      const events = api.audit ? await get(api.audit, query) : null
      return taskOf(api, row, d, events)
    },
    async load(row = null, trail = []) {
      if (this.closed || !this.allowed || this.saving || (row && !this.rows.includes(row))) return
      const cursors = row ? this.trail : trail
      this.clear()
      this.trail = cursors.slice()
      const seq = this.seq
      this.loading = true
      try {
        const data = await this.read(seq, row)
        if (!this.live(seq)) return
        if (row) this.task = data
        else { this.rows = data.items; this.next = data.next; this.loaded = true }
      } catch (e) {
        if (this.live(seq)) this.$message.error('无法核实审核数据，请刷新列表。')
      } finally {
        if (this.live(seq)) this.loading = false
      }
    },
    prepare(status) {
      if (!this.live(this.seq) || this.loading || this.saving || !this.task || this.intent) return
      const note = this.note.trim()
      if (!this.fixedDecision && !validNote(note, this.mode.api === first)) return this.$message.warning(`请填写有效审核意见，限${this.limit}字。`)
      try {
        this.intent = makeIntent(this.mode, this.task, status, note, studioId())
      } catch (e) { this.$message.error('审核条件不足或请求编号生成失败。') }
    },
    async submit() {
      const { intent, seq, task } = this
      if (!this.live(seq) || this.saving || this.loading || !intent || !task || intent.task !== task || intent.mode !== this.mode) return
      this.saving = true
      let sent = false
      try {
        const fresh = await this.read(seq, task.row)
        check(this.live(seq) && this.intent === intent && this.task === task && this.mode === intent.mode &&
          same(fresh, task) && same(clipReceipts.get(fresh), clipReceipts.get(task)))
        sent = true
        this.attempted = true
        const result = await studioWrite(intent.path, intent.body)
        if (!this.live(seq)) return
        check(receiptMatches(intent, result))
        this.$message.success(this.seasonReview ? `受理编号 ${task.row.claimId}　${intent.label}` : '审核结果已确认。')
        this.saving = false
        await this.load()
      } catch (e) {
        if (!this.live(seq)) return
        if (!sent) {
          const unresolved = this.fixedDecision && this.attempted
          const record = this.seasonReview ? '原异议' : '原举报单'
          this.clear()
          this.$message.error(unresolved ? `无法核实${record}，未重发。请先核对处理记录。` : '任务已变化或无法核实，请刷新列表后重新审核。')
        } else this.$message.error('提交结果未确认，请核实或重试原请求。')
      } finally {
        if (this.live(seq)) this.saving = false
      }
    }
  }
}
</script>

<style scoped>
.publish-desk { overflow-wrap: anywhere; }
.publish-desk .el-select { width: 240px; }
.publish-desk .el-table, .actions { margin: 14px 0; }
.publish-desk pre { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; line-height: 1.8; padding: 12px; background: #f5f7fa; }
</style>
