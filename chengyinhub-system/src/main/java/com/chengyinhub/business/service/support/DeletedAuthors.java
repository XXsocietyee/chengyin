package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsMemberTemplate;
import com.chengyinhub.business.domain.CmsTemplateLibrary;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.vo.PublicMemberSummaryVO;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import com.chengyinhub.business.service.impl.AccountPublicContentEraser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 别人还要用的公开作品(已发布主题、玩法模板)在作者注销后保留,但读出时作者不可再被认出:会员号、登录名(createBy/updateBy
 * 存的是手机号)、实名「发布者」去掉,昵称用注销账号统一的「已注销用户」,不给头像。与 {@link AccountPublicContentEraser} 同一开关,
 * 关着时一律原样返回。只改要返回的对象,不写库。
 */
@Component
public class DeletedAuthors {
    public static final String NEUTRAL_NAME = "已注销用户";

    @Value("${" + AccountPublicContentEraser.SWITCH + ":false}")
    private boolean enabled;

    @Autowired
    private UmsMemberMapper memberMapper;

    /** 这些会员里已注销的;开关关着时为空。 */
    public Set<Long> among(Collection<Long> memberIds) {
        if (!enabled || memberIds == null) return Set.of();
        Set<Long> ids = memberIds.stream().filter(Objects::nonNull).collect(Collectors.toSet());
        return ids.isEmpty() ? Set.of() : new HashSet<>(memberMapper.selectDeletedMemberIds(ids));
    }

    public boolean isDeleted(Long memberId) {
        return memberId != null && !among(List.of(memberId)).isEmpty();
    }

    /** 主题详情的发布者白名单:作者已注销时不带会员号与头像,昵称用中性文字。 */
    public PublicMemberSummaryVO publisher(UmsMember member) {
        PublicMemberSummaryVO out = PublicMemberSummaryVO.from(member);
        if (member != null && isDeleted(member.getId())) {
            out.setId(null);
            out.setNickname(NEUTRAL_NAME);
            out.setAvatar(null);
        }
        return out;
    }

    /** 主题列表:作者已注销的行去掉会员号与登录名,关注标记归零。 */
    public void maskTopics(List<CmsTopic> topics) {
        each(topics, CmsTopic::getMemberId, topic -> {
            topic.setMemberId(null);
            topic.setCreateBy(null);
            topic.setUpdateBy(null);
            if (topic.getIsFollowTheUser() != null) topic.setIsFollowTheUser(0);
        });
    }

    public void maskLibraryTemplates(List<? extends CmsTemplateLibrary> templates) {
        each(templates, CmsTemplateLibrary::getMemberId, template -> {
            template.setMemberId(null);
            template.setCreateBy(null);
            template.setUpdateBy(null);
            template.setPublisher(null);
        });
    }

    public void maskMemberTemplates(List<? extends CmsMemberTemplate> templates) {
        each(templates, CmsMemberTemplate::getMemberId, template -> {
            template.setMemberId(null);
            template.setCreateBy(null);
            template.setUpdateBy(null);
            template.setPublisher(null);
        });
    }

    private <T> void each(List<? extends T> rows, Function<T, Long> author, java.util.function.Consumer<T> mask) {
        if (!enabled || rows == null || rows.isEmpty()) return;
        Set<Long> deleted = among(rows.stream().filter(Objects::nonNull).map(author).collect(Collectors.toList()));
        if (deleted.isEmpty()) return;
        for (T row : rows) {
            if (row != null && deleted.contains(author.apply(row))) mask.accept(row);
        }
    }
}
