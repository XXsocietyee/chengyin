package com.chengyinhub.web.controller.business;

import com.chengyinhub.business.domain.CmsSupportTicket;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.common.annotation.Log;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.enums.BusinessType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * r17-L16 §7 客服工单后台(cms_support_ticket):列表 + 改处理状态(0 待处理 / 1 处理中 / 2 已关闭)。
 * 玩家端提交仍走 /api/support/ticket;这里只读列表与改状态,不改工单正文。
 */
@RestController
@RequestMapping("/business/supportTicket")
public class SupportTicketAdminController extends BaseController {

    @Autowired
    private ICmsSupportTicketService supportTicketService;

    @PreAuthorize("@ss.hasPermi('business:supportTicket:list')")
    @GetMapping("/list")
    public TableDataInfo list(CmsSupportTicket query) {
        startPage();
        List<CmsSupportTicket> list = supportTicketService.selectTicketList(query);
        return getDataTable(list);
    }

    @PreAuthorize("@ss.hasPermi('business:supportTicket:edit')")
    @Log(title = "客服工单状态", businessType = BusinessType.UPDATE)
    @PutMapping("/status")
    public AjaxResult status(@RequestBody(required = false) Map<String, Object> body) {
        if (body == null) return error("参数不完整");
        Long id = Convert.toLong(body.get("id"));
        Integer status = Convert.toInt(body.get("status"));
        try {
            int rows = supportTicketService.updateTicketStatus(id, status);
            return rows > 0 ? success() : error("工单不存在");
        } catch (IllegalArgumentException refused) {
            return error(refused.getMessage());
        }
    }
}
