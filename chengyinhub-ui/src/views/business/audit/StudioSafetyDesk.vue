<template>
  <section class="safety-desk" translate="no">
    <el-alert v-if="!allowed" title="无审核权限" type="warning" :closable="false" />
    <template v-else>
      <el-radio-group :value="tab" :disabled="!!pending" @input="load($event, [])">
        <el-radio-button v-for="(item, key) in tabs" :key="key" :label="key">{{ item.label }}</el-radio-button>
      </el-radio-group>
      <el-button :disabled="!!pending || !!busy" @click="load(tab, [])">刷新首页</el-button>
      <el-alert v-if="notice" :title="notice" :type="noticeType" :closable="false" />
      <el-table v-loading="busy === 'list'" :data="rows" row-key="id" empty-text="暂无记录" border>
        <el-table-column prop="id" label="序号" width="100" />
        <el-table-column :label="tabs[tab].label" min-width="200">
          <template slot-scope="{ row }">
            <span v-if="tab === 'site'">{{ row.bindingId }} · 版本 {{ row.revision }} · {{ names[row.mode] || '状态待核对' }}</span>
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
        <el-form label-position="top" :disabled="!!pending" @submit.native.prevent>
          <el-form-item label="审核决定">
            <el-radio-group :value="form.choice" @input="changeChoice">
              <el-radio v-for="value in tabs[tab].choices" :key="value" :label="value"
                :disabled="value === 'reviewed' && !task.detail.matchesCatalog">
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
  candidate: '待核验', reviewed: '核验通过', suspended: '暂停使用', PENDING: '待审核',
  APPROVED: '通过', REJECTED: '拒绝', UPHELD: '举报成立', DISMISSED: '举报不成立',
  SPAM: '垃圾信息', HARASSMENT: '骚扰', INAPPROPRIATE: '不当内容'
}
const blank = () => ({ choice: '', basis: '', feedback: '', until: '', reason: '' })
const uuid = v => typeof v === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v)
const filled = v => typeof v === 'string' && !!v.trim()
const positive = v => Number.isSafeInteger(v) && v > 0
const millis = v => Number.isSafeInteger(v) && v >= 0 && v <= 8640000000000000
const utc = v => millis(v) ? `${v}（${new Date(v).toISOString()}）` : '未设置'
function requireData(ok, message = '记录不完整或状态已变化，请刷新') {
  if (!ok) throw new Error(message)
}
function cursor(v) {
  return positive(v) || (typeof v === 'string' && /^[1-9]\d{0,18}$/.test(v) &&
    (v.length < 19 || v <= '9223372036854775807'))
}
function pageOf(tab, data, before) {
  requireData(data && Array.isArray(data.items) && (before == null || cursor(before)))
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
  if (next != null) requireData(rows.length && cursor(next) && String(next) === String(last))
  return { rows, next: next == null ? null : next }
}
function inspect(tab, r, d) {
  requireData(r && cursor(r.id))
  if (tab === 'site') {
    const b = d && d.binding
    requireData(b && uuid(r.bindingId) && b.bindingId === r.bindingId && positive(r.revision) &&
      r.revision < 2147483647 && b.bindingRevision === r.revision && b.mode === r.mode &&
      ['candidate', 'reviewed'].includes(b.mode) && typeof d.matchesCatalog === 'boolean' &&
      filled(d.landmark) && cursor(b.placeId) && filled(b.observation) && filled(b.accessibleAlternative) &&
      filled(b.opensAt) && filled(b.closesAt) && Array.isArray(b.closedDates) &&
      typeof b.canVisit === 'boolean' && (b.mode !== 'reviewed' || millis(b.validUntil)))
    if (d.matchesCatalog) requireData(filled(d.catalogName) && filled(d.catalogAddress))
    return [['绑定编号', b.bindingId], ['版本', b.bindingRevision], ['当前状态', names[b.mode]],
      ['地标', d.landmark], ['目录地点编号', b.placeId], ['目录名称', d.catalogName || '缺失'],
      ['目录地址', d.catalogAddress || '缺失'], ['目录核对', d.matchesCatalog ? '一致' : '不一致，不能核验通过'],
      ['观察说明', b.observation], ['无障碍替代方案', b.accessibleAlternative],
      ['开放时间', `${b.opensAt} 至 ${b.closesAt}`], ['关闭日期', b.closedDates.join('、') || '无'],
      ['当前可到访', b.canVisit ? '是' : '否'], ['当前有效期（UTC）', utc(b.validUntil)], ['原反馈', b.feedback || '无']]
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
    !/(:\/\/|www\.|[<>@]|1[3-9]\d{9}|\d{17}[\dx])/i.test(s.normalize('NFKC')), '请检查核验依据和反馈，最多500字，勿填链接或个人信息')
  return s
}
function checkUntil(value, now) {
  requireData(millis(value) && value > now, '截止时间须晚于当前时间')
}
function decision(tab, task, form, now) {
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
  return { path: 'site-binding/review', body: { bindingId: r.bindingId, expectedRevision: r.revision, mode: status,
    basis: siteText(form.basis, false), validUntil, feedback: siteText(form.feedback, status === 'reviewed') } }
}

export default {
  name: 'StudioSafetyDesk',
  data() {
    return { tabs, names, tab: 'site', rows: [], trail: [], next: null, task: null, form: blank(),
      pending: null, attempted: false, busy: '', notice: '', noticeType: 'warning', seq: 0, alive: true }
  },
  computed: {
    allowed() {
      const p = this.$store && this.$store.getters && this.$store.getters.permissions
      return Array.isArray(p) && (p.includes('*:*:*') || p.includes('business:audit:review'))
    },
    previewTime() { return /^[1-9]\d*$/.test(this.form.until) && millis(Number(this.form.until)) ? utc(Number(this.form.until)) : '' }
  },
  watch: {
    allowed(ok) { this.reset(); this.rows = []; this.trail = []; this.next = null; if (ok) this.load(this.tab, []) }
  },
  mounted() { this.load(this.tab, []) },
  beforeDestroy() { this.alive = false; this.reset(); this.rows = []; this.trail = []; this.next = null },
  methods: {
    reset() {
      this.seq++; this.task = null; this.form = blank(); this.pending = null
      this.attempted = false; this.busy = ''; this.notice = ''; this.noticeType = 'warning'
    },
    current(n) { return this.alive && this.allowed && this.seq === n },
    async load(key, trail, submitted = false) {
      if (!this.alive || !this.allowed || this.pending || !Object.keys(tabs).includes(key)) return
      this.reset(); this.tab = key; this.trail = trail.slice(); this.rows = []; this.next = null; this.busy = 'list'
      const n = this.seq, cfg = tabs[key], before = trail[trail.length - 1]
      const params = cfg.status ? { status: cfg.status } : {}
      try {
        if (trail.length) { requireData(cursor(before)); params.beforeId = before }
        const data = await studioRead(cfg.path, params)
        if (!this.current(n)) return
        const page = pageOf(key, data, before)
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
      try { cmd = decision(this.tab, this.task, this.form, Date.now()) }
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
        try { checkUntil(body.validUntil, Date.now()) }
        catch (e) { this.notice = e.message; return }
      }
      this.busy = 'write'; this.attempted = true; this.notice = ''
      try { await studioWrite(path, body) }
      catch (_) {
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
