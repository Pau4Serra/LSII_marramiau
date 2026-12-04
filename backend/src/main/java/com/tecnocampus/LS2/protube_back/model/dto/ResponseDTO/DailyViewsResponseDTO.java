package com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO;

import java.time.LocalDate;

public record DailyViewsResponseDTO(LocalDate date, long views) {}
