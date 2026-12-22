package com.chengyinhub.business.mapper;

import java.util.Date;
import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Owner-scoped invite rows and the roster of one version's test run. Never returns another member's id. */
public interface StudioTesterInviteMapper {
    record Version(String submissionId, int version, String status) {}
    record Invite(String submissionId, long ownerId, String code, String liveCode, String status, Date expiresAt) {}
    record Target(String submissionId, long ownerId, int version, String status, Date expiresAt) {}
    record Tester(String nickname, String avatar, Date joinedAt) {}
    record Joined(String submissionId, int version, Date joinedAt) {}

    Long lockMember(@Param("member") long member);

    Version ownVersion(@Param("owner") long owner, @Param("submission") String submission);

    Invite invite(@Param("submission") String submission);

    /** {@code submissionId:intentHash} of an earlier write with this request id, or null. */
    String requestIntent(@Param("owner") long owner, @Param("request") String request);

    int recordRequest(@Param("owner") long owner, @Param("request") String request,
                      @Param("submission") String submission, @Param("hash") String hash);

    int releaseExpiredCode(@Param("code") String code, @Param("now") Date now);

    int insertInvite(@Param("owner") long owner, @Param("submission") String submission,
                     @Param("code") String code, @Param("expiresAt") Date expiresAt);

    int reissue(@Param("owner") long owner, @Param("submission") String submission,
                @Param("code") String code, @Param("expiresAt") Date expiresAt);

    int extend(@Param("owner") long owner, @Param("submission") String submission,
               @Param("code") String code, @Param("expiresAt") Date expiresAt, @Param("now") Date now);

    int withdraw(@Param("owner") long owner, @Param("submission") String submission, @Param("now") Date now);

    /** Plain read of the invite behind a live code. Callers lock the row by primary key before trusting it. */
    Target byLiveCode(@Param("code") String code);

    int countTesters(@Param("submission") String submission);

    Date joinedAt(@Param("submission") String submission, @Param("member") long member);

    int join(@Param("submission") String submission, @Param("member") long member, @Param("now") Date now);

    List<Tester> testers(@Param("submission") String submission);

    List<Joined> joined(@Param("member") long member, @Param("limit") int limit);
}
