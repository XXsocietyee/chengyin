package com.chengyinhub.business.dicerun.regress;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.route.TopicRouteState;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.BeanDescription;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializationConfig;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.BeanPropertyWriter;
import com.fasterxml.jackson.databind.ser.BeanSerializerModifier;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.aopalliance.intercept.MethodInterceptor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.jackson2.autoconfigure.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 故意写坏三处,看这一套会不会报、报的是不是那个地方。真的产品代码没动,坏的是套在外面的替身。 */
@ExtendWith(OwnClasses.class)
class CatchesMistakesTest {

    enum Broken { NONE, EXTRA_NULL, READS_LIVE_TOPIC, FIRST_MISTAKE_COSTS }

    private static Broken broken = Broken.NONE;
    private static final Set<Object> SEEN = new HashSet<>();


    @Configuration
    static class Stands {
        /** 坏法一:路线状态多下发一个 null 字段。 */
        @Bean Jackson2ObjectMapperBuilderCustomizer extraNull() {
            return builder -> builder.modulesToInstall(new SimpleModule("broken").setSerializerModifier(new BeanSerializerModifier() {
                @Override public List<BeanPropertyWriter> changeProperties(SerializationConfig config, BeanDescription bean, List<BeanPropertyWriter> all) {
                    if (bean.getBeanClass() == TopicRouteState.class) {
                        all.add(new BeanPropertyWriter(all.get(0)) {
                            @Override public void serializeAsField(Object o, JsonGenerator out, SerializerProvider p) throws Exception {
                                if (broken == Broken.EXTRA_NULL) out.writeNullField("diceRun");
                            }
                            @Override public void assignSerializer(JsonSerializer<Object> s) { }
                        });
                    }
                    return all;
                }
            }));
        }

        @Bean static BeanPostProcessor runtime(ObjectProvider<CmsTopicMapper> topics) { return new Runtime(topics); }
    }

    private static final class Runtime implements BeanPostProcessor, Ordered {
        private final ObjectProvider<CmsTopicMapper> topics;
        private Runtime(ObjectProvider<CmsTopicMapper> topics) { this.topics = topics; }
        @Override public int getOrder() { return LOWEST_PRECEDENCE; }

        @Override public Object postProcessAfterInitialization(Object bean, String name) {
            if (!(bean instanceof ITopicRouteRuntimeService)) return bean;
            ProxyFactory outside = new ProxyFactory(bean);
            outside.setProxyTargetClass(true);
            outside.addAdvice((MethodInterceptor) call -> {
                Object back = call.proceed();
                String method = call.getMethod().getName();
                Object[] args = call.getArguments();
                // 坏法二:这一局的快照里没有骰子,就回头去看主题现在开没开
                if (broken == Broken.READS_LIVE_TOPIC && "state".equals(method) && back instanceof TopicRouteState state) {
                    CmsTopic live = topics.getObject().selectCmsTopicById((Long) args[1]);
                    if (OldTheme.JSON.readTree(String.valueOf(live.getJourneyRulesJson())).path("diceRun").path("enabled").asBoolean()) state.setStatus("DICE");
                }
                // 坏法三:老检定第一次答错本来不扣,这里多记一次,第一次就扣
                boolean wrong = "recordMistake".equals(method) && args.length == 4 || "recordNodeResult".equals(method) && Boolean.TRUE.equals(args[7]);
                if (broken == Broken.FIRST_MISTAKE_COSTS && wrong && SEEN.add(args[3])) {
                    ((ITopicRouteRuntimeService) call.getThis()).recordMistake((Long) args[0], (Long) args[1], (Long) args[2], (Long) args[3]);
                }
                return back;
            });
            return outside.getProxy();
        }
    }

    /** 替身在、但没写坏:必须和标准答案一样,这样下面三条报的才真是那三处。 */
    @Test void standsAloneChangeNothing() throws Exception { assertEquals(List.of(), run("rules", Broken.NONE, true)); }

    @Test void extraNullField() throws Exception { caught(run("rules", Broken.EXTRA_NULL, false), "开局", "$.data.diceRun 多出来了,值是 null"); }

    @Test void readsLiveTopicWhenSnapshotHasNone() throws Exception {
        List<String> diff = run("oldRun", Broken.READS_LIVE_TOPIC, true);
        caught(diff, "回来接着玩", "$.data.status 原来是 \"ACTIVE\",现在是 \"DICE\"");
        caught(diff, "回来接着玩", "数据库语句原来");
    }

    @Test void firstMistakeCosts() throws Exception { caught(run("check", Broken.FIRST_MISTAKE_COSTS, true), "qaPick 答错", "$.data.hp 原来是 5,现在是 4"); }

    /** 不只是条数:多查一次要指得出是哪一句。 */
    @Test void oneMoreQueryIsSeen() {
        List<OldTheme.Step> was = List.of(new OldTheme.Step("001 开局", "200 {}", List.of("[\"A.one\"]")));
        List<OldTheme.Step> is = List.of(new OldTheme.Step("001 开局", "200 {}", List.of("[\"A.one\"]", "[\"A.one\"]")));
        Agreed none = new Agreed(OldTheme.JSON.createArrayNode(), "x");
        assertEquals(1, Difference.between(was, is, none, true).size());
        assertEquals(List.of(), Difference.between(was, is, none, false));
    }

    /** 同意的变化只放过写明的那一处:残笔放过,别的多一个字段照报。 */
    @Test void agreedListLetsOnlyThatThrough() throws Exception {
        Agreed list = new Agreed(OldTheme.JSON.readTree(Golden.home().resolve("agreed.json").toFile()), "kits1");
        String was = "200 {\"n\":0.00,\"slots\":[{\"i\":0,\"kind\":\"BLANK\"},{\"i\":1,\"kind\":\"FIXED\"}]}";
        assertEquals(was, list.without("001 x", was, was.replace("\"BLANK\"", "\"BLANK\",\"stub\":{\"d\":[1]}")));
        for (String bad : new String[]{was.replace("\"FIXED\"", "\"FIXED\",\"stub\":{}"), was.replace("\"BLANK\"", "\"BLANK\",\"other\":1"),
                was.replace("0.00", "0.0").replace("\"BLANK\"", "\"BLANK\",\"stub\":{}")}) {
            assertTrue(!was.equals(list.without("001 x", was, bad)), bad);
        }
    }

    /** 路线快照只在后台详情这一步可以变成 null:别的步、别的字段、换成别的值都照报。 */
    @Test void agreedClearedFieldIsOnlyThatStepAndThatField() throws Exception {
        Agreed list = new Agreed(OldTheme.JSON.readTree(Golden.home().resolve("agreed.json").toFile()), "plain");
        String was = "200 {\"data\":{\"name\":\"灯\",\"publishedRouteGraphJson\":\"{\\\"v\\\":1}\"}}";
        String gone = "200 {\"data\":{\"name\":\"灯\",\"publishedRouteGraphJson\":null}}";
        assertEquals(was, list.without("016 后台主题详情", was, gone));
        assertTrue(!was.equals(list.without("012 编辑页读回", was, gone)), "别的步");
        assertTrue(!was.equals(list.without("016 后台主题详情", was, was.replace("\"灯\"", "null"))), "别的字段");
        assertTrue(!was.equals(list.without("016 后台主题详情", was, gone.replace("null", "\"\""))), "别的值");
        assertTrue(!was.equals(list.without("016 后台主题详情", was, "200 {\"data\":{\"name\":\"灯\"}}")), "字段没了");
    }

    private static List<String> run(String key, Broken how, boolean withSql) throws Exception {
        broken = how;
        SEEN.clear();
        return Golden.compare(key, Golden.play(key, "oldRun".equals(key), Stands.class), withSql);
    }

    private static void caught(List<String> diff, String step, String where) {
        assertTrue(diff.stream().anyMatch(d -> d.contains(step) && d.contains(where)), () -> "没抓到「" + step + "」里的 " + where + ":\n" + String.join("\n", diff));
    }
}
