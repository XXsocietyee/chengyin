package com.chengyinhub.business.collectible;

import com.chengyinhub.business.mapper.CollectibleMapper;
import org.springframework.stereotype.Component;

/**
 * 注销时收藏品这一侧的清理,只由 AccountFootprintEraser 在注销事务内调用(不看功能开关:开关关着也可能有存量数据)。
 *
 * <ul>
 *   <li>找到记录(谁在哪家店、什么时候,同意过还带坐标)整行删除。收藏编号不回收,因为 collector_seq 只增不减。</li>
 *   <li>本人创建的收藏品归门店:行、状态、模型与缩略图都不动,只把 created_by_member_id 置空。
 *       两件文件登记在 file-address-columns.txt 的 [asset-id],有收藏品在用,AccountMediaErasureService 就保留它们。</li>
 * </ul>
 * 依赖只有 CollectibleMapper,避免注销服务经由收藏品服务绕回媒体与会员服务形成循环依赖。
 */
@Component
public class CollectibleAccountErasure {
    private final CollectibleMapper mapper;

    public CollectibleAccountErasure(CollectibleMapper mapper) {
        this.mapper = mapper;
    }

    /** merchant_collectible_find:本人全部找到记录。 */
    public int eraseFinds(Long memberId) {
        return mapper.eraseFindsByMember(memberId);
    }

    /** merchant_collectible_item:只置空创建人。 */
    public int detachCreator(Long memberId) {
        return mapper.detachCreator(memberId);
    }
}
