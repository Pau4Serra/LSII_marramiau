package com.tecnocampus.LS2.protube_back.persistance;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class VideoViewsMigrationTest {
    @Test
    void addsEmptyTrackingWithoutBackfillingAndEnforcesPlaybackUniquenessAndUserAnonymization() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:migration-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        var jdbc = new JdbcTemplate(source);
        jdbc.execute("create table users (id uuid primary key)");
        jdbc.execute("create table video (id uuid primary key, view_count bigint not null)");
        var video = UUID.randomUUID();
        var user = UUID.randomUUID();
        jdbc.update("insert into users values (?)", user);
        jdbc.update("insert into video values (?, ?)", video, 900);
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V8__create_video_views.sql")).execute(source);
        assertEquals(900, jdbc.queryForObject("select view_count from video where id = ?", Long.class, video));
        assertNotNull(jdbc.queryForObject("select view_tracking_started_at from video where id = ?", Object.class, video));
        assertEquals(0, jdbc.queryForObject("select count(*) from video_view", Long.class));
        var playback = UUID.randomUUID();
        jdbc.update("insert into video_view values (?, ?, ?, current_timestamp, ?)", UUID.randomUUID(), video, user, playback);
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                () -> jdbc.update("insert into video_view values (?, ?, null, current_timestamp, ?)", UUID.randomUUID(), video, playback));
        jdbc.update("delete from users where id = ?", user);
        assertEquals(1, jdbc.queryForObject("select count(*) from video_view where user_id is null", Long.class));
    }
}
