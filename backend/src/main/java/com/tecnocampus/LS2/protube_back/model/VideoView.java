package com.tecnocampus.LS2.protube_back.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "video_view", uniqueConstraints = @UniqueConstraint(
        name = "uk_video_view_playback", columnNames = {"video_id", "playback_id"}), indexes = {
        @Index(name = "idx_video_view_video_date", columnList = "video_id, viewed_at"),
        @Index(name = "idx_video_view_user_video_date", columnList = "user_id, video_id, viewed_at DESC")})
@Getter
@NoArgsConstructor
public class VideoView {
    @Id
    private UUID id = UUID.randomUUID();

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "video_id", nullable = false)
    private Video video;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(nullable = false, updatable = false)
    private Instant viewedAt;

    @Column(nullable = false, updatable = false)
    private UUID playbackId;

    public VideoView(Video video, User user, Instant viewedAt, UUID playbackId) {
        this.video = video;
        this.user = user;
        this.viewedAt = viewedAt;
        this.playbackId = playbackId;
    }
}
