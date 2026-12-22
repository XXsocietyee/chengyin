<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryForm" size="small" :inline="true" @submit.native.prevent>
      <el-form-item label="类型" prop="ticketType">
        <el-select v-model="queryParams.ticketType" placeholder="全部类型" clearable style="width: 140px">
          <el-option v-for="(label, value) in typeLabels" :key="value" :label="label" :value="value" />
        </el-select>
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="(label, value) in statusLabels" :key="value" :label="label" :value="Number(value)" />
        </el-select>
      </el-form-item>
      <el-form-item label="工单号" prop="ticketNo">
        <el-input v-model="queryParams.ticketNo" placeholder="完整工单号" clearable style="width: 200px" @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="el-icon-search" @click="handleQuery">查询</el-button>
        <el-button icon="el-icon-refresh" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <p v-if="loadError" class="ticket-error">{{ loadError }} <el-button type="text" @click="getList">重试</el-button></p>
    <el-table v-else v-loading="loading" :data="list" empty-text="没有工单">
      <el-table-column label="工单号" prop="ticketNo" width="170" />
      <el-table-column label="类型" width="90">
        <template slot-scope="s">{{ typeLabels[s.row.ticketType] || s.row.ticketType }}</template>
      </el-table-column>
      <el-table-column label="内容" prop="content" min-width="260" show-overflow-tooltip />
      <el-table-column label="联系方式" prop="contact" width="150" show-overflow-tooltip />
      <el-table-column label="关联订单" prop="orderNo" width="150" show-overflow-tooltip />
      <el-table-column label="会员" width="100">
        <template slot-scope="s">{{ s.row.memberId ? '#' + s.row.memberId : '访客' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template slot-scope="s">
          <el-tag size="mini" :type="statusTone(s.row.status)">{{ statusLabels[s.row.status] || '未知' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="提交时间" width="160">
        <template slot-scope="s">{{ s.row.createTime ? parseTime(s.row.createTime, '{y}-{m}-{d} {h}:{i}') : '—' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template slot-scope="s">
          <el-button v-if="s.row.status === 0" size="mini" type="text" :disabled="savingId === s.row.id"
            @click="changeStatus(s.row, 1)" v-hasPermi="['business:supportTicket:edit']">处理中</el-button>
          <el-button v-if="s.row.status !== 2" size="mini" type="text" :disabled="savingId === s.row.id"
            @click="changeStatus(s.row, 2)" v-hasPermi="['business:supportTicket:edit']">关闭</el-button>
        </template>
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
import { listSupportTicket, updateSupportTicketStatus } from '@/api/business/supportTicket'

const createQuery = () => ({ pageNum: 1, pageSize: 10, ticketType: null, status: null, ticketNo: null })

export default {
  name: 'BusinessSupportTicket',
  data() {
    return {
      loading: false,
      loadError: '',
      total: 0,
      list: [],
      savingId: null,
      queryParams: createQuery(),
      typeLabels: { consult: '咨询', refund: '退款', complaint: '投诉', report: '举报' },
      statusLabels: { 0: '待处理', 1: '处理中', 2: '已关闭' }
    }
  },
  created() {
    this.getList()
  },
  methods: {
    statusTone(status) {
      return status === 0 ? 'danger' : status === 1 ? 'warning' : 'info'
    },
    getList() {
      this.loading = true
      this.loadError = ''
      listSupportTicket(this.queryParams).then(res => {
        this.list = res.rows || []
        this.total = Number(res.total || 0)
      }).catch(() => {
        this.list = []
        this.total = 0
        this.loadError = '工单暂时无法读取'
      }).finally(() => { this.loading = false })
    },
    handleQuery() {
      this.queryParams.pageNum = 1
      this.getList()
    },
    resetQuery() {
      this.queryParams = createQuery()
      this.getList()
    },
    changeStatus(row, status) {
      this.savingId = row.id
      updateSupportTicketStatus(row.id, status).then(() => {
        this.$modal.msgSuccess(status === 2 ? '已关闭' : '已标记处理中')
        this.getList()
      }).catch(() => {}).finally(() => { this.savingId = null })
    }
  }
}
</script>

<style scoped>
.ticket-error { color: #F56C6C; font-size: 12px; margin: 4px 0 8px; }
</style>
