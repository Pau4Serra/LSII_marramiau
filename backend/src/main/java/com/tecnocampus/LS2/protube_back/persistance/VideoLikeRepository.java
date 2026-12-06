package com.tecnocampus.LS2.protube_back.persistance;

import com.tecnocampus.LS2.protube_back.model.VideoLike;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VideoLikeRepository extends JpaRepository<VideoLike, UUID> {
    Optional<VideoLike> findByVideo_IdAndUser_Id(UUID videoId, UUID userId);

    // Match the views query: extract local date parts for both PostgreSQL and H2.
    @Query(value = """
            select extract(year from created_at at time zone :zone) as "likeYear",
                   extract(month from created_at at time zone :zone) as "likeMonth",
                   extract(day from created_at at time zone :zone) as "likeDay", count(*) as likes
            from video_like
            where video_id = :videoId and created_at >= :fromTime and created_at < :toTime
            group by "likeYear", "likeMonth", "likeDay"
            order by "likeYear", "likeMonth", "likeDay"
            """, nativeQuery = true)
    List<DailyLikes> dailyLikes(UUID videoId, Instant fromTime, Instant toTime, String zone);

    interface DailyLikes {
        int getLikeYear();
        int getLikeMonth();
        int getLikeDay();
        long getLikes();
    }
}
