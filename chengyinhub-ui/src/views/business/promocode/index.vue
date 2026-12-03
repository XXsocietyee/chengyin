<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryForm" size="small" :inline="true" label-width="68px">
      <el-form-item label="优惠码" prop="code">
        <el-input
          v-model="queryParams.code"
          placeholder="输入优惠码搜索"
          clearable
          @keyup.enter.native="handleQuery"
        />
      </el-form-item>
      <el-form-item label="状态" prop="status">
        <el-select v-model="queryParams.status" placeholder="全部状态" clearable>
          <el-option label="未使用" :value="0" />
          <el-option label="已使用" :value="1" />
          <el-option label="已作废" :value="2" />
        </el-select>
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input
          v-model="queryParams.remark"
          placeholder="按备注筛选"
          clearable
          @keyup.enter.native="handleQuery"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="el-icon-search" size="mini" @click="handleQuery">搜索</el-button>
        <el-button icon="el-icon-refresh" size="mini" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button
          type="primary"
          plain
          icon="el-icon-plus"
          size="mini"
          v-hasPermi="['business:promoCode:add']"
          @click="openGenerate"
        >生成优惠码</el-button>
      </el-col>
    </el-row>

    <el-table v-loading="loading" :data="rows">
      <el-table-column label="优惠码" prop="code" min-width="150">
        <template slot-scope="scope">
          <span style="font-family: monospace; font-weight: 600;">{{ scope.row.code }}</span>
          <el-button type="text" size="mini" style="margin-left: 8px;" @click="copyText(scope.row.code)">复制</el-button>
        </template>
      </el-table-column>
      <el-table-column label="一口价（元）" prop="fixedPrice" width="120" align="center">
        <template slot-scope="scope">¥{{ Number(scope.row.fixedPrice).toFixed(2) }}</template>
      </el-table-column>
      <el-table-column label="状态" prop="status" width="100" align="center">
        <template slot-scope="scope">
          <el-tag v-if="scope.row.status === 0" type="success" size="mini">未使用</el-tag>
          <el-tag v-else-if="scope.row.status === 1" type="info" size="mini">已使用</el-tag>
          <el-tag v-else type="danger" size="mini">已作废</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="140" show-overflow-tooltip />
      <el-table-column label="使用人ID" prop="usedMemberId" width="110" align="center" />
      <el-table-column label="关联订单号" prop="usedRegistrationNo" min-width="170" show-overflow-tooltip />
      <el-table-column label="使用时间" prop="usedTime" width="160" align="center" />
      <el-table-column label="创建时间" prop="createTime" width="160" align="center" />
      <el-table-column label="操作" width="100" align="center">
        <template slot-scope="scope">
          <el-button
            v-if="scope.row.status === 0"
            size="mini"
            type="text"
            v-hasPermi="['business:promoCode:edit']"
            @click="handleVoid(scope.row)"
          >作废</el-button>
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

    <!-- 生成优惠码弹窗 -->
    <el-dialog title="生成一口价优惠码" :visible.sync="genOpen" width="440px" append-to-body>
      <el-form :model="genForm" label-width="100px">
        <el-form-item label="生成数量">
          <el-input-number v-model="genForm.count" :min="1" :max="100" />
        </el-form-item>
        <el-form-item label="一口价（元）">
          <el-input-number v-model="genForm.fixedPrice" :min="0.01" :precision="2" :step="0.01" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="genForm.remark" placeholder="如：达人体验 / 内部测试" maxlength="200" />
        </el-form-item>
      </el-form>
      <div slot="footer" class="dialog-footer">
        <el-button @click="genOpen = false">取消</el-button>
        <el-button type="primary" :loading="genSubmitting" @click="submitGenerate">生成</el-button>
      </div>
    </el-dialog>

    <!-- 生成结果弹窗 -->
    <el-dialog title="已生成优惠码（每码仅限使用一次）" :visible.sync="resultOpen" width="460px" append-to-body>
      <el-input type="textarea" :rows="8" :value="generatedText" readonly />
      <div slot="footer" class="dialog-footer">
        <el-button @click="resultOpen = false">关闭</el-button>
        <el-button type="primary" @click="copyText(generatedText)">复制全部</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { listPromoCode, generatePromoCode, voidPromoCode } from '@/api/business/promoCode'

export default {
  name: 'PromoCode',
  data() {
    return {
      loading: false,
      total: 0,
      rows: [],
      queryParams: {
        pageNum: 1,
        pageSize: 20,
        code: undefined,
        status: undefined,
        remark: undefined
      },
      genOpen: false,
      genSubmitting: false,
      genForm: {
        count: 10,
        fixedPrice: 0.01,
        remark: ''
      },
      resultOpen: false,
      generatedCodes: []
    }
  },
  computed: {
    generatedText() {
      return this.generatedCodes.join('\n')
    }
  },
  created() {
    this.getList()
  },
  methods: {
    getList() {
      this.loading = true
      listPromoCode(this.queryParams).then(res => {
        this.rows = res.rows || []
        this.total = res.total || 0
      }).finally(() => {
        this.loading = false
      })
    },
    handleQuery() {
      this.queryParams.pageNum = 1
      this.getList()
    },
    resetQuery() {
      this.queryParams = { pageNum: 1, pageSize: 20, code: undefined, status: undefined, remark: undefined }
      this.getList()
    },
    openGenerate() {
      this.genForm = { count: 10, fixedPrice: 0.01, remark: '' }
      this.genOpen = true
    },
    submitGenerate() {
      this.genSubmitting = true
      generatePromoCode(this.genForm).then(res => {
        const list = Array.isArray(res.data) ? res.data : []
        this.generatedCodes = list.map(item => item.code)
        this.genOpen = false
        this.resultOpen = true
        this.$modal.msgSuccess('已生成 ' + list.length + ' 个优惠码')
        this.getList()
      }).finally(() => {
        this.genSubmitting = false
      })
    },
    handleVoid(row) {
      this.$modal.confirm('确认作废优惠码「' + row.code + '」？作废后不可恢复。').then(() => {
        return voidPromoCode(row.id)
      }).then(() => {
        this.$modal.msgSuccess('已作废')
        this.getList()
      }).catch(() => {})
    },
    copyText(text) {
      if (!text) return
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          this.$modal.msgSuccess('已复制')
        })
      } else {
        const el = document.createElement('textarea')
        el.value = text
        document.body.appendChild(el)
        el.select()
        document.execCommand('copy')
        document.body.removeChild(el)
        this.$modal.msgSuccess('已复制')
      }
    }
  }
}
</script>
