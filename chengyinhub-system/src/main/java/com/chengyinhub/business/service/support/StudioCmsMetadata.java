package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsActivity;
import com.chengyinhub.business.domain.dto.ChapterDTO;
import com.chengyinhub.business.domain.dto.NodeDTO;
import com.chengyinhub.business.domain.dto.TopicCreateDTO;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Only the approved title and number of scenes enter CMS. No route, text, answer,
 * template, GPS, reward, ticket, client ID or inferred venue is copied to CMS fields. */
record StudioCmsMetadata(String title, int count) {
    private static final ObjectMapper JSON = new ObjectMapper();

    static StudioCmsMetadata inspect(String document, String digest, StudioPreviewService preview) {
        if (!CanonicalDigest.sha256Hex(document).equals(digest)
                || !preview.inspect(document.getBytes(StandardCharsets.UTF_8)).playable()) throw invalid();
        try {
            var story = JSON.readTree(document).path("story");
            return new StudioCmsMetadata(story.path("title").textValue(), story.path("scenes").size());
        } catch (JsonProcessingException malformed) {
            throw invalid();
        }
    }

    static String label(int scene) { return "第" + scene + "场"; }

    TopicCreateDTO draft() {
        var nodes = new ArrayList<NodeDTO>(count);
        for (int i = 1; i <= count; i++) {
            var node = new NodeDTO();
            node.setName(label(i));
            nodes.add(node);
        }
        var chapter = new ChapterDTO();
        chapter.setName(title);
        chapter.setRecruitEnabled(0);
        chapter.setNodes(nodes);
        var dto = new TopicCreateDTO();
        dto.setName(title);
        // Classic orienteering resolves a club even when the request omitted one.
        dto.setProductType(ProductType.FREE_EXPLORE);
        dto.setPublishMode("pro");
        dto.setSaveDraft(1);
        dto.setOpenClubPool(0);
        dto.setOpenMerchantPool(0);
        dto.setSelfPlay(0);
        dto.setChapters(List.of(chapter));
        dto.setTickets(List.of());
        return dto;
    }

    CmsActivity privateActivity(long owner, long topic, String actor) {
        var activity = new CmsActivity();
        activity.setMemberId(owner);
        activity.setTopicId(topic);
        activity.setName(title);
        activity.setStatus(0L);
        activity.setPublishStatus(0L);
        activity.setDelFlag(0);
        activity.setCreateBy(actor);
        return activity;
    }

    private static ServiceException invalid() {
        return new ServiceException("已审内容与原版本不符，请重新核对", 409);
    }
}
