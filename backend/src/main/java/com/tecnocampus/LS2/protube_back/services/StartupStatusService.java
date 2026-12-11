package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.StartupStatusResponseDTO;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

@Service
public class StartupStatusService {
    private volatile boolean ready = false;

    // Runners, including their transactional commits, have finished at this point.
    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        ready = true;
    }

    public StartupStatusResponseDTO getStatus() {
        return new StartupStatusResponseDTO(ready);
    }
}
