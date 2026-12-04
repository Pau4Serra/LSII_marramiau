package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.*;
import com.tecnocampus.LS2.protube_back.persistance.VideoViewRepository;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WatchHistoryService {
    private final VideoViewRepository views;
    private final VideoService videos;
    private final MediaStorageContext media;

    public WatchHistoryService(VideoViewRepository views, VideoService videos, MediaStorageContext media) {
        this.views = views;
        this.videos = videos;
        this.media = media;
    }

    @Transactional(readOnly = true)
    public WatchHistoryResponseDTO get(String subject, int page, int size) {
        if (page < 0 || page > 100000 || size < 1 || size > 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid history page or size (1-50)");
        }
        var entries = views.history(subject, media.isLocal(), PageRequest.of(page, size));
        return new WatchHistoryResponseDTO(entries.stream()
                .map(e -> new WatchHistoryEntryResponseDTO(videos.mapToResponse(e.getVideo()), e.getLastViewedAt()))
                .toList(), entries.hasNext());
    }
}
