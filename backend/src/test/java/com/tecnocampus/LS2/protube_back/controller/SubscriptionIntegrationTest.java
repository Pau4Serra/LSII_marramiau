package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.persistance.ChannelSubscriptionRepository;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.services.SubscriptionService;
import com.tecnocampus.LS2.protube_back.services.UserService;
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
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"pro_tube.media.mode=oci", "pro_tube.media.base-url=https://media.example.test"})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class SubscriptionIntegrationTest {
    @MockBean ClientRegistrationRepository registrations;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired ChannelSubscriptionRepository rows;
    @Autowired SubscriptionService subscriptions;
    @Autowired UserService profiles;

    @Test
    void persistsIdempotentSubscribeAndUnsubscribeAndReturnsTotalsInEveryProfile() throws Exception {
        var channel = user(42);
        var viewer = user(0);
        var another = user(0);
        String path = path(channel);
        mvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribers").value(42))
                .andExpect(jsonPath("$.subscribedByCurrentUser").value(false));
        for (int i = 0; i < 2; i++) {
            mvc.perform(put(path).session(session(viewer)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.subscribers").value(43))
                    .andExpect(jsonPath("$.subscribedByCurrentUser").value(true));
        }
        mvc.perform(put(path).session(session(another))).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribers").value(44));
        mvc.perform(get(path).session(session(viewer))).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribedByCurrentUser").value(true));
        mvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribedByCurrentUser").value(false));
        mvc.perform(get("/api/users/" + channel.getId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribers").value(44));
        mvc.perform(get("/api/users/me").session(session(channel))).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribers").value(44));
        mvc.perform(patch("/api/users/" + channel.getId()).session(session(channel))
                        .contentType("application/json").content("{\"channelName\":\"New name\",\"subscribers\":0}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.subscribers").value(44));
        assertEquals(42, users.findById(channel.getId()).orElseThrow().getSubscribers());
        for (int i = 0; i < 2; i++) {
            mvc.perform(delete(path).session(session(viewer))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.subscribers").value(43))
                    .andExpect(jsonPath("$.subscribedByCurrentUser").value(false));
        }
        assertTrue(subscriptions.get(channel.getId(), another.getGoogleSubject()).subscribedByCurrentUser());
        mvc.perform(delete(path).session(session(another))).andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribers").value(42));
    }

    @Test
    void listsOnlyOwnActiveChannelsWithPublicFieldsAndStablePagination() throws Exception {
        var viewer = user(0);
        var first = user(10);
        var second = user(0);
        var removed = user(100);
        subscriptions.set(first.getId(), viewer.getGoogleSubject(), true);
        subscriptions.set(second.getId(), viewer.getGoogleSubject(), true);
        subscriptions.set(removed.getId(), viewer.getGoogleSubject(), true);
        removed.setRemovedAt(Instant.now());
        users.saveAndFlush(removed);
        subscriptions.set(first.getId(), user(0).getGoogleSubject(), true);
        mvc.perform(get("/api/users/me/subscriptions").session(session(viewer)).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(1)).andExpect(jsonPath("$.channels.length()").value(1))
                .andExpect(jsonPath("$.channels[0].id").value(second.getId().toString()))
                .andExpect(jsonPath("$.channels[0].subscribers").value(1))
                .andExpect(jsonPath("$.channels[0].email").doesNotExist())
                .andExpect(jsonPath("$.channels[0].googleSubject").doesNotExist())
                .andExpect(jsonPath("$.channels[0].name").doesNotExist());
        mvc.perform(get("/api/users/me/subscriptions").session(session(viewer)).param("size", "1").param("page", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.channels[0].id").value(first.getId().toString()))
                .andExpect(jsonPath("$.channels[0].subscribers").value(12));
        mvc.perform(get("/api/users/me/subscriptions").session(session(user(0))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.channels").isEmpty())
                .andExpect(jsonPath("$.totalPages").value(0));
        mvc.perform(get("/api/users/me/subscriptions").session(session(viewer)).param("page", "99"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.channels").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void rejectsAnonymousWritesSelfSubscriptionUnknownChannelsAndBadPagination() throws Exception {
        var viewer = user(0);
        mvc.perform(put(path(viewer))).andExpect(status().isUnauthorized());
        mvc.perform(delete(path(viewer))).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me/subscriptions")).andExpect(status().isUnauthorized());
        mvc.perform(put(path(viewer)).session(session(viewer))).andExpect(status().isBadRequest());
        mvc.perform(delete(path(viewer)).session(session(viewer))).andExpect(status().isBadRequest());
        for (String id : List.of(UUID.randomUUID().toString(), "invalid")) {
            int expected = id.equals("invalid") ? 400 : 404;
            String path = "/api/users/" + id + "/subscription";
            mvc.perform(get(path)).andExpect(status().is(expected));
            mvc.perform(put(path).session(session(viewer))).andExpect(status().is(expected));
            mvc.perform(delete(path).session(session(viewer))).andExpect(status().is(expected));
        }
        for (String[] params : List.of(new String[]{"-1", "20"}, new String[]{"0", "0"}, new String[]{"0", "101"})) {
            mvc.perform(get("/api/users/me/subscriptions").session(session(viewer))
                    .param("page", params[0]).param("size", params[1])).andExpect(status().isBadRequest());
        }
        for (String subject : new String[]{null, "", " ", "missing"}) {
            assertEquals(401, assertThrows(ResponseStatusException.class,
                    () -> subscriptions.set(viewer.getId(), subject, true)).getStatusCode().value());
            assertEquals(401, assertThrows(ResponseStatusException.class,
                    () -> subscriptions.list(subject, 0, 20)).getStatusCode().value());
        }
        assertFalse(subscriptions.get(viewer.getId(), "missing").subscribedByCurrentUser());
    }

    @Test
    void removedAccountsCannotSubscribeAndDoNotContributeToTheLocalCount() throws Exception {
        var channel = user(0);
        var viewer = user(0);
        subscriptions.set(channel.getId(), viewer.getGoogleSubject(), true);
        viewer.setRemovedAt(Instant.now());
        users.saveAndFlush(viewer);
        assertEquals(0, subscriptions.get(channel.getId(), viewer.getGoogleSubject()).subscribers());
        assertFalse(subscriptions.get(channel.getId(), viewer.getGoogleSubject()).subscribedByCurrentUser());
        mvc.perform(put(path(channel)).session(session(viewer))).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me/subscriptions").session(session(viewer))).andExpect(status().isUnauthorized());
        var active = user(0);
        channel.setRemovedAt(Instant.now());
        users.saveAndFlush(channel);
        mvc.perform(get(path(channel))).andExpect(status().isNotFound());
        mvc.perform(put(path(channel)).session(session(active))).andExpect(status().isNotFound());
        mvc.perform(delete(path(channel)).session(session(active))).andExpect(status().isNotFound());
        mvc.perform(get("/api/users/" + channel.getId())).andExpect(status().isNotFound());
    }

    @Test
    void totalsDoNotOverflowAndLoginsDoNotResetRelationshipsOrTheBaseline() {
        var channel = user(Integer.MAX_VALUE);
        var viewer = user(0);
        subscriptions.set(channel.getId(), viewer.getGoogleSubject(), true);
        profiles.findOrCreateFromGoogle(channel.getGoogleSubject(), channel.getEmail(), "Updated", "Identity", null, false);
        assertEquals(2147483648L, profiles.getProfile(channel.getId()).subscribers());
        assertEquals(2147483648L, profiles.getMe(channel.getGoogleSubject()).subscribers());
        assertTrue(subscriptions.get(channel.getId(), viewer.getGoogleSubject()).subscribedByCurrentUser());
        // The importer may refresh the baseline independently of local subscriptions.
        channel.setSubscribers(100);
        users.saveAndFlush(channel);
        assertEquals(101, subscriptions.get(channel.getId(), null).subscribers());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentRequestsAreIdempotentAndDoNotLoseSubscriptions() throws Exception {
        var channel = user(7);
        var viewers = new ArrayList<User>();
        for (int i = 0; i < 6; i++) viewers.add(user(0));
        try {
            concurrently(channel, java.util.Collections.nCopies(6, viewers.getFirst()), true);
            assertEquals(8, subscriptions.get(channel.getId(), null).subscribers());
            concurrently(channel, viewers, true);
            assertEquals(13, subscriptions.get(channel.getId(), null).subscribers());
            concurrently(channel, java.util.Collections.nCopies(6, viewers.getFirst()), false);
            assertEquals(12, subscriptions.get(channel.getId(), null).subscribers());
            concurrently(channel, viewers, false);
            assertEquals(7, subscriptions.get(channel.getId(), null).subscribers());
        } finally {
            for (User viewer : viewers) {
                rows.findBySubscriber_IdAndChannel_Id(viewer.getId(), channel.getId()).ifPresent(rows::delete);
                users.deleteById(viewer.getId());
            }
            users.deleteById(channel.getId());
        }
    }

    private void concurrently(User channel, List<User> viewers, boolean subscribed) throws Exception {
        var barrier = new CyclicBarrier(viewers.size());
        try (var pool = Executors.newFixedThreadPool(viewers.size())) {
            var tasks = viewers.stream().<Callable<Void>>map(viewer -> () -> {
                barrier.await(10, TimeUnit.SECONDS);
                subscriptions.set(channel.getId(), viewer.getGoogleSubject(), subscribed);
                return null;
            }).toList();
            for (var result : pool.invokeAll(tasks, 20, TimeUnit.SECONDS)) result.get();
        }
    }

    private User user(int baseline) {
        return users.saveAndFlush(new User("subscription-" + UUID.randomUUID(), "private@example.test", "Private", "Name",
                "Public channel", baseline, "https://example.test/avatar.png", false));
    }

    private String path(User channel) { return "/api/users/" + channel.getId() + "/subscription"; }

    private MockHttpSession session(User user) {
        var principal = mock(OidcUser.class);
        when(principal.getSubject()).thenReturn(user.getGoogleSubject());
        var session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(
                new UsernamePasswordAuthenticationToken(principal, "unused", List.of())));
        return session;
    }
}
