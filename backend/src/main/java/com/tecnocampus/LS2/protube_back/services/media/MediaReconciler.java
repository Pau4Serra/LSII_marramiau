package com.tecnocampus.LS2.protube_back.services.media;

import com.tecnocampus.LS2.protube_back.model.Video;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Synchronizes availability of existing records; never deletes rows or media. */
@Component
public class MediaReconciler {
    private static final Logger LOG = LoggerFactory.getLogger(MediaReconciler.class);
    public enum Storage { LOCAL, OCI }
    public enum Problem { ORPHAN, MISSING, INVALID_PAIR, UNADVERTISED, UNVERIFIED }
    public record Finding(UUID id, Storage storage, Problem problem) {}

    private final LocalMediaStorage local;
    private final OciMediaClientService oci;

    public MediaReconciler(LocalMediaStorage local, OciMediaClientService oci) {
        this.local = local;
        this.oci = oci;
    }

    // Include every DB status, especially REMOVED: retained files are not orphans.
    // The seeder supplies successful OCI checks to avoid a second remote request.
    // These entities are managed by InitialDataLoader's transaction.
    public List<Finding> reconcile(List<Video> videos, Set<UUID> verifiedOci) {
        Map<UUID, Video> records = new HashMap<>();
        for (Video video : videos) records.put(video.getId(), video);
        List<Finding> findings = new ArrayList<>();
        inspectLocal(records, findings);
        for (Video video : videos) {
            if (verifiedOci.contains(video.getId())) continue;
            Problem problem = null;
            if (!oci.isConfigured()) {
                if (video.isOciAvailable()) problem = Problem.UNVERIFIED;
            } else {
                try {
                    oci.verify(video.getId());
                    if (!video.isOciAvailable()) problem = Problem.UNADVERTISED;
                } catch (HttpClientErrorException.NotFound missing) {
                    if (video.isOciAvailable()) problem = Problem.MISSING;
                } catch (HttpClientErrorException.Conflict incomplete) {
                    problem = Problem.INVALID_PAIR;
                } catch (RuntimeException unavailable) {
                    // A timeout, auth error or invalid response is not proof of absence.
                    problem = Problem.UNVERIFIED;
                }
            }
            if (problem != null) findings.add(new Finding(video.getId(), Storage.OCI, problem));
        }
        int changed = 0;
        for (Finding finding : findings) {
            Video video = records.get(finding.id());
            if (video != null && (finding.problem() == Problem.MISSING || finding.problem() == Problem.INVALID_PAIR)) {
                if (finding.storage() == Storage.LOCAL && video.isLocalAvailable()) {
                    video.setLocalAvailable(false);
                    changed++;
                } else if (finding.storage() == Storage.OCI && video.isOciAvailable()) {
                    video.setOciAvailable(false);
                    changed++;
                }
            }
            LOG.warn("Media reconciliation: {} {} {}", finding.storage(), finding.id(), finding.problem());
        }
        LOG.info("Media reconciliation: {} records (all statuses), {} findings, {} availability flags changed; "
                + "no files or database rows deleted", records.size(), findings.size(), changed);
        LOG.info("Unmatched files are retained. OCI orphan listing is not required and is not performed.");
        return List.copyOf(findings);
    }

    private void inspectLocal(Map<UUID, Video> records, List<Finding> findings) {
        Path root = local.uploadDirectory();
        if (root == null) {
            LOG.info("Media reconciliation LOCAL skipped: upload directory is not configured");
            return;
        }
        Set<UUID> seen = new HashSet<>();
        try (var entries = Files.list(root)) {
            // Only inspect canonical UUID entries directly under uploads. Never walk
            // original STORE_DIR, staging folders, unknown names or symbolic links.
            for (Path entry : entries.sorted().toList()) {
                UUID id;
                try {
                    id = UUID.fromString(entry.getFileName().toString());
                    if (!id.toString().equals(entry.getFileName().toString())) continue;
                } catch (IllegalArgumentException notAnUpload) {
                    continue;
                }
                seen.add(id);
                Problem problem = null;
                try {
                    if (!Files.isDirectory(entry, LinkOption.NOFOLLOW_LINKS)
                            || !complete(entry.resolve("video.mp4"))
                            || !complete(entry.resolve("thumbnail.webp"))) {
                        problem = Problem.INVALID_PAIR;
                    } else if (!records.containsKey(id)) {
                        problem = Problem.ORPHAN;
                    } else if (!records.get(id).isLocalAvailable()) {
                        problem = Problem.UNADVERTISED;
                    }
                } catch (IOException | SecurityException unavailable) {
                    problem = Problem.UNVERIFIED;
                }
                if (problem != null) findings.add(new Finding(id, Storage.LOCAL, problem));
            }
        } catch (IOException | UncheckedIOException | SecurityException unavailable) {
            LOG.warn("Media reconciliation LOCAL scan failed ({}); no missing-file conclusions made",
                    unavailable.getClass().getSimpleName());
            return;
        }
        for (Video video : records.values()) {
            if (video.isLocalAvailable() && !seen.contains(video.getId())) {
                findings.add(new Finding(video.getId(), Storage.LOCAL, Problem.MISSING));
            }
        }
    }

    private boolean complete(Path file) throws IOException {
        return Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) && Files.size(file) > 0;
    }
}
