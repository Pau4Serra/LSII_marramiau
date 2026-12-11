package com.tecnocampus.LS2.protube_back.persistance;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ChannelSubscriptionMigrationTest {
    @Test
    void preservesBaselineAndEnforcesUniqueRelationshipsForeignKeysAndNoSelfSubscription() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:subscription-migration-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        var jdbc = new JdbcTemplate(source);
        jdbc.execute("create table users (id uuid primary key, subscribers integer not null default 0)");
        var viewer = UUID.randomUUID();
        var channel = UUID.randomUUID();
        jdbc.update("insert into users (id, subscribers) values (?, 0), (?, 42)", viewer, channel);
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V13__create_channel_subscriptions.sql"))
                .execute(source);
        jdbc.update("insert into channel_subscription (id, subscriber_id, channel_id) values (?, ?, ?)", UUID.randomUUID(), viewer, channel);
        assertEquals(42, jdbc.queryForObject("select subscribers from users where id = ?", Integer.class, channel));
        assertNotNull(jdbc.queryForObject("select created_at from channel_subscription", java.sql.Timestamp.class));
        for (UUID[] pair : new UUID[][]{{viewer, channel}, {viewer, viewer}, {UUID.randomUUID(), channel}, {viewer, UUID.randomUUID()}}) {
            assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(
                    "insert into channel_subscription (id, subscriber_id, channel_id) values (?, ?, ?)", UUID.randomUUID(), pair[0], pair[1]));
        }
        jdbc.update("delete from users where id = ?", viewer);
        assertEquals(0, jdbc.queryForObject("select count(*) from channel_subscription", Integer.class));
        var another = UUID.randomUUID();
        jdbc.update("insert into users (id) values (?)", another);
        jdbc.update("insert into channel_subscription (id, subscriber_id, channel_id) values (?, ?, ?)", UUID.randomUUID(), another, channel);
        jdbc.update("delete from users where id = ?", channel);
        assertEquals(0, jdbc.queryForObject("select count(*) from channel_subscription", Integer.class));
    }
}
