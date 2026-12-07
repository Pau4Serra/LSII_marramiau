package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.*;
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

import java.time.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "pro_tube.media.mode=oci",
        "pro_tube.media.base-url=https://media.example.test"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class VideoLikesAnalyticsIntegrationTest {
    @MockBean ClientRegistrationRepository registrations;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired VideoRepository videos;
    @Autowired VideoLikeRepository likes;
    @Autowired EntityManager entityManager;

    @Test
    void groupsByLocalDayAcrossSpringClockChangeAndIgnoresUndatedAndImportedLikes() throws Exception {
        var owner = user();
        var video = video(owner);
        video.setLikeCount(700);
        like(video, "2026-03-26T22:59:59Z"); // Before the lower bound in Madrid.
        like(video, "2026-03-28T22:59:59Z"); // March 28.
        like(video, "2026-03-28T23:00:00Z"); // March 29 starts at UTC+1.
        like(video, "2026-03-29T21:59:59Z");
        like(video, "2026-03-29T22:00:00Z"); // March 30 starts at UTC+2.
        like(video, "2026-03-30T22:00:00Z"); // Excluded upper bound.
        like(video(owner), "2026-03-29T12:00:00Z"); // Another video.
        var legacy = like(video, "2026-03-29T12:00:00Z");
        entityManager.createNativeQuery("update video_like set created_at = null where id = :id")
                .setParameter("id", legacy.getId()).executeUpdate();

        mvc.perform(get(url(video)).session(session(owner)).param("from", "2026-03-27").param("to", "2026-03-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoId").value(video.getId().toString()))
                .andExpect(jsonPath("$.timezone").value("Europe/Madrid"))
                .andExpect(jsonPath("$.points.length()").value(4))
                .andExpect(jsonPath("$.points[0].date").value("2026-03-27"))
                .andExpect(jsonPath("$.points[0].likes").value(0))
                .andExpect(jsonPath("$.points[1].date").value("2026-03-28"))
                .andExpect(jsonPath("$.points[1].likes").value(1))
                .andExpect(jsonPath("$.points[2].date").value("2026-03-29"))
                .andExpect(jsonPath("$.points[2].likes").value(2))
                .andExpect(jsonPath("$.points[3].date").value("2026-03-30"))
                .andExpect(jsonPath("$.points[3].likes").value(1));
        mvc.perform(get(url(video)).session(session(owner)).param("from", "2026-03-29").param("to", "2026-03-30")
                        .param("timezone", "UTC"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.timezone").value("UTC"))
                .andExpect(jsonPath("$.points[0].likes").value(2));
        assertEquals(700, videos.findById(video.getId()).orElseThrow().getLikeCount());
    }

    @Test
    void includesBothOccurrencesOfTheRepeatedHourInAutumn() throws Exception {
        var owner = user();
        var video = video(owner);
        like(video, "2026-10-24T21:59:59Z"); // Before October 25 in Madrid.
        like(video, "2026-10-24T22:00:00Z"); // Start of a 25-hour day.
        like(video, "2026-10-25T00:30:00Z"); // 02:30 UTC+2.
        like(video, "2026-10-25T01:30:00Z"); // 02:30 UTC+1.
        like(video, "2026-10-25T22:59:59Z");
        like(video, "2026-10-25T23:00:00Z"); // Next day: excluded.
        mvc.perform(get(url(video)).session(session(owner)).param("from", "2026-10-25").param("to", "2026-10-26"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.points.length()").value(1))
                .andExpect(jsonPath("$.points[0].likes").value(4));
    }

    @Test
    void requiresOwnershipAndSessionButAllowsPendingAndRemovedOwnedVideos() throws Exception {
        var owner = user();
        var other = user();
        var video = video(owner);
        mvc.perform(get(url(video)).param("from", "2026-01-01").param("to", "2026-01-02"))
                .andExpect(status().is3xxRedirection());
        mvc.perform(get(url(video)).session(session(other)).param("from", "2026-01-01").param("to", "2026-01-02"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/users/me/video-analytics/" + UUID.randomUUID() + "/likes")
                        .session(session(owner)).param("from", "2026-01-01").param("to", "2026-01-02"))
                .andExpect(status().isNotFound());
        for (var state : VideoStatus.values()) {
            video.setStatus(state);
            mvc.perform(get(url(video)).session(session(owner)).param("from", "2026-01-01").param("to", "2026-01-02"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.points.length()").value(1))
                    .andExpect(jsonPath("$.points[0].likes").value(0));
        }
    }

    @Test
    void validatesRequiredDatesRangeAndTimezoneAndAccepts366Days() throws Exception {
        var owner = user();
        var video = video(owner);
        for (String[] range : List.of(new String[]{"2026-01-01", "2026-01-01"},
                new String[]{"2026-02-01", "2026-01-01"}, new String[]{"2025-01-01", "2026-01-03"},
                new String[]{"bad", "2026-01-01"}, new String[]{"2026-01-01", "bad"})) {
            mvc.perform(get(url(video)).session(session(owner)).param("from", range[0]).param("to", range[1]))
                    .andExpect(status().isBadRequest());
        }
        for (String zone : List.of("Bad/Zone", "+01:00", "SystemV/EST5EDT")) {
            mvc.perform(get(url(video)).session(session(owner)).param("from", "2026-01-01").param("to", "2026-01-02")
                            .param("timezone", zone)).andExpect(status().isBadRequest());
        }
        mvc.perform(get(url(video)).session(session(owner)).param("from", "2026-01-01"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(url(video)).session(session(owner)).param("to", "2026-01-02"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(url(video)).session(session(owner)).param("from", "2024-01-01").param("to", "2025-01-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.points.length()").value(366))
                .andExpect(jsonPath("$.points[365].date").value("2024-12-31"))
                .andExpect(jsonPath("$.points[365].likes").value(0));
    }

    @Test
    void newlyCreatedLikeIsDatedAndRepeatedPutDoesNotDuplicateTheDailyCount() throws Exception {
        var owner = user();
        var viewer = user();
        var video = video(owner);
        String likeUrl = "/api/videos/" + video.getId() + "/like";
        mvc.perform(put(likeUrl).session(session(viewer))).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        var saved = likes.findByVideo_IdAndUser_Id(video.getId(), viewer.getId()).orElseThrow();
        assertNotNull(saved.getCreatedAt());
        Instant original = saved.getCreatedAt();
        mvc.perform(put(likeUrl).session(session(viewer))).andExpect(status().isOk());
        entityManager.flush();
        entityManager.clear();
        assertEquals(original, likes.findByVideo_IdAndUser_Id(video.getId(), viewer.getId()).orElseThrow().getCreatedAt());
        LocalDate day = original.atZone(ZoneOffset.UTC).toLocalDate();
        mvc.perform(get(url(video)).session(session(owner)).param("from", day.toString()).param("to", day.plusDays(1).toString())
                        .param("timezone", "UTC"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.points[0].likes").value(1));
    }

    private User user() {
        String subject = "likes-analytics-" + UUID.randomUUID();
        return users.saveAndFlush(new User(subject, subject + "@example.com", subject, null, null, false));
    }

    private Video video(User owner) {
        var video = new Video();
        video.setTitle("Video " + UUID.randomUUID());
        video.setChannel(owner);
        video.setDuration(60);
        video.setUploadDate(Instant.now());
        video.setStatus(VideoStatus.ACTIVE);
        video.setOciAvailable(true);
        return videos.saveAndFlush(video);
    }

    private VideoLike like(Video video, String instant) {
        var like = new VideoLike();
        like.setVideo(video);
        like.setUser(user());
        like.setCreatedAt(Instant.parse(instant));
        return likes.saveAndFlush(like);
    }

    private String url(Video video) {
        return "/api/users/me/video-analytics/" + video.getId() + "/likes";
    }

    private MockHttpSession session(User user) {
        var principal = mock(OidcUser.class);
        when(principal.getSubject()).thenReturn(user.getGoogleSubject());
        var auth = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
        var session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(auth));
        return session;
    }
}
