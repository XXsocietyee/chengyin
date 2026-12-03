package com.chengyinhub.web.controller.business;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import com.chengyinhub.business.domain.CmsPromoCode;
import com.chengyinhub.business.service.ICmsPromoCodeService;
import com.chengyinhub.common.core.controller.BaseController;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.page.TableDataInfo;

@RestController
@RequestMapping("/business/promoCode")
public class CmsPromoCodeController extends BaseController {

    @Autowired
    private ICmsPromoCodeService promoCodeService;

    @PreAuthorize("@ss.hasPermi('business:promoCode:list')")
    @GetMapping("/list")
    public TableDataInfo list(CmsPromoCode query) {
        startPage();
        List<CmsPromoCode> rows = promoCodeService.selectPromoCodeList(query);
        return getDataTable(rows);
    }

    @PreAuthorize("@ss.hasPermi('business:promoCode:add')")
    @PostMapping("/generate")
    public AjaxResult generate(@RequestBody GenerateRequest body) {
        int count = (body == null || body.getCount() == null) ? 1 : body.getCount();
        BigDecimal price = body == null ? null : body.getFixedPrice();
        String remark = body == null ? null : body.getRemark();
        try {
            List<CmsPromoCode> created = promoCodeService.generateBatch(count, price, remark, getUsername());
            return AjaxResult.success(created);
        } catch (IllegalArgumentException e) {
            return AjaxResult.error(e.getMessage());
        }
    }

    @PreAuthorize("@ss.hasPermi('business:promoCode:edit')")
    @PutMapping("/{id}/void")
    public AjaxResult voidCode(@PathVariable("id") Long id) {
        boolean ok = promoCodeService.voidUnused(id);
        return ok ? AjaxResult.success("已作废") : AjaxResult.error("仅可作废未使用的优惠码");
    }

    public static class GenerateRequest {
        private Integer count;
        private BigDecimal fixedPrice;
        private String remark;

        public Integer getCount() {
            return count;
        }

        public void setCount(Integer count) {
            this.count = count;
        }

        public BigDecimal getFixedPrice() {
            return fixedPrice;
        }

        public void setFixedPrice(BigDecimal fixedPrice) {
            this.fixedPrice = fixedPrice;
        }

        public String getRemark() {
            return remark;
        }

        public void setRemark(String remark) {
            this.remark = remark;
        }
    }
}
