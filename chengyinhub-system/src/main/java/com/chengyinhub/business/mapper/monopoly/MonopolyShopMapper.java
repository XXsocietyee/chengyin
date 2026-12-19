package com.chengyinhub.business.mapper.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyDistrict;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import org.apache.ibatis.annotations.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** 城市大富翁店铺与街区。只写 monopoly_shop;mms_merchant / roam_poi 只读(导入来源)。 */
public interface MonopolyShopMapper
{
    MonopolyShop selectShopById(@Param("id") Long id);

    MonopolyShop selectShopByIdForUpdate(@Param("id") Long id);

    List<MonopolyShop> selectShopsInBox(@Param("minLat") BigDecimal minLat, @Param("maxLat") BigDecimal maxLat,
                                        @Param("minLng") BigDecimal minLng, @Param("maxLng") BigDecimal maxLng,
                                        @Param("limit") int limit);

    List<MonopolyShop> selectShopsByDistrict(@Param("districtId") Long districtId);

    List<MonopolyShop> selectShopsByHolder(@Param("memberId") Long memberId);

    /** 风化扫描:持有中 / 已风化 / 已褪色的店,按 id 翻页。 */
    List<MonopolyShop> selectTendedShops(@Param("afterId") Long afterId, @Param("limit") int limit);

    /** AI 可攻击的店:有人持有、不在保护/护盾期、没有进行中的抢夺、该店最近一次 AI 抢夺早于 since。 */
    List<MonopolyShop> selectAiTargets(@Param("now") LocalDateTime now, @Param("perShopSince") LocalDateTime perShopSince,
                                       @Param("limit") int limit);

    List<Long> selectHolderIds(@Param("afterId") Long afterId, @Param("limit") int limit);

    /** 乐观锁写回全部可变状态;返回 0 表示版本已变。 */
    int updateShopState(MonopolyShop shop);

    int insertShopIgnore(MonopolyShop shop);

    MonopolyDistrict selectDistrictById(@Param("id") Long id);

    List<MonopolyDistrict> selectOpenDistricts();

    /** 导入来源:审核通过、未删除、有坐标、落在街区范围内的商家(只读)。 */
    List<Map<String, Object>> selectMerchantSources(@Param("d") MonopolyDistrict district);

    /** 导入来源:上架、非待审申请、落在街区范围内的漫游 POI(只读)。 */
    List<Map<String, Object>> selectPoiSources(@Param("d") MonopolyDistrict district);
}
