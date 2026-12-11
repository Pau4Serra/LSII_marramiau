package com.tecnocampus.LS2.protube_back;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.tecnocampus.LS2.protube_back.model.VideoStatus;
import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.model.ChannelSubscription;
import com.tecnocampus.LS2.protube_back.persistance.ChannelSubscriptionRepository;
import com.tecnocampus.LS2.protube_back.model.CategoryCode;
import com.tecnocampus.LS2.protube_back.model.Tag;
import com.tecnocampus.LS2.protube_back.persistance.CategoryRepository;
import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.model.VideoLike;
import com.tecnocampus.LS2.protube_back.persistance.VideoLikeRepository;
import com.tecnocampus.LS2.protube_back.services.VideoService;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageContext;
import com.tecnocampus.LS2.protube_back.services.media.MediaStorageStrategy.UploadResponse;
import jakarta.persistence.EntityManager;
import com.tecnocampus.LS2.protube_back.persistance.CommentRepository;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoRepository;
import com.tecnocampus.LS2.protube_back.services.media.LocalMediaStorage;
import com.tecnocampus.LS2.protube_back.services.media.OciMediaClientService;
import com.tecnocampus.LS2.protube_back.services.media.MediaReconciler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.UUID;
import java.util.List;
import java.util.stream.Collectors;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@DataJpaTest(showSql = false)
@ActiveProfiles("dev")
@Import({InitialDataLoader.class, JacksonAutoConfiguration.class, InitialDataLoaderTest.Config.class})
class InitialDataLoaderTest {
    @TempDir static Path root;
    @Autowired InitialDataLoader loader;
    @Autowired VideoRepository videos;
    @Autowired UserRepository users;
    @Autowired CommentRepository comments;
    @Autowired ObjectMapper mapper;
    @Autowired OciMediaClientService oci;
    @Autowired MediaReconciler reconciler;
    @Autowired VideoLikeRepository likes;
    @Autowired EntityManager entityManager;
    @Autowired CategoryRepository categories;
    @Autowired ChannelSubscriptionRepository subscriptions;

    private Path store() { return root.resolve("files"); }

    @Test
    void catalogRestartsRefreshOnlyTheBaselineAndPreserveLocalSubscriptions() throws Exception {
        var json = triplet(0);
        loader.run(null);
        var channel = videos.findAll().getFirst().getChannel();
        var viewer = users.saveAndFlush(new User(
                "subscriber", "viewer@example.test", "Viewer", "Name", null, false));
        subscriptions.saveAndFlush(new ChannelSubscription(viewer, channel));
        ((ObjectNode) json.get("meta")).put("channel_follower_count", 14000);
        mapper.writeValue(store().resolve("0.json").toFile(), json);
        entityManager.clear();
        loader.run(null);
        loader.run(null);
        assertEquals(14000, users.findById(channel.getId()).orElseThrow().getSubscribers());
        assertEquals(1, subscriptions.countByChannel_IdAndSubscriber_RemovedAtIsNull(channel.getId()));
        assertTrue(subscriptions.findBySubscriber_IdAndChannel_Id(viewer.getId(), channel.getId()).isPresent());
    }

    @BeforeEach
    void clearTestFiles() throws Exception {
        reset(oci);
        reset(reconciler);
        try (var files = Files.list(store())) {
            for (Path file : files.toList()) Files.delete(file);
        }
        try (var files = Files.walk(root.resolve("uploads"))) {
            for (Path file : files.sorted(java.util.Comparator.reverseOrder()).toList()) {
                if (!file.equals(root.resolve("uploads"))) Files.delete(file);
            }
        }
    }

    private ObjectNode triplet(int number) throws IOException {
        ObjectNode json = (ObjectNode) mapper.readTree("""
                {"id":0,"title":"L'estiu 🎬","duration":25.4,"timestamp":1600000000,
                 "meta":{"channel":"Canal","description":"Descripció","view_count":3000000000,
                         "like_count":7,"channel_follower_count":12000,"categories":["Music"],
                         "comments":[{"text":"Molt bé!","author":"Anna","timestamp":1600000001,"like_count":4}]}}
                """);
        json.put("id", number);
        Files.write(store().resolve(number + ".mp4"), new byte[]{1, (byte) number});
        Files.write(store().resolve(number + ".webp"), new byte[]{2, (byte) number});
        mapper.writeValue(store().resolve(number + ".json").toFile(), json);
        return json;
    }

    @Test
    void importsVideoChannelCategoriesAndCommentsWithContentIdentity() throws Exception {
        triplet(0);
        loader.run(null);
        assertEquals(1, videos.count());
        assertEquals(1, users.count());
        assertEquals(1, comments.count());
        UUID id = InitialDataLoader.mediaId(store().resolve("0.mp4"), store().resolve("0.webp"));
        var video = videos.findById(id).orElseThrow();
        assertEquals("L'estiu 🎬", video.getTitle());
        assertTrue(video.isLocalAvailable());
        assertFalse(video.isOciAvailable());
        assertArrayEquals(Files.readAllBytes(store().resolve("0.mp4")),
                Files.readAllBytes(root.resolve("uploads/" + id + "/video.mp4")));
        assertTrue(Files.exists(store().resolve("0.webp")));
        assertEquals(3_000_000_000L, video.getViewCount());
        assertEquals(25, video.getDuration());
        assertEquals("Canal", video.getChannel().getName());
        assertEquals("Canal", video.getChannel().getChannelName());
        assertEquals(12000, video.getChannel().getSubscribers());
        assertEquals("MUSIC", video.getCategories().getFirst().getId().name());
        var comment = comments.findByVideo_IdAndParentIsNullOrderByCreatedAtDesc(id).getFirst();
        assertEquals("Anna", comment.getAuthorDisplayName());
        assertNull(comment.getAuthor());
        assertEquals(4, comment.getImportedLikeCount());
    }

    @Test
    void repeatsWithoutDuplicatesOrOverwritingEditsAndNeverReactivatesRemovedVideo() throws Exception {
        triplet(0);
        loader.run(null);
        var video = videos.findAll().getFirst();
        video.setTitle("Edited by user");
        video.setLikeCount(99);
        video.getChannel().setSubscribers(12345);
        video.getChannel().setChannelName("Edited channel");
        loader.run(null);
        assertEquals(1, videos.count());
        assertEquals(1, comments.count());
        assertEquals("Edited by user", video.getTitle());
        assertEquals(99, video.getLikeCount());
        assertEquals(12000, video.getChannel().getSubscribers());
        assertEquals("Edited channel", video.getChannel().getChannelName());
        video.setStatus(VideoStatus.REMOVED);
        loader.run(null);
        assertEquals(VideoStatus.REMOVED, videos.findById(video.getId()).orElseThrow().getStatus());
    }

    @Test
    void preservesAnEditedThumbnailAndItsAvailabilityOnRestart() throws Exception {
        triplet(0);
        loader.run(null);
        var video = videos.findAll().getFirst();
        var local = new LocalMediaStorage(store().toString(), root.resolve("uploads").toString(),
                "http://localhost:8080", "local");
        local.updateThumbnail(video.getId(), new org.springframework.mock.web.MockMultipartFile(
                "thumbnail", "new.webp", "image/webp", new byte[]{8, 9}));
        entityManager.flush();
        entityManager.clear();
        loader.run(null);
        assertTrue(videos.findById(video.getId()).orElseThrow().isLocalAvailable());
        assertArrayEquals(new byte[]{8, 9}, Files.readAllBytes(root.resolve("uploads/" + video.getId() + "/thumbnail.webp")));
        assertArrayEquals(new byte[]{2, 0}, Files.readAllBytes(store().resolve("0.webp")));
        assertEquals(1, videos.count());
    }

    @Test
    void synchronizesSubscribersForExistingCatalogVideosAndChannelsWithoutResettingUnknownCounts() throws Exception {
        var json = triplet(0);
        loader.run(null);
        var channel = videos.findAll().getFirst().getChannel();
        channel.setSubscribers(0); // A catalog channel that predates V12.
        entityManager.flush();
        entityManager.clear();
        loader.run(null);
        assertEquals(12000, users.findById(channel.getId()).orElseThrow().getSubscribers());
        assertEquals(1, videos.count());
        ((ObjectNode) json.get("meta")).putNull("channel_follower_count");
        mapper.writeValue(store().resolve("0.json").toFile(), json);
        loader.run(null);
        assertEquals(12000, users.findById(channel.getId()).orElseThrow().getSubscribers());
        ((ObjectNode) json.get("meta")).put("channel_follower_count", 0);
        mapper.writeValue(store().resolve("0.json").toFile(), json);
        loader.run(null);
        assertEquals(0, users.findById(channel.getId()).orElseThrow().getSubscribers());
    }

    @Test
    void usesLargestKnownSnapshotForSharedCatalogChannelsRegardlessOfFilenameOrder() throws Exception {
        triplet(0);
        loader.run(null);
        var json = triplet(1);
        ((ObjectNode) json.get("meta")).put("channel_follower_count", 100);
        mapper.writeValue(store().resolve("1.json").toFile(), json);
        loader.run(null);
        assertEquals(1, users.count());
        assertEquals(2, videos.count());
        assertEquals(12000, users.findAll().getFirst().getSubscribers());
    }

    @Test
    void sharesUniqueCatalogCategoriesButImportsIndependentDuplicateTags() throws Exception {
        for (int number : new int[]{0, 1}) {
            var json = triplet(number);
            var meta = (ObjectNode) json.get("meta");
            meta.putArray("categories").add("Music").add("MUSIC");
            meta.putArray("tags").add("Ed Sheeran").add("Blow").add("Blow");
            mapper.writeValue(store().resolve(number + ".json").toFile(), json);
        }
        loader.run(null);
        entityManager.flush();
        entityManager.clear();
        var imported = videos.findAll();
        assertEquals(2, imported.size());
        assertEquals(CategoryCode.values().length, categories.count());
        var first = imported.getFirst();
        var second = imported.getLast();
        assertEquals(1, first.getCategories().size());
        assertSame(first.getCategories().getFirst(), second.getCategories().getFirst());
        assertEquals(List.of("Blow", "Blow", "Ed Sheeran"),
                first.getTags().stream().map(Tag::getLabel).sorted().toList());
        var ids = imported.stream().flatMap(v -> v.getTags().stream())
                .map(Tag::getId).collect(Collectors.toSet());
        assertEquals(6, ids.size());
        loader.run(null);
        entityManager.flush();
        entityManager.clear();
        assertEquals(ids, videos.findAll().stream().flatMap(v -> v.getTags().stream())
                .map(Tag::getId).collect(Collectors.toSet()));
        assertEquals(CategoryCode.values().length, categories.count());
    }

    @Test
    void skipsIncompleteEmptyAndMalformedTripletsAndContinues() throws Exception {
        triplet(0);
        triplet(1);
        Files.delete(store().resolve("1.webp"));
        triplet(2);
        Files.writeString(store().resolve("2.json"), "not JSON");
        triplet(3);
        Files.write(store().resolve("3.mp4"), new byte[0]);
        triplet(4);
        Files.delete(store().resolve("4.mp4"));
        Files.writeString(store().resolve("99.json"), "{}");
        Files.writeString(store().resolve("notes.json"), "{}");
        triplet(5);
        loader.run(null);
        assertEquals(2, videos.count());
        assertEquals(1, users.count());
        assertEquals(2, comments.count());
    }

    @Test
    void samePairKeepsIdentityAndItsUuidFolderAfterOriginalRename() throws Exception {
        triplet(0);
        loader.run(null);
        UUID id = videos.findAll().getFirst().getId();
        for (String extension : new String[]{"json", "mp4", "webp"}) {
            Files.move(store().resolve("0." + extension), store().resolve("8." + extension));
        }
        Files.setLastModifiedTime(store().resolve("8.mp4"), FileTime.fromMillis(1000));
        assertEquals(id, InitialDataLoader.mediaId(store().resolve("8.mp4"), store().resolve("8.webp")));
        loader.run(null);
        assertEquals(1, videos.count());
        assertTrue(videos.findById(id).orElseThrow().isLocalAvailable());
        assertArrayEquals(Files.readAllBytes(store().resolve("8.mp4")),
                Files.readAllBytes(root.resolve("uploads/" + id + "/video.mp4")));
    }

    @Test
    void eitherMediaFileChangingProducesANewIdentity() throws Exception {
        triplet(0);
        Path mp4 = store().resolve("0.mp4"), webp = store().resolve("0.webp");
        UUID original = InitialDataLoader.mediaId(mp4, webp);
        Files.write(mp4, new byte[]{9});
        UUID changedVideo = InitialDataLoader.mediaId(mp4, webp);
        assertNotEquals(original, changedVideo);
        Files.write(webp, new byte[]{9});
        assertNotEquals(changedVideo, InitialDataLoader.mediaId(mp4, webp));
    }

    @ParameterizedTest
    @ValueSource(strings = {"title", "channel", "duration", "timestamp", "view_count", "negative_subscribers", "overflow_subscribers", "text_subscribers", "categories", "tags", "blank_tag", "long_tag", "non_text_tag", "comments", "comment_author", "root"})
    void skipsInvalidMetadataWithoutWritingPartialRows(String field) throws Exception {
        var json = triplet(0);
        var meta = (ObjectNode) json.get("meta");
        switch (field) {
            case "title" -> json.put("title", " ");
            case "channel" -> meta.remove("channel");
            case "duration" -> json.put("duration", 0);
            case "timestamp" -> json.remove("timestamp");
            case "view_count" -> meta.put("view_count", -1);
            case "negative_subscribers" -> meta.put("channel_follower_count", -1);
            case "overflow_subscribers" -> meta.put("channel_follower_count", 2147483648L);
            case "text_subscribers" -> meta.put("channel_follower_count", "invalid");
            case "categories" -> meta.put("categories", "not an array");
            case "tags" -> meta.put("tags", "not an array");
            case "blank_tag" -> meta.putArray("tags").add(" ");
            case "long_tag" -> meta.putArray("tags").add("x".repeat(101));
            case "non_text_tag" -> meta.putArray("tags").add(42);
            case "comments" -> meta.put("comments", "not an array");
            case "comment_author" -> ((ObjectNode) meta.get("comments").get(0)).remove("author");
            case "root" -> json.remove("meta");
        }
        mapper.writeValue(store().resolve("0.json").toFile(), json);
        loader.run(null);
        assertEquals(0, videos.count());
        assertEquals(0, users.count());
        assertEquals(0, comments.count());
        assertEquals(0L, entityManager.createQuery("select count(t) from Tag t", Long.class).getSingleResult());
    }

    @Test
    void optionalMetadataIsAllowedAndMissingCatalogIsAnEmptyImport() throws Exception {
        loader.run(null);
        assertEquals(0, videos.count());
        var json = triplet(0);
        var meta = (ObjectNode) json.get("meta");
        meta.remove("comments");
        meta.putNull("categories");
        meta.remove("view_count");
        meta.putNull("like_count");
        meta.remove("channel_follower_count");
        mapper.writeValue(store().resolve("0.json").toFile(), json);
        loader.run(null);
        assertEquals(1, videos.count());
        assertEquals(0, comments.count());
        assertEquals(0L, videos.findAll().getFirst().getViewCount());
        assertEquals(0, videos.findAll().getFirst().getChannel().getSubscribers());
    }

    @Test
    void skipsCatalogWhenDirectoriesAreNotConfigured() throws Exception {
        var disabled = mock(LocalMediaStorage.class);
        var videoRepository = mock(VideoRepository.class);
        var userRepository = mock(UserRepository.class);
        new InitialDataLoader(videoRepository, userRepository, mapper, disabled, oci, reconciler, categories).run(null);
        verify(videoRepository).findAll();
        verify(reconciler).reconcile(java.util.List.of(), java.util.Set.of());
        verifyNoInteractions(userRepository, oci);
        assertEquals(CategoryCode.values().length, categories.count());
    }

    @Test
    void seedsBothLocationsInOciModeWithTheSameUuidAndKeepsEdits() throws Exception {
        triplet(0);
        when(oci.isConfigured()).thenReturn(true);
        var local = new LocalMediaStorage(store().toString(), root.resolve("uploads").toString(),
                "http://localhost:8080", "oci");
        var ociLoader = new InitialDataLoader(videos, users, mapper, local, oci, reconciler, categories);
        ociLoader.run(null);
        var video = videos.findAll().getFirst();
        assertTrue(video.isLocalAvailable());
        assertTrue(video.isOciAvailable());
        verify(reconciler).reconcile(argThat(records -> records.stream().anyMatch(v -> v.getId().equals(video.getId()))),
                eq(java.util.Set.of(video.getId())));
        video.setTitle("Edited");
        ociLoader.run(null);
        assertEquals(1, videos.count());
        assertEquals("Edited", video.getTitle());
        verify(oci, times(2)).publishCatalog(video.getId(), store().resolve("0.mp4"), store().resolve("0.webp"));
        assertTrue(Files.exists(root.resolve("uploads/" + video.getId() + "/video.mp4")));
        video.setStatus(VideoStatus.REMOVED);
        ociLoader.run(null);
        verify(oci, times(2)).publishCatalog(any(), any(), any());
        assertEquals(VideoStatus.REMOVED, video.getStatus());
    }

    @Test
    void startupPersistsMissingUploadAvailabilityAndHidesItWithoutDeletingMetadata() throws Exception {
        triplet(0);
        when(oci.isConfigured()).thenReturn(true);
        loader.run(null);
        var catalog = videos.findAll().getFirst();
        var upload = new Video();
        upload.setTitle("User upload without files");
        upload.setDuration(10);
        upload.setChannel(catalog.getChannel());
        upload.setUploadDate(java.time.Instant.now());
        upload.setStatus(VideoStatus.ACTIVE);
        upload.setLocalAvailable(true);
        upload.setOciAvailable(true);
        upload.setLikeCount(1);
        videos.saveAndFlush(upload);
        var like = new VideoLike();
        like.setVideo(upload);
        like.setUser(catalog.getChannel());
        likes.saveAndFlush(like);
        UUID id = upload.getId();
        doThrow(org.springframework.web.client.HttpClientErrorException.create(
                org.springframework.http.HttpStatus.NOT_FOUND, "fixture", org.springframework.http.HttpHeaders.EMPTY,
                new byte[0], java.nio.charset.StandardCharsets.UTF_8)).when(oci).verify(id);
        var local = new LocalMediaStorage(store().toString(), root.resolve("uploads").toString(),
                "http://localhost:8080", "local");
        new InitialDataLoader(videos, users, mapper, local, oci, new MediaReconciler(local, oci), categories).run(null);
        entityManager.flush();
        entityManager.clear();
        var stored = videos.findById(id).orElseThrow();
        assertFalse(stored.isLocalAvailable());
        assertFalse(stored.isOciAvailable());
        assertEquals(VideoStatus.ACTIVE, stored.getStatus());
        assertEquals("User upload without files", stored.getTitle());
        assertEquals(1, stored.getLikeCount());
        assertEquals(2, videos.count());
        assertEquals(1, likes.count());
        assertEquals(1, comments.count());
        when(oci.urls(any())).thenAnswer(call -> new UploadResponse(call.getArgument(0), "video", "thumbnail"));
        for (String mode : java.util.List.of("local", "oci")) {
            var service = new VideoService(videos, users, new MediaStorageContext(local, oci, mode));
            assertTrue(service.getVideos().stream().noneMatch(video -> video.id().equals(id)));
            assertTrue(service.findVideoById(id).isEmpty());
            assertTrue(service.findVideosByName("User upload").isEmpty());
            assertTrue(service.getLikedVideos(stored.getChannel().getGoogleSubject()).isEmpty());
        }
        assertTrue(Files.exists(store().resolve("0.mp4")));
    }

    @Test
    void transientOciFailureDoesNotErasePreviousAvailability() throws Exception {
        triplet(0);
        when(oci.isConfigured()).thenReturn(true);
        loader.run(null);
        var video = videos.findAll().getFirst();
        assertTrue(video.isOciAvailable());
        doThrow(new org.springframework.web.client.ResourceAccessException("fixture timeout"))
                .when(oci).publishCatalog(any(), any(), any());
        loader.run(null);
        assertTrue(video.isOciAvailable());
        assertTrue(video.isLocalAvailable());
    }

    @Test
    void failedPublicationDoesNotAdvertiseAvailabilityAndContinuesWithOtherVideos() throws Exception {
        triplet(0);
        triplet(1);
        when(oci.isConfigured()).thenReturn(true);
        UUID failed = InitialDataLoader.mediaId(store().resolve("0.mp4"), store().resolve("0.webp"));
        doThrow(new IllegalStateException("OCI unavailable")).when(oci)
                .publishCatalog(eq(failed), any(), any());
        loader.run(null);
        assertEquals(2, videos.count());
        assertTrue(videos.findById(failed).orElseThrow().isLocalAvailable());
        assertFalse(videos.findById(failed).orElseThrow().isOciAvailable());
        assertEquals(1, videos.findAll().stream().filter(v -> v.isOciAvailable()).count());
        Files.write(root.resolve("uploads/" + failed + "/video.mp4"), new byte[]{99});
        loader.run(null);
        assertFalse(videos.findById(failed).orElseThrow().isLocalAvailable());
        assertArrayEquals(new byte[]{1, 0}, Files.readAllBytes(store().resolve("0.mp4")));
    }

    @TestConfiguration
    static class Config {
        @Bean
        MediaReconciler mediaReconciler() { return mock(MediaReconciler.class); }

        @Bean
        OciMediaClientService ociMediaClientService() { return mock(OciMediaClientService.class); }

        @Bean
        LocalMediaStorage localMediaStorage() throws IOException {
            Path store = Files.createDirectories(root.resolve("files"));
            return new LocalMediaStorage(store.toString(), root.resolve("uploads").toString(),
                    "http://localhost:8080", "local");
        }
    }
}
