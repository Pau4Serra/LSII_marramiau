package com.tecnocampus.LS2.protube_back.model;

public enum CategoryCode {
    MUSIC("Music"),
    SPORTS("Sports"),
    GAMING("Gaming"),
    NEWS("News"),
    EDUCATION("Education"),
    ENTERTAINMENT("Entertainment"),
    TECHNOLOGY("Technology"),
    TRAVEL("Travel"),
    FOOD("Food"),
    FASHION("Fashion"),
    COMEDY("Comedy"),
    FILM_AND_ANIMATION("Film & Animation"),
    HOWTO_AND_STYLE("Howto & Style"),
    PEOPLE_AND_BLOGS("People & Blogs"),
    SCIENCE_AND_TECHNOLOGY("Science & Technology"),
    OTHER("Other");

    private final String metadataName;

    CategoryCode(String metadataName) {
        this.metadataName = metadataName;
    }

    public String getLabel() {
        return metadataName;
    }

}
