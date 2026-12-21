package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioCrewPhraseMapper {
    record Item(String id, String text, String status) {}
    record Ticket(long id, String phraseId, String text, String digest, String status) {}
    record Review(String phraseId, String digest, String status, String reason) {}

    List<Item> mine(@Param("owner") long owner, @Param("rejected") boolean rejected);
    String requested(@Param("owner") long owner, @Param("request") String request);
    int insert(@Param("owner") long owner, @Param("id") String id, @Param("text") String text,
               @Param("digest") String digest, @Param("request") String request);
    List<Ticket> queue(@Param("reviewer") long reviewer, @Param("status") String status, @Param("before") Long before);
    Long owner(@Param("id") String id);
    Ticket locked(@Param("owner") long owner, @Param("id") String id);
    Ticket approved(@Param("owner") long owner, @Param("id") String id);
    Review receipt(@Param("reviewer") long reviewer, @Param("request") String request);
    int transition(@Param("owner") long owner, @Param("input") Review input);
    int audit(@Param("owner") long owner, @Param("reviewer") long reviewer,
              @Param("input") Review input, @Param("request") String request);
}
