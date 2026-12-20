package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

/** Only owner-scoped operations can read the author's original document. No reviewer identity. */
public interface StudioSubmissionMapper {
    record Row(String submissionId, String vaultId, String projectId, int version,
               String status, String digest, String feedback) {}

    record LayoutSource(String document, String digest) {}
    record Snapshot(String submissionId, String vaultId, String projectId, int version, String digest, String document) {}
    record Revision(String submissionId, String intentHash) {}
    Long lockOwner(@Param("owner") long owner);
    Snapshot snapshot(@Param("owner") long owner, @Param("submission") String submission);
    String newest(@Param("owner") long owner, @Param("vault") String vault, @Param("project") String project);
    Revision revision(@Param("owner") long owner, @Param("request") String request);
    boolean revised(@Param("owner") long owner, @Param("submission") String submission);
    int recordRevision(@Param("owner") long owner, @Param("request") String request,
                       @Param("base") String base, @Param("submission") String submission, @Param("hash") String hash);
    LayoutSource layoutSource(@Param("owner") long owner, @Param("submission") String submission);
    record History(long id, String title, String submissionId, String vaultId, String projectId, int version,
                   String status, String digest, String feedback) {}
    java.util.List<History> history(@Param("owner") long owner, @Param("before") Long before);
    Row bySource(@Param("owner") long owner, @Param("vault") String vault,
                 @Param("project") String project, @Param("version") int version);
    Row byId(@Param("owner") long owner, @Param("submission") String submission);
    String submitted(@Param("owner") long owner, @Param("request") String request);
    String withdrawn(@Param("owner") long owner, @Param("request") String request);
    int insert(@Param("owner") long owner, @Param("submission") String submission,
               @Param("vault") String vault, @Param("project") String project, @Param("version") int version,
               @Param("document") String document, @Param("digest") String digest, @Param("request") String request);
    int withdraw(@Param("owner") long owner, @Param("submission") String submission, @Param("request") String request);
}
