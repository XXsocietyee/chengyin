package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioSiteBindingMapper {
    record Source(String submissionId, String projectId, int version, String digest, String document, String sceneId) {}
    record Binding(String bindingId, String submissionId, String sceneId, String digest, int revision,
                   String mode, Long placeId, String placeStamp, String observation, String accessibleAlternative,
                   String opensAt, String closesAt, Long validUntil, String feedback, String requestId, String requestHash,
                   String closedDates) {}
    record Entry(long id, String bindingId, int revision, String mode, Long validUntil) {}
    record Visit(Long placeId, String placeStamp, String opensAt, String closesAt, String closedDates,
                 int revision, String observation, String accessibleAlternative) {}

    List<com.chengyinhub.business.domain.vo.CatalogPlaceVO> search(
            @Param("city") String city,
            @Param("query") String query,
            @Param("afterId") Long afterId,
            @Param("limit") int limit);
    Source landmarks(@Param("owner") long owner, @Param("submission") String submission);
    Visit visit(@Param("submission") String submission, @Param("scene") String scene,
                @Param("digest") String digest, @Param("now") long now);
    Source approved(@Param("owner") long owner, @Param("submission") String submission,
                    @Param("project") String project, @Param("version") int version, @Param("scene") String scene);
    Source reviewSource(@Param("binding") String binding);
    Binding current(@Param("submission") String submission, @Param("scene") String scene);
    List<Entry> queue(@Param("before") Long before, @Param("limit") int limit);
    int insert(@Param("owner") long owner, @Param("b") Binding binding);
    int rebind(@Param("owner") long owner, @Param("b") Binding binding, @Param("expected") int expected);
    int closeDates(@Param("owner") long owner, @Param("b") Binding binding, @Param("expected") int expected);
    int review(@Param("reviewer") long reviewer, @Param("b") Binding binding, @Param("expected") int expected,
               @Param("basis") String basis, @Param("checkedAt") long checkedAt);
}
