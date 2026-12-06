package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.util.List;
import java.util.UUID;

public record VideoLikesResponseDTO(UUID videoId, String timezone, List<DailyLikesResponseDTO> points) {}
