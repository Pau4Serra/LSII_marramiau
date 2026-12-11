package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.services.VideoService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VideosControllerTest {

    @InjectMocks
    VideosController videosController;

    @Mock
    VideoService videoService;

    @Test
    void getVideosReturnsServiceResponse() {
        when(videoService.filterVideos(null, null)).thenReturn(List.of());
        assertTrue(videosController.getVideos(null).getBody().isEmpty());
    }

    @Test
    void getVideoUsesRequestedId() {
        UUID id = UUID.randomUUID();
        when(videoService.findVideoById(id)).thenReturn(Optional.empty());
        assertTrue(videosController.getVideo(id).getBody() == null);
    }

    @Test
    void tagEndpointPassesRequestedTagsToService() {
        var tags = List.of("Blow", "Pop");
        when(videoService.findVideosByTags(tags)).thenReturn(List.of());
        assertEquals(List.of(), videosController.getVideosByTags(tags).getBody());
        org.mockito.Mockito.verify(videoService).findVideosByTags(tags);
    }

    @Test
    void searchAndUploadEndpointsReturnExpectedResponses() {
        when(videoService.filterVideos("test", null)).thenReturn(List.of());
        assertEquals(List.of(), videosController.getVideosByName("test", null).getBody());
        var metadata = new com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.CreateVideoRequestDTO("Video", 25, null);
        var file = new org.springframework.mock.web.MockMultipartFile("file", new byte[] {1});
        var thumbnail = new org.springframework.mock.web.MockMultipartFile("thumbnail", new byte[] {2});
        var user = org.mockito.Mockito.mock(org.springframework.security.oauth2.core.oidc.user.OidcUser.class);
        assertEquals(201, videosController.uploadVideo(metadata, file, thumbnail, user).getStatusCode().value());
        org.mockito.Mockito.verify(videoService).uploadVideo(metadata, file, thumbnail, user);
    }

    @Test
    void deletionUsesTheAuthenticatedSubjectAndUuid() {
        UUID id = UUID.randomUUID();
        var user = org.mockito.Mockito.mock(org.springframework.security.oauth2.core.oidc.user.OidcUser.class);
        when(user.getSubject()).thenReturn("owner-subject");
        assertEquals(200, videosController.deleteVideo(id, user).getStatusCode().value());
        org.mockito.Mockito.verify(videoService).deleteVideo(id, "owner-subject");
        videosController.deleteVideo(id, null);
        org.mockito.Mockito.verify(videoService).deleteVideo(id, null);
    }
}
