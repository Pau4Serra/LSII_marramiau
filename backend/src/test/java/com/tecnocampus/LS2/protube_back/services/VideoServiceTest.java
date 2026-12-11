package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.model.CategoryCode;
import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.model.VideoStatus;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.CreateVideoRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.VideoMetadataRequestDTO;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoRepository;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageStrategy.UploadResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VideoServiceTest {
    @Mock VideoRepository videos;
    @Mock UserRepository users;
    @Mock MediaStorageContext media;
    @InjectMocks VideoService service;

    @Test
    void listsSearchesAndFindsActiveVideos() {
        var video = new Video();
        video.setId(UUID.randomUUID());
        video.setTitle("First video");
        video.setDuration(125);
        var channel = new User();
        channel.setName("Channel");
        channel.setId(UUID.randomUUID());
        channel.setChannelName("Public channel");
        video.setChannel(channel);
        video.setOciAvailable(true);
        when(media.urls(video.getId())).thenReturn(new UploadResponse(video.getId(),
                "https://example.com/media/" + video.getId() + "/video.mp4", "thumbnail"));

        when(videos.findByStatus(VideoStatus.ACTIVE)).thenReturn(List.of(video));
        when(videos.findByTitleContainingIgnoreCaseAndStatus("First", VideoStatus.ACTIVE)).thenReturn(List.of(video));
        when(videos.findByIdAndStatus(video.getId(), VideoStatus.ACTIVE)).thenReturn(Optional.of(video));

        var response = service.getVideos().getFirst();
        assertEquals("First video", response.title());
        assertEquals("Public channel", response.channelName());
        assertEquals(channel.getId(), response.channelId());
        assertEquals(List.of(response), service.findVideosByName(" First "));
        assertEquals(List.of(response), service.findVideosByName(" "));
        assertEquals(Optional.of(response), service.findVideoById(video.getId()));
        assertTrue(service.findVideoById(UUID.randomUUID()).isEmpty());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void uploadsAndPersistsVideoForKnownUser(boolean localMode) {
        when(media.isLocal()).thenReturn(localMode);
        var principal = mock(OidcUser.class);
        when(principal.getSubject()).thenReturn("subject");
        var channel = new User();
        channel.setName("Channel");
        channel.setChannelName("Channel");
        var file = new MockMultipartFile("file", "video.mp4", "video/mp4", new byte[] {1});
        var thumbnail = new MockMultipartFile("thumbnail", "thumbnail.webp", "image/webp", new byte[] {2});
        when(users.findUserByGoogleSubject("subject")).thenReturn(channel);
        when(media.upload(any(UUID.class), same(file), same(thumbnail))).thenAnswer(call ->
                new UploadResponse(call.getArgument(0), "https://example.com/video.mp4", "https://example.com/thumbnail.webp"));
        when(media.urls(any(UUID.class))).thenAnswer(call ->
                new UploadResponse(call.getArgument(0), "https://example.com/video.mp4", "https://example.com/thumbnail.webp"));
        when(videos.save(any(Video.class))).thenAnswer(call -> {
            Video video = call.getArgument(0);
            assertSame(channel, video.getChannel());
            assertEquals(VideoStatus.ACTIVE, video.getStatus());
            assertEquals(!localMode, video.isOciAvailable());
            assertEquals(localMode, video.isLocalAvailable());
            return video;
        });

        var metadata = new VideoMetadataRequestDTO("Description", List.of("FILM_AND_ANIMATION", "Music", "MUSIC"), List.of(" live ", "live"), 0L, 0, "", 0);
        var response = service.uploadVideo(new CreateVideoRequestDTO("Video", 25, metadata), file, thumbnail, principal);
        assertEquals("https://example.com/video.mp4", response.videoUrl());
        verify(media).upload(eq(response.id()), same(file), same(thumbnail));
        assertEquals("Channel", response.channelName());
        assertEquals(List.of(CategoryCode.FILM_AND_ANIMATION,
                CategoryCode.MUSIC), response.categories());
        assertEquals(List.of("live", "live"), response.tags());
    }

    @Test
    void rejectsUnknownUploadCategoriesBeforeWritingMedia() {
        var principal = mock(OidcUser.class);
        when(principal.getSubject()).thenReturn("owner");
        when(users.findUserByGoogleSubject("owner")).thenReturn(new User());
        var metadata = new VideoMetadataRequestDTO("Description", List.of("not-a-category"), List.of(), 0L, 0, "", 0);
        var file = new MockMultipartFile("file", "video.mp4", "video/mp4", new byte[]{1});
        var thumbnail = new MockMultipartFile("thumbnail", "thumbnail.webp", "image/webp", new byte[]{1});
        var error = assertThrows(ResponseStatusException.class, () -> service.uploadVideo(new CreateVideoRequestDTO("Title", 1, metadata), file, thumbnail, principal));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verifyNoInteractions(media, videos);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void categoryFiltersRespectStorageMode(boolean localMode) {
        var visible = new Video(); var hidden = new Video();
        visible.setLocalAvailable(localMode); visible.setOciAvailable(!localMode);
        hidden.setLocalAvailable(!localMode); hidden.setOciAvailable(localMode);
        visible.setChannel(new User()); visible.setDuration(1);
        when(media.isLocal()).thenReturn(localMode);
        when(media.urls(visible.getId())).thenReturn(new UploadResponse(visible.getId(), "video", "thumbnail"));
        when(videos.findByCategoryAndTitle(CategoryCode.MUSIC, "guitar", VideoStatus.ACTIVE)).thenReturn(List.of(visible, hidden));
        assertEquals(List.of(visible.getId()), service.filterVideos(" guitar ", CategoryCode.MUSIC).stream().map(v -> v.id()).toList());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void tagSearchNormalizesLabelsAndRespectsStorageMode(boolean localMode) {
        var visible = new Video();
        var hidden = new Video();
        visible.setLocalAvailable(localMode);
        visible.setOciAvailable(!localMode);
        hidden.setLocalAvailable(!localMode);
        hidden.setOciAvailable(localMode);
        visible.setChannel(new User());
        visible.setDuration(1);
        when(media.isLocal()).thenReturn(localMode);
        when(media.urls(visible.getId())).thenReturn(new UploadResponse(visible.getId(), "video", "thumbnail"));
        when(videos.findByAnyTag(List.of("blow", "pop"), VideoStatus.ACTIVE)).thenReturn(List.of(visible, hidden));
        assertEquals(List.of(visible.getId()), service.findVideosByTags(List.of(" Blow ", "POP", "blow"))
                .stream().map(v -> v.id()).toList());
    }

    @Test
    void tagSearchRejectsMissingEmptyAndInvalidTags() {
        for (List<String> tags : java.util.Arrays.<List<String>>asList(
                null, List.of(), List.of(" "), List.of("x".repeat(101)), java.util.Arrays.asList("live", null))) {
            var error = assertThrows(ResponseStatusException.class, () -> service.findVideosByTags(tags));
            assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        }
        verifyNoInteractions(videos, media);
    }

    @Test
    void filtersEveryReadByTheSelectedStorageWithoutModifyingRecords() {
        var local = new Video();
        local.setLocalAvailable(true);
        local.setTitle("Local");
        local.setDuration(1);
        var oci = new Video();
        oci.setOciAvailable(true);
        oci.setTitle("OCI");
        oci.setDuration(1);
        var both = new Video();
        both.setLocalAvailable(true);
        both.setOciAvailable(true);
        both.setTitle("Both");
        both.setDuration(1);
        var channel = new User();
        for (var video : List.of(local, oci, both)) video.setChannel(channel);
        when(videos.findByStatus(VideoStatus.ACTIVE)).thenReturn(List.of(local, oci, both));
        when(videos.findByTitleContainingIgnoreCaseAndStatus("query", VideoStatus.ACTIVE)).thenReturn(List.of(local, oci, both));
        when(videos.findLikedVideosByGoogleSubject("user", VideoStatus.ACTIVE)).thenReturn(List.of(local, oci, both));
        when(videos.findByIdAndStatus(local.getId(), VideoStatus.ACTIVE)).thenReturn(Optional.of(local));
        when(videos.findByIdAndStatus(oci.getId(), VideoStatus.ACTIVE)).thenReturn(Optional.of(oci));
        when(media.urls(any(UUID.class))).thenAnswer(call -> new UploadResponse(call.getArgument(0), "video", "thumbnail"));
        for (boolean localMode : List.of(true, false)) {
            when(media.isLocal()).thenReturn(localMode);
            var expected = List.of(localMode ? local.getId() : oci.getId(), both.getId());
            assertEquals(expected, service.getVideos().stream().map(v -> v.id()).toList());
            assertEquals(expected, service.findVideosByName("query").stream().map(v -> v.id()).toList());
            assertEquals(expected, service.getLikedVideos("user").stream().map(v -> v.id()).toList());
            assertEquals(localMode, service.findVideoById(local.getId()).isPresent());
            assertEquals(!localMode, service.findVideoById(oci.getId()).isPresent());
        }
        verify(videos, never()).save(any());
        assertFalse(local.isOciAvailable());
        assertFalse(oci.isLocalAvailable());
    }

    @Test
    void logicalDeletionIsIdempotentAndDoesNotTouchStorageOrAvailability() {
        var video = new Video();
        video.setStatus(VideoStatus.ACTIVE);
        video.setLocalAvailable(true);
        video.setOciAvailable(true);
        video.setLikeCount(7);
        when(videos.findByIdAndChannel_GoogleSubject(video.getId(), "owner")).thenReturn(Optional.of(video));
        service.deleteVideo(video.getId(), "owner");
        assertEquals(VideoStatus.REMOVED, video.getStatus());
        var removedDate = video.getRemovedDate();
        assertNotNull(removedDate);
        service.deleteVideo(video.getId(), "owner");
        assertEquals(removedDate, video.getRemovedDate());
        assertTrue(video.isLocalAvailable());
        assertTrue(video.isOciAvailable());
        assertEquals(7, video.getLikeCount());
        verifyNoInteractions(media, users);
        verify(videos, never()).delete(any());
    }

    @Test
    void deletionRequiresLoginAndDoesNotRevealOtherOwnersVideos() {
        UUID id = UUID.randomUUID();
        for (String subject : new String[]{null, "", " "}) {
            var error = assertThrows(ResponseStatusException.class, () -> service.deleteVideo(id, subject));
            assertEquals(HttpStatus.UNAUTHORIZED, error.getStatusCode());
        }
        verifyNoInteractions(videos, media, users);
        var error = assertThrows(ResponseStatusException.class, () -> service.deleteVideo(id, "other-owner"));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        verify(videos).findByIdAndChannel_GoogleSubject(id, "other-owner");
    }

    @Test
    void ownerCanAlsoRemoveAnUnpublishedVideo() {
        var video = new Video();
        when(videos.findByIdAndChannel_GoogleSubject(video.getId(), "owner")).thenReturn(Optional.of(video));
        service.deleteVideo(video.getId(), "owner");
        assertEquals(VideoStatus.REMOVED, video.getStatus());
        assertNotNull(video.getRemovedDate());
        verifyNoInteractions(media);
    }

    @Test
    void rejectsUploadForUnknownUserBeforeSendingMedia() {
        var principal = mock(OidcUser.class);
        when(principal.getSubject()).thenReturn("unknown");
        var request = new CreateVideoRequestDTO("Video", 25, null);
        var file = new MockMultipartFile("file", new byte[] {1});

        var error = assertThrows(ResponseStatusException.class, () -> service.uploadVideo(request, file, file, principal));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        verifyNoInteractions(media, videos);
    }
}
