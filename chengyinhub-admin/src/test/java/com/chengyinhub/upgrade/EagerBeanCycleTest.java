package com.chengyinhub.upgrade;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.annotation.Annotation;
import java.lang.reflect.AnnotatedElement;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Parameter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.AnnotatedGenericBeanDefinition;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.support.SimpleBeanDefinitionRegistry;
import org.springframework.context.annotation.AnnotationBeanNameGenerator;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Primary;
import org.springframework.core.ResolvableType;
import org.springframework.stereotype.Component;
import org.springframework.util.ClassUtils;

/**
 * 扫描全部组件的「立即注入」边,有环就失败。Spring Boot 默认禁止循环依赖:有环时 jar 直接起不来,
 * 而普通单测都不启动整个应用。SupportedStackServiceCyclesTest 只守已知的环,这里守新增的。
 */
class EagerBeanCycleTest
{
    @Test
    void noEagerInjectionCycleBetweenComponents() throws Exception
    {
        List<Class<?>> beans = components();
        assertTrue(beans.size() > 300, "扫描到的组件太少:" + beans.size());
        assertEquals(Collections.emptyList(), cycle(edges(beans)), "立即注入成环,给其中一条边加 @Lazy");
    }

    @Test
    void theScanSeesACycleAndALazyEdgeBreaksIt()
    {
        assertEquals(List.of("EagerA", "EagerB", "EagerA"), cycle(edges(List.of(EagerA.class, EagerB.class))));
        assertEquals(Collections.emptyList(), cycle(edges(List.of(LazyA.class, EagerC.class))));
    }

    private static List<Class<?>> components() throws ClassNotFoundException
    {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(true);
        List<Class<?>> out = new ArrayList<>();
        for (BeanDefinition definition : scanner.findCandidateComponents("com.chengyinhub"))
        {
            Class<?> type = ClassUtils.forName(definition.getBeanClassName(), EagerBeanCycleTest.class.getClassLoader());
            String location = String.valueOf(type.getProtectionDomain().getCodeSource().getLocation());
            if (!location.contains("test-classes")) out.add(type);
        }
        return out;
    }

    private static Map<Class<?>, Set<Class<?>>> edges(List<Class<?>> beans)
    {
        Map<Class<?>, Set<Class<?>>> graph = new LinkedHashMap<>();
        for (Class<?> bean : beans)
        {
            Set<Class<?>> targets = new LinkedHashSet<>();
            if (!bean.isAnnotationPresent(Lazy.class))
            {
                for (Dependency dependency : eagerDependencies(bean))
                {
                    ResolvableType wanted = dependency.type;
                    Class<?> raw = wanted.toClass();
                    boolean all = Collection.class.isAssignableFrom(raw) || Map.class.isAssignableFrom(raw);
                    if (Collection.class.isAssignableFrom(raw)) raw = wanted.getGeneric(0).toClass();
                    else if (Map.class.isAssignableFrom(raw)) raw = wanted.getGeneric(1).toClass();
                    if (raw == Object.class) continue;
                    List<Class<?>> candidates = new ArrayList<>();
                    for (Class<?> candidate : beans) if (candidate != bean && raw.isAssignableFrom(candidate)) candidates.add(candidate);
                    targets.addAll(all ? candidates : chosen(candidates, dependency));
                }
            }
            graph.put(bean, targets);
        }
        return graph;
    }

    /** 和 Spring 一样挑:@Qualifier 指名的那个;多个候选时先 @Primary,再按字段 / 参数名。都定不了就全算。 */
    private static List<Class<?>> chosen(List<Class<?>> candidates, Dependency dependency)
    {
        if (dependency.qualifier != null) return named(candidates, dependency.qualifier);
        if (candidates.size() < 2) return candidates;
        List<Class<?>> primary = new ArrayList<>();
        for (Class<?> candidate : candidates) if (candidate.isAnnotationPresent(Primary.class)) primary.add(candidate);
        if (primary.size() == 1) return primary;
        List<Class<?>> byName = named(candidates, dependency.name);
        return byName.isEmpty() ? candidates : byName;
    }

    private static List<Class<?>> named(List<Class<?>> candidates, String name)
    {
        List<Class<?>> out = new ArrayList<>();
        for (Class<?> candidate : candidates)
            if (NAMES.generateBeanName(new AnnotatedGenericBeanDefinition(candidate), new SimpleBeanDefinitionRegistry()).equals(name)) out.add(candidate);
        return out;
    }

    private static final AnnotationBeanNameGenerator NAMES = AnnotationBeanNameGenerator.INSTANCE;

    private static final class Dependency
    {
        private final ResolvableType type;
        private final String qualifier;
        private final String name;

        private Dependency(ResolvableType type, AnnotatedElement at, String name)
        {
            Qualifier wanted = at.getAnnotation(Qualifier.class);
            this.type = type;
            this.qualifier = wanted == null || wanted.value().isEmpty() ? null : wanted.value();
            this.name = name;
        }
    }

    private static List<Dependency> eagerDependencies(Class<?> bean)
    {
        List<Dependency> out = new ArrayList<>();
        for (Class<?> type = bean; type != null && type != Object.class; type = type.getSuperclass())
        {
            for (Field field : type.getDeclaredFields())
                if (injected(field) && !field.isAnnotationPresent(Lazy.class)) out.add(new Dependency(ResolvableType.forField(field, bean), field, field.getName()));
            for (Method method : type.getDeclaredMethods())
                if (injected(method) && !method.isAnnotationPresent(Lazy.class))
                    for (int i = 0; i < method.getParameterCount(); i++)
                        if (eager(method.getParameters()[i])) out.add(new Dependency(ResolvableType.forMethodParameter(method, i, bean), method.getParameters()[i], method.getParameters()[i].getName()));
        }
        Constructor<?>[] constructors = bean.getDeclaredConstructors();
        for (Constructor<?> constructor : constructors)
            if ((constructors.length == 1 || constructor.isAnnotationPresent(Autowired.class))
                    && !constructor.isAnnotationPresent(Lazy.class))
                for (int i = 0; i < constructor.getParameterCount(); i++)
                    if (eager(constructor.getParameters()[i])) out.add(new Dependency(ResolvableType.forConstructorParameter(constructor, i), constructor.getParameters()[i], constructor.getParameters()[i].getName()));
        return out;
    }

    private static boolean eager(Parameter parameter)
    {
        return !parameter.isAnnotationPresent(Lazy.class) && !parameter.isAnnotationPresent(Value.class);
    }

    private static boolean injected(AnnotatedElement element)
    {
        for (Annotation annotation : element.getAnnotations())
        {
            String name = annotation.annotationType().getName();
            if (name.equals(Autowired.class.getName()) || name.equals("jakarta.annotation.Resource")
                    || name.equals("jakarta.inject.Inject")) return true;
        }
        return false;
    }

    /** 第一条环上的类名(首尾相同);没有环返回空。 */
    private static List<String> cycle(Map<Class<?>, Set<Class<?>>> graph)
    {
        Set<Class<?>> done = new HashSet<>();
        for (Class<?> start : graph.keySet())
        {
            List<String> found = visit(start, graph, done, new ArrayDeque<>());
            if (!found.isEmpty()) return found;
        }
        return Collections.emptyList();
    }

    private static List<String> visit(Class<?> bean, Map<Class<?>, Set<Class<?>>> graph, Set<Class<?>> done,
                                      Deque<Class<?>> path)
    {
        if (path.contains(bean))
        {
            List<String> out = new ArrayList<>();
            boolean inside = false;
            for (Class<?> step : path)
            {
                inside = inside || step == bean;
                if (inside) out.add(step.getSimpleName());
            }
            out.add(bean.getSimpleName());
            return out;
        }
        if (done.contains(bean)) return Collections.emptyList();
        path.addLast(bean);
        for (Class<?> next : graph.get(bean))
        {
            List<String> found = visit(next, graph, done, path);
            if (!found.isEmpty()) return found;
        }
        path.removeLast();
        done.add(bean);
        return Collections.emptyList();
    }

    @Component
    static class EagerA { @Autowired private EagerB other; }

    @Component
    static class EagerB { @Autowired private EagerA other; }

    @Component
    static class LazyA { @Autowired @Lazy private EagerC other; }

    @Component
    static class EagerC { @Autowired private LazyA other; }
}
