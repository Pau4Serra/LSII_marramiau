package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.time.Instant;

public record WatchHistoryEntryResponseDTO(PublicVideoResponseDTO video, Instant lastViewedAt) {}
