package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.VideoStatus;
import com.tecnocampus.LS2.protube_back.model.VideoView;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.RecordViewResponseDTO;
import com.tecnocampus.LS2.protube_back.persistance.*;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.UUID;

@Service
public class VideoViewService {
    private final VideoRepository videos;
    private final UserRepository users;
    private final VideoViewRepository views;
    private final MediaStorageContext media;

    public VideoViewService(VideoRepository videos, UserRepository users, VideoViewRepository views,
                            MediaStorageContext media) {
        this.videos = videos;
        this.users = users;
        this.views = views;
        this.media = media;
    }

    @Transactional
    public RecordViewResponseDTO record(UUID videoId, UUID playbackId, String subject) {
        // All writers lock the video before checking the playback key. Concurrent retries
        // therefore see the committed event; the event and total commit atomically.
        var video = videos.findActiveVideoForUpdate(videoId, VideoStatus.ACTIVE)
                .filter(v -> media.isLocal() ? v.isLocalAvailable() : v.isOciAvailable())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Active video not found"));
        if (views.existsByVideo_IdAndPlaybackId(videoId, playbackId)) {
            return new RecordViewResponseDTO(false, video.getViewCount());
        }
        var user = subject == null ? null : users.findUserByGoogleSubject(subject);
        if (subject != null && user == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
        views.save(new VideoView(video, user, Instant.now(), playbackId));
        video.setViewCount(video.getViewCount() + 1);
        return new RecordViewResponseDTO(true, video.getViewCount());
    }
}
