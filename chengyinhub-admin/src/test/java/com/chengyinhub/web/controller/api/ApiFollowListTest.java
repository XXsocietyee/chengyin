package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.UmsMemberFollow;
import com.chengyinhub.business.mapper.UmsMemberFollowMapper;
import com.chengyinhub.business.service.impl.UmsMemberFollowServiceImpl;
import com.chengyinhub.framework.web.exception.GlobalExceptionHandler;
import java.util.UUID;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ApiFollowListTest {
    private JdbcTemplate jdbc;
    private MockMvc mvc;
    private Long actor = 1L;
    private UmsMemberFollowServiceImpl service;

    @BeforeEach void setup() throws Exception {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(source);
        jdbc.execute("CREATE TABLE ums_member (id BIGINT PRIMARY KEY,nickname VARCHAR(60),avatar VARCHAR(80),status INT,del_flag INT,phone VARCHAR(20))");
        jdbc.execute("CREATE TABLE ums_member_follow (id BIGINT AUTO_INCREMENT PRIMARY KEY,member_id BIGINT,follow_member_id BIGINT)");
        jdbc.execute("CREATE TABLE im_block (member_id BIGINT,blocked_member_id BIGINT)");
        for (int i = 1; i <= 9; i++) {
            jdbc.update("INSERT INTO ums_member VALUES (?,?,?,?,?,?)", i, "user" + i, "img" + i, i == 5 ? 0 : 1, i == 6 ? 1 : 0, "private");
        }
        jdbc.execute("INSERT INTO ums_member_follow(member_id,follow_member_id) VALUES "
                + "(1,3),(1,2),(1,2),(2,1),(4,1),(4,1),(1,1),(9,3),"
                + "(1,5),(6,1),(7,1),(1,7),(1,8),(8,1),(1,99),(99,1)");
        jdbc.execute("INSERT INTO im_block VALUES (1,7),(8,1)");
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setTypeAliases(UmsMemberFollow.class);
        factory.setMapperLocations(new ClassPathResource("mapper/business/UmsMemberFollowMapper.xml"));
        service = new UmsMemberFollowServiceImpl();
        ReflectionTestUtils.setField(service, "umsMemberFollowMapper",
                new SqlSessionTemplate(factory.getObject()).getMapper(UmsMemberFollowMapper.class));
        mvc = install(new ApiUmsMemberController() {
            @Override public Long getAppUserId() { return actor; }
        });
    }

    private MockMvc install(ApiUmsMemberController controller) {
        ReflectionTestUtils.setField(controller, "umsMemberFollowService", service);
        return MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    private static MockHttpServletRequestBuilder request(String kind, String cursor) {
        return get("/api/user/follow-list").param("kind", kind).param("cursor", cursor).param("limit", "50");
    }

    private ResultActions page(String kind, String cursor) throws Exception {
        return mvc.perform(request(kind, cursor)).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(200))
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.data.owner_id").value(actor.intValue())).andExpect(jsonPath("$.data.kind").value(kind));
    }

    @Test void privateProjectionUsesOnlyMyEdgesAndMutualFollowIsABoolean() throws Exception {
        page("following", "0").andExpect(jsonPath("$.data.rows.length()").value(2))
                .andExpect(jsonPath("$.data.rows[0].id").value(2)).andExpect(jsonPath("$.data.rows[1].id").value(3))
                .andExpect(jsonPath("$.data.rows[0].nickname").value("user2")).andExpect(jsonPath("$.data.rows[0].avatar").value("img2"))
                .andExpect(jsonPath("$.data.rows[0].length()").value(4))
                .andExpect(jsonPath("$.data.rows[0].isFollow").value(true)).andExpect(jsonPath("$.data.rows[1].isFollow").value(true))
                .andExpect(jsonPath("$.data.has_more").value(false)).andExpect(jsonPath("$.data.next_cursor").doesNotExist());
        page("followers", "0").andExpect(jsonPath("$.data.rows.length()").value(2))
                .andExpect(jsonPath("$.data.rows[0].id").value(2)).andExpect(jsonPath("$.data.rows[1].id").value(4))
                .andExpect(jsonPath("$.data.rows[0].isFollow").value(true)).andExpect(jsonPath("$.data.rows[1].isFollow").value(false));
        actor = 9L;
        page("following", "0").andExpect(jsonPath("$.data.rows.length()").value(1)).andExpect(jsonPath("$.data.rows[0].id").value(3));
        page("followers", "0").andExpect(jsonPath("$.data.rows.length()").value(0));
        assertEquals(16, jdbc.queryForObject("SELECT count(*) FROM ums_member_follow", Integer.class));
    }

    @Test void cursorIsExclusiveAndBasedOnPeerRatherThanFollowRow() throws Exception {
        for (int i = 60; i >= 10; i--) {
            jdbc.update("INSERT INTO ums_member VALUES (?,NULL,NULL,1,0,NULL)", i);
            jdbc.update("INSERT INTO ums_member_follow(member_id,follow_member_id) VALUES (?,1)", i);
        }
        page("followers", "4").andExpect(jsonPath("$.data.rows.length()").value(50))
                .andExpect(jsonPath("$.data.rows[0].id").value(10)).andExpect(jsonPath("$.data.rows[49].id").value(59))
                .andExpect(jsonPath("$.data.has_more").value(true)).andExpect(jsonPath("$.data.next_cursor").value(59));
        page("followers", "10").andExpect(jsonPath("$.data.rows.length()").value(50))
                .andExpect(jsonPath("$.data.has_more").value(false)).andExpect(jsonPath("$.data.next_cursor").doesNotExist());
        page("followers", "59").andExpect(jsonPath("$.data.rows.length()").value(1))
                .andExpect(jsonPath("$.data.rows[0].id").value(60)).andExpect(jsonPath("$.data.rows[0].isFollow").value(false));
    }

    @Test void invalidAndAmbiguousQueriesAreRejected() throws Exception {
        for (String cursor : new String[]{"", "-1", "+1", "00", "9223372036854775808"}) {
            mvc.perform(request("following", cursor)).andExpect(jsonPath("$.code").value(400));
        }
        mvc.perform(request("other", "0")).andExpect(jsonPath("$.code").value(400));
        mvc.perform(request("followers", "0").param("kind", "following")).andExpect(jsonPath("$.code").value(400));
        mvc.perform(request("followers", "0").param("owner_id", "9")).andExpect(jsonPath("$.code").value(400));
        mvc.perform(get("/api/user/follow-list").param("kind","following").param("cursor","0").param("limit","51"))
                .andExpect(jsonPath("$.code").value(400));
        mvc.perform(get("/api/user/follow-list")).andExpect(jsonPath("$.code").value(400));
    }

    @Test void noAnonymousOrDisabledAccountRead() throws Exception {
        SecurityContextHolder.clearContext();
        install(new ApiUmsMemberController()).perform(request("following","0")).andExpect(jsonPath("$.code").value(401));
        actor = 0L;
        mvc.perform(request("followers","0")).andExpect(jsonPath("$.code").value(401));
        actor = 5L;
        page("followers","0").andExpect(jsonPath("$.data.rows.length()").value(0));
        actor = 6L;
        page("following","0").andExpect(jsonPath("$.data.rows.length()").value(0));
    }
}
