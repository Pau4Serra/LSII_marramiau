package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.*;
import com.tecnocampus.LS2.protube_back.services.media.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VideoThumbnailServiceTest {
    @Mock VideoRepository videos;
    @Mock UserRepository users;
    @Mock MediaStorageContext media;
    @InjectMocks VideoService service;

    private final MockMultipartFile thumbnail = new MockMultipartFile(
            "thumbnail", "new.webp", "image/webp", new byte[]{8, 9});

    private Video ownedVideo() {
        var video = new Video();
        var owner = new User();
        owner.setGoogleSubject("owner");
        owner.setName("Channel");
        video.setChannel(owner);
        video.setTitle("Original title");
        video.setDuration(60);
        video.setLocalAvailable(true);
        video.setOciAvailable(true);
        when(videos.findActiveVideoForUpdate(video.getId(), VideoStatus.ACTIVE)).thenReturn(Optional.of(video));
        return video;
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void ownerCanReplaceThumbnailInEitherStorageWithoutChangingVideoMetadata(boolean local) {
        var video = ownedVideo();
        when(media.isLocal()).thenReturn(local);
        var urls = new MediaStorageStrategy.UploadResponse(video.getId(), "video.mp4", "thumbnail.webp");
        when(media.urls(video.getId())).thenReturn(urls);
        var result = service.updateThumbnail(video.getId(), "owner", thumbnail);
        assertEquals(video.getId(), result.id());
        assertEquals("thumbnail.webp", result.thumbnail());
        assertEquals("video.mp4", result.videoUrl());
        assertEquals("Original title", result.title());
        assertEquals(60, result.duration());
        assertTrue(video.isLocalAvailable());
        assertTrue(video.isOciAvailable());
        verify(media).updateThumbnail(video.getId(), thumbnail);
        verifyNoInteractions(users);
        verify(videos, never()).save(any());
    }

    @Test
    void rejectsAnonymousRequestsBeforeReadingOrWritingAnything() {
        for (String subject : new String[]{null, "", " "}) {
            assertStatus(HttpStatus.UNAUTHORIZED, () -> service.updateThumbnail(UUID.randomUUID(), subject, thumbnail));
        }
        verifyNoInteractions(videos, media, users);
    }

    @Test
    void rejectsUnknownOrInactiveVideosAndOtherOwnersBeforeWritingMedia() {
        assertStatus(HttpStatus.NOT_FOUND, () -> service.updateThumbnail(UUID.randomUUID(), "owner", thumbnail));
        var video = ownedVideo();
        assertStatus(HttpStatus.FORBIDDEN, () -> service.updateThumbnail(video.getId(), "other", thumbnail));
        verifyNoInteractions(media);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsVideosUnavailableInTheSelectedStorage(boolean local) {
        var video = ownedVideo();
        video.setLocalAvailable(!local);
        video.setOciAvailable(local);
        when(media.isLocal()).thenReturn(local);
        assertStatus(HttpStatus.NOT_FOUND, () -> service.updateThumbnail(video.getId(), "owner", thumbnail));
        verify(media, never()).updateThumbnail(any(), any());
    }

    @Test
    void rejectsMissingEmptyOrNonWebpFilesBeforeWritingMedia() {
        var video = ownedVideo();
        assertStatus(HttpStatus.BAD_REQUEST, () -> service.updateThumbnail(video.getId(), "owner", null));
        assertStatus(HttpStatus.BAD_REQUEST, () -> service.updateThumbnail(video.getId(), "owner",
                new MockMultipartFile("thumbnail", new byte[0])));
        for (String contentType : new String[]{null, "image/png", "video/mp4"}) {
            assertStatus(HttpStatus.UNSUPPORTED_MEDIA_TYPE, () -> service.updateThumbnail(video.getId(), "owner",
                    new MockMultipartFile("thumbnail", "fake.webp", contentType, new byte[]{1})));
        }
        verify(media, never()).updateThumbnail(any(), any());
    }

    @Test
    void storageFailureIsNotReportedAsASuccess() {
        var video = ownedVideo();
        doThrow(new ResponseStatusException(HttpStatus.BAD_GATEWAY)).when(media).updateThumbnail(video.getId(), thumbnail);
        assertStatus(HttpStatus.BAD_GATEWAY, () -> service.updateThumbnail(video.getId(), "owner", thumbnail));
        assertEquals("Original title", video.getTitle());
        verify(media, never()).urls(any());
    }

    private void assertStatus(HttpStatus status, org.junit.jupiter.api.function.Executable action) {
        assertEquals(status, assertThrows(ResponseStatusException.class, action).getStatusCode());
    }
}
