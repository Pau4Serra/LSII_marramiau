package com.tecnocampus.LS2.protube_back.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "channel_subscription", uniqueConstraints =
        @UniqueConstraint(name = "uk_channel_subscription", columnNames = {"subscriber_id", "channel_id"}))
@org.hibernate.annotations.Check(constraints = "subscriber_id <> channel_id")
@Getter
@NoArgsConstructor
public class ChannelSubscription {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subscriber_id", nullable = false)
    private User subscriber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "channel_id", nullable = false)
    private User channel;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public ChannelSubscription(User subscriber, User channel) {
        this.subscriber = subscriber;
        this.channel = channel;
        this.createdAt = Instant.now();
    }
}
