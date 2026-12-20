package com.chengyinhub.business.mapper;

import java.time.LocalDateTime;
import java.time.Instant;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioPublisherMapper {
    record Identity(long id, long consentId, LocalDateTime changedAt) {}
    record Grant(long id, long memberId, long identityId, long consentId, LocalDateTime identityChangedAt,
                 String status, String reason, Instant appliedAt, Instant expiresAt) {}
    record Receipt(long grantId, String intentHash) {}
    record Event(String actorType, String operation, String resultStatus, String reason, LocalDateTime createdAt) {}
    record Ticket(long grantId, String status, LocalDateTime appliedAt, LocalDateTime expiresAt, boolean registered) {}

    Long member(@Param("member") long member, @Param("lock") boolean lock);
    Identity identity(@Param("member") long member, @Param("lock") boolean lock);
    Grant latest(@Param("member") long member, @Param("lock") boolean lock);
    Long active(@Param("member") long member, @Param("lock") boolean lock);
    Long owner(@Param("grant") long grant);
    Long independent(@Param("member") long member, @Param("reviewer") long reviewer);
    int apply(@Param("member") long member, @Param("identity") Identity identity);
    int transition(@Param("member") long member, @Param("grant") long grant, @Param("expected") String expected,
                   @Param("next") String next, @Param("reason") String reason);
    Receipt receipt(@Param("actorType") String actorType, @Param("actor") long actor, @Param("request") String request);
    int log(@Param("grant") long grant, @Param("member") long member, @Param("actorType") String actorType,
            @Param("actor") long actor, @Param("request") String request, @Param("hash") String hash,
            @Param("operation") String operation, @Param("result") String result, @Param("reason") String reason);
    List<Ticket> queue(@Param("reviewer") long reviewer, @Param("before") Long before, @Param("status") String status);
    List<Event> audit(@Param("grant") long grant);
}
