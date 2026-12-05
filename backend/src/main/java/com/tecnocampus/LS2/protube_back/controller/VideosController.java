package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.CategoryCode;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.CreateVideoRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.UpdateVideoMetadataRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.PublicVideoResponseDTO;
import com.tecnocampus.LS2.protube_back.services.VideoService;
import com.tecnocampus.LS2.protube_back.services.VideoViewService;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.RecordViewRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.RecordViewResponseDTO;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/videos")
public class VideosController {

    @Autowired
    VideoService videoService;

    @Autowired
    VideoViewService videoViewService;

    @GetMapping("")
    public ResponseEntity<List<PublicVideoResponseDTO>> getVideos(@RequestParam(required = false) CategoryCode category) {
        return ResponseEntity.ok(videoService.filterVideos(null, category));
    }

    @GetMapping("/{videoId}")
    public ResponseEntity<PublicVideoResponseDTO> getVideo(@PathVariable UUID videoId) {
        return ResponseEntity.of(videoService.findVideoById(videoId));
    }

    @GetMapping("/by-tags")
    public ResponseEntity<List<PublicVideoResponseDTO>> getVideosByTags(@RequestParam List<String> tags) {
        return ResponseEntity.ok(videoService.findVideosByTags(tags));
    }

    @PostMapping("/{videoId}/views")
    public ResponseEntity<RecordViewResponseDTO> recordView(@PathVariable UUID videoId,
                                            @Valid @RequestBody(required = false) RecordViewRequestDTO request,
                                            @AuthenticationPrincipal OidcUser user) {
        var result = videoViewService.record(videoId, request == null ? UUID.randomUUID() : request.playbackId(),
                user == null ? null : user.getSubject());
        // Keep the existing player working while newer clients adopt playback IDs.
        return request == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(result);
    }

    @GetMapping("/search/{query}")
    public ResponseEntity<List<PublicVideoResponseDTO>> getVideosByName(
            @PathVariable String query, @RequestParam(required = false) CategoryCode category) {
        return ResponseEntity.ok(videoService.filterVideos(query, category));
    }

    @PostMapping(
            value = "/upload",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<PublicVideoResponseDTO> uploadVideo(
            @RequestPart("metadata") CreateVideoRequestDTO metadata,
            @RequestPart("file") MultipartFile file,
            @RequestPart("thumbnail") MultipartFile thumbnail,
            @AuthenticationPrincipal OidcUser user) {

        PublicVideoResponseDTO response = videoService.uploadVideo(
                metadata,
                file,
                thumbnail,
                user
        );

        return ResponseEntity.status(201).body(response);
    }

    @PatchMapping("/{videoId}")
    public ResponseEntity<String> deleteVideo(@PathVariable UUID videoId,
                                            @AuthenticationPrincipal OidcUser user) {
        videoService.deleteVideo(videoId, user == null ? null : user.getSubject());
        return ResponseEntity.ok().body("Video deleted successfully");
    }

    @PatchMapping(value = "/{videoId}/thumbnail", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PublicVideoResponseDTO updateThumbnail(
            @PathVariable UUID videoId,
            @RequestPart("thumbnail") MultipartFile thumbnail,
            @AuthenticationPrincipal OidcUser user) {
        return videoService.updateThumbnail(videoId, user == null ? null : user.getSubject(), thumbnail);
    }

    @PatchMapping("/{videoId}/metadata")
    public PublicVideoResponseDTO updateMetadata(
            @PathVariable UUID videoId,
            @Valid @RequestBody UpdateVideoMetadataRequestDTO request,
            @AuthenticationPrincipal OidcUser user) {
        return videoService.updateMetadata(videoId, user.getSubject(), request);
    }
}
