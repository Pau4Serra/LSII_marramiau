
package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.CreateVideoRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.UpdateVideoMetadataRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.PublicVideoResponseDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.VideoAnalyticsResponseDTO;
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
import java.util.Locale;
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
        List<Category> categories;
        try {
            categories = request.meta().categories() == null ? List.of() : request.meta().categories().stream()
                    .map(Category::fromRequest).distinct().toList();
        } catch (IllegalArgumentException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid category", error);
        }
        if (request.meta().tags() != null) {
            for (String tag : request.meta().tags()) {
                if (tag == null || tag.isBlank() || tag.strip().length() > 100) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid tag");
                }
                video.getTags().add(new Tag(tag.strip()));
            }
        }
        media.upload(video.getId(), file, thumbnail);
        video.setLocalAvailable(media.isLocal());
        video.setOciAvailable(!media.isLocal());

        video.setTitle(request.title());
        video.setDescription(request.meta().description());
        video.setDuration(request.duration());

        video.setCategories(categories);

        video.setChannel(user);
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
                .filter(this::isAvailable)
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> filterVideos(String query, CategoryCode category) {
        if (category == null) return findVideosByName(query);
        return videoRepository.findByCategoryAndTitle(category, query == null ? "" : query.trim(), VideoStatus.ACTIVE)
                .stream().filter(this::isAvailable).map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> findVideosByTags(List<String> tags) {
        if (tags == null || tags.isEmpty() || tags.stream().anyMatch(
                tag -> tag == null || tag.isBlank() || tag.strip().length() > 100)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one valid tag is required");
        }
        List<String> normalized = tags.stream().map(String::strip)
                .map(tag -> tag.toLowerCase(Locale.ROOT)).distinct().toList();
        return videoRepository.findByAnyTag(normalized, VideoStatus.ACTIVE).stream()
                .filter(this::isAvailable).map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> getOwnVideos(String subject) {
        return videoRepository.findByChannel_GoogleSubjectAndStatus(subject, VideoStatus.ACTIVE)
                .stream().filter(this::isAvailable).map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> getUserVideos(UUID userId) {
        if (!userRepository.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
        return videoRepository.findByChannel_IdAndStatus(userId, VideoStatus.ACTIVE)
                .stream().filter(this::isAvailable).map(this::mapToResponse).toList();
    }

    // GET VIDEO BY ID

    @Transactional(readOnly = true)
    public Optional<PublicVideoResponseDTO> findVideoById(
            UUID videoId) {

        return videoRepository
                .findByIdAndStatus(
                        videoId, VideoStatus.ACTIVE)
                .filter(this::isAvailable)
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
                .filter(this::isAvailable)
                .map(this::mapToResponse)
                .toList();
    }

    // DELETION

    // Logical deletion is global: it hides the video in both storage modes.
    @Transactional
    public void deleteVideo(UUID videoId, String googleSubject) {
        if (googleSubject == null || googleSubject.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Login required");
        }
        Video video = videoRepository.findByIdAndChannel_GoogleSubject(videoId, googleSubject)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Video not found"));
        if (video.getStatus() != VideoStatus.REMOVED) {
            video.setStatus(VideoStatus.REMOVED);
            video.setRemovedDate(Instant.now());
        }
    }

    // ENTITY TO RESPONSE DTO

    @Transactional(readOnly = true)
    public List<PublicVideoResponseDTO> getLikedVideos(String googleSubject) {
        return videoRepository.findLikedVideosByGoogleSubject(googleSubject, VideoStatus.ACTIVE)
                .stream()
                .filter(this::isAvailable)
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<VideoAnalyticsResponseDTO> getAnalytics(String googleSubject) {
        return videoRepository.getAnalyticsByOwner(googleSubject).stream()
                .map(video -> new VideoAnalyticsResponseDTO(
                        video.getId(),
                        video.getTitle(),
                        media.urls(video.getId()).thumbnailUrl(),
                        video.getUploadDate(),
                        video.getStatus(),
                        video.getViewsCount(),
                        video.getLikeCount(),
                        video.getCommentCount()))
                .toList();
    }

    @Transactional
    public PublicVideoResponseDTO updateMetadata(UUID videoId, String subject, UpdateVideoMetadataRequestDTO request) {
        Video video = videoRepository.findActiveVideoForUpdate(videoId, VideoStatus.ACTIVE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Active video not found"));
        if (!video.getChannel().getGoogleSubject().equals(subject)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the video owner can edit metadata");
        }

        if (request.title() != null) {
            video.setTitle(request.title().strip());
        }
        if (request.description() != null) {
            video.setDescription(request.description());
        }
        if (request.categories() != null) {
            video.getCategories().clear();
            request.categories().stream().distinct().map(Category::new).forEach(video.getCategories()::add);
        }
        if (request.tags() != null) {
            video.getTags().clear();
            request.tags().stream().map(String::strip).distinct().map(Tag::new).forEach(video.getTags()::add);
        }
        return mapToResponse(video);
    }

    @Transactional
    public PublicVideoResponseDTO updateThumbnail(UUID videoId, String subject, MultipartFile thumbnail) {
        if (subject == null || subject.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Login required");
        }
        Video video = videoRepository.findActiveVideoForUpdate(videoId, VideoStatus.ACTIVE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Active video not found"));
        if (!video.getChannel().getGoogleSubject().equals(subject)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the video owner can edit the thumbnail");
        }
        if (!isAvailable(video)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Video unavailable in the selected storage");
        }
        if (thumbnail == null || thumbnail.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thumbnail is required");
        }
        if (!"image/webp".equals(thumbnail.getContentType())) {
            throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Expected a WEBP thumbnail");
        }
        media.updateThumbnail(videoId, thumbnail);
        return mapToResponse(video);
    }

    private boolean isAvailable(Video video) {
        return media.isLocal() ? video.isLocalAvailable() : video.isOciAvailable();
    }

    PublicVideoResponseDTO mapToResponse(Video video) {
        MediaStorageStrategy.UploadResponse urls = media.urls(video.getId());
        return new PublicVideoResponseDTO(
            video.getId(),
            video.getTitle(),
            video.getDuration(),
            video.getDescription(),
            urls.thumbnailUrl(),
            video.getChannel().getId(),
            video.getChannel().getChannelName(),
            video.getViewCount(),
            video.getLikeCount(),
            video.getCategories().stream().map(Category::getId).toList(),
            video.getUploadDate(),
            urls.videoUrl(),
            video.getTags().stream().map(Tag::getLabel).sorted().toList()
        );
    }
}
