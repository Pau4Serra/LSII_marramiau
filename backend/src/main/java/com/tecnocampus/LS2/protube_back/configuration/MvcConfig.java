package com.tecnocampus.LS2.protube_back.configuration;

import com.tecnocampus.LS2.protube_back.services.media.LocalMediaStorage;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import java.nio.file.Path;

@Configuration
public class MvcConfig implements WebMvcConfigurer {
    private final LocalMediaStorage local;

    public MvcConfig(LocalMediaStorage local) {
        this.local = local;
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        // Direct links and refreshes must load React before it resolves the page.
        registry.addViewController("/videos/{videoId}").setViewName("forward:/index.html");
        registry.addViewController("/profile").setViewName("forward:/index.html");
        registry.addViewController("/upload").setViewName("forward:/index.html");
        registry.addViewController("/subscriptions").setViewName("forward:/index.html");
        registry.addViewController("/channels/{channelId}").setViewName("forward:/index.html");
        registry.addViewController("/docs").setViewName("forward:/index.html");
        registry.addViewController("/docs/").setViewName("forward:/index.html");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        if (!local.isEnabled()) {
            return;
        }
        // Original videoGrabber files. Never expose JSON metadata.
        registry.addResourceHandler("/media/*.mp4", "/media/*.webp")
                .addResourceLocations(location(local.storeDirectory()));
        // New uploads live in another root; staging directories never match.
        registry.addResourceHandler("/media/{id:[0-9a-f-]{36}}/video.mp4")
                .addResourceLocations(location(local.uploadDirectory()));
        // Thumbnails can be replaced while their public URL stays the same.
        registry.addResourceHandler("/media/{id:[0-9a-f-]{36}}/thumbnail.webp")
                .addResourceLocations(location(local.uploadDirectory()))
                .setCacheControl(CacheControl.noStore());
    }

    private String location(Path directory) {
        String uri = directory.toUri().toString();
        return uri.endsWith("/") ? uri : uri + "/";
    }
}
