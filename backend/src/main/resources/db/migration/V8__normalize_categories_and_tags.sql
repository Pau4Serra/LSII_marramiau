CREATE TABLE category (
    id VARCHAR(255) PRIMARY KEY,
    label VARCHAR(255) NOT NULL UNIQUE
);

-- Preserve existing selections; the loader creates the remaining catalog entries.
INSERT INTO category (id, label)
SELECT DISTINCT vc.category, catalog.label
FROM video_categories vc
JOIN (VALUES
    ('MUSIC', 'Music'), ('SPORTS', 'Sports'), ('GAMING', 'Gaming'),
    ('NEWS', 'News'), ('EDUCATION', 'Education'), ('ENTERTAINMENT', 'Entertainment'),
    ('TECHNOLOGY', 'Technology'), ('TRAVEL', 'Travel'), ('FOOD', 'Food'),
    ('FASHION', 'Fashion'), ('COMEDY', 'Comedy'),
    ('FILM_AND_ANIMATION', 'Film & Animation'), ('HOWTO_AND_STYLE', 'Howto & Style'),
    ('PEOPLE_AND_BLOGS', 'People & Blogs'),
    ('SCIENCE_AND_TECHNOLOGY', 'Science & Technology'), ('OTHER', 'Other')
) AS catalog(code, label) ON catalog.code = vc.category;

CREATE TABLE video_categories_normalized (
    video_id UUID NOT NULL REFERENCES video (id),
    category_id VARCHAR(255) NOT NULL REFERENCES category (id),
    PRIMARY KEY (video_id, category_id)
);
INSERT INTO video_categories_normalized (video_id, category_id)
SELECT DISTINCT video_id, category FROM video_categories;
DROP TABLE video_categories;
ALTER TABLE video_categories_normalized RENAME TO video_categories;

-- Old Tag entities had no label. Retain their identity and associations.
ALTER TABLE tag ADD COLUMN label VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE tag ALTER COLUMN label DROP DEFAULT;

-- Move the editable labels into real Tag entities, one per video and label.
CREATE TEMPORARY TABLE migrated_tag_labels AS
SELECT gen_random_uuid() AS id, video_id, label FROM video_tag_labels;
INSERT INTO tag (id, label) SELECT id, label FROM migrated_tag_labels;
INSERT INTO video_tags (video_id, tag_id) SELECT video_id, id FROM migrated_tag_labels;
DROP TABLE migrated_tag_labels;
DROP TABLE video_tag_labels;

ALTER TABLE video_tags ADD CONSTRAINT uk_video_tags_tag UNIQUE (tag_id);
