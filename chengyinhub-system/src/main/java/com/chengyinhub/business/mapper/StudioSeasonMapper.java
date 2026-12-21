package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioSeasonMapper {
    record Site(int scene, String sceneId, long placeId, int bindingRevision, long validUntil) {}
    record Entry(String claimId, long member, String requestId, String requestHash, String roomId,
                 String workId, int workRevision, long owner, String sceneId, int scene,
                 int bindingRevision, long placeId, long seasonStart) {}
    record Row(String claimId, long member, String requestId, String requestHash, String roomId,
               String sceneId, long seasonStart, long claimedAt, boolean won, long owner, long winner, long winnerOwner,
               String reason, String appealRequest, String appealStatus, Long reviewer, String reviewRequest) {}
    record Ticket(long id, String claimId, int scene, int bindingRevision, long seasonStart, long expiresAt,
                  boolean won, long firstAt, long claimedAt, long appealedAt, String reason) {}

    long nowMillis();
    List<Site> eligible(@Param("room") String room, @Param("submission") String submission,
                        @Param("digest") String digest, @Param("start") long start, @Param("end") long end,
                        @Param("scene") String scene);
    void reserve(@Param("e") Entry entry);
    int recordClaim(@Param("e") Entry entry, @Param("validUntil") long validUntil);
    Row prior(@Param("member") long member, @Param("request") String request);
    Long cursor(@Param("member") long member, @Param("claim") String claim);
    List<Row> history(@Param("member") long member, @Param("before") Long before);
    Row atPlace(@Param("member") long member, @Param("place") long place, @Param("start") long start);
    Row byId(@Param("claim") String claim, @Param("member") Long member, @Param("lock") boolean lock);
    int appeal(@Param("member") long member, @Param("claim") String claim, @Param("reason") String reason,
               @Param("request") String request);
    List<Ticket> queue(@Param("reviewer") long reviewer, @Param("before") Long before);
    int decide(@Param("reviewer") long reviewer, @Param("claim") String claim, @Param("status") String status,
               @Param("request") String request);
}
