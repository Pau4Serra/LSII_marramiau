package com.tecnocampus.LS2.protube_back.model.dto.RequestDTO;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record RecordViewRequestDTO(@NotNull UUID playbackId) {}
