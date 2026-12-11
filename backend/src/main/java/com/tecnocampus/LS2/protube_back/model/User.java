package com.tecnocampus.LS2.protube_back.model;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.CommentAuthorResponseDTO;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "google_subject", nullable = false, updatable = false)
    private String googleSubject;

    @Column(nullable = false)
    private String email;

    @Column(name = "name")
    private String name;

    @Column(name = "lastname")
    private String lastname;

    @Column(name = "channel_name", nullable = false)
    private String channelName;

    @Column(name = "picture_url", length = 2048)
    private String pictureUrl;

    // Imported baseline only. API totals add the active local channel_subscription rows.
    @Column(name = "subscribers", nullable = false)
    private Integer subscribers = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "removed_at")
    private Instant removedAt;

    @Column(name = "dark_mode")
    private boolean dark_mode;

    @OneToMany(mappedBy = "channel")
    private List<Video> videos = new ArrayList<>();

    @OneToMany(mappedBy = "author")
    private List<Comment> comments = new ArrayList<>();

    @OneToMany(mappedBy = "user")
    private List<CommentLike> commentLikes = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        if (channelName == null || channelName.isBlank()) channelName = defaultChannelName(name, lastname);
        if (subscribers == null) subscribers = 0;
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public User() {

    }

    public User(String googleSubject, String email, String name, String lastName, String pictureUrl, boolean dark_mode) {
        this(googleSubject, email, name, lastName, defaultChannelName(name, lastName), 0, pictureUrl, dark_mode);
    }

    private static String defaultChannelName(String name, String lastname) {
        String fullName = ((name == null ? "" : name.strip()) + " "
                + (lastname == null ? "" : lastname.strip())).strip();
        return fullName.isEmpty() ? "ProTube user" : fullName.substring(0, Math.min(fullName.length(), 255));
    }

    public User(String googleSubject, String email, String name, String lastName, String channelName, Integer subscribers, String pictureUrl, boolean dark_mode) {
        this.googleSubject = googleSubject;
        this.email = email;
        this.name = name;
        this.lastname = lastName;
        this.channelName = channelName == null || channelName.isBlank() ? defaultChannelName(name, lastName) : channelName.strip();
        this.subscribers = subscribers == null ? 0 : subscribers;
        this.pictureUrl = pictureUrl;
        this.dark_mode = dark_mode;
    }

    public CommentAuthorResponseDTO toDTO() {
        return new CommentAuthorResponseDTO(
                this.getId(),
                this.getName(),
                this.getPictureUrl()
        );
    }
}
