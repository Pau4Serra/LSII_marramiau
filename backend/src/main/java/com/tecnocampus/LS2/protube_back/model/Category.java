package com.tecnocampus.LS2.protube_back.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.EqualsAndHashCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.Objects;

/** Shared catalog entry identified by its stable API code. */
@Entity
@Table(name = "category")
@Getter
@NoArgsConstructor(access = lombok.AccessLevel.PROTECTED)
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class Category {
    private static final Logger LOG = LoggerFactory.getLogger(Category.class);

    @Id
    @Enumerated(EnumType.STRING)
    @Column(length = 255)
    @EqualsAndHashCode.Include
    private CategoryCode id;

    @Column(nullable = false, unique = true)
    private String label;

    public Category(CategoryCode category) {
        this.id = Objects.requireNonNull(category, "Category code is required");
        this.label = category.getLabel();
    }

    public static Category fromRequest(String value) {
        if (value != null) {
            String normalized = value.strip();
            for (CategoryCode code : CategoryCode.values()) {
                if (code.name().equalsIgnoreCase(normalized) || code.getLabel().equalsIgnoreCase(normalized)) {
                    return new Category(code);
                }
            }
        }
        throw new IllegalArgumentException("Unknown category: " + value);
    }

    public static Category fromMetadata(String value) {
        try {
            return fromRequest(value);
        } catch (IllegalArgumentException error) {
            LOG.warn("Unknown video metadata category '{}'; using OTHER", value);
            return new Category(CategoryCode.OTHER);
        }
    }

    public static List<Category> fromMetadataList(List<String> values) {
        if (values == null) return List.of();
        return values.stream().map(Category::fromMetadata).distinct().toList();
    }
}
