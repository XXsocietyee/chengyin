package com.chengyinhub.web.task;

import com.chengyinhub.business.service.ILocalLegendService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

/**
 * 常客榜夜间重算。feature.flag.localLegend 关闭时什么都不做。
 * 每个地点在自己的事务里「先删后插」整块重算,重跑结果相同;当天已算过的地点下一轮跳过,
 * 所以凌晨多次触发只补没算完的尾部。每类地点每轮最多 {@link #MAX_PLACES_PER_TYPE} 个,单地点失败不阻断其它地点。
 */
@Component("localLegendTask")
public class LocalLegendTask {

    private static final Logger log = LoggerFactory.getLogger(LocalLegendTask.class);
    static final int BATCH = 200;
    static final int MAX_PLACES_PER_TYPE = 3000;
    private static final String[] PLACE_TYPES = {ILocalLegendService.STATION, ILocalLegendService.MERCHANT};

    @Autowired
    private ILocalLegendService legendService;

    public void run() {
        if (!legendService.isEnabled()) {
            log.info("常客榜重算跳过：feature.flag.localLegend 未开启");
            return;
        }
        LocalDate forDate = legendService.today();
        for (String type : PLACE_TYPES) {
            int budget = MAX_PLACES_PER_TYPE;
            int computed = 0;
            int failed = 0;
            long afterId = 0L;
            while (budget > 0) {
                int limit = Math.min(BATCH, budget);
                List<Long> ids = legendService.candidatePlaces(type, forDate, afterId, limit);
                if (ids == null || ids.isEmpty()) break;
                long batchStart = afterId;
                for (Long id : ids) {
                    if (id == null) continue;
                    afterId = Math.max(afterId, id);
                    budget--;
                    try {
                        legendService.recomputePlace(type, id, forDate);
                        computed++;
                    } catch (Exception e) {
                        failed++;
                        log.error("常客榜重算失败 placeType={} placeId={}", type, id, e);
                    }
                }
                if (ids.size() < limit || afterId <= batchStart) break;
            }
            log.info("常客榜重算完成 placeType={} forDate={} computed={} failed={} budgetLeft={}",
                    type, forDate, computed, failed, budget);
        }
    }
}
