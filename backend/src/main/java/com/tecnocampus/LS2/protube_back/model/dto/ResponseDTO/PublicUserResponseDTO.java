package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.util.UUID;

public record PublicUserResponseDTO(
        UUID id,
        String channelName,
        String pictureUrl,
        Integer subscribers
) {
}
