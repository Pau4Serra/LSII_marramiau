package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.services.StartupStatusService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Duration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StartupControllerTest {
    private StartupStatusService service;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        service = new StartupStatusService();
        mockMvc = MockMvcBuilders.standaloneSetup(new StartupController(service)).build();
    }

    @Test
    void returnsNotReadyBeforeRunnersFinish() throws Exception {
        mockMvc.perform(get("/api/startup/status"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.ready").value(false));
    }

    @Test
    void returnsReadyAfterApplicationReadyEvent() throws Exception {
        try (var context = new AnnotationConfigApplicationContext()) {
            context.registerBean(StartupStatusService.class, () -> service);
            context.refresh();
            context.publishEvent(new ApplicationReadyEvent(new SpringApplication(), new String[0],
                    context, Duration.ZERO));

            mockMvc.perform(get("/api/startup/status"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.ready").value(true));
        }
    }
}
