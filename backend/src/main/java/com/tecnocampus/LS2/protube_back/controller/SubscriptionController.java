package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.SubscriptionResponseDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.SubscriptionsResponseDTO;
import com.tecnocampus.LS2.protube_back.services.SubscriptionService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/users")
public class SubscriptionController {
    private final SubscriptionService subscriptions;

    public SubscriptionController(SubscriptionService subscriptions) {
        this.subscriptions = subscriptions;
    }

    @GetMapping("/{channelId}/subscription")
    public SubscriptionResponseDTO get(@PathVariable UUID channelId, @AuthenticationPrincipal OidcUser user) {
        return subscriptions.get(channelId, subject(user));
    }

    @PutMapping("/{channelId}/subscription")
    public SubscriptionResponseDTO subscribe(@PathVariable UUID channelId, @AuthenticationPrincipal OidcUser user) {
        return subscriptions.set(channelId, subject(user), true);
    }

    @DeleteMapping("/{channelId}/subscription")
    public SubscriptionResponseDTO unsubscribe(@PathVariable UUID channelId, @AuthenticationPrincipal OidcUser user) {
        return subscriptions.set(channelId, subject(user), false);
    }

    @GetMapping("/me/subscriptions")
    public SubscriptionsResponseDTO list(@AuthenticationPrincipal OidcUser user,
                                        @RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "20") int size) {
        return subscriptions.list(subject(user), page, size);
    }

    private String subject(OidcUser user) {
        return user == null ? null : user.getSubject();
    }
}
