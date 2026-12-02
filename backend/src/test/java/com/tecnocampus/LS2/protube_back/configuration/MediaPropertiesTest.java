package com.tecnocampus.LS2.protube_back.configuration;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import static org.assertj.core.api.Assertions.assertThat;

class MediaPropertiesTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withPropertyValues("ENV_PROTUBE_MEDIA_BASE_URL=https://remote.example");

    @Test
    void databaseProfileDoesNotChooseStorageMode() {
        for (String profile : new String[]{"dev", "prod"}) {
            runner.withPropertyValues("spring.profiles.active=" + profile, "ENV_PROTUBE_MEDIA_MODE=oci")
                    .run(context -> {
                        var env = context.getEnvironment();
                        assertThat(env.getRequiredProperty("pro_tube.media.mode")).isEqualTo("oci");
                        assertThat(env.getRequiredProperty("pro_tube.media.base-url")).isEqualTo("https://remote.example");
                    });
        }
    }

    @Test
    void localOriginUsesTheBackendPortAndASingleDirectoryVariable() {
        for (String profile : new String[]{"dev", "prod"}) {
            runner.withPropertyValues("spring.profiles.active=" + profile, "ENV_PROTUBE_STORE_DIR=C:/videos")
                    .run(context -> {
                        var env = context.getEnvironment();
                        assertThat(env.getRequiredProperty("pro_tube.store.dir")).isEqualTo("C:/videos");
                        assertThat(env.getRequiredProperty("pro_tube.media.local-base-url"))
                                .isEqualTo("http://localhost:8080");
                    });
        }
    }
}
