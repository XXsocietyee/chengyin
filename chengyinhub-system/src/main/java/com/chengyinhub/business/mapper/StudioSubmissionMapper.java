package com.chengyinhub.business.mapper;

import org.apache.ibatis.annotations.Param;

/** Author operations have no read projection for the review document or reviewer identity. */
public interface StudioSubmissionMapper {
    record Row(String submissionId, String vaultId, String projectId, int version,
               String status, String digest, String feedback) {}

    record LayoutSource(String document, String digest) {}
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
