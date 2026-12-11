package com.tecnocampus.LS2.protube_back.persistance;

import com.tecnocampus.LS2.protube_back.model.ChannelSubscription;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChannelSubscriptionRepository extends JpaRepository<ChannelSubscription, UUID> {
    Optional<ChannelSubscription> findBySubscriber_IdAndChannel_Id(UUID subscriberId, UUID channelId);

    long countByChannel_IdAndSubscriber_RemovedAtIsNull(UUID channelId);

    @EntityGraph(attributePaths = "channel")
    Page<ChannelSubscription> findBySubscriber_IdAndChannel_RemovedAtIsNull(UUID subscriberId, Pageable pageable);

    interface ChannelCount {
        UUID getChannelId();
        long getTotal();
    }

    @Query("select s.channel.id as channelId, count(s) as total from ChannelSubscription s "
            + "where s.channel.id in :ids and s.subscriber.removedAt is null group by s.channel.id")
    List<ChannelCount> countActiveByChannels(@Param("ids") Collection<UUID> ids);
}
