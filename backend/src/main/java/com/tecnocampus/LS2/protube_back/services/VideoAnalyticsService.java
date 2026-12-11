package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.*;
import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.persistance.VideoLikeRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoViewRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class VideoAnalyticsService {
    private final VideoRepository videos;
    private final VideoViewRepository views;
    private final VideoLikeRepository likes;

    public VideoAnalyticsService(VideoRepository videos, VideoViewRepository views, VideoLikeRepository likes) {
        this.videos = videos;
        this.views = views;
        this.likes = likes;
    }

    @Transactional(readOnly = true)
    public VideoViewsResponseDTO get(UUID videoId, String subject, LocalDate from, LocalDate to, String timezone) {
        ZoneId zone = validateRange(from, to, timezone);
        var video = ownedVideo(videoId, subject);
        var daily = new HashMap<LocalDate, Long>();
        views.dailyViews(videoId, from.atStartOfDay(zone).toInstant(), to.atStartOfDay(zone).toInstant(), zone.getId())
                .forEach(row -> daily.put(LocalDate.of(row.getViewYear(), row.getViewMonth(), row.getViewDay()), row.getViews()));
        var points = from.datesUntil(to)
                .map(date -> new DailyViewsResponseDTO(date, daily.getOrDefault(date, 0L))).toList();
        return new VideoViewsResponseDTO(videoId, video.getViewTrackingStartedAt(), zone.getId(), points);
    }

    @Transactional(readOnly = true)
    public VideoLikesResponseDTO getLikes(UUID videoId, String subject, LocalDate from, LocalDate to, String timezone) {
        ZoneId zone = validateRange(from, to, timezone);
        ownedVideo(videoId, subject);
        var daily = new HashMap<LocalDate, Long>();
        likes.dailyLikes(videoId, from.atStartOfDay(zone).toInstant(), to.atStartOfDay(zone).toInstant(), zone.getId())
                .forEach(row -> daily.put(LocalDate.of(row.getLikeYear(), row.getLikeMonth(), row.getLikeDay()), row.getLikes()));
        var points = from.datesUntil(to)
                .map(date -> new DailyLikesResponseDTO(date, daily.getOrDefault(date, 0L))).toList();
        return new VideoLikesResponseDTO(videoId, zone.getId(), points);
    }

    private ZoneId validateRange(LocalDate from, LocalDate to, String timezone) {
        ZoneId zone;
        try {
            if (timezone == null || !ZoneId.getAvailableZoneIds().contains(timezone) || timezone.startsWith("SystemV/")) {
                throw new DateTimeException("Use an IANA timezone or UTC");
            }
            zone = ZoneId.of(timezone);
        } catch (DateTimeException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid timezone");
        }
        // Calendar date range is inclusive at the start and exclusive at the end.
        if (from == null || to == null || !from.isBefore(to) || ChronoUnit.DAYS.between(from, to) > 366) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Date range must contain 1-366 days");
        }
        return zone;
    }

    private Video ownedVideo(UUID videoId, String subject) {
        return videos.findById(videoId)
                .filter(v -> v.getChannel().getGoogleSubject().equals(subject))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Owned video not found"));
    }
}
