package com.chengyinhub.business.service.monopoly;

import java.util.List;

/** 城市大富翁后台维护:风化推进、从商家 / POI 导入店铺。 */
public interface IMonopolyMaintenanceService
{
    List<Long> tendedShopIdsAfter(Long afterId, int limit);

    /** 对一家店推进风化并写回;返回状态是否变化。 */
    boolean weatherShop(Long shopId);

    List<Long> openDistrictIds();

    /** 从 mms_merchant / roam_poi 只读导入一个街区的店铺(幂等);返回新增数。 */
    int importDistrict(Long districtId);
}
