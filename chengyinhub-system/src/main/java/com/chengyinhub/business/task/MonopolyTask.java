package com.chengyinhub.business.task;

import com.chengyinhub.business.service.monopoly.IMonopolyBattleService;
import com.chengyinhub.business.service.monopoly.IMonopolyMaintenanceService;
import com.chengyinhub.business.service.monopoly.IMonopolySeasonService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 城市大富翁定时任务(sys_job 由 migration_20261219_city_monopoly_jobs.sql 以暂停态登记,启用须负责人操作)。
 * 每个条目走服务接口上的独立事务,一条失败不影响其余条目。
 */
@Component("monopolyTask")
public class MonopolyTask
{
    private static final Logger log = LoggerFactory.getLogger(MonopolyTask.class);
    private static final int PAGE = 200;

    private final IMonopolyMaintenanceService maintenance;
    private final IMonopolyBattleService battles;
    private final IMonopolySeasonService seasons;

    public MonopolyTask(IMonopolyMaintenanceService maintenance, IMonopolyBattleService battles, IMonopolySeasonService seasons)
    {
        this.maintenance = maintenance;
        this.battles = battles;
        this.seasons = seasons;
    }

    /** 风化:7 天风化、15 天褪色、再 7 天释放。 */
    public int weathering()
    {
        int changed = 0;
        Long after = 0L;
        while (true) {
            List<Long> ids = maintenance.tendedShopIdsAfter(after, PAGE);
            for (Long id : ids) {
                try {
                    if (maintenance.weatherShop(id)) changed++;
                } catch (RuntimeException e) {
                    log.warn("monopoly weathering failed shop={}", id, e);
                }
                after = id;
            }
            if (ids.size() < PAGE) break;
        }
        return changed;
    }

    /** 守方窗口结束的抢夺:系统代掷并结算。 */
    public int settleBattles()
    {
        int n = 0;
        for (Long id : battles.expiredBattleIds(PAGE)) {
            try {
                if (battles.resolveExpiredBattle(id)) n++;
            } catch (RuntimeException e) {
                log.warn("monopoly battle settle failed battle={}", id, e);
            }
        }
        return n;
    }

    /** 收购报价 24 小时过期退款。 */
    public int expireOffers()
    {
        int n = 0;
        for (Long id : battles.expiredOfferIds(PAGE)) {
            try {
                if (battles.expireOffer(id)) n++;
            } catch (RuntimeException e) {
                log.warn("monopoly offer expiry failed offer={}", id, e);
            }
        }
        return n;
    }

    /** AI 进攻:服务内部限制全局 1800 秒一次、同店 3600 秒一次,任务可以更频繁地触发。 */
    public Long aiAttack()
    {
        return battles.aiAttack();
    }

    /** 赛季:没有就开第一季;到期则逐人结算并开下一季。 */
    public int season()
    {
        Long due = seasons.seasonDueForSettlement();
        if (due == null) {
            seasons.ensureSeason();
            return 0;
        }
        int settled = 0;
        Long after = 0L;
        while (true) {
            List<Long> ids = seasons.memberIdsAfter(after, PAGE);
            for (Long memberId : ids) {
                try {
                    if (seasons.settleMember(due, memberId)) settled++;
                } catch (RuntimeException e) {
                    log.warn("monopoly season settle failed season={} member={}", due, memberId, e);
                    return settled; // 未全部结算前不开下一季,下次触发继续(结算幂等)
                }
                after = memberId;
            }
            if (ids.size() < PAGE) break;
        }
        seasons.closeAndRoll(due);
        return settled;
    }

    /** 每周城市局过路费(只有每周一次,没有每日街道过路费)。 */
    public int cityToll()
    {
        String week = seasons.currentWeekCode();
        int charged = 0;
        Long after = 0L;
        while (true) {
            List<Long> ids = seasons.holderIdsAfter(after, PAGE);
            for (Long memberId : ids) {
                try {
                    if (seasons.chargeWeeklyToll(memberId, week)) charged++;
                } catch (RuntimeException e) {
                    log.warn("monopoly city toll failed member={} week={}", memberId, week, e);
                }
                after = memberId;
            }
            if (ids.size() < PAGE) break;
        }
        return charged;
    }

    /** 从既有商家 / 漫游 POI 导入各开放街区的店铺(幂等,只读来源表)。 */
    public int importShops()
    {
        int added = 0;
        for (Long districtId : maintenance.openDistrictIds()) {
            added += maintenance.importDistrict(districtId);
        }
        return added;
    }
}
