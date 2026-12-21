package com.chengyinhub.business.service.support;

import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.StudioFinishCardMapper;
import com.chengyinhub.business.mapper.StudioFinishCardMapper.Counts;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT_HOST", matches = "127[.]0[.]0[.]1|localhost")
class StudioFinishCardMySqlIT {
    @Test void privateCursorVersionedSharingExpiryAndTombstone() throws Exception {
        var db = new DriverManagerDataSource(MybatisItDatabase.url("finish_card_" + id().substring(0, 8)),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = db.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_finish_card.sql");
        }
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(db);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioFinishCardMapper.xml"));
        var cards = new SqlSessionTemplate(factory.getObject()).getMapper(StudioFinishCardMapper.class);
        String key = "c".repeat(64), card = id(), first = id(), active = id();
        Counts counts = new Counts(20, 2, 2);
        assertEquals(1, cards.insert(1, key, card, counts, first));
        var own = cards.one(1, card);
        assertNull(own.shareExpiresAt());
        assertNull(cards.one(2, card));
        assertNull(cards.prior(2, key));
        assertEquals(card, cards.prior(1, key));
        String hash = "d".repeat(64);
        assertEquals(0, cards.rotate(2, card, first, id(), hash));
        assertEquals(1, cards.rotate(1, card, first, active, hash));
        assertEquals(0, cards.rotate(1, card, first, id(), null));
        assertEquals(counts, cards.preview(hash));
        assertTrue(cards.one(1, card).shareExpiresAt() - own.savedAt() >= 86400000L);
        // Age this isolated fixture. No API accepts either clock from a client.
        assertEquals(1, new JdbcTemplate(db).update("update studio_finish_card set saved_at=saved_at-90000000, "
                + "share_expires_at=share_expires_at-90000000 where member_id=? and card_id=?", 1, card));
        assertNull(cards.preview(hash));
        for (int i = 0; i < 20; i++) cards.insert(1, CanonicalDigest.sha256Hex("run-" + i), id(), counts, id());
        var page = cards.list(1, null);
        assertEquals(21, page.size());
        assertEquals(card, cards.list(1, page.get(19).cardId()).getFirst().cardId());
        assertTrue(cards.list(2, page.get(19).cardId()).isEmpty());
        assertEquals(0, cards.erase(2, card));
        assertEquals(1, cards.erase(1, card));
        assertTrue(cards.removed(1, card));
        assertFalse(cards.removed(2, card));
        assertNull(cards.one(1, card));
        assertEquals(0, cards.rotate(1, card, active, id(), hash));
        assertEquals(card, cards.prior(1, key));
    }

    private static String id() { return UUID.randomUUID().toString(); }
}
