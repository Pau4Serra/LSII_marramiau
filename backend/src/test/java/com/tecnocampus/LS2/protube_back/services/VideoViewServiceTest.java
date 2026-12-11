package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.*;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VideoViewServiceTest {
    @Mock VideoRepository videos;
    @Mock UserRepository users;
    @Mock VideoViewRepository views;
    @Mock MediaStorageContext media;
    @InjectMocks VideoViewService service;

    @Test
    void acceptsLocalPlaybackWithoutChangingImportedTotalsAndDeduplicatesRetries() {
        var video = new Video();
        video.setLocalAvailable(true);
        video.setViewCount(100L);
        var key = UUID.randomUUID();
        when(media.isLocal()).thenReturn(true);
        when(videos.findActiveVideoForUpdate(video.getId(), VideoStatus.ACTIVE)).thenReturn(Optional.of(video));
        var response = service.record(video.getId(), key, null);
        assertTrue(response.recorded());
        assertEquals(101, response.viewsCount());
        var saved = ArgumentCaptor.forClass(VideoView.class);
        verify(views).save(saved.capture());
        assertNull(saved.getValue().getUser());
        assertEquals(key, saved.getValue().getPlaybackId());
        when(views.existsByVideo_IdAndPlaybackId(video.getId(), key)).thenReturn(true);
        assertFalse(service.record(video.getId(), key, null).recorded());
        assertEquals(101, video.getViewCount());
        verifyNoInteractions(users);
        verify(views, times(1)).save(any());
    }

    @Test
    void rejectsUnknownAuthenticatedUserAndUnavailableVideoWithoutSavingAnything() {
        var video = new Video();
        video.setOciAvailable(true);
        when(videos.findActiveVideoForUpdate(video.getId(), VideoStatus.ACTIVE)).thenReturn(Optional.of(video));
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.record(video.getId(), UUID.randomUUID(), "missing")).getStatusCode());
        video.setOciAvailable(false);
        assertThrows(ResponseStatusException.class, () -> service.record(video.getId(), UUID.randomUUID(), null));
        when(media.isLocal()).thenReturn(true);
        assertThrows(ResponseStatusException.class, () -> service.record(video.getId(), UUID.randomUUID(), null));
        assertThrows(ResponseStatusException.class, () -> service.record(UUID.randomUUID(), UUID.randomUUID(), null));
        verify(views, never()).save(any());
        assertEquals(0, video.getViewCount());
    }
}
