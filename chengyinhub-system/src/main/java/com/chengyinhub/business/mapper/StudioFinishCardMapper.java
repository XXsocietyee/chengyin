package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioFinishCardMapper {
    record Counts(int stages, int partners, int decisions) {}
    record Card(String cardId, int stages, int partners, int decisions, long savedAt,
                String shareVersion, Long shareExpiresAt) {}

    String prior(@Param("member") long member, @Param("key") String key);
    int insert(@Param("member") long member, @Param("key") String key, @Param("card") String card,
               @Param("value") Counts value, @Param("version") String version);
    Card one(@Param("member") long member, @Param("card") String card);
    List<Card> list(@Param("member") long member, @Param("before") String before);
    int rotate(@Param("member") long member, @Param("card") String card, @Param("expected") String expected,
               @Param("version") String version, @Param("hash") String hash);
    Counts preview(@Param("hash") String hash);
    int erase(@Param("member") long member, @Param("card") String card);
    boolean removed(@Param("member") long member, @Param("card") String card);
}
