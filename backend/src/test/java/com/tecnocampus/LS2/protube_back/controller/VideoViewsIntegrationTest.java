package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.*;
import com.tecnocampus.LS2.protube_back.services.VideoViewService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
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
class VideoViewsIntegrationTest {
    @MockBean ClientRegistrationRepository registrations;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired VideoRepository videos;
    @Autowired VideoViewRepository views;
    @Autowired VideoViewService service;
    @Autowired PlatformTransactionManager transactions;
    @Autowired EntityManager entityManager;

    @Test
    void recordsAnonymousAndAuthenticatedViewsWithoutBackfillingImportedTotals() throws Exception {
        var owner = user();
        var viewer = user();
        var video = video(owner);
        video.setViewCount(700L);
        videos.saveAndFlush(video);
        String url = "/api/videos/" + video.getId() + "/views";
        UUID playback = UUID.randomUUID();
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(body(playback)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recorded").value(true))
                .andExpect(jsonPath("$.viewsCount").value(701));
        // A later login must not attribute an earlier anonymous playback to that account.
        mvc.perform(post(url).session(session(viewer)).contentType(MediaType.APPLICATION_JSON).content(body(playback)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recorded").value(false))
                .andExpect(jsonPath("$.viewsCount").value(701));
        mvc.perform(get("/api/users/me/history").session(session(viewer)))
                .andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(post(url).session(session(viewer)).contentType(MediaType.APPLICATION_JSON).content(body(UUID.randomUUID())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.viewsCount").value(702));
        entityManager.flush();
        entityManager.clear();
        var events = views.findAll().stream().filter(e -> e.getVideo().getId().equals(video.getId())).toList();
        assertEquals(2, events.size());
        assertEquals(1, events.stream().filter(e -> e.getUser() == null).count());
        assertTrue(events.stream().allMatch(e -> e.getViewedAt() != null));
        mvc.perform(get("/api/users/me/history").session(session(viewer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].video.id").value(video.getId().toString()));
        mvc.perform(get("/api/users/me/history").session(session(owner)))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void groupsHistoryBeforePaginationAndHidesOtherUsersAndUnplayableVideos() throws Exception {
        var owner = user();
        var viewer = user();
        var other = user();
        var first = video(owner);
        var second = video(owner);
        var removed = video(owner);
        removed.setStatus(VideoStatus.REMOVED);
        var pending = video(owner);
        pending.setStatus(VideoStatus.PENDING);
        var unavailable = video(owner);
        unavailable.setOciAvailable(false);
        var privateToOther = video(owner);
        event(first, viewer, "2026-03-01T10:00:00Z");
        event(second, viewer, "2026-03-02T10:00:00Z");
        event(first, viewer, "2026-03-03T10:00:00Z");
        for (var hidden : List.of(removed, pending, unavailable)) event(hidden, viewer, "2026-03-04T10:00:00Z");
        event(privateToOther, other, "2026-03-05T10:00:00Z");
        entityManager.flush();
        entityManager.clear();
        String url = "/api/users/me/history";
        mvc.perform(get(url).session(session(viewer)).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].video.id").value(first.getId().toString()))
                .andExpect(jsonPath("$.items[0].lastViewedAt").value("2026-03-03T10:00:00Z"))
                .andExpect(jsonPath("$.hasMore").value(true));
        mvc.perform(get(url).session(session(viewer)).param("size", "1").param("page", "1"))
                .andExpect(jsonPath("$.items[0].video.id").value(second.getId().toString()))
                .andExpect(jsonPath("$.hasMore").value(false));
        mvc.perform(get(url).session(session(viewer)).param("page", "2"))
                .andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(get(url)).andExpect(status().is3xxRedirection());
        for (String size : List.of("0", "51", "-1")) {
            mvc.perform(get(url).session(session(viewer)).param("size", size)).andExpect(status().isBadRequest());
        }
        for (String page : List.of("-1", "100001")) {
            mvc.perform(get(url).session(session(viewer)).param("page", page)).andExpect(status().isBadRequest());
        }
    }

    @Test
    void dailySeriesIncludesAnonymousViewsZeroDaysAndMadridDaylightSavingBoundaries() throws Exception {
        var owner = user();
        var other = user();
        var video = video(owner);
        event(video, null, "2026-03-28T22:59:59Z"); // March 28 in Madrid.
        event(video, null, "2026-03-28T23:00:00Z"); // March 29 starts at UTC+1.
        event(video, other, "2026-03-29T21:59:59Z");
        event(video, null, "2026-03-29T22:00:00Z"); // March 30 starts at UTC+2.
        event(video, null, "2026-03-30T22:00:00Z"); // Excluded upper bound.
        event(video(owner), null, "2026-03-29T12:00:00Z"); // Different video.
        entityManager.flush();
        String url = "/api/users/me/video-analytics/" + video.getId() + "/views";
        mvc.perform(get(url).session(session(owner)).param("from", "2026-03-27").param("to", "2026-03-31"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.timezone").value("Europe/Madrid"))
                .andExpect(jsonPath("$.trackingStartedAt").exists())
                .andExpect(jsonPath("$.points.length()").value(4))
                .andExpect(jsonPath("$.points[0].date").value("2026-03-27"))
                .andExpect(jsonPath("$.points[0].views").value(0))
                .andExpect(jsonPath("$.points[1].views").value(1))
                .andExpect(jsonPath("$.points[2].views").value(2))
                .andExpect(jsonPath("$.points[3].views").value(1));
        mvc.perform(get(url).session(session(owner)).param("from", "2026-03-29").param("to", "2026-03-30")
                        .param("timezone", "UTC"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.points[0].views").value(2));
        video.setStatus(VideoStatus.REMOVED);
        mvc.perform(get(url).session(session(owner)).param("from", "2026-03-27").param("to", "2026-03-31"))
                .andExpect(status().isOk());
        mvc.perform(get(url).session(session(other)).param("from", "2026-03-27").param("to", "2026-03-31"))
                .andExpect(status().isNotFound());
        mvc.perform(get(url).param("from", "2026-03-27").param("to", "2026-03-31"))
                .andExpect(status().is3xxRedirection());
    }

    @Test
    void validatesPlaybackAndDateRangeAndNeverRecordsInactiveOrUnavailableVideos() throws Exception {
        var owner = user();
        var video = video(owner);
        String url = "/api/videos/" + video.getId() + "/views";
        for (String invalid : List.of("{}", "{\"playbackId\":null}", "{\"playbackId\":\"bad\"}")) {
            mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(invalid)).andExpect(status().isBadRequest());
        }
        // Legacy clients keep their 204 contract, while still creating an anonymous event.
        mvc.perform(post(url)).andExpect(status().isNoContent());
        for (var state : List.of(VideoStatus.PENDING, VideoStatus.REMOVED)) {
            video.setStatus(state);
            mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(body(UUID.randomUUID())))
                    .andExpect(status().isNotFound());
        }
        video.setStatus(VideoStatus.ACTIVE);
        video.setOciAvailable(false);
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(body(UUID.randomUUID())))
                .andExpect(status().isNotFound());
        String series = "/api/users/me/video-analytics/" + video.getId() + "/views";
        for (String[] range : List.of(new String[]{"2026-01-01", "2026-01-01"},
                new String[]{"2026-02-01", "2026-01-01"}, new String[]{"2025-01-01", "2026-01-03"},
                new String[]{"bad", "2026-01-01"})) {
            mvc.perform(get(series).session(session(owner)).param("from", range[0]).param("to", range[1]))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get(series).session(session(owner)).param("from", "2026-01-01").param("to", "2026-01-02")
                        .param("timezone", "Bad/Zone")).andExpect(status().isBadRequest());
        mvc.perform(get(series).session(session(owner))).andExpect(status().isBadRequest());
        assertEquals(1, views.findAll().stream().filter(e -> e.getVideo().getId().equals(video.getId())).count());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentRetriesAndIndependentPlaybacksKeepCounterAndEventsConsistent() throws Exception {
        var owner = user();
        var video = video(owner);
        var playback = UUID.randomUUID();
        var pool = Executors.newFixedThreadPool(4);
        try {
            var ready = new CountDownLatch(1);
            var tasks = new ArrayList<Future<?>>();
            for (int i = 0; i < 8; i++) {
                final UUID key = i < 4 ? playback : UUID.randomUUID();
                tasks.add(pool.submit(() -> {
                    ready.await(10, TimeUnit.SECONDS);
                    return service.record(video.getId(), key, null);
                }));
            }
            ready.countDown();
            for (var task : tasks) task.get(20, TimeUnit.SECONDS);
            assertEquals(5, videos.findById(video.getId()).orElseThrow().getViewCount());
            assertEquals(5, views.findAll().stream().filter(e -> e.getVideo().getId().equals(video.getId())).count());
        } finally {
            pool.shutdownNow();
            cleanup(video, owner);
        }
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void rollbackDoesNotLeaveCounterOrEventBehind() {
        var owner = user();
        var video = video(owner);
        try {
            new TransactionTemplate(transactions).executeWithoutResult(tx -> {
                service.record(video.getId(), UUID.randomUUID(), null);
                tx.setRollbackOnly();
            });
            assertEquals(0, videos.findById(video.getId()).orElseThrow().getViewCount());
            assertTrue(views.findAll().stream().noneMatch(e -> e.getVideo().getId().equals(video.getId())));
        } finally {
            cleanup(video, owner);
        }
    }

    private void cleanup(Video video, User owner) {
        new TransactionTemplate(transactions).executeWithoutResult(tx -> {
            views.deleteAll(views.findAll().stream().filter(e -> e.getVideo().getId().equals(video.getId())).toList());
            views.flush();
            videos.deleteById(video.getId());
            videos.flush();
            users.deleteById(owner.getId());
        });
    }

    private User user() {
        String subject = "views-" + UUID.randomUUID();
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

    private void event(Video video, User viewer, String instant) {
        views.saveAndFlush(new VideoView(video, viewer, Instant.parse(instant), UUID.randomUUID()));
    }

    private String body(UUID playback) {
        return "{\"playbackId\":\"" + playback + "\"}";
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
