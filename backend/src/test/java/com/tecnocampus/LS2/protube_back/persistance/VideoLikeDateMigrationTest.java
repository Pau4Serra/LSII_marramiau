package com.tecnocampus.LS2.protube_back.persistance;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class VideoLikeDateMigrationTest {
    @Test
    void preservesExistingLikesWithoutInventingTheirOriginalDate() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:like-migration-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        var jdbc = new JdbcTemplate(source);
        jdbc.execute("create table users (id uuid primary key)");
        jdbc.execute("create table video (id uuid primary key)");
        var video = UUID.randomUUID();
        var user = UUID.randomUUID();
        var like = UUID.randomUUID();
        jdbc.update("insert into users values (?)", user);
        jdbc.update("insert into video values (?)", video);
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V5__create_video_likes.sql")).execute(source);
        jdbc.update("insert into video_like (id, video_id, user_id) values (?, ?, ?)", like, video, user);
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V10__add_video_like_created_at.sql")).execute(source);
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V11__index_video_likes_for_analytics.sql")).execute(source);
        assertEquals(1, jdbc.queryForObject("select count(*) from video_like", Long.class));
        assertEquals(video, jdbc.queryForObject("select video_id from video_like where id = ?", UUID.class, like));
        assertEquals(user, jdbc.queryForObject("select user_id from video_like where id = ?", UUID.class, like));
        assertNull(jdbc.queryForObject("select created_at from video_like where id = ?", Object.class, like));
    }
}
