package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.CollectibleFind;
import com.chengyinhub.business.domain.CollectibleItem;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** bet ② 扫码收藏品:merchant_collectible_item / merchant_collectible_find。所有写语句都带归属或状态 CAS。 */
public interface CollectibleMapper {

    // ------------------------------------------------------------ merchant side
    int insertItem(CollectibleItem item);

    CollectibleItem selectItem(@Param("id") Long id);

    CollectibleItem selectItemForUpdate(@Param("id") Long id);

    CollectibleItem selectByRequestId(@Param("merchantId") Long merchantId, @Param("requestId") String requestId);

    List<CollectibleItem> selectByMerchant(@Param("merchantId") Long merchantId);

    int countActiveByMerchant(@Param("merchantId") Long merchantId);

    /** 仅 DRAFT / REJECTED 可改;改完回到 DRAFT。 */
    int updateDraft(CollectibleItem item);

    /** 状态 CAS:id + 当前状态 + 版本都对上才改;merchantId 非空时再加归属条件。 */
    int transition(@Param("id") Long id, @Param("merchantId") Long merchantId,
                   @Param("fromStatus") String fromStatus, @Param("toStatus") String toStatus,
                   @Param("version") Integer version, @Param("reason") String reason,
                   @Param("now") LocalDateTime now);

    int updateHiddenSwitch(@Param("id") Long id, @Param("merchantId") Long merchantId,
                           @Param("on") int on, @Param("version") Integer version, @Param("now") LocalDateTime now);

    int updateShopCode(@Param("id") Long id, @Param("merchantId") Long merchantId,
                       @Param("shopCode") String shopCode, @Param("version") Integer version,
                       @Param("now") LocalDateTime now);

    /** 引用这条媒体、且还在审核中或已上线 / 暂停的收藏品(审核回调对账用)。 */
    List<CollectibleItem> selectAffectedByAsset(@Param("assetId") Long assetId);

    /** item_id → finds(总收藏者)/ weekFinds(since 之后找到)。 */
    List<Map<String, Object>> selectMerchantCounts(@Param("merchantId") Long merchantId,
                                                   @Param("since") LocalDateTime since);

    // ------------------------------------------------------------ player side
    /** 玩家可见的一件:两件媒体都已审核通过,带门店名;不论状态(调用方再按状态判)。 */
    CollectibleItem selectPublicItem(@Param("id") Long id, @Param("memberId") Long memberId);

    /** 一家店里玩家可见的(LIVE / PAUSED,或该玩家已收下的)收藏品。 */
    List<CollectibleItem> selectShopItems(@Param("merchantId") Long merchantId, @Param("memberId") Long memberId);

    /** 一座城的收藏册:在架的(LIVE / PAUSED)加上该玩家已收下的(含已下架)。district 为空不筛。 */
    List<CollectibleItem> selectCityCollection(@Param("memberId") Long memberId, @Param("cityName") String cityName,
                                               @Param("districtName") String districtName);

    /** 有在架收藏品或该玩家收下过的城市,附各城在架数与已收下数。 */
    List<Map<String, Object>> selectCities(@Param("memberId") Long memberId);

    /** 锁住收藏品行后取下一个收藏编号(collector_seq + 1),旧值 CAS。 */
    int bumpCollectorSeq(@Param("id") Long id, @Param("expected") Integer expected);

    int insertFind(CollectibleFind find);

    CollectibleFind selectFind(@Param("memberId") Long memberId, @Param("itemId") Long itemId);

    int deleteFind(@Param("id") Long id, @Param("memberId") Long memberId);

    int clearFindLocations(@Param("memberId") Long memberId);

    // ------------------------------------------------------------ account deletion (only via CollectibleAccountErasure)
    /** 注销:删掉本人全部找到记录(连同地点)。收藏编号不回收:collector_seq 只增不减。 */
    int eraseFindsByMember(@Param("memberId") Long memberId);

    /**
     * 注销:用到本人上传的模型 / 缩略图的收藏品放下这两件文件(置空),LIVE 转 PAUSED、REVIEW 退回 DRAFT,
     * 由门店里另一位店员重新上传后再提交;本人的文件随后由 AccountMediaErasureService 删除。
     */
    int releaseMediaOfMember(@Param("memberId") Long memberId, @Param("now") LocalDateTime now);

    /** 注销:收藏品归门店,行保留,只把创建人置空。 */
    int detachCreator(@Param("memberId") Long memberId);
}
