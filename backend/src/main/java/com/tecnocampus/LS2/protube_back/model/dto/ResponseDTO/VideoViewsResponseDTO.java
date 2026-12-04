package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record VideoViewsResponseDTO(UUID videoId, Instant trackingStartedAt, String timezone,
                                   List<DailyViewsResponseDTO> points) {}
