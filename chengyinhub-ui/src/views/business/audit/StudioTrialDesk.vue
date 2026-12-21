<template>
  <section v-if="s" class="trial">
    <el-input :value="id" :disabled="s.busy" placeholder="已核验版本的提交编号" autocomplete="off" @input="reset" />
    <el-button :disabled="s.busy" @click="query(s.retry)">查询进度</el-button>
    <el-button :disabled="s.busy" @click="reset('')">清空任务</el-button>
    <p v-if="s.tip" role="alert">{{ s.tip }}</p>
    <template v-if="s.p">
      <p>服务端阶段 {{ s.p.stage }}　已评分 {{ s.p.reviewCount }}/2　本人{{ s.p.voted ? '已评分' : '未评分' }}　{{ s.p.organizer ? '本人登记' : '非本人登记' }}</p>
      <p>版本摘要 <code>{{ s.p.digest }}</code></p>
      <p>登记摘要 <code>{{ s.p.registration || '尚未登记' }}</code></p>
      <p v-if="s.p.conclusion">服务端结论 {{ s.p.conclusion === 'PASS' ? '通过' : '未通过' }}</p>
      <p v-else-if="s.p.needsReconciliation">两份评分需要复核。</p>
      <template v-if="kind">
        <h3>{{ titles[kind] }}</h3>
        <details>
          <summary>在浏览器计算证据摘要</summary>
          <label>文件留在本机，最多 64 MB
            <input type="file" :disabled="s.busy" @change="evidence">
          </label>
          <output aria-live="polite">{{ s.evidence }}</output>
        </details>
        <fieldset :disabled="s.busy || !!s.retry">
          <template v-if="kind === 'review'">
            <p>每项填 0 至 10 分，最多两位小数。请按实际体验独立填写。</p>
            <label v-for="(d,i) in dimensions" :key="i">
              {{ d[0] }}（权重 {{ d[1] }}%）
              <el-input v-model="s.scores[i]" class="short" autocomplete="off" />
            </label>
            <label>本人评审凭证摘要 <el-input v-model="s.proof" autocomplete="off" /></label>
            <el-checkbox v-model="s.independent">我与作者及另一位评委相互独立，已独立评分并提供本人凭证</el-checkbox>
          </template>
          <template v-else>
            <p>每轮前六组单人、后六组双人。每人只参加一次，须逐人告知测试目的。真实名册和原稿不得上传。</p>
            <p>提交记录填 40 位小写十六进制，所有证据摘要填 64 位小写十六进制。</p>
            <template v-if="kind === 'register'">
              <el-button v-hasPermi="['business:audit:review']" :disabled="!!s.plan.roster.length" @click="prepare(false)">离线生成 36 个随机号</el-button>
            </template>
            <label v-else>载入本人登记时下载的匿名表
              <input type="file" accept=".json,application/json" @change="restore">
            </label>
            <template v-if="kind === 'register' || s.saved">
              <label v-for="(label,key) in planFields" :key="key">
                {{ label }} <el-input v-model="s.plan[key]" :disabled="!!s.saved" autocomplete="off" />
              </label>
              <p>量表及合规问卷由外部提供，请按实际约定填写。</p>
              <el-table :data="s.plan.protocols" border>
                <el-table-column prop="name" label="量表" width="110" />
                <el-table-column v-for="(label,key) in protocolFields" :key="key" :label="label" :min-width="key === 'protocolDigest' ? 210 : 100">
                  <template slot-scope="{ row }"><el-input v-model="row[key]" :disabled="!!s.saved" autocomplete="off" /></template>
                </el-table-column>
                <template v-if="kind === 'seal'">
                  <el-table-column v-for="(label,key) in resultFields" :key="key" :label="label" min-width="120">
                    <template slot-scope="{ row }"><el-input v-model="row[key]" autocomplete="off" /></template>
                  </el-table-column>
                </template>
              </el-table>
              <el-table v-if="s.plan.roster.length" :data="s.plan.roster" border height="420">
                <el-table-column prop="slot" label="组别" width="90" />
                <el-table-column label="匿名参与号" min-width="280">
                  <template slot-scope="{ row }"><div v-for="u in row.players" :key="u"><code>{{ u }}</code></div></template>
                </el-table-column>
                <template v-if="kind === 'seal'">
                  <el-table-column v-for="(label,key) in flags" :key="key" :label="label" width="105">
                    <template slot-scope="{ row }">
                      <span v-if="key === 'explainsPartner' && row.players.length === 1">不适用</span>
                      <select v-else v-model="row[key]" :aria-label="row.slot + label">
                        <option :value="null" disabled>请选择</option>
                        <option :value="true">是</option><option :value="false">否</option>
                      </select>
                    </template>
                  </el-table-column>
                  <el-table-column label="本组证据摘要" min-width="180">
                    <template slot-scope="{ row }"><el-input v-model="row.proof" autocomplete="off" /></template>
                  </el-table-column>
                </template>
              </el-table>
              <template v-if="kind === 'register'">
                <p>下载后本次计划锁定。文件仅供登记人核对和封存，请自行妥善保管。重新查询会清空填写内容。</p>
                <el-button v-hasPermi="['business:audit:review']" @click="prepare(true)">下载匿名预登记表</el-button>
                <el-checkbox v-model="s.ack" :disabled="!s.saved">我已保存并核对本次计划，承诺逐人告知目的、不复用参与者</el-checkbox>
              </template>
              <template v-else>
                <label v-if="s.p.needsReconciliation">评分复核摘要 <el-input v-model="s.reconciliation" autocomplete="off" /></label>
                <label>失访复核摘要（原组补访完成后填写）<el-input v-model="s.attritionReview" autocomplete="off" /></label>
                <label>阻断问题数 <el-input v-model="s.blockers" class="short" autocomplete="off" /></label>
                <label>封存核验摘要 <el-input v-model="s.auditProof" autocomplete="off" /></label>
                <el-checkbox v-model="s.ack">已逐人告知测试目的，36 人均未复用，以上为实际测试记录</el-checkbox>
                <el-checkbox v-model="s.originalsChecked">我已核对全部原始材料及匿名参与号</el-checkbox>
              </template>
            </template>
          </template>
        </fieldset>
        <el-button v-hasPermi="['business:audit:review']" type="primary" :loading="s.busy" @click="submit">
          {{ s.retry ? '重试原提交' : titles[kind] }}
        </el-button>
        <el-button v-if="s.retry" :disabled="s.busy" @click="discard">放弃重试并修改</el-button>
      </template>
      <p v-else-if="!s.p.conclusion">当前没有可执行的操作。</p>
    </template>
  </section>
</template>

<script>
import { studioRead, studioWrite, studioId } from '@/api/business/studioTest'

const dimensions = [
  ['这座城不可替代吗', 20], ['操作值得再玩一次吗', 15], ['开场想追下去吗', 10],
  ['知道怎么做、做对了吗', 10], ['人物与真相可信、有余味吗', 10], ['我的决定改变了什么', 10],
  ['真的有置身现场的感觉吗', 10], ['同伴有不可替代的贡献吗', 5], ['不同玩家能顺利完成吗', 5], ['结束后有什么属于我', 5]
]
const names = ['PXI', 'GUESS-18']
const flags = { completed: '完成', explainsPlace: '能解释地点', explainsPartner: '能解释同伴贡献', nextDay: '次日能复述', lost: '失访' }
const routes = { register: 'trial/register', review: 'trial/review', seal: 'trial/seal' }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
class Invalid extends Error {}
function check(ok, message = '资料不完整或格式有误') { if (!ok) throw new Invalid(message) }
function tip(e) { return e instanceof Invalid ? e.message : '操作失败，请核对资料和权限后重试' }
function hash(x) { check(typeof x === 'string' && /^[0-9a-f]{64}$/.test(x), '请核对所有必填摘要，须为 64 位小写十六进制'); return x }
function number(x) {
  const t = String(x), n = Number(t)
  check(['string', 'number'].includes(typeof x) && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(t) &&
    Number.isFinite(n) && String(n) === t.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1'), '数字缺失、格式有误或精度过高')
  return n
}
function count(x, min = 0, max = 2147483647) {
  const n = number(x)
  check(Number.isInteger(n) && n >= min && n <= max, '请核对人数或问题数，须为范围内的整数')
  return n
}
function fresh() {
  return { busy: false, evidence: '', p: null, retry: null, tip: '', saved: '', ack: false, independent: false, originalsChecked: false,
    scores: Array(10).fill(''), proof: '', reconciliation: '', attritionReview: '', blockers: '', auditProof: '',
    plan: { appCommit: '', serverCommit: '', siteProof: '', roster: [],
      protocols: names.map(name => ({ name, protocolDigest: '', minimumSample: '', minimum: '', maximum: '' })) } }
}
function progress(raw, id) {
  const { result, organizer, voted, reviewCount, needsReconciliation, registration } = raw
  check(uuid.test(id) && result.submissionId === id && typeof result.stage === 'string' && result.stage.trim())
  check([organizer, voted, needsReconciliation].every(x => typeof x === 'boolean') && [0, 1, 2].includes(reviewCount))
  check((!voted || reviewCount > 0) && (!needsReconciliation || reviewCount === 2))
  check(registration !== null || (!reviewCount && !voted && !organizer))
  const conclusion = result.assessment === null ? null : result.assessment.status
  check(conclusion === null || ['PASS', 'FAIL'].includes(conclusion))
  return { submissionId: id, digest: hash(result.digest), stage: result.stage, conclusion, organizer, voted,
    reviewCount, needsReconciliation, registration: registration === null ? null : hash(registration) }
}
function action(p) {
  if (!p || p.conclusion || ['PASS', 'FAIL', 'SEALED'].includes(p.stage)) return ''
  if (p.registration === null) return 'register'
  if (!p.voted && p.reviewCount < 2) return 'review'
  return p.organizer && p.reviewCount === 2 ? 'seal' : ''
}
function slot(i) { return `R${1 + Math.floor(i / 12)}-G${String(i % 12 + 1).padStart(2, '0')}` }
function generate(make) {
  const seen = new Set()
  return Array.from({ length: 24 }, (_, i) => ({ slot: slot(i), players: Array.from({ length: i % 12 < 6 ? 1 : 2 }, () => {
    const u = make()
    check(typeof u === 'string' && v4.test(u) && !seen.has(u), '随机号生成失败，请重新生成')
    seen.add(u)
    return u
  }) }))
}
function register(p, plan) {
  const { appCommit, serverCommit, siteProof } = plan
  check([appCommit, serverCommit].every(x => typeof x === 'string' && /^[0-9a-f]{40}$/.test(x)), '请核对两项提交记录')
  check(Array.isArray(plan.roster) && plan.roster.length === 24 && Array.isArray(plan.protocols) && plan.protocols.length === 2)
  const seen = new Set()
  const roster = plan.roster.map((r, i) => {
    check(r.slot === slot(i) && Array.isArray(r.players) && r.players.length === (i % 12 < 6 ? 1 : 2), '组别或人数有误')
    r.players.forEach(u => { check(typeof u === 'string' && v4.test(u) && !seen.has(u), '参与号无效或重复'); seen.add(u) })
    return { slot: r.slot, players: r.players.slice() }
  })
  const protocols = plan.protocols.map((r, i) => {
    const minimum = number(r.minimum), maximum = number(r.maximum)
    check(r.name === names[i] && minimum < maximum, '请核对量表名称和上下限')
    return { name: r.name, protocolDigest: hash(r.protocolDigest), minimumSample: count(r.minimumSample, 1, 36), minimum, maximum }
  })
  return { submissionId: p.submissionId, digest: p.digest, appCommit, serverCommit, siteProof: hash(siteProof), roster, protocols }
}
function fileText(plan) { return JSON.stringify({ type: 'studio-trial-v1', role: 'organizer', plan }) }
function parseFile(text, p) {
  check(action(p) === 'seal' && typeof text === 'string' && text.length <= 16384)
  const plan = register(p, JSON.parse(text).plan)
  check(fileText(plan) === text, '请使用本版本登记时下载的原始匿名表')
  plan.roster.forEach(r => { Object.keys(flags).forEach(k => { r[k] = null }); r.proof = '' })
  plan.protocols.forEach(r => Object.assign(r, { actualSample: '', result: '', proof: '' }))
  return plan
}
function body(s, kind) {
  const p = s.p
  check(kind && kind === action(p), '当前没有该操作权限')
  const base = { submissionId: p.submissionId, digest: p.digest, registration: p.registration }
  if (kind === 'review') {
    check(s.independent === true && Array.isArray(s.scores) && s.scores.length === 10, '请确认独立评审并填写十项评分')
    const scores = Array.from(s.scores, x => {
      const n = number(x)
      check(n >= 0 && n <= 10 && /^\d+(\.\d{1,2})?$/.test(String(x)), '评分须为 0 至 10，最多两位小数')
      return n
    })
    return { ...base, independent: true, review: { dimensions: scores, proof: hash(s.proof) } }
  }
  check(s.ack === true && s.saved, '请先保存或载入匿名表，并确认参与要求')
  const plan = register(p, s.plan)
  check(fileText(plan) === s.saved, '计划已变化，请重新核对匿名表')
  if (kind === 'register') return plan
  check(s.originalsChecked === true, '请先核对全部原始材料')
  const groups = plan.roster.map((r, i) => {
    const t = s.plan.roster[i], team = { ...r }
    Object.keys(flags).forEach(k => {
      if (k === 'explainsPartner' && r.players.length === 1) team[k] = null
      else { check(typeof t[k] === 'boolean', `请填写 ${r.slot} 的${flags[k]}情况`); team[k] = t[k] }
    })
    check(!team.lost, `${r.slot} 仍失访，需完成原组回访后才可封存`)
    return { ...team, proof: hash(t.proof) }
  })
  const instruments = plan.protocols.map((r, i) => {
    const t = s.plan.protocols[i], result = number(t.result)
    check(result >= r.minimum && result <= r.maximum, '量表结果超出约定范围')
    return { ...r, actualSample: count(t.actualSample, r.minimumSample, 36), result, proof: hash(t.proof) }
  })
  const proofs = [...groups, ...instruments].map(x => x.proof)
  proofs.push(plan.siteProof, hash(s.auditProof))
  if (p.needsReconciliation) proofs.push(hash(s.reconciliation))
  if (s.attritionReview) proofs.push(hash(s.attritionReview))
  check(new Set(proofs).size === proofs.length, '场地、各组、量表、复核及审计请使用各自独立的证据')
  return { ...base, groups, instruments, reconciliation: p.needsReconciliation ? hash(s.reconciliation) : null,
    attritionReview: s.attritionReview ? hash(s.attritionReview) : null,
    blockers: count(s.blockers), originalsChecked: true, auditProof: hash(s.auditProof) }
}
function lock(s, kind, make) {
  const payload = JSON.stringify(body(s, kind)), requestId = make()
  check(typeof requestId === 'string' && v4.test(requestId), '操作编号生成失败')
  // Java 请求体没有 requestId 字段，仅在本次操作及重试期间保留本地编号。
  return Object.freeze({ kind, requestId, payload, progress: JSON.stringify(s.p) })
}

export default {
  name: 'StudioTrialDesk',
  data() {
    return { id: '', s: fresh(), dimensions, flags, titles: { register: '提交预登记', review: '提交独立评分', seal: '提交封存' },
      planFields: { appCommit: '应用提交记录', serverCommit: '服务端提交记录', siteProof: '场地证据摘要' },
      protocolFields: { protocolDigest: '量表协议摘要', minimumSample: '最低样本数', minimum: '下限', maximum: '上限' },
      resultFields: { actualSample: '实际样本数', result: '实际结果', proof: '量表证据摘要' } }
  },
  computed: {
    permitted() {
      const a = this.$store && this.$store.getters && this.$store.getters.permissions
      return Array.isArray(a) && (a.includes('*:*:*') || a.includes('business:audit:review'))
    },
    kind() { return this.permitted && this.s ? action(this.s.p) : '' }
  },
  beforeDestroy() { this.s = null; this.id = '' },
  methods: {
    async evidence(event) {
      const s = this.s, file = event.target.files[0]
      event.target.value = ''
      if (!s || s.busy || !file) return
      s.evidence = ''; s.busy = true
      try {
        check(file.size > 0 && file.size <= 64 * 1024 * 1024, '请选择 64 MB 以内的非空文件')
        const bytes = await file.arrayBuffer()
        const digest = await window.crypto.subtle.digest('SHA-256', bytes)
        if (this.s === s) s.evidence = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
      } catch (error) {
        if (this.s === s) s.evidence = tip(error)
      } finally { s.busy = false }
    },
    reset(value) { this.id = value.trim().toLowerCase(); this.s = fresh() },
    async query(retry = null) {
      if (!this.s || this.s.busy) return
      const id = this.id, s = retry ? this.s : fresh()
      this.s = s
      s.busy = true; s.p = null; s.retry = retry; s.tip = ''
      try {
        check(this.permitted, '没有审核权限')
        check(uuid.test(id), '请填写完整的提交编号')
        const p = progress(await studioRead('trial/status', { submissionId: id }), id)
        if (this.s !== s || !this.permitted) return
        if (retry && retry.progress !== JSON.stringify(p)) {
          this.s = { ...fresh(), p, tip: '服务端进度已变化，请核对最新记录。' }
        } else {
          s.p = p
          if (retry) s.tip = '上次提交未获确认，已锁定原内容。请核对进度后再决定是否重试。'
        }
      } catch (e) { s.tip = retry ? '暂时无法核对提交结果，请重新查询进度。' : tip(e) }
      finally { s.busy = false }
    },
    prepare(download) {
      const s = this.s
      if (this.kind !== 'register' || s.busy || s.retry) return
      try {
        s.tip = ''
        if (!download) { if (!s.plan.roster.length) s.plan.roster = generate(studioId); return }
        const text = fileText(register(s.p, s.plan))
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
        try {
          const a = document.createElement('a')
          a.href = url; a.download = `匿名预登记表-${this.id}.json`; a.click()
          s.saved = text
        } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
      } catch (e) { s.tip = tip(e) }
    },
    async restore(event) {
      if (this.kind !== 'seal' || this.s.busy || this.s.retry) return
      const file = event.target.files[0], s = { ...fresh(), p: this.s.p, busy: true }
      event.target.value = ''; this.s = s
      try {
        check(file && file.size > 0 && file.size <= 16384, '请选择原始匿名预登记表')
        const text = await file.text()
        if (this.s !== s || this.kind !== 'seal') return
        s.plan = parseFile(text, s.p); s.saved = text
      } catch (e) { s.tip = tip(e) }
      finally { s.busy = false }
    },
    discard() { if (this.s && !this.s.busy && this.s.p) { this.s.retry = null; this.s.tip = '' } },
    async submit() {
      const s = this.s, kind = this.kind
      if (!s || s.busy || !kind) return
      s.busy = true; s.tip = ''
      let retry = null
      try {
        const t = s.retry || lock(s, kind, studioId)
        check(t.kind === kind && t.progress === JSON.stringify(s.p) && s.p.submissionId === this.id)
        try {
          await this.$confirm(`确认${this.titles[kind]}？提交编号 ${this.id}，操作编号 ${t.requestId}`, '请核对本次操作',
            { type: 'warning', confirmButtonText: '确认提交', cancelButtonText: '取消' })
        } catch (_) { return }
        if (this.s !== s || this.kind !== kind || this.id !== s.p.submissionId) return
        check(t.progress === JSON.stringify(s.p) && (s.retry === t || t.payload === JSON.stringify(body(s, kind))), '资料已变化，请重新确认')
        try { await studioWrite(routes[kind], JSON.parse(t.payload)) } catch (_) { retry = t }
      } catch (e) { s.tip = tip(e); return }
      finally { s.busy = false }
      if (this.s === s) await this.query(retry)
    }
  }
}
</script>

<style scoped>
.trial { overflow-wrap: anywhere; }
.trial > .el-input { max-width: 390px; margin-right: 8px; }
.trial fieldset { min-width: 0; border: 0; padding: 0 0 12px; }
.trial label { display: block; margin: 10px 0; white-space: normal; }
.trial .short { width: 110px; }
.trial .el-table { margin: 12px 0; }
.trial select { padding: 5px; max-width: 100%; }
.trial [role="alert"] { color: #a54813; }
</style>
