
package com.tecnocampus.LS2.protube_back.persistance;

import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.model.CategoryCode;
import com.tecnocampus.LS2.protube_back.model.VideoStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VideoRepository extends JpaRepository<Video, UUID> {

    @Query("""
            select v from Video v join v.categories c
            where v.status = :status and c.id = :category
              and locate(lower(:query), lower(v.title)) > 0
            """)
    List<Video> findByCategoryAndTitle(CategoryCode category, String query, VideoStatus status);

    @Query("""
            select distinct v from Video v join v.tags t
            where v.status = :status and lower(t.label) in :tags
            """)
    List<Video> findByAnyTag(List<String> tags, VideoStatus status);

    List<Video> findByChannel_GoogleSubjectAndStatus(String subject, VideoStatus status);

    List<Video> findByStatus(VideoStatus status);

    List<Video> findByTitleContainingIgnoreCaseAndStatus(
            String title, VideoStatus status);

    Optional<Video> findByIdAndStatus(
            UUID id, VideoStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Video> findByIdAndChannel_GoogleSubject(
            UUID id, String googleSubject);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Video v where v.id = :id and v.status = :status")
    Optional<Video> findActiveVideoForUpdate(UUID id, VideoStatus status);

    @Query("""
            select v from VideoLike liked
            join liked.video v
            where liked.user.googleSubject = :subject and v.status = :status
            order by v.uploadDate desc, v.id
            """)
    List<Video> findLikedVideosByGoogleSubject(String subject, VideoStatus status);

    @Query("""
            select v.id as id, v.title as title, v.uploadDate as uploadDate, v.status as status,
                   v.viewCount as viewsCount, v.likeCount as likeCount, count(c.id) as commentCount
            from Video v
            left join v.comments c
            where v.channel.googleSubject = :subject
            group by v.id, v.title, v.uploadDate, v.status, v.viewCount, v.likeCount
            order by v.uploadDate desc, v.id
            """)
    List<VideoAnalytics> getAnalyticsByOwner(String subject);

    interface VideoAnalytics {
        UUID getId();
        String getTitle();
        Instant getUploadDate();
        VideoStatus getStatus();
        Long getViewsCount();
        Integer getLikeCount();
        Long getCommentCount();
    }

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Video v set v.viewCount = v.viewCount + 1
            where v.id = :videoId and v.status = :status
            """)
    int incrementViewCount(UUID videoId, VideoStatus status);
}
