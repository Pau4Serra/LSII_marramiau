package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.util.List;

public record SubscriptionsResponseDTO(
        List<PublicUserResponseDTO> channels, int page, int size, long totalElements, int totalPages
) {}
