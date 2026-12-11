
package com.tecnocampus.LS2.protube_back.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            GoogleLoginSuccessHandler googleLoginSuccessHandler
    ) throws Exception {
        http
            .cors(Customizer.withDefaults())
            .headers(headers -> headers
                .frameOptions(frame -> frame.sameOrigin())
            )
            .csrf(csrf -> csrf.disable())
            .exceptionHandling(errors -> errors.defaultAuthenticationEntryPointFor(
                    new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED),
                    new OrRequestMatcher(new AntPathRequestMatcher("/api/users/*/subscription"),
                            new AntPathRequestMatcher("/api/users/me/subscriptions")))
                    .defaultAuthenticationEntryPointFor(
                            new LoginUrlAuthenticationEntryPoint("/oauth2/authorization/google"),
                            AnyRequestMatcher.INSTANCE))

            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/users/me", "/api/users/me/**")
                .authenticated()
                .requestMatchers(
                        "/",
                        "/error",
                        "/public/**",
                        "/api/auth/login",
                        "/h2-console",
                        "/h2-console/**"
                ).permitAll()
                .requestMatchers(
                        HttpMethod.GET,
                        "/profile",
                        "/upload",
                        "/docs",
                        "/docs/",
                        "/subscriptions",
                        "/channels/{channelId}",
                        "/index.html",
                        "/assets/**",
                        "/media/**",
                        "/protube-logo-no-bg.png",
                        "/api/categories",
                        "/api/startup/status",
                        "/api/users/{userId}",
                        "/api/videos",
                        "/api/videos/by-tags",
                        "/api/videos/search/{query}",
                        "/api/users/{userId}/videos",
                        "/api/users/{channelId}/subscription",
                        "/videos/{videoId}",
                        "/api/videos/{videoId}",
                        "/api/videos/*/comments",
                        "/api/videos/*/like"
                ).permitAll()
                .requestMatchers(
                        HttpMethod.POST, 
                        "/api/videos/*/views"
                ).permitAll()
                .requestMatchers(
                        HttpMethod.HEAD, 
                        "/videos/{videoId}",
                        "/profile",
                        "/upload",
                        "/docs",
                        "/docs/",
                        "/subscriptions",
                        "/channels/{channelId}",
                        "/index.html",
                        "/media/**",
                        "/protube-logo-no-bg.png"
                ).permitAll()
                .anyRequest().authenticated()
            )
            .oauth2Login(oauth2 -> oauth2
                .successHandler(googleLoginSuccessHandler)
            )
            .logout(logout -> logout
                    .logoutUrl("/api/auth/logout")
                    .invalidateHttpSession(true)
                    .clearAuthentication(true)
                    .deleteCookies("JSESSIONID")
                    .logoutSuccessHandler((request, response, authentication) ->
                            response.setStatus(204)
            )
        );
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {

        CorsConfiguration config = new CorsConfiguration();

        config.setAllowedOrigins(List.of(
                "http://localhost:5173",
                "http://127.0.0.1:5173"
        ));

        config.setAllowedMethods(List.of(
                "GET", "POST", "PUT",
                "PATCH", "DELETE", "OPTIONS", "HEAD"
        ));

        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Accept-Ranges", "Content-Range"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source =
                new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration("/api/**", config);
        source.registerCorsConfiguration("/auth/**", config);
        source.registerCorsConfiguration("/media/**", config);

        return source;
    }
}
