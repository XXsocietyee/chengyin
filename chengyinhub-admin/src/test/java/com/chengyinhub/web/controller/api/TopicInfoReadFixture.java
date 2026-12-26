package com.chengyinhub.web.controller.api;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.mapper.CmsActivityMapper;
import com.chengyinhub.business.mapper.CmsMemberTemplateMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.CmsRegistrationMerchantMapper;
import com.chengyinhub.business.mapper.CmsTopicChapterMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.MerchantChapterOfferMapper;
import com.chengyinhub.business.mapper.MmsMerchantMapper;
import com.chengyinhub.business.mapper.OmsTicketMapper;
import com.chengyinhub.business.mapper.RegistrationEntitlementMapper;
import com.chengyinhub.business.mapper.SmsCouponMapper;
import com.chengyinhub.business.mapper.ViewRegistrationMapper;
import com.chengyinhub.business.service.ICmsTopicService;
import com.chengyinhub.business.service.IMerchantBusinessStatusService;
import com.chengyinhub.business.service.IPlayerNodeProgressService;
import com.chengyinhub.business.service.ITopicRouteService;
import com.chengyinhub.business.service.IUmsCommentService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IViewCollaboratorsService;
import com.chengyinhub.business.service.IViewCommentService;
import com.chengyinhub.business.service.impl.ClubServiceImpl;
import com.chengyinhub.business.service.impl.CmsActivityServiceImpl;
import com.chengyinhub.business.service.impl.CmsMemberTemplateServiceImpl;
import com.chengyinhub.business.service.impl.CmsRegistrationMerchantServiceImpl;
import com.chengyinhub.business.service.impl.CmsTopicChapterServiceImpl;
import com.chengyinhub.business.service.impl.CmsTopicNodeServiceImpl;
import com.chengyinhub.business.service.impl.MmsMerchantServiceImpl;
import com.chengyinhub.business.service.impl.OmsTicketServiceImpl;
import com.chengyinhub.business.service.impl.PerkLedgerServiceImpl;
import com.chengyinhub.business.service.impl.SmsCouponServiceImpl;
import com.chengyinhub.business.service.impl.ViewRegistrationServiceImpl;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.cache.CacheKey;
import org.apache.ibatis.datasource.pooled.PooledDataSource;
import org.apache.ibatis.executor.Executor;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.LocalCacheScope;
import org.apache.ibatis.session.ResultHandler;
import org.apache.ibatis.session.RowBounds;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Statement;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

/**
 * 主题详情(topicInfo)读路径夹具:H2(MySQL 模式)+ 生产 mapper XML + 生产 ServiceImpl,拦截器按 statement 计数。
 * 与主题明细条数无关的固定读(评论、发布者、阵容等)用空 mock。全部是合成数据。
 */
final class TopicInfoReadFixture implements AutoCloseable {

    static final long OWNER = 500L;
    static final long PLAYER = 900L;
    /** 只在活动层报过名的会员。 */
    static final long SESSION_PLAYER = 901L;
    /** 中标承接商家。 */
    static final long WINNER = 1002L;

    final SqlSession session;
    final Map<String, Integer> statements = new TreeMap<>();
    private final PooledDataSource dataSource;

    TopicInfoReadFixture() throws Exception {
        dataSource = new PooledDataSource("org.h2.Driver", "jdbc:h2:mem:topic_info_"
                + UUID.randomUUID().toString().replace("-", "")
                + ";MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=VALUE", "sa", "");
        Configuration config = new Configuration(new Environment("topic-info", new JdbcTransactionFactory(), dataSource));
        config.setLocalCacheScope(LocalCacheScope.STATEMENT); // 不让一级缓存藏住重复查询
        config.getTypeAliasRegistry().registerAliases("com.chengyinhub.business.domain");
        config.addInterceptor(new Counter(statements));
        for (String name : new String[]{"CmsTopicChapter", "CmsTopicNode", "CmsMemberTemplate", "CmsRegistrationMerchant",
                "MmsMerchant", "SmsCoupon", "OmsTicket", "ViewRegistration", "Club", "CmsActivity",
                "MerchantChapterOffer", "RegistrationEntitlement"}) {
            String resource = "mapper/business/" + name + "Mapper.xml";
            try (InputStream in = getClass().getClassLoader().getResourceAsStream(resource)) {
                new XMLMapperBuilder(in, config, resource, config.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        try (InputStream in = getClass().getClassLoader().getResourceAsStream("perf/topic-info-read-schema.sql")) {
            for (String sql : new String(in.readAllBytes(), StandardCharsets.UTF_8).replaceAll("(?m)^--.*$", "").split(";")) {
                if (!sql.trim().isEmpty()) sql(sql);
            }
        }
        seedShared();
    }

    void sql(String sql) {
        try (Statement st = session.getConnection().createStatement()) {
            st.execute(sql);
        } catch (Exception e) {
            throw new IllegalStateException(sql, e);
        }
    }

    /** 商家、券、模板、俱乐部:覆盖缺失、删除、一人多店、券失效等分支。 */
    private void seedShared() {
        sql("insert into ums_member(id,nickname,avatar) values (900,'p900','a900'),(901,'p901','a901'),(902,'p902','a902')");
        for (long m = 1001; m <= 1006; m++) {
            sql("insert into mms_merchant(id,member_id,name,logo,address,phone,del_flag,status) values (" + (m - 900) + "," + m
                    + ",'shop-" + m + "','logo-" + m + "','addr','000'," + (m == 1004 ? 2 : 0) + ",1)");
        }
        // 1002 两家店(取 id 最大);1003 最新一家已删(取旧的那家);1007 没有店
        sql("insert into mms_merchant(id,member_id,name,del_flag,status) values (202,1002,'shop-1002-new',0,1),(203,1003,'shop-1003-gone',2,1)");
        for (long c = 1; c <= 6; c++) {
            sql("insert into sms_coupon(id,name,coupon_type,amount,status,del_flag,description,start_time,end_time) values (" + c
                    + ",'coupon-" + c + "',1," + c + ".50," + (c == 3 ? 2 : c == 4 ? 0 : 1) + "," + (c == 5 ? 2 : 0)
                    + ",'desc','2026-01-01 00:00:00','2099-01-01 00:00:00')");
        }
        for (long t = 1; t <= 5; t++) {
            sql("insert into cms_member_template(id,member_id,title,description,question_name,question_answer,correct_answer,hint1,"
                    + "merchant_guide,validation_method,coupon_id,del_flag,status,xp_value,advanced_config_json) values (" + t + ",500,'tpl-"
                    + t + "','d','q','SECRET','A','SECRET','SECRET',1," + t + ",0,1,10,"
                    + (t == 2 ? "'{\"engine\":\"x\",\"weight\":3}'" : "null") + ")");
        }
        sql("insert into club(id,member_id,name,status,del_flag) values (1,500,'club-1',1,0),(2,500,'club-2',1,0),(3,500,'club-3',0,0)");
        for (long c = 11; c <= 60; c++) {
            sql("insert into club(id,member_id,name,status,del_flag) values (" + c + ",500,'club-" + c + "',1,0)");
        }
    }

    /**
     * 一个主题:chapters 章 × nodes 站,每站若干承接报名;tickets 张票;sessions 个场次。
     * 含空章、隐藏站、未审核商家站、无模板 / 模板缺失、sort 并列与 null、报名未审 / 已删 / 模板不符。
     */
    void seedTopic(long topic, int chapters, int nodes, int tickets, int sessions, boolean freeExplore) {
        long base = topic * 10_000;
        sql("insert into cms_topic(id,member_id,name,status,user_status,del_flag) values (" + topic + ",500,'topic',1,1,0)");
        for (int c = 0; c < chapters; c++) {
            long chapter = base + c;
            String mode = !freeExplore ? "PERK" : c % 3 == 1 ? "REVSHARE" : "PERK";
            sql("insert into cms_topic_chapter(id,topic_id,name,description,sort_id,required,terms_mode) values (" + chapter + ","
                    + topic + ",'ch-" + c + "','d'," + c + "," + (freeExplore && c % 4 != 3 ? 1 : 0) + ",'" + mode + "')");
            for (int n = 0; n < nodes; n++) {
                long node = base + c * 100L + n;
                String template = n % 5 == 3 ? "null" : n % 5 == 4 ? "0" : c == 1 && n == 0 ? "77" : String.valueOf((c + n) % 5 + 1);
                String sort = n == 2 ? "1" : n == 5 ? "null" : String.valueOf(n);
                sql("insert into cms_topic_node(id,topic_id,chapter_id,name,address,longitude,latitude,img_url,template_id,status,sort_id,"
                        + "merchant_member_id,node_audit_status) values (" + node + "," + topic + "," + chapter + ",'n-" + node
                        + "','a','1.0','2.0','img-" + node + "'," + template + "," + (n == 6 ? 0 : 1) + "," + sort + ","
                        + (n == 7 || n == 8 ? "1001" : "null") + "," + (n == 7 ? "0" : n == 8 ? "1" : "null") + ")");
                if ("null".equals(template) || "0".equals(template)) continue;
                for (int r = 0; r < (n == 1 ? 0 : 1 + (c + n) % 3); r++) {
                    registration(base, topic, node, template, 1001 + (c + n + r) % 7, 1, 0, (c + n + r) % 8, 0);
                }
                registration(base, topic, node, template, 1001, 0, 0, 1, 0);   // 未过审
                registration(base, topic, node, template, 1001, 1, 2, 1, 0);   // 已删
                registration(base, topic, node, "99", 1001, 1, 0, 1, 0);       // 旧模板
            }
            for (int o = 0; freeExplore && c != 2 && o < 2; o++) {
                sql("insert into merchant_chapter_offer(id,topic_id,chapter_id,merchant_id,terms_mode,quota_total,quota_used,status,valid_end,sale_paused)"
                        + " values (" + (base + c * 10L + o) + "," + topic + "," + chapter + "," + (1001 + o) + ",'"
                        + (c == 4 ? "PERK" : mode) + "'," + (o == 0 ? 20 : 5) + ",3," + (o == 1 && c == 3 ? 0 : 1) + ","
                        + (c == 5 && o == 0 ? "'2020-01-01 00:00:00'" : "null") + "," + (o == 1 ? 1 : 0) + ")");
            }
            for (int e = 0; freeExplore && e < c % 6 + 1; e++) {
                sql("insert into registration_entitlement(registration_id,topic_id,chapter_id,status) values (" + e + "," + topic + ","
                        + chapter + "," + (e == 3 ? 1 : 0) + ")");
            }
        }
        sql("insert into cms_topic_chapter(id,topic_id,name,sort_id,required) values (" + (base + 9_000) + "," + topic + ",'empty',"
                + chapters + ",0)");
        for (int t = 0; t < tickets; t++) {
            long ticket = base + t;
            sql("insert into oms_ticket(id,owner_type,owner_id,name,price,total_inventory,remaining_inventory,mode,del_flag) values ("
                    + ticket + ",1," + topic + ",'t-" + t + "',9.90,100,50," + (freeExplore ? 2 : 1) + ",0)");
            for (int r = 0; r < t % 4; r++) booking(1, topic, ticket, 900 + r % 5, r == 2 ? 3 : 2);
        }
        for (int s = 0; s < sessions; s++) {
            long club = sessions > 6 ? 11 + s % 50 : s == 0 ? 0 : s == 3 ? 3 : s;
            sql("insert into cms_activity(id,member_id,name,topic_id,club_id,status,publish_status,del_flag,start_date,end_date,create_time)"
                    + " values (" + (base + s) + ",500,'s-" + s + "'," + topic + "," + (club > 3 && club < 11 ? 1 : club)
                    + ",1,1,0,'2098-01-01 00:00:00','2099-01-01 00:00:00','2026-01-01 00:00:" + String.format("%02d", s % 60) + "')");
        }
        if (sessions > 0) booking(2, base + sessions - 1, 1, SESSION_PLAYER, 2);
        if (sessions > 1) booking(2, base + sessions - 2, 1, 902, 3); // 取消的场次票不算报名
    }

    private void registration(long base, long topic, long node, String template, long member, int status, int del, long coupon, int audit) {
        sql("insert into cms_registration_merchant(member_id,topic_id,node_id,template_id,status,del_flag,coupon_id,audit_status,pic_url,"
                + "start_date,end_date,question_answer,correct_answer) values (" + member + "," + topic + "," + node + "," + template
                + "," + status + "," + del + "," + (coupon == 7 ? "null" : coupon) + "," + audit
                + ",'pic','2026-01-01','2099-01-01','SECRET','A')");
    }

    void win(long topic, long node) {
        sql("insert into cms_registration_merchant(member_id,topic_id,node_id,template_id,status,del_flag,audit_status) values ("
                + WINNER + "," + topic + "," + node + ",1,1,0,1)");
    }

    private void booking(int ownerType, long owner, long ticket, long member, int registrationStatus) {
        sql("insert into cms_registration(owner_type,owner_id,ticket_id,member_id,payment_status,registration_status,registration_no)"
                + " values (" + ownerType + "," + owner + "," + ticket + "," + member + ",2," + registrationStatus + ",'"
                + UUID.randomUUID() + "')");
    }

    static CmsTopic topic(long id, Integer productType) {
        CmsTopic topic = new CmsTopic();
        topic.setId(id);
        topic.setMemberId(OWNER);
        topic.setName("topic");
        topic.setStatus(1);
        topic.setUserStatus(1);
        topic.setDelFlag(0);
        topic.setProductType(productType);
        return topic;
    }

    /** 以 viewer 身份真实调用一次 topicInfo;statements 只剩本次请求的 SQL。 */
    AjaxResult topicInfo(CmsTopic topic, long viewer) {
        ApiTopicController controller = spy(new ApiTopicController());
        doReturn(viewer).when(controller).getAppUserId();
        ICmsTopicService topics = mock(ICmsTopicService.class);
        when(topics.selectCmsTopicDetailById(topic.getId(), viewer)).thenReturn(topic);
        set(controller, "cmsTopicService", topics);
        set(controller, "merchantBusinessStatusService", mock(IMerchantBusinessStatusService.class));
        set(controller, "umsMemberService", mock(IUmsMemberService.class));
        set(controller, "umsCommentService", mock(IUmsCommentService.class));
        set(controller, "commentService", mock(IViewCommentService.class));
        set(controller, "viewCollaboratorsService", mock(IViewCollaboratorsService.class));
        set(controller, "playerNodeProgressService", mock(IPlayerNodeProgressService.class));
        ITopicRouteService routes = mock(ITopicRouteService.class);
        when(routes.buildGeometryJson(any())).thenAnswer(call -> "nodes:" + ((java.util.List<?>) call.getArgument(0)).size());
        set(controller, "topicRouteService", routes);
        CmsRegistrationMapper registrations = mock(CmsRegistrationMapper.class);
        when(registrations.hasActiveTopicStoryAccess(anyLong(), anyLong())).thenAnswer(call -> call.getArgument(1).equals(PLAYER));
        set(controller, "cmsRegistrationMapper", registrations);

        set(controller, "cmsTopicChapterService", with(new CmsTopicChapterServiceImpl(), "cmsTopicChapterMapper", CmsTopicChapterMapper.class));
        set(controller, "cmsTopicNodeService", with(new CmsTopicNodeServiceImpl(), "cmsTopicNodeMapper", CmsTopicNodeMapper.class));
        set(controller, "memberTemplateService", with(new CmsMemberTemplateServiceImpl(), "cmsMemberTemplateMapper", CmsMemberTemplateMapper.class));
        set(controller, "cmsRegistrationMerchantService", with(new CmsRegistrationMerchantServiceImpl(),
                "cmsRegistrationMerchantMapper", CmsRegistrationMerchantMapper.class));
        set(controller, "mmsMerchantService", with(new MmsMerchantServiceImpl(), "mmsMerchantMapper", MmsMerchantMapper.class));
        set(controller, "smsCouponService", with(new SmsCouponServiceImpl(), "smsCouponMapper", SmsCouponMapper.class));
        set(controller, "omsTicketService", with(new OmsTicketServiceImpl(), "omsTicketMapper", OmsTicketMapper.class));
        set(controller, "viewRegistrationService", with(new ViewRegistrationServiceImpl(), "viewRegistrationMapper", ViewRegistrationMapper.class));
        set(controller, "clubService", with(new ClubServiceImpl(), "clubMapper", ClubMapper.class));
        set(controller, "cmsActivityService", with(new CmsActivityServiceImpl(), "cmsActivityMapper", CmsActivityMapper.class));
        PerkLedgerServiceImpl ledger = new PerkLedgerServiceImpl();
        with(ledger, "chapterMapper", CmsTopicChapterMapper.class);
        with(ledger, "offerMapper", MerchantChapterOfferMapper.class);
        with(ledger, "entitlementMapper", RegistrationEntitlementMapper.class);
        set(controller, "perkLedgerService", ledger);
        if (zoneResolver != null) set(controller, "clubEventZoneResolver", zoneResolver);
        statements.clear();
        return controller.topicInfo(String.valueOf(topic.getId()));
    }

    /** 只给时区用例:装上后 topicInfo 走真实的场次时区批量读(生产 mapper XML);不装 = 与 golden 录制时相同。 */
    com.chengyinhub.business.service.support.ClubEventTimezoneResolver zoneResolver;

    com.chengyinhub.business.service.support.ClubEventTimezoneResolver realZoneResolver() {
        CmsActivityMapper real = session.getMapper(CmsActivityMapper.class);
        // H2 按 DATABASE_TO_LOWER 把列别名转成小写;MySQL 保留别名原样。这里只把键名还原成生产别名,SQL 仍是生产 XML、照样计数。
        CmsActivityMapper aliases = (CmsActivityMapper) java.lang.reflect.Proxy.newProxyInstance(
                CmsActivityMapper.class.getClassLoader(), new Class<?>[]{CmsActivityMapper.class}, (proxy, method, args) -> {
                    Object out;
                    try {
                        out = method.invoke(real, args);
                    } catch (java.lang.reflect.InvocationTargetException e) {
                        throw e.getCause();
                    }
                    if (!"selectClubEventZonesByIds".equals(method.getName()) || out == null) return out;
                    java.util.List<Map<String, Object>> rows = new java.util.ArrayList<>();
                    for (Object row : (java.util.List<?>) out) {
                        Map<String, Object> fixed = new java.util.LinkedHashMap<>();
                        for (Map.Entry<?, ?> e : ((Map<?, ?>) row).entrySet()) {
                            String key = String.valueOf(e.getKey());
                            for (String alias : new String[]{"activityId", "eventTimezone", "seriesTimezone"}) {
                                if (alias.equalsIgnoreCase(key)) key = alias;
                            }
                            fixed.put(key, e.getValue());
                        }
                        rows.add(fixed);
                    }
                    return rows;
                });
        return new com.chengyinhub.business.service.support.ClubEventTimezoneResolver(aliases);
    }

    int statementCount() {
        return statements.values().stream().mapToInt(Integer::intValue).sum();
    }

    private <T> T with(T service, String field, Class<?> mapper) {
        set(service, field, session.getMapper(mapper));
        return service;
    }

    private static void set(Object target, String field, Object value) {
        ReflectionTestUtils.setField(target, field, value);
    }

    @Override
    public void close() {
        session.close();
        dataSource.forceCloseAll();
    }

    @Intercepts({
            @Signature(type = Executor.class, method = "query",
                    args = {MappedStatement.class, Object.class, RowBounds.class, ResultHandler.class}),
            @Signature(type = Executor.class, method = "query",
                    args = {MappedStatement.class, Object.class, RowBounds.class, ResultHandler.class, CacheKey.class, BoundSql.class})
    })
    static final class Counter implements Interceptor {
        private final Map<String, Integer> statements;

        Counter(Map<String, Integer> statements) { this.statements = statements; }

        @Override
        public Object intercept(Invocation invocation) throws Throwable {
            String id = ((MappedStatement) invocation.getArgs()[0]).getId();
            statements.merge(id.substring(id.lastIndexOf('.', id.lastIndexOf('.') - 1) + 1), 1, Integer::sum);
            return invocation.proceed();
        }
    }
}
