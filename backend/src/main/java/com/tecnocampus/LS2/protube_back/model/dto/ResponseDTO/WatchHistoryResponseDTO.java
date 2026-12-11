package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.util.List;

public record WatchHistoryResponseDTO(List<WatchHistoryEntryResponseDTO> items, boolean hasMore) {}
