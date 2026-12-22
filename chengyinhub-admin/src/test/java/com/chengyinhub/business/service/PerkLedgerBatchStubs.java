package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.MerchantChapterOffer;
import com.chengyinhub.business.mapper.MerchantChapterOfferMapper;
import com.chengyinhub.business.mapper.RegistrationEntitlementMapper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.lenient;

/** 让多章批量读的 mock 逐章转到已有的单章桩,用例只需要写单章桩。 */
final class PerkLedgerBatchStubs {

    private PerkLedgerBatchStubs() {
    }

    static void delegateToSingleChapterStubs(MerchantChapterOfferMapper offers, RegistrationEntitlementMapper entitlements) {
        lenient().when(offers.sumRemainingQuotaByChapters(anyList()))
                .thenAnswer(call -> rows(call.getArgument(0), offers::sumRemainingQuotaByChapter));
        lenient().when(offers.sumPausedRemainingQuotaByChapters(anyList()))
                .thenAnswer(call -> rows(call.getArgument(0), offers::sumPausedRemainingQuotaByChapter));
        lenient().when(entitlements.countUnredeemedByChapters(anyList()))
                .thenAnswer(call -> rows(call.getArgument(0), entitlements::countUnredeemedByChapter));
        lenient().when(offers.selectLiveByChapterIds(anyList())).thenAnswer(call -> {
            List<MerchantChapterOffer> out = new ArrayList<>();
            for (Long id : call.<List<Long>>getArgument(0)) {
                List<MerchantChapterOffer> live = offers.selectByChapter(id);
                if (live != null) out.addAll(live);
            }
            return out;
        });
    }

    /** 与 SQL 的 group by 一致:没有数的章不出行。 */
    private static List<Map<String, Object>> rows(List<Long> ids, Function<Long, Integer> single) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Long id : ids) {
            Integer quantity = single.apply(id);
            if (quantity == null || quantity == 0) continue;
            Map<String, Object> row = new HashMap<>();
            row.put("chapter_id", id);
            row.put("quantity", quantity);
            out.add(row);
        }
        return out;
    }
}
