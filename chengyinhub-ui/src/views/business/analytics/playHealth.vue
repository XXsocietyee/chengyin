<template>
  <div>
    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="el-icon-refresh" size="mini" :loading="loading" @click="load">刷新</el-button>
      </el-col>
      <el-col :span="12">
        <span class="play-health__at">{{ generatedAt ? '计算于 ' + generatedAt : '' }}</span>
      </el-col>
    </el-row>
    <el-table v-loading="loading" :data="rows" size="small" empty-text="当前没有卡住信号">
      <el-table-column label="规则" prop="rule" width="180">
        <template slot-scope="scope">{{ ruleLabel(scope.row.rule) }}</template>
      </el-table-column>
      <el-table-column label="位置" prop="key" width="220" />
      <el-table-column label="详情" prop="line" />
      <el-table-column label="告警静默" prop="silenceMinutes" width="100">
        <template slot-scope="scope">{{ scope.row.silenceMinutes }} 分钟</template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script>
import { getPlayHealth } from '@/api/business/analytics'

const RULES = {
  r1: 'R1 节点停滞',
  r2: 'R2 章末哑点 / 死胡同',
  r3: 'R3 动作失败循环',
  r4: 'R4 判定卡住',
  r5: 'R5 埋点管道失明'
}

export default {
  name: 'PlayHealth',
  data() {
    return { loading: false, rows: [], generatedAt: '' }
  },
  created() {
    this.load()
  },
  methods: {
    load() {
      this.loading = true
      getPlayHealth().then(response => {
        const data = response.data || {}
        this.rows = data.rows || []
        this.generatedAt = data.generatedAt || ''
      }).catch(() => {
        this.rows = []
      }).finally(() => {
        this.loading = false
      })
    },
    ruleLabel(rule) {
      return RULES[rule] || rule
    }
  }
}
</script>

<style scoped>
.play-health__at { color: #909399; font-size: 12px; line-height: 28px; }
</style>
