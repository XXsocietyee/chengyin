<template>
  <section class="safety-desk" translate="no">
    <el-alert v-if="!allowed" title="无审核权限" type="warning" :closable="false" />
    <template v-else>
      <el-radio-group :value="tab" :disabled="!!pending" @input="load($event, [])">
        <el-radio-button v-for="(item, key) in tabs" :key="key" :label="key">{{ item.label }}</el-radio-button>
      </el-radio-group>
      <el-button :disabled="!!pending || !!busy" @click="load(tab, [])">刷新首页</el-button>
      <el-checkbox v-if="tab === 'site'" :value="recheck" :disabled="!!pending || !!busy" @change="filterRecheck">仅看需复核地点</el-checkbox>
      <el-alert v-if="notice" :title="notice" :type="noticeType" :closable="false" />
      <el-table v-loading="busy === 'list'" :data="rows" row-key="id" empty-text="暂无记录" border>
        <el-table-column prop="id" label="序号" width="100" />
        <el-table-column :label="tabs[tab].label" min-width="200">
          <template slot-scope="{ row }">
            <span v-if="tab === 'site'">{{ row.bindingId }} · 版本 {{ row.revision }} · {{ names[row.mode] || '状态待核对' }} · {{ surveyLabel(row) }}</span>
            <span v-else-if="tab === 'signal'">{{ names[row.reason] || '原因待核对' }} · 场景 {{ row.scene }}</span>
            <span v-else class="content">{{ row.text }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="100">
          <template slot-scope="{ row }">
            <el-button type="text" :disabled="!!pending" @click="selectRow(row)">查看详情</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pager">
        <el-button :disabled="!trail.length || !!busy || !!pending" @click="load(tab, trail.slice(0, -1))">上一页</el-button>
        第 {{ trail.length + 1 }} 页
        <el-button :disabled="next == null || !!busy || !!pending" @click="load(tab, trail.concat(next))">下一页</el-button>
      </div>
      <p v-if="busy === 'detail'">正在读取详情…</p>
      <template v-if="task">
        <h4>审核详情 · 序号 {{ task.row.id }}</h4>
        <div v-for="pair in task.facts" :key="pair[0]" class="fact">
          <strong>{{ pair[0] }}</strong><span class="content">{{ pair[1] }}</span>
        </div>
        <el-alert v-if="tab === 'approved'" title="撤销通过后，该短句将不能继续发送" type="warning" :closable="false" />
        <template v-if="tab === 'site' && task.detail.binding.survey">
          <p v-if="!canPreview">无素材复核权限，不能查看图片或通过勘验。</p>
          <p v-else-if="!availableEvidence">照片失效或目录已变化。请暂停并反馈作者重新提交。</p>
          <template v-else>
            <el-button :disabled="!!pending || !!busy" @click="openPhoto">查看本版审核缩略图</el-button>
            <template v-if="photo">
              <img :key="photo.previewId" :src="photo.thumbnail" alt="本次勘验图片缩略图" width="240"
                   referrerpolicy="no-referrer" @load="photoLoaded" @error="dropPhoto" />
              <el-checkbox v-model="confirmed" :disabled="!decoded || !!pending || !!busy">已人工核对照片、许可、住宅距离与替代方案</el-checkbox>
              <p>仅供本次核验，五分钟后须重新查看。不得保存或转发。</p>
            </template>
          </template>
        </template>
        <el-form label-position="top" :disabled="!!pending" @submit.native.prevent>
          <el-form-item label="审核决定">
            <el-radio-group :value="form.choice" @input="changeChoice">
              <el-radio v-for="value in tabs[tab].choices" :key="value" :label="value"
                :disabled="value === 'reviewed' && !canApprove">
                {{ tab === 'approved' ? '撤销通过' : names[value] }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <template v-if="tab === 'site'">
            <el-form-item label="核验依据（必填，最多500字）">
              <el-input v-model="form.basis" type="textarea" placeholder="填写实际核对的资料和结果" autocomplete="off" spellcheck="false" />
            </el-form-item>
            <el-form-item v-if="form.choice === 'reviewed'" label="核验有效至（本机时区）">
              <el-date-picker :value="form.until ? Number(form.until) : null" type="datetime" value-format="timestamp"
                @input="form.until = $event ? String($event) : ''" />
              <div v-if="previewTime">{{ previewTime }}</div>
            </el-form-item>
            <el-form-item :label="form.choice === 'suspended' ? '暂停反馈（必填，最多500字）' : '反馈（选填，最多500字）'">
              <el-input v-model="form.feedback" type="textarea" autocomplete="off" spellcheck="false" />
            </el-form-item>
          </template>
          <el-form-item v-else-if="tab !== 'signal'" label="审核理由（必填）">
            <el-input v-model="form.reason" type="textarea" autocomplete="off" spellcheck="false" />
          </el-form-item>
        </el-form>
        <el-button v-if="!pending" key="prepare" v-hasPermi="['business:audit:review']"
          type="primary" :disabled="!form.choice || !!busy" @click="prepare">核对决定</el-button>
        <div v-else class="confirm">
          <p>请确认序号 {{ task.row.id }} 的决定为「{{ tab === 'approved' ? '撤销通过' : names[form.choice] }}」。</p>
          <p v-if="tab === 'site'">绑定版本 {{ pending.body.expectedRevision }} · {{ surveyLabel(task.row) }} · 作者反馈 {{ pending.body.feedback || '无' }}</p>
          <el-button key="confirm" v-hasPermi="['business:audit:review']" type="danger"
            :loading="busy === 'write'" :disabled="!!busy" @click="submit">{{ attempted ? '按原请求重试' : '确认提交' }}</el-button>
          <el-button :disabled="!!busy" @click="cancel">{{ attempted ? '放弃重试并刷新' : '返回修改' }}</el-button>
        </div>
      </template>
    </template>
  </section>
</template>

<script>
import { studioRead, studioWrite, studioId } from '@/api/business/studioTest'

const tabs = {
  site: { label: '地点核验', path: 'site-binding/queue', choices: ['reviewed', 'suspended'] },
  signal: { label: '队内互动举报', path: 'signal-review/queue', choices: ['UPHELD', 'DISMISSED'] },
  phrase: { label: '待审短句', path: 'crew-phrases/queue', status: 'PENDING', choices: ['APPROVED', 'REJECTED'] },
  approved: { label: '已通过短句', path: 'crew-phrases/queue', status: 'APPROVED', choices: ['REJECTED'] }
}
const names = {
  candidate: '待核验', reviewed: '核验通过', suspended: '暂停使用', archiveOnly: '仅查档', PENDING: '待审核',
  APPROVED: '通过', REJECTED: '拒绝', UPHELD: '举报成立', DISMISSED: '举报不成立',
  SPAM: '垃圾信息', HARASSMENT: '骚扰', INAPPROPRIATE: '不当内容'
}
const blank = () => ({ choice: '', basis: '', feedback: '', until: '', reason: '' })
const uuid = v => typeof v === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v)
const filled = v => typeof v === 'string' && !!v.trim()
const positive = v => Number.isSafeInteger(v) && v > 0
const millis = v => Number.isSafeInteger(v) && v >= 0 && v <= 8640000000000000
const utc = v => millis(v) ? `${v}（${new Date(v).toISOString()}）` : '未设置'
const lifetime = 30 * 86400000
const evidenceLabels = { NONE: '基础核验，无勘验推荐资格', PENDING: '勘验待核对', VERIFIED: '已勘验', RECHECK: '勘验需复核' }
const surveyState = row => row.surveyState == null ? 'NONE' : row.surveyState
const freshPhoto = (b, now) => b.photoAvailable === true && b.survey.photo.observedAt <= now && now < b.survey.photo.observedAt + lifetime
function inspectSurvey(row, b) {
  const state = surveyState(b)
  requireData(surveyState(row) === state && Object.prototype.hasOwnProperty.call(evidenceLabels, state))
  if (!b.survey) {
    requireData(state === 'NONE' && b.checkedAt == null && !b.photoAvailable)
    return [['证据类型', evidenceLabels.NONE]]
  }
  const s = b.survey, p = s.photo
  requireData(state !== 'NONE' && p && cursor(p.assetId) && Number.isInteger(p.version) && p.version >= 0 &&
    p.version <= 2147483647 && typeof p.receipt === 'string' && /^[a-f0-9]{64}$/.test(p.receipt) &&
    millis(p.observedAt) && p.observedAt > 0 && typeof b.photoAvailable === 'boolean')
  requireData(s.publicAccess === true && s.permanent === true && ['GCJ-02', 'WGS84'].includes(s.coordinateSystem) &&
    positive(s.residentialDistanceM) && s.residentialDistanceM <= 100000)
  for (const key of ['permissionBasis', 'indoorAlternative', 'safetyNotice', 'residentialBasis']) {
    requireData(filled(s[key]) && Array.from(s[key]).length <= (key === 'indoorAlternative' ? 300 : 200))
    siteText(s[key], false)
  }
  if (state === 'PENDING') requireData(b.mode === 'candidate' && b.checkedAt == null && b.photoAvailable && !b.canVisit)
  if (state === 'RECHECK') requireData(b.mode !== 'reviewed' && !b.canVisit &&
    (b.mode === 'archiveOnly' || b.checkedAt == null) && (b.mode !== 'candidate' || !b.photoAvailable))
  if (state === 'VERIFIED') requireData(b.mode === 'reviewed' && b.photoAvailable && millis(b.checkedAt) &&
    b.checkedAt >= p.observedAt && b.checkedAt < b.validUntil && b.validUntil <= p.observedAt + lifetime)
  return [['证据类型', evidenceLabels[state]], ['本人素材编号', p.assetId], ['素材版本', p.version],
    ['作者声明观察时间', utc(p.observedAt)], ['最晚有效期', utc(p.observedAt + lifetime)],
    ['最近勘验', utc(b.checkedAt)], ['目录坐标系', s.coordinateSystem],
    ['作者声明', '对公众开放，观察对象长期固定'], ['许可依据', s.permissionBasis],
    ['住宅距离（米）', s.residentialDistanceM], ['距离依据', s.residentialBasis],
    ['风险与避险说明', s.safetyNotice], ['室内替代方案', s.indoorAlternative]]
}
function previewMatches(data, b) {
  if (!data || data.bindingId !== b.bindingId || data.revision !== b.bindingRevision ||
      data.receipt !== b.survey.photo.receipt || !uuid(data.previewId) || typeof data.thumbnail !== 'string') return false
  const prefix = 'data:image/webp;base64,'
  if (!data.thumbnail.startsWith(prefix) || data.thumbnail.length > prefix.length + 699052) return false
  const encoded = data.thumbnail.slice(prefix.length)
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4) return false
  const bytes = atob(encoded)
  return bytes.length >= 20 && bytes.length <= 524288 && bytes.slice(0, 4) === 'RIFF' &&
    bytes.slice(8, 12) === 'WEBP' && btoa(bytes) === encoded
}
function requireData(ok, message = '记录不完整或状态已变化，请刷新') {
  if (!ok) throw new Error(message)
}
function cursor(v) {
  return positive(v) || (typeof v === 'string' && /^[1-9]\d{0,18}$/.test(v) &&
    (v.length < 19 || v <= '9223372036854775807'))
}
function pageOf(tab, data, before, recheck = false) {
  requireData(data && Array.isArray(data.items) && (before == null || cursor(before)) &&
    (tab !== 'site' || data.items.length <= 20))
  const rows = data.items
  let last = before
  for (const row of rows) {
    requireData(row && cursor(row.id))
    const a = String(row.id), b = String(last)
    requireData(last == null || a.length < b.length || (a.length === b.length && a < b))
    last = row.id
  }
  if (tab === 'signal') requireData(typeof data.hasMore === 'boolean' && (!data.hasMore || rows.length))
  const next = tab === 'signal' ? (data.hasMore ? last : null) : data.nextBeforeId
  if (next != null && tab === 'site' && recheck) {
    const a = String(next), b = String(last)
    requireData(cursor(next) && (last == null || a.length < b.length ||
      (a.length === b.length && (a < b || (rows.length && a === b)))))
  } else if (next != null) requireData(rows.length && cursor(next) && String(next) === String(last))
  return { rows, next: next == null ? null : next }
}
function inspect(tab, r, d) {
  requireData(r && cursor(r.id))
  if (tab === 'site') {
    const b = d && d.binding
    requireData(b && uuid(r.bindingId) && b.bindingId === r.bindingId && positive(r.revision) &&
      r.revision < 2147483647 && b.bindingRevision === r.revision && b.mode === r.mode &&
      (['candidate', 'reviewed'].includes(b.mode) || (b.mode === 'archiveOnly' && millis(r.validUntil) && !b.canVisit)) &&
      typeof d.matchesCatalog === 'boolean' &&
      filled(d.landmark) && cursor(b.placeId) && filled(b.observation) && filled(b.accessibleAlternative) &&
      filled(b.opensAt) && filled(b.closesAt) && Array.isArray(b.closedDates) &&
      typeof b.canVisit === 'boolean' && (b.mode !== 'reviewed' || millis(b.validUntil)))
    if (d.matchesCatalog) requireData(filled(d.catalogName) && filled(d.catalogAddress))
    return [['绑定编号', b.bindingId], ['版本', b.bindingRevision], ['当前状态', names[b.mode]],
      ['地标', d.landmark], ['目录地点编号', b.placeId], ['目录名称', d.catalogName || '缺失'],
      ['目录地址', d.catalogAddress || '缺失'], ['目录核对', d.matchesCatalog ? '一致' : '不一致，不能核验通过'],
      ['观察说明', b.observation], ['无障碍替代方案', b.accessibleAlternative],
      ['开放时间', `${b.opensAt} 至 ${b.closesAt}`], ['关闭日期', b.closedDates.join('、') || '无'],
      ['当前可到访', b.canVisit ? '是' : '否'], ['当前有效期（UTC）', utc(b.validUntil)], ['原反馈', b.feedback || '无'],
      ...inspectSurvey(r, b)]
  }
  if (tab === 'signal') {
    requireData(uuid(r.reportId) && r.status === 'PENDING' && ['SPAM', 'HARASSMENT', 'INAPPROPRIATE'].includes(r.reason) &&
      filled(r.kind) && Number.isSafeInteger(r.scene) && millis(r.sentAt) && filled(r.reportedAt))
    return [['举报编号', r.reportId], ['举报原因', names[r.reason]], ['互动类型', r.kind],
      ['场景', r.scene], ['发送时间（UTC）', utc(r.sentAt)], ['举报时间', r.reportedAt]]
  }
  requireData(uuid(r.phraseId) && filled(r.digest) && filled(r.text) && r.status === tabs[tab].status)
  return [['短句编号', r.phraseId], ['短句原文', r.text], ['内容摘要', r.digest], ['状态', names[r.status]]]
}
function siteText(value, optional) {
  const s = value.trim()
  if (!s && optional) return null
  requireData(s && Array.from(s).length <= 500 &&
    !/(:\/\/|www\.|[<>@]|1[3-9]\d{9}|\d{17}[\dx]|\d{1,3}\.\d{4,}\s*[, ]\s*-?\d{1,3}\.\d{4,})/i.test(s.normalize('NFKC')), '请检查核验依据和反馈，最多500字，勿填链接、坐标或个人信息')
  return s
}
function checkUntil(value, now) {
  requireData(millis(value) && value > now, '截止时间须晚于当前时间')
}
function decision(tab, task, form, now, preview) {
  const { row: r, detail: d } = task
  inspect(tab, r, d)
  const status = form.choice
  requireData(tabs[tab].choices.includes(status), '请选择允许的审核决定')
  if (tab === 'signal') return { path: 'signal-review/decide', body: { reportId: r.reportId, status } }
  if (tab !== 'site') {
    requireData(filled(form.reason) && form.reason.trim().length <= 160, '审核理由必填，最多 160 字')
    return { path: 'crew-phrases/decide', body: { phraseId: r.phraseId, digest: r.digest, status, reason: form.reason.trim() } }
  }
  let validUntil = null
  if (status === 'reviewed') {
    requireData(d.matchesCatalog && /^[1-9]\d*$/.test(form.until), '请核对目录并填写 UTC 毫秒整数')
    validUntil = Number(form.until)
    checkUntil(validUntil, now)
  }
  const body = { bindingId: r.bindingId, expectedRevision: r.revision, mode: status,
    basis: siteText(form.basis, false), validUntil, feedback: siteText(form.feedback, status === 'reviewed') }
  if (status === 'reviewed' && d.binding.survey) {
    requireData(preview && preview.task === task && preview.expires > now && uuid(preview.previewId) &&
      freshPhoto(d.binding, now), '请先查看当前版本的有效勘验图片并确认核对')
    requireData(validUntil <= d.binding.survey.photo.observedAt + lifetime, '截止时间不得晚于观察后30天')
    body.previewId = preview.previewId
  }
  return { path: 'site-binding/review', body }
}
function checkSiteResult(b, original, body) {
  requireData(b && b.bindingId === body.bindingId && b.bindingRevision === body.expectedRevision + 1 &&
    b.mode === body.mode && (b.feedback || null) === body.feedback && (b.validUntil == null ? null : b.validUntil) === body.validUntil &&
    b.placeId === original.placeId && b.sceneId === original.sceneId && b.submissionId === original.submissionId)
  if (original.survey) {
    requireData(b.survey && b.survey.photo.receipt === original.survey.photo.receipt &&
      b.surveyState === (body.mode === 'reviewed' ? 'VERIFIED' : 'RECHECK'))
    inspectSurvey(b, b)
  } else requireData(!b.survey && surveyState(b) === 'NONE')
}

export default {
  name: 'StudioSafetyDesk',
  data() {
    return { tabs, names, tab: 'site', rows: [], trail: [], next: null, task: null, form: blank(),
      recheck: false, photo: null, decoded: false, confirmed: false,
      pending: null, attempted: false, busy: '', notice: '', noticeType: 'warning', seq: 0, alive: true }
  },
  computed: {
    allowed() {
      const p = this.$store && this.$store.getters && this.$store.getters.permissions
      return Array.isArray(p) && (p.includes('*:*:*') || (p.includes('business:audit:review') && p.includes('business:audit:list')))
    },
    canPreview() {
      return this.allowed && this.$store.getters.permissions.some(p => p === '*:*:*' || p === 'business:mediaReview:query')
    },
    availableEvidence() {
      const d = this.task && this.task.detail
      return !!(d && d.matchesCatalog && d.binding.survey && freshPhoto(d.binding, Date.now()))
    },
    canApprove() {
      const d = this.task && this.task.detail
      return !!(d && d.matchesCatalog && (!d.binding.survey || (this.canPreview && this.availableEvidence &&
        this.photo && this.photo.task === this.task && this.decoded && this.confirmed)))
    },
    previewTime() { return /^[1-9]\d*$/.test(this.form.until) && millis(Number(this.form.until)) ? utc(Number(this.form.until)) : '' }
  },
  watch: {
    canPreview(ok) {
      if (!ok) {
        this.dropPhoto()
        if (this.busy === 'photo') { this.seq++; this.busy = '' }
      }
    },
    allowed(ok) { this.reset(); this.rows = []; this.trail = []; this.next = null; if (ok) this.load(this.tab, []) }
  },
  mounted() { this.load(this.tab, []) },
  deactivated() { this.reset(); this.rows = []; this.next = null; this.trail = [] },
  beforeDestroy() { this.alive = false; this.reset(); this.rows = []; this.trail = []; this.next = null },
  methods: {
    surveyLabel(row) { return evidenceLabels[surveyState(row)] || '需刷新核对' },
    filterRecheck(value) {
      if (this.tab !== 'site' || this.pending || this.busy) return
      this.recheck = value === true
      return this.load('site', [])
    },
    dropPhoto() {
      if (this._photoTimer) clearTimeout(this._photoTimer)
      this._photoTimer = null; this.photo = null; this.decoded = false; this.confirmed = false
    },
    photoLoaded(event) {
      if (this.photo && event.target.src === this.photo.thumbnail && event.target.naturalWidth > 0) this.decoded = true
    },
    async openPhoto() {
      if (!this.alive || this.tab !== 'site' || !this.canPreview || !this.availableEvidence || this.busy || this.pending) return
      this.dropPhoto()
      const { seq: n, task } = this, b = task.detail.binding
      const expires = Math.min(Date.now() + 300000, b.survey.photo.observedAt + lifetime)
      this.busy = 'photo'; this.notice = ''
      try {
        const data = await studioWrite('site-binding/photo', { bindingId: b.bindingId, expectedRevision: b.bindingRevision })
        if (!this.current(n) || !this.canPreview || task !== this.task) return
        requireData(previewMatches(data, b) && Date.now() < expires)
        this.photo = Object.freeze({ task, previewId: data.previewId, thumbnail: data.thumbnail, expires })
        this._photoTimer = setTimeout(() => {
          if (this.current(n) && this.photo && this.photo.previewId === data.previewId) {
            this.dropPhoto(); this.notice = '缩略图已过期，请刷新后重新查看'
          }
        }, expires - Date.now())
      } catch (_) {
        if (this.current(n)) this.notice = '无法核对本版照片，请刷新后再试'
      } finally { if (this.current(n)) this.busy = '' }
    },
    reset() {
      this.dropPhoto()
      this.seq++; this.task = null; this.form = blank(); this.pending = null
      this.attempted = false; this.busy = ''; this.notice = ''; this.noticeType = 'warning'
    },
    current(n) { return this.alive && this.allowed && this.seq === n },
    async load(key, trail, submitted = false) {
      if (!this.alive || !this.allowed || this.pending || !Object.keys(tabs).includes(key)) return
      this.reset(); this.tab = key; this.trail = trail.slice(); this.rows = []; this.next = null; this.busy = 'list'
      const n = this.seq, cfg = tabs[key], before = trail[trail.length - 1]
      const params = cfg.status ? { status: cfg.status } : {}
      if (key === 'site' && this.recheck) params.recheck = true
      try {
        if (trail.length) { requireData(cursor(before)); params.beforeId = before }
        const data = await studioRead(cfg.path, params)
        if (!this.current(n)) return
        const page = pageOf(key, data, before, params.recheck)
        this.rows = page.rows; this.next = page.next
        if (submitted) { this.notice = '提交成功，队列已刷新'; this.noticeType = 'success' }
      } catch (_) {
        if (this.current(n)) this.notice = submitted ? '提交成功，队列刷新失败，请手动刷新' : '队列读取失败或数据不完整，请刷新'
      } finally { if (this.current(n)) this.busy = '' }
    },
    async selectRow(row) {
      if (!this.alive || !this.allowed || this.pending || !this.rows.includes(row)) return
      this.reset(); this.busy = 'detail'
      const n = this.seq, key = this.tab
      try {
        if (key === 'site') requireData(uuid(row.bindingId))
        const detail = key === 'site' ? await studioRead('site-binding/detail', { bindingId: row.bindingId }) : null
        if (this.current(n)) this.task = { row, detail, facts: inspect(key, row, detail) }
      } catch (_) {
        if (this.current(n)) this.notice = '详情读取失败、资料缺失或状态已变化，请刷新'
      } finally { if (this.current(n)) this.busy = '' }
    },
    changeChoice(choice) {
      if (!this.pending && !this.busy) { this.form = { ...blank(), choice }; this.notice = '' }
    },
    prepare() {
      if (!this.alive || !this.allowed || this.busy || this.pending || !this.task) return
      let cmd
      try { cmd = decision(this.tab, this.task, this.form, Date.now(), this.canApprove ? this.photo : null) }
      catch (e) { this.notice = e.message; return }
      try {
        const requestId = studioId()
        requireData(uuid(requestId) && requestId[14] === '4' && /[89ab]/i.test(requestId[19]))
        this.pending = Object.freeze({ path: cmd.path, body: Object.freeze({ ...cmd.body, requestId }) })
        this.notice = ''
      } catch (_) { this.notice = '无法生成安全请求编号，请稍后重试' }
    },
    cancel() {
      if (this.busy || !this.pending) return
      this.pending = null; this.notice = ''
      if (this.attempted) this.load(this.tab, [])
    },
    async submit() {
      if (!this.alive || !this.allowed || this.busy || !this.pending || !this.task) return
      const n = this.seq, { path, body } = this.pending
      if (body.mode === 'reviewed') {
        try {
          checkUntil(body.validUntil, Date.now())
          requireData(this.canApprove && (!this.task.detail.binding.survey ||
            (body.previewId === this.photo.previewId && this.photo.expires > Date.now())), '核验条件已失效，请刷新后重新查看')
        }
        catch (e) { this.notice = e.message; return }
      }
      this.busy = 'write'; this.attempted = true; this.notice = ''
      try {
        const result = await studioWrite(path, body)
        if (this.current(n) && this.tab === 'site') {
          const original = this.task.detail.binding
          checkSiteResult(result, original, body)
          const detail = await studioRead('site-binding/detail', { bindingId: body.bindingId })
          if (!this.current(n)) return
          checkSiteResult(detail.binding, original, body)
          requireData(body.mode !== 'reviewed' || detail.matchesCatalog === true)
        }
      } catch (_) {
        if (this.current(n)) { this.notice = '提交结果未确认，可按原请求重试或刷新核对'; this.busy = '' }
        return
      }
      if (!this.current(n)) return
      this.pending = null
      await this.load(this.tab, this.trail, true)
    }
  }
}
</script>

<style scoped>
.safety-desk { padding: 12px; }
.safety-desk > * { margin-bottom: 12px; }
.pager, .confirm { padding: 8px 0; }
.fact { display: flex; margin: 8px 0; line-height: 1.6; }
.fact strong { flex: 0 0 150px; }
.content { white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; }
</style>
