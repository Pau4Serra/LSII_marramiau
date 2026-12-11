package com.tecnocampus.LS2.protube_back.controller;


import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.*;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.UpdateUserRequestDTO;
import jakarta.validation.Valid;
import com.tecnocampus.LS2.protube_back.services.UserService;
import com.tecnocampus.LS2.protube_back.services.VideoService;
import com.tecnocampus.LS2.protube_back.services.WatchHistoryService;
import com.tecnocampus.LS2.protube_back.services.VideoAnalyticsService;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @Autowired
    UserService userService;

    @Autowired
    VideoService videoService;

    @Autowired
    WatchHistoryService watchHistoryService;

    @Autowired
    VideoAnalyticsService videoAnalyticsService;

    @GetMapping("/me/history")
    public WatchHistoryResponseDTO getHistory(@AuthenticationPrincipal OidcUser user,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return watchHistoryService.get(user.getSubject(), page, size);
    }

    @GetMapping("/me/video-analytics/{videoId}/views")
    public VideoViewsResponseDTO getVideoViews(@AuthenticationPrincipal OidcUser user,
            @PathVariable UUID videoId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "Europe/Madrid") String timezone) {
        return videoAnalyticsService.get(videoId, user.getSubject(), from, to, timezone);
    }

    @GetMapping("/me/video-analytics/{videoId}/likes")
    public VideoLikesResponseDTO getVideoLikes(@AuthenticationPrincipal OidcUser user,
            @PathVariable UUID videoId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "Europe/Madrid") String timezone) {
        return videoAnalyticsService.getLikes(videoId, user.getSubject(), from, to, timezone);
    }

    @GetMapping("/me")
    public UserResponseDTO getMe(@AuthenticationPrincipal OidcUser oidcUser) {
        return userService.getMe(oidcUser.getSubject());
    }

    @GetMapping("/me/liked-videos")
    public List<PublicVideoResponseDTO> getLikedVideos(@AuthenticationPrincipal OidcUser oidcUser) {
        return videoService.getLikedVideos(oidcUser.getSubject());
    }

    @GetMapping("/me/videos")
    public List<PublicVideoResponseDTO> getOwnVideos(@AuthenticationPrincipal OidcUser oidcUser) {
        return videoService.getOwnVideos(oidcUser.getSubject());
    }

    @GetMapping("/me/video-analytics")
    public List<VideoAnalyticsResponseDTO> getVideoAnalytics(@AuthenticationPrincipal OidcUser oidcUser) {
        return videoService.getAnalytics(oidcUser.getSubject());
    }

    @GetMapping("/{userId}")
    public PublicUserResponseDTO getUserProfile(@PathVariable UUID userId) {
        return userService.getProfile(userId);
    }

    @GetMapping("/{userId}/videos")
    public List<PublicVideoResponseDTO> getUserVideos(@PathVariable UUID userId) {
        return videoService.getUserVideos(userId);
    }

    @PatchMapping("/{userId}")
    public UserResponseDTO updateUser(@PathVariable UUID userId, @Valid @RequestBody UpdateUserRequestDTO updateRequest,
                                      @AuthenticationPrincipal OidcUser oidcUser) {
        return userService.update(userId, updateRequest, oidcUser == null ? null : oidcUser.getSubject());
    }

    @PatchMapping("/{userId}/darkMode")
    public void changeDarkMode(@PathVariable UUID userId, @AuthenticationPrincipal OidcUser oidcUser) {
        userService.changeDarkMode(userId, oidcUser == null ? null : oidcUser.getSubject());
    }
}
