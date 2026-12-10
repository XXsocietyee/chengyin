package com.chengyinhub.business.mapper;

import com.chengyinhub.business.domain.ExternalGameSubmission;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface ExternalGameSubmissionMapper {
    int insert(ExternalGameSubmission row);
    int insertArchive(@Param("submissionId") Long submissionId, @Param("archive") String archive);
    int replaceArchive(@Param("submissionId") Long submissionId, @Param("archive") String archive);
    ExternalGameSubmission selectById(Long id);
    ExternalGameSubmission selectByIdForUpdate(Long id);
    String selectArchive(Long submissionId);
    /** 该 gameId 是否已被其他作者占用(任意状态)。 */
    int countOtherAuthors(@Param("gameId") String gameId, @Param("authorMemberId") Long authorMemberId);
    List<ExternalGameSubmission> selectByAuthor(@Param("authorMemberId") Long authorMemberId,
                                                @Param("beforeId") Long beforeId, @Param("limit") int limit);
    /** 已发布目录:每个 gameId 只有一行 published=1。 */
    List<ExternalGameSubmission> selectPublished(@Param("beforeId") Long beforeId, @Param("limit") int limit);
    ExternalGameSubmission selectPublishedByGameId(String gameId);
    List<ExternalGameSubmission> selectForReview(@Param("status") String status,
                                                 @Param("beforeId") Long beforeId, @Param("limit") int limit);
    int updateResubmitted(ExternalGameSubmission row);
    int updateStatus(@Param("id") Long id, @Param("expected") String expected, @Param("status") String status,
                     @Param("rejectReason") String rejectReason, @Param("reviewer") String reviewer);
    int unpublishGame(@Param("gameId") String gameId);
    int updatePublished(@Param("id") Long id, @Param("published") int published);
    int updateTemplate(@Param("id") Long id, @Param("templateId") Long templateId);
    int insertReport(@Param("reporterMemberId") Long reporterMemberId, @Param("requestId") String requestId,
                     @Param("gameId") String gameId, @Param("version") String version, @Param("sha256") String sha256,
                     @Param("reasonCode") String reasonCode, @Param("detail") String detail,
                     @Param("blocked") int blocked);
    Long selectReportId(@Param("reporterMemberId") Long reporterMemberId, @Param("requestId") String requestId);
}
