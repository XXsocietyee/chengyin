<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryForm" size="small" :inline="true" @submit.native.prevent>
      <el-form-item label="主题" prop="topicId">
        <el-input v-model="queryParams.topicId" placeholder="主题编号" clearable style="width: 160px" @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="内容版本" prop="contentRevisionId">
        <el-input v-model="queryParams.contentRevisionId" placeholder="内容版本编号" clearable style="width: 160px" @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="类别" prop="category">
        <el-select v-model="queryParams.category" placeholder="全部类别" clearable style="width: 120px">
          <el-option v-for="(label, value) in categoryLabels" :key="value" :label="label" :value="value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="el-icon-search" @click="handleQuery">查询</el-button>
        <el-button icon="el-icon-refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <p v-if="inputError" class="feedback-error">{{ inputError }}</p>
    <p v-if="loadError" class="feedback-error">{{ loadError }} <el-button type="text" @click="getList">重试</el-button></p>
    <el-table v-else v-loading="loading" :data="list" empty-text="没有反馈">
      <el-table-column label="类别" width="80">
        <template slot-scope="s">{{ categoryLabels[s.row.category] || s.row.category }}</template>
      </el-table-column>
      <el-table-column label="反馈内容" prop="content" min-width="280" show-overflow-tooltip />
      <el-table-column label="主题" width="100">
        <template slot-scope="s">#{{ s.row.topicId }}</template>
      </el-table-column>
      <el-table-column label="站点" width="100">
        <template slot-scope="s">{{ s.row.nodeId ? '#' + s.row.nodeId : '整局' }}</template>
      </el-table-column>
      <el-table-column label="内容版本" width="100">
        <template slot-scope="s">{{ s.row.contentRevisionId ? '#' + s.row.contentRevisionId : '未知' }}</template>
      </el-table-column>
      <el-table-column label="对局" width="100">
        <template slot-scope="s">#{{ s.row.runId }}</template>
      </el-table-column>
      <el-table-column label="提交时间" width="160">
        <template slot-scope="s">{{ s.row.createTime ? parseTime(s.row.createTime, '{y}-{m}-{d} {h}:{i}') : '—' }}</template>
      </el-table-column>
    </el-table>

    <pagination
      v-show="total > 0"
      :total="total"
      :page.sync="queryParams.pageNum"
      :limit.sync="queryParams.pageSize"
      @pagination="getList"
    />
  </div>
</template>

<script>
import { listPlayFeedback } from '@/api/business/playFeedback'

const createQuery = () => ({ pageNum: 1, pageSize: 10, topicId: '', contentRevisionId: '', category: null })

export default {
  name: 'BusinessPlayFeedback',
  data() {
    return {
      loading: false,
      loadError: '',
      inputError: '',
      total: 0,
      list: [],
      queryParams: createQuery(),
      categoryLabels: { PLACE: '地点', QUESTION: '题目', OTHER: '其他' }
    }
  },
  created() {
    if (this.$route.query.topicId) this.queryParams.topicId = String(this.$route.query.topicId)
    this.getList()
  },
  methods: {
    getList() {
      this.inputError = ''
      const params = { pageNum: this.queryParams.pageNum, pageSize: this.queryParams.pageSize }
      for (const key of ['topicId', 'contentRevisionId']) {
        const value = String(this.queryParams[key] || '').trim()
        if (!value) continue
        if (!/^\d+$/.test(value)) {
          this.inputError = '编号只能是数字'
          return
        }
        params[key] = value
      }
      if (this.queryParams.category) params.category = this.queryParams.category
      this.loading = true
      this.loadError = ''
      listPlayFeedback(params).then(res => {
        this.list = res.rows || []
        this.total = Number(res.total || 0)
      }).catch(() => {
        this.list = []
        this.total = 0
        this.loadError = '反馈暂时无法读取'
      }).finally(() => { this.loading = false })
    },
    handleQuery() {
      this.queryParams.pageNum = 1
      this.getList()
    },
    resetQuery() {
      this.queryParams = createQuery()
      this.getList()
    }
  }
}
</script>

<style scoped>
.feedback-error { color: #F56C6C; font-size: 12px; margin: 4px 0 8px; }
</style>
