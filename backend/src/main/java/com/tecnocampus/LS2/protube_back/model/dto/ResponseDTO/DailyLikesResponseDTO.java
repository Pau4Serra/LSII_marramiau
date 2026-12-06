package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.time.LocalDate;

public record DailyLikesResponseDTO(LocalDate date, long likes) {}
