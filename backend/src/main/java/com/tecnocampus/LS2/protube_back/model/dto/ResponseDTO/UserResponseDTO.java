package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.util.UUID;

public record UserResponseDTO(
    UUID id,
    String googleSubject,
    String email,
    String name,
    String lastname,
    String channelName,
    Integer subscribers,
    String pictureUrl,
    boolean dark_mode
) {}
