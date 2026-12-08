package com.tecnocampus.LS2.protube_back.persistance;

import com.tecnocampus.LS2.protube_back.model.User;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class UserSubscribersMigrationTest {
    @Test
    void initializesExistingAndNewUsersAndRejectsInvalidCounters() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:subscribers-migration-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        var jdbc = new JdbcTemplate(source);
        jdbc.execute("create table users (id uuid primary key, name varchar(255), lastname varchar(255))");
        var existing = UUID.randomUUID();
        jdbc.update("insert into users (id, name, lastname) values (?, 'Ada', 'Lovelace')", existing);
        var unnamed = UUID.randomUUID();
        jdbc.update("insert into users (id) values (?)", unnamed);
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V12__add_user_subscribers.sql"))
                .execute(source);
        assertEquals(0, jdbc.queryForObject("select subscribers from users where id = ?", Integer.class, existing));
        assertEquals("Ada Lovelace", jdbc.queryForObject("select channel_name from users where id = ?", String.class, existing));
        assertEquals("ProTube user", jdbc.queryForObject("select channel_name from users where id = ?", String.class, unnamed));
        var created = UUID.randomUUID();
        jdbc.update("insert into users (id, channel_name) values (?, 'My channel')", created);
        assertEquals(0, jdbc.queryForObject("select subscribers from users where id = ?", Integer.class, created));
        jdbc.update("update users set subscribers = 42 where id = ?", created);
        assertEquals(42, jdbc.queryForObject("select subscribers from users where id = ?", Integer.class, created));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("update users set subscribers = -1 where id = ?", created));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("update users set subscribers = null where id = ?", created));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("update users set channel_name = null where id = ?", created));
    }

    @Test
    void newUsersStartWithZeroSubscribersInBothConstructors() {
        assertEquals(0, new User().getSubscribers());
        assertEquals(0, new User("subject", "user@example.com", "Name", "Lastname", null, false).getSubscribers());
        assertEquals("Name Lastname", new User("subject", "user@example.com", "Name", "Lastname", null, false).getChannelName());
        assertEquals("ProTube user", new User("subject", "user@example.com", null, null, null, false).getChannelName());
    }
}
