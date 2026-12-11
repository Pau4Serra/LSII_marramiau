package com.tecnocampus.LS2.protube_back.model;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class CategoryTest {
    @Test
    void acceptsCodesAndLabelsIgnoringCaseAndOuterWhitespace() {
        for (CategoryCode code : CategoryCode.values()) {
            var byCode = Category.fromRequest(" " + code.name().toLowerCase(java.util.Locale.ROOT) + " ");
            var byLabel = Category.fromRequest(code.getLabel());
            assertEquals(code, byCode.getId());
            assertEquals(code.getLabel(), byCode.getLabel());
            assertEquals(byCode, byLabel);
            assertEquals(byCode.hashCode(), byLabel.hashCode());
        }
    }

    @Test
    void rejectsUnknownRequestsButFallsBackToOtherForImportedMetadata() {
        for (String value : new String[]{null, "", "unknown"}) {
            assertThrows(IllegalArgumentException.class, () -> Category.fromRequest(value));
            assertEquals(CategoryCode.OTHER, Category.fromMetadata(value).getId());
        }
        assertThrows(NullPointerException.class, () -> new Category(null));
    }

    @Test
    void deduplicatesMetadataByCodeAndAllowsMissingMetadata() {
        assertEquals(List.of(), Category.fromMetadataList(null));
        assertEquals(List.of(CategoryCode.MUSIC, CategoryCode.OTHER),
                Category.fromMetadataList(List.of("Music", "MUSIC", "unknown", "Other"))
                        .stream().map(Category::getId).toList());
        assertNotEquals(new Category(CategoryCode.MUSIC), new Category(CategoryCode.SPORTS));
    }
}
