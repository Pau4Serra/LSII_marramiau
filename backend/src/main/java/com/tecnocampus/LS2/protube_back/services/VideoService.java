
package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.CreateVideoRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.PublicVideoResponseDTO;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoRepository;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageStrategy;

import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class VideoService {

    private final VideoRepository videoRepository;
    private final UserRepository userRepository;
    private final MediaStorageContext media;

    public VideoService(
            VideoRepository videoRepository,
            UserRepository userRepository,
            MediaStorageContext media) {

        this.videoRepository = videoRepository;
        this.userRepository = userRepository;
        this.media = media;
    }

    // UPLOAD VIDEO

    @Transactional
    public PublicVideoResponseDTO uploadVideo(
            CreateVideoRequestDTO request,
            MultipartFile file,
            MultipartFile thumbnail,
            OidcUser principal) {

        User user = userRepository.findUserByGoogleSubject(
                principal.getSubject()
        );

        if (user == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "User not found");
        }

        // Build Video entity and save to database
        Video video = new Video();
        if (request == null || request.title() == null || request.title().isBlank()
                || request.duration() == null || request.duration() <= 0 || request.meta() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid video metadata");
        }
        if (file == null || thumbnail == null || file.isEmpty() || thumbnail.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Video and thumbnail are required");
        }
        if (!"video/mp4".equals(file.getContentType()) || !"image/webp".equals(thumbnail.getContentType())) {
            throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Expected MP4 and WEBP files");
        }
        MediaStorageStrategy.UploadResponse uploaded = media.upload(video.getId(), file, thumbnail);

        video.setTitle(request.title());
        video.setDescription(request.meta().description());
        video.setDuration(request.duration());
        video.setThumbnail(uploaded.thumbnailUrl());

        video.setCategories(
                Category.fromMetadataList(
                        request.meta().categories()
                )
        );

        video.setChannel(user);
        video.setVideoUrl(uploaded.videoUrl());
        video.setStatus(VideoStatus.ACTIVE);
        video.setUploadDate(Instant.now());
        video.setViewCount(0L);
        video.setLikeCount(0);

        // Save to active videos database
        Video saved = videoRepository.save(video);

        return mapToResponse(saved);
    }

    // GET ALL VIDEOS

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> getVideos() {

        return videoRepository
                .findByStatus(VideoStatus.ACTIVE)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // GET VIDEO BY ID

    @Transactional(readOnly = true)
    public Optional<PublicVideoResponseDTO> findVideoById(
            UUID videoId) {

        return videoRepository
                .findByIdAndStatus(
                        videoId, VideoStatus.ACTIVE)
                .map(this::mapToResponse);
    }

    // SEARCH VIDEOS BY TITLE

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> findVideosByName(
            String query) {

        if (query == null || query.isBlank()) {
            return getVideos();
        }

        return videoRepository
                .findByTitleContainingIgnoreCaseAndStatus(
                        query.trim(),
                        VideoStatus.ACTIVE
                )
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // ENTITY TO RESPONSE DTO

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> getLikedVideos(String googleSubject) {
        return videoRepository.findLikedVideosByGoogleSubject(googleSubject, VideoStatus.ACTIVE)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    private PublicVideoResponseDTO mapToResponse(Video video) {
        return new PublicVideoResponseDTO(
                video.getId(),
                video.getTitle(),
                video.getDuration(),
                video.getDescription(),
                video.getThumbnail(),
                video.getChannel().getName(),
                video.getViewCount(),
                video.getLikeCount(),
                video.getCategories(),
                video.getUploadDate(),
                video.getVideoUrl()
        );
    }
}
