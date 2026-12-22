package com.chengyinhub.business.collectible;

import com.chengyinhub.business.mapper.CollectibleMapper;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/**
 * 注销时收藏品这一侧的清理,只由 AccountFootprintEraser 在注销事务内调用(不看功能开关:开关关着也可能有存量数据)。
 *
 * <ul>
 *   <li>找到记录(谁在哪家店、什么时候,同意过还带坐标)整行删除。收藏编号不回收,因为 collector_seq 只增不减。</li>
 *   <li>本人创建的收藏品归门店,行保留,created_by_member_id 置空。</li>
 *   <li>用到本人上传的模型 / 缩略图的收藏品:两件文件编号置空,LIVE 转 PAUSED、REVIEW 退回 DRAFT,
 *       门店里另一位店员重新上传后可修改再提交;本人的文件随后由 AccountMediaErasureService 按「没人在用」删除。</li>
 * </ul>
 * 依赖只有 CollectibleMapper,避免注销服务经由收藏品服务绕回媒体与会员服务形成循环依赖。
 */
@Component
public class CollectibleAccountErasure {
    private final CollectibleMapper mapper;
    private Clock clock = Clock.systemUTC();

    public CollectibleAccountErasure(CollectibleMapper mapper) {
        this.mapper = mapper;
    }

    void setClock(Clock clock) { this.clock = clock; }

    /** merchant_collectible_find:本人全部找到记录。 */
    public int eraseFinds(Long memberId) {
        return mapper.eraseFindsByMember(memberId);
    }

    /** merchant_collectible_item(+ app_media_asset 用于认出本人的文件):先放下文件,再置空创建人。 */
    public int detachItems(Long memberId) {
        int released = mapper.releaseMediaOfMember(memberId, LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC));
        return released + mapper.detachCreator(memberId);
    }
}
