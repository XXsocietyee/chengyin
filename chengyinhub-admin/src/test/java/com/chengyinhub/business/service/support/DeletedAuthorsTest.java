package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsTemplateLibrary;
import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.UmsMemberMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

class DeletedAuthorsTest {

    @Test
    void withTheSwitchOffEveryAnswerStaysAsItIs() {
        DeletedAuthors authors = new DeletedAuthors();
        UmsMemberMapper members = mock(UmsMemberMapper.class);
        ReflectionTestUtils.setField(authors, "memberMapper", members);
        CmsTopic topic = new CmsTopic();
        topic.setMemberId(5101L);
        topic.setCreateBy("login");
        CmsTemplateLibrary template = new CmsTemplateLibrary();
        template.setMemberId(5101L);
        UmsMember member = new UmsMember();
        member.setId(5101L);
        member.setNickname("nick");

        authors.maskTopics(List.of(topic));
        authors.maskLibraryTemplates(List.of(template));

        assertEquals(5101L, topic.getMemberId());
        assertEquals("login", topic.getCreateBy());
        assertEquals(5101L, template.getMemberId());
        assertEquals("nick", authors.mask(com.chengyinhub.business.domain.vo.PublicMemberSummaryVO.from(member)).getNickname());
        verifyNoInteractions(members);
    }

    @Test
    void onlyDeletedAuthorsAreReplacedAndALivingAuthorKeepsTheirName() {
        DeletedAuthors authors = new DeletedAuthors();
        UmsMemberMapper members = mock(UmsMemberMapper.class);
        when(members.selectDeletedMemberIds(anyCollection())).thenReturn(List.of(5101L));
        ReflectionTestUtils.setField(authors, "memberMapper", members);
        ReflectionTestUtils.setField(authors, "enabled", true);
        CmsTopic gone = new CmsTopic();
        gone.setMemberId(5101L);
        gone.setIsFollowTheUser(1);
        CmsTopic living = new CmsTopic();
        living.setMemberId(5102L);

        authors.maskTopics(List.of(gone, living));

        assertNull(gone.getMemberId());
        assertEquals(0, gone.getIsFollowTheUser());
        assertEquals(5102L, living.getMemberId());
        verify(members, times(1)).selectDeletedMemberIds(anyCollection());
    }
}
