package com.tecnocampus.LS2.protube_back.persistance;

import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.model.VideoView;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface VideoViewRepository extends JpaRepository<VideoView, UUID> {
    boolean existsByVideo_IdAndPlaybackId(UUID videoId, UUID playbackId);

    @Query("""
            select e.video as video, max(e.viewedAt) as lastViewedAt
            from VideoView e
            where e.user.googleSubject = :subject and e.video.status = com.tecnocampus.LS2.protube_back.model.VideoStatus.ACTIVE
              and ((:localMode = true and e.video.localAvailable = true)
                or (:localMode = false and e.video.ociAvailable = true))
            group by e.video
            order by max(e.viewedAt) desc, e.video.id desc
            """)
    Slice<HistoryEntry> history(String subject, boolean localMode, Pageable pageable);

    // Extract the local date parts rather than casting to DATE: H2's DATE cast
    // re-applies the session timezone, whereas PostgreSQL's does not.
    @Query(value = """
            select extract(year from viewed_at at time zone :zone) as "viewYear",
                   extract(month from viewed_at at time zone :zone) as "viewMonth",
                   extract(day from viewed_at at time zone :zone) as "viewDay", count(*) as views
            from video_view
            where video_id = :videoId and viewed_at >= :fromTime and viewed_at < :toTime
            group by "viewYear", "viewMonth", "viewDay"
            order by "viewYear", "viewMonth", "viewDay"
            """, nativeQuery = true)
    List<DailyViews> dailyViews(UUID videoId, Instant fromTime, Instant toTime, String zone);

    interface HistoryEntry {
        Video getVideo();
        Instant getLastViewedAt();
    }

    interface DailyViews {
        int getViewYear();
        int getViewMonth();
        int getViewDay();
        long getViews();
    }
}
