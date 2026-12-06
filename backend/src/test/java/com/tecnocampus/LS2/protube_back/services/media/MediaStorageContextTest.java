package com.tecnocampus.LS2.protube_back.services.media;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MediaStorageContextTest {
    @Test
    void delegatesToTheSelectedStrategy() {
        for (String mode : new String[]{"local", "oci"}) {
            var local = mock(LocalMediaStorage.class);
            var oci = mock(OciMediaClientService.class);
            var context = new MediaStorageContext(local, oci, mode);
            MediaStorageStrategy selected = mode.equals("local") ? local : oci;
            var file = new MockMultipartFile("file", new byte[]{1});
            UUID id = UUID.randomUUID();
            var expected = new MediaStorageStrategy.UploadResponse(id, "video", "thumbnail");
            when(selected.upload(id, file, file)).thenReturn(expected);
            when(selected.urls(id)).thenReturn(expected);
            when(selected.updateThumbnail(id, file)).thenReturn(expected);
            assertSame(expected, context.upload(id, file, file));
            assertSame(expected, context.urls(id));
            assertSame(expected, context.updateThumbnail(id, file));
            assertEquals(mode.equals("local"), context.isLocal());
            verifyNoInteractions(mode.equals("local") ? oci : local);
        }
    }

    @Test
    void rejectsUnknownModes() {
        assertThrows(IllegalArgumentException.class, () ->
                new MediaStorageContext(mock(LocalMediaStorage.class), mock(OciMediaClientService.class), "invalid"));
    }
}
