package com.tecnocampus.LS2.protube_back.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Getter
@Setter
@Table(name = "video_like", uniqueConstraints = @UniqueConstraint(
        name = "uk_video_like_video_user", columnNames = {"video_id", "user_id"}),
        indexes = {
                @Index(name = "idx_video_like_user_created", columnList = "user_id, created_at DESC, video_id DESC"),
                @Index(name = "idx_video_like_video_created", columnList = "video_id, created_at")
        })
public class VideoLike {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "video_id", nullable = false)
    private Video video;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    // Nullable only for likes predating the timestamp migration.
    @Column(updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }
}
