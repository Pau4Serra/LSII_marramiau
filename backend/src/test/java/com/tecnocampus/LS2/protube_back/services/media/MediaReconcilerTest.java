package com.tecnocampus.LS2.protube_back.services.media;

import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.model.VideoStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import static com.tecnocampus.LS2.protube_back.services.media.MediaReconciler.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.Mockito.*;

class MediaReconcilerTest {
    @TempDir Path root;
    private Path uploads;
    private final LocalMediaStorage local = mock(LocalMediaStorage.class);
    private final OciMediaClientService oci = mock(OciMediaClientService.class);
    private final MediaReconciler reconciler = new MediaReconciler(local, oci);

    @BeforeEach
    void setup() throws Exception {
        uploads = Files.createDirectory(root.resolve("uploads"));
        when(local.uploadDirectory()).thenReturn(uploads);
    }

    private Video video(boolean localAvailable, boolean ociAvailable) {
        var video = new Video();
        video.setStatus(VideoStatus.ACTIVE);
        video.setLocalAvailable(localAvailable);
        video.setOciAvailable(ociAvailable);
        return video;
    }

    private Path pair(UUID id) throws Exception {
        Path directory = Files.createDirectory(uploads.resolve(id.toString()));
        Files.write(directory.resolve("video.mp4"), new byte[]{1, 2});
        Files.write(directory.resolve("thumbnail.webp"), new byte[]{3, 4});
        return directory;
    }

    @Test
    void synchronizesLocalAvailabilityWithoutDeletingFilesOrRecords() throws Exception {
        var retained = video(true, false);
        retained.setStatus(VideoStatus.REMOVED);
        pair(retained.getId());
        var missing = video(true, false);
        var unadvertised = video(false, false);
        pair(unadvertised.getId());
        var invalid = video(true, false);
        Path invalidDirectory = pair(invalid.getId());
        Files.write(invalidDirectory.resolve("thumbnail.webp"), new byte[0]);
        UUID orphan = UUID.randomUUID();
        Path orphanDirectory = pair(orphan);
        Files.createDirectory(uploads.resolve(".upload-in-progress"));
        Files.write(uploads.resolve(".upload-in-progress/video.mp4"), new byte[]{99});
        Files.createDirectory(uploads.resolve("not-a-uuid"));
        Path original = Files.write(root.resolve("55.mp4"), new byte[]{10});

        var findings = reconciler.reconcile(List.of(retained, missing, unadvertised, invalid), Set.of());
        assertEquals(Set.of(new Finding(missing.getId(), Storage.LOCAL, Problem.MISSING),
                new Finding(unadvertised.getId(), Storage.LOCAL, Problem.UNADVERTISED),
                new Finding(invalid.getId(), Storage.LOCAL, Problem.INVALID_PAIR),
                new Finding(orphan, Storage.LOCAL, Problem.ORPHAN)), Set.copyOf(findings));
        assertEquals(VideoStatus.REMOVED, retained.getStatus());
        assertFalse(missing.isLocalAvailable());
        assertFalse(invalid.isLocalAvailable());
        assertFalse(unadvertised.isLocalAvailable());
        assertArrayEquals(new byte[]{1, 2}, Files.readAllBytes(orphanDirectory.resolve("video.mp4")));
        assertEquals(0, Files.size(invalidDirectory.resolve("thumbnail.webp")));
        assertArrayEquals(new byte[]{99}, Files.readAllBytes(uploads.resolve(".upload-in-progress/video.mp4")));
        assertArrayEquals(new byte[]{10}, Files.readAllBytes(original));
        verify(local, never()).storeDirectory();
        verify(oci, never()).verify(any());
    }

    @Test
    void anEmptyH2CatalogIsOnlyAnAdvisoryLocalOrphanReport() throws Exception {
        UUID id = UUID.randomUUID();
        Path directory = pair(id);
        var findings = reconciler.reconcile(List.of(), Set.of());
        assertEquals(List.of(new Finding(id, Storage.LOCAL, Problem.ORPHAN)), findings);
        assertTrue(Files.exists(directory.resolve("video.mp4")));
        assertTrue(Files.exists(directory.resolve("thumbnail.webp")));
        verifyNoInteractions(oci);
    }

    @Test
    void remoteChecksDistinguishMissingInvalidUnknownAndUnadvertisedMedia() {
        when(oci.isConfigured()).thenReturn(true);
        var present = video(false, true);
        var missing = video(false, true);
        var incomplete = video(false, true);
        var timeout = video(false, true);
        var unauthorized = video(false, true);
        var unadvertised = video(false, false);
        var legitimatelyAbsent = video(false, false);
        doThrow(http(HttpStatus.NOT_FOUND)).when(oci).verify(missing.getId());
        doThrow(http(HttpStatus.CONFLICT)).when(oci).verify(incomplete.getId());
        doThrow(new ResourceAccessException("fixture timeout")).when(oci).verify(timeout.getId());
        doThrow(http(HttpStatus.UNAUTHORIZED)).when(oci).verify(unauthorized.getId());
        doThrow(http(HttpStatus.NOT_FOUND)).when(oci).verify(legitimatelyAbsent.getId());
        var findings = reconciler.reconcile(
                List.of(present, missing, incomplete, timeout, unauthorized, unadvertised, legitimatelyAbsent), Set.of());
        assertEquals(Set.of(new Finding(missing.getId(), Storage.OCI, Problem.MISSING),
                new Finding(incomplete.getId(), Storage.OCI, Problem.INVALID_PAIR),
                new Finding(timeout.getId(), Storage.OCI, Problem.UNVERIFIED),
                new Finding(unauthorized.getId(), Storage.OCI, Problem.UNVERIFIED),
                new Finding(unadvertised.getId(), Storage.OCI, Problem.UNADVERTISED)), Set.copyOf(findings));
        assertFalse(missing.isOciAvailable());
        assertFalse(incomplete.isOciAvailable());
        assertTrue(timeout.isOciAvailable());
        assertTrue(unauthorized.isOciAvailable());
        assertFalse(unadvertised.isOciAvailable());
        verify(oci, never()).publishCatalog(any(), any(), any());
        verify(oci, never()).upload(any(), any(), any());
    }

    @Test
    void successfulSeederChecksAreNotRepeated() {
        var video = video(false, true);
        assertTrue(reconciler.reconcile(List.of(video), Set.of(video.getId())).isEmpty());
        verifyNoInteractions(oci);
    }

    @Test
    void missingConfigurationOrAnUnreadableRootIsNotEvidenceOfMissingMedia() {
        when(local.uploadDirectory()).thenReturn(null);
        var video = video(true, true);
        assertEquals(List.of(new Finding(video.getId(), Storage.OCI, Problem.UNVERIFIED)),
                reconciler.reconcile(List.of(video), Set.of()));
        when(local.uploadDirectory()).thenReturn(root.resolve("unavailable-root"));
        assertEquals(List.of(new Finding(video.getId(), Storage.OCI, Problem.UNVERIFIED)),
                reconciler.reconcile(List.of(video), Set.of()));
        assertTrue(video.isLocalAvailable());
        assertTrue(video.isOciAvailable());
        verify(oci, never()).verify(any());
    }

    @Test
    void symlinkedUuidFoldersAreNotFollowed() throws Exception {
        UUID id = UUID.randomUUID();
        Path outside = Files.createDirectory(root.resolve("outside"));
        Path original = Files.write(outside.resolve("video.mp4"), new byte[]{42});
        try {
            Files.createSymbolicLink(uploads.resolve(id.toString()), outside);
        } catch (IOException | UnsupportedOperationException unavailable) {
            assumeTrue(false, "Symlinks unavailable on this system");
        }
        assertEquals(List.of(new Finding(id, Storage.LOCAL, Problem.INVALID_PAIR)),
                reconciler.reconcile(List.of(), Set.of()));
        assertArrayEquals(new byte[]{42}, Files.readAllBytes(original));
    }

    private HttpClientErrorException http(HttpStatus status) {
        return HttpClientErrorException.create(status, "fixture", HttpHeaders.EMPTY, new byte[0], StandardCharsets.UTF_8);
    }
}
