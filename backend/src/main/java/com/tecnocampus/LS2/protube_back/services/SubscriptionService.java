package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.ChannelSubscription;
import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.*;
import com.tecnocampus.LS2.protube_back.persistance.ChannelSubscriptionRepository;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class SubscriptionService {
    private final UserRepository users;
    private final ChannelSubscriptionRepository subscriptions;

    public SubscriptionService(UserRepository users, ChannelSubscriptionRepository subscriptions) {
        this.users = users;
        this.subscriptions = subscriptions;
    }

    @Transactional(readOnly = true)
    public SubscriptionResponseDTO get(UUID channelId, String subject) {
        User channel = users.findById(channelId).filter(user -> user.getRemovedAt() == null)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Channel not found"));
        User viewer = subject == null ? null : users.findUserByGoogleSubject(subject);
        boolean subscribed = viewer != null && viewer.getRemovedAt() == null
                && subscriptions.findBySubscriber_IdAndChannel_Id(viewer.getId(), channelId).isPresent();
        return state(channel, subscribed);
    }

    @Transactional
    public SubscriptionResponseDTO set(UUID channelId, String subject, boolean subscribed) {
        User viewer = requireViewer(subject);
        // Lock the channel so simultaneous retries cannot insert the same relationship twice.
        User channel = users.findActiveChannelForUpdate(channelId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Channel not found"));
        if (viewer.getId().equals(channelId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot subscribe to your own channel");
        }
        var existing = subscriptions.findBySubscriber_IdAndChannel_Id(viewer.getId(), channelId);
        if (subscribed && existing.isEmpty()) subscriptions.saveAndFlush(new ChannelSubscription(viewer, channel));
        if (!subscribed && existing.isPresent()) {
            subscriptions.delete(existing.get());
            subscriptions.flush();
        }
        return state(channel, subscribed);
    }

    @Transactional(readOnly = true)
    public SubscriptionsResponseDTO list(String subject, int page, int size) {
        User viewer = requireViewer(subject);
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be >= 0 and size between 1 and 100");
        }
        var result = subscriptions.findBySubscriber_IdAndChannel_RemovedAtIsNull(viewer.getId(),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "id")));
        var ids = result.getContent().stream().map(row -> row.getChannel().getId()).toList();
        Map<UUID, Long> counts = ids.isEmpty() ? Map.of() : subscriptions.countActiveByChannels(ids).stream()
                .collect(Collectors.toMap(ChannelSubscriptionRepository.ChannelCount::getChannelId,
                        ChannelSubscriptionRepository.ChannelCount::getTotal));
        var channels = result.getContent().stream().map(row -> {
            User channel = row.getChannel();
            return new PublicUserResponseDTO(channel.getId(), channel.getChannelName(), channel.getPictureUrl(),
                    channel.getSubscribers().longValue() + counts.getOrDefault(channel.getId(), 0L));
        }).toList();
        return new SubscriptionsResponseDTO(channels, page, size, result.getTotalElements(), result.getTotalPages());
    }

    private User requireViewer(String subject) {
        if (subject == null || subject.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        User viewer = users.findUserByGoogleSubject(subject);
        if (viewer == null || viewer.getRemovedAt() != null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Active account required");
        }
        return viewer;
    }

    private SubscriptionResponseDTO state(User channel, boolean subscribed) {
        return new SubscriptionResponseDTO(channel.getSubscribers().longValue()
                + subscriptions.countByChannel_IdAndSubscriber_RemovedAtIsNull(channel.getId()), subscribed);
    }
}
