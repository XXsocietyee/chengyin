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
    /**
     * One read for a tester-code preview. Title and chapter count come from the frozen version row; flags are 0/1.
     * The owner id never leaves the service.
     */
    record Look(String submissionId, long ownerId, int version, String status, Date expiresAt, String title,
                Integer chapterCount, String authorNickname, String authorAvatar, int testerCount, int joined,
                int blocked) {}

    Long lockMember(@Param("member") long member);

    /** Same account check as {@link #lockMember} without a lock. Used by the read-only preview. */
    Long activeMember(@Param("member") long member);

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

    /** Plain read of what a live code points to, as seen by {@code viewer}. No lock, no write. */
    Look look(@Param("code") String code, @Param("viewer") long viewer);

    /** Newest current testers other people may see, without anyone blocked either way with {@code viewer}. */
    List<Tester> recentTesters(@Param("submission") String submission, @Param("viewer") long viewer,
                               @Param("limit") int limit);

    List<Joined> joined(@Param("member") long member, @Param("limit") int limit);
}
