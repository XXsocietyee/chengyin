package com.chengyinhub.business.service.support.externalgame;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.chengyinhub.business.service.support.armodel.CommandLineArModelConverter;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;

/** 回归:CI 启动时 httpExternalGameLinkMetadataFetcher 因两个构造器且无 @Autowired 而 No default constructor。 */
class ExternalGameBeanWiringTest {
    @Test void newConfigurableBeansAreConstructibleBySpring() {
        try (AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext()) {
            ctx.register(PropertySourcesPlaceholderConfigurer.class, HttpExternalGameLinkMetadataFetcher.class,
                    CommandLineArModelConverter.class);
            ctx.refresh();
            assertNotNull(ctx.getBean(ExternalGameLinkMetadataFetcher.class));
            assertNotNull(ctx.getBean(CommandLineArModelConverter.class));
        }
    }
}
