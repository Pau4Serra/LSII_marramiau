package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.StartupStatusResponseDTO;
import com.tecnocampus.LS2.protube_back.services.StartupStatusService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/startup")
public class StartupController {
    private final StartupStatusService startupStatusService;

    public StartupController(StartupStatusService startupStatusService) {
        this.startupStatusService = startupStatusService;
    }

    @GetMapping("/status")
    public ResponseEntity<StartupStatusResponseDTO> getStatus() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(startupStatusService.getStatus());
    }
}
