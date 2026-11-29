package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.*;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import com.tecnocampus.LS2.protube_back.services.media.LocalMediaStorage;
import com.tecnocampus.LS2.protube_back.services.media.OciMediaClientService;
import com.tecnocampus.LS2.protube_back.services.VideoService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "pro_tube.media.mode=oci")
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class VideoDeletionIntegrationTest {
    @MockBean ClientRegistrationRepository registrations;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired VideoRepository videos;
    @Autowired CommentRepository comments;
    @Autowired VideoLikeRepository likes;
    @Autowired EntityManager entityManager;

    @Test
    void onlyOwnerCanRemoveVideoAndItsMetadataSurvivesWithoutPublicCatalogAccess() throws Exception {
        var owner = users.saveAndFlush(new User("delete-owner", "owner@example.com", "Owner", null, null, false));
        var viewer = users.saveAndFlush(new User("delete-viewer", "viewer@example.com", "Viewer", null, null, false));
        var video = new Video();
        video.setTitle("Deletion fixture");
        video.setDuration(10);
        video.setChannel(owner);
        video.setUploadDate(Instant.parse("2026-01-01T00:00:00Z"));
        video.setStatus(VideoStatus.ACTIVE);
        video.setLocalAvailable(true);
        video.setOciAvailable(true);
        video.setLikeCount(1);
        var comment = new Comment();
        comment.setVideo(video);
        comment.setContent("Preserve this comment");
        comment.setAuthorDisplayName("Viewer");
        comment.setCreatedAt(Instant.now());
        video.getComments().add(comment);
        videos.saveAndFlush(video);
        var like = new VideoLike();
        like.setVideo(video);
        like.setUser(viewer);
        likes.saveAndFlush(like);
        UUID id = video.getId();
        String url = "/api/videos/" + id;
        var ownerSession = session("delete-owner");
        var viewerSession = session("delete-viewer");

        mvc.perform(get(url)).andExpect(status().isOk());
        mvc.perform(patch(url)).andExpect(status().is3xxRedirection());
        mvc.perform(patch(url).session(viewerSession)).andExpect(status().isNotFound());
        mvc.perform(patch("/api/videos/" + UUID.randomUUID()).session(ownerSession)).andExpect(status().isNotFound());
        mvc.perform(patch("/api/videos/not-a-uuid").session(ownerSession)).andExpect(status().isBadRequest());
        assertEquals(VideoStatus.ACTIVE, video.getStatus());
        assertNull(video.getRemovedDate());

        mvc.perform(patch(url).session(ownerSession)).andExpect(status().isOk())
                .andExpect(content().string("Video deleted successfully"));
        entityManager.flush();
        entityManager.clear();
        var removed = videos.findById(id).orElseThrow();
        assertEquals(VideoStatus.REMOVED, removed.getStatus());
        assertNotNull(removed.getRemovedDate());
        Instant date = removed.getRemovedDate();
        assertTrue(removed.isLocalAvailable());
        assertTrue(removed.isOciAvailable());
        assertEquals("Deletion fixture", removed.getTitle());
        assertEquals(Instant.parse("2026-01-01T00:00:00Z"), removed.getUploadDate());
        assertEquals(1, removed.getLikeCount());
        assertEquals(1, removed.getComments().size());
        assertEquals(1, likes.count());

        mvc.perform(patch(url).session(ownerSession)).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        assertEquals(date, videos.findById(id).orElseThrow().getRemovedDate());
        mvc.perform(get(url)).andExpect(status().isNotFound());
        mvc.perform(get("/api/videos")).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/videos/search/Deletion")).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/users/me/liked-videos").session(viewerSession)).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(url + "/comments")).andExpect(status().isNotFound());
        mvc.perform(get(url + "/like")).andExpect(status().isNotFound());
        mvc.perform(put(url + "/like").session(viewerSession)).andExpect(status().isNotFound());
        assertEquals(1, videos.count());
        assertEquals(1, comments.count());
        assertEquals(1, likes.count());
        var local = mock(LocalMediaStorage.class);
        var oci = mock(OciMediaClientService.class);
        for (String mode : List.of("local", "oci")) {
            var service = new VideoService(videos, users, new MediaStorageContext(local, oci, mode));
            assertTrue(service.getVideos().isEmpty());
            assertTrue(service.findVideoById(id).isEmpty());
            assertTrue(service.findVideosByName("Deletion").isEmpty());
            assertTrue(service.getLikedVideos("delete-viewer").isEmpty());
        }
        verifyNoInteractions(local, oci);
    }

    private MockHttpSession session(String subject) {
        var user = mock(OidcUser.class);
        when(user.getSubject()).thenReturn(subject);
        var authentication = UsernamePasswordAuthenticationToken.authenticated(user, null, List.of());
        var session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(authentication));
        return session;
    }
}
