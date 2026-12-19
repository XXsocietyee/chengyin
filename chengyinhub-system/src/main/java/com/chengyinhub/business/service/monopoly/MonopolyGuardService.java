package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyFix;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.mapper.monopoly.MonopolyPlayMapper;
import com.chengyinhub.business.service.support.ArriveLocationGuardPolicy;
import com.chengyinhub.common.utils.GeoDistanceUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * 城市大富翁服务端守卫:位置 + 速度(打卡、圈店、到店、攻防),设备反小号。
 *
 * <p>速度/窗口/节流判定复用 /api/play/arrive 的纯判定 {@link ArriveLocationGuardPolicy}(同一生产组件,
 * 不复制算法),这里只提供店铺坐标与本模块自己的判定历史。判定结果(放行或拒绝)用独立事务落
 * monopoly_location_fix,拒绝也留痕,调用方业务回滚不影响审计。只记店铺坐标,不落玩家原始轨迹。
 */
@Service
public class MonopolyGuardService
{
    private static final Pattern DEVICE_ID = Pattern.compile("[A-Za-z0-9_-]{8,64}");

    /** 客户端上报的一次定位。simulated = 系统标记为模拟定位(iOS isSimulatedBySoftware / Android isMock)。 */
    public record Location(Double lat, Double lng, Double accuracy, Boolean simulated)
    {
    }

    @Autowired
    private MonopolyPlayMapper playMapper;

    @Autowired
    private MonopolyClock clock;

    /**
     * 校验玩家此刻在店铺有效范围内且移动速度可信;不通过抛 403 + 明确 errorCode。
     * 独立事务写判定记录。
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = RuntimeException.class)
    public void checkAtShop(Long memberId, MonopolyShop shop, Location loc, String deviceId)
    {
        LocalDateTime now = clock.now();
        if (loc == null || loc.lat() == null || loc.lng() == null) {
            throw MonopolyErrors.bad("LOCATION_REQUIRED", "请开启定位");
        }
        double lat = loc.lat(), lng = loc.lng();
        if (!Double.isFinite(lat) || !Double.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            throw MonopolyErrors.bad("LOCATION_INVALID", "定位无效");
        }
        double shopLat = shop.getLat().doubleValue(), shopLng = shop.getLng().doubleValue();
        double distance = GeoDistanceUtils.haversineMeters(lat, lng, shopLat, shopLng);
        Double acc = loc.accuracy();
        String reject = null;
        String message = null;
        if (Boolean.TRUE.equals(loc.simulated())) {
            reject = "LOCATION_SIMULATED";
            message = "检测到模拟定位";
        } else if (acc == null || !Double.isFinite(acc) || acc < 0) {
            reject = "LOCATION_ACCURACY_MISSING";
            message = "定位精度缺失";
        } else if (acc > MonopolyRules.MAX_ACCURACY_METERS) {
            reject = "LOCATION_ACCURACY_LOW";
            message = "定位不够准,请到开阔处再试";
        } else if (!Double.isFinite(distance) || distance > MonopolyRules.RANGE_METERS) {
            reject = "OUT_OF_RANGE";
            message = "还没走到店门口(需在 40 米内)";
        }
        if (reject == null) {
            ArriveLocationGuardPolicy.Fix current =
                    new ArriveLocationGuardPolicy.Fix(shopLat, shopLng, acc, clock.epochMillis(now));
            ArriveLocationGuardPolicy.Decision decision = ArriveLocationGuardPolicy.evaluate(current,
                    toFix(playMapper.selectLastEvaluatedFix(memberId)),
                    toFix(playMapper.selectLastAcceptedFix(memberId)),
                    toFixes(playMapper.selectAcceptedFixesSince(memberId,
                            now.minusSeconds(ArriveLocationGuardPolicy.WINDOW_MILLIS / 1000))));
            if (!decision.pass()) {
                reject = decision.reasonCode();
                message = ArriveLocationGuardPolicy.THROTTLE.equals(reject) ? "操作太快,稍等几秒再试" : "移动速度异常,本次不计";
            }
        }
        MonopolyFix fix = new MonopolyFix();
        fix.setMemberId(memberId);
        fix.setShopId(shop.getId());
        fix.setShopLat(shop.getLat());
        fix.setShopLng(shop.getLng());
        fix.setDistanceM(Double.isFinite(distance) ? (int) Math.round(distance) : null);
        fix.setAccuracyM(acc == null || !Double.isFinite(acc) ? null : (int) Math.round(acc));
        fix.setAccepted(reject == null ? 1 : 0);
        fix.setReasonCode(reject);
        fix.setDeviceId(deviceId);
        fix.setCreateTime(now);
        playMapper.insertFix(fix);
        if (reject != null) {
            throw MonopolyErrors.forbidden(reject, message);
        }
    }

    /**
     * 设备关联:写接口必须带设备号;同一设备 30 天内最多关联 {@link MonopolyRules#MAX_ACCOUNTS_PER_DEVICE} 个账号。
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public String registerDevice(Long memberId, String deviceId)
    {
        if (deviceId == null || !DEVICE_ID.matcher(deviceId).matches()) {
            throw MonopolyErrors.bad("DEVICE_REQUIRED", "缺少设备标识(X-Device-Id)");
        }
        LocalDateTime now = clock.now();
        if (playMapper.countDeviceLink(deviceId, memberId) == 0
                && playMapper.countDeviceMembersSince(deviceId, now.minusDays(MonopolyRules.DEVICE_WINDOW_DAYS))
                >= MonopolyRules.MAX_ACCOUNTS_PER_DEVICE) {
            throw MonopolyErrors.forbidden("ALT_DEVICE_LIMIT", "这台设备已关联太多账号");
        }
        playMapper.upsertDeviceLink(deviceId, memberId, now);
        return deviceId;
    }

    /** 两个账号用过同一台设备 → 视为关联账号:不能互相付租、抢夺、收购。 */
    public void assertNotLinked(Long a, Long b)
    {
        if (a != null && b != null && !a.equals(b) && playMapper.countSharedDevices(a, b) > 0) {
            throw MonopolyErrors.forbidden("ALT_ACCOUNT_LINKED", "关联账号之间不能互相交易");
        }
    }

    private ArriveLocationGuardPolicy.Fix toFix(MonopolyFix f)
    {
        if (f == null) return null;
        return new ArriveLocationGuardPolicy.Fix(f.getShopLat().doubleValue(), f.getShopLng().doubleValue(),
                f.getAccuracyM() == null ? null : f.getAccuracyM().doubleValue(), clock.epochMillis(f.getCreateTime()));
    }

    private List<ArriveLocationGuardPolicy.Fix> toFixes(List<MonopolyFix> fixes)
    {
        List<ArriveLocationGuardPolicy.Fix> out = new ArrayList<>();
        if (fixes != null) for (MonopolyFix f : fixes) out.add(toFix(f));
        return out;
    }
}
