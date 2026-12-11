package com.tecnocampus.LS2.protube_back.services.media;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.Mockito.*;

class LocalMediaStorageTest {
    @TempDir Path root;
    private final MockMultipartFile video = new MockMultipartFile("file", "video.mp4", "video/mp4", new byte[]{1});
    private final MockMultipartFile thumbnail = new MockMultipartFile("thumbnail", "thumbnail.webp", "image/webp", new byte[]{2});

    private LocalMediaStorage storage(Path store, Path uploads) {
        return new LocalMediaStorage(store.toString(), uploads.toString(), "http://localhost:8080", "local");
    }

    @Test
    void catalogCopiesAreAtomicIdempotentAndAlsoPreparedInOciMode() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path uploads = root.resolve("uploads");
        Path mp4 = Files.write(store.resolve("0.mp4"), new byte[]{1});
        Path webp = Files.write(store.resolve("0.webp"), new byte[]{2});
        var storage = new LocalMediaStorage(store.toString(), uploads.toString(), "http://localhost:8080/", "oci");
        UUID id = UUID.randomUUID();
        assertFalse(storage.isEnabled());
        assertTrue(storage.hasCatalog());
        storage.publishCatalog(id, mp4, webp);
        var modified = Files.getLastModifiedTime(uploads.resolve(id + "/video.mp4"));
        storage.publishCatalog(id, mp4, webp);
        assertEquals(modified, Files.getLastModifiedTime(uploads.resolve(id + "/video.mp4")));
        assertArrayEquals(new byte[]{1}, Files.readAllBytes(mp4));
        assertEquals("http://localhost:8080/media/" + id + "/video.mp4", storage.urls(id).videoUrl());
        Files.write(uploads.resolve(id + "/video.mp4"), new byte[]{9});
        assertThrows(IOException.class, () -> storage.publishCatalog(id, mp4, webp));
        assertArrayEquals(new byte[]{9}, Files.readAllBytes(uploads.resolve(id + "/video.mp4")));
        Files.delete(uploads.resolve(id + "/thumbnail.webp"));
        assertThrows(IOException.class, () -> storage.publishCatalog(id, mp4, webp));
    }

    @Test
    void publishesOnlyToUploadsAndKeepsOriginalDirectoryUntouched() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path uploads = root.resolve("uploads");
        Files.write(store.resolve("0.mp4"), new byte[]{3});
        var storage = storage(store, uploads);
        UUID id = UUID.randomUUID();
        var response = storage.upload(id, video, thumbnail);
        assertEquals(id, response.id());
        assertEquals("http://localhost:8080/media/" + id + "/video.mp4", response.videoUrl());
        assertEquals("http://localhost:8080/media/" + id + "/thumbnail.webp", response.thumbnailUrl());
        assertArrayEquals(new byte[]{1}, Files.readAllBytes(uploads.resolve(id + "/video.mp4")));
        assertArrayEquals(new byte[]{2}, Files.readAllBytes(uploads.resolve(id + "/thumbnail.webp")));
        assertArrayEquals(new byte[]{3}, Files.readAllBytes(store.resolve("0.mp4")));
        try (var files = Files.list(store)) { assertEquals(1, files.count()); }
        assertThrows(ResponseStatusException.class, () -> storage.upload(id, video, thumbnail));
    }

    @Test
    void removesUnpublishedUploadsWhenCopyFails() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path uploads = root.resolve("uploads");
        var brokenThumbnail = mock(MultipartFile.class);
        doThrow(new IOException("copy failed")).when(brokenThumbnail).transferTo(any(Path.class));
        var storage = storage(store, uploads);
        assertThrows(ResponseStatusException.class, () -> storage.upload(UUID.randomUUID(), video, brokenThumbnail));
        try (var files = Files.list(uploads)) { assertEquals(0, files.count()); }
    }

    @Test
    void requiresBothPathsAtStartupOnlyInLocalMode() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        assertThrows(IllegalArgumentException.class, () -> storage(store, Path.of("")));
        assertThrows(IllegalArgumentException.class, () -> storage(Path.of(""), root.resolve("uploads")));
        assertThrows(IllegalArgumentException.class, () -> storage(root.resolve("missing"), root.resolve("uploads")));
        var disabled = new LocalMediaStorage("", "", "http://localhost:8080", "oci");
        assertFalse(disabled.isEnabled());
        assertThrows(ResponseStatusException.class, () -> disabled.upload(UUID.randomUUID(), video, thumbnail));
    }

    @Test
    void rejectsEqualNormalizedAndNestedPathsBeforeCreatingAnything() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        assertThrows(IllegalArgumentException.class, () -> storage(store, store));
        assertThrows(IllegalArgumentException.class, () -> storage(store, store.resolve("../files")));
        assertThrows(IllegalArgumentException.class, () -> storage(store, store.resolve("nested/uploads")));
        assertThrows(IllegalArgumentException.class, () -> storage(store, root));
        assertFalse(Files.exists(store.resolve("nested")));
    }

    @Test
    void allowsSeparateDirectoriesWithSimilarNames() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path uploads = Files.createDirectory(root.resolve("files-uploads"));
        assertTrue(storage(store, uploads).isEnabled());
    }

    @Test
    void rejectsUploadPathThatIsAFile() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path file = Files.writeString(root.resolve("not-a-directory"), "keep");
        assertThrows(IllegalArgumentException.class, () -> storage(store, file));
        assertEquals("keep", Files.readString(file));
    }

    private void symlink(Path link, Path target) throws IOException {
        try {
            Files.createSymbolicLink(link, target);
        } catch (IOException | UnsupportedOperationException error) {
            assumeTrue(false, "Symlinks unavailable on this system");
        }
    }

    @Test
    void replacesOnlyTheThumbnailAndPreservesItWhenTheCatalogIsReloaded() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path originalVideo = Files.write(store.resolve("0.mp4"), new byte[]{1});
        Path originalThumbnail = Files.write(store.resolve("0.webp"), new byte[]{2});
        Path uploads = root.resolve("uploads");
        var storage = storage(store, uploads);
        UUID id = UUID.randomUUID();
        storage.publishCatalog(id, originalVideo, originalThumbnail);
        var replacement = new MockMultipartFile("thumbnail", "../../evil.webp", "image/webp", new byte[]{7, 8, 9});
        assertEquals(storage.urls(id), storage.updateThumbnail(id, replacement));
        assertArrayEquals(new byte[]{1}, Files.readAllBytes(uploads.resolve(id + "/video.mp4")));
        assertArrayEquals(new byte[]{7, 8, 9}, Files.readAllBytes(uploads.resolve(id + "/thumbnail.webp")));
        storage.publishCatalog(id, originalVideo, originalThumbnail, true);
        assertArrayEquals(new byte[]{7, 8, 9}, Files.readAllBytes(uploads.resolve(id + "/thumbnail.webp")));
        assertArrayEquals(new byte[]{2}, Files.readAllBytes(originalThumbnail));
        try (var files = Files.list(uploads.resolve(id.toString()))) { assertEquals(2, files.count()); }
    }

    @Test
    void failedReplacementKeepsThePreviousThumbnailAndCleansUpStaging() throws Exception {
        var storage = storage(Files.createDirectory(root.resolve("files")), root.resolve("uploads"));
        UUID id = UUID.randomUUID();
        storage.upload(id, video, thumbnail);
        var broken = mock(MultipartFile.class);
        doAnswer(call -> {
            Files.write(call.getArgument(0, Path.class), new byte[]{9});
            throw new IOException("write failed");
        }).when(broken).transferTo(any(Path.class));
        var error = assertThrows(ResponseStatusException.class, () -> storage.updateThumbnail(id, broken));
        assertEquals(500, error.getStatusCode().value());
        assertArrayEquals(new byte[]{2}, Files.readAllBytes(root.resolve("uploads/" + id + "/thumbnail.webp")));
        try (var files = Files.list(root.resolve("uploads/" + id))) { assertEquals(2, files.count()); }
    }

    @Test
    void refusesToReplaceMissingIncompleteOrDisabledMedia() throws Exception {
        var disabled = new LocalMediaStorage("", "", "http://localhost:8080", "oci");
        assertEquals(503, assertThrows(ResponseStatusException.class,
                () -> disabled.updateThumbnail(UUID.randomUUID(), thumbnail)).getStatusCode().value());
        var storage = storage(Files.createDirectory(root.resolve("files")), root.resolve("uploads"));
        UUID id = UUID.randomUUID();
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> storage.updateThumbnail(id, thumbnail)).getStatusCode().value());
        storage.upload(id, video, thumbnail);
        Files.delete(root.resolve("uploads/" + id + "/video.mp4"));
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> storage.updateThumbnail(id, thumbnail)).getStatusCode().value());
        Files.write(root.resolve("uploads/" + id + "/video.mp4"), new byte[]{1});
        Files.write(root.resolve("uploads/" + id + "/thumbnail.webp"), new byte[0]);
        assertEquals(404, assertThrows(ResponseStatusException.class,
                () -> storage.updateThumbnail(id, thumbnail)).getStatusCode().value());
    }

    @Test
    void resolvesSymlinkAliasesAndMissingChildren() throws Exception {
        Path store = Files.createDirectory(root.resolve("files"));
        Path alias = root.resolve("alias");
        symlink(alias, store);
        assertThrows(IllegalArgumentException.class, () -> storage(store, alias));
        assertThrows(IllegalArgumentException.class, () -> storage(store, alias.resolve("new/uploads")));
        assertThrows(IllegalArgumentException.class, () -> storage(alias, store.resolve("new/uploads")));
        assertFalse(Files.exists(store.resolve("new")));
    }
}
